<template>
  <div class="kmore">
    <div class="mf">
      <b id="km-age">Alter beim Bezug</b>
      <small>zählt nur im Tessin und im Wallis</small>
      <div class="stepper sm" role="group" aria-labelledby="km-age">
        <button
          type="button"
          aria-label="Ein Jahr jünger"
          :disabled="inputs.age <= MIN_AGE"
          @click="store.patch({ age: inputs.age - 1 })"
        >
          <KarteIcon name="minus" />
        </button>
        <output aria-live="polite">{{ inputs.age }}</output>
        <button
          type="button"
          aria-label="Ein Jahr älter"
          :disabled="inputs.age >= MAX_AGE"
          @click="store.patch({ age: inputs.age + 1 })"
        >
          <KarteIcon name="plus" />
        </button>
      </div>
    </div>
    <div class="mf">
      <b id="km-sex">Geschlecht</b>
      <small>zählt nur im Tessin und im Wallis</small>
      <div class="seg sm" role="group" aria-labelledby="km-sex">
        <button
          v-for="option in sexes"
          :key="option.value"
          type="button"
          :aria-pressed="inputs.sex === option.value"
          @click="store.patch({ sex: option.value })"
        >
          {{ option.label }}
        </button>
      </div>
    </div>
    <div class="mf wide">
      <b id="km-conf">Konfession</b>
      <small>für die Kirchensteuer</small>
      <div class="seg sm" role="group" aria-labelledby="km-conf">
        <button
          v-for="option in confessionOptions"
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
    <div class="mf">
      <b id="km-kids">Kinder im Haushalt</b>
      <small>Familientarif in den meisten Kantonen</small>
      <div class="stepper sm" role="group" aria-labelledby="km-kids">
        <button
          type="button"
          aria-label="Ein Kind weniger"
          :disabled="children <= 0"
          @click="store.setChildren(children - 1)"
        >
          <KarteIcon name="minus" />
        </button>
        <output aria-live="polite">{{ children }}</output>
        <button
          type="button"
          aria-label="Ein Kind mehr"
          :disabled="children >= MAX_CAPITAL_CHILDREN"
          @click="store.setChildren(children + 1)"
        >
          <KarteIcon name="plus" />
        </button>
      </div>
    </div>

    <!-- couples: the confession of the spouse, and who receives the capital -->
    <template v-if="married">
      <div class="mf wide">
        <b id="km-pconf">Konfession Ehepartner/in</b>
        <small>für die Kirchensteuer</small>
        <div class="seg sm" role="group" aria-labelledby="km-pconf">
          <button
            v-for="option in confessionOptions"
            :key="option.value"
            type="button"
            :title="option.text"
            :aria-pressed="inputs.partnerConfession === option.value"
            @click="store.patch({ partnerConfession: option.value })"
          >
            {{ option.label }}
          </button>
        </div>
      </div>
      <div class="mf">
        <b id="km-who">Wer bezieht?</b>
        <small>zählt in Basel-Stadt und Basel-Landschaft</small>
        <div class="seg sm" role="group" aria-labelledby="km-who">
          <button type="button" :aria-pressed="!both" @click="setBoth(false)">eine Person</button>
          <button type="button" :aria-pressed="both" @click="setBoth(true)">beide</button>
        </div>
      </div>
      <template v-if="both">
        <div class="mf">
          <label for="km-pcap"><b>Anteil Ehepartner/in</b></label>
          <small>vom ganzen Kapital</small>
          <KarteAmount
            id="km-pcap"
            class="sm"
            :model-value="partnerCapital"
            :max="inputs.amount ?? 0"
            @update:model-value="store.patch({ partnerCapital: $event ?? 0 })"
          />
        </div>
        <div class="mf">
          <b id="km-page">Alter Ehepartner/in</b>
          <small>zählt nur im Tessin und im Wallis</small>
          <div class="stepper sm" role="group" aria-labelledby="km-page">
            <button
              type="button"
              aria-label="Ein Jahr jünger"
              :disabled="partnerAge <= MIN_AGE"
              @click="store.patch({ partnerAge: partnerAge - 1 })"
            >
              <KarteIcon name="minus" />
            </button>
            <output aria-live="polite">{{ partnerAge }}</output>
            <button
              type="button"
              aria-label="Ein Jahr älter"
              :disabled="partnerAge >= MAX_AGE"
              @click="store.patch({ partnerAge: partnerAge + 1 })"
            >
              <KarteIcon name="plus" />
            </button>
          </div>
        </div>
        <div class="mf">
          <b id="km-psex">Geschlecht Ehepartner/in</b>
          <small>zählt nur im Tessin und im Wallis</small>
          <div class="seg sm" role="group" aria-labelledby="km-psex">
            <button
              v-for="option in sexes"
              :key="option.value"
              type="button"
              :aria-pressed="partnerSex === option.value"
              @click="store.patch({ partnerSex: option.value })"
            >
              {{ option.label }}
            </button>
          </div>
        </div>
      </template>
    </template>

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
import {
  confessionOptions,
  MAX_AGE,
  MAX_CAPITAL_CHILDREN,
  MIN_AGE,
  partnerCapitalOf,
  partnerSexOf
} from '~/lib/steuerkarte/capital';

/**
 * "Mehr Angaben" of the capital map: what changes the tax on a withdrawal besides the capital,
 * the civil status and the staggering. Every row says in one line where it matters.
 */
const store = useCapitalMapStore();
const inputs = computed(() => store.inputs.value);
const children = computed(() => store.children.value);
const married = computed(() => store.relationship.value === 'm');
const sexes = [
  { value: 'm', label: 'Mann' },
  { value: 'f', label: 'Frau' }
] as const;

/* ───── the spouse ───── */
const partnerCapital = computed(() => partnerCapitalOf(inputs.value, store.relationship.value));
/** "beide" is chosen: stays while the share is being typed (an empty field is no capital) */
const bothChosen = ref(partnerCapital.value > 0);
const both = computed(() => bothChosen.value || partnerCapital.value > 0);
watch(partnerCapital, (capital) => {
  if (capital > 0) bothChosen.value = true;
  else if (document.activeElement?.id !== 'km-pcap') bothChosen.value = false;
});
const partnerAge = computed(() => inputs.value.partnerAge ?? inputs.value.age);
const partnerSex = computed(() => partnerSexOf(inputs.value));
/** "beide": each spouse receives half, to be adjusted; "eine Person": everything to one */
const setBoth = (on: boolean) => {
  if (on === both.value) return;
  bothChosen.value = on;
  store.patch({ partnerCapital: on ? Math.round((inputs.value.amount ?? 0) / 2) : 0 });
};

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
