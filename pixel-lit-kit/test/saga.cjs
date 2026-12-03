// Headless checks of the Emberwick Saga core: no browser needed.
// Run: node test/saga.cjs            (about a minute: it lives through most of a year)
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url');
(async () => {
  const at = (file) => pathToFileURL(path.join(__dirname, '../demo/saga', file));
  const { createSim, SPEEDS, MS, DAY, YEAR, ADULT, WALKS } = await import(at('sim.js'));
  const { BUILD, hoursOf } = await import(at('build.js'));
  // The names of the actions that have an animation, read from the source (the module itself needs three and a browser).
  const actsSrc = fs.readFileSync(path.join(__dirname, '../demo/saga/acts.js'), 'utf8'), table = actsSrc.slice(actsSrc.indexOf('export const ACTS'), actsSrc.indexOf('};', actsSrc.indexOf('export const ACTS')));
  const ACTS = [...table.matchAll(/(\w+): \[\d/g)].map((m) => m[1]);
  let fails = 0; const check = (name, ok, extra = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' · ' + extra : ''}`); if (!ok) fails++; };
  const HOUR = MS, DAYMS = 24 * MS;

  // --- time is real -----------------------------------------------------------------------
  check('the speeds are the ones on the slider', SPEEDS.join() === '1,2,4,5,10,20,50,100,200,500,1000');
  const t = createSim({ seed: 7 }), ms0 = t.S.ms; t.stepMs(1000);
  check('one second is one second', t.S.ms - ms0 === 1000 && Math.abs(t.S.t - t.S.ms / MS) < 1e-9);
  check('a day is 24 hours and a year 365 days', DAY === 24 && YEAR === 24 * 365 && t.calendar(YEAR).year === 2 && t.calendar(YEAR - 1).year === 1);
  { const s = createSim({ seed: 7 }); s.S.ms = 91 * DAYMS + 12 * HOUR; const a = s.sun(); s.S.ms = 274 * DAYMS + 12 * HOUR; const b = s.sun(); check('summer days are long and winter days short', a.down - a.up > 15 && b.down - b.up < 9, `${(a.down - a.up).toFixed(1)} h and ${(b.down - b.up).toFixed(1)} h of daylight`); }

  // --- the same world however it is stepped --------------------------------------------------
  const a = createSim({ seed: 7 }), b = createSim({ seed: 7 });
  a.stepMs(40 * DAYMS);
  { let left = 40 * DAYMS; const chunks = [16, 17, 33, 1000, 7000, 250000, 3 * HOUR]; let i = 0, n = 0; while (left > 0) { const c = Math.min(left, n < 200000 ? chunks[i++ % 3] : chunks[3 + (i++ % 4)]); b.stepMs(c); left -= c; n++; } }
  check('same seed, stepped a frame at a time or all at once: the same world', a.save() === b.save());
  const p0 = a.S.people[0], before = a.save(); for (const p of a.S.people) a.pos(p); for (const x of a.S.animals) a.pos(x); a.sun(); a.calendar();
  check('looking at the world does not change it', a.save() === before && !!p0);
  const c = createSim({ state: a.save() }), f = a.fork(); a.stepMs(20 * DAYMS); c.stepMs(20 * DAYMS); f.stepMs(20 * DAYMS);
  check('a saved world continues identically', a.save() === c.save());
  check('a forked world foresees the real future', a.save() === f.save());
  const g = a.fork(), had = g.S.events.length; g.god('lightning', g.S.villages[0].x + 3, g.S.villages[0].z + 3); g.stepMs(20 * DAYMS); a.stepMs(20 * DAYMS);
  check('an act of god changes the future', g.save() !== a.save() && g.S.events.length > had);

  // --- people move like people, and things take the time they take ------------------------------
  const w = createSim({ seed: 7 }), S = w.S, steps = new Map(), seenAct = new Set(), spot = new Map(); let fastest = 0, walked = 0, moving = 0, skipped = '', early = '', inside = 0;
  const started = new Map();
  for (let sec = 0; sec < 4 * 3600; sec++) {                                       // the first morning, a second at a time
    w.stepMs(1000);
    for (const p of S.people) {
      const q = w.pos(p), was = spot.get(p.id), free = !p.in && !p.io && p.age >= WALKS; spot.set(p.id, [q[0], q[1], free]);
      if (!was || !was[2] || !free) continue; const v = Math.hypot(q[0] - was[0], q[1] - was[1]);
      fastest = Math.max(fastest, v); if (p.leg && p.act === 'walk' && !p.carry) { walked += v; moving++; }
    }
  }
  for (let tick = 0; tick < 30 * 24 * 60; tick++) {                                // then thirty days, a minute at a time
    w.stepMs(60000);
    if (tick % 3 === 0) for (const p of S.people) { if (p.act) seenAct.add(p.act); if (p.in) inside++; }
    for (const x of S.buildings) {
      const had2 = steps.get(x.id); if (had2 === undefined) started.set(x.id, S.t);
      if (had2 !== undefined && x.step > had2 + 1) skipped = `${x.kind} went from step ${had2} to ${x.step}`;
      if (had2 !== undefined && had2 < BUILD[x.kind].steps.length && x.prog >= 1 && x.kind === 'hut' && S.t - started.get(x.id) < hoursOf('hut') / 12) early = `a hut stood after ${(S.t - started.get(x.id)).toFixed(1)} h`;
      steps.set(x.id, x.step);
    }
  }
  check('people walk at walking pace and nobody outruns a runner', fastest < 6.5 && walked / moving > 0.9 && walked / moving < 1.7, `walking ${(walked / moving).toFixed(2)} m/s on average, fastest anybody moved ${fastest.toFixed(2)} m/s`);
  check('building goes step by step, and takes its hours', !skipped && !early, skipped || early || `${[...steps.keys()].length} things begun in thirty days`);
  check('they go indoors', inside > 0);
  const huts = S.buildings.filter((x) => x.kind === 'hut' && x.prog >= 1);
  check('they build', huts.length >= 2 && S.buildings.some((x) => x.kind === 'field' && x.prog >= 1), `${huts.length} huts, ${S.buildings.filter((x) => x.kind === 'field').length} fields in thirty days`);
  { const known = new Set([...ACTS, 'idle', 'walk', 'run', 'talk', 'cheer', 'sneak', 'work']), strange = [...seenAct].filter((x) => !known.has(x)); check('every action the people perform has an animation', ACTS.length > 30 && strange.length === 0, strange.length ? `no animation for: ${strange.join(', ')}` : `${seenAct.size} different actions seen, ${ACTS.length} drawn`); }
  { const acts = new Set(); for (const k in BUILD) for (const st of BUILD[k].steps) acts.add(st[3]); const none = [...acts].filter((x) => !ACTS.includes(x)); check('every step of every building has its own work animation', none.length === 0, none.join(', ') || `${Object.keys(BUILD).length} kinds of building, ${Object.values(BUILD).reduce((n, x) => n + x.steps.length, 0)} steps`); }

  // --- everything is decided by somebody, for a reason ------------------------------------------
  const adults = S.people.filter((p) => p.age >= ADULT);
  check('every adult weighed what to do, with reasons', adults.length > 0 && adults.every((p) => Array.isArray(p.why) && p.why.length > 0 && p.why.every((o) => typeof o[0] === 'string' && typeof o[1] === 'number' && typeof o[2] === 'string' && o[2].length > 0)));
  check('every adult has thoughts going through their mind', adults.every((p) => p.mind.length > 0 && p.mind.every((m) => typeof m[0] === 'number' && typeof m[1] === 'string')));
  const placed = S.buildings.filter((x) => x.kind !== 'tent');
  check('every building was placed by someone, for a reason', placed.length > 3 && placed.every((x) => x.owner && w.person(x.owner) && typeof x.why === 'string' && x.why.length > 0), placed.filter((x) => !(x.owner && x.why)).map((x) => x.kind).join(' '));
  check('nobody got stuck', w.C.stalls === 0, `${w.C.stalls} stalls`);
  const caused = S.events.filter((e) => e.because.length);
  check('events have causes', caused.length > 3 && w.why(caused[caused.length - 1].id).length > 1, `${caused.length} of ${S.events.length} events have a cause on record`);

  // --- and they live -------------------------------------------------------------------------
  const born = S.people.length; w.stepMs(250 * DAYMS);
  check('the village lives through its first harvest', S.people.length >= 8 && S.villages[0].stock.grain > 500, `${S.people.length} alive (${born} at day 30), ${Math.round(S.villages[0].stock.grain)} grain at day 280`);
  check('tales are told', S.tales.length > 0, `${S.tales.length} tales`);
  console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
})();
