<template>
  <div ref="root" class="card profile">
    <div class="pf-head">
      <h3 id="sk-more-title">Mehr Angaben</h3>
      <button
        v-if="sheet"
        class="iconbtn"
        type="button"
        aria-label="Mehr Angaben schliessen"
        @click="store.profileOpen.value = false"
      >
        <KarteIcon name="close" />
      </button>
      <p>
        Je mehr du weisst, desto näher an deiner Steuerrechnung. Jede Änderung rechnet Karte und
        Tabelle sofort neu.
      </p>
    </div>
    <div class="pf-state" :class="{ none: !store.adjusted.value }" aria-live="polite">
      <template v-if="store.adjusted.value">
        <span class="src in" aria-hidden="true" />
        <b>{{ adjustedText }}</b>
        <button type="button" @click="store.resetMore()">zurücksetzen</button>
      </template>
      <template v-else>
        <span class="src est" aria-hidden="true" />
        Noch alles geschätzt
      </template>
    </div>

    <div
      v-for="group in groups"
      :id="`sk-grp-${group.id}`"
      :key="group.id"
      class="grp"
      :class="{ open: group.id === store.profileGroup.value }"
    >
      <button
        type="button"
        :aria-expanded="group.id === store.profileGroup.value"
        :aria-controls="`sk-grp-body-${group.id}`"
        @click="toggle(group.id)"
      >
        <i class="dot" :class="group.state" aria-hidden="true" />
        <span class="t"
          >{{ group.title }}<span class="s">{{ group.summary }}</span></span
        >
        <span class="chev"><KarteIcon name="chevron" /></span>
      </button>
      <div
        v-if="group.id === store.profileGroup.value"
        :id="`sk-grp-body-${group.id}`"
        class="body"
      >
        <!-- a person: salary of person 2, age, confession -->
        <template v-if="group.id === 'p1' || group.id === 'p2'">
          <template v-for="index in [group.id === 'p1' ? 0 : 1]" :key="index">
            <div v-if="index === 1" class="fl">
              <label :for="`sk-m-income-${index}`">Bruttolohn Person 2 <em>pro Jahr</em></label>
              <KarteAmount
                :id="`sk-m-income-${index}`"
                :model-value="person(1).income"
                :max="limits.income"
                placeholder="0"
                :describedby="`sk-m-income-hint-${index}`"
                @update:model-value="store.patchPerson(1, { income: $event })"
              />
              <p :id="`sk-m-income-hint-${index}`" class="hint">{{ splitHint }}</p>
            </div>
            <p v-else-if="married" class="hint first">{{ splitHint }}</p>
            <div class="fl two">
              <div>
                <div :id="`sk-m-age-${index}`" class="lab">Alter</div>
                <div class="stepper sm" role="group" :aria-labelledby="`sk-m-age-${index}`">
                  <button
                    type="button"
                    aria-label="Ein Jahr jünger"
                    :disabled="ageOf(index) <= limits.age[0]"
                    @click="store.patchPerson(index, { age: ageOf(index) - 1 })"
                  >
                    <KarteIcon name="minus" />
                  </button>
                  <output aria-live="polite">{{ ageOf(index) }}</output>
                  <button
                    type="button"
                    aria-label="Ein Jahr älter"
                    :disabled="ageOf(index) >= limits.age[1]"
                    @click="store.patchPerson(index, { age: ageOf(index) + 1 })"
                  >
                    <KarteIcon name="plus" />
                  </button>
                </div>
              </div>
              <p class="hint">Bestimmt die geschätzte Pensionskasse.</p>
            </div>
            <div class="fl">
              <div :id="`sk-m-conf-${index}`" class="lab">
                Konfession <em>für die Kirchensteuer</em>
              </div>
              <div class="seg sm" role="group" :aria-labelledby="`sk-m-conf-${index}`">
                <button
                  v-for="option in confessions"
                  :key="option.value"
                  type="button"
                  :title="option.title"
                  :aria-pressed="confessionOf(index) === option.value"
                  @click="store.patchPerson(index, { confession: option.value })"
                >
                  {{ option.label }}
                </button>
              </div>
            </div>
          </template>
        </template>

        <!-- children: age, childcare under 14, in education from 16 -->
        <template v-else-if="group.id === 'kinder'">
          <div v-for="(kid, index) in kids" :key="index" class="kid">
            <span class="micro">Kind {{ index + 1 }}</span>
            <div>
              <div :id="`sk-m-kid-age-${index}`" class="lab">Alter</div>
              <div class="stepper sm" role="group" :aria-labelledby="`sk-m-kid-age-${index}`">
                <button
                  type="button"
                  aria-label="Ein Jahr jünger"
                  :disabled="kid.age <= limits.childAge[0]"
                  @click="store.patchKid(index, { age: kid.age - 1 })"
                >
                  <KarteIcon name="minus" />
                </button>
                <output aria-live="polite">{{ kid.age }}</output>
                <button
                  type="button"
                  aria-label="Ein Jahr älter"
                  :disabled="kid.age >= limits.childAge[1]"
                  @click="store.patchKid(index, { age: kid.age + 1 })"
                >
                  <KarteIcon name="plus" />
                </button>
              </div>
            </div>
            <div v-if="kid.age < CARE_BELOW_AGE" class="fl">
              <label :for="`sk-m-care-${index}`">Betreuung <em>im Jahr</em></label>
              <KarteAmount
                :id="`sk-m-care-${index}`"
                :model-value="kid.care"
                :max="limits.care"
                placeholder="0"
                @update:model-value="store.patchKid(index, { care: $event })"
              />
            </div>
            <label v-else-if="kid.age >= EDUCATION_FROM_AGE" class="check">
              <input
                type="checkbox"
                :checked="kid.education"
                @change="
                  store.patchKid(index, { education: ($event.target as HTMLInputElement).checked })
                "
              />
              in Ausbildung
            </label>
            <span v-else />
          </div>
          <p class="hint">
            Kita, Hort, Tagesfamilie: nur für Kinder unter 14. «In Ausbildung» fragen wir ab 16
            Jahren.
          </p>
        </template>

        <!-- pension fund: estimate, own amount or none -->
        <template v-else-if="group.id === 'pk'">
          <p v-if="!earners.length" class="hint first">Ohne Lohn gibt es keine Pensionskasse.</p>
          <template v-for="index in earners" :key="index">
            <div v-if="earners.length > 1" class="micro who">Person {{ index + 1 }}</div>
            <div role="radiogroup" :aria-label="`Pensionskasse${personSuffix(index)}`">
              <button
                type="button"
                class="opt"
                role="radio"
                :class="{ on: pensionMode(index) === 'estimate' }"
                :aria-checked="pensionMode(index) === 'estimate'"
                @click="store.patchPerson(index, { pension: undefined })"
              >
                <i aria-hidden="true" />
                <span
                  ><b>Schätzen</b
                  ><span>gesetzliches Minimum (BVG) für dein Alter; real oft höher</span></span
                >
                <strong>{{ estimateText(index) }}</strong>
              </button>
              <button
                type="button"
                class="opt"
                role="radio"
                :class="{ on: pensionMode(index) === 'own' }"
                :aria-checked="pensionMode(index) === 'own'"
                @click="setOwnPension(index)"
              >
                <i aria-hidden="true" />
                <span><b>Eigener Betrag</b><span>Lohnausweis Ziffer 10.1</span></span>
                <strong />
              </button>
              <div v-if="pensionMode(index) === 'own'" class="fl own">
                <label class="sr-only" :for="`sk-m-pk-${index}`"
                  >Beitrag an die Pensionskasse im Jahr{{ personSuffix(index) }}</label
                >
                <KarteAmount
                  :id="`sk-m-pk-${index}`"
                  :model-value="ownPension(index)"
                  :max="limits.pension"
                  placeholder="0"
                  @update:model-value="store.patchPerson(index, { pension: $event ?? 0 })"
                />
              </div>
              <button
                type="button"
                class="opt"
                role="radio"
                :class="{ on: pensionMode(index) === 'none' }"
                :aria-checked="pensionMode(index) === 'none'"
                @click="store.patchPerson(index, { pension: 'none' })"
              >
                <i aria-hidden="true" />
                <span
                  ><b>Keine Pensionskasse</b
                  ><span>erhöht das 3a-Maximum auf 20 % vom Lohn</span></span
                >
                <strong />
              </button>
            </div>
          </template>
        </template>

        <!-- pillar 3a with "Maximum" -->
        <template v-else-if="group.id === 's3a'">
          <p v-if="!earners.length" class="hint first">Die Säule 3a setzt einen Lohn voraus.</p>
          <div v-for="index in earners" :key="index" class="fl">
            <label :for="`sk-m-3a-${index}`"
              >{{ earners.length > 1 ? `Person ${index + 1}` : 'Einzahlung' }}
              <em>im Jahr</em></label
            >
            <div class="rowf">
              <KarteAmount
                :id="`sk-m-3a-${index}`"
                :model-value="person(index).pillar3a"
                :max="limits.pillar3a"
                placeholder="0"
                :describedby="`sk-m-3a-hint-${index}`"
                @update:model-value="store.patchPerson(index, { pillar3a: $event })"
              />
              <button
                class="btn sm"
                type="button"
                :disabled="!pillarMax(index) || !store.resultCurrent.value"
                @click="setPillarMax(index)"
              >
                Maximum
              </button>
            </div>
            <p :id="`sk-m-3a-hint-${index}`" class="hint">{{ pillarHint(index) }}</p>
          </div>
        </template>

        <!-- commuting -->
        <template v-else-if="group.id === 'weg'">
          <p v-if="!earners.length" class="hint first">Fahrkosten setzen einen Lohn voraus.</p>
          <div v-for="index in earners" :key="index" class="fl">
            <label :for="`sk-m-weg-${index}`"
              >Fahrkosten{{ personSuffix(index) }} <em>im Jahr</em></label
            >
            <KarteAmount
              :id="`sk-m-weg-${index}`"
              :model-value="person(index).travel"
              :max="limits.travel"
              placeholder="0"
              @update:model-value="store.patchPerson(index, { travel: $event })"
            />
          </div>
          <p v-if="earners.length" class="hint">
            ÖV-Abo oder Kilometer mal Ansatz. Der Bund lässt höchstens CHF 3’300 zu, die Kantone
            teils mehr.
          </p>
        </template>

        <!-- insurance premiums: estimated until entered -->
        <template v-else-if="group.id === 'kk'">
          <div class="fl">
            <label for="sk-m-kk"
              >{{ married ? 'Prämien der Erwachsenen' : 'Prämien' }} <em>im Jahr</em
              ><em v-if="store.more.value.premiums === undefined" class="tag">geschätzt</em></label
            >
            <div class="rowf">
              <KarteAmount
                id="sk-m-kk"
                :model-value="store.more.value.premiums"
                :max="limits.premiums"
                :placeholder="chf(premiumEstimate)"
                estimated
                describedby="sk-m-kk-hint"
                @update:model-value="store.patchMore({ premiums: $event })"
              />
              <button
                v-if="store.more.value.premiums !== undefined"
                class="btn sm"
                type="button"
                @click="store.patchMore({ premiums: undefined })"
              >
                Schätzen
              </button>
            </div>
            <p id="sk-m-kk-hint" class="hint">
              {{ premiumHint }} Nach Abzug der Prämienverbilligung. Jeder Kanton begrenzt den Abzug
              anders.
            </p>
          </div>
        </template>

        <!-- wealth -->
        <template v-else-if="group.id === 'verm'">
          <div class="fl">
            <label for="sk-m-verm">Reinvermögen</label>
            <KarteAmount
              id="sk-m-verm"
              :model-value="store.more.value.wealth"
              :max="limits.wealth"
              placeholder="0"
              describedby="sk-m-verm-hint"
              @update:model-value="store.patchMore({ wealth: $event })"
            />
            <p id="sk-m-verm-hint" class="hint">
              Vermögen minus Schulden, ohne Pensionskasse und Säule 3a.
            </p>
          </div>
        </template>

        <!-- further inputs -->
        <template v-else-if="group.id === 'essen'">
          <p v-if="!earners.length" class="hint first">Setzt einen Lohn voraus.</p>
          <div v-for="index in earners" :key="index" class="fl">
            <div :id="`sk-m-essen-${index}`" class="lab">Verpflegung{{ personSuffix(index) }}</div>
            <div class="seg sm" role="group" :aria-labelledby="`sk-m-essen-${index}`">
              <button
                v-for="option in meals"
                :key="option.value"
                type="button"
                :aria-pressed="(person(index).meals ?? 0) === option.value"
                @click="store.patchPerson(index, { meals: option.value })"
              >
                {{ option.label }}
              </button>
            </div>
          </div>
          <p v-if="earners.length" class="hint">
            Wenn du über Mittag nicht nach Hause kannst: CHF 1’600 mit Kantine oder Vergünstigung,
            CHF 3’200 ohne.
          </p>
        </template>
        <template v-else-if="group.id === 'beruf'">
          <p v-if="!earners.length" class="hint first">Setzt einen Lohn voraus.</p>
          <div v-for="index in earners" :key="index" class="fl">
            <label :for="`sk-m-beruf-${index}`"
              >Berufskosten{{ personSuffix(index) }} <em>im Jahr</em></label
            >
            <KarteAmount
              :id="`sk-m-beruf-${index}`"
              :model-value="person(index).expenses"
              :max="limits.expenses"
              placeholder="0"
              @update:model-value="store.patchPerson(index, { expenses: $event })"
            />
          </div>
          <p v-if="earners.length" class="hint">
            Übrige Berufskosten ohne Arbeitsweg und Verpflegung. Zählt nur, wo sie höher sind als
            die Pauschale.
          </p>
        </template>
        <template v-else-if="group.id === 'miete'">
          <div class="fl">
            <label for="sk-m-miete"
              >Nettomiete <em>im Jahr</em
              ><em v-if="store.more.value.rent === undefined" class="tag">geschätzt</em></label
            >
            <div class="rowf">
              <KarteAmount
                id="sk-m-miete"
                :model-value="store.more.value.rent"
                :max="limits.rent"
                placeholder="25 % vom Nettolohn"
                estimated
                describedby="sk-m-miete-hint"
                @update:model-value="store.patchMore({ rent: $event })"
              />
              <button
                v-if="store.more.value.rent !== undefined"
                class="btn sm"
                type="button"
                @click="store.patchMore({ rent: undefined })"
              >
                Schätzen
              </button>
            </div>
            <p id="sk-m-miete-hint" class="hint">
              Wirkt nur in Zug und in der Waadt: Dort gibt es einen Mietzinsabzug. Ohne Betrag
              rechnen wir mit 25 % des Nettolohns.
            </p>
          </div>
        </template>
        <template v-else-if="group.id === 'kkkinder'">
          <div class="fl">
            <label for="sk-m-kkk"
              >Prämien der Kinder <em>im Jahr</em
              ><em v-if="store.more.value.premiumsKids === undefined" class="tag"
                >geschätzt</em
              ></label
            >
            <div class="rowf">
              <KarteAmount
                id="sk-m-kkk"
                :model-value="store.more.value.premiumsKids"
                :max="limits.premiums"
                :placeholder="chf(premiumKidsEstimate)"
                estimated
                @update:model-value="store.patchMore({ premiumsKids: $event })"
              />
              <button
                v-if="store.more.value.premiumsKids !== undefined"
                class="btn sm"
                type="button"
                @click="store.patchMore({ premiumsKids: undefined })"
              >
                Schätzen
              </button>
            </div>
            <p class="hint">Ohne Betrag: CHF 1’200 je Kind, ab 18 Jahren CHF 4’560.</p>
          </div>
        </template>
        <template v-else-if="group.id === 'uebrige'">
          <div class="fl">
            <label for="sk-m-uebrige">Übrige Abzüge <em>im Jahr</em></label>
            <KarteAmount
              id="sk-m-uebrige"
              :model-value="store.more.value.other"
              :max="limits.other"
              placeholder="0"
              describedby="sk-m-uebrige-hint"
              @update:model-value="store.patchMore({ other: $event })"
            />
            <p id="sk-m-uebrige-hint" class="hint">
              Spenden, Unterhaltsbeiträge, Krankheitskosten über dem Selbstbehalt. Wir ziehen den
              Betrag überall voll ab, ohne die Grenzen einzelner Kantone.
            </p>
          </div>
        </template>
        <button
          v-if="isExtra(group.id)"
          class="pf-remove"
          type="button"
          @click="removeExtra(group.id)"
        >
          Angabe entfernen
        </button>
      </div>
    </div>

    <div class="pf-more" :class="{ open: adding }">
      <button
        type="button"
        :aria-expanded="adding"
        :disabled="!available.length"
        @click="adding = !adding"
      >
        <KarteIcon name="plus" />Weitere Angabe hinzufügen
      </button>
      <p v-if="available.length">{{ available.map((extra) => extra.title).join(', ') }}</p>
      <div v-if="adding && available.length" class="addmenu">
        <button v-for="extra in available" :key="extra.id" type="button" @click="add(extra.id)">
          {{ extra.title }}<span>{{ extra.text }}</span>
        </button>
      </div>
      <p class="later">
        Noch nicht möglich: Renten statt Lohn, Wohneigentum (Eigenmietwert), Erträge aus
        Wertschriften, Konkubinat.
      </p>
    </div>
    <div class="pf-foot">
      <b>Quellensteuer (z. B. Ausweis B)?</b> Dann zählt die Gemeinde erst mit einer ordentlichen
      Veranlagung.
      <NuxtLink to="/datenschutz#quellensteuer">Mehr dazu</NuxtLink>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { ExtraField, ProfileGroup } from '~/composables/useTaxMap';
import { taxMapDefaults, taxMapLimits } from '~/lib/taxes/taxMapInput';
import type { TaxMapConfession } from '~/lib/taxes/taxMapInput';
import { chf } from '~/lib/steuerkarte/format';
import { CARE_BELOW_AGE, EDUCATION_FROM_AGE } from '~/lib/steuerkarte/more';

/**
 * "Mehr Angaben": the household as an editable summary. Every row says what is assumed or
 * entered and opens its fields; only what applies to the household is shown (person 2 for
 * couples, children if there are any). Fields the calculation cannot handle yet are listed as
 * "noch nicht möglich" instead of being offered.
 */
defineProps<{ sheet?: boolean }>();
const store = useTaxMapStore();
const root = ref<HTMLElement>();
const limits = taxMapLimits;
const adding = ref(false);

const married = computed(() => store.relationship.value === 'm');
const person = (index: number) => store.more.value.persons?.[index] ?? {};
const ageOf = (index: number) => person(index).age ?? taxMapDefaults.age;
const confessionOf = (index: number) => person(index).confession ?? 'other';
/** What the server calculated per person (estimated pension fund, pillar 3a maximum) */
const facts = (index: number) => store.result.value?.persons?.[index];
const householdIncome = computed(() => store.income.value ?? 0);
const secondIncome = computed(() =>
  married.value ? Math.min(person(1).income ?? 0, householdIncome.value) : 0
);
const grossOf = (index: number) =>
  index === 0 ? householdIncome.value - secondIncome.value : secondIncome.value;
/** Persons with a salary: only they have a pension fund, pillar 3a and professional expenses */
const earners = computed(() =>
  (married.value ? [0, 1] : [0]).filter((index) => grossOf(index) > 0)
);
const personSuffix = (index: number) => (earners.value.length > 1 ? ` Person ${index + 1}` : '');

const confessions: { value: TaxMapConfession; label: string; title: string }[] = [
  { value: 'other', label: 'keine', title: 'konfessionslos oder andere' },
  { value: 'protestant', label: 'ev.-ref.', title: 'evangelisch-reformiert' },
  { value: 'roman', label: 'röm.-kath.', title: 'römisch-katholisch' },
  { value: 'christ', label: 'christkath.', title: 'christkatholisch' }
];
const confessionText = (index: number) =>
  confessionOf(index) === 'other'
    ? 'konfessionslos'
    : confessions.find((option) => option.value === confessionOf(index))?.label;
const meals = [
  { value: 0, label: 'keine' },
  { value: 1600, label: 'vergünstigt' },
  { value: 3200, label: 'voll' }
];

const splitHint = computed(() =>
  secondIncome.value > 0
    ? `Vom Haushaltslohn CHF ${chf(householdIncome.value)} bleiben CHF ${chf(grossOf(0))} bei Person 1.`
    : `Der Haushaltslohn CHF ${chf(householdIncome.value)} zählt ganz für Person 1, bis du für Person 2 einen Lohn angibst.`
);

/* ───── children ───── */
const kids = computed(() =>
  Array.from({ length: store.children.value }, (_, index) => {
    const kid = store.more.value.kids?.[index] ?? {};
    const age = kid.age ?? taxMapDefaults.childAge;
    return { age, care: kid.care, education: kid.education ?? age >= 18 };
  })
);

/* ───── pension fund ───── */
const pensionMode = (index: number) => {
  const pension = person(index).pension;
  return pension === 'none' ? 'none' : pension === undefined ? 'estimate' : 'own';
};
const ownPension = (index: number) => {
  const pension = person(index).pension;
  return typeof pension === 'number' ? pension : undefined;
};
/** The estimate is only known while it is the one calculated */
const estimateOf = (index: number) => {
  const fact = facts(index);
  return fact?.pensionSource === 'estimate' ? fact.pension : undefined;
};
const estimateText = (index: number) => {
  const estimate = estimateOf(index);
  return estimate === undefined ? '' : chf(estimate);
};
const setOwnPension = async (index: number) => {
  if (pensionMode(index) !== 'own')
    store.patchPerson(index, { pension: estimateOf(index) ?? facts(index)?.pension ?? 0 });
  await nextTick();
  root.value?.querySelector<HTMLInputElement>(`#sk-m-pk-${index}`)?.select();
};

/* ───── pillar 3a ───── */
const pillarMax = (index: number) => facts(index)?.pillar3aMax ?? 0;
/**
 * The maximum comes with the result: right after an input changed (pension fund, salary, age) it
 * is still the one of the input before. Only a maximum of the current input is taken over.
 */
const setPillarMax = (index: number) => {
  if (!store.resultCurrent.value || !pillarMax(index)) return;
  store.patchPerson(index, { pillar3a: pillarMax(index) });
};
const pillarHint = (index: number) => {
  const max = pillarMax(index);
  if (!max) return 'Für diese Person ist keine Einzahlung abziehbar.';
  const entered = person(index).pillar3a ?? 0;
  const base = `Höchstens CHF ${chf(max)} ${pensionMode(index) === 'none' || facts(index)?.pensionSource === 'none' ? 'ohne' : 'mit'} Pensionskasse.`;
  return entered > max ? `${base} Wir rechnen mit dem Maximum.` : base;
};

/* ───── premiums ───── */
const adults = computed(() => (married.value ? 2 : 1));
const premiumEstimate = computed(() => adults.value * taxMapDefaults.premiumAdult);
const premiumKidsEstimate = computed(() =>
  kids.value.reduce(
    (sum, kid) =>
      sum + (kid.age < 18 ? taxMapDefaults.premiumMinorChild : taxMapDefaults.premiumAdult),
    0
  )
);
const premiumHint = computed(() =>
  store.more.value.premiums === undefined
    ? `Ohne Betrag: ${adults.value > 1 ? `${adults.value} × ` : ''}CHF ${chf(taxMapDefaults.premiumAdult)}${store.children.value ? ', Kinder separat geschätzt' : ''}.`
    : 'Krankenkasse, Unfall- und Lebensversicherung.'
);

/* ───── groups ───── */
interface Group {
  id: ProfileGroup;
  title: string;
  summary: string;
  /** entered, estimated or nothing */
  state: 'in' | 'est' | 'none';
}
const amounts = (values: (number | undefined)[]) =>
  values
    .map((value, index) => ({ value: value ?? 0, index }))
    .filter(({ value }) => value > 0)
    .map(({ value, index }) =>
      earners.value.length > 1 ? `P${index + 1} CHF ${chf(value)}` : `CHF ${chf(value)}`
    )
    .join(' · ');
const perEarner = (value: (index: number) => number | undefined) =>
  amounts(
    (married.value ? [0, 1] : [0]).map((index) =>
      earners.value.includes(index) ? value(index) : 0
    )
  );

const extras: { id: ExtraField; title: string; text: string; show: () => boolean }[] = [
  {
    id: 'essen',
    title: 'Auswärtige Verpflegung',
    text: 'mit Kantine oder ohne Vergünstigung',
    show: () => true
  },
  {
    id: 'beruf',
    title: 'Tatsächliche Berufskosten',
    text: 'statt der Pauschale',
    show: () => true
  },
  { id: 'miete', title: 'Miete', text: 'wirkt nur in Zug und in der Waadt', show: () => true },
  {
    id: 'kkkinder',
    title: 'Prämien der Kinder',
    text: 'statt der Schätzung',
    show: () => store.children.value > 0
  },
  {
    id: 'uebrige',
    title: 'Übrige Abzüge',
    text: 'Spenden, Unterhaltsbeiträge, Krankheitskosten',
    show: () => true
  }
];
const isExtra = (id: ProfileGroup) => extras.some((extra) => extra.id === id);
const available = computed(() =>
  extras.filter((extra) => extra.show() && !store.extraFields.value.includes(extra.id))
);

const personGroup = (index: number): Group => {
  const entered = ageOf(index) !== taxMapDefaults.age || confessionOf(index) !== 'other';
  const about = `${ageOf(index)} Jahre · ${confessionText(index)}`;
  if (!married.value)
    return { id: 'p1', title: 'Du', summary: about, state: entered ? 'in' : 'est' };
  const gross = grossOf(index);
  return {
    id: index === 0 ? 'p1' : 'p2',
    title: `Person ${index + 1}`,
    summary: `${gross > 0 ? `CHF ${chf(gross)}` : 'kein Lohn'} · ${about}`,
    state: entered || (index === 1 && gross > 0) ? 'in' : 'est'
  };
};

const groups = computed<Group[]>(() => {
  const more = store.more.value;
  const list: Group[] = [personGroup(0)];
  if (married.value) list.push(personGroup(1));

  if (store.children.value > 0) {
    const ages = kids.value.map((kid) => kid.age);
    const care = kids.value.reduce(
      (sum, kid) => sum + (kid.age < CARE_BELOW_AGE ? (kid.care ?? 0) : 0),
      0
    );
    const entered = (store.moreFitted.value.kids?.length ?? 0) > 0;
    const years =
      ages.length === 1
        ? `${ages[0]} Jahre`
        : `${ages.slice(0, -1).join(', ')} und ${ages[ages.length - 1]} Jahre`;
    list.push({
      id: 'kinder',
      title: store.children.value === 1 ? 'Kind' : 'Kinder',
      summary: entered
        ? `${years}${care ? ` · Betreuung CHF ${chf(care)}` : ''}`
        : `Alter angenommen: ${taxMapDefaults.childAge} Jahre`,
      state: entered ? 'in' : 'est'
    });
  }

  const pension = earners.value.map((index) => {
    const mode = pensionMode(index);
    const prefix = earners.value.length > 1 ? `P${index + 1} ` : '';
    if (mode === 'none') return `${prefix}keine`;
    if (mode === 'own') return `${prefix}CHF ${chf(ownPension(index) ?? 0)}`;
    const estimate = estimateOf(index);
    if (facts(index)?.pensionSource === 'none') return `${prefix}keine (Lohn unter der Schwelle)`;
    return `${prefix}geschätzt${estimate === undefined ? '' : ` · CHF ${chf(estimate)}`}`;
  });
  list.push({
    id: 'pk',
    title: 'Pensionskasse',
    summary: pension.join(' · ') || 'kein Lohn',
    state: earners.value.some((index) => pensionMode(index) !== 'estimate')
      ? 'in'
      : earners.value.length
        ? 'est'
        : 'none'
  });

  const pillar = perEarner((index) => person(index).pillar3a);
  list.push({
    id: 's3a',
    title: 'Säule 3a',
    summary: pillar || 'keine Einzahlung',
    state: pillar ? 'in' : 'none'
  });
  const travel = perEarner((index) => person(index).travel);
  list.push({
    id: 'weg',
    title: 'Arbeitsweg',
    summary: travel || 'keine Fahrkosten',
    state: travel ? 'in' : 'none'
  });
  list.push({
    id: 'kk',
    title: 'Krankenkasse und Versicherungen',
    summary:
      more.premiums === undefined
        ? `geschätzt · CHF ${chf(premiumEstimate.value)}`
        : `CHF ${chf(more.premiums)}`,
    state: more.premiums === undefined ? 'est' : 'in'
  });
  list.push({
    id: 'verm',
    title: 'Vermögen',
    summary: more.wealth ? `CHF ${chf(more.wealth)}` : 'keines',
    state: more.wealth ? 'in' : 'none'
  });

  for (const extra of extras) {
    if (!store.extraFields.value.includes(extra.id) || !extra.show()) continue;
    let summary = '';
    let state: Group['state'] = 'none';
    if (extra.id === 'essen') summary = perEarner((index) => person(index).meals);
    else if (extra.id === 'beruf') summary = perEarner((index) => person(index).expenses);
    else if (extra.id === 'uebrige') summary = more.other ? `CHF ${chf(more.other)}` : '';
    else if (extra.id === 'miete') {
      summary =
        more.rent === undefined ? 'geschätzt · 25 % vom Nettolohn' : `CHF ${chf(more.rent)}`;
      state = more.rent === undefined ? 'est' : 'in';
    } else {
      summary =
        more.premiumsKids === undefined
          ? `geschätzt · CHF ${chf(premiumKidsEstimate.value)}`
          : `CHF ${chf(more.premiumsKids)}`;
      state = more.premiumsKids === undefined ? 'est' : 'in';
    }
    if (extra.id === 'essen' || extra.id === 'beruf' || extra.id === 'uebrige')
      state = summary ? 'in' : 'none';
    list.push({ id: extra.id, title: extra.title, summary: summary || 'nichts', state });
  }
  return list;
});

const adjustedText = computed(() =>
  store.adjusted.value === 1 ? '1 Angabe angepasst' : `${store.adjusted.value} Angaben angepasst`
);

const toggle = (id: ProfileGroup) => {
  store.profileGroup.value = store.profileGroup.value === id ? null : id;
};
const add = (id: ExtraField) => {
  adding.value = false;
  store.editGroup(id);
};
const removeExtra = (id: ProfileGroup) => {
  if (id === 'essen') earners.value.forEach((index) => store.patchPerson(index, { meals: 0 }));
  else if (id === 'beruf')
    [0, 1].forEach((index) => person(index).expenses && store.patchPerson(index, { expenses: 0 }));
  else if (id === 'miete') store.patchMore({ rent: undefined });
  else if (id === 'kkkinder') store.patchMore({ premiumsKids: undefined });
  else if (id === 'uebrige') store.patchMore({ other: 0 });
  store.extraFields.value = store.extraFields.value.filter((extra) => extra !== id);
  store.profileGroup.value = null;
};

// "geschätzt" in the calculation opens the group: bring it into view and focus its first field
watch(store.focusProfileRequest, async () => {
  await nextTick();
  const group = store.profileGroup.value;
  const el = group && root.value?.querySelector<HTMLElement>(`#sk-grp-${group}`);
  if (!el) return;
  el.scrollIntoView({ block: 'nearest', behavior: store.reducedMotion.value ? 'auto' : 'smooth' });
  el.querySelector<HTMLElement>('.body input, .body button')?.focus({ preventScroll: true });
});
</script>
