// Emberwick Saga, the page: the tool belt (build 39). The weather's powers in a row over the picture, each with how much of
// its allowance is left (a meter, filling again over a day), and under them what the last press came to, in the words
// the world gives (tell.js belt): at once, waiting its turn behind your own wait, or only adding to what is gathering.
// It stands in the powers book's place: the rail's Powers button and W show and hide it; a power picked stays picked,
// so every tap on the land is a press, until it is picked again, Cancel or Esc. Each press shows its own sign where it
// was pointed at once (fx.js sign), whatever the world makes of it.
// It reads nothing of the world: what it shows is asked through the route (page/route.js askNow, of the world the
// picture shows), once a second while it is up and after each press, and written only where it changed.
import { UI, state } from './hub.js?b=49';
import { askNow } from './route.js?b=49';

// createBelt({setTool}) -> { el, on, show(on), update(), pressed(kind) }
export function createBelt(ctx) {
  const doc = document;
  const h = (tag, attrs, ...kids) => { const el = doc.createElement(tag); for (const k in attrs || {}) if (attrs[k] != null) el.setAttribute(k, attrs[k]); el.append(...kids); return el; };
  const row = h('div', { class: 'bt-row' }), why = h('p', { class: 'bt-why', role: 'status' });
  const el = h('section', { class: 'belt', 'aria-label': 'Your powers', hidden: '' }, row, why);
  let btns = null, said = '', last = null;
  function make(list) {
    btns = new Map(list.map((p) => {
      const bar = h('b'), b = h('button', { type: 'button', 'data-power': p.k, 'aria-pressed': 'false', title: p.tip }, h('span', null, p.short), h('i', { class: 'mt', 'aria-hidden': 'true' }, bar));
      b.onclick = () => { last = p.k; ctx.setTool(state.tool === p.k ? null : p.k); update(); };
      row.append(b); return [p.k, { b, bar }];
    }));
  }
  function update() {
    if (el.hidden) return;
    const all = askNow({ q: 'belt' }); if (!all) return;
    if (!btns) make(all);
    for (const p of all) {
      const o = btns.get(p.k); if (!o) continue;
      UI.setAttr(o.b, 'aria-pressed', String(state.tool === p.k));
      UI.setAttr(o.b, 'aria-label', `${p.label}: ${p.left} of ${p.max} left`);
      UI.setAttr(o.bar, 'style', `width:${Math.round(p.frac * 100)}%`);
      o.b.classList.toggle('spent', p.left < 1);
    }
    if (ctx.shared) for (const o of btns.values()) UI.setAttr(o.b, 'disabled', true);
    const k = state.tool || last, p = all.find((x) => x.k === k);
    const line = ctx.shared ? 'Powers on the shared valley are coming soon: every press there must be checked by the server against allowances that everyone watching shares, and that is the next build. They work in My valley.' : p ? `${p.label}: ${p.why}` : 'You are not their ruler. You are weather. Pick a power, then a place on the land, and watch what they decide it meant.';
    if (line !== said) { said = line; UI.setText(why, line); }
  }
  function show(on) { UI.setAttr(el, 'hidden', !on); if (on) update(); }
  return { el, show, update, get on() { return !el.hidden; }, pressed: (k) => { last = k; if (el.hidden) show(true); else update(); return said; } };
}
