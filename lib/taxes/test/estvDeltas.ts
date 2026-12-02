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

/**
 * Checks the differences of a reference set against the pinned ones. Update mode pins the
 * differences of the run, but writes the file only after a complete run of the set (all groups
 * tested, no failure), so a filtered or failing run can not replace the pins of other cases.
 * A difference can only be pinned if it is allowed: explained by a documented rule and not of a
 * component documented as equal to ESTV.
 */
export const createDeltaCheck = (suite: string, file: string, groups: string[]) => {
  const pinned = loadDeltas(suite, file);
  const fresh: Deltas = {};
  const completed = new Set<string>();
  let failed = false;
  let inventoryOk = false;

  return {
    /** true if the difference is accepted */
    accept(key: string, component: string, diff: number, allowed: boolean) {
      if (diff !== 0 && !allowed) return false;
      if (isDeltasUpdate) {
        if (diff !== 0) (fresh[key] ??= {})[component] = diff;
        return true;
      }
      return diff === pinnedDelta(pinned, key, component);
    },
    /** result of the inventory check of the set (required before pins are written) */
    inventory(ok: boolean) {
      inventoryOk = ok;
      if (!ok) failed = true;
    },
    groupDone(group: string, ok: boolean) {
      completed.add(group);
      if (!ok) failed = true;
    },
    /** afterAll: writes the pins of a complete, successful update run */
    save() {
      if (!isDeltasUpdate) return;
      const complete = inventoryOk && groups.every((g) => completed.has(g));
      if (!complete || failed) {
        throw new Error(
          `Deltas ${suite}/${file} not written: ${failed ? 'failing' : 'incomplete'} run ` +
            '(run the whole suite with ESTV_DELTAS_UPDATE=1 and review the diff of the pins)'
        );
      }
      saveDeltas(suite, file, fresh);
    }
  };
};
