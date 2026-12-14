// Emberwick Saga, the page: the furniture round the picture (UI-1). Three layouts, chosen by the window's shape (ui.md
// 1.1) and set as a class on body: a phone held upright (lay-phone: the strip along the top, the bar along the bottom,
// a sheet rising between them), a phone on its side (lay-side: the strip along the top, a rail of books down the right,
// a board beside the picture) and a wide window (lay-board: one strip with the books at its right end, a board down the
// right-hand side). The strip holds the clock (a button: the clock pane), the season and the weather, a warning when a
// village goes hungry and the now-line (the newest event, until UI-3 scores what is happening). The bar holds pause, the
// time chip and the four books. The rail holds the tools over the picture: a power's Cancel, the Powers, Follow the story
// (build 32: its line and its arrow over the picture), zoom, the map, fullscreen (and the picture step, chip.js). The board (or the sheet) holds the card on top of the stack, a book (its
// pages in a pager, its '?' in the card bar) or the clock pane (clockpane.js).
// Over the picture, now and then: the first visit (coach.js), the catch-up card for somebody coming back (since build 29
// the return digest: five headlines by what they are worth, each with its why and 'Go there', then how many smaller things
// there are; the stories are the Chronicle's, book_chronicle.js away), and the list of what is in view (inview.js).
// The camera rule: when the board or the sheet comes and goes the picture keeps its place, and the thing whose card is on
// top is flown into the part of the picture left free if it would be hidden.
// It schedules nothing of its own: its once-a-second writes run on the page's frame (tick), and write only what changed;
// a book is drawn again only when the key of what it shows (its stamp) changes, and otherwise only its live marks patched.
import { UI, state, stage, ground2, wx } from './hub.js?b=52';
import { createCardView, kindWord } from './cards.js?b=52';
import { createClockPane } from './clockpane.js?b=52';
import { createBelt } from './belt.js?b=52';
import { createMap } from './map.js?b=52';
import { createCoach } from './coach.js?b=52';
import { createInView } from './inview.js?b=52';
import { away, later } from './books.js?b=52';
import { askNow } from './route.js?b=52';
import { SEASONS } from '../world.js?b=52';
import { story, followStory } from './camera.js?b=52';

export const layoutOf = (w, h) => (w > h && h <= 520 ? 'side' : w >= 1100 && h >= 600 ? 'board' : 'phone');
// build 25's tab names, as the page and its tests still ask for them (saga.panel.show): the book that carries each
const TAB_BOOK = { chronicle: 'chronicle', people: 'people', legends: 'lore', history: 'village' };
const ICON = {
  village: ['.#.......', '.####....', '.######..', '.####....', '.#.......', '.#..###..', '.#.#####.', '.#.#.#.#.', '#########'],
  people: ['...###...', '...###...', '...###...', '....#....', '.#######.', '.#.###.#.', '...###...', '...#.#...', '..##.##..'],
  chronicle: ['.#######.', '#.......#', '#.#####.#', '#.......#', '#.###...#', '#.......#', '#.#####.#', '#.......#', '.#######.'],
  lore: ['....#....', '....##...', '...###...', '..####.#.', '..#####..', '.###.###.', '.##...##.', '.###.###.', '..#####..'],
  powers: ['.....###.', '....###..', '...###...', '..######.', '....###..', '...###...', '..###....', '..##.....', '.#.......'],
  play: ['.........', '.##......', '.####....', '.######..', '.########', '.######..', '.####....', '.##......', '.........'],
  pause: ['.........', '.###.###.', '.###.###.', '.###.###.', '.###.###.', '.###.###.', '.###.###.', '.###.###.', '.........'],
  glass: ['#########', '.#.....#.', '.##...##.', '..##.##..', '...###...', '..#.#.#..', '.#..#..#.', '.#.###.#.', '#########'],
  close: ['##.....##', '###...###', '.###.###.', '..#####..', '...###...', '..#####..', '.###.###.', '###...###', '##.....##'],
  plus: ['.........', '...###...', '...###...', '.#######.', '.#######.', '.#######.', '...###...', '...###...', '.........'],
  minus: ['.........', '.........', '.........', '.#######.', '.#######.', '.#######.', '.........', '.........', '.........'],
  full: ['###...###', '#.......#', '#.......#', '.........', '.........', '.........', '#.......#', '#.......#', '###...###'],
  story: ['.........', '..#####..', '.#.....#.', '#..###..#', '#..###..#', '.#.....#.', '..#####..', '.........', '.........'],
  arrow: ['...#.....', '...##....', '...###...', '########.', '#########', '########.', '...###...', '...##....', '...#.....'],
};
const icoHtml = (name, px = 2) => { let d = ''; ICON[name].forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] === '#') { let w = 1; while (row[x + w] === '#') w++; d += `M${x} ${y}h${w}v1h-${w}z`; x += w - 1; } }); return `<svg class="ico" viewBox="0 0 9 9" width="${9 * px}" height="${9 * px}" aria-hidden="true" focusable="false" shape-rendering="crispEdges"><path fill="currentColor" d="${d}"/></svg>`; };

// The viewer's comfort (settings.js): the text step (Larger, 4/3, on a 3x phone whose short side is under 400 px,
// until changed, then as chosen) and the hand the rails sit for.
let applyText = () => {}, applyHand = () => {};
function largerFirst() { try { return (devicePixelRatio || 1) >= 3 && Math.min(screen.width || innerWidth, screen.height || innerHeight) < 400 ? 'larger' : 'standard'; } catch { return 'standard'; } }
export function installPage() {
  UI.setting('text', { label: 'Text size', values: ['standard', 'larger'], default: largerFirst, apply: (v) => applyText(v) });
  UI.setting('hand', { label: 'Hand', values: ['right', 'left'], default: 'right', apply: (v) => applyHand(v) });
}

// createFurniture(ctx) -> the furniture, made over the page's picture. ctx: {canvas, layout, setRate, pass, syncClock,
// stepWith, yours, setTool, zoomBy, focusOn, bind, createSim, say, setAway, keeps, wake, first (the first visit is due),
// hint (the one line said when the first visit is skipped)}
export function createFurniture(ctx) {
  const doc = document, body = doc.body, root = doc.documentElement, view = ctx.canvas.parentElement, saga = view.parentElement;
  const h = (tag, attrs, ...kids) => { const el = doc.createElement(tag); if (attrs) for (const k in attrs) if (attrs[k] != null && attrs[k] !== false) el.setAttribute(k, attrs[k] === true ? '' : attrs[k]); for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : doc.createTextNode(String(c))); return el; };
  const ico = (name, px) => { const t = doc.createElement('template'); t.innerHTML = icoHtml(name, px); return t.content.firstChild; };
  let lay = '', mode = null, cover = '', free0 = null, sized = '';
  const books = () => UI.books(), bookOf = (id) => books().find((b) => b.id === id) || null;
  const valOf = (x) => (typeof x === 'function' ? x() : x);

  // --- the clock pane, the map ----------------------------------------------------------------------------------------
  // (build 39: the weather's powers on a belt over the picture, belt.js, in the powers book's place)
  const belt = createBelt(ctx);
  const clock = createClockPane(Object.assign(Object.create(ctx), { coach: () => { UI.closeAll(); coach.start(); }, belt: () => { UI.closeAll(); belt.show(true); paintRail(); } }));
  const cardHost = h('div', { class: 'pane cardpane' }), bookPane = h('div', { class: 'pane bookpane' });
  const cards = createCardView({ doc, host: cardHost, debug: new URLSearchParams(location.search).has('debug') });

  // --- the rail: the tools over the picture (chip.js puts the picture step here too) ----------------------------------
  const tool = (name, label, fn, cls) => { const b = h('button', { type: 'button', title: label, 'aria-label': label, class: cls }, ICON[name] ? ico(name) : name); b.onclick = fn; return b; };
  const rail = h('div', { class: 'tools rail', role: 'toolbar', 'aria-label': 'The picture' });
  // a power has been picked and waits for a place: this takes it back (on a keyboard, Esc does too)
  const cancel = h('button', { type: 'button', class: 'cancel', hidden: true }); cancel.onclick = () => ctx.setTool(null);
  const powersBtn = tool('powers', 'Powers: you are the weather', () => toggleBelt(), 'powers');
  const toggleBelt = () => { const on = !belt.on; if (!on && state.tool) ctx.setTool(null); belt.show(on); paintRail(); };
  const full = tool('full', 'Fullscreen', () => { (doc.fullscreenElement ? doc.exitFullscreen() : root.requestFullscreen())?.catch?.(() => ctx.say('Fullscreen is not allowed here.')); });
  doc.addEventListener('fullscreenchange', () => { const on = !!doc.fullscreenElement; full.title = on ? 'Leave fullscreen' : 'Fullscreen'; full.setAttribute('aria-label', full.title); full.setAttribute('aria-pressed', String(on)); });
  const mapLayer = createMap({ canvas: ctx.canvas, free: () => measure(), focusOn: (x, z) => ctx.focusOn(x, z), open: (ref) => open(ref, { fresh: true }), tuck: () => { if (UI.state.stack.length) UI.closeCards(); } });
  // Follow the story (build 32, camera.js): off until pressed; the line over the picture says what it follows and why, and
  // an arrow at the picture's edge points, for a moment, to a place out of view it is about to drift to. A tap or a drag
  // on the picture, or the line's own X, turns it off.
  const storyBtn = tool('story', 'Follow the story', () => setStory(!story.on), 'follow');
  storyBtn.setAttribute('aria-pressed', 'false');
  const storyText = h('span', { class: 'sl-t' }), storyX = h('button', { type: 'button', class: 'sl-x', 'aria-label': 'Stop following the story', title: 'Stop following the story' }, ico('close', 2));
  const storyLine = h('div', { class: 'storyline', role: 'status', hidden: true }, storyText, storyX);
  const storyArrow = h('div', { class: 'storyarrow', hidden: true, 'aria-hidden': 'true' }, ico('arrow', 3));
  storyX.onclick = () => setStory(false);
  function setStory(on) { followStory(on); UI.setAttr(storyBtn, 'aria-pressed', String(!!on)); UI.setAttr(storyLine, 'hidden', !on); if (!on) UI.setAttr(storyArrow, 'hidden', true); else UI.setText(storyText, story.why); ctx.wake?.(); }
  ctx.canvas.addEventListener('pointerdown', () => { if (story.on) setStory(false); }, { capture: true });
  // each frame while it is on: the line, and the arrow while the place it points to is out of view (two seconds at most)
  function paintStory(now) {
    UI.setText(storyText, story.why);
    const f = free0 || measure(), to = story.on && story.arrow && now - story.arrow < 2200 ? story.to : null, [px, py] = to ? screenOf(to, f) : [0, 0], m = 30;
    if (!to || (px > f.x + m && px < f.x + f.w - m && py > f.y + m && py < f.y + f.h - m)) { if (!storyArrow.hidden) UI.setAttr(storyArrow, 'hidden', true); return; }
    // (inside the picture's free part, short of the rail of buttons down its right side)
    const r = Math.min(f.x + f.w, rail.getBoundingClientRect().left || f.x + f.w), w = r - f.x;
    const cx = f.x + w / 2, cy = f.y + f.h / 2, dx = px - cx, dy = py - cy, k = Math.min((w / 2 - m) / Math.max(1e-6, Math.abs(dx)), (f.h / 2 - m) / Math.max(1e-6, Math.abs(dy)));
    storyArrow.style.transform = `translate(${(cx + dx * k).toFixed(1)}px,${(cy + dy * k).toFixed(1)}px) rotate(${Math.atan2(dy, dx).toFixed(3)}rad)`;
    if (storyArrow.hidden) UI.setAttr(storyArrow, 'hidden', false);
  }
  rail.append(cancel, powersBtn, storyBtn, tool('plus', 'Zoom in', () => ctx.zoomBy(1)), tool('minus', 'Zoom out', () => ctx.zoomBy(-1)), mapLayer.bigBtn, ...(doc.fullscreenEnabled ? [full] : []));
  view.append(rail, storyLine, storyArrow, belt.el);
  const paintRail = () => {
    UI.setAttr(cancel, 'hidden', !state.tool);
    if (state.tool) UI.setText(cancel, `Cancel ${({ star: 'falling star', calm: 'calming', warn: 'omen', heal: 'healing' })[state.tool] || state.tool}`);
    UI.setAttr(powersBtn, 'aria-pressed', String(!!state.tool || belt.on));
    belt.update();
  };

  // --- the strip -----------------------------------------------------------------------------------------------------
  const sclk = h('time', { class: 'sclk' }), srate = h('span', { class: 'srate' });
  const clockBtn = h('button', { type: 'button', class: 'sclock', 'aria-label': 'The clock: how fast time runs, letting time pass, turning back, worlds', title: 'The clock (T)' }, sclk, srate);
  clockBtn.onclick = () => UI.toggleMenu('speed');
  const fDay = h('span', { class: 'day' }), fSky = h('span', { class: 'sky' }), fPop = h('span', { class: 'pop' });
  const facts = h('p', { class: 'facts' }, fDay, fSky, fPop);
  const warn = h('button', { type: 'button', class: 'warn', hidden: true });
  warn.onclick = () => { const r = warn.dataset.ref; if (r) open(r, { fresh: true }); };
  const nowText = h('span', { class: 'nl-t' }), nowLine = h('button', { type: 'button', class: 'nowline', title: 'What happened last: its card' }, h('span', { class: 'nl-m', 'aria-hidden': 'true' }, '▸'), nowText);
  nowLine.onclick = () => { const r = nowLine.dataset.ref; if (r) open(r, { fresh: true }); };
  const strip = h('header', { class: 'strip' }, h('div', { class: 's1' }, clockBtn, facts, warn), nowLine, clock.skipping);

  // --- the bar: pause, the time chip, the four books -------------------------------------------------------------------
  const pause = h('button', { type: 'button', class: 'pause' }); pause.onclick = () => ctx.setRate(state.rate ? 0 : state.was || 1);
  const chipText = h('span', null), chip = h('button', { type: 'button', class: 'tchip', title: 'How fast time runs (T)' }, ico('glass', 1), chipText);
  chip.onclick = () => UI.toggleMenu('speed');
  const bookBtns = books().filter((b) => b.bar !== false).map((b) => { const el = h('button', { type: 'button', class: 'book', 'data-book': b.id, 'aria-pressed': 'false', title: `${b.label}: ${b.question || ''} (${(b.key || '').toUpperCase()})` }, ico(b.id), h('span', null, b.label)); el.onclick = () => toggleBook(b.id); return el; });
  const bar = h('nav', { class: 'bar', 'aria-label': 'Time and the books' }, pause, chip, ...bookBtns);

  // --- the board (the sheet on a phone): a card bar over the card, a book or the clock pane --------------------------------
  const backTo = h('span', null, 'Picture'), backBtn = h('button', { type: 'button', class: 'cback', title: 'Back (Esc)' }, '‹ ', backTo);
  backBtn.onclick = () => UI.back();
  const xBtn = h('button', { type: 'button', class: 'cx', title: 'Close', 'aria-label': 'Close' }, ico('close', 2)); xBtn.onclick = () => UI.closeAll();
  const helpBtn = h('button', { type: 'button', class: 'chelp', hidden: true, 'aria-expanded': 'false', 'aria-controls': 'bkhelp', title: 'What is this book?' }, '?');
  const kindEl = h('span', { class: 'ckind' }), dots = h('span', { class: 'cdots', 'aria-hidden': 'true' }), grip = h('span', { class: 'cgrip', 'aria-hidden': 'true' }, kindEl, dots);
  const cbar = h('div', { class: 'cbar' }, backBtn, grip, helpBtn, xBtn);
  // a book: its pages in a pager (‹ and › too, for a book of villages, and a swipe), its '?' folded away, its page
  const prevBtn = h('button', { type: 'button', class: 'pg-step', 'data-step': '-1', 'aria-label': 'The one before', hidden: true }, '‹');
  const nextBtn = h('button', { type: 'button', class: 'pg-step', 'data-step': '1', 'aria-label': 'The next one', hidden: true }, '›');
  const tabs = h('div', { class: 'pg-tabs', role: 'tablist' });
  const pager = h('nav', { class: 'pager', 'aria-label': 'Pages' }, prevBtn, tabs, nextBtn);
  const helpEl = h('p', { class: 'help', id: 'bkhelp', hidden: true });
  const bookBody = h('div', { class: 'bkbody' }), bookCardHost = h('div', { class: 'bkcard' });
  bookPane.append(pager, helpEl, bookBody);
  const bookCards = createCardView({ doc, host: bookCardHost });
  helpBtn.onclick = () => { const on = helpEl.hidden; UI.setAttr(helpEl, 'hidden', !on); UI.setAttr(helpBtn, 'aria-expanded', String(on)); };
  const board = h('section', { class: 'board', id: 'board', hidden: true, 'aria-label': 'Cards and books' }, cbar, cardHost, bookPane, clock.el);

  // --- over the picture: the first visit, the catch-up card, what is in view --------------------------------------------
  const coach = createCoach({ clock: clockBtn, powers: powersBtn, open: (ref) => open(ref, { fresh: true }), done: (how) => { if (how === 'skip') ctx.hint?.(); } });
  const cuText = h('p', { class: 'cu-t' }), cuX = h('button', { type: 'button', class: 'cu-x', 'aria-label': 'Put it away' }, ico('close', 2)), cuBody = h('div', { class: 'cu-b' });
  const catchCard = h('section', { class: 'catchup', role: 'status', hidden: true, 'aria-label': 'While you were away' }, h('div', { class: 'cu-top' }, cuText, cuX), cuBody);
  cuX.onclick = () => UI.setAttr(catchCard, 'hidden', true);
  // 'Why?' on a headline unfolds its why in place. Any other tap in it puts it away: a link opens its card; 'Go there'
  // opens the headline's line and flies to the place; the smaller things open the Chronicle on the time away (where the
  // headlines stay to be found)
  catchCard.addEventListener('click', (e) => {
    const y = e.target.closest('[data-cuwhy]');
    if (y && !e.target.closest('a[data-ref]')) { const box = y.closest('.cu-h').querySelector('.cu-y'), on = y.getAttribute('aria-expanded') !== 'true'; UI.setAttr(y, 'aria-expanded', String(on)); UI.setAttr(box, 'hidden', !on); return; }
    const go = e.target.closest('[data-go]'), rest = e.target.closest('[data-rest]'), a = e.target.closest('a[data-ref]');
    if (!go && !rest && !a) return;
    e.preventDefault(); UI.setAttr(catchCard, 'hidden', true);
    if (go) { const [x, z] = go.dataset.go.split(',').map(Number); if (go.dataset.open) open(go.dataset.open, { fresh: true }); fly(x, z); }
    else if (rest) UI.openBook('chronicle', 'away');
    else open(a.dataset.ref, { fresh: true });
  });
  // A notice that stays until it is tapped (saga.js tellKept: what was kept before an update, what could not be read,
  // when nothing done is being kept): a sentence, a button or two, and a way to put it away. Nothing in it runs by
  // itself. It stands where the catch-up card does; with both up, the catch-up card stands below it (.under, --kn-h).
  const knText = h('p', { class: 'cu-t' }), knX = h('button', { type: 'button', class: 'cu-x', 'aria-label': 'Put it away' }, ico('close', 2)), knActs = h('div', { class: 'row kn-acts' });
  const noteCard = h('section', { class: 'catchup keepnote', role: 'status', hidden: true, 'aria-label': 'About the valley kept in this browser' }, h('div', { class: 'cu-top' }, knText, knX), knActs);
  let noteActs = [];
  const noteRoom = () => root.style.setProperty('--kn-h', noteCard.hidden ? '0px' : `${noteCard.offsetHeight}px`);
  function notice(spec) {
    noteActs = spec ? spec.acts || [] : [];
    if (spec) { UI.setText(knText, spec.text); knActs.replaceChildren(...noteActs.map((a, i) => h('button', { type: 'button', 'data-kn': String(i) }, a.label))); UI.setAttr(noteCard, 'data-id', spec.id || ''); }
    UI.setAttr(noteCard, 'hidden', !spec); catchCard.classList.toggle('under', !!spec); coach.el.classList.toggle('waits', !!spec); noteRoom();      // (the first visit's card waits while a notice is up)
    return !!spec;
  }
  knX.onclick = () => notice(null);
  knActs.addEventListener('click', (e) => { const b = e.target.closest('[data-kn]'), a = b ? noteActs[+b.dataset.kn] : null; if (a && a.go() !== false) notice(null); });
  // the clock opened at one of its headings (the kept valleys)
  const toClock = (id) => { if (!UI.state.menu) UI.toggleMenu('worlds'); clock.show(id); };
  const inview = createInView({ screenOf: (pos) => screenOf(pos, free0 || measure()), free: () => free0 || measure(), open: (ref) => open(ref, { fresh: true }), canvas: ctx.canvas });
  UI.visible = (ref) => inview.visible(ref);
  for (const b of books()) b.set?.({ inView: (ref) => inview.visible(ref) });
  saga.append(strip, bar, board, coach.el, catchCard, noteCard, inview.el);      // (the catch-up card first: it is the page's one '.catchup' to whoever looks for it; the notice is drawn over it)
  body.prepend(inview.link);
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
    if (noteCard && !noteCard.hidden) noteRoom();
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
  // The ground (in the world's units, from the middle) that stands dx, dy page px from the middle of the picture: screenOf
  // turned about. It needs no frame to have set the camera (stage.groundAt does: before the first frame, as on a page
  // driven frame by frame or a phone whose strip settles early, it would put the camera in the middle of the land).
  function groundOff(dx, dy) {
    const cw = parseFloat(ctx.canvas.style.width) || 1, ch = parseFloat(ctx.canvas.style.height) || 1;
    const ppx = cw / (stage.width * stage.texel), ppz = ch / (stage.height * stage.texel / stage.back.y);
    const a = stage.right.x * ppx, b = stage.right.z * ppx, c = ground2.x * ppz, d = ground2.z * ppz, det = a * d - b * c;
    return Math.abs(det) < 1e-9 ? [0, 0] : [(d * dx - b * dy) / det, (a * dy - c * dx) / det];
  }
  // The free rect changed: the ground under its new middle becomes the middle (so the picture stays where it is), then
  // the layout; and if the thing on top would be hidden, the camera flies it into the middle of what is left.
  function reframe() {
    if (!stage) return;
    const f = measure(), was = free0;
    if (!was || was.x !== f.x || was.y !== f.y || was.w !== f.w || was.h !== f.h) {
      if (was && !(state.follow && state.sel)) { const [gx, gz] = groundOff(f.x + f.w / 2 - (was.x + was.w / 2), f.y + f.h / 2 - (was.y + was.h / 2)); stage.focus.x += gx; stage.focus.z += gz; }
      free0 = f; ctx.layout();
    }
    const ref = mode === 'card' ? UI.top() : null, pos = ref && UI.posOf(ref);
    if (pos && !(state.follow && state.sel)) {
      const [px, py] = screenOf(pos, f), m = 28;
      if (px < f.x + m || px > f.x + f.w - m || py < f.y + m || py > f.y + f.h - m) { state.fly = { x: wx(pos[0]), z: wx(pos[1]) }; ctx.wake?.(); }
    }
  }
  // the camera flown to a place (a book's 'Go there', a card's 'Show on the picture'): on a phone the sheet steps down to let
  // the place be seen
  function fly(x, z) { state.follow = false; state.fly = { x: wx(x), z: wx(z) }; if (lay === 'phone' && UI.state.sheet !== 'peek') UI.sheet('peek'); ctx.wake?.(); }

  // --- a book --------------------------------------------------------------------------------------------------------------
  // Its page drawn again only when the key of what it shows (stamp) changed, its scroll kept (a new page starts at its top),
  // its folds kept open; a book of villages shows each village's own card (card), patched each second as the card is.
  const bk = { id: null, page: null, stamp: null, pager: null, card: false };
  const pageOf = (b, pages) => { const p = UI.state.book?.page; return p != null && (!pages.length || pages.some((x) => x.id === p)) ? p : valOf(b.first) ?? pages[0]?.id ?? null; };
  function drawBook(force = false) {
    const s = UI.state, b = s.book && bookOf(s.book.id); if (!b) return;
    const pages = b.pages ? b.pages() : [], page = pageOf(b, pages), fresh = bk.id !== b.id || bk.page !== page;
    // (on a phone a page may give a shorter name for its tab, so that the tabs fit the strip: its whole name is its title)
    const phone = lay === 'phone', pk = `${b.id}|${phone}|${pages.map((p) => `${p.id}:${p.label}`).join('|')}`;
    if (pk !== bk.pager) { bk.pager = pk; tabs.replaceChildren(...pages.map((p) => h('button', { type: 'button', role: 'tab', 'data-page': p.id, ...(phone && p.short && p.short !== p.label ? { title: p.label, 'aria-label': p.label } : {}) }, (phone && p.short) || p.label))); }
    for (const t of tabs.children) { UI.setAttr(t, 'aria-selected', String(t.dataset.page === page)); UI.setAttr(t, 'aria-current', t.dataset.page === page ? 'page' : null); }
    UI.setAttr(pager, 'hidden', pages.length < 2); UI.setAttr(prevBtn, 'hidden', !(b.swipe && pages.length > 1)); UI.setAttr(nextBtn, 'hidden', !(b.swipe && pages.length > 1));
    UI.setAttr(bookPane, 'data-book', b.id); UI.setAttr(bookBody, 'data-swipe', b.swipe ? '1' : null);
    if (fresh && bk.id !== b.id) { UI.setAttr(helpEl, 'hidden', true); UI.setAttr(helpBtn, 'aria-expanded', 'false'); }
    UI.setText(helpEl, b.help || ''); UI.setAttr(helpBtn, 'hidden', !b.help);
    if (fresh) { const t = tabs.querySelector('[aria-current=page]'); if (t && t.scrollIntoView && tabs.scrollWidth > tabs.clientWidth) t.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    if (b.card) {
      if (!bk.card || fresh) { bookCards.clear(); bookBody.replaceChildren(bookCardHost); bookBody.scrollTop = 0; bk.card = true; }
      bookCards.show(b.card(page));
    } else {
      const st = b.stamp ? b.stamp(page) : null;
      if (force || fresh || bk.card || st == null || st !== bk.stamp) {
        if (bk.card) { bookCards.clear(); bk.card = false; }
        bk.stamp = st;
        const out = b.draw(page), scrolled = bookBody.scrollTop, opened = [...bookBody.querySelectorAll('details')].map((d) => d.open), focus = doc.activeElement && bookBody.contains(doc.activeElement) && doc.activeElement.dataset.find ? doc.activeElement.selectionStart : null;
        if (typeof out === 'string') bookBody.innerHTML = out; else bookBody.replaceChildren(out);
        if (!fresh) { bookBody.querySelectorAll('details').forEach((d, i) => { if (opened[i]) d.open = true; }); bookBody.scrollTop = scrolled; } else bookBody.scrollTop = 0;
        if (focus != null) { const i = bookBody.querySelector('[data-find]'); if (i) { i.focus(); i.setSelectionRange(focus, focus); } }
      }
      b.patch?.(bookBody);
    }
    bk.id = b.id; bk.page = page;
  }
  function leaveBook() { if (bk.card) { bookCards.clear(); bookBody.replaceChildren(); bk.card = false; bk.id = null; } }
  function stepPage(d) { const s = UI.state, b = s.book && bookOf(s.book.id); if (!b || !b.pages) return; const pages = b.pages(), i = pages.findIndex((p) => p.id === pageOf(b, pages)); if (pages.length < 2) return; UI.openBook(b.id, pages[(i + d + pages.length) % pages.length].id); }
  // a swipe across a book of villages steps from one to the next
  let swipe = null;
  bookBody.addEventListener('pointerdown', (e) => { if (bookBody.dataset.swipe && e.isPrimary) swipe = { x: e.clientX, y: e.clientY }; });
  bookBody.addEventListener('pointerup', (e) => { const sw = swipe; swipe = null; if (!sw) return; const dx = e.clientX - sw.x, dy = e.clientY - sw.y; if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) stepPage(dx < 0 ? 1 : -1); });
  bookBody.addEventListener('pointercancel', () => { swipe = null; });
  bookPane.addEventListener('input', (e) => { const s = UI.state, b = s.book && bookOf(s.book.id); if (b && b.input) { b.input(e.target); bk.stamp = b.stamp ? b.stamp(pageOf(b, b.pages ? b.pages() : [])) : null; } });

  // --- what is on top: the card, a book, the clock pane ------------------------------------------------------------------
  const isPerson = (ref) => UI.kindOf(ref) === 'person';
  let menuWas = false;
  function render() {
    const s = UI.state, was = mode;
    mode = s.menu ? 'clock' : s.stack.length ? 'card' : s.book ? 'book' : null;
    UI.setAttr(board, 'hidden', !mode); UI.setAttr(board, 'data-mode', mode || null);
    UI.setAttr(cardHost, 'hidden', mode !== 'card'); UI.setAttr(bookPane, 'hidden', mode !== 'book'); UI.setAttr(clock.el, 'hidden', mode !== 'clock');
    const top = UI.top(), below = s.stack[s.stack.length - 2];
    // who is chosen: the person whose card is on top (their ring, the camera following them), else nobody
    const p = mode === 'card' && isPerson(top) ? +top.slice(1) : 0;
    if (p !== state.sel) { state.sel = p; if (!p) state.follow = false; }
    if (mode === 'card') { cards.show(top); UI.setText(kindEl, kindWord(UI.kindOf(top))); }
    else if (mode === 'book') { drawBook(); UI.setText(kindEl, bookLabel(s.book.id)); }
    else if (mode === 'clock') UI.setText(kindEl, 'The clock');
    if (mode !== 'card') cards.clear();
    if (mode !== 'book' && was === 'book') leaveBook();
    if (mode !== 'book') UI.setAttr(helpBtn, 'hidden', true);
    UI.setText(backTo, mode === 'clock' ? (top ? UI.nameOf(top) : s.book ? bookLabel(s.book.id) : 'Picture') : below ? cap(UI.nameOf(below)) : s.book && mode === 'card' ? bookLabel(s.book.id) : 'Picture');
    UI.setText(dots, mode === 'card' ? '•'.repeat(Math.min(16, s.stack.length)) : '');
    for (const b of bookBtns) UI.setAttr(b, 'aria-pressed', String(mode === 'book' && s.book.id === b.dataset.book));
    UI.setAttr(clockBtn, 'aria-expanded', String(mode === 'clock')); UI.setAttr(chip, 'aria-expanded', String(mode === 'clock'));
    if (mode === 'clock') { clock.update(true); if (s.menu !== menuWas) clock.show(s.menu); second(); }
    menuWas = s.menu;
    paintRail();
    sizeSheet(); reframe();
    if (p && state.follow) { const at = askNow({ q: 'ref', ref: `p${p}`, want: 'at' })?.at; if (at) { stage.focus.x = wx(at[0]); stage.focus.z = wx(at[1]); state.fly = null; } }
    ctx.wake?.();
  }
  const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
  const bookLabel = (id) => bookOf(id)?.label || 'Book';
  UI.onChange.push(() => render());
  UI.onChange.push(() => { if (mapLayer.ui.big) mapLayer.showMap(true); });      // (the big map takes the room there now is: the cards it put away on a phone are gone by now)
  UI.onOpen.push((ref, o) => { if (o.again && isPerson(ref)) ctx.wake?.(); });

  // open(ref, {fresh, sibling, also}): a card on the stack. A living person opened is followed, as build 25 chose them.
  function open(ref, o = {}) {
    if (o.also) cardsAlso.set(ref, o.also);
    if (isPerson(ref)) state.follow = o.follow ?? true;
    return UI.open(ref, { fresh: !!o.fresh, sibling: !!o.sibling });
  }
  const cardsAlso = new Map();
  const showCard = cards.show; cards.show = (ref, opts = {}) => showCard(ref, { ...opts, also: opts.also || cardsAlso.get(ref) });
  function toggleBook(id) { const s = UI.state; if (s.book && s.book.id === id && !s.stack.length && !s.menu) UI.closeAll(); else UI.openBook(id); }

  // clicks inside the board: in a book, its own controls (Why?, Go there, its toggles, a page, ‹ ›) and its rows; anywhere, a
  // link opens on the stack (an Also chip in place of the top), an action acts
  board.addEventListener('click', (e) => {
    // what a card's section drew (a life's rows, a village's stories): 'Go there' flies the picture to the place; 'Why?' and
    // its folds go to the section that drew them (cards.js act)
    { const cv = bookPane.contains(e.target) ? (bk.card ? bookCards : null) : mode === 'card' ? cards : null, t = cv && cv.el ? e.target.closest('[data-why],[data-go],[data-act],[data-ref]') : null;
      if (t && cv.el.contains(t) && !t.dataset.ref) {
        if (t.dataset.go) { e.preventDefault(); const [x, z] = t.dataset.go.split(',').map(Number); fly(x, z); return; }
        if (cv.act(t)) { e.preventDefault(); return; }
      } }
    if (bookPane.contains(e.target)) {
      const t = e.target.closest('[data-why],[data-go],[data-act],[data-page],[data-step],[data-ref]'), s = UI.state, b = s.book && bookOf(s.book.id);
      if (t && b && bookPane.contains(t)) {
        const d = t.dataset;
        if (d.why) { e.preventDefault(); if (b.why?.(d.why)) drawBook(true); return; }
        if (d.go) { e.preventDefault(); const [x, z] = d.go.split(',').map(Number); fly(x, z); return; }
        if (d.act) { if (b.act?.(d.act, t)) drawBook(true); paintRail(); return; }
        if (d.page) { UI.openBook(b.id, d.page); return; }
        if (d.step) { stepPage(+d.step); return; }
        if (d.ref && !d.also && !t.matches('.card2')) { e.preventDefault(); open(d.ref); return; }
      }
    }
    // (a card's own frame carries its ref too: a tap that lands on nothing of its own, a section's heading say, opens nothing)
    const a = e.target.closest('[data-ref]');
    if (a && a.matches('.card2')) return;
    if (a && board.contains(a)) { e.preventDefault(); const ref = a.dataset.ref; if (a.dataset.also) open(ref, { sibling: true }); else open(ref); return; }
    const btn = e.target.closest('[data-action]');
    if (btn) {
      const v = bookPane.contains(btn) ? bookCards : cards, act = v.action(btn.dataset.action); if (!act) return;
      if (act.follow) { const on = !(state.follow && state.sel === act.follow); state.follow = on; if (on) render(); else cards.patch(); }
      else if (act.show) { const pos = UI.posOf(act.show); if (pos) fly(pos[0], pos[1]); }
    }
  });

  // --- the second clock: the strip's figures, the card's live fields, the open book, the clock pane, the map ------------------
  function second() {
    const st = askNow({ q: 'strip' }), cal = st.cal, secs = Math.floor(st.ms / 1000) % 86400, rate = state.rate;      // (the strip's figures, of the world the picture shows: tell.js strip)
    UI.setText(sclk, `${String(Math.floor(secs / 3600)).padStart(2, '0')}:${String(Math.floor(secs / 60) % 60).padStart(2, '0')}`);
    UI.setText(srate, state.skip ? '»' : rate ? `${rate}×` : 'paused'); UI.setText(chipText, state.skip ? '»' : rate ? `${rate}×` : 'paused');
    UI.setText(fDay, `Year ${cal.year} · ${SEASONS[cal.season]} ${cal.dos}`);
    UI.setText(fSky, `${{ clear: 'clear', rain: 'rain', storm: 'storm', snow: 'snow' }[st.sky.kind]}, ${Math.round(st.sky.temp)}°${st.sky.dry >= 5 ? ', drought' : ''}`);
    UI.setText(fPop, `${st.pop} alive`);
    const hungry = st.hungry;
    UI.setAttr(warn, 'hidden', !hungry.length);
    if (hungry.length) { UI.setText(warn, `${hungry[0].name} hungry${hungry.length > 1 ? ` +${hungry.length - 1}` : ''}`); UI.setAttr(warn, 'data-ref', `v${hungry[0].id}`); }
    const e = st.last;
    UI.setText(nowText, e ? e.text : 'Nothing has happened yet.'); UI.setAttr(nowLine, 'data-ref', e ? `e${e.id}` : null);
    const shows = rate ? 'pause' : 'play';
    if (pause.dataset.shows !== shows) { pause.dataset.shows = shows; pause.replaceChildren(ico(rate ? 'pause' : 'play', 2)); pause.title = rate ? 'Pause (space)' : 'Play (space)'; pause.setAttribute('aria-label', rate ? 'Pause' : 'Play'); pause.setAttribute('aria-pressed', String(!rate)); }
    if (mode === 'card') cards.patch();
    else if (mode === 'book') drawBook();
    clock.update();
    paintRail();
    mapLayer.update();
    if (coach.on) coach.refresh();
  }
  UI.every('second', second);
  later(() => { if (mode === 'book') drawBook(); });                                    // (the worker said more of the open book: books.js)

  // --- coming back: the catch-up card: how long went by, how many were born and how many died, then the return digest (the
  // five stories of most worth since line `from`, each with its why and 'Go there', and how many smaller things: the
  // Chronicle's) ----------------------------------------------------------------------------------------------------------
  const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], wordOf = (n) => NUM[n] || String(n);
  const lapse = (ms) => { const m = Math.round(ms / 60000), hr = Math.round(m / 60), d = Math.round(hr / 24); return m < 90 ? `${Math.max(1, m)} minute${m === 1 ? '' : 's'}` : hr < 48 ? `${hr} hours` : d < 350 ? `${d} days` : d < 380 ? 'a year' : `${(d / 365).toFixed(1)} years`; };
  function catchUp({ ms, from = 0 }, told = null) {
    const d = told || away(from, (a) => catchUp({ ms, from }, a)), born = d.born, died = d.died;      // (while the worker runs the world, filled again when it answers)
    const said = !born && !died ? '' : ` ${born === 0 ? 'Nobody was born' : born === 1 ? 'One child was born' : `${cap(wordOf(born))} children were born`}; ${died === 0 ? 'nobody died' : died === 1 ? 'one person died' : `${wordOf(died)} people died`}.`;
    const line = `While you were away, ${lapse(ms)} went by.${said}`;
    cuText.textContent = line; cuBody.innerHTML = d.html; catchCard.scrollTop = 0;
    UI.setAttr(catchCard, 'hidden', false);
    return line;
  }

  // --- keys: the books, the clock, what is in view, Esc back ---------------------------------------------------------------------
  function escape() {
    if (inview.open) { inview.hide(); return true; }
    if (coach.on) { coach.skip(); return true; }
    if (state.tool) { ctx.setTool(null); return true; }
    if (state.skip) { ctx.pass(0); return true; }
    if (UI.state.stack.length || UI.state.book || UI.state.menu) { UI.back(); return true; }
    if (!catchCard.hidden) { UI.setAttr(catchCard, 'hidden', true); return true; }
    if (!noteCard.hidden && noteCard.dataset.id !== 'nocopy') { notice(null); return true; }      // (a choice that has to be made is not put away by a key)
    return false;
  }
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey || inview.open) return;
    const k = e.key.toLowerCase(), b = books().find((x) => x.key === k);
    if (b) { e.preventDefault(); toggleBook(b.id); } else if (k === 'w') { e.preventDefault(); toggleBelt(); } else if (k === 't') { e.preventDefault(); UI.toggleMenu('speed'); } else if (k === 'i') { e.preventDefault(); inview.show(); }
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
  let aimed = null;
  if (ctx.first) { coach.start(); aimAbove(); document.fonts?.ready.then(aimAbove); }
  // On a phone the first visit's box stands over the foot of the picture: the camera is moved (the camera only) so that
  // what was in the middle of the picture, the village where its folk are, stands in the part above the box. Aimed again
  // when the page's lettering has come (the box's height changes with it), unless a hand has moved the picture since.
  function aimAbove() {
    if (lay !== 'phone' || !stage || !coach.on) return;
    if (aimed) { if (stage.focus.x !== aimed.x || stage.focus.z !== aimed.z) return; stage.focus.x = aimed.bx; stage.focus.z = aimed.bz; }
    const bx = stage.focus.x, bz = stage.focus.z, f = measure(), top = coach.el.getBoundingClientRect().top, cy = f.y + f.h / 2, want = (f.y + top) / 2;
    // (the ground shown (cy - want) px below the middle becomes the middle)
    if (top > f.y + 80 && want < cy) { const [gx, gz] = groundOff(0, cy - want); stage.focus.x += gx; stage.focus.z += gz; ctx.wake?.(); }
    aimed = { bx, bz, x: stage.focus.x, z: stage.focus.z };
  }
  // the tap on the picture (demo/saga.js): what it opens, or false when it opens nothing. trusted: a real finger or mouse
  // (the first visit's first step goes on only for one of those, on a person)
  function tap(x, z, scale, trusted = false) {
    const hit = UI.pickAt(x, z, scale), s = UI.state, bare = !s.stack.length && !s.book && !s.menu;
    if (hit && hit.order < 85) {
      // tapping the same spot again opens the next of what is there (Maeya and Dugar, sharing a point, both reachable)
      const here = [hit.ref, ...hit.also]; let ref = hit.ref;
      if (UI.top() === ref && here.length > 1) ref = here[1];
      open(ref, { fresh: !bare, also: here.filter((r) => r !== ref) });
      coach.tapped(ref, trusted);
      return true;
    }
    if (!bare) { UI.closeAll(); return true; }
    if (hit) { open(hit.ref, {}); return true; }
    return false;
  }
  // the hooks the tests and the page reach (saga.ui): open a card, where a thing is on the page, the state over the
  // picture, whether a thing is in view, and look: the card on top of the stack
  const hooks = {
    open: (ref, o = {}) => open(ref, { fresh: true, ...o }),
    screenOf: (ref) => { const pos = UI.posOf(ref); return pos ? screenOf(pos, free0 || measure()) : null; },
    state: () => { const s = UI.state; return { mode, lay, book: s.book && { ...s.book }, menu: s.menu, stack: [...s.stack], sheet: s.sheet, d: s.d, coach: coach.step, inview: inview.open, catchup: !catchCard.hidden, notice: noteCard.hidden ? '' : noteCard.dataset.id || 'on' }; },
    visible: (ref) => inview.visible(ref),
    get look() { return UI.top(); },
  };
  return {
    tap, escape, open, measure, belt, aimAbove, relayout, render, second, cards, bookCards, strip, bar, board, rail, coach, inview, clock, map: mapLayer, catchUp, notice, toClock, hooks, drawBook,
    tick: (now) => { UI.tick(now); if (story.on || !storyArrow.hidden) paintStory(now); },
    story: { set: setStory, get on() { return story.on; }, get why() { return story.why; }, get cur() { return story.cur; }, get moves() { return story.moves; }, line: storyLine, arrow: storyArrow, button: storyBtn },
    get mode() { return mode; },
    get lay() { return lay; },
    // build 25's panel, as the page and the tests still call it (saga.panel): update, a tab by its old name (the book that
    // carries it), fold (the first visit put away: nothing is hushed any more), a power's outcome, the loom, the map
    compat: {
      update: (force) => { clock.update(force); paintRail(); if (force) { if (mode === 'book') drawBook(true); second(); } else mapLayer.update(); },
      show: (tab) => { if (tab === 'powers') { belt.show(true); paintRail(); return; } const id = TAB_BOOK[tab] || tab; if (bookOf(id)) UI.openBook(id); },
      fold: () => { coach.skip(); return false; },
      acted: (t, ev) => { belt.pressed(t); clock.acted(t, ev); if (mode === 'book') drawBook(true); },
      get ui() { return clock.ui; }, free: () => measure(), showMap: (big) => mapLayer.showMap(big), foresee: (w) => clock.foresee(w),
    },
  };
}
