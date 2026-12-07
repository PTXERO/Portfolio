// Emberwick Saga: how much of the picture this machine can draw in time. Where frames come too slowly, the picture is
// drawn more lightly, a visible step at a time, and where there is time to spare it climbs back up. Nothing is ever
// blurred: steps cap the frame rate, lighten the shadows, shorten the grass, or bring the view closer by a whole device
// pixel per texel. The watcher can always see which step it is on and choose another, or let it choose itself (Auto).
// Pure logic, with no page and no three.js in it, so that node can test it (test/look.cjs). The page feeds it each drawn
// frame's times and applies what knobs() says. A later control (UI-2's clock menu or UI-4's Comfort section) can host
// the same API: rungs, state, set(), on('change'), frame(), knobs().

// The steps, from the full picture down. Each keeps whatever the ones above it took away.
//   cap: frames a second (0, as many as the screen shows); helps: whether it saves the page's own time (cpu), the
//   graphics card's (gpu), or both, so that a step that cannot help is passed over.
export const RUNGS = [
  { id: 0, name: 'Full', what: 'Everything, at every frame the screen shows.', helps: 'none', cap: 0 },
  { id: 1, name: 'Steady', what: 'At most 30 frames a second, and while time is stopped and nothing touched, ten, then none; the card redrawn once a second; one new person drawn a frame.', helps: 'both', cap: 30 },
  { id: 2, name: 'Light shadows', what: 'Smaller shadow maps: lamp shadows a little softer and now and then a frame late, shadows from the four nearest lamps only, none by moonlight, and plants’ shadows still in the wind; colours kept a shade coarser, and less kept drawn ahead.', helps: 'both', cap: 30 },
  { id: 3, name: 'Short grass', what: 'Shorter, stiffer grass.', helps: 'gpu', cap: 30 },
  { id: 4, name: 'Closer', what: 'The view one step closer, with the same crisp pixels: zooming out stops a step sooner.', helps: 'both', cap: 30 },
  { id: 5, name: 'Closest', what: 'The view two steps closer.', helps: 'both', cap: 30 },
  { id: 6, name: 'Slow', what: 'At most 20 frames a second.', helps: 'both', cap: 20 },
];
export const TOP = RUNGS.length - 1;

// What a step asks of the page. Rung 0 is build 19 exactly.
export function knobsOf(rung) {
  const r = Math.max(0, Math.min(TOP, rung | 0));
  return {
    rung: r,
    cap: RUNGS[r].cap,                                 // frames a second; 0 = every frame the screen shows
    panelEvery: r >= 1 ? 1000 : 0,                     // ms between refreshes of the open card; 0 = every 12th frame (build 19)
    bakes: r >= 1 ? 1 : 2,                             // new people drawn in a frame (build 19: 1, or 2 when 6 are waiting)
    bakeShare: r >= 1 ? 0.6 : Infinity,                // no new drawing once a frame has used this share of its time
    // the shadow maps (stage.setTier): R3's phone tier from rung 2
    sunSize: r >= 2 ? 1024 : 2048, cubeSize: r >= 2 ? 128 : 256, taps: r >= 2 ? 4 : 8,
    cubesPerFrame: r >= 2 ? 2 : 6, shadowLamps: r >= 2 ? 4 : 6, moonShadows: r < 2, casterSway: r < 2,
    sunBits: r >= 2 ? 16 : 24,                         // depth kept in the sun's maps
    sunHold: r >= 2 ? 0.1 : 0,                         // degrees the sun moves before its shadows follow (a texel or less), so what stands still is drawn once
    people: r >= 2 ? 12 : 0,                           // most people's sheets kept (0 = the page's own number)
    acts: r >= 2 ? 6 : 0,                              // most action sheets kept (0 = the page's own number)
    lean: r >= 2,                                      // things' and people's flat colours kept in five bits a channel (bake.js stage.lean)
    trim: r >= 2,                                      // let go of the sheets' scratch when nothing is left to draw, of things' sheets long unused, and of actions beyond `acts`
    // (with the shadow maps above, these keep a lighter step's textures and targets under 95 MB)
    grassRows: r >= 3 ? 4 : 6, grassCols: r >= 3 ? 1 : 2,
    zoomUp: r >= 5 ? 2 : r >= 4 ? 1 : 0,               // whole steps added to how far out the view may go
  };
}

const pct = (a, p) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p / 100 * s.length))]; };

// coarse: a touch screen (a phone or tablet); memory, cores: navigator.deviceMemory and hardwareConcurrency, if known
// (taken, but no longer used: see first);
// stored: what was remembered last time (see save), or null; ask: the address's ?look= (a number 0-6, 'auto' or
// 'debug'), or null; save(obj): where to remember the choice (the page puts it in localStorage); build: the page's build;
// held(): whether the view is held closer than the watcher left it, so that a climb would move it back out.
export function createLook({ coarse = false, stored = null, ask = null, save = () => {}, build = 0, held = () => true } = {}) {
  const listeners = new Set();
  const base = coarse ? 1000 / 30 : 1000 / 60;                          // the frame time aimed at: 30 fps on a phone, 60 elsewhere
  const floor = coarse ? 1 : 0;                                         // Auto never climbs above this (phones keep their 30 fps cap)
  // A phone starts on Steady, which changes nothing in the picture, however small it is: Auto takes it further down
  // only if its frames show it must.
  const first = coarse ? 1 : 0;
  const valid = (r) => Number.isInteger(r) && r >= 0 && r <= TOP;
  let auto = true, rung = first, pinned = false, told = false, debug = false;
  if (stored && typeof stored === 'object') { if (valid(stored.rung)) rung = stored.rung; if (stored.auto === false) auto = false; told = !!stored.told; }
  if (ask != null && ask !== '') {
    if (ask === 'auto' || ask === 'debug') { auto = true; debug = ask === 'debug'; } else if (valid(+ask)) { auto = false; rung = +ask; pinned = true; }
  }
  if (auto && rung < floor) rung = floor;
  // the frames seen since the last change: [time, work, interval]
  // upWait: how long a step must have held before a climb is tried; triedUpAt: when the last climb was made (until it has
  // held six seconds); climbWork, failWork: the page's own work per frame (p75) when it last climbed, and when a climb last
  // failed (0: none since)
  let seen = [], changedAt = -Infinity, quietUntil = 0, upWait = 10000, triedUpAt = -Infinity, upAt = -Infinity, frozen = false, fpsIv = [], climbWork = 0, failWork = 0;
  // A climb that would take the view back out (from a step that holds it closer) and could not hold is not tried again on
  // the clock, so that the view is not moved out and back in over and over on a machine at the edge: no climb that would
  // take the view as far out as that one did (heldOut: its zoomUp; -1, none) until the page's own work has fallen to half
  // what it was then, or the step has held for five minutes (ten after a second such failure, twenty after a third, at
  // most half an hour), or Auto is chosen again; or the view is no longer held closer than the watcher's own (they zoomed in
  // by hand), so that a climb would not move it. (climbZoom: the zoomUp of the step the last climb left; climbOut: whether
  // that climb moved the view back out.)
  let heldOut = -1, outFails = 0, climbZoom = 0, climbOut = false;
  const outWait = () => Math.min(1800000, 300000 * 2 ** Math.max(0, outFails - 1));
  // failFrom: the step the failed climb was made from. Only there does work fallen to half say for sure that the machine
  // is freed (on a lighter step the work is lighter anyway), so only there does it lift the bar below.
  // A step that has to be left again within a minute of climbing to it did not hold either, even if it lasted past the
  // six seconds above: on a machine at the edge, climbs that each last a while and then fall back one after another would
  // otherwise change the shadows and grass every ten seconds. Such a step, and every one above it, is barred from climbs
  // for barWait (40 s the first time, doubling to ten minutes; a run of falls within half a minute counts once), and a
  // climb that holds a minute halves the wait again. (climbedAt[r]: when Auto last climbed to step r.)
  let bar = -1, barUntil = 0, barWait = 20000, barMarked = -Infinity, failFrom = -1, climbFrom = -1, holdFrom = -Infinity;
  const climbedAt = RUNGS.map(() => -Infinity);
  const goalOf = (r) => Math.max(base, RUNGS[r].cap ? 1000 / RUNGS[r].cap : 0);
  const state = { auto, rung, goal: goalOf(rung), bound: 'cpu', fps: 0, floor, pinned, debug, why: '' };
  const emit = (why) => { state.why = why; for (const fn of listeners) fn(state); };
  const remember = () => { if (!pinned) save({ auto, rung, told, b: build }); };
  function go(to, now, why) {
    to = Math.max(0, Math.min(TOP, to)); if (to === rung) return false;
    const down = to > rung;
    const quick = down && now - triedUpAt < 6000;
    if (quick) {                                                         // it went up and could not hold it: wait longer before the next try
      upWait = Math.min(160000, upWait * 2); failWork = climbWork; failFrom = climbFrom;
      if (climbOut) { heldOut = knobsOf(rung).zoomUp; outFails++; }
    }
    if (down && !quick && now - climbedAt[rung] < 60000) {               // held past six seconds, but left within a minute: barred for a while
      if (now - barMarked > 30000) barWait = Math.min(600000, barWait * 2);
      barMarked = now; bar = Math.max(bar, rung); barUntil = now + barWait; holdFrom = -Infinity;
    }
    if (!down) { climbZoom = knobsOf(rung).zoomUp; climbOut = knobsOf(to).zoomUp < climbZoom && held(); if (why === 'time to spare') { climbedAt[to] = now; holdFrom = now; climbFrom = rung; } }
    triedUpAt = down ? -Infinity : now;
    rung = to; changedAt = now; quietUntil = now + 1000; seen = [];
    Object.assign(state, { rung, goal: goalOf(rung) });
    remember(); emit(why); return true;
  }
  // The next step down (or up) from r that can help with what holds the frames back.
  const next = (r, dir, bound) => { let s = r + dir; while (s > 0 && s < TOP && RUNGS[s].helps !== 'both' && RUNGS[s].helps !== bound) s += dir; return s; };
  const look = {
    rungs: RUNGS, state, knobsOf, build,
    knobs: () => knobsOf(rung),
    on(event, fn) { if (event === 'change') listeners.add(fn); return () => listeners.delete(fn); },
    // Choose a step (the watcher's choice holds until they choose Auto again), or 'auto'.
    set(choice, now = 0) {
      pinned = false; state.pinned = false;
      if (choice === 'auto') { auto = true; state.auto = true; upWait = 10000; failWork = 0; heldOut = -1; outFails = 0; bar = -1; barWait = 20000; climbedAt.fill(-Infinity); seen = []; quietUntil = now + 1000; if (rung < floor) go(floor, now, 'auto'); else { remember(); emit('auto'); } return; }
      if (!valid(+choice)) return;
      auto = false; state.auto = false;
      if (!go(+choice, now, 'chosen')) { remember(); emit('chosen'); }
    },
    // Hold still (while a skip runs, or while frames are drawn by hand), and judge afresh after.
    freeze(on) { frozen = !!on; if (!on) seen = []; },
    // Say once, the first time the picture is lightened on this machine.
    tell() { if (told) return false; told = true; remember(); return true; },
    // One drawn frame: how long the page's own work took (ms), the time since the last drawn frame (ms), whether the
    // frame did something out of the ordinary (drew a sheet, built things, resized, ran a skip), and the clock (ms).
    frame(work, interval, noisy, now) {
      if (interval > 0 && interval < 5000) { fpsIv.push(interval); if (fpsIv.length > 30) fpsIv.shift(); state.fps = Math.round(1000 / pct(fpsIv, 50)); }
      if (!auto || frozen || noisy || now < quietUntil || !(interval > 0) || interval > 5000) return false;
      seen.push([now, work, interval]);
      while (seen.length > 12 && now - seen[0][0] > 10000) seen.shift();          // the last ten seconds, and never fewer than a dozen frames
      const last = seen.slice(-12), goal = goalOf(rung);
      // What holds the frames back, judged only while they are late (on time, a capped frame always waits): the graphics
      // card if the frames come well after the page has done its part, else the page's own work.
      const iv50 = pct(last.map((s) => s[2]), 50);
      if (iv50 > 1.1 * goal) state.bound = iv50 > 1.3 * pct(last.map((s) => s[1]), 50) ? 'gpu' : 'cpu';
      // Down: frames too slow over the last dozen (or over 4 s, if they come slower than that; or over a second and a half,
      // if even the quickest quarter of them takes four frames' time).
      if (rung < TOP && (last.length >= 12 || (last.length >= 4 && (now - last[0][0] >= 4000 || (now - last[0][0] >= 1500 && pct(last.map((s) => s[2]), 25) > 4 * goal))))) {
        const p75 = pct(last.map((s) => s[2]), 75);
        if (p75 > 1.25 * goal) { let to = next(rung, 1, state.bound); if (p75 > 2.5 * goal && to < TOP) to = next(to, 1, state.bound); return go(to, now, `frames every ${Math.round(p75)} ms against ${Math.round(goal)}`); }
      }
      // Up: ten steady seconds with time to spare, long enough since the last change (judged once a second). A climb that
      // has held six seconds was no failed try: the wait comes back down by half. And where the page's own work has fallen
      // to half what it was when a climb last failed (whatever slowed the machine has stopped), or to a quarter of the frame
      // aimed at with no failure since, the next step up is tried after five steady seconds, whatever the wait had grown to.
      if (triedUpAt > -Infinity && now - triedUpAt >= 6000) { upWait = Math.max(10000, upWait / 2); triedUpAt = -Infinity; outFails = 0; }
      if (now - changedAt > 300000) { upWait = 10000; failWork = 0; }               // five quiet minutes forgive a failed try
      if (heldOut >= 0 && now - changedAt > outWait()) heldOut = -1;                 // (and one that took the view out, in time)
      if (holdFrom > -Infinity && now - holdFrom >= 60000) { barWait = Math.max(20000, barWait / 2); holdFrom = -Infinity; }  // a climb that held a minute
      if (bar >= 0 && now >= barUntil) bar = -1;
      if (rung > floor && now - upAt >= 1000 && now - seen[0][0] >= 4500) {
        upAt = now; const to = Math.max(floor, next(rung, -1, state.bound)), w75 = pct(seen.map((s) => s[1]), 75);
        if (failWork && w75 <= 0.5 * failWork) { upWait = 10000; failWork = 0; heldOut = -1; if (rung === failFrom) bar = -1; }
        if (bar >= 0 && to <= bar) return false;
        if (heldOut >= 0 && knobsOf(to).zoomUp <= heldOut && knobsOf(to).zoomUp < knobsOf(rung).zoomUp && held()) return false;
        const roomy = !failWork && w75 <= 0.25 * goalOf(to);
        if ((roomy ? now - changedAt >= 5000 : now - changedAt >= upWait && now - seen[0][0] >= 9500) && seen.length >= 8 && pct(seen.map((s) => s[2]), 90) <= 1.05 * goal && w75 <= 0.6 * goalOf(to)) { climbWork = w75; return go(to, now, 'time to spare'); }
      }
      return false;
    },
  };
  return look;
}
