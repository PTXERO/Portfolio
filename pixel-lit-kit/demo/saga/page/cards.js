// Emberwick Saga, the page: the cards (UI-1). The card on top of the stack, drawn in the shell's one grammar (head, where
// it leads, Also, voice, now, gauge, Why, sections, links, actions: shell.js SLOTS) from what the teller says of it, and
// kept true once a second. Since build 37 the cards are made beside the simulation (demo/saga/tell/cards.js,
// tell/lives.js, tell/book_village.js's sections) and asked for by ref through the route (page/route.js): at once while
// the world runs in the page, from the worker while it runs ahead (the card shows what the worker says as it says it).
// Nothing here reads the world.
import { UI, state } from './hub.js?b=67';
import { ask, askNow, live, tapOf, isAway } from './route.js?b=67';

const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
const KIND_WORD = { person: 'Person', dead: 'The dead', village: 'Settlement', event: 'Event', act: 'Your act', tale: 'Tale', custom: 'Custom', fire: 'The fire', house: 'Home', field: 'Field', building: 'Building', grave: 'Grave', life: 'A life', kin: 'Family', famname: 'Family name', animal: 'Animal', lamp: 'Lamp', tree: 'Tree', stump: 'Stump', place: 'Place', outbreak: 'Sickness', weather: 'Weather', ground: 'Ground' };
export const kindWord = (kind) => KIND_WORD[kind] || cap(kind);
// what a card is asked with: who it was come to from, its Also chips, the folds the viewer keeps open, whom the page
// follows, and the open sections whose words it holds (each with the key of what it shows)
const cardReq = (ref, o = {}) => ({ q: 'card', ref, via: o.via !== undefined ? o.via : UI.via(), also: o.also || [], folds: UI.get('open') || {}, follow: state.follow ? state.sel : 0, open: o.open || [] });
// a section's body as the teller hands it: html, a reason ({why}), or a graph and its words ({graph, html})
function bodyNode(doc, b) {
  if (b == null || typeof b === 'string') return b ?? null;
  if (b.why !== undefined) return UI.whyNode(b.why);
  if (b.graph) {
    const box = doc.createElement('div'), g = doc.createElement('canvas'), { w, h, rects } = b.graph;
    g.className = 'graph'; g.width = w; g.height = h; box.append(g);
    const c = g.getContext('2d'); for (const [x, y, rw, rh, color] of rects) { c.fillStyle = color; c.fillRect(x, y, rw, rh); }
    const t = doc.createElement('template'); t.innerHTML = b.html || ''; box.append(t.content);
    return box;
  }
  return null;
}
// the page's shell asks the same way (furniture's lists, what is in view, the tests): the answer here, at once
export function installPage() {
  UI.model = (ref, o = {}) => askNow(cardReq(ref, o))?.m ?? null;
  UI.body = (ref, key, o = {}) => { const a = askNow({ q: 'body', ref, key, via: o.via !== undefined ? o.via : UI.via() }); return a ? bodyNode(document, a.body) : null; };
}

// --- the renderer ----------------------------------------------------------------------------------------------------
// createCardView({doc, host, debug}) -> { show(ref, opts), patch(), clear(), el, ref, ms }: draws the top card's model in
// the grammar's order into host, and once a second (patch) writes only what changed (UI.setText, UI.setAttr): the now,
// the voice, the gauge, the sums of the sections, the open live sections, Why when it changed. Each is one question to
// the route (a card, with the open sections whose words it holds); a section opened asks for its body, a tap in one asks
// the teller that drew it.
export function createCardView({ doc = document, host, debug = false }) {
  const h = (tag, attrs, ...kids) => { const el = doc.createElement(tag); if (attrs) for (const k in attrs) if (attrs[k] != null && attrs[k] !== false) el.setAttribute(k, attrs[k] === true ? '' : attrs[k]); for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : doc.createTextNode(String(c))); return el; };
  const fromHtml = (s) => { const t = doc.createElement('template'); t.innerHTML = s; return t.content; };
  let cur = null, want = null, names = {};
  const also = new Map();                                              // the Also chips a card was opened with, by ref
  const scrolls = new Map();                                           // how far down each card below the top was read: Back returns there
  // (where the pane stands is noted as it is scrolled, so that opening a card asks the browser for no layout: reading or
  // setting scrollTop there would lay the card out inside the open)
  let at = 0; host.addEventListener('scroll', () => { at = host.scrollTop; }, { passive: true });
  const keyOf = (x) => JSON.stringify(x, (k, v) => (v && v.nodeType ? undefined : v));
  function headNode(m) {
    const hd = m.head, el = h('header', { class: 'c-head', 'data-slot': 'head' });
    const pic = h('div', { class: 'pic' }); pic.append(fromHtml(hd.pic || ''));
    const name = h('h2', null); const sub = h('p', { class: 'sub' }); const nm = h('span', { class: 'nm' }); const ep = h('em', null);
    name.append(nm, ' ', ep); UI.setText(nm, hd.name); UI.setText(ep, hd.epithet || ''); UI.setText(sub, hd.sub || '');
    el.append(pic, h('div', { class: 'names' }, name, sub));
    return { el, nm, ep, sub, pic, picKey: hd.pic || '' };
  }
  function alsoNode(m) { if (!m.also.length) return null; return h('div', { class: 'c-also', 'data-slot': 'also' }, h('span', { class: 'muted' }, 'Also here:'), m.also.map((r) => h('a', { class: 'chip', href: `#card-${r}`, 'data-ref': r, 'data-also': '1' }, names[r] ?? ''))); }
  function gaugeNode(g) {
    if (!g || !g.length) return null;
    const el = h('div', { class: 'needs c-gauge', 'data-slot': 'gauge' }), bars = [];
    for (const r of g) { const i = h('i', null), row = h('div', { class: 'need' }, h('span', null, r.label), h('b', null, i)); bars.push(i); el.append(row); }
    return { el, bars };
  }
  const pct = (v) => Math.round(Math.max(0, Math.min(1, v)) * 100);
  function patchGauge(g, m) { m.gauge.forEach((r, i) => { const i2 = g.bars[i]; if (!i2) return; UI.setAttr(i2, 'style', `width:${pct(r.v)}%`); UI.setAttr(i2, 'class', r.v < (r.bad ?? 0.25) ? 'low' : null); if (debug) UI.setAttr(i2.parentNode, 'title', r.v.toFixed(2)); }); }
  function whyNode(w) {
    if (!w) return null;
    if (w.weigh) {
      const el = h('div', { class: 'why c-why', 'data-slot': 'why' });
      el.append(h('h3', null, `What they chose${w.when || ''}`));
      if (!w.weigh.length) { el.append(h('p', { class: 'muted' }, 'Nothing chosen yet.')); return el; }
      const first = w.weigh[0];
      el.append(h('ul', { class: 'weigh' }, h('li', { class: 'pick' }, h('span', null, first.what, first.because ? h('small', null, first.because) : null))));
      if (w.alts.length || debug) {
        const det = h('details', { class: 'alts' }, h('summary', null, `Also weighed (${w.alts.length})`));
        det.append(h('ul', { class: 'weigh' }, w.weigh.map((r, i) => h('li', { class: i ? '' : 'pick' }, h('span', null, r.what, r.because ? h('small', null, r.because) : null), h('b', null, h('i', { style: `width:${pct(r.score / 1.6)}%` })), h('em', { class: 'score' }, r.score.toFixed(2))))));
        if (debug) det.open = true;
        el.append(det);
      }
      return el;
    }
    if (w.html != null) { const el = h('div', { class: 'why c-why', 'data-slot': 'why' }); const lead = h('div', { class: 'lead' }); UI.setText(lead, w.lead); el.append(lead, fromHtml(w.html)); if (w.memo) el.append(h('div', null, UI.memo(w.memo))); return el; }
    const el = UI.whyNode(w); el.classList.add('c-why'); return el;
  }
  function sectionNode(m, s) {
    const spec = s;                                                    // (how it is drawn: heading, row, live, stamp, act, as the teller says)
    if (spec.heading) return { el: h('h3', { class: 'sec-h', 'data-key': s.key }, s.label), sum: h('span', null), row: true };      // (a heading over the sections that follow: 'Its history')
    if (spec.row) { const p = h('p', { class: 'row', 'data-key': s.key }); UI.setText(p, s.sum); return { el: p, sum: p, row: true }; }
    const sum = h('span', { class: 'sum' }), body = h('div', { class: 'sbody' });
    UI.setText(sum, s.sum);
    const det = h('details', { class: 'sec', 'data-key': s.key }, h('summary', null, h('b', null, s.label), sum), body);
    const o = { el: det, sum, body, html: null, live: !!spec.live, built: false, spec, key: s.key, stamp: null, act: !!spec.act };
    det.addEventListener('toggle', () => { if (det.open && !o.built) fill(o, m.ref, s.key); if (cur && cur.ref === m.ref) UI.fold(m.kind, s.key, det.open); });
    if (s.open) { det.open = true; fill(o, m.ref, s.key); }
    return o;
  }
  // A section's body, asked for on its first opening. A live section is asked for again each second; one that gives a key
  // of what it shows (stamp) only when that key changes (the teller compares: the card's question carries it); one that
  // takes taps (act) after each tap it took.
  function setBody(o, a) {
    if (!a) return; o.built = true; o.stamp = a.stamp ?? null;
    const b = a.body;
    if (typeof b === 'string') { if (b !== o.html) { o.html = b; o.body.innerHTML = b; } }
    else { o.html = null; const n = bodyNode(doc, b); if (n) o.body.replaceChildren(n); }
  }
  function fill(o, ref, key) { o.built = true; ask({ q: 'body', ref, key, via: UI.via() }, (a) => setBody(o, a)); }      // (into the section that asked, built or being built; one put away is let go)
  function linksNode(m) { if (!m.links.length) return null; return h('nav', { class: 'c-links', 'data-slot': 'links' }, m.links.map((r) => h('a', { class: 'chip', href: `#card-${r}`, 'data-ref': r }, cap(names[r] ?? '')))); }
  function actionsNode(m) { if (!m.actions.length) return null; return h('div', { class: 'c-actions', 'data-slot': 'actions' }, m.actions.map((a, i) => h('button', { type: 'button', 'data-action': String(i) }, a.label))); }
  function build(ref, m) {
    const el = h('article', { class: 'card2', 'data-ref': ref, 'data-kind': m.kind });
    const head = headNode(m); el.append(head.el);
    if (m.go) { const go = h('p', { class: 'row c-go', 'data-key': 'go', 'data-slot': 'go' }); UI.setText(go, m.go); el.append(go); }      // (where the card leads, right under its name)
    const alsoEl = alsoNode(m); if (alsoEl) el.append(alsoEl);
    const voiceEl = m.voice ? UI.voiceNode(m.voice) : null; if (voiceEl) el.append(voiceEl);
    const now = h('p', { class: 'now', 'data-slot': 'now' }); if (m.now) UI.setText(now, m.now); else now.hidden = true; el.append(now);
    const gauge = gaugeNode(m.gauge); if (gauge) { el.append(gauge.el); patchGauge(gauge, m); }
    const whyEl = whyNode(m.why); if (whyEl) el.append(whyEl);
    const secs = h('div', { class: 'c-secs', 'data-slot': 'sections' }), so = m.sections.map((s) => sectionNode(m, s)); for (const s of so) secs.append(s.el); if (so.length) el.append(secs);
    const links = linksNode(m); if (links) el.append(links);
    const acts = actionsNode(m); if (acts) el.append(acts);
    return { ref, kind: m.kind, el, head, alsoEl, voiceEl, now, gauge, whyEl, secs, so, links, acts, m, keys: { also: keyOf(m.also), voice: keyOf(m.voice), why: keyOf(m.why), secs: m.sections.map((s) => s.key).join(','), links: keyOf(m.links), acts: keyOf(m.actions.map((a) => a.label)), gauge: m.gauge ? m.gauge.length : 0, pic: head.picKey } };
  }
  const swap = (oldEl, newEl, before) => { if (oldEl && newEl) oldEl.replaceWith(newEl); else if (oldEl) oldEl.remove(); else if (newEl) cur.el.insertBefore(newEl, before()); };
  // what follows a slot in the grammar's order (where a slot that was empty goes when it fills)
  const after = (slot) => () => { const order = ['head', 'go', 'also', 'voice', 'now', 'gauge', 'why', 'sections', 'links', 'actions'], i = order.indexOf(slot); for (const k of order.slice(i + 1)) { const n = cur.el.querySelector(`:scope > [data-slot="${k}"]`); if (n) return n; } return null; };
  // the live fields of the card shown, from a new answer: each written only when it changed
  function patchWith(m, bodies) {
    const hd = cur.head; UI.setText(hd.nm, m.head.name); UI.setText(hd.ep, m.head.epithet || ''); UI.setText(hd.sub, m.head.sub || '');
    if ((m.head.pic || '') !== hd.picKey) { hd.picKey = m.head.pic || ''; hd.pic.replaceChildren(fromHtml(m.head.pic || '')); }
    const k = { also: keyOf(m.also), voice: keyOf(m.voice), why: keyOf(m.why), secs: m.sections.map((s) => s.key).join(','), links: keyOf(m.links), acts: keyOf(m.actions.map((a) => a.label)) };
    if (k.also !== cur.keys.also) { const n = alsoNode(m); swap(cur.alsoEl, n, after('also')); cur.alsoEl = n; }
    if (k.voice !== cur.keys.voice) {
      if (m.voice && cur.voiceEl) { UI.setText(cur.voiceEl.querySelector('figcaption'), m.voice.who); UI.setText(cur.voiceEl.querySelector('blockquote'), /^“[\s\S]*”$/.test(m.voice.text) ? m.voice.text : `“${m.voice.text}”`); }
      else { const n = m.voice ? UI.voiceNode(m.voice) : null; swap(cur.voiceEl, n, after('voice')); cur.voiceEl = n; }
    }
    if (m.now) { UI.setText(cur.now, m.now); UI.setAttr(cur.now, 'hidden', false); } else UI.setAttr(cur.now, 'hidden', true);
    if ((m.gauge ? m.gauge.length : 0) !== cur.keys.gauge) { const g = gaugeNode(m.gauge); swap(cur.gauge?.el, g?.el, after('gauge')); cur.gauge = g; cur.keys.gauge = m.gauge ? m.gauge.length : 0; }
    if (cur.gauge && m.gauge) patchGauge(cur.gauge, m);
    if (k.why !== cur.keys.why) { const open = cur.whyEl?.querySelector('details')?.open; const n = whyNode(m.why); if (n && open) { const d = n.querySelector('details'); if (d) d.open = true; } swap(cur.whyEl, n, after('why')); cur.whyEl = n; }
    if (k.secs !== cur.keys.secs) {
      const was = new Map(cur.so.map((o, i) => [cur.m.sections[i].key, o])); cur.so = m.sections.map((s) => { const o = was.get(s.key); return o || sectionNode(m, s); });
      if (m.sections.length) { cur.secs.replaceChildren(...cur.so.map((o) => o.el)); if (!cur.secs.parentNode) cur.el.insertBefore(cur.secs, after('sections')()); } else cur.secs.remove();
    }
    m.sections.forEach((s, i) => { const o = cur.so[i]; UI.setText(o.sum, s.sum); if (!o.row && o.el.open && o.built && bodies && bodies[s.key]) setBody(o, bodies[s.key]); });
    if (k.links !== cur.keys.links) { const n = linksNode(m); swap(cur.links, n, after('links')); cur.links = n; }
    if (k.acts !== cur.keys.acts) { const n = actionsNode(m); swap(cur.acts, n, after('actions')); cur.acts = n; }
    Object.assign(cur.keys, k); cur.m = m;
  }
  // the open sections of the card shown whose words may have changed (live, or with a key of what they show)
  const openOf = (ref) => (cur && cur.ref === ref ? cur.so.filter((o) => !o.row && o.el.open && o.built && (o.live || o.spec.stamp)).map((o) => [o.key, o.stamp]) : []);
  // an answer taken: a new card built, the one shown patched, or none (the ref no longer resolves)
  function take(ref, a) {
    if (!a) { if (cur && cur.ref === ref) view.clear(); return null; }
    names = a.names || {};
    const m = a.m;
    if (cur && cur.ref === ref && cur.kind === m.kind) { patchWith(m, a.bodies); return cur.el; }
    // (a new card starts at its top; one come back to, where it was left)
    if (cur) scrolls.set(cur.ref, at);
    cur = build(ref, m); host.replaceChildren(cur.el); view.el = cur.el; view.ref = ref;
    const stack = UI.state ? UI.state.stack : []; for (const k of [...scrolls.keys()]) if (!stack.includes(k)) scrolls.delete(k);
    const to = scrolls.get(ref) || 0; scrolls.delete(ref); if (at || to) { host.scrollTop = to; at = to; }
    return cur.el;
  }
  const view = {
    el: null, ref: null, ms: 0,
    // show(ref, {also}) -> the card's element (built afresh for a new ref or kind, else patched); while the worker runs
    // the world, built when its answer comes
    show(ref, opts = {}) {
      const t0 = performance.now();
      if (opts.also) also.set(ref, opts.also);
      want = ref;
      const a = live(cardReq(ref, { also: also.get(ref) || [], open: openOf(ref) }), `card:${ref}`, (b) => { if (want === ref) take(ref, b); });
      const el = take(ref, a);
      view.ms = performance.now() - t0;
      return el;
    },
    // patch(): the live fields of the card on top, each written only when it changed (one question: the card, with the
    // open sections' keys)
    patch() {
      if (!cur) return;
      const ref = cur.ref, req = cardReq(ref, { also: also.get(ref) || [], open: openOf(ref) });
      if (isAway()) ask(req, (b) => { if (cur && cur.ref === ref) take(ref, b); }); else take(ref, ask(req));
    },
    clear() { cur = null; view.el = null; view.ref = null; scrolls.clear(); host.replaceChildren(); },
    action(i) { return cur ? cur.m.actions[+i] || null : null; },
    // act(el): a tap on something a section drew ('Why?', 'Show all N lines'): the section that drew it takes it and is
    // drawn again; false where no section of this card takes taps there
    act(el) {
      if (!cur) return false;
      const sec = el.closest('[data-key]'), o = sec && cur.so.find((x) => x.el === sec);
      if (!o || !o.act) return false;
      const ref = cur.ref, name = el.dataset.act || (el.dataset.why != null ? 'why' : '');
      let now; const a = ask({ q: 'act', ref, key: o.key, name, tap: tapOf(el, sec.parentElement), via: UI.via() }, (b) => { if (now === undefined) now = b; else if (b && b.ok && cur && cur.ref === ref) setBody(o, b); });
      if (a === undefined) { now = null; return !!name; }                       // (the worker's answer draws it when it comes)
      if (!a || !a.ok) return false;
      setBody(o, a); return true;
    },
    get model() { return cur ? cur.m : null; },
  };
  return view;
}

