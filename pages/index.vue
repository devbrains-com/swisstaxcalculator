<template>
  <div class="min-h-full">
    <!-- Masthead -->
    <header class="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-8">
      <a href="/" class="flex items-center gap-2.5 text-[15px] font-semibold tracking-tight">
        <svg class="h-7 w-7 flex-none" viewBox="0 0 28 28" aria-hidden="true">
          <rect width="28" height="28" rx="7" class="fill-ink" />
          <path d="M12 7h4v5h5v4h-5v5h-4v-5H7v-4h5z" class="fill-paper" />
        </svg>
        <span>Swiss Tax Calculator</span>
      </a>
      <nav class="ml-auto flex items-center gap-1 text-sm text-ink-2 sm:gap-5">
        <a href="#api" class="hidden hover:text-ink sm:inline">API</a>
        <a :href="mapUrl" class="hidden hover:text-ink sm:inline">Steuerkarte</a>
        <a :href="repoUrl" class="hidden hover:text-ink sm:inline">GitHub</a>
        <button
          type="button"
          class="grid h-9 w-9 place-items-center rounded-[10px] border border-line bg-surface text-ink hover:border-ink-3"
          :aria-label="isDark ? 'Helles Design' : 'Dunkles Design'"
          :title="isDark ? 'Helles Design' : 'Dunkles Design'"
          @click="toggleTheme"
        >
          <svg
            v-if="isDark"
            class="h-[18px] w-[18px]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="4" />
            <path
              d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
            />
          </svg>
          <svg
            v-else
            class="h-[18px] w-[18px]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
          </svg>
        </button>
      </nav>
    </header>

    <main class="mx-auto max-w-6xl px-4 pb-24 sm:px-8">
      <!-- Hero -->
      <section
        class="grid gap-6 pb-8 pt-6 sm:pt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] lg:items-end lg:gap-14"
      >
        <div>
          <div class="micro">Open Source · alle Gemeinden · Steuerjahre {{ yearRange }}</div>
          <h1
            class="mt-3 font-serif text-[34px] font-medium leading-[1.06] tracking-[-0.022em] sm:text-[46px]"
          >
            Steuern berechnen für <em class="font-normal">jede</em> Schweizer Gemeinde
          </h1>
          <p class="mt-4 max-w-xl text-base leading-relaxed text-ink-2">
            Ein Beispiel für die Steuer-Engine dieses Repositorys: Einkommens-, Vermögens- und
            Kapitalsteuer von Bund, Kanton, Gemeinde und Kirche nach den Tarifen der ESTV. Das
            Formular ruft dieselbe JSON-API auf, die du in deiner Anwendung nutzen kannst.
          </p>
        </div>
        <a
          :href="mapUrl"
          class="group card flex items-start gap-4 p-4 transition hover:border-ink-3 sm:p-5"
        >
          <svg
            class="mt-0.5 h-10 w-10 flex-none text-data"
            viewBox="0 0 40 40"
            fill="none"
            aria-hidden="true"
          >
            <rect x="0.5" y="0.5" width="39" height="39" rx="9.5" class="fill-info-bg" />
            <path
              d="M9 26.5 15 14l5 7 3.5-4.5L31 26.5Z"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linejoin="round"
            />
            <circle cx="26" cy="12.5" r="2.5" fill="currentColor" />
          </svg>
          <span class="min-w-0">
            <span class="micro block">Referenz-Implementierung</span>
            <span class="mt-1 block font-serif text-xl font-medium leading-tight tracking-tight">
              Steuerkarte Schweiz
            </span>
            <span class="mt-1 block text-[13.5px] leading-snug text-ink-2">
              Die Steuerlast aller Gemeinden auf einer Karte, gebaut auf dieser Engine.
            </span>
            <span class="mt-2 inline-flex items-center gap-1 text-[13.5px] font-semibold">
              taxes.miguvida.com
              <span class="transition group-hover:translate-x-0.5" aria-hidden="true">→</span>
            </span>
          </span>
        </a>
      </section>

      <!-- Form and result -->
      <section class="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] lg:gap-8">
        <div class="card p-4 sm:p-7">
          <FormKit
            :value="defaultInput"
            type="form"
            :actions="false"
            :config="{ classes: exampleFormClasses }"
            @node="formNode = $event"
            @submit="submit"
            @input="onFormInput"
          >
            <div class="grid grid-cols-2 gap-x-4 gap-y-5">
              <h2 class="col-span-2 font-serif text-[21px] font-medium tracking-tight">
                Grundlagen
              </h2>
              <FormKit
                v-model="calculationType"
                :type="exampleButtonSelect"
                :name="nameof<TaxInput>((x) => x.calculationType)"
                label="Steuerart"
                :options="calculationTypeOptions"
                outer-class="col-span-2"
              />
              <FormKit
                v-model="year"
                type="select"
                :name="nameof<TaxInput>((x) => x.year)"
                :options="taxInputData.years"
                label="Steuerjahr"
                :as-number="true"
                outer-class="col-span-2 sm:col-span-1"
              />
              <FormKit
                v-model="locationId"
                :type="exampleAutocomplete"
                :name="nameof<TaxInput>((x) => x.locationId)"
                label="Steuergemeinde"
                placeholder="Gemeinde suchen, z.B. Zürich"
                :options="taxLocations"
                outer-class="col-span-2 sm:col-span-1"
                :filter-min-length="2"
                validation="required"
                validation-label="Steuergemeinde"
              />

              <h2 class="col-span-2 mt-3 font-serif text-[21px] font-medium tracking-tight">
                Haushalt
              </h2>
              <FormKit
                v-model="civilStatus"
                :name="nameof<TaxInput>((x) => x.relationship)"
                :type="exampleButtonSelect"
                label="Zivilstand"
                :options="getOptionsDe(taxInputData.relationships)"
                outer-class="col-span-2"
                columns="2"
              />
              <FormKit
                v-model="children"
                label="Anzahl Kinder"
                :name="nameof<TaxInput>((x) => x.children)"
                type="select"
                validation="required"
                :as-number="true"
                :options="childrenOptions"
                outer-class="col-span-2 sm:col-span-1"
              />
              <FormKit
                v-if="(children ?? 0) > 0"
                name="childrenAgesText"
                type="text"
                label="Alter der Kinder"
                placeholder="z.B. 3, 8"
                help="Alter Ende Steuerjahr (ohne Angabe: Schulalter)"
                outer-class="col-span-2 sm:col-span-1"
                :validation="[['matches', /^\s*(\d{1,2}\s*(,\s*\d{1,2}\s*)*)?$/]]"
              />

              <FormKit type="list" :name="nameof<TaxInput>((x) => x.persons)">
                <FormKit v-for="person in personItems" :key="person" type="group">
                  <h2
                    class="col-span-2 mt-3 flex items-baseline gap-3 border-t border-line-2 pt-5 font-serif text-[21px] font-medium tracking-tight"
                  >
                    {{ showSecondPerson ? `Person ${person}` : 'Einkommen' }}
                    <span v-if="showSecondPerson" class="micro">
                      {{ person === 1 ? 'Einkommen und Abzüge' : 'Partner/in' }}
                    </span>
                  </h2>
                  <FormKit
                    :key="person"
                    type="hidden"
                    :name="nameof<TaxInputPerson>((x) => x.incomeType)"
                    value="gross"
                  />
                  <FormKit
                    :key="person"
                    type="numberSuffix"
                    suffix="CHF"
                    :name="nameof<TaxInputPerson>((x) => x.income)"
                    :step="1"
                    :min="0"
                    :value="0"
                    label="Bruttolohn pro Jahr"
                    outer-class="col-span-2 sm:col-span-1"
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
                    validation="required"
                    outer-class="col-span-2 sm:col-span-1"
                  />
                  <FormKit
                    :key="person"
                    :type="exampleButtonSelect"
                    :name="nameof<TaxInputPerson>((x) => x.confession)"
                    label="Konfession"
                    value="other"
                    :options="getOptionsDe(taxInputData.confessions)"
                    outer-class="col-span-2"
                    columns="2"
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
                    outer-class="col-span-2 sm:col-span-1"
                  />
                  <FormKit
                    :key="person"
                    type="checkbox"
                    :name="nameof<TaxInputPerson>((x) => x.pensionFund)"
                    :value="true"
                    label="Pensionskasse (BVG)"
                    help="Bestimmt das Maximum der Säule 3a"
                    outer-class="col-span-2 sm:col-span-1"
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
                    outer-class="col-span-2 sm:col-span-1"
                  />
                  <FormKit
                    :key="person"
                    type="select"
                    :name="nameof<TaxInputPerson>((x) => x.sex)"
                    label="Geschlecht"
                    help="Referenzalter AHV (Frauen bis Jahrgang 1963); Kapitalleistung TI / VS (ohne Angabe: Mann)"
                    :options="[
                      { value: '', label: 'Keine Angabe' },
                      { value: 'female', label: 'Frau' },
                      { value: 'male', label: 'Mann' }
                    ]"
                    outer-class="col-span-2 sm:col-span-1"
                  />

                  <details class="group col-span-2 rounded-xl border border-line bg-sunken">
                    <summary
                      class="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden"
                    >
                      <span>
                        Abzüge{{ showSecondPerson ? ` Person ${person}` : '' }}
                        <span class="ml-1 font-normal text-ink-3">optional</span>
                      </span>
                      <span
                        class="text-ink-3 transition-transform group-open:rotate-180"
                        aria-hidden="true"
                      >
                        ▾
                      </span>
                    </summary>
                    <div class="border-t border-line-2 px-4 pb-4 pt-3">
                      <ExampleDeductions
                        :key="person"
                        :deductions="taxInputData.deductionsPerson"
                        :children-count="children"
                      />
                    </div>
                  </details>
                </FormKit>
              </FormKit>

              <h2
                class="col-span-2 mt-3 border-t border-line-2 pt-5 font-serif text-[21px] font-medium tracking-tight"
              >
                {{ calculationType === 'capital' ? 'Kapitalleistung' : 'Vermögen' }}
              </h2>
              <FormKit
                type="numberSuffix"
                suffix="CHF"
                :name="nameof<TaxInput>((x) => x.fortune)"
                outer-class="col-span-2 sm:col-span-1"
                :step="1"
                :min="0"
                :label="calculationType === 'capital' ? 'Kapitalleistung (total)' : 'Reinvermögen'"
                :help="
                  calculationType === 'capital'
                    ? 'Bei Beträgen pro Person: Summe der Beträge'
                    : 'Vermögen nach Abzug der Schulden'
                "
              />

              <details class="group col-span-2 rounded-xl border border-line bg-sunken">
                <summary
                  class="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden"
                >
                  <span>
                    Weitere Abzüge{{ showSecondPerson ? ' (gemeinsam)' : '' }}
                    <span class="ml-1 font-normal text-ink-3">optional</span>
                  </span>
                  <span
                    class="text-ink-3 transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  >
                    ▾
                  </span>
                </summary>
                <div class="border-t border-line-2 px-4 pb-4 pt-3">
                  <ExampleDeductions
                    :deductions="taxInputData.deductionsGeneral"
                    :children-count="children"
                  />
                </div>
              </details>

              <div
                class="col-span-2 mt-2 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <p class="text-xs leading-snug text-ink-3">
                  Bruttolohn: AHV/IV/EO, ALV, NBU und PK werden automatisch abgezogen.
                </p>
                <button
                  type="submit"
                  class="inline-flex h-11 w-full flex-none items-center justify-center rounded-[10px] border border-ink bg-ink px-5 text-sm font-semibold text-paper transition hover:opacity-90 disabled:opacity-50 sm:w-auto"
                  :disabled="pending"
                >
                  {{ pending ? 'Wird berechnet …' : 'Steuern berechnen' }}
                </button>
              </div>
            </div>
          </FormKit>
        </div>

        <!-- Result -->
        <aside class="lg:sticky lg:top-6" aria-live="polite">
          <div class="card p-5 sm:p-6" :class="{ 'opacity-60': pending }">
            <template v-if="taxes">
              <div class="flex items-baseline justify-between gap-3">
                <span class="micro">
                  {{ calculationTypeLabel(taxes.input.calculationType) }} {{ taxes.input.year }}
                </span>
                <span v-if="stale" class="text-xs font-medium text-alert-ink">
                  Angaben geändert
                </span>
              </div>
              <div v-if="resultLocation" class="mt-1.5 flex items-center gap-2">
                <span class="truncate font-serif text-2xl font-medium tracking-tight">
                  {{ resultLocation.BfsName }}
                </span>
                <span
                  class="flex-none rounded-[5px] border border-line bg-surface px-1.5 py-0.5 font-mono text-[10.5px] font-medium leading-none tracking-wide text-ink-2"
                >
                  {{ resultLocation.Canton }}
                </span>
              </div>

              <div class="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <strong
                  class="font-serif text-[40px] font-medium leading-none tracking-[-0.022em] [font-variant-numeric:lining-nums_tabular-nums]"
                >
                  <small class="mr-1 font-sans text-sm font-medium tracking-normal text-ink-2">
                    CHF
                  </small>
                  {{ displayCurrency(totalTaxes) }}
                </strong>
                <span v-if="burden" class="text-[13px] text-ink-2">
                  <b class="font-semibold text-ink">{{ burden.percent }}</b> {{ burden.of }}
                </span>
              </div>

              <div class="mt-5 grid gap-2.5 border-t border-line-2 pt-4">
                <div class="flex items-baseline justify-between">
                  <span class="micro">Aufteilung</span>
                  <span class="micro">CHF</span>
                </div>
                <div
                  v-for="row in breakdown"
                  :key="row.label"
                  class="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)_4.5rem] items-center gap-3 text-[13px] text-ink-2"
                >
                  <span class="truncate">{{ row.label }}</span>
                  <span class="relative h-2 rounded-sm bg-line-2">
                    <span
                      class="absolute inset-y-0 left-0 rounded-sm bg-data transition-[width] duration-300"
                      :style="{ width: `${row.share * 100}%` }"
                    />
                  </span>
                  <b class="text-right font-semibold text-ink [font-variant-numeric:tabular-nums]">
                    {{ displayCurrency(row.amount) }}
                  </b>
                </div>
                <div
                  v-if="taxes.taxesCredit > 0"
                  class="flex justify-between text-[13px] text-ink-2"
                >
                  <span>Steuergutschrift</span>
                  <b class="font-semibold text-ink [font-variant-numeric:tabular-nums]">
                    −{{ displayCurrency(taxes.taxesCredit) }}
                  </b>
                </div>
              </div>

              <div
                v-if="taxes.input.calculationType !== 'capital'"
                class="mt-4 grid grid-cols-2 gap-3 border-t border-line-2 pt-4"
              >
                <div>
                  <div
                    class="font-serif text-[22px] font-medium tracking-tight [font-variant-numeric:lining-nums_tabular-nums]"
                  >
                    {{ displayCurrency(incomeTaxes) }}
                  </div>
                  <div class="text-xs text-ink-2">Einkommenssteuer</div>
                </div>
                <div>
                  <div
                    class="font-serif text-[22px] font-medium tracking-tight [font-variant-numeric:lining-nums_tabular-nums]"
                  >
                    {{ displayCurrency(fortuneTaxes) }}
                  </div>
                  <div class="text-xs text-ink-2">Vermögenssteuer</div>
                </div>
              </div>

              <div class="mt-5 flex flex-wrap gap-2">
                <a
                  href="#details"
                  class="inline-flex h-9 items-center rounded-[10px] border border-line bg-surface px-3 text-[13px] font-semibold hover:border-ink-3"
                >
                  Details
                </a>
                <a
                  v-if="taxes.progression"
                  href="#progression"
                  class="inline-flex h-9 items-center rounded-[10px] border border-line bg-surface px-3 text-[13px] font-semibold hover:border-ink-3"
                >
                  Progression
                </a>
                <a
                  href="#api"
                  class="inline-flex h-9 items-center rounded-[10px] border border-line bg-surface px-3 text-[13px] font-semibold hover:border-ink-3"
                >
                  Als API-Aufruf
                </a>
              </div>
            </template>

            <div v-else-if="errorMessage" class="text-sm">
              <div class="micro">Fehler</div>
              <p
                class="mt-2 rounded-xl border border-alert-ink bg-alert-bg px-4 py-3 text-alert-ink"
              >
                {{ errorMessage }}
              </p>
            </div>

            <div v-else>
              <div class="micro">Resultat</div>
              <p class="mt-2 font-serif text-2xl font-medium tracking-tight">
                {{ pending ? 'Wird berechnet …' : 'Noch keine Berechnung' }}
              </p>
              <p class="mt-2 text-sm text-ink-2">
                Gemeinde wählen, Einkommen und Vermögen eingeben und «Steuern berechnen».
              </p>
              <div class="mt-5 grid gap-3" aria-hidden="true">
                <span v-for="n in 5" :key="n" class="block h-2.5 rounded bg-line-2" />
              </div>
            </div>
          </div>
          <p class="mx-1 mt-3 text-xs leading-snug text-ink-3">
            Ohne Gewähr. Tarife und Steuerfüsse der ESTV; Unterschiede zum Rechner der ESTV sind im
            README beschrieben.
          </p>
        </aside>
      </section>

      <!-- Details -->
      <section v-if="taxes" id="details" class="mt-16 scroll-mt-6">
        <h2 class="font-serif text-[27px] font-medium tracking-tight">Details der Berechnung</h2>
        <p class="mt-1 text-sm text-ink-2">
          Vom Bruttolohn zum steuerbaren Einkommen und Vermögen, Kanton und Bund getrennt.
        </p>
        <div class="mt-6 grid items-start gap-5 md:grid-cols-2">
          <div v-if="detailsGrossNet.length > 0" class="card overflow-x-auto p-5 md:col-span-2">
            <table class="w-full min-w-[22rem] text-sm [font-variant-numeric:tabular-nums]">
              <thead>
                <tr>
                  <th class="pb-2 text-left font-normal"><span class="micro">Lohn</span></th>
                  <th class="w-32 pb-2 text-right font-normal">
                    <span class="micro">{{ showResultSecondPerson ? 'Person 1' : 'CHF' }}</span>
                  </th>
                  <th v-if="showResultSecondPerson" class="w-32 pb-2 text-right font-normal">
                    <span class="micro">Person 2</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(item, index) in detailsGrossNet"
                  :key="index"
                  class="border-t border-line-2 text-ink-2 last:border-line last:font-semibold last:text-ink"
                >
                  <td class="py-2 pr-3">{{ item.label }}</td>
                  <td class="py-2 text-right text-ink">{{ displayCurrency(item.p1) }}</td>
                  <td v-if="showResultSecondPerson" class="py-2 text-right text-ink">
                    {{ displayCurrency(item.p2 ?? 0) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="card overflow-x-auto p-5">
            <table class="w-full min-w-[20rem] text-sm [font-variant-numeric:tabular-nums]">
              <thead>
                <tr>
                  <th class="pb-2 text-left font-normal"><span class="micro">Einkommen</span></th>
                  <th class="w-24 pb-2 text-right font-normal">
                    <span class="micro">Kanton</span>
                  </th>
                  <th class="w-24 pb-2 text-right font-normal"><span class="micro">Bund</span></th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(item, index) in detailsDeductionsIncome"
                  :key="index"
                  class="border-t border-line-2 text-ink-2 last:border-line last:font-semibold last:text-ink"
                >
                  <td class="py-2 pr-3">{{ item.label }}</td>
                  <td class="py-2 text-right text-ink">{{ displayCurrency(item.canton) }}</td>
                  <td class="py-2 text-right text-ink">{{ displayCurrency(item.bund) }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="card overflow-x-auto p-5">
            <table class="w-full min-w-[16rem] text-sm [font-variant-numeric:tabular-nums]">
              <thead>
                <tr>
                  <th class="pb-2 text-left font-normal"><span class="micro">Vermögen</span></th>
                  <th class="w-24 pb-2 text-right font-normal">
                    <span class="micro">Kanton</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(item, index) in detailsDeductionsFortune"
                  :key="index"
                  class="border-t border-line-2 text-ink-2 last:border-line last:font-semibold last:text-ink"
                >
                  <td class="py-2 pr-3">{{ item.label }}</td>
                  <td class="py-2 text-right text-ink">{{ displayCurrency(item.canton) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- Progression -->
      <section v-if="taxes?.progression" id="progression" class="mt-16 scroll-mt-6">
        <h2 class="font-serif text-[27px] font-medium tracking-tight">Steuerprogression</h2>
        <p class="mt-1 text-sm text-ink-2">
          Effektive Grenzsteuersätze inklusive Kantons-, Gemeinde- und Kirchensteuer-Multiplikator.
          Die Füllung zeigt, wie weit das steuerbare Einkommen in die Stufen reicht.
        </p>
        <div class="card mt-6 grid grid-cols-1 gap-10 p-5 sm:p-7 xl:grid-cols-2">
          <ExampleProgressionChart
            v-if="taxes.progression.overall"
            class="xl:col-span-2"
            title="Gesamt (Kanton + Gemeinde + Kirche + Bund)"
            :progression="taxes.progression.overall"
          />
          <ExampleProgressionChart
            v-if="taxes.progression.cantonIncome"
            title="Einkommenssteuer Kanton + Gemeinde + Kirche"
            :progression="taxes.progression.cantonIncome"
          />
          <ExampleProgressionChart
            v-if="taxes.progression.bund"
            title="Direkte Bundessteuer"
            :progression="taxes.progression.bund"
          />
          <ExampleProgressionChart
            v-if="taxes.progression.cantonFortune"
            class="xl:col-span-2"
            title="Vermögenssteuer Kanton + Gemeinde + Kirche"
            :progression="taxes.progression.cantonFortune"
          />
        </div>
      </section>

      <!-- API -->
      <section id="api" class="mt-16 scroll-mt-6">
        <div class="micro">JSON-API</div>
        <h2 class="mt-2 font-serif text-[27px] font-medium tracking-tight">Die API verwenden</h2>
        <p class="mt-1 max-w-2xl text-sm leading-relaxed text-ink-2">
          Dieselbe Berechnung als HTTP-Aufruf, mit den Angaben aus dem Formular.
          <code class="font-mono text-[12.5px]">locationId</code> und
          <code class="font-mono text-[12.5px]">cantonId</code> liefert
          <code class="font-mono text-[12.5px]">GET /api/locations?year={{ curlYear }}</code
          >; mit <code class="font-mono text-[12.5px]">"includeProgression": true</code> enthält die
          Antwort auch die Stufen für das Diagramm. Alle Felder beschreibt das
          <a :href="`${repoUrl}#-http-api`" class="link text-ink">README</a>.
        </p>

        <div class="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <div class="card overflow-hidden">
            <div class="flex items-center justify-between gap-3 border-b border-line-2 px-4 py-2.5">
              <span class="micro">POST /api/taxes · curl</span>
              <button
                type="button"
                class="inline-flex h-8 items-center rounded-lg border border-line bg-surface px-2.5 text-xs font-semibold hover:border-ink-3"
                @click="copyCurl"
              >
                {{ copied ? 'Kopiert ✓' : 'Kopieren' }}
              </button>
            </div>
            <pre
              class="overflow-x-auto bg-sunken px-4 py-4 font-mono text-[12.5px] leading-relaxed text-ink"
            ><code>{{ curlCommand }}</code></pre>
          </div>

          <div v-if="taxes" class="card overflow-hidden">
            <div class="border-b border-line-2 px-4 py-2.5">
              <span class="micro">Antwort (Auszug)</span>
            </div>
            <pre
              class="overflow-x-auto bg-sunken px-4 py-4 font-mono text-[12.5px] leading-relaxed text-ink"
            ><code>{{ responseExcerpt }}</code></pre>
          </div>
        </div>
      </section>
    </main>

    <footer class="border-t border-line">
      <div
        class="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-[13px] text-ink-3 sm:flex-row sm:justify-between sm:px-8"
      >
        <span>
          Swiss Tax Calculator · MIT-Lizenz ·
          <a :href="repoUrl" class="link">github.com/devbrains-com/swisstaxcalculator</a>
        </span>
        <span>
          Referenz-Implementierung:
          <a :href="mapUrl" class="link">Steuerkarte Schweiz</a>
        </span>
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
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
import { displayCurrency } from '../utils/formatUtils';
import ExampleDeductions from '../components/example/Deductions.vue';
import ExampleProgressionChart from '../components/example/ProgressionChart.vue';
import {
  exampleAutocomplete,
  exampleButtonSelect,
  exampleFormClasses
} from '../lib/example/formkit';
import { themeStorageKey } from '../lib/example/theme';

definePageMeta({ layout: 'example' });

useHead({
  title: 'Steuerrechner Schweiz – Swiss Tax Calculator',
  meta: [
    {
      name: 'description',
      content:
        'Open-Source-Steuerrechner für alle Schweizer Gemeinden: Einkommens-, Vermögens- und Kapitalsteuer mit JSON-API.'
    }
  ]
});

const mapUrl = 'https://taxes.miguvida.com';
const repoUrl = 'https://github.com/devbrains-com/swisstaxcalculator';
const defaultApiOrigin = 'https://swisstaxcalculator.vercel.app';

const latestYear = Math.max(...taxInputData.years);
const yearRange = `${Math.min(...taxInputData.years)}–${latestYear}`;

const defaultInput: Partial<TaxInput> = {
  calculationType: 'incomeAndWealth',
  children: 0,
  fortune: 50000,
  locationId: 261,
  relationship: 's',
  year: latestYear,
  persons: [
    {
      age: 35,
      confession: 'other',
      income: 100000,
      incomeType: 'gross',
      pkDeduction: 5000
    }
  ]
};

// Theme: light / dark, the system setting until the switch is used (see nuxt.config.ts)
const isDark = ref(false);
onMounted(() => {
  const theme = document.documentElement.dataset.theme;
  isDark.value = theme
    ? theme === 'dark'
    : window.matchMedia('(prefers-color-scheme: dark)').matches;
});
const toggleTheme = () => {
  isDark.value = !isDark.value;
  const theme = isDark.value ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(themeStorageKey, theme);
  } catch {
    // storage blocked: the theme applies to this visit only
  }
};

const getOptionsDe = (list: readonly ValueLabelItem<string>[]) => {
  return list.map((item) => ({ value: item.value, label: item.label.de }));
};

const calculationTypeOptions = [
  { value: 'incomeAndWealth', label: 'Einkommen & Vermögen' },
  { value: 'capital', label: 'Kapitalauszahlung' }
];
const calculationTypeLabel = (type: TaxInput['calculationType']) =>
  type === 'capital' ? 'Kapitalsteuer' : 'Steuern';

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

const formNode = ref<FormKitNode>();
const taxes = ref<TaxResult>();
const lastInput = ref<Partial<TaxInput>>();
const pending = ref(false);
const errorMessage = ref<string>();

// The result no longer matches the form (inputs changed after the calculation)
const stale = ref(false);
let submittedValue = '';
const onFormInput = (value: unknown) => {
  if (taxes.value) stale.value = JSON.stringify(value) !== submittedValue;
};

// First calculation with the example input, as soon as the municipalities are loaded
const stopAutoSubmit = watch([() => taxLocationsResult.data.value, formNode], ([list, node]) => {
  if (list && node) {
    stopAutoSubmit();
    nextTick(() => node.submit());
  }
});

const resultLocation = computed(() =>
  taxLocationsResult.data.value?.find((x) => x.BfsID === taxes.value?.input.locationId)
);

const showResultSecondPerson = computed(() => (taxes.value?.input.persons.length ?? 0) > 1);

const totalTaxes = computed(() =>
  taxes.value ? (taxes.value.taxesTotalNet ?? taxes.value.taxesTotal) : 0
);
const incomeTaxes = computed(() =>
  taxes.value
    ? taxes.value.taxesIncomeCity +
      taxes.value.taxesIncomeCanton +
      taxes.value.taxesIncomeChurch +
      taxes.value.taxesIncomeBund
    : 0
);
const fortuneTaxes = computed(() =>
  taxes.value
    ? taxes.value.taxesFortuneCity + taxes.value.taxesFortuneCanton + taxes.value.taxesFortuneChurch
    : 0
);

// Tax burden: share of the gross salaries, or of the pension capital
const burden = computed(() => {
  if (!taxes.value || totalTaxes.value <= 0) return undefined;
  const format = (share: number) => `${(Math.round(share * 1000) / 10).toLocaleString('de-CH')} %`;
  if (taxes.value.input.calculationType === 'capital') {
    return taxes.value.input.fortune > 0
      ? { percent: format(totalTaxes.value / taxes.value.input.fortune), of: 'der Kapitalleistung' }
      : undefined;
  }
  const gross = (taxes.value.details.grossNetDetails ?? []).reduce(
    (sum, item) => sum + item.grossIncome,
    0
  );
  return gross > 0
    ? { percent: format(totalTaxes.value / gross), of: 'des Bruttolohns' }
    : undefined;
});

const breakdown = computed(() => {
  const result = taxes.value;
  if (!result) return [];
  const rows = [
    { label: 'Bund', amount: result.taxesIncomeBund },
    { label: 'Kanton', amount: result.taxesIncomeCanton + result.taxesFortuneCanton },
    { label: 'Gemeinde', amount: result.taxesIncomeCity + result.taxesFortuneCity },
    { label: 'Kirche', amount: result.taxesIncomeChurch + result.taxesFortuneChurch },
    { label: 'Personalsteuer', amount: result.taxesPersonnel }
  ].filter((row) => row.label !== 'Personalsteuer' || row.amount > 0);
  const max = Math.max(1, ...rows.map((row) => row.amount));
  return rows.map((row) => ({ ...row, share: Math.max(0, row.amount) / max }));
});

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
  details.push({ label: 'AHV-, IV-, EO-Beiträge', p1: grossP1.ahvIvEo, p2: grossP2?.ahvIvEo });
  details.push({ label: 'ALV-Beiträge', p1: grossP1.alv, p2: grossP2?.alv });
  details.push({ label: 'NBU-Beiträge', p1: grossP1.nbu, p2: grossP2?.nbu });
  details.push({ label: 'Pensionskassenbeiträge', p1: grossP1.pk, p2: grossP2?.pk });
  details.push({ label: 'Nettoeinkommen', p1: grossP1.netIncome, p2: grossP2?.netIncome });

  return details;
});

type DeductionItem = { label: string; canton: number; bund: number };
const deductionLabel = (name: string, target?: string) =>
  name + (showResultSecondPerson.value && target ? ` ${target}` : '');

const detailsDeductionsIncome = computed(() => {
  if (!taxes.value) return [];

  const details: DeductionItem[] = [];
  const result = taxes.value.details;

  details.push({
    label: 'Nettoeinkommen Haupterwerb',
    canton: result.netIncomeCanton,
    bund: result.netIncomeBund
  });

  if (result.rentalValueCanton !== undefined) {
    details.push({
      label: 'Eigenmietwert',
      canton: result.rentalValueCanton,
      bund: result.rentalValueBund ?? 0
    });
  }

  result.deductionsIncome.forEach((deduction) => {
    details.push({
      label: deductionLabel(deduction.name, deduction.target),
      canton: deduction.amountCanton,
      bund: deduction.amountBund
    });
  });

  details.push({
    label: 'Steuerbares Einkommen',
    canton: result.taxableIncomeCanton,
    bund: result.taxableIncomeBund
  });

  return details;
});

const detailsDeductionsFortune = computed(() => {
  if (!taxes.value) return [];

  const details: DeductionItem[] = [];
  const result = taxes.value.details;

  details.push({
    label: 'Reinvermögen',
    canton: result.netFortuneCanton ?? taxes.value.input.fortune,
    bund: 0
  });

  result.deductionsFortune.forEach((deduction) => {
    details.push({
      label: deductionLabel(deduction.name, deduction.target),
      canton: deduction.amountCanton,
      bund: deduction.amountBund
    });
  });

  details.push({
    label: 'Steuerbares Vermögen',
    canton: result.taxableFortuneCanton,
    bund: 0
  });

  return details;
});

// API example: the input of the last calculation (before it: the example input)
const apiOrigin = ref(defaultApiOrigin);
onMounted(() => {
  if (!['localhost', '127.0.0.1'].includes(window.location.hostname)) {
    apiOrigin.value = window.location.origin;
  }
});

// Drops empty values (undefined, '', empty objects) so the example stays short
const compact = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(compact);
  if (value && typeof value === 'object') {
    const entries = Object.entries(value)
      .map(([key, item]) => [key, compact(item)] as const)
      .filter(([, item]) => item !== undefined);
    return entries.length > 0 ? Object.fromEntries(entries) : undefined;
  }
  return value === '' || value === null ? undefined : value;
};

const apiBody = computed(() => {
  const input = lastInput.value ?? { ...defaultInput, cantonId: 26 };
  const { includeProgression: _includeProgression, ...body } = input;
  return compact(body) as Partial<TaxInput>;
});
const curlYear = computed(() => apiBody.value.year ?? latestYear);

const curlCommand = computed(() => {
  const json = JSON.stringify(apiBody.value, null, 2)
    .replace(/'/g, `'\\''`)
    .split('\n')
    .join('\n  ');
  return [
    `curl -X POST ${apiOrigin.value}/api/taxes \\`,
    `  -H 'Content-Type: application/json' \\`,
    `  -d '${json}'`
  ].join('\n');
});

const responseExcerpt = computed(() => {
  const result = taxes.value;
  if (!result) return '';
  const excerpt = {
    taxesIncomeBund: result.taxesIncomeBund,
    taxesIncomeCanton: result.taxesIncomeCanton,
    taxesIncomeCity: result.taxesIncomeCity,
    taxesIncomeChurch: result.taxesIncomeChurch,
    taxesFortuneCanton: result.taxesFortuneCanton,
    taxesFortuneCity: result.taxesFortuneCity,
    taxesFortuneChurch: result.taxesFortuneChurch,
    taxesPersonnel: result.taxesPersonnel,
    taxesTotal: result.taxesTotal,
    taxesCredit: result.taxesCredit,
    taxesTotalNet: result.taxesTotalNet
  };
  return JSON.stringify(excerpt, null, 2).replace(/\n}$/, ',\n  "details": { … }\n}');
});

const copied = ref(false);
const copyCurl = async () => {
  try {
    await navigator.clipboard.writeText(curlCommand.value);
    copied.value = true;
    setTimeout(() => (copied.value = false), 1600);
  } catch {
    // clipboard not available (e.g. http): the command can still be selected
  }
};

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
    // cantonId according to the locationId
    cantonId: taxLocationsResult.data.value?.find((x) => x.BfsID === selectedLocationId)?.CantonID,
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
    includeProgression: true
  };

  pending.value = true;
  try {
    const result = await $fetch(`/api/taxes/`, {
      method: 'post',
      body: taxInput
    });

    taxes.value = result as TaxResult;
    lastInput.value = taxInput;
    errorMessage.value = undefined;
    submittedValue = JSON.stringify(value);
    stale.value = false;
  } catch (error: any) {
    // Show error to the user
    const message = error?.data?.statusMessage ?? error?.message;
    node?.setErrors(['Es ist ein Fehler aufgetreten.', message].filter(Boolean));
    errorMessage.value = message ?? 'Es ist ein unerwarteter Fehler aufgetreten.';
    taxes.value = undefined;
  } finally {
    pending.value = false;
  }
};
</script>
