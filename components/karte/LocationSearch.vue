<template>
  <div class="search">
    <div class="searchbox">
      <KarteIcon name="search" style="width: 22px; height: 22px" />
      <div class="fld">
        <span class="lbl">
          <label for="sk-home">{{ label ?? 'Wo wohnst du?' }}</label>
          <!-- an explanation next to the label (the capital map: which residence counts) -->
          <slot name="info" />
        </span>
        <input
          id="sk-home"
          ref="input"
          v-model="text"
          type="text"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          enterkeyhint="search"
          placeholder="Gemeinde oder PLZ"
          role="combobox"
          aria-autocomplete="list"
          aria-controls="sk-home-list"
          :aria-expanded="open"
          :aria-activedescendant="open && suggestions.length ? `sk-home-opt-${active}` : undefined"
          @focus="onFocus"
          @input="onInput"
          @keydown="onKeydown"
          @blur="onBlur"
        />
      </div>
      <button
        class="locbtn"
        type="button"
        title="Standort verwenden"
        :aria-busy="locating"
        :disabled="locating"
        @click="locate"
      >
        <KarteIcon name="locate" />
        <span>Standort verwenden</span>
      </button>
    </div>
    <ul v-show="open" id="sk-home-list" class="ac" role="listbox" aria-label="Gemeinden">
      <li
        v-for="(s, i) in suggestions"
        :id="`sk-home-opt-${i}`"
        :key="`${s.bfs}-${s.plz ?? ''}`"
        role="option"
        :aria-selected="i === active"
        :class="{ act: i === active }"
        @pointerdown.prevent="pick(s.bfs)"
        @pointermove="active = i"
      >
        <span v-if="s.match">
          {{ s.name.slice(0, s.match[0]) }}<b>{{ s.name.slice(s.match[0], s.match[1]) }}</b
          >{{ s.name.slice(s.match[1]) }}
        </span>
        <span v-else>{{ s.name }}</span>
        <span v-if="s.plz" class="via num"
          >{{ s.plz }}{{ s.locality && s.locality !== s.name ? ` ${s.locality}` : '' }}</span
        >
        <span class="kt">{{ s.canton }}</span>
      </li>
      <li v-if="!suggestions.length" class="ac-empty" role="presentation">
        {{ emptyText }}
      </li>
      <li v-else class="ac-hint micro" role="presentation">
        ↑↓ wählen · ↵ übernehmen · Name oder PLZ
      </li>
    </ul>
    <p class="sr-only" role="status" aria-live="polite">{{ status }}</p>
  </div>
</template>

<script setup lang="ts">
import { wgs84ToLv95 } from '~/lib/steuerkarte/lv95';
import { searchLocations } from '~/lib/steuerkarte/search';

defineProps<{ label?: string }>();
const emit = defineEmits<{ picked: []; message: [text: string] }>();
const store = useMapStore();

const input = ref<HTMLInputElement>();
const text = ref('');
const editing = ref(false);
const active = ref(0);
const locating = ref(false);
const status = ref('');

const homeLabel = computed(() => store.homeName.value ?? '');
watch(
  homeLabel,
  (label) => {
    if (!editing.value) text.value = label;
  },
  { immediate: true }
);

const suggestions = computed(() => {
  const locations = store.locations.value;
  if (!editing.value || !locations) return [];
  return searchLocations(text.value, locations, store.plz.value);
});
const open = computed(() => editing.value && text.value.trim().length > 0);
const emptyText = computed(() => {
  if (!store.locations.value) return 'Gemeinden werden geladen …';
  if (/^\d/.test(text.value.trim()) && !store.plz.value) return 'Postleitzahlen werden geladen …';
  return 'Keine Gemeinde gefunden. Versuch es mit der Postleitzahl.';
});
watch(suggestions, () => (active.value = 0));

const onFocus = () => {
  store.loadPlz();
  input.value?.select();
};
const onInput = () => {
  editing.value = true;
};
const close = () => {
  editing.value = false;
  text.value = homeLabel.value;
};
const onBlur = () => close();

const pick = (bfs: number) => {
  store.setHome(bfs);
  editing.value = false;
  text.value = homeLabel.value;
  input.value?.blur();
  status.value = `${homeLabel.value} ist jetzt dein Wohnort.`;
  emit('picked');
};

const onKeydown = (event: KeyboardEvent) => {
  if (!open.value) return;
  const count = suggestions.value.length;
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (count) active.value = (active.value + (event.key === 'ArrowDown' ? 1 : count - 1)) % count;
  } else if (event.key === 'Enter') {
    event.preventDefault();
    const suggestion = suggestions.value[active.value];
    if (suggestion) pick(suggestion.bfs);
  } else if (event.key === 'Escape') {
    event.preventDefault();
    close();
  }
};

/** The position is only used in the browser to find the municipality, it is never sent */
const locate = () => {
  const fail = (message: string) => {
    locating.value = false;
    status.value = message;
    emit('message', message);
  };
  if (!navigator.geolocation) return fail('Dein Browser gibt keinen Standort frei.');
  const municipalityAt = store.municipalityAt.value;
  if (!municipalityAt) return fail('Die Karte ist noch nicht geladen. Versuch es gleich nochmals.');
  locating.value = true;
  navigator.geolocation.getCurrentPosition(
    (position) => {
      locating.value = false;
      const [east, north] = wgs84ToLv95(position.coords.latitude, position.coords.longitude);
      const bfs = municipalityAt(east, north);
      if (bfs === null || !store.locations.value?.indexByBfs.has(bfs)) {
        return fail(
          'Dein Standort liegt in keiner Schweizer Gemeinde. Such deinen Wohnort bitte von Hand.'
        );
      }
      pick(bfs);
    },
    () => fail('Der Standort ist nicht verfügbar. Such deinen Wohnort bitte von Hand.'),
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }
  );
};

watch(store.focusSearchRequest, async () => {
  await nextTick();
  // wait for the sheet to slide in on small screens
  setTimeout(() => input.value?.focus(), store.isMobile.value ? 250 : 0);
});
</script>
