<template>
  <div class="p-4 font-mono text-sm">
    <h1 class="text-lg mb-2">POC Steuerkarte</h1>
    <div class="flex flex-wrap gap-4 items-end mb-4">
      <label class="flex flex-col">
        Gemeinde suchen
        <input v-model="search" type="text" placeholder="z.B. Zürich" class="border px-1" />
      </label>
      <label class="flex flex-col">
        Gemeinde ({{ filteredLocations.length }})
        <select v-model.number="bfs" class="border px-1">
          <option v-if="homeLocation && !filteredLocations.includes(homeLocation)" :value="bfs">
            {{ locationLabel(homeLocation) }}
          </option>
          <option v-for="l in filteredLocations" :key="l.BfsID" :value="l.BfsID">
            {{ locationLabel(l) }}
          </option>
        </select>
      </label>
      <label class="flex flex-col">
        Bruttoeinkommen
        <input v-model="incomeText" type="text" class="border px-1" />
      </label>
      <label class="flex flex-col">
        Zivilstand
        <select v-model="relationship" class="border px-1">
          <option value="s">ledig</option>
          <option value="m">verheiratet</option>
        </select>
      </label>
      <label class="flex flex-col">
        Kinder
        <select v-model.number="children" class="border px-1">
          <option v-for="n in 7" :key="n - 1" :value="n - 1">{{ n - 1 }}</option>
        </select>
      </label>
    </div>

    <pre v-if="error" class="text-red-700">Fehler: {{ error }}</pre>
    <pre v-if="income === undefined">Ungültiges Einkommen</pre>
    <pre>{{ statusText }}</pre>
    <pre>{{ statsText }}</pre>
    <pre v-if="result" class="mt-4">{{ summaryText }}</pre>
    <pre v-if="result" class="mt-4">{{ tableText }}</pre>
  </div>
</template>

<script setup lang="ts">
import type { TaxMapLocations, TaxMapResult } from '~/lib/taxes/taxMap';

/** Municipality with the index of its column in the tax map result */
interface TaxLocation {
  index: number;
  BfsID: number;
  BfsName: string;
  Canton: string;
}

interface Timing {
  roundTripMs: number;
  calcMs?: number;
  serverTotalMs?: number;
  rawBytes: number;
  transferBytes?: number;
  encodedBytes?: number;
  contentEncoding?: string;
}

const locations = ref<TaxLocation[]>([]);
/** Version of the municipality list the result columns must be aligned to */
const locationsVersion = ref<string>();
const search = ref('');
const bfs = ref(261);
const incomeText = ref("100'000");
const relationship = ref<'s' | 'm'>('s');
const children = ref(0);

const result = ref<TaxMapResult>();
const error = ref<string>();
const loading = ref(false);
const timing = ref<Timing>();
const roundTrips = ref<number[]>([]);

const locationLabel = (l: TaxLocation) => `${l.BfsName} (${l.Canton})`;
const locationByBfs = computed(() => new Map(locations.value.map((l) => [l.BfsID, l])));
const homeLocation = computed(() => locationByBfs.value.get(bfs.value));

const filteredLocations = computed(() => {
  const term = search.value.trim().toLowerCase();
  if (!term) return locations.value;
  return locations.value.filter((l) => locationLabel(l).toLowerCase().includes(term));
});
// select the first match while searching
watch(filteredLocations, (list) => {
  if (search.value.trim() && list.length && !list.some((l) => l.BfsID === bfs.value)) {
    bfs.value = list[0].BfsID;
  }
});

/** Parses 100'000, 100 000, 100k, 1.2m (undefined if invalid) */
const parseIncome = (text: string) => {
  const match = text
    .trim()
    .toLowerCase()
    .replace(/['’\s_]/g, '')
    .replace(',', '.')
    .match(/^(\d+(?:\.\d+)?)([km]?)$/);
  if (!match) return undefined;
  const factor = match[2] === 'k' ? 1e3 : match[2] === 'm' ? 1e6 : 1;
  return Math.round(Number(match[1]) * factor);
};
const income = computed(() => parseIncome(incomeText.value));

const chf = (n: number) => Math.round(n).toLocaleString('de-CH');
const ms = (n?: number) => (n === undefined ? '-' : n.toFixed(1));

let controller: AbortController | undefined;
let requestSeq = 0;

const parseServerTiming = (header: string | null) => {
  const timings: Record<string, number> = {};
  for (const part of (header ?? '').split(',')) {
    const [name, ...params] = part.trim().split(';');
    const dur = params.find((p) => p.trim().startsWith('dur='));
    if (name && dur) timings[name] = Number(dur.trim().slice(4));
  }
  return timings;
};

const calculate = async () => {
  if (income.value === undefined) return;
  controller?.abort();
  controller = new AbortController();
  const seq = ++requestSeq;
  loading.value = true;
  const url = '/api/tax-map';
  try {
    const start = performance.now();
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        bfs: bfs.value,
        income: income.value,
        relationship: relationship.value,
        children: children.value
      }),
      signal: controller.signal
    });
    const text = await response.text();
    const roundTripMs = performance.now() - start;
    if (seq !== requestSeq) return; // out of order
    if (!response.ok) {
      error.value = `${response.status} ${response.statusText}: ${text.slice(0, 300)}`;
      return;
    }
    const data = JSON.parse(text) as TaxMapResult;
    const serverTiming = parseServerTiming(response.headers.get('server-timing'));
    const entries = performance.getEntriesByName(
      new URL(url, location.href).href
    ) as PerformanceResourceTiming[];
    const entry = entries[entries.length - 1];
    performance.clearResourceTimings();
    timing.value = {
      roundTripMs,
      calcMs: serverTiming.calc ?? data.calcMs,
      serverTotalMs: serverTiming.total,
      rawBytes: new Blob([text]).size,
      transferBytes: entry?.transferSize || undefined,
      encodedBytes: entry?.encodedBodySize || undefined,
      contentEncoding: response.headers.get('content-encoding') ?? undefined
    };
    roundTrips.value = [...roundTrips.value, roundTripMs].slice(-20);
    result.value = data;
    error.value = undefined;
  } catch (err) {
    if ((err as Error).name === 'AbortError') return;
    if (seq === requestSeq) error.value = String(err);
  } finally {
    if (seq === requestSeq) loading.value = false;
  }
};

let debounce: ReturnType<typeof setTimeout> | undefined;
watch(income, () => {
  clearTimeout(debounce);
  debounce = setTimeout(calculate, 250);
});
watch([bfs, relationship, children], () => {
  clearTimeout(debounce);
  calculate();
});

onMounted(async () => {
  try {
    const response = await fetch('/api/tax-map/locations');
    const list = (await response.json()) as TaxMapLocations;
    locationsVersion.value = list.version;
    locations.value = list.bfs
      .map((BfsID, index) => ({
        index,
        BfsID,
        BfsName: list.name[index],
        Canton: list.canton[index]
      }))
      .sort((a, b) => a.BfsName.localeCompare(b.BfsName, 'de-CH'));
  } catch (err) {
    error.value = `Gemeinden: ${err}`;
  }
  calculate();
});
onBeforeUnmount(() => {
  clearTimeout(debounce);
  controller?.abort();
});

const statusText = computed(() => {
  const t = timing.value;
  if (!t) return loading.value ? 'lädt ...' : '';
  const transfer =
    t.transferBytes !== undefined
      ? `transfer ${t.transferBytes} B (encoded body ${t.encodedBytes ?? '-'} B)`
      : 'transfer size n/a';
  return [
    `${loading.value ? 'lädt ... | ' : ''}Round-trip ${ms(t.roundTripMs)} ms | Server calc ${ms(
      t.calcMs
    )} ms, total ${ms(t.serverTotalMs)} ms`,
    `Payload raw ${t.rawBytes} B | ${transfer} | content-encoding ${t.contentEncoding ?? 'none'}`
  ].join('\n');
});

const statsText = computed(() => {
  const list = roundTrips.value;
  if (!list.length) return '';
  const sorted = [...list].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return `Round-trips (letzte ${list.length}): last ${ms(list[list.length - 1])} | min ${ms(
    sorted[0]
  )} | median ${ms(median)} | max ${ms(sorted[sorted.length - 1])} ms`;
});

/** Municipalities in the order of the result columns (empty if the list is stale) */
const columns = computed(() => {
  const r = result.value;
  if (!r || r.version !== locationsVersion.value) return [];
  return [...locations.value].sort((a, b) => a.index - b.index);
});
const homeIndex = computed(() => homeLocation.value?.index ?? -1);

const summaryText = computed(() => {
  const r = result.value;
  if (!r) return '';
  const home = homeLocation.value;
  const i = homeIndex.value;
  return [
    `Jahr ${r.year}, Einkommen CHF ${chf(r.income)}, ${
      r.relationship === 'm' ? 'verheiratet' : 'ledig'
    }, ${r.children} Kinder`,
    `Bundessteuer: CHF ${chf(r.bund)}`,
    `Wohngemeinde ${home ? locationLabel(home) : r.home}: CHF ${chf(r.total[i])} total ` +
      `(Kanton ${chf(r.canton[i])}, Gemeinde ${chf(r.city[i])}, Kirche ${chf(
        r.church[i]
      )}, Personal ${chf(r.personal[i])}, Bund ${chf(r.bund)})`
  ].join('\n');
});

const tableText = computed(() => {
  const r = result.value;
  if (!r) return '';
  const homeTotal = r.total[homeIndex.value] ?? 0;
  const order = columns.value.map((_, i) => i).sort((a, b) => r.total[a] - r.total[b]);
  const header = `${'Rang'.padStart(5)}  ${'Gemeinde'.padEnd(32)} KT ${'Total'.padStart(
    10
  )} ${'Diff'.padStart(10)}`;
  const lines = order.map((i, rank) => {
    const l = columns.value[i];
    const diff = r.total[i] - homeTotal;
    const mark = l.BfsID === r.home ? '  <== Wohngemeinde' : '';
    return `${String(rank + 1).padStart(5)}  ${l.BfsName.slice(0, 32).padEnd(32)} ${l.Canton.padEnd(
      2
    )} ${chf(r.total[i]).padStart(10)} ${((diff > 0 ? '+' : '') + chf(diff)).padStart(10)}${mark}`;
  });
  return [header, ...lines].join('\n');
});
</script>
