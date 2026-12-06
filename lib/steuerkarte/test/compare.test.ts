import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { CompareMapResult, TaxColumns } from '../../taxes/compareMap';
import type { TaxMapLocations } from '../../taxes/taxMap';
import { CAPITAL_STATE_PARAMS } from '../capital';
import {
  buildCompareModel,
  compareAsTaxMapResult,
  compareCounts,
  compareAmountText,
  compareDifference,
  compareIsAbout,
  compareNeutralText,
  compareParts,
  compareShares,
  compareSide,
  compareWord,
  federalAt,
  federalExceptions,
  federalLabel,
  inCantonsText,
  splitIncome
} from '../compare';
import {
  defaultMarriageInputs,
  householdText,
  isExampleHousehold,
  MARRIAGE_STATE_PARAMS,
  MARRIAGE_VERSUS,
  marriageConfessionText,
  marriageFields,
  marriageQuery,
  MAX_COUPLE_INCOME,
  marriageRequest,
  parseStoredMarriage,
  partnerIncomes,
  previousHouseholdText,
  readMarriageQuery,
  readStoredMarriage,
  sanitizeMarriageFields,
  splitShort,
  splitText,
  writeStoredMarriage
} from '../marriage';
import type { StoredMarriage } from '../marriage';
import { chf } from '../format';
import { buildModel, prepareLocations } from '../model';
import { TaxInputError } from '../../taxes';
import { normalizeMarriageMapInput } from '../../taxes/marriageMap';
import { marriageMapLimits } from '../../taxes/marriageMapInput';
import { clearAllStored, MARRIAGE_STORAGE_KEY, STATE_PARAMS } from '../storage';
import { summaryBootScript, viewBootScript } from '../boot';

const locations = prepareLocations({
  year: 2026,
  version: 'test',
  bfs: [261, 1701, 6417, 3271, 4003, 191, 2701],
  name: ['Zürich', 'Baar', 'Les Verrières', 'Buchs (SG)', 'Buchs (AG)', 'Dübendorf', 'Basel'],
  canton: ['ZH', 'ZG', 'NE', 'SG', 'AG', 'ZH', 'BS'],
  rateCanton: [98, 82, 125, 105, 112, 98, 100],
  rateCity: [119, 51, 73, 118, 100, 96, 0]
} satisfies TaxMapLocations);

/** Columns with the given totals: federal tax, 60 % canton, the rest municipality, no church */
const columns = (bund: number, total: number[], church = 0): TaxColumns => ({
  bund,
  canton: total.map((t) => Math.round((t - bund - church) * 0.6)),
  city: total.map((t) => t - bund - church - Math.round((t - bund - church) * 0.6)),
  church: total.map(() => church),
  personal: total.map(() => 0),
  total
});

/** a − b: +2’000, +900, −20, +20, −1’500, +2’000, −300 */
const compared: CompareMapResult = {
  year: 2026,
  version: 'test',
  home: 261,
  a: columns(1000, [12000, 6900, 9980, 8020, 7500, 11000, 9700]),
  b: columns(400, [10000, 6000, 10000, 8000, 9000, 9000, 10000]),
  batches: 3,
  calcMs: 1
};
const household = { income: 150000, relationship: 'm' as const, children: 2, adjusted: 0 };

describe('compare mode: the difference of two scenarios', () => {
  test('a − b per recipient and municipality', () => {
    const difference = compareDifference(compared.a, compared.b);
    expect(difference.total).toEqual([2000, 900, -20, 20, -1500, 2000, -300]);
    expect(difference.bund).toBe(600);
    for (let i = 0; i < difference.total.length; i++)
      expect(
        difference.bund + difference.canton[i] + difference.city[i] + difference.church[i]
      ).toBe(difference.total[i]);
  });

  test('the difference as a result of the shared map model', () => {
    const result = compareAsTaxMapResult(compared, household);
    expect(result).toMatchObject({
      year: 2026,
      version: 'test',
      home: 261,
      income: 150000,
      relationship: 'm',
      children: 2,
      persons: [],
      bund: 600
    });
    expect(result.total).toEqual([2000, 900, -20, 20, -1500, 2000, -300]);
  });

  test('the model is centred on 0, whatever the residence', () => {
    const result = compareAsTaxMapResult(compared, household);
    const model = buildCompareModel(result, locations, 261);
    expect(model.reference).toBe(0);
    expect(model.summary).toBeUndefined();
    // the value of an item is the difference itself
    for (const item of model.g.items) expect(item.diff).toBe(item.value);
    const cls = (bfs: number) => model.g.byId.get(bfs)!.cls;
    const { band } = model.breaks;
    expect(band).toBe(30);
    // inside the band: about no difference; above 0: classes 5 to 7; below: 1 to 3
    expect(cls(6417)).toBe(4);
    expect(cls(3271)).toBe(4);
    expect(cls(261)).toBeGreaterThan(4);
    expect(cls(1701)).toBeGreaterThan(4);
    expect(cls(4003)).toBeLessThan(4);
    expect(cls(2701)).toBeLessThan(4);
    // the residence is still an item of the views
    expect(model.g.home?.id).toBe(261);
    expect(model.homeIndex).toBe(0);
    // without a residence the model is the same
    const anywhere = buildCompareModel(result, locations, null);
    expect(anywhere.reference).toBe(0);
    expect(anywhere.g.items.map((item) => [item.id, item.cls])).toEqual(
      model.g.items.map((item) => [item.id, item.cls])
    );
    expect(anywhere.g.home).toBeUndefined();
  });

  test('the ranking starts with the largest difference, or with the smallest', () => {
    const result = compareAsTaxMapResult(compared, household);
    const desc = buildCompareModel(result, locations, null);
    expect(desc.g.items.map((item) => item.value)).toEqual([2000, 2000, 900, 20, -20, -300, -1500]);
    // ties share the rank
    expect(desc.g.items.map((item) => item.rank)).toEqual([1, 1, 3, 4, 5, 6, 7]);
    const asc = buildCompareModel(result, locations, null, 'asc');
    expect(asc.g.items.map((item) => item.value)).toEqual([-1500, -300, -20, 20, 900, 2000, 2000]);
    expect(asc.g.items[0].rank).toBe(1);
    // the classes do not depend on the order
    expect(asc.g.byId.get(4003)!.cls).toBe(desc.g.byId.get(4003)!.cls);
    // cantons: the median of their municipalities (ZH: 2’000)
    expect(desc.k.items[0]).toMatchObject({ canton: 'ZH', value: 2000 });
    expect(asc.k.items[0]).toMatchObject({ canton: 'AG', value: -1500 });
  });

  test('the default model of the other maps is unchanged', () => {
    const result = compareAsTaxMapResult(compared, household);
    const model = buildModel(result, locations, 261);
    expect(model.reference).toBe(2000);
    expect(model.summary).toBeDefined();
    expect(model.g.items[0].value).toBe(-1500);
  });

  test('sides, words and counts', () => {
    const breaks = { band: 60 };
    expect(compareSide(61, breaks)).toBe(1);
    expect(compareSide(60, breaks)).toBe(0);
    expect(compareSide(-60, breaks)).toBe(0);
    expect(compareSide(-61, breaks)).toBe(-1);
    expect(compareWord(500, MARRIAGE_VERSUS, breaks)).toBe('Heiratsstrafe');
    expect(compareWord(-500, MARRIAGE_VERSUS, breaks)).toBe('Heiratsbonus');
    // inside the band: about the same; "kein Unterschied" is exactly CHF 0 only
    expect(compareWord(12, MARRIAGE_VERSUS, breaks)).toBe('etwa gleich');
    expect(compareWord(-60, MARRIAGE_VERSUS, breaks)).toBe('etwa gleich');
    expect(compareWord(0, MARRIAGE_VERSUS, breaks)).toBe('kein Unterschied');
    expect(compareWord(0.4, MARRIAGE_VERSUS, breaks)).toBe('kein Unterschied');
    expect(compareIsAbout(13, breaks)).toBe(true);
    expect(compareIsAbout(0, breaks)).toBe(false);
    expect(compareIsAbout(61, breaks)).toBe(false);
    // the band is the one of the model: it depends on the amounts
    expect(compareNeutralText(breaks)).toBe('etwa gleich (±CHF 60)');
    expect(compareNeutralText({ band: 1500 })).toBe('etwa gleich (±CHF 1’500)');
    expect(compareAmountText(13, MARRIAGE_VERSUS)).toBe('CHF 13 mehr pro Jahr');
    expect(compareAmountText(-1234, MARRIAGE_VERSUS)).toBe('CHF 1’234 weniger pro Jahr');
    const model = buildCompareModel(compareAsTaxMapResult(compared, household), locations, null);
    expect(compareCounts(model.g)).toEqual({ negative: 2, same: 2, positive: 3 });
    expect(compareCounts(undefined)).toEqual({ negative: 0, same: 0, positive: 0 });
  });

  test('both scenarios of a municipality by recipient', () => {
    const { parts, total } = compareParts(compared, locations, 0);
    expect(parts.map((part) => part.key)).toEqual(['bund', 'canton', 'city']);
    expect(parts[0]).toMatchObject({ a: 1000, b: 400, diff: 600, everywhere: true });
    expect(total).toEqual({ a: 12000, b: 10000, diff: 2000 });
    expect(parts.reduce((sum, part) => sum + part.diff, 0)).toBe(total.diff);
    for (const part of parts) expect(part.diff).toBe(part.a - part.b);
  });

  test('Basel has one line for canton and city; church tax and credits are their own lines', () => {
    const basel = compareParts(compared, locations, 6);
    expect(basel.parts.map((part) => part.key)).toEqual(['bund', 'canton']);
    expect(basel.parts[1].label).toBe('Kanton (inkl. Stadt Basel)');
    expect(basel.parts[1].a).toBe(8700);
    expect(basel.total.diff).toBe(-300);

    const withChurch = {
      a: columns(1000, [12000, 6900, 9980, 8020, 7500, 11000, 9700], 200),
      b: columns(400, [10000, 6000, 10000, 8000, 9000, 9000, 10000], 300)
    };
    const church = compareParts(withChurch, locations, 0).parts.find((p) => p.key === 'church');
    expect(church).toMatchObject({ label: 'Kirche', a: 200, b: 300, diff: -100 });

    // a credit (child credits that are not in a column of their own) closes the sum
    const credited = {
      a: { ...compared.a, total: compared.a.total.map((t) => t - 250) },
      b: compared.b
    };
    const result = compareParts(credited, locations, 0);
    const credit = result.parts.find((p) => p.key === 'credit');
    expect(credit).toMatchObject({ a: -250, b: 0, diff: -250 });
    expect(result.parts.reduce((sum, part) => sum + part.diff, 0)).toBe(result.total.diff);
  });

  test('the federal share of a difference is the same everywhere', () => {
    expect(compareShares(compared, 0)).toEqual({ total: 2000, bund: 600, local: 1400 });
    expect(compareShares(compared, 4)).toEqual({ total: -1500, bund: 600, local: -2100 });
  });

  test('a federal tax of its own in a canton (joint children in TI)', () => {
    // scenario b pays 150 of federal tax instead of 400 in Baar and Buchs (SG), as if these were
    // in Ticino
    const totals = [10000, 5750, 10000, 7750, 9000, 9000, 10000];
    const usual = columns(400, totals);
    const ticino = columns(150, totals);
    const pick = (key: 'canton' | 'city') =>
      usual[key].map((value, index) => (index === 1 || index === 3 ? ticino[key][index] : value));
    const own: CompareMapResult = {
      ...compared,
      b: { ...usual, canton: pick('canton'), city: pick('city'), bundOther: { 1: 150, 3: 150 } }
    };
    const canton = (index: number) => (index === 1 || index === 3 ? 'TI' : locations.canton[index]);
    const places = {
      bfs: locations.bfs,
      canton: locations.canton.map((_, index) => canton(index))
    };
    expect(federalAt(own.b, 0)).toBe(400);
    expect(federalAt(own.b, 1)).toBe(150);
    expect(federalAt(own.a, 1)).toBe(1000);
    expect(federalExceptions(own, places)).toEqual(['TI']);
    expect(federalExceptions(compared, places)).toEqual([]);

    const difference = compareDifference(own.a, own.b);
    expect(difference.bund).toBe(600);
    expect(difference.bundOther).toEqual({ 1: 850, 3: 850 });
    for (let i = 0; i < difference.total.length; i++)
      expect(
        federalAt(difference, i) + difference.canton[i] + difference.city[i] + difference.church[i]
      ).toBe(difference.total[i]);
    // both scenarios with the same exception: the difference has none
    expect(compareDifference(own.b, own.b)).not.toHaveProperty('bundOther');
    expect(compareDifference(compared.a, compared.b)).not.toHaveProperty('bundOther');

    // the federal line of a municipality: its own amounts, and where they are not the usual ones
    const there = compareParts(own, places, 1);
    expect(there.parts[0]).toMatchObject({
      key: 'bund',
      a: 1000,
      b: 150,
      diff: 850,
      except: { cantons: ['TI'], here: true }
    });
    expect(there.parts[0].everywhere).toBeUndefined();
    expect(there.parts.reduce((sum, part) => sum + part.diff, 0)).toBe(there.total.diff);
    expect(there.parts.some((part) => part.key === 'credit')).toBe(false);
    const elsewhere = compareParts(own, places, 0);
    expect(elsewhere.parts[0]).toMatchObject({
      a: 1000,
      b: 400,
      diff: 600,
      except: { cantons: ['TI'], here: false }
    });
    expect(compareShares(own, 1)).toEqual({ total: 1150, bund: 850, local: 300 });
    expect(compareShares(own, 0)).toEqual({ total: 2000, bund: 600, local: 1400 });

    // in a few words
    expect(federalLabel()).toBe('überall gleich');
    expect(federalLabel({ cantons: ['TI'], here: true })).toBe('Wert im Tessin');
    expect(federalLabel({ cantons: ['TI'], here: false })).toBe('Gleich ausserhalb des Tessins');
    expect(federalLabel({ cantons: ['TI', 'GE'], here: true })).toBe('Wert in TI, GE');
    expect(federalLabel({ cantons: ['TI', 'GE'], here: false })).toBe(
      'Gleich ausserhalb von TI, GE'
    );
    expect(inCantonsText(['Tessin'])).toBe('im Kanton Tessin');
    expect(inCantonsText(['Tessin', 'Genf'])).toBe('in den Kantonen Tessin und Genf');
    expect(inCantonsText(['Tessin', 'Genf', 'Bern'])).toBe('in den Kantonen Tessin, Genf und Bern');
  });

  test('the split of a household income', () => {
    expect(splitIncome(150000, 40)).toEqual([90000, 60000]);
    expect(splitIncome(150000, 0)).toEqual([150000, 0]);
    expect(splitIncome(150000, 50)).toEqual([75000, 75000]);
    // whole francs that add up, the first partner never earns less
    expect(splitIncome(100001, 50)).toEqual([50001, 50000]);
    expect(splitIncome(99999, 35)).toEqual([64999, 35000]);
    for (const percent of [-5, 80]) {
      const [first, second] = splitIncome(1000, percent);
      expect(first + second).toBe(1000);
      expect(second).toBeLessThanOrEqual(first);
    }
  });
});

describe('marriage map: inputs, address and storage', () => {
  test('defaults and request', () => {
    const inputs = defaultMarriageInputs();
    expect(inputs).toEqual({ income: 150000, split: 40, wealth: 0, confession: 'other' });
    expect(partnerIncomes(inputs)).toEqual([90000, 60000]);
    expect(marriageRequest({ home: 261, children: 2 }, inputs)).toEqual({
      bfs: 261,
      income1: 90000,
      income2: 60000,
      children: 2,
      wealth: 0,
      confession: 'other'
    });
    expect(marriageRequest({ home: null, children: 0 }, inputs)?.bfs).toBeUndefined();
    // no valid income: nothing to calculate
    expect(
      marriageRequest({ home: 261, children: 0 }, { ...inputs, income: null })
    ).toBeUndefined();
    expect(splitText(40)).toBe('60 % / 40 %');
    expect(splitText(0)).toBe('100 % / 0 %');
    expect(splitShort(40)).toBe('60/40');
    // the household in a line, and whether it is still the example of a first visit
    expect(householdText(inputs, 0, chf)).toBe('CHF 150’000 · 60/40 · keine Kinder');
    expect(householdText({ income: 180000, split: 30 }, 2, chf)).toBe(
      'CHF 180’000 · 70/30 · 2 Kinder'
    );
    expect(householdText({ income: null, split: 0 }, 1, chf)).toBe('CHF – · 100/0 · 1 Kind');
    expect(isExampleHousehold(inputs, 0)).toBe(true);
    expect(isExampleHousehold(inputs, 1)).toBe(false);
    expect(isExampleHousehold({ ...inputs, split: 35 }, 0)).toBe(false);
    expect(isExampleHousehold({ ...inputs, wealth: 1 }, 0)).toBe(false);
    expect(marriageConfessionText('roman')).toBe('katholisch');
  });

  test('the address names only what differs from the defaults', () => {
    const defaults = defaultMarriageInputs();
    expect(marriageQuery({ home: null, children: 0 }, defaults)).toEqual({});
    expect(marriageQuery({ home: 261, children: 2 }, defaults)).toEqual({ bfs: '261', kids: '2' });
    const inputs = { income: 180000, split: 30, wealth: 400000, confession: 'roman' as const };
    const query = marriageQuery({ home: 351, children: 1 }, inputs);
    expect(query).toEqual({
      bfs: '351',
      income: '180000',
      split: '30',
      kids: '1',
      wealth: '400000',
      conf: 'kath'
    });
    // and back
    expect(readMarriageQuery(new URLSearchParams(query))).toEqual({
      home: 351,
      children: 1,
      inputs
    });
    for (const name of Object.keys(query)) expect(MARRIAGE_STATE_PARAMS).toContain(name);
  });

  test('an address with invalid values falls back to the defaults', () => {
    const read = readMarriageQuery(
      new URLSearchParams('bfs=abc&kids=12&income=-5&split=77&wealth=1e9&conf=zzz')
    );
    expect(read).toEqual({ home: null, children: 0, inputs: defaultMarriageInputs() });
    // the slider moves in steps of 5
    expect(readMarriageQuery(new URLSearchParams('split=32')).inputs.split).toBe(30);
    expect(readMarriageQuery(new URLSearchParams('split=0')).inputs.split).toBe(0);
    expect(readMarriageQuery(new URLSearchParams('income=0')).inputs.income).toBe(0);
  });

  test('one limit of the income: the field, the address, the storage and the API', () => {
    expect(MAX_COUPLE_INCOME).toBe(marriageMapLimits.income);
    const at = (income: number, split: number) =>
      marriageRequest(
        { home: null, children: 0 },
        { ...readMarriageQuery(new URLSearchParams(`income=${income}&split=${split}`)).inputs }
      )!;
    // whatever the address and the slider allow, the API accepts: 75 Mio at 100 / 0, the limit
    // itself at any split
    for (const [income, split] of [
      [75_000_000, 0],
      [MAX_COUPLE_INCOME, 0],
      [MAX_COUPLE_INCOME, 50],
      [MAX_COUPLE_INCOME - 1, 35]
    ]) {
      const request = at(income, split);
      expect(request.income1! + request.income2!).toBe(income);
      expect(() => normalizeMarriageMapInput(request)).not.toThrow();
    }
    // above it: the address and the storage fall back to the default, the API rejects
    expect(at(MAX_COUPLE_INCOME + 1, 0).income1).toBe(150000);
    expect(sanitizeMarriageFields({ income: MAX_COUPLE_INCOME + 1 }).income).toBe(150000);
    expect(sanitizeMarriageFields({ income: MAX_COUPLE_INCOME }).income).toBe(MAX_COUPLE_INCOME);
    expect(() => normalizeMarriageMapInput({ income1: MAX_COUPLE_INCOME, income2: 1 })).toThrow(
      TaxInputError
    );
  });

  test('stored fields: an invalid field is its default', () => {
    expect(sanitizeMarriageFields(null)).toEqual(marriageFields());
    expect(marriageFields()).toEqual({ ...defaultMarriageInputs(), view: null, order: 'desc' });
    expect(
      sanitizeMarriageFields({
        income: null,
        split: 15,
        wealth: 2000,
        confession: 'christ',
        view: 'k',
        order: 'asc'
      })
    ).toEqual({
      income: null,
      split: 15,
      wealth: 2000,
      confession: 'christ',
      view: 'k',
      order: 'asc'
    });
    expect(
      sanitizeMarriageFields({
        income: '5',
        split: 51,
        wealth: -1,
        confession: 'x',
        view: 'z',
        order: 1
      })
    ).toEqual(marriageFields());
  });

  test('a stored state is read back, anything else is ignored', () => {
    const state: StoredMarriage = {
      v: 1,
      id: 'abc-1',
      fields: {
        income: 200000,
        split: 25,
        wealth: 0,
        confession: 'other',
        view: 'g',
        order: 'asc'
      },
      search: '?income=200000&split=25'
    };
    expect(parseStoredMarriage(JSON.stringify(state))).toEqual(state);
    for (const raw of [null, '', 'x', '[]', '{}', JSON.stringify({ ...state, v: 2 })])
      expect(parseStoredMarriage(raw)).toBeUndefined();
    expect(parseStoredMarriage(JSON.stringify({ v: 1, id: 5, fields: 3, search: 4 }))).toEqual({
      v: 1,
      id: '0',
      fields: marriageFields(),
      search: ''
    });
  });

  test('a previous result is named by the inputs it was calculated for', () => {
    const inputs = defaultMarriageInputs();
    const shown = {
      incomes: [90000, 60000] as const,
      children: 0,
      wealth: 0,
      confession: 'other' as const
    };
    // the result of the inputs: nothing to name
    expect(previousHouseholdText(shown, inputs, 0, chf)).toBe('');
    // the split was moved after it: the result on screen is the one of 60/40
    expect(previousHouseholdText(shown, { ...inputs, split: 0 }, 0, chf)).toBe('60/40');
    expect(previousHouseholdText(shown, { ...inputs, income: 200000 }, 2, chf)).toBe(
      'CHF 150’000 · keine Kinder'
    );
    expect(
      previousHouseholdText(
        { incomes: [130000, 70000], children: 1, wealth: 400000, confession: 'roman' },
        { ...inputs, split: 35 },
        1,
        chf
      )
    ).toBe('CHF 200’000 · Vermögen CHF 400’000 · katholisch');
    expect(previousHouseholdText(shown, { ...inputs, wealth: 100000, income: null }, 0, chf)).toBe(
      'CHF 150’000 · kein Vermögen'
    );
  });

  describe('in the browser', () => {
    let store: Map<string, string>;
    beforeEach(() => {
      store = new Map();
      (globalThis as unknown as { window: unknown }).window = {
        localStorage: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, value: string) => void store.set(key, value),
          removeItem: (key: string) => void store.delete(key)
        }
      };
    });
    afterEach(() => {
      delete (globalThis as unknown as { window?: unknown }).window;
    });

    test('written, read and removed under its own key', () => {
      const state: StoredMarriage = { v: 1, id: 'a', fields: marriageFields(), search: '' };
      expect(readStoredMarriage()).toBeUndefined();
      expect(writeStoredMarriage(state)).toBe(true);
      expect([...store.keys()]).toEqual([MARRIAGE_STORAGE_KEY]);
      expect(readStoredMarriage()).toEqual(state);
      expect(writeStoredMarriage(null)).toBe(true);
      expect(store.size).toBe(0);
    });

    test('"Angaben löschen" removes the inputs of this page too', () => {
      writeStoredMarriage({ v: 1, id: 'a', fields: marriageFields(), search: '' });
      clearAllStored();
      expect(store.has(MARRIAGE_STORAGE_KEY)).toBe(false);
    });
  });

  test('without a storage the page works: nothing is read, nothing throws', () => {
    expect(readStoredMarriage()).toBeUndefined();
    expect(writeStoredMarriage(null)).toBe(false);
  });

  test('the boot scripts know the parameters of every map page', () => {
    // each page has its own list: a parameter of another page is not a link (`?sort=` on `/`)
    for (const script of [summaryBootScript, viewBootScript]) {
      for (const params of [STATE_PARAMS, CAPITAL_STATE_PARAMS, MARRIAGE_STATE_PARAMS])
        expect(script).toContain(JSON.stringify(params));
      expect(script).toContain(MARRIAGE_STORAGE_KEY);
      expect(script).toContain('heirat');
    }
    expect(STATE_PARAMS).not.toContain('sort');
  });
});
