<template>
  <div class="kmore">
    <div class="mf">
      <label for="hm-wealth"><b>Vermögen</b></label>
      <small>zusammen, nach Abzug der Schulden</small>
      <KarteAmount
        id="hm-wealth"
        class="sm"
        :model-value="inputs.wealth || undefined"
        :max="MAX_COUPLE_WEALTH"
        placeholder="0"
        @update:model-value="store.patch({ wealth: $event ?? 0 })"
      />
    </div>
    <div class="mf wide">
      <b id="hm-conf">Konfession</b>
      <small>beider Personen, für die Kirchensteuer</small>
      <div class="seg sm" role="group" aria-labelledby="hm-conf">
        <button
          v-for="option in marriageConfessions"
          :key="option.value"
          type="button"
          :title="option.text"
          :aria-pressed="inputs.confession === option.value"
          @click="store.patch({ confession: option.value })"
        >
          {{ option.label }}
        </button>
      </div>
    </div>
    <p class="kmore-foot">
      <template v-if="store.adjusted.value">
        <b>{{ adjustedText }}</b>
        <button type="button" @click="store.resetMore()">zurücksetzen</button>
      </template>
      <span v-else>Im Browser gespeichert</span>
      <KarteInfo label="Erklärung: Speicherung" title="Deine Angaben">
        <p>
          Deine Angaben bleiben in diesem Browser gespeichert (localStorage), damit sie nach dem
          Neuladen noch da sind. Sie verlassen dein Gerät nur für die Berechnung, ohne Bezug zu dir.
        </p>
        <p><NuxtLink to="/datenschutz#browser">Datenschutz</NuxtLink></p>
      </KarteInfo>
      <button type="button" class="pf-clear" @click="clear">
        {{ confirming ? 'Wirklich löschen?' : 'Angaben löschen' }}
      </button>
    </p>
  </div>
</template>

<script setup lang="ts">
import { marriageConfessions, MAX_COUPLE_WEALTH } from '~/lib/steuerkarte/marriage';

/** "Mehr Angaben" of the marriage map: the wealth of the couple and its confession */
const store = useMarriageMapStore();
const inputs = computed(() => store.inputs.value);
const adjustedText = computed(() =>
  store.adjusted.value === 1 ? '1 Angabe angepasst' : `${store.adjusted.value} Angaben angepasst`
);

/* "Angaben löschen": asks once, then everything is gone (also from the browser) */
const confirming = ref(false);
let confirmTimer: ReturnType<typeof setTimeout> | undefined;
const clear = () => {
  clearTimeout(confirmTimer);
  if (!confirming.value) {
    confirming.value = true;
    confirmTimer = setTimeout(() => (confirming.value = false), 4000);
    return;
  }
  confirming.value = false;
  store.clearAll();
};
onBeforeUnmount(() => clearTimeout(confirmTimer));
</script>
