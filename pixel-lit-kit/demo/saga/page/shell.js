// Emberwick Saga, the shell (UI-0): the pure core every surface of the interface registers into. It draws nothing and
// holds no furniture (that is UI-1): refs, the one card grammar and its registries with the voice rules enforced, the
// pickers and pick, the registries for books, book sections, clock items, tools, digest sources, markers and captions,
// the stack with the history rule and hash routes, the three update clocks with diffed writes, and the viewer's
// settings. It reads the world and never writes it. It schedules nothing of its own: no timer, no animation frame; its
// per-frame and per-second clocks run when the page's own frame calls tick().
//   const UI = createShell({doc, win, history, storage, sim})   (each optional: in node there is no document, and the
//   stack keeps a memory history)
import { createRefs, registerWorldRefs, refOf } from './refs.js?b=30';
import { L, linkify, parts, plain, key, live, render, h } from './links.js?b=30';
import { reduce, createStack, createMemoryHistory, hashOf, parseHash, BARE } from './stack.js?b=30';
import { createSettings } from './settings.js?b=30';
import { num } from '../legends.js?b=30';

// The card's slots, in the one order every card has (ui.md 2.1, O25.1).
export const SLOTS = ['head', 'go', 'also', 'voice', 'now', 'gauge', 'why', 'sections', 'links', 'actions'];
const SPEC_KEYS = new Set(['head', 'go', 'voice', 'now', 'gauge', 'why', 'links', 'actions', 'open']);      // (go: where the card leads, a row of links right under its name)
// The clock menu's segments (ui.md 1.7).
export const SEGMENTS = ['speed', 'back', 'ahead', 'worlds', 'comfort'];
export const TOUCH_R = 22, TOUCH_R_BIG = 28;                                      // the touch box: 44 px targets, or 56

// stripAct(line, labels?) -> the line without a leading act label ('Fish: The pools...' -> 'The pools...'; 'Feed the
// fire: the fire is burning low.' -> 'The fire is burning low.'). A label is a short plain clause before ': ' (no
// sentence marks or quotes, at most eight words, not 'I ...': a line in the first person is their own words); with
// `labels` (a Set or list of label words) only those are taken off.
const ACT = /^(?!I )([A-Z][a-z'-]*(?: [a-z'()-]+){0,7}):(?: (?=\S)|$)/;
export function stripAct(line, labels = null) {
  const s = String(line ?? '').trim(), m = ACT.exec(s);
  if (!m || (labels && !(labels.has ? labels.has(m[1]) : labels.includes(m[1])))) return s;
  const rest = s.slice(m[0].length).trim();
  return rest ? rest[0].toUpperCase() + rest.slice(1) : '';
}

// whyOf(raw) -> {lead, factors, alts, chain, note, memo} or null: a reason as records hold it today, made one shape. A
// string is the lead; build 18's rows [[what, score, because], ...] are the choice (the first row) and what else was
// weighed; an object with a lead is taken as it is.
export function whyOf(raw) {
  if (raw == null || raw === '' || (Array.isArray(raw) && !raw.length)) return null;
  if (typeof raw === 'string') return { lead: [raw], factors: [], alts: [], chain: [], note: null, memo: null };
  if (Array.isArray(raw)) {
    const row = (r) => (Array.isArray(r) ? { what: String(r[0] ?? ''), score: r[1], because: r[2] ?? '' } : { what: String(r), score: null, because: '' });
    const [first, ...rest] = raw.map(row);
    return { lead: [first.because ? `${first.what}: ${first.because}` : first.what], factors: [], alts: rest, chain: [], note: null, memo: null };
  }
  if (typeof raw === 'object' && raw.lead != null) return { factors: [], alts: [], chain: [], note: null, memo: null, ...raw, lead: parts(raw.lead) };
  return null;
}

export function createShell(env = {}) {
  const doc = env.doc !== undefined ? env.doc : typeof document !== 'undefined' ? document : null;
  const win = env.win !== undefined ? env.win : typeof window !== 'undefined' ? window : null;
  const history = env.history || (win ? win.history : createMemoryHistory());
  const R = createRefs(), settings = createSettings({ storage: env.storage });
  let sim = env.sim || null;
  const UI = {};
  const needDoc = (what) => { if (!doc) throw new Error(`${what} needs a document`); return doc; };

  // --- the world shown ------------------------------------------------------------------------------------------------
  UI.bind = (next) => { sim = next; settings.world(next && next.S ? next.S.seed : ''); };
  Object.defineProperty(UI, 'sim', { get: () => sim, enumerable: true });

  // --- refs (refs.js) -------------------------------------------------------------------------------------------------
  Object.assign(UI, { refKind: R.refKind, parse: R.parse, resolve: R.resolve, nameOf: R.nameOf, shortOf: R.shortOf, posOf: R.posOf, markOf: R.markOf, linkable: R.linkable, kindOf: R.kindOf, refSpec: R.spec });
  UI.worldRefs = () => registerWorldRefs(R, () => sim);                           // the world's own families; returns refOf
  UI.refOf = refOf;

  // --- text with links (links.js) -------------------------------------------------------------------------------------
  UI.L = (ref, text) => L(ref, text, R);
  UI.linkify = (text, refs) => linkify(text, refs, R);
  UI.plain = plain;
  UI.txt = (x) => render(x, needDoc('UI.txt'), R);

  // --- the card grammar -----------------------------------------------------------------------------------------------
  const CARDS = new Map(), SECTIONS = new Map([['*', []]]);
  UI.card = (kind, spec) => {
    if (CARDS.has(kind)) throw new Error(`duplicate card '${kind}'`);
    if (!spec || typeof spec.head !== 'function') throw new Error(`card '${kind}' needs head(ctx)`);
    for (const k in spec) {
      if (!SPEC_KEYS.has(k)) throw new Error(`card '${kind}': '${k}' is not a slot (owners fill slots: ${[...SPEC_KEYS].join(', ')})`);
      if (k !== 'open' && typeof spec[k] !== 'function') throw new Error(`card '${kind}': ${k} must be a function of the card's context`);
    }
    CARDS.set(kind, { ...spec }); if (!SECTIONS.has(kind)) SECTIONS.set(kind, []);
  };
  UI.cardKinds = () => [...CARDS.keys()];
  UI.cardOf = (kind) => CARDS.get(kind) || CARDS.get('thing') || null;
  const order = (a, b) => a.order - b.order || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
  UI.section = (kind, key, ord, spec) => {
    if (!spec || typeof spec.sum !== 'function') throw new Error(`section ${kind}/${key} has no one-line summary (sum)`);
    for (const k of ['body', 'when']) if (spec[k] != null && typeof spec[k] !== 'function') throw new Error(`section ${kind}/${key}: ${k} must be a function`);
    if (spec.deps != null && !Array.isArray(spec.deps)) throw new Error(`section ${kind}/${key}: deps is a list of dep names`);
    const list = SECTIONS.get(kind) || []; SECTIONS.set(kind, list);
    if (list.some((s) => s.key === key)) throw new Error(`duplicate section ${kind}/${key}`);
    list.push({ ...spec, kind, key, order: ord, deps: spec.deps || [] }); list.sort(order);
  };
  // the sections a kind shows: its own, then those for every kind ('*') it has not one of its own for, by order
  UI.sectionsOf = (kind) => { const own = SECTIONS.get(kind) || [], keys = new Set(own.map((s) => s.key)); return [...own, ...SECTIONS.get('*').filter((s) => !keys.has(s.key))].sort(order); };
  // decisions(kind, get or path, label): a record holding a Why gets a section without its owner writing a card (O8).
  // path: where on the record the reason is ('why', 'choice.why'); get: rec -> the reason.
  UI.decisions = (kind, get, label) => {
    const read = typeof get === 'function' ? get : (rec) => String(get).split('.').reduce((o, k) => (o == null ? o : o[k]), rec);
    const slug = String(label).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    UI.section(kind, `why-${slug}`, 6, {
      label, why: (c) => whyOf(read(c.rec)),
      sum: (c) => { const w = whyOf(read(c.rec)); return w ? w.lead : ['No reason on record.']; },
      when: (c) => whyOf(read(c.rec)) != null,
      body: (c) => UI.whyNode(whyOf(read(c.rec))),
    });
  };
  UI.stripAct = stripAct;
  UI.whyOf = whyOf;
  // voice(v) -> {who, text} or null: the villagers' voice made safe to draw. Only words: the act label is taken off and an
  // empty line is no voice at all. A voice always names who speaks (the figcaption): words with nobody named throw.
  UI.voice = (v, labels) => {
    if (!v) return null;
    const text = stripAct(v.text, labels);
    if (!text) return null;
    const who = parts(v.who);
    if (!plain(who).trim()) throw new Error('a villager\'s voice names who speaks (who is empty)');
    return { who, text };
  };
  // voiceNode(v) -> <figure class="voice"><figcaption>who</figcaption><blockquote>"text"</blockquote></figure>, or null
  UI.voiceNode = (v, labels) => {
    const ok = UI.voice(v, labels); if (!ok) return null;
    const d = needDoc('UI.voiceNode'), quoted = /^“[\s\S]*”$/.test(ok.text) ? ok.text : `“${ok.text}”`;
    return h(d, 'figure', { class: 'voice', 'data-slot': 'voice' }, h(d, 'figcaption', null, render(ok.who, d, R)), h(d, 'blockquote', null, quoted));
  };
  // memo(parts): the page's 'only this page knows' line, with the dusk book glyph and role="note"
  UI.memo = (x) => { const d = needDoc('UI.memo'); return h(d, 'span', { class: 'memo', role: 'note' }, h(d, 'span', { class: 'pm', 'aria-hidden': 'true', title: 'Only the page knows this' }), render(x, d, R)); };
  // whyNode(w): the reason drawn (lead, factor chips, 'because' chain, 'Also weighed (n)' folded, the memo, a note)
  UI.whyNode = (w) => {
    const d = needDoc('UI.whyNode');
    if (!w) return h(d, 'p', { class: 'muted' }, 'No reason on record.');
    const el = h(d, 'div', { class: 'why', 'data-slot': 'why' });
    if (w.lead) el.append(h(d, 'div', { class: 'lead' }, render(w.lead, d, R)));
    if (w.factors?.length) el.append(h(d, 'div', { class: 'factors' }, w.factors.map((f) => h(d, 'span', { class: 'chip small' }, render(f, d, R)))));
    if (w.chain?.length) el.append(h(d, 'div', { class: 'chain' }, w.chain.map((c) => h(d, 'div', null, h(d, 'span', { class: 'muted' }, 'because '), render(c, d, R)))));
    if (w.alts?.length) el.append(h(d, 'details', null, h(d, 'summary', null, `Also weighed (${w.alts.length})`), w.alts.map((a) => h(d, 'div', { class: 'alt' }, h(d, 'span', null, a.because ? `${a.what}: ${a.because}` : a.what), a.score != null ? h(d, 'span', { class: 'date' }, String(a.score)) : null))));
    if (w.memo) el.append(h(d, 'div', null, UI.memo(w.memo)));
    if (w.note) el.append(h(d, 'div', { class: 'muted' }, render(w.note, d, R)));
    return el;
  };
  // via(state): the last living person below the top of the stack (who you came from)
  UI.via = (s = stack.state) => { for (let i = s.stack.length - 2; i >= 0; i--) if (R.kindOf(s.stack[i]) === 'person') return s.stack[i]; return null; };
  const ctxOf = (ref, opts = {}) => { const r = R.resolve(ref); if (!r) return null; return { ref, rec: r.rec, r, kind: r.kind, via: opts.via !== undefined ? opts.via : UI.via() }; };
  // model(ref, {via, also}) -> the card's content in the grammar's order, or null when the ref does not resolve:
  //   {ref, kind, head, also, voice, now, gauge, why, sections: [{key, label, order, sum, plan, deps, open}], links, actions}
  // Section bodies are not built here (body(ref, key) builds one on first open). Links and Also chips are only refs that
  // resolve; a thing with a place on the picture gets 'Show on the picture'.
  UI.model = (ref, opts = {}) => {
    const ctx = ctxOf(ref, opts); if (!ctx) return null;
    const spec = UI.cardOf(ctx.kind); if (!spec) throw new Error(`no card for kind '${ctx.kind}' (and no 'thing' card)`);
    const openFolds = new Set((UI.get('open') || {})[ctx.kind] || spec.open || []);
    const head = spec.head(ctx) || {};
    if (!head.name) throw new Error(`card '${ctx.kind}': head(ctx) gives no name`);
    const m = { ref, kind: ctx.kind, head, also: [...new Set(opts.also || [])].filter((a) => a !== ref && R.resolve(a)).slice(0, 3) };
    m.go = spec.go ? parts(spec.go(ctx)) : null;
    m.voice = spec.voice ? UI.voice(spec.voice(ctx)) : null;
    m.now = spec.now ? parts(spec.now(ctx)) : null; if (m.now && !plain(m.now).trim()) m.now = null;
    m.gauge = spec.gauge ? spec.gauge(ctx) ?? null : null;
    m.why = spec.why ? whyOf(spec.why(ctx)) : null;
    m.sections = UI.sectionsOf(ctx.kind).filter((s) => !s.when || s.when(ctx)).map((s) => ({ key: s.key, label: (typeof s.label === 'function' ? s.label(ctx) : s.label) || s.key, order: s.order, sum: parts(s.sum(ctx)), plan: s.plan || null, deps: s.deps, open: openFolds.has(s.key) }));
    m.links = [...new Set(spec.links ? spec.links(ctx) || [] : [])].filter((l) => l !== ref && R.linkable(l));
    const acts = spec.actions ? [...(spec.actions(ctx) || [])].slice(0, 3) : [];
    if (R.posOf(ref) && !acts.some((a) => a.label === 'Show on the picture')) acts.unshift({ label: 'Show on the picture', show: ref });
    m.actions = acts.slice(0, 3);
    return m;
  };
  UI.body = (ref, key, opts) => { const ctx = ctxOf(ref, opts); const s = ctx && UI.sectionsOf(ctx.kind).find((q) => q.key === key); return s && s.body ? s.body(ctx) : null; };
  // (a fold opened or shut is remembered for its kind, beginning from the folds the kind opens with)
  UI.fold = (kind, key, open) => { const all = { ...(UI.get('open') || {}) }, keys = new Set(all[kind] || (UI.cardOf(kind) || {}).open || []); if (open) keys.add(key); else keys.delete(key); all[kind] = [...keys]; UI.set('open', all); };
  // telling(taleId, via) -> {who, text} or null: a tale's words as the person you came from tells it ('as Maeya tells it,
  // and ten others'), or with no via (or one who does not carry it) as most of its living carriers tell it. Only the
  // living who hold that very version are counted.
  // about (a person's id): on that person's own card or grave, the caption also says when the name in the telling is no
  // longer theirs (a tale changes in the telling: the deed given to somebody better known, or to the teller's forebear),
  // in the page's own words outside the quoted ones: what the villagers say and what is true are kept apart.
  UI.telling = (taleId, via = null, about = null) => {
    const S = sim && sim.S; if (!S) return null;
    const tale = R.resolve(`t${taleId}`)?.rec; if (!tale) return null;
    const carriers = S.people.filter((p) => !p.gone && !S.dead[p.id] && p.lore && p.lore[tale.id]);
    if (!carriers.length) return null;
    const vp = via ? R.resolve(via) : null;
    let teller = vp && vp.kind === 'person' && carriers.includes(vp.rec) ? vp.rec : null, ver;
    if (teller) ver = teller.lore[tale.id][0];
    else {
      const n = new Map(); for (const p of carriers) n.set(p.lore[tale.id][0], (n.get(p.lore[tale.id][0]) || 0) + 1);
      ver = [...n].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
      for (const p of carriers) if (p.lore[tale.id][0] === ver && (!teller || p.lore[tale.id][5] > teller.lore[tale.id][5] || (p.lore[tale.id][5] === teller.lore[tale.id][5] && p.id < teller.id))) teller = p;
    }
    const others = carriers.filter((p) => p !== teller && p.lore[tale.id][0] === ver).length;
    const text = sim.taleText(tale, ver);
    if (!text) return null;
    const f = ver && tale.vers[ver] ? tale.vers[ver].f : tale.truth, other = about != null && tale.truth.hero === about && f.name !== tale.truth.name ? f.name : '';
    return { who: ['as ', UI.L(`p${teller.id}`, teller.name), ' tells it', others ? `, and ${num(others)} other${others === 1 ? '' : 's'}` : '', other ? `. As it is told now the name has become ${other}: it was ${tale.truth.name}.` : ''], text, ver, teller: `p${teller.id}`, n: others + 1, other };
  };

  // --- picking --------------------------------------------------------------------------------------------------------
  // picker(order, kind, fn(px, py, scale) -> [{ref, d, r?}]): candidates near a point of the picture (d: distance in
  // picture units; r: a touch radius of its own, in screen px). pickerList(kind, () => [ref]) lists a kind's instances
  // ('Pick from what is in view', the tests); pickerList(kind) gives that list, pickerList() every kind's, in order.
  const PICKERS = [], LISTS = new Map();
  UI.picker = (ord, kind, fn) => {
    if (typeof fn !== 'function') throw new Error(`picker '${kind}' needs fn(px, py, scale)`);
    if (PICKERS.some((p) => p.kind === kind)) throw new Error(`duplicate picker '${kind}'`);
    let i = PICKERS.length; while (i > 0 && PICKERS[i - 1].order > ord) i--;
    PICKERS.splice(i, 0, { order: ord, kind, fn });
  };
  UI.pickers = () => PICKERS.map((p) => ({ order: p.order, kind: p.kind }));
  UI.pickerList = (kind, fn) => {
    if (fn !== undefined) { if (typeof fn !== 'function') throw new Error(`pickerList '${kind}' needs a function`); LISTS.set(kind, fn); return; }
    if (kind !== undefined) return LISTS.has(kind) ? [...LISTS.get(kind)()] : [];
    const kinds = [...LISTS.keys()].sort((a, b) => (PICKERS.find((p) => p.kind === a)?.order ?? 999) - (PICKERS.find((p) => p.kind === b)?.order ?? 999));
    return kinds.flatMap((k) => LISTS.get(k)());
  };
  UI.touchR = () => { try { return UI.get('big') === 56 ? TOUCH_R_BIG : TOUCH_R; } catch { return TOUCH_R; } };
  // pickAt(px, py, s) -> {ref, order, kind, d, also: [ref], all: [ref]} or null: every candidate within the touch box (d
  // times the scale, against its r or the box); the lowest order wins, ties go to the nearer, then the lower ref. Up to
  // three others are Also (never the village fallback, 85, or the ground, 90); `all` is every candidate, ranked, once.
  UI.pickAt = (px, py, s = 1) => {
    const box = UI.touchR(), cand = [];
    for (const p of PICKERS) {
      const got = p.fn(px, py, s); if (!got) continue;
      for (const c of got) { const d = c.d * s; if (d <= (c.r ?? box)) cand.push({ ref: c.ref, d, order: p.order, kind: p.kind }); }
    }
    if (!cand.length) return null;
    cand.sort((a, b) => a.order - b.order || a.d - b.d || (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0));
    const seen = new Set(), all = [], also = [];
    for (const c of cand) { if (seen.has(c.ref)) continue; seen.add(c.ref); all.push(c.ref); if (all.length > 1 && c.order < 85 && also.length < 3) also.push(c.ref); }
    const w = cand[0];
    return { ref: w.ref, order: w.order, kind: w.kind, d: w.d, also, all };
  };
  // the camera (UI-1 sets these: the ground under a screen point, and screen px per picture unit)
  UI.cam = { x: 0, y: 0, s: 1 };
  UI.toPic = (sx, sy) => [sx, sy];
  UI.pick = (sx, sy) => { const [px, py] = UI.toPic(sx, sy); return UI.pickAt(px, py, UI.cam.s); };

  // --- the other registries -------------------------------------------------------------------------------------------
  const sorted = (list, entry) => { let i = list.length; while (i > 0 && list[i - 1].order > entry.order) i--; list.splice(i, 0, entry); return entry; };
  const BOOKS = [], BSEC = new Map(), CLOCK_ITEMS = [], TOOLS = [], DIGEST = [], MARKERS = new Map(), CAPTIONS = [];
  // book(order, id, {label, key, glyph, help, pages(), draw(page)}), or book(order, id, label, draw)
  UI.book = (ord, id, spec, draw) => {
    if (typeof spec === 'string') spec = { label: spec, draw };
    if (!/^[a-z][a-z0-9]*$/.test(id || '')) throw new Error(`book id '${id}' must be a plain lower-case name (it is its address, #book-${id})`);
    if (BOOKS.some((b) => b.id === id)) throw new Error(`duplicate book '${id}'`);
    if (!spec || !spec.label) throw new Error(`book '${id}' needs a label`);
    sorted(BOOKS, { ...spec, order: ord, id });
  };
  UI.books = () => [...BOOKS];
  // bookSection(book, key, order, {label, sum, body, plan, also}): sum is required; also: 'village' puts the same
  // section on the village card too (one registration, two places)
  UI.bookSection = (book, key, ord, spec) => {
    if (!spec || typeof spec.sum !== 'function') throw new Error(`book section ${book}/${key} has no one-line summary (sum)`);
    const list = BSEC.get(book) || []; BSEC.set(book, list);
    if (list.some((s) => s.key === key)) throw new Error(`duplicate book section ${book}/${key}`);
    sorted(list, { ...spec, book, key, order: ord });
    if (spec.also === 'village') UI.section('village', key, ord, spec);
  };
  UI.bookSections = (book) => [...(BSEC.get(book) || [])];
  // clockItem(order, segment, id, {label, sum, body, plan}): segment is one of SEGMENTS
  UI.clockItem = (ord, segment, id, spec) => {
    if (!SEGMENTS.includes(segment)) throw new Error(`clock item '${id}': no segment '${segment}' (${SEGMENTS.join(', ')})`);
    if (CLOCK_ITEMS.some((c) => c.id === id)) throw new Error(`duplicate clock item '${id}'`);
    if (!spec || !spec.label) throw new Error(`clock item '${id}' needs a label`);
    sorted(CLOCK_ITEMS, { ...spec, order: ord, segment, id });
  };
  UI.clockItems = (segment) => CLOCK_ITEMS.filter((c) => !segment || c.segment === segment);
  // tool(order, id, {label, glyph, does, remembers(), can, valley, plan, place(hit, name)}): the belt
  UI.tool = (ord, id, spec) => {
    if (TOOLS.some((t) => t.id === id)) throw new Error(`duplicate tool '${id}'`);
    if (!spec || !spec.label) throw new Error(`tool '${id}' needs a label`);
    if (spec.place != null && typeof spec.place !== 'function') throw new Error(`tool '${id}': place(hit, name) must be a function`);
    sorted(TOOLS, { ...spec, order: ord, id });
  };
  UI.tools = () => [...TOOLS];
  // digestSource(order, fn(mark, now) -> [{t, w, parts, ref, key}]): what the digest is made of (the digest is UI-3)
  UI.digestSource = (ord, fn) => { if (typeof fn !== 'function') throw new Error('digestSource needs fn(mark, now)'); sorted(DIGEST, { order: ord, fn }); };
  UI.digestSources = () => [...DIGEST];
  // marker(kind, {glyph, danger, find}): an edge marker is an icon and an arrow, never words on the picture (Addendum 2):
  // a glyph of one or two characters, and no label or text; find() lists what it points at (the markers are UI-3)
  UI.marker = (kind, spec) => {
    if (MARKERS.has(kind)) throw new Error(`duplicate marker '${kind}'`);
    if (!spec || typeof spec.find !== 'function') throw new Error(`marker '${kind}' needs find()`);
    if (typeof spec.glyph !== 'string' || !spec.glyph || [...spec.glyph].length > 2) throw new Error(`marker '${kind}': an icon (a glyph of one or two characters), not words`);
    if ('label' in spec || 'text' in spec) throw new Error(`marker '${kind}': no words on the picture (the words are on the card it opens)`);
    MARKERS.set(kind, { ...spec, kind, danger: !!spec.danger });
  };
  UI.markerKinds = () => [...MARKERS.values()];
  // caption(parts, {at, source}): a stub until UI-2 draws them; kept (the last eight) and handed to onCaption
  UI.onCaption = [];
  UI.caption = (x, opts = {}) => { const c = { parts: parts(x), ...opts }; CAPTIONS.push(c); if (CAPTIONS.length > 8) CAPTIONS.shift(); for (const f of UI.onCaption) f(c); return c; };
  UI.captions = () => [...CAPTIONS];

  // --- the viewer's settings (settings.js) ---------------------------------------------------------------------------
  Object.assign(UI, { setting: settings.setting, get: settings.get, set: settings.set, reset: settings.reset, settings: settings.settings, applySettings: settings.applyAll });
  Object.defineProperty(UI, 'stored', { get: () => settings.how });
  UI.setting('open', { default: () => ({}) });                                     // the folds a viewer opened, per kind

  // --- the three clocks (ui.md 5.1) ----------------------------------------------------------------------------------
  //   frame   tick(now, moved) with moved: only while the camera (or what a frame fn follows) moves; transforms only,
  //           never text or anything that changes layout (so they run under a dragging finger too)
  //   second  once a second of the page's frames; strip digits, the top card's now and gauge, marker fades
  //   event   bump(dep): open books, open sections whose deps match, folded summaries, clock-menu summaries
  // The second and event clocks never run while a finger is down (touching), and none runs while the page is hidden; what
  // fell due then runs once when that ends. Writes
  // go through setText and setAttr, which write only what changed (and hold a write while a finger is down or the page
  // is hidden, making it on release). The shell itself never schedules: the page's frame calls tick().
  const CLOCK = { frame: [], second: [], event: [] }, VER = Object.create(null);
  const TEXT = new WeakMap(), pending = new Map(), queued = new Set();
  let touching = false, hiddenForced = null, nextSec = -Infinity, owedSec = false, lastNow = 0;
  UI.writes = 0; UI.skipped = 0; UI.ver = VER;
  const isHidden = () => (hiddenForced != null ? hiddenForced : !!(doc && doc.hidden));
  const held = () => touching || isHidden();
  UI.every = (when, fn) => {
    if (!CLOCK[when]) throw new Error(`no clock '${when}' (frame, second, event)`);
    CLOCK[when].push(fn); return () => { const i = CLOCK[when].indexOf(fn); if (i >= 0) CLOCK[when].splice(i, 1); };
  };
  const runAll = (list, arg) => { let err = null; for (const f of list.slice()) { try { f(arg); } catch (e) { err = err || e; } } if (err) throw err; };
  UI.second = () => { if (held()) { owedSec = true; return false; } owedSec = false; runAll(CLOCK.second); return true; };
  UI.tick = (now, moved = false) => {
    lastNow = now;
    if (isHidden()) { if (now >= nextSec) owedSec = true; return; }
    if (moved) runAll(CLOCK.frame, now);                                          // (transforms follow a dragging finger)
    if (now >= nextSec) { nextSec = now + 1000; UI.second(); }                    // (under a finger: owed, run on release)
  };
  UI.bump = (dep) => {
    VER[dep] = (VER[dep] || 0) + 1;
    if (held()) { queued.add(dep); return false; }
    runAll(CLOCK.event, dep); return true;
  };
  function flush() {
    if (held()) return;
    const writes = [...pending]; pending.clear();
    for (const [el, p] of writes) { if ('text' in p) UI.setText(el, p.text); if (p.attrs) for (const [k, v] of p.attrs) UI.setAttr(el, k, v); }
    const deps = [...queued]; queued.clear();
    for (const dep of deps) runAll(CLOCK.event, dep);
    if (owedSec) { nextSec = lastNow + 1000; UI.second(); }
  }
  Object.defineProperty(UI, 'touching', { get: () => touching, set: (v) => { touching = !!v; if (!touching) flush(); }, enumerable: true });
  Object.defineProperty(UI, 'hidden', { get: isHidden, set: (v) => { hiddenForced = v == null ? null : !!v; if (!isHidden()) flush(); }, enumerable: true });
  if (doc && typeof doc.addEventListener === 'function') doc.addEventListener('visibilitychange', () => { if (!isHidden()) flush(); });
  const hold = (el) => { let p = pending.get(el); if (!p) pending.set(el, (p = {})); return p; };
  // setText(el, parts) -> whether it wrote: the words (and links) are drawn only when they differ from what el shows
  UI.setText = (el, x) => {
    if (!el) return false;
    const k = key(x, R);
    if (held()) { hold(el).text = x; return false; }
    const p = pending.get(el); if (p && 'text' in p) { delete p.text; if (!p.attrs) pending.delete(el); }
    const text = plain(x);
    if (TEXT.get(el) === k && el.textContent === text) { UI.skipped++; return false; }
    if (live(x, R)) el.replaceChildren(render(x, needDoc('UI.setText'), R)); else el.textContent = text;
    TEXT.set(el, k); UI.writes++; return true;
  };
  // setAttr(el, name, v) -> whether it wrote (null, undefined or false removes the attribute; true sets it empty)
  UI.setAttr = (el, name, v) => {
    if (!el) return false;
    const val = v == null || v === false ? null : v === true ? '' : String(v);
    if (held()) { const p = hold(el); (p.attrs ||= new Map()).set(name, v); return false; }
    const p = pending.get(el); if (p && p.attrs) { p.attrs.delete(name); if (!p.attrs.size) delete p.attrs; if (!p.attrs && !('text' in p)) pending.delete(el); }
    if (el.getAttribute(name) === val) { UI.skipped++; return false; }
    if (val === null) el.removeAttribute(name); else el.setAttribute(name, val);
    UI.writes++; return true;
  };

  // --- the stack, hash routes and the history rule (stack.js) ----------------------------------------------------------
  const stack = createStack({ history, win: env.history ? null : win, ok: (ref) => !!R.resolve(ref) });
  UI.onOpen = []; UI.onChange = stack.onChange;
  Object.defineProperty(UI, 'state', { get: () => stack.state, enumerable: true });
  UI.history = history;
  UI.dispatch = (a) => stack.dispatch(a);
  // open(ref, {push, fly, fresh, sibling}) -> whether it opened (false: the ref does not resolve). Opening the top card
  // again changes nothing and tells onOpen with again: true (their words over their head once more).
  UI.open = (ref, opts = {}) => {
    const r = stack.dispatch({ type: 'open', ref, fresh: !!opts.fresh, sibling: !!opts.sibling, push: opts.push });
    if (r.refused) return false;
    for (const f of UI.onOpen) f(ref, { ...opts, again: !!r.again });
    return true;
  };
  UI.back = () => stack.dispatch({ type: 'back' });
  UI.closeCards = () => stack.dispatch({ type: 'closeCards' });
  UI.closeAll = () => stack.dispatch({ type: 'close' });
  UI.openBook = (id, page) => stack.dispatch({ type: 'book', id, page });
  UI.toggleMenu = (segment) => stack.dispatch({ type: 'menu', segment });
  UI.sheet = (sheet) => stack.dispatch({ type: 'sheet', sheet });
  UI.lightbox = () => stack.dispatch({ type: 'full' });
  UI.load = (hash = win ? win.location.hash : '') => stack.dispatch({ type: 'load', hash });
  // commit(push): writes the state as it is into history (push: one entry more, d + 1; otherwise the entry is replaced)
  UI.commit = (push = false) => {
    const s = stack.state, op = push ? 'pushState' : 'replaceState';
    if (push) stack.dispatch({ type: 'pop', snap: { ...s, d: s.d + 1 } });
    const n = stack.state; history[op]({ ui: { book: n.book, menu: n.menu, stack: [...n.stack], full: n.full, sheet: n.sheet, d: n.d, bd: n.bd } }, '', hashOf(n) || (win ? win.location.pathname + win.location.search : ''));
  };
  UI.top = () => stack.top();
  UI.hashOf = hashOf; UI.parseHash = parseHash; UI.reduce = reduce; UI.BARE = BARE;

  return UI;
}
