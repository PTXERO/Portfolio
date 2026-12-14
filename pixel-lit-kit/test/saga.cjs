// Headless checks of the Emberwick Saga core: no browser needed.
// Run: node test/saga.cjs            (about a minute: it lives through most of a year)
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url'), { execFile } = require('child_process');
// The shape of the worn ground about the first village's fire on a given day: how much of the open grass within 9 m
// of it is worn bare, and how many separate worn lines lead out of that circle. Bare and worn are what the ground
// shows. Bare is earth showing through at least half as the page paints it (demo/saga/page/groundview.js paintTile and soften: the
// footprints as 0..100 over TROD[0]..BARE[1], worn through from BARE[0] to BARE[1] on that scale divided by STEEP, so
// that a line one cell wide, halved by the softening, still shows; on a broad patch, which the softening leaves as it
// is, that is half bare from a reading of about 88, where world.js bareOf says 120). Worn is a beaten line at least a
// tenth firm underfoot (firmOf), or stone laid. Lines out are counted where they leave: take each piece of worn
// ground, cells touching corner to corner, in the band 9 to 12 m from the fire, that reaches across it from the inside
// edge to the outside, and count the separate places where it crosses the outside edge (the last half metre). (A lane
// along the fronts of the huts, which stand in that band, joins the ways to their doors and out beyond into one piece;
// counted as pieces, the ways out of seed 11 on day 120 were 2 where the footprints show 7 separate ones.)
// On the way there, from day 100 to day 106 (when the day asked for is past it), every ten minutes: how many pairs of
// people standing still (not walking, not indoors or in a doorway, old enough to walk) are closer than 0.35 m, one
// inside the other on the screen. Measured in a process of its own: `node test/saga.cjs --wear <seed> [day]` prints it.
const sagaSrc = fs.readFileSync(path.join(__dirname, '../demo/saga/page/groundview.js'), 'utf8'), STEEP = +sagaSrc.match(/\bSTEEP = ([\d.]+)/)[1];
async function wearShape(seed, day = 120) {
  const at = (file) => pathToFileURL(path.join(__dirname, '../demo/saga', file));
  const { createSim, MS, WALKS } = await import(at('sim.js')), { firmOf, TROD, BARE, TRAIL, GRASS } = await import(at('world.js'));
  const FOOT = BARE[1] - TROD[0], BARE0 = (BARE[0] - TROD[0]) / FOOT * 100 / STEEP, BARE1 = 100 / STEEP, shown = (w) => Math.min(1, Math.max(0, (100 * Math.min(1, Math.max(0, (w - TROD[0]) / FOOT)) - BARE0) / (BARE1 - BARE0)));
  const s = createSim({ seed }); let samples = 0, close = 0, crowded = 0;
  if (day >= 106) {
    s.stepMs(100 * 24 * MS);
    for (let k = 0; k < 6 * 24 * 6; k++) {
      s.stepMs(10 * 60000); samples++; let n = 0;
      const still = s.S.people.filter((p) => !p.gone && !p.in && !p.io && !p.leg && p.age >= WALKS).map((p) => s.pos(p));
      for (let i = 0; i < still.length; i++) for (let j = i + 1; j < still.length; j++) if (Math.hypot(still[i][0] - still[j][0], still[i][1] - still[j][1]) < 0.35) n++;
      close += n; if (n) crowded++;
    }
  }
  s.stepMs(day * 24 * MS - (s.S.ms - 6 * MS));
  const S = s.S, L = S.land, N = S.N, M = TRAIL * N, v = S.villages[0], fx = v.x + 0.5, fz = v.z + 0.5, worn = new Map(); let open = 0, bare = 0;
  for (let cz = Math.max(0, Math.floor((fz - 12) * TRAIL)); cz < Math.min(M, (fz + 12) * TRAIL); cz++) for (let cx = Math.max(0, Math.floor((fx - 12) * TRAIL)); cx < Math.min(M, (fx + 12) * TRAIL); cx++) {
    const r = Math.hypot((cx + 0.5) / TRAIL - fx, (cz + 0.5) / TRAIL - fz), i = ((cz / TRAIL) | 0) * N + ((cx / TRAIL) | 0), j = cz * M + cx, w = L.trail[j];
    if (L.kind[i] !== GRASS) continue;
    if (r <= 9 && L.occ[i] === 0 && !L.paved[j]) { open++; if (shown(w) >= 0.5) bare++; }
    if (r >= 9 && r <= 12 && L.occ[i] <= 0 && (firmOf(w) >= 0.1 || L.paved[j])) worn.set(j, r);
  }
  const nb = (j, f) => { const cx = j % M, cz = (j / M) | 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (a || b) f((cz + b) * M + cx + a); };
  const seen = new Set(); let lines = 0;
  for (const [j0] of worn) {
    if (seen.has(j0)) continue; const q = [j0], piece = [j0]; seen.add(j0); let lo = 99, hi = 0;
    while (q.length) { const j = q.pop(), r = worn.get(j); lo = Math.min(lo, r); hi = Math.max(hi, r); nb(j, (k) => { if (worn.has(k) && !seen.has(k)) { seen.add(k); q.push(k); piece.push(k); } }); }
    if (lo >= 9.5 || hi <= 11.5) continue;
    const rim = new Set(piece.filter((j) => worn.get(j) > 11.5)), out = new Set();
    for (const j of rim) { if (out.has(j)) continue; lines++; const q2 = [j]; out.add(j); while (q2.length) nb(q2.pop(), (k) => { if (rim.has(k) && !out.has(k)) { out.add(k); q2.push(k); } }); }
  }
  return { seed, day, pop: S.people.length, bare: bare / open, lines, close: samples ? close / samples : 0, crowded: samples ? crowded / samples : 0 };
}
// What every way costs is worked out from the day's reading of the ground and kept outside the world (tiles: costs),
// so a world that ran on and the same world saved and loaded, or forked, must be choosing by the same reading. The hard
// day for that is one when the reading moved only a little, no stretch passing into another fifth of firm or quarter of
// trodden: build 18 and the first try at build 19 did not work the costs out again on such a day, and a world saved
// after one went another way from the one that ran on (seed 3, day 166 of that try, for instance). The world is lived
// a day at a time from day 60 until such a day comes on which some step does cost differently, with nothing else on it
// that would have the ways thought out again (a road laid, a building begun). There the costs it is choosing by are
// compared with those worked out afresh from the world as saved, and it is saved, forked and compared three days on.
// (Days like that are rarer now that more of the ground is walked; the seeds are tried in turn until one has one.)
// `node test/saga.cjs --quiet <seed>...` prints it.
async function quietDay(seeds) {
  const at = (file) => pathToFileURL(path.join(__dirname, '../demo/saga', file));
  const { createSim, MS } = await import(at('sim.js')), { firmOf, trodOf, tiles } = await import(at('world.js'));
  for (const seed of seeds) {
    const s = createSim({ seed }), L = s.S.land, T = s.C.T, flush = T.flush, NN = s.S.N ** 2, costs = () => { const f = tiles(s.S), c = new Float32Array(NN); for (let i = 0; i < NN; i++) c[i] = f.cost(i); return c; }; let other = 0, tick = 0;
    T.flush = () => { if (s.S.ms !== tick) other++; flush(); };
    for (let d = 60; d < 340; d++) {
      s.stepMs((d * 24 + 4) * MS - s.S.ms); const was = L.wear.slice(), c0 = costs(); other = 0; tick = (d * 24 + 5) * MS; s.stepMs(4 * MS);
      let crossed = 0; for (let i = 0; i < NN; i++) { const a = was[i], b = L.wear[i]; if (a !== b && (Math.floor(firmOf(a) * 5) !== Math.floor(firmOf(b) * 5) || Math.floor(trodOf(a) * 4) !== Math.floor(trodOf(b) * 4))) crossed++; }
      if (crossed || other) continue;
      const c1 = costs(); let dearer = 0; for (let i = 0; i < NN; i++) if (c1[i] !== c0[i]) dearer++; if (!dearer) continue;
      let stale = 0; for (let i = 0; i < NN; i++) if (T.cost(i) !== c1[i]) stale++;
      const c = createSim({ state: s.save() }), f = s.fork(); for (const w of [s, c, f]) w.stepMs(3 * 24 * MS);
      return { seed, day: d, dearer, stale, loadSame: s.save() === c.save(), forkSame: s.save() === f.save() };
    }
  }
  return { seed: seeds.join(), day: -1 };
}
if (process.argv[2] === '--wear') wearShape(+process.argv[3], +(process.argv[4] || 120)).then((r) => console.log(JSON.stringify(r)));
else if (process.argv[2] === '--quiet') quietDay(process.argv.slice(3).map(Number)).then((r) => console.log(JSON.stringify(r)));
else (async () => {
  // (three worlds lived to day 120 for the shape of their paths, and one lived to a quiet day, alongside everything else)
  const apart = (args, seed) => new Promise((done) => execFile(process.execPath, [__filename, ...args], (err, out) => done(err ? { seed, err: String(err).slice(0, 200) } : JSON.parse(out))));
  const shapes = [3, 7, 11].map((seed) => apart(['--wear', String(seed)], seed)), quiet = apart(['--quiet', '11', '1', '3'], 11);
  const at = (file) => pathToFileURL(path.join(__dirname, '../demo/saga', file));
  const { createSim, SPEEDS, MS, DAY, YEAR, ADULT, WALKS } = await import(at('sim.js'));
  const { BUILD, REROOF, SHINGLE_STEP, hoursOf } = await import(at('build.js'));
  const { MOTIVE, STAGE } = await import(at('legends.js'));
  const { tiles, retrail, trodden, firmOf, paceOn, TRAIL } = await import(at('world.js'));
  // The names of the actions that have an animation, read from the source (the module itself needs three and a browser).
  const actsSrc = fs.readFileSync(path.join(__dirname, '../demo/saga/page/acts.js'), 'utf8'), table = actsSrc.slice(actsSrc.indexOf('export const ACTS'), actsSrc.indexOf('};', actsSrc.indexOf('export const ACTS')));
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
  { const q = await quiet; check('a world saved or forked the morning after the ground changed only a little chooses its ways by the same costs, and continues identically', !q.err && q.day > 0 && q.stale === 0 && q.loadSame && q.forkSame,
    q.err || (q.day > 0 ? `seed ${q.seed}, day ${q.day}: ${q.dearer} tiles cost a little differently, none by enough to have mattered before; ${q.stale} costs out of date; compared three days on` : 'no such day found')); }

  // --- people move like people, and things take the time they take ------------------------------
  const w = createSim({ seed: 7 }), S = w.S, steps = new Map(), seenAct = new Set(), spot = new Map(); let fastest = 0, walked = 0, moving = 0, skipped = '', early = '', inside = 0;
  const started = new Map(), tellings = new Map();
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
    { const tg = S.villages[0].telling; if (tg && tg.until > S.t) { let r = tellings.get(tg.t); if (!r) tellings.set(tg.t, r = { t0: S.t, t1: S.t, by: tg.by, acts: new Set(), hour: S.t % 24, why: tg.why, ears: 0, said: '' }); const who = w.person(tg.by); r.acts.add(who.act); r.said = who.say; r.t1 = S.t; r.ears = Math.max(r.ears, S.people.filter((q) => q.task && q.task.k === 'listen').length); } }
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
  { const acts = new Set(); for (const k in BUILD) for (const st of BUILD[k].steps) acts.add(st[3]); for (const k in REROOF) for (const st of REROOF[k]) acts.add(st[3]); acts.add(SHINGLE_STEP[3]); acts.add('split'); const none = [...acts].filter((x) => !ACTS.includes(x)); check('every step of every building has its own work animation', none.length === 0, none.join(', ') || `${Object.keys(BUILD).length} kinds of building, ${Object.values(BUILD).reduce((n, x) => n + x.steps.length, 0)} steps`); }

  // --- everything is decided by somebody, for a reason ------------------------------------------
  const adults = S.people.filter((p) => p.age >= ADULT);
  check('every adult weighed what to do, with reasons', adults.length > 0 && adults.every((p) => Array.isArray(p.why) && p.why.length > 0 && p.why.every((o) => typeof o[0] === 'string' && typeof o[1] === 'number' && typeof o[2] === 'string' && o[2].length > 0)));
  check('every adult has thoughts going through their mind', adults.every((p) => p.mind.length > 0 && p.mind.every((m) => typeof m[0] === 'number' && typeof m[1] === 'string')));
  const placed = S.buildings.filter((x) => x.kind !== 'tent');
  check('every building was placed by someone, for a reason', placed.length > 3 && placed.every((x) => x.owner && w.person(x.owner) && typeof x.why === 'string' && x.why.length > 0), placed.filter((x) => !(x.owner && x.why)).map((x) => x.kind).join(' '));
  check('nobody got stuck', w.C.stalls === 0, `${w.C.stalls} stalls`);
  // --- footpaths: worn where feet fall, on a grid fine enough for a trodden line to be drawn as a line ---------
  {
    const L = S.land, N = S.N, M = TRAIL * N; let worn = 0, joined = 0, off = 0;
    for (let z = 1; z < M - 1; z++) for (let x = 1; x < M - 1; x++) {
      if (L.trail[z * M + x] < 60) continue; worn++;
      let n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if ((a || b) && L.trail[(z + b) * M + x + a] >= 20) n++; if (n) joined++;
      if (L.kind[(((z / TRAIL) | 0)) * N + ((x / TRAIL) | 0)] !== 3) off++;
    }
    let most = 0; for (let i = 0; i < N * N; i++) most = Math.max(most, trodden(L, N, i));
    check('feet wear paths a quarter of a metre wide, in unbroken lines, on grass only', TRAIL === 4 && L.trail.length === M * M && worn > 300 && joined / worn > 0.99 && off === 0 && most > 200,
      `${worn} well-worn cells of ${1 / TRAIL} m, ${(joined / worn * 100).toFixed(1)}% with a worn neighbour, ${off} off the grass`);
    // footprints from a world kept on the older, coarser grid (two cells to a tile): a slanting row of them comes over as an unbroken line
    const m = 2 * N, coarse = new Uint8Array(m * m); for (let k = 20; k < 40; k++) coarse[k * m + k] = 200; coarse[60 * m + 100] = 90; for (let k = 50; k < 60; k++) coarse[80 * m + k] = 120;
    const fine = retrail(coarse, N); let gaps = 0, wide = 0, lone = 0;
    for (let q = 41; q < 79; q++) { if (fine[q * M + q] !== 200) gaps++; if (fine[q * M + q + 1] || fine[(q + 1) * M + q]) wide++; }
    for (let x = 101; x < 119; x++) if (fine[161 * M + x] !== 120) gaps++;
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (fine[(121 + b) * M + 201 + a]) lone++;
    const old = JSON.parse(w.save()); old.land.trail = { __t: 'Uint8Array', d: Array.from(coarse) };
    const o1 = createSim({ state: JSON.stringify(old) }), o2 = createSim({ state: JSON.stringify(old) }), came = o1.S.land.trail.length === M * M && o1.S.land.trail[50 * M + 50] === 200; o1.stepMs(DAYMS); o2.stepMs(DAYMS);
    check('a world kept with coarser footprints comes back with its paths as lines', fine.length === M * M && gaps === 0 && wide === 0 && lone === 1 && fine[121 * M + 201] === 90 && came && o1.save() === o2.save() && retrail(L.trail, N) === L.trail,
      `${gaps} gaps and ${wide} cells too many along the lines, a lone footprint stays ${lone} cell`);
    // the save text writes long runs of one number as a run, and brings every array back as it was
    const text = w.save(), back = createSim({ state: text }).S.land, plain = JSON.stringify(Array.from(L.trail)).length, short = JSON.stringify(JSON.parse(text).land.trail).length;
    check('a save is short, and loses nothing', short < plain / 4 && Object.keys(L).every((k) => back[k].constructor === L[k].constructor && back[k].length === L[k].length && back[k].every((v, i) => v === L[k][i])),
      `footprints: ${(short / 1024).toFixed(0)} KB of text for ${L.trail.length} cells (${(plain / 1024).toFixed(0)} KB written out in full); the whole save ${(text.length / 1024).toFixed(0)} KB`);
  }
  // A village founded near the edge of the map once let a child at play run out of the world, and asking the way back from there brought everything down.
  { const e = createSim({ seed: 7 }), ES = e.S, T = tiles(ES), N = ES.N, v = ES.villages[0], hx = v.x + 0.5, hz = v.z + 3.5, inMap = (x, z) => x >= 0 && z >= 0 && x < N && z < N, into = (n) => Math.min(N - 1, Math.max(0, Math.floor(n))); let threw = '', edge = 0, lost = 0, spot = null;
    for (let k = 0; k < N; k++) for (const [ax, az, ox, oz] of [[k + 0.5, -0.4, k + 0.5, -9], [k + 0.5, N + 0.4, k + 0.5, N + 9], [-0.4, k + 0.5, -9, k + 0.5], [N + 0.4, k + 0.5, N + 9, k + 0.5]]) {
      if (!T.open(into(ax), into(az))) continue; edge++; if (!spot) spot = [into(ax) + 0.5, into(az) + 0.5, ox, oz];
      try { const back = T.path(ax, az, hx, hz), out = T.path(hx, hz, ox, oz); if (back.some((n) => n !== n) || !inMap(out[out.length - 2], out[out.length - 1])) lost++; } catch (err) { threw = err.message; }
    }
    // And someone standing on the last of the land, told to go on: they stop where the world does, and can still go home.
    let outside = 0, moved = 0; const q = ES.people.find((x) => x.age >= ADULT);
    if (spot) { try { q.leg = null; q.x = spot[0]; q.z = spot[1]; e.C.plan(q, 'idle', [['go', spot[2], spot[3]], ['go', hx, hz]], 'Walking until the world ends, and then home.'); for (let sec = 0; sec < 120; sec++) { e.stepMs(1000); const at = e.pos(q); if (!inMap(at[0], at[1])) outside++; moved = Math.max(moved, Math.hypot(at[0] - spot[0], at[1] - spot[1])); } } catch (err) { threw = err.message; } }
    check('nobody walks off the edge of the world, and whoever is outside it can find the way back', !threw && edge > 0 && lost === 0 && outside === 0 && moved > 3, threw || `${edge} places along the edge tried; sent beyond it, ${q.name} stopped at the edge and walked ${moved.toFixed(0)} m back`); }
  const caused = S.events.filter((e) => e.because.length);
  check('events have causes', caused.length > 3 && w.why(caused[caused.length - 1].id).length > 1, `${caused.length} of ${S.events.length} events have a cause on record`);

  // --- and they live -------------------------------------------------------------------------
  const born = S.people.length; w.stepMs(250 * DAYMS);
  check('the village lives through its first harvest', S.people.length >= 8 && S.villages[0].stock.grain > 500, `${S.people.length} alive (${born} at day 30), ${Math.round(S.villages[0].stock.grain)} grain at day 280`);
  check('tales are told', S.tales.length > 0, `${S.tales.length} tales`);

  // --- legends: a tale lives in the heads of those who carry it ---------------------------------
  {
    // A telling counts as long when it was seen going on for three minutes or more, looking once a minute.
    const told = [...tellings.values()], long = told.filter((r) => r.t1 - r.t0 >= 2.9 / 60), heard = told.reduce((n, r) => n + r.ears, 0) / Math.max(1, told.length);
    check('a tale is told by somebody, to listeners, for a reason, and it takes its time', told.length >= 5 && long.length >= told.length * 0.8 && told.every((r) => r.acts.has('tell') && r.why && r.said.startsWith('“') && r.hour >= 16) && heard >= 2,
      `${told.length} tellings in thirty days, ${(told.reduce((n, r) => n + r.t1 - r.t0, 0) / Math.max(1, told.length) * 60).toFixed(1)} min and ${heard.toFixed(1)} sitting to listen on average`);
    const tales = new Map(S.tales.map((x) => [x.id, x])); let bad = '', carried = 0, ways = 0;
    for (const p of S.people) if (!p.gone) for (const k in p.lore) { const x = tales.get(+k), L = p.lore[k]; carried++; if (!x) bad = `${p.name} carries a tale that does not exist`; else if (!Array.isArray(L) || L.length < 6 || !(L[0] === 0 || x.vers[L[0]])) bad = `${p.name} carries ${w.title(x)} in a way nobody ever told it`; }
    for (const x of S.tales) if (!x.lost && x.stage !== 'stone' && !S.people.some((p) => !p.gone && p.lore[x.id])) bad = `${w.title(x)} is carried by nobody, yet is not lost`;
    check('every tale is carried by somebody, the way somebody told it', !bad && carried > S.tales.length, bad || `${S.tales.length} tales, ${carried} in people's heads, ${S.tales.filter((x) => x.far).length} of them older than anyone living`);
    for (const x of S.tales) for (const ver of x.vers.slice(1)) {
      ways++;
      if (!(ver.from >= 0 && ver.from < ver.i) || !(ver.why in MOTIVE) || !ver.note || !ver.f || typeof ver.t !== 'number') bad = `${w.title(x)}: way ${ver.i} does not say who changed what, when and why`;
      else if (w.taleText(x, ver.i) === w.taleText(x, ver.from)) bad = `${w.title(x)}: way ${ver.i} is no different from the way it came out of`;
      else if (ver.by && !w.person(ver.by)) bad = `${w.title(x)}: way ${ver.i} was first told by nobody`;
    }
    check('every changed telling records who changed it, when, why, and from which other telling', !bad && ways > 2, bad || `${ways} changed tellings on record`);
    // Somebody who was there may hang a lesson on it. They do not change what happened, unless it is their own deed they are making more of.
    let saw = 0;
    for (const p of S.people) for (const k in p.lore) { const x = tales.get(+k), L = p.lore[k], f = L[0] ? x.vers[L[0]].f : x.truth, tr = x.truth; if (L[4] !== 0) continue; saw++; if (x.truth.hero !== p.id && x.stone[p.village] !== L[0] && (f.name !== tr.name || f.hero !== tr.hero || f.n !== tr.n || f.x !== tr.x || f.y !== tr.y || f.m.length)) bad = `${p.name} saw ${w.title(x)} happen and tells it otherwise`; }
    check('nobody who saw it happen is talked out of it', !bad && saw > 10, bad || `${saw} memories of things seen, all as they happened`);
    check('each tale has a stage that the page knows', S.tales.every((x) => x.stage in STAGE) && S.tales.some((x) => x.far && x.stage === 'myth') && S.tales.some((x) => !x.far && (x.stage === 'tale' || x.stage === 'news')));
    const snap = w.save(); for (const x of S.tales) { w.title(x); for (let i = 0; i < x.vers.length; i++) w.taleText(x, i); for (const v of S.villages) w.held(x, v); } for (const v of S.villages) w.saga(v);
    check('reading the legends does not change them', w.save() === snap);
    // When the last who saw it dies, a tale is a legend and is told as hearsay. When the last who knows it dies, it is lost.
    {
      const g = w.fork(), G = g.S, first = G.tales.find((x) => x.kind === 'founding'), saw = first.seen.map((id) => g.C.living(id)).filter(Boolean), was = first.stage;
      for (const p of saw.slice(0, -1)) g.C.die(p, 'of the fever'); const mid = first.stage; g.C.die(saw[saw.length - 1], 'of the fever');
      const left = G.people.filter((p) => !p.gone && p.lore[first.id]).length;
      check('when the last who saw it dies, a tale becomes a legend', was === 'tale' && mid === 'tale' && left > 0 && first.stage === 'legend' && g.taleText(first, 0).startsWith('They say that ') && G.events.some((e) => e.type === 'legend' && e.d && e.d.tale === first.id),
        `${saw.length} saw it; ${left} who only heard it now tell it: “${g.taleText(first, g.held(first, G.villages[0]).ver ?? 0)}”`);
      const rare = G.tales.find((x) => x.far && !x.lost), last = G.people.find((p) => !p.gone && p.lore[rare.id]); for (const p of G.people) if (p !== last) delete p.lore[rare.id];
      g.C.die(last, 'of the fever');
      check('when the last who knows it dies, a tale is lost', rare.stage === 'lost' && rare.lost > 0 && rare.last === last.id && G.events.some((e) => e.type === 'lost' && e.d && e.d.tale === rare.id), G.events.filter((e) => e.type === 'lost').map((e) => e.text).pop() || '');
      g.stepMs(3 * DAYMS);
    }
    // a world saved when tales still belonged to villages: its tales pass to the people of each village
    const old = JSON.parse(snap), was = ['wolfkill', 'founding', 'fire', 'death', 'gift', 'starfall', 'wronged', 'rescue', 'healing', 'feud', 'winter', 'stranger'];
    old.version = 2; delete old.loreRev; for (const p of old.people) { delete p.lore; delete p.fill; delete p.toldDay; delete p.named; } for (const v of old.villages) { delete v.telling; delete v.lastTold; delete v.tellDay; delete v.tellN; v.customs = v.customs.filter((c) => c.k !== 'saying'); }
    old.tales = old.tales.filter((x) => was.includes(x.kind)).map((x) => ({ id: x.id, ev: x.ev, kind: x.kind, tone: x.tone, t: x.t, truth: { name: x.truth.name, hero: x.truth.hero, n: x.truth.n, x: x.truth.x, where: x.truth.where },
      by: { [old.villages[0].id]: { name: x.truth.name, hero: x.truth.hero, n: x.truth.n + 1, x: x.truth.x, where: x.truth.where, extra: ['guided by a white stag'], told: 4, fixed: false, log: [] } } }));
    const m1 = createSim({ state: JSON.stringify(old) }), m2 = createSim({ state: JSON.stringify(old) }), mt = m1.S.tales[0]; m1.stepMs(20 * DAYMS); m2.stepMs(20 * DAYMS);
    check('an old save comes back with its tales in the heads of its people', m1.S.version === 3 && !!mt && m1.S.tales.every((x) => x.vers && x.told && !x.by) && m1.S.people.some((p) => p.lore[mt.id]) && m1.taleText(mt, 1).includes('white stag') && m1.save() === m2.save(),
      mt ? `“${m1.taleText(mt, m1.held(mt, m1.S.villages[0]).ver ?? 0)}”` : 'no tale survived');
  }
  // --- paths that live -------------------------------------------------------------------------
  {
    // open grass well away from anybody: a block of 12 by 12 tiles with nothing on it and nothing trodden
    const p = createSim({ seed: 7 }), PS = p.S, L = PS.land, N = PS.N, M = TRAIL * N, T = p.C.T, v = PS.villages[0]; let at0 = null;
    for (let z = 4; z < N - 16 && !at0; z++) for (let x = 4; x < N - 16; x++) { if (Math.hypot(x - v.x, z - v.z) < 34) continue; let ok = true; for (let b = 0; b < 12 && ok; b++) for (let a = 0; a < 12; a++) { const i = (z + b) * N + x + a; if (L.kind[i] !== 3 || L.occ[i] !== 0 || L.wear[i]) { ok = false; break; } } if (ok) { at0 = [x, z]; break; } }
    const [x0, z0] = at0 || [0, 0], row = z0 + 2, tile = row * N + x0 + 4, read = () => { for (let i = 0; i < N * N; i++) L.wear[i] = trodden(L, N, i); T.flush(); };
    const walk = (n) => { for (let k = 0; k < n; k++) p.C.tread(x0 + 1.5, row + 0.5, x0 + 9.5, row + 0.5); read(); };
    walk(8); const few = L.wear[tile], firmFew = firmOf(few), paceFew = paceOn(L, tile);
    walk(22); const some = L.wear[tile], firmSome = firmOf(some);
    walk(90); const many = L.wear[tile], dry = paceOn(L, tile), mud = paceOn(L, tile, true);
    check('a path takes many walks: eight leave no mark, thirty a faint line, a hundred and twenty a bare path', !!at0 && few === 16 && firmFew === 0 && paceFew === 1 && firmSome > 0.1 && firmSome < 0.4 && many >= 200 && firmOf(many) === 1,
      `trodden ${few}, ${some}, ${many} of 250 after 8, 30 and 120 passes: ${Math.round(firmFew * 100)}%, ${Math.round(firmSome * 100)}%, ${Math.round(firmOf(many) * 100)}% of a path`);
    check('a beaten path is a fifth faster than grass, less in mud', Math.abs(dry - 1.2) < 1e-9 && mud > 1.05 && mud < 1.1, `x${dry.toFixed(2)} dry, x${mud.toFixed(2)} wet`);
    // a second path at right angles to the first makes an L: somebody going from one end to the other follows it round the corner
    for (let k = 0; k < 120; k++) p.C.tread(x0 + 9.5, row + 0.5, x0 + 9.5, row + 8.5); read();
    const bend = T.path(x0 + 1.5, row + 0.5, x0 + 9.5, row + 8.5), near = (px, pz) => { let d = 99; for (let k = 0; k < bend.length; k += 2) d = Math.min(d, Math.hypot(bend[k] - px, bend[k + 1] - pz)); return d; };
    const round = T.lineCost(x0 + 1.5, row + 0.5, x0 + 9.5, row + 0.5) + T.lineCost(x0 + 9.5, row + 0.5, x0 + 9.5, row + 8.5), across = T.lineCost(x0 + 1.5, row + 0.5, x0 + 9.5, row + 8.5);
    check('people follow a path round its bend rather than cut across the grass', bend.length >= 4 && near(x0 + 9.5, row + 0.5) < 1.6 && round < across, `the way found turns ${near(x0 + 9.5, row + 0.5).toFixed(1)} m from the corner; round by the path costs ${round.toFixed(1)}, straight across ${across.toFixed(1)}`);
    // stone laid on it stays; the rest goes back to grass over a summer if nobody walks it
    p.C.layRoad(v, x0 + 4, row, 1, PS.people[0]); const laid = []; for (let j = 0; j < M * M; j++) if (L.paved[j]) laid.push(j);
    const wide = new Set(laid.map((j) => (j / M) | 0)).size, bare = (row * TRAIL + 2) * M + (x0 + 7) * TRAIL + 1, was = L.trail[bare];
    p.stepMs(100 * DAYMS);
    check('grass takes back a path nobody walks; laid stone stays', was >= 200 && L.trail[bare] < was - 80 && laid.length >= 8 && wide >= 3 && laid.every((j) => L.trail[j] === 250 && L.paved[j] === 1) && L.road[tile] === 1 && paceOn(L, tile, true) === 1.25,
      `a bare path fell from ${was} to ${L.trail[bare]} in 100 days; ${laid.length} cells of gravel, ${wide * 25} cm across, still firm`);
  }
  {
    // Paths, not a yard. Build 18 wore one solid bare yard round the fire: by day 120, 91%, 88% and 90% of the open grass
    // within 9 m was bare (seeds 3, 7, 11), with 3, 7 and 2 lines out of the circle by this measure. People now go to
    // real places (doors, seats, the store, the water, the green, the edge of the wood) and keep to the lines they wear.
    const got = await Promise.all(shapes), ok = got.every((g) => !g.err && g.bare <= 0.5 && g.lines >= 3);
    check('paths, not a yard: at day 120 at most half the open grass within 9 m of the fire is worn bare, and three or more worn lines lead out of that circle', ok,
      got.map((g) => (g.err ? `seed ${g.seed}: ${g.err}` : `seed ${g.seed}: ${Math.round(g.bare * 100)}% bare, ${g.lines} lines out`)).join('; '));
    // Nobody is sent to stand inside anybody else. Places to sit or stand a while (the fire, the bank, doors, gates, the
    // well, the store, the edge of the green and of the wood) are handed out one person to each. Build 18 had 0.07,
    // 0.40 and 0.29 pairs of still people closer than 0.35 m in every look on these seeds, days 100 to 106 (fishers on
    // one spot of the bank); the first try at build 19, which sent everybody with time to the same few places, 1.16 on
    // seed 3. What is left is passing: a child at play running up to someone, people fighting a fire.
    check('nobody stands inside anybody else: fewer than one look in eight finds two people standing still within 0.35 m of each other', got.every((g) => !g.err && g.close < 0.125),
      got.map((g) => (g.err ? `seed ${g.seed}: ${g.err}` : `seed ${g.seed}: ${g.close.toFixed(3)} pairs a look, ${Math.round(g.crowded * 100)}% of looks`)).join('; '));
  }
  {
    // the first year's world: stone on the busiest paths once the village builds in stone, then lights beside them
    const L = S.land, N = S.N, M = TRAIL * N, v = S.villages[0]; let gravel = 0, bad = 0; for (let i = 0; i < N * N; i++) if (L.road[i]) { gravel++; if (L.kind[i] !== 3 || L.occ[i] > 0) bad++; }
    const road = S.events.find((e) => e.type === 'road'), lamp = S.events.find((e) => e.type === 'lamp'), stone = S.buildings.find((b) => b.v === v.id && (b.kind === 'store' || b.kind === 'well' || b.kind === 'oven') && b.prog >= 1);
    check('gravel is laid on the worn paths once the village builds in stone, a little each day', gravel > 40 && gravel < 400 && bad === 0 && !!road && !!stone && road.t > stone.t && L.paved.some((c) => c === 1), `${gravel} tiles gravelled by day 280; first on day ${road ? Math.floor(road.t / 24) : '-'}: ${road?.text}`);
    // Lights come a season or so after the first road. If the road came late in this world's history, let a copy of it
    // run on (up to ninety days) until somebody sets one, and look at that.
    let LW = w; if (!S.lamps.length && road) { LW = w.fork(); for (let d = 0; d < 90 && !LW.S.lamps.length; d++) LW.stepMs(DAYMS); }
    const LS = LW.S, lit = LS.events.find((e) => e.type === 'lamp');
    const beside = LS.lamps.every((l) => !LS.land.road[Math.floor(l.z) * N + Math.floor(l.x)] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => LS.land.road[(Math.floor(l.z) + b) * N + Math.floor(l.x) + a]));
    const apart = LS.lamps.every((l) => LS.lamps.every((o) => o === l || Math.hypot(o.x - l.x, o.z - l.z) >= 6));
    const k = LW.fork(); k.stepMs(Math.round((24 - k.S.t % 24 + 21.5) % 24 * HOUR)); const night = k.S.lamps.filter((l) => l.lit).length, evening = k.sun().dark; k.stepMs(15 * HOUR); const noon = k.S.lamps.filter((l) => l.lit).length;
    check('lights are set beside the roads, lit at dusk by somebody with a brand from the fire, and out by day', LS.lamps.length >= 1 && LS.lamps.length <= 14 && beside && apart && !!lit && lit.t > road.t && evening && night >= 1 && noon === 0, `${LS.lamps.length} torches by day ${Math.floor(LS.t / 24)} (the first road on day ${road ? Math.floor(road.t / 24) : '-'}), ${night} alight at half past nine at night, ${noon} at noon`);
    // houses stand beside the paths, never across them
    const huts = S.buildings.filter((b) => b.kind === 'hut' && b.prog >= 1); let on = 0, by = 0;
    for (const b of huts) { let near = false; for (let dz = -2; dz < b.d + 2; dz++) for (let dx = -2; dx < b.w + 2; dx++) { const i = (b.z + dz) * N + b.x + dx, inside = dx >= 0 && dz >= 0 && dx < b.w && dz < b.d; if (inside) { if (L.road[i]) on++; } else if (L.road[i] || L.wear[i] >= 200) near = true; } if (near) by++; }
    check('houses stand beside the paths, not on them', huts.length >= 2 && on === 0 && by >= huts.length - 1, `${by} of ${huts.length} huts within two tiles of a beaten path or a road`);
  }
  // --- lives ------------------------------------------------------------------------------------
  {
    const q = createSim({ seed: 7 }), QS = q.S, C = q.C, age = (a) => (QS.t - a.born) / YEAR;
    const all = QS.animals.every((a) => (a.sex === 'f' || a.sex === 'm') && age(a) > 1 && age(a) < 6), flock = QS.animals.filter((a) => a.type === 'sheep');
    const ewe = flock.find((a) => a.sex === 'f'), doe = QS.animals.find((a) => a.type === 'deer' && a.sex === 'f'), elder = QS.animals.find((a) => a.type === 'deer' && a !== doe);
    ewe.due = QS.t + 30; doe.due = QS.t + 30; elder.born = QS.t - 17 * YEAR; const had = QS.animals.length;
    const snag = QS.trees.find((t) => t.age >= 30 && t.kind === 1), pine = QS.trees.find((t) => t.age >= 30 && t.kind === 0), oak = QS.trees.find((t) => t.age >= 30 && t.kind === 1 && t !== snag);
    snag.dead = QS.t - 9 * YEAR; snag.fall = 3; pine.stump = QS.t - 5 * YEAR; pine.age = 0; oak.stump = QS.t; oak.age = 1.49; oak.rot = 0; const trees = QS.trees.length;
    // (the village's hunters may bring down a deer or two in these days, as they now do on this seed: those are counted
    // apart, so that what is checked is still that the herd is not dying off but for the one too old to live)
    const shot = new Set(), t0 = QS.t; for (let hr = 0; hr < 72; hr++) { q.stepMs(HOUR); for (const it of QS.items) if (it.type === 'carcass' && !it.wild && it.t >= t0) shot.add(it.id); }
    const lamb = QS.animals.find((a) => a.mum === ewe.id), fawn = QS.animals.find((a) => a.mum === doe.id), lp = lamb && q.pos(lamb).slice(), ep = q.pos(ewe).slice();
    check('every animal has a sex and an age; a ewe in lamb lambs and a doe drops her fawn, and the young keep by their mothers', all && flock.filter((a) => a.sex === 'm').length === 1 && !!lamb && !!fawn && age(lamb) < 0.01 && lamb.v === ewe.v && lamb.shorn === true && !ewe.due && Math.hypot(lp[0] - ep[0], lp[1] - ep[1]) < 6,
      lamb ? `a ${lamb.sex === 'f' ? 'ewe' : 'ram'} lamb ${Math.round(age(lamb) * 365)} days old, ${Math.hypot(lp[0] - ep[0], lp[1] - ep[1]).toFixed(1)} m from its mother` : 'no lamb');
    check('the old die of their years', (elder.gone || !QS.animals.includes(elder)) && QS.animals.length + shot.size >= had, `a deer of seventeen was gone within three days${shot.size ? ` (and ${shot.size} shot by hunters)` : ''}`);
    check('a dead tree stands for years and then comes down; a pine stump rots away', !QS.trees.includes(snag) && !QS.trees.includes(pine) && QS.trees.includes(oak) && QS.trees.every((t) => t.span > 100) && QS.trees.length <= trees - 2, `${trees - QS.trees.length} trees gone in three days`);
    // spring: the oak stool sprouts
    q.stepMs(40 * DAYMS);
    check('an oak stump sends up new shoots', QS.trees.includes(oak) ? !oak.stump && oak.cop === 1 : false, QS.trees.includes(oak) ? `stump ${oak.stump}, coppice ${oak.cop}` : 'the oak is gone');
    // a world kept before any of this: no roads, lamps, sexes, birthdays or lifespans in it
    const old = JSON.parse(w.save()); delete old.land.road; delete old.land.paved; delete old.lamps; for (const a of old.animals) { delete a.born; delete a.sex; } for (const t of old.trees) delete t.span; for (const n of old.nodes) delete n.born;
    const o1 = createSim({ state: JSON.stringify(old) }), o2 = createSim({ state: JSON.stringify(old) }), OS = o1.S, fine = OS.land.road.length === OS.N ** 2 && OS.land.paved.length === (TRAIL * OS.N) ** 2 && Array.isArray(OS.lamps) && OS.animals.every((a) => a.born < OS.t && (a.sex === 'f' || a.sex === 'm')) && OS.trees.every((t) => t.span > 100) && OS.nodes.every((n) => n.type !== 'bush' || n.born < OS.t);
    o1.stepMs(20 * DAYMS); o2.stepMs(20 * DAYMS);
    check('a world kept by an older build is given roads to lay, and its animals ages and sexes, the same way every time', fine && o1.save() === o2.save(), `${OS.animals.length} animals, ${OS.trees.length} trees`);
  }
  console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
})();
