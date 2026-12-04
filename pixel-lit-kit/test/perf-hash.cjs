// The simulation is the same however its time is stepped. Seed 3 over days 0-5, run five ways side by side: in 24 h
// strides; in frame-sized strides of 16-900 ms the whole way (as the page steps it at rate 1); in hour strides with a
// save and load in the middle of an afternoon; forked at night from the frame-stepped copy; and with a 'To dawn' style
// stride (a whole night in one call) and a long catch-up stride. At every day the save() text and everything a watcher
// reads (the chronicle, each say, mind line and weighed reason, the sagas, the tales) must be byte-equal. It stores no
// hashes, so it stays valid whenever the sim's behaviour changes: it is the gate every optimisation of the sim passes.
// The whole reference list (five seeds, lived-in worlds, against stored hashes) is node tools/saga-bench.mjs --hash-only.
// Run: node test/perf-hash.cjs            (well under a minute)
const path = require('path'), { pathToFileURL } = require('url');
(async () => {
  const { loadSim, stateHash, frameStrides, stepFrames } = await import(pathToFileURL(path.join(__dirname, '../tools/saga-bench.mjs')).href);
  const M = await loadSim(path.join(__dirname, '../demo/saga')), { createSim, MS } = M, DAYMS = 24 * MS, DAYS = 5, SEED = 3;
  let fails = 0; const check = (name, ok, extra = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' · ' + extra : ''}`); if (!ok) fails++; };
  const t0 = Date.now(), next = frameStrides(SEED), ms0 = createSim({ seed: SEED }).S.ms;
  const a = createSim({ seed: SEED }), b = createSim({ seed: SEED }); let c = createSim({ seed: SEED }), d = null; const e = createSim({ seed: SEED });
  const loadAt = ms0 + 2 * DAYMS + 15 * MS + 13 * 60000 + 17321, forkAt = ms0 + 3 * DAYMS + 22 * MS + 41 * 60000 + 977;
  const to = (w, goal) => { if (goal > w.S.ms) w.stepMs(goal - w.S.ms); };
  const bad = { frames: [], reload: [], fork: [], leap: [] }, sizes = [];
  for (let day = 1; day <= DAYS; day++) {
    const goal = ms0 + day * DAYMS;
    a.stepMs(DAYMS);
    stepFrames(b, goal, next);
    while (c.S.ms < goal) { if (c.S.ms < loadAt && loadAt <= c.S.ms + MS) { to(c, loadAt); c = createSim({ state: c.save() }); } else to(c, Math.min(goal, c.S.ms + MS)); }
    // (e: the evening in frames, then the whole night to the next dawn in one stride, then the day in one long catch-up stride)
    { let dusk = Math.floor((goal - DAYMS) / DAYMS) * DAYMS + 21 * MS; if (dusk < goal - DAYMS) dusk += DAYMS; stepFrames(e, dusk, next); to(e, Math.min(goal, dusk + 9 * MS)); to(e, goal); }
    if (d) d.stepMs(goal - d.S.ms);
    const x = stateHash(a), y = stateHash(b), z = stateHash(c), q = stateHash(e), same = (u) => u.save === x.save && u.text === x.text;
    if (!same(y)) bad.frames.push(day); if (!same(z)) bad.reload.push(day); if (!same(q)) bad.leap.push(day);
    if (d) { const w = stateHash(d); if (!same(w)) bad.fork.push(day); }
    if (!d && day === 3) { d = b.fork(); }      // forked at the day's end; then the fork goes on by itself in one stride a day
    sizes.push(x.bytes);
  }
  // A fork made in the middle of the night, from the frame-stepped copy, run on in frames to the end, must agree too.
  {
    const f0 = createSim({ seed: SEED }), n2 = frameStrides(SEED + 1); stepFrames(f0, forkAt, n2); const f1 = f0.fork(); f0.stepMs(ms0 + DAYS * DAYMS - f0.S.ms); stepFrames(f1, ms0 + DAYS * DAYMS, n2);
    const x = stateHash(a), y = stateHash(f1), z = stateHash(f0); if (!(y.save === x.save && y.text === x.text && z.save === x.save && z.text === x.text)) bad.fork.push('night');
  }
  check('stepped a frame at a time (16-900 ms) or a day at a time: the same world and the same words', !bad.frames.length, bad.frames.length ? `differs on day ${bad.frames.join(', ')}` : `${DAYS} days, save ${Math.round(sizes[DAYS - 1] / 1024)} KB`);
  check('saved and loaded in the middle of an afternoon, it goes on identically', !bad.reload.length, bad.reload.join(', '));
  check('a fork, at the day\'s end or in the middle of the night, foresees the real future', !bad.fork.length, bad.fork.join(', '));
  check('a night skipped in one stride and a day caught up in one stride change nothing', !bad.leap.length, bad.leap.join(', '));
  console.log(`(${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
