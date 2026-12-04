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
    <NuxtPage />
    <LazyCommentsCommentLayer v-if="isAdmin" />
  </div>
</template>
