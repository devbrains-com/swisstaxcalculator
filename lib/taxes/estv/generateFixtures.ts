/* eslint-disable no-console */
import fs from 'fs';
import path from 'path';
import {
  EstvFixtureCase,
  EstvFixtureFile,
  EstvFixtureLocation,
  EstvFixtureScenario,
  estvFixtureExtraCases,
  fixtureCaseName,
  getEstvCoverageScenarios,
  getEstvFixtureScenarios,
  isTwoPersonRelationship
} from './fixtures';
import { estvCalculateSimpleTaxes, estvConfession, estvRelationship } from './client';
import { TaxLocation } from '../typesClient';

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
export const generateEstvFixtures = async (
  year: number,
  set: EstvFixtureSet = 'full',
  onlyMissing = false
) => {
  const fileName = estvFixtureFileName(year, set);
  const filePath = path.resolve(`${estvFixturesBasePath}${fileName}`);
  const existing = new Map<string, EstvFixtureCase>();
  if (onlyMissing && fs.existsSync(filePath)) {
    const file: EstvFixtureFile = JSON.parse(fs.readFileSync(filePath).toString());
    file.cases.forEach((c) => existing.set(fixtureCaseName(c), c));
  }

  const jobs = getEstvFixtureJobs(year, set);
  const header = {
    year,
    source: `https://swisstaxcalculator.estv.admin.ch API_calculateSimpleTaxes (${set} set)`,
    generatedAt: new Date().toISOString().slice(0, 10)
  };
  const missing = jobs.filter((job) => !existing.has(fixtureCaseName(job as EstvFixtureCase)));

  console.log(`Querying ${missing.length} ESTV reference cases for ${year} (${set})...`);
  const queried = new Map<string, EstvFixtureCase>();
  for (const [index, job] of missing.entries()) {
    const result = await queryEstv(year, job.location, job.scenario);
    queried.set(fixtureCaseName(result), result);
    if ((index + 1) % 100 === 0) {
      console.log(`  ${index + 1}/${missing.length}`);
      writeEstvFixtures({ ...header, cases: [...queried.values()] }, `${fileName}.partial`);
    }
    await sleep(REQUEST_DELAY_MS);
  }

  // Existing cases keep their order (small diffs), new cases are appended; cases of locations
  // that no longer exist are dropped
  const jobNames = new Set(jobs.map((job) => fixtureCaseName(job as EstvFixtureCase)));
  const cases = [
    ...[...existing.entries()].filter(([name]) => jobNames.has(name)).map(([, c]) => c),
    ...queried.values()
  ];
  writeEstvFixtures({ ...header, cases }, fileName);
  fs.rmSync(path.resolve(`${estvFixturesBasePath}${fileName}.partial`), { force: true });
};

export const writeEstvFixtures = (
  fixtures: EstvFixtureFile,
  fileName = `${fixtures.year}.json`
) => {
  fs.mkdirSync(path.resolve(estvFixturesBasePath), { recursive: true });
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
const onlyMissing = args.includes('--missing');
const years = args
  .filter((a) => !a.startsWith('--'))
  .flatMap((a) => a.split(','))
  .map(Number)
  .filter((y) => !isNaN(y) && y > 0);

if (require.main === module) {
  if (years.length === 0) {
    console.log('Usage: yarn fixtures <year>[,<year>,...] [--coverage] [--missing]');
    process.exit(1);
  }
  (async () => {
    for (const year of years) await generateEstvFixtures(year, fixtureSet, onlyMissing);
  })().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
  });
}
