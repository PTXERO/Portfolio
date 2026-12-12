// Emberwick Saga, the page: pick from what is in view (UI-1). Everything a tap on the picture could open, as a list:
// for a keyboard, a screen reader, or a finger that would rather not hunt. A skip link, the first thing on the page
// ('Pick from what is in view', shown when it has the keyboard's focus), Enter on the picture, or I opens it: what stands
// in the part of the picture the furniture leaves free, kind by kind in the pickers' order, nearest the middle first,
// each a 44 px row that opens its card on the stack. Esc or a choice closes it.
// The lists are the shell's (UI.pickerList, one for each picker), and UI.visible(ref) says whether a thing is in view:
// the People book's 'off the picture' mark is the same test. Reading only: nothing here writes to the world, and nothing
// is scheduled; it is drawn when it opens.
import { UI, sim, S } from './hub.js?b=36';
import { WALKS } from '../sim.js?b=36';
import { esc, cap } from './cards.js?b=36';

// every pickable kind's instances, as refs (the same records the pickers find)
export function installPage() {
  UI.pickerList('person', () => S.people.filter((p) => !p.gone && !p.in && p.age >= WALKS).map((p) => `p${p.id}`));
  UI.pickerList('gathering', () => []);                                    // (until conversations are records, CV3)
  UI.pickerList('grave', () => S.graves.map((g) => `g${g.id}`));
  UI.pickerList('animal', () => S.animals.map((a) => `an${a.id}`));
  UI.pickerList('lamp', () => (S.lamps || []).map((l) => `lp${l.id}`));
  UI.pickerList('fire', () => S.buildings.filter((b) => b.kind === 'hearth').map((b) => `b${b.id}`));
  UI.pickerList('building', () => S.buildings.filter((b) => b.kind !== 'hearth').map((b) => `b${b.id}`));
  UI.pickerList('tree', () => [...S.trees.map((t) => `tr${t.id}`), ...S.nodes.filter((n) => n.type === 'bush').map((n) => `tr${n.id}`)]);
  UI.pickerList('village', () => S.villages.filter((v) => v.pop).map((v) => `v${v.id}`));
}

const KIND = { person: 'People', gathering: 'Gatherings', grave: 'Graves', animal: 'Animals', lamp: 'Lamps', fire: 'Fires', building: 'Buildings', tree: 'Trees and bushes', village: 'Villages' };
const MAX = 12;                                                           // rows of a kind (trees can be many)

// createInView({screenOf(pos) -> [x, y] on the page, free() -> the free rect, open(ref), canvas}) -> { el, link, show(), hide(), visible(ref), list() }
export function createInView(o) {
  const doc = document;
  const link = doc.createElement('a'); link.className = 'skiplink'; link.href = '#inview'; link.textContent = 'Pick from what is in view';
  const el = doc.createElement('section'); el.className = 'inview'; el.id = 'inview'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'inview-t'); el.tabIndex = -1;
  let back = null;
  // where a ref is on the page, and whether that is in the free part of the picture
  const at = (ref) => { const pos = UI.posOf(ref); return pos ? o.screenOf(pos) : null; };
  function visible(ref) { const p = at(ref); if (!p) return false; const f = o.free(); return p[0] >= f.x && p[0] <= f.x + f.w && p[1] >= f.y && p[1] <= f.y + f.h; }
  // what is in view, kind by kind in the pickers' order, nearest the middle first
  function list() {
    const f = o.free(), mx = f.x + f.w / 2, my = f.y + f.h / 2, out = [];
    for (const { kind } of UI.pickers()) {
      const refs = UI.pickerList(kind).filter((r) => UI.resolve(r)).map((r) => [r, at(r)]).filter(([, p]) => p && p[0] >= f.x && p[0] <= f.x + f.w && p[1] >= f.y && p[1] <= f.y + f.h);
      refs.sort((a, b) => Math.hypot(a[1][0] - mx, a[1][1] - my) - Math.hypot(b[1][0] - mx, b[1][1] - my) || (a[0] < b[0] ? -1 : 1));
      if (refs.length) out.push({ kind, refs: refs.map((x) => x[0]) });
    }
    return out;
  }
  function show() {
    back = doc.activeElement;
    const groups = list();
    el.innerHTML = `<header class="iv-h"><h2 id="inview-t">In view</h2><button type="button" class="iv-x" aria-label="Close">×</button></header>${groups.length ? groups.map((g) => `<h3>${esc(KIND[g.kind] || cap(g.kind))} · ${g.refs.length}</h3><ul class="rows">${g.refs.slice(0, MAX).map((r) => `<li><button type="button" data-ref="${r}"><b>${esc(cap(UI.nameOf(r) || r))}</b><small>${esc(line(r))}</small></button></li>`).join('')}${g.refs.length > MAX ? `<li class="muted">and ${g.refs.length - MAX} more: look closer to choose among them</li>` : ''}</ul>`).join('') : '<p class="muted">Nothing that can be picked is in view. Drag the picture, or zoom out.</p>'}`;
    el.hidden = false; (el.querySelector('[data-ref]') || el.querySelector('.iv-x')).focus();
  }
  // a line under each name: what it is doing now (its card's now), short
  function line(ref) { try { const m = UI.model(ref); const t = m && m.now ? UI.plain(m.now) : ''; return t.length > 70 ? `${t.slice(0, 68)}…` : t; } catch { return ''; } }
  function hide() { if (el.hidden) return; el.hidden = true; el.replaceChildren(); if (back && back.focus) back.focus(); back = null; }
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('iv-x')) return hide();
    const ref = b.dataset.ref; if (ref) { hide(); o.open(ref); }
  });
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); hide(); } });
  link.addEventListener('click', (e) => { e.preventDefault(); show(); });
  // Enter on the picture (it takes the keyboard's focus) opens the list
  o.canvas.tabIndex = 0; o.canvas.setAttribute('aria-label', 'The valley. Press Enter to pick from what is in view.');
  o.canvas.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); show(); } });
  return { el, link, show, hide, visible, list, get open() { return !el.hidden; } };
}
