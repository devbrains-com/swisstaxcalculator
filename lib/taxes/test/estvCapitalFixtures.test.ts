import { readFileSync, readdirSync, writeFileSync } from 'fs';
import path from 'path';
import { afterAll, describe, expect, test } from 'vitest';
import { calculateTaxes } from '..';
import {
  EstvCapitalFixtureCase,
  EstvCapitalFixtureFile,
  capitalCaseName,
  estvCapitalComponents,
  getCapitalTaxesFromResult,
  getTaxInputForCapitalFixture
} from '../estv/capitalFixtures';
import { capitalUnsupported } from './estvKnownDeviations';
import { createDeltaCheck, deltaOf } from './estvDeltas';
import { estvCaseKey } from '../estv/fixtures';
import { getEstvCapitalJobs } from '../estv/generateFixtures';

// E2E test of the pension capital taxes against the ESTV capital payment calculator.
// Fixtures: "yarn fixtures <year> --capital" (data/fixtures/capital/<year>.json)
const fixturesPath = path.resolve('./data/fixtures/capital/');
const fixtureFiles = readdirSync(fixturesPath).filter((f) => f.endsWith('.json'));

interface Mismatch {
  case: string;
  component: string;
  ours: number;
  estv: number;
  error?: string;
}

/**
 * Components with differences per canton as documented in docs/estv-differences.md ("Pension
 * capital"); all other components must be equal to ESTV and can not be pinned
 */
const documented: Record<string, string[]> = {
  // [AG-StGV-29] simple tax rounded down to the franc after 30 % and the 1 % minimum (ESTV: not
  // rounded)
  AG: ['taxesIncomeCanton', 'taxesIncomeChurch', 'taxesIncomeCity'],
  // [BS-StG-39] § 39 on the actual capital (ESTV: rounded down to 100); church tax in percent of
  // the cantonal tax (ESTV: no church tax)
  BS: ['taxesIncomeCanton', 'taxesIncomeChurch', 'taxesIncomeCity'],
  // [FR-LICD-39] al. 4 exempts only capital below 10'000 (ESTV: also 10'000)
  FR: ['taxesIncomeCanton', 'taxesIncomeCity'],
  // [NE-SCCO] tarif on the original capital, last tranche rounded down to 0.05 (ESTV: capital
  // rounded down to 100)
  NE: ['taxesIncomeCanton', 'taxesIncomeCity'],
  // [NW-StG-40] top rate 2.75 % on the whole income (ESTV continues the tarif table)
  NW: ['taxesIncomeCanton', 'taxesIncomeChurch', 'taxesIncomeCity'],
  // [SH-StG-38] uniform 9.9 % above 210'100, also for families (ESTV: table on the full capital)
  SH: ['taxesIncomeCanton', 'taxesIncomeChurch', 'taxesIncomeCity'],
  // [SO-StG-44] 10.5 % of the whole income from 319'900 (ESTV continues the tarif table)
  SO: ['taxesIncomeCity'],
  // [TI-LT-35] tarif thresholds of Art. 35 LT (ESTV: export table shifted by 100, 2026);
  // [TI-CIRC-3-2009] annual benefit by the federal conversion table (man 65: 50.77 per mille; ESTV
  // 5.06 %): another CHF 100 step of the rate determining amount where no limit applies
  TI: ['taxesIncomeCanton', 'taxesIncomeCity'],
  // [UR-StG-40] capital rounded down to 100 for all three bases (ESTV: not rounded)
  UR: ['taxesIncomeCanton', 'taxesIncomeChurch', 'taxesIncomeCity'],
  // [VS-SCC] de-indexation truncated per step, rate with 4 decimals, maximum on the effective tax
  // (ESTV: exact division, unrounded rate); family reduction max 2'450 (ESTV: 2'440)
  VS: ['taxesIncomeCanton', 'taxesIncomeCity'],
  // [ZH-ZStB-173.1] rate truncated to 3 decimals, simple state tax rounded down to the franc
  // (ESTV: unrounded)
  ZH: ['taxesIncomeCanton', 'taxesIncomeChurch', 'taxesIncomeCity']
};

/** Differences documented for some years only (docs/estv-differences.md, "Pension capital") */
const documentedByYear: { canton: string; years: number[]; components: string[] }[] = [
  // [GR-StG-40a] 2010-2020: minimum 1.5 % / maximum 2.6 % for spouses only; a single or cohabiting
  // parent has the divisor 1.9 but the limits of the others, 2 % / 4 % (ESTV: the limits of the
  // spouses)
  {
    canton: 'GR',
    years: [2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020],
    components: ['taxesIncomeCanton', 'taxesIncomeCity', 'taxesIncomeChurch']
  },
  // [JU-LI-37] 2020-2022: ESTV taxes cohabiting parents with its concubinage table, whose tranche
  // is 53'200 (ADLI 2020-2022: 53'600, the table of the others)
  { canton: 'JU', years: [2020, 2021, 2022], components: ['taxesIncomeCanton', 'taxesIncomeCity'] },
  // ZG 2010-2022 (sets 2013, 2019, 2022): ±1 CHF in both directions, ESTV rounding of these years
  // (the ZG tarif is unchanged 2012-2022; the simple tax of the law reproduces neither direction;
  // 2026: equal)
  {
    canton: 'ZG',
    years: [2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022],
    components: ['taxesIncomeCanton', 'taxesIncomeCity', 'taxesIncomeChurch']
  }
];

const isDocumented = (canton: string, year: number, component: string) =>
  (documented[canton] ?? []).includes(component) ||
  documentedByYear.some(
    (d) => d.canton === canton && d.years.includes(year) && d.components.includes(component)
  );

type DeltaCheck = ReturnType<typeof createDeltaCheck>;

const compareCase = async (
  fixture: EstvCapitalFixtureCase,
  year: number,
  check: DeltaCheck
): Promise<Mismatch[]> => {
  const name = capitalCaseName(fixture);
  const key = estvCaseKey(year, fixture);
  let ours: Record<string, number>;
  try {
    ours = getCapitalTaxesFromResult(
      await calculateTaxes(getTaxInputForCapitalFixture(fixture, year))
    ) as unknown as Record<string, number>;
  } catch (err) {
    return [{ case: name, component: 'error', ours: 0, estv: 0, error: (err as Error).message }];
  }
  const estv = fixture.estv as unknown as Record<string, number>;
  const nonMembers =
    fixture.scenario.confession1 === 'other' && fixture.scenario.confession2 === 'other';
  return estvCapitalComponents
    .filter((c) => {
      // only documented components; households without church members owe no church tax
      const allowed =
        !(nonMembers && c.includes('Church')) && isDocumented(fixture.location.Canton, year, c);
      return !check.accept(key, c, deltaOf(ours[c], estv[c]), allowed);
    })
    .map((c) => ({ case: name, component: c, ours: ours[c], estv: estv[c] }));
};

test('the capital reference set 2026 exists', () => expect(fixtureFiles).toContain('2026.json'));

for (const file of fixtureFiles) {
  const fixtures: EstvCapitalFixtureFile = JSON.parse(
    readFileSync(path.join(fixturesPath, file)).toString()
  );
  const cantons = [...new Set(fixtures.cases.map((c) => c.location.Canton))].sort();
  const report: Record<string, Mismatch[]> = {};
  const check = createDeltaCheck('capital', file, cantons);
  afterAll(() => check.save());

  describe(`ESTV capital fixtures ${file}`, () => {
    test('contains all cases of the set', () => {
      const key = (c: Parameters<typeof estvCaseKey>[1]) => estvCaseKey(fixtures.year, c);
      const expected = getEstvCapitalJobs(fixtures.year).map(key).sort();
      const actual = fixtures.cases.map(key).sort();
      check.inventory(JSON.stringify(actual) === JSON.stringify(expected));
      expect(actual).toEqual(expected);
    });

    test.each(cantons)('%s matches the ESTV calculator', async (canton) => {
      const cases = fixtures.cases.filter((c) => c.location.Canton === canton);
      const mismatches = (
        await Promise.all(cases.map((c) => compareCase(c, fixtures.year, check)))
      ).flat();
      report[canton] = mismatches;
      const unsupported = capitalUnsupported.find(
        (u) => u.canton === canton && u.years.includes(fixtures.year)
      );
      if (unsupported) {
        // documented as not supported: every case fails with exactly the documented error
        const ok =
          mismatches.length === cases.length &&
          mismatches.every((m) => m.error === unsupported.error);
        check.groupDone(canton, ok);
        expect(mismatches.map((m) => m.error)).toEqual(cases.map(() => unsupported.error));
        return;
      }
      check.groupDone(canton, mismatches.length === 0);
      expect(mismatches).toEqual([]);
    });

    if (process.env.ESTV_REPORT) {
      test('write report', () => {
        writeFileSync(
          (process.env.ESTV_REPORT as string).replace(/\.json$/, `-capital-${file}`),
          JSON.stringify(report, null, 1)
        );
      });
    }
  });
}
