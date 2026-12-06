import { CAPITAL_HISTORY_TAG, CAPITAL_STATE_PARAMS } from './capital';
import { MARRIAGE_HISTORY_TAG, MARRIAGE_STATE_PARAMS } from './marriage';
import {
  CAPITAL_STORAGE_KEY,
  HISTORY_TAG,
  MARRIAGE_STORAGE_KEY,
  STATE_PARAMS,
  STORAGE_KEY,
  SUMMARY_ATTR
} from './storage';

/*
 * Scripts that run before the first paint of a map page the server rendered (layouts/karte.vue),
 * so that the first frame already has the layout of the restored state. Each one must not
 * depend on anything else and fails silently. See docs/steuerkarte.md, «Reload».
 */

/**
 * The page the address names, as the scripts tell them apart: `c` the capital map, `h` the
 * marriage map, else the income map. Each page has its own parameters, stored inputs and note in
 * the session history; a parameter of another page is not a link here (`?sort=` on the income map).
 * `j`: the year comparison and the map of the imputed rental value, maps of the household of the
 * income map (its parameters, stored inputs and note), without compared municipalities in their
 * summary.
 */
const pageOf = `c=/^\\/kapitalbezug/.test(location.pathname),h=/^\\/heirat/.test(location.pathname),j=/^\\/(jahresvergleich|eigenmietwert)/.test(location.pathname)`;
const paramsOf = `(c?${JSON.stringify(CAPITAL_STATE_PARAMS)}:h?${JSON.stringify(MARRIAGE_STATE_PARAMS)}:${JSON.stringify(STATE_PARAMS)})`;
const storageKeyOf = `(c?'${CAPITAL_STORAGE_KEY}':h?'${MARRIAGE_STORAGE_KEY}':'${STORAGE_KEY}')`;

/**
 * Runs in <head>, before the first paint (must not depend on anything else): tells the page what
 * the summary will show once the inputs are restored, as tokens of `data-sk-sum` on <html>
 * (summaryTokens). The skeleton of small screens reserves that height, so nothing below it moves
 * while the page loads. Follows the rules of the restore of the page the address names: a link
 * (an address with parameters of this page) wins over the stored inputs, an own address of
 * deleted inputs restores nothing. The residence is the one of the income map's stored inputs on
 * every page; compared municipalities are shown in the summary of the income map only. Only for
 * a page the server rendered: a map that is mounted later (back from another page) sets the
 * attribute itself, from the restored inputs.
 */
export const summaryBootScript = `(function(){try{var ${pageOf},q=new URLSearchParams(location.search),s=null,o=null,ok=true;try{s=JSON.parse(localStorage.getItem('${STORAGE_KEY}'));if(c||h)o=JSON.parse(localStorage.getItem(${storageKeyOf}))}catch(e){ok=false}if(!s||s.v!==1)s=null;if(!c&&!h)o=s;var l=${paramsOf}.some(function(n){return q.has(n)});var t=(history.state||{})[c?'${CAPITAL_HISTORY_TAG}':h?'${MARRIAGE_HISTORY_TAG}':'${HISTORY_TAG}'];if(l&&ok&&typeof t==='string'&&t!==(o&&o.id))l=false;var m=l?/^[1-9]\\d*$/.test(q.get('bfs')||''):!!(s&&typeof s.home==='number');var v=!c&&!h&&!j&&(l?/\\d/.test(q.get('vs')||''):!!(s&&s.compare&&s.compare.length));document.documentElement.setAttribute('${SUMMARY_ATTR}',(m?'home':'')+(v?' cmp':''))}catch(e){}})()`;

/** Attribute of <html>: the map view the page will show (g, k) until the page is mounted */
export const VIEW_ATTR = 'data-sk-view';

/**
 * The view of the map switch before mounting: by the rules of the restore, a link (an address
 * with inputs) names it or leaves the default, else the stored inputs; the default is the cantons
 * on small screens and the municipalities on wide ones.
 */
export const viewBootScript = `(function(){try{var ${pageOf},q=new URLSearchParams(location.search),p=${paramsOf},v=q.get('view');if(v!=='g'&&v!=='k'){v=null;if(!p.some(function(n){return q.has(n)})){var s=JSON.parse(localStorage.getItem(${storageKeyOf}));if(h&&s)s=s.fields;if(s&&(s.view==='g'||s.view==='k'))v=s.view}}if(!v)v=matchMedia('(max-width: 760px)').matches?'k':'g';document.documentElement.setAttribute('${VIEW_ATTR}',v)}catch(e){}})()`;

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
