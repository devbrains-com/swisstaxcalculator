import { readFileSync } from 'fs';
import path from 'path';
import { beforeAll, describe, expect, test } from 'vitest';
import {
  EstvFixtureFile,
  fixtureCaseName,
  getTaxInputForFixture,
  getTaxesFromResult
} from '../estv/fixtures';
import { loadTaxTarifs } from '../tarif/provider';
import { calculateTaxesIncomeAndFortune } from '../income';
import { calculateTaxesForTarif } from '../tarif';
import { TaxConfession, TaxInput, TaxRelationship, TaxResult } from '../typesClient';
import { chf } from '../../utils/money';

/**
 * E2E tests for every intended difference to the ESTV calculator, see docs/estv-differences.md.
 * Each test checks the value required by the law (computed independently from the legal formula
 * or taken from an official cantonal source) and that the ESTV calculator differs (ESTV values
 * from data/fixtures/ or measured with the ESTV calculator).
 */

interface Case {
  bfsId: number;
  cantonId: number;
  year?: number;
  relationship?: TaxRelationship;
  children?: number;
  income: number;
  fortune?: number;
  confession?: TaxConfession;
}

const calculate = (c: Case): Promise<TaxResult> => {
  const person = {
    age: 40,
    confession: c.confession ?? 'other',
    incomeType: 'taxable' as const
  };
  const relationship = c.relationship ?? 's';
  const input: TaxInput = {
    calculationType: 'incomeAndWealth',
    relationship,
    locationId: c.bfsId,
    cantonId: c.cantonId,
    year: c.year ?? 2026,
    children: c.children ?? 0,
    fortune: c.fortune ?? 0,
    persons: ['m', 'rp'].includes(relationship)
      ? [
          { ...person, income: c.income },
          { ...person, confession: 'other', income: 0 }
        ]
      : [{ ...person, income: c.income }]
  };
  return calculateTaxesIncomeAndFortune(input);
};

const simpleTax = async (
  cantonId: number,
  year: number,
  group: 'LEDIG_ALLEINE' | 'VERHEIRATET',
  income: number,
  options: { locationId?: number; children?: number } = {}
) =>
  await calculateTaxesForTarif(cantonId, year, [group], 'EINKOMMENSSTEUER', chf(income), options);

const round = (value: number) => Math.floor(value + 0.5);

describe('Differences to the ESTV calculator (docs/estv-differences.md)', () => {
  beforeAll(() =>
    Promise.all([
      loadTaxTarifs(21, 2026),
      loadTaxTarifs(7, 2024),
      loadTaxTarifs(24, 2026),
      loadTaxTarifs(20, 2026)
    ])
  );

  test('1. [TI-LT-290] TI personal tax 40 CHF per person', async () => {
    // Arbedo-Castione, married: 2 x 40 CHF (ESTV: 2 x 20 CHF)
    const result = await calculate({ bfsId: 5001, cantonId: 21, relationship: 'm', income: 80000 });
    expect(result.taxesPersonnel).toBe(80);
    expect(result.taxesPersonnel).not.toBe(40);
  });

  test('2. [TI-LT-35] TI income tarif 2026 thresholds of Art. 35 LT', async () => {
    // Official TI calculator 2026, single, taxable income 120'000: simple tax 11'334.50
    // (ESTV export / calculator: 11'321)
    const simple = await simpleTax(21, 2026, 'LEDIG_ALLEINE', 120000);
    expect(Math.abs(simple - 11334.5)).toBeLessThan(0.05);
    // Art. 35 LT: "fino a 12'500 -> 20.00" (ESTV: 0)
    expect(await simpleTax(21, 2026, 'LEDIG_ALLEINE', 12500)).toBe(20);
  });

  test('3. [FR-LICD-37] FR minimal rate for families and stepped scale', async () => {
    // Married 25'000: rate 1.4454 % of the official barème (FR calculator: 693.77 cantonal tax
    // with coefficient 96 %; ESTV: 691)
    const result = await calculate({ bfsId: 2008, cantonId: 7, relationship: 'm', income: 25000 });
    expect(result.taxesIncomeCanton).toBe(694);
    // 2024 (one tarif with splitting): married 8'000 pays the minimal rate of 1 % (ESTV: 0)
    expect(await simpleTax(7, 2024, 'VERHEIRATET', 8000)).toBe(80);
  });

  test('5. [VS-LF] VS no family rebate for cohabiting couples', async () => {
    // Brig-Glis, 80'000: cohabiting with 2 children = single tax without rebate, minus the
    // child reduction of 300 per child (art. 31a LF); married couples get the rebate
    const cohabiting = await calculate({
      bfsId: 6002,
      cantonId: 24,
      relationship: 'c',
      children: 2,
      income: 80000
    });
    const single = await calculate({ bfsId: 6002, cantonId: 24, income: 80000 });
    expect(cohabiting.taxesIncomeCanton).toBe(single.taxesIncomeCanton - 600);
    expect(cohabiting.taxesIncomeCity).toBe(single.taxesIncomeCity);
  });

  test('6. [VS-LF] VS official calculation method (vs.ch example)', async () => {
    // vs.ch "Calcul de l'impôt cantonal dès 2026": income 100'089 at 173 %: rate determining
    // income 49'818, rate 8.6763 %, tax 8'676.30 (ESTV: exact division without rounding)
    const simple = await simpleTax(24, 2026, 'LEDIG_ALLEINE', 100089, { locationId: 6002 });
    expect(simple).toBe(8676.3);
  });

  test('7. [VD-LI-43] VD child cap of the official instructions 2025', async () => {
    // Instructions générales 2025, example: married, 4 children, 300'000: rate determining
    // income 300'000 / 1.8 - 82'953 = 83'713 -> 83'700 (ESTV thresholds: 200'900 + 22'300 / child)
    const married = await calculate({
      bfsId: 5401,
      cantonId: 23,
      year: 2025,
      relationship: 'm',
      children: 4,
      income: 300000
    });
    expect(married.taxesIncomeCanton).toBe(36251); // simple 24'362.01 x 155 % x 0.96
    // Example: single parent, 2 children, 250'000: 250'000 / 1.3 - 79'097 -> 113'200
    const singleParent = await calculate({
      bfsId: 5401,
      cantonId: 23,
      year: 2025,
      children: 2,
      income: 250000
    });
    expect(singleParent.taxesIncomeCanton).toBe(33812); // simple 22'723.06 x 155 % x 0.96
    // Instructions générales 2022: threshold 201'100 + 22'300 per child: married, 4 children,
    // 300'000: 300'000 / 1.8 - round(268'000 x (1/1.8 - 1/3.8)) -> 88'300
    const married2022 = await calculate({
      bfsId: 5401,
      cantonId: 23,
      year: 2022,
      relationship: 'm',
      children: 4,
      income: 300000
    });
    expect(married2022.taxesIncomeCanton).toBe(39280); // simple 25'342.02 x 155 %
  });

  test('8. [LU-StG-62] LU fortune taxes max. 3.0 per mille', async () => {
    // Doppleschwand, roman catholic, fortune 200'000: 0.75 per mille x (1.45 + 2.3 + 0.4) units
    // = 622.5 > 3.0 per mille = 600 (ESTV: 218 + 345 + 60 = 623, cap not applied)
    const result = await calculate({
      bfsId: 1001,
      cantonId: 12,
      income: 80000,
      fortune: 200000,
      confession: 'roman'
    });
    const fortuneTaxes =
      result.taxesFortuneCanton + result.taxesFortuneCity + result.taxesFortuneChurch;
    expect(Math.abs(fortuneTaxes - 600)).toBeLessThanOrEqual(1);
  });

  test('9. [UR-StG-40-55] UR rounding of income to 100 and fortune to 1000', async () => {
    // Altdorf, 87'654 / 654'321: 87'600 x 7.1 % = 6'220 (ESTV without rounding: 6'223)
    const result = await calculate({ bfsId: 1201, cantonId: 22, income: 87654, fortune: 654321 });
    expect(result.taxesIncomeCanton).toBe(6220);
    expect(result.taxesFortuneCanton).toBe(654); // 654'000 x 0.1 %
    expect(result.details.taxableIncomeCanton).toBe(87654);
  });

  test('10. [SH-StG-38] SH uniform 9.9 % above 210100', async () => {
    // Gächlingen, single 250'000: 9.9 % x 250'000 = 24'750 x 76 % = 18'810 (ESTV: 18'808)
    const result = await calculate({ bfsId: 2901, cantonId: 17, income: 250000 });
    expect(result.taxesIncomeCanton).toBe(18810);
  });

  test.each([
    // [SG-StG-50] Häggenschwil 1.2M: 8.5 % (ESTV canton 107'104)
    { canton: 'SG', bfsId: 3201, cantonId: 16, income: 1200000, percent: 8.5, rate: 105 },
    // [NW-StG-40] Beckenried 250'000: 2.75 % (ESTV canton 17'933)
    { canton: 'NW', bfsId: 1501, cantonId: 14, income: 250000, percent: 2.75, rate: 261 },
    // [AR-StG-39] Herisau 1.2M: 2.6 % (ESTV canton 102'958)
    { canton: 'AR', bfsId: 3001, cantonId: 3, income: 1200000, percent: 2.6, rate: 330 },
    // [SO-StG-44] Egerkingen 1.2M: 10.5 % (ESTV canton 131'041)
    { canton: 'SO', bfsId: 2401, cantonId: 18, income: 1200000, percent: 10.5, rate: 104 },
    // [SZ-StG-36] Einsiedeln married 1.2M, municipal tarif: 3.65 % (ESTV municipal 74'459)
    {
      canton: 'SZ',
      bfsId: 1301,
      cantonId: 19,
      income: 1200000,
      percent: 3.65,
      rate: 170,
      relationship: 'm' as const,
      component: 'taxesIncomeCity' as const
    }
  ])(
    '11. $canton top rate on the whole income ($percent %)',
    async ({ bfsId, cantonId, income, percent, rate, ...rest }) => {
      const { relationship, component } = rest as {
        relationship?: TaxRelationship;
        component?: 'taxesIncomeCity';
      };
      const result = await calculate({ bfsId, cantonId, income, relationship });
      expect(result[component ?? 'taxesIncomeCanton']).toBe(
        round((((income * percent) / 100) * rate) / 100)
      );
    }
  );

  test('12. [GR-StG-64] GR fortune not rounded, 1.7 per mille of the whole fortune', async () => {
    // Vaz/Obervaz, fortune 1'500'000: 1.7 per mille x 1'500'000 = 2'550 x 70 % = 1'785
    // (ESTV: tarif table continued, 1'784)
    const result = await calculate({ bfsId: 3506, cantonId: 10, income: 80000, fortune: 1500000 });
    expect(result.taxesFortuneCity).toBe(1785);
    // Not rounded: 500'500 CHF -> simple tax 770.875 (official GR calculator)
    const exact = await calculate({ bfsId: 3506, cantonId: 10, income: 80000, fortune: 500500 });
    const rounded = await calculate({ bfsId: 3506, cantonId: 10, income: 80000, fortune: 500000 });
    expect(exact.taxesFortuneCity).toBeGreaterThan(rounded.taxesFortuneCity);
  });

  test('13. [AG-StGV-29] AG simple cantonal income tax rounded down to the franc', async () => {
    // Aarau, single 250'000, roman catholic: simple tax 22'255.50 -> 22'255;
    // church tax 22'255 x 19 % = 4'228 (ESTV: 22'255.50 x 19 % = 4'229)
    const result = await calculate({
      bfsId: 4001,
      cantonId: 1,
      income: 250000,
      confession: 'roman'
    });
    expect(result.taxesIncomeChurch).toBe(4228);
  });

  test('14. [SH-StG-192a] [TG-StG-188a] tax credits per child', async () => {
    // TG Arbon, married, 2 children: 2 x 100 CHF; SH Gächlingen: 2 x 320 CHF
    const tg = await calculate({
      bfsId: 4401,
      cantonId: 20,
      relationship: 'm',
      children: 2,
      income: 80000
    });
    expect(tg.taxesCredit).toBe(200);
    expect(tg.taxesTotalNet).toBe(tg.taxesTotal - 200);
    const sh = await calculate({
      bfsId: 2901,
      cantonId: 17,
      relationship: 'm',
      children: 2,
      income: 80000
    });
    expect(sh.taxesCredit).toBe(640);
    // No payout of a remaining credit (ESTV reports TaxCredit -200 also without taxes)
    const noTax = await calculate({ bfsId: 4401, cantonId: 20, children: 2, income: 0 });
    expect(noTax.taxesCredit).toBe(0);
  });

  test('15. [BS-StG-51] BS fortune tax reduction for low incomes', async () => {
    // Basel, single, income 10'000 (<= 14'000), fortune 80'000: simple tax 0.45 % x 80'000 = 360,
    // canton 50 % + municipality 50 % = 180 + 180, reduced by 75 % -> 45 + 45
    const result = await calculate({ bfsId: 2701, cantonId: 6, income: 10000, fortune: 80000 });
    expect(result.taxesFortuneCanton).toBe(45);
    expect(result.taxesFortuneCity).toBe(45);
  });

  test('16. [PERS-ESTV] personal tax of the official municipal lists', async () => {
    // Däniken (SO) 2026: canton 30 + municipality 20 = 50 (ESTV: 60)
    const daeniken = await calculate({ bfsId: 2572, cantonId: 18, income: 50000 });
    expect(daeniken.taxesPersonnel).toBe(50);
    // Evolène (VS) 2026: 20 (ESTV: 24)
    const evolene = await calculate({ bfsId: 6083, cantonId: 24, income: 50000 });
    expect(evolene.taxesPersonnel).toBe(20);
  });

  test('17. [TG-StP-37] TG married: rate of half the income with 4 decimals', async () => {
    // StP 37 Nr. 1 Ziff. 4.2, example 120'000: rate 4.7917 % -> 5'750.05 (rounded to 5 Rappen);
    // ESTV does not round the rate
    const simple = await simpleTax(20, 2026, 'VERHEIRATET', 120000);
    expect(simple).toBe(5750.05);
  });
});

/**
 * Rows verified with the ESTV reference cases of data/fixtures/: our value (law) and the value of
 * the ESTV calculator of the same case.
 */
describe('Differences verified with the ESTV reference cases (docs/estv-differences.md)', () => {
  const fixtureCase = (file: string, name: string) => {
    const fixtures: EstvFixtureFile = JSON.parse(
      readFileSync(path.resolve(`./data/fixtures/${file}`)).toString()
    );
    const found = fixtures.cases.find((c) => fixtureCaseName(c) === name);
    if (!found) throw new Error(`Case not found: ${name}`);
    return { fixture: found, year: found.year ?? fixtures.year };
  };

  test.each([
    {
      row: '3b. [ROUND] FR income rounded down to 100',
      file: '2023-coverage.json',
      name: 'Cugy (FR) (FR) s children=3 income=47350 fortune=654321 confession=protestant',
      component: 'taxesIncomeCanton',
      ours: 2303,
      estv: 2305
    },
    {
      row: '9b. [UR-StG-59] UR no church personal tax for christ catholics',
      file: '2026-coverage.json',
      name: 'Andermatt (UR) s children=0 income=123456 fortune=250000 confession=christ',
      component: 'taxesPersonnel',
      ours: 70,
      estv: 100
    },
    {
      row: '9c. [UR-StG-59] UR church personal tax if a spouse is a member',
      file: '2022-coverage.json',
      name: 'Andermatt (UR) m children=3 income=14000 fortune=77777 confession=other/roman',
      component: 'taxesPersonnel',
      ours: 100,
      estv: 70
    },
    {
      row: '16c. [PERS-ESTV] SO church personal tax per person',
      file: '2022-coverage.json',
      name: 'Zullwil (SO) m children=3 income=14000 fortune=77777 confession=other/roman',
      component: 'taxesPersonnel',
      ours: 140,
      estv: 120
    },
    {
      row: '18. [ROUND] NE fortune rounded down to 1000 (2022-2024)',
      file: '2024-coverage.json',
      name: 'Cortaillod (NE) s children=3 income=47350 fortune=654321 confession=protestant',
      component: 'taxesFortuneCanton',
      ours: 2428,
      estv: 2429
    },
    {
      row: '19. [LU-StG-62] LU maximum income tax burden: rounding of the reduction',
      file: '2022-coverage.json',
      name: 'Willisau (LU) s children=3 income=1250000 fortune=15000000 confession=roman',
      component: 'taxesIncomeCity',
      ours: 145906,
      estv: 145905
    },
    {
      row: '20. GR 2022 rounding of the splitting',
      file: '2022-coverage.json',
      name: 'Lantsch/Lenz (GR) s children=1 income=312345 fortune=3300000 confession=other',
      component: 'taxesIncomeCity',
      ours: 21840,
      estv: 21839
    },
    {
      row: '21. [BL-KirchG-8a] BL church tax of married couples with mixed confessions',
      file: '2025-coverage.json',
      name: 'Allschwil (BL) m children=3 income=312345 fortune=3300000 confession=roman/protestant',
      component: 'taxesIncomeChurch',
      ours: 2447,
      estv: 2446
    }
  ])('$row', async ({ file, name, component, ours, estv }) => {
    const { fixture, year } = fixtureCase(file, name);
    const result = getTaxesFromResult(
      await calculateTaxesIncomeAndFortune(getTaxInputForFixture(fixture, year))
    ) as unknown as Record<string, number>;
    expect(result[component]).toBe(ours);
    expect((fixture.estv as unknown as Record<string, number>)[component]).toBe(estv);
  });
});
