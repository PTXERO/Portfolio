// Emberwick Saga, the page: what lies behind the clock (UI-1), and the powers. A tap on the strip's clock (or the time
// chip, or T) opens the clock pane over the picture, in the clock menu's five segments (shell.js SEGMENTS), each item
// registered with UI.clockItem:
//   speed     how fast time runs (every speed a 44 px stop), letting time pass (an hour to a year), your clock
//   back      turning back time: the markers kept (on arrival, before each thing you do, at midnight and each new year)
//   ahead     the loom (a copy of the world run ahead in secret), and your powers
//   worlds    save, load, download, a new world from a seed; the kept valleys, each with its way back (build 31: a
//             valley is never written over without a copy being kept first; saga.js goBack and putAside, keep.js);
//             time passing while you are away
//   comfort   this valley's figures, the text step and the hand, the first visit again, the keys and the other pages, about
// build 25 kept all of this on its Powers tab and over the side board; the weather's powers, a book of their own until
// build 38, are on the belt over the picture since build 39 (belt.js: the rail's Powers button, W, and a row here). While
// time is let pass, how far it has got, and Stop, stand in the strip (skipping).
// Every write is made only when what it shows has changed. Using it writes to the world only as build 25's controls did
// (a speed, a skip, a marker returned to, a world loaded or made): reading it never does.
// Since build 37 it asks for the figures it shows (page/route.js askNow, of the world the picture shows: tell.js clock),
// for a save, and for the loom's vision run on a copy beside the simulation (tell.js loom); a world made or loaded is the
// host's (ctx.bind, ctx.createSim: demo/saga.js).
import { UI, state } from './hub.js?b=55';
import { DAY, SEASON, YEAR, SPEEDS } from '../sim.js?b=55';
import { calendarOf } from '../clock.js?b=55';
import { SEASONS } from '../world.js?b=55';
import { askNow } from './route.js?b=55';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const when = (t) => { const c = calendarOf(t); return `Year ${c.year}, ${SEASONS[c.season]} ${c.dos}`; };
const clock = () => askNow({ q: 'clock' });

// How long something takes, said the way a person would say it.
const span = (secs) => (secs < 90 ? `${Math.max(1, Math.round(secs))} s` : secs < 5400 ? `${Math.round(secs / 60)} min` : secs < 129600 ? `${(secs / 3600).toFixed(secs < 36000 ? 1 : 0)} h` : `${(secs / 86400).toFixed(secs < 864000 ? 1 : 0)} days`);
const hhmm = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
export const KIT = [['./index.html', 'Campfire'], ['./characters.html', 'Character workshop'], ['./life.html', 'Emberwick'], ['./saga.html', 'Saga']];
export const LEDE = 'A valley, a fire, and eleven people, in real time: a second is a second and a year is 365 days. Every choice is somebody\'s and every action is drawn. Slide the speed up, or let time pass. You are the weather.';

// what the pane keeps: the last power's outcome and the loom's visions (the page's own, not the world's)
// (kept: what the kept valleys' part last has to say; ask: a question the watcher has to answer before a valley is let go)
export const ui = { note: '', vision: null, lastVision: null, kept: '', ask: null };
let ctxNow = null;

// The powers: since build 39 on a belt over the picture (belt.js, made by furniture.js), no longer a book; the pane keeps a
// way to it, and the last power's outcome.
export function installPage() {}

// createClockPane(ctx) -> { el, skipping, update(force), acted(tool, ev), foresee(which), visible }
// ctx: setRate, pass, syncClock, stepWith, yours, bind, createSim, focusOn, setAway, setTool, keeps, say, coach() (the first
// visit again), text and hand (the comfort settings: [value, label] lists and a repaint)
export function createClockPane(ctx) {
  ctxNow = ctx;
  const doc = document;
  const h = (tag, attrs, ...kids) => { const el = doc.createElement(tag); if (attrs) for (const k in attrs) if (attrs[k] != null && attrs[k] !== false) el.setAttribute(k, attrs[k] === true ? '' : attrs[k]); for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : doc.createTextNode(String(c))); return el; };
  const btn = (label, fn, attrs = {}) => { const b = h('button', { type: 'button', ...attrs }, label); b.onclick = fn; return b; };
  const set = (e, t) => UI.setText(e, t), attr = (e, k, v) => UI.setAttr(e, k, v);

  // --- speed: every speed a stop, and what it means ---------------------------------------------------------------
  const stops = h('div', { class: 'stops', role: 'group', 'aria-label': 'How fast time runs' }, ...SPEEDS.map((r) => btn(`${r}×`, () => ctx.setRate(r), { 'data-rate': String(r), 'aria-pressed': 'false' })));
  const rateText = h('p', { class: 'rate' });
  // letting time pass: an hour, to dawn, a day, a week, a season, a year; while it runs, how far it has got (in the strip), and Stop
  const toDawn = () => { const c = clock().sun; return ((c.up - c.h + 24) % 24) || 24; };
  const skips = h('div', { class: 'skip' }, ...[['1 h', 1, 'One hour'], ['To dawn', toDawn, 'Until the sun next comes up'], ['1 day', 24, 'A day and a night'], ['1 week', 168, 'Seven days'], ['Season', 24 * 365 / 4, 'A quarter of a year'], ['Year', 24 * 365, 'A whole year. This takes a while.']]
    .map(([label, hours, title]) => btn(label, () => ctx.pass(typeof hours === 'function' ? hours() : hours), { title })));
  const skipBar = h('b', null), skipText = h('span', null), skipStop = btn('Stop', () => ctx.pass(0));
  const skipping = h('div', { class: 'skipping', hidden: true }, skipText, h('div', { class: 'meter' }, skipBar), skipStop);
  // your clock: let time pass until the valley's clock reads what yours does, then keep in step with it
  const syncTime = btn('Time', () => ctx.syncClock(false), { title: 'Let time pass until the valley\'s clock reads what yours does (less than a day), then run in real time' });
  const syncDate = btn('Time + date', () => ctx.syncClock(true), { title: 'Let time pass until the valley\'s clock and its day of the year are yours (up to a year: the 20th of March is the first day of spring), then run in real time' });
  const syncNote = h('span', { class: 'note' }), syncs = h('div', { class: 'skip sync' }, syncTime, syncDate, syncNote);

  // --- what is drawn from the page's own state each time it changes: markers, the loom, worlds, this valley -------------
  const backBox = h('div', { class: 'snaps' }), loomBox = h('div', { class: 'loom' }), worldsBox = h('div', { class: 'worlds' }), keptBox = h('div', { class: 'keptc' }), awayBox = h('div', { class: 'away' }), valleyBox = h('p', { class: 'muted' });
  const boxes = [
    [backBox, () => `<p class="muted">It will go the same way unless you act.</p><div class="fam-row">${state.snaps.map((s, i) => `<button type="button" data-snap="${i}">${esc(s.label)} · ${s.pop}</button>`).join('') || '<span class="muted">No markers yet.</span>'}</div>`, () => state.snaps.map((s) => s.label).join('|')],
    [loomBox, loomHtml, () => { const v = ui.vision; return v ? `${v.running ? v.progress : v.from}|${v.changed ? 1 : 0}` : ''; }],
    [worldsBox, () => `<div class="row"><button type="button" data-act="save">Save</button><button type="button" data-act="load">Load</button><button type="button" data-act="export">Download</button></div><div class="row"><label>Seed <input type="number" class="seed" value="${clock().seed}" min="1" max="99999"></label><button type="button" data-act="new">New world</button></div>${askHtml('worlds')}`, () => `${clock().seed}|${askKey()}`],
    [keptBox, keptHtml, () => { const k = ctx.kept; return k ? `${k.copies.map((m) => m.key).join(',')}|${k.same}|${k.undo}|${k.fresh}|${k.held ? `${k.held.why}${k.held.what || ''}` : ''}|${k.copied}|${ui.kept}|${askKey()}` : ''; }],
    [awayBox, () => { const keeps = ctx.keeps !== 'none'; return `<div class="row"><label class="check"><input type="checkbox" data-act="away" ${state.away ? 'checked' : ''}${keeps ? '' : ' disabled'}>Time passes while you are away</label></div><p class="muted">${!keeps ? 'This browser will not let the page keep anything, so this world lasts only as long as the page stays open.' : state.away ? 'The world keeps itself in this browser: nobody has to save it. Hide the page or close it and the valley goes on at the speed you left it, for up to a year of its own time. Leave it paused and it waits for you.' : 'The world keeps itself in this browser: nobody has to save it. While you are away it waits for you.'}</p>`; }, () => `${state.away}|${ctx.keeps}`],
    [valleyBox, () => { const c = clock(); return `World ${c.seed} · ${c.events} events remembered · ${c.gods} acts of god.${ui.note ? ` ${esc(ui.note)}` : ''}`; }, () => { const c = clock(); return `${c.seed}|${c.events}|${c.gods}|${ui.note}`; }],
  ];
  const keys = boxes.map(() => null);
  // The kept valleys (build 31, keep.js): each copy said in a sentence, with the way back to it. The day a copy was made
  // is the watcher's own day; the valley's own date is said where the record gives its hour. A copy is made before an
  // update first opens a valley (the last two are kept), and of the valley on the screen when the watcher goes back to
  // a copy, begins a new world or loads a saved one (up to three: a fourth is kept only once the watcher has agreed to
  // let the oldest go, which is what ui.ask asks).
  const OWNED = { back: 'The valley you had when you went back', new: 'The valley you had before you began a new one', load: 'The valley you had before you loaded a saved one', found: 'A valley that was kept here and that this page had not opened' };
  const day = (ms) => { const d = new Date(ms); return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} at ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }, at = (m) => (m.t != null ? `, at ${when(m.t)}` : '');
  const sayCopy = (m) => (m.why === 'update' ? `Your valley as an earlier version of this page left it${at(m)}. Kept on ${day(m.at)}, before the update first opened it.` : `${OWNED[m.why] || OWNED.found}${at(m)}. Put aside on ${day(m.at)}.`);
  const askKey = () => (ui.ask ? `${ui.ask.act}|${ui.ask.why}|${ui.ask.drop}` : '');
  function askHtml(where) {
    const a = ui.ask; if (!a || a.where !== where) return '';
    const k = ctx.kept, d = a.drop && k ? k.copies.find((m) => m.key === a.drop) : null, doing = a.act.startsWith('back:') ? 'go back' : a.act === 'load' ? 'load the saved world' : 'begin a new world';
    const said = d ? sayCopy(d) : '';
    return a.why === 'full' && d
      ? `<div class="ask"><p class="note">Three valleys that you put aside are kept already. To keep the valley you have now as well, the oldest of them must be let go: ${esc(said.charAt(0).toLowerCase() + said.slice(1))}</p><div class="row"><button type="button" data-act="ask:yes">Let it go and ${doing}</button><button type="button" data-act="ask:no">Stay here</button></div></div>`
      : `<div class="ask"><p class="note">The valley you have now could not be kept first: this browser would not take a copy of it. If you ${doing} all the same, it is gone.</p><div class="row"><button type="button" data-act="ask:yes">${doing.charAt(0).toUpperCase() + doing.slice(1)} without keeping it</button><button type="button" data-act="ask:no">Stay here</button></div></div>`;
  }
  function keptHtml() {
    const k = ctx.kept;
    if (!k) return '<p class="muted">This browser will not let the page keep anything, so there is no copy to go back to.</p>';
    const h = k.held, load = '<div class="row"><button type="button" data-act="reload">Load the page again</button></div>';
    if (h && h.why === 'newer') return `<p class="note">This browser holds a valley that a newer version of this page saved. This older page has not opened that valley and will not write over it, so nothing done here is kept. Load the page again to get the newer version.</p>${load}`;
    if (h && h.why === 'unread') return `<p class="note">The valley kept in this browser could not be read this time. It has not been touched, and nothing done here is kept.</p>${load}`;
    const held = !h ? '' : h.why === 'nocopy' && h.what === 'new' && h.full ? '<p class="note">You asked for a new valley, but three valleys that you put aside are kept already, and the valley kept in this browser cannot be put aside as well until one of them is let go. It has not been touched, and nothing done in this new one is kept. Open it from the card over the picture, and begin the new valley here: you are then asked which one to let go.</p>'
      : h.why === 'nocopy' && h.what === 'new' ? `<p class="note">You asked for a new valley, but the valley kept in this browser could not be put aside first. It has not been touched, and nothing done in this new one is kept.</p>${load}`
      : h.why === 'nocopy' ? '<p class="note">No copy of your valley could be kept before this update. So that your valley is not written over, nothing done now is kept.</p><div class="row"><button type="button" data-act="choose">Choose what to do</button></div>'
        : `<p class="note">A valley is kept in this browser that this page did not open, and there is no room left to keep a copy of it. It has not been touched, and nothing done here is kept. Load the page again to open it.</p>${load}`;
    const list = k.copies.slice().reverse();
    const one = (m) => {
      // (the copy the valley on the screen is, with nothing lived since: no button, it is here. A copy that a newer
      // version of the page wrote: no button, this page could not open it)
      const here = k.fresh && k.from && k.from.key === m.key, newer = m.b > k.build;
      return `<li><p>${esc(sayCopy(m))}${here ? ' This is the valley on the screen now.' : newer ? ' A newer version of this page saved it, so this older page cannot open it. Load the page again to get the newer version.' : ''}</p>${here || newer || h ? '' : `<div class="row"><button type="button" data-act="back:${esc(m.key)}">${m.key === k.undo ? 'Undo going back' : 'Go back'}</button></div>`}${ui.ask && ui.ask.act === `back:${m.key}` ? askHtml('kept') : ''}</li>`;
    };
    return `${held}<p class="muted">A valley is never written over without a copy of it being kept first in this browser: before an update first opens it, when you go back to a copy, and when you begin a new world or load a saved one (a valley less than a day old is not kept). The last two copies from before updates are kept, and up to three valleys that you put aside yourself.</p>${
      list.length ? `<ul class="keptl">${list.map(one).join('')}</ul>${h ? '' : '<p class="muted">Going back opens the copy as it was left. The valley you have now is first put aside as a copy in its turn, so going back can be undone. (Only where it is one of these copies with nothing lived in it since is no second copy made of it.)</p>'}` : '<p class="muted">None is kept yet.</p>'}${
      ui.kept ? `<p class="note">${esc(ui.kept)}</p>` : ''}`;
  }
  function loomHtml() {
    const v = ui.vision;
    let out = `<div class="row">${v?.running ? `<button type="button" disabled>Weaving… ${Math.round(v.progress * 100)}%</button>` : [['day', 'A day'], ['week', 'A week'], ['season', 'A season'], ['year', 'A year']].map(([k, label]) => `<button type="button" data-span="${k}">${label} ahead</button>`).join('')}</div>`;
    if (v && !v.running) {
      out += `<div class="vision"><p>From ${esc(when(v.from))}: <b>${v.pop0}</b> people become <b>${v.pop1}</b>. ${v.births} born, ${v.deaths} dead.</p><ol class="chron">${v.events.map((e) => `<li class="ev w${e.w} ${v.changed?.fresh.has(e.text) ? 'fresh' : ''}"><time>${esc(when(e.t))}</time><span>${esc(e.text)}</span></li>`).join('') || `<li class="ev"><span>A quiet ${v.word}.</span></li>`}</ol>`;
      if (v.changed) out += `<p class="note">Since your last vision you changed the future: ${v.changed.fresh.size} new thing${v.changed.fresh.size === 1 ? '' : 's'} will happen (marked), and ${v.changed.gone.length} will no longer happen.</p>${v.changed.gone.length ? `<ol class="chron">${v.changed.gone.map((t) => `<li class="ev gone"><span>${esc(t)}</span></li>`).join('')}</ol>` : ''}`;
      out += '</div>';
    }
    return out;
  }

  // --- comfort ---------------------------------------------------------------------------------------------------------
  const textBtns = [['standard', 'Standard'], ['larger', 'Larger']].map(([v, label]) => btn(label, () => { UI.set('text', v); paintComfort(); }, { 'data-text': v }));
  const handBtns = [['right', 'Right'], ['left', 'Left']].map(([v, label]) => btn(label, () => { UI.set('hand', v); paintComfort(); }, { 'data-hand': v }));
  const paintComfort = () => { for (const b of textBtns) attr(b, 'aria-pressed', String(UI.get('text') === b.dataset.text)); for (const b of handBtns) attr(b, 'aria-pressed', String(UI.get('hand') === b.dataset.hand)); };
  const again = btn('Show me around again', () => ctx.coach?.());

  // --- the clock menu's items, registered (the pane draws them by segment, in order) -------------------------------------
  const item = (ord, seg, id, label, mount) => UI.clockItem(ord, seg, id, { label, sum: () => label, mount });
  // The two valleys, side by side (build: the shared valley): this browser's own, and the one the server lives for everyone.
  const valleys = () => h('div', { class: 'row valleys', role: 'group', 'aria-label': 'Which valley' }, h('a', { class: 'vbtn', href: './saga.html', 'aria-current': ctx.shared ? null : 'page' }, 'My valley'), h('a', { class: 'vbtn', href: './saga.html?valley=shared', 'aria-current': ctx.shared ? 'page' : null }, 'Shared valley'));
  if (!UI.clockItems().length && ctx.shared) {
    item(5, 'speed', 'valleys', 'Valleys', () => [valleys(), h('p', { class: 'muted' }, 'This is the shared valley: one world, lived by the server, the same moment for everyone who watches it, on a phone or a computer. It keeps real time, one to one with the date and the hour in New York (a valley begun before build 55 runs at twelve times until its new age), lives a year at the Turning every Sunday, and goes on while nobody watches; come back tomorrow and the card tells you what happened. Speeds, skips, looking ahead and new worlds are for My valley, which stays in this browser as it was. Powers here cost Influence and are sent from the new page (valley.html); what others send shows here too.'), h('p', null, h('a', { href: './privacy.html' }, 'What the server keeps: the world, anonymous counts, and an account only if you make one.'))]);
    item(7, 'speed', 'account', 'Your account', () => [ctx.acctBox]);
    item(60, 'comfort', 'valley', 'This valley', () => [valleyBox]);
    item(70, 'comfort', 'comfort', 'Comfort', () => [h('div', { class: 'row' }, h('span', { class: 'muted' }, 'Text'), ...textBtns), h('div', { class: 'row' }, h('span', { class: 'muted' }, 'Hand'), ...handBtns), h('div', { class: 'row' }, again)]);
    item(80, 'comfort', 'keys', 'Keys and the other pages', () => [h('p', { class: 'muted' }, 'V P C L the books, T the clock, + and - zoom, Esc back.'), h('nav', { class: 'kitnav', 'aria-label': 'The other pages of the kit' }, ...KIT.map(([href, label]) => h('a', { href, 'aria-current': label === 'Saga' ? 'page' : null }, label)))]);
    item(90, 'comfort', 'about', 'About', () => [h('p', { class: 'about' }, h('b', { class: 'title' }, 'Emberwick ', h('span', null, 'Saga')), ' ', LEDE)]);
  }
  if (!UI.clockItems().length) {
    item(5, 'speed', 'valleys', 'Valleys', () => [valleys()]);
    item(10, 'speed', 'speed', 'How fast time runs', () => [stops, rateText]);
    item(20, 'speed', 'pass', 'Let time pass', () => [skips]);
    item(25, 'speed', 'yours', 'Your clock', () => [syncs]);
    item(30, 'back', 'back', 'Turn back time', () => [backBox]);
    item(40, 'ahead', 'loom', 'Look ahead: the loom', () => [h('p', { class: 'muted' }, 'Run a copy of the world ahead in secret. Nothing here is chance: unless you interfere, this is exactly what will happen.'), loomBox]);
    item(45, 'ahead', 'powers', 'Your powers', () => [h('p', { class: 'muted' }, 'On the belt over the picture: pick one, then a place on the land. Each power has an allowance that fills again over a day; a press beyond it, or before your own wait is over, only adds to what is gathering.'), h('div', { class: 'row' }, btn('Show the belt', () => ctx.belt?.()))]);
    item(50, 'worlds', 'worlds', 'Worlds', () => [worldsBox]);
    item(52, 'worlds', 'kept', 'Kept valleys', () => [keptBox]);
    item(55, 'worlds', 'away', 'While you are away', () => [awayBox]);
    item(60, 'comfort', 'valley', 'This valley', () => [valleyBox]);
    item(70, 'comfort', 'comfort', 'Comfort', () => [h('div', { class: 'row' }, h('span', { class: 'muted' }, 'Text'), ...textBtns), h('div', { class: 'row' }, h('span', { class: 'muted' }, 'Hand'), ...handBtns), h('div', { class: 'row' }, again)]);
    item(80, 'comfort', 'keys', 'Keys and the other pages', () => [h('p', { class: 'muted' }, 'V P C L the books, W the powers, T the clock, Space pause, , and . the speed, + and - zoom, Esc back.'), h('nav', { class: 'kitnav', 'aria-label': 'The other pages of the kit' }, ...KIT.map(([href, label]) => h('a', { href, 'aria-current': label === 'Saga' ? 'page' : null }, label)))]);
    item(90, 'comfort', 'about', 'About', () => [h('p', { class: 'about' }, h('b', { class: 'title' }, 'Emberwick ', h('span', null, 'Saga')), ' ', LEDE)]);
  }
  const cBig = h('time', { class: 'cbig' }), cLine = h('p', { class: 'cline' });
  const el = h('div', { class: 'pane clockpane', hidden: true }, h('div', { class: 'chead' }, cBig, cLine));
  const segs = {};
  for (const seg of ['speed', 'back', 'ahead', 'worlds', 'comfort']) {
    const items = UI.clockItems(seg); if (!items.length) continue;
    const box = h('section', { class: 'seg', 'data-seg': seg });
    for (const it of items) box.append(h('h3', null, it.label), ...it.mount());
    segs[seg] = box; el.append(box);
  }

  // --- what the pane's buttons do ------------------------------------------------------------------------------------
  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-snap],[data-span],[data-act]'); if (!t) return; const d = t.dataset;
    if (d.snap) { const s = state.snaps[+d.snap]; state.snaps.length = +d.snap + 1; ctx.bind(ctx.createSim({ state: s.data }), s.snowLay); ui.vision = ui.lastVision = null; ui.note = `Returned to ${s.label}.`; ctx.say(ui.note); return update(true); }
    if (d.span) { foresee(d.span); return; }
    if (d.act.startsWith('back:')) {
      // (three of the watcher's own valleys kept already, and this one to be put aside as well: which is to go is asked first)
      const key = d.act.slice(5), k = ctx.kept; ui.kept = '';
      if (k && !k.fresh && !k.fits(key)) { ui.ask = { act: d.act, why: 'full', drop: k.copies.filter((m) => m.why !== 'update' && m.key !== key)[0].key, where: 'kept' }; return update(true); }
      return goBackTo(key, {});
    }
    if (d.act === 'ask:no') { ui.ask = null; return update(true); }
    if (d.act === 'ask:yes') { const a = ui.ask; ui.ask = null; if (!a) return update(true); return a.act.startsWith('back:') ? goBackTo(a.act.slice(5), { drop: a.drop }) : replace(a, a.why === 'full' ? { drop: a.drop } : { force: true }); }
    if (d.act === 'reload') { location.reload(); return; }
    if (d.act === 'choose') { ctx.tellKept?.(); return; }
    if (d.act === 'new') return replace({ act: 'new', seed: Math.max(1, +el.querySelector('.seed').value || 1) }, {});
    if (d.act === 'load') {
      let data = null, made = null; try { data = localStorage.getItem('emberwick-saga'); } catch { /* blocked */ }
      if (!data) ui.note = 'No saved world found in this browser.';
      else try { made = ctx.createSim({ state: data }); } catch { ui.note = 'The saved world could not be opened.'; }
      return made ? replace({ act: 'load', made }, {}) : update(true);
    }
    if (d.act === 'away') ctx.setAway(t.checked);
    else if (d.act === 'save') { try { localStorage.setItem('emberwick-saga', askNow({ q: 'save' })); ui.note = `Saved at ${when(clock().t)}.`; } catch { ui.note = 'This browser would not store the save. Use Download instead.'; } }
    else if (d.act === 'export') { const c = clock(), a = h('a', { href: URL.createObjectURL(new Blob([askNow({ q: 'save' })], { type: 'application/json' })), download: `emberwick-saga-${c.seed}-year${c.cal.year}.json` }); a.click(); URL.revokeObjectURL(a.href); }
    else return;
    update(true);
  });
  const goBackTo = (key, o) => {
    ui.kept = 'Going back…'; update(true);
    ctx.goBack(key, o).then((res) => { ui.kept = res === 'done' ? '' : res === 'unkept' ? 'The valley you have now could not be put away first, so nothing was changed.' : 'That copy would not open. Nothing was changed: both valleys are as they were.'; update(true); });
  };
  // Another world takes this one's place (a new one from a seed, a saved one loaded): the valley on the screen is kept as
  // a copy first (saga.js putAside). Where it cannot be, the watcher is asked before anything is let go.
  async function replace(a, o) {
    let res = 'none';
    if (!o.force) {
      ui.ask = null; ui.note = 'Keeping the valley you have…'; update(true);
      res = await ctx.putAside(a.act, o); ui.note = '';
      if (res === 'full') { ui.ask = { ...a, why: 'full', drop: ctx.kept.copies.filter((m) => m.why !== 'update')[0].key, where: 'worlds' }; return update(true); }
      if (res === 'failed') { ui.ask = { ...a, why: 'failed', drop: null, where: 'worlds' }; return update(true); }
    }
    const kept = res === 'kept' ? ' The valley you had is kept: it is under Kept valleys, below.' : '';
    if (a.act === 'new') { ctx.bind(ctx.createSim({ seed: a.seed, gen: 2 })); state.sel = 0; const v = clock().first; ctx.focusOn(v.x, v.z); ui.note = `A new world of the second land (rivers and lakes): seed ${a.seed}.${kept}`; }
    else { ctx.bind(a.made); ui.note = `Loaded: ${when(clock().t)}.${kept}`; }
    state.snaps.length = 0; ui.vision = ui.lastVision = null;
    update(true);
  }

  // --- the loom: run a copy of the world ahead ---------------------------------------------------------------------------
  const SPANS = { day: [DAY, 2, 'day'], week: [7 * DAY, 2, 'week'], season: [SEASON, 3, 'season'], year: [YEAR, 3, 'year'] };
  function foresee(which = 'year') {
    const [hours, weight, word] = SPANS[which] || SPANS.year, from = askNow({ q: 'loom', op: 'start', hours, weight }), v = ui.vision = { running: true, progress: 0, from, word, hours };
    const slice = () => {
      if (ui.vision !== v) return;                                            // another world was loaded meanwhile
      const r = askNow({ q: 'loom', op: 'step', from, budget: 12 }); if (!r) return;        // (the copy is run beside the simulation for 12 ms: tell.js loom)
      v.progress = r.progress;
      if (!r.done) { update(true); return requestAnimationFrame(slice); }
      const evs = r.events;
      Object.assign(v, { running: false, events: evs, pop0: r.pop0, pop1: r.pop1, births: r.births, deaths: r.deaths });
      const prev = ui.lastVision; if (prev && prev.acted && from < prev.from + prev.hours) { const upTo = Math.min(prev.from + prev.hours, from + hours), mine = new Set(evs.filter((e) => e.t < upTo).map((e) => e.text)), theirs = new Set(prev.events.filter((e) => e.t >= from && e.t < upTo).map((e) => e.text)); v.changed = { fresh: new Set([...mine].filter((t) => !theirs.has(t))), gone: [...theirs].filter((t) => !mine.has(t)) }; }
      ui.lastVision = v; update(true);
    };
    slice();
  }

  // --- each second (and after anything is done): only what changed is written --------------------------------------------
  let shown = false;
  function update(force = false) {
    const st = clock(), rate = state.rate, was = rate || state.was || 1;
    for (const b of stops.children) attr(b, 'aria-pressed', String(+b.dataset.rate === rate));
    set(rateText, !rate ? `Paused (was ${was}×)` : rate === 1 ? '1× · real time: a day takes a day' : `${rate}× · a day takes ${span(86400 / rate)}, a year ${span(86400 * 365 / rate)}`);
    const k = state.skip; attr(skipping, 'hidden', !k); attr(skips, 'hidden', !!k); attr(syncs, 'hidden', !!k);
    if (k) { const f = Math.max(0, Math.min(1, (Math.max(st.ms, k.ran || 0) - k.from) / (k.until - k.from))), w = `width:${(f * 100).toFixed(1)}%`; attr(skipBar, 'style', w); set(skipText, `${k.away ? 'While you were away: ' : 'Letting '}${span((k.until - k.from) / 1000)}${k.away ? '' : k.sync ? ` pass, to your ${k.sync === 'date' ? 'time and date' : 'time'}` : ' pass'}… ${Math.round(f * 100)}%`); }
    else {
      const w = ctx.stepWith(), y = ctx.yours(), se = Math.min(3, Math.floor(y.doy / (365 / 4)));
      attr(syncTime, 'aria-pressed', String(!!w)); attr(syncDate, 'aria-pressed', String(w === 'date'));
      set(syncNote, w === 'date' ? 'in step with your time and date' : w === 'time' ? 'in step with your time' : `yours: ${hhmm(y.ms / 3600000)}, ${SEASONS[se]} ${y.doy - Math.floor(se * 365 / 4) + 1}`);
    }
    const open = !el.hidden;
    if (open) {
      // the head: the time to the second, the day, the weather and the sun
      const secs = Math.floor(st.ms / 1000) % 86400, cal = st.cal, c = st.sun;
      set(cBig, `${String(Math.floor(secs / 3600)).padStart(2, '0')}:${String(Math.floor(secs / 60) % 60).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`);
      set(cLine, `${SEASONS[cal.season]} ${cal.dos}, Year ${cal.year} · ${{ clear: 'clear', rain: 'rain', storm: 'storm', snow: 'snow' }[st.sky.kind]}, ${Math.round(st.sky.temp)}° · sun up ${hhmm(c.up)}, down ${hhmm(c.down)}`);
      paintComfort();
      boxes.forEach(([box, html, key], i) => { const kk = key(); if (force || kk !== keys[i] || !shown) { keys[i] = kk; const s = html(); if (box.innerHTML !== s) box.innerHTML = s; } });
    }
    shown = open;
  }
  // a segment asked for (the menu's segment): brought into view
  // (or one heading asked for by name: 'kept', the kept valleys)
  function show(seg) { const box = seg === 'kept' ? keptBox.previousElementSibling : segs[seg]; if (box && seg !== 'speed') box.scrollIntoView({ block: 'start' }); else el.scrollTop = 0; }
  // A power was used: note it, and remember that any earlier vision is now out of date.
  // (build 39: a press that did not act at once says what became of it, as the belt does: waiting its turn, or gathering)
  function acted(tool, ev) { const e = ev ? askNow({ q: 'line', id: ev }) : null, b = e ? null : (askNow({ q: 'belt' }) || []).find((p) => p.k === tool); ui.note = e ?? (b ? `${b.label}: ${b.why}` : 'Nothing happened there.'); if (ui.lastVision) ui.lastVision.acted = true; ctx.say(ui.note); update(true); }
  update(true);
  return { el, skipping, update, acted, foresee, show, ui };
}
