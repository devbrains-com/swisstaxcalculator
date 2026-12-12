/* eslint-disable no-console */
import fs from 'fs';
import path from 'path';
import { getBvgLimits } from '../bvgLimits';
import { estvPost, mapConcurrent } from './client';

/**
 * Pension fund contributions (BVG) that the ESTV calculator assumes for a gross salary
 * (API_calculateDetailedTaxes, IncomeP1.BVGContribution), data/fixtures/bvg/estv.json.
 * Generate: npx ts-node ./lib/taxes/estv/bvgFixtures.ts
 */
export interface EstvBvgCase {
  year: number;
  age: number;
  salary: number;
  /** Second person of a married couple (same age, salary 60'000) */
  married: boolean;
  bvg: number;
}

export interface EstvBvgFixtureFile {
  source: string;
  generatedAt: string;
  cases: EstvBvgCase[];
}

export const estvBvgFixturePath = path.resolve('./data/fixtures/bvg/estv.json');

export const estvBvgYears = Array.from({ length: 18 }, (_, i) => 2010 + i);
export const estvBvgAges = [17, 20, 25, 35, 45, 55, 64, 65, 66, 70];

/** Fixed salaries and the boundaries of the BVG limits of the year (with the next limits) */
export const estvBvgSalaries = (year: number) => {
  const salaries = [20000, 30000, 50000, 80000, 100000, 150000, 300000, 1000000];
  for (const y of [year, year + 1]) {
    const { entry, coordination, upper, min } = getBvgLimits(y);
    salaries.push(entry, entry + 1, coordination + min, coordination + min + 1);
    salaries.push(upper, upper + 1, upper * 10, upper * 10 + 1000);
  }
  return [...new Set(salaries)].sort((a, b) => a - b);
};

export const getEstvBvgJobs = () =>
  estvBvgYears.flatMap((year) =>
    estvBvgAges.flatMap((age) =>
      estvBvgSalaries(year).map((salary) => ({ year, age, salary, married: false }))
    )
  );

/** Married couples: the contribution is per person and independent of the relationship */
export const estvBvgMarriedJobs = [2016, 2026].flatMap((year) =>
  [25, 45, 64].flatMap((age) =>
    [30000, 100000, 300000].map((salary) => ({ year, age, salary, married: true }))
  )
);

// Aeugst am Albis (ZH): the contribution does not depend on the location
const taxLocationId = 891400000;

export const queryEstvBvg = async (job: Omit<EstvBvgCase, 'bvg'>): Promise<EstvBvgCase> => {
  const data = await estvPost('/API_calculateDetailedTaxes', {
    SimKey: null,
    TaxYear: job.year,
    TaxLocationID: taxLocationId,
    Relationship: job.married ? 2 : 1,
    Confession1: 5,
    Confession2: job.married ? 5 : 0,
    Children: [],
    Age1: job.married ? 40 : job.age,
    RevenueType1: 1,
    Revenue1: job.married ? 60000 : job.salary,
    Fortune: 0,
    Age2: job.married ? job.age : 0,
    RevenueType2: job.married ? 1 : 0,
    Revenue2: job.married ? job.salary : 0,
    Budget: []
  });
  const r = (
    JSON.parse(data) as {
      response?: { IncomeP1: { BVGContribution: number }; IncomeP2: { BVGContribution: number } };
    }
  ).response;
  if (!r) throw new Error(`Invalid ESTV response: ${data.slice(0, 200)}`);
  return { ...job, bvg: (job.married ? r.IncomeP2 : r.IncomeP1).BVGContribution };
};

if (require.main === module) {
  (async () => {
    const jobs = [...getEstvBvgJobs(), ...estvBvgMarriedJobs];
    const cases = await mapConcurrent(jobs, 3, queryEstvBvg, (done, total) =>
      console.log(`${done}/${total}`)
    );
    fs.mkdirSync(path.dirname(estvBvgFixturePath), { recursive: true });
    const file: EstvBvgFixtureFile = {
      source:
        'https://swisstaxcalculator.estv.admin.ch API_calculateDetailedTaxes (IncomeP1/P2.BVGContribution)',
      generatedAt: new Date().toISOString().slice(0, 10),
      cases
    };
    const { cases: _cases, ...header } = file;
    fs.writeFileSync(
      estvBvgFixturePath,
      JSON.stringify(header).slice(0, -1) +
        ',"cases":[\n' +
        cases.map((c) => JSON.stringify(c)).join(',\n') +
        '\n]}\n'
    );
    console.log(`Saved ${cases.length} cases to ${estvBvgFixturePath}`);
  })().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
