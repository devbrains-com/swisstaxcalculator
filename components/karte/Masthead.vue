<template>
  <!-- small screens: the maps as a strip above the sticky bar of the page -->
  <nav class="mtabs" :class="{ full: !slim }" aria-label="Karten">
    <!-- the map pages: brand and theme up here, the bar below holds only the home input -->
    <NuxtLink v-if="!slim" class="mbrand" to="/" aria-label="Steuerkarte Schweiz">
      <KarteMark class="brandmark" />
    </NuxtLink>
    <component
      :is="tab.current ? 'a' : NuxtLink"
      v-for="tab in tabs"
      :key="tab.key"
      v-bind="tab.current ? { href: tab.to.path } : { to: tab.to }"
      :aria-current="tab.current ? 'page' : undefined"
      :aria-label="tab.label"
      @click="onTab($event, tab.current)"
    >
      <KarteIcon :name="tab.icon" />{{ tab.short }}
    </component>
    <KarteThemeButton v-if="!slim" />
  </nav>
  <header class="mast" :class="{ slim }">
    <div class="wrap">
      <div class="top">
        <NuxtLink class="brand" to="/">
          <KarteMark />
          Steuerkarte Schweiz
        </NuxtLink>
        <!-- one product, several maps: residence and civil status go along (see pageLinks) -->
        <nav class="modes" aria-label="Karten">
          <component
            :is="tab.current ? 'a' : NuxtLink"
            v-for="tab in tabs"
            :key="tab.key"
            v-bind="tab.current ? { href: tab.to.path } : { to: tab.to }"
            :aria-current="tab.current ? 'page' : undefined"
            :title="tab.current || !store ? undefined : tab.title"
            @click="onTab($event, tab.current)"
          >
            <KarteIcon :name="tab.icon" />{{ tab.label }}
          </component>
        </nav>
        <nav class="pages" aria-label="Seiten">
          <NuxtLink to="/datenschutz#methodik">Methodik</NuxtLink>
          <NuxtLink to="/datenschutz">Datenschutz</NuxtLink>
          <NuxtLink :to="store?.calculatorLink.value ?? '/rechner'">Detaillierter Rechner</NuxtLink>
          <KarteThemeButton />
        </nav>
      </div>
      <slot />
    </div>
  </header>
</template>

<script setup lang="ts">
import { NuxtLink } from '#components';

defineProps<{ slim?: boolean }>();

/**
 * The masthead of the map pages and the text pages. The maps (income, capital withdrawal,
 * marriage penalty, year comparison, imputed rental value) are tabs right after the brand; the map
 * page provides where they lead (text pages have no store: the plain addresses). Small screens
 * show their short names: five tabs next to the brand and the theme button at 390px.
 */
const store = useOptionalMapStore();

const tabs = computed(() => {
  const links = store?.pageLinks.value;
  return [
    {
      key: 'income',
      label: 'Einkommen',
      short: 'Einkommen',
      icon: 'wage',
      title: 'Zur Einkommenskarte: Wohnort und Zivilstand bleiben',
      to: links?.income ?? { path: '/' },
      current: store?.kind === 'income'
    },
    {
      key: 'capital',
      label: 'Kapitalbezug',
      short: 'Kapital',
      icon: 'nest',
      title: 'Zum Kapitalbezug: Wohnort und Zivilstand bleiben',
      to: links?.capital ?? { path: '/kapitalbezug' },
      current: store?.kind === 'capital'
    },
    {
      key: 'marriage',
      label: 'Heiratsstrafe',
      short: 'Heirat',
      icon: 'rings',
      title: 'Zur Heiratsstrafe: Wohnort und Kinder bleiben',
      to: links?.marriage ?? { path: '/heirat' },
      current: store?.kind === 'marriage'
    },
    {
      key: 'years',
      label: 'Jahresvergleich',
      short: 'Jahre',
      icon: 'years',
      title: 'Zum Jahresvergleich: Wohnort und Haushalt bleiben',
      to: links?.years ?? { path: '/jahresvergleich' },
      current: store?.kind === 'years'
    },
    {
      key: 'reform',
      label: 'Eigenmietwert',
      short: 'Eigenheim',
      icon: 'house',
      title: 'Zum Eigenmietwert: Wohnort und Haushalt bleiben',
      to: links?.reform ?? { path: '/eigenmietwert' },
      current: store?.kind === 'reform'
    }
  ] as const;
});
/** The tab of the page itself stays where it is (its address holds the inputs) */
const onTab = (event: Event, current: boolean) => {
  if (current) event.preventDefault();
};
</script>
