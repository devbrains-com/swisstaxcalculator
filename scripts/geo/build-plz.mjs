// Builds the postal code search index of the Steuerkarte: public/geo/plz-<year>.json
//
// Source: swisstopo "Amtliches Ortschaftenverzeichnis" (official directory of localities with
// postal code and municipality, updated monthly, open government data):
// https://www.swisstopo.admin.ch/de/amtliches-ortschaftenverzeichnis
//
// Output: { year, source, rows: [[plz, locality, bfs], ...] } sorted by postal code; a postal
// code that spans several municipalities has one row per municipality (largest share of
// addresses first). Only municipalities of the tax year are kept (no Liechtenstein).
//
// Usage: node scripts/geo/build-plz.mjs [year]   (needs unzip)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const year = Number(process.argv[2] ?? 2026);
const url =
  'https://data.geo.admin.ch/ch.swisstopo-vd.ortschaftenverzeichnis_plz/ortschaftenverzeichnis_plz/ortschaftenverzeichnis_plz_2056.csv.zip';
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(root, 'public', 'geo', `plz-${year}.json`);

const known = new Set(
  JSON.parse(
    readFileSync(join(root, 'data', 'parsed', String(year), 'locations.json'), 'utf8')
  ).map((location) => location.BfsID)
);

const work = mkdtempSync(join(tmpdir(), 'plz-'));
let csv;
try {
  const zip = join(work, 'plz.zip');
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Download failed: ${response.status}`);
  writeFileSync(zip, Buffer.from(await response.arrayBuffer()));
  csv = execFileSync('unzip', ['-p', zip, '*.csv'], { maxBuffer: 64 * 1024 * 1024 }).toString(
    'utf8'
  );
} finally {
  rmSync(work, { recursive: true, force: true });
}

const [header, ...lines] = csv.replace(/^﻿/, '').split(/\r?\n/).filter(Boolean);
const columns = header.split(';');
const col = (name) => {
  const index = columns.indexOf(name);
  if (index < 0) throw new Error(`Column ${name} is missing (${header})`);
  return index;
};
const [cName, cPlz, cBfs, cShare] = ['Ortschaftsname', 'PLZ4', 'BFS-Nr', 'Adressenanteil'].map(col);

// one row per postal code and municipality: the locality with the largest share of addresses
const byKey = new Map();
const unknown = new Set();
for (const line of lines) {
  const fields = line.split(';');
  const plz = Number(fields[cPlz]);
  const bfs = Number(fields[cBfs]);
  if (!known.has(bfs)) {
    unknown.add(bfs);
    continue;
  }
  const share = Number.parseFloat(fields[cShare]);
  // "Lausanne 25" (post office numbers) -> "Lausanne"
  const locality = fields[cName].replace(/ \d+$/, '');
  const key = `${plz}/${bfs}`;
  const row = byKey.get(key);
  if (!row || share > row.share) byKey.set(key, { plz, locality, bfs, share });
}
const rows = [...byKey.values()]
  .sort((a, b) => a.plz - b.plz || b.share - a.share || a.bfs - b.bfs)
  .map((row) => [row.plz, row.locality, row.bfs]);

const covered = new Set(rows.map((row) => row[2]));
const missing = [...known].filter((bfs) => !covered.has(bfs));
writeFileSync(
  out,
  JSON.stringify({ year, source: 'swisstopo, Amtliches Ortschaftenverzeichnis', rows })
);
console.log(`${out}: ${rows.length} rows, ${new Set(rows.map((row) => row[0])).size} postal codes`);
console.log(
  `Municipalities of other years or countries skipped: ${[...unknown].join(', ') || '-'}`
);
console.log(`Municipalities of ${year} without postal code: ${missing.join(', ') || '-'}`);
