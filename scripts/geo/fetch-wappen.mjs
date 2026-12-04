// Downloads the coats of arms of the 26 cantons: public/wappen/<canton>.svg
//
// Source: Wikimedia Commons, series "Wappen <Kanton> matt.svg" (public domain: official
// coats of arms of Swiss public bodies). The script refuses any file that is not marked as
// public domain and writes the sources to public/wappen/SOURCES.md.
//
// Usage: node scripts/geo/fetch-wappen.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cantons = {
  zh: 'Zürich',
  be: 'Bern',
  lu: 'Luzern',
  ur: 'Uri',
  sz: 'Schwyz',
  ow: 'Obwalden',
  nw: 'Nidwalden',
  gl: 'Glarus',
  zg: 'Zug',
  fr: 'Freiburg',
  so: 'Solothurn',
  bs: 'Basel-Stadt',
  bl: 'Basel-Landschaft',
  sh: 'Schaffhausen',
  ar: 'Appenzell Ausserrhoden',
  ai: 'Appenzell Innerrhoden',
  sg: 'St. Gallen',
  gr: 'Graubünden',
  ag: 'Aargau',
  tg: 'Thurgau',
  ti: 'Tessin',
  vd: 'Waadt',
  vs: 'Wallis',
  ne: 'Neuenburg',
  ge: 'Genf',
  ju: 'Jura'
};

const out = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'wappen');
const headers = { 'User-Agent': 'geo-asset-build/1.0 (static asset fetch)' };
const title = (name) => `File:Wappen ${name} matt.svg`;

const api = new URL('https://commons.wikimedia.org/w/api.php');
api.search = new URLSearchParams({
  action: 'query',
  format: 'json',
  prop: 'imageinfo',
  iiprop: 'url|extmetadata',
  titles: Object.values(cantons).map(title).join('|')
}).toString();
const response = await fetch(api, { headers });
if (!response.ok) throw new Error(`Commons API: ${response.status}`);
const pages = Object.values((await response.json()).query.pages);
const byTitle = new Map(pages.map((page) => [page.title, page.imageinfo?.[0]]));

mkdirSync(out, { recursive: true });
const sources = [
  '# Kantonswappen',
  '',
  'Quelle: Wikimedia Commons, gemeinfrei (Public Domain). Erzeugt mit `scripts/geo/fetch-wappen.mjs`.',
  ''
];
for (const [code, name] of Object.entries(cantons)) {
  const info = byTitle.get(title(name));
  if (!info) throw new Error(`${title(name)} not found`);
  const license = info.extmetadata?.LicenseShortName?.value;
  if (license !== 'Public domain') throw new Error(`${title(name)}: unexpected license ${license}`);
  const file = await fetch(info.url, { headers });
  if (!file.ok) throw new Error(`${info.url}: ${file.status}`);
  const svg = await file.text();
  if (!svg.includes('<svg')) throw new Error(`${info.url} is not an SVG`);
  writeFileSync(join(out, `${code}.svg`), svg);
  sources.push(`- ${code}.svg: ${name}, ${info.descriptionurl} (${license})`);
  console.log(`${code}.svg ${svg.length} bytes`);
  await new Promise((resolve) => setTimeout(resolve, 150));
}
writeFileSync(join(out, 'SOURCES.md'), sources.join('\n') + '\n');
