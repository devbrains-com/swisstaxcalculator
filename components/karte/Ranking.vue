<template>
  <div class="ranking sheet-list" :class="{ capital, versus: !!versus }">
    <div class="lhead" :class="{ old: !!previous }">
      <div>
        <h2 id="sk-ranking-title">Rangliste</h2>
        <!-- a previous result says so in the place of the count -->
        <p>
          <template v-if="previous"
            ><b class="prev" :title="previous">{{ previous }}</b></template
          ><template v-else>{{ countText }}</template
          ><button
            v-if="versus && store.ready.value"
            class="lsort"
            type="button"
            :aria-label="`Reihenfolge umkehren: ${orderWord(true)} zuerst`"
            @click="versus.toggleOrder()"
          >
            <span class="lsort-t">{{ orderWord() }} zuerst</span><KarteIcon name="swap" />
          </button>
        </p>
      </div>
      <label class="lsearch">
        <KarteIcon name="search" />
        <span class="sr-only">{{ searchLabel }}</span>
        <input
          v-model="query"
          type="search"
          :placeholder="versus && !store.isMobile.value ? 'Suchen' : searchLabel"
          autocomplete="off"
          spellcheck="false"
        />
      </label>
    </div>
    <div
      v-show="store.view.value === 'g'"
      class="chips"
      role="group"
      aria-label="Nach Kanton filtern"
    >
      <button
        class="chip all"
        type="button"
        :aria-pressed="!store.cantonFilter.value"
        @click="store.focusCanton(null)"
      >
        Alle Kantone
      </button>
      <button
        v-for="[code, name] in cantons"
        :key="code"
        class="chip"
        type="button"
        :title="name"
        :aria-label="name"
        :aria-pressed="store.cantonFilter.value === code"
        @click="store.focusCanton(store.cantonFilter.value === code ? null : code)"
      >
        {{ code }}
      </button>
    </div>
    <div class="rowgrid colhead micro" aria-hidden="true">
      <span>Rang</span>
      <span>{{ store.view.value === 'k' ? 'Kanton' : 'Gemeinde' }}</span>
      <span>{{ capital ? 'CHF' : 'CHF/Jahr' }}</span>
      <span v-if="capital" title="Prozent vom Kapital">%</span>
      <span v-if="!versus">Differenz</span>
      <span>− &nbsp;·&nbsp; +</span>
    </div>
    <div class="listwrap">
      <div
        ref="list"
        class="list"
        role="listbox"
        tabindex="0"
        aria-labelledby="sk-ranking-title"
        :aria-activedescendant="activeId"
        @scroll.passive="onScroll"
        @keydown="onKeydown"
        @pointerleave="store.hovered.value = null"
      >
        <ul v-if="!store.ready.value" class="rows" aria-hidden="true">
          <li v-for="n in 14" :key="n" class="row rowgrid skel">
            <span class="sk-line" style="width: 16px" />
            <span class="sk-line" :style="{ width: `${44 + ((n * 37) % 40)}%` }" />
            <span class="sk-line" />
            <span v-if="capital" class="sk-line" />
            <span v-if="!versus" class="sk-line" />
            <span class="sk-line" />
          </li>
        </ul>
        <p v-else-if="!items.length" class="empty">
          {{
            store.view.value === 'k'
              ? 'Kein Kanton gefunden.'
              : 'Keine Gemeinde gefunden. Prüf die Schreibweise oder wähl «Alle Kantone».'
          }}
        </p>
        <ul
          v-else
          class="rows"
          role="presentation"
          :style="{ height: `${items.length * rowHeight}px` }"
        >
          <li
            v-for="(item, offset) in windowItems"
            :id="`sk-rank-${item.id}`"
            :key="item.id"
            class="row rowgrid"
            :class="{
              home: item === homeItem,
              sel: item.id === store.selected.value,
              active: start + offset === activeIndex
            }"
            role="option"
            :aria-selected="item.id === store.selected.value"
            :aria-posinset="start + offset + 1"
            :aria-setsize="items.length"
            :aria-label="rowLabel(item)"
            :style="{ transform: `translateY(${(start + offset) * rowHeight}px)` }"
            @click="onRowClick(item, start + offset)"
            @pointerenter="onRowEnter($event, item)"
          >
            <span class="rk">{{ item.rank }}</span>
            <span class="nm"
              >{{ item.name
              }}<span v-if="store.view.value === 'g'" class="kt">{{ item.canton }}</span
              ><span v-if="item === homeItem" class="du">Du</span
              ><span v-if="doubtOf(item)" class="qm" :title="doubtOf(item)" aria-hidden="true"
                >?</span
              ></span
            >
            <span v-if="versus" class="df">{{ signed(item.value) }}</span>
            <span v-else class="val" :data-pc="capital ? share(item.value) : undefined">{{
              chf(item.value)
            }}</span>
            <span v-if="capital" class="pc">{{ share(item.value) }}</span>
            <span v-if="!versus" class="df">{{ signed(item.diff) }}</span>
            <span class="bar"
              ><i
                v-if="item.diff !== 0"
                :class="[item.diff < 0 ? 'neg' : 'pos', `c${item.cls}`]"
                :style="{
                  width: `${Math.max(2, (Math.abs(item.diff) / maxAbs) * 50).toFixed(1)}%`
                }"
            /></span>
          </li>
        </ul>
      </div>
      <!-- three fixed columns: who (label over name), numbers (amount over rank), the button -->
      <div
        v-if="homeItem && (pinned || store.isMobile.value)"
        class="pinned"
        :class="pinned ? `at-${pinned}` : 'inview'"
      >
        <span class="p-who">
          <span class="micro">{{
            store.view.value === 'k' ? 'Dein Kanton' : 'Deine Gemeinde'
          }}</span>
          <b>{{ homeItem.name }}</b>
        </span>
        <span class="p-num num">
          <span class="p-val">{{
            versus ? `CHF ${signed(homeItem.value)}` : `CHF ${chf(homeItem.value)}`
          }}</span>
          <span class="p-rank">Rang {{ chf(homeItem.rank) }} von {{ chf(allItems.length) }}</span>
        </span>
        <button
          type="button"
          :aria-label="
            store.view.value === 'k' ? 'Zu deinem Kanton springen' : 'Zu deiner Gemeinde springen'
          "
          :disabled="!pinned"
          @click="jumpHome"
        >
          <span>Springen</span>
          <KarteIcon name="down" />
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { cantonName, cantons } from '~/lib/steuerkarte/cantons';
import { compareAmountText, compareIsAbout, compareWord } from '~/lib/steuerkarte/compare';
import { percent } from '~/lib/steuerkarte/detail';
import { chf, chfAbs, signed } from '~/lib/steuerkarte/format';
import type { MapItem } from '~/lib/steuerkarte/model';
import { normalize } from '~/lib/steuerkarte/search';

/**
 * Ranking of all municipalities (or cantons). Only the rows in view are in the DOM (fixed row
 * height, windowed), so 2110 rows cost the same as 30. The list is a listbox: arrow keys move
 * through the rows, Enter selects.
 */
const store = useMapStore();
/** «Letzte Berechnung · 60/40» while the result on screen is a previous one */
const previous = usePreviousResult();
const list = ref<HTMLElement>();
const query = ref('');
const scrollTop = ref(0);
const viewport = ref(480);
const activeIndex = ref(-1);
const OVERSCAN = 8;

/** The capital map: a tax paid once, with its share of the capital in a column of its own */
const capital = store.kind === 'capital';
const share = (value: number) => {
  const amount = store.result.value?.income ?? 0;
  return amount > 0 ? percent((value / amount) * 100) : '';
};

/**
 * Compare mode: a row is the difference a − b of two scenarios (one signed amount instead of
 * taxes and a difference), and the order can be turned
 */
const versus = store.versus;
/** What the ranking starts with: "Heiratsstrafe" (or what it would start with after a turn) */
const orderWord = (turned = false) => {
  if (!versus) return '';
  const positiveFirst = (versus.order.value === 'desc') !== turned;
  return positiveFirst ? versus.words.positive : versus.words.negative;
};

const rowHeight = computed(() => (store.isMobile.value ? 54 : 40));
const searchLabel = computed(() =>
  store.view.value === 'k' ? 'Kanton suchen' : 'Gemeinde suchen'
);

const allItems = computed(() => store.viewModel.value?.items ?? []);
const homeItem = computed(() => store.viewModel.value?.home);
const maxAbs = computed(() => store.viewModel.value?.maxAbs ?? 1);

const items = computed(() => {
  const q = normalize(query.value.trim());
  const canton = store.view.value === 'g' ? store.cantonFilter.value : null;
  if (!q && !canton) return allItems.value;
  return allItems.value.filter(
    (item) => (!canton || item.canton === canton) && (!q || normalize(item.name).includes(q))
  );
});
const indexById = computed(() => new Map(items.value.map((item, index) => [item.id, index])));

const start = computed(() => Math.max(0, Math.floor(scrollTop.value / rowHeight.value) - OVERSCAN));
const end = computed(() =>
  Math.min(
    items.value.length,
    Math.ceil((scrollTop.value + viewport.value) / rowHeight.value) + OVERSCAN
  )
);
const windowItems = computed(() => items.value.slice(start.value, end.value));

const countText = computed(() => {
  const unit = store.view.value === 'k' ? 'Kantone' : 'Gemeinden';
  if (!store.ready.value) return 'wird berechnet …';
  const all = allItems.value.length;
  const shown = items.value.length;
  // compare mode: the order is a button next to the count
  if (versus) {
    const kanton = store.view.value === 'g' ? store.cantonFilter.value : null;
    if (kanton && !query.value.trim()) return `${chf(shown)} Gemeinden · ${kanton} · `;
    // a canton is the median of its municipalities
    const what = store.view.value === 'k' && shown === all ? `${all} Kantone, Median` : undefined;
    return `${what ?? (shown === all ? `${chf(all)} ${unit}` : `${chf(shown)} von ${chf(all)}`)} · `;
  }
  if (store.view.value === 'k' && shown === all) return `${all} Kantone · Median ihrer Gemeinden`;
  const canton = store.view.value === 'g' ? store.cantonFilter.value : null;
  if (canton && !query.value.trim())
    return `${chf(shown)} Gemeinden · Kanton ${cantonName(canton)}`;
  return `${shown === all ? `${chf(all)} ${unit}` : `${chf(shown)} von ${chf(all)}`} · günstigste zuerst`;
});

const activeId = computed(() => {
  const item = items.value[activeIndex.value];
  return item && activeIndex.value >= start.value && activeIndex.value < end.value
    ? `sk-rank-${item.id}`
    : undefined;
});

/** A value in doubt (a record of the source that is most likely wrong), in a few words */
const doubtOf = (item: MapItem) =>
  store.view.value === 'g' ? versus?.doubt?.(item.id) : undefined;

const rowLabel = (item: MapItem) => {
  const where = store.view.value === 'g' ? `${item.name}, ${item.canton}` : item.name;
  if (versus) {
    // the rule of the whole page: "etwa gleich" inside the band, "kein Unterschied" for CHF 0
    const breaks = store.model.value?.breaks ?? { band: 0 };
    const word = compareWord(item.value, versus.words, breaks);
    const amount = compareIsAbout(item.value, breaks)
      ? `, ${compareAmountText(item.value, versus.words)}`
      : Math.round(item.value) === 0
        ? ''
        : ` ${chfAbs(item.value)} Franken`;
    const doubt = doubtOf(item);
    return `Rang ${item.rank}: ${where}, ${word}${amount}${item === homeItem.value ? ', dein Wohnort' : ''}${doubt ? `, ${doubt}` : ''}`;
  }
  const diff =
    item.diff === 0
      ? 'gleich'
      : `${chfAbs(item.diff)} Franken ${item.diff < 0 ? 'günstiger' : 'teurer'}`;
  return `Rang ${item.rank}: ${where}, ${chf(item.value)} Franken ${capital ? 'einmalig' : 'pro Jahr'}, ${diff}${item === homeItem.value ? ', dein Wohnort' : ''}`;
};

/* ───── scrolling ───── */
/** The list has no box (it is not laid out) */
const isHidden = () => !list.value || list.value.clientHeight === 0;
const onScroll = () => {
  if (list.value && !isHidden()) scrollTop.value = list.value.scrollTop;
};
const setScroll = (top: number, smooth = false) => {
  const el = list.value;
  if (!el) return;
  const max = Math.max(0, items.value.length * rowHeight.value - el.clientHeight);
  const target = Math.max(0, Math.min(max, top));
  if (smooth && !store.reducedMotion.value) {
    el.scrollTo({ top: target, behavior: 'smooth' });
  } else {
    el.scrollTop = target;
    scrollTop.value = target;
  }
};
const scrollToIndex = (index: number, smooth = false, center = true) => {
  const el = list.value;
  if (!el || index < 0) return;
  const top = index * rowHeight.value;
  if (center) return setScroll(top - el.clientHeight / 2 + rowHeight.value / 2, smooth);
  if (top < el.scrollTop) setScroll(top);
  else if (top + rowHeight.value > el.scrollTop + el.clientHeight)
    setScroll(top + rowHeight.value - el.clientHeight);
};

/** Where the own row is when it is scrolled out of view */
const pinned = computed<'top' | 'bottom' | null>(() => {
  const home = homeItem.value;
  if (!home || !store.ready.value) return null;
  const index = indexById.value.get(home.id);
  if (index === undefined) return 'bottom';
  const top = index * rowHeight.value;
  if (top + rowHeight.value - 6 < scrollTop.value) return 'top';
  if (top + 6 > scrollTop.value + viewport.value) return 'bottom';
  return null;
});

const clearFilters = () => {
  query.value = '';
  store.focusCanton(null, false);
};

const reveal = async (id: number, smooth: boolean) => {
  // hidden behind the detail of a place: the list stays where it was, closing goes back to it
  if (isHidden()) return;
  if (!indexById.value.has(id)) {
    clearFilters();
    await nextTick();
  }
  const index = indexById.value.get(id);
  if (index === undefined) return;
  activeIndex.value = index;
  scrollToIndex(index, smooth);
};

const jumpHome = () => {
  if (homeItem.value) reveal(homeItem.value.id, true);
};

/* ───── selection ───── */
const onRowClick = (item: MapItem, index: number) => {
  activeIndex.value = index;
  store.select(item.id, 'list');
};
const onRowEnter = (event: PointerEvent, item: MapItem) => {
  if (event.pointerType === 'mouse') store.hovered.value = item.id;
};
const onKeydown = (event: KeyboardEvent) => {
  const count = items.value.length;
  if (!count) return;
  const page = Math.max(1, Math.floor(viewport.value / rowHeight.value) - 1);
  const current =
    activeIndex.value < 0 ? Math.floor(scrollTop.value / rowHeight.value) - 1 : activeIndex.value;
  let next: number | undefined;
  if (event.key === 'ArrowDown') next = current + 1;
  else if (event.key === 'ArrowUp') next = current - 1;
  else if (event.key === 'PageDown') next = current + page;
  else if (event.key === 'PageUp') next = current - page;
  else if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = count - 1;
  else if (event.key === 'Enter' || event.key === ' ') {
    const item = items.value[activeIndex.value];
    if (item) store.select(item.id, 'list');
    event.preventDefault();
    return;
  } else if (event.key === 'Escape') {
    store.select(null);
    return;
  } else return;
  event.preventDefault();
  activeIndex.value = Math.max(0, Math.min(count - 1, next));
  scrollToIndex(activeIndex.value, false, false);
};

/* ───── lifecycle ───── */
let observer: ResizeObserver | undefined;
onMounted(() => {
  if (!list.value) return;
  viewport.value = list.value.clientHeight || viewport.value;
  observer = new ResizeObserver(() => {
    const el = list.value;
    // hidden: keep the window of rows and the scroll offset for the way back
    if (!el || isHidden()) return;
    viewport.value = el.clientHeight;
    // a hidden list loses its scroll offset: back to where it was
    if (Math.abs(el.scrollTop - scrollTop.value) > 1) el.scrollTop = scrollTop.value;
  });
  observer.observe(list.value);
});
onBeforeUnmount(() => observer?.disconnect());

// the search belongs to the view: a canton name finds nothing among the municipalities (and
// would hide all but one after "Gemeinden anzeigen")
watch(store.view, () => {
  query.value = '';
});
// a new filter or view starts at the top
watch([query, store.cantonFilter, store.view], () => {
  activeIndex.value = -1;
  setScroll(0);
});
// the order changed (new result): keep the selection in view, otherwise stay where we are
watch(allItems, async () => {
  activeIndex.value = -1;
  await nextTick();
  const selected = store.selected.value;
  if (selected !== null && indexById.value.has(selected))
    scrollToIndex(indexById.value.get(selected) ?? 0);
  else setScroll(scrollTop.value);
});
watch(store.revealRequest, (request) => {
  if (request) nextTick(() => reveal(request.id, request.smooth));
});
</script>
