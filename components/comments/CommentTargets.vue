<script setup lang="ts">
import type { CommentAnchor, PageComment } from '~/lib/comments/threads';

const props = defineProps<{ picking: boolean; roots: PageComment[] }>();
const emit = defineEmits<{
  pick: [anchor: CommentAnchor];
  open: [id: number];
}>();

const target = shallowRef<Element>();
const revision = ref(0);
let frame = 0;
const update = () => {
  if (!frame)
    frame = requestAnimationFrame(() => {
      frame = 0;
      revision.value++;
    });
};
const bounds = computed(() => {
  void revision.value;
  return props.picking ? target.value?.getBoundingClientRect() : undefined;
});
const label = (el: Element) => {
  const words =
    el.getAttribute('aria-label') ||
    el.getAttribute('alt') ||
    el.getAttribute('title') ||
    el.textContent ||
    '';
  return [el.localName, words.trim().replace(/\s+/g, ' ').slice(0, 64)].filter(Boolean).join(' · ');
};
function selector(el: Element) {
  const parts: string[] = [];
  let node: Element | null = el;
  while (node) {
    if (node.id && document.getElementById(node.id) === node) {
      parts.unshift('#' + CSS.escape(node.id));
      break;
    }
    const parent: Element | null = node.parentElement;
    const index = parent ? Array.prototype.indexOf.call(parent.children, node) + 1 : 1;
    parts.unshift(CSS.escape(node.localName) + ':nth-child(' + index + ')');
    node = parent;
  }
  return parts.join(' > ');
}
function atPoint(event: MouseEvent) {
  return document
    .elementsFromPoint(event.clientX, event.clientY)
    .find((el) => !el.closest('[data-page-comments]'));
}
function pick(event: MouseEvent) {
  const el = atPoint(event);
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const fraction = (n: number, size: number) => Math.min(1, Math.max(0, n / (size || 1)));
  emit('pick', {
    selector: selector(el),
    label: label(el),
    x: fraction(event.clientX - rect.left, rect.width),
    y: fraction(event.clientY - rect.top, rect.height),
    viewport: { width: innerWidth, height: innerHeight }
  });
  target.value = undefined;
}
const pins = computed(() => {
  void revision.value;
  return props.roots.flatMap((root) => {
    if (!root.anchor) return [];
    let el: Element | null;
    try {
      el = document.querySelector(root.anchor.selector);
    } catch {
      return [];
    }
    if (!el) return [];
    const r = el.getBoundingClientRect();
    const x = r.left + r.width * root.anchor.x;
    const y = r.top + r.height * root.anchor.y;
    if (!r.width || !r.height || x < 0 || y < 0 || x > innerWidth || y > innerHeight) return [];
    const under = document
      .elementsFromPoint(x, y)
      .find((node) => !node.closest('[data-page-comments]'));
    if (!under || !(el.contains(under) || under.contains(el))) return [];
    return [{ root, x, y }];
  });
});
let resize: ResizeObserver;
let mutation: MutationObserver;
onMounted(() => {
  window.addEventListener('scroll', update, true);
  window.addEventListener('resize', update);
  resize = new ResizeObserver(update);
  resize.observe(document.body);
  mutation = new MutationObserver((records) => {
    if (
      records.some((r) => r.target instanceof Element && !r.target.closest('[data-page-comments]'))
    )
      update();
  });
  mutation.observe(document.body, { subtree: true, childList: true, attributes: true });
  update();
});
onBeforeUnmount(() => {
  window.removeEventListener('scroll', update, true);
  window.removeEventListener('resize', update);
  resize.disconnect();
  mutation.disconnect();
  cancelAnimationFrame(frame);
});
</script>
<template>
  <div
    v-if="picking"
    class="pointer-events-auto fixed inset-0 cursor-crosshair"
    @pointermove="target = atPoint($event)"
    @pointerleave="target = undefined"
    @click.stop="pick"
  >
    <div
      v-if="bounds"
      class="pointer-events-none fixed rounded-sm border-2 border-teal-600 bg-teal-400/10"
      :style="{
        left: bounds.left + 'px',
        top: bounds.top + 'px',
        width: bounds.width + 'px',
        height: bounds.height + 'px'
      }"
    />
  </div>
  <template v-else>
    <button
      v-for="pin in pins"
      :key="pin.root.id"
      type="button"
      class="pin"
      :style="{ left: pin.x + 'px', top: pin.y + 'px' }"
      :title="pin.root.body"
      :aria-label="'Kommentar ' + pin.root.id + ' öffnen'"
      @click="emit('open', pin.root.id)"
    >
      {{ pin.root.id }}
    </button>
  </template>
</template>
<style scoped>
.pin {
  @apply pointer-events-auto fixed flex h-7 min-w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-teal-800 px-1.5 text-xs font-bold text-white shadow-md;
}
</style>
