import {
  exampleHome,
  firstBuyerInterest,
  firstBuyerMaximum,
  firstBuyerPurchaseYears,
  firstBuyerSchedule,
  homeReformYear
} from '../taxes/homeReform';
import type { ReformMapDetailResult, ReformMapRow, ReformSide } from '../taxes/reformMap';
import type { TaxMapHomeInput, TaxMapMoreInput } from '../taxes/taxMapInput';
import type { CompareOrder, MapVersus } from './compare';
import { chf } from './format';

/**
 * The map of the abolition of the imputed rental value (/eigenmietwert): how its inputs travel in
 * the address and its words. The map itself is the compare mode (lib/steuerkarte/compare.ts):
 * scenario a is the household under the rules of 2029, b under today's rules; a − b is what it
 * pays more or less after the reform. The rules: lib/taxes/homeReform.ts.
 */

/** The parameters of the address that belong to the page (the household has its own) */
export const REFORM_PARAMS: readonly string[] = ['erst', 'sort'];

/** The years of a first purchase the page offers, the latest first: 2028 to 2019 */
export const firstBuyerChoices = (): number[] => {
  const [first, last] = firstBuyerPurchaseYears();
  const years: number[] = [];
  for (let year = last; year >= first; year--) years.push(year);
  return years;
};

/** `erst=2024`: the year of the first purchase (null: no first-time buyer, or not a valid year) */
export const readFirstBuyer = (raw: string | null): number | null => {
  if (raw === null || !/^\d{4}$/.test(raw)) return null;
  const year = Number(raw);
  const [first, last] = firstBuyerPurchaseYears();
  return year >= first && year <= last ? year : null;
};

/** `sort=tiefer`: the ranking starts with the largest decrease */
export const readReformOrder = (raw: string | null): CompareOrder =>
  raw === 'tiefer' ? 'asc' : 'desc';

export const reformQuery = (firstBuyer: number | null, order: CompareOrder) => ({
  erst: firstBuyer === null ? undefined : String(firstBuyer),
  sort: order === 'asc' ? 'tiefer' : undefined
});

/** The words of the comparison (the map shows the rules of 2029 − today's rules) */
export const reformVersus = (): MapVersus => ({
  a: `ab ${homeReformYear}`,
  b: 'heute',
  positive: 'höher',
  negative: 'tiefer',
  adjective: true,
  unit: 'CHF pro Jahr',
  period: 'pro Jahr',
  caption: `Steuern ohne Eigenmietwert gegenüber heute, CHF pro Jahr`,
  pair: `Ab ${homeReformYear} gegenüber heute`
});

/**
 * What is sent as "Mehr Angaben": the inputs of the household, with the example home while none
 * is entered (the map compares an own home; a tenant's rent does not go with one)
 */
export const withExampleHome = (
  more: TaxMapMoreInput
): { more: TaxMapMoreInput; example: boolean } => {
  if (more.home) return { more, example: false };
  const { rent: _rent, ...rest } = more;
  return { more: { ...rest, home: { ...exampleHome } }, example: true };
};

/** The home in a line: "Eigenmietwert CHF 24’000 · Schuldzinsen CHF 9’000" */
export const homeText = (home: Pick<TaxMapHomeInput, 'rentalValue' | 'interest'>) => {
  const interest = home.interest ?? 0;
  return `Eigenmietwert CHF ${chf(home.rentalValue)} · ${
    interest > 0 ? `Schuldzinsen CHF ${chf(interest)}` : 'keine Schuldzinsen'
  }`;
};

/**
 * The first-time buyer deduction in words: "Ersterwerb 2024: 2029 bis CHF 6’000 abziehbar, jedes
 * Jahr CHF 1’000 weniger, letztmals 2034"
 */
export const firstBuyerText = (relationship: 's' | 'm', purchaseYear: number) => {
  const schedule = firstBuyerSchedule(relationship, purchaseYear);
  if (!schedule.length) return `Ersterwerb ${purchaseYear}: kein Abzug mehr ab ${homeReformYear}`;
  const [first] = schedule;
  const last = schedule[schedule.length - 1];
  const step = firstBuyerMaximum[relationship] / 10;
  return schedule.length === 1
    ? `Ersterwerb ${purchaseYear}: ${first.year} bis CHF ${chf(first.limit)} Schuldzinsen abziehbar, danach nichts mehr`
    : `Ersterwerb ${purchaseYear}: ${first.year} bis CHF ${chf(first.limit)} Schuldzinsen abziehbar, jedes Jahr CHF ${chf(step)} weniger, letztmals ${last.year}`;
};

/** The deduction of every remaining year: [{ year: 2029, limit: 6000, deducted: 6000 }, …] */
export const firstBuyerRows = (relationship: 's' | 'm', purchaseYear: number, interest: number) =>
  firstBuyerSchedule(relationship, purchaseYear).map(({ year, limit }) => ({
    year,
    limit,
    deducted: firstBuyerInterest(interest, relationship, purchaseYear, year)
  }));

/* ───────────────────────────── the rows that change ───────────────────────────── */

/** A row of the table «Was sich ändert»: the amounts of the canton and of the federal tax */
export interface ReformLine {
  key: ReformMapRow['key'] | 'taxable' | 'wealthTax';
  label: string;
  /** A few words below the label: "Pauschale", "Ersterwerb 2024" */
  note?: string;
  canton: ReformSide;
  /** The federal amounts where they are not the cantonal ones (the federal tax has no wealth tax) */
  bund?: ReformSide;
  /** What the row does to the taxable income after the reform: it rises (1), falls (−1) */
  effect: -1 | 0 | 1;
}

const LABELS: Record<ReformMapRow['key'], string> = {
  rentalValue: 'Eigenmietwert',
  maintenance: 'Abzug Unterhalt',
  interest: 'Abzug Schuldzinsen',
  other: 'Übrige Abzüge'
};

const same = (a: ReformSide, b: ReformSide) => a.today === b.today && a.after === b.after;

/**
 * The rows of a municipality that change, in the order of the calculation, then the taxable
 * income they add up to and, where it moves (Bern), the wealth tax. The federal column is only
 * named where it differs from the cantonal one.
 */
export const reformLines = (
  detail: Pick<ReformMapDetailResult, 'rows' | 'taxable' | 'wealthTax'>,
  firstBuyer?: number | null
): ReformLine[] => {
  const lines: ReformLine[] = detail.rows.map((row) => {
    const income = row.key === 'rentalValue';
    const change = row.canton.after - row.canton.today || row.bund.after - row.bund.today;
    const notes: string[] = [];
    if (row.key === 'maintenance' && row.flat) {
      const { canton, bund } = row.flat;
      notes.push(
        canton && bund
          ? 'heute pauschal'
          : canton
            ? 'heute pauschal (Bund: effektiv)'
            : bund
              ? 'heute effektiv (Bund: pauschal)'
              : 'heute effektiv'
      );
    }
    if (row.key === 'interest' && row.canton.after > 0 && firstBuyer) {
      notes.push(`Ersterwerb ${firstBuyer}`);
    }
    if (row.key === 'other') notes.push('hängen vom Einkommen ab');
    return {
      key: row.key,
      label: LABELS[row.key],
      ...(notes.length ? { note: notes.join(' · ') } : {}),
      canton: row.canton,
      ...(same(row.canton, row.bund) ? {} : { bund: row.bund }),
      // an income that falls lowers the taxable income, a deduction that falls raises it
      effect: (Math.sign(income ? change : -change) || 0) as -1 | 0 | 1
    };
  });
  const { canton, bund } = detail.taxable;
  lines.push({
    key: 'taxable',
    label: 'Steuerbares Einkommen',
    canton,
    ...(same(canton, bund) ? {} : { bund }),
    effect: (Math.sign(canton.after - canton.today) || 0) as -1 | 0 | 1
  });
  if (detail.wealthTax.today !== detail.wealthTax.after) {
    lines.push({
      key: 'wealthTax',
      label: 'Vermögenssteuer',
      note: 'Bern: Vermögenssteuerbremse nach Ertrag',
      canton: detail.wealthTax,
      effect: (Math.sign(detail.wealthTax.after - detail.wealthTax.today) || 0) as -1 | 0 | 1
    });
  }
  return lines;
};

/**
 * The main reason in a line, for the summary: what the home adds to the taxable income today and
 * what stays of it. "Heute zählen CHF 10’200 mehr als Einkommen", "Heute senkt das Eigenheim das
 * Einkommen um CHF 14’000"; undefined: the reform changes nothing for this home
 */
export const reformReasonText = (detail: Pick<ReformMapDetailResult, 'taxable'>) => {
  const change = detail.taxable.canton.after - detail.taxable.canton.today;
  if (change === 0) {
    const federal = detail.taxable.bund.after - detail.taxable.bund.today;
    if (federal === 0) return undefined;
    return federal < 0
      ? `Steuerbares Einkommen Bund CHF ${chf(-federal)} tiefer`
      : `Steuerbares Einkommen Bund CHF ${chf(federal)} höher`;
  }
  return change < 0
    ? `Steuerbares Einkommen CHF ${chf(-change)} tiefer`
    : `Steuerbares Einkommen CHF ${chf(change)} höher`;
};

/** The official sources of the rules, cited on the page («Warum?») and in the docs */
export const REFORM_SOURCES: readonly { label: string; what: string; url: string }[] = [
  {
    label: 'Bundesgesetz über den Systemwechsel bei der Wohneigentumsbesteuerung',
    what: 'vom 20.12.2024, BBl 2025 23: DBG Art. 21, 32, 33, 33a, 205g; StHG Art. 7, 9, 9b, 78h',
    url: 'https://www.fedlex.admin.ch/eli/fga/2025/23/de'
  },
  {
    label: 'Bundesbeschluss über die kantonalen Liegenschaftssteuern auf Zweitliegenschaften',
    what: 'vom 20.12.2024, BBl 2025 17: BV Art. 127 Abs. 2bis; Volksabstimmung vom 28.9.2025',
    url: 'https://www.fedlex.admin.ch/eli/fga/2025/17/de'
  },
  {
    label: 'Bundesrat: Inkrafttreten am 1. Januar 2029',
    what: 'Medienmitteilung vom 1.4.2026',
    url: 'https://www.admin.ch/de/newnsb/yGTqBPowRqyVh0zPokW-q'
  },
  {
    label: 'EFD: Reform der Wohneigentumsbesteuerung',
    what: 'Übersicht und Fragen und Antworten (Schuldzinsen, Ersterwerberabzug, Kantone)',
    url: 'https://www.efd.admin.ch/de/wohneigentumsbesteuerung'
  },
  {
    label: 'Liegenschaftskostenverordnung, Entwurf in Vernehmlassung',
    what: 'Medienmitteilung vom 18.11.2026, Vernehmlassung bis 4.3.2027: Zählung der zehn Jahre des Ersterwerberabzugs',
    url: 'https://www.efd.admin.ch/de/newnsb/cMRcBbv5OK0u'
  },
  {
    label: 'ESTV: Systemwechsel bei der Wohneigentumsbesteuerung',
    what: 'Dossier der Steuerverwaltung',
    url: 'https://www.estv.admin.ch/de/systemwechsel-bei-der-wohneigentumsbesteuerung'
  }
];
