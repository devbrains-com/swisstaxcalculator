import type { CommentAnchor } from './threads';

export const fingerprint = (el: Element) => {
  const words =
    el.getAttribute('aria-label') ||
    el.getAttribute('alt') ||
    el.getAttribute('title') ||
    el.textContent ||
    '';
  return [el.localName, words.trim().replace(/\s+/g, ' ').slice(0, 150)]
    .filter(Boolean)
    .join(' · ');
};
export const label = (el: Element) => {
  const signature = fingerprint(el);
  // Keep the previous label format for anchors saved before fingerprints existed.
  return signature.slice(0, el.localName.length + ' · '.length + 64);
};

export function selector(el: Element) {
  const parts: string[] = [];
  let node: Element | null = el;
  while (node) {
    const candidates = node.id ? ['#' + CSS.escape(node.id)] : [];
    for (const attr of ['data-comment-anchor', 'data-testid']) {
      const value = node.getAttribute(attr);
      if (value) candidates.push('[' + attr + '="' + CSS.escape(value) + '"]');
    }
    const stable = candidates.find(
      (candidate) => document.querySelectorAll(candidate).length === 1
    );
    if (stable) {
      parts.unshift(stable);
      break;
    }
    const parent: Element | null = node.parentElement;
    const index = parent ? Array.prototype.indexOf.call(parent.children, node) + 1 : 1;
    parts.unshift(CSS.escape(node.localName) + ':nth-child(' + index + ')');
    node = parent;
  }
  return parts.join(' > ');
}
export function resolveAnchor(anchor: CommentAnchor): Element | null {
  try {
    const el = document.querySelector(anchor.selector);
    if (!el || el.closest('[data-page-comments]')) return null;
    const matches = anchor.fingerprint
      ? fingerprint(el) === anchor.fingerprint
      : label(el) === anchor.label;
    return matches ? el : null;
  } catch {
    return null;
  }
}
