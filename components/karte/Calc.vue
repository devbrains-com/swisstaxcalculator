<template>
  <section id="berechnung" class="calc" aria-labelledby="sk-calc-title">
    <div class="calc-head">
      <div>
        <span class="micro"
          >Berechnung<template v-if="store.year.value">
            · Steuerjahr {{ store.year.value }}</template
          >
          <KarteInfo label="Erklärung: So rechnen wir" title="So rechnen wir">
            <p>
              Vom Bruttolohn gehen zuerst Sozialabgaben und Pensionskasse ab, dann die Abzüge von
              Bund und Kanton. Auf das steuerbare Einkommen kommen die Tarife{{
                store.year.value ? ` ${store.year.value}` : ''
              }}.
            </p>
            <p>Was du unter «Mehr Angaben» änderst, gilt sofort für Karte und Tabelle.</p>
          </KarteInfo>
        </span>
        <h2 id="sk-calc-title" tabindex="-1">
          So rechnen wir<template v-if="reference">
            <em> für {{ reference }}</em></template
          >
        </h2>
      </div>
      <div class="calc-key" role="group" aria-label="Woher die Werte kommen">
        <span class="src in">eingegeben</span>
        <span class="src est">Annahme</span>
        <span class="src law">Gesetz</span>
        <KarteInfo label="Erklärung: Herkunft der Werte" title="Woher die Werte kommen">
          <dl>
            <dt><span class="src in">eingegeben</span></dt>
            <dd>Von dir.</dd>
            <dt><span class="src est">Annahme</span></dt>
            <dd>Von uns, bis du sie ersetzt: Schätzungen, Standardwerte und Pauschalen.</dd>
            <dt><span class="src law">Gesetz</span></dt>
            <dd>Fester Satz, Tarif oder Abzug. Nichts zu ändern.</dd>
          </dl>
          <p style="margin-top: 8px">Ein Stift heisst: Klick, um den Wert zu ändern.</p>
        </KarteInfo>
      </div>
    </div>
    <div class="calc-grid">
      <!-- small screens: the inputs open as a sheet -->
      <button
        class="pf-open"
        type="button"
        aria-haspopup="dialog"
        :aria-expanded="store.profileOpen.value"
        @click="store.profileOpen.value = true"
      >
        <span
          ><b>Mehr Angaben</b
          ><span>{{
            store.adjusted.value ? adjustedText : 'Alter, Säule 3a, Pensionskasse …'
          }}</span></span
        >
        <i>{{ store.adjusted.value ? 'Ändern' : 'Ergänzen' }}</i>
      </button>
      <KarteMove to="#sk-overlays" :active="store.isMobile.value">
        <KarteBottomSheet
          id="angaben-mehr"
          tag="aside"
          class="pf-wrap"
          :class="{ isheet: store.isMobile.value }"
          :open="store.profileOpen.value"
          :sheet="store.isMobile.value"
          label="Mehr Angaben"
          close-label="Mehr Angaben schliessen"
          :initial-focus="initialFocus"
          :aria-labelledby="store.isMobile.value ? undefined : 'sk-more-title'"
          @close="store.profileOpen.value = false"
        >
          <template #title>
            <h2>Mehr Angaben</h2>
            <KarteMoreInfo />
          </template>
          <KarteProfile :sheet="store.isMobile.value" />
          <template v-if="store.isMobile.value" #foot>
            <div class="done">
              <div class="live" aria-live="polite">
                {{
                  store.homeName.value ? `Steuern in ${store.homeName.value}` : 'Schweizer Median'
                }}
                <b>CHF {{ chf(store.model.value?.reference ?? 0) }}</b>
              </div>
              <button class="btn pri" type="button" @click="store.profileOpen.value = false">
                Fertig
              </button>
            </div>
          </template>
        </KarteBottomSheet>
      </KarteMove>
      <KarteLedger />
    </div>
  </section>
</template>

<script setup lang="ts">
import { chf } from '~/lib/steuerkarte/format';

/**
 * «Berechnung»: how the taxes of the home municipality and the compared municipalities come
 * about, next to the inputs that refine them ("Mehr Angaben").
 */
const store = useTaxMapStore();

/** The municipality of the first column */
const reference = computed(() => {
  const bfs = store.ledgerIds.value[0];
  const locations = store.locations.value;
  const index = bfs === undefined ? undefined : locations?.indexByBfs.get(bfs);
  return index === undefined ? undefined : locations?.display[index];
});
const adjustedText = computed(() =>
  store.adjusted.value === 1 ? '1 Angabe angepasst' : `${store.adjusted.value} Angaben angepasst`
);

// the height reserved for the table on a reload (ledgerBootScript) is for the first load only
onMounted(() => {
  const release = () => document.documentElement.style.removeProperty('--sk-ledger-h');
  watch(
    () =>
      store.mounted.value && (store.ledger.value !== undefined || !store.ledgerIds.value.length),
    (done) => done && release(),
    { immediate: true }
  );
});

// small screens: the open group's first field, else the close button
const initialFocus = (el: HTMLElement) =>
  el.querySelector<HTMLElement>('.grp.open .body input, .bs-close');
</script>
