// ST2: legends, tales, customs and what to watch (build 32, demo/saga/story.js), on the year-10 and year-3 worlds.
//   node test/saga/ST2.cjs           (a few seconds; SAGA_DIR=<sim folder> to test another copy)
// Everything is checked against the raw record (the tales and their ways, the people's lore, the lines, the villages and
// their customs), read here and not through the module.
// 1. It writes nothing: the save text of each world is the same, character for character, before and after every
//    question below is asked, and so are the dice.
// 2. A legend, for every tale: what really happened is the first way of telling it, and the line it began with is the
//    tale's own; every way is there once, under the way it was changed from, with who changed it, when, what and why;
//    how many tell each way is counted from the living's lore, and the way most tell is the most held; each village
//    that carries it is listed with its count; how it reached a village is the first line that says it reached there
//    (who had it from whom), it began where its line was written, and where no line says, nothing is made up; the
//    lines that name the tale are all of them.
// 3. The tales: every tale in exactly one row; a group holds two or more tales of one kind about the same thing, none
//    from over the hills, and its words say what they share ("The gifts to Sunby").
// 4. The customs: every custom each village keeps is in exactly one row, kept there or gone with an empty village; the
//    villages that keep it are the living ones that have it; it began in the village whose line was written as it
//    began, at that hour; a village that had it from its founders had it before it was founded, one that began it on
//    its own later has its own line; why is what that line was written for.
// 5. What to watch: every tale being told at a fire is listed, by its teller and title; every story listed is of lines
//    written since the hour asked for; the list is by score, and a story's score is its worth, less the older it is.
//    In a world lived on to an evening, a telling is listed first or among the first.
// 6. The same input gives the same output: a second copy of the world answers every question the same.
// 7. The time each question takes on the year-10 world.
const H = require('./harness.cjs');
const T = H.tests('ST2');

(async () => {
  const M = await H.sim();
  const t0 = Date.now();
  const text10 = H.fixture('saga-b24-y10.json.gz'), text3 = H.fixture('saga-b24-y3.json.gz');
  const worlds = [['year 10', M.createSim({ state: text10 }), text10], ['year 3', M.createSim({ state: text3 }), text3]];
  console.log(`(worlds loaded in ${T.lap(t0)})`);
  const before = worlds.map(([, sim]) => [sim.save(), sim.S.rng, sim.S.next, sim.S.events.length]);
  const timings = {};

  for (const [name, sim] of worlds) {
    const S = sim.S, st = sim.story, E = S.events, cal = (t) => sim.calendar(t).label, byId = new Map(E.map((e) => [e.id, e]));
    const vName = (id) => S.villages.find((v) => v.id === id).name, pName = (id) => (sim.person(id) || {}).name;
    const living = S.people.filter((p) => !p.gone && !S.dead[p.id]);

    // ---- 2. legends ------------------------------------------------------------------------------------------------------------
    let t = performance.now(); const L = S.tales.map((tale) => st.legend(tale.id)); if (name === 'year 10') timings.legends = performance.now() - t;
    const bad2 = [], say = (s) => { if (bad2.length < 6) bad2.push(s); };
    let nWays = 0, nReached = 0, nLine = 0, nUnknown = 0;
    S.tales.forEach((tale, k) => {
      const g = L[k], id = tale.id, tag = `${g ? g.title : id}`;
      if (!g || g.id !== id || g.title !== sim.title(tale)) return say(`${tag}: not found by its own id`);
      if (st.legend(-1) !== null) say('a tale that is not there is found');
      // the truth
      const line = tale.far ? null : byId.get(tale.ev) || null;
      if (g.truth.text !== sim.taleText(tale, 0, true)) say(`${tag}: what really happened is not its first way`);
      if ((g.truth.line && g.truth.line.id) !== (line ? line.id : undefined) && !(g.truth.line === null && !line)) say(`${tag}: its line is not the one it began with`);
      if (line && (g.truth.line.text !== line.text || g.truth.line.date !== cal(line.t) || (line.v != null && g.truth.line.village !== vName(line.v)))) say(`${tag}: its line is misquoted`);
      if (g.truth.seen !== tale.seen.length || g.truth.alive.some((x) => !sim.person(x) || S.dead[x])) say(`${tag}: who saw it is wrong`);
      // the ways
      const carriers = living.filter((p) => p.lore && p.lore[id]), held = new Map(); for (const p of carriers) held.set(p.lore[id][0], (held.get(p.lore[id][0]) || 0) + 1);
      if (g.ways.length !== tale.vers.length) say(`${tag}: ${g.ways.length} ways for ${tale.vers.length}`);
      g.ways.forEach((w, i) => {
        const v = tale.vers[i]; nWays++;
        if (w.i !== i || w.from !== (i ? v.from : -1) || (i && w.depth !== g.ways[v.from].depth + 1) || (!i && w.depth !== 0)) say(`${tag}: way ${i} is not under the way it was changed from`);
        if ((w.by ? w.by.id : null) !== (v.by || null) || (w.by && w.by.name !== pName(v.by))) say(`${tag}: way ${i} is not by who changed it`);
        if (w.note !== (v.note || '') || w.why !== (v.why || '') || w.text !== sim.taleText(tale, i, true)) say(`${tag}: way ${i} does not say what was changed`);
        if (w.date !== ((i === 0 && tale.far) || v.why === 'old' ? null : cal(v.t))) say(`${tag}: way ${i} has the wrong day`);
        if (w.held !== (held.get(i) || 0)) say(`${tag}: way ${i} is held by ${w.held}, the lore says ${held.get(i) || 0}`);
        if (!!w.no !== !!v.no || (v.no && (w.no.by.id !== v.no[1] || w.no.t !== v.no[0]))) say(`${tag}: way ${i}'s "it was not so" is wrong`);
        if (w.kids.join() !== tale.vers.map((x, j) => (j && x.from === i ? j : -1)).filter((j) => j > 0).join()) say(`${tag}: way ${i}'s changes are wrong`);
      });
      if (g.told.carriers !== carriers.length || g.told.ways !== held.size) say(`${tag}: ${g.told.carriers} carry it, the lore says ${carriers.length}`);
      const most = Math.max(0, ...held.values());
      if (carriers.length ? !g.told.top || g.told.top.n !== most || held.get(g.told.top.i) !== most || g.told.top.text !== sim.taleText(tale, g.told.top.i) : g.told.top !== null) say(`${tag}: the way most tell it is not the most held`);
      const vs = new Map(); for (const p of carriers) vs.set(p.village, (vs.get(p.village) || 0) + 1);
      if (g.told.villages.length !== vs.size || g.told.villages.some((x) => vs.get(x.v) !== x.n || x.name !== vName(x.v) || x.fire !== ((tale.told && tale.told[x.v]) || 0))) say(`${tag}: the villages that carry it are wrong`);
      // how it reached each village
      const lines = E.filter((e) => e.d && e.d.tale === id);
      if (g.lines.map((x) => x.id).join() !== lines.map((e) => e.id).join()) say(`${tag}: not every line that names it`);
      const firsts = new Map(); for (const e of lines) if (e.type === 'tale' && e.v != null && !firsts.has(e.v)) firsts.set(e.v, e);
      const seenV = new Set();
      for (const r of g.reached) {
        nReached++; if (seenV.has(r.v)) say(`${tag}: ${r.name} is listed twice`); seenV.add(r.v);
        if (r.name !== vName(r.v) || r.n !== (vs.get(r.v) || 0)) say(`${tag}: ${r.name}'s count is wrong`);
        if (r.how === 'here') { if (!line || line.v !== r.v || r.line.id !== line.id || r !== g.reached[0]) say(`${tag}: it is said to begin in ${r.name}, and its line is not of ${r.name}`); }
        else if (r.how === 'line') {
          nLine++; const e = firsts.get(r.v);
          if (!e || r.line.id !== e.id || r.date !== cal(e.t) || (line && line.v === r.v)) say(`${tag}: how it reached ${r.name} is not the first line that says so`);
          else if (/ had it from /.test(e.text) ? r.to.id !== e.who[0] || r.from.id !== e.who[1] : r.from.id !== e.who[0] || r.to !== null) say(`${tag}: who brought it to ${r.name} is wrong`);
        } else if (r.how === 'unknown') { nUnknown++; if (firsts.has(r.v) || r.line || r.from || r.t !== null || !vs.has(r.v)) say(`${tag}: ${r.name} is said to be unknown, and is not`); }
        else say(`${tag}: ${r.name} came "${r.how}"`);
      }
      for (const v of vs.keys()) if (!seenV.has(v)) say(`${tag}: ${vName(v)} carries it and is not listed`);
      for (const v of firsts.keys()) if (!seenV.has(v) && !(line && line.v === v)) say(`${tag}: a line says it reached ${vName(v)}, and it is not listed`);
    });
    T.check(`${name}: a legend for each of the ${S.tales.length} tales: what really happened and its line; all ${nWays} ways, each under the way it was changed from, who, when, what, why and how many tell it so; the way most tell it; how it reached each village (${nReached}: ${nLine} by the lines, ${nUnknown} that no line tells)`,
      !bad2.length && nLine > 0, bad2.join(' | '));

    // ---- 3. tales ------------------------------------------------------------------------------------------------------------
    t = performance.now(); const TL = st.tales(); if (name === 'year 10') timings.tales = performance.now() - t;
    const bad3 = [], ids = TL.tales.map((r) => r.id);
    if (ids.length !== S.tales.length || new Set(ids).size !== ids.length || S.tales.some((x) => !ids.includes(x.id))) bad3.push('not every tale once');
    const inG = new Map(); for (const g of TL.groups) for (const id of g.ids) { if (inG.has(id)) bad3.push(`tale ${id} in two groups`); inG.set(id, g.key); }
    for (const g of TL.groups) {
      const ts = g.ids.map((id) => S.tales.find((x) => x.id === id)), k = ts[0].kind;
      if (g.n !== g.ids.length || g.n < 2 || ts.some((x) => x.far || x.kind !== k) || g.kind !== k) bad3.push(`${g.title}: not all of one kind`);
      if (!['wolfkill', 'starfall', 'rescue', 'healing', 'fire', 'carving'].includes(k) && new Set(ts.map((x) => x.truth.x)).size !== 1) bad3.push(`${g.title}: not about the same thing`);
      if (k === 'gift' && g.title !== `The gifts to ${ts[0].truth.x}`) bad3.push(`${g.title}: wrong words`);
    }
    for (const r of TL.tales) if ((inG.get(r.id) || null) !== r.group) bad3.push(`${r.title}: its group is wrong`);
    for (const r of TL.tales) { const x = S.tales.find((y) => y.id === r.id); if (r.carriers !== living.filter((p) => p.lore && p.lore[x.id]).length || r.title !== sim.title(x)) bad3.push(`${r.title}: its count is wrong`); }
    const gifts = TL.groups.map((g) => `${g.title}: ${g.n}`);
    T.check(`${name}: every tale in exactly one row; ${TL.groups.length} groups, each of two or more tales of one kind about the same thing (${gifts.slice(0, 3).join('; ')})`,
      !bad3.length && (name !== 'year 10' || gifts.includes(`The gifts to Sunby: ${S.tales.filter((x) => x.kind === 'gift' && !x.far && x.truth.x === 'Sunby').length}`)), bad3.slice(0, 5).join(' | '));

    // ---- 4. customs ----------------------------------------------------------------------------------------------------------
    t = performance.now(); const C = st.customs(); if (name === 'year 10') timings.customs = performance.now() - t;
    const bad4 = [], count = new Map();
    for (const c of C) {
      for (const x of [...c.keep, ...c.gone]) { const k = `${x.v}`; count.set(`${k}:${c.key}`, (count.get(`${k}:${c.key}`) || 0) + 1); }
      for (const x of c.keep) { const v = S.villages.find((y) => y.id === x.v); if (!(v.pop > 0)) bad4.push(`${c.text}: kept in an empty ${v.name}`); const has = v.customs.find((y) => y.since === x.t && y.k === c.k); if (!has) bad4.push(`${c.text}: ${v.name} does not keep it`);
        if (x.how === 'founders' && !(x.t < v.founded)) bad4.push(`${c.text}: ${v.name} had it from its founders, after it was founded`);
        if (x.how === 'own' && !(x.line && byId.get(x.line.id) && byId.get(x.line.id).v === v.id)) bad4.push(`${c.text}: ${v.name} began it on its own, with no line of its own`); }
      for (const x of c.gone) { const v = S.villages.find((y) => y.id === x.v); if (v.pop > 0) bad4.push(`${c.text}: ${v.name} is said to be empty`); }
      const b = c.began, bv = S.villages.find((v) => v.id === b.v), own = bv.customs.find((y) => y.since === b.t && y.k === c.k);
      if (!own || b.name !== bv.name || b.date !== cal(b.t)) bad4.push(`${c.text}: it did not begin in ${b.name} then`);
      if (b.line) { const e = byId.get(b.line.id); if (!e || !['custom', 'belief'].includes(e.type) || e.v !== b.v || e.t !== b.t || e.text !== b.line.text) bad4.push(`${c.text}: its line is not the one written as it began`);
        const why = e && e.because.length ? byId.get(e.because[0]) : null; if ((why ? why.id : null) !== (c.why ? c.why.id : null)) bad4.push(`${c.text}: why is not what its line was written for`); }
      else if (c.why) bad4.push(`${c.text}: a why with no line`);
      if (b.line && [...c.keep, ...c.gone].some((x) => x.t < b.t)) bad4.push(`${c.text}: kept somewhere before it began`);
    }
    let all = 0; for (const v of S.villages) all += v.customs.length;
    const total = [...count.values()].reduce((a, n) => a + n, 0);
    T.check(`${name}: one row for each of the ${C.length} customs, sayings and beliefs, holding every one of the ${all} the villages keep exactly once; where and when each began, with its line and why; the villages that keep it now, and how they came to`,
      !bad4.length && total === all && C.length <= all && C.length > 0, bad4.slice(0, 5).join(' | ') || `${total} of ${all}`);

    // ---- 5. watch ------------------------------------------------------------------------------------------------------------
    const checkWatch = (sim2, label) => {
      const S2 = sim2.S, W = sim2.story.watch({ hours: 2 }), from = Math.floor(S2.t - 2), bad = [];
      const tellings = S2.villages.filter((v) => v.telling && v.telling.until > S2.t && sim2.person(v.telling.by) && S2.tales.some((x) => x.id === v.telling.tale));
      for (const v of tellings) { const w = W.find((x) => x.kind === 'telling' && x.v === v.id); const tale = S2.tales.find((x) => x.id === v.telling.tale);
        if (!w || w.text !== `${sim2.person(v.telling.by).name} is telling ${sim2.title(tale)}` || w.who !== v.telling.by || w.until !== v.telling.until) bad.push(`the telling in ${v.name} is not listed as it is`); }
      if (W.filter((x) => x.kind === 'telling').length !== tellings.length) bad.push('a telling listed that is not');
      for (const w of W) if (w.kind !== 'telling') { if (!(w.t >= from) || w.score !== Math.round(w.worth / (1 + Math.max(0, S2.t - w.t)) * 10) / 10 || /\.$/.test(w.text)) bad.push(`"${w.text}" is not of the last two hours, or its score is wrong`); }
      for (let i = 1; i < W.length; i++) if (W[i].score > W[i - 1].score) bad.push('not by score');
      return { W, bad, tellings: tellings.length };
    };
    t = performance.now(); const w0 = checkWatch(sim); if (name === 'year 10') timings.watch = performance.now() - t;
    // a copy lived on to an evening with a tale at a fire (the copy only: the world under test is not touched)
    const copy = M.createSim({ state: sim.save() }); let n = 0; while (!copy.S.villages.some((v) => v.telling && v.telling.until > copy.S.t + 0.02) && n++ < 400) copy.step(300);
    const w1 = checkWatch(copy);
    T.check(`${name}: what to watch lists every tale told at a fire now and every story of the lines since the hour asked for, by score (now: ${w0.W.length}, ${w0.tellings} told; in the evening: ${w1.tellings} told, first "${w1.W[0] && w1.W[0].text}")`,
      !w0.bad.length && !w1.bad.length && w1.tellings > 0 && w1.W.slice(0, 3).some((x) => x.kind === 'telling'), [...w0.bad, ...w1.bad].slice(0, 4).join(' | '));
  }

  // ---- 6. the same input gives the same output -------------------------------------------------------------------------------
  const answers = (sim) => { const st = sim.story; return JSON.stringify([sim.S.tales.map((x) => st.legend(x.id)), st.tales(), st.customs(), st.watch({ hours: 3 })]); };
  for (const [name, sim, text] of worlds) {
    const a = answers(sim), b = answers(M.createSim({ state: text }));
    T.check(`${name}: the same world gives the same answers (a second copy, and the first asked again)`, a === b && a === answers(sim), `${(a.length / 1024).toFixed(0)} KB of answers`);
  }

  // ---- 1. nothing was written ----------------------------------------------------------------------------------------------------
  worlds.forEach(([name, sim], i) => {
    const [text, rng, next, n] = before[i];
    T.check(`${name}: the world is as it was, to the character (save text, dice, next id, lines)`, sim.save() === text && sim.S.rng === rng && sim.S.next === next && sim.S.events.length === n, `${(text.length / 1024).toFixed(0)} KB`);
  });

  // ---- 7. time -------------------------------------------------------------------------------------------------------------------
  const ms = (x) => `${x.toFixed(1)} ms`;
  T.check('year 10: each question is answered in well under a frame\'s worth of patience (every legend 400 ms, the tales 60 ms, the customs 30 ms, what to watch 30 ms)',
    timings.legends < 400 && timings.tales < 60 && timings.customs < 30 && timings.watch < 30, `all legends ${ms(timings.legends)}, tales ${ms(timings.tales)}, customs ${ms(timings.customs)}, watch ${ms(timings.watch)}`);
  console.log(`(ST2 in ${T.lap(t0)})`);
  T.done();
})().catch((e) => { console.error(e); process.exit(1); });
