/* eslint-disable no-console */
import fs from 'fs';
import path from 'path';
import { dataRawBasePath } from './constants';
import {
  estvCalculateSimpleTaxes,
  estvConfession,
  estvPost,
  estvRelationship
} from './estv/client';
import { PersonnelTaxRaw } from './personnel/types';
import { TaxFactorsRaw } from './factor/types';
import { TaxConfession } from './typesClient';

const endpoints = {
  tarifs: {
    path: '/API_exportManyTaxScales',
    body: (year: number) => ({ TaxYear: year, TaxGroupID: 88 })
  },
  factors: {
    path: '/API_exportManySimpleRates',
    body: (year: number) => ({ TaxYear: year, TaxGroupID: 99 })
  },
  deductions: {
    path: '/API_exportManyDeductions',
    body: (year: number) => ({ TaxYear: year, TaxGroupID: 88 })
  }
};

const fetchJson = (urlPath: string, body: object): Promise<string> => estvPost(urlPath, body);

const downloadFile = async (year: number, name: string, endpoint: typeof endpoints.tarifs) => {
  console.log(`  Downloading ${name}.json for ${year}...`);
  const data = await fetchJson(endpoint.path, endpoint.body(year));

  const parsed = JSON.parse(data) as { response: unknown[] };
  if (!parsed.response || parsed.response.length === 0) {
    throw new Error(`No data returned for ${name} ${year}. The year may not be available yet.`);
  }
  console.log(`  Got ${parsed.response.length} entries for ${name}`);

  const dirPath = path.resolve(`${dataRawBasePath}${year}`);
  fs.mkdirSync(dirPath, { recursive: true });
  fs.writeFileSync(`${dirPath}/${name}.json`, data);
};

// Calculator 1 = income & wealth tax, the year range ESTV exposes in its own calculator UI
const getReleasedYearRange = async () => {
  const data = await fetchJson('/API_getTaxYearRange', { Calculator: 1 });
  const { MinYear, MaxYear } = (
    JSON.parse(data) as { response: { MinYear: number; MaxYear: number } }
  ).response;
  if (!MaxYear) throw new Error('Empty year range returned');
  return { minYear: MinYear, maxYear: MaxYear };
};

const warnIfYearNotReleased = async (year: number) => {
  try {
    const { minYear, maxYear } = await getReleasedYearRange();
    if (year < minYear || year > maxYear) {
      console.warn('');
      console.warn(
        `  ⚠️  WARNING: ESTV has not released tax year ${year} yet (released: ${minYear}-${maxYear}).`
      );
      console.warn('  ⚠️  The downloaded data is likely incomplete (e.g. missing deductions).');
      console.warn(`  ⚠️  Do not add ${year} to the selectable years until ESTV releases it.`);
      console.warn('');
    }
  } catch (err) {
    console.warn(`  Could not check released year range: ${(err as Error).message}`);
  }
};

// Cantons levying a personal tax (Personal-/Kopfsteuer), see the ESTV brochure
// https://www.estv2.admin.ch/stp/sm/personalsteuer-de-fr.pdf
// Flat amount for the whole canton: probing one location is enough
const personalTaxCantonsFlat = ['ZH', 'LU', 'UR', 'NW', 'SH', 'GE', 'NE'];
// Amount set by each municipality (or church parish): every location is probed
const personalTaxCantonsPerMunicipality = ['SO', 'TI', 'VD', 'VS'];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// ESTV does not export the personal taxes, so they are probed with the official calculator
// (single person per confession and a married couple). Requests are sent sequentially with
// a pause to stay well below the rate limit of the ESTV API.
export const downloadPersonalTaxes = async (year: number) => {
  console.log(`  Probing personal taxes for ${year}...`);
  const factorsRaw = JSON.parse(
    fs.readFileSync(path.resolve(`${dataRawBasePath}${year}/factors.json`)).toString()
  ) as { response: TaxFactorsRaw[] };
  const locations = factorsRaw.response.map((f) => f.Location);

  const probe = async (taxLocationId: number, relationship: number, confession: number) => {
    await sleep(200);
    const result = await estvCalculateSimpleTaxes({
      TaxYear: year,
      TaxLocationID: taxLocationId,
      Relationship: relationship,
      Confession1: confession,
      Confession2: relationship === estvRelationship.m ? confession : 0,
      Children: [],
      TaxableIncomeCanton: 50000,
      TaxableIncomeFed: 50000,
      TaxableFortune: 0
    });
    return result.PersonalTax;
  };

  const confessions = Object.keys(estvConfession) as TaxConfession[];
  const probeLocation = async (taxLocationId: number) => {
    const single = {} as Record<TaxConfession, number>;
    for (const confession of confessions) {
      single[confession] = await probe(
        taxLocationId,
        estvRelationship.s,
        estvConfession[confession]
      );
    }
    const marriedRoman = await probe(taxLocationId, estvRelationship.m, estvConfession.roman);
    return { Single: single, MarriedRoman: marriedRoman };
  };

  const personalTaxes: PersonnelTaxRaw[] = [];
  for (const canton of [...personalTaxCantonsFlat, ...personalTaxCantonsPerMunicipality]) {
    const cantonLocations = locations.filter((l) => l.Canton === canton);
    if (cantonLocations.length === 0) continue;
    const perMunicipality = personalTaxCantonsPerMunicipality.includes(canton);
    const flatResult = perMunicipality
      ? undefined
      : await probeLocation(cantonLocations[0].TaxLocationID);

    for (const [index, location] of cantonLocations.entries()) {
      const result = flatResult ?? (await probeLocation(location.TaxLocationID));
      personalTaxes.push({
        TaxLocationID: location.TaxLocationID,
        BfsID: location.BfsID,
        CantonID: location.CantonID,
        ...result
      });
      if (perMunicipality && (index + 1) % 25 === 0)
        console.log(`    ${canton}: ${index + 1}/${cantonLocations.length} locations`);
    }
    console.log(`    ${canton} done`);
  }

  fs.writeFileSync(
    path.resolve(`${dataRawBasePath}${year}/personalTaxes.json`),
    JSON.stringify({ response: personalTaxes })
  );
};

export const downloadRawData = async (year: number) => {
  console.log(`Downloading raw data for ${year} from swisstaxcalculator.estv.admin.ch...`);
  await warnIfYearNotReleased(year);

  await downloadFile(year, 'tarifs', endpoints.tarifs);
  await downloadFile(year, 'factors', endpoints.factors);
  await downloadFile(year, 'deductions', endpoints.deductions);
  // Personal taxes are maintained from official sources per year (data/raw/<year>/personalTaxes.json);
  // probing the ESTV calculator is a separate step: yarn importdata <year> --download-personal-taxes

  console.log(`Download complete for ${year}\n`);
};
