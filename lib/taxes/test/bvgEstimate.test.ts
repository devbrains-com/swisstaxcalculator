import { describe, expect, test } from 'vitest';
import { estimateBvgEmployeeContribution, isBvgInsured } from '../socialSecurity';

describe('estimate of the minimal pension fund contribution (BVG)', () => {
  test.each([
    // [salary, age, year, contribution]
    // up to the entry threshold: not insured
    [22680, 40, 2026, 0],
    // minimal coordinated salary 3'780 x 10 % / 2
    [22681, 40, 2026, 189],
    [30000, 40, 2026, 189],
    // (60'000 - 26'460) x 10 % / 2
    [60000, 40, 2026, 1677],
    // capped at the upper limit: (90'720 - 26'460) x 10 % / 2
    [100000, 40, 2026, 3213],
    [1000000, 40, 2026, 3213],
    // retirement credits by age: 7, 10, 15, 18 %
    [100000, 24, 2026, 0],
    [100000, 25, 2026, 2249],
    [100000, 34, 2026, 2249],
    [100000, 45, 2026, 4820],
    [100000, 55, 2026, 5783],
    [100000, 65, 2026, 5783],
    [100000, 66, 2026, 0],
    // limits of earlier years
    [100000, 40, 2024, 3124],
    [22050, 40, 2023, 0],
    [100000, 40, 2022, 3047],
    // later years: latest known limits
    [100000, 40, 2030, 3213],
    [0, 40, 2026, 0]
  ])('salary %i, age %i, year %i: %i', (salary, age, year, expected) => {
    expect(estimateBvgEmployeeContribution(salary, age, year)).toBe(expected);
  });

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
    [0, 40, 2026, false]
  ])('insured: salary %i, age %i, year %i: %s', (salary, age, year, expected) => {
    expect(isBvgInsured(salary, age, year)).toBe(expected);
  });
});
