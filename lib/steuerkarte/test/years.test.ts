import { describe, expect, test } from 'vitest';
import type { YearMapDetailResult } from '../../taxes/yearMap';
import { summaryBootScript, viewBootScript } from '../boot';
import { compareAsTaxMapResult, compareCounts, compareWord } from '../compare';
import { buildModel, prepareLocations } from '../model';
import { STATE_PARAMS } from '../storage';
import {
  driverLines,
  expectedYears,
  residenceAfter,
  mainDriverText,
  originNotes,
  percentChange,
  rateText,
  readYearFrom,
  readYearOrder,
  storedHomeOf,
  YEAR_PARAMS,
  yearChoices,
  yearQuery,
  yearVersus
} from '../years';

const range = (first: number, last: number) =>
  Array.from({ length: last - first + 1 }, (_, i) => first + i);

const taxes = (total: number, personal = 0) => ({
  bund: 0,
  canton: total - personal,
  city: 0,
  church: 0,
  personal,
  credit: 0,
  total
});

/** Zürich 2025 → 2026 as the server returns it (yearMap.test.ts) */
const zurich: YearMapDetailResult = {
  year: 2026,
  from: 2025,
  bfs: 261,
  sources: [{ bfs: 261, name: 'Zürich', canton: 'ZH', share: 1 }],
  partial: [],
  taxes: { from: taxes(12151, 24), to: taxes(11925, 24) },
  drivers: [
    { key: 'rate', amount: -143 },
    { key: 'tariff', amount: -83 }
  ],
  tariff: { bund: -3, local: -80 },
  rates: { canton: { from: 98, to: 95 }, city: { from: 119, to: 119 } },
  taxable: {
    canton: { from: 84388, to: 84388 },
    bund: { from: 85488, to: 85488 },
    wealth: { from: 0, to: 0 }
  },
  changes: []
};

describe('years of the page', () => {
  test('until the first response: the latest year with geometry, back to the first year', () => {
    expect(expectedYears([2026])).toEqual({ to: 2026, fromYears: range(2010, 2025) });
    // 2027 added to the geometry years: the page expects 2027 against 2026
    expect(expectedYears([2026, 2027])).toEqual({ to: 2027, fromYears: range(2010, 2026) });
  });

  test('the picker: the year before, every fifth year, the first one', () => {
    expect(yearChoices(range(2010, 2025))).toEqual([
      { year: 2025, previous: true },
      { year: 2020, previous: false },
      { year: 2015, previous: false },
      { year: 2010, previous: false }
    ]);
    expect(yearChoices(range(2010, 2026)).map((choice) => choice.year)).toEqual([
      2026, 2025, 2020, 2015, 2010
    ]);
    expect(yearChoices([])).toEqual([]);
  });

  test('the address: `von` is a year the page can compare, else the default', () => {
    const expected = expectedYears([2026]);
    expect(readYearFrom('2010', expected)).toBe(2010);
    expect(readYearFrom('2025', expected)).toBe(2025);
    for (const raw of [null, '', '2026', '2027', '2009', '1999', '20100', 'abc', '2010.5', '-2010'])
      expect(readYearFrom(raw, expected)).toBeNull();
    expect(readYearOrder('tiefer')).toBe('asc');
    expect(readYearOrder(null)).toBe('desc');
    expect(readYearOrder('bonus')).toBe('desc');
    expect(yearQuery(null, 'desc')).toEqual({ von: undefined, sort: undefined });
    expect(yearQuery(2015, 'asc')).toEqual({ von: '2015', sort: 'tiefer' });
  });

  test('its parameters are not the ones of the household: a link with them restores the stored inputs', () => {
    for (const name of YEAR_PARAMS) expect(STATE_PARAMS).not.toContain(name);
  });

  test('the boot scripts know the page: the stored household, never the comparison of places', () => {
    for (const script of [summaryBootScript, viewBootScript]) {
      expect(script).toContain('j=/^\\/(jahresvergleich|eigenmietwert)/.test(location.pathname)');
    }
    // `cmp` reserves the room of the compared places of the income map: not on this page
    expect(summaryBootScript).toContain('var v=!c&&!h&&!j&&(');
  });

  test('a residence of an earlier year: shown as the municipality that continues it, stored as it was', () => {
    // sent 703, the server answered for 718 (the map moved on to the year of the merger)
    const settled = residenceAfter(703, 718, 703);
    expect(settled).toEqual({ home: 718, alias: { stored: 703, shown: 718 } });
    const alias = settled?.alias;
    // the page shows 718, the storage and the other maps keep 703
    expect(storedHomeOf(718, alias)).toBe(703);
    // another residence chosen on the page is stored as chosen
    expect(storedHomeOf(261, alias)).toBe(261);
    expect(storedHomeOf(null, alias)).toBeNull();
    expect(storedHomeOf(718, undefined)).toBe(718);
    // the usual case: the server answers for the municipality that was sent
    expect(residenceAfter(261, 261, 261)).toBeUndefined();
    // no residence, or it changed while the request was on its way
    expect(residenceAfter(undefined, null, null)).toBeUndefined();
    expect(residenceAfter(703, 718, 261)).toBeUndefined();
    expect(residenceAfter(703, null, null)).toBeUndefined();
    // a number year B does not know (a typo in a link): no residence
    expect(residenceAfter(99999, null, 99999)).toEqual({ home: null });
  });

  test('words: the later year is scenario a, a positive difference is "höher"', () => {
    const versus = yearVersus(2026, 2025);
    expect(versus).toMatchObject({ a: '2026', b: '2025', positive: 'höher', negative: 'tiefer' });
    expect(versus.caption).toBe('Steuern 2026 gegenüber 2025, CHF pro Jahr');
    // the ranking sheet of a phone names the years in the place of its count
    expect(versus.pair).toBe('2026 gegenüber 2025');
    expect(yearVersus(undefined, undefined).pair).toBeUndefined();
    expect(compareWord(300, versus, { band: 20 })).toBe('höher');
    expect(compareWord(-300, versus, { band: 20 })).toBe('tiefer');
    expect(compareWord(-5, versus, { band: 20 })).toBe('etwa gleich');
    expect(yearVersus(undefined, undefined).caption).toBe(
      'Steuern im Jahresvergleich, CHF pro Jahr'
    );
  });

  test('a change in percent of the earlier amount', () => {
    expect(percentChange(12151, 11925)).toBe('−1,9 %');
    expect(percentChange(10000, 11200)).toBe('+12 %');
    expect(percentChange(8032, 14797)).toBe('+84 %');
    expect(percentChange(10000, 10003)).toBe('±0 %');
    expect(percentChange(10000, 10000)).toBe('±0 %');
    expect(percentChange(0, 100)).toBeUndefined();
    expect(percentChange(-50, 100)).toBeUndefined();
  });
});

describe('the map of two years', () => {
  const locations = prepareLocations({
    year: 2026,
    version: 'test',
    bfs: [261, 293, 6831],
    name: ['Zürich', 'Wädenswil', 'Moutier'],
    canton: ['ZH', 'ZH', 'JU'],
    rateCanton: [95, 95, 285],
    rateCity: [119, 102, 190]
  });
  const columns = (bund: number, total: number[]) => ({
    bund,
    canton: total.map((value) => value - bund),
    city: total.map(() => 0),
    church: total.map(() => 0),
    personal: total.map(() => 0),
    total
  });

  test('year B minus year A, centred on 0: lower taxes are on the negative side', () => {
    const difference = compareAsTaxMapResult(
      {
        year: 2026,
        version: 'test',
        home: 261,
        // a: 2026, b: 2025
        a: columns(1721, [11925, 11116, 17249]),
        b: columns(1724, [12151, 11000, 17771]),
        batches: 2,
        calcMs: 1
      },
      { income: 100000, relationship: 's', children: 0, adjusted: 0 }
    );
    expect(difference.total).toEqual([-226, 116, -522]);
    expect(difference.bund).toBe(-3);
    const model = buildModel(difference, locations, 261, { centre: 'zero', descending: true });
    // the ranking starts with the largest increase
    expect(model.g.items.map((item) => item.name)).toEqual(['Wädenswil', 'Zürich', 'Moutier']);
    expect(compareCounts(model.g)).toEqual({ negative: 2, same: 0, positive: 1 });
    const turned = buildModel(difference, locations, 261, { centre: 'zero', descending: false });
    expect(turned.g.items[0].name).toBe('Moutier');
  });
});

describe('why, in words', () => {
  test('multipliers that changed, the two halves of the tariff', () => {
    const lines = driverLines(zurich, 'ZH');
    expect(lines).toEqual([
      { key: 'rate', label: 'Steuerfuss', amount: -143, notes: ['Kanton 98 % → 95 %'] },
      {
        key: 'tariff',
        label: 'Tarif',
        amount: -83,
        notes: ['Bund −3', 'Kanton, Gemeinde −80']
      }
    ]);
    expect(mainDriverText(lines)).toBe('Vor allem Steuerfuss: Kanton 98 % → 95 %');
    expect(mainDriverText(lines.slice(0, 1))).toBe('Steuerfuss: Kanton 98 % → 95 %');
    expect(mainDriverText([...lines].reverse())).toBe('Vor allem der Tarif');
    expect(mainDriverText(lines.slice(1))).toBe('Der Tarif');
    expect(mainDriverText([])).toBeUndefined();
  });

  test('a merged municipality: the range of the multipliers of its predecessors', () => {
    expect(rateText({ from: 98, to: 95 })).toBe('98 % → 95 %');
    expect(rateText({ from: 105.5893, to: 102, low: 104, high: 131 })).toBe('104–131 % → 102 %');
    expect(rateText({ from: 302.5, to: 300 })).toBe('302,5 % → 300 %');
    // the same average as today, but the predecessors differed: still named
    const lines = driverLines(
      {
        ...zurich,
        drivers: [{ key: 'rate', amount: -40 }],
        rates: { city: { from: 102, to: 102, low: 96, high: 120 } }
      },
      'ZH'
    );
    expect(lines[0].notes).toEqual(['Gemeinde 96–120 % → 102 %']);
  });

  test('deductions, the personal tax, only one half of the tariff, a change of canton', () => {
    const lines = driverLines(
      {
        ...zurich,
        taxes: { from: taxes(1000, 20), to: taxes(900, 40) },
        drivers: [
          { key: 'deductions', amount: -157 },
          { key: 'tariff', amount: -30 },
          { key: 'personal', amount: 20 },
          { key: 'credit', amount: -10 }
        ],
        tariff: { bund: -30, local: 0 },
        changes: [
          { id: 'ins', label: 'Versicherungsprämien', kind: 'deduction', from: 2600, to: 2900 },
          { id: 'net', label: 'Nettolohn', kind: 'net', from: 90379, to: 89987 },
          { id: 'x', label: 'Berufskosten', kind: 'deduction', from: 2000, to: 2100 }
        ]
      },
      'ZH'
    );
    expect(lines.map((line) => [line.label, line.notes])).toEqual([
      ['Abzüge', ['Versicherungsprämien 2’600 → 2’900', 'Nettolohn 90’379 → 89’987']],
      ['Tarif', ['Bund']],
      ['Personalsteuer', ['20 → 40']],
      ['Kinder-Gutschrift', []]
    ]);
    expect(mainDriverText(lines)).toBe('Vor allem Abzüge: Versicherungsprämien 2’600 → 2’900');

    const moved = driverLines(
      {
        ...zurich,
        sources: [{ bfs: 700, name: 'Moutier', canton: 'BE', share: 1 }],
        drivers: [{ key: 'tariff', amount: -519 }],
        tariff: { bund: -3, local: -516 },
        rates: {}
      },
      'JU'
    );
    expect(moved[0].notes).toEqual(['Kantonswechsel BE → JU', 'Bund −3', 'Kanton, Gemeinde −516']);
  });

  test('where the municipality comes from: merger, canton, territory, records of the source', () => {
    const base = { from: 2018, sources: zurich.sources, partial: [] };
    expect(originNotes(base, { name: 'Zürich', canton: 'ZH' })).toEqual([]);
    expect(
      originNotes(
        {
          ...base,
          since: 2019,
          sources: [
            { bfs: 142, name: 'Wädenswil', canton: 'ZH', share: 0.8882 },
            { bfs: 140, name: 'Schönenberg (ZH)', canton: 'ZH', share: 0.0753 },
            { bfs: 134, name: 'Hütten', canton: 'ZH', share: 0.0366 }
          ]
        },
        { name: 'Wädenswil', canton: 'ZH' }
      )
    ).toEqual([
      'Ab Steuerjahr 2019 fusioniert aus Wädenswil, Schönenberg (ZH) und Hütten. 2018: Mittel der 3 Gemeinden, nach Einwohnern gewichtet.'
    ]);
    // many predecessors: the largest three by name
    const many = Array.from({ length: 13 }, (_, i) => ({
      bfs: 5000 + i,
      name: `Ort ${i + 1}`,
      canton: 'TI',
      share: 1 / 13
    }));
    expect(originNotes({ ...base, from: 2010, since: 2018, sources: many })[0]).toBe(
      'Ab Steuerjahr 2018 fusioniert aus Ort 1, Ort 2, Ort 3 und 10 weiteren. 2010: Mittel der 13 Gemeinden, nach Einwohnern gewichtet.'
    );
    expect(
      originNotes(
        { ...base, from: 2025, sources: [{ bfs: 700, name: 'Moutier', canton: 'BE', share: 1 }] },
        { name: 'Moutier', canton: 'JU' },
        (code) => ({ BE: 'Bern', JU: 'Jura' })[code] ?? code
      )
    ).toEqual(['2025 im Kanton Bern, heute im Kanton Jura.']);
    expect(
      originNotes(
        { ...base, sources: [{ bfs: 1, name: 'Alt', canton: 'ZH', share: 1 }] },
        { name: 'Neu', canton: 'ZH' }
      )
    ).toEqual(['2018 unter dem Namen Alt.']);
    const flagged = originNotes(
      {
        ...base,
        from: 2013,
        partial: [{ bfs: 10, name: 'Nachbar', year: 2015 }],
        stale: '2012-12-31'
      },
      { name: 'Zürich', canton: 'ZH' }
    );
    expect(flagged).toEqual([
      '2015 kam ein Gebietsteil von Nachbar dazu. Er ist nicht eingerechnet.',
      'Die ESTV-Daten 2013 führen eine Gemeinde, die seit dem 31.12.2012 aufgehoben ist.'
    ]);
    for (const note of flagged) expect(note).not.toMatch(/ß/);
  });
});
