import { existsSync, readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { expect, test } from 'vitest';
import { createBenchmarkInputs } from './inputs';
import { calculateTaxes, calculateTaxesBatch } from '~/lib/taxes';
import { ProgressionResult, TaxInput, TaxResult } from '~/lib/taxes/typesClient';

/**
 * Golden master: the public results of 3'000 representative inputs (taxes, taxable amounts,
 * deductions, gross / net details, progression of every 50th input) must not change during
 * refactorings. Regenerate with GOLDEN_UPDATE=1 only for intended changes of the calculation.
 */
const goldenPath = path.resolve('./benchmark/golden.json');
const count = 3000;

const round = (value: number) => Math.round(value * 100) / 100;

const summarize = (r: TaxResult) => [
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
  r.taxesTotalNet,
  r.details.taxableIncomeCanton,
  r.details.taxableIncomeBund,
  r.details.taxableFortuneCanton,
  r.details.netIncomeCanton,
  r.details.deductionsIncome.map((d) => [d.id, d.amountCanton, d.amountBund]),
  r.details.deductionsFortune.map((d) => [d.id, d.amountCanton]),
  (r.details.grossNetDetails ?? []).map((d) => Object.values(d)),
  r.progression
    ? Object.entries(r.progression as Record<string, ProgressionResult | undefined>).map(
        ([name, p]) => [
          name,
          p?.currentBracketIndex,
          p?.brackets.map((b) => [
            round(b.lowerBound),
            round(b.percent),
            round(b.amountInBracket),
            round(b.taxInBracket)
          ])
        ]
      )
    : null
];

const inputs = (): TaxInput[] =>
  createBenchmarkInputs(count, 7).map((input, i) =>
    i % 50 === 0 && input.calculationType === 'incomeAndWealth'
      ? { ...input, includeProgression: true }
      : input
  );

test(`golden master of ${count} representative calculations`, async () => {
  const results = (await Promise.all(inputs().map(calculateTaxes))).map(summarize);
  expect(results).toHaveLength(count);

  // The batch API returns the same results in the same order
  const batch = (await calculateTaxesBatch(inputs())).map(summarize);
  expect(JSON.stringify(batch)).toEqual(JSON.stringify(results));

  if (process.env.GOLDEN_UPDATE === '1') {
    writeFileSync(goldenPath, JSON.stringify(results));
  }
  if (!existsSync(goldenPath)) {
    throw new Error('benchmark/golden.json is missing, create it with GOLDEN_UPDATE=1');
  }
  const golden = JSON.parse(readFileSync(goldenPath).toString()) as unknown[];
  expect(golden).toHaveLength(count);
  const mismatches = results
    .map((r, i) => ({ i, r, g: golden[i] }))
    .filter(({ r, g }) => JSON.stringify(r) !== JSON.stringify(g));
  expect(mismatches.length).toBe(0);
}, 120_000);
