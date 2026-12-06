import { CAPITAL_STATE_PARAMS } from './capital';
import { MARRIAGE_STATE_PARAMS } from './marriage';
import { CAPITAL_STORAGE_KEY, MARRIAGE_STORAGE_KEY, STATE_PARAMS, STORAGE_KEY } from './storage';

/*
 * Scripts that run before the first paint of a map page the server rendered (layouts/karte.vue),
 * so that the first frame already has the layout of the restored state. Each one must not
 * depend on anything else and fails silently. See docs/steuerkarte.md, «Reload».
 */

/** Attribute of <html>: the map view the page will show (g, k) until the page is mounted */
export const VIEW_ATTR = 'data-sk-view';

/**
 * The view of the map switch before mounting: by the rules of the restore, a link (an address
 * with inputs) names it or leaves the default, else the stored inputs; the default is the cantons
 * on small screens and the municipalities on wide ones.
 */
export const viewBootScript = `(function(){try{var c=/^\\/kapitalbezug/.test(location.pathname),h=/^\\/heirat/.test(location.pathname),q=new URLSearchParams(location.search),p=c?${JSON.stringify(CAPITAL_STATE_PARAMS)}:h?${JSON.stringify(MARRIAGE_STATE_PARAMS)}:${JSON.stringify(STATE_PARAMS)},v=q.get('view');if(v!=='g'&&v!=='k'){v=null;if(!p.some(function(n){return q.has(n)})){var s=JSON.parse(localStorage.getItem(c?'${CAPITAL_STORAGE_KEY}':h?'${MARRIAGE_STORAGE_KEY}':'${STORAGE_KEY}'));if(h&&s)s=s.fields;if(s&&(s.view==='g'||s.view==='k'))v=s.view}}if(!v)v=matchMedia('(max-width: 760px)').matches?'k':'g';document.documentElement.setAttribute('${VIEW_ATTR}',v)}catch(e){}})()`;

/**
 * Height the calculation table had for the same inputs (last load), as `--sk-ledger-h` on <html>:
 * its placeholder reserves it until the table is there. Kept in the session storage per page,
 * layout (small or wide) and address, so it belongs to exactly these inputs.
 */
export const LAYOUT_KEY = 'sk-layout-v1';
/** The key of the current page and layout in the stored layout */
export const layoutKey = () =>
  `${window.matchMedia('(max-width: 760px)').matches ? 'm' : 'w'}${window.innerWidth}${location.pathname}`;

export const ledgerBootScript = `(function(){try{var l=JSON.parse(sessionStorage.getItem('${LAYOUT_KEY}')||'{}'),k=(matchMedia('(max-width: 760px)').matches?'m':'w')+innerWidth+location.pathname,e=l[k];if(e&&e.h>0)document.documentElement.style.setProperty('--sk-ledger-h',e.h+'px')}catch(e){}})()`;

/**
 * A reload keeps the scroll position. The router of the app handles the position of the history
 * itself (scrollRestoration "manual" once it navigated), so the browser does not restore it on a
 * reload: the position is kept in the session storage when the page is left and set here, at the
 * end of the body the server rendered, before the app starts. The layout is final by then (the
 * skeletons reserve the heights of the restored state), so nothing moves afterwards.
 */
export const scrollBootScript = `(function(){try{var n=performance.getEntriesByType('navigation')[0];if(!n||n.type!=='reload')return;var l=JSON.parse(sessionStorage.getItem('${LAYOUT_KEY}')||'{}'),e=l[(matchMedia('(max-width: 760px)').matches?'m':'w')+innerWidth+location.pathname];if(e&&e.y>0){if('scrollRestoration' in history)history.scrollRestoration='manual';scrollTo(0,e.y)}}catch(e){}})()`;

type LayoutEntry = { h?: number; y?: number };

/** Notes the layout of this page for the next load (when the page is left, and when the table changes) */
export const noteLayout = (entry: LayoutEntry) => {
  try {
    const all = JSON.parse(window.sessionStorage.getItem(LAYOUT_KEY) || '{}') as Record<
      string,
      LayoutEntry
    >;
    const key = layoutKey();
    all[key] = { ...all[key], ...entry };
    window.sessionStorage.setItem(LAYOUT_KEY, JSON.stringify(all));
  } catch {
    // no session storage: the next load starts at the top, with the default placeholder
  }
};
