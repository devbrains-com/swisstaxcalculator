#!/usr/bin/env node
/**
 * Builds the municipality continuity mapping: for every tax year Y with parsed tax data
 * (data/parsed/<Y>/locations.json) and a target geometry year G, the BFS number in G of every
 * municipality of Y. Output: data/parsed/continuity/<G>.json (read by lib/taxes/continuity.ts).
 *
 * Sources (official, BFS «Amtliches Gemeindeverzeichnis der Schweiz», https://www.agvchapp.bfs.admin.ch):
 *   - mutations since 2009 (API /api/communes/mutations, incl. territory exchanges)
 *   - the municipalities in force on 1 January of each year (API /api/communes/snapshot)
 *   - mutations not yet in force (the API rejects future dates): «Laufende Projekte»
 *     (/de/projects), only the approved ones («Genehmigt») in force on 1 January of the target
 *   - permanent resident population per municipality and year in the municipality state of that
 *     year: BFS STATPOP, «Bilanz der ständigen Wohnbevölkerung nach Bezirken und Gemeinden»
 *     (su-d-01.02.04.07, one sheet per year 1991-latest, «Bevölkerungsstand am 1. Januar»),
 *     the current version found with the BFS DAM API (https://dam-api.bfs.admin.ch)
 *   - areas of the municipalities of a year: generalized boundaries of the BFS (GEOSTAT), npm package
 *     swiss-maps (as scripts/geo/build-geometry.sh)
 *
 * Rules (docs/tax-years.md, «Municipality continuity»):
 *   - merger / incorporation (many → one): every predecessor maps to the new municipality
 *   - territory exchange: both municipalities keep their number (the municipality stays itself)
 *   - change of canton with a new number (Moutier 700 BE → 6831 JU, 2026): old → new number
 *   - split into several municipalities (none since 2009): the successor with the largest population
 *   - population of the predecessors of a target municipality with several predecessors in year Y
 *     (residents on 1 January of Y, STATPOP; municipalities that ended or whose territory changed
 *     during Y: 31 December of Y - 1, the sheet of Y is in the boundaries of its end; after the
 *     latest year of the table: its 31 December), so the taxes of the whole predecessors can be
 *     weighted
 *   - representative of such a target (an example: one tax value of Y on the geometry of G): the
 *     predecessor with the largest population, without a population the one with the largest area
 *     in the geometry of Y; ties: the predecessor keeping the number
 *   - territory: partial territory transfers after Y (BFS territory exchanges, e.g. parts of
 *     Lavertezzo and Cugnasco-Gerra to Verzasca 2020) are flagged per receiving target with the
 *     ceding municipality and date: the predecessors do not cover its whole area
 *   - stale: numbers the tax data of Y lists although the BFS ended them before 1 January of Y
 *     (ESTV 2027 lists Moutier as BE 700: a Bern tax record on the JU municipality 6831)
 *
 * Usage: node scripts/geo/build-continuity.mjs [target years, default 2026,2027]
 * Needs: network access (BFS), npx (mapshaper, only for the area fallback), tar.
 */
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { inflateRawSync } from 'node:zlib';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const AGV = 'https://www.agvchapp.bfs.admin.ch';
const DAM = 'https://dam-api.bfs.admin.ch/hub/api/dam/assets';
const BILANZ = 'su-d-01.02.04.07';
const SWISS_MAPS = 'swiss-maps@4.7.0';
const targets = (process.argv[2] ?? '2026,2027').split(',').map(Number);

/* ───── helpers ───── */

const parseCsv = (text) => {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') field += text[++i];
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      if (row.some((f) => f !== '')) rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length) rows.push([...row, field]);
  const [header, ...data] = rows;
  const names = header.map((h) => h.replace(/^\uFEFF/, ''));
  return data.map((r) => Object.fromEntries(names.map((n, i) => [n, r[i]])));
};

const get = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status} ${await response.text()}`);
  return response.text();
};

/** dd.mm.yyyy -> yyyy-mm-dd (sortable) */
const isoDate = (date) => date.split('.').reverse().join('-');
const agvDate = (iso) => iso.split('-').reverse().join('-');
const today = new Date().toISOString().slice(0, 10);

/* ───── BFS data ───── */

/** Municipalities (BFS numbers) in force on a date (yyyy-mm-dd, not in the future) */
const snapshotCache = new Map();
const snapshot = async (iso) => {
  if (!snapshotCache.has(iso)) {
    const rows = parseCsv(await get(`${AGV}/api/communes/snapshot?date=${agvDate(iso)}`));
    snapshotCache.set(
      iso,
      new Map(rows.filter((r) => r.Level === '3').map((r) => [Number(r.BfsCode), r.Name]))
    );
  }
  return snapshotCache.get(iso);
};

/**
 * Mutations as groups { number, date, transitions: Map<initial, Set<terminal>> }, sorted by date.
 * Every row of a mutation links an initial municipality to a terminal one.
 */
const loadMutations = async () => {
  const rows = parseCsv(
    await get(
      `${AGV}/api/communes/mutations?startPeriod=01-01-2009&endPeriod=${agvDate(today)}` +
        '&includeTerritoryExchange=true'
    )
  );
  const groups = new Map();
  for (const r of rows) {
    let group = groups.get(r.MutationNumber);
    if (!group) {
      group = { number: Number(r.MutationNumber), date: isoDate(r.MutationDate), transitions: new Map() };
      groups.set(r.MutationNumber, group);
    }
    const from = Number(r.InitialCode);
    if (!group.transitions.has(from)) group.transitions.set(from, new Set());
    group.transitions.get(from).add(Number(r.TerminalCode));
  }
  return [...groups.values()];
};

/**
 * Approved mutations not yet in force («Laufende Projekte»), the page embeds them as data:
 * var ds = [[project, histNr, canton, district, bfs, name, reason removed, reason added], ...]
 * var mutations = { project: {t: type, d: "dd.mm.yyyy", s: status} } (status 2 = approved)
 */
const loadPendingMutations = async () => {
  const html = await get(`${AGV}/de/projects`);
  const ds = html.match(/var ds = (\[[\s\S]*?\]);/);
  const meta = html.match(/var mutations = \{([\s\S]*?)\};/);
  if (!ds || !meta) throw new Error('BFS projects page: data not found (layout changed?)');
  const rows = JSON.parse(ds[1].replace(/,\s*\]$/, ']'));
  const info = new Map(
    [...meta[1].matchAll(/(\d+)\s*:\s*\{t:\s*(\d+),\s*d:\s*"([^"]*)",\s*s:\s*(\d+)\}/g)].map((m) => [
      Number(m[1]),
      { type: Number(m[2]), date: m[3] ? isoDate(m[3]) : '', status: Number(m[4]) }
    ])
  );
  const groups = [];
  for (const [project, { date, status }] of info) {
    if (status !== 2 || !date) continue;
    const members = rows.filter((r) => r[0] === project);
    const initial = members.filter((r) => r[6]).map((r) => Number(r[4]));
    const terminal = members.filter((r) => r[7]).map((r) => Number(r[4]));
    if (terminal.length !== 1 || terminal[0] === 0)
      throw new Error(`Pending mutation ${project}: unexpected successors ${terminal}`);
    groups.push({
      number: -project,
      date,
      pending: true,
      names: members.map((r) => `${r[5]} (${r[4]})`),
      transitions: new Map(initial.map((from) => [from, new Set(terminal)]))
    });
  }
  return groups;
};

/** Files of a zip archive (xlsx): name -> Buffer (stored or deflated entries) */
const unzip = (buffer) => {
  const files = new Map();
  let end = buffer.length - 22;
  while (end >= 0 && buffer.readUInt32LE(end) !== 0x06054b50) end--;
  const count = buffer.readUInt16LE(end + 10);
  let offset = buffer.readUInt32LE(end + 16);
  for (let i = 0; i < count; i++) {
    const method = buffer.readUInt16LE(offset + 10);
    const size = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const local = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength);
    const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    const data = buffer.subarray(start, start + size);
    files.set(name, method === 8 ? inflateRawSync(data) : data);
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return files;
};

const xmlText = (xml) =>
  xml
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

/** Sheets of an xlsx as name -> rows of { column letter: value } */
const readXlsx = (buffer) => {
  const files = unzip(buffer);
  const text = (name) => files.get(name).toString('utf8');
  const strings = [...text('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    xmlText(m[1])
  );
  const rels = new Map(
    [...text('xl/_rels/workbook.xml.rels').matchAll(/<Relationship [^>]*>/g)].map((m) => [
      /Id="([^"]+)"/.exec(m[0])[1],
      /Target="([^"]+)"/.exec(m[0])[1].replace(/^\/?(xl\/)?/, 'xl/')
    ])
  );
  const sheets = new Map();
  for (const m of text('xl/workbook.xml').matchAll(/<sheet [^>]*>/g)) {
    const name = xmlText(/name="([^"]+)"/.exec(m[0])[1]);
    const xml = text(rels.get(/r:id="([^"]+)"/.exec(m[0])[1]));
    const rows = [...xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((row) => {
      const cells = {};
      for (const c of row[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const value = /<v>([\s\S]*?)<\/v>/.exec(c[3] ?? '')?.[1];
        if (value === undefined) continue;
        cells[c[1]] = c[2].includes('t="s"') ? strings[Number(value)] : xmlText(value);
      }
      return cells;
    });
    sheets.set(name, rows);
  }
  return sheets;
};

/**
 * Permanent resident population per BFS number in the municipality state of each year: the BFS
 * Bilanz (one sheet per year): 1 January of the year (column B) and 31 December (column J).
 */
const loadPopulation = async () => {
  const assets = JSON.parse(await get(`${DAM}?orderNr=${BILANZ}&language=de&limit=100`)).data;
  const asset = assets
    .filter(
      (a) =>
        a.bfs.lifecycleGroup === 'CURRENT' &&
        /nach Bezirken und Gemeinden/.test(a.description.titles.main)
    )
    .sort((a, b) => b.bfs.embargo.localeCompare(a.bfs.embargo))[0];
  if (!asset) throw new Error(`BFS ${BILANZ}: no current asset`);
  const response = await fetch(`${DAM}/${asset.ids.damId}/master`);
  if (!response.ok) throw new Error(`BFS ${BILANZ}: HTTP ${response.status}`);
  const sheets = readXlsx(Buffer.from(await response.arrayBuffer()));
  const january = new Map();
  const december = new Map();
  for (const [name, rows] of sheets) {
    if (!/^\d{4}$/.test(name)) continue;
    const jan = new Map();
    const dec = new Map();
    for (const row of rows) {
      // «......0179 Sternenberg» (recent sheets) or « 179 Sternenberg» (older ones)
      const id = /^(?:\.{6})?\s*(\d{1,4}) \S/.exec(row.A ?? '')?.[1];
      if (!id || !/^\d+$/.test(row.B ?? '') || !/^\d+$/.test(row.J ?? '')) continue;
      jan.set(Number(id), Number(row.B));
      dec.set(Number(id), Number(row.J));
    }
    january.set(Number(name), jan);
    december.set(Number(name), dec);
  }
  const years = [...january.keys()].sort((a, b) => a - b);
  return {
    source: `${DAM}/${asset.ids.damId}/master (BFS ${BILANZ}: ${asset.description.titles.main})`,
    years,
    january,
    december,
    stateYear: years.at(-1)
  };
};

/** Areas (m²) of the municipalities of a swiss-maps year (generalized BFS boundaries) */
const areaCache = new Map();
let swissMapsDir;
const loadAreas = (year) => {
  if (areaCache.has(year)) return areaCache.get(year);
  if (!swissMapsDir) {
    swissMapsDir = mkdtempSync(join(tmpdir(), 'swiss-maps-'));
    execFileSync('npm', ['pack', SWISS_MAPS, '--silent'], { cwd: swissMapsDir });
  }
  const archive = readdirSync(swissMapsDir).find((f) => f.endsWith('.tgz'));
  const dir = join(swissMapsDir, 'package', String(year));
  if (!existsSync(dir))
    execFileSync('tar', ['-xzf', archive, `package/${year}/municipalities.shp`,
      `package/${year}/municipalities.dbf`, `package/${year}/municipalities.shx`,
      `package/${year}/municipalities.prj`], { cwd: swissMapsDir });
  const out = join(swissMapsDir, `areas-${year}.json`);
  execFileSync(
    'npx',
    ['-y', 'mapshaper@0.8.17', '-i', join(dir, 'municipalities.shp'), '-each', 'a=this.area',
      '-filter-fields', 'id,a', '-o', out, 'format=json'],
    { stdio: 'ignore' }
  );
  const areas = new Map(JSON.parse(readFileSync(out, 'utf8')).map((r) => [Number(r.id), r.a]));
  areaCache.set(year, areas);
  return areas;
};

/* ───── mapping ───── */

const firstOf = (year) => `${year}-01-01`;

/**
 * The municipality of `target` (1 January) that a municipality of the tax year continues in.
 * Mutations in force on 1 January of the tax year are part of the tax year (its municipalities).
 * A number the tax data still lists after the BFS ended it (stale ESTV lists) is followed from the
 * mutation that ended it.
 */
const createResolver = (mutations, aliveOn) => {
  const endedBy = (id) =>
    mutations.filter((m) => m.transitions.has(id) && !m.transitions.get(id).has(id));

  const step = (id, successors, targetPopulation) => {
    if (successors.size === 1) return [...successors][0];
    // split: the successor with the largest population of the target year
    return [...successors].sort(
      (a, b) => (targetPopulation.get(b) ?? 0) - (targetPopulation.get(a) ?? 0) || a - b
    )[0];
  };

  return async (id, taxYear, targetYear, targetPopulation, events, stale = new Map()) => {
    const start = firstOf(taxYear);
    // the state of a future tax year is the state of today plus the approved mutations in force
    // on 1 January of the tax year (a new number such as Clairval 718, 2027, is a municipality of
    // the tax year before its date has passed)
    const alive = await aliveOn(taxYear);
    // mutations after `from` are applied (inclusive: the mutation that ended a stale number)
    let isAfterStart = (m) => m.date > start;
    if (!alive.has(id)) {
      const ended = endedBy(id).filter((m) => m.date <= start);
      if (ended.length === 0) throw new Error(`${id} (${taxYear}) is not a municipality of the BFS`);
      const { date } = ended.at(-1);
      events.push(`${id}: no longer a municipality on ${start} (ended ${date}), followed`);
      stale.set(id, date);
      isAfterStart = (m) => m.date >= date;
    }
    let current = id;
    for (const m of mutations) {
      if (!isAfterStart(m) || m.date > firstOf(targetYear)) continue;
      const successors = m.transitions.get(current);
      if (!successors || successors.has(current)) continue;
      if (successors.size > 1) events.push(`${current}: split ${[...successors]} (${m.date})`);
      current = step(current, successors, targetPopulation);
    }
    return current;
  };
};

/* ───── main ───── */

const taxYears = readdirSync(join(ROOT, 'data/parsed'), { withFileTypes: true })
  .filter((d) => d.isDirectory() && /^\d{4}$/.test(d.name))
  .map((d) => Number(d.name))
  .sort((a, b) => a - b);

const [historic, pending, population] = await Promise.all([
  loadMutations(),
  loadPendingMutations(),
  loadPopulation()
]);
const mutations = [...historic, ...pending].sort(
  (a, b) => a.date.localeCompare(b.date) || a.number - b.number
);
/** Municipalities in force on 1 January of a year (future years: today + approved mutations) */
const municipalitiesOf = async (year) => {
  if (firstOf(year) <= today) return new Set((await snapshot(firstOf(year))).keys());
  const ids = new Set((await snapshot(today)).keys());
  for (const m of pending) {
    if (m.date > firstOf(year)) continue;
    for (const [from, to] of m.transitions) {
      ids.delete(from);
      to.forEach((id) => ids.add(id));
    }
  }
  return ids;
};

const resolveId = createResolver(mutations, municipalitiesOf);

/**
 * Population per municipality of the tax year (BFS Bilanz, the sheet of a year is in the state of
 * its end): 1 January of the year; 31 December of the year before for municipalities that ended
 * or changed their territory during the year (e.g. Bellinzona 2.4.2017); after the table: its latest 31 December by number,
 * new numbers as the sum of the municipalities continuing in them
 */
const populationCache = new Map();
const populationOf = async (year) => {
  if (!populationCache.has(year)) {
    const values = new Map();
    const latest = population.december.get(population.stateYear);
    if (year > population.stateYear) {
      for (const [id, value] of latest) {
        const to = await resolveId(id, population.stateYear + 1, year, new Map(), []);
        if (to !== id) values.set(to, (values.get(to) ?? 0) + value);
      }
      latest.forEach((value, id) => values.set(id, value));
    }
    // the sheet of the year is in the boundaries of its end: a municipality whose territory
    // changes during the year (it absorbs others, e.g. Bellinzona 2.4.2017, or exchanges
    // territory, e.g. Lavertezzo 18.10.2020) has its year-end territory in column B
    const changedDuringYear = new Set(
      mutations
        .filter((m) => m.date > firstOf(year) && m.date < firstOf(year + 1))
        .flatMap((m) => [...m.transitions.values()].flatMap((to) => [...to]))
    );
    const january = population.january.get(year) ?? new Map();
    const before = population.december.get(year - 1) ?? new Map();
    before.forEach((value, id) => values.set(id, value));
    january.forEach((value, id) => {
      if (!(changedDuringYear.has(id) && before.has(id))) values.set(id, value);
    });
    populationCache.set(year, values);
  }
  return populationCache.get(year);
};

/** The municipality of `target` a number continues in after a date (exclusive) */
const forwardAfter = (id, date, target) => {
  let current = id;
  for (const m of mutations) {
    if (m.date <= date || m.date > firstOf(target)) continue;
    const successors = m.transitions.get(current);
    if (!successors || successors.has(current)) continue;
    current = [...successors].sort((a, b) => a - b)[0];
  }
  return current;
};

/**
 * Partial territory transfers after 1 January of the tax year up to the target: territory
 * exchanges of a municipality that continues (its successors contain itself), per receiving
 * target municipality the ceding numbers and dates (only between different targets)
 */
const territoryTransfers = (year, target) => {
  const territory = {};
  for (const m of mutations) {
    if (m.date <= firstOf(year) || m.date > firstOf(target)) continue;
    for (const [from, successors] of m.transitions) {
      if (!successors.has(from)) continue;
      for (const to of successors) {
        if (to === from) continue;
        const gainer = forwardAfter(to, m.date, target);
        if (gainer === forwardAfter(from, m.date, target)) continue;
        territory[gainer] = [...(territory[gainer] ?? []), [from, m.date]];
      }
    }
  }
  return territory;
};

for (const target of targets) {
  const targetIds = await municipalitiesOf(target);
  // population of the target municipalities (split successors): the latest population
  const targetPopulation = await populationOf(target);

  const years = {};
  const notes = [];
  const pendingUsed = pending.filter((m) => m.date <= firstOf(target) && m.date > today);
  for (const year of taxYears) {
    if (year > target) continue;
    const locations = JSON.parse(
      readFileSync(join(ROOT, `data/parsed/${year}/locations.json`), 'utf8')
    );
    const moved = {};
    const predecessors = new Map();
    const events = [];
    const staleIds = new Map();
    for (const { BfsID } of locations) {
      const to = await resolveId(BfsID, year, target, targetPopulation, events, staleIds);
      if (!targetIds.has(to)) throw new Error(`${year} ${BfsID} → ${to}: not a municipality of ${target}`);
      if (to !== BfsID) moved[BfsID] = to;
      predecessors.set(to, [...(predecessors.get(to) ?? []), BfsID]);
    }
    const missing = [...targetIds].filter((id) => !predecessors.has(id));
    if (missing.length) notes.push(`${year}: municipalities of ${target} without tax data: ${missing}`);
    if (events.length) notes.push(...events.map((e) => `${year}: ${e}`));

    // population of the predecessors of merged municipalities (1 January of the tax year) and the
    // representative predecessor (an example)
    const pop = await populationOf(year);
    const populationOfYear = {};
    const representative = {};
    for (const [to, from] of predecessors) {
      if (from.length < 2) continue;
      for (const id of from) if (pop.has(id)) populationOfYear[id] = pop.get(id);
      let basis = 'population';
      let weight = (id) => pop.get(id);
      if (from.some((id) => weight(id) === undefined)) {
        notes.push(`${year}: no population of ${from.filter((id) => !pop.has(id))} (→ ${to})`);
        basis = 'area';
        const areas = loadAreas(Math.min(year, 2026));
        weight = (id) => areas.get(id);
        if (from.some((id) => weight(id) === undefined)) {
          basis = 'number';
          weight = (id) => (id === to ? 1 : 0);
        }
      }
      const chosen = [...from].sort(
        (a, b) => weight(b) - weight(a) || (b === to) - (a === to) || a - b
      )[0];
      representative[to] = basis === 'population' ? chosen : [chosen, basis];
    }
    const territory = territoryTransfers(year, target);
    years[year] = {
      moved,
      representative,
      population: populationOfYear,
      ...(Object.keys(territory).length ? { territory } : {}),
      ...(staleIds.size ? { stale: Object.fromEntries(staleIds) } : {})
    };
  }

  const output = {
    target,
    generatedAt: today,
    sources: [
      `${AGV}/api/communes/mutations (BFS, Amtliches Gemeindeverzeichnis)`,
      ...(pendingUsed.length ? [`${AGV}/de/projects (approved, in force ${firstOf(target)})`] : []),
      `${population.source}, ${population.years[0]}-${population.stateYear}`,
      `${SWISS_MAPS} (BFS generalized boundaries, area fallback)`
    ],
    pending: pendingUsed.map((m) => m.names.join(', ')),
    notes,
    years
  };
  const file = join(ROOT, `data/parsed/continuity/${target}.json`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(output, null, 0).replace(/("\d{4}":\{"moved")/g, '\n$1') + '\n');
  const changed = Object.values(years).reduce((n, y) => n + Object.keys(y.moved).length, 0);
  console.log(
    `${file}: ${Object.keys(years).length} tax years → ${targetIds.size} municipalities of ${target}, ` +
      `${changed} moved numbers, ${notes.length} notes`
  );
  notes.forEach((note) => console.log(`  ${note}`));
}
if (swissMapsDir) rmSync(swissMapsDir, { recursive: true, force: true });
