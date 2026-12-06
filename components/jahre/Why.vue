<template>
  <!-- why the taxes changed: the parts of the change, the largest first, and what is behind -->
  <div class="why" :class="{ old: old || stale, wide }">
    <!-- the card: what to know about the earlier year, right below the table it qualifies -->
    <ul v-if="!wide && notes.length" class="why-notes first">
      <li v-for="note in notes" :key="note">{{ note }}</li>
    </ul>
    <div class="why-head">
      <span class="micro">Warum</span>
      <KarteInfo label="Erklärung: Warum sich die Steuern ändern" title="Warum">
        <dl>
          <dt>Steuerfuss</dt>
          <dd>Kanton, Gemeinde oder Kirche haben ihren Steuerfuss geändert.</dd>
          <dt>Tarif</dt>
          <dd>
            Andere Steuer auf dasselbe steuerbare Einkommen: der Steuertarif, sein Ausgleich der
            kalten Progression und die Regeln zum Steuerbetrag, beim Bund etwa die Ermässigung pro
            Kind.
          </dd>
          <dt>Abzüge</dt>
          <dd>
            Anderes steuerbares Einkommen bei gleichem Lohn: Abzüge, Sozialabgaben, Pensionskasse.
          </dd>
          <dt>Kinder-Gutschrift</dt>
          <dd>Gutschrift pro Kind in den Kantonen, die eine kennen.</dd>
        </dl>
        <p style="margin-top: 8px">
          Die Teile beeinflussen sich gegenseitig. Jeder ist über alle Reihenfolgen gemittelt,
          zusammen ergeben sie die Differenz.
        </p>
      </KarteInfo>
    </div>
    <ul v-if="detail && lines.length" class="why-list">
      <li v-for="line in lines" :key="line.key">
        <b>{{ line.label }}</b>
        <span class="num" :class="side(line.amount)">{{ signed(line.amount) }}</span>
        <small v-if="line.notes.length">{{ line.notes.join(' · ') }}</small>
      </li>
    </ul>
    <p v-else-if="detail" class="why-none">Gleiche Steuern in beiden Jahren.</p>
    <p v-else-if="failed" class="why-none">
      Die Gründe sind gerade nicht erreichbar.
      <button type="button" @click="retry()">Nochmals versuchen</button>
    </p>
    <!-- on its way: two lines, the usual number of reasons -->
    <div v-else class="why-wait" aria-hidden="true">
      <span class="sk-line" style="width: 100%" />
      <span class="sk-line" style="width: 72%" />
    </div>
    <ul v-if="wide && notes.length" class="why-notes">
      <li v-for="note in notes" :key="note">{{ note }}</li>
    </ul>
    <p v-if="wide && detail && taxableChanged" class="why-base num">
      Steuerbares Einkommen Kanton: {{ detail.from }} CHF {{ chf(detail.taxable.canton.from) }},
      {{ detail.year }} CHF {{ chf(detail.taxable.canton.to) }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { cantonName } from '~/lib/steuerkarte/cantons';
import { chf, signed } from '~/lib/steuerkarte/format';
import { driverLines, originNotes } from '~/lib/steuerkarte/years';

/**
 * Why the taxes of a municipality changed between the two years: multipliers, tariff, deductions
 * (POST /api/year-map/detail), in a few words each, and what to know about the municipality
 * itself (a merger, received territory, a record of the source that is out of date).
 */
const props = defineProps<{ bfs: number; wide?: boolean }>();
const store = useYearMapStore();
const { detail, old, failed, retry } = useYearDetail(() => props.bfs);
/** The numbers of the card are a previous result: the reasons are dimmed with them */
const stale = computed(() => store.stale.value);

const target = computed(() => {
  const list = store.locations.value;
  const index = list?.indexByBfs.get(props.bfs);
  return index === undefined || !list
    ? undefined
    : { name: list.name[index], canton: list.canton[index] };
});
const lines = computed(() => (detail.value ? driverLines(detail.value, target.value?.canton) : []));
const notes = computed(() =>
  detail.value ? originNotes(detail.value, target.value, cantonName) : []
);
const taxableChanged = computed(
  () => detail.value && detail.value.taxable.canton.from !== detail.value.taxable.canton.to
);
const side = (amount: number) => (amount > 0 ? 'more' : amount < 0 ? 'less' : 'zero');
</script>
