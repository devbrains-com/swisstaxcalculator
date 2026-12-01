import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import path from 'path';

/**
 * Exact accepted differences (ours - ESTV) per reference case and component. Every difference to
 * the ESTV calculator must be pinned here (default 0), so any change of a result, also one inside
 * a documented range, fails the tests. The reasons are documented in docs/estv-differences.md and,
 * for the law applied, checked by the rules of estvKnownDeviations.ts.
 *
 * Update after an intended change: ESTV_DELTAS_UPDATE=1 npx vitest run lib/taxes/test/estv
 */
export type Deltas = Record<string, Record<string, number>>;

const basePath = path.resolve('./lib/taxes/test/estvDeltas/');
const deltasPath = (suite: string, file: string) => path.join(basePath, suite, file);

export const isDeltasUpdate = process.env.ESTV_DELTAS_UPDATE === '1';

export const loadDeltas = (suite: string, file: string): Deltas => {
  const filePath = deltasPath(suite, file);
  return existsSync(filePath) ? JSON.parse(readFileSync(filePath).toString()) : {};
};

export const saveDeltas = (suite: string, file: string, deltas: Deltas) => {
  const filePath = deltasPath(suite, file);
  mkdirSync(path.dirname(filePath), { recursive: true });
  const sorted = Object.fromEntries(
    Object.keys(deltas)
      .sort()
      .map((k) => [k, deltas[k]])
  );
  writeFileSync(filePath, JSON.stringify(sorted, null, 1) + '\n');
};

/** The pinned difference of a case and component (0 if not pinned) */
export const pinnedDelta = (deltas: Deltas, caseName: string, component: string) =>
  deltas[caseName]?.[component] ?? 0;

/** Rounded to Rappen (amounts are francs, taxable amounts may have Rappen) */
export const deltaOf = (ours: number, estv: number) => Math.round((ours - estv) * 100) / 100;
