// Emberwick Saga, the page: the furniture round the picture (UI-1). Three layouts, chosen by the window's shape (ui.md
// 1.1) and set as a class on body: a phone held upright (lay-phone: the strip along the top, the bar along the bottom,
// a sheet rising between them), a phone on its side (lay-side: the strip along the top, a rail of books down the right,
// a board beside the picture) and a wide window (lay-board: one strip with the books at its right end, a board down the
// right-hand side). The strip holds the clock (a button: the clock pane), the season and the weather, a warning when a
// village goes hungry and the now-line (the newest event, until UI-3 scores what is happening). The bar holds pause, the
// time chip and the four books. The rail holds the tools over the picture. The board (or the sheet) holds the card on top
// of the stack, a book (build 25's five tabs, hosted until UI-1b) or the clock pane.
// The camera rule: when the board or the sheet comes and goes the picture keeps its place, and the thing whose card is on
// top is flown into the part of the picture left free if it would be hidden.
// It schedules nothing of its own: its once-a-second writes run on the page's frame (tick), and write only what changed.
import { UI, sim, S, state, stage, ground2, wx } from './hub.js?b=25';
import { createPanel } from './panel.js?b=25';
import { createCardView, kindWord } from './cards.js?b=25';
import { SEASONS } from '../world.js?b=25';

export const layoutOf = (w, h) => (w > h && h <= 520 ? 'side' : w >= 1100 && h >= 600 ? 'board' : 'phone');
// The books: four in the bar, each carrying one of build 25's tabs until UI-1b gives them pages of their own; Powers is
// reached from its tab, from the clock pane, and at #book-powers.
const BOOKS = [[10, 'village', 'Village', 'v', 'history'], [20, 'people', 'People', 'p', 'people'], [30, 'chronicle', 'Chronicle', 'c', 'chronicle'], [40, 'lore', 'Lore', 'l', 'legends'], [50, 'powers', 'Powers', null, 'powers']];
const TAB_BOOK = Object.fromEntries(BOOKS.map((b) => [b[4], b[1]]));
const ICON = {
  village: ['.#.......', '.####....', '.######..', '.####....', '.#.......', '.#..###..', '.#.#####.', '.#.#.#.#.', '#########'],
  people: ['...###...', '...###...', '...###...', '....#....', '.#######.', '.#.###.#.', '...###...', '...#.#...', '..##.##..'],
  chronicle: ['.#######.', '#.......#', '#.#####.#', '#.......#', '#.###...#', '#.......#', '#.#####.#', '#.......#', '.#######.'],
  lore: ['....#....', '....##...', '...###...', '..####.#.', '..#####..', '.###.###.', '.##...##.', '.###.###.', '..#####..'],
  play: ['.........', '.##......', '.####....', '.######..', '.########', '.######..', '.####....', '.##......', '.........'],
  pause: ['.........', '.###.###.', '.###.###.', '.###.###.', '.###.###.', '.###.###.', '.###.###.', '.###.###.', '.........'],
  glass: ['#########', '.#.....#.', '.##...##.', '..##.##..', '...###...', '..#.#.#..', '.#..#..#.', '.#.###.#.', '#########'],
  close: ['##.....##', '###...###', '.###.###.', '..#####..', '...###...', '..#####..', '.###.###.', '###...###', '##.....##'],
};
const icoHtml = (name, px = 2) => { let d = ''; ICON[name].forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] === '#') { let w = 1; while (row[x + w] === '#') w++; d += `M${x} ${y}h${w}v1h-${w}z`; x += w - 1; } }); return `<svg class="ico" viewBox="0 0 9 9" width="${9 * px}" height="${9 * px}" aria-hidden="true" focusable="false" shape-rendering="crispEdges"><path fill="currentColor" d="${d}"/></svg>`; };
const hhmm = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;

// The viewer's comfort (settings.js): the text step (Larger, 4/3, on a 3x phone whose short side is under 400 px,
// until changed, then as chosen) and the hand the rails sit for.
let applyText = () => {}, applyHand = () => {};
function largerFirst() { try { return (devicePixelRatio || 1) >= 3 && Math.min(screen.width || innerWidth, screen.height || innerHeight) < 400 ? 'larger' : 'standard'; } catch { return 'standard'; } }
export function installPage() {
  UI.setting('text', { label: 'Text size', values: ['standard', 'larger'], default: largerFirst, apply: (v) => applyText(v) });
  UI.setting('hand', { label: 'Hand', values: ['right', 'left'], default: 'right', apply: (v) => applyHand(v) });
  for (const [o, id, label, key, tab] of BOOKS) UI.book(o, id, { label, key, tab });
}

// createFurniture(ctx) -> the furniture, made over the page's picture. ctx: {canvas, layout, setRate, pass, syncClock,
// stepWith, yours, setTool, zoomBy, focusOn, bind, createSim, say, setAway, keeps, wake}
export function createFurniture(ctx) {
  const doc = document, body = doc.body, root = doc.documentElement, view = ctx.canvas.parentElement, saga = view.parentElement;
  const h = (tag, attrs, ...kids) => { const el = doc.createElement(tag); if (attrs) for (const k in attrs) if (attrs[k] != null && attrs[k] !== false) el.setAttribute(k, attrs[k] === true ? '' : attrs[k]); for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : doc.createTextNode(String(c))); return el; };
  const ico = (name, px) => { const t = doc.createElement('template'); t.innerHTML = icoHtml(name, px); return t.content.firstChild; };
  let lay = '', mode = null, cover = '', free0 = null, sized = '';

  // --- the rail (the tools over the picture: chip.js puts the picture step here too) ------------------------------
  const rail = h('div', { class: 'tools rail', role: 'toolbar', 'aria-label': 'The picture' });
  view.append(rail);

  // --- build 25's tabs and time controls, hosted -------------------------------------------------------------------
  const cardHost = h('div', { class: 'pane cardpane' }), bookPane = h('div', { class: 'pane bookpane' }), clockPane = h('div', { class: 'pane clockpane' });
  const pctx = Object.create(ctx);                                    // (ctx's getters, sim and keeps, read through)
  const panel = createPanel(Object.assign(pctx, {
    rail, state,
    free: () => measure(),
    visible: () => mode === 'book',
    showTab: (tab) => { const id = TAB_BOOK[tab]; if (id) UI.openBook(id); },
    openRef: (ref) => open(ref, {}),
    closeAll: () => UI.closeAll(),
    select: (id) => open(`p${id}`, {}),
  }));
  const P = panel.parts;
  const cards = createCardView({ doc, host: cardHost, debug: new URLSearchParams(location.search).has('debug') });

  // --- the strip -----------------------------------------------------------------------------------------------------
  const sclk = h('time', { class: 'sclk' }), srate = h('span', { class: 'srate' });
  const clockBtn = h('button', { type: 'button', class: 'sclock', 'aria-label': 'The clock: how fast time runs, letting time pass, your clock', title: 'The clock (T)' }, sclk, srate);
  clockBtn.onclick = () => UI.toggleMenu('speed');
  const fDay = h('span', { class: 'day' }), fSky = h('span', { class: 'sky' }), fPop = h('span', { class: 'pop' });
  const facts = h('p', { class: 'facts' }, fDay, fSky, fPop);
  const warn = h('button', { type: 'button', class: 'warn', hidden: true });
  warn.onclick = () => { const r = warn.dataset.ref; if (r) open(r, { fresh: true }); };
  const nowText = h('span', { class: 'nl-t' }), nowLine = h('button', { type: 'button', class: 'nowline', title: 'What happened last: its card' }, h('span', { class: 'nl-m', 'aria-hidden': 'true' }, '▸'), nowText);
  nowLine.onclick = () => { const r = nowLine.dataset.ref; if (r) open(r, { fresh: true }); };
  const strip = h('header', { class: 'strip' }, h('div', { class: 's1' }, P.sigil, clockBtn, facts, warn), nowLine, P.skipping);

  // --- the bar: pause, the time chip, the four books -------------------------------------------------------------------
  const pause = h('button', { type: 'button', class: 'pause' }); pause.onclick = () => ctx.setRate(state.rate ? 0 : state.was || 1);
  const chipText = h('span', null), chip = h('button', { type: 'button', class: 'tchip', title: 'How fast time runs (T)' }, ico('glass', 1), chipText);
  chip.onclick = () => UI.toggleMenu('speed');
  const bookBtns = BOOKS.filter((b) => b[0] < 50).map(([, id, label]) => { const b = h('button', { type: 'button', class: 'book', 'data-book': id, 'aria-pressed': 'false', title: `${label} (${label[0]})` }, ico(id), h('span', null, label)); b.onclick = () => toggleBook(id); return b; });
  const bar = h('nav', { class: 'bar', 'aria-label': 'Time and the books' }, pause, chip, ...bookBtns);

  // --- the board (the sheet on a phone): a card bar over the card, a book or the clock pane --------------------------------
  const backTo = h('span', null, 'Picture'), backBtn = h('button', { type: 'button', class: 'cback', title: 'Back (Esc)' }, '‹ ', backTo);
  backBtn.onclick = () => UI.back();
  const xBtn = h('button', { type: 'button', class: 'cx', title: 'Close', 'aria-label': 'Close' }, ico('close', 2)); xBtn.onclick = () => UI.closeAll();
  const kindEl = h('span', { class: 'ckind' }), dots = h('span', { class: 'cdots', 'aria-hidden': 'true' }), grip = h('span', { class: 'cgrip', 'aria-hidden': 'true' }, kindEl, dots);
  const cbar = h('div', { class: 'cbar' }, backBtn, grip, xBtn);
  bookPane.append(P.tabs, P.body);
  const cBig = h('time', { class: 'cbig' }), cLine = h('p', { class: 'cline' });
  const textBtns = [['standard', 'Standard'], ['larger', 'Larger']].map(([v, label]) => { const b = h('button', { type: 'button', 'data-text': v }, label); b.onclick = () => { UI.set('text', v); paintComfort(); }; return b; });
  const handBtns = [['right', 'Right'], ['left', 'Left']].map(([v, label]) => { const b = h('button', { type: 'button', 'data-hand': v }, label); b.onclick = () => { UI.set('hand', v); paintComfort(); }; return b; });
  const toPowers = h('button', { type: 'button' }, 'Powers, the loom, turning back and worlds'); toPowers.onclick = () => UI.openBook('powers');
  clockPane.append(h('div', { class: 'chead' }, cBig, cLine), P.time,
    h('h3', null, 'Comfort'), h('div', { class: 'row' }, h('span', { class: 'muted' }, 'Text'), ...textBtns), h('div', { class: 'row' }, h('span', { class: 'muted' }, 'Hand'), ...handBtns),
    h('h3', null, 'More'), h('div', { class: 'row' }, toPowers),
    h('p', { class: 'hint' }, 'Keys: V P C L the books, T the clock, Space pause, , and . the speed, + and - zoom, Esc back.'));
  const board = h('section', { class: 'board', id: 'board', hidden: true, 'aria-label': 'Cards and books' }, cbar, cardHost, bookPane, clockPane);
  saga.append(strip, bar, board);
  const paintComfort = () => { for (const b of textBtns) UI.setAttr(b, 'aria-pressed', String(UI.get('text') === b.dataset.text)); for (const b of handBtns) UI.setAttr(b, 'aria-pressed', String(UI.get('hand') === b.dataset.hand)); };
  applyText = (v) => { root.style.setProperty('--k', v === 'larger' ? String(4 / 3) : '1'); body.classList.toggle('larger', v === 'larger'); if (lay) relayout(); };
  applyHand = (v) => { body.classList.toggle('hand-left', v === 'left'); if (lay) relayout(); };

  // --- the free rect, and the layout --------------------------------------------------------------------------------
  // The part of the window nothing of ours covers (the picture is centred in it). Measured from what is laid out, so a
  // piece that is hidden (as a test hides them all) covers nothing.
  function measure() {
    const W = innerWidth, H = innerHeight, sr = strip.getBoundingClientRect(), br = bar.getBoundingClientRect(), bd = board.hidden ? null : board.getBoundingClientRect();
    let x0 = 0, x1 = W, y0 = sr.height ? sr.bottom : 0, y1 = H;
    const left = body.classList.contains('hand-left');                // (the board and the side rail stand on the hand's side)
    if (lay === 'phone') { if (br.height) y1 = br.top; if (bd && bd.height) y1 = Math.min(y1, bd.top); }
    else if (lay === 'side') { if (br.width) { if (left) x0 = br.right; else x1 = br.left; } if (bd && bd.width) { if (left) x0 = Math.max(x0, bd.right); else x1 = Math.min(x1, bd.left); } }
    else if (bd && bd.width) { if (left) x0 = bd.right; else x1 = bd.left; }
    const key = `${Math.round(y0)} ${Math.round(W - x1)} ${Math.round(H - y1)} ${Math.round(x0)}`;
    if (key !== cover) { cover = key; const [t, r, b, l] = key.split(' '); root.style.setProperty('--cover-t', `${t}px`); root.style.setProperty('--cover-r', `${r}px`); root.style.setProperty('--cover-b', `${b}px`); root.style.setProperty('--cover-l', `${l}px`); root.style.setProperty('--corner-t', '0px'); }
    // the rail stands above a phone's sheet while that leaves 440 px of picture, and steps aside below it (pinch still zooms)
    const off = lay === 'phone' && !!(bd && bd.height) && y1 - y0 < 440;
    if (off !== body.classList.contains('rail-off')) body.classList.toggle('rail-off', off);
    return { x: x0, y: y0, w: Math.max(64, x1 - x0), h: Math.max(64, y1 - y0), under: y0 };
  }
  function relayout() {
    const next = layoutOf(innerWidth, innerHeight);
    if (next !== lay) { body.classList.remove(`lay-${lay}`); lay = next; body.classList.add(`lay-${lay}`); }
    const sh = strip.offsetHeight, bh = bar.offsetHeight, bw = bar.offsetWidth; sized = sh + 'x' + bh + 'x' + bw;
    root.style.setProperty('--strip-h', `${sh}px`); root.style.setProperty('--bar-h', `${lay === 'phone' ? bh : 0}px`); root.style.setProperty('--bar-w', `${lay === 'phone' ? 0 : bw}px`);
    sizeSheet(); reframe();
  }

  // --- the sheet's height on a phone (peek, open, full) ---------------------------------------------------------------
  // Peek: the deepest of Why, the gauge, the now, the voice, Also and the head that fits in 56% of the room between the
  // strip and the bar; open: 64%; full: all of it. Books and the clock open at open.
  function sizeSheet() {
    if (lay !== 'phone' || board.hidden) { if (board.style.getPropertyValue('--sheet-px')) board.style.removeProperty('--sheet-px'); return; }
    const room = innerHeight - strip.offsetHeight - bar.offsetHeight, s = UI.state.sheet;
    let px = s === 'full' ? room : s === 'open' || mode !== 'card' ? Math.round(room * 0.64) : peek(room);
    px = `${Math.max(120, Math.min(room, px))}px`;
    if (board.style.getPropertyValue('--sheet-px') !== px) board.style.setProperty('--sheet-px', px);
  }
  function peek(room) {
    const lim = room * 0.56, top = cbar.offsetHeight, card = cardHost.firstElementChild;
    if (!card) return Math.round(lim);
    for (const slot of ['why', 'gauge', 'now', 'voice', 'also', 'head']) {
      const el = card.querySelector(`:scope > [data-slot="${slot}"]`); if (!el || el.hidden) continue;
      const end = top + el.offsetTop + el.offsetHeight + 12; if (end <= lim) return Math.round(end);
    }
    return Math.round(lim);
  }
  // A tap on the card bar's quiet middle cycles the sheet; a drag sets it at the nearest of the three.
  let drag = null;
  grip.addEventListener('pointerdown', (e) => { if (lay !== 'phone') return; drag = { y: e.clientY, h: board.offsetHeight, moved: false }; grip.setPointerCapture(e.pointerId); });
  grip.addEventListener('pointermove', (e) => { if (!drag) return; const dy = e.clientY - drag.y; if (Math.abs(dy) > 6) drag.moved = true; if (drag.moved) board.style.setProperty('--sheet-px', `${Math.max(120, drag.h - dy)}px`); });
  const drop = () => {
    if (!drag) return; const d = drag; drag = null; const room = innerHeight - strip.offsetHeight - bar.offsetHeight, at = board.offsetHeight / room, s = UI.state.sheet;
    const next = !d.moved ? (s === 'peek' ? 'open' : s === 'open' ? 'full' : 'peek') : at > 0.82 ? 'full' : at > 0.6 ? 'open' : 'peek';
    if (next === s) { sizeSheet(); reframe(); } else UI.sheet(next);
  };
  grip.addEventListener('pointerup', drop); grip.addEventListener('pointercancel', drop);

  // --- the camera rule -------------------------------------------------------------------------------------------------
  // Where a ground point (in tiles) is on the page, with the camera as it is.
  function screenOf(pos, f) {
    const cw = parseFloat(ctx.canvas.style.width) || 1, ch = parseFloat(ctx.canvas.style.height) || 1;
    const ppx = cw / (stage.width * stage.texel), ppz = ch / (stage.height * stage.texel / stage.back.y);
    const dx = wx(pos[0]) - stage.focus.x, dz = wx(pos[1]) - stage.focus.z;
    return [f.x + f.w / 2 + (dx * stage.right.x + dz * stage.right.z) * ppx, f.y + f.h / 2 + (dx * ground2.x + dz * ground2.z) * ppz];
  }
  // The free rect changed: the ground under its new middle becomes the middle (so the picture stays where it is), then
  // the layout; and if the thing on top would be hidden, the camera flies it into the middle of what is left.
  function reframe() {
    if (!stage) return;
    const f = measure(), was = free0;
    if (!was || was.x !== f.x || was.y !== f.y || was.w !== f.w || was.h !== f.h) {
      if (was && !(state.follow && state.sel)) { const g = stage.groundAt(f.x + f.w / 2, f.y + f.h / 2); stage.focus.x = g.x; stage.focus.z = g.z; }
      free0 = f; ctx.layout();
    }
    const ref = mode === 'card' ? UI.top() : null, pos = ref && UI.posOf(ref);
    if (pos && !(state.follow && state.sel)) {
      const [px, py] = screenOf(pos, f), m = 28;
      if (px < f.x + m || px > f.x + f.w - m || py < f.y + m || py > f.y + f.h - m) { state.fly = { x: wx(pos[0]), z: wx(pos[1]) }; ctx.wake?.(); }
    }
  }

  // --- what is on top: the card, a book, the clock pane ------------------------------------------------------------------
  const isPerson = (ref) => UI.kindOf(ref) === 'person';
  function render() {
    const s = UI.state;
    mode = s.menu ? 'clock' : s.stack.length ? 'card' : s.book ? 'book' : null;
    UI.setAttr(board, 'hidden', !mode); UI.setAttr(board, 'data-mode', mode || null);
    UI.setAttr(cardHost, 'hidden', mode !== 'card'); UI.setAttr(bookPane, 'hidden', mode !== 'book'); UI.setAttr(clockPane, 'hidden', mode !== 'clock');
    const top = UI.top(), below = s.stack[s.stack.length - 2];
    // who is chosen: the person whose card is on top (their ring, the camera following them), else nobody
    const p = mode === 'card' && isPerson(top) ? +top.slice(1) : 0;
    if (p !== state.sel) { state.sel = p; if (!p) state.follow = false; }
    if (mode === 'card') { cards.show(top); UI.setText(kindEl, kindWord(UI.kindOf(top))); }
    else if (mode === 'book') { const b = UI.books().find((x) => x.id === s.book.id) || UI.books()[0]; if (panel.ui.tab !== b.tab) { panel.ui.tab = b.tab; panel.ui.fresh = true; } UI.setText(kindEl, b.label); }
    else if (mode === 'clock') UI.setText(kindEl, 'The clock');
    if (mode !== 'card') cards.clear();
    UI.setText(backTo, mode === 'clock' ? (top ? UI.nameOf(top) : s.book ? bookLabel(s.book.id) : 'Picture') : below ? cap(UI.nameOf(below)) : s.book && mode === 'card' ? bookLabel(s.book.id) : 'Picture');
    UI.setText(dots, mode === 'card' ? '•'.repeat(Math.min(16, s.stack.length)) : '');
    for (const b of bookBtns) UI.setAttr(b, 'aria-pressed', String(mode === 'book' && s.book.id === b.dataset.book));
    UI.setAttr(clockBtn, 'aria-expanded', String(mode === 'clock')); UI.setAttr(chip, 'aria-expanded', String(mode === 'clock'));
    if (mode === 'book' || mode === 'clock') panel.update(true);
    if (mode === 'clock') second();
    sizeSheet(); reframe();
    if (p && state.follow) { const at = sim.pos(sim.person(p), [0, 0, -1]); stage.focus.x = wx(at[0]); stage.focus.z = wx(at[1]); state.fly = null; }
    ctx.wake?.();
  }
  const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
  const bookLabel = (id) => UI.books().find((b) => b.id === id)?.label || 'Book';
  UI.onChange.push(() => render());
  UI.onOpen.push((ref, o) => { if (o.again && isPerson(ref)) ctx.wake?.(); });

  // open(ref, {fresh, sibling, also}): a card on the stack. A living person opened is followed, as build 25 chose them.
  function open(ref, o = {}) {
    if (o.also) remember(ref, o.also);
    if (isPerson(ref)) state.follow = o.follow ?? true;
    return UI.open(ref, { fresh: !!o.fresh, sibling: !!o.sibling });
  }
  const remember = (ref, also) => { cardsAlso.set(ref, also); };
  const cardsAlso = new Map();
  const showCard = cards.show; cards.show = (ref, opts = {}) => showCard(ref, { ...opts, also: opts.also || cardsAlso.get(ref) });
  function toggleBook(id) { const s = UI.state; if (s.book && s.book.id === id && !s.stack.length && !s.menu) UI.closeAll(); else UI.openBook(id); }

  // clicks inside the board and the strip: a link opens on the stack (an Also chip in place of the top), an action acts
  board.addEventListener('click', (e) => {
    const a = e.target.closest('[data-ref]');
    if (a && board.contains(a) && !a.closest('.bookpane [data-p], .bookpane [data-e], .bookpane [data-v]')) { e.preventDefault(); const ref = a.dataset.ref; if (a.dataset.also) open(ref, { sibling: true }); else open(ref); return; }
    const b = e.target.closest('[data-action]');
    if (b) { const act = cards.action(b.dataset.action); if (!act) return; if (act.follow) { const on = !(state.follow && state.sel === act.follow); state.follow = on; if (on) render(); else cards.patch(); } else if (act.show) { const pos = UI.posOf(act.show); if (pos) { state.follow = false; state.fly = { x: wx(pos[0]), z: wx(pos[1]) }; if (lay === 'phone') UI.sheet('peek'); ctx.wake?.(); } } }
  });

  // --- the second clock: the strip's figures, the card's live fields, the hosted tabs -------------------------------------
  function second() {
    const st = S, cal = sim.calendar(), secs = Math.floor(st.ms / 1000) % 86400, rate = state.rate;
    UI.setText(sclk, `${String(Math.floor(secs / 3600)).padStart(2, '0')}:${String(Math.floor(secs / 60) % 60).padStart(2, '0')}`);
    UI.setText(srate, state.skip ? '»' : rate ? `${rate}×` : 'paused'); UI.setText(chipText, state.skip ? '»' : rate ? `${rate}×` : 'paused');
    UI.setText(fDay, `Year ${cal.year} · ${SEASONS[cal.season]} ${cal.dos}`);
    UI.setText(fSky, `${{ clear: 'clear', rain: 'rain', storm: 'storm', snow: 'snow' }[st.weather.kind]}, ${Math.round(st.weather.temp)}°${st.weather.dry >= 5 ? ', drought' : ''}`);
    UI.setText(fPop, `${st.people.length} alive`);
    const hungry = st.villages.filter((v) => v.pop && v.cond.famine);
    UI.setAttr(warn, 'hidden', !hungry.length);
    if (hungry.length) { UI.setText(warn, `${hungry[0].name} hungry${hungry.length > 1 ? ` +${hungry.length - 1}` : ''}`); UI.setAttr(warn, 'data-ref', `v${hungry[0].id}`); }
    const e = st.events[st.events.length - 1];
    UI.setText(nowText, e ? e.text : 'Nothing has happened yet.'); UI.setAttr(nowLine, 'data-ref', e ? `e${e.id}` : null);
    const shows = rate ? 'pause' : 'play';
    if (pause.dataset.shows !== shows) { pause.dataset.shows = shows; pause.replaceChildren(ico(rate ? 'pause' : 'play', 2)); pause.title = rate ? 'Pause (space)' : 'Play (space)'; pause.setAttribute('aria-label', rate ? 'Pause' : 'Play'); pause.setAttribute('aria-pressed', String(!rate)); }
    if (mode === 'clock') { const c = sim.sun(); UI.setText(cBig, `${String(Math.floor(secs / 3600)).padStart(2, '0')}:${String(Math.floor(secs / 60) % 60).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`); UI.setText(cLine, `${SEASONS[cal.season]} ${cal.dos}, Year ${cal.year} · ${{ clear: 'clear', rain: 'rain', storm: 'storm', snow: 'snow' }[st.weather.kind]}, ${Math.round(st.weather.temp)}° · sun up ${hhmm(c.up)}, down ${hhmm(c.down)}`); paintComfort(); }
    if (mode === 'card') cards.patch();
    panel.update();
  }
  UI.every('second', second);

  // --- keys: the books, the clock, Esc back ----------------------------------------------------------------------------------
  function escape() {
    if (state.tool) { ctx.setTool(null); return true; }
    if (state.skip) { ctx.pass(0); return true; }
    if (UI.state.stack.length || UI.state.book || UI.state.menu) { UI.back(); return true; }
    return false;
  }
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase(), b = BOOKS.find((x) => x[3] === k);
    if (b) { e.preventDefault(); toggleBook(b[1]); } else if (k === 't') { e.preventDefault(); UI.toggleMenu('speed'); }
  });

  // --- start ------------------------------------------------------------------------------------------------------------------
  addEventListener('resize', () => relayout());
  // the strip and the bar change height with their words (a warning, the text step, the font arriving): the layout follows
  // Laid out again a frame later, never inside the observer's own callback (that would be a ResizeObserver loop).
  if (typeof ResizeObserver === 'function') {
    let asked = 0;
    const later = () => { asked = 0; if (strip.offsetHeight + 'x' + bar.offsetHeight + 'x' + bar.offsetWidth !== sized) relayout(); };
    const ro = new ResizeObserver(() => { if (!asked) asked = requestAnimationFrame(later); });
    ro.observe(strip); ro.observe(bar);
  }
  applyText(UI.get('text')); applyHand(UI.get('hand'));
  relayout(); render(); second();
  // the tap on the picture (demo/saga.js): what it opens, or false when it opens nothing
  function tap(x, z, scale) {
    const hit = UI.pickAt(x, z, scale), s = UI.state, bare = !s.stack.length && !s.book && !s.menu;
    if (hit && hit.order < 85) {
      // tapping the same spot again opens the next of what is there (Maeya and Dugar, sharing a point, both reachable)
      const here = [hit.ref, ...hit.also]; let ref = hit.ref;
      if (UI.top() === ref && here.length > 1) ref = here[1];
      open(ref, { fresh: !bare, also: here.filter((r) => r !== ref) });
      return true;
    }
    if (!bare) { UI.closeAll(); return true; }
    if (hit) { open(hit.ref, {}); return true; }
    return false;
  }
  return {
    tap, escape, open, measure, relayout, render, second, panel, cards, strip, bar, board, rail,
    tick: (now) => UI.tick(now),
    get mode() { return mode; },
    get lay() { return lay; },
    // build 25's panel, as the page and the tests still call it (UI-1b retires it)
    compat: { update: (force) => { panel.update(force); if (force) second(); }, show: (tab) => panel.show(tab), fold: () => panel.fold(), acted: (tool, ev) => panel.acted(tool, ev), get ui() { return panel.ui; }, free: () => measure(), showMap: (big) => panel.showMap(big), foresee: (w) => panel.foresee(w) },
  };
}
