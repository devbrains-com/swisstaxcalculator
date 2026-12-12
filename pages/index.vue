<template>
  <div class="w-full max-w-5xl mx-auto px-3 sm:px-8">
    <div class="mb-40">
      <h1 class="text-2xl mt-9 mb-4">Steuerrechner</h1>
      <div class="flex flex-wrap justify-between gap-9">
        <div class="max-w-sm">
          <FormKit :value="defaultInput" type="form" :actions="false" @submit="submit">
            <div class="grid grid-cols-2 gap-4">
              <FormKit
                v-model="calculationType"
                type="buttonSelect"
                :name="nameof<TaxInput>((x) => x.calculationType)"
                label="Steuerart"
                :options="getOptionsDe(taxInputData.calculationTypes)"
                orientation="row"
                option-label-classes="text-xs"
                outer-class="col-span-2"
              />
              <FormKit
                v-model="year"
                type="select"
                :name="nameof<TaxInput>((x) => x.year)"
                :options="taxInputData.years"
                label="Steuerjahr"
                :as-number="true"
              />
              <FormKit
                v-model="locationId"
                type="autocomplete"
                :name="nameof<TaxInput>((x) => x.locationId)"
                label="Steuergemeinde"
                :options="taxLocations"
                outer-class="col-span-2"
                :filter-min-length="2"
              />
              <FormKit
                v-model="civilStatus"
                :name="nameof<TaxInput>((x) => x.relationship)"
                type="buttonSelect"
                label="Zivilstand"
                :options="getOptionsDe(taxInputData.relationships)"
                outer-class="col-span-2"
                orientation="row"
                option-label-classes="text-xs"
              />
              <FormKit
                v-model="children"
                label="Anzahl Kinder"
                :name="nameof<TaxInput>((x) => x.children)"
                type="select"
                validation="required"
                :as-number="true"
                :options="childrenOptions"
                :step-next="true"
              />
              <FormKit
                v-if="(children ?? 0) > 0"
                name="childrenAgesText"
                type="text"
                label="Alter der Kinder"
                help="Alter am Ende des Steuerjahres, z.B. 3, 8 (ohne Angabe: Kinder im Schulalter)"
                :validation="[['matches', /^\s*(\d{1,2}\s*(,\s*\d{1,2}\s*)*)?$/]]"
              />

              <FormKit type="list" :name="nameof<TaxInput>((x) => x.persons)">
                <FormKit v-for="person in personItems" :key="person" type="group">
                  <div
                    v-if="showSecondPerson"
                    class="col-start-1 col-span-2 p-1 text-sm font-medium text-normal-600 bg-normal-200 -mb-3"
                  >
                    Person {{ person }}
                  </div>
                  <FormKit
                    :key="person"
                    type="hidden"
                    :name="nameof<TaxInputPerson>((x) => x.incomeType)"
                    value="gross"
                  />
                  <FormKit
                    :key="person"
                    type="numberSuffix"
                    suffix="Jahre"
                    :name="nameof<TaxInputPerson>((x) => x.age)"
                    :step="1"
                    :min="18"
                    :max="150"
                    label="Alter"
                    outer-class="col-start-1"
                  />
                  <FormKit
                    :key="person"
                    type="buttonSelect"
                    :name="nameof<TaxInputPerson>((x) => x.confession)"
                    validation-label="Konfession"
                    :options="getOptionsDe(taxInputData.confessions)"
                    outer-class="col-span-2"
                    orientation="row"
                    option-label-classes="text-xs"
                  />

                  <FormKit
                    :key="person"
                    type="numberSuffix"
                    suffix="CHF"
                    :name="nameof<TaxInputPerson>((x) => x.income)"
                    :step="1"
                    :min="0"
                    :value="0"
                    label="Brutto Einkommen"
                  />

                  <FormKit
                    :key="person"
                    type="numberSuffix"
                    suffix="CHF"
                    :name="nameof<TaxInputPerson>((x) => x.pkDeduction)"
                    :step="1"
                    :min="0"
                    :max="10000"
                    :value="0"
                    label="PK-Beitrag Arbeitnehmer"
                  />

                  <FormKit
                    :key="person"
                    type="checkbox"
                    :name="nameof<TaxInputPerson>((x) => x.pensionFund)"
                    :value="true"
                    label="Pensionskasse (BVG)"
                    help="Bestimmt das Maximum der Säule 3a"
                  />

                  <FormKit
                    v-if="calculationType === 'capital'"
                    :key="person"
                    type="numberSuffix"
                    suffix="CHF"
                    :name="nameof<TaxInputPerson>((x) => x.capital)"
                    :step="1"
                    :min="0"
                    label="Kapitalleistung"
                    help="Betrag dieser Person (ohne Angabe: ganze Kapitalleistung an Person 1)"
                  />

                  <FormKit
                    :key="person"
                    type="select"
                    :name="nameof<TaxInputPerson>((x) => x.sex)"
                    label="Geschlecht"
                    help="Referenzalter AHV (Frauen bis Jahrgang 1963); Kapitalleistung TI / VS: Umrechnungstabelle (ohne Angabe: Mann)"
                    :options="[
                      { value: '', label: '-' },
                      { value: 'female', label: 'Frau' },
                      { value: 'male', label: 'Mann' }
                    ]"
                  />

                  <div class="col-start-1 col-span-2 text-sm font-medium text-normal-600 mt-1">
                    Abzüge
                  </div>

                  <TaxDeductions
                    :key="person"
                    class="col-span-2"
                    :deductions="taxInputData.deductionsPerson"
                    :children-count="children"
                  />
                </FormKit>
              </FormKit>
              <div
                v-if="showSecondPerson"
                class="col-start-1 col-span-2 p-1 text-sm font-medium text-normal-600 bg-normal-200 -mb-3"
              >
                Gemeinsam
              </div>

              <div class="col-start-1 col-span-2 text-sm font-medium text-normal-600 mt-1">
                Weitere Abzüge
              </div>

              <TaxDeductions
                class="col-span-2"
                :deductions="taxInputData.deductionsGeneral"
                :children-count="children"
              />

              <FormKit
                type="numberSuffix"
                suffix="CHF"
                :name="nameof<TaxInput>((x) => x.fortune)"
                outer-class="col-start-1"
                :step="1"
                :min="0"
                :label="calculationType === 'capital' ? 'Kapitalleistung (total)' : 'Reinvermögen'"
                :help="
                  calculationType === 'capital'
                    ? 'Bei Beträgen pro Person: Summe der Beträge'
                    : undefined
                "
              />
              <GlobalButton type="submit" class="col-start-1">Berechnen</GlobalButton>
            </div>
          </FormKit>
        </div>
        <div v-if="taxes" class="max-w-sm">
          <h3 class="text-lg leading-7">Resultat Steuerberechnung</h3>
          <div class="grid grid-cols-2 text-sm mt-4">
            <!-- Taxes canton -->
            <div class="font-medium">Kantonssteuer</div>
            <div class="font-medium font-numerictab text-right">
              {{ displayCurrencyShort(taxes.taxesIncomeCanton + taxes.taxesFortuneCanton) }}
            </div>

            <div class="">Einkommenssteuer</div>
            <div class="font-numerictab text-sm text-right">
              {{ displayCurrencyShort(taxes.taxesIncomeCanton) }}
            </div>

            <div class="">Vermögenssteuer</div>
            <div class="font-numerictab text-right">
              {{ displayCurrencyShort(taxes.taxesFortuneCanton) }}
            </div>
            <div class="col-span-2 mt-2 bg-normal-200 h-1.5">
              <div
                class="h-1.5 bg-primary-600"
                :style="{
                  width: `${
                    ((taxes.taxesIncomeCanton + taxes.taxesFortuneCanton) / taxes.taxesTotal) * 100
                  }%`
                }"
              />
            </div>

            <!-- Taxes city -->
            <div class="col-span-2 mt-4"></div>
            <div class="font-medium">Gemeindesteuer</div>
            <div class="font-medium font-numerictab text-right">
              {{ displayCurrencyShort(taxes.taxesIncomeCity + taxes.taxesFortuneCity) }}
            </div>

            <div class="">Einkommenssteuer</div>
            <div class="font-numerictab text-sm text-right">
              {{ displayCurrencyShort(taxes.taxesIncomeCity) }}
            </div>

            <div class="">Vermögenssteuer</div>
            <div class="font-numerictab text-right">
              {{ displayCurrencyShort(taxes.taxesFortuneCity) }}
            </div>

            <div class="col-span-2 mt-2 bg-normal-200 h-1.5">
              <div
                class="h-1.5 bg-primary-600"
                :style="{
                  width: `${
                    ((taxes.taxesIncomeCity + taxes.taxesFortuneCity) / taxes.taxesTotal) * 100
                  }%`
                }"
              />
            </div>

            <!-- Taxes Church -->
            <div class="col-span-2 mt-4"></div>
            <div class="font-medium">Kirchensteuer</div>
            <div class="font-medium font-numerictab text-right">
              {{ displayCurrencyShort(taxes.taxesIncomeChurch + taxes.taxesFortuneChurch) }}
            </div>

            <div class="">Einkommenssteuer</div>
            <div class="font-numerictab text-sm text-right">
              {{ displayCurrencyShort(taxes.taxesIncomeChurch) }}
            </div>

            <div class="">Vermögenssteuer</div>
            <div class="font-numerictab text-right">
              {{ displayCurrencyShort(taxes.taxesFortuneChurch) }}
            </div>

            <div class="col-span-2 mt-2 bg-normal-200 h-1.5">
              <div
                class="h-1.5 bg-primary-600"
                :style="{
                  width: `${
                    ((taxes.taxesIncomeChurch + taxes.taxesFortuneChurch) / taxes.taxesTotal) * 100
                  }%`
                }"
              />
            </div>

            <!-- Taxes person -->
            <div class="col-span-2 mt-4"></div>
            <div class="font-medium">Personalsteuer</div>
            <div class="font-medium font-numerictab text-right">
              {{ displayCurrencyShort(taxes.taxesPersonnel) }}
            </div>

            <div class="col-span-2 mt-2 bg-normal-200 h-1.5">
              <div
                class="h-1.5 bg-primary-600"
                :style="{
                  width: `${0 * 100}%`
                }"
              />
            </div>

            <!-- Taxes bund -->
            <div class="col-span-2 mt-4"></div>
            <div class="font-medium">Direkte Bundessteuer</div>
            <div class="font-medium font-numerictab text-right">
              {{ displayCurrencyShort(taxes.taxesIncomeBund) }}
            </div>

            <div class="col-span-2 mt-2 bg-normal-200 h-1.5">
              <div
                class="h-1.5 bg-primary-600"
                :style="{
                  width: `${(taxes.taxesIncomeBund / taxes.taxesTotal) * 100}%`
                }"
              />
            </div>

            <!-- Taxes total -->
            <div class="col-span-2 mt-4 border-t mb-4"></div>
            <div class="">Total Einkommenssteuer</div>
            <div class="font-numerictab text-sm text-right">
              {{
                displayCurrencyShort(
                  taxes.taxesIncomeCity +
                    taxes.taxesIncomeCanton +
                    taxes.taxesIncomeChurch +
                    taxes.taxesIncomeBund
                )
              }}
            </div>

            <div class="">Total Vermögenssteuer</div>
            <div class="font-numerictab text-right">
              {{
                displayCurrencyShort(
                  taxes.taxesFortuneCity + taxes.taxesFortuneCanton + taxes.taxesFortuneChurch
                )
              }}
            </div>
            <template v-if="taxes.taxesCredit > 0">
              <div class="">Steuergutschrift</div>
              <div class="font-numerictab text-right">
                {{ displayCurrencyShort(-taxes.taxesCredit) }}
              </div>
            </template>
            <div class="font-medium">Total Steuern</div>
            <div class="font-medium font-numerictab text-right">
              {{ displayCurrencyShort(taxes.taxesTotalNet ?? taxes.taxesTotal) }}
            </div>

            <a
              v-if="taxes.progression"
              href="#progression"
              class="col-span-2 mt-3 text-sm text-primary-600 hover:text-primary-700"
            >
              Steuerprogression ansehen →
            </a>
          </div>
        </div>

        <div v-if="taxes">
          <div class="max-w-2xl text-sm">
            <h3 class="text-lg leading-7">Details Steuerberechnung</h3>
            <!-- Gross to net -->
            <table
              v-if="detailsGrossNet.length > 0"
              class="w-full font-numerictab border-spacing-y-2 border-separate"
            >
              <tbody>
                <tr class="bg-normal-200">
                  <th class="w-auto text-left">Brutto- / Nettoeinkommen</th>
                  <th class="w-32 text-right">P1</th>
                  <th class="w-32 text-right"><span v-if="showSecondPerson">P2</span></th>
                </tr>
                <tr v-for="(item, index) in detailsGrossNet" :key="index" class="last:font-medium">
                  <td>{{ item.label }}</td>
                  <td class="text-right">{{ displayCurrency(item.p1) }}</td>
                  <td class="text-right">
                    <span v-if="showSecondPerson">{{ displayCurrency(item.p2 ?? 0) }}</span>
                  </td>
                </tr>
              </tbody>
            </table>

            <!-- Deductions -->
            <table class="w-full mt-9 border-spacing-y-2 border-separate">
              <thead>
                <tr class="bg-normal-200">
                  <th class="w-auto text-left">Einkommen</th>
                  <th class="w-32 text-right">Kanton</th>
                  <th class="w-32 text-right">Bund</th>
                </tr>
              </thead>
              <tbody class="">
                <tr
                  v-for="(item, index) in detailsDeductionsIncome"
                  :key="index"
                  class="last:font-medium"
                >
                  <td class="">{{ item.label }}</td>
                  <td class="text-right font-numerictab">{{ displayCurrency(item.canton) }}</td>
                  <td class="text-right font-numerictab">
                    {{ displayCurrency(item.bund) }}
                  </td>
                </tr>
              </tbody>
            </table>

            <!-- Fortune -->
            <table class="w-full mt-9 border-spacing-y-2 border-separate">
              <thead>
                <tr class="bg-normal-200">
                  <th class="w-auto text-left">Vermögen</th>
                  <th class="w-32 text-right">Kanton</th>
                  <th class="w-32"></th>
                </tr>
              </thead>
              <tbody class="">
                <tr
                  v-for="(item, index) in detailsDeductionsFortune"
                  :key="index"
                  class="last:font-medium"
                >
                  <td class="">{{ item.label }}</td>
                  <td class="text-right font-numerictab">{{ displayCurrency(item.canton) }}</td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div v-if="taxes?.progression" id="progression" class="mt-16 scroll-mt-6">
        <h2 class="text-xl mb-1">Steuerprogression</h2>
        <p class="text-sm text-normal-600 mb-6">
          Effektive Grenzsteuersätze inklusive Kantons-, Gemeinde- und Kirchensteuer-Multiplikator.
        </p>
        <div class="grid grid-cols-1 xl:grid-cols-2 gap-x-10 gap-y-10">
          <ProgressionChart
            v-if="taxes.progression.overall"
            class="xl:col-span-2"
            title="Gesamt (Kanton + Gemeinde + Kirche + Bund)"
            :progression="taxes.progression.overall"
          />
          <ProgressionChart
            v-if="taxes.progression.cantonIncome"
            title="Einkommenssteuer Kanton + Gemeinde + Kirche"
            :progression="taxes.progression.cantonIncome"
          />
          <ProgressionChart
            v-if="taxes.progression.bund"
            title="Direkte Bundessteuer"
            :progression="taxes.progression.bund"
          />
          <ProgressionChart
            v-if="taxes.progression.cantonFortune"
            class="xl:col-span-2"
            title="Vermögenssteuer Kanton + Gemeinde + Kirche"
            :progression="taxes.progression.cantonFortune"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import '../assets/css/main.css';
import { FormKitNode } from '@formkit/core';
import { nameof } from 'ts-simple-nameof';
import { taxInputData } from '../lib/taxes/constants';
import {
  TaxInput,
  TaxRelationship,
  TaxResult,
  TaxInputPerson,
  ValueLabelItem
} from '../lib/taxes/typesClient';
import { childrenOptions } from '../lib/components/listOptions';

// the head of the example page (not in nuxt.config: apps using this repository as a layer)
useHead({
  // Font for tailwind ui
  link: [{ rel: 'stylesheet', href: 'https://rsms.me/inter/inter.css', crossorigin: 'anonymous' }],
  htmlAttrs: {
    class: 'bg-normal-50 font-light text-normal-900',
    style: 'margin-left: calc(100vw - 100%);'
  }
});

const defaultInput: Partial<TaxInput> = {
  calculationType: 'incomeAndWealth',
  children: 0,
  fortune: 250000,
  locationId: 66,
  relationship: 's',
  year: 2022,
  persons: [
    {
      age: 30,
      confession: 'roman',
      income: 100000,
      incomeType: 'gross',
      pkDeduction: 5000
    }
  ]
};

const getOptionsDe = (list: readonly ValueLabelItem<string>[]) => {
  return list.map((item) => ({ value: item.value, label: item.label.de }));
};

const calculationType = ref<TaxInput['calculationType']>(
  defaultInput.calculationType as TaxInput['calculationType']
);

// Municipalities of the selected tax year
const year = ref<number>(defaultInput.year as number);
const locationId = ref<number | undefined>(defaultInput.locationId);
const taxLocationsResult = useLazyFetch(`/api/locations`, { query: { year }, server: false });

// A municipality that does not exist in the selected year is cleared
watch(
  () => taxLocationsResult.data.value,
  (list) => {
    if (
      list &&
      locationId.value !== undefined &&
      !list.some((x) => x.BfsID === Number(locationId.value))
    ) {
      locationId.value = undefined;
    }
  }
);

const taxLocations = computed(
  () =>
    taxLocationsResult.data.value?.map((item) => ({
      value: item.BfsID,
      label: `${item.BfsName} (${item.Canton})`
    })) ?? []
);

const civilStatus = ref<TaxRelationship>();
const children = ref<number>();

const showSecondPerson = computed(() => civilStatus.value === 'm' || civilStatus.value === 'rp');
const personItems = computed(() => (showSecondPerson.value ? [1, 2] : [1]));

const taxes = ref<TaxResult>();

type GrossNetItem = { label: string; p1: number; p2?: number };
const detailsGrossNet = computed(() => {
  if (!taxes.value || !taxes.value.details.grossNetDetails) return [];

  const details: GrossNetItem[] = [];

  const grossP1 = taxes.value.details.grossNetDetails[0];
  const grossP2 =
    taxes.value.details.grossNetDetails.length > 1
      ? taxes.value.details.grossNetDetails[1]
      : undefined;

  details.push({ label: 'Bruttoeinkommen', p1: grossP1.grossIncome, p2: grossP2?.grossIncome });
  details.push({ label: 'AHV-, IV-, EO-Beiträge	', p1: grossP1.ahvIvEo, p2: grossP2?.ahvIvEo });
  details.push({ label: 'ALV-Beiträge	', p1: grossP1.alv, p2: grossP2?.alv });
  details.push({ label: 'NBU-Beiträge	', p1: grossP1.nbu, p2: grossP2?.nbu });
  details.push({ label: 'Pensionskassenbeiträge', p1: grossP1.pk, p2: grossP2?.pk });
  details.push({ label: 'Nettoeinkommen', p1: grossP1.netIncome, p2: grossP2?.netIncome });

  return details;
});

type DeductionItem = { label: string; canton: number; bund: number };
const detailsDeductionsIncome = computed(() => {
  if (!taxes.value) return [];

  const details: DeductionItem[] = [];
  const deductionsIncome = taxes.value.details.deductionsIncome;

  details.push({
    label: 'Nettoeinkommen Haupterwerb',
    canton: taxes.value.details.netIncomeCanton,
    bund: taxes.value.details.netIncomeBund
  });

  deductionsIncome.forEach((deduction) => {
    details.push({
      label:
        deduction.name + (showSecondPerson.value && deduction.target ? ` ${deduction.target}` : ''),
      canton: deduction.amountCanton,
      bund: deduction.amountBund
    });
  });

  details.push({
    label: 'Steuerbares Einkommen',
    canton: taxes.value.details.taxableIncomeCanton,
    bund: taxes.value.details.taxableIncomeBund
  });

  return details;
});

const detailsDeductionsFortune = computed(() => {
  if (!taxes.value) return [];

  const details: DeductionItem[] = [];
  const deductionsFortune = taxes.value.details.deductionsFortune;

  details.push({
    label: 'Reinvermögen',
    canton: taxes.value.input.fortune,
    bund: 0
  });

  deductionsFortune.forEach((deduction) => {
    details.push({
      label: deduction.name + (showSecondPerson.value ? deduction.target : ''),
      canton: deduction.amountCanton,
      bund: deduction.amountBund
    });
  });

  details.push({
    label: 'Steuerbares Vermögen',
    canton: taxes.value.details.taxableFortuneCanton,
    bund: 0
  });

  return details;
});

const submit = async (value: any, node?: FormKitNode) => {
  // Reset errors
  node?.setErrors([]);

  // Form values can be strings: the API requires numbers
  const toNumber = (v: unknown) =>
    v === undefined || v === null || v === '' ? undefined : Number(v);
  const toAmounts = (amounts?: Record<string, unknown>) =>
    amounts &&
    Object.fromEntries(Object.entries(amounts).map(([key, amount]) => [key, toNumber(amount)]));
  const selectedLocationId = toNumber(value.locationId) as number;

  // Add cantonId accordign to locationId
  // ages of the children ("3, 8"): only if one age per child is given
  const { childrenAgesText, ...values } = value;
  const childrenAges = String(childrenAgesText ?? '')
    .split(',')
    .map((age) => age.trim())
    .filter((age) => age !== '')
    .map(Number);
  // pension capital per person: amounts entered for any person replace the total (missing = 0)
  const isCapital = value.calculationType === 'capital';
  const capitals = (value.persons ?? []).map((person: TaxInputPerson) =>
    isCapital ? toNumber(person.capital) : undefined
  );
  const hasCapitals = capitals.some((capital: number | undefined) => capital !== undefined);
  const taxInput: Partial<TaxInput> = {
    ...values,
    childrenAges:
      childrenAges.length > 0 && childrenAges.length === toNumber(value.children)
        ? childrenAges
        : undefined,
    year: toNumber(value.year),
    locationId: selectedLocationId,
    children: toNumber(value.children),
    deductions: toAmounts(value.deductions),
    fortune: hasCapitals
      ? capitals.reduce((total: number, capital?: number) => total + (capital ?? 0), 0)
      : (toNumber(value.fortune) ?? 0),
    persons: (value.persons ?? []).map((person: TaxInputPerson, index: number) => ({
      ...person,
      capital: hasCapitals ? (capitals[index] ?? 0) : undefined,
      age: toNumber(person.age),
      income: toNumber(person.income) ?? 0,
      // without pension fund membership there is no employee contribution
      pkDeduction: person.pensionFund === false ? 0 : toNumber(person.pkDeduction),
      pensionFund: person.pensionFund !== false,
      sex: person.sex ? person.sex : undefined,
      deductions: toAmounts(person.deductions as Record<string, unknown> | undefined)
    })),
    cantonId: taxLocationsResult.data.value?.find((x) => x.BfsID === selectedLocationId)?.CantonID,
    includeProgression: true
  };

  try {
    const result = await $fetch(`/api/taxes/`, {
      method: 'post',
      body: taxInput
    });

    taxes.value = result as TaxResult;
  } catch (error: any) {
    // Show error to the user
    node?.setErrors(['Es ist ein unerwarteter Fehler aufgetreten.', error.message]);
    taxes.value = undefined;
  }
};
</script>
