<script setup lang="ts">
const isAdmin = ref(false);
onMounted(async () => {
  isAdmin.value = await $fetch('/api/admin/session')
    .then((session) => session.admin)
    .catch(() => false);
});
</script>

<template>
  <div>
    <!-- layouts: karte (Steuerkarte, Datenschutz) and default (calculator, POC, admin) -->
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <LazyCommentsCommentLayer v-if="isAdmin" />
  </div>
</template>
