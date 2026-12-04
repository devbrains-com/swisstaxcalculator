<template>
  <figure class="curve">
    <ul class="curve-legend" aria-hidden="true">
      <li v-for="line in lines" :key="line.key">
        <svg width="22" height="8" viewBox="0 0 22 8">
          <line
            x1="1"
            y1="4"
            x2="21"
            y2="4"
            :stroke="line.color"
            :stroke-width="line.width ?? 2"
            :stroke-dasharray="line.dash ? '4 3' : undefined"
            stroke-linecap="round"
          />
        </svg>
        {{ line.label }}
      </li>
    </ul>
    <svg
      ref="svg"
      class="curve-plot"
      :viewBox="`0 0 ${W} ${H}`"
      role="img"
      :aria-label="summary"
      @pointermove="onMove"
      @pointerdown="onMove"
      @pointerleave="probe = undefined"
    >
      <!-- grid and axes -->
      <g class="grid">
        <template v-for="tick in yTicks" :key="`y${tick}`">
          <line :x1="L" :x2="W - R" :y1="y(tick)" :y2="y(tick)" :class="{ zero: tick === 0 }" />
          <text :x="L - 6" :y="y(tick) + 3.5" text-anchor="end">{{ percent(tick, 0) }} %</text>
        </template>
        <template v-for="tick in xTicks" :key="`x${tick}`">
          <line :x1="x(tick)" :x2="x(tick)" :y1="H - B" :y2="H - B + 4" class="zero" />
          <text :x="x(tick)" :y="H - B + 16" :text-anchor="tick === maxIncome ? 'end' : 'middle'">
            {{ shortChf(tick) }}
          </text>
        </template>
      </g>
      <!-- own income -->
      <g v-if="income > 0 && income <= maxIncome" class="own">
        <line :x1="x(income)" :x2="x(income)" :y1="T - 4" :y2="H - B" />
        <text :x="ownLabelX" :y="T - 8" :text-anchor="ownAnchor">Dein Lohn</text>
      </g>
      <!-- lines -->
      <path
        v-for="line in lines"
        :key="line.key"
        :d="path(line.points)"
        fill="none"
        :stroke="line.color"
        :stroke-width="line.width ?? 2"
        :stroke-dasharray="line.dash ? '4 3' : undefined"
        stroke-linejoin="round"
        stroke-linecap="round"
      />
      <!-- values at the own income, or at the pointer -->
      <g v-if="at !== undefined">
        <line
          v-if="probe !== undefined"
          class="probe"
          :x1="x(at)"
          :x2="x(at)"
          :y1="T"
          :y2="H - B"
        />
        <circle
          v-for="line in lines"
          :key="line.key"
          :cx="x(at)"
          :cy="y(rateAt(line.points, at))"
          r="3.5"
          :fill="line.color"
          class="dot"
        />
      </g>
    </svg>
    <figcaption class="curve-read num" aria-live="off">
      <span class="at">Bei CHF {{ chf(at ?? income) }}</span>
      <span v-for="line in lines" :key="line.key"
        ><i :style="{ background: line.color }" />{{ line.short ?? line.label }}
        <b>{{ percent(rateAt(line.points, at ?? income)) }} %</b></span
      >
    </figcaption>
  </figure>
</template>

<script setup lang="ts">
import { percent, rateAt, rateAxis, shortChf } from '~/lib/steuerkarte/detail';
import type { RatePoint } from '~/lib/steuerkarte/detail';
import { chf } from '~/lib/steuerkarte/format';

export interface CurveLine {
  key: string;
  label: string;
  /** Short label of the readout below the chart */
  short?: string;
  points: RatePoint[];
  color: string;
  dash?: boolean;
  width?: number;
}

/**
 * Tax rates over the gross income as lines. The values at the own income are shown below the
 * chart; moving the pointer (or a finger) over the chart reads any other income. The lines carry
 * the exactly calculated value at the own income as one of their points (withSample), so the
 * marker and the readout show the same numbers as the texts around the chart.
 */
const props = defineProps<{ lines: CurveLine[]; income: number; maxIncome: number }>();

const W = 380;
const H = 200;
const L = 40;
const R = 10;
const T = 22;
const B = 24;

const svg = ref<SVGSVGElement>();
const probe = ref<number>();

// the axis starts at zero and goes below it where taxes are a refund (negative rates)
const axis = computed(() =>
  rateAxis(props.lines.flatMap((line) => line.points.map((point) => point.rate)))
);
const x = (income: number) => L + (income / props.maxIncome) * (W - L - R);
const y = (rate: number) => {
  const { min, max } = axis.value;
  return H - B - ((Math.min(max, Math.max(min, rate)) - min) / (max - min)) * (H - T - B);
};
const yTicks = computed(() => axis.value.ticks);
const xTicks = computed(() => [0.25, 0.5, 0.75, 1].map((f) => f * props.maxIncome));
const path = (points: RatePoint[]) =>
  points
    .map((p, i) => `${i ? 'L' : 'M'}${x(p.income).toFixed(1)} ${y(p.rate).toFixed(1)}`)
    .join('');

const at = computed(
  () =>
    probe.value ?? (props.income > 0 && props.income <= props.maxIncome ? props.income : undefined)
);
const ownAnchor = computed(() =>
  x(props.income) > W - 70 ? 'end' : x(props.income) < L + 30 ? 'start' : 'middle'
);
const ownLabelX = computed(
  () => x(props.income) + (ownAnchor.value === 'end' ? 3 : ownAnchor.value === 'start' ? -3 : 0)
);

const onMove = (event: PointerEvent) => {
  const box = svg.value?.getBoundingClientRect();
  if (!box) return;
  const px = ((event.clientX - box.left) / box.width) * W;
  const income = ((px - L) / (W - L - R)) * props.maxIncome;
  const first = props.lines[0]?.points[0]?.income ?? 0;
  probe.value = Math.round(Math.min(props.maxIncome, Math.max(first, income)) / 1000) * 1000;
};

const summary = computed(
  () =>
    `Steuersätze über dem Bruttolohn bis CHF ${chf(props.maxIncome)}. Bei CHF ${chf(props.income)}: ` +
    props.lines
      .map((line) => `${line.label} ${percent(rateAt(line.points, props.income))} Prozent`)
      .join(', ')
);
</script>
