<template>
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
          <!-- what the inputs change, live: the page says what its number is -->
          <div class="live" aria-live="polite">
            <slot name="live">
              {{ store.homeName.value ? `Steuern in ${store.homeName.value}` : 'Schweizer Median' }}
              <b>CHF {{ chf(store.model.value?.reference ?? 0) }}</b>
            </slot>
          </div>
          <button class="btn pri" type="button" @click="store.profileOpen.value = false">
            Fertig
          </button>
        </div>
      </template>
    </KarteBottomSheet>
  </KarteMove>
</template>

<script setup lang="ts">
import { chf } from '~/lib/steuerkarte/format';

/**
 * «Mehr Angaben», the inputs that refine the household: a column next to the calculation on wide
 * screens, a sheet behind a button on small ones. On the income map and on the year comparison
 * (the same household).
 */
const store = useTaxMapStore();

const adjustedText = computed(() =>
  store.adjusted.value === 1 ? '1 Angabe angepasst' : `${store.adjusted.value} Angaben angepasst`
);

// small screens: the open group's first field, else the close button
const initialFocus = (el: HTMLElement) =>
  el.querySelector<HTMLElement>('.grp.open .body input, .bs-close');
</script>
