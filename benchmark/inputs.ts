import { readFileSync } from 'fs';
import path from 'path';
import {
  TaxConfession,
  TaxIncomeType,
  TaxInput,
  TaxLocation,
  TaxRelationship
} from '../lib/taxes/typesClient';

/** Deterministic pseudo random numbers (LCG), the inputs are identical in every run */
const random = (seed: number) => {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
};

const years = [2022, 2023, 2024, 2025, 2026];
const relationships: TaxRelationship[] = ['s', 'm', 'c', 'rp'];
const confessions: TaxConfession[] = ['other', 'roman', 'protestant', 'christ'];
const incomeTypes: TaxIncomeType[] = ['taxable', 'taxable', 'gross', 'gross', 'net'];

/**
 * Representative mix of tax inputs: all cantons and municipalities, years 2022-2026, all
 * relationships, 0-3 children, gross / net / taxable incomes up to 500'000, fortunes up to 5M.
 */
export const createBenchmarkInputs = (count: number, seed = 42): TaxInput[] => {
  const next = random(seed);
  const pick = <T>(items: T[]) => items[Math.floor(next() * items.length)];
  const locationsByYear = new Map<number, TaxLocation[]>(
    years.map((year) => [
      year,
      JSON.parse(
        readFileSync(path.resolve(`./data/parsed/${year}/locations.json`)).toString()
      ) as TaxLocation[]
    ])
  );

  return Array.from({ length: count }, () => {
    const year = pick(years);
    const location = pick(locationsByYear.get(year) as TaxLocation[]);
    const relationship = pick(relationships);
    const incomeType = pick(incomeTypes);
    const persons = Array.from({ length: ['m', 'rp'].includes(relationship) ? 2 : 1 }, (_, i) => ({
      age: 25 + Math.floor(next() * 40),
      confession: pick(confessions),
      incomeType,
      income: i === 0 || next() < 0.5 ? Math.round(next() * 500000) : 0
    }));
    return {
      calculationType: 'incomeAndWealth',
      relationship,
      locationId: location.BfsID,
      cantonId: location.CantonID,
      year,
      children: Math.floor(next() * 4),
      fortune: Math.round(next() ** 2 * 5000000),
      persons
    };
  });
};
