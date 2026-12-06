<template>
  <!-- the home of the map: the two amounts that decide, the rest is in «Mehr Angaben» -->
  <div class="rhome" role="group" aria-labelledby="sk-rhome-title">
    <div class="rhome-head">
      <span id="sk-rhome-title" class="micro">Dein Eigenheim</span>
      <span v-if="store.example.value" class="src est tag">Beispiel</span>
      <KarteInfo label="Erklärung: Dein Eigenheim" title="Dein Eigenheim">
        <p>
          Eigenmietwert und Schuldzinsen stehen in deiner Steuererklärung oder Veranlagung. Ohne
          Eingabe rechnet die Karte mit einem Beispiel: Eigenmietwert CHF
          {{ chf(exampleHome.rentalValue) }}, Hypothek CHF {{ chf(exampleHome.mortgage ?? 0) }} zu
          1,5 %, Steuerwert CHF {{ chf(exampleHome.value ?? 0) }}.
        </p>
        <p>
          Unterhalt (ohne Eingabe gilt heute die Pauschale), Baujahr, Steuerwert und Hypothek
          ergänzt du unter «Mehr Angaben».
        </p>
        <p>
          Wir rechnen in jeder Gemeinde mit denselben Werten. Jeder Kanton schätzt den Eigenmietwert
          anders: Der Vergleich stimmt im Groben.
        </p>
      </KarteInfo>
    </div>
    <div class="rhome-fields">
      <div class="field">
        <label class="micro" for="sk-r-emw">Eigenmietwert pro Jahr</label>
        <KarteAmount
          id="sk-r-emw"
          :model-value="entered.rentalValue"
          :max="limits.rentalValue"
          :placeholder="chf(exampleHome.rentalValue)"
          estimated
          @update:model-value="store.patchHome({ rentalValue: $event })"
        />
      </div>
      <div class="field">
        <label class="micro" for="sk-r-zins">Schuldzinsen pro Jahr</label>
        <KarteAmount
          id="sk-r-zins"
          :model-value="entered.interest"
          :max="limits.interest"
          :placeholder="store.example.value ? chf(exampleHome.interest ?? 0) : '0'"
          :estimated="store.example.value && !pending"
          :class="{ waits: pending && entered.interest !== undefined }"
          :describedby="pending && entered.interest !== undefined ? 'sk-rhome-pending' : undefined"
          @update:model-value="store.patchHome({ interest: $event })"
        />
      </div>
    </div>
    <!-- amounts without the imputed rental value: they wait, the example is calculated -->
    <p v-if="pending" id="sk-rhome-pending" class="rhome-pending" role="status">
      {{ pendingHomeText() }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { exampleHome } from '~/lib/taxes/homeReform';
import { taxMapLimits as limits } from '~/lib/taxes/taxMapInput';
import { chf } from '~/lib/steuerkarte/format';
import { pendingHome, pendingHomeText } from '~/lib/steuerkarte/reform';

/**
 * The home in the hero of the map of the imputed rental value: its imputed rental value and its
 * debt interest, the same fields as in «Mehr Angaben» (the own home of the household, shared with
 * the income map). While no imputed rental value is entered the example home is calculated; other
 * amounts entered meanwhile wait and are marked as waiting, with the example amounts named.
 */
const store = useReformMapStore();
const entered = computed(() => store.more.value.home ?? {});
/** Amounts are entered, the imputed rental value is not: they do not count yet */
const pending = computed(() => pendingHome(store.more.value.home));
</script>
