#!/usr/bin/env node
/**
 * Adds what the municipality names on the map need to public/geo/ch-<year>.topo.json:
 * per municipality the population (priority of the name) and the point the name is placed on.
 *
 *   properties.p  permanent resident population (BFS STATPOP, latest year in PxWeb table
 *                 px-x-0102010000_101), rounded to two significant digits (it only ranks the
 *                 names, the rounding saves 3 KB gzip), 0 if unknown
 *   properties.l  label point [x, y] in the quantized coordinates of the topology: the pole of
 *                 inaccessibility of the land part (the lakes cut out; municipality polygons
 *                 include the lake surface), i.e. the point farthest inside, not the centroid
 *
 * Run after build-geometry.sh (which calls it); can be run again on its own.
 * Usage: node scripts/geo/build-labels.mjs [year]
 * Needs: network access to www.pxweb.bfs.admin.ch, topojson-client (dependency of the page).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { feature } from 'topojson-client';

const YEAR = Number(process.argv[2] ?? 2026);
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const FILE = resolve(ROOT, `public/geo/ch-${YEAR}.topo.json`);
const TABLE = 'https://www.pxweb.bfs.admin.ch/api/v1/de/px-x-0102010000_101/px-x-0102010000_101.px';

/**
 * Municipalities of the map year that are newer than the population table, or that absorbed
 * others after it: the sum of all municipalities of the table that continue in them (BFS
 * mutations, data/parsed/continuity/<year>.json of scripts/geo/build-continuity.mjs). Without
 * that file: the fixed list below (2026).
 */
const MERGED = {
  2026: {
    2056: [2016, 2027], // Fétigny-Ménières = Fétigny + Ménières
    6831: [700] // Moutier (JU) = Moutier (BE)
  }
};

/** Population per municipality of the map year from the population of the table state */
const populationOfMapYear = (population, tableYear, ids) => {
  const file = resolve(ROOT, `data/parsed/continuity/${YEAR}.json`);
  let moved;
  try {
    moved = JSON.parse(readFileSync(file, 'utf8')).years[String(tableYear)]?.moved;
  } catch {
    moved = undefined;
  }
  if (!moved) {
    const merged = MERGED[YEAR] ?? {};
    return (id) =>
      population.get(id) ??
      merged[id]?.reduce((sum, predecessor) => sum + (population.get(predecessor) ?? 0), 0);
  }
  const sums = new Map();
  for (const [id, value] of population) {
    const to = moved[id] ?? id;
    if (ids.has(to)) sums.set(to, (sums.get(to) ?? 0) + value);
  }
  return (id) => sums.get(id);
};

const loadPopulation = async () => {
  const meta = await (await fetch(TABLE)).json();
  const [yearVar, placeVar, typeVar, nationVar, sexVar, ageVar] = meta.variables;
  const year = yearVar.values.at(-1);
  const places = placeVar.values.filter((code) => /^\d{4}$/.test(code));
  const query = {
    query: [
      [yearVar, [year]],
      [placeVar, places],
      [typeVar, ['1']], // permanent resident population
      [nationVar, ['-99999']],
      [sexVar, ['-99999']],
      [ageVar, ['-99999']]
    ].map(([variable, values]) => ({
      code: variable.code,
      selection: { filter: 'item', values }
    })),
    response: { format: 'json-stat2' }
  };
  const response = await fetch(TABLE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(query)
  });
  if (!response.ok) throw new Error(`BFS PxWeb: ${response.status}`);
  const data = await response.json();
  const index = data.dimension[placeVar.code].category.index;
  const population = new Map();
  for (const [code, i] of Object.entries(index)) {
    const value = data.value[i];
    if (Number(code) !== 8100 && value !== null) population.set(Number(code), value);
  }
  return { year, population };
};

/** Two significant digits: 440935 -> 440000, 87 -> 87 */
const roughly = (value) => {
  if (value < 100) return value;
  const unit = 10 ** (Math.floor(Math.log10(value)) - 1);
  return Math.round(value / unit) * unit;
};

/* ───── pole of inaccessibility (polylabel, Mapbox, ISC), the lakes as holes ───── */

const pointInRing = ([x, y], ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

const segmentDistanceSq = ([px, py], [ax, ay], [bx, by]) => {
  let x = ax;
  let y = ay;
  let dx = bx - x;
  let dy = by - y;
  if (dx !== 0 || dy !== 0) {
    const t = ((px - x) * dx + (py - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) {
      x = bx;
      y = by;
    } else if (t > 0) {
      x += dx * t;
      y += dy * t;
    }
  }
  dx = px - x;
  dy = py - y;
  return dx * dx + dy * dy;
};

/** Signed distance to the border of polygon minus lakes: positive inside */
const signedDistance = (point, polygon, lakes) => {
  let inside = false;
  let min = Infinity;
  const visit = (ring) => {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      min = Math.min(min, segmentDistanceSq(point, ring[i], ring[j]));
    }
  };
  polygon.forEach((ring) => {
    if (pointInRing(point, ring)) inside = !inside;
    visit(ring);
  });
  for (const lake of lakes) {
    let inLake = false;
    lake.forEach((ring) => {
      if (pointInRing(point, ring)) inLake = !inLake;
      visit(ring);
    });
    if (inLake) inside = false;
  }
  return (inside ? 1 : -1) * Math.sqrt(min);
};

const bboxOf = (rings) => {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const ring of rings)
    for (const [x, y] of ring) {
      box[0] = Math.min(box[0], x);
      box[1] = Math.min(box[1], y);
      box[2] = Math.max(box[2], x);
      box[3] = Math.max(box[3], y);
    }
  return box;
};

const overlaps = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

const polylabel = (polygon, lakes, precision) => {
  const [x0, y0, x1, y1] = bboxOf([polygon[0]]);
  const cellSize = Math.min(x1 - x0, y1 - y0);
  const cell = (x, y, h) => {
    const d = signedDistance([x, y], polygon, lakes);
    return { x, y, h, d, max: d + h * Math.SQRT2 };
  };
  // centroid of the outer ring as the first guess
  let best = cell((x0 + x1) / 2, (y0 + y1) / 2, 0);
  if (cellSize === 0) return best;
  const queue = [];
  let h = cellSize / 2;
  for (let x = x0; x < x1; x += cellSize)
    for (let y = y0; y < y1; y += cellSize) queue.push(cell(x + h, y + h, h));
  while (queue.length) {
    // the most promising cell first (the queue stays small, a sort is enough)
    let top = 0;
    for (let i = 1; i < queue.length; i++) if (queue[i].max > queue[top].max) top = i;
    const current = queue.splice(top, 1)[0];
    if (current.d > best.d) best = current;
    if (current.max - best.d <= precision) continue;
    h = current.h / 2;
    queue.push(
      cell(current.x - h, current.y - h, h),
      cell(current.x + h, current.y - h, h),
      cell(current.x - h, current.y + h, h),
      cell(current.x + h, current.y + h, h)
    );
  }
  return best;
};

/* ───── main ───── */

const topology = JSON.parse(readFileSync(FILE, 'utf8'));
const { population, year } = await loadPopulation();
const lakes = feature(topology, topology.objects.lakes).features.flatMap((lake) =>
  (lake.geometry.type === 'Polygon' ? [lake.geometry.coordinates] : lake.geometry.coordinates).map(
    (polygon) => ({ polygon, box: bboxOf(polygon) })
  )
);
const { scale, translate } = topology.transform;
const quantize = ([x, y]) => [
  Math.round((x - translate[0]) / scale[0]),
  Math.round((y - translate[1]) / scale[1])
];

const municipalities = feature(topology, topology.objects.municipalities).features;
const populationOf = populationOfMapYear(
  population,
  Number(year),
  new Set(municipalities.map((municipality) => Number(municipality.id)))
);
const missing = [];
const started = Date.now();
municipalities.forEach((municipality, i) => {
  const id = Number(municipality.id);
  const p = populationOf(id);
  if (p === undefined) missing.push(id);
  const { type, coordinates } = municipality.geometry;
  const polygons = type === 'Polygon' ? [coordinates] : coordinates;
  let best;
  for (const polygon of polygons) {
    const box = bboxOf([polygon[0]]);
    const near = lakes.filter((lake) => overlaps(lake.box, box)).map((lake) => lake.polygon);
    const candidate = polylabel(polygon, near, 25);
    if (!best || candidate.d > best.d) best = candidate;
  }
  topology.objects.municipalities.geometries[i].properties = {
    p: roughly(p ?? 0),
    l: quantize([best.x, best.y])
  };
});

writeFileSync(FILE, JSON.stringify(topology));
console.log(
  `${FILE}: population ${year} (BFS STATPOP), ${municipalities.length} label points in ${
    Date.now() - started
  } ms; without population: ${missing.join(', ') || 'none'}`
);
