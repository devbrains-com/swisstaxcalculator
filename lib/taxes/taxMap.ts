import { getParsedTaxYears } from './helpers';
import { loadLocations } from './location';
import { TaxInput, TaxRelationship } from './typesClient';
import { calculateTaxesBatch, TaxInputError } from '.';

/** Input of the tax map: only what the user entered */
export interface TaxMapInput {
  year?: number;
  /** BFS number of the home municipality */
  bfs: number;
  /** Yearly gross income of the household (default: 100'000) */
  income?: number;
  relationship?: Extract<TaxRelationship, 's' | 'm'>;
  children?: number;
}

/**
 * Taxes of all municipalities of a year, column-oriented (index i of every array belongs to
 * municipality bfs[i]), only what the page needs. The federal tax is the same everywhere.
 */
export interface TaxMapResult {
  year: number;
  home: number;
  income: number;
  relationship: 's' | 'm';
  children: number;
  bund: number;
  bfs: number[];
  canton: number[];
  city: number[];
  church: number[];
  personal: number[];
  /** Taxes to pay (incl. federal tax, after credits) */
  total: number[];
  /** Duration of the batch calculation on the server in ms */
  calcMs: number;
}

export const taxMapDefaultIncome = 100000;
const maxIncome = 100_000_000;

const currentYear = () => {
  const years = getParsedTaxYears();
  const year = new Date().getFullYear();
  return years.includes(year) ? year : years[years.length - 1];
};

const fail = (message: string): never => {
  throw new TaxInputError(message);
};

/** Validates the user input and fills in the defaults */
export const normalizeTaxMapInput = (input: TaxMapInput) => {
  const year = input.year === undefined ? currentYear() : Number(input.year);
  if (!getParsedTaxYears().includes(year)) fail(`Tax year ${input.year} is not supported`);
  const bfs = Number(input.bfs);
  if (!Number.isInteger(bfs)) fail('Invalid municipality');
  const income = input.income === undefined ? taxMapDefaultIncome : Number(input.income);
  if (!Number.isFinite(income) || income < 0 || income > maxIncome) fail('Invalid income');
  const relationship = input.relationship ?? 's';
  if (relationship !== 's' && relationship !== 'm') fail('Invalid relationship');
  const children = input.children === undefined ? 0 : Number(input.children);
  if (!Number.isInteger(children) || children < 0 || children > 20)
    fail('Invalid number of children');
  return { year, bfs, income: Math.round(income), relationship, children };
};

/** Calculates the taxes of the user input in every municipality of the year (one batch) */
export const calculateTaxMap = async (rawInput: TaxMapInput): Promise<TaxMapResult> => {
  const { year, bfs, income, relationship, children } = normalizeTaxMapInput(rawInput);
  const locations = (await loadLocations(year)).list;
  if (!locations.some((location) => location.BfsID === bfs)) {
    fail(`Municipality ${bfs} does not exist in ${year}`);
  }

  // Simple case: gross salary, no church, no wealth; married = single earner (refined later)
  const persons: TaxInput['persons'] = [
    { age: 40, confession: 'other', incomeType: 'gross', income }
  ];
  if (relationship === 'm') {
    persons.push({ age: 40, confession: 'other', incomeType: 'gross', income: 0 });
  }
  const inputs: TaxInput[] = locations.map((location) => ({
    calculationType: 'incomeAndWealth',
    relationship,
    locationId: location.BfsID,
    cantonId: location.CantonID,
    year,
    children,
    fortune: 0,
    persons
  }));

  const start = performance.now();
  const results = await calculateTaxesBatch(inputs);
  const calcMs = performance.now() - start;

  const n = results.length;
  const result: TaxMapResult = {
    year,
    home: bfs,
    income,
    relationship,
    children,
    bund: results[0]?.taxesIncomeBund ?? 0,
    bfs: new Array(n),
    canton: new Array(n),
    city: new Array(n),
    church: new Array(n),
    personal: new Array(n),
    total: new Array(n),
    calcMs: Math.round(calcMs * 10) / 10
  };
  results.forEach((r, i) => {
    result.bfs[i] = locations[i].BfsID;
    result.canton[i] = r.taxesIncomeCanton + r.taxesFortuneCanton;
    result.city[i] = r.taxesIncomeCity + r.taxesFortuneCity;
    result.church[i] = r.taxesIncomeChurch + r.taxesFortuneChurch;
    result.personal[i] = r.taxesPersonnel;
    result.total[i] = r.taxesTotalNet;
  });
  return result;
};
