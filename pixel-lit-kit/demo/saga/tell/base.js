// Emberwick Saga, the teller (build 37): what the cards, the books and the pages of a life share on the simulation's
// side. They are made here, beside the simulation, wherever it runs (in the page, in the worker while the world runs
// ahead, on a server one day), and the page gets them as words, asked for by ref through one route (demo/saga/tell.js
// answer, page/route.js ask). Nothing here writes to the world.
// The teller's own shell (the one card grammar, page/shell.js, with no document): the cards, sections and books are
// registered into it, it resolves the world's refs, and it is bound to the world being told of (bindWorld).
import { toldShell } from './refs.js?b=40';

export const UI = toldShell({ doc: null, win: null, storage: null });
UI.worldRefs();
export let sim = null, S = null;
export function bindWorld(next) { sim = next; S = next ? next.S : null; UI.bind(next); }
export const village = (id) => S.villages.find((u) => u.id === id);
export const VCOL = ['#c9453d', '#4b80c2', '#e2a232', '#4f7d44', '#8b60b2', '#c9762e'];        // a village's colour (v.color), on the map and in the books
export const years = (y) => { const m = Math.round(y * 12); return y < 1 / 12 ? 'newborn' : y < 1 ? `${m} month${m === 1 ? '' : 's'} old` : `${Math.floor(y)} year${Math.floor(y) === 1 ? '' : 's'} old`; };
// What the page asked with, for what only the page knows: whom it follows (a card's 'Follow' or 'Stop following').
export const asked = { follow: 0 };

// What a viewer has opened (a story unfolded, a 'Why?' shown, a stage chosen, a name looked for) is kept by the module
// that draws it; each says here how to hand it over and take it back (keepView), so that the page holds a copy and the
// next teller it asks, the page's own or the worker's, shows the same (tell.js: views).
const VIEWS = new Map();
export function keepView(name, get, set) { VIEWS.set(name, { get, set }); }
export const views = {
  get: () => { const o = {}; for (const [k, v] of VIEWS) o[k] = v.get(); return o; },
  set: (o) => { for (const k in o) VIEWS.get(k)?.set(o[k]); },
};
// A tap handed over from the page (page/route.js tapOf): what was tapped, its own data and those of what holds it, as
// the module that drew it reads them (el.dataset, el.checked, el.value, el.getAttribute, el.closest('[data-x],[data-y]')).
export function elOf(t) {
  if (!t) return null;
  const has = (d, sel) => sel.split(',').some((x) => { const m = /^\[data-([a-z-]+)\]$/.exec(x.trim()); return m && m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase()) in d; });
  return {
    dataset: t.dataset || {}, checked: !!t.checked, value: t.value ?? '',
    getAttribute: (k) => (t.attrs && k in t.attrs ? t.attrs[k] : null),
    closest: (sel) => { for (const d of t.up || []) if (has(d, sel)) return { dataset: d }; return null; },
  };
}
