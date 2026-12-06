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
 *   - permanent resident population per municipality and year: BFS STATPOP, PxWeb table
 *     px-x-0102010000_101 (2010 onwards, in the municipality state of its latest year)
 *   - areas of the municipalities of a year: generalized boundaries of the BFS (GEOSTAT), npm package
 *     swiss-maps (as scripts/geo/build-geometry.sh)
 *
 * Rules (docs/tax-years.md, «Municipality continuity»):
 *   - merger / incorporation (many → one): every predecessor maps to the new municipality
 *   - territory exchange: both municipalities keep their number (the municipality stays itself)
 *   - change of canton with a new number (Moutier 700 BE → 6831 JU, 2026): old → new number
 *   - split into several municipalities (none since 2009): the successor with the largest population
 *   - representative of a target municipality with several predecessors in year Y (one tax value of
 *     Y on the geometry of G): the predecessor with the largest permanent resident population in
 *     Y (STATPOP), if not all predecessors are in the table (merged before its latest year) the one
 *     with the largest area in the geometry of Y; ties: the predecessor keeping the number.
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
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const AGV = 'https://www.agvchapp.bfs.admin.ch';
const STATPOP =
  'https://www.pxweb.bfs.admin.ch/api/v1/de/px-x-0102010000_101/px-x-0102010000_101.px';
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

/** Permanent resident population per BFS number and year (2010 to the latest year of the table) */
const loadPopulation = async () => {
  const meta = JSON.parse(await get(STATPOP));
  const [yearVar, placeVar, typeVar, nationVar, sexVar, ageVar] = meta.variables;
  const places = placeVar.values.filter((code) => /^\d{4}$/.test(code));
  const query = {
    query: [
      [yearVar, yearVar.values],
      [placeVar, places],
      [typeVar, ['1']],
      [nationVar, ['-99999']],
      [sexVar, ['-99999']],
      [ageVar, ['-99999']]
    ].map(([variable, values]) => ({ code: variable.code, selection: { filter: 'item', values } })),
    response: { format: 'json-stat2' }
  };
  const response = await fetch(STATPOP, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(query)
  });
  if (!response.ok) throw new Error(`BFS PxWeb: ${response.status}`);
  const data = await response.json();
  const years = Object.keys(data.dimension[yearVar.code].category.index).map(Number);
  const placeIndex = data.dimension[placeVar.code].category.index;
  const [, nPlaces] = data.size;
  const byYear = new Map(years.map((y) => [y, new Map()]));
  years.forEach((year, yi) => {
    for (const [code, pi] of Object.entries(placeIndex)) {
      const value = data.value[yi * nPlaces + pi];
      if (Number(code) !== 8100 && value !== null) byYear.get(year).set(Number(code), value);
    }
  });
  return { years, byYear, stateYear: years.at(-1) };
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
const createResolver = (mutations, population) => {
  const endedBy = (id) =>
    mutations.filter((m) => m.transitions.has(id) && !m.transitions.get(id).has(id));

  const step = (id, successors, targetPopulation) => {
    if (successors.size === 1) return [...successors][0];
    // split: the successor with the largest population of the target year
    return [...successors].sort(
      (a, b) => (targetPopulation.get(b) ?? 0) - (targetPopulation.get(a) ?? 0) || a - b
    )[0];
  };

  return async (id, taxYear, targetYear, targetPopulation, events) => {
    const start = firstOf(taxYear);
    // the state of a future tax year is the state of today plus the approved mutations
    const alive = await snapshot(start <= today ? start : today);
    const pendingEnd = mutations.some(
      (m) => m.pending && m.date <= start && m.transitions.has(id) && !m.transitions.get(id).has(id)
    );
    // mutations after `from` are applied (inclusive: the mutation that ended a stale number)
    let isAfterStart = (m) => m.date > start;
    if (!alive.has(id) || pendingEnd) {
      const ended = endedBy(id).filter((m) => m.date <= start);
      if (ended.length === 0) throw new Error(`${id} (${taxYear}) is not a municipality of the BFS`);
      const { date } = ended.at(-1);
      events.push(`${id}: no longer a municipality on ${start} (ended ${date}), followed`);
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
const resolveId = createResolver(mutations, population);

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

const populationOf = (year) =>
  population.byYear.get(Math.min(Math.max(year, population.years[0]), population.stateYear));

for (const target of targets) {
  const targetIds = await municipalitiesOf(target);
  // population of the target municipalities: sum over the table state (latest STATPOP year)
  const targetPopulation = new Map();
  const tableEvents = [];
  for (const [id, value] of populationOf(population.stateYear)) {
    // population at the end of the year: the municipalities in force on 1 January after it
    const to = await resolveId(id, population.stateYear + 1, target, new Map(), tableEvents);
    targetPopulation.set(to, (targetPopulation.get(to) ?? 0) + value);
  }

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
    for (const { BfsID } of locations) {
      const to = await resolveId(BfsID, year, target, targetPopulation, events);
      if (!targetIds.has(to)) throw new Error(`${year} ${BfsID} → ${to}: not a municipality of ${target}`);
      if (to !== BfsID) moved[BfsID] = to;
      predecessors.set(to, [...(predecessors.get(to) ?? []), BfsID]);
    }
    const missing = [...targetIds].filter((id) => !predecessors.has(id));
    if (missing.length) notes.push(`${year}: municipalities of ${target} without tax data: ${missing}`);
    if (events.length) notes.push(...events.map((e) => `${year}: ${e}`));

    // representative predecessor of merged municipalities
    const representative = {};
    // population at the end of the year before (31 December, the state of 1 January)
    const pop = populationOf(year - 1);
    for (const [to, from] of predecessors) {
      if (from.length < 2) continue;
      let basis = 'population';
      let weight = (id) => pop.get(id);
      if (from.some((id) => weight(id) === undefined)) {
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
    years[year] = { moved, representative };
  }

  const output = {
    target,
    generatedAt: today,
    sources: [
      `${AGV}/api/communes/mutations (BFS, Amtliches Gemeindeverzeichnis)`,
      ...(pendingUsed.length ? [`${AGV}/de/projects (approved, in force ${firstOf(target)})`] : []),
      `${STATPOP} (BFS STATPOP ${population.years[0]}-${population.stateYear})`,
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
