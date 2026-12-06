import { describe, expect, test } from 'vitest';
import {
  exampleHome,
  firstBuyerInterest,
  firstBuyerLimit,
  firstBuyerOccupancyYears,
  firstBuyerSchedule,
  homeReformYear,
  reformHome
} from '../homeReform';

/**
 * The rules of the reform of 2029 for the home a household lives in (BBl 2025 23): the first-time
 * buyer deduction of DBG art. 33a / StHG art. 9b and the home as the new rules tax it
 */
describe('home reform: first-time buyer deduction [DBG-33a-REFORM]', () => {
  test('the first tax year after the purchase: 10’000 married, 5’000 others', () => {
    expect(firstBuyerLimit('m', 2028)).toBe(10000);
    expect(firstBuyerLimit('s', 2028)).toBe(5000);
    expect(firstBuyerLimit('m', 2029, 2030)).toBe(10000);
  });

  test('a tenth of the maximum less every year, ten years in all', () => {
    // bought in 2028: 2029 is the first tax year after the purchase
    const married = [2029, 2030, 2031, 2032, 2033, 2034, 2035, 2036, 2037, 2038, 2039].map((year) =>
      firstBuyerLimit('m', 2028, year)
    );
    expect(married).toEqual([10000, 9000, 8000, 7000, 6000, 5000, 4000, 3000, 2000, 1000, 0]);
    const single = [2029, 2030, 2031, 2032, 2033, 2034, 2035, 2036, 2037, 2038, 2039].map((year) =>
      firstBuyerLimit('s', 2028, year)
    );
    expect(single).toEqual([5000, 4500, 4000, 3500, 3000, 2500, 2000, 1500, 1000, 500, 0]);
  });

  test('bought before the reform: the remaining years (DBG art. 205g)', () => {
    // 2029 by year of purchase: 2019 is ten years before, 2018 is out
    const in2029 = [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028];
    expect(in2029.map((year) => firstBuyerLimit('m', year))).toEqual([
      0, 0, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000
    ]);
    expect(firstBuyerOccupancyYears()).toEqual([2019, 2028]);
    expect(firstBuyerOccupancyYears(2031)).toEqual([2021, 2030]);
    // the example of the EFD: bought three years before the entry into force, seven more years
    expect(firstBuyerSchedule('m', 2025).map((entry) => entry.year)).toEqual([
      2029, 2030, 2031, 2032, 2033, 2034, 2035
    ]);
    expect(firstBuyerSchedule('s', 2025)[0]).toEqual({ year: 2029, limit: 3500 });
    expect(firstBuyerSchedule('s', 2025).at(-1)).toEqual({ year: 2035, limit: 500 });
    expect(firstBuyerSchedule('m', 2018)).toEqual([]);
  });

  test('nothing in the year of the purchase and before the reform is in force', () => {
    expect(firstBuyerLimit('m', 2029, 2029)).toBe(0);
    expect(firstBuyerLimit('m', 2030, 2029)).toBe(0);
    // 2028 would be the first year after a purchase in 2027: the old rules still apply
    expect(firstBuyerLimit('m', 2027, 2028)).toBe(0);
    expect(homeReformYear).toBe(2029);
    // a purchase after the reform: the schedule starts the year after it
    expect(firstBuyerSchedule('m', 2030)).toHaveLength(10);
    expect(firstBuyerSchedule('m', 2030)[0]).toEqual({ year: 2031, limit: 10000 });
  });

  test('the deduction is the interest of the home, up to the maximum', () => {
    expect(firstBuyerInterest(9000, 'm', 2028)).toBe(9000);
    expect(firstBuyerInterest(15000, 'm', 2028)).toBe(10000);
    expect(firstBuyerInterest(15000, 's', 2028)).toBe(5000);
    expect(firstBuyerInterest(15000, 'm', 2024)).toBe(6000);
    // no mortgage: nothing to deduct
    expect(firstBuyerInterest(0, 'm', 2028)).toBe(0);
    // no first-time buyer
    expect(firstBuyerInterest(15000, 'm', undefined)).toBe(0);
    expect(firstBuyerInterest(15000, 'm', null)).toBe(0);
    expect(firstBuyerInterest(15000, 'm', 2018)).toBe(0);
  });
});

describe('home reform: the home under the new rules', () => {
  const home = {
    rentalValue: 24000,
    rentalValueBund: 26000,
    interest: 9000,
    maintenance: 7000,
    built: 1995,
    value: 800000,
    mortgage: 600000
  };

  test('no imputed rental value, no maintenance, no interest; the wealth as entered', () => {
    expect(reformHome(home, 's')).toEqual({ rentalValue: 0, value: 800000, mortgage: 600000 });
    expect(reformHome({ rentalValue: 24000 }, 'm')).toEqual({ rentalValue: 0 });
    // a value of 0 stays a value
    expect(reformHome({ rentalValue: 0, value: 0, mortgage: 0 }, 's')).toEqual({
      rentalValue: 0,
      value: 0,
      mortgage: 0
    });
  });

  test('first-time buyers keep the interest up to the maximum of the year', () => {
    expect(reformHome(home, 'm', 2028).interest).toBe(9000);
    expect(reformHome(home, 's', 2028).interest).toBe(5000);
    expect(reformHome(home, 'm', 2021).interest).toBe(3000);
    expect(reformHome(home, 'm', 2018).interest).toBeUndefined();
    expect(reformHome({ rentalValue: 24000 }, 'm', 2028).interest).toBeUndefined();
    expect(reformHome(home, 'm', 2028, 2033).interest).toBe(6000);
  });

  test('the example home is a full input', () => {
    expect(exampleHome.rentalValue).toBeGreaterThan(0);
    expect(Object.isFrozen(exampleHome)).toBe(true);
  });
});
