<template>
  <div class="mapcard">
    <div class="maparea">
      <div class="mapbg" aria-hidden="true" />
      <div
        ref="stage"
        class="stage"
        tabindex="0"
        role="group"
        aria-label="Karte. Pfeiltasten verschieben, Plus und Minus zoomen, 0 zeigt die ganze Schweiz."
        @keydown="onKeydown"
      >
        <canvas
          ref="canvas"
          role="img"
          :class="{ pointing, wait: !painted && !store.error.value }"
          :aria-label="canvasLabel"
          @pointermove="onPointerMove"
          @pointerleave="onPointerLeave"
          @pointerdown="onPointerDown"
          @pointerup="onPointerUp"
          @click="onClick"
          @touchstart.passive="onTouchStart"
          @touchmove.passive="onTouchMove"
        />
        <div class="pins" aria-hidden="true">
          <div v-if="duPin" class="pin pin-du" :style="pinStyle(duPin)">
            <span class="lbl">Du</span><span class="dot" />
          </div>
          <div v-if="selPin" class="pin pin-sel" :style="pinStyle(selPin.at)">
            <span class="dot" /><span v-if="selPin.label" class="lbl">{{ selPin.label }}</span>
          </div>
        </div>
        <div v-if="tip && tipDetail" class="maptip" :style="tipStyle" aria-hidden="true">
          <b>{{ tipDetail.item.name }}</b>
          <span v-if="tipDetail.kind === 'g'" class="kt">{{ tipDetail.item.canton }}</span>
          <span class="tdiff" :class="diffClass(tipDetail.item.cls)">{{ tipDiff }}</span>
          <span class="tval num">{{
            versus ? tipWord(tipDetail.item) : `CHF ${chf(tipDetail.item.value)}`
          }}</span>
        </div>
        <div class="mapbar">
          <div class="seg" role="group" aria-label="Ansicht der Karte">
            <!-- before mounting the view is not known yet: data-sk-view of <html> (viewBootScript)
                 marks the one the page will show -->
            <button
              type="button"
              data-view="g"
              :aria-pressed="store.mounted.value ? store.view.value === 'g' : undefined"
              @click="store.setView('g')"
            >
              Gemeinden
            </button>
            <button
              type="button"
              data-view="k"
              :aria-pressed="store.mounted.value ? store.view.value === 'k' : undefined"
              @click="store.setView('k')"
            >
              Kantone
            </button>
          </div>
          <!-- short key above the fold, the full legend is below the map -->
          <p v-if="store.ready.value && !focused" class="mapkey">
            <template v-if="versus">
              <span
                ><i style="background: var(--c2)" />{{ COMPARE_COLOURS.negative }}:
                {{ versus.negative }}</span
              >
              <span aria-hidden="true">·</span>
              <span
                ><i style="background: var(--c6)" />{{ COMPARE_COLOURS.positive }}:
                {{ versus.positive }}</span
              >
            </template>
            <template v-else>
              <span><i style="background: var(--c2)" />Blau: tiefer</span>
              <span aria-hidden="true">·</span>
              <span
                ><i style="background: var(--c6)" />Orange: höher als
                <b>{{ keyReference }}</b></span
              >
            </template>
          </p>
          <!-- a framed canton: its municipalities, the rest of the country faded -->
          <div v-if="focused" class="focuschip">
            <span
              >Kanton {{ focused.name
              }}<span class="only-d"> · {{ focused.count }} Gemeinden</span></span
            >
            <button
              type="button"
              aria-label="Rahmen entfernen, ganze Schweiz zeigen"
              @click="store.focusCanton(null)"
            >
              <KarteIcon name="close" />
            </button>
          </div>
        </div>
        <div class="zoomctl" :class="{ 'at-home': atHome }">
          <button type="button" aria-label="Hineinzoomen" :disabled="atMax" @click="zoomBy(1.8)">
            <KarteIcon name="plus" />
          </button>
          <button
            type="button"
            aria-label="Herauszoomen"
            :disabled="zoom <= 1.001"
            @click="zoomBy(1 / 1.8)"
          >
            <KarteIcon name="minus" />
          </button>
          <button
            type="button"
            class="zreset"
            aria-label="Ganze Schweiz zeigen"
            title="Ganze Schweiz"
            :disabled="atHome"
            @click="resetZoom"
          >
            <KarteIcon name="reset" />
          </button>
        </div>
        <!-- a plain scroll over the full view scrolls the page: how to zoom instead -->
        <p class="maphint" :class="{ on: wheelHint }" aria-hidden="true">
          <kbd>{{ zoomKey }}</kbd> + Scrollen zum Zoomen
        </p>
        <!-- one finger scrolls the page: how to move the map instead -->
        <p class="maphint touchhint" :class="{ on: touchHint }" role="status" aria-live="polite">
          {{ touchHint ? 'Mit zwei Fingern verschieben und zoomen' : '' }}
        </p>
        <span v-show="!detailOpen" class="mapcredit micro">Grenzen: BFS, GEOSTAT</span>
        <div class="progress" />
      </div>
      <aside
        v-if="!store.isMobile.value && store.selectedDetail.value"
        class="detailcol"
        aria-label="Ausgewählter Ort"
      >
        <div class="dcard is-pinned">
          <slot name="detail" :detail="store.selectedDetail.value">
            <KarteDetail :detail="store.selectedDetail.value" context="card" />
          </slot>
        </div>
      </aside>
    </div>
    <!-- no result and none on its way: a scale without a map says nothing -->
    <div v-if="!store.unavailable.value" class="legendbar">
      <KarteLegend />
    </div>
  </div>
</template>

<script setup lang="ts">
import { cantonName, cantonNumber } from '~/lib/steuerkarte/cantons';
import { COMPARE_COLOURS, compareWord } from '~/lib/steuerkarte/compare';
import { chf, chfAbs } from '~/lib/steuerkarte/format';
import { buildGeometry, TaxMapRenderer } from '~/lib/steuerkarte/mapRenderer';
import type { MapPalette } from '~/lib/steuerkarte/mapRenderer';
import type { Box } from '~/lib/steuerkarte/labels';

const store = useMapStore();
const { theme } = useKarteTheme();

const stage = ref<HTMLElement>();
const canvas = ref<HTMLCanvasElement>();
const renderer = shallowRef<TaxMapRenderer>();
const zoom = ref(1);
const atHome = ref(true);
const atMax = ref(false);
const pointing = ref(false);
const duPin = ref<[number, number]>();
const selPin = ref<{ at: [number, number]; label?: string }>();
const tip = ref<[number, number]>();
/**
 * The map is shown once, with its final colours: until the first colouring is drawn the canvas
 * is transparent (the paper of the map shows), then it fades in. No outline that is replaced, no
 * grey map that is coloured later.
 */
const painted = ref(false);
let size: [number, number] = [0, 0];

/** What the colors compare with: the home municipality, without one the Swiss median */
const keyReference = computed(() => store.homeName.value ?? 'der Schweizer Median');

/** The framed canton of the municipality view */
const focused = computed(() => {
  const code = store.view.value === 'g' ? store.cantonFilter.value : null;
  if (!code) return undefined;
  const number = cantonNumber(code);
  return {
    number,
    name: cantonName(code),
    count: store.locations.value?.byCanton[number]?.length ?? 0
  };
});

const DETAIL_INSET = 336;
const detailOpen = computed(
  () => !store.isMobile.value && store.selectedDetail.value !== undefined
);

/* ───── palette from the design tokens ───── */
/* read where the map is: a page can give its map colours of its own (compare mode: .cmpscale) */
const readPalette = (): MapPalette => {
  const style = getComputedStyle(canvas.value ?? document.documentElement);
  const token = (name: string) => style.getPropertyValue(name).trim();
  return {
    classes: [
      token('--nodata'),
      ...[1, 2, 3, 4, 5, 6, 7].map((cls) => token(`--c${cls}`)),
      token('--skel')
    ],
    lake: token('--lake'),
    lakeLine: token('--lake-line'),
    mapLine: token('--map-line'),
    cantonLine: token('--kt-line'),
    ink: token('--ink'),
    inkSoft: token('--ink-2'),
    inkMuted: token('--ink-3'),
    surface: token('--surface'),
    sans: token('--sans'),
    mono: token('--mono')
  };
};

/* ───── layout ───── */

const layout = (animate = false) => {
  const el = stage.value;
  const map = renderer.value;
  if (!el || !map) return;
  const width = el.clientWidth;
  const height = el.clientHeight;
  if (!width || !height) return;
  size = [width, height];
  nextTick(measureControls);
  if (store.isMobile.value) {
    // the country sits below the view switch
    map.layout(
      width,
      height,
      [
        [10, 58],
        [width - 10, height - 10]
      ],
      [
        [-width * 0.3, -height * 0.3],
        [width * 1.3, height * 1.3]
      ]
    );
  } else {
    const inset = detailOpen.value ? DETAIL_INSET : 0;
    map.layout(
      width,
      height,
      [
        [28, 60],
        [width - 28 - inset, height - 36]
      ],
      [
        [0, 0],
        [width, height]
      ],
      animate
    );
  }
};

/** Screen point a selected place is centred on: the part of the map that is not covered */
const focusPoint = (): [number, number] => {
  const [width, height] = size;
  if (store.isMobile.value) return [width / 2, (height + 48) / 2];
  return [(width - (detailOpen.value ? DETAIL_INSET : 0)) / 2, height / 2];
};

/* ───── overlays ───── */
/** The controls on the map (screen px): no name is drawn below them */
let controls: Box[] = [];
const measureControls = () => {
  const el = stage.value;
  if (!el) return;
  const origin = el.getBoundingClientRect();
  controls = [...el.querySelectorAll<HTMLElement>('.mapbar > *, .zoomctl, .mapcredit')]
    .map((item) => item.getBoundingClientRect())
    .filter((box) => box.width > 0 && box.height > 0)
    .map((box) => [
      box.left - origin.left - 2,
      box.top - origin.top - 2,
      box.right - origin.left + 2,
      box.bottom - origin.top + 2
    ]);
  updateOverlays();
};
const updateOverlays = () => {
  const map = renderer.value;
  if (!map) return;
  zoom.value = map.zoom;
  atHome.value = map.isHome;
  atMax.value = map.isMaxZoom;
  const home = store.home.value;
  duPin.value = home === null || !store.ready.value ? undefined : map.centroid('g', home);
  const selected = store.selected.value;
  const detail = store.selectedDetail.value;
  const isHomeSelected = store.view.value === 'g' && selected === home;
  selPin.value =
    selected === null || !detail || isHomeSelected
      ? undefined
      : {
          at: map.centroid(store.view.value, selected) ?? [-99, -99],
          label: store.view.value === 'g' ? detail.item.name : undefined
        };
  // keep the names away from the pins and the controls
  const reserved: Box[] = [...controls];
  if (duPin.value)
    reserved.push([
      duPin.value[0] - 18,
      duPin.value[1] - 34,
      duPin.value[0] + 18,
      duPin.value[1] + 7
    ]);
  if (selPin.value) {
    const [x, y] = selPin.value.at;
    reserved.push([x - 40, y - 8, x + 40, y + 30]);
  }
  map.setReserved(reserved);
};
const pinStyle = ([x, y]: [number, number]) => ({
  transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`
});

/* ───── names ───── */
const names = computed(() => {
  const locations = store.locations.value;
  return new Map(
    locations ? locations.bfs.map((bfs, index) => [bfs, locations.display[index]]) : []
  );
});

/* ───── colors ───── */
const recolor = (animate = true) => {
  const map = renderer.value;
  const model = store.model.value;
  const locations = store.locations.value;
  if (!map || !model || !locations) return;
  // the first colours are drawn at once: the canvas fades in with them
  const first = !painted.value;
  map.setColoring(
    {
      view: store.view.value,
      municipalityClass: (bfs) => model.g.byId.get(bfs)?.cls,
      cantonClass: (canton) => model.k.byId.get(canton)?.cls,
      cantonOf: (bfs) => {
        const index = locations.indexByBfs.get(bfs);
        return index === undefined ? undefined : locations.cantonNo[index];
      }
    },
    animate && !first
  );
  map.setNames(names.value);
  map.setHome(
    store.home.value !== null && locations.indexByBfs.has(store.home.value)
      ? store.home.value
      : null
  );
  map.whenDrawn().then(() => {
    store.noteRecolored();
    // shown with its first colours: the map does not wait for the web fonts, the names follow
    // when they are there (fontsChanged), so no name is drawn in a fallback font and moved
    if (first && renderer.value === map) painted.value = true;
  });
  updateOverlays();
};

/* ───── interaction ───── */
const pointerPosition = (event: MouseEvent): [number, number] => {
  const rect = (canvas.value as HTMLCanvasElement).getBoundingClientRect();
  return [event.clientX - rect.left, event.clientY - rect.top];
};

let hoverFrame = 0;
const onPointerMove = (event: PointerEvent) => {
  if (event.pointerType !== 'mouse' || event.buttons || !renderer.value || !store.ready.value)
    return;
  const position = pointerPosition(event);
  if (hoverFrame) return;
  hoverFrame = requestAnimationFrame(() => {
    hoverFrame = 0;
    const id = renderer.value?.pick(store.view.value, position[0], position[1]) ?? null;
    const known = id !== null && store.viewModel.value?.byId.has(id) ? id : null;
    store.hovered.value = known;
    pointing.value = known !== null;
    tip.value = known === null ? undefined : position;
  });
};
const onPointerLeave = () => {
  cancelAnimationFrame(hoverFrame);
  hoverFrame = 0;
  store.hovered.value = null;
  pointing.value = false;
  tip.value = undefined;
};
/* A double tap zooms in like a double click (not every touch browser sends `dblclick`) */
let touchDown: { at: [number, number]; time: number } | undefined;
let lastTap: { at: [number, number]; time: number } | undefined;
const near = (a: [number, number], b: [number, number], distance: number) =>
  Math.hypot(a[0] - b[0], a[1] - b[1]) <= distance;
const onPointerDown = (event: PointerEvent) => {
  tip.value = undefined;
  touchDown =
    event.pointerType === 'touch' && event.isPrimary
      ? { at: pointerPosition(event), time: event.timeStamp }
      : undefined;
};
const onPointerUp = (event: PointerEvent) => {
  const down = touchDown;
  touchDown = undefined;
  if (!down || event.pointerType !== 'touch' || !event.isPrimary) return;
  const at = pointerPosition(event);
  // a tap: short and in place (a pan or a page scroll is not one)
  if (event.timeStamp - down.time > 350 || !near(at, down.at, 12)) return (lastTap = undefined);
  if (lastTap && event.timeStamp - lastTap.time < 400 && near(at, lastTap.at, 36)) {
    lastTap = undefined;
    renderer.value?.zoomInAt(at);
  } else lastTap = { at, time: event.timeStamp };
};
const onClick = (event: MouseEvent) => {
  if (!renderer.value || !store.ready.value) return;
  const [x, y] = pointerPosition(event);
  const id = renderer.value.pick(store.view.value, x, y);
  lastMapSelect = performance.now();
  store.select(id !== null && store.viewModel.value?.byId.has(id) ? id : null, 'map');
};

/** Compare mode: the map shows a − b of two scenarios, centred on 0 */
const versus = computed(() => store.versus?.words);
/**
 * Compare mode: which way the difference of a place goes, in a word (the rule of compareWord:
 * "etwa gleich" inside the neutral band, "kein Unterschied" for exactly CHF 0 only)
 */
const tipWord = (item: { value: number }) =>
  versus.value
    ? compareWord(item.value, versus.value, store.model.value?.breaks ?? { band: 0 })
    : '';
const tipDetail = computed(() => store.hoveredDetail.value);
const tipDiff = computed(() => {
  const item = tipDetail.value?.item;
  if (!item) return '';
  const band = store.model.value?.breaks.band ?? 0;
  if (Math.abs(item.diff) <= band)
    return item.diff === 0 ? '±0' : `${item.diff < 0 ? '−' : '+'}CHF ${chfAbs(item.diff)}`;
  return `${item.diff < 0 ? '−' : '+'}CHF ${chfAbs(item.diff)}`;
});
const diffClass = (cls: number) => (cls < 4 ? 'cheap' : cls > 4 ? 'dear' : 'same');
const tipStyle = computed(() => {
  if (!tip.value) return {};
  const [x, y] = tip.value;
  const [width] = size;
  // to the right of the pointer, flipped near the right edge (and the open detail card)
  const limit = width - (detailOpen.value ? DETAIL_INSET : 0) - 260;
  const left = x > limit ? x - 14 : x + 14;
  return {
    transform: `translate(${left.toFixed(0)}px,${(y + 16).toFixed(0)}px)${x > limit ? ' translateX(-100%)' : ''}`
  };
});

/* "Ctrl + scroll to zoom": shown briefly when a scroll over the map scrolled the page */
const wheelHint = ref(false);
const zoomKey = ref('Strg');
let wheelHintTimer: ReturnType<typeof setTimeout> | undefined;
const showWheelHint = () => {
  wheelHint.value = true;
  clearTimeout(wheelHintTimer);
  wheelHintTimer = setTimeout(() => (wheelHint.value = false), 1800);
};

/* "Two fingers": a one-finger drag on the map scrolls the page, the map says how to move it */
const touchHint = ref(false);
let touchHintTimer: ReturnType<typeof setTimeout> | undefined;
let touchFrom: [number, number] | undefined;
const hideTouchHint = () => {
  clearTimeout(touchHintTimer);
  touchHint.value = false;
};
const onTouchStart = (event: TouchEvent) => {
  const touch = event.touches.length === 1 ? event.touches[0] : undefined;
  touchFrom = touch ? [touch.clientX, touch.clientY] : undefined;
  // the second finger: the user knows
  if (event.touches.length > 1) hideTouchHint();
};
const onTouchMove = (event: TouchEvent) => {
  if (!touchFrom || event.touches.length !== 1) return;
  const touch = event.touches[0];
  if (!near([touch.clientX, touch.clientY], touchFrom, 12)) {
    touchFrom = undefined;
    touchHint.value = true;
    clearTimeout(touchHintTimer);
    touchHintTimer = setTimeout(() => (touchHint.value = false), 1500);
  }
};

const zoomBy = (factor: number) => renderer.value?.zoomBy(factor, undefined, true);
const resetZoom = () => {
  renderer.value?.reset();
  store.onUserZoom(1);
};
const onKeydown = (event: KeyboardEvent) => {
  const map = renderer.value;
  if (!map || event.target !== stage.value) return;
  const step = 70;
  const pan: Record<string, [number, number]> = {
    ArrowLeft: [step, 0],
    ArrowRight: [-step, 0],
    ArrowUp: [0, step],
    ArrowDown: [0, -step]
  };
  if (pan[event.key]) map.panBy(...pan[event.key]);
  else if (event.key === '+' || event.key === '=') zoomBy(1.8);
  else if (event.key === '-' || event.key === '_') zoomBy(1 / 1.8);
  else if (event.key === '0') resetZoom();
  else if (event.key === 'Escape') store.select(null);
  else return;
  event.preventDefault();
};

const canvasLabel = computed(() => {
  const unit = store.view.value === 'k' ? 'Kanton' : 'Gemeinde';
  const v = versus.value;
  if (v)
    return `Karte der Schweiz: Steuern ${v.a} minus ${v.b}, je ${unit}. ${COMPARE_COLOURS.positive} ist ${v.positive}, ${COMPARE_COLOURS.negative} ${v.negative}. Die Rangliste enthält dieselben Angaben als Liste.`;
  const reference = store.homeName.value ?? 'dem Schweizer Median';
  return `Karte der Schweiz: Steuern je ${unit} im Vergleich zu ${reference}. Blau ist günstiger, Orange teurer. Die Rangliste enthält dieselben Angaben als Liste.`;
});

/* ───── lifecycle ───── */
let observer: ResizeObserver | undefined;
/* Another pixel ratio (the window moved to another screen, browser zoom): a sharp canvas again */
let resolution: MediaQueryList | undefined;
const onResolution = () => {
  layout();
  watchResolution();
};
const watchResolution = () => {
  resolution?.removeEventListener('change', onResolution);
  resolution = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
  resolution.addEventListener('change', onResolution);
};
const onWheel = (event: WheelEvent) => {
  // a scroll gesture that starts outside the map keeps scrolling the page over the map
  if (event.target !== canvas.value) renderer.value?.notePageScroll();
};

const create = () => {
  const topology = store.topology.value;
  if (!topology || !canvas.value || renderer.value) return;
  const map = new TaxMapRenderer(canvas.value, buildGeometry(topology), readPalette(), {
    onTransform: (transform, byUser) => {
      updateOverlays();
      if (byUser) wheelHint.value = false;
      if (byUser) store.onUserZoom(transform.k);
    },
    reducedMotion: () => store.reducedMotion.value,
    onScrollPast: showWheelHint,
    onDoubleZoomEnd: afterDoubleZoom
  });
  renderer.value = map;
  store.municipalityAt.value = (east, north) => map.municipalityAt(east, north);
  map.setFocusCanton(focused.value?.number ?? null);
  layout();
  recolor(true);
  map.setPinnedLabels(store.compare.value);
  // the names are drawn in the web fonts only (a browser without the API: at once)
  (document.fonts?.ready ?? Promise.resolve()).then(() => map.fontsChanged());
};

onMounted(() => {
  observer = new ResizeObserver(() => {
    const el = stage.value;
    if (
      el &&
      (Math.abs(el.clientWidth - size[0]) > 0.5 || Math.abs(el.clientHeight - size[1]) > 0.5)
    )
      layout();
  });
  if (stage.value) observer.observe(stage.value);
  if (/Mac|iPhone|iPad/.test(navigator.platform)) zoomKey.value = '⌘';
  window.addEventListener('wheel', onWheel, { passive: true });
  watchResolution();
  create();
});
onBeforeUnmount(() => {
  observer?.disconnect();
  window.removeEventListener('wheel', onWheel);
  resolution?.removeEventListener('change', onResolution);
  cancelAnimationFrame(hoverFrame);
  clearTimeout(wheelHintTimer);
  clearTimeout(touchHintTimer);
  store.municipalityAt.value = undefined;
  renderer.value?.destroy();
});

watch(store.topology, () => {
  // the geometry of another tax year: other borders, a new map
  if (renderer.value) {
    renderer.value.destroy();
    renderer.value = undefined;
    store.municipalityAt.value = undefined;
  }
  create();
});
watch([store.model, store.view], () => recolor(true));
watch(store.isMobile, () => {
  renderer.value?.resetNow();
  layout();
});
watch(detailOpen, () => layout(true));
watch(theme, async () => {
  await nextTick();
  renderer.value?.setPalette(readPalette());
});
watch(store.highlightClass, (cls) => renderer.value?.setHighlightClass(cls));
watch([store.selected, store.view], () => {
  renderer.value?.setSelected(store.view.value, store.selected.value);
  updateOverlays();
});
watch(store.compare, (ids) => renderer.value?.setPinnedLabels(ids));
watch([focused, store.ready, atHome, store.isMobile, detailOpen], () => measureControls(), {
  flush: 'post'
});
watch(store.hovered, (id) => renderer.value?.setHovered(store.view.value, id));
// A click on a zoomed map selects without moving it, unless the detail card would then lie on
// the selected place: the map moves left just enough to show it (after the card has its size).
const uncoverSelection = () => {
  const map = renderer.value;
  const el = stage.value;
  const selected = store.selected.value;
  if (!map || !el || selected === null || !detailOpen.value) return;
  const card = el.parentElement?.querySelector<HTMLElement>('.detailcol .dcard');
  if (!card) return;
  const box = card.getBoundingClientRect();
  const origin = el.getBoundingClientRect();
  const margin = 16;
  map.uncover(store.view.value, selected, [
    box.left - origin.left - margin,
    box.top - origin.top - margin,
    box.right - origin.left + margin,
    box.bottom - origin.top + margin
  ]);
};
watch(
  store.selected,
  () => {
    if (store.selectedFrom.value === 'map') uncoverSelection();
  },
  { flush: 'post' }
);
// the first tap of a double tap selects, the second zooms: show the place once the zoom has ended
let lastMapSelect = -Infinity;
const afterDoubleZoom = () => {
  if (performance.now() - lastMapSelect > 1500) return;
  if (!store.isMobile.value) uncoverSelection();
};
watch(store.flyRequest, (request) => {
  const map = renderer.value;
  if (!request || !map || !map.has(request.view, request.id)) return;
  // wait for the detail card so the place is centred in the free part of the map
  nextTick(() => {
    if (!request.fill) return map.flyTo(request.view, request.id, focusPoint());
    // a framed canton fills the free part of the map
    const inset = detailOpen.value ? DETAIL_INSET : 0;
    const top = store.isMobile.value ? 58 : 60;
    map.flyTo(request.view, request.id, focusPoint(), 8, 0.78, [
      size[0] - inset - 40,
      size[1] - top - 20
    ]);
  });
});
watch(store.resetMapRequest, () => resetZoom());
watch(
  focused,
  (canton) => {
    renderer.value?.setFocusCanton(canton?.number ?? null);
    updateOverlays();
  },
  { flush: 'post' }
);
// one column (tablet): the list is below the map. A selection in the list brings the detail card
// on the map into view, closing it goes back to the row.
let returnScroll: number | undefined;
watch(store.selected, async (selected) => {
  if (store.isMobile.value) return;
  const behavior = store.reducedMotion.value ? 'auto' : 'smooth';
  if (selected === null) {
    // "Gemeinden anzeigen" keeps the card of the canton: the map stays in view
    if (returnScroll !== undefined && !store.focusCard.value) {
      window.scrollTo({ top: returnScroll, behavior });
    }
    returnScroll = undefined;
    return;
  }
  if (store.selectedFrom.value !== 'list') return;
  await nextTick();
  const card = stage.value?.parentElement?.querySelector<HTMLElement>('.detailcol .dcard');
  if (!card) return;
  const box = card.getBoundingClientRect();
  if (box.top >= 0 && box.bottom <= window.innerHeight) return;
  returnScroll ??= window.scrollY;
  const top =
    box.top < 0 || box.height > window.innerHeight - 32
      ? window.scrollY + box.top - 16
      : window.scrollY + box.bottom - window.innerHeight + 16;
  window.scrollTo({ top: Math.max(0, top), behavior });
});
</script>
