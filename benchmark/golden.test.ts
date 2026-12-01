import { existsSync, readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { expect, test } from 'vitest';
import { createBenchmarkInputs } from './inputs';
import { calculateTaxes } from '~/lib/taxes';

/**
 * Golden master: the complete results of 3'000 representative inputs (incl. gross / net incomes
 * with deductions) must not change during refactorings. Regenerate with GOLDEN_UPDATE=1 only for
 * intended changes of the calculation.
 */
const goldenPath = path.resolve('./benchmark/golden.json');

const summarize = async () =>
  Promise.all(
    createBenchmarkInputs(3000, 7).map(async (input) => {
      const r = await calculateTaxes(input);
      return [
        r.taxesIncomeCanton,
        r.taxesIncomeCity,
        r.taxesIncomeChurch,
        r.taxesFortuneCanton,
        r.taxesFortuneCity,
        r.taxesFortuneChurch,
        r.taxesIncomeBund,
        r.taxesPersonnel,
        r.taxesTotal,
        r.taxesCredit,
        r.details.taxableIncomeCanton,
        r.details.taxableIncomeBund,
        r.details.taxableFortuneCanton
      ];
    })
  );

test('golden master of 3000 representative calculations', async () => {
  const results = await summarize();
  if (process.env.GOLDEN_UPDATE === '1' || !existsSync(goldenPath)) {
    writeFileSync(goldenPath, JSON.stringify(results));
  }
  const golden = JSON.parse(readFileSync(goldenPath).toString()) as number[][];
  const mismatches = results
    .map((r, i) => ({ i, r, g: golden[i] }))
    .filter(({ r, g }) => JSON.stringify(r) !== JSON.stringify(g));
  expect(mismatches.slice(0, 5)).toEqual([]);
}, 120_000);
