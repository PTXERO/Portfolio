// ST3: wars (build 33, demo/saga/town.js and demo/saga/story.js), on the war world (test/fixtures/saga-b33-war.json.gz:
// the year-10 world with two villages set at odds and one's store emptied, lived on 120 days by build 33: a war begun by
// raids, its watch, and its ending) and on any other world named (ST3_WORLDS=<file.json.gz>,...).
//   node test/saga/ST3.cjs           (a few seconds; SAGA_DIR=<sim folder> to test another copy)
// Everything is checked against the raw record (S.wars, the lines, the dead), read here and not through the module.
// 1. The record: each war hangs on two raids between its two villages no more than thirty days apart, the first by the
//    side said to begin it, and its line hangs on both; every raid and blow between their people while it lasted carries
//    its mark, and no raid between them while it lasted is left without it; its raid counts are its raid lines; an ended
//    war has its ending line, of the kind kept, and an open one none.
// 2. The Chronicle: each war is one story, and that story's lines are exactly the lines marked with it; its sentence says
//    how it began (who raided whom first, "going hungry" when the first raid hung on that village's hunger), how many
//    times each side raided the other and how many times their people came to blows, and how it ended, for the reason
//    on record (an offer of peace, carried by whom from where; peace made; one side gone; too few grown people left; the
//    grudge let go so many days after the last harm); "still going on" exactly when it is.
// 3. Villages: each village's page lists each war it was in, with the other side, when it began and ended, how it ended,
//    and its raids each way, as the record has them.
// 4. Lives: everyone named in a war's lines has one milestone for that war, standing for exactly the lines of it that
//    name them, and saying how many times they took food, saw raiders at the store, came to blows, and whether they
//    carried the offer that ended it.
// 5. It writes nothing: the save text, the dice, the next id and the lines are as they were.
const H = require('./harness.cjs');
const T = H.tests('ST3');
const fs = require('fs'), zlib = require('zlib');

(async () => {
  const M = await H.sim();
  const t0 = Date.now();
  const files = [['the war world', () => H.fixture('saga-b33-war.json.gz')], ...(process.env.ST3_WORLDS || '').split(',').filter(Boolean).map((f) => [f, () => zlib.gunzipSync(fs.readFileSync(f)).toString('utf8')])];
  let wars = 0, ends = new Set();
  for (const [name, read] of files) {
    const text = read(), sim = M.createSim({ state: text }), S = sim.S, st = sim.story, E = S.events, byId = new Map(E.map((e) => [e.id, e]));
    const before = [sim.save(), S.rng, S.next, E.length];
    const vName = (id) => S.villages.find((v) => v.id === id)?.name, pName = (id) => (sim.person(id) || S.dead[id] || {}).name;
    const fromOf = (e) => (e.d && e.d.from != null ? e.d.from : byId.get(e.because[0])?.v);
    const W = S.wars || [];
    T.check(`${name}: there are wars to read (${W.length}; ${W.filter((w) => w.t1).length} ended)`, W.length > 0);
    wars += W.length;
    const all = st.stories('all').stories, flat = []; const walk = (L) => { for (const s of L) { flat.push(s); if (s.under) walk(s.under); } }; walk(all);
    const bad1 = [], bad2 = [], bad3 = [], bad4 = [], say = (b, s) => { if (b.length < 6) b.push(s); };
    for (const w of W) {
      const A = vName(w.a), B = vName(w.b), tag = `${A}-${B} #${w.id}`, mark = E.filter((e) => e.d && e.d.war === w.id);
      // ---- 1. the record
      const wl = byId.get(w.ev), r1 = byId.get(w.cause), r2 = wl && byId.get(wl.because[1]);
      if (!wl || wl.type !== 'war' || !r1 || !r2 || r1.type !== 'raid' || r2.type !== 'raid' || wl.because[0] !== r1.id) { say(bad1, `${tag}: its line does not hang on two raids`); continue; }
      const pair = (e) => [fromOf(e), e.v].sort().join('-'), want = [w.a, w.b].sort().join('-');
      if (pair(r1) !== want || pair(r2) !== want || fromOf(r1) !== w.a || r2.t - r1.t > 30 * 24) say(bad1, `${tag}: the raids that began it are not between them, first by ${A}, within thirty days`);
      const raids = mark.filter((e) => e.type === 'raid'), brawls = mark.filter((e) => e.type === 'brawl');
      if (raids.filter((e) => fromOf(e) === w.a).length !== w.raids[0] || raids.filter((e) => fromOf(e) === w.b).length !== w.raids[1]) say(bad1, `${tag}: raids kept ${w.raids} against ${raids.length} lines`);
      const until = w.t1 || Infinity, loose = E.filter((e) => e.type === 'raid' && e.t >= wl.t && e.t <= until && pair(e) === want && !(e.d && e.d.war === w.id));
      if (loose.length) say(bad1, `${tag}: ${loose.length} raids between them while it lasted are not marked with it`);
      const endE = w.endEv ? byId.get(w.endEv) : null;
      if (w.t1 && (!endE || !endE.d || endE.d.war !== w.id || endE.d.end !== w.end || endE.t !== w.t1)) say(bad1, `${tag}: ended (${w.end}) with no ending line of that kind`);
      if (!w.t1 && mark.some((e) => e.type === 'warend' || e.type === 'peace')) say(bad1, `${tag}: still going on, with an ending line`);
      if (w.t1) ends.add(w.end);
      // ---- 2. the Chronicle
      const s = flat.find((x) => x.key === `war:${w.id}`);
      if (!s) { say(bad2, `${tag}: no story`); continue; }
      const ids = st.lines(s).map((e) => e.id).join(','), wantIds = mark.map((e) => e.id).join(',');
      if (ids !== wantIds) say(bad2, `${tag}: the story stands for ${ids}, its lines are ${wantIds}`);
      const famine = byId.get(r1.because[0]), hungry = !!famine && famine.type === 'famine';
      const n = (k) => (k === 1 ? 'once' : k === 2 ? 'twice' : `${k} times`);
      let wantT = `${A} and ${B} ${w.t1 ? 'were' : 'are'} at war${endE ? ` for ${Math.round((endE.t - wl.t) / 24)} days` : ''}: it began when ${A}'s people${hungry ? ', going hungry,' : ''} took food from ${B}'s store by night`;
      const parts = [], Ra = raids.filter((e) => fromOf(e) === w.a), Rb = raids.filter((e) => fromOf(e) === w.b);
      if (Ra.length) parts.push(`${A}'s people raided ${B}'s store ${n(Ra.length)}`);
      if (Rb.length) parts.push(`${B}'s people raided ${A}'s ${n(Rb.length)}`);
      if (brawls.length) parts.push(`their people came to blows ${n(brawls.length)}`);
      if (parts.length) wantT += `; ${parts.length < 2 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`}`;
      const dead = E.filter((e) => e.type === 'death' && e.because.some((b) => mark.some((x) => x.id === b)));
      if (dead.length) wantT += `; ${dead.length < 2 ? pName(dead[0].who[0]) : `${dead.slice(0, -1).map((e) => pName(e.who[0])).join(', ')} and ${pName(dead[dead.length - 1].who[0])}`} died of wounds taken in it`;
      if (endE) {
        const by = endE.who[0], from = endE.v === w.a ? B : A, to = vName(endE.v);
        wantT += w.end === 'peace' ? (by ? `. It ended when ${pName(by)} carried food from ${from} to ${to}'s store as an offer of peace, and it was taken` : '. It ended when they made their peace')
          : w.end === 'gone' ? `. It ended when nobody was left in ${to}` : w.end === 'weak' ? `. It ended when ${to} had too few grown people left to raid or to keep watch`
            : `. It ended when the grudge was let go, ${endE.d.days} days after the last raid or blow between them`;
      }
      wantT += '.';
      if (s.text !== wantT) say(bad2, `${tag}: "${s.text}" where the record says "${wantT}"`);
      if (!!s.open !== !w.t1) say(bad2, `${tag}: ${s.open ? 'still going on' : 'over'} in the Chronicle, ${w.t1 ? 'over' : 'going on'} on record`);
      // ---- 3. villages
      for (const [vid, k] of [[w.a, 0], [w.b, 1]]) {
        const H2 = st.village(vid), x = H2 && H2.wars.find((y) => y.id === w.id), other = k ? w.a : w.b;
        if (!x) { say(bad3, `${tag}: not on ${vName(vid)}'s page`); continue; }
        if (x.with !== other || x.withName !== vName(other) || x.began !== w.t || x.ended !== (w.t1 || null) || x.end !== (w.end || null) || x.raided !== (k ? Rb : Ra).length || x.raidedBy !== (k ? Ra : Rb).length || x.text !== s.text || x.endText !== (endE ? endE.text : null))
          say(bad3, `${tag} on ${vName(vid)}'s page: ${JSON.stringify(x)}`);
      }
      // ---- 4. lives
      const named = new Set(mark.flatMap((e) => e.who));
      for (const id of named) {
        const life = st.life(id); if (!life) { say(bad4, `${tag}: no life for #${id}`); continue; }
        const ms = life.milestones.filter((m) => m.kind === 'war' && m.war === w.id);
        const mine = mark.filter((e) => e.who.includes(id)), took = mine.filter((e) => e.type === 'raid' && e.who[0] === id), saw = mine.filter((e) => e.type === 'raid' && e.who[0] !== id), fought = mine.filter((e) => e.type === 'brawl'), offered = mine.filter((e) => e.type === 'peace' && e.who[0] === id);
        if (ms.length !== 1) { say(bad4, `${tag}: ${pName(id)} has ${ms.length} milestones for it`); continue; }
        const m = ms[0], p = [];
        if (took.length) { const to = new Set(took.map((e) => e.v)); p.push(`took food from ${to.size === 1 ? `${vName([...to][0])}'s store` : 'their stores'} by night ${n(took.length)}`); }
        if (saw.length) p.push(`saw raiders at the store ${n(saw.length)}`);
        if (fought.length) p.push(`came to blows ${n(fought.length)}`);
        if (offered.length) p.push('carried the offer of peace that ended it');
        if (!p.length) p.push('was named in it');
        const l = p.length < 2 ? p[0] : `${p.slice(0, -1).join(', ')} and ${p[p.length - 1]}`, wantM = `${l.charAt(0).toUpperCase()}${l.slice(1)}, in the war between ${A} and ${B}.`;
        if (m.ids.join(',') !== mine.map((e) => e.id).join(',') || m.text !== wantM) say(bad4, `${tag}: ${pName(id)}: "${m.text}" for ${m.ids} where the record says "${wantM}" for ${mine.map((e) => e.id)}`);
      }
    }
    T.check(`${name}: each war hangs on two raids between its villages within thirty days, carries every raid and blow between them while it lasted, and has its ending line exactly when it is over`, !bad1.length, bad1.join(' | '));
    T.check(`${name}: each war is one story of exactly its lines, saying how it began, the raids each way, the blows, the dead and how it ended, as the record has them`, !bad2.length, bad2.join(' | '));
    T.check(`${name}: each village's page lists its wars, the other side, when, how they ended and the raids each way`, !bad3.length, bad3.join(' | '));
    T.check(`${name}: everyone named in a war has one milestone for it, of exactly the lines that name them, saying what they did in it`, !bad4.length, bad4.join(' | '));
    const [t1, rng, next, nE] = before;
    T.check(`${name}: the world is as it was, to the character (save text, dice, next id, lines)`, sim.save() === t1 && S.rng === rng && S.next === next && S.events.length === nE);
  }
  T.check(`wars read: ${wars}, endings seen: ${[...ends].join(', ') || 'none'}`, wars > 0);
  console.log(`(ST3 in ${T.lap(t0)})`);
  T.done();
})().catch((e) => { console.error(e); process.exit(1); });
