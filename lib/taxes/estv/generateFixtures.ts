/* eslint-disable no-console */
import fs from 'fs';
import path from 'path';
import {
  EstvFixtureCase,
  EstvFixtureFile,
  EstvFixtureLocation,
  EstvFixtureScenario,
  estvFixtureExtraCases,
  getEstvFixtureScenarios,
  isTwoPersonRelationship
} from './fixtures';
import { estvCalculateSimpleTaxes, estvConfession, estvRelationship } from './client';
import { TaxLocation } from '../typesClient';

export const estvFixturesBasePath = './data/fixtures/';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Requests are sent sequentially with a pause, the ESTV API blocks clients sending too many requests
const REQUEST_DELAY_MS = 250;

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

/** Two locations per canton (first and middle one by BFS number) plus the extra cases */
const getFixtureLocations = (locations: TaxLocation[]) => {
  const byCanton = new Map<number, TaxLocation[]>();
  locations.forEach((l) => byCanton.set(l.CantonID, [...(byCanton.get(l.CantonID) ?? []), l]));
  return [...byCanton.values()].flatMap((ls) => [ls[0], ls[Math.floor(ls.length / 2)]]);
};

export const generateEstvFixtures = async (year: number) => {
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

  const jobs: { location: EstvFixtureLocation; scenario: EstvFixtureScenario }[] = [
    ...getFixtureLocations(locations).flatMap((l) =>
      getEstvFixtureScenarios().map((scenario) => ({ location: toFixtureLocation(l), scenario }))
    ),
    ...estvFixtureExtraCases.map(({ BfsName, scenario }) => {
      const location = locations.find((l) => l.BfsName === BfsName);
      if (!location) throw new Error(`Location ${BfsName} not found`);
      return { location: toFixtureLocation(location), scenario };
    })
  ];

  console.log(`Querying ${jobs.length} ESTV reference cases for ${year}...`);
  const cases: EstvFixtureCase[] = [];
  for (const [index, job] of jobs.entries()) {
    cases.push(await queryEstv(year, job.location, job.scenario));
    if ((index + 1) % 100 === 0) console.log(`  ${index + 1}/${jobs.length}`);
    await sleep(REQUEST_DELAY_MS);
  }

  writeEstvFixtures({
    year,
    source: 'https://swisstaxcalculator.estv.admin.ch API_calculateSimpleTaxes',
    generatedAt: new Date().toISOString().slice(0, 10),
    cases
  });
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

const years = process.argv
  .slice(2)
  .flatMap((a) => a.split(','))
  .map(Number)
  .filter((y) => !isNaN(y) && y > 0);

if (require.main === module) {
  if (years.length === 0) {
    console.log('Usage: yarn fixtures <year>[,<year>,...]');
    process.exit(1);
  }
  (async () => {
    for (const year of years) await generateEstvFixtures(year);
  })().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
  });
}
