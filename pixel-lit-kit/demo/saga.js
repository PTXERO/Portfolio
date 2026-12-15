// Emberwick Saga: the view. Draws whatever is in the simulation's state at this instant, so a world can be
// saved, rewound or swapped for another at any moment. The simulation keeps real time; the picture asks it
// where everyone is right now and what they are doing, and shows exactly that.
// The picture's parts are page modules (demo/saga/page/, listed in page/manifest.js), each joining the frame through
// page/hub.js; this file keeps the stage's size, time, the keeper, the frame's skeleton and its clock, input and the start.
import { createStage, freeScratch, createDayCycle } from '../src/index.js?b=64';
import { createSim, SPEEDS, WALKS, YEAR, MS } from './saga/sim.js?b=64';
import { hashText } from './saga/stats.js?b=64';
import { createKeeper } from './saga/keep.js?b=64';
import * as hub from './saga/page/hub.js?b=64';
import { UI, sim, S, stage, K, time, frames, state, wx, sx, clamp, setWorld, setStage, setHandles, setLook, setKnobs, advance } from './saga/page/hub.js?b=64';
import { PAGE_MODULES } from './saga/page/manifest.js?b=64';
import { ACTS } from './saga/page/acts.js?b=64';
import * as P from './saga/page/props.js?b=64';
import { createFurniture } from './saga/page/furniture.js?b=64';
import { createLook } from './saga/page/look.js?b=64';
import { createChip } from './saga/page/chip.js?b=64';
import { sheets, sheet, sheetJobs } from './saga/page/sheets.js?b=64';
import { makeGround, paintAll } from './saga/page/groundview.js?b=64';
import { statics, falling, syncStatics, resync, setResync, clearStatics } from './saga/page/statics.js?b=64';
import { folk, queue, wanted, ahead, baking, bakePerson, bakeAct, animOf, trimSheets, setCold, clearFolk } from './saga/page/folk.js?b=64';
import { beasts, clearBeasts } from './saga/page/beasts.js?b=64';
import * as beyond from './saga/page/beyond.js?b=64';
import * as clouds from './saga/page/clouds.js?b=64';
import { aim, clearStrokes, sign } from './saga/page/fx.js?b=64';
import { bindWeather, watchSky, snowFell } from './saga/page/weatherview.js?b=64';
import * as news from './saga/page/news.js?b=64';
import * as runs from './saga/page/ahead.js?b=64';
import { createTeller } from './saga/tell.js?b=64';
import * as route from './saga/page/route.js?b=64';

const canvas = document.getElementById('stage'), status = document.getElementById('status');
const query = new URLSearchParams(location.search), manual = query.get('manual') === '1';
// The shared valley (saga.html?valley=shared): the world the server lives, the same for everyone; this page lives its
// copy in step with it (page/shared.js, asked for only here). Nothing is kept in this browser but the moment last seen.
const shared = query.get('valley') === 'shared';
if (shared) document.body.classList.add('shared-valley');
window.kitBusy = true;
// How much of the picture this machine can draw in time (saga/page/look.js): remembered in this browser; ?look=0 to 6
// holds a step, ?look=auto lets it choose, ?look=debug shows what it sees. Frames drawn by hand (manual=1) hold Full.
const look = createLook({
  coarse: matchMedia('(pointer: coarse)').matches, memory: navigator.deviceMemory || 0, cores: navigator.hardwareConcurrency || 0, build: 64,
  stored: (() => { try { return JSON.parse(localStorage.getItem('emberwick-look')); } catch { return null; } })(),
  ask: query.get('look') ?? (manual ? '0' : null),
  save: (o) => { try { localStorage.setItem('emberwick-look', JSON.stringify(o)); } catch { /* private window */ } },
  held: () => own !== null,                                         // (the view held closer than the watcher left it: see own)
});
setLook(look);
setKnobs(look.knobs()); let zoomUp = K.zoomUp;
// the frame clock's own (see loop, below the frame)
let drawnAt = -Infinity, firstAt = 0, calm = 3000, lastWork = 0, lastInput = 0, frameT0 = 0, noisy = false, paid = 0, bakeMs = 0;
let repayMs = 0, backAt = -Infinity, stepped = false, bakeEnd = 0, postMs = 0, idleMs = 0;     // a frame's time repaying (and when the page was last come back to, or repaid), whether it drew tiles of a sheet, its time after the bakes, and how long the page sat idle before it
let saidAt = -1e9, asideDue = 0, lookLine = null;
const say = (t) => { if (!status) return; status.textContent = t; status.classList.remove('said'); void status.offsetWidth; status.classList.add('said'); saidAt = performance.now(); lookLine = null; };
// A line about the picture itself (the look's) waits until the line before it has been up six seconds, so that it never
// covers what a skip or a return just said.
// (Given a function, the line is worked out when it is shown, so that it tells of the picture as it is by then; or of
// nothing, if that has changed back.)
// (And while such a line is still up, it is written again whenever the step changes, so that it always names the step the
// button does: see applyLook.)
// (`when`, if given, is asked when the line is due: it is not shown if that no longer holds.)
function aside(t, when = null) { clearTimeout(asideDue); const wait = saidAt + 6000 - performance.now(); if (wait > 0) asideDue = setTimeout(() => aside(t, when), wait); else { const line = when && !when() ? null : typeof t === 'function' ? t() : t; if (line) { say(line); if (typeof t === 'function') lookLine = t; } } }

// --- stage sizing: the picture fills the window, and the page's furniture lies on top of it ---------
// One texel of the world is drawn on `zoom` device pixels: a whole number at rest, so that every texel comes out
// the same size, and anything in between only while fingers are pinching. The buffer holds just the texels that
// can be seen at that zoom in the part of the window the panel leaves free, so a closer look costs less to draw.
const ratio = () => devicePixelRatio || 1, wide = matchMedia('(min-width:900px)').matches;
const k0 = Math.max(1, Math.round(wide ? Math.max(innerWidth, screen.width || 0) * ratio() / 520 : Math.min(innerWidth, innerHeight) * ratio() / 290)), kMax = k0 + 5;
const kLow = wide ? Math.max(1, Math.min(k0 - 1, Math.ceil(k0 / 2))) : Math.max(1, k0 - 2, Math.ceil(k0 / 2));
// How far out the view may go: never so far that the picture is more texels than a small machine can shade.
// A lighter picture step can bring that a whole step or two closer (look.js: zoomUp).
const kMin = () => { let k = kLow; while (k < k0 && innerWidth * innerHeight * ratio() ** 2 / (k * k) > 9e5) k++; return Math.min(kMax, k + zoomUp); };
let zoom = wide ? Math.max(kMin(), k0 - 1) : k0, css = zoom / ratio(), bufW = 0, bufH = 0, tidy = 0, panel = null, furniture = null, settling = null, wiped = false;
// The watcher's own zoom while a lighter step holds the view closer than it (null: the view is as the watcher left it).
// When the step climbs back the view goes back to it; a zoom by hand meanwhile becomes the watcher's own. (steering: the
// step itself is moving the view.)
let own = null, steering = false;
const even = (v) => Math.ceil(v / 2) * 2;
// The part of the window the furniture leaves free, in CSS pixels. Whatever is being looked at sits in the middle of that.
const freeRect = () => furniture?.measure() ?? { x: 0, y: 0, w: innerWidth, h: innerHeight };
function layout(now = false) {
  const r = ratio(), f = freeRect(), level = Math.max(1, Math.floor(zoom + 1e-3)), needW = even(f.w * r / level) + 2, needH = even(f.h * r / level) + 2;
  // Too small: take room for the whole window at once, so that dragging the panel about does not mean a new buffer every frame.
  if (needW > bufW || needH > bufH) { bufW = Math.max(needW, even(innerWidth * r / level) + 2); bufH = Math.max(needH, even(innerHeight * r / level) + 2); setResync(true); }
  // More than shows: once things have stopped moving, keep only what does. (Not while time is let pass: the card grows
  // a line for it and gives it back at the end, and a new buffer each time would cost two frames of the skip.)
  if (bufW > needW || bufH > needH) { clearTimeout(tidy); if (now) { bufW = needW; bufH = needH; } else tidy = setTimeout(function later() { if (state.skip) tidy = setTimeout(later, 400); else layout(!state.pinch && !settling); }, 400); }
  // A canvas that changes size is wiped. If that happens between two frames, the picture is drawn again as soon as
  // whatever asked for the change has finished, before the page is next shown.
  if (stage?.resize(bufW, bufH) && !wiped) { wiped = true; queueMicrotask(() => { if (wiped && frames) frame(last); }); }
  css = zoom / r;
  const snap = (v) => Math.round(v * r) / r;
  canvas.style.width = `${bufW * css}px`; canvas.style.height = `${bufH * css}px`;
  canvas.style.left = `${snap(f.x + (f.w - bufW * css) / 2)}px`; canvas.style.top = `${snap(f.y + (f.h - bufH * css) / 2)}px`;
}
layout(); addEventListener('resize', () => { noisy = true; layout(); if (started && !manual) wake(); });
setStage(createStage({ canvas, width: bufW, height: bufH, texel: 1 / 24 }));
const cycle = createDayCycle(stage);
const ground2 = stage.back.clone().setY(0).normalize();
setHandles(cycle, ground2);

// --- the world being shown ----------------------------------------------------------
const remembered = (() => { try { return +localStorage.getItem('emberwick-rate'); } catch { return 0; } })();
Object.assign(state, { rate: query.has('rate') ? +query.get('rate') : SPEEDS.includes(remembered) ? remembered : 1, was: 1, sel: 0, follow: false, tool: null, pan: null, pinch: null, snaps: [], lastDay: 0, skip: null, away: (() => { try { return localStorage.getItem('emberwick-away') !== '0'; } catch { return true; } })() });
// The page's modules (page/manifest.js), each made ready in turn: the frame's steps, lights, taps and tellers they
// register with the hub, and the objects they lay in the scene (in the order build 24 made them: the bubbles, the ring
// and the aim, the rain).
// (first the teller of the world shown, demo/saga/tell.js: the cards, the books and what a tap finds are asked of it
// through the route, page/route.js, when the world runs here; bound to each world the page shows, hub.js setWorld)
const teller = createTeller(); route.serve(teller); hub.onWorld((w) => teller.bind(w));
for (const m of PAGE_MODULES) m.installPage?.();
// (the world run ahead in a worker, page/ahead.js: each moment it hands back is shown; a skip's midnight markers come
// with it; the last ends the skip, as leap ends it; what an owed run did not live, if the worker failed, is owed again)
runs.setup({ off: manual || query.get('ahead') === '0', lost: (rest) => { owed += rest; paid = Math.max(0, paid - rest); },
  moment: (m, j) => {
    for (const s of m.marks) { state.lastDay = s.day; snapAt = last; snapshot(s.label, false, s); }
    noisy = true; if (document.hidden) unkept = true; if (!m.done) return;          // (put away within the second while nobody looks: a phone may stop the page any time)
    unkept = true;                                                                  // (and once it ends: nobody has to press Save)
    if (j.kind === 'owed') stepBy(j.until - m.ms);                                // (the page's own last moments, sent after the worker was done)
    else if (j.kind === 'skip' && state.skip === j.k) { state.skip = null; setResync(true); ended(j.k); panel?.update(true); }
  } });

// --- binding a world: on start, on load, on rewind ------------------------------------
function bind(next, snowLay = false) {
  runs.stop(true); clearStatics(); clearFolk(); clearBeasts(); clearStrokes(); news.clearNews(); beyond.forget(); clouds.forgetClouds();
  setWorld(next); news.catchUp();                         // (the page's copy of its people and animals: the first picture)
  makeGround();                                                                     // first: the far half of the ring is laid on it before anything stands there
  sim.dirty.clear(); sim.flash.length = 0; paintAll(); bindWeather(snowLay);
  const cal = sim.calendar(); state.lastDay = cal.day; state.lastYear = cal.year; state.skip = null; setResync(true); setCold(S.weather.base < 4);
  if (state.sel && !sim.person(state.sel)) state.sel = 0;
  if (furniture && UI.state.stack.length && !UI.resolve(UI.top())) UI.closeCards();          // (a card of the world that was)
  owed = 0; unkept = true; lineage = null;
}
// (tests reach the world through one door, named for them: testDoor.sim the world shown, testDoor.told the teller's shell
// that reads it; the page itself asks through page/route.js)
window.saga = { stage, state, route, testDoor: { get sim() { return sim; }, get told() { return teller.UI; }, ask: (req) => teller.answer(req) } };

// --- time ---------------------------------------------------------------------------
// One second of the world is one second of yours, times the speed chosen. To cross a night or a season without
// watching it, time can be let pass: the world runs as fast as the machine will go until the moment asked for.
function setRate(rate) { if (shared) return sharedNo('speed'); tally(); state.rate = rate; if (rate !== 1) state.held = null; if (rate) state.was = rate; unkept = true; try { localStorage.setItem('emberwick-rate', String(rate || state.was)); } catch { /* private window */ } panel?.update(true); }
// A skip somebody is watching plays as a time-lapse: long enough to see the light swing round and the day's work
// get done, never a wait. (An hour or two takes two seconds, a day four, a week six; a season or a year goes as fast
// as the machine will.) When it ends, or is stopped, the page says what went by and what time it has become.
const paceOf = (ms) => (ms <= 2 * MS ? 2 : ms <= 30 * MS ? 4 : ms <= 8 * 24 * MS ? 6 : 0);
const hhmm = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
const went = (ms) => { const m = Math.round(ms / 60000), t = m === 60 ? 'an hour' : m === 1440 ? 'a day' : m === 10080 ? 'a week' : lapse(ms); return t.charAt(0).toUpperCase() + t.slice(1); };
function pass(hours, o = {}) {
  if (shared && hours > 0) return sharedNo('skip');
  const was = state.skip; runs.stop(); if (hours > 0 && !o.sync) state.held = null;
  state.skip = hours > 0 ? { from: S.ms, until: S.ms + Math.round(hours * MS), began: last, secs: paceOf(hours * MS), ...o } : null;
  if (was) ended(was, true); panel?.update(true);
}
function ended(k, stopped = false) {
  if (k.away) return welcome(k);
  const span = S.ms - k.from, now = `It is ${hhmm(S.t % 24)} on ${sim.calendar().label}.`;
  if (k.sync && !stopped) return inStep(k.sync);
  if (span >= 60000) say(`${went(span)} went by. ${now}`); else if (stopped) say(now);
}
// Run on toward the moment being let pass to, for at most `budget` milliseconds of this machine's time; when somebody
// is watching, no further than the time-lapse has got to.
// The goal follows your clock, not the last frame's, so that time between frames is not lost. In the last ten days of a
// skip every midnight is stopped at and marked (the markers keep ten days), however many a frame would have stepped over.
function leap(budget, watched = false) {
  const k = state.skip, t0 = performance.now(); let goal = k.until; sim.listen(false);           // (nothing is noted while time is let pass: news.js)
  if (watched && k.secs) goal = Math.min(goal, k.from + Math.round((k.until - k.from) * clamp((t0 - k.began) / (k.secs * 1000))));
  while (S.ms < goal && performance.now() - t0 < budget) {
    const mid = (Math.floor(S.ms / DAYMS) + 1) * DAYMS, mark = mid <= goal && mid < k.until && k.until - mid <= 10 * DAYMS;
    live(Math.min((mark ? mid : goal) - S.ms, 60000));
    if (mark && S.ms === mid) { const cal = sim.calendar(); if (cal.day !== state.lastDay && cal.year === state.lastYear) { state.lastDay = cal.day; snapAt = last; snapshot(cal.label); } }   // (a new year's is the frame's)
  }
  if (watched) k.behind = S.ms < goal;                                      // the world cannot keep up with the time-lapse (see loop)
  if (S.ms >= k.until) { state.skip = null; setResync(true); ended(k); panel?.update(true); }
}
// Your own clock. The valley's year begins at the spring equinox, so its first day is the 20th of March; its days
// are as long as yours. To bring the two together the valley lets time pass until its hour (and, if asked, its day
// of the year) is yours, and then goes on at one second to the second. It cannot be set like a watch: everything in
// it has to live through the time between.
const DAYMS = 24 * MS, YEARMS = YEAR * MS;
function yours(d = new Date()) {
  const y = d.getFullYear(), eq = new Date(y, 2, 20), from = d >= eq ? eq : new Date(y - 1, 2, 20);
  const doy = Math.min(364, Math.round((new Date(y, d.getMonth(), d.getDate()) - from) / 86400000));
  return { doy, ms: d.getHours() * MS + d.getMinutes() * 60000 + d.getSeconds() * 1000 + d.getMilliseconds() };
}
// How far the valley is behind your clock: by the hour alone, or by the day of the year as well.
function behind(date = false, d = new Date()) { const r = yours(d), span = date ? YEARMS : DAYMS; return (((date ? r.doy * DAYMS + r.ms : r.ms) - S.ms % span) % span + span) % span; }
const stepWith = () => { if (state.held && !state.skip && state.rate === 1) return state.held; const off = (date) => { const b = behind(date); return Math.min(b, (date ? YEARMS : DAYMS) - b); }; return state.rate !== 1 || state.skip || off(false) > 90000 ? null : off(true) <= 90000 ? 'date' : 'time'; };
function syncClock(date = false) {
  if (shared) return sharedNo('clock');
  const gap = behind(date); if (state.skip) pass(0);
  if (gap < 1000) return inStep(date ? 'date' : 'time');
  snapshot(`Before keeping your time: ${sim.calendar().label}, ${hhmm(S.t % 24)}`);
  pass(gap / MS, { sync: date ? 'date' : 'time' });
}
// The skip took a little of your time too: make that up, and go on at your pace.
function inStep(kind) {
  const gap = behind(kind === 'date'); if (gap < 2 * MS) stepBy(gap);
  setRate(1); state.held = kind; unkept = true; say(`The valley keeps your ${kind === 'date' ? 'time and date' : 'time'} now: it is ${hhmm(S.t % 24)} on ${sim.calendar().label}.`);
}

// --- kept, and going on unwatched ------------------------------------------------------
// Nobody has to press Save: the world puts itself away in this browser at once when something is done to it, whenever
// the page is hidden or left, and now and then as it runs (every half minute once ten minutes of its own time have
// gone by, every five minutes otherwise: the world unfolds the same way however it is played, so whatever was not put
// away is simply lived through again). With it goes the moment it was put away. So the page always knows how much of
// your time has gone by uncounted (hidden behind another tab, asleep in a pocket, or closed for a week), and the
// world is owed that much of its own, at the speed it was left running at: at most a year of it, and none at all if it
// was paused or told to wait.
const keeper = manual || shared ? null : createKeeper(), MOST = YEAR * MS;
let lineage = null;                                                               // the kept copy this valley is, carried on (see fresh); no copy's once another world is bound or a power used
let owed = 0, seenAt = Date.now(), keptAt = 0, keptMs = -1, unkept = false, started = false, hidLived = 0;     // hidLived: what the world lived through while the page was hidden, not yet told
// Count the time of yours that has gone by since it was last counted. A frame counts its own sixtieth of a second as it
// draws, so while frames are being drawn only a gap longer than `least` is owed.
function tally(least = 1000) {
  const now = Date.now(), gone = now - seenAt; seenAt = now;
  if (!(gone > least && keeper && state.away && state.rate > 0) || (state.skip && !state.skip.away)) return false;
  owed = Math.min(owed + gone * state.rate, MOST); return true;
}
// Live through `ms` of the world's time a minute at a time, as repay and leap do (the world comes out the same whatever
// the strides: a stride only bounds how much is done in one go). Each stride the world is lived goes through live, so the
// page sees every fall of snow and every thaw however fast time goes (page/weatherview.js watchSky: it reads the sky only).
function live(ms) { sim.stepMs(ms); watchSky(); }
function stepBy(ms) { while (ms > 0) { const n = Math.min(ms, 60000); live(n); ms -= n; } }
// Live through what is owed, a minute at a time, until `budget` ms have gone by; returns the time it took. The turn of an
// hour brings that hour's work (at 05:00 the whole day's), so in a frame it goes first, in a stride that ends just past
// it, or waits for the next frame, rather than land on a frame already spent (unless `any`: nobody is looking).
// (No further stride is begun that would by the look of the last few run past the budget: one that turns an hour takes
// longer than the rest.)
let strideMs = 0, turnMs = 0;
function repay(budget, any = false) {
  const t0 = performance.now(); sim.listen(false);                                // (nor while it is caught up)
  for (let first = true; owed > 0; first = false) {
    let n = Math.min(owed, 60000);
    const turns = Math.floor((S.ms + n) / MS) !== Math.floor(S.ms / MS);
    if (!any && turns) { if (!first) break; n = Math.min(n, MS - (S.ms % MS) + 1); }
    const s0 = performance.now();
    if (!first && s0 - t0 + (turns ? turnMs : strideMs) > budget) break;
    live(n); owed -= n;
    const t1 = performance.now(), took = t1 - s0;
    if (turns) turnMs = turnMs ? 0.6 * turnMs + 0.4 * took : took; else strideMs = strideMs ? 0.6 * strideMs + 0.4 * took : took;
    if (t1 - t0 >= budget) break;
  }
  return performance.now() - t0;
}
const lapse = (ms) => { const m = Math.round(ms / 60000), h = Math.round(m / 60), d = Math.round(h / 24); return m < 90 ? `${Math.max(1, m)} minute${m === 1 ? '' : 's'}` : h < 48 ? `${h} hours` : d < 350 ? `${d} days` : d < 380 ? 'a year' : `${(d / 365).toFixed(1)} years`; };
// Back after time away: how long the world went on by itself, and who came and went meanwhile.
// The catch-up card says it (furniture.js catchUp), with the five things that mattered most since (build 29: the
// stories' digest, read only when the card is shown).
function welcome(k) { furniture.catchUp({ ms: S.ms - k.from + (k.before || 0), from: k.event }); }
// what was last on record when the world began to be paid what it was owed (the catch-up card counts from there)
let paidEv = 0;
const lastEv = () => (S.events.length ? S.events[S.events.length - 1].id : 0);
function keep() {
  if (!keeper || !started) return Promise.resolve(false);
  const debt = owed + runs.owing() + (state.skip?.away ? state.skip.until - S.ms : 0);              // what it is still owed goes with it: put away as if that much earlier
  unkept = false; keptAt = Date.now(); keptMs = S.ms;
  return keeper.write({ v: 1, b: look.build, t: hourNow(), of: lineage, at: seenAt - (state.rate > 0 ? debt / state.rate : 0), rate: state.rate, was: state.was, away: state.away, held: state.held, snowLay: snowFell, view: { x: stage.focus.x, z: stage.focus.z, zoom: Math.round(own ?? zoom), sel: state.sel, follow: state.follow } }, S, () => sim.save());
}
// Go back (build 31, keep.js): today's valley is put away once more and then put aside as a kept copy, as the copy chosen
// becomes the valley; the page then opens anew on it, as it was left (no time is owed it for the days since). Nothing is
// put away between the two, so what lies in the copy is what was on the screen. Only a valley that is itself a kept
// copy, with nothing at all lived or done in it since it was gone back to (fresh), is not put aside again: it is that
// copy, which is still kept. (`lineage`: the copy the valley on the screen is, carried on. It goes with the valley when
// it is put away (the note's `of`), and is no copy's once another world is bound (a new one, a saved one, a marker
// returned to) or a power is used. So a different world, or the same one an hour on, is always put aside.)
// The page then loads again without a seed in its address, which would ask for a new valley over the one gone back to.
// goBack(key, o) -> 'done' (the page loads again), 'unkept' (the valley of now could not be put away first: nothing was
// changed), 'failed' (the copy would not open, or a newer version of the page wrote it: nothing was changed).
// o.drop: the kept valley the watcher agreed to let go.
let copied = '', asideNew = '', unopened = false;                                                    // 'kept' or 'failed': how the copy before this update (before the new valley an address asked for) went, if one was due
const YOUNG = 30;                                                                  // a world begins at hour 6: under hour 30 it is less than a day old, and is not kept as a copy
// the world's hour, asked of the simulation's calendar and not read from its state (a day is 24 hours: clock.js)
const hourNow = () => { const c = sim.calendar(); return c.day * 24 + c.hour; };
const fresh = () => { const f = keeper && keeper.from; return !!f && f.t != null && lineage === f.key && keeper.copies.some((m) => m.key === f.key) && hourNow() === f.t; };
async function goBack(key, o = {}) {
  if (!keeper || keeper.held || !started) return 'failed';
  const to = keeper.copies.find((m) => m.key === key); if (!to || to.b > look.build) return 'failed';
  const aside = !fresh(), undo = key === keeper.undo;
  if (!await keep()) return 'unkept';
  started = false;
  if (!await keeper.back(key, look.build, { aside, drop: o.drop })) { started = true; return 'failed'; }
  try { sessionStorage.setItem('emberwick-back', undo ? 'undo' : '1'); } catch { /* a private window: the time away is counted as on any return */ }
  const u = new URL(location.href);
  if (u.searchParams.has('seed')) { u.searchParams.delete('seed'); location.replace(u.href); } else location.reload();
  return 'done';
}
// putAside(why, o): before another world takes this one's place (a new world, a saved one loaded), the valley on the
// screen is put away and a copy of it kept. -> 'kept'; 'young' (less than a day old: there is nothing to keep); 'held'
// or 'none' (nothing is being written here at all, so nothing is written over); 'full' (three are kept already: the
// clock asks which to let go, and calls again with o.drop); 'failed' (the browser would not take it: the clock asks)
async function putAside(why, o = {}) {
  if (!keeper || keeper.how === 'none') return 'none';
  if (keeper.held || !started) return 'held';
  if (hourNow() < YOUNG) return 'young';
  if (!o.drop && !keeper.room) return 'full';
  if (!await keep()) return 'failed';
  if (!await keeper.copy(why, o)) return 'failed';
  copied = ''; asideNew = why; unopened = false; tellKept(); return 'kept';
}
// What the watcher is told about the kept valley, on a card that stays until it is tapped (furniture.notice): after an
// update, after going back, when what is kept could not be read or is a newer version's, when nothing can be written.
let toldHeld = null, failing = 0;
function tellKept(news = '') {
  if (!keeper || !furniture) return;
  const h = keeper.held, see = { label: 'See what is kept', go: () => furniture.toClock('kept') }, again = { label: 'Try again', go: () => { location.reload(); return false; } };
  toldHeld = h;
  if (h && h.why === 'unread') return furniture.notice({ id: 'unread', text: 'The valley kept in this browser could not be read just now. It has not been touched. What you see is a new valley, and nothing done in it is kept.', acts: [again] });
  if (h && h.why === 'newer') return furniture.notice({ id: 'newer', text: 'Your valley is safe. A newer version of this page saved it, and this older page has left it as it is. What you see is a new valley, and nothing done in it is kept. Load the page again to get the newer version.', acts: [{ label: 'Load the page again', go: again.go }] });
  const open = { label: 'Open the valley that is kept', go: () => { const u = new URL(location.href); u.searchParams.delete('seed'); location.replace(u.href); return false; } };
  if (h && h.why === 'nocopy' && h.what === 'new' && h.full) return furniture.notice({ id: 'nocopy-new', text: 'You asked for a new valley, but three valleys that you put aside are kept already, and the valley kept in this browser cannot be put aside as well until one of them is let go. It has not been touched, and nothing done in this new one is kept. Open it and begin the new valley from the clock, which asks which one to let go.', acts: [open] });
  if (h && h.why === 'nocopy' && h.what === 'new') return furniture.notice({ id: 'nocopy-new', text: 'You asked for a new valley, but the valley kept in this browser could not be put aside first. It has not been touched, and nothing done in this new one is kept.', acts: [again, open] });
  if (h && h.why === 'nocopy') {
    return furniture.notice({ id: 'nocopy', text: `This page has been updated, and no copy of your valley as it was could be kept first${news === 'again' ? ' (it did not work this time either)' : ''}. So that your valley is not written over, nothing done now is kept.`, acts: [
      { label: 'Try again', go: () => { keeper.copy('update').then((ok) => { if (ok) { copied = 'kept'; keeper.free(); tellKept(); } else tellKept('again'); panel?.update(true); }); return false; } },
      { label: 'Go on without a copy', go: () => { copied = ''; keeper.free(); keeper.carry(); unkept = true; toldHeld = null; panel?.update(true); } }] });
  }
  if (h && h.why === 'found') return furniture.notice({ id: 'found-full', text: 'A valley is kept in this browser that this page did not open, and there is no room left to keep a copy of it. It has not been touched, and nothing done here is kept.', acts: [see] });
  if (news === 'failing') return furniture.notice({ id: 'failing', text: 'This browser is not taking the valley just now. If the page is closed, what has happened since it was last put away is lost.', acts: [{ label: 'Try again', go: () => { keep().then((ok) => { if (ok) furniture.notice(null); }); return false; } }] });
  if (news === 'found') return furniture.notice({ id: 'found', text: 'A valley was kept in this browser that this page had not opened. It has been kept as a copy, so nothing is lost.', acts: [see] });
  if (unopened) return furniture.notice({ id: 'unopened', text: `The valley kept in this browser could not be opened by this page. It has not been thrown away: it is put aside${copied === 'kept' ? ', and a copy of it is kept' : ''}. What you see is a new valley.`, acts: copied === 'kept' ? [see] : [] });
  if (copied === 'kept') return furniture.notice({ id: 'copied', text: 'This page has been updated. A copy of your valley as it was before is kept.', acts: [see] });
  if (asideNew) return furniture.notice({ id: 'aside', text: `${asideNew === 'load' ? 'You loaded a saved valley' : 'You asked for a new valley'}. The valley you had is kept.`, acts: [see] });
  if (wentBack === 'undo' && kept) return furniture.notice({ id: 'back', text: 'You are back in the valley you left. The valley you had gone back to is kept too.', acts: [see] });
  if (wentBack && kept) return furniture.notice({ id: 'back', text: 'You have gone back. The valley you left is kept too, so this can be undone.', acts: [see] });
  return furniture.notice(null);
}
function setAway(on) { tally(); state.away = !!on; if (!on) { owed = 0; runs.stop(true, 'owed'); } unkept = true; try { localStorage.setItem('emberwick-away', on ? '1' : '0'); } catch { /* private window */ } panel?.update(true); }
if (keeper) {
  setInterval(() => {
    if (!started) return;
    if (document.hidden) { tally(0); runs.want(); if (state.skip) { if (!runs.skip(state.skip)) leap(250); } else if ((owed >= 10000 || runs.busy()) && runs.owe(owed)) { hidLived += owed; owed = 0; } else { const m0 = S.ms; repay(250, true); hidLived += S.ms - m0; } }      // nobody is looking: the world goes on all the same
    const since = Date.now() - keptAt;
    // (a write that the browser will not take, twice running, is said; so is a valley found lying here, and a hold)
    if ((unkept || (since >= 30000 && S.ms - keptMs >= MS / 6) || (since >= 300000 && S.ms !== keptMs)) && !state.pan && !state.pinch) keep().then((ok) => { const news = keeper.take(); failing = ok || keeper.held ? 0 : failing + 1; if (news || keeper.held !== toldHeld) tellKept(news); else if (failing === 2) tellKept('failing'); });
  }, 1000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); });
  addEventListener('pagehide', keep);
}
// Markers to return to: where the watcher came in, the moment before each thing they did, each midnight, each new year.
// The ten newest are kept, and six new years. Each keeps whether snow lay on the roofs then (snowLay), to bind it with.
function snapshot(label, yearly = false, s = { label, data: sim.save(), pop: S.people.length, yearly, snowLay: snowFell }) {
  noisy = true;
  state.snaps.push(s);
  let days = 0, years = 0; for (let i = state.snaps.length - 1; i >= 0; i--) { const s = state.snaps[i]; if (s.yearly ? ++years > 6 : ++days > 10) state.snaps.splice(i, 1); }
}

let starting = true, startEnd = -Infinity, shownAt = -Infinity, blind = false;   // (see tick, where it ends, and when); when the picture was last drawn; whether this frame draws none (see the catch-up)
// --- frame --------------------------------------------------------------------------
let last = performance.now(), snapAt = 0;
const at = [0, 0, -1];
function frame(now) {
  frameT0 = performance.now(); const own = Math.max(0, lastWork - repayMs - bakeMs); repayMs = 0; stepped = false; blind = false;      // (own: what the last frame took for itself)
  // (Sheets are drawn whole, as build 19 draws them, on Full; and at any step when frames are drawn by hand (manual=1),
  // where no frame has a time to keep to, so that a scene drawn by hand comes out the same at every step but in quality.)
  const whole = K.bakeShare === Infinity || manual;
  // What is drawn moves by at most a tenth of a second a frame, so that nothing leaps after a stutter. The world itself
  // keeps true time however slowly frames come: it is given all the time that has really gone by, up to a second, and
  // anything longer than that is counted below as time it is owed.
  const real = Math.max(0, Math.min(1000, now - last)), dt = Math.min(0.1, real / 1000); last = now; advance(dt);
  // after a pinch the zoom eases onto the nearest whole number of pixels, about the place the fingers left
  if (settling) { const d = settling.to - zoom; zoomTo(Math.abs(d) < 0.03 ? settling.to : zoom + d * Math.min(1, dt * 16), settling.x, settling.y); if (zoom === settling.to) settling = null; }
  // What the world is owed for time that went by with no frame drawn: a little is simply lived through here; more is
  // let pass the way a day or a season is, where it can be watched going by and stopped.
  let lived = real;
  if (keeper) {
    if (tally()) { lived = 0; if (kept || !starting) backAt = performance.now(); }      // (the slow first frames of a new world are not a coming back)
    if (owed > 0 && !state.skip) {
      // up to three hours: a few seconds at once, more a little each frame (the whole of the frame aimed at, or less if what
      // the frame takes for itself would leave less than 70 ms; an hour's turning goes first in a frame: see repay), so that
      // a slow machine coming back is not stopped dead for as long as the world takes to live through them, nor kept
      // waiting for it long, nor shown frames far apart meanwhile (a frame that turns an hour, the world's heaviest step,
      // draws no picture: the last one stays up a frame longer)
      if (owed <= 3 * MS) {
        if (!paid) paidEv = lastEv();
        if ((owed >= 10000 || runs.busy()) && runs.owe(owed)) { paid += owed; owed = 0; noisy = true; }
        else if (owed < 10000) { paid += owed; live(owed); owed = 0; } else { const o = owed; blind = Math.floor((S.ms + Math.min(owed, 60000)) / MS) !== Math.floor(S.ms / MS); repayMs = repay(Math.max(4, Math.min(look.state.goal, 70 - own))); backAt = performance.now(); paid += o - owed; noisy = true; }
      } else {
        runs.stop(); const n = owed; owed = 0; snapshot(`When you left: ${sim.calendar().label}, ${hhmm(S.t % 24)}`); state.skip = { from: S.ms, until: S.ms + n, away: true, before: paid, event: lastEv() }; paid = 0; panel?.update(true); }
    }
    if (owed <= 0 && paid && !state.skip && !runs.busy()) { if (paid >= MS / 2) furniture.catchUp({ ms: paid, from: paidEv }); paid = 0; }
  }
  // A valley that keeps your time follows your clock itself, not a count of frames, so it cannot fall behind it
  // however slowly the frames come. If it finds itself far from your clock (it was told to wait), it lets go.
  if (state.held && !state.skip && state.rate === 1 && !runs.busy()) { const span = state.held === 'date' ? YEARMS : DAYMS, gap = behind(state.held === 'date'); if (gap <= 600000) lived = gap; else if (span - gap <= 600000) lived = 0; else { state.held = null; panel?.update(true); } }
  if (state.skip) { if (!runs.skip(state.skip)) leap(Math.min(250, Math.max(22, 0.6 * lastWork)), true); }
  else if (shared) sharedFollow();
  else if (state.rate > 0 && !runs.more(Math.round(lived * state.rate))) stepBy(Math.round(lived * state.rate));
  // How fast things move on screen: true to life at 1x, a little brisker as time speeds up, never a blur.
  const rate = state.skip ? 1e6 : state.rate, tempo = rate <= 0 ? 0 : rate <= 1 ? 1 : Math.min(2.5, 1 + Math.log2(rate) * 0.3), adv = dt * tempo, fast = rate > 100;
  const cal = sim.calendar(), sun = sim.sun(), W = S.weather;
  // Then the page's steps, in their order (hub.frame): the cold, the wind and the sky (weatherview), the camera, what has
  // just happened, what stands still (statics), the people and their sheets (folk), the doors and the lights (houseview),
  // the animals, the ring, the rain, the ground. Each reads this frame from hub.view.
  const v = hub.view; v.now = now; v.dt = dt; v.adv = adv; v.tempo = tempo; v.rate = rate; v.fast = fast; v.whole = whole; v.cal = cal; v.sun = sun; v.W = W;
  v.frameT0 = frameT0; v.postMs = postMs; v.idleMs = idleMs; v.backAt = backAt; v.starting = starting; v.startEnd = startEnd; v.owed = owed + runs.owing(); v.repayMs = repayMs; v.stepped = false;
  hub.runFrame(v);
  stepped = v.stepped; bakeMs = v.bakeMs; bakeEnd = v.bakeEnd;

  // Until the start is drawn, on a lighter step, the picture is drawn every two seconds (and whenever the view is being moved):
  // each picture costs the graphics as much as a great many tiles of sheets, and on a slow machine they are what the start
  // waits on, while the page (time, people, sheets) goes on between them as ever.
  if (!blind && !(starting && !whole && now - shownAt < 2000 && performance.now() - lastInput > 1000 && !state.pan && !state.pinch && !settling)) { stage.render(time); wiped = false; shownAt = now; }
  // each midnight, and each new year, leave a marker to come back to; and one where the watcher came in
  if (cal.day !== state.lastDay) {
    state.lastDay = cal.day; const yearly = cal.year !== state.lastYear; state.lastYear = cal.year;
    if (yearly || now - snapAt > (state.skip ? 10000 : 2500)) { snapAt = now; snapshot(yearly ? `Year ${cal.year} begins` : cal.label, yearly); }
  } else if (!state.snaps.length) snapshot(`${cal.label}, ${hhmm(S.t % 24)}`);
  // the furniture's clocks (furniture.js): once a second of frames, the strip, the open card's live fields, the tabs
  furniture?.tick(now);
}
// --- the frame clock ------------------------------------------------------------------
// A frame is drawn whenever the screen shows one, but no oftener than the picture's step allows (look.js: cap); on a
// lighter step, ten a second while time stands still and nobody has touched anything for three seconds, and after six
// none at all (the picture holds as it was, the grass with it) until something is touched or changes (Full draws every
// frame as build 19 does, the grass swaying on while time stands still); and while a skip runs that the world cannot keep
// up with, four a second at most, the time between spent running the world on (a fifth of a second at a time, so that a
// press of Stop is still felt). Each drawn frame tells the look how long it took.
let quietSince = 0, rafDue = false, nap = 0, skipHeld = false;
function tick(now) {
  const since = now - drawnAt, quiet = K.rung > 0 && state.rate === 0 && !state.skip && !settling && !state.fly && !state.pan && !state.pinch && !falling.length && !queue.length && !wanted.length && !baking && !sheetJobs.length && !resync && !noisy && !owed && !runs.busy();
  if (!quiet) quietSince = 0; else if (!quietSince) quietSince = now;
  const stillFor = quiet ? now - Math.max(lastInput, quietSince) : 0, still = stillFor > 3000;
  if (stillFor > 6000) return false;                                        // asleep: see wake()
  let every = K.cap ? 1000 / K.cap : 0, held = false;
  if (still) { every = Math.max(every, 100); held = true; }
  if (state.skip?.behind) { if (since < Math.max(250, 4 * lastWork)) { leap(200, true); return; } held = true; }
  if (every && since < every - 2) return;
  const b0 = stage.bakes || 0, t0 = performance.now(); idleMs = since < 1000 ? Math.max(0, since - lastWork) : 0;
  frame(now);
  lastWork = performance.now() - t0; drawnAt = now; postMs = Math.max(0, lastWork - bakeEnd);
  const baked = (stage.bakes || 0) !== b0 || stepped;
  // on a lighter step, the scratch the sheets are drawn in is let go whenever nothing is left to draw
  if (K.trim && !baking && !sheetJobs.length && !queue.length && !wanted.length) freeScratch(stage.renderer);
  if (K.trim && frames % 120 === 0) trimSheets(now);
  if (!firstAt) firstAt = now;                                              // the first seconds (shaders built, maps sent) are not judged (one, if the first picture was rehearsed)
  // the start is over once nothing it asked for is left to draw (or after half a minute whatever); until then no frame is
  // judged (its frames are slow because the start is being drawn, not because the picture is too heavy for the machine)
  if (starting && ((!queue.length && !wanted.length && !baking && !sheetJobs.length && !resync && !owed) || now - firstAt > 30000)) { starting = false; startEnd = performance.now(); }
  if (!!state.skip !== skipHeld) { skipHeld = !!state.skip; look.freeze(skipHeld); }   // nor a skip's frames, nor those from before it
  // (A frame that drew new sheets is judged only if it was far too slow even without the time they took, and then
  // without it: so that while a crowd is being drawn a machine that cannot keep up is still seen to, and the picture
  // lightened before more of them are drawn at a view it would leave.)
  const net = since - bakeMs, unclear = baked && net < 2.5 * look.state.goal;
  look.frame(lastWork - (baked ? bakeMs : 0), baked ? net : since, held || noisy || unclear || starting || !!state.skip || now - firstAt < calm, now); noisy = false;
}
// Asleep, the loop looks in four times a second (and at once when something is touched, resized or chosen).
const loop = (now) => { rafDue = false; if (tick(now) === false) { if (!nap) nap = setTimeout(() => { nap = 0; wake(); }, 250); } else wake(); };
function wake() { if (!rafDue) { rafDue = true; requestAnimationFrame(loop); } }
for (const type of ['pointerdown', 'pointermove', 'wheel', 'keydown']) addEventListener(type, () => { lastInput = performance.now(); if (!manual) wake(); }, { capture: true, passive: true });
// Coming back to the page: what the world lived through while it was hidden is told on the next frame, with whatever is
// still owed (the catch-up's line, or the away skip's, counts it in).
document.addEventListener('visibilitychange', () => {
  noisy = true; backAt = performance.now();
  if (!document.hidden && hidLived > 0) { paid += hidLived; hidLived = 0; }
  if (!manual) wake();
});

// --- input ---------------------------------------------------------------------------
const coarse = matchMedia('(pointer: coarse)').matches;
const HINT = `Drag to look around, ${coarse ? 'pinch' : 'scroll'} to zoom. Tap a person to read their mind; tap a building, an animal, a tree or a path to hear about it.`;
function focusOn(x, z) { state.follow = false; state.fly = null; stage.focus.set(wx(x), 0.8, wx(z)); }
// Choosing somebody opens their card (the living are followed, as build 25 chose them; the dead are found at their grave).
function select(id, follow = true) {
  const p = S.people.find((q) => q.id === id);
  if (!p) { const d = sim.person(id), g = d && S.graves.find((x) => x.who === id); if (g) focusOn(g.x, g.z); }
  furniture?.open(`p${id}`, { fresh: true, follow: follow && !!p });
}
// What a tap opens (furniture.js tap, through the shell's pickers: hub.picker) and what a touch on anything else says
// (the page modules' tellers, hub.tell: the path underfoot) are the page modules'.
// One finger, or the mouse, drags the land about. Two fingers pinch it nearer or further, and carry it along with them.
const fingers = new Map(), clampK = (z) => Math.max(kMin(), Math.min(kMax, z));
const between = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(30, Math.hypot(a.x - b.x, a.y - b.y)) }; };
const grip = () => { const m = between(); state.pinch = { d: m.d, zoom, x: m.x, y: m.y }; settling = null; };
// Draw a texel on z device pixels, keeping whatever is under (x, y) on the page under it. With no place given, the middle of the view.
function zoomTo(z, x, y) {
  z = clampK(z); if (z === zoom) return;
  if (!steering) own = null;
  const f = freeRect(), px = x ?? f.x + f.w / 2, py = y ?? f.y + f.h / 2, from = stage.groundAt(px, py); zoom = z; layout();
  if (state.follow && state.sel) return;                                    // whoever is being followed stays in the middle
  const to = stage.groundAt(px, py); stage.focus.x += from.x - to.x; stage.focus.z += from.z - to.z;
}
function zoomBy(step, x, y) { settling = null; zoomTo(Math.round(zoom) + step, x, y); }
canvas.addEventListener('pointerdown', (e) => {
  if (e.isPrimary) { fingers.clear(); state.pinch = null; }                 // a first finger: whatever was thought to be down before is not
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId);
  if (state.tool) { const p = stage.groundAt(e.clientX, e.clientY); aim.position.set(p.x, 0.05, p.z); aim.visible = true; }
  state.fly = null;
  if (fingers.size === 1) state.pan = { x: e.clientX, y: e.clientY, fx: stage.focus.x, fz: stage.focus.z, moved: false, slack: e.pointerType === 'touch' ? 10 : 4 };
  else { grip(); if (state.pan) state.pan.moved = true; }
});
canvas.addEventListener('pointermove', (e) => {
  if (state.tool) { const p = stage.groundAt(e.clientX, e.clientY); aim.position.set(p.x, 0.05, p.z); }
  const f = fingers.get(e.pointerId); if (f) { f.x = e.clientX; f.y = e.clientY; }
  const pinch = state.pinch;
  if (pinch) {
    const m = between();
    if (!(state.follow && state.sel)) { const from = stage.groundAt(pinch.x, pinch.y), to = stage.groundAt(m.x, m.y); stage.focus.x += from.x - to.x; stage.focus.z += from.z - to.z; }
    pinch.x = m.x; pinch.y = m.y; zoomTo(pinch.zoom * m.d / pinch.d, m.x, m.y);
    return;
  }
  const pan = state.pan; if (!pan) return;
  if (!pan.moved && Math.hypot(e.clientX - pan.x, e.clientY - pan.y) > pan.slack) { pan.moved = true; state.follow = false; canvas.style.cursor = 'grabbing'; }
  if (pan.moved) { const from = stage.groundAt(pan.x, pan.y), to = stage.groundAt(e.clientX, e.clientY); stage.focus.x = pan.fx + from.x - to.x; stage.focus.z = pan.fz + from.z - to.z; }
});
// A finger has gone. If that ends a pinch, a finger still down goes on dragging; once none is left the zoom settles on whole pixels.
let pinchedAt = null, pressedAt = null;
function lift(e) {
  fingers.delete(e.pointerId); const p = state.pinch;
  if (p && fingers.size >= 2) { grip(); return true; }
  if (p) { const rest = [...fingers.values()][0]; state.pinch = null; pinchedAt = { x: p.x, y: p.y }; state.pan = rest ? { x: rest.x, y: rest.y, fx: stage.focus.x, fz: stage.focus.z, moved: true, slack: 0 } : null; }
  if (!fingers.size && zoom !== Math.round(zoom)) settling = { to: clampK(Math.round(zoom)), ...pinchedAt };
  return !!p;
}
canvas.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'touch') aim.visible = false;
  if (lift(e)) return;
  const pan = state.pan; state.pan = null; canvas.style.cursor = state.tool ? 'crosshair' : ''; if (!pan || pan.moved) return;
  const p0 = stage.groundAt(e.clientX, e.clientY), x = sx(p0.x), z = sx(p0.z);
  // (build 39) a press: its sign at once where it was pointed; then the world's hand takes it (sim.god: it acts now, waits its
  // turn, or only adds to what is gathering, wild.js). The power stays picked, so the next tap is another press. A marker
  // to go back to is kept before the first press of a run of them (not before each of a hundred).
  if (state.tool) { const t = state.tool; runs.stop(); sign(t, x, z); const now = sim.ms(); if (!pressedAt || pressedAt.t !== t || now - pressedAt.at > 900000) snapshot(`Before the ${{ star: 'falling star', calm: 'calming', warn: 'warning', heal: 'healing' }[t] || t}, ${hhmm(S.t % 24)}`); pressedAt = { t, at: now }; const ev = sim.god(t, x, z); unkept = true; lineage = null; panel?.acted(t, ev); return; }
  const p1 = stage.groundAt(e.clientX + 16, e.clientY), scale = 16 / Math.max(1e-6, Math.hypot(p1.x - p0.x, p1.z - p0.z));
  if (furniture.tap(x, z, scale, e.isTrusted)) return;          // (a real finger or mouse: the first visit's first step waits for one)
  const told = hub.tell(x, z); if (told) return say(told);
  const pl = sim.placeAt(x, z, 2); say(pl ? pl.name : HINT);
});
canvas.addEventListener('pointercancel', (e) => { if (!lift(e)) state.pan = null; });
// After a finger lifts, a browser sends a click to whatever is under it by then. A tap on somebody brings their card up
// under the finger, and that click would press something on it: so a touch on the picture ends here, with no click after it.
canvas.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
function setTool(t) { if (shared && t) return sharedNo('powers'); state.tool = t; aim.visible = !!t && !coarse; canvas.style.cursor = t ? 'crosshair' : ''; say(t ? `Choose where the ${t === 'star' ? 'star falls' : t === 'stranger' ? 'stranger appears' : t === 'bounty' ? 'bounty lands' : t + ' strikes'}.${coarse ? '' : ' (Esc to cancel)'}` : HINT); panel?.update(); }
let wheel = 0, wheelRest = 0;
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  // Two fingers spreading on a trackpad arrive as a wheel with ctrl held: follow them, then settle on whole pixels.
  if (e.ctrlKey) { const x = e.clientX, y = e.clientY; settling = null; zoomTo(zoom * Math.exp(-Math.max(-30, Math.min(30, e.deltaY)) * 0.012), x, y); clearTimeout(wheelRest); wheelRest = setTimeout(() => { settling = { to: clampK(Math.round(zoom)), x, y }; }, 160); return; }
  wheel += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY; while (Math.abs(wheel) >= 60) { const dir = Math.sign(wheel); wheel -= dir * 60; zoomBy(-dir, e.clientX, e.clientY); }
}, { passive: false });
// Safari on a Mac sends a trackpad pinch as gesture events of its own. (On a phone the fingers are handled above.)
let trackpad = false, gestured = 0;
canvas.addEventListener('gesturestart', (e) => { e.preventDefault(); trackpad = fingers.size < 2; gestured = zoom; if (trackpad) settling = null; });
canvas.addEventListener('gesturechange', (e) => { e.preventDefault(); if (trackpad && e.scale > 0) zoomTo(gestured * e.scale, e.clientX, e.clientY); });
canvas.addEventListener('gestureend', (e) => { e.preventDefault(); if (trackpad) settling = { to: clampK(Math.round(zoom)), x: e.clientX, y: e.clientY }; trackpad = false; });
// Space pauses; the comma and full stop keys step down and up through the speeds.
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input,select,textarea') || e.ctrlKey || e.metaKey) return;
  if (e.key === '+' || e.key === '=') zoomBy(1); else if (e.key === '-') zoomBy(-1); else if (e.key === 'Escape') furniture?.escape();
  else if (e.key === ' ') { e.preventDefault(); setRate(state.rate ? 0 : state.was || 1); }
  else if (e.key === ',' || e.key === '.') { const i = SPEEDS.indexOf(state.rate || state.was) + (e.key === '.' ? 1 : -1); setRate(SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, i))]); }
});

// --- the shared valley (page/shared.js) ------------------------------------------------------------------------------
// Its world comes from the server; this page lives its copy on in step with the server's clock (sharedFollow, each
// frame), and takes it again when the server sends it again (a copy that drifted, or a page come back after a while).
// Speeds, skips, your clock and the powers belong to My valley here; each says why when pressed.
let sharedLink = null, sharedMod = null, sharedRebinds = 0, sharedAccount = null;
const acctBox = shared ? document.createElement('div') : null;     // (the clock menu's "Your account": page/account.js fills it)
if (acctBox) acctBox.className = 'svacct';
const SHARED_NO = { speed: 'The shared valley keeps real time on Eastern Time, the same moment for everyone. You can bring the Turning sooner by giving influence to the hourglass.', skip: 'Time cannot be let pass in the shared valley: everyone watches the same moment. Skips are for My valley.', clock: 'The shared valley keeps one clock for everyone. Your clock is for My valley.', powers: 'Powers on the shared valley cost Influence, and are sent from the new page (valley.html, Powers). Here they work in My valley.' };
function sharedNo(what) { say(SHARED_NO[what]); panel?.update(true); }
async function sharedStart() {
  sharedMod = await import(`./saga/page/shared.js${new URL(import.meta.url).search}`);       // (with this page's own build stamp)
  const nt = sharedMod.note(canvas.parentElement); let first = null;
  const ready = new Promise((r) => { first = r; });
  say('Finding the shared valley…');
  sharedLink = sharedMod.connect(sharedMod.serverUrl(query), {
    hash: hashText,                                                // (the snapshot is opened only if it is the world the server kept)
    world: (text, head) => { let w; try { w = createSim({ state: text }); } catch (e) { console.warn('The shared valley sent could not be opened.', e); return nt.set('The shared valley sent could not be opened. This page asks again soon.'); } if (first) { const f = first; first = null; f([w, head]); } else sharedRebind(w, head); },
    state: (m) => { const t = sharedMod.stateLine(m); if (first) nt.set(t); else if (t) say(t); },
  });
  import(`./saga/page/account.js${new URL(import.meta.url).search}`).then((m) => { sharedAccount = m.createAccount(acctBox, sharedMod.serverUrl(query).replace(/^ws/, 'http').replace(/\/v\/shared\/ws$/, '')); });
  const [w, head] = await ready; nt.set('');
  bind(w); sharedMod.follow(sim, sharedLink, live, 1e9);
  state.rate = state.was = head.pace || 12; state.away = false;
}
// The moment last seen here (the catch-up card counts from it next time): the valley's number, its moment, its last line.
function sharedSeen(arrive = false) {
  const hd = sharedLink?.head; if (!hd) return;
  let was = null; try { was = JSON.parse(localStorage.getItem('emberwick-shared-seen')); } catch { was = null; }
  if (arrive) {
    if (was && was.v === hd.valley && sim.ms() - was.ms >= MS / 2) furniture.catchUp({ ms: sim.ms() - was.ms, from: was.ev });
    setInterval(sharedSeen, 5000); addEventListener('pagehide', () => sharedSeen());
  }
  try { localStorage.setItem('emberwick-shared-seen', JSON.stringify({ v: hd.valley, ms: sim.ms(), ev: lastEv() })); } catch { /* a private window: no card next time */ }
}
// The valley sent again: shown in place of the copy (a page come back after a long while is told what happened since).
function sharedRebind(w, head) {
  const was = { ms: sim.ms(), ev: lastEv() }, view = { x: stage.focus.x, z: stage.focus.z, sel: state.sel, follow: state.follow };
  bind(w); sharedMod.follow(sim, sharedLink, live, 1e9); sharedRebinds++;
  stage.focus.set(view.x, 0.8, view.z); if (view.sel && sim.person(view.sel)) { state.sel = view.sel; state.follow = view.follow; }
  state.rate = state.was = head.pace || 12;
  if (sim.ms() - was.ms >= MS / 2) furniture?.catchUp({ ms: sim.ms() - was.ms, from: was.ev });
  sharedSeen();
}
// Each frame: on to the server's moment, a little at a time. A page far behind (it was hidden) asks for the valley again.
function sharedFollow() {
  if (!sharedLink) return;
  const g = sharedLink.goal(); if (g == null) return;
  if (g - sim.ms() > 2 * MS) sharedLink.again('behind');
  sharedMod.follow(sim, sharedLink, live, 12);
}

// --- start ---------------------------------------------------------------------------
const next = () => new Promise((r) => (manual ? r() : requestAnimationFrame(r)));
// The world that was put away here last time, if there is one. (An address that names a seed asks for that world, new.)
// (Build 31) What an older build put away here is first kept as it was, before anything new is written, whether or not it
// is the world asked for; what a newer build put away is neither opened nor written over (this keeper then writes nothing).
// A valley is never written over without a copy of it being kept first. Where that copy cannot be kept, and where what
// is kept could not be read at all (which is not the same as nothing being kept), the keeper holds: nothing is written,
// and a card that stays says so (tellKept). An address that names a seed asks for a new valley: the one kept here is put
// aside as a copy first, unless it is less than a day old.
const found = keeper ? await keeper.read() : null;
const wentBack = (() => { try { const b = sessionStorage.getItem('emberwick-back'); sessionStorage.removeItem('emberwick-back'); return b || ''; } catch { return ''; } })();
if (keeper && keeper.unread) keeper.hold({ why: 'unread' });
else if (found && found.b > look.build) keeper.hold({ why: 'newer', b: found.b });
else if (found && !(found.b >= look.build) && !keeper.same) { copied = await keeper.copy('update') ? 'kept' : 'failed'; if (copied === 'failed') keeper.hold({ why: 'nocopy' }); }
if (found && !keeper.held && query.has('seed')) {
  const t = Number.isFinite(found.t) ? found.t : found.state && Number.isFinite(found.state.t) ? found.state.t : null;
  if (copied === 'kept' || keeper.same || (t != null && t < YOUNG)) keeper.carry();
  else if (await keeper.copy('new')) asideNew = 'new';
  else keeper.hold({ why: 'nocopy', what: 'new', full: !keeper.room });
}
let kept = found && (!keeper.held || (keeper.held.why === 'nocopy' && !keeper.held.what)) && !query.has('seed') ? found : null;
say(kept ? 'Finding the valley as you left it…' : 'Raising the land…'); await next();
// (build 64: a world kept before standings were kept takes them up once, as it is opened: standing.js)
if (kept) try { const w = createSim({ state: kept.state }); if (!(kept.b >= 64)) w.takeUp(); bind(w, kept.snowLay); } catch (error) { console.warn('The world that was kept could not be brought back. It has been put aside, not thrown away.', error); kept = null; unopened = true; await keeper.aside(); }
if (kept) keeper.carry();                                                          // (any other world's first write looks for a valley lying in its place, and keeps it: keep.js write)
if (shared) await sharedStart();
else if (!kept) bind(createSim({ seed: +(query.get('seed') ?? 7), gen: query.get('gen') === '2' || (!query.has('seed') && query.get('gen') !== '1') ? 2 : 1 }));      // (build 55: a new valley is of the second land; an address that names a seed keeps the first, unless it asks gen=2)
if (kept && keeper) lineage = keeper.same || kept.of || null;                     // (the copy this valley is: gone back to and untouched, or carried on from it)
const skipDays = +(query.get('skip') ?? 0);
// (an hour a stride through live, so that every fall of snow and every thaw is seen, and the bind after keeps what was)
if (skipDays > 0) { say('Letting the days pass…'); await next(); sim.listen(false); const end = sim.ms() + skipDays * DAYMS; if (!await runs.run(end)) for (let h = 0; sim.ms() < end; h++) { live(Math.min(MS, end - sim.ms())); if (h % 144 === 143) await next(); } bind(sim, snowFell); }
const v0 = S.villages[0]; stage.focus.set(wx(v0.x), 0.8, wx(v0.z) + 2);
if (kept) {
  // as it was left: the speed (or the pause), the place being looked at and how near, and whoever was being followed
  if (!query.has('rate')) { state.rate = SPEEDS.includes(kept.rate) ? kept.rate : 0; state.was = SPEEDS.includes(kept.was) ? kept.was : state.rate || 1; }
  if (state.rate === 1 && (kept.held === 'time' || kept.held === 'date')) state.held = kept.held;
  const view = kept.view || {};
  if (Number.isFinite(view.x) && Number.isFinite(view.z)) stage.focus.set(view.x, 0.8, view.z);
  if (view.zoom > 0) { const z = Math.round(view.zoom); zoom = clampK(z); if (zoomUp && z < zoom) own = z; layout(true); }
  if (view.sel && sim.person(view.sel)) { state.sel = view.sel; state.follow = !!view.follow; }
  if (kept.away === false) state.away = false;
}
// (On a lighter picture step a tree's sheet is drawn when a tree of its kind first comes into view instead, a few a frame:
// see syncStatics.)
const lighter = K.bakeShare !== Infinity && !manual, gl = stage.renderer.getContext();          // (frames by hand start as Full does: see frame's whole)
if (!lighter) { say('Carving the trees…'); await next(); for (const kind of ['pine', 'oak']) for (let sz = 0; sz < 3; sz++) for (let v = 0; v < 2; v++) sheet(`tree${kind}${sz}${v}`, () => P.makeTree(kind, sz, v + 1)); }
say('Waking the people…'); await next();
{
  // On Full, everybody who is out and about is drawn before the first frame, as build 19 does. On a lighter step, nobody:
  // the first frames draw those within reach, nearest first, a few tiles at a time, whoever is in view and not there yet
  // first (bakeBit), and then the rest of them, so that a look round soon after finds them there (unless that would leave
  // no room under the number of people kept drawn for those who come into view); anybody further off is drawn on the
  // frame they come into view, as a newcomer is.
  if (lighter) {
    const near = (p) => { const at = sim.pos(p); return Math.hypot(wx(at[0]) - stage.focus.x, wx(at[1]) - stage.focus.z); }, reach = Math.hypot(stage.width, stage.height / stage.back.y) * stage.texel / 2 + 4;
    const walkers = [...news.people.values()].filter((p) => p.age >= WALKS && !p.in).map((p) => [p, near(p)]).filter(([, d]) => d <= reach).sort((a, b) => a[1] - b[1]);
    const hw = stage.width * stage.texel / 2, hh = stage.height * stage.texel / 2 / stage.back.y;
    const seen = (p) => { const at = sim.pos(p), dx = wx(at[0]) - stage.focus.x, dz = wx(at[1]) - stage.focus.z; return Math.abs(dx * stage.right.x + dz * stage.right.z) < hw + 3 && Math.abs(dx * ground2.x + dz * ground2.z) < hh + 6; };
    for (const [p] of walkers) { queue.push(p.id); if (!seen(p)) ahead.add(p.id); }
  }
  // (Full is build 19: everybody who is out and about, before the first frame, in the world's own order.)
  else for (const p of [...news.people.values()]) if (p.age >= WALKS && !p.in) { bakePerson(p); if (folk.size % 3 === 0) await next(); }
}
// The first visit (coach.js) is for somebody new to this browser: never for a world coming back, never twice (?first=1 asks
// for it all the same). Skipped, it leaves the one line of how to look about in the status line.
// Nor for somebody whose valley is here and could not be opened this time: they are told that, on a card that stays.
const first = query.get('first') === '1' || (!kept && !UI.get('coached') && !(keeper && keeper.held));
furniture = createFurniture(hub.panel({ get sim() { return sim; }, state, shared, acctBox, select, focusOn, setTool, bind, createSim, zoomBy, layout, canvas, say, setRate, pass, syncClock, stepWith, yours, setAway, get keeps() { return keeper ? keeper.how : 'none'; }, get kept() { return keeper ? { copies: keeper.copies, same: keeper.same, from: keeper.from, undo: keeper.undo, fresh: fresh(), held: keeper.held, copied, build: look.build, room: keeper.room, fits: (key) => keeper.fits(key, look.build) } : null; }, goBack, putAside, tellKept, wake: () => { if (!manual) wake(); }, first, hint: () => say(HINT) }));
panel = furniture.compat;
UI.load();                                                                          // an address (#card-p12, #book-lore, #clock) opens over the picture
// The picture step: applied now and whenever it changes, and shown among the tools over the picture, where it can be
// chosen. The first time this machine is given a lighter picture, the status line says so, once.
// When a step brings the view closer, the watcher's own zoom is remembered, and given back as the step climbs again.
// (Each line about the picture names the step it is at when the line is shown, as the button does; and if the step changes
// while the line is still up, it is written again for the step it is at by then.)
const stepName = () => look.rungs[look.state.rung].name;
// What the status line says of a change of step, naming the step the button now shows: lighter (and, when it is the
// first time on this machine, where to change it), closer, back to the view the watcher had, or fuller again. The reason
// it gives is the true one: this machine keeping up, or the watcher's own choice (chosen). (pulled: the view itself came
// closer, by `steps`, and not only how far out it may go.)
const pictureLine = (kind, chosen = false, pulled = true, steps = 1, auto = false) => () => {
  const r = look.state.rung, name = stepName(), by = steps > 1 ? 'two steps' : 'a step';
  if (auto && kind === 'held') return `The picture is chosen for this machine again (Auto): ${name} for now.`;
  if (chosen) {
    if (r <= 1) return `The picture is drawn in full${r ? ', at most 30 frames a second' : ''}, as you chose: ${name}.${kind === 'back' ? ' The view is back where you had it.' : ''}`;
    if (kind === 'held') return `The picture stays at ${name}, as you chose.`;
    if (kind === 'closer' && look.knobs().zoomUp > 0) return pulled ? `The view is ${by} closer, as you chose (${name}): zooming out stops sooner.` : `Zooming out stops ${by} sooner, as you chose: ${name}.`;
    if (kind === 'back') return `The picture is drawn at ${name}, as you chose: the view is back where you had it.`;
    return kind === 'up' ? `The picture is drawn at ${name}, as you chose.` : `The picture is drawn more lightly, as you chose: ${name}.`;
  }
  if (r === 0) return `The picture is drawn in full again: ${name}.`;
  if (r === 1) return kind === 'down' ? `Everything is still drawn, at most 30 frames a second: ${name}.` : `The picture is drawn in full again, at most 30 frames a second: ${name}.`;
  if (kind === 'closer' && look.knobs().zoomUp > 0) return pulled ? `The view came ${by} closer to keep up (${name}): zooming out stops sooner.` : `To keep up, zooming out stops ${by} sooner (${name}).`;
  if (kind === 'back') return `There is time to spare again (${name}): the view is back where you had it.`;
  if (kind === 'up') return `There is time to spare again: the picture is drawn at ${name}.`;
  if (kind === 'light') return `To keep up on this machine, the picture is drawn more lightly: ${name}. The button by the zoom buttons changes it.`;
  return `To keep up on this machine, the picture is drawn more lightly: ${name}.`;
};
let lookWas = look.state.rung;
function applyLook(st = null) {
  setKnobs(look.knobs());
  stage.setTier({ sunSize: K.sunSize, cubeSize: K.cubeSize, taps: K.taps, cubesPerFrame: K.cubesPerFrame, shadowLamps: K.shadowLamps, sway: K.casterSway, sunHold: K.sunHold, sunBits: K.sunBits }); stage.lean = K.lean;
  const was = zoomUp, closer = K.zoomUp > was, z0 = zoom; zoomUp = K.zoomUp; let back = false;
  steering = true;
  try {
    if (zoom < kMin()) { if (own === null) own = Math.round(zoom); settling = null; zoomTo(kMin()); }
    else if (own !== null && zoomUp < was) { const to = Math.max(kMin(), own); if (to < zoom) { settling = null; zoomTo(to); back = true; } if (to === own) own = null; }
  } finally { steering = false; }
  const up = look.state.rung < lookWas, moved = look.state.rung !== lookWas; lookWas = look.state.rung;
  if (!st) return;
  // A line about the picture still up is replaced at once by one about this change, so that it and the button always
  // agree; otherwise the change is told only if it is news (the first lightening, a closer view, the view given back).
  // (Auto chosen again with the step as it was rewrites such a line too, so that it no longer says the step was chosen.)
  const chosen = st.why === 'chosen', mine = chosen || st.why === 'auto', kind = !moved ? 'held' : up ? (back ? 'back' : 'up') : closer ? 'closer' : 'down';
  const pulled = zoom > z0, line = pictureLine(kind, chosen, pulled, pulled ? Math.round(zoom - z0) : K.zoomUp - was, st.why === 'auto');
  if (lookLine && status) { if (moved || mine) { clearTimeout(asideDue); say(line()); lookLine = line; } }
  else if (!mine && !up && st.rung >= 2 && look.tell()) aside(pictureLine('light'), () => look.state.rung >= 2);
  else if (closer) aside(line, () => look.knobs().zoomUp > 0);
  else if (back && !mine) aside(line, () => look.state.rung < st.rung + 1 && own === null);
}
applyLook(); look.on('change', (st) => { noisy = true; applyLook(st); if (!manual) wake(); });
const tools = canvas.parentElement.querySelector('.tools'), chip = tools ? createChip(look, { tools, debug: look.state.debug }) : null;
layout();
Object.assign(window.saga, { news, runs, UI, ui: furniture.hooks, furniture, look, chip, applyLook, tell: hub.tell, syncClock, stepWith, behind, frame, select, focusOn, zoomBy, zoomTo, layout, view: () => ({ zoom, css, buffer: [bufW, bufH], min: kMin(), max: kMax, settling: !!settling }), panel, folk, statics, bind, setRate, pass, falling, sheets, beasts, bakeAct, animOf, ACTS, queue, wanted, bakePerson, keeper, keep, goBack, putAside, setAway, owes: () => ({ owed, seenAt, keptAt, keptMs, unkept, started }), found: kept ? { at: kept.at, rate: kept.rate, ms: S.ms } : null, shared: shared ? { get link() { return sharedLink; }, rebinds: () => sharedRebinds, get account() { return sharedAccount; } } : null });
if (shared) sharedSeen(true);
if (!furniture.coach.on) say(HINT);                                              // (the first visit says it its own way)
// From here on the world is kept (and can be put away while the first picture is made ready, below). Whatever time has
// gone by since it was last put away is counted on the first frame.
seenAt = kept && kept.at > 0 && !wentBack ? Math.min(kept.at, Date.now()) : Date.now(); started = true;
// On a lighter step the first picture is rehearsed before it is shown (stage.rehearse), with what is in view and quickest
// to make (the rest comes on the first frames); the first marker is taken (a new world's; a kept one's is the first
// frame's, after what it is owed); and the graphics card is let finish all it has been given, working meanwhile with the
// page free, rather than the first frame waiting for it inside one long task. Meanwhile (and for up to a second more), what
// a kept world is owed for the time it was away, up to three hours, is lived through a little at a time, so that the
// first frames draw the world as it is now rather than wait on it.
if (lighter) {
  const hw = stage.width * stage.texel / 2, hh = stage.height * stage.texel / 2 / stage.back.y;
  const view = (x, z, m) => { const dx = wx(x) - stage.focus.x, dz = wx(z) - stage.focus.z; return Math.abs(dx * stage.right.x + dz * stage.right.z) < hw + m + 3 && Math.abs(dx * ground2.x + dz * ground2.z) < hh + m + 6; };
  syncStatics(view, 0.5 * look.state.goal);
  const drawn = stage.rehearse(time); calm = 1000;
  if (!kept) snapshot(`${sim.calendar().label}, ${hhmm(S.t % 24)}`);
  if (keeper) tally();
  // (and meanwhile the rest of what stands in view is made, its sheets left to the first frames: until the graphics card is done, or
  // for a world coming back, which has more to make ready, for up to a second more)
  const f = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null, t = performance.now(); let busy = 0; gl.flush();
  for (let done = !f; ;) {
    done ||= gl.getSyncParameter(f, gl.SYNC_STATUS) === gl.SIGNALED;
    const due = owed > 0 && owed <= 3 * MS && !state.skip && busy < (done ? 1000 : 4000), more = resync && busy < (done ? (kept ? 1000 : 0) : 4000);
    if ((done && !due && !more) || performance.now() - t > 4000) break;
    const t1 = performance.now();
    if (due) { if (!paid) paidEv = lastEv(); const o = owed; repay(25, true); paid += o - owed; if (owed <= 0) { if (paid >= MS / 2) furniture.catchUp({ ms: paid, from: paidEv }); paid = 0; } }
    else if (more) { setResync(false); syncStatics(view, 25); }
    busy += performance.now() - t1;
    await new Promise((r) => setTimeout(r, due || more ? 0 : 20));
  }
  if (f) gl.deleteSync(f);
  drawn.dispose();
  if (keeper) tally();                                                            // (the time this took is the world's too)
}
// (and after a lighter start the first frame lives through its own moment only; on Full it lives through what build 19's
// does, the time since the page's frame clock was made, up to a second)
if (lighter) last = performance.now();
tellKept();
if (!manual) wake();
