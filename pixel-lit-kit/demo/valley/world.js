// Emberwick, the new page (valley.html): the world and its picture. A lean start for the same world and the same
// picture saga.html shows: the simulation (demo/saga/sim.js), the picture's modules (demo/saga/page/: the hub they share,
// the camera, the sheets sprites are drawn from, the page's copy of the people, the ground, what stands still, houses,
// people, animals, strokes from the sky, the weather, the picture step) and the keeper (demo/saga/keep.js). Nothing of
// the old page's furniture is loaded, nor its shell, its route or its teller's cards and books: the hub is handed a
// small shell of this page's own (what a tap finds), and what stands there says its line through tell/lines.js.
//
// The frame is saga.js's frame (the same steps in the same order, the same frame clock, the same picture step), so the
// picture costs what it costs there. What this file leaves out of saga.js: frames drawn by hand, your clock, the markers
// of each midnight, going back to kept copies. What it adds: the picture can be covered (a reading page over it on a
// phone: nothing is drawn, the world lives on), another world can be shown for a while and the valley come back to (a
// moment played again), and the two valleys change places without the page being loaded again (switchTo).
// Time let pass and time away are lived in the Saga's worker (ahead.js here, demo/saga/runahead.js), not in frames.
//
//   const W = await startWorld({ canvas, shared, query, free(), said(line), early(door) })
// W.sim is the world shown now (it changes when another is bound: always ask W.sim); W.on(kind, fn) tells of 'tap'
// ({ref, also, x, z} or {told}), 'second' (about once a second while frames are drawn: the page writes its words then),
// 'world' (another world bound), 'away' ({ms, from}: time went by unwatched, from the line numbered `from`), 'skip'
// (time let pass began or ended), 'shared' (how the shared valley stands), 'god' (a press on the shared valley, applied), 'look' (the picture step changed), 'drawn'
// (a frame of the picture was drawn: name tags are moved then), 'valley' (the other valley is on the picture).
import { createStage, freeScratch, createDayCycle } from '../../src/index.js?b=70';
import { createSim, SPEEDS, WALKS, YEAR, MS } from '../saga/sim.js?b=70';
import { createKeeper } from '../saga/keep.js?b=70';
import * as hub from '../saga/page/hub.js?b=70';
import { sim, S, stage, K, time, frames, state, wx, sx, clamp, setWorld, setStage, setHandles, setLook, setKnobs, advance, picker, setShell } from '../saga/page/hub.js?b=70';
import * as P from '../saga/page/props.js?b=70';
import { createLook } from '../saga/page/look.js?b=70';
import * as sheetsMod from '../saga/page/sheets.js?b=70';
import { sheet, sheetJobs } from '../saga/page/sheets.js?b=70';
import * as groundview from '../saga/page/groundview.js?b=70';
import { makeGround, paintAll, softly } from '../saga/page/groundview.js?b=70';
import * as staticsMod from '../saga/page/statics.js?b=70';
import { falling, syncStatics, resync, setResync, clearStatics } from '../saga/page/statics.js?b=70';
import * as houseview from '../saga/page/houseview.js?b=70';
import * as folkMod from '../saga/page/folk.js?b=70';
import { folk, queue, wanted, ahead as early1, baking, bakePerson, trimSheets, setCold, clearFolk } from '../saga/page/folk.js?b=70';
import * as beastsMod from '../saga/page/beasts.js?b=70';
import { clearBeasts } from '../saga/page/beasts.js?b=70';
import * as fx from '../saga/page/fx.js?b=70';
import { clearStrokes, sign } from '../saga/page/fx.js?b=70';
import * as weatherview from '../saga/page/weatherview.js?b=70';
import * as beyond from '../saga/page/beyond.js?b=70';
import * as clouds from '../saga/page/clouds.js?b=70';
import { bindWeather, watchSky, snowFell, setSnow } from '../saga/page/weatherview.js?b=70';
import * as news from '../saga/page/news.js?b=70';
import * as camera from '../saga/page/camera.js?b=70';
import { bindWorld as tellOf } from '../saga/tell/base.js?b=70';
import * as lines from '../saga/tell/lines.js?b=70';
import { createAhead } from './ahead.js?b=70';

const BUILD = 65, DAYMS = 24 * MS, MOST = YEAR * MS;
// the picture's modules, in the order saga.js makes them ready (page/manifest.js, without the furniture)
const PICTURE = [news, camera, sheetsMod, groundview, staticsMod, houseview, folkMod, beastsMod, fx, weatherview, beyond, clouds];
// what stands still and can be tapped, asked of the teller's lines (tell/lines.js pick), in the orders hub.js lists
const STILL = [[12, 'gathering'], [30, 'grave'], [35, 'animal'], [36, 'lamp'], [38, 'fire'], [45, 'building'], [80, 'tree'], [85, 'village']];
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* a private window */ } } };

export async function startWorld({ canvas, shared = false, query = new URLSearchParams(), free = null, said = () => {}, hear = {}, early = null }) {
  const hears = {};
  const on = (kind, fn) => { (hears[kind] ||= []).push(fn); return () => { const l = hears[kind], i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); }; };
  const tell = (kind, a) => { for (const f of hears[kind] || []) f(a); };
  for (const k in hear) on(k, hear[k]);                                            // (what the page wants to hear from the first moment)

  // --- the picture step (page/look.js): this page's own choice, kept apart from the old page's -----------------------
  const look = createLook({
    coarse: matchMedia('(pointer: coarse)').matches, memory: navigator.deviceMemory || 0, cores: navigator.hardwareConcurrency || 0, build: BUILD,
    stored: (() => { try { return JSON.parse(store.get('emberwick-valley-look')); } catch { return null; } })(),
    ask: query.get('look'), save: (o) => store.set('emberwick-valley-look', JSON.stringify(o)), held: () => own !== null,
  });
  setLook(look); setKnobs(look.knobs()); let zoomUp = K.zoomUp;
  let drawnAt = -Infinity, firstAt = 0, calm = 3000, lastWork = 0, lastInput = 0, frameT0 = 0, noisy = false, bakeMs = 0;
  let repayMs = 0, backAt = -Infinity, stepped = false, bakeEnd = 0, postMs = 0, idleMs = 0;

  // --- the stage's size (saga.js): a texel of the world on a whole number of device pixels ---------------------------
  const ratio = () => devicePixelRatio || 1, wide = matchMedia('(min-width:900px)').matches;
  const k0 = Math.max(1, Math.round(wide ? Math.max(innerWidth, screen.width || 0) * ratio() / 520 : Math.min(innerWidth, innerHeight) * ratio() / 290)), kMax = k0 + 5;
  // (owner: "allow zooming out further": down to one device pixel a texel, as long as the frame stays under 3.7M pixels)
  const kLow = 1;
  const kMin = () => { let k = kLow; while (k < k0 && innerWidth * innerHeight * ratio() ** 2 / (k * k) > 3.7e6) k++; return Math.min(kMax, k + zoomUp); };
  let zoom = wide ? Math.max(kMin(), k0 - 1) : k0, css = zoom / ratio(), bufW = 0, bufH = 0, tidy = 0, settling = null, wiped = false;
  let own = null, steering = false, covered = false;
  const even = (v) => Math.ceil(v / 2) * 2, box = { x: 0, y: 0, w: 1, h: 1 };
  const freeRect = () => { const f = free && free(); return f && f.w > 40 && f.h > 40 ? f : { x: 0, y: 0, w: innerWidth, h: innerHeight }; };
  function layout(now = false) {
    const r = ratio(), f = freeRect(), level = Math.max(1, Math.floor(zoom + 1e-3)), needW = even(f.w * r / level) + 2, needH = even(f.h * r / level) + 2;
    if (needW > bufW || needH > bufH) { bufW = Math.max(needW, even(innerWidth * r / level) + 2); bufH = Math.max(needH, even(innerHeight * r / level) + 2); setResync(true); }
    if (bufW > needW || bufH > needH) { clearTimeout(tidy); if (now) { bufW = needW; bufH = needH; } else tidy = setTimeout(function later() { if (state.skip) tidy = setTimeout(later, 400); else layout(!state.pinch && !settling); }, 400); }
    if (stage?.resize(bufW, bufH) && !wiped) { wiped = true; queueMicrotask(() => { if (wiped && frames && !covered) frame(last); }); }
    css = zoom / r;
    const snap = (v) => Math.round(v * r) / r;
    canvas.style.width = `${bufW * css}px`; canvas.style.height = `${bufH * css}px`;
    box.x = snap(f.x + (f.w - bufW * css) / 2); box.y = snap(f.y + (f.h - bufH * css) / 2); box.w = bufW * css; box.h = bufH * css;
    canvas.style.left = `${box.x}px`; canvas.style.top = `${box.y}px`;
  }
  layout(); addEventListener('resize', () => { noisy = true; layout(); if (started) wake(); });
  setStage(createStage({ canvas, width: bufW, height: bufH, texel: 1 / 24 }));
  const cycle = createDayCycle(stage), ground2 = stage.back.clone().setY(0).normalize();
  setHandles(cycle, ground2);

  // --- the world being shown --------------------------------------------------------------------------------------------
  const remembered = +store.get('emberwick-rate');
  const rate0 = () => (query.has('rate') ? +query.get('rate') : SPEEDS.includes(remembered) ? remembered : 1);
  Object.assign(state, { rate: rate0(), was: 1, sel: 0, follow: false, tool: null, pan: null, pinch: null, snaps: [], lastDay: 0, skip: null, away: true });
  // What the hub asks of a shell, in this page's own small one: the pickers in their order, and what a tap finds among
  // them (page/shell.js pickAt, word for word: every candidate within its touch radius, the lowest order first, ties to
  // the nearer; up to three others are Also). What stands still is asked of the teller's lines, bound to the world shown.
  const PICKERS = [], TOUCH = 22;
  const answer = (req) => (req.q === 'pick' ? lines.pick(req.kind, req.x, req.z, req.s) : req.q === 'tell' ? lines.tell(req.x, req.z) : req.q === 'belt' ? lines.belt() : null);
  const teller = { answer };
  setShell({
    bind() {},
    picker(order, kind, fn) { let i = PICKERS.length; while (i > 0 && PICKERS[i - 1].order > order) i--; PICKERS.splice(i, 0, { order, kind, fn }); },
    pickAt(px, py, s = 1) {
      const cand = [];
      for (const p of PICKERS) { const got = p.fn(px, py, s); if (!got) continue; for (const c of got) { const d = c.d * s; if (d <= (c.r ?? TOUCH)) cand.push({ ref: c.ref, d, order: p.order, kind: p.kind }); } }
      if (!cand.length) return null;
      cand.sort((a, b) => a.order - b.order || a.d - b.d || (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0));
      const seen = new Set(), all = [], also = [];
      for (const c of cand) { if (seen.has(c.ref)) continue; seen.add(c.ref); all.push(c.ref); if (all.length > 1 && c.order < 85 && also.length < 3) also.push(c.ref); }
      return { ref: cand[0].ref, order: cand[0].order, kind: cand[0].kind, d: cand[0].d, also, all };
    },
  }, answer);
  hub.onWorld((w) => tellOf(w));
  for (const m of PICTURE) m.installPage?.();
  for (const [order, kind] of STILL) picker(order, kind, (x, z, s) => lines.pick(kind, x, z, s));

  // Another world on the picture: the valley's own at the start, the shared valley sent again, a moment played again.
  function bind(next, snowLay = false) {
    clearStatics(); clearFolk(); clearBeasts(); clearStrokes(); news.clearNews(); beyond.forget(); clouds.forgetClouds();
    setWorld(next); news.catchUp(); makeGround();
    sim.dirty.clear(); sim.flash.length = 0; paintAll(); bindWeather(snowLay);
    const cal = sim.calendar(); state.lastDay = cal.day; state.lastYear = cal.year; state.skip = null; setResync(true); setCold(S.weather.base < 4);
    if (state.sel && !sim.person(state.sel)) state.sel = 0;
    noisy = true; tell('world', sim);
  }

  // --- time ---------------------------------------------------------------------------------------------------------
  // One second of the valley is one second of yours, times the speed chosen (My valley); the shared valley keeps the
  // server's moment. Time let pass is lived as fast as this machine goes, a slice a frame, and can be stopped.
  let unkept = false, started = false, switching = false, replay = null;                              // replay: another world is shown for a while (see show)
  function setRate(rate) { if (shared || replay) return false; tally(); state.rate = rate; if (rate) state.was = rate; unkept = true; store.set('emberwick-rate', String(rate || state.was)); noisy = true; wake(); tell('second'); return true; }
  const paceOf = (ms) => (ms <= 2 * MS ? 2 : ms <= 30 * MS ? 4 : ms <= 8 * DAYMS ? 6 : 0);
  function pass(hours, o = {}) {
    if ((shared || replay) && hours > 0) return false;
    const was = state.skip;
    if (was) ahead.stop();
    state.skip = hours > 0 ? { from: S.ms, until: S.ms + Math.round(hours * MS), began: last, secs: paceOf(hours * MS), event: lastEv(), ...o } : null;
    if (was) ended(was, true); else if (state.skip) tell('skip', { on: true, k: state.skip });
    noisy = true; wake(); return true;
  }
  function ended(k, stopped = false) {
    setResync(true); unkept = true; tell('skip', { on: false, k, stopped });
    if (k.away) { owed = 0; tell('away', { ms: S.ms - k.from + (k.before || 0), from: k.event }); }
  }
  const live = (ms) => { sim.stepMs(ms); watchSky(); };
  function stepBy(ms) { while (ms > 0) { const n = Math.min(ms, 60000); live(n); ms -= n; } }
  // points to come back to are kept as time goes by (moments.js): asked after each stride whether one is due
  let pointDue = null;
  const point = (before, k = null) => { if (pointDue && !replay && pointDue(before, S.ms, k)) tell('point', { skip: k }); };
  function leap(budget, watched = false) {
    const k = state.skip, t0 = performance.now(); let goal = k.until; sim.listen(false);
    if (watched && k.secs) goal = Math.min(goal, k.from + Math.round((k.until - k.from) * clamp((t0 - k.began) / (k.secs * 1000))));
    while (S.ms < goal && performance.now() - t0 < budget) {
      const b = S.ms; live(Math.min(goal - S.ms, 60000)); point(b, k);
    }
    if (watched) k.behind = S.ms < goal;
    if (S.ms >= k.until) { state.skip = null; ended(k); }
  }
  // The same time lived off this thread (ahead.js): the worker is handed the world as it stands and hands it back now
  // and then; each moment handed back is shown (the world swapped for it, the people given one fresh picture, what
  // stands still looked at again, the ground brought up to date a little a frame), and the last one ends the skip.
  // False: the page lives it itself (leap), from the moment it shows.
  const ahead = createAhead({
    off: query.get('ahead') === '0',
    send: () => ({ S: sim.S, lastDay: state.lastDay, lastYear: state.lastYear, snow: snowFell }),
    moment(m, j) {
      const k = j.k; if (state.skip !== k) return;
      const before = S.ms, next = createSim({ state: m.S });
      for (const i of sim.dirty) next.dirty.add(i);
      for (const i of m.dirty) next.dirty.add(i);
      setWorld(next); news.catchUp(); setSnow(m.snow); setResync(true); softly(); setCold(S.weather.base < 4);
      if (state.sel && !sim.person(state.sel)) { state.sel = 0; state.follow = false; }
      noisy = true; point(before, k);
      if (m.done) { const cal = sim.calendar(); state.lastDay = cal.day; state.lastYear = cal.year; state.skip = null; ended(k); tell('world', sim); }
      wake();
    },
    failed() { noisy = true; wake(); },
  });
  function away1(k) {
    const j = ahead.job; if (j) return j.k === k;
    return !!ahead.run(k.until, { k, secs: k.away || covered ? 0 : k.secs || 0 });
  }
  // how far a skip has got, on the world's clock (the worker says between two moments)
  const skipAt = () => { const k = state.skip, j = ahead.job; return k && j && j.k === k && j.ran != null ? Math.max(S.ms, j.ran) : S.ms; };

  // --- kept, and going on unwatched (saga.js, keep.js): My valley only ---------------------------------------------------
  // (made when My valley is first opened in this visit: the shared valley is kept by its server)
  const keeps = !(query.has('seed') || query.get('keep') === '0'); let keeper = null;
  let owed = 0, seenAt = Date.now(), keptAt = 0, keptMs = -1, hidLived = 0, paid = 0, paidEv = 0;
  const lastEv = () => (S && S.events.length ? S.events[S.events.length - 1].id : 0);
  const away = () => state.away && !shared && !replay && !switching;
  function tally(least = 1000) {
    const now = Date.now(), gone = now - seenAt; seenAt = now;
    if (!(gone > least && away() && state.rate > 0) || (state.skip && !state.skip.away)) return false;
    owed = Math.min(owed + gone * state.rate, MOST); return true;
  }
  let strideMs = 0, turnMs = 0;
  function repay(budget, any = false) {
    const t0 = performance.now(); sim.listen(false);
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
  const hourNow = () => { const c = sim.calendar(); return c.day * 24 + c.hour; };
  let lineage = null;
  // (the note is saga.js's own, so that either page opens what the other put away)
  function keep() {
    if (!keeper || !started || replay || shared) return Promise.resolve(false);
    const debt = owed + (state.skip?.away ? state.skip.until - S.ms : 0);
    unkept = false; keptAt = Date.now(); keptMs = S.ms;
    return keeper.write({ v: 1, b: BUILD, t: hourNow(), of: lineage, at: seenAt - (state.rate > 0 ? debt / state.rate : 0), rate: state.rate, was: state.was, away: state.away, held: null, snowLay: snowFell, view: { x: stage.focus.x, z: stage.focus.z, zoom: Math.round(own ?? zoom), sel: state.sel, follow: state.follow } }, S, () => sim.save());
  }
  setInterval(() => {
    if (!keeper || shared || switching || !started || replay) return;
    if (document.hidden) { tally(0); if (state.skip) { if (away1(state.skip)) ahead.want(); else leap(250); } else { const m0 = S.ms; repay(250, true); hidLived += S.ms - m0; } }
    const since = Date.now() - keptAt;
    if ((unkept || (since >= 30000 && S.ms - keptMs >= MS / 6) || (since >= 300000 && S.ms !== keptMs)) && !state.pan && !state.pinch) keep();
  }, 1000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); });
  addEventListener('pagehide', () => { keep(); });

  // --- the frame (saga.js frame) ------------------------------------------------------------------------------------------
  let starting = true, startEnd = -Infinity, shownAt = -Infinity, blind = false, last = performance.now(), saidAt = 0, grab = null;
  function frame(now) {
    if (!sim) return;                                                               // (no valley is open yet: the first is still being found)
    frameT0 = performance.now(); const mine = Math.max(0, lastWork - repayMs - bakeMs); repayMs = 0; stepped = false; blind = false;
    const whole = K.bakeShare === Infinity;
    const real = Math.max(0, Math.min(1000, now - last)), dt = Math.min(0.1, real / 1000); last = now; advance(dt);
    if (settling) { const d = settling.to - zoom; zoomTo(Math.abs(d) < 0.03 ? settling.to : zoom + d * Math.min(1, dt * 16), settling.x, settling.y); if (zoom === settling.to) settling = null; }
    let lived = real;
    if (away()) {
      if (tally()) { lived = 0; backAt = performance.now(); }
      if (owed > 0 && !state.skip) {
        if (owed <= (ahead.usable ? MS / 2 : 3 * MS)) {
          if (!paid) paidEv = lastEv();
          if (owed < 10000) { paid += owed; live(owed); owed = 0; } else { const o = owed; blind = Math.floor((S.ms + Math.min(owed, 60000)) / MS) !== Math.floor(S.ms / MS); repayMs = repay(Math.max(4, Math.min(look.state.goal, 70 - mine))); backAt = performance.now(); paid += o - owed; noisy = true; }
        } else { const n = owed; owed = 0; state.skip = { from: S.ms, until: S.ms + n, away: true, before: paid, event: paid ? paidEv : lastEv() }; paid = 0; tell('skip', { on: true, k: state.skip }); }
      }
      if (owed <= 0 && paid && !state.skip) { if (paid >= MS / 2) tell('away', { ms: paid, from: paidEv }); paid = 0; unkept = true; }
    }
    if (switching) { /* (the valleys are changing places: neither is lived on) */ }
    else if (state.skip && away1(state.skip)) ahead.want();                              // (lived in the worker: the page draws the moment it was last handed)
    else if (state.skip) leap(Math.min(250, Math.max(22, 0.6 * lastWork)), !covered);
    else if (shared && !replay) { const b = S.ms; sharedFollow(); point(b); }
    else if (replay && replay.still) { /* (an age before, shown as it was kept: nothing in it is lived on) */ }
    else if (replay) {
      // (a power pressed in the moment being played is pressed again at its own instant)
      // (build 50: lived on at the page's pace to a few seconds before the line (slowAt), then one second to the second)
      const fast = replay.slowAt != null && S.ms < replay.slowAt;
      replay.cur = fast ? replay.fast : replay.speed || 1;
      const end = fast ? Math.min(replay.slowAt, S.ms + Math.round(lived * replay.fast)) : S.ms + Math.round(lived * (replay.speed || 1));
      for (const g of replay.presses) if (!g.done && g.ms <= end) { stepBy(Math.max(0, g.ms - S.ms)); sign(g.kind, g.x, g.z); sim.god(g.kind, g.x, g.z, g.w || 0); g.done = true; }
      stepBy(Math.max(0, end - S.ms));
    }
    else if (state.rate > 0) { const b = S.ms; stepBy(Math.round(lived * state.rate)); point(b); }
    const rate = state.skip ? 1e6 : replay ? (replay.still ? 0 : replay.cur || 1) : state.rate, tempo = rate <= 0 ? 0 : rate <= 1 ? 1 : Math.min(2.5, 1 + Math.log2(rate) * 0.3), adv = dt * tempo, fast = rate > 100;
    if (!covered) {
      const cal = sim.calendar(), sun = sim.sun(), W = S.weather;
      const v = hub.view; v.now = now; v.dt = dt; v.adv = adv; v.tempo = tempo; v.rate = rate; v.fast = fast; v.whole = whole; v.cal = cal; v.sun = sun; v.W = W;
      v.frameT0 = frameT0; v.postMs = postMs; v.idleMs = idleMs; v.backAt = backAt; v.starting = starting; v.startEnd = startEnd; v.owed = owed; v.repayMs = repayMs; v.stepped = false;
      hub.runFrame(v);
      stepped = v.stepped; bakeMs = v.bakeMs; bakeEnd = v.bakeEnd;
      if (!blind && !(starting && !whole && now - shownAt < 2000 && performance.now() - lastInput > 1000 && !state.pan && !state.pinch && !settling)) {
        stage.render(time); wiped = false; shownAt = now; if (hears.drawn && hears.drawn.length) tell('drawn', now);
        if (grab) { const g = grab; grab = null; g(); }                           // (a still asked for: taken in the task that drew it)
      }
    } else { sim.listen(false); bakeMs = 0; bakeEnd = 0; }
    // the page's words: once a second of frames (never a frame's own work)
    if (now - saidAt >= 1000) { saidAt = now; tell('second'); }
  }
  // --- the frame clock (saga.js tick) ---------------------------------------------------------------------------------------
  let quietSince = 0, rafDue = false, nap = 0, skipHeld = false;
  function tick(now) {
    const since = now - drawnAt, quiet = (K.rung > 0 || covered) && state.rate === 0 && !state.skip && !settling && !state.fly && !state.pan && !state.pinch && !falling.length && !queue.length && !wanted.length && !baking && !sheetJobs.length && !resync && !noisy && !owed && !replay && !shared;
    if (!quiet) quietSince = 0; else if (!quietSince) quietSince = now;
    const stillFor = quiet ? now - Math.max(lastInput, quietSince) : 0, still = stillFor > 3000;
    if (stillFor > 6000) return false;
    let every = K.cap ? 1000 / K.cap : 0, held = false;
    if (still) { every = Math.max(every, 100); held = true; }
    if (covered && (!state.skip || ahead.busy)) every = Math.max(every, 250);                        // (nothing is drawn: the world is lived four times a second)
    if (state.skip?.behind && !ahead.busy) { if (since < Math.max(250, 4 * lastWork)) { leap(200, true); return true; } held = true; }
    if (every && since < every - 2) return true;
    const b0 = stage.bakes || 0, t0 = performance.now(); idleMs = since < 1000 ? Math.max(0, since - lastWork) : 0;
    frame(now);
    lastWork = performance.now() - t0; drawnAt = now; postMs = Math.max(0, lastWork - bakeEnd);
    if (covered) { noisy = false; return true; }
    const baked = (stage.bakes || 0) !== b0 || stepped;
    if (K.trim && !baking && !sheetJobs.length && !queue.length && !wanted.length) freeScratch(stage.renderer);
    if (K.trim && frames % 120 === 0) trimSheets(now);
    if (!firstAt) firstAt = now;
    if (starting && ((!queue.length && !wanted.length && !baking && !sheetJobs.length && !resync && !owed) || now - firstAt > 30000)) { starting = false; startEnd = performance.now(); }
    if (!!state.skip !== skipHeld) { skipHeld = !!state.skip; look.freeze(skipHeld); }
    const net = since - bakeMs, unclear = baked && net < 2.5 * look.state.goal;
    look.frame(lastWork - (baked ? bakeMs : 0), baked ? net : since, held || noisy || unclear || starting || !!state.skip || now - firstAt < calm, now); noisy = false;
    return true;
  }
  const loop = (now) => { rafDue = false; if (tick(now) === false) { if (!nap) nap = setTimeout(() => { nap = 0; wake(); }, 250); } else wake(); };
  function wake() { if (!rafDue) { rafDue = true; requestAnimationFrame(loop); } }
  for (const type of ['pointerdown', 'pointermove', 'wheel', 'keydown']) addEventListener(type, () => { lastInput = performance.now(); wake(); }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { noisy = true; backAt = performance.now(); if (!document.hidden && hidLived > 0) { paid += hidLived; hidLived = 0; } wake(); });

  // --- input (saga.js): one finger drags the land, two pinch it nearer or further, a tap finds what is there --------------
  function focusOn(x, z) { state.follow = false; state.fly = null; stage.focus.set(wx(x), 0.8, wx(z)); noisy = true; wake(); }
  function flyTo(x, z, slow = false) { camera.followStory(false); state.follow = false; state.fly = { x: wx(x), z: wx(z), slow }; wake(); }
  function watch(id) { camera.followStory(false); const p = id && S.people.find((q) => q.id === id); state.sel = p ? id : 0; state.follow = !!p; state.fly = null; wake(); return !!p; }
  const fingers = new Map(), clampK = (z) => Math.max(kMin(), Math.min(kMax, z));
  const between = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(30, Math.hypot(a.x - b.x, a.y - b.y)) }; };
  const grip = () => { const m = between(); state.pinch = { d: m.d, zoom, x: m.x, y: m.y }; settling = null; };
  function zoomTo(z, x, y) {
    z = clampK(z); if (z === zoom) return;
    if (!steering) own = null;
    const f = freeRect(), px = x ?? f.x + f.w / 2, py = y ?? f.y + f.h / 2, from = stage.groundAt(px, py); zoom = z; layout();
    if (state.follow && state.sel) return;
    const to = stage.groundAt(px, py); stage.focus.x += from.x - to.x; stage.focus.z += from.z - to.z;
  }
  function zoomBy(step, x, y) { settling = null; zoomTo(Math.round(zoom) + step, x, y); wake(); }
  const letGo = () => { if (camera.story.on) { camera.followStory(false); tell('story', false); } };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.isPrimary) { fingers.clear(); state.pinch = null; }
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { canvas.setPointerCapture(e.pointerId); } catch { /* a pointer already gone */ }
    state.fly = null;
    if (fingers.size === 1) state.pan = { x: e.clientX, y: e.clientY, fx: stage.focus.x, fz: stage.focus.z, moved: false, slack: e.pointerType === 'touch' ? 10 : 4 };
    else { grip(); if (state.pan) state.pan.moved = true; }
  });
  canvas.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId); if (f) { f.x = e.clientX; f.y = e.clientY; }
    const pinch = state.pinch;
    if (pinch) {
      const m = between();
      if (!(state.follow && state.sel)) { const from = stage.groundAt(pinch.x, pinch.y), to = stage.groundAt(m.x, m.y); stage.focus.x += from.x - to.x; stage.focus.z += from.z - to.z; }
      pinch.x = m.x; pinch.y = m.y; zoomTo(pinch.zoom * m.d / pinch.d, m.x, m.y);
      return;
    }
    const pan = state.pan; if (!pan) return;
    if (!pan.moved && Math.hypot(e.clientX - pan.x, e.clientY - pan.y) > pan.slack) { pan.moved = true; state.follow = false; letGo(); canvas.style.cursor = 'grabbing'; tell('moved'); }
    if (pan.moved) { const from = stage.groundAt(pan.x, pan.y), to = stage.groundAt(e.clientX, e.clientY); stage.focus.x = pan.fx + from.x - to.x; stage.focus.z = pan.fz + from.z - to.z; }
  });
  let pinchedAt = null;
  function lift(e) {
    fingers.delete(e.pointerId); const p = state.pinch;
    if (p && fingers.size >= 2) { grip(); return true; }
    if (p) { const rest = [...fingers.values()][0]; state.pinch = null; pinchedAt = { x: p.x, y: p.y }; state.pan = rest ? { x: rest.x, y: rest.y, fx: stage.focus.x, fz: stage.focus.z, moved: true, slack: 0 } : null; }
    if (!fingers.size && zoom !== Math.round(zoom)) settling = { to: clampK(Math.round(zoom)), ...pinchedAt };
    return !!p;
  }
  // What a tap finds (the pickers, hub.pick: a person first, then what stands there, the village's green last), or what
  // the teller says of the spot (an animal, a lamp, a tree, the path), or the place's name.
  function tapAt(x, z, scale = 1) {
    const hit = hub.pick(x, z, scale);
    if (hit) return { ref: hit.ref, also: hit.also, kind: hit.kind, x, z };
    const line = hub.tell(x, z); if (line) return { told: line, x, z };
    const pl = sim.placeAt(x, z, 2); return { told: pl ? pl.name : '', x, z };
  }
  canvas.addEventListener('pointerup', (e) => {
    if (lift(e)) return;
    const pan = state.pan; state.pan = null; canvas.style.cursor = ''; if (!pan || pan.moved) return;
    const p0 = stage.groundAt(e.clientX, e.clientY), x = sx(p0.x), z = sx(p0.z);
    const p1 = stage.groundAt(e.clientX + 16, e.clientY), scale = 16 / Math.max(1e-6, Math.hypot(p1.x - p0.x, p1.z - p0.z));
    letGo(); tell('tap', tapAt(x, z, scale));
  });
  canvas.addEventListener('pointercancel', (e) => { if (!lift(e)) state.pan = null; });
  canvas.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  let wheel = 0, wheelRest = 0;
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (e.ctrlKey) { const x = e.clientX, y = e.clientY; settling = null; zoomTo(zoom * Math.exp(-Math.max(-30, Math.min(30, e.deltaY)) * 0.012), x, y); clearTimeout(wheelRest); wheelRest = setTimeout(() => { settling = { to: clampK(Math.round(zoom)), x, y }; }, 160); return; }
    wheel += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY; while (Math.abs(wheel) >= 60) { const dir = Math.sign(wheel); wheel -= dir * 60; zoomBy(-dir, e.clientX, e.clientY); }
  }, { passive: false });
  let trackpad = false, gestured = 0;
  canvas.addEventListener('gesturestart', (e) => { e.preventDefault(); trackpad = fingers.size < 2; gestured = zoom; if (trackpad) settling = null; });
  canvas.addEventListener('gesturechange', (e) => { e.preventDefault(); if (trackpad && e.scale > 0) zoomTo(gestured * e.scale, e.clientX, e.clientY); });
  canvas.addEventListener('gestureend', (e) => { e.preventDefault(); if (trackpad) settling = { to: clampK(Math.round(zoom)), x: e.clientX, y: e.clientY }; trackpad = false; });

  // --- the shared valley (page/shared.js: the link and its protocol; the words over the picture are this page's) ---------
  let link = null, sharedMod = null, leaveShared = null, leaving = false, linkNo = 0; const LEFT = new Error('left');
  const dropLink = () => { linkNo++; try { link?.close(); } catch { /* closed */ } link = null; };
  const leave = () => { leaving = true; leaveShared?.(); };
  const sharedNow = { st: 'finding', line: 'Finding the shared valley…', watchers: null, valley: null, clock: null, glass: null, turning: null, turns: [], ages: [], now: 0, at: 0 };
  // (build 55) the real clock and the glass, as the server last told them (a head, a tick, sand, the Turning): `now` is the
  // server's clock then and `at` this page's, so the glass can be drawn running down between ticks
  function clockFrom(m) {
    if (m.clock !== 'et') { if (m.t === 'hi' || m.t === 'snap') Object.assign(sharedNow, { clock: null, glass: null, turning: null, turns: [] }); if (Array.isArray(m.ages)) sharedNow.ages = m.ages.filter(Number.isInteger); return; }
    sharedNow.clock = 'et'; if (Number.isFinite(m.now)) { sharedNow.now = m.now; sharedNow.at = Date.now(); }
    if (m.glass && typeof m.glass === 'object') sharedNow.glass = m.glass;
    if ('turning' in m) sharedNow.turning = m.turning || null;
    if (Array.isArray(m.turns)) sharedNow.turns = m.turns;
    if (Array.isArray(m.ages)) sharedNow.ages = m.ages.filter(Number.isInteger);
    tell('glass', sharedNow);
  }
  let turnedNow = null;                                          // (a Turning told done, until its valley a year on is here)
  function sharedSeen() {
    const hd = link?.head; if (!hd || replay) return;
    store.set('emberwick-valley-seen', JSON.stringify({ v: hd.valley, ms: sim.ms(), ev: lastEv() }));
  }
  async function sharedStart() {
    leaving = false;
    sharedMod = await import(`../saga/page/shared.js${new URL(import.meta.url).search}`);
    // (the sim's own hash of a world's text, handed to shared.js, which opens no world sent without it: build 45)
    const { hashText } = await import(`../saga/stats.js${new URL(import.meta.url).search}`);
    if (leaving) throw LEFT;
    const no = ++linkNo; let first = null; const ready = new Promise((r, not) => { first = r; leaveShared = () => { leaveShared = null; first = null; dropLink(); not(LEFT); }; });
    Object.assign(sharedNow, { st: 'finding', line: 'Finding the shared valley…', watchers: null, valley: null });
    tell('shared', sharedNow);
    link = sharedMod.connect(sharedMod.serverUrl(query), {
      hash: hashText,
      world: (text, head) => {
        if (no !== linkNo) return;
        let w; try { w = createSim({ state: text }); } catch (e) { console.warn('The shared valley sent could not be opened.', e); sharedNow.st = 'bad'; sharedNow.line = 'The shared valley sent could not be opened. This page asks again soon.'; return tell('shared', sharedNow); }
        sharedNow.st = 'live'; sharedNow.line = ''; sharedNow.valley = head.valley; clockFrom(head);
        if (first) { const f = first; first = null; f([w, head]); } else sharedRebind(w, head);
        tell('shared', sharedNow);
      },
      state: (m) => { if (no !== linkNo) return; sharedNow.st = m.st || sharedNow.st; sharedNow.line = sharedMod.stateLine(m) || ''; clockFrom(m); tell('shared', sharedNow); },
      // (build 55) sand added to the glass by somebody; the Turning begun; the Turning done (its valley follows as 'hi')
      sand: (m) => { if (no !== linkNo) return; clockFrom({ clock: 'et', glass: m.glass }); tell('sand', m); },
      turning: (m) => { if (no !== linkNo) return; sharedNow.st = 'turning'; clockFrom({ clock: 'et', turning: m }); tell('turning', { on: true, m }); },
      turned: (m) => { if (no !== linkNo) return; turnedNow = m; sharedNow.turns = [...sharedNow.turns, m].slice(-3); sharedNow.turning = null; tell('turning', { on: false, m }); },
      // (build 52) a press the server applied, now applied to this copy at its moment (shared.js follow): its sign is drawn
      god: (g, ev) => { if (no !== linkNo) return; sign(g.k, g.x, g.z); noisy = true; tell('god', { ...g, ev }); },
      tick: (m) => { if (no !== linkNo) return; clockFrom(m); if (Number.isFinite(m.w) && m.w !== sharedNow.watchers) { sharedNow.watchers = m.w; } if (m.st && m.st !== sharedNow.st && link.head && link.head.snap) { sharedNow.st = m.st; tell('shared', sharedNow); } },
    });
    const [w, head] = await ready; leaveShared = null;
    bind(w); sharedMod.follow(sim, link, live, 1e9);
    state.rate = state.was = head.pace || 12; state.away = false;
  }
  // the moment last seen here (the catch-up counts from it next time): the valley's number, its moment, its last line
  function sharedArrived() {
    let was = null; try { was = JSON.parse(store.get('emberwick-valley-seen')); } catch { was = null; }
    const hd = link && link.head;
    if (was && hd && was.v === hd.valley && sim.ms() - was.ms >= MS / 2) setTimeout(() => tell('away', { ms: sim.ms() - was.ms, from: was.ev }), 0);
  }
  setInterval(() => { if (shared && link && started && !switching) sharedSeen(); }, 5000); addEventListener('pagehide', () => { if (shared && link && started) sharedSeen(); });
  function sharedRebind(w, head) {
    if (replay) { replay.live = w; return; }                                       // (the valley is taken up when the moment has been played)
    const was = { ms: sim.ms(), ev: lastEv() }, v = { x: stage.focus.x, z: stage.focus.z, sel: state.sel, follow: state.follow };
    bind(w); sharedMod.follow(sim, link, live, 1e9);
    stage.focus.set(v.x, 0.8, v.z); if (v.sel && sim.person(v.sel)) { state.sel = v.sel; state.follow = v.follow; }
    state.rate = state.was = head.pace || 12;
    // (build 55) the valley a year on, after a Turning: its year told as the Turning's own recap, from the line it began at
    if (turnedNow && head.snap && head.snap.ms >= turnedNow.to) { const t = turnedNow; turnedNow = null; tell('turned', { ...t, from: t.next - 1, ms: t.to - t.from }); }
    else if (sim.ms() - was.ms >= MS / 2) tell('away', { ms: sim.ms() - was.ms, from: was.ev });
    sharedSeen();
  }
  function sharedFollow() {
    if (!link) return;
    const g = link.goal(); if (g == null) return;
    if (g - sim.ms() > 2 * MS) link.again('behind');
    sharedMod.follow(sim, link, live, 12);
  }

  // --- another world shown for a while (a moment played again: moments.js) ----------------------------------------------
  // show(world, o): the valley is put aside as it stands and `world` is on the picture, living at one second to the
  // second; back() brings the valley on again (My valley: as it was left; the shared valley: on to the server's moment).
  function show(world, o = {}) {
    if (!replay) { if (state.skip) pass(0); tally(); replay = { still: !!o.still, speed: o.speed || 1, slowAt: o.slowAt ?? null, fast: o.fast || 1, cur: 1, presses: o.presses || [], live: sim, rate: state.rate, view: { x: stage.focus.x, z: stage.focus.z, sel: state.sel, follow: state.follow }, snow: snowFell }; }
    state.sel = 0; state.follow = false; state.fly = null; bind(world, !!o.snowLay);
    if (o.at) stage.focus.set(wx(o.at.x), 0.8, wx(o.at.z));
    wake();
  }
  function back() {
    const r = replay; if (!r) return;
    replay = null; bind(r.live, r.snow); seenAt = Date.now();
    stage.focus.set(r.view.x, 0.8, r.view.z); if (r.view.sel && sim.person(r.view.sel)) { state.sel = r.view.sel; state.follow = r.view.follow; }
    if (shared && link) sharedMod.follow(sim, link, live, 50);
    wake();
  }
  // A still of the picture as it is drawn next: a small JPEG of the part the furniture leaves free (a Blob, or null).
  function still(maxW = 640) {
    return new Promise((done) => {
      if (covered) return done(null);
      const timer = setTimeout(() => { grab = null; done(null); }, 3000);
      grab = () => {
        clearTimeout(timer);
        try {
          const f = freeRect(), box = canvas.getBoundingClientRect(), k = canvas.width / box.width;
          const sxp = Math.max(0, (f.x - box.left) * k), syp = Math.max(0, (f.y - box.top) * k), sw = Math.min(canvas.width - sxp, f.w * k), sh0 = Math.min(canvas.height - syp, f.h * k);
          const sh = Math.min(sh0, sw * 0.62), sy2 = syp + (sh0 - sh) / 2, scale = Math.max(1, Math.floor(maxW / sw)) || 1;
          const c = document.createElement('canvas'); c.width = Math.round(sw * scale); c.height = Math.round(sh * scale);
          const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(canvas, sxp, sy2, sw, sh, 0, 0, c.width, c.height);
          c.toBlob((b) => done(b), 'image/jpeg', 0.82);
        } catch { done(null); }
      };
      noisy = true; wake();
    });
  }

  // Where a spot of the world is on the screen (CSS px in the window), from the camera the picture was last drawn with
  // and the canvas's own place as layout() set it: nothing is read from the page's layout.
  const probe = stage.focus.clone();
  function screenOf(x, y, z, out = [0, 0]) {
    probe.set(x, y, z).project(stage.camera);
    out[0] = box.x + (probe.x + 1) / 2 * box.w; out[1] = box.y + (1 - probe.y) / 2 * box.h; return out;
  }
  // everybody drawn in the last frame: fn(id, x, z), where their feet are, in world units
  function eachShown(fn) { for (const [id, e] of folk) { if (e.sprite.object.visible && !e.sprite.off) fn(id, e.sprite.position.x, e.sprite.position.z); } }

  // --- start (saga.js's, without what the furniture asked of it) --------------------------------------------------------
  const next = () => new Promise((r) => requestAnimationFrame(r));
  const home = () => { const v0 = S.villages.find((v) => v.pop) || S.villages[0]; stage.focus.set(wx(v0.x), 0.8, wx(v0.z) + 2); };
  // My valley, the first time it is wanted in this visit: as this browser kept it (the keeper's, saga.js's own note), or
  // a new one. Held aside and said so when it cannot be opened here (a newer page's, unread, no copy could be made).
  let heldWhy = '', kept = null, mine = null;
  async function findMine() {
    keeper = keeps ? createKeeper() : null;
    const found = keeper ? await keeper.read() : null;
    heldWhy = '';
    if (keeper && keeper.unread) { keeper.hold({ why: 'unread' }); heldWhy = 'unread'; }
    else if (found && found.b > BUILD) { keeper.hold({ why: 'newer', b: found.b }); heldWhy = 'newer'; }
    else if (found && !(found.b >= BUILD) && !keeper.same) { if (!await keeper.copy('update')) { keeper.hold({ why: 'nocopy' }); heldWhy = 'nocopy'; } }
    kept = found && (!keeper.held || keeper.held.why === 'nocopy') ? found : null;
    said(kept ? 'Finding your valley as you left it…' : 'Raising the land…'); await next();
    // (build 64: a valley kept before standings were kept takes them up once, as it is opened: standing.js)
    if (kept) try { const w = createSim({ state: kept.state }); if (!(kept.b >= 64)) w.takeUp(); bind(w, kept.snowLay); } catch (error) { console.warn('The valley that was kept could not be brought back. It has been put aside, not thrown away.', error); kept = null; heldWhy = 'unopened'; await keeper.aside(); }
    if (kept) keeper.carry();
    else bind(createSim({ seed: +(query.get('seed') ?? 7), gen: query.get('gen') === '2' || (!query.has('seed') && query.get('gen') !== '1') ? 2 : 1 }));      // (build 55: a new valley is of the second land; an address naming a seed keeps the first unless it asks ?gen=2)
    lineage = kept && keeper ? keeper.same || kept.of || null : null;
    home(); state.rate = rate0(); state.was = state.rate || 1; state.away = true; owed = 0; paid = 0;
    if (kept) {
      if (!query.has('rate')) { state.rate = SPEEDS.includes(kept.rate) ? kept.rate : 0; state.was = SPEEDS.includes(kept.was) ? kept.was : state.rate || 1; }
      const view = kept.view || {};
      if (Number.isFinite(view.x) && Number.isFinite(view.z)) stage.focus.set(view.x, 0.8, view.z);
      if (view.zoom > 0) { const z = Math.round(view.zoom); zoom = clampK(z); if (zoomUp && z < zoom) own = z; layout(true); }
      if (view.sel && sim.person(view.sel)) { state.sel = view.sel; state.follow = !!view.follow; }
      if (kept.away === false) state.away = false;
    }
    seenAt = kept && kept.at > 0 ? Math.min(kept.at, Date.now()) : Date.now(); unkept = false; keptAt = 0; keptMs = -1;
  }
  // The other valley on the picture, in place (nothing is loaded again): My valley is put away as it stands and kept
  // aside in this page while the shared valley is shown, and comes back owing the time it was not watched; the shared
  // valley is let go of and found again. While the shared valley is still being found, going back to mine lets it go.
  async function switchTo(to) {
    const want = to !== 'mine';
    if (switching) { if (!want) leave(); return false; }
    if (want === shared) return false;
    switching = true;
    try {
      if (replay) back();
      if (state.skip) pass(0);
      camera.followStory(false); state.sel = 0; state.follow = false; state.fly = null;
      if (!shared) {
        tally();
        mine = { sim, snow: snowFell, rate: state.rate, was: state.was, away: state.away, at: seenAt - (state.rate > 0 ? owed / state.rate : 0), x: stage.focus.x, z: stage.focus.z, lineage };
        await keep(); owed = 0; paid = 0;
        shared = true; state.away = false;
        try { await sharedStart(); home(); sharedArrived(); }
        catch (e) { if (e !== LEFT) throw e; shared = false; restoreMine(); }
      } else {
        sharedSeen(); dropLink(); shared = false;
        if (mine) restoreMine(); else await findMine();
      }
    } finally { switching = false; }
    seenAtFrame(); noisy = true; wake(); tell('valley', shared);
    return true;
  }
  function restoreMine() {
    const m = mine; mine = null; if (sim !== m.sim) bind(m.sim, m.snow);
    state.rate = m.rate; state.was = m.was; state.away = m.away; lineage = m.lineage; seenAt = m.at; stage.focus.set(m.x, 0.8, m.z);
  }
  const seenAtFrame = () => { last = performance.now(); };
  early?.({ toMine: leave });
  said(shared ? 'Finding the shared valley…' : 'Finding your valley…'); await next();
  if (shared) try { await sharedStart(); home(); } catch (e) { if (e !== LEFT) throw e; shared = false; }
  if (!shared) await findMine();
  const lighter = K.bakeShare !== Infinity, gl = stage.renderer.getContext();
  if (!lighter) { said('Carving the trees…'); await next(); for (const kind of ['pine', 'oak']) for (let sz = 0; sz < 3; sz++) for (let v = 0; v < 2; v++) sheet(`tree${kind}${sz}${v}`, () => P.makeTree(kind, sz, v + 1)); }
  said('Waking the people…'); await next();
  if (lighter) {
    const near = (p) => { const at = sim.pos(p); return Math.hypot(wx(at[0]) - stage.focus.x, wx(at[1]) - stage.focus.z); }, reach = Math.hypot(stage.width, stage.height / stage.back.y) * stage.texel / 2 + 4;
    const walkers = [...news.people.values()].filter((p) => p.age >= WALKS && !p.in).map((p) => [p, near(p)]).filter(([, d]) => d <= reach).sort((a, b) => a[1] - b[1]);
    const hw = stage.width * stage.texel / 2, hh = stage.height * stage.texel / 2 / stage.back.y;
    const seen = (p) => { const at = sim.pos(p), dx = wx(at[0]) - stage.focus.x, dz = wx(at[1]) - stage.focus.z; return Math.abs(dx * stage.right.x + dz * stage.right.z) < hw + 3 && Math.abs(dx * ground2.x + dz * ground2.z) < hh + 6; };
    for (const [p] of walkers) { queue.push(p.id); if (!seen(p)) early1.add(p.id); }
  } else for (const p of [...news.people.values()]) if (p.age >= WALKS && !p.in) { bakePerson(p); if (folk.size % 3 === 0) await next(); }

  // the picture step: applied now and whenever it changes
  function applyLook() {
    setKnobs(look.knobs());
    stage.setTier({ sunSize: K.sunSize, cubeSize: K.cubeSize, taps: K.taps, cubesPerFrame: K.cubesPerFrame, shadowLamps: K.shadowLamps, sway: K.casterSway, sunHold: K.sunHold, sunBits: K.sunBits }); stage.lean = K.lean;
    const was = zoomUp; zoomUp = K.zoomUp; steering = true;
    try {
      if (zoom < kMin()) { if (own === null) own = Math.round(zoom); settling = null; zoomTo(kMin()); }
      else if (own !== null && zoomUp < was) { const to = Math.max(kMin(), own); if (to < zoom) { settling = null; zoomTo(to); } if (to === own) own = null; }
    } finally { steering = false; }
  }
  applyLook(); look.on('change', () => { noisy = true; applyLook(); wake(); tell('look', look.state); });
  layout();
  started = true;
  if (shared) sharedArrived();
  if (lighter) {
    const hw = stage.width * stage.texel / 2, hh = stage.height * stage.texel / 2 / stage.back.y;
    const view = (x, z, m) => { const dx = wx(x) - stage.focus.x, dz = wx(z) - stage.focus.z; return Math.abs(dx * stage.right.x + dz * stage.right.z) < hw + m + 3 && Math.abs(dx * ground2.x + dz * ground2.z) < hh + m + 6; };
    syncStatics(view, 0.5 * look.state.goal);
    const drawn = stage.rehearse(time); calm = 1000;
    const f = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null, t = performance.now(); let busy = 0; gl.flush();
    for (let done = !f; ;) {
      done ||= gl.getSyncParameter(f, gl.SYNC_STATUS) === gl.SIGNALED;
      const more = resync && busy < (done ? (kept ? 1000 : 0) : 4000);
      if ((done && !more) || performance.now() - t > 4000) break;
      const t1 = performance.now();
      if (more) { setResync(false); syncStatics(view, 25); }
      busy += performance.now() - t1;
      await new Promise((r) => setTimeout(r, more ? 0 : 20));
    }
    if (f) gl.deleteSync(f);
    drawn.dispose();
  }
  if (lighter) last = performance.now();
  wake();

  return {
    on, look, state, canvas, stage, teller, SPEEDS, MS, DAYMS, switchTo, skipAt, screenOf, eachShown,
    get shared() { return shared; }, get keeper() { return keeper; }, get switching() { return switching; }, get catching() { return ahead.busy; }, get aheadReady() { return ahead.ready; },
    get sim() { return sim; }, get S() { return S; }, get replaying() { return !!replay; }, get heldWhy() { return heldWhy; }, get kept() { return !!kept; },
    get sharedNow() { return sharedNow; }, get link() { return link; }, get covered() { return covered; },
    get owed() { return owed; }, get zoom() { return zoom; }, get story() { return camera.story; },
    setRate, pass, bind, live, stepBy, keep, wake, layout: () => { layout(); noisy = true; wake(); }, zoomBy, focusOn, flyTo, watch, tapAt, fogAt: clouds.fogAt, cloudsShown: clouds.cloudsShown, show, back, still, lastEv,
    followStory(v) { camera.followStory(v); wake(); },
    // the picture covered (a reading page lies over it): nothing is drawn until it is uncovered
    cover(v) { v = !!v; if (v === covered) return; covered = v; if (!v) { news.catchUp(); setResync(true); noisy = true; layout(); } wake(); },
    // a power pressed (My valley): its sign where it was pointed, then the world's hand takes it (sim.god)
    press(kind, x, z, w = 0) { if (shared || replay || switching) return null; if (state.skip) pass(0); sign(kind, x, z); const ev = sim.god(kind, x, z, w); unkept = true; lineage = null; noisy = true; wake(); return ev; },
    // (build 55) a new age in My valley: the valley now is kept first (written, then put aside as a copy, 'new': it stays
    // in this browser and can be opened again to be looked at), then a new valley of the second land begins from a fresh
    // seed. Nothing is replaced unless it was put aside: -> { ok, seed } or { ok: false, why }
    async newAge(seed = 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % 999999)) {
      if (shared || replay || switching) return { ok: false, why: 'A new age begins in My valley only.' };
      if (!keeper || keeper.held) return { ok: false, why: 'This browser is not keeping My valley just now, so the valley you have could not be put aside first. Nothing was changed.' };
      if (state.skip) pass(0);
      await keep();
      if (!keeper.room) return { ok: false, why: 'Three valleys you put aside are kept already. Let one go (in the old page, under Kept valleys) before a new age begins. Nothing was changed.' };
      if (!await keeper.copy('new')) return { ok: false, why: 'The valley you have could not be put aside just now. Nothing was changed.' };
      const w = createSim({ seed, gen: 2 }); bind(w); home(); lineage = null; state.sel = 0; state.follow = false;
      unkept = true; await keep();
      return { ok: true, seed };
    },
    // the ages kept in this browser (the copies put aside when a new age began, or a new valley), newest first
    agesKept() { return keeper ? keeper.copies.filter((m) => m.why === 'new').slice().reverse() : []; },
    async peekAge(key) { const r = keeper ? await keeper.peek(key) : null; return r && r.state ? createSim({ state: r.state }) : null; },
    // time gone by unwatched, as on coming back to the page (the tests' door, and ?away=1)
    awayFor(ms) { seenAt -= ms / Math.max(1, state.rate); wake(); },
    setPointDue(fn) { pointDue = fn; },
    touched() { unkept = true; },
    // whether a spot (in tiles) is well inside the picture as it was last drawn
    inView(x, z) { return !covered && !!hub.view.inRect && hub.view.inRect(wx(x), wx(z), -3); },
  };
}
