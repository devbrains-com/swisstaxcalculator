<template>
  <!-- the rows of the taxable income that change, today and after the reform -->
  <div class="why rrows" :class="{ old: old || stale, wide }">
    <div class="why-head">
      <span class="micro">Was sich ändert</span>
      <KarteInfo label="Erklärung: Was sich ändert" title="Was sich ändert">
        <dl>
          <dt>Eigenmietwert</dt>
          <dd>Zählt heute als Einkommen, ab {{ store.reformYear.value }} nicht mehr.</dd>
          <dt>Abzug Unterhalt</dt>
          <dd>
            Heute die tatsächlichen Kosten oder die Pauschale des Kantons, ab
            {{ store.reformYear.value }} keiner mehr.
          </dd>
          <dt>Abzug Schuldzinsen</dt>
          <dd>
            Fällt für das Eigenheim weg. Ersterwerber ziehen noch höchstens zehn Jahre einen
            begrenzten Betrag ab.
          </dd>
          <dt>Vermögenssteuer</dt>
          <dd>
            Steuerwert und Hypothek zählen wie heute. Im Kanton Bern kann die Vermögenssteuerbremse
            den Betrag ändern; mit weiterem Vermögen ist sie nicht berechnet, weil dessen Ertrag
            nicht bekannt ist.
          </dd>
          <dt>Übrige Abzüge</dt>
          <dd>Abzüge, die der Kanton nach der Höhe des Einkommens bemisst, ändern mit.</dd>
        </dl>
      </KarteInfo>
    </div>
    <table v-if="detail && lines.length > 1" class="htable ytable rtable num">
      <caption class="sr-only">
        Was sich am steuerbaren Einkommen ändert: heute, ab
        {{
          store.reformYear.value
        }}
      </caption>
      <thead>
        <tr>
          <td>CHF/Jahr</td>
          <th scope="col">Heute</th>
          <th scope="col">Ab {{ store.reformYear.value }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="line in lines" :key="line.key" :class="{ sum: line.key === 'taxable' }">
          <th scope="row">
            {{ line.label }}
            <small v-if="line.note">{{ line.note }}</small>
            <small v-if="line.bund" class="fed"
              >Bund: {{ chf(line.bund.today) }} → {{ chf(line.bund.after) }}</small
            >
          </th>
          <td>{{ chf(line.canton.today) }}</td>
          <td :class="side(line.effect)">{{ chf(line.canton.after) }}</td>
        </tr>
      </tbody>
    </table>
    <p v-else-if="detail" class="why-none">
      Für dieses Eigenheim ändert die Reform nichts: kein Eigenmietwert, kein Unterhalt, keine
      Schuldzinsen.
    </p>
    <p v-else-if="failed" class="why-none">
      Die Einzelheiten sind gerade nicht erreichbar.
      <button type="button" @click="retry()">Nochmals versuchen</button>
    </p>
    <!-- on its way: the usual number of rows -->
    <div v-else class="why-wait" aria-hidden="true">
      <span class="sk-line" style="width: 100%" />
      <span class="sk-line" style="width: 72%" />
      <span class="sk-line" style="width: 86%" />
    </div>
    <!-- the wealth tax and the brake of Bern: whenever there is a detail, whatever rows changed -->
    <p v-if="detail" class="why-base">
      <template v-if="wide && lines.length > 1"
        >Beträge des Kantons; wo der Bund andere hat, stehen sie darunter.
      </template>
      {{ wealthText }}.
    </p>
  </div>
</template>

<script setup lang="ts">
import { chf } from '~/lib/steuerkarte/format';
import { reformLines, wealthTaxText } from '~/lib/steuerkarte/reform';

/**
 * What the reform changes in a municipality (POST /api/reform-map/detail): the imputed rental
 * value, the deductions of the home and the taxable income they add up to, today and under the
 * rules of 2029.
 */
const props = defineProps<{ bfs: number; wide?: boolean }>();
const store = useReformMapStore();
const { detail, old, failed, retry } = useReformDetail(() => props.bfs);
/** The numbers of the card are a previous result: the rows are dimmed with them */
const stale = computed(() => store.stale.value);
const lines = computed(() =>
  detail.value ? reformLines(detail.value, store.compared.value?.firstBuyer) : []
);
const wealthText = computed(() => (detail.value ? wealthTaxText(detail.value) : ''));
/** The colour of what the row does to the taxes */
const side = (effect: number) => (effect > 0 ? 'more' : effect < 0 ? 'less' : 'zero');
</script>
