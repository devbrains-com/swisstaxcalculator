/* eslint-disable no-console */
import fs from 'fs';
import path from 'path';
import { PersonnelTaxChurchConfession, PersonnelTaxItem, PersonnelTaxRaw } from './types';
import { dataParsedBasePath, dataRawBasePath } from '../constants';

const churchConfessions: PersonnelTaxChurchConfession[] = ['protestant', 'roman', 'christ'];

export const parsePersonnelTax = (raw: PersonnelTaxRaw): PersonnelTaxItem | undefined => {
  const base = raw.Single.other;
  const church: PersonnelTaxItem['church'] = {};
  churchConfessions.forEach((confession) => {
    const extra = raw.Single[confession] - base;
    if (extra !== 0) church[confession] = extra;
  });

  if (base === 0 && Object.keys(church).length === 0) return undefined;

  const item: PersonnelTaxItem = { base };
  if (Object.keys(church).length > 0) item.church = church;

  const singleRoman = raw.Single.roman;
  if (raw.MarriedRoman === 2 * singleRoman) {
    item.perPerson = true;
  } else if (raw.MarriedRoman !== singleRoman) {
    console.warn(
      `  Unexpected personal tax for married couples in ${raw.BfsID}: single ${singleRoman}, married ${raw.MarriedRoman}`
    );
  }

  return item;
};

export const importAndParsePersonnelTaxes = (year: number) => {
  const rawPath = path.resolve(`${dataRawBasePath}${year}/personalTaxes.json`);
  if (!fs.existsSync(rawPath)) {
    console.warn(
      `  No personal taxes for ${year} (${rawPath} missing), the nearest available year is used.` +
        ` Run "yarn importdata ${year} --download-personal-taxes" to probe them.`
    );
    return;
  }

  console.log('Start loading personal taxes');
  const raw = JSON.parse(fs.readFileSync(rawPath).toString()) as { response: PersonnelTaxRaw[] };

  const parsed: Record<number, PersonnelTaxItem> = {};
  raw.response.forEach((item) => {
    const personnelTax = parsePersonnelTax(item);
    if (personnelTax) parsed[item.BfsID] = personnelTax;
  });

  const filePath = path.resolve(`${dataParsedBasePath}${year}/`);
  fs.mkdirSync(filePath, { recursive: true });
  fs.writeFileSync(`${filePath}/personalTaxes.json`, JSON.stringify(parsed));
  console.log(`Saved personal taxes for ${Object.keys(parsed).length} locations`);
};
