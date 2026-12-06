import { describe, expect, test } from 'vitest';
import { exampleHome } from '../../taxes/homeReform';
import { STATE_PARAMS } from '../storage';
import {
  firstBuyerAssumption,
  firstBuyerChoices,
  firstBuyerRows,
  firstBuyerText,
  homeText,
  pendingHome,
  pendingHomeText,
  readFirstBuyer,
  readReformOrder,
  REFORM_PARAMS,
  REFORM_SOURCES,
  reformLines,
  reformQuery,
  reformReasonText,
  reformVersus,
  wealthTaxText,
  withExampleHome
} from '../reform';

const side = (today: number, after: number) => ({ today, after });

describe('the address of the map of the imputed rental value', () => {
  test('the first purchase: a year from 2019 to 2028, anything else is no first-time buyer', () => {
    expect(firstBuyerChoices()).toEqual([
      2028, 2027, 2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019
    ]);
    expect(readFirstBuyer('2024')).toBe(2024);
    expect(readFirstBuyer('2019')).toBe(2019);
    expect(readFirstBuyer('2028')).toBe(2028);
    for (const raw of [null, '', '2018', '2029', '24', '2024.5', ' 2024', 'ja', '-2024']) {
      expect(readFirstBuyer(raw)).toBeNull();
    }
  });

  test('the order of the ranking and the query', () => {
    expect(readReformOrder('tiefer')).toBe('asc');
    expect(readReformOrder(null)).toBe('desc');
    expect(readReformOrder('x')).toBe('desc');
    expect(reformQuery(null, 'desc')).toEqual({ erst: undefined, sort: undefined });
    expect(reformQuery(2024, 'asc')).toEqual({ erst: '2024', sort: 'tiefer' });
  });

  test('its parameters are not the ones of the household', () => {
    for (const name of REFORM_PARAMS) expect(STATE_PARAMS).not.toContain(name);
  });
});

describe('the words of the map of the imputed rental value', () => {
  test('the comparison: the rules of 2029 against today', () => {
    const versus = reformVersus();
    expect([versus.a, versus.b]).toEqual(['ab 2029', 'heute']);
    expect([versus.positive, versus.negative]).toEqual(['höher', 'tiefer']);
    expect(versus.pair).toBe('Ab 2029 gegenüber heute');
  });

  test('the example home stands in while none is entered, and replaces a rent', () => {
    const own = { rentalValue: 18_000 };
    expect(withExampleHome({ home: own })).toEqual({ more: { home: own }, example: false });
    const filled = withExampleHome({ rent: 24_000, wealth: 50_000 });
    expect(filled).toEqual({ more: { wealth: 50_000, home: { ...exampleHome } }, example: true });
    // the example is a copy: the inputs of the page never change the constant
    expect(filled.more.home).not.toBe(exampleHome);
  });

  test('the home in a line', () => {
    expect(homeText(exampleHome)).toBe('Eigenmietwert CHF 24’000 · Schuldzinsen CHF 9’000');
    expect(homeText({ rentalValue: 18_000 })).toBe('Eigenmietwert CHF 18’000 · keine Schuldzinsen');
    expect(homeText({ rentalValue: 0, interest: 0 })).toBe(
      'Eigenmietwert CHF 0 · keine Schuldzinsen'
    );
  });

  test('the first-time buyer deduction in words and per year', () => {
    expect(firstBuyerText('m', 2028)).toBe(
      'Ersterwerb, Bezug 2028: 2029 höchstens CHF 10’000 Schuldzinsen abziehbar, der Höchstbetrag sinkt jedes Jahr um CHF 1’000, letztmals 2038'
    );
    expect(firstBuyerText('s', 2024)).toBe(
      'Ersterwerb, Bezug 2024: 2029 höchstens CHF 3’000 Schuldzinsen abziehbar, der Höchstbetrag sinkt jedes Jahr um CHF 500, letztmals 2034'
    );
    expect(firstBuyerText('m', 2019)).toBe(
      'Ersterwerb, Bezug 2019: 2029 höchstens CHF 1’000 Schuldzinsen abziehbar, danach nichts mehr'
    );
    expect(firstBuyerText('m', 2018)).toBe('Ersterwerb, Bezug 2018: kein Abzug mehr ab 2029');
    // the interest of the home caps the deduction of a year, the limit falls below it later
    expect(firstBuyerRows('m', 2026, 4_500)).toEqual([
      { year: 2029, limit: 8_000, deducted: 4_500 },
      { year: 2030, limit: 7_000, deducted: 4_500 },
      { year: 2031, limit: 6_000, deducted: 4_500 },
      { year: 2032, limit: 5_000, deducted: 4_500 },
      { year: 2033, limit: 4_000, deducted: 4_000 },
      { year: 2034, limit: 3_000, deducted: 3_000 },
      { year: 2035, limit: 2_000, deducted: 2_000 },
      { year: 2036, limit: 1_000, deducted: 1_000 }
    ]);
    expect(firstBuyerRows('s', 2018, 9_000)).toEqual([]);
  });

  test('what the map assumes about a first-time buyer: the year of occupancy, both spouses', () => {
    expect(firstBuyerAssumption('m')).toMatch(
      /erstmals bewohnen konntet.*Beide erwerben zum ersten Mal/
    );
    expect(firstBuyerAssumption('s')).toMatch(/erstmals bewohnen konntest/);
    expect(firstBuyerAssumption('s')).not.toMatch(/Ehepaare/);
  });

  test('amounts of a home without its imputed rental value wait, and the note names the example', () => {
    expect(pendingHome(undefined)).toBe(false);
    expect(pendingHome({})).toBe(false);
    expect(pendingHome({ interest: undefined })).toBe(false);
    expect(pendingHome({ interest: 15_000 })).toBe(true);
    expect(pendingHome({ value: 900_000, mortgage: 0 })).toBe(true);
    // with an imputed rental value (0 too) the home is sent as entered
    expect(pendingHome({ rentalValue: 0, interest: 15_000 })).toBe(false);
    expect(pendingHome({ rentalValue: 20_000 })).toBe(false);
    expect(pendingHomeText()).toBe(
      'Eigenmietwert fehlt: Die Karte rechnet noch mit dem Beispiel (Eigenmietwert CHF 24’000 · Schuldzinsen CHF 9’000 · Steuerwert CHF 800’000 · Hypothek CHF 600’000). Deine Angaben zählen, sobald der Eigenmietwert eingetragen ist.'
    );
    // what is sent meanwhile is the whole example, never a mix with the entered amounts
    expect(withExampleHome({}).more.home).toEqual({ ...exampleHome });
  });

  test('the wealth tax in a line: never "unchanged" where the brake of Bern is not calculated', () => {
    const same = side(2_000, 2_000);
    expect(wealthTaxText({ wealthTax: same })).toBe(
      'Vermögenssteuer: Steuerwert und Hypothek zählen wie heute'
    );
    expect(wealthTaxText({ wealthTax: same, wealthBrake: 'unknown' })).toMatch(
      /nicht berechnet \(Ertrag des übrigen Vermögens unbekannt\)/
    );
    expect(wealthTaxText({ wealthTax: side(2_550, 1_876), wealthBrake: 'applied' })).toMatch(
      /ändert über die Berner Vermögenssteuerbremse/
    );
    expect(wealthTaxText({ wealthTax: same, wealthBrake: 'applied' })).toMatch(
      /eingerechnet, hier ohne Änderung/
    );
  });

  test('the sources are official', () => {
    expect(REFORM_SOURCES.length).toBeGreaterThanOrEqual(5);
    for (const { url } of REFORM_SOURCES) {
      expect(new URL(url).hostname).toMatch(/(^|\.)(admin\.ch|be\.ch)$/);
    }
  });
});

describe('the rows that change', () => {
  const detail = {
    rows: [
      { key: 'rentalValue' as const, canton: side(24_000, 0), bund: side(24_000, 0) },
      {
        key: 'maintenance' as const,
        canton: side(4_800, 0),
        bund: side(2_400, 0),
        flat: { canton: true, bund: true }
      },
      { key: 'interest' as const, canton: side(9_000, 6_000), bund: side(9_000, 6_000) }
    ],
    taxable: { canton: side(100_000, 92_800), bund: side(105_000, 95_400), wealth: side(0, 0) },
    wealthTax: side(500, 500)
  };

  test('income and deductions with their effect on the taxable income, the federal amounts where they differ', () => {
    expect(reformLines(detail, 2024)).toEqual([
      { key: 'rentalValue', label: 'Eigenmietwert', canton: side(24_000, 0), effect: -1 },
      {
        key: 'maintenance',
        label: 'Abzug Unterhalt',
        note: 'heute pauschal',
        canton: side(4_800, 0),
        bund: side(2_400, 0),
        effect: 1
      },
      {
        key: 'interest',
        label: 'Abzug Schuldzinsen',
        note: 'Ersterwerb, Bezug 2024',
        canton: side(9_000, 6_000),
        effect: 1
      },
      {
        key: 'taxable',
        label: 'Steuerbares Einkommen',
        canton: side(100_000, 92_800),
        bund: side(105_000, 95_400),
        effect: -1
      }
    ]);
    expect(reformReasonText(detail)).toBe('Steuerbares Einkommen CHF 7’200 tiefer');
  });

  test('the wealth tax only where it moves, the reason of a home that changes nothing', () => {
    const lines = reformLines({ ...detail, rows: [], wealthTax: side(2_550, 1_876) });
    expect(lines.map((line) => line.key)).toEqual(['taxable', 'wealthTax']);
    expect(lines[1].effect).toBe(-1);
    const none = { canton: side(80_000, 80_000), bund: side(80_000, 80_000), wealth: side(0, 0) };
    expect(reformReasonText({ taxable: none })).toBeUndefined();
    expect(reformReasonText({ taxable: { ...none, canton: side(80_000, 83_000) } })).toBe(
      'Steuerbares Einkommen CHF 3’000 höher'
    );
    expect(reformReasonText({ taxable: { ...none, bund: side(80_000, 79_000) } })).toBe(
      'Steuerbares Einkommen Bund CHF 1’000 tiefer'
    );
  });
});
