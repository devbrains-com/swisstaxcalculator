/**
 * Names of the municipalities on the map: which ones are shown at a zoom and where.
 *
 * Every municipality has a priority (its population, a canton capital counts triple) and a label
 * point (pole of inaccessibility of its land, see scripts/geo/build-labels.mjs). The larger the
 * map is drawn, the lower the priority a name needs; names are then placed greedily, most
 * important first, and a name that would touch one already placed (or a pin) is left out.
 * Pure functions without the DOM: the renderer measures the text and draws.
 */

/** x0, y0, x1, y1 in screen px */
export type Box = [number, number, number, number];

/** Canton capitals (BFS numbers): shown earlier and larger than their population says */
export const cantonCapitals: ReadonlySet<number> = new Set([
  261, // Zürich
  351, // Bern
  1061, // Luzern
  1201, // Altdorf
  1372, // Schwyz
  1407, // Sarnen
  1509, // Stans
  1632, // Glarus
  1711, // Zug
  2196, // Fribourg
  2601, // Solothurn
  2701, // Basel
  2829, // Liestal
  2939, // Schaffhausen
  3001, // Herisau
  3101, // Appenzell
  3203, // St. Gallen
  3901, // Chur
  4001, // Aarau
  4566, // Frauenfeld
  5002, // Bellinzona
  5586, // Lausanne
  6266, // Sion
  6458, // Neuchâtel
  6621, // Genève
  6711 // Delémont
]);

/** Priority of a name: the population, a canton capital counts triple */
export const labelPriority = (bfs: number, population: number) =>
  population * (cantonCapitals.has(bfs) ? 3 : 1);

/** Larger type: cities and canton capitals */
export const isMajorPlace = (bfs: number, population: number) =>
  population >= 50000 || cantonCapitals.has(bfs);

/**
 * Lowest priority shown when one reference unit (about 350 m) is `density` screen px on a map
 * `width` px wide. The full view of a desktop map (density about 1.3) shows the cities and most
 * canton capitals, every doubling of the zoom roughly a sixth of that, the closest zoom nearly
 * every name. A phone shows the five largest cities at the full view (the cap); a narrow map
 * counts as somewhat denser, so a phone zoomed in to a region names more than the few cities
 * the density alone would allow.
 */
export const labelThreshold = (density: number, width = 900) => {
  const effective = Math.max(density, 0.01) * Math.sqrt(Math.max(1, 900 / Math.max(width, 1)));
  return Math.min(130000, 60000 * Math.pow(1.3 / effective, 2.6));
};

export interface LabelCandidate {
  id: number;
  /** Centre of the text, screen px */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Shown even if it touches another name (home, compared places) */
  forced?: boolean;
}

export interface PlaceOptions {
  /** Areas no name may cover (pins, controls) */
  reserved?: Box[];
  /** Visible area: a name must lie completely inside */
  bounds: Box;
  /** Space kept free around every name, px */
  padding?: number;
}

const intersects = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/**
 * Greedy placement in the given order (most important first; forced ones should come first):
 * returns the ids that are shown, in that order. A forced name is always shown; the others must
 * fit completely inside the bounds and must not touch a reserved area or a name placed before.
 * A uniform grid keeps the collision test cheap with hundreds of names.
 */
export const placeLabels = (candidates: Iterable<LabelCandidate>, options: PlaceOptions) => {
  const { bounds, reserved = [], padding = 2 } = options;
  const cell = 64;
  const grid = new Map<number, Box[]>();
  const keysOf = (box: Box) => {
    const keys: number[] = [];
    const cx0 = Math.floor(box[0] / cell);
    const cx1 = Math.floor(box[2] / cell);
    const cy0 = Math.floor(box[1] / cell);
    const cy1 = Math.floor(box[3] / cell);
    for (let cx = cx0; cx <= cx1; cx++)
      for (let cy = cy0; cy <= cy1; cy++) keys.push((cx + 1000) * 4096 + (cy + 1000));
    return keys;
  };
  const add = (box: Box) => {
    for (const key of keysOf(box)) {
      const list = grid.get(key);
      if (list) list.push(box);
      else grid.set(key, [box]);
    }
  };
  const collides = (box: Box) =>
    keysOf(box).some((key) => grid.get(key)?.some((other) => intersects(box, other)));
  reserved.forEach(add);

  const shown: number[] = [];
  for (const label of candidates) {
    const halfW = label.width / 2 + padding;
    const halfH = label.height / 2 + padding;
    const box: Box = [label.x - halfW, label.y - halfH, label.x + halfW, label.y + halfH];
    if (!label.forced) {
      const outside =
        box[0] < bounds[0] || box[1] < bounds[1] || box[2] > bounds[2] || box[3] > bounds[3];
      if (outside || collides(box)) continue;
    }
    add(box);
    shown.push(label.id);
  }
  return shown;
};
