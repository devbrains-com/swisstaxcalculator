<script setup lang="ts">
import {
  buildThreads,
  stages,
  type CommentAnchor,
  type PageComment,
  type Stage
} from '~/lib/comments/threads';

const route = useRoute();
const enabled = ref(false);
const picking = ref(false);
const drawer = ref(false);
const comments = ref<PageComment[]>([]);
const draft = ref<CommentAnchor>();
const text = ref('');
const reply = reactive<Record<number, string>>({});
const busy = ref(false);
const notice = ref('');
const selected = ref<number>();
const stage = ref<Stage | ''>('');
const page = ref('@current');
const composer = ref<HTMLTextAreaElement>();
const detached = ref<number[]>([]);
const threads = computed(() => buildThreads(comments.value));
const pages = computed(() =>
  Array.from(new Set(threads.value.map((t) => t.root.page_path))).sort()
);
const scoped = computed(() =>
  threads.value.filter(
    (t) =>
      page.value === '@all' ||
      t.root.page_path === (page.value === '@current' ? route.path : page.value)
  )
);
const visible = computed(() =>
  scoped.value
    .filter((t) => !stage.value || t.stage === stage.value)
    .slice()
    .reverse()
);
const roots = computed(() =>
  threads.value.filter((t) => t.root.page_path === route.path).map((t) => t.root)
);

let generation = 0;
async function load() {
  const current = ++generation;
  try {
    const res = await $fetch<{ comments: PageComment[] }>('/api/admin/comments');
    if (current === generation) {
      comments.value = res.comments;
      notice.value = '';
    }
  } catch {
    if (current === generation) notice.value = 'Kommentare konnten nicht geladen werden.';
  }
}
async function act(action: () => Promise<void>) {
  if (busy.value) return;
  busy.value = true;
  try {
    await action();
    await load();
  } catch {
    notice.value = 'Änderung fehlgeschlagen. Bitte versuch es erneut.';
  } finally {
    busy.value = false;
  }
}
function open(id: number) {
  page.value = '@current';
  stage.value = '';
  drawer.value = true;
  selected.value = id;
  nextTick(() =>
    document.getElementById('page-comment-' + id)?.scrollIntoView({ block: 'nearest' })
  );
}
function toggle() {
  enabled.value = !enabled.value;
  drawer.value = enabled.value;
  picking.value = false;
  draft.value = undefined;
  if (enabled.value) void load();
}
function pick(anchor: CommentAnchor) {
  draft.value = anchor;
  picking.value = false;
  drawer.value = true;
  text.value = '';
  nextTick(() => composer.value?.focus());
}
function save() {
  const anchor = draft.value;
  if (!anchor || !text.value.trim()) return;
  void act(async () => {
    const root = await $fetch<PageComment>('/api/admin/comments', {
      method: 'POST',
      body: { page: route.path, body: text.value.trim(), anchor }
    });
    draft.value = undefined;
    text.value = '';
    open(root.id);
  });
}
function send(root: PageComment) {
  if (!reply[root.id]?.trim()) return;
  void act(async () => {
    await $fetch('/api/admin/comments', {
      method: 'POST',
      body: { page: root.page_path, parentId: root.id, body: reply[root.id] }
    });
    reply[root.id] = '';
  });
}
function changeStatus(root: PageComment) {
  void act(async () => {
    await $fetch('/api/admin/comments/' + root.id + '/status', {
      method: 'POST',
      body: { status: root.status === 'open' ? 'resolved' : 'open' }
    });
  });
}
function remove(id: number) {
  if (window.confirm('Diesen Kommentar mit seinen Antworten löschen?')) {
    void act(async () => {
      await $fetch('/api/admin/comments/' + id, { method: 'DELETE' });
    });
  }
}
function cancelPick() {
  picking.value = false;
  drawer.value = true;
}
function escape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || busy.value || !enabled.value) return;
  if (picking.value) cancelPick();
  else if (draft.value) draft.value = undefined;
  else toggle();
}
watch(
  () => route.path,
  () => {
    draft.value = undefined;
    picking.value = false;
    selected.value = undefined;
    page.value = '@current';
  }
);
let poll: ReturnType<typeof setInterval>;
onMounted(() => {
  window.addEventListener('keydown', escape);
  poll = setInterval(() => {
    if (enabled.value && !document.hidden && !busy.value) void load();
  }, 20000);
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', escape);
  clearInterval(poll);
});
</script>

<template>
  <Teleport to="body">
    <div data-page-comments class="comments">
      <CommentsCommentTargets
        v-if="enabled"
        :picking="picking"
        :roots="roots"
        @pick="pick"
        @open="open"
        @detached="detached = $event"
      />
      <aside v-if="enabled && drawer" class="drawer" aria-label="Seitenkommentare">
        <header class="flex items-center justify-between gap-3">
          <h2 class="m-0 text-xl font-semibold tracking-tight">Seitenkommentare</h2>
          <div class="flex">
            <button
              type="button"
              class="quiet"
              aria-label="Nur Pins anzeigen"
              title="Nur Pins anzeigen"
              @click="drawer = false"
            >
              −</button
            ><button type="button" class="quiet" aria-label="Kommentare schliessen" @click="toggle">
              Schliessen
            </button>
          </div>
        </header>
        <p v-if="notice" class="my-2 text-sm text-red-700 dark:text-red-300" role="alert">
          {{ notice }}
        </p>

        <form v-if="draft" class="mt-4" @submit.prevent="save">
          <label for="page-comment-draft" class="block break-words text-sm font-medium">{{
            draft.label
          }}</label>
          <textarea
            id="page-comment-draft"
            ref="composer"
            v-model="text"
            rows="4"
            maxlength="4000"
            placeholder="Was soll sich hier ändern?"
          />
          <div class="mt-2 flex justify-end gap-2">
            <button type="button" class="quiet" :disabled="busy" @click="draft = undefined">
              Abbrechen
            </button>
            <button class="primary" :disabled="busy || !text.trim()">Speichern</button>
          </div>
        </form>
        <template v-else>
          <div class="my-4 flex flex-wrap gap-2">
            <select v-model="page" aria-label="Seite filtern">
              <option value="@current">Diese Seite</option>
              <option value="@all">Alle Seiten</option>
              <option v-for="path in pages" :key="path" :value="path">{{ path }}</option>
            </select>
            <select v-model="stage" aria-label="Stand filtern">
              <option value="">Jeder Stand</option>
              <option v-for="(name, key) in stages" :key="key" :value="key">{{ name }}</option>
            </select>
          </div>
          <div class="list">
            <p
              v-if="!visible.length"
              class="py-5 text-center text-sm text-stone-500 dark:text-stone-300"
            >
              Hier gibt es noch keine Kommentare.
            </p>
            <article
              v-for="{ root, replies, stage: state } in visible"
              :id="'page-comment-' + root.id"
              :key="root.id"
              class="thread"
            >
              <button
                class="summary"
                :aria-expanded="selected === root.id"
                @click="selected = selected === root.id ? undefined : root.id"
              >
                <span class="flex flex-wrap items-baseline gap-2">
                  <b class="text-xs tabular-nums">#{{ root.id }}</b>
                  <span
                    v-if="root.page_path === route.path && detached.includes(root.id)"
                    class="badge"
                    title="Das ursprüngliche Element wurde verschoben oder geändert"
                    >Position geschätzt</span
                  >
                  <span class="badge" :data-stage="state">{{ stages[state] }}</span>
                  <span class="ml-auto text-xs text-stone-500 dark:text-stone-400"
                    >{{ replies.length }} Antw.</span
                  >
                </span>
                <small class="mt-2 block truncate text-stone-500 dark:text-stone-400"
                  >{{ root.page_path }} · {{ root.anchor?.label || 'Seite' }}</small
                >
                <span class="mt-1 block whitespace-pre-wrap break-words">{{ root.body }}</span>
              </button>
              <div v-if="selected === root.id" class="px-3 pb-3">
                <div
                  v-for="item in replies"
                  :key="item.id"
                  class="mb-3 border-l-2 border-stone-300 pl-3 dark:border-stone-600"
                >
                  <b class="text-xs">{{ item.author === 'agent' ? 'Agent' : 'Du' }}</b>
                  <p class="whitespace-pre-wrap break-words text-sm">{{ item.body }}</p>
                </div>
                <form @submit.prevent="send(root)">
                  <textarea
                    v-model="reply[root.id]"
                    rows="2"
                    maxlength="4000"
                    aria-label="Antwort"
                    placeholder="Antwort schreiben …"
                  />
                  <div class="flex flex-wrap items-center gap-1">
                    <button class="primary" :disabled="busy || !reply[root.id]?.trim()">
                      Senden
                    </button>
                    <button
                      type="button"
                      class="quiet"
                      :disabled="busy"
                      @click="changeStatus(root)"
                    >
                      {{ root.status === 'open' ? 'Erledigen' : 'Wieder öffnen' }}
                    </button>
                    <button
                      type="button"
                      class="quiet ml-auto"
                      :disabled="busy"
                      @click="remove(root.id)"
                    >
                      Löschen
                    </button>
                  </div>
                </form>
              </div>
            </article>
          </div>
          <footer class="pt-3">
            <button
              class="primary w-full"
              @click="
                picking = true;
                drawer = false;
              "
            >
              + Element kommentieren
            </button>
          </footer>
        </template>
      </aside>
      <button v-if="picking" class="launcher" @click="cancelPick">
        Element antippen · Abbrechen
      </button>
      <button
        v-else-if="!drawer"
        class="launcher"
        :aria-pressed="enabled"
        @click="enabled ? (drawer = true) : toggle()"
      >
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
        >
          <path d="M20 14a3 3 0 0 1-3 3H9l-5 4V6a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3Z" />
          <path d="M8 8h8M8 12h5" />
        </svg>
        Kommentare
      </button>
    </div>
  </Teleport>
</template>

<style scoped>
.comments {
  @apply pointer-events-none fixed inset-0 text-left font-sans text-sm font-normal text-stone-900 dark:text-stone-100;
  z-index: 2147483600;
}
.drawer,
.launcher {
  @apply pointer-events-auto fixed right-3 rounded-2xl shadow-2xl sm:right-6;
  /* --page-dock: height of a dock at the bottom of the page (Steuerkarte on small screens) */
  bottom: calc(max(1rem, env(safe-area-inset-bottom)) + var(--page-dock, 0px));
}
.drawer {
  @apply flex flex-col border border-stone-300 bg-stone-50 p-4 dark:border-stone-700 dark:bg-stone-900;
  left: 0.75rem;
  width: auto;
  max-height: min(78dvh, 46rem);
  overflow: auto;
}
@media (min-width: 640px) {
  .drawer {
    left: auto;
    width: 24rem;
  }
}
.launcher {
  @apply flex items-center gap-2 rounded-full bg-stone-900 px-4 py-2.5 font-semibold text-stone-50 dark:bg-stone-100 dark:text-stone-900;
}
.primary {
  @apply rounded-lg bg-teal-800 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-900 dark:bg-teal-200 dark:text-teal-950;
}
.quiet {
  @apply rounded-md px-2 py-2 text-xs font-medium text-stone-600 hover:bg-stone-200 dark:text-stone-300 dark:hover:bg-stone-700;
}
button:disabled {
  @apply cursor-default opacity-50;
}
.list {
  @apply min-h-0 overflow-y-auto overscroll-contain;
}
.thread {
  @apply mb-2 overflow-hidden rounded-xl border border-stone-200 bg-white dark:border-stone-700 dark:bg-stone-800;
}
.summary {
  @apply block w-full p-3 text-left;
}
.badge {
  @apply rounded px-1.5 py-0.5 text-xs font-medium bg-stone-100 text-stone-600 dark:bg-stone-700 dark:text-stone-200;
}
.badge[data-stage='question'],
.badge[data-stage='review'] {
  @apply bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100;
}
.badge[data-stage='done'] {
  @apply bg-teal-100 text-teal-900 dark:bg-teal-950 dark:text-teal-100;
}
select,
textarea {
  @apply rounded-lg border-stone-300 bg-white text-sm text-stone-900 dark:border-stone-600 dark:bg-stone-800 dark:text-stone-100;
}
select {
  @apply min-w-0 flex-1;
}
textarea {
  @apply my-2 block w-full resize-y;
}
</style>
