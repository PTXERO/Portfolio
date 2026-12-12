// Emberwick Saga, the page: the world run ahead in a worker (build 36). Letting time pass ("To dawn", a day, a season, a
// year, your clock), catching up after time away, and ?skip's days are lived in a Web Worker (demo/saga/runahead.js,
// loaded from this page's own files when first wanted; never a service worker), so the page goes on drawing, the camera
// moves and everything over the picture answers while the world runs ahead. The page hands it the world as it is, copied
// as the keeper copies it, and how far to go; each frame it says it is ready for the next moment, and the worker hands
// one back now and then (each tenth of a second in a time-lapse that is watched; otherwise every ten seconds, or two
// while the page is hidden, so that the keeper has it; in between only how far it has got, for the strip): the world as
// it stands, the ground that changed, whether snow lies, a skip's midnight markers. (A moment far on from the last is a
// whole new picture to draw, a frame of up to a quarter of a second here, as the end of a skip always was: a long run,
// which nobody watches go by, shows few.) The page shows it: the world is
// swapped for it, its people and animals given one fresh picture (news.js), what stands still looked at again
// (statics.js), the ground brought up to date a little a frame (groundview.js softly). The last moment ends the run.
// The world comes out as the page itself would live it, hash for hash: the same strides (a minute; an hour for ?skip),
// the same midnights stopped at, and the copy the keeper's own (test/page/NF.cjs).
// Where the worker cannot start (no module workers in this browser, the file would not load, an error, no word within
// four seconds) or fails later, the page lives the world itself as build 35 did, from the moment it shows: nothing is
// said, nothing is lost. ?ahead=0 asks for that way; frames drawn by hand (manual=1) always take it.
// What is in hand while a run goes on is the moment shown: the keeper puts that away with what is still owed, and a
// power used, another world bound or Stop let the run go (stop) and go on from there.
// Since build 37 the worker also answers what the page asks while it runs (a card, a book's page, the catch-up card: of
// the world as it has got to, by its teller, demo/saga/tell.js): the page's route sends the questions here (runAway),
// each with a number, and is told each answer by it. When the run ends, a question not yet answered is asked of the page's
// own teller instead (page/route.js runAway).
import { createSim } from '../sim.js?b=37';
import { sim, state, setWorld, frame } from './hub.js?b=37';
import { runAway } from './route.js?b=37';
import * as news from './news.js?b=37';
import { setResync } from './statics.js?b=37';
import { softly } from './groundview.js?b=37';
import { setSnow, snowFell } from './weatherview.js?b=37';

let worker = null, ok = null, job = null, ids = 0, hooks = {}, wait = 0;
// the questions the worker is asked while a run goes on (page/route.js ask), each by its number, till it answers
const asking = new Map(); let asks = 0;
const port = {
  send(req, done) { const n = ++asks; asking.set(n, [req, done]); worker.postMessage({ k: 'ask', n, req }); },
  drain() { const left = [...asking.values()]; asking.clear(); return left; },
};
// (the route asks the worker while a run it has been sent goes on, and the page's own teller otherwise)
const away = (on) => runAway(on ? port : null);
// setup({ off, moment(m, job), lost(rest) }): moment is told each moment shown; lost, what an owed run had not lived
export function setup(o) { hooks = o; if (o.off) ok = false; }
function fail() { ok = false; clearTimeout(wait); away(false); try { worker?.terminate(); } catch { /* gone */ } worker = null; const j = job; job = null; if (j) { give(j); j.done?.(false); } }
// (the run let go: an owed run's rest goes back to what the page owes; a skip goes on from state.skip as it stands)
function give(j) { if (j.kind === 'owed') hooks.lost?.(Math.max(0, j.until - sim.ms())); }
function make() {
  if (ok !== null || worker) return;
  try { worker = new Worker(new URL(`../runahead.js${new URL(import.meta.url).search}`, import.meta.url), { type: 'module' }); } catch { return fail(); }
  worker.onerror = worker.onmessageerror = (e) => { e.preventDefault?.(); fail(); };
  wait = setTimeout(fail, 4000);
  worker.onmessage = (e) => {
    const m = e.data;
    if (m.k === 'ready') { clearTimeout(wait); ok = true; if (job && !job.sent) send(job); return; }
    if (m.k === 'moment' && job && m.id === job.id) show(m);
    else if (m.k === 'answer') { const q = asking.get(m.n); if (q) { asking.delete(m.n); q[1](m.a); } }
  };
}
function send(j) { j.sent = true; away(true); worker.postMessage({ k: 'run', id: j.id, S: sim.S, until: j.until, secs: j.secs, stride: j.stride, marks: j.marks, lastDay: state.lastDay, lastYear: state.lastYear, snow: snowFell, every: j.secs ? 100 : 10000 }); }
// Start a run (kind 'skip', 'owed' or 'start'), to `until` on the world's clock. False: the page lives it itself.
function start(kind, until, o = {}) {
  if (ok === false) return false;
  make(); if (ok === false) return false;
  job = { id: ++ids, kind, until, sent: false, ...o };
  if (ok) send(job);
  return true;
}
// The moment shown: the world is swapped for the one handed back (the ground still to be painted from the last is kept).
function show(m) {
  if (m.light) { job.ran = m.ms; if (job.k) job.k.ran = m.ms; return; }        // (only how far it has got: the strip says it)
  const j = job, next = createSim({ state: m.S });
  for (const i of sim.dirty) next.dirty.add(i);
  for (const i of m.dirty) next.dirty.add(i);
  setWorld(next); news.catchUp(); setSnow(m.snow); setResync(true); softly();
  if (m.done) { job = null; away(false); }
  hooks.moment?.(m, j);
  if (m.done) j.done?.(true);
}
// A skip under way (state.skip): run it here if it is not already. False: the page lives it itself (leap).
export function skip(k) { if (job) return job.kind === 'skip' && job.k === k; return start('skip', k.until, { k, secs: k.away ? 0 : k.secs || 0, marks: true }); }
// What is owed for time away: handed to the run under way, or to a new one. False: the page lives it itself (repay).
export function owe(ms) {
  if (job) { if (job.kind !== 'owed') return false; job.until += ms; if (job.sent) worker.postMessage({ k: 'more', id: job.id, ms }); return true; }
  return start('owed', sim.ms() + ms);
}
// The page's own time while a catch-up runs (its speed's share of each frame): lived by the run, which is that world.
export function more(ms) { return !!job && job.kind === 'owed' && owe(ms); }
// ?skip's days, an hour a stride: resolves to whether the worker lived them (false: none of them, or not all: the page
// lives what is left itself).
export function run(until) {
  return new Promise((r) => { if (!start('start', until, { stride: 3600000, marks: false, done: r })) r(false); });
}
// Let the run go: the world stays the moment shown. (drop: an owed run's rest is not given back.)
export function stop(drop = false, kind = null) {
  const j = job; if (!j || (kind && j.kind !== kind)) return;
  job = null; away(false); if (j.sent && worker) worker.postMessage({ k: 'stop', id: j.id }); if (!drop) give(j); j.done?.(false);
}
// What an owed run has yet to live (the keeper puts it away as owed); whether a run is under way.
export const owing = () => (job && job.kind === 'owed' ? Math.max(0, job.until - sim.ms()) : 0);
export const busy = () => !!job;
export const usable = () => ok !== false;
// each frame: ready for the next moment (and while hidden, the keeper's second does it: demo/saga.js; every two seconds)
export function want() { if (job && job.sent && worker) worker.postMessage({ k: 'want', id: job.id, every: document.hidden ? 2000 : undefined }); }
export function installPage() { frame(-6, 'ahead', () => want()); }
