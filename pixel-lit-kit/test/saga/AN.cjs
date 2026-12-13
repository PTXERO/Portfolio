// AN: the record that lasts (build 48: demo/saga/lore.js seal, demo/saga/story.js annal and annals). About a minute.
//   node test/saga/AN.cjs           (SAGA_DIR=<sim folder> to test another copy)
// 1. The Annals of the ten-year world (test/fixtures/saga-b24-y10.json.gz): one record a year from Year 1 to this one, each
//    named, counted and storied as test/honest.mjs holds it (annal-name, annal-says, annal-stories), read against the
//    year's raw lines.
// 2. Sealed at once (C.seal({ now: true })): the years two years gone are kept as they read just before, their lines are
//    gone and no other line is; nothing but the record changes (the save with the lines, the Annals and what the seal
//    keeps for the living set aside is the same text); every question the pages ask still answers; what mattered in each
//    living person's sealed years is kept in their life; a pair's fight is still counted from their first; the save is
//    smaller. Sealing again does nothing.
// 3. The world lives the same with every line kept: the war world (test/fixtures/saga-b33-war.json.gz, fifteen days from
//    its new year) lived twenty days a day at a time with every line kept (keepYears: Infinity), with the years sealed as
//    the sim does (one year kept), and with two kept, and the third stepped an hour at a time and saved and loaded half
//    way: every life, animal, tree and village the same (the save with the lines, the Annals and S.past set aside), and
//    the lines still on record are the same lines.
// 4. An old save opens: the war world (kept by build 33) seals at its new year with nothing missing.
const H = require('./harness.cjs');
const T = H.tests('AN');
const path = require('path'), { pathToFileURL } = require('url');

(async () => {
  const M = await H.sim(), HON = await import(pathToFileURL(path.join(H.ROOT, 'test/honest.mjs')).href);
  const DAYMS = 24 * M.MS, YEAR = 8760;
  const strip = (text) => { const o = JSON.parse(text); delete o.events; delete o.annals; delete o.past; return JSON.stringify(o); };
  const plain = (a) => JSON.stringify({ ...a, sealed: undefined, now: undefined });
  // ---- 1. the ten-year world's years
  { const t0 = Date.now(), sim = M.createSim({ state: H.fixture('saga-b24-y10.json.gz') }), S = sim.S, w = HON.watch(sim, { hooks: false });
    const A = sim.story.annals(), y1 = sim.calendar().year, bad = [];
    T.check(`ten-year world: one record a year, Year 1 to Year ${y1}`, A.length === y1 && A.every((a, i) => a.y === i + 1 && a.name && a.says), A.map((a) => a.y).join(','));
    for (const a of A) for (const part of ['name', 'says', 'stories']) { const r = w.annalRes(a, S.events.filter((e) => e.t >= (a.y - 1) * YEAR && e.t < a.y * YEAR), A.filter((b) => b.y < a.y), part); if (r) bad.push(`Year ${a.y} ${part}: ${r.join(': ')}`); }
    T.check(`every year's name, counts and stories hold against its lines (${A.map((a) => `${a.y}: ${a.name}`).join('; ')})`, !bad.length, bad.slice(0, 4).join(' | '));
    T.check('Year 5 of the ten-year world is the raiding year', A[4].name === 'the raiding year', A[4].name);
    T.check('a record is small (under 4 KB a year)', A.every((a) => JSON.stringify(a).length < 4096), A.map((a) => JSON.stringify(a).length).join(' '));
    console.log(`  (${T.lap(t0)})`);
  }
  // ---- 2. sealed at once
  { const t0 = Date.now(), text = H.fixture('saga-b24-y10.json.gz'), sim = M.createSim({ state: text }), S = sim.S, st = sim.story, y1 = sim.calendar().year, end = (y1 - 2) * YEAR;
    const before = st.annals().map(plain), save0 = sim.save(), n0 = S.events.length, keep = S.events.filter((e) => e.t >= end).map((e) => e.id).join();
    const lives0 = new Map(S.people.filter((p) => !p.gone).map((p) => [p.id, st.life(p.id).milestones.filter((m) => m.t < end).map((m) => m.text)]));
    const fights0 = new Map(); for (const s of st.stories('year').stories) if (s.kind === 'quarrel' && / fight\.$/.test(s.text)) fights0.set(s.key, s.text);
    sim.C.seal({ now: true });
    const after = st.annals();
    T.check(`sealed: Years 1 to ${y1 - 2} kept, the rest still worked out`, after.filter((a) => a.sealed).length === y1 - 2 && after.length === y1 && S.annals.length === y1 - 2);
    T.check('a sealed year reads as it did just before it was sealed', after.slice(0, y1 - 2).every((a, i) => plain(a) === before[i]));
    T.check(`its lines are gone and no other line is (${n0} lines, ${S.events.length} left)`, S.events.every((e) => e.t >= end) && S.events.map((e) => e.id).join() === keep);
    T.check('nothing but the record changed', strip(sim.save()) === strip(save0));
    const errs = [], ask = (name, f) => { try { f(); } catch (e) { errs.push(`${name}: ${e.message}`); } };
    ask('stories', () => { st.stories('all'); st.stories('year'); st.stories('season'); st.stories('day'); }); ask('digest', () => st.digest(1)); ask('years', () => st.years()); ask('pins', () => st.pins('year'));
    ask('tales', () => st.tales()); ask('customs', () => st.customs()); ask('watch', () => st.watch({ hours: 48 })); ask('annal', () => st.annal(1));
    for (const t of S.tales) ask(`legend ${t.id}`, () => st.legend(t.id));
    for (const id of [...S.people.map((p) => p.id), ...Object.keys(S.dead).map(Number)]) ask(`life ${id}`, () => { st.life(id); st.family(id); });
    for (const v of S.villages) ask(`village ${v.id}`, () => st.village(v.id));
    for (const s of st.stories('all').stories) ask('lines', () => { st.lines(s); st.where(s); });
    T.check('every question the pages ask still answers', !errs.length, errs.slice(0, 3).join(' | '));
    const lost = []; for (const [id, L] of lives0) { const now = st.life(id).milestones.filter((m) => m.t < end).map((m) => m.text); if (now.join('\n') !== L.slice(-16).join('\n')) lost.push(id); }
    T.check(`what mattered in the sealed years of every living person (${lives0.size}) is kept in their life`, !lost.length, lost.slice(0, 5).join(','));
    const counted = [...fights0].filter(([k, t]) => { const s = st.stories('year').stories.find((x) => x.key === k); return s && s.text !== t; });
    T.check(`a pair's fights are still counted from their first (${fights0.size} quarrels of this year)`, !counted.length, counted.slice(0, 2).map(([k, t]) => t).join(' | '));
    const s1 = sim.save().length; T.check(`the save is smaller (${save0.length} to ${s1} bytes)`, s1 < save0.length * 0.9);
    const again = sim.save(); sim.C.seal({ now: true }); T.check('sealing again does nothing', sim.save() === again);
    console.log(`  (${T.lap(t0)})`);
  }
  // ---- 3 and 4. the war world lived on over its new year, every line kept or not
  { const t0 = Date.now(), text = H.fixture('saga-b33-war.json.gz');
    const live = (keepYears, hourly) => {
      let sim = M.createSim({ state: text, keepYears });
      for (let d = 0; d < 20; d++) {
        if (hourly) for (let h = 0; h < 24; h++) sim.stepMs(M.MS); else sim.stepMs(DAYMS);
        if (hourly && d === 10) sim = M.createSim({ state: sim.save(), keepYears });
      }
      return sim;
    };
    const all = live(Infinity), one = live(1), two = live(2, true), y = one.calendar().year;
    T.check(`lived over its new year into Year ${y}; with one year kept, Years 1 to ${y - 2} sealed, with two, to ${y - 3}; with every line, none`, (one.S.annals || []).length === y - 2 && (two.S.annals || []).length === y - 3 && !all.S.annals);
    const a = strip(all.save()), b = strip(one.save()), c = strip(two.save());
    T.check('every life, animal, tree and village the same with every line kept, one year kept and two (stepped by the hour, saved and loaded)', a === b && a === c, `${a.length} ${b.length} ${c.length}`);
    const ids = (sim, from) => sim.S.events.filter((e) => e.t >= from).map((e) => `${e.id}:${e.text}:${e.because.join('.')}`).join('|');
    T.check('the lines still on record are the same lines', ids(one, (y - 2) * YEAR) === ids(all, (y - 2) * YEAR) && ids(two, (y - 3) * YEAR) === ids(all, (y - 3) * YEAR) && one.S.events.every((e) => e.t >= (y - 2) * YEAR));
    const w = HON.watch(one, { hooks: false }), sealedOk = one.S.annals.every((r) => r.name && r.says && r.top.length <= 8);
    T.check('an old save (build 33) seals at its new year: every year it holds has its record', sealedOk && one.S.annals.length === y - 2, one.S.annals.map((r) => `${r.y}: ${r.name}`).join('; '));
    console.log(`  (${T.lap(t0)}; save ${all.save().length} with every line, ${one.save().length} sealed)`);
  }
  T.done();
})().catch((e) => { console.error(e); process.exit(1); });
