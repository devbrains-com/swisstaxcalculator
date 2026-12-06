import {
  exampleHome,
  firstBuyerInterest,
  firstBuyerMaximum,
  firstBuyerOccupancyYears,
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

/** The years of occupancy of a first home the page offers, the latest first: 2028 to 2019 */
export const firstBuyerChoices = (): number[] => {
  const [first, last] = firstBuyerOccupancyYears();
  const years: number[] = [];
  for (let year = last; year >= first; year--) years.push(year);
  return years;
};

/**
 * `erst=2024`: the year the first home could be lived in (null: no first-time buyer, or not a
 * valid year). The name of the parameter is the one of the first version (the year of purchase)
 */
export const readFirstBuyer = (raw: string | null): number | null => {
  if (raw === null || !/^\d{4}$/.test(raw)) return null;
  const year = Number(raw);
  const [first, last] = firstBuyerOccupancyYears();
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
 * The first-time buyer deduction in words: "Ersterwerb, Bezug 2024: 2029 höchstens CHF 6’000
 * Schuldzinsen abziehbar, der Höchstbetrag sinkt jedes Jahr um CHF 1’000, letztmals 2034". What
 * falls each year is the maximum; the deduction itself is the interest paid up to it.
 */
export const firstBuyerText = (relationship: 's' | 'm', occupancyYear: number) => {
  const schedule = firstBuyerSchedule(relationship, occupancyYear);
  const head = `Ersterwerb, Bezug ${occupancyYear}`;
  if (!schedule.length) return `${head}: kein Abzug mehr ab ${homeReformYear}`;
  const [first] = schedule;
  const last = schedule[schedule.length - 1];
  const step = firstBuyerMaximum[relationship] / 10;
  const now = `${first.year} höchstens CHF ${chf(first.limit)} Schuldzinsen abziehbar`;
  return schedule.length === 1
    ? `${head}: ${now}, danach nichts mehr`
    : `${head}: ${now}, der Höchstbetrag sinkt jedes Jahr um CHF ${chf(step)}, letztmals ${last.year}`;
};

/**
 * What the map assumes about a first-time buyer, shown next to the control: what the year means
 * and, for a married couple, that both spouses meet the once-in-a-lifetime condition
 */
export const firstBuyerAssumption = (relationship: 's' | 'm') =>
  relationship === 'm'
    ? 'Bezug: das Jahr, in dem ihr das Eigenheim erstmals bewohnen konntet. Angenommen: Beide erwerben zum ersten Mal Wohneigentum, sonst gilt nicht der volle Betrag für Ehepaare.'
    : 'Bezug: das Jahr, in dem du das Eigenheim erstmals bewohnen konntest. Angenommen: Du erwirbst zum ersten Mal Wohneigentum.';

/* ───────────────────────────── a home that is not complete ───────────────────────────── */

/**
 * Amounts of a home are entered, but not its imputed rental value: no home is sent (the map
 * compares a home with an imputed rental value), the example is calculated and the entered
 * amounts wait. The page says so instead of showing them as if they counted.
 */
export const pendingHome = (home: Partial<TaxMapHomeInput> | undefined) =>
  home !== undefined &&
  home.rentalValue === undefined &&
  Object.values(home).some((value) => value !== undefined);

/**
 * The note of a pending home: every example amount the map calculates meanwhile (the tax value
 * and the mortgage too: they are what the wealth tax of the example comes from)
 */
export const pendingHomeText = () =>
  `Eigenmietwert fehlt: Die Karte rechnet noch mit dem Beispiel (${homeText(exampleHome)} · Steuerwert CHF ${chf(exampleHome.value ?? 0)} · Hypothek CHF ${chf(exampleHome.mortgage ?? 0)}). Deine Angaben zählen, sobald der Eigenmietwert eingetragen ist.`;

/** The deduction of every remaining year: [{ year: 2029, limit: 6000, deducted: 6000 }, …] */
export const firstBuyerRows = (relationship: 's' | 'm', occupancyYear: number, interest: number) =>
  firstBuyerSchedule(relationship, occupancyYear).map(({ year, limit }) => ({
    year,
    limit,
    deducted: firstBuyerInterest(interest, relationship, occupancyYear, year)
  }));

/* ───────────────────────────── the rows that change ───────────────────────────── */

/** A row of the table «Was sich ändert»: the amounts of the canton and of the federal tax */
export interface ReformLine {
  key: ReformMapRow['key'] | 'taxable' | 'wealthTax';
  label: string;
  /** A few words below the label: "Pauschale", "Ersterwerb, Bezug 2024" */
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
      notes.push(`Ersterwerb, Bezug ${firstBuyer}`);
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
      note: 'Bern: Vermögenssteuerbremse, Vermögensertrag ohne Eigenmietwert',
      canton: detail.wealthTax,
      effect: (Math.sign(detail.wealthTax.after - detail.wealthTax.today) || 0) as -1 | 0 | 1
    });
  }
  return lines;
};

/**
 * The wealth tax of a municipality in a line. The reform leaves tax value and mortgage as they
 * are; in Bern the limit by the wealth yield (art. 66) can move the tax. Where that limit can
 * not be calculated (other wealth: its yield is unknown) the line says so instead of "unchanged".
 */
export const wealthTaxText = (detail: Pick<ReformMapDetailResult, 'wealthTax' | 'wealthBrake'>) => {
  if (detail.wealthBrake === 'unknown') {
    return 'Vermögenssteuer: Berner Vermögenssteuerbremse nicht berechnet (Ertrag des übrigen Vermögens unbekannt), auf beiden Seiten ohne sie';
  }
  if (detail.wealthTax.today !== detail.wealthTax.after) {
    return 'Vermögenssteuer: ändert über die Berner Vermögenssteuerbremse (ohne Eigenmietwert sinkt der Vermögensertrag)';
  }
  return detail.wealthBrake === 'applied'
    ? 'Vermögenssteuer: Berner Vermögenssteuerbremse eingerechnet, hier ohne Änderung'
    : 'Vermögenssteuer: Steuerwert und Hypothek zählen wie heute';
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
    label: 'Verordnungsentwurf und erläuternder Bericht',
    what: 'Art. 10: Beginn der Laufdauer mit dem Bezug, einmal im Leben, Ehepaare; Art. 12: Ersatzliegenschaft',
    url: 'https://cms.news.admin.ch/fileservice/sdweb-docs-prod-nsbcch-files/files/2026/11/18/e01cdfa1-46f7-4c70-942c-bfccc8183753.pdf'
  },
  {
    label: 'Kanton Bern: Vortrag zur Steuergesetzrevision 2029',
    what: 'Antrag des Regierungsrats, Kapitel 3.5: Vermögenssteuerbremse (Art. 66 StG) nach dem Systemwechsel',
    url: 'https://www.rrgr-service.apps.be.ch/api/rr/documents/document/6cd26376ada743e98e18fa8c8b2fccc9-332/10/Vortrag-14.10.2026-de.pdf#page=25'
  },
  {
    label: 'ESTV: Systemwechsel bei der Wohneigentumsbesteuerung',
    what: 'Dossier der Steuerverwaltung',
    url: 'https://www.estv.admin.ch/de/systemwechsel-bei-der-wohneigentumsbesteuerung'
  }
];
