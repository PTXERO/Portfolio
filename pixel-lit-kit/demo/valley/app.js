// Emberwick, the new page (valley.html): the shell. Five places at the foot of the screen (Valley, Stories, Powers in
// the middle, People, Tales), a rail on a wide screen with the valley always in view; a switch between the shared
// valley and My valley; the time control of each; the valley's own furniture (what is happening now, the catch-up
// banner); the panel the reading pages are drawn in, the sheet (a dialog), toasts.
// The words over the picture are written once a second at most (world.js 'second'), each node only when its words
// changed: the shell asks for no animation frame of its own and never reads layout in a frame.
import { startWorld } from './world.js?b=69';
import { createMoments } from './moments.js?b=69';
import { createFollows } from './follows.js?b=69';
import * as read from './read.js?b=69';
import { $, $$, html, raw, esc, IC, px, avatar, setHtml, setText, cap, many } from './dom.js?b=69';
import * as people from './people.js?b=69';
import * as stories from './stories.js?b=69';
import * as away from './away.js?b=69';
import * as tree from './tree.js?b=69';
import * as ties from './ties.js?b=69';
import * as powers from './powers.js?b=69';
import * as tales from './tales.js?b=69';
import * as you from './you.js?b=69';
import * as tags from './tags.js?b=69';
import * as map from './map.js?b=69';
import * as intro from './intro.js?b=69';
import * as share from './share.js?b=69';
import * as influence from './influence.js?b=69';
import * as hourglass from './hourglass.js?b=69';

const query = new URLSearchParams(location.search);
const store = { get(k, d = null) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* a private window: for this visit only */ } } };

// --- what the viewer chose (this browser only) --------------------------------------------------------------------------
const prefs = { text: 'n', still: false, battery: false, theme: 'auto', matters: false, tags: false, valley: 'shared', ...store.get('emberwick-valley-prefs', {}) };
const savePrefs = () => store.set('emberwick-valley-prefs', prefs);
function applyPrefs() {
  const root = document.documentElement;
  root.dataset.theme = prefs.theme; if (prefs.text === 'n') delete root.dataset.text; else root.dataset.text = prefs.text;
  root.classList.toggle('still', !!prefs.still);
}
if (query.get('theme')) prefs.theme = query.get('theme');
applyPrefs();
const calm = () => prefs.still || matchMedia('(prefers-reduced-motion: reduce)').matches;

// Which valley: the shared one first, unless My valley was chosen last time or the address asks (valley=mine|shared; a
// seed asks for My valley, new, kept nowhere: the tests' door).
// The two change places without the page being loaded again (world.js switchTo): which one is shown is asked of the
// world, once there is one.
const which = query.get('valley') || (query.has('seed') ? 'mine' : prefs.valley);
let wanted = which !== 'mine';                                                   // (until the world is there: the one asked for)
const isShared = () => (A.W ? A.W.shared : wanted);
function markValley(to = isShared()) {
  document.body.dataset.valley = to ? 'shared' : 'mine';
  for (const b of $$('[data-act="valley"]')) b.setAttribute('aria-pressed', String(b.dataset.v === (to ? 'shared' : 'mine')));
}
$('#youbtn').innerHTML = IC.you; $('#sh-x').innerHTML = IC.x; $('#loadicon').innerHTML = px('flame');
const wide = matchMedia('(min-width:900px)');

// --- the app the views share ------------------------------------------------------------------------------------------
const A = {
  W: null, moments: null, follows: null, prefs, query, read, store, acts: {}, views: {}, calm,
  get shared() { return isShared(); }, get sim() { return A.W.sim; }, get wide() { return wide.matches; },
  savePrefs() { savePrefs(); applyPrefs(); },
};
window.valley = A;
markValley();

// --- toasts, and the one line over the picture ------------------------------------------------------------------------------
function toast(text, act = null) {
  const t = document.createElement('div'); t.className = 'toast'; t.append(Object.assign(document.createElement('span'), { textContent: text }));
  if (act) { const b = document.createElement('button'); b.textContent = act.label; b.onclick = () => { act.go(); t.remove(); }; t.append(b); }
  $('#toasts').append(t); setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, act ? 7000 : 4200);
}
A.toast = toast;
let saidTimer = 0;
function say(text) { const el = $('#said'); clearTimeout(saidTimer); if (!text) { el.hidden = true; return; } el.textContent = text; el.hidden = false; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); saidTimer = setTimeout(() => { el.hidden = true; }, 7000); }
A.say = say;

// --- layers: what lies over the tab's own page (a detail page, the sheet, the tree, the catch-up), with the browser's back ---
const layers = []; let traveling = false; const waiting = [];
const after = (fn) => { if (traveling) waiting.push(fn); else fn(); };
const arrived = () => { traveling = false; for (const f of waiting.splice(0)) f(); };
function pushLayer(layer) { layers.push(layer); after(() => history.pushState({ vx: layers.length }, '')); }
function drop(n) { if (n > 0) after(() => { traveling = true; history.go(-n); setTimeout(() => { if (traveling) arrived(); }, 600); }); }
function closeTop(fromUi = true) { const l = layers.pop(); if (!l) return; l.close(); if (l.type === 'view') pendingScroll = l.under; if (fromUi) drop(1); show(); }
function closeAll() { const n = layers.length; while (layers.length) layers.pop().close(); drop(n); }
addEventListener('popstate', (e) => {
  if (traveling) return arrived();
  const to = Math.max(0, (e.state && e.state.vx) || 0);
  while (layers.length > to) { const l = layers.pop(); l.close(); if (l.type === 'view') pendingScroll = l.under; }
  if (to > layers.length) history.replaceState({ vx: layers.length }, '');
  show();
});
history.replaceState({ vx: 0 }, '');
A.back = () => closeTop(true);

// --- tabs and the panel -----------------------------------------------------------------------------------------------------
const TABS = [['valley', 'Valley', IC.valley], ['stories', 'Stories', IC.stories], ['powers', 'Powers', null], ['people', 'People', IC.people], ['tales', 'Tales', IC.tales]];
let tab = 'valley', side = 'stories';                                           // side: the page beside the valley on a wide screen
$('#tabs').innerHTML = TABS.map(([id, label, icon]) => (id === 'powers'
  ? html`<button class="tab power" data-act="tab" data-v="powers"><span class="orb">${IC.spark}</span>Powers</button>`
  : html`<button class="tab" data-act="tab" data-v="${id}"><span class="ico">${icon}</span>${label}</button>`)).join('');
const MAKE = { stories: () => stories.feedView(A), people: () => people.listView(A), tales: () => tales.listView(A) }; let roots = {};
const ROOT = new Proxy({}, { get: (_, k) => () => roots[k] || (roots[k] = MAKE[k]()) });
let pendingScroll = null;
const topView = () => { for (let i = layers.length - 1; i >= 0; i--) if (layers[i].type === 'view') return layers[i]; return null; };
let shown = null;                                                               // the view drawn in the panel: {key, view}
// Draw what should be on the screen now: which of the picture and the panel shows, and the panel's page.
function show() {
  const v = topView(), root = tab === 'valley' ? side : tab, panelUp = !!v || tab !== 'valley';
  document.body.dataset.show = panelUp ? 'panel' : 'stage'; document.body.dataset.tab = tab;
  for (const b of $$('#tabs .tab')) { const on = b.dataset.v === tab && !$('#sheet.on[data-kind="powers"]'); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  const want = v ? v.view : (A.wide || tab !== 'valley') ? (shown && shown.key === `root:${root}` ? shown.view : ROOT[root]()) : null;
  const key = v ? v.key : `root:${root}`;
  if (want && (!shown || shown.key !== key)) {
    const panel = $('#panel'); shown?.view.leave?.();
    shown = { key, view: want }; panel.innerHTML = String(want.render()); want.after?.(panel); panel.scrollTop = pendingScroll ?? 0;
    panel.classList.remove('enter'); void panel.offsetWidth; panel.classList.add('enter');
    if (v) $('h1', panel)?.focus?.({ preventScroll: true });
  }
  pendingScroll = null;
  if (A.W) A.W.cover(!A.wide && panelUp || recapOn() || (!A.wide && (!$('#tree').hidden || !$('#ties').hidden)));
  A.relayout?.();
}
// open a detail page over the tab's own: view = {render(), after?(root), tick?(root), leave?()}
A.push = (key, view) => {
  const top = layers[layers.length - 1], under = $('#panel').scrollTop, layer = { type: 'view', key, view, under, close() {} };
  if (top && top.type === 'view' && top.key === key) return;
  if (top && top.type === 'sheet') { layers.pop().close(); layers.push(layer); after(() => history.replaceState({ vx: layers.length }, '')); } else pushLayer(layer);
  show();
};
A.shownView = () => (shown ? shown.view : null);
A.redraw = () => { if (!shown) return; const panel = $('#panel'), y = panel.scrollTop; panel.innerHTML = String(shown.view.render()); shown.view.after?.(panel); panel.scrollTop = y; };
A.go = (t) => { if (t === 'powers') return powers.open(A); closeAll(); if (t !== 'valley' && (tab !== t || !A.wide)) shown = null; tab = t; if (t !== 'valley') side = t; show(); if (t !== 'valley') $('#panel').scrollTop = 0; };
A.acts.tab = (el) => A.go(el.dataset.v);
A.acts.back = () => A.back();
// The other valley, in place. The veil comes over the picture while it is found, the switch shows the one asked for at
// once, and the picture arrives when it is there. Asking for My valley while the shared one is still being found lets
// that go (also before the page has any world: the first visit with the server out of reach).
let door = null, changing = false;
A.acts.valley = async (el) => {
  const to = el.dataset.v, toShared = to === 'shared', veil = (line) => { document.body.classList.add('loading', 'switching'); $('#loadmsg').textContent = line; setHtml($('#loadacts'), ''); };
  if (!A.W) { if (!toShared && wanted && door) { wanted = false; markValley(false); prefs.valley = 'mine'; savePrefs(); veil('Opening My valley…'); door.toMine(); } return; }
  const W = A.W;
  if (changing) { if (!toShared && W.switching) { markValley(false); $('#loadmsg').textContent = 'Opening My valley…'; W.switchTo('mine'); } return; }
  if (toShared === W.shared) return;
  changing = true;
  try {
    closeAll(); tab = 'valley'; show();
    if (A.moments.playing) { A.moments.stop(); for (let i = 0; i < 40 && W.replaying; i++) await new Promise((r) => setTimeout(r, 50)); }
    markValley(toShared); const seg = $('#bar .seg'); seg.classList.remove('moved'); void seg.offsetWidth; seg.classList.add('moved');
    veil(toShared ? 'Finding the shared valley…' : 'Opening My valley…'); A.awayDone(); say('');
    await leaveValley();
    try { await W.switchTo(to); } catch (error) { console.error(error); toast('That valley could not be opened just now.'); }
    await enterValley();
    prefs.valley = W.shared ? 'shared' : 'mine'; savePrefs(); markValley();
    document.body.classList.remove('loading', 'switching');
    const pic = $('#picture'); pic.classList.remove('arrive'); void pic.offsetWidth; pic.classList.add('arrive');
    const u = new URL(location.href); u.searchParams.set('valley', W.shared ? 'shared' : 'mine'); for (const k of ['person', 'story', 'n']) u.searchParams.delete(k); history.replaceState(history.state, '', u.href);
    welcome(); drawTime(); nowAt = 0; drawNow(); A.relayout();
  } finally { changing = false; }
};

// --- the sheet: one dialog, with the focus kept in it and given back --------------------------------------------------------
const sheet = $('#sheet'), scrim = $('#scrim'); let sheetNow = null, sheetBack = null;
function focusable(root) { return $$('button,a[href],input,select,textarea,summary,[tabindex]:not([tabindex="-1"])', root).filter((e) => !e.disabled && e.offsetParent !== null); }
function trap(root, e) { if (e.key !== 'Tab') return; const f = focusable(root); if (!f.length) return; const first = f[0], last = f[f.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } else if (!root.contains(document.activeElement)) { e.preventDefault(); first.focus(); } }
// openSheet({title, body (html), kind, tick(root), closed()}): replaces an open sheet in place
A.openSheet = (o) => {
  const had = layers.length && layers[layers.length - 1].type === 'sheet';
  if (!had) { sheetBack = document.activeElement; pushLayer({ type: 'sheet', close: () => { sheet.classList.remove('on'); scrim.classList.remove('on'); sheet.removeAttribute('data-kind'); const s = sheetNow; sheetNow = null; s?.closed?.(); try { sheetBack?.focus?.({ preventScroll: true }); } catch { /* gone */ } } }); } else sheetNow?.closed?.();
  sheetNow = o; sheet.dataset.kind = o.kind || '';
  $('#sh-title').textContent = o.title; $('#sh-body').innerHTML = String(o.body); $('#sh-body').scrollTop = 0; o.after?.($('#sh-body'));
  sheet.classList.add('on'); scrim.classList.add('on'); sheet.focus({ preventScroll: true }); show();
};
A.sheetKind = () => (sheetNow ? sheetNow.kind || '' : null);
A.sheetBody = (body, title = null) => { if (!sheetNow) return; if (title != null) $('#sh-title').textContent = title; setHtml($('#sh-body'), body); };
A.closeSheet = () => { if (layers.length && layers[layers.length - 1].type === 'sheet') closeTop(true); };
A.acts.closeSheet = () => A.closeSheet();
sheet.addEventListener('keydown', (e) => trap(sheet, e));

// --- the catch-up and the tree are layers too (away.js, tree.js draw them) --------------------------------------------------
const recapOn = () => $('#recap').classList.contains('on');
A.openLayer = (type, close) => pushLayer({ type, close });
A.closeLayer = (type) => { if (layers.length && layers[layers.length - 1].type === type) closeTop(true); };
A.trap = trap; A.show = show;

// --- one listener for every button on the page ------------------------------------------------------------------------------
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  const fn = A.acts[el.dataset.act]; if (fn) { e.preventDefault(); fn(el, e); }
});
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (layers.length) { e.preventDefault(); closeTop(true); } return; }
  if (e.target.closest?.('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey || !A.W) return;
  if (layers.length) return;
  if (e.key === '+' || e.key === '=') A.W.zoomBy(1); else if (e.key === '-') A.W.zoomBy(-1);
  else if (e.key === ' ' && !A.shared && e.target === document.body) { e.preventDefault(); A.W.setRate(A.W.state.rate ? 0 : A.W.state.was || 1); drawTime(); }
});

// --- start the world ---------------------------------------------------------------------------------------------------------
const stageEl = $('#stage');
let freeBox = null;
const measure = () => { const r = stageEl.getBoundingClientRect(); freeBox = r.width > 40 && r.height > 40 ? { x: r.left, y: r.top, w: r.width, h: r.height } : freeBox; };
A.stageBox = () => freeBox;
A.relayout = () => { const was = freeBox && `${freeBox.x},${freeBox.y},${freeBox.w},${freeBox.h}`; measure(); if (A.W && freeBox && was !== `${freeBox.x},${freeBox.y},${freeBox.w},${freeBox.h}`) A.W.layout(); };
measure(); addEventListener('resize', () => { measure(); show(); });
wide.addEventListener('change', () => show());

function sharedCard(now) {
  const card = $('#netcard'), down = now.st !== 'live';
  if (!down || !now.line || !isShared()) { card.hidden = true; return; }
  card.hidden = false;
  setHtml(card, html`<div class="row"><i class="spinner" aria-hidden="true"></i><b>${now.st === 'resting' ? 'The valley is resting' : now.st === 'growing' ? 'The valley is getting ready' : "The Valley can't be reached"}</b></div><p>${now.st === 'down' ? String(now.line || '').replace("The Valley can't be reached. ", '') : now.line}</p><div class="btnrow"><button class="btn light" data-act="valley" data-v="mine">Open My valley</button></div>`);
  if (document.body.classList.contains('loading') && isShared()) { $('#loadmsg').textContent = now.line; setHtml($('#loadacts'), html`<button class="btn light" data-act="valley" data-v="mine">Open My valley</button>`); }
}

let W, awayReady = false; const awayEarly = [];
try {
  // (the shared valley not found after a while: My valley is offered, and the page goes on looking)
  const slow = wanted ? setTimeout(() => { if (!document.body.classList.contains('loading') || !wanted) return; if (/^Finding/.test($('#loadmsg').textContent)) $('#loadmsg').textContent = 'Still looking for the shared valley. It may be resting, or out of reach.'; setHtml($('#loadacts'), html`<button class="btn light" data-act="valley" data-v="mine">Open My valley</button>`); }, 7000) : 0;
  W = await startWorld({ canvas: $('#picture'), shared: wanted, query, free: () => freeBox, said: (line) => { $('#loadmsg').textContent = line; }, early: (d) => { door = d; }, hear: { shared: sharedCard, away: (a) => (awayReady ? offerAway(a) : awayEarly.push(a)) } });
  A.W = W; door = null;
  clearTimeout(slow);
} catch (error) {
  console.error(error); document.body.classList.add('failed');
  $('#loadmsg').textContent = `The valley could not be opened on this device. ${String(error && error.message || error)}`;
  throw error;
}
// What belongs to the valley shown: who is followed in it, and the moments kept of it. Made again when the other valley
// comes on (the pages' listeners stay: A.onFollows).
const followHears = [];
A.onFollows = (fn) => { followHears.push(fn); };
const heldSaid = () => { if (!W.shared && W.heldWhy) toast(W.heldWhy === 'newer' ? 'Your valley was saved by a newer version of this page. It is safe; what you see is a new valley and is not kept.' : W.heldWhy === 'unread' ? 'The valley kept on this device could not be read just now. It has not been touched; nothing done here is kept.' : 'Your kept valley could not be opened here. It has been put aside, not thrown away.'); };
async function enterValley() {
  const valleyKey = W.shared ? `s${W.sharedNow.valley ?? 0}` : `m${W.S.seed}`;
  A.valleyKey = valleyKey;
  A.follows = await createFollows({ shared: W.shared, query, store, valleyKey });
  A.follows.on((l) => { for (const f of followHears) f(l); });
  A.moments = await createMoments(W, { valley: valleyKey, on: { still: () => stories.stillTaken?.(A) } });
  roots = {}; shown = null; nowC = null; nowKey = '';
  if (awayReady) { show(); for (const f of followHears) f(A.follows.list); heldSaid(); }
  if (A.infl) { if (W.shared) A.infl.refresh(); else A.infl.leave(); }
}
async function leaveValley() { A.moments?.close?.(); }
A.enterValley = async () => { await leaveValley(); await enterValley(); welcome(); drawTime(); nowAt = 0; drawNow(); A.relayout(); };
let nowKey = '', nowAt = 0, nowC = null;
await enterValley();
markValley(); prefs.valley = W.shared ? 'shared' : 'mine';
document.body.classList.remove('loading', 'switching');
heldSaid();

// --- the valley's own furniture ------------------------------------------------------------------------------------------------
const SPEEDS = [[0, 'Pause', 'stopped'], [1, '1×', 'real time'], [10, '10×', ''], [100, '100×', ''], [1000, '1000×', 'a day in 90 s']];
// (written only when changed: nothing touches the page while nothing changes)
const hide = (el, v) => { if (el.hidden !== v) el.hidden = v; };
const setAttr = (el, k, v) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); };
function drawTime() {
  const c = read.clock(W.sim), st = W.state, k = st.skip;
  const shared = W.shared, speed = shared ? '' : W.replaying ? '' : k ? '' : st.rate === 0 ? ' · Paused' : st.rate === 1 ? '' : ` · ${st.rate}×`;
  // (build 55) the shared valley on the real clock: its date is New York's, and its year the valley's own
  const rc = A.hg && !W.replaying ? A.hg.clockWords() : null;
  setHtml($('#timepill'), html`${c.dark ? IC.moon : IC.sun}<span><b class="clock">${c.time}</b> · ${rc ? rc.date : c.part}${speed}</span>`);
  setAttr($('#timepill'), 'aria-label', rc ? `Time: ${rc.long}. Open the time control.` : `Time: ${c.time}, ${c.part}, ${c.date}${speed}. Open the time control.`);
  const live = $('#livepill');
  if (shared && !(A.hg && A.hg.ageOpen)) { const n = W.sharedNow.watchers, ok = W.sharedNow.st === 'live'; hide(live, false); setHtml(live, html`${ok ? raw('<i class="dot" aria-hidden="true"></i>') : ''}<span><b>${ok ? 'Live' : cap(W.sharedNow.st)}</b>${ok && n != null ? ` · ${n} watching` : ''}</span>`); } else hide(live, true);
  // time let pass, or caught up: how far it has got, and a way to stop
  const bar = $('#replaybar');
  if (k && !W.replaying) { hide(bar, false); const done = Math.max(0, Math.min(100, Math.round(100 * (W.skipAt() - k.from) / Math.max(1, k.until - k.from)))); setHtml(bar, html`<div class="tx"><b>${k.away ? 'Catching up on the time you were away' : 'Skipping ahead'}</b><span>${c.date} · ${done}%</span></div><button class="btn light" data-act="stopSkip">Stop here</button>`); }
  else if (!W.replaying && !A.replayBusy) hide(bar, true);
}
A.acts.stopSkip = () => { W.pass(0); drawTime(); };
function drawNow() {
  const el = $('#now');
  if (W.replaying || W.state.skip) { hide(el, true); return; }
  if (performance.now() - nowAt < 6000 && nowC) return;                             // (it stays long enough to be read)
  const c = read.happening(W.sim, W.state.rate); nowAt = performance.now();
  if (!c) { hide(el, true); nowC = null; return; }
  nowC = c; hide(el, false);
  const swap = c.key !== nowKey; nowKey = c.key;
  setHtml(el, html`${c.who ? avatar(c.who.colors) : html`<span class="avatar">${px('flame', 'px')}</span>`}<div><div class="k"><i class="dot" aria-hidden="true"></i>Happening now${c.badge ? html` · <b>${c.badge}</b>` : ''}</div><div class="t">${c.quote ? html`${c.quote}: “${c.text}”` : c.text}</div>${c.why ? html`<div class="w"><b>Why?</b> “${c.why}.”</div>` : ''}</div>`);
  if (swap && !calm()) { el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap'); }
}
A.acts.nowpeek = () => { const c = nowC; if (!c) return; if (c.at) W.flyTo(c.at.x, c.at.z); if (c.who) people.peek(A, c.who.id); };
A.acts.time = () => you.timeSheet(A);
A.acts.you = () => you.open(A);
A.acts.describe = () => you.describe(A);
A.drawTime = drawTime;

// what a tap on the picture finds
W.on('tap', (t) => {
  if (A.onTap && A.onTap(t)) return;
  if (W.replaying) return;
  if (t.ref) { const th = read.thing(W.sim, t.ref); if (th) return people.openThing(A, th, t); }
  if (t.told) say(t.told);
});
W.on('story', (on) => { if (!on && prefs.matters) { prefs.matters = false; savePrefs(); toast('“Show me what matters” is off: you moved the picture yourself.'); } });
if (prefs.matters) W.followStory(true);
if (prefs.battery) W.look.set(3, performance.now());

// the catch-up: offered as a banner (never opened by itself)
let awayNow = null;
function offerAway(a) {
  const d = away.digest(A, awayNow ? { from: Math.min(awayNow.from ?? a.from, a.from ?? awayNow.from), ms: awayNow.ms + a.ms } : a); if (!d) return;
  awayNow = d;
  const el = $('#away'); el.hidden = false;
  setHtml(el, html`<span class="ring"><i>${px('flame', 'px')}</i></span><span class="tx"><b>While you were away</b><small>${awayNow.banner}</small></span>${IC.chev}`);
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
}
awayReady = true; for (const a of awayEarly.splice(0)) offerAway(a);
A.acts.recap = () => { if (awayNow) away.open(A, awayNow); };
A.awayDone = () => { awayNow = null; $('#away').hidden = true; };

// once a second: the words over the picture, the open page's and the sheet's live parts
W.on('second', () => {
  if (document.hidden) return;
  if (document.body.dataset.show === 'stage' || A.wide) { drawTime(); drawNow(); }
  if (shown && shown.view.tick && (document.body.dataset.show === 'panel' || A.wide)) shown.view.tick($('#panel'));
  if (sheetNow && sheetNow.tick) sheetNow.tick($('#sh-body'));
});
W.on('skip', () => { drawTime(); });
W.on('world', () => { nowC = null; if (shown && !W.replaying) A.redraw(); });

for (const m of [influence, people, stories, away, tree, ties, powers, tales, you, tags, map, intro, share, hourglass]) m.install?.(A);
if (W.shared) A.infl.refresh();
show(); drawTime(); drawNow();
function welcome() {
  const c0 = read.clock(W.sim), v0 = read.villages(W.sim)[0];
  say(W.shared ? `Welcome. It's ${c0.part.toLowerCase()} in the shared valley.` : `Welcome${W.kept ? ' back' : ''}. It's ${c0.part.toLowerCase()} in ${v0 ? v0.name : 'your valley'}. Tap anyone to see what they are doing, and why.`);
}
welcome();
$('#mapbtn').hidden = false; setHtml($('#mapbtn'), html`${IC.map}<span>Map</span>`);
// a link to somebody or to a story (share.js makes them), and the first visit's three cards
share.arrive(A); intro.offer(A);
if (query.get('away')) setTimeout(() => W.awayFor(+query.get('away') * 3600000), 500);
