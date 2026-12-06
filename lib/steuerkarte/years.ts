import type { YearMapDetailResult, YearMapDriver, YearMapRate } from '../taxes/yearMap';
import { taxMapGeometryYears } from '../taxes/taxMapYears';
import { YEAR_MAP_FIRST_YEAR, yearMapPresets } from '../taxes/yearMapYears';
import type { CompareOrder, MapVersus } from './compare';
import { chf, signed, steuerfuss } from './format';

/**
 * The year comparison (/jahresvergleich): its years, how they travel in the address and its
 * words. The map itself is the compare mode (lib/steuerkarte/compare.ts): scenario a is the tax
 * year B (the later one), b the tax year A; a − b is what the household pays more or less.
 */

/** The parameters of the address that belong to the page (the household has its own) */
export const YEAR_PARAMS: readonly string[] = ['von', 'sort'];

/**
 * The years until the first response names them (the first paint of the page): B is the latest
 * year with map geometry, A every year from the first one with tax data. The response decides.
 */
export const expectedYears = (geometry: readonly number[] = taxMapGeometryYears) => {
  const to = Math.max(...geometry);
  const fromYears: number[] = [];
  for (let year = YEAR_MAP_FIRST_YEAR; year < to; year++) fromYears.push(year);
  return { to, fromYears };
};

/**
 * Year A of the address (`von`): a year the page can expect to compare, else null (the default,
 * the year before B). A year the server does not offer after all is dropped with its response.
 */
export const readYearFrom = (raw: string | null, expected = expectedYears()): number | null => {
  if (raw === null || !/^\d{4}$/.test(raw)) return null;
  const year = Number(raw);
  return expected.fromYears.includes(year) ? year : null;
};

/** `sort=tiefer`: the ranking starts with the largest decrease */
export const readYearOrder = (raw: string | null): CompareOrder =>
  raw === 'tiefer' ? 'asc' : 'desc';

export const yearQuery = (from: number | null, order: CompareOrder) => ({
  von: from === null ? undefined : String(from),
  sort: order === 'asc' ? 'tiefer' : undefined
});

/**
 * A residence of an earlier year on the map of year B. The stored residence is shared with the
 * other maps, which can show an earlier year (the year comparison moves to a new tax year as soon
 * as its data are complete): a municipality that merges on 1 January is still one of theirs. The
 * server answers for the municipality that continues it; the page shows that one and keeps the
 * stored number as it is.
 */
export interface HomeAlias {
  /** The residence as stored and as the other maps know it */
  stored: number;
  /** The municipality of year B that continues it: the residence of this page */
  shown: number;
}

/**
 * After a response of the year comparison, what became of the residence: `sent` is the residence
 * of the request, `answered` the one the response is for (the server resolves a number of an
 * earlier year, null: no municipality of year B), `home` the residence now. The answer decides,
 * not the list of municipalities that happens to be loaded (the first list can be of another year
 * than the map, and it can arrive before or after the answer). undefined: nothing changes (the
 * server answered for the municipality that was sent, there was none, or the residence changed
 * while the request was on its way).
 */
export const residenceAfter = (
  sent: number | null | undefined,
  answered: number | null,
  home: number | null
): { home: number | null; alias?: HomeAlias } | undefined => {
  if (typeof sent !== 'number' || home !== sent || answered === sent) return undefined;
  return answered === null
    ? { home: null }
    : { home: answered, alias: { stored: sent, shown: answered } };
};

/**
 * Another tab stored a residence (`stored`). If it is the municipality this page shows for an
 * earlier number (another map resolved the same number and stored what continues it), that is
 * the stored residence from now on: the alias ends, the earlier number is not written back.
 */
export const aliasAfterStored = (alias: HomeAlias | undefined, stored: number | null) =>
  alias && stored === alias.shown ? undefined : alias;

/** The residence to store and to hand to the other maps: the stored number behind an alias */
export const storedHomeOf = (home: number | null, alias: HomeAlias | undefined) =>
  alias && home === alias.shown ? alias.stored : home;

/** A year of the picker */
export interface YearChoice {
  year: number;
  /** The year before B: the default of the page (not written to the address) */
  previous: boolean;
}

/**
 * The years the picker offers at a glance: the year before, every fifth year and the first one.
 * Every other year is in its list (`fromYears`, the latest first).
 */
export const yearChoices = (fromYears: readonly number[]): YearChoice[] => {
  if (!fromYears.length) return [];
  const previous = Math.max(...fromYears);
  return [
    { year: previous, previous: true },
    ...yearMapPresets(fromYears).map((year) => ({ year, previous: false }))
  ];
};

/** The words of the comparison of two tax years (the map shows year B − year A) */
export const yearVersus = (to: number | undefined, from: number | undefined): MapVersus => ({
  a: to === undefined ? 'heute' : String(to),
  b: from === undefined ? 'früher' : String(from),
  positive: 'höher',
  negative: 'tiefer',
  adjective: true,
  unit: 'CHF pro Jahr',
  period: 'pro Jahr',
  caption:
    to === undefined || from === undefined
      ? 'Steuern im Jahresvergleich, CHF pro Jahr'
      : `Steuern ${to} gegenüber ${from}, CHF pro Jahr`,
  // the years are an input of the page: the ranking sheet names them (they are not in its rows)
  ...(to === undefined || from === undefined ? {} : { pair: `${to} gegenüber ${from}` })
});

/** A change in percent of the earlier amount: "−1,9 %", "+12 %" (undefined: nothing to refer to) */
export const percentChange = (from: number, to: number) => {
  if (!(from > 0)) return undefined;
  const value = ((to - from) / from) * 100;
  const digits = Math.abs(value) < 10 ? 1 : 0;
  const rounded = Number(value.toFixed(digits));
  if (rounded === 0) return '±0 %';
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded).toFixed(digits).replace('.', ',')} %`;
};

/* ───────────────────────────── why: the drivers in words ───────────────────────────── */

/** One reason of the change, with its amount and what is behind it */
export interface DriverLine {
  key: YearMapDriver['key'];
  label: string;
  amount: number;
  /** A few words each: "Kanton 98 % → 95 %" */
  notes: string[];
}

const DRIVER_LABELS: Record<YearMapDriver['key'], string> = {
  rate: 'Steuerfuss',
  tariff: 'Tarif',
  deductions: 'Abzüge',
  personal: 'Personalsteuer',
  credit: 'Kinder-Gutschrift'
};

/** "98 % → 95 %"; a merged municipality: "104–131 % → 102 %" (its municipalities of year A) */
export const rateText = (rate: YearMapRate) => {
  const from =
    rate.low !== undefined && rate.high !== undefined
      ? `${steuerfuss(rate.low)}–${steuerfuss(rate.high)}`
      : steuerfuss(rate.from);
  return `${from} % → ${steuerfuss(rate.to)} %`;
};

const rateChanged = (rate: YearMapRate | undefined): rate is YearMapRate =>
  rate !== undefined &&
  (rate.from !== rate.to || (rate.low !== undefined && rate.low !== rate.high));

/** Canton names where a municipality of year A is in another canton than the one of year B */
const movedFrom = (detail: Pick<YearMapDetailResult, 'sources'>, canton: string | undefined) =>
  canton === undefined
    ? []
    : [...new Set(detail.sources.map((source) => source.canton))].filter((c) => c !== canton);

/**
 * What changed the taxes, the largest part first (the order of the server), each with a few
 * words: the multipliers that changed, the federal and the cantonal part of the tariff, the
 * deductions that moved most. `canton`: the canton of the municipality in year B.
 */
export const driverLines = (
  detail: Pick<
    YearMapDetailResult,
    'drivers' | 'rates' | 'tariff' | 'changes' | 'taxes' | 'sources'
  >,
  canton?: string
): DriverLine[] =>
  detail.drivers.map(({ key, amount }) => {
    const notes: string[] = [];
    if (key === 'rate') {
      const { canton: cantonRate, city, church } = detail.rates;
      if (rateChanged(cantonRate)) notes.push(`Kanton ${rateText(cantonRate)}`);
      if (rateChanged(city)) notes.push(`Gemeinde ${rateText(city)}`);
      if (rateChanged(church)) notes.push(`Kirche ${rateText(church)}`);
    } else if (key === 'tariff') {
      const { bund, local } = detail.tariff;
      const moved = movedFrom(detail, canton);
      if (moved.length && canton) notes.push(`Kantonswechsel ${moved.join(', ')} → ${canton}`);
      if (bund !== 0 && local !== 0) {
        notes.push(`Bund ${signed(bund)}`, `Kanton, Gemeinde ${signed(local)}`);
      } else if (bund !== 0) {
        notes.push('Bund');
      } else if (local !== 0 && !moved.length) {
        notes.push('Kanton, Gemeinde');
      }
    } else if (key === 'deductions') {
      for (const change of detail.changes.slice(0, 2)) {
        notes.push(`${change.label} ${chf(change.from)} → ${chf(change.to)}`);
      }
    } else if (key === 'personal') {
      notes.push(`${chf(detail.taxes.from.personal)} → ${chf(detail.taxes.to.personal)}`);
    }
    return { key, label: DRIVER_LABELS[key], amount, notes };
  });

/**
 * The main reason in a line: "Steuerfuss: Kanton 98 % → 95 %", "Vor allem Abzüge:
 * Versicherungsprämien 2’600 → 2’900", "Vor allem der Tarif" (its two halves are no reason of
 * their own); undefined: nothing changed
 */
export const mainDriverText = (lines: readonly DriverLine[]) => {
  const main = lines[0];
  if (!main) return undefined;
  const only = lines.length === 1;
  if (main.key === 'tariff') return only ? 'Der Tarif' : 'Vor allem der Tarif';
  const what = main.notes.length ? `${main.label}: ${main.notes[0]}` : main.label;
  return only ? what : `Vor allem ${what}`;
};

/* ───────────────────────────── where the municipality comes from ───────────────────────────── */

const listNames = (names: string[], most = 4) => {
  const shown = names.length > most ? names.slice(0, most - 1) : names;
  const rest = names.length - shown.length;
  if (rest > 0) return `${shown.join(', ')} und ${rest} weiteren`;
  return shown.length > 1
    ? `${shown.slice(0, -1).join(', ')} und ${shown[shown.length - 1]}`
    : (shown[0] ?? '');
};

const dateText = (iso: string) => {
  const [year, month, day] = iso.split('-').map(Number);
  return day && month && year ? `${day}.${month}.${year}` : iso;
};

/**
 * What to know about the municipality between the two years, in short sentences: a merger (the
 * value of year A is an average), territory it received (not in the average), a record of the
 * source that is out of date.
 */
export const originNotes = (
  detail: Pick<YearMapDetailResult, 'from' | 'sources' | 'since' | 'partial' | 'stale'>,
  target?: { name: string; canton: string },
  cantonName: (code: string) => string = (code) => code
): string[] => {
  const notes: string[] = [];
  const { sources, from } = detail;
  if (sources.length > 1) {
    // `since` is the first tax year with one record, not the date of the merger (Bellinzona
    // merged in April 2017 and is taxed as one municipality from 2018): named as a tax year
    const names = listNames(sources.map((source) => source.name));
    notes.push(
      `${detail.since !== undefined ? `Ab Steuerjahr ${detail.since} fusioniert` : 'Fusioniert'} aus ${names}. ${from}: Mittel der ${sources.length} Gemeinden, nach Einwohnern gewichtet.`
    );
  } else if (sources.length === 1 && target) {
    const [source] = sources;
    if (source.canton !== target.canton) {
      notes.push(
        `${from} im Kanton ${cantonName(source.canton)}, heute im Kanton ${cantonName(target.canton)}.`
      );
    } else if (source.name !== target.name) {
      notes.push(`${from} unter dem Namen ${source.name}.`);
    }
  }
  for (const part of detail.partial) {
    notes.push(
      `${part.year} kam ein Gebietsteil von ${part.name} dazu. Er ist nicht eingerechnet.`
    );
  }
  if (detail.stale !== undefined) {
    notes.push(
      `Die ESTV-Daten ${from} führen eine Gemeinde, die seit dem ${dateText(detail.stale)} aufgehoben ist.`
    );
  }
  return notes;
};
