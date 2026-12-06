import { describe, expect, test } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import path from 'path';
import { estimateBvgEmployeeContribution, getBvgLimits, isBvgInsured } from '../socialSecurity';
import { EstvBvgFixtureFile, estvBvgMarriedJobs, getEstvBvgJobs } from '../estv/bvgFixtures';
import { EstvDetailedFixtureFile } from '../estv/detailedFixtures';

describe('estimate of the pension fund contribution (BVG)', () => {
  test.each([
    // [salary, age, year, contribution]
    // up to the entry threshold: not insured
    [22680, 40, 2026, 0],
    // minimal coordinated salary 3'780 x 10 % / 2
    [22681, 40, 2026, 189],
    [30000, 40, 2026, 189],
    [30240, 40, 2026, 189],
    // (30'241 - 26'460) x 10 % / 2 = 189.05
    [30241, 40, 2026, 189],
    // (60'000 - 26'460) x 10 % / 2
    [60000, 40, 2026, 1677],
    // up to the upper limit: (90'720 - 26'460) x 10 % / 2
    [90720, 40, 2026, 3213],
    // above it 3.5 % of the salary above the upper limit: 3'213 + 3.5 % x 9'280
    [100000, 40, 2026, 3538],
    // 3'213 + 3.5 % x 59'280 (ESTV: 5'288)
    [150000, 40, 2026, 5288],
    // up to ten times the upper limit (BVG Art. 79c): 3'213 + 3.5 % x 816'480 = 31'789.8
    [907200, 40, 2026, 31790],
    [1000000, 40, 2026, 31790],
    // retirement credits by age: 7, 10, 15, 18 %; the part above the upper limit at any age
    [100000, 17, 2026, 0],
    [100000, 18, 2026, 325],
    [100000, 24, 2026, 325],
    [100000, 25, 2026, 2574],
    [100000, 34, 2026, 2574],
    [100000, 45, 2026, 5144],
    // 3'780 x 15 % / 2 = 283.5, rounded half up
    [30000, 45, 2026, 284],
    [100000, 55, 2026, 6108],
    [100000, 65, 2026, 6108],
    [100000, 66, 2026, 0],
    // limits of earlier years: (82'080 - 23'940) x 5 % + 3.5 % x 17'920
    [100000, 40, 2010, 3534],
    [100000, 40, 2024, 3537],
    [22050, 40, 2023, 0],
    [100000, 40, 2022, 3536],
    // 2027 (Federal Council 2.10.2026): 23'040 / 26'880 / 92'160 / 3'840
    [23040, 40, 2027, 0],
    [23041, 40, 2027, 192],
    [100000, 40, 2027, 3538],
    // later years: latest known limits
    [100000, 40, 2030, 3538],
    [0, 40, 2026, 0]
  ])('salary %i, age %i, year %i: %i', (salary, age, year, expected) => {
    expect(estimateBvgEmployeeContribution(salary, age, year)).toBe(expected);
  });

  /**
   * The ESTV calculator (data/fixtures/bvg/estv.json: 2010-2027, ages 17-70, salaries 20'000 to
   * 1'000'000 with the boundaries of every year, single and married) gives the same contribution
   * except: no contribution outside the insured ages, no insured salary above ten times the upper
   * limit (BVG Art. 79c), and the limits of two years: ESTV calculates 2012 with the limits of 2013
   * (BVV 2: 2011 and 2012 have the same limits, adjusted again in 2013) and 2027 with the limits of
   * 2025/2026 (not yet updated when the file was generated).
   */
  const fixture = JSON.parse(
    readFileSync(path.resolve('./data/fixtures/bvg/estv.json')).toString()
  ) as EstvBvgFixtureFile;

  test('ESTV reference set is complete', () => {
    expect(fixture.cases.length).toBe(getEstvBvgJobs().length + estvBvgMarriedJobs.length);
  });

  /**
   * The formula of the ESTV calculator: the mandatory credit of the age on the coordinated salary
   * and 7 % on the whole salary above the upper limit, half of it, at any age, rounded once
   */
  const estvFormula = (salary: number, age: number, limitsYear: number) => {
    const { entry, coordination, upper, min } = getBvgLimits(limitsYear);
    if (!(salary > entry)) return 0;
    const rate = age < 25 ? 0 : age < 35 ? 7 : age < 45 ? 10 : age < 55 ? 15 : 18;
    const coordinated = Math.max(min, Math.min(salary, upper) - coordination);
    return Math.round((coordinated * rate + Math.max(0, salary - upper) * 7) / 200);
  };

  /** The limits ESTV applies to a year */
  const estvLimitsYear = (year: number) => (year === 2012 ? 2013 : year === 2027 ? 2026 : year);

  test('the ESTV formula explains every case', () => {
    const unexplained = fixture.cases.filter(
      (c) => estvFormula(c.salary, c.age, estvLimitsYear(c.year)) !== c.bvg
    );
    expect(unexplained).toEqual([]);
  });

  test('equal to the ESTV formula within the insured ages, up to the insurable salary', () => {
    const differences = fixture.cases.flatMap((c) => {
      const ours = estimateBvgEmployeeContribution(c.salary, c.age, c.year);
      const { upper } = getBvgLimits(c.year);
      const expected =
        c.age < 18 || c.age > 65 ? 0 : estvFormula(Math.min(c.salary, 10 * upper), c.age, c.year);
      return ours === expected ? [] : [{ ...c, ours, expected }];
    });
    expect(differences).toEqual([]);
  });

  test("equal to the ESTV calculator for the usual cases (18-65, up to 800'000)", () => {
    const usual = fixture.cases.filter(
      (c) => estvLimitsYear(c.year) === c.year && c.age >= 18 && c.age <= 65 && c.salary <= 800000
    );
    expect(usual.length).toBeGreaterThan(1500);
    const differences = usual.filter(
      (c) => estimateBvgEmployeeContribution(c.salary, c.age, c.year) !== c.bvg
    );
    expect(differences).toEqual([]);
  });
});

describe('pension fund contributions of the ESTV gross income sets', () => {
  // data/fixtures/detailed/<year>.json: every canton, 14 households, age 40, gross salaries
  const dir = path.resolve('./data/fixtures/detailed/');
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

  test.each(files)('%s: the estimate of the tax map equals the BVG contribution of ESTV', (f) => {
    const file = JSON.parse(readFileSync(path.join(dir, f)).toString()) as EstvDetailedFixtureFile;
    const persons = file.cases.flatMap((c) => c.estv.persons).filter((p) => p.gross > 0);
    expect(persons.length).toBeGreaterThan(0);
    const differences = persons
      .map((p) => {
        const insured = isBvgInsured(p.gross, 40, file.year);
        const ours = insured ? estimateBvgEmployeeContribution(p.gross, 40, file.year) : 0;
        return { gross: p.gross, estv: p.bvg, ours };
      })
      .filter((p) => p.ours !== p.estv);
    // 2012: ESTV uses the limits of 2013 (lower contributions below the upper limit)
    if (file.year === 2012) {
      expect(differences.length).toBeGreaterThan(0);
      for (const d of differences) {
        expect(d.estv).toBe(estimateBvgEmployeeContribution(d.gross, 40, 2013));
      }
    } else {
      expect(differences).toEqual([]);
    }
  });
});

describe('insured in a pension fund (BVG)', () => {
  test.each([
    // [salary, age, year, insured]: above the entry threshold, from 18 to the reference age
    [22680, 40, 2026, false],
    [22681, 40, 2026, true],
    [22000, 40, 2026, false],
    [22050, 40, 2024, false],
    [22051, 40, 2024, true],
    [50000, 17, 2026, false],
    [50000, 18, 2026, true],
    [50000, 65, 2026, true],
    [50000, 66, 2026, false],
    [23040, 40, 2027, false],
    [23041, 40, 2027, true],
    [0, 40, 2026, false]
  ])('insured: salary %i, age %i, year %i: %s', (salary, age, year, expected) => {
    expect(isBvgInsured(salary, age, year)).toBe(expected);
  });
});
