<script setup lang="ts">
useSeoMeta({ title: 'Admin · Steuerkarte', robots: 'noindex, nofollow' });
const token = ref('');
const busy = ref(false);
const notice = ref('');
const { data: session } = await useFetch('/api/admin/session', { server: false });
async function submit() {
  if (busy.value) return;
  busy.value = true;
  notice.value = '';
  try {
    if (session.value?.admin) await $fetch('/api/admin/logout', { method: 'POST' });
    else await $fetch('/api/admin/login', { method: 'POST', body: { token: token.value } });
    window.location.replace('/');
  } catch (error) {
    notice.value =
      (error as { statusCode?: number }).statusCode === 429
        ? 'Zu viele Versuche. Warte eine Minute und versuch es erneut.'
        : 'Anfrage fehlgeschlagen. Prüfe dein Passwort und versuch es erneut.';
  } finally {
    token.value = '';
    busy.value = false;
  }
}
</script>
<template>
  <main
    class="mx-auto mt-16 max-w-sm rounded-xl border border-stone-300 bg-white p-6 text-stone-900 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
  >
    <h1 class="mb-4 text-2xl font-semibold">Admin-Zugang</h1>
    <form method="post" @submit.prevent="submit">
      <label v-if="!session?.admin" class="block text-sm font-medium">
        Passwort
        <input
          v-model="token"
          type="password"
          autocomplete="current-password"
          required
          class="my-2 w-full rounded-lg border-stone-400 dark:bg-stone-800"
        />
      </label>
      <p v-if="notice" role="alert" class="my-2 text-sm">{{ notice }}</p>
      <button
        :disabled="busy || !session"
        class="mt-2 rounded-lg bg-teal-800 px-4 py-2 font-semibold text-white disabled:opacity-50"
      >
        {{ session?.admin ? 'Abmelden' : 'Anmelden' }}
      </button>
    </form>
  </main>
</template>
