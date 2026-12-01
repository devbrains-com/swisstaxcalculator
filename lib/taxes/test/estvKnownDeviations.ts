import { EstvFixtureCase } from '../estv/fixtures';

/**
 * Known deviations from the ESTV calculator, which are accepted for now.
 * Every entry needs a reason, keep the conditions as narrow as possible.
 */
interface KnownDeviation {
  years: number[];
  canton: string;
  reason: string;
  matches: (fixture: EstvFixtureCase, component: string, diff: number) => boolean;
}

// All 2026 fixture cases currently match the ESTV calculator to the franc
const incomeComponents = [
  'taxesIncomeCanton',
  'taxesIncomeCity',
  'taxesIncomeChurch',
  'taxesTotal'
];
const fortuneComponents = [
  'taxesFortuneCanton',
  'taxesFortuneCity',
  'taxesFortuneChurch',
  'taxesTotal'
];

// Deviations where the law is applied and the ESTV calculator deviates from it,
// see docs/legal-references.md "Deviations of the ESTV calculator from the law"
const deviations: KnownDeviation[] = [
  {
    years: [2026],
    canton: 'TI',
    reason: '[TI-LT-290] 40 CHF personal tax per person (ESTV: 20 in most municipalities)',
    matches: (_f, component) => ['taxesPersonnel', 'taxesTotal'].includes(component)
  },
  {
    years: [2026],
    canton: 'UR',
    reason: '[UR-StG-40-55] income rounded down to 100, fortune to 1000 (ESTV: no rounding)',
    matches: (f, component) =>
      (f.scenario.income % 100 !== 0 && incomeComponents.includes(component)) ||
      (f.scenario.fortune % 1000 !== 0 && fortuneComponents.includes(component))
  },
  {
    years: [2026],
    canton: 'LU',
    reason: '[LU-StG-62] fortune taxes max. 3.0 per mille (not applied by ESTV)',
    matches: (f, component, diff) =>
      f.scenario.fortune > 0 && fortuneComponents.includes(component) && diff < 0
  },
  ...(['SG', 'NW', 'AR', 'SZ'] as const).map(
    (canton): KnownDeviation => ({
      years: [2022, 2023, 2024, 2025, 2026, 2027],
      canton,
      reason:
        '[SG-StG-50] [NW-StG-40] [AR-StG-39] [SZ-StG-36] top rate on the whole income above the last bracket (ESTV: tarif table continued)',
      matches: (f, component, diff) =>
        f.scenario.income > 160000 && incomeComponents.includes(component) && Math.abs(diff) <= 40
    })
  ),
  {
    years: [2022, 2023, 2024, 2025, 2026, 2027],
    canton: 'AG',
    reason: '[AG-StGV-29] simple cantonal income tax rounded down to the franc (ESTV: not rounded)',
    matches: (_f, component, diff) => incomeComponents.includes(component) && Math.abs(diff) <= 1
  },
  {
    years: [2022, 2023, 2024, 2025, 2026, 2027],
    canton: 'FR',
    reason: '[FR-LICD-37] stepped rate scale of the official barème (ESTV: linear interpolation)',
    matches: (_f, component, diff) => incomeComponents.includes(component) && Math.abs(diff) <= 30
  },
  {
    years: [2026, 2027],
    canton: 'TI',
    reason: '[TI-LT-35] tarif thresholds of Art. 35 LT (ESTV export shifted by +100 CHF)',
    matches: (_f, component, diff) => incomeComponents.includes(component) && Math.abs(diff) <= 40
  },
  {
    years: [2026, 2027],
    canton: 'SO',
    reason: '[SO-StG-44] 10.5% of the whole income above 319900 (ESTV: tarif table continued)',
    matches: (f, component, diff) =>
      f.scenario.income > 319900 && incomeComponents.includes(component) && Math.abs(diff) <= 5
  },
  {
    years: [2022, 2023, 2024, 2025, 2026, 2027],
    canton: 'GR',
    reason:
      '[ROUND] [GR-StG-64] fortune not rounded, 1.7 per mille of the whole fortune (ESTV: rounded to 1000)',
    matches: (_f, component, diff) => fortuneComponents.includes(component) && Math.abs(diff) <= 2
  },
  {
    years: [2022, 2023, 2024, 2025, 2026, 2027],
    canton: 'TG',
    reason: '[TG-StP-37] rate of half the income rounded to 4 decimals (ESTV: not rounded)',
    matches: (_f, component, diff) => incomeComponents.includes(component) && Math.abs(diff) <= 1
  },
  {
    years: [2026],
    canton: 'SH',
    reason: '[SH-StG-38] uniform rate of 9.9% above 210100 (ESTV: tarif table continued)',
    matches: (f, component, diff) => {
      const family = ['m', 'rp'].includes(f.scenario.relationship) || f.scenario.children > 0;
      const rateIncome = family ? f.scenario.income / 1.9 : f.scenario.income;
      return rateIncome > 210100 && incomeComponents.includes(component) && Math.abs(diff) <= 6;
    }
  },
  {
    years: [2022, 2023, 2024, 2025, 2026, 2027],
    canton: 'GE',
    reason: '[GE-LDIRPP-1] 12% reduction including the aide à domicile centime (ESTV: not reduced)',
    matches: (_f, component, diff) =>
      ['taxesIncomeCanton', 'taxesTotal'].includes(component) && diff < 0
  },
  {
    years: [2026],
    canton: 'VS',
    reason: '[VS-LF] no family rebate for cohabiting couples (art. 32 al. 3 lit. c LF)',
    matches: (f, component) =>
      f.scenario.relationship === 'c' &&
      f.scenario.children > 0 &&
      incomeComponents.includes(component)
  },
  {
    years: [2022, 2024, 2025, 2026],
    canton: 'VS',
    reason:
      '[VS-LF] official calculation method: truncated rate income, rate with 4 decimals (±1 CHF)',
    matches: (_f, component, diff) => incomeComponents.includes(component) && Math.abs(diff) <= 1
  },
  {
    years: [2025, 2026],
    canton: 'VD',
    reason:
      '[VD-LI-43] child cap thresholds of the VD instructions (212900 + 23600 per child; ESTV: 200900 + 22300)',
    matches: (f, component) =>
      f.scenario.children > 0 && f.scenario.income > 200900 && incomeComponents.includes(component)
  }
];

export const isKnownEstvDeviation = (
  year: number,
  fixture: EstvFixtureCase,
  component: string,
  diff: number
) =>
  deviations.some(
    (d) =>
      d.years.includes(year) &&
      d.canton === fixture.location.Canton &&
      d.matches(fixture, component, diff)
  );
