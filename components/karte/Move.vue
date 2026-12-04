<template>
  <Teleport v-if="active" :to="to"><slot /></Teleport>
  <slot v-else />
</template>

<script setup lang="ts">
/**
 * Renders its content in place or, while `active`, inside another element (the sheets of small
 * screens live in #sk-overlays).
 *
 * Not a `<Teleport disabled>`: a disabled Teleport that is hydrated from the server's HTML takes
 * the first nodes of its target for its own anchors. Leaving the page then removes those nodes,
 * fails on the missing one, and the navigation never finishes (the address changes, the page
 * stays). Here the Teleport only exists while it is active, and is always mounted on the client.
 */
defineProps<{ to: string; active: boolean }>();
</script>
