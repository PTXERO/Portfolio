// Emberwick Saga: the world run ahead, off the part of the browser that draws (build 36). A Web Worker, made by the page
// (demo/saga/page/ahead.js) from this file when time is first let pass or caught up; never a service worker.
// The page hands it the world as it is (the simulation's state, copied as the keeper copies it) and how far to live it:
// to a moment (a skip: an hour, to dawn, a season; the days of ?skip), or what is owed for time away. It lives the
// world through that here, a minute a stride as the page's leap and repay do (an hour a stride for ?skip, as the page's
// own loop does), so the world comes out the same, while the page goes on drawing. Now and then, when the page asks,
// it hands back the world as it stands (a moment), with the tiles of ground that changed and whether snow lies; and the
// markers a skip leaves at each midnight of its last ten days, as leap leaves them. The page shows each moment it is
// given; the last one ends the run. Nothing is noted for the page's copy meanwhile (listen(false)), as in a skip.
// Messages in:  { k: 'run', id, S, until, secs, stride, marks, lastDay, lastYear, snow, every }   live S to `until`
//               (secs: a watched time-lapse's length, the moment followed no faster than it; every: the least ms
//               between two moments); { k: 'more', id, ms } more to live (the page's own time, during a catch-up);
//               { k: 'want', id, every } the page is ready for a moment (every: the least ms since the last one, if
//               not as the run asked); { k: 'stop', id } the page let the run go.
// Messages out: { k: 'ready' } once loaded; { k: 'moment', id, S, ms, dirty, snow, marks, done }; between two moments,
//               every quarter of a second, only how far it has got: { k: 'moment', id, ms, light: true }.
// Since build 37 it answers what the page asks while it runs, of the world as it has got to (its teller, tell.js: a
// card, a book's page, the catch-up card): in { k: 'ask', n, req }, out { k: 'answer', n, a }. Between two strides of
// at most 40 ms, so an answer comes within one.
import { createSim, MS } from './sim.js?b=39';
import { createTeller } from './tell.js?b=39';

const DAYMS = 24 * MS;
let job = null, teller = null, told = null;
// a question from the page: answered by the teller of the world being run (or the last one run)
function answer(m) {
  let a = null;
  try { if (told) a = teller.answer(m.req); } catch (e) { console.warn('The worker could not answer', m.req && m.req.q, e); a = null; }
  postMessage({ k: 'answer', n: m.n, a });
}
const soon = new MessageChannel();                                                 // (a turn of the loop with no wait, so that a stop is heard)
soon.port1.onmessage = () => work();
const next = (wait) => (wait ? setTimeout(work, wait) : soon.port2.postMessage(0));
onmessage = (e) => {
  const m = e.data, j = job && job.id === m.id ? job : null;
  if (m.k === 'ask') return answer(m);
  if (m.k === 'run') {
    const sim = createSim({ state: m.S }); sim.listen(false); sim.dirty.clear();
    teller ||= createTeller(); teller.bind(sim); told = sim;
    job = { ...m, S: null, marking: !!m.marks, sim, from: sim.S.ms, began: performance.now(), want: true, sentAt: -1e9, sentMs: sim.S.ms, marks: [], snow: !!m.snow, last: m.lastDay };
    next(0);
  } else if (!j) return;
  else if (m.k === 'more') j.until += m.ms;
  else if (m.k === 'want') { j.want = true; j.wait = m.every ?? j.every; }
  else if (m.k === 'stop') job = null;
};
function work() {
  const j = job; if (!j) return;
  const { sim } = j, S = sim.S, t0 = performance.now(); let goal = j.until;
  if (j.secs) goal = Math.min(goal, j.from + Math.round((j.until - j.from) * Math.min(1, (t0 - j.began) / (j.secs * 1000))));
  while (S.ms < goal && performance.now() - t0 < 40) {
    const mid = (Math.floor(S.ms / DAYMS) + 1) * DAYMS, mark = j.marking && mid <= goal && mid < j.until && j.until - mid <= 10 * DAYMS;
    sim.stepMs(Math.min((mark ? mid : goal) - S.ms, j.stride || 60000));
    const W = S.weather; if (W.kind === 'snow') j.snow = true; else if (W.base >= 0) j.snow = false;      // (as the page's watchSky sees it, each stride)
    if (mark && S.ms === mid) { const cal = sim.calendar(); if (cal.day !== j.last && cal.year === j.lastYear) { j.last = cal.day; j.marks.push({ label: cal.label, data: sim.save(), pop: S.people.length, snowLay: j.snow, day: cal.day }); } }
  }
  const done = S.ms >= j.until, now = performance.now();
  if (done || (j.want && S.ms !== j.sentMs && now - j.sentAt >= (j.wait ?? j.every ?? 0))) {
    postMessage({ k: 'moment', id: j.id, S, ms: S.ms, dirty: [...sim.dirty], snow: j.snow, marks: j.marks, done });
    sim.dirty.clear(); j.marks = []; j.want = false; j.sentAt = j.toldAt = performance.now(); j.sentMs = S.ms;
  } else if (now - (j.toldAt || 0) >= 250) { postMessage({ k: 'moment', id: j.id, ms: S.ms, light: true }); j.toldAt = now; }      // (between them, how far it has got)
  if (done) { job = null; return; }
  next(S.ms >= goal ? 8 : 0);                                                      // (a time-lapse ahead of its clock waits for it)
}
postMessage({ k: 'ready' });
