<template>
  <KarteInfo
    :label="label ?? `So rechnet der Kanton ${name}`"
    :title="`So rechnet ${name}`"
    class="kmethod"
  >
    <span class="ktag">{{ method[0] }}</span>
    <p>{{ method[1] }}</p>
    <p>Kanton und Gemeinde rechnen diesen Betrag mit ihrem Steuerfuss hoch.</p>
    <!-- Schwyz: the law in force is shown, the canton still assesses with the former tariff -->
    <p v-if="canton === PROVISIONAL_CANTON" class="kwarn">
      <b>Noch offen:</b> Gegen den neuen Höchstsatz von 1,5 % läuft eine Beschwerde am
      Bundesgericht. Bis zum Entscheid veranlagt Schwyz nach altem Tarif (höchstens 2,5 %) und
      korrigiert danach. Wir zeigen das geltende Gesetz.
    </p>
  </KarteInfo>
</template>

<script setup lang="ts">
import { capitalMethods, PROVISIONAL_CANTON } from '~/lib/steuerkarte/capital';
import { cantonName } from '~/lib/steuerkarte/cantons';

/** How a canton taxes pension capital: the rule in one sentence, behind an info button */
const props = defineProps<{ canton: string; label?: string }>();
const name = computed(() => cantonName(props.canton));
const method = computed(() => capitalMethods[props.canton] ?? ['', '']);
</script>
