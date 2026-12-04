/* eslint-disable no-console */
import fs from 'fs';
import path from 'path';
import {
  EstvFixtureCase,
  EstvFixtureFile,
  EstvFixtureLocation,
  EstvFixtureScenario,
  estvFixtureExtraCases,
  estvCaseKey,
  getEstvCoverageScenarios,
  getEstvFixtureScenarios,
  isTwoPersonRelationship
} from './fixtures';
import { estvCalculateSimpleTaxes, estvConfession, estvRelationship } from './client';
import { TaxLocation } from '../typesClient';
import {
  EstvCapitalFixtureCase,
  EstvCapitalScenario,
  capitalCaseName,
  getEstvCapitalScenarios,
  queryEstvCapital
} from './capitalFixtures';
import {
  EstvDetailedFixtureCase,
  EstvDetailedScenario,
  getEstvDetailedScenarios,
  queryEstvDetailed
} from './detailedFixtures';
import {
  EstvHomeFixtureCase,
  EstvHomeScenario,
  estvHomeLocations,
  getEstvHomeScenarios,
  homeCaseName,
  queryEstvHome
} from './homeFixtures';

export const estvFixturesBasePath = './data/fixtures/';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Requests are sent sequentially with a pause, the ESTV API blocks clients sending too many requests
const REQUEST_DELAY_MS = 300;

const queryEstv = async (
  year: number,
  location: EstvFixtureLocation,
  scenario: EstvFixtureScenario
): Promise<EstvFixtureCase> => {
  const twoPersons = isTwoPersonRelationship(scenario.relationship);
  const r = await estvCalculateSimpleTaxes({
    TaxYear: year,
    TaxLocationID: location.TaxLocationID,
    Relationship: estvRelationship[scenario.relationship],
    Confession1: estvConfession[scenario.confession1],
    Confession2: twoPersons ? estvConfession[scenario.confession2] : 0,
    Children: Array.from({ length: scenario.children }, () => ({ Age: 10 })),
    TaxableIncomeCanton: scenario.income,
    TaxableIncomeFed: scenario.income,
    TaxableFortune: scenario.fortune
  });
  return {
    location,
    scenario,
    estv: {
      taxesIncomeBund: r.IncomeTaxFed,
      taxesIncomeCanton: r.IncomeTaxCanton,
      taxesIncomeCity: r.IncomeTaxCity,
      taxesIncomeChurch: r.IncomeTaxChurch,
      taxesFortuneCanton: r.FortuneTaxCanton,
      taxesFortuneCity: r.FortuneTaxCity,
      taxesFortuneChurch: r.FortuneTaxChurch,
      taxesPersonnel: r.PersonalTax,
      taxesTotal: r.TotalTax,
      taxCredit: r.TaxCredit
    }
  };
};

const groupByCanton = (locations: TaxLocation[]) => {
  const byCanton = new Map<number, TaxLocation[]>();
  locations.forEach((l) => byCanton.set(l.CantonID, [...(byCanton.get(l.CantonID) ?? []), l]));
  return [...byCanton.values()];
};

/** Full set: two locations per canton (first and middle one by BFS number) */
const getFixtureLocations = (locations: TaxLocation[]) =>
  groupByCanton(locations).flatMap((ls) => [ls[0], ls[Math.floor(ls.length / 2)]]);

/** Coverage set: two other locations per canton (second and last one by BFS number) */
const getCoverageLocations = (locations: TaxLocation[]) =>
  groupByCanton(locations).flatMap((ls) =>
    ls.length > 2 ? [ls[1], ls[ls.length - 1]] : ls.slice(0, 2)
  );

export type EstvFixtureSet = 'full' | 'coverage';

/** File name of a fixture set */
export const estvFixtureFileName = (year: number, set: EstvFixtureSet) =>
  set === 'coverage' ? `${year}-coverage.json` : `${year}.json`;

/** All reference cases (location and scenario) of a fixture set, from the parsed locations */
export const getEstvFixtureJobs = (year: number, set: EstvFixtureSet) => {
  const locations: TaxLocation[] = JSON.parse(
    fs.readFileSync(path.resolve(`./data/parsed/${year}/locations.json`)).toString()
  );
  const toFixtureLocation = (l: TaxLocation): EstvFixtureLocation => ({
    TaxLocationID: l.TaxLocationID,
    BfsID: l.BfsID,
    CantonID: l.CantonID,
    Canton: l.Canton,
    BfsName: l.BfsName
  });

  const jobs: { location: EstvFixtureLocation; scenario: EstvFixtureScenario }[] =
    set === 'coverage'
      ? getCoverageLocations(locations).flatMap((l) =>
          getEstvCoverageScenarios().map((scenario) => ({
            location: toFixtureLocation(l),
            scenario
          }))
        )
      : [
          ...getFixtureLocations(locations).flatMap((l) =>
            getEstvFixtureScenarios().map((scenario) => ({
              location: toFixtureLocation(l),
              scenario
            }))
          ),
          ...estvFixtureExtraCases.map(({ BfsName, scenario }) => {
            const location = locations.find((l) => l.BfsName === BfsName);
            if (!location) throw new Error(`Location ${BfsName} not found`);
            return { location: toFixtureLocation(location), scenario };
          })
        ];
  return jobs;
};

/**
 * Queries the reference cases of a fixture set. Progress is saved to "<file>.partial" (a blocked
 * API does not lose it), the fixture file is only replaced when all cases are complete.
 * onlyMissing: keeps the existing cases and queries only the missing ones.
 */
interface Job<S> {
  location: EstvFixtureLocation;
  scenario: S;
}

/**
 * Queries the jobs of a reference set and writes the fixture file. Resumable: progress is saved
 * atomically to "<file>.partial" with the mode of the run; a run of the same mode resumes from it.
 * Mode "missing" keeps the cases of the existing file and queries only the missing ones. The
 * fixture file is replaced atomically when all jobs are complete.
 */
export const runEstvJobs = async <
  S,
  C extends { location: EstvFixtureLocation; scenario: S }
>(options: {
  fileName: string;
  year: number;
  source: string;
  jobs: Job<S>[];
  caseName: (c: Job<S>) => string;
  query: (job: Job<S>) => Promise<C>;
  onlyMissing: boolean;
  /** Pause between the requests (rate limit of the ESTV API) */
  delayMs?: number;
}) => {
  const { fileName, jobs, caseName, query } = options;
  const filePath = path.resolve(`${estvFixturesBasePath}${fileName}`);
  const partialPath = `${filePath}.partial`;
  const mode = options.onlyMissing ? 'missing' : 'refresh';
  const readCases = (file: string) =>
    JSON.parse(fs.readFileSync(file).toString()) as { mode?: string; cases: C[] };

  const done = new Map<string, C>();
  if (options.onlyMissing && fs.existsSync(filePath)) {
    readCases(filePath).cases.forEach((c) => done.set(caseName(c), c));
  }
  if (fs.existsSync(partialPath)) {
    const partial = readCases(partialPath);
    if (partial.mode === mode) {
      partial.cases.forEach((c) => done.set(caseName(c), c));
      console.log(`Resuming from ${partialPath} (${partial.cases.length} cases)`);
    }
  }

  const header = {
    year: options.year,
    source: options.source,
    generatedAt: new Date().toISOString().slice(0, 10)
  };
  const write = (cases: C[], target: string, extra: object = {}) => {
    // atomic: write a temporary file, then rename
    writeEstvFixtures(
      { ...header, ...extra, cases } as unknown as EstvFixtureFile,
      `${fileName}.tmp`
    );
    fs.renameSync(`${filePath}.tmp`, target);
  };

  const todo = jobs.filter((job) => !done.has(caseName(job)));
  console.log(`Querying ${todo.length} of ${jobs.length} ESTV cases for ${fileName}...`);
  for (const [index, job] of todo.entries()) {
    const result = await query(job);
    done.set(caseName(job), result);
    if ((index + 1) % 50 === 0) {
      console.log(`  ${index + 1}/${todo.length}`);
      write([...done.values()], partialPath, { mode });
    }
    await sleep(options.delayMs ?? REQUEST_DELAY_MS);
  }

  // all jobs in their order; cases of locations that no longer exist are dropped
  write(
    jobs.map((job) => done.get(caseName(job)) as C),
    filePath
  );
  fs.rmSync(partialPath, { force: true });
};

export const generateEstvFixtures = (
  year: number,
  set: EstvFixtureSet = 'full',
  onlyMissing = false
) =>
  runEstvJobs({
    fileName: estvFixtureFileName(year, set),
    year,
    source: `https://swisstaxcalculator.estv.admin.ch API_calculateSimpleTaxes (${set} set)`,
    jobs: getEstvFixtureJobs(year, set),
    caseName: (c) => estvCaseKey(year, c),
    query: (job) => queryEstv(year, job.location, job.scenario),
    onlyMissing
  });

/** Locations of the capital set: first location per canton */
export const getEstvCapitalJobs = (year: number) => {
  const locations: TaxLocation[] = JSON.parse(
    fs.readFileSync(path.resolve(`./data/parsed/${year}/locations.json`)).toString()
  );
  return groupByCanton(locations).flatMap(([l]) =>
    getEstvCapitalScenarios().map((scenario) => ({
      location: {
        TaxLocationID: l.TaxLocationID,
        BfsID: l.BfsID,
        CantonID: l.CantonID,
        Canton: l.Canton,
        BfsName: l.BfsName
      },
      scenario
    }))
  );
};

/** Pension capital set (API_calculateManyCapitalTaxes), capital/<year>.json */
export const generateEstvCapitalFixtures = (year: number, onlyMissing = false) =>
  runEstvJobs<EstvCapitalScenario, EstvCapitalFixtureCase>({
    fileName: `capital/${year}.json`,
    year,
    source: 'https://swisstaxcalculator.estv.admin.ch API_calculateManyCapitalTaxes (capital set)',
    jobs: getEstvCapitalJobs(year),
    caseName: (c) => estvCaseKey(year, c),
    query: (job) => queryEstvCapital(year, job.location, job.scenario),
    onlyMissing
  });

/** Gross income set (API_calculateDetailedTaxes): first location per canton, detailed/<year>.json */
export const getEstvDetailedJobs = (year: number) =>
  getEstvCapitalJobs(year)
    .filter(
      (job, index, jobs) => jobs.findIndex((j) => j.location.BfsID === job.location.BfsID) === index
    )
    .flatMap(({ location }) =>
      getEstvDetailedScenarios().map((scenario) => ({ location, scenario }))
    );

export const generateEstvDetailedFixtures = (year: number, onlyMissing = false) =>
  runEstvJobs<EstvDetailedScenario, EstvDetailedFixtureCase>({
    fileName: `detailed/${year}.json`,
    year,
    source:
      'https://swisstaxcalculator.estv.admin.ch API_calculateDetailedTaxes (gross income set)',
    jobs: getEstvDetailedJobs(year),
    caseName: (c) => estvCaseKey(year, c),
    query: (job) => queryEstvDetailed(year, job.location, job.scenario),
    onlyMissing
  });

/** Owner set (own home): main towns of ZH, BE, LU, ZG, VD and GE, home/<year>.json */
export const getEstvHomeJobs = (year: number) =>
  (
    JSON.parse(
      fs.readFileSync(path.resolve(`./data/parsed/${year}/locations.json`)).toString()
    ) as TaxLocation[]
  )
    .filter((l) => estvHomeLocations.includes(l.BfsID))
    .flatMap((l) =>
      getEstvHomeScenarios().map((scenario) => ({
        location: {
          TaxLocationID: l.TaxLocationID,
          BfsID: l.BfsID,
          CantonID: l.CantonID,
          Canton: l.Canton,
          BfsName: l.BfsName
        },
        scenario
      }))
    );

export const generateEstvHomeFixtures = (year: number, onlyMissing = false) =>
  runEstvJobs<EstvHomeScenario, EstvHomeFixtureCase>({
    fileName: `home/${year}.json`,
    year,
    source:
      'https://swisstaxcalculator.estv.admin.ch API_calculateTaxBudget + API_calculateDetailedTaxes (owner set)',
    jobs: getEstvHomeJobs(year),
    caseName: homeCaseName,
    query: (job) => queryEstvHome(year, job.location, job.scenario),
    onlyMissing
  });

export { capitalCaseName };

export const writeEstvFixtures = (
  fixtures: EstvFixtureFile,
  fileName = `${fixtures.year}.json`
) => {
  fs.mkdirSync(path.dirname(path.resolve(`${estvFixturesBasePath}${fileName}`)), {
    recursive: true
  });
  // One case per line keeps diffs readable when fixtures are refreshed
  const { cases, ...header } = fixtures;
  const content =
    JSON.stringify(header).slice(0, -1) +
    ',"cases":[\n' +
    cases.map((c) => JSON.stringify(c)).join(',\n') +
    '\n]}\n';
  fs.writeFileSync(path.resolve(`${estvFixturesBasePath}${fileName}`), content);
  console.log(`Saved ${cases.length} cases to ${estvFixturesBasePath}${fileName}`);
};

const args = process.argv.slice(2);
const fixtureSet: EstvFixtureSet = args.includes('--coverage') ? 'coverage' : 'full';
const capitalSet = args.includes('--capital');
const detailedSet = args.includes('--detailed');
const homeSet = args.includes('--home');
const onlyMissing = args.includes('--missing');
const years = args
  .filter((a) => !a.startsWith('--'))
  .flatMap((a) => a.split(','))
  .map(Number)
  .filter((y) => !isNaN(y) && y > 0);

if (require.main === module) {
  if (years.length === 0) {
    console.log(
      'Usage: yarn fixtures <year>[,<year>,...] [--coverage | --capital | --detailed | --home] [--missing]'
    );
    process.exit(1);
  }
  (async () => {
    for (const year of years) {
      if (capitalSet) await generateEstvCapitalFixtures(year, onlyMissing);
      else if (detailedSet) await generateEstvDetailedFixtures(year, onlyMissing);
      else if (homeSet) await generateEstvHomeFixtures(year, onlyMissing);
      else await generateEstvFixtures(year, fixtureSet, onlyMissing);
    }
  })().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
  });
}
