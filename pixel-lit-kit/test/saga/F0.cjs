// F0: the baselines every later build is measured against (build 25, on build 24's world), checked. Standalone:
//   node test/saga/F0.cjs            (about a minute on four cores: 65 s beside two other busy processes; SAGA_DIR=<sim
//                                    folder> to test another copy)
// 1. sim.hash(): FNV-1a over the save text; equal states hash equal (the same seed twice, a save loaded, a fork), one
//    step of a minute changes it, and a save and load keeps it.
// 2. The digest's projection (stats.js): a key listed in DIGEST_SKIP, added or changed (a new reason on a person, a
//    bookkeeping counter, a key ending in Why), leaves the digest as it was; a change to anything DIGEST_KEYS covers (a
//    person moved, the dice, the land's wear) changes it; every top-level key of a fresh, a lived and an old world is in
//    one of DIGEST_KEYS, DIGEST_SKIP and DIGEST_OUT.
// 3. Golden points (test/fixtures/golden.json): G1, G2 and G3 give their digests at every checkpoint stepped an hour at
//    a time and stepped a minute at a time; G2 holds Martinmas's cull and the harvest, G3 a birth and a death.
// 4. Fixtures load: every saga-bNN-d40 (builds 13-24), the year-3 and year-10 worlds, the chain and G3's start load in
//    this code as the world saved (its seed and hour, so a file that holds no world is not taken for a fresh valley; the
//    old saves seed 3 at day 40), save and load again to the same save (a migration done twice is done once), and live
//    a day.
// 5. The ensemble (test/fixtures/ensemble.json): each headline statistic has a spread above nought in both sets, and
//    the unperturbed run lies within it, but for the heavy-tailed statistics the fixture lists as outside (the young
//    world's own run starves 722 village-hours, beyond all eight copies: a famine one run in nine has).
// 6. C.prof by domain: the profile changes no world (sim.hash with it on and off), and the bench prints a share for
//    every domain that adds up to the step within 5%; without opts.prof there is no profile at all.
// 7. The dice (test/fixtures/rnd-stream.json): seeds 3 and 7 over 60 days draw as recorded, decision by decision.
// 8. The bench seam: saga-bench --hash-only with opts.prof on every world agrees across its stride patterns, save and
//    load and fork, and with the reference taken on build 24 (test/fixtures/hashes-b24.json), on seed 3's 60 days.
// 9. The chain fixture: saga-chain-b24 holds an open outbreak whose every case has its cause on record (a source, how
//    it was caught, and a Chronicle entry with its 'because'), and is made again byte for byte from its recipe.
// The whole reference list (eight runs, lived worlds) is node tools/saga-bench.mjs --hash-only --roundtrip
// --ref=test/fixtures/hashes-b24.json (about three minutes on four cores), and test/perf-hash.cjs.
const path = require('path'), fs = require('fs');
const H = require('./harness.cjs');
(async () => {
  const T = H.tests('F0'), { check } = T, M = await H.sim(), { createSim, MS, stats } = M, DAYMS = 24 * MS;
  const golden = JSON.parse(H.fixture('golden.json')), ens = JSON.parse(H.fixture('ensemble.json')), rnds = JSON.parse(H.fixture('rnd-stream.json'));
  const env = { SAGA_DIR: M.DIR }, dirArg = `--dir=${M.DIR}`;

  // ---- the children, four at a time while the quick checks run here ------------------------------------------------------
  const jobs = [
    ...['G2', 'G3', 'G1'].flatMap((p) => [[`golden ${p} hour`, ['tools/fixtures.mjs', '--child=golden', `--point=${p}`, '--step=3600000', dirArg]], [`golden ${p} minute`, ['tools/fixtures.mjs', '--child=golden', `--point=${p}`, '--step=60000', dirArg]]]),
    ['chain recipe', ['tools/fixtures.mjs', '--check=saga-chain-b24', dirArg]],
    ['hash seam', ['tools/saga-bench.mjs', '--hash-only', '--roundtrip', '--prof', '--runs=3:0:60', '--ref=test/fixtures/hashes-b24.json', dirArg]],
    ['rnd 3', ['tools/fixtures.mjs', '--child=rnd', '--seed=3', dirArg]], ['rnd 7', ['tools/fixtures.mjs', '--child=rnd', '--seed=7', dirArg]],
    ['domains', ['tools/saga-bench.mjs', '--only=domains', '--cases=s7fresh', '--domainDays=4', '--reps=1', dirArg]],
  ];
  const got = {}, kids = H.pool(jobs, 4, async ([name, argv]) => { got[name] = await H.run(argv, { env }); });

  // ---- 1. sim.hash ---------------------------------------------------------------------------------------------------------
  {
    const a = createSim({ seed: 3 }), b = createSim({ seed: 3 }); a.stepMs(DAYMS); b.stepMs(DAYMS);
    const h = a.hash(), loaded = createSim({ state: a.save() }), forked = a.fork();
    check('sim.hash: 8 hex digits, FNV-1a of the save text', /^[0-9a-f]{8}$/.test(h) && h === stats.hashText(a.save()), h);
    check('sim.hash: the same seed lived the same day hashes equal; so do a save loaded and a fork', b.hash() === h && loaded.hash() === h && forked.hash() === h);
    a.stepMs(60000); check('sim.hash: one step of a minute changes it', a.hash() !== h);
    loaded.stepMs(60000); check('sim.hash: saved, loaded and stepped the same, it is the same', loaded.hash() === a.hash() && createSim({ state: loaded.save() }).hash() === a.hash());
  }

  // ---- 2. the digest's projection ----------------------------------------------------------------------------------------
  {
    const w = createSim({ state: H.fixture('saga-b24-y3.json.gz') }), S = w.S, d0 = stats.digest(S), p = S.people[0], b = S.buildings[0], same = [];
    const keep = (label, f) => { f(); same.push([label, stats.digest(S) === d0]); };
    keep('a new reason on a person (why)', () => { p.why = [['something new', 1, 'a reason']]; });
    keep('a when-chosen (whyT)', () => { p.whyT = 12345; });
    keep('a key ending in Why on a person', () => { p.dwhy = 'x'; p.restWhy = 'kept for a card'; });
    keep('a building\'s why', () => { b.why = 'another reason'; });
    keep('the queue\'s sequence number (wseq)', () => { p.wseq += 7; });
    keep('top-level bookkeeping (ver, loreRev, seq, next, hourAt)', () => { S.ver = { ...(S.ver || {}), f0: 1 }; S.loreRev++; S.seq += 3; S.next += 5; S.hourAt += 1; S.yards = 1; });
    keep('the world outside the projection (an event)', () => { S.events.push({ id: -1, t: S.t, type: 'test', text: 'bookkeeping', who: [], because: [] }); });
    for (const [label, ok] of same) check(`digest: unchanged by ${label}`, ok);
    p.dwhy = undefined; p.restWhy = undefined;
    const moves = [['a person moved a metre', () => { p.x += 1; }], ['the dice', () => { S.rng = (S.rng + 1) | 0; }], ['the land\'s wear', () => { S.land.wear[S.land.wear.length >> 1] ^= 1; }], ['the clock', () => { S.t += 1; }], ['an animal', () => { if (S.animals[0]) S.animals[0].x += 1; }], ['a building', () => { b.prog = 0.5; }]];
    for (const [label, f] of moves) { const before = stats.digest(S); f(); check(`digest: changed by ${label}`, stats.digest(S) !== before); }
    const lists = new Set([...stats.DIGEST_KEYS, ...stats.DIGEST_SKIP, ...stats.DIGEST_OUT].map((k) => k.split('.')[0])), worlds = [['fresh', createSim({ seed: 3 }).S], ['year 3', createSim({ state: H.fixture('saga-b24-y3.json.gz') }).S], ['build 13', createSim({ state: H.fixture('saga-b13-d40.json.gz') }).S], ['year 10', createSim({ state: H.fixture('saga-b24-y10.json.gz') }).S]];
    const loose = worlds.flatMap(([n, s]) => Object.keys(s).filter((k) => !lists.has(k)).map((k) => `${n}: ${k}`));
    const landKeys = new Set([...stats.DIGEST_KEYS, ...stats.DIGEST_OUT].filter((k) => k.startsWith('land.')).map((k) => k.slice(5))), looseLand = worlds.flatMap(([n, s]) => Object.keys(s.land).filter((k) => !landKeys.has(k)).map((k) => `${n}: land.${k}`));
    check('digest lists: every top-level key of S (and of S.land) is in DIGEST_KEYS, DIGEST_SKIP or DIGEST_OUT', !loose.length && !looseLand.length, [...loose, ...looseLand].join(', '));
  }

  // ---- 4. fixtures load ----------------------------------------------------------------------------------------------------
  {
    const t4 = Date.now(), names = fs.readdirSync(H.FIX).filter((f) => /^saga-.*\.json\.gz$/.test(f)).sort(), bad = [];
    for (const n of names) {
      try {
        const text = H.fixture(n), w = createSim({ state: text }), once = w.save(), twice = createSim({ state: once }).save();
        // (the world that loaded is the one saved, not a fresh valley: createSim takes empty or missing text for 'start anew')
        const o = JSON.parse(text || 'null'), d40 = /^saga-b\d+-d40\./.test(n);
        if (!o || !(o.t > 6) || w.S.t !== o.t || w.S.seed !== o.seed || (d40 && !(o.seed === 3 && Math.floor(o.t / 24) === 40))) { bad.push(`${n}: did not load as saved (${o ? `seed ${o.seed} hour ${o.t}` : 'no world'}, loaded seed ${w.S.seed} hour ${w.S.t})`); continue; }
        if (once !== twice) { bad.push(`${n}: migrates differently the second time`); continue; }
        const t = w.S.t; w.stepMs(DAYMS); if (!(w.S.t > t) || !w.S.people.length) bad.push(`${n}: did not live the day`);
      } catch (e) { bad.push(`${n}: ${e.message}`); }
    }
    const olds = names.filter((n) => /^saga-b\d+-d40/.test(n)).map((n) => +n.match(/b(\d+)/)[1]);
    check(`fixtures: ${names.length} saved worlds load, migrate once and live a day`, !bad.length && names.length >= 15, bad.join('; ') || `${T.lap(t4)}`);
    check('fixtures: old saves of every build from 13 to 24', [13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24].every((n) => olds.includes(n)), olds.join(' '));
    const y3 = createSim({ state: H.fixture('saga-b24-y3.json.gz') }).S, st = stats.worldStats(y3);
    check('fixtures: the year-3 world has graves, monuments, roads, lamps and two villages', st.graves > 0 && st.monuments > 0 && st.roads > 0 && st.lamps > 0 && st.villages >= 2, `${st.pop} people, ${st.graves} graves, ${st.monuments} monuments, ${st.roads} road tiles, ${st.lamps} lamps, ${st.villages} villages, year ${Math.floor(y3.t / 8760) + 1}`);
    const y10 = createSim({ state: H.fixture('saga-b24-y10.json.gz') }).S, s10 = stats.worldStats(y10);
    check('fixtures: the year-10 world is that world seven years on', Math.floor(y10.t / 8760) + 1 === 10 && y10.seed === y3.seed && s10.graves >= st.graves, `${s10.pop} people, ${s10.villages} villages, ${s10.graves} graves, ${s10.monuments} monuments, ${s10.lamps} lamps`);
  }

  // ---- 5. the ensemble -----------------------------------------------------------------------------------------------------
  {
    const HEAD = ['pop', 'births', 'deaths', 'buildings', 'tales', 'tellings', 'cases', 'outbreaks', 'famineHours', 'worn', 'roads'];
    for (const [set, e] of Object.entries(ens.sets)) {
      const flat = (c) => { const o = { ...c }; for (const [k, v] of Object.entries(c.byCause || {})) o[`deaths:${k}`] = v; return o; }, base = flat(e.base);
      const flatSd = HEAD.filter((k) => !(e.stats[k] && e.stats[k].sd > 0)), out = Object.keys(e.stats).filter((k) => !within(base[k] || 0, e.stats[k]));
      const tails = e.outside || [], judged = out.filter((k) => !tails.includes(k)), show = (k) => `${k} ${base[k] || 0} vs ${e.stats[k].mean}±${e.stats[k].sd} [${e.stats[k].min}..${e.stats[k].max}]`;
      check(`ensemble ${set} (${e.about}): every headline statistic has a spread`, !flatSd.length && e.copies.length === 8, flatSd.length ? `no spread: ${flatSd.join(', ')}` : HEAD.map((k) => `${k} ${e.stats[k].mean}±${e.stats[k].sd}`).join(', '));
      check(`ensemble ${set}: the unperturbed run lies within it on every statistic but the heavy-tailed ones it lists (outside)`, !judged.length && out.length === tails.length, judged.length ? judged.map(show).join('; ') : tails.length ? `outside, as listed: ${tails.map(show).join('; ')}` : `${Object.keys(e.stats).length} statistics`);
      const still = Object.keys(e.stats).filter((k) => !(e.stats[k].sd > 0)); if (still.length) console.log(`     (${set}: no spread, as rare or fixed in a year: ${still.join(', ')})`);
    }
  }

  // ---- 6. C.prof ------------------------------------------------------------------------------------------------------------
  {
    const a = createSim({ seed: 7 }), b = createSim({ seed: 7, prof: true }); for (let d = 0; d < 3; d++) { a.stepMs(DAYMS); b.stepMs(DAYMS); }
    const r = b.C.prof.report(), sum = Object.values(r.ms).reduce((x, y) => x + y, 0);
    check('C.prof: off by default (no profile), and the world with it on is the same world', a.C.prof === null && a.hash() === b.hash() && createSim({ state: b.save() }).hash() === a.hash());
    check('C.prof: the domains add up to the step', Math.abs(sum - r.total) <= 0.05 * r.total, `${sum.toFixed(1)} of ${r.total.toFixed(1)} ms in ${r.steps} steps`);
  }

  await kids;
  // ---- 3. golden points -----------------------------------------------------------------------------------------------------
  for (const [p, pt] of Object.entries(golden.points)) {
    const runs = ['hour', 'minute'].map((s) => { const g = got[`golden ${p} ${s}`]; try { return JSON.parse(g.out.trim().split('\n').pop()); } catch { return { error: g.out.slice(-400) }; } });
    const diff = runs.map((g) => (g.error ? ['error'] : Object.entries(pt.digests).filter(([d, x]) => g.digests[d] !== x).map(([d]) => d)));
    check(`golden ${p} (${pt.about}): ${Object.keys(pt.digests).length} digests stepped an hour at a time`, !diff[0].length, diff[0].length ? `differ at day ${diff[0].join(', ')}${runs[0].error || ''}` : `${got[`golden ${p} hour`].secs.toFixed(0)} s`);
    check(`golden ${p}: and stepped a minute at a time`, !diff[1].length, diff[1].length ? `differ at day ${diff[1].join(', ')}${runs[1].error || ''}` : `${got[`golden ${p} minute`].secs.toFixed(0)} s`);
    if (p === 'G2') check('golden G2: Martinmas\'s cull and the harvest come in its span', runs[0].events && runs[0].events.cull > 0 && runs[0].events.harvest > 0, JSON.stringify(runs[0].events));
    if (p === 'G3') check('golden G3: it crosses the year\'s turn with a birth and a death', runs[0].year && runs[0].year[1] === runs[0].year[0] + 1 && runs[0].births >= 1 && runs[0].deaths >= 1, `years ${runs[0].year}, ${runs[0].births} born, ${runs[0].deaths} died (${JSON.stringify(runs[0].byCause)})`);
  }
  // ---- 6, the bench's part --------------------------------------------------------------------------------------------------
  {
    const out = got.domains.out, rows = {}; for (const l of out.split('\n')) { const m = l.match(/^(\w+)\s+\|\s+([\d.]+) \(([\d.]+)%\)/); if (m) rows[m[1]] = +m[3]; }
    const doms = stats.DOMAINS.filter((d) => !(d in rows)), sum = stats.DOMAINS.reduce((a, d) => a + (rows[d] || 0), 0);
    check('C.prof by domain: the bench prints a share for every domain, and they add up to the step within 5%', got.domains.code === 0 && !doms.length && Math.abs(sum - 100) <= 5, doms.length ? `missing ${doms.join(', ')}` : `${stats.DOMAINS.map((d) => `${d} ${rows[d]}%`).join(', ')} = ${sum.toFixed(1)}% (${got.domains.secs.toFixed(0)} s)`);
  }
  // ---- 7. the dice -----------------------------------------------------------------------------------------------------------
  for (const want of rnds.seeds) {
    const g = got[`rnd ${want.seed}`]; let r = null; try { r = JSON.parse(g.out.trim().split('\n').pop()); } catch { /* reported below */ }
    const first = r ? want.dayHashes.findIndex((h, i) => r.dayHashes[i] !== h) : 0;
    check(`the dice: seed ${want.seed} over ${want.days} days draws as recorded, decision by decision`, r && first < 0 && r.decisions === want.decisions && r.allDraws === want.allDraws, r ? (first < 0 ? `${r.decisions} decisions, ${r.decideDraws} of ${r.allDraws} draws in them (${g.secs.toFixed(0)} s)` : `first differs on day ${first + 1}`) : g.out.slice(-300));
  }
  // ---- 8. the bench seam -----------------------------------------------------------------------------------------------------
  {
    const g = got['hash seam'];
    check('bench seam: --hash-only with opts.prof on: every stride pattern, save and load and fork agree, and equal build 24\'s reference', g.code === 0 && /all stride patterns agree/.test(g.out) && /every checkpoint equals/.test(g.out), g.code === 0 ? `seed 3, 60 days (${g.secs.toFixed(0)} s)` : g.out.split('\n').filter((l) => /DIFF|#/.test(l)).slice(-4).join(' / '));
  }
  // ---- 9. the chain fixture --------------------------------------------------------------------------------------------------
  {
    const w = createSim({ state: H.fixture('saga-chain-b24.json.gz') }), S = w.S, open = S.outbreaks.filter((o) => !o.t1), cases = open.flatMap((o) => (o.cases || []).map((r) => [o, r]));
    const why = (r) => { const e = r[8] && w.C.eventById(r[8]); return !!(r[1] && r[2] && e && e.d && e.d.src && e.d.why && w.C.sickBecause(e)); };
    const bad = cases.filter(([, r]) => !why(r));
    check('chain fixture: an open outbreak, every case with its cause on record', open.length >= 1 && cases.length >= 2 && !bad.length, `${open.length} open (${open.map((o) => `${o.k}, ${o.n} cases`).join('; ')}), ${cases.length - bad.length} of ${cases.length} cases with source, how and a 'because'`);
    const g = got['chain recipe'];
    check('chain fixture: made again from its recipe, byte for byte', g.code === 0 && /^same/m.test(g.out), g.out.trim().split('\n').pop());
  }
  T.done();
})().catch((e) => { console.error(e); process.exit(1); });
function within(x, s) { return !!s && ((x >= s.min && x <= s.max) || Math.abs(x - s.mean) <= 3 * s.sd); }
