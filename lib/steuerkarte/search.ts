import type { PreparedLocations } from './model';

/** Postal code index: rows of [plz, locality, bfs], sorted by postal code */
export interface PlzIndex {
  year: number;
  source: string;
  rows: [plz: number, locality: string, bfs: number][];
}

export interface Suggestion {
  bfs: number;
  /** Column index of the municipality */
  index: number;
  /** Municipality name without canton suffix */
  name: string;
  canton: string;
  /** Matched part of the name (start, end) for highlighting */
  match?: [number, number];
  /** Postal code and locality the suggestion was found by */
  plz?: number;
  locality?: string;
}

/** Lower case without diacritics (same length as the input, so match positions stay valid) */
export const normalize = (text: string) => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const keysOf = new WeakMap<PreparedLocations, string[]>();
const searchKeys = (locations: PreparedLocations) => {
  let keys = keysOf.get(locations);
  if (!keys) keysOf.set(locations, (keys = locations.display.map(normalize)));
  return keys;
};

const isWordStart = (key: string, position: number) =>
  position === 0 || /[\s\-/.(']/.test(key[position - 1]);

/**
 * Suggestions for a municipality name, a postal code ("8050") or a locality ("Werdenberg").
 * Names starting with the query come first (short names first), then word starts, then any
 * position; localities of the postal code index fill up the rest.
 */
export const searchLocations = (
  query: string,
  locations: PreparedLocations,
  plz?: PlzIndex,
  limit = 8
): Suggestion[] => {
  const q = normalize(query.trim());
  if (!q) return [];
  const suggestion = (index: number, extra: Partial<Suggestion> = {}): Suggestion => ({
    bfs: locations.bfs[index],
    index,
    name: locations.display[index],
    canton: locations.canton[index],
    ...extra
  });

  const digits = q.match(/^(\d{1,4})\b\s*(.*)$/);
  if (digits) {
    if (!plz) return [];
    const result: Suggestion[] = [];
    const seen = new Set<string>();
    const rest = digits[2];
    for (const [code, locality, bfs] of plz.rows) {
      if (!String(code).startsWith(digits[1])) continue;
      const index = locations.indexByBfs.get(bfs);
      if (index === undefined) continue;
      if (
        rest &&
        !normalize(locality).includes(rest) &&
        !searchKeys(locations)[index].includes(rest)
      ) {
        continue;
      }
      const key = `${code}/${bfs}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(suggestion(index, { plz: code, locality }));
      if (result.length >= limit) break;
    }
    return result;
  }

  const keys = searchKeys(locations);
  const scored: { index: number; score: number; position: number }[] = [];
  keys.forEach((key, index) => {
    const position = key.indexOf(q);
    if (position < 0) return;
    let wordStart = position;
    // prefer a later word start over an earlier match inside a word
    if (!isWordStart(key, position)) {
      let next = key.indexOf(q, position + 1);
      while (next >= 0 && !isWordStart(key, next)) next = key.indexOf(q, next + 1);
      if (next >= 0) wordStart = next;
    }
    const score = wordStart === 0 ? 0 : isWordStart(key, wordStart) ? 1 : 2;
    scored.push({ index, score, position: wordStart });
  });
  scored.sort(
    (a, b) =>
      a.score - b.score ||
      keys[a.index].length - keys[b.index].length ||
      locations.nameRank[a.index] - locations.nameRank[b.index]
  );
  const result = scored
    .slice(0, limit)
    .map(({ index, position }) => suggestion(index, { match: [position, position + q.length] }));

  // localities that are not municipalities themselves ("Werdenberg" -> Grabs)
  if (plz && result.length < limit && q.length >= 3) {
    const seen = new Set(result.map((s) => s.bfs));
    for (const [code, locality, bfs] of plz.rows) {
      if (result.length >= limit) break;
      if (seen.has(bfs) || !normalize(locality).startsWith(q)) continue;
      const index = locations.indexByBfs.get(bfs);
      if (index === undefined) continue;
      seen.add(bfs);
      result.push(suggestion(index, { plz: code, locality }));
    }
  }
  return result;
};
