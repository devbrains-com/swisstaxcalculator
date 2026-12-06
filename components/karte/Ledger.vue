<template>
  <div
    class="card ledger"
    :class="{ stale: store.ledgerStale.value && ledger, 'only-diff': onlyDifferences }"
    :aria-busy="store.ledgerStale.value"
  >
    <!-- nothing to calculate for yet -->
    <div v-if="!store.ledgerIds.value.length" class="ledger-empty">
      <h3>Für welche Gemeinde?</h3>
      <button class="btn pri" type="button" @click="chooseHome">Wohnort wählen</button>
    </div>
    <div v-else-if="!ledger" class="ledger-empty" :aria-hidden="!store.ledgerError.value">
      <template v-if="store.ledgerError.value">
        <p>Die Berechnung konnte nicht geladen werden.</p>
        <button class="btn" type="button" @click="store.retryLedger()">Nochmals versuchen</button>
      </template>
      <template v-else>
        <span class="sk-line" style="width: 40%; height: 20px" />
        <span class="sk-line" style="width: 100%; height: 64px; margin-top: 14px" />
        <span v-for="n in 6" :key="n" class="sk-line" style="width: 100%; margin-top: 14px" />
      </template>
    </div>

    <template v-else>
      <!-- 1 · gross to net: the same everywhere, so one strip and not a column per place -->
      <div class="lg-sec">
        <span class="no">1</span>
        <h3>Vom Bruttolohn zum Nettolohn</h3>
        <p>überall gleich</p>
      </div>
      <div v-for="person in earners" :key="person.person" class="eq">
        <div v-if="earners.length > 1" class="who">
          <b>Person {{ person.person }}</b>
        </div>
        <div>
          <span class="l">Bruttolohn</span><b>{{ chf(person.gross) }}</b>
          <KarteSource
            source="input"
            :edit="person.person === 2 ? 'p2' : 'p1'"
            :field="`sk-m-income-${person.person - 1}`"
            label="Bruttolohn"
          />
        </div>
        <div data-op="−">
          <span class="l"
            >AHV/IV/EO <em>{{ share(person.ahvIvEo, person.gross) }}</em></span
          ><b>{{ chf(person.ahvIvEo) }}</b>
          <KarteSource source="law" />
        </div>
        <div data-op="−">
          <span class="l"
            >ALV <em>{{ share(person.alv, person.gross) }}</em></span
          ><b>{{ chf(person.alv) }}</b>
          <KarteSource source="law" />
        </div>
        <div data-op="−">
          <span class="l"
            >Unfall NBU <em>{{ share(person.nbu, person.gross) }}</em></span
          ><b>{{ chf(person.nbu) }}</b>
          <KarteSource source="estimate" />
        </div>
        <div data-op="−">
          <span class="l">Pensionskasse</span><b>{{ chf(person.pension) }}</b>
          <KarteSource
            :source="pensionSource(person)"
            edit="pk"
            :field="`sk-m-pk-${person.person - 1}`"
            label="Pensionskasse"
          />
        </div>
        <div class="sum" data-op="=">
          <span class="l">Nettolohn</span><b>{{ chf(person.net) }}</b>
        </div>
      </div>
      <div v-if="earners.length > 1" class="eq-total">
        Nettolohn zusammen <b>{{ chf(netTogether) }}</b>
      </div>

      <!-- a municipality the user only looks at: not saved, nothing is replaced silently -->
      <div v-if="peek" class="peeknote" role="status">
        <p>
          <b>{{ peek.name }}</b> · nur Ansicht
          <KarteInfo label="Erklärung: Ansicht" title="Nur Ansicht">
            Nicht in deinem Vergleich und nicht im Link gespeichert.<template v-if="peek.hidden">
              Dein Vergleich ist voll, {{ peek.hidden }} ist solange ausgeblendet.</template
            >
          </KarteInfo>
        </p>
        <div>
          <button class="btn sm" type="button" @click="endPeek(true)">
            {{ peek.hidden ? `${peek.hidden} ersetzen` : 'In den Vergleich aufnehmen' }}
          </button>
          <button class="btn sm" type="button" @click="endPeek(false)">Ansicht schliessen</button>
        </div>
      </div>

      <div
        class="lg-table"
        role="table"
        :aria-label="`Berechnung der Steuern: ${columns.map((column) => column.name).join(', ')}`"
      >
        <!-- small screens: two columns, the second one is chosen here -->
        <div class="cmpbar">
          <div class="pick" role="group" aria-label="Vergleich mit">
            <span class="micro">Vergleich mit</span>
            <button
              v-for="column in columns.slice(1)"
              :key="column.bfs"
              type="button"
              :class="{ peek: column.peek }"
              :aria-pressed="second?.bfs === column.bfs"
              @click="store.ledgerColumn.value = column.bfs"
            >
              {{ column.name }}
            </button>
            <button
              type="button"
              :aria-pressed="!second"
              @click="store.ledgerColumn.value = 'bund'"
            >
              Bund
            </button>
            <button v-if="columns.length <= maxCompare" type="button" class="add" @click="toMap">
              + Gemeinde
            </button>
          </div>
          <div class="heads" role="row">
            <div role="columnheader">
              <button
                class="tog"
                type="button"
                :aria-pressed="onlyDifferences"
                @click="onlyDifferences = !onlyDifferences"
              >
                <i aria-hidden="true" />Nur Unterschiede
              </button>
              <span class="micro">Steuern pro Jahr</span>
            </div>
            <div class="home" role="columnheader">
              <span class="nm">{{ columns[0].name }}</span>
              <span class="micro">{{ columns[0].role }}</span>
              <span class="tot">{{ chf(columns[0].total) }}</span>
              <span class="dl">&nbsp;</span>
            </div>
            <div v-if="second" role="columnheader">
              <span class="nm">{{ second.name }}</span>
              <span class="micro"
                >{{ second.peek ? 'Ansicht · ' : 'Kanton ' }}{{ second.canton }}</span
              >
              <span class="tot">{{ chf(second.total) }}</span>
              <span class="dl" :class="second.cls">{{ signed(second.diff) }}</span>
            </div>
            <div v-else role="columnheader">
              <span class="nm">Bund</span>
              <span class="micro">überall</span>
              <span class="tot">{{ chf(ledger.bund) }}</span>
              <span class="dl">im Total</span>
            </div>
          </div>
        </div>

        <!-- sticky column heads -->
        <div class="tb head" role="row" :style="gridStyle">
          <div class="tools" role="columnheader">
            <span class="sr-only">Position</span>
            <button
              v-if="columns.length > 1"
              class="tog"
              type="button"
              :aria-pressed="onlyDifferences"
              @click="onlyDifferences = !onlyDifferences"
            >
              <i aria-hidden="true" />Nur Unterschiede
            </button>
            <button v-else class="btn sm dashed" type="button" @click="toMap">
              <KarteIcon name="plus" />Gemeinde vergleichen
            </button>
          </div>
          <div class="srch" role="columnheader"><span class="micro">Herkunft</span></div>
          <div class="ch" role="columnheader">
            <span class="nm">Bund</span>
            <span class="micro">überall gleich</span>
            <span class="tot bund">{{ chf(ledger.bund) }}</span>
            <span class="dl">in jedem Total</span>
          </div>
          <div
            v-for="(column, index) in columns"
            :key="column.bfs"
            class="ch"
            :class="{ home: index === 0, peek: column.peek }"
            role="columnheader"
          >
            <span class="nm" :title="column.name">{{ column.name }}</span>
            <span class="micro"
              >{{
                index === 0
                  ? `${column.role} · ${column.canton}`
                  : column.peek
                    ? `Ansicht · ${column.canton}`
                    : column.canton
              }}<button
                v-if="index > 0"
                type="button"
                :aria-label="
                  column.peek
                    ? `Ansicht von ${column.name} schliessen`
                    : `${column.name} aus dem Vergleich entfernen`
                "
                @click="column.peek ? store.closePeek() : store.toggleCompare(column.bfs)"
              >
                <KarteIcon name="close" /></button
            ></span>
            <span class="tot">{{ chf(column.total) }}</span>
            <span class="dl" :class="index === 0 ? '' : column.cls">{{
              index === 0 ? 'pro Jahr' : signed(column.diff)
            }}</span>
          </div>
        </div>

        <template v-for="section in sections" :key="section.id">
          <div class="tb sub" role="row" :style="gridStyle">
            <div class="lab" role="rowheader" :aria-colspan="section.blanks.length + 2">
              <span class="no">{{ section.no }}</span>
              <h3>{{ section.title }}</h3>
            </div>
            <div class="srcc" aria-hidden="true" />
            <div
              v-for="(cell, i) in section.blanks"
              :key="i"
              class="n"
              :class="cell"
              aria-hidden="true"
            />
          </div>
          <div
            v-for="row in section.rows"
            :key="row.id"
            class="tb"
            :class="[row.cls, { hide: onlyDifferences && row.same && row.hideable }]"
            role="row"
            :style="gridStyle"
          >
            <!-- who levies the taxes below -->
            <template v-if="row.kind === 'group'">
              <div class="lab" role="rowheader" :aria-colspan="section.blanks.length + 2">
                <span class="micro">{{ row.label }}</span>
              </div>
              <div class="srcc" aria-hidden="true" />
              <div
                v-for="(cell, i) in section.blanks"
                :key="i"
                class="n"
                :class="cell"
                aria-hidden="true"
              />
            </template>
            <template v-else>
              <div class="lab" role="rowheader">
                <b
                  ><i v-if="row.op" class="op" aria-hidden="true">{{ row.op }}</i
                  ><template v-if="row.note"
                    >{{ row.head
                    }}<span class="nw"
                      >{{ row.tail }}
                      <KarteInfo :label="`Erklärung: ${row.label}`" :title="row.label">
                        {{ row.note }}
                      </KarteInfo></span
                    ></template
                  ><template v-else>{{ row.label }}</template></b
                >
                <span v-if="row.source" class="meta">
                  <KarteSource
                    :source="row.source"
                    :edit="row.edit"
                    :field="row.field"
                    :label="row.label"
                  />
                </span>
              </div>
              <div class="srcc" role="cell">
                <KarteSource
                  v-if="row.source"
                  :source="row.source"
                  :edit="row.edit"
                  :field="row.field"
                  :label="row.label"
                />
              </div>
              <div v-for="(cell, i) in row.cells" :key="i" class="n" :class="cell.cls" role="cell">
                <!-- the origin of this cell where it is not the one of the row -->
                <span
                  v-if="cell.source"
                  class="src cs"
                  :class="sourceNames[cell.source][0]"
                  :title="`Hier: ${sourceNames[cell.source][1]}`"
                  ><span class="sr-only">{{ sourceNames[cell.source][1] }}:</span></span
                >{{ cell.text
                }}<small v-if="cell.small || cell.tag || cell.hold" :class="{ hold: cell.hold }"
                  ><span v-if="cell.tag" class="ct" :class="{ sep: cell.small }">{{
                    cell.tag
                  }}</span
                  >{{ cell.small }}</small
                >
              </div>
            </template>
          </div>
        </template>
      </div>

      <div v-if="missing.length" class="notin">
        <b>Noch nicht eingerechnet:</b>
        <button
          v-for="item in missing"
          :key="item.group"
          type="button"
          @click="store.editGroup(item.group)"
        >
          <KarteIcon name="plus" />{{ item.label }}
        </button>
      </div>
      <div v-if="columns.length > 1" class="ledger-foot">
        <span class="k cheap">tiefere Steuern</span>
        <span class="k dear">höhere Steuern</span>
        <span class="k diff">klein: Differenz zu {{ columns[0].name }}</span>
        <KarteInfo label="Erklärung: Farben und Zeichen" title="Farben und Zeichen">
          <p>
            <b>Blau</b> senkt, <b>orange</b> erhöht deine Steuern gegenüber {{ columns[0].name }}.
            Die kleine Zahl ist die Differenz: Wert dort minus Wert in {{ columns[0].name }}.
          </p>
          <p><b>Grau</b>: gleich. <b>Strich</b>: Das gibt es dort nicht.</p>
          <p>
            <b>Zeichen vor einem Betrag</b>: Dort gilt eine andere Herkunft als in der Spalte
            «Herkunft», zum Beispiel eine Pauschale des Kantons.
          </p>
        </KarteInfo>
      </div>
      <KarteRateCurve />
    </template>
  </div>
</template>

<script setup lang="ts">
import type { ProfileGroup } from '~/composables/useTaxMap';
import type { TaxMapLedgerPerson, TaxMapLedgerRow } from '~/lib/taxes/taxMap';
import type { TaxDeductionSource } from '~/lib/taxes/typesClient';
import { MAX_COMPARE, percent } from '~/lib/steuerkarte/detail';
import { chf, chfCents, signed, steuerfuss } from '~/lib/steuerkarte/format';
import { sameSource, sourceNames } from '~/lib/steuerkarte/source';

/**
 * The calculation as a ledger: from the gross to the net salary, then the deductions, the taxable
 * amounts and the taxes, one column for the confederation, the home municipality and every
 * compared municipality. The server sends plain rows (calculateTaxMapLedger), this component only
 * decides how a value reads: sign, dash, colour against the first column, difference below.
 */
const store = useTaxMapStore();
const maxCompare = MAX_COMPARE;
const onlyDifferences = ref(false);

const ledger = computed(() => store.ledger.value);

/* ───── columns ───── */
interface Column {
  bfs: number;
  name: string;
  canton: string;
  role: string;
  total: number;
  diff: number;
  cls: string;
  /** A municipality the user only looks at: not part of the saved comparison */
  peek: boolean;
}
const columns = computed<Column[]>(() => {
  const data = ledger.value;
  const locations = store.locations.value;
  if (!data) return [];
  const base = data.columns[0]?.total ?? 0;
  return data.columns.map((column) => {
    const index = locations?.indexByBfs.get(column.bfs);
    const diff = column.total - base;
    return {
      bfs: column.bfs,
      name: index === undefined ? String(column.bfs) : (locations?.display[index] ?? ''),
      canton: column.canton,
      role: column.bfs === store.home.value ? 'Wohnort' : 'Referenz',
      total: column.total,
      diff,
      cls: diff === 0 ? '' : diff < 0 ? 'cheap' : 'dear',
      peek: column.bfs === store.peek.value
    };
  });
});
const nameOf = (bfs: number) => {
  const locations = store.locations.value;
  const index = locations?.indexByBfs.get(bfs);
  return index === undefined ? String(bfs) : (locations?.display[index] ?? String(bfs));
};
/** The municipality the user only looks at, and the saved one it hides while all are taken */
const peek = computed(() => {
  const column = columns.value.find((entry) => entry.peek);
  if (!column) return undefined;
  const hidden = store.hiddenByPeek.value;
  return { name: column.name, hidden: hidden === null ? undefined : nameOf(hidden) };
});
/** Small screens: the column next to the first one (undefined: the confederation) */
const second = computed(() => {
  const chosen = store.ledgerColumn.value;
  if (chosen === 'bund') return undefined;
  return columns.value.slice(1).find((column) => column.bfs === chosen) ?? columns.value[1];
});
/** Indices of the municipality columns on screen */
const shown = computed(() => {
  if (!store.isMobile.value) return columns.value.map((_, index) => index);
  const other = second.value;
  return other ? [0, columns.value.indexOf(other)] : [0];
});
/** Small screens without a compared column: the confederation is the second column */
const bundSecond = computed(() => store.isMobile.value && !second.value);
const showBund = computed(() => !store.isMobile.value || bundSecond.value);
const gridStyle = computed(() => ({
  '--cols': String(shown.value.length + (showBund.value ? 1 : 0))
}));

/* ───── gross to net ───── */
const earners = computed(() => (ledger.value?.persons ?? []).filter((person) => person.gross > 0));
const netTogether = computed(() => earners.value.reduce((sum, person) => sum + person.net, 0));
const share = (part: number, gross: number) =>
  gross > 0 ? `${percent((part / gross) * 100)} %` : '';
const pensionSource = (person: TaxMapLedgerPerson): TaxDeductionSource => {
  if (person.pensionSource !== 'none') return person.pensionSource;
  // "none" is chosen by the user, the law (salary below the entry threshold) or the default past
  // the reference age (no continued insurance)
  if (store.more.value.persons?.[person.person - 1]?.pension === 'none') return 'input';
  return person.noPensionReason === 'referenceAge' ? 'estimate' : 'law';
};

/* ───── rows ───── */
interface Cell {
  cls: string;
  text: string;
  small?: string;
  /** Origin of this cell, if it is not the one of the row */
  source?: TaxDeductionSource;
  /** What makes up the value here: the flat rate of the canton (20 %), a limit (max.) */
  tag?: string;
  /**
   * The line below the amount stays free: the row can get captions (row.tags), so it keeps its
   * height when one appears (the interest crosses its limit)
   */
  hold?: boolean;
}
interface Row {
  id: string;
  kind: TaxMapLedgerRow['kind'];
  cls: string;
  label: string;
  /** The label up to its last word, and the last word: the info button never wraps alone */
  head: string;
  tail: string;
  op?: string;
  note?: string;
  source?: TaxDeductionSource;
  edit?: ProfileGroup;
  /** Field of "Mehr Angaben" the badge puts the focus on */
  field?: string;
  cells: Cell[];
  same: boolean;
  hideable: boolean;
}
/** Fields the badge of a row leads to (default: the first field of its group) */
const rowFields: Record<string, string> = {
  taxChurch: 'sk-m-conf-0',
  KKSpar_EK: 'sk-m-kk',
  AbzMiete_EK: 'sk-m-miete',
  rentalValue: 'sk-m-emw',
  Custom_DeptInterest_EK: 'sk-m-hzins',
  Custom_MaintenanceCostsRealEstate_EK: 'sk-m-hunt',
  homeValue: 'sk-m-hwert',
  mortgage: 'sk-m-hypo'
};
/** The field behind the badge of a row; an owner's rent deduction (VD) is the rental value's */
const fieldOf = (row: TaxMapLedgerRow) =>
  row.id === 'AbzMiete_EK' && row.edit === 'eigentum' ? rowFields.rentalValue : rowFields[row.id];

const format = (row: TaxMapLedgerRow, value: number) => {
  if (row.kind === 'rate') return `${percent(value)} %`;
  if (value === 0 && dashes(row)) return '–';
  if (row.kind === 'factor') return `${steuerfuss(value)} %`;
  // with cents: this amount times the multiplier below it is the tax
  if (row.kind === 'basis') return chfCents(value);
  // the sign is in front of the label where every canton takes something off
  if (row.kind === 'adjust') return row.op === '−' ? chf(-value) : signed(value);
  const minus = row.kind === 'deduction' || row.kind === 'credit';
  return minus && value > 0 ? `−${chf(value)}` : chf(value);
};
/** Zero means "does not exist there" (a deduction, a multiplier, the church or personal tax) */
const dashes = (row: TaxMapLedgerRow) =>
  row.kind === 'deduction' ||
  row.kind === 'credit' ||
  row.kind === 'factor' ||
  row.kind === 'adjust' ||
  row.id.startsWith('baseChurch') ||
  (row.kind === 'tax' && row.id !== 'taxBund' && row.id !== 'taxCanton');
/** More of a deduction lowers the taxes, more of anything else raises them */
const better = (row: TaxMapLedgerRow, value: number, base: number) =>
  row.kind === 'deduction' || row.kind === 'credit' ? value > base : value < base;
/**
 * The difference below an amount: the value there minus the value in the first column, for every
 * row (a deduction that is 2’300 lower reads −2’300). The colour says what it does to the taxes.
 */
const difference = (row: TaxMapLedgerRow, value: number, base: number) => {
  const diff = value - base;
  const sign = diff > 0 ? '+' : '−';
  if (row.kind === 'rate') return `${sign}${percent(Math.abs(diff))} Pp.`;
  if (row.kind === 'factor') return `${sign}${steuerfuss(Math.abs(diff))} Pp.`;
  return signed(diff);
};

/**
 * The multiplier rows of a tax row: where one is above zero, the level levies a tax there (the
 * church of a couple of two confessions has a multiplier per person)
 */
const levyRate: Record<string, string[]> = {
  taxCity: ['rateCity'],
  taxChurch: ['rateChurch', 'rateChurch1', 'rateChurch2']
};
const rateOf = (id: string, index: number) =>
  ledger.value?.rows.find((entry) => entry.id === id)?.values[index] ?? 0;

const toRow = (row: TaxMapLedgerRow): Row => {
  const base = row.values[0];
  const data = ledger.value;
  const cantonOf = (index: number) => data?.columns[index]?.canton;
  /**
   * Rows that are not coloured: the same everywhere (net salary, everything of the confederation)
   * or not comparable between cantons (the simple tax and the multipliers of another tariff)
   */
  const plain = (index: number) =>
    row.kind === 'net' ||
    row.kind === 'basis' ||
    row.kind === 'adjust' ||
    row.id === 'taxBund' ||
    row.id === 'taxableIncomeBund' ||
    (row.kind === 'factor' && cantonOf(index) !== cantonOf(0));
  const cells: Cell[] = [];
  /** the origin of a cell where it is not the one named for the row */
  const other = (source: TaxDeductionSource | null | undefined, value: number | null) =>
    source && !sameSource(source, row.source) && value ? source : undefined;
  if (row.kind !== 'group') {
    if (showBund.value && !bundSecond.value) {
      cells.push({
        cls: 'bund',
        text: row.bund === null ? '' : format(row, row.bund),
        source: other(row.sourceBund, row.bund),
        tag: row.tagBund
      });
    }
    shown.value.forEach((index, position) => {
      const value = row.values[index];
      // a level that taxes there and comes to nothing is a 0, not a "does not exist"
      const levied = levyRate[row.id]?.some((id) => rateOf(id, index) > 0) ?? false;
      const text = value === 0 && levied ? '0' : format(row, value);
      const nil = text === '–';
      const source = other(row.sources?.[index], value);
      const tag = row.tags?.[index] ?? undefined;
      if (position === 0) return cells.push({ cls: 'home', text, source, tag });
      const differs = Math.round(value * 100) !== Math.round(base * 100);
      const neutral = plain(index);
      // every unequal pair that can be compared is coloured and gets its difference, also
      // against zero: a tax of 0, a deduction only one of the two cantons knows
      cells.push({
        cls: !differs
          ? nil
            ? 'nil'
            : 'eq0'
          : neutral
            ? nil
              ? 'nil'
              : 'aux'
            : better(row, value, base)
              ? 'cheap'
              : 'dear',
        text,
        small: differs && !neutral ? difference(row, value, base) : undefined,
        source,
        tag
      });
    });
    if (bundSecond.value) {
      cells.push({
        cls: row.bund === null ? 'nil' : row.bund === base ? 'eq0' : 'bund',
        text: row.bund === null ? '–' : format(row, row.bund),
        source: other(row.sourceBund, row.bund),
        tag: row.tagBund
      });
    }
  }
  // a row that can have captions keeps their line, in every cell (the amounts stay aligned)
  if (row.tags) for (const cell of cells) cell.hold = !cell.small && !cell.tag;
  // "Nur Unterschiede" compares the columns on screen (small screens: two)
  const onScreen = shown.value.map((index) => row.values[index]);
  if (bundSecond.value) onScreen.push(row.bund ?? NaN);
  const taxes = row.section === 'taxes';
  const kindClass: Partial<Record<TaxMapLedgerRow['kind'], string>> = {
    result: taxes ? 'tin' : 'res',
    total: 'total',
    rate: 'rate',
    group: 'cap',
    basis: 'aid',
    factor: 'aid',
    adjust: 'aid'
  };
  return {
    id: row.id,
    kind: row.kind,
    cls: [kindClass[row.kind] ?? '', row.op ? 'opr' : ''].join(' ').trim(),
    label: row.label,
    head: row.label.slice(0, row.label.lastIndexOf(' ') + 1),
    tail: row.label.slice(row.label.lastIndexOf(' ') + 1),
    op: row.op,
    note: row.note,
    source: row.source,
    edit: row.edit,
    field: fieldOf(row),
    cells,
    same: onScreen.every((value) => value === base),
    hideable:
      row.kind === 'deduction' ||
      row.kind === 'tax' ||
      row.kind === 'credit' ||
      row.kind === 'basis' ||
      row.kind === 'factor' ||
      row.kind === 'adjust' ||
      (row.kind === 'result' && taxes)
  };
};

const sections = computed(() => {
  const data = ledger.value;
  if (!data) return [];
  const blanks = [
    ...(showBund.value && !bundSecond.value ? [''] : []),
    ...shown.value.map((_, position) => (position === 0 ? 'home' : '')),
    ...(bundSecond.value ? [''] : [])
  ];
  const of = (section: TaxMapLedgerRow['section']) => {
    const rows = data.rows.filter((row) => row.section === section).map(toRow);
    // a caption goes with its rows: hidden once all of them are
    rows.forEach((row, position) => {
      if (row.kind !== 'group') return;
      let end = position + 1;
      while (end < rows.length && rows[end].kind !== 'group' && rows[end].kind !== 'total') end++;
      const below = rows.slice(position + 1, end);
      row.hideable = true;
      row.same = below.every((entry) => entry.same && entry.hideable);
    });
    return rows;
  };
  const list = [{ id: 'income', no: 2, title: 'Abzüge', rows: of('income'), blanks }];
  const wealth = of('wealth');
  if (wealth.length) list.push({ id: 'wealth', no: 3, title: 'Vermögen', rows: wealth, blanks });
  list.push({ id: 'taxes', no: list.length + 2, title: 'Steuern', rows: of('taxes'), blanks });
  return list;
});

/* ───── what is not part of the calculation yet ───── */
const missing = computed(() => {
  const more = store.moreFitted.value;
  const persons = more.persons ?? [];
  const list: { group: ProfileGroup; label: string }[] = [];
  if (!persons.some((person) => person.pillar3a)) list.push({ group: 's3a', label: 'Säule 3a' });
  if (!persons.some((person) => person.travel)) list.push({ group: 'weg', label: 'Fahrkosten' });
  // none is assumed until the user says so: it depends on the workplace, not on the salary
  if (earners.value.length && !persons.some((person) => person.meals !== undefined))
    list.push({ group: 'essen', label: 'Verpflegung' });
  if (!more.wealth) list.push({ group: 'verm', label: 'Vermögen' });
  if (!more.home) list.push({ group: 'eigentum', label: 'Wohneigentum' });
  if (!persons.some((person) => person.confession)) list.push({ group: 'p1', label: 'Konfession' });
  return list;
});

/** Keeps or closes the municipality the user looks at; the note disappears, the focus stays here */
const endPeek = (keep: boolean) => {
  if (keep) store.keepPeek();
  else store.closePeek();
  document.getElementById('sk-calc-title')?.focus({ preventScroll: true });
};
const chooseHome = () => {
  store.openInputs(true);
  if (!store.isMobile.value) window.scrollTo({ top: 0, behavior: 'smooth' });
};
/** Compared municipalities are chosen on the map or in the ranking */
const toMap = () => {
  if (store.isMobile.value) store.drawer.value = true;
  else
    document
      .getElementById('karte')
      ?.scrollIntoView({ behavior: store.reducedMotion.value ? 'auto' : 'smooth', block: 'start' });
};
</script>
