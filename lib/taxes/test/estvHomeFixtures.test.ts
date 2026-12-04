import { readFileSync } from 'fs';
import path from 'path';
import { describe, expect, test } from 'vitest';
import { calculateTaxes } from '..';
import { EstvHomeFixtureFile, getTaxInputForHomeFixture, homeCaseName } from '../estv/homeFixtures';

// E2E test of owners of their home (imputed rental value, debt interest, maintenance, tax value and
// mortgage) against the ESTV calculator. Fixtures: "yarn fixtures 2026 --home".
const year = 2026;
const fixtures = JSON.parse(
  readFileSync(path.resolve(`./data/fixtures/home/${year}.json`)).toString()
) as EstvHomeFixtureFile;

const components = [
  'taxableIncomeCanton',
  'taxableIncomeBund',
  'taxableFortuneCanton',
  'taxesIncomeBund',
  'taxesIncomeCanton',
  'taxesIncomeCity',
  'taxesIncomeChurch',
  'taxesFortuneCanton',
  'taxesFortuneCity',
  'taxesFortuneChurch',
  'taxesPersonnel'
] as const;

// no church tax in the set (no confession)
const incomeTaxes = ['taxesIncomeCanton', 'taxesIncomeCity'] as const;

/**
 * Known differences to ESTV per case (canton and gross salary of person 1): the components that
 * may differ, and why (docs/estv-differences.md, "Own home"). All other components of all cases
 * must be equal to ESTV.
 */
const documented: Record<string, readonly (typeof components)[number][]> = {
  // [BE-StG-66] ESTV's detailed calculator limits the fortune taxes to 25 % of the wealth yield
  // (at least 2.4 per mille of the taxable fortune), with the yield of the budget: here the
  // imputed rental value less the maintenance and the debt interest (negative: 0), other wealth
  // without yield. Not applied here: the other wealth (500'000) has a yield that is not an input
  'BE 250000': ['taxesFortuneCanton', 'taxesFortuneCity'],
  // [BE-StG-66] applied (the home is the only wealth): canton and municipality equal ESTV at the
  // minimum of 2.4 per mille (1'869 + 967 of 2'836.80). ESTV shows a church fortune tax of 1 franc
  // without a confession (a rounding residue of its reduction), ours is 0
  'BE 200000': ['taxesFortuneChurch'],
  // [VD-LI-42a] reduction per completed tranche (ESTV: per started tranche), as in the gross
  // income set
  'VD 140000': ['taxableIncomeCanton', ...incomeTaxes],
  'VD 200000': ['taxableIncomeCanton', ...incomeTaxes],
  // [DBG-32-4] free choice between the flat rate and the actual costs: the flat 20 % (7'200) is
  // higher than the entered 2'000 (ESTV: the entered costs for the canton VD, the flat rate for
  // the federal tax)
  'VD 250000': ['taxableIncomeCanton', ...incomeTaxes],
  // [VD-LI-42] low income deduction after the rent deduction of art. 39 (ESTV: before), as in the
  // gross income set
  'VD 45000': ['taxableIncomeCanton', ...incomeTaxes]
};

describe(`ESTV owner set ${year}`, () => {
  test('covers ZH, BE, LU, ZG, VD and GE', () => {
    const cantons = new Set(fixtures.cases.map((c) => c.location.Canton));
    expect([...cantons].sort()).toEqual(['BE', 'GE', 'LU', 'VD', 'ZG', 'ZH']);
  });

  test.each(fixtures.cases.map((c) => [homeCaseName(c), c] as const))('%s', async (_, fixture) => {
    const result = await calculateTaxes(getTaxInputForHomeFixture(fixture, year));
    const ours: Record<(typeof components)[number], number> = {
      taxableIncomeCanton: result.details.taxableIncomeCanton,
      taxableIncomeBund: result.details.taxableIncomeBund,
      taxableFortuneCanton: result.details.taxableFortuneCanton,
      taxesIncomeBund: result.taxesIncomeBund,
      taxesIncomeCanton: result.taxesIncomeCanton,
      taxesIncomeCity: result.taxesIncomeCity,
      taxesIncomeChurch: result.taxesIncomeChurch,
      taxesFortuneCanton: result.taxesFortuneCanton,
      taxesFortuneCity: result.taxesFortuneCity,
      taxesFortuneChurch: result.taxesFortuneChurch,
      taxesPersonnel: result.taxesPersonnel
    };
    const allowed = documented[`${fixture.location.Canton} ${fixture.scenario.gross1}`] ?? [];
    const deltas = components
      .map((component) => ({
        component,
        ours: Math.round(ours[component]),
        estv: Math.round(fixture.estv[component])
      }))
      .filter((d) => d.ours !== d.estv);
    expect(deltas.filter((d) => !allowed.includes(d.component))).toEqual([]);
    // a documented difference that disappeared must be removed from the list
    expect(deltas.map((d) => d.component)).toEqual([...allowed]);
  });
});
