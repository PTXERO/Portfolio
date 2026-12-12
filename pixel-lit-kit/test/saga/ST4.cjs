// ST4: courtship (build 34, demo/saga/town.js, demo/saga/sim.js and demo/saga/story.js), on the courting world
// (test/fixtures/saga-b34-court.json.gz: the year-10 world lived on a day at a time by build 34, with courtships begun,
// faded and ended in weddings) and on any other world named (ST4_WORLDS=<file.json.gz>,...).
//   node test/saga/ST4.cjs           (a few seconds; SAGA_DIR=<sim folder> to test another copy)
// Everything is checked against the raw record (S.courts, the lines, the people, the dead), read here and not through
// the module, and the words are worked out here again from the record's counts.
// 1. The record: each courtship has its line, of its two, at the hour it began, saying what they came to like each
//    other over as its counts have it (the commonest place their fond talks were had, the next if had twice or more,
//    and whoever saw to the other, ill or hurt); an ended one has the line that ended it, at that hour, of the kind kept
//    (a wedding hanging on its line, or a line that ends it for its reason), and an open one none; the living courting
//    are marked so (p.court) exactly while it is open; every wedding lived by build 34 hangs on a courtship of that pair,
//    after two walks out together or more.
// 2. The Chronicle: each courtship is one story of exactly its lines (its line, the line that ended it, the wedding that
//    came of it), whose sentence says how many days they walked out, what they came to like each other over and how it
//    ended, as the record has them; still going on exactly when it is.
// 3. Lives: both of the two have a milestone for its line, and for the line that ended it, saying whom they walked out
//    with and why; a wedding stays one milestone.
// 4. The card's question (courting): for both of an open courtship, the other, when it began, the reason in its line's
//    words and the walks as kept; nobody else is said to be courting.
// 5. It writes nothing: the save text, the dice, the next id and the lines are as they were.
const H = require('./harness.cjs');
const T = H.tests('ST4');
const fs = require('fs'), zlib = require('zlib');

const PLACE = ['working side by side', 'sitting at the fire', 'over a tale told at the fire'];
function words(w, A, B) {
  const c = [w.w, w.f, w.t], o = [0, 1, 2].filter((i) => c[i] > 0).sort((x, y) => c[y] - c[x] || x - y);
  const how = (o.length > 1 && c[o[1]] >= 2 ? o.slice(0, 2) : o.slice(0, 1)).map((i) => PLACE[i]), she = (x) => (x.sex === 'f' ? 'she' : 'he'), kind = [];
  if (w.kb > 0) kind.push(`${A.name} saw to ${B.name} when ${she(B)} was ill or hurt`);
  if (w.ka > 0) kind.push(`${B.name} saw to ${A.name} when ${she(A)} was ill or hurt`);
  return `they came to like each other ${how.length ? how.join(' and ') : 'talking together'}${kind.length ? `, and ${kind.join(', and ')}` : ''}`;
}

(async () => {
  const M = await H.sim();
  const t0 = Date.now();
  const files = [['the courting world', () => H.fixture('saga-b34-court.json.gz')], ...(process.env.ST4_WORLDS || '').split(',').filter(Boolean).map((f) => [f, () => zlib.gunzipSync(fs.readFileSync(f)).toString('utf8')])];
  let courts = 0; const ends = new Map();
  for (const [name, read] of files) {
    const text = read(), sim = M.createSim({ state: text }), S = sim.S, st = sim.story, E = S.events, byId = new Map(E.map((e) => [e.id, e]));
    const before = [sim.save(), S.rng, S.next, E.length];
    const anyone = (id) => sim.person(id) || S.dead[id] || null, nm = (x) => (x.epithet ? `${x.name} ${x.epithet}` : x.name);
    const K = S.courts || [];
    T.check(`${name}: there are courtships to read (${K.length}; ${K.filter((c) => c.end === 'wed').length} wed, ${K.filter((c) => c.t1 && c.end !== 'wed').length} faded or ended, ${K.filter((c) => !c.t1).length} going on)`, K.length > 0 && K.some((c) => c.end === 'wed') && K.some((c) => c.t1 && c.end !== 'wed'));
    courts += K.length;
    const all = st.stories('all').stories, flat = []; const walk = (L) => { for (const s of L) { flat.push(s); if (s.under) walk(s.under); } }; walk(all);
    const bad1 = [], bad2 = [], bad3 = [], bad4 = [], say = (b, s) => { if (b.length < 6) b.push(s); };
    for (const c of K) {
      const A = anyone(c.a), B = anyone(c.b), tag = `${A ? A.name : '?'} and ${B ? B.name : '?'} #${c.id}`, mark = E.filter((e) => e.d && e.d.court === c.id);
      if (c.t1) ends.set(c.end, (ends.get(c.end) || 0) + 1);
      // ---- 1. the record
      const bl = byId.get(c.ev);
      if (!A || !B || !bl || bl.type !== 'court' || bl.t !== c.t || bl.who.join() !== `${c.a},${c.b}`) { say(bad1, `${tag}: no line of its beginning`); continue; }
      const want = `${nm(A)} and ${nm(B)} have begun walking out together: ${words(c.why, A, B)}.`;
      if (bl.text !== want) say(bad1, `${tag}: "${bl.text}" where its counts say "${want}"`);
      const endE = c.endEv ? byId.get(c.endEv) : null;
      if (c.t1) {
        if (!endE || endE.t !== c.t1 || !endE.d || endE.d.court !== c.id) say(bad1, `${tag}: ended (${c.end}) with no line of it`);
        else if (c.end === 'wed' ? endE.type !== 'wedding' || !endE.because.includes(c.ev) || c.walks < 2 : endE.type !== 'courtend' || endE.d.end !== c.end) say(bad1, `${tag}: ended (${c.end}) by "${endE.text}"`);
        else if (c.end !== 'wed' && !endE.text.startsWith(`${nm(A)} and ${nm(B)} are no longer walking out together: `)) say(bad1, `${tag}: "${endE.text}"`);
      } else if (mark.some((e) => e.type !== 'court')) say(bad1, `${tag}: still going on, with a line that ended it`);
      for (const x of [A, B]) { const living = S.people.find((q) => q.id === x.id && !q.gone); if (living && (living.court === c.id) !== !c.t1) say(bad1, `${tag}: ${x.name} is ${living.court === c.id ? '' : 'not '}marked as courting`); }
      // ---- 2. the Chronicle
      const s = flat.find((x) => x.key === `court:${c.id}`);
      if (!s) { say(bad2, `${tag}: no story`); continue; }
      const ids = st.lines(s).map((e) => e.id).join(','), wantIds = mark.map((e) => e.id).join(',');
      if (ids !== wantIds) say(bad2, `${tag}: the story stands for ${ids}, its lines are ${wantIds}`);
      let wantT;
      if (!endE) wantT = bl.text;
      else {
        const why = words(c.why, A, B).replace(/^they came to /, 'they had come to '), days = Math.round((endE.t - bl.t) / 24);
        if (c.end === 'wed') wantT = `${A.name} and ${B.name} walked out together for ${days} days and were wed: ${why}.`;
        else {
          const r = endE.text.slice(endE.text.indexOf(': ') + 2, -1).replace(/ has cooled toward /, ' cooled toward ').replace(/ has died$/, ' died').replace(/ has left the valley$/, ' left the valley').replace(/ has gone to live in /, ' went to live in ').replace(/^\d+ days have gone by without their walking out$/, 'they stopped walking out');
          wantT = `${A.name} and ${B.name} walked out together for ${days} days, until ${r}: ${why}.`;
        }
      }
      if (s.text !== wantT) say(bad2, `${tag}: "${s.text}" where the record says "${wantT}"`);
      if (!!s.open !== !c.t1) say(bad2, `${tag}: ${s.open ? 'going on' : 'over'} in the Chronicle, ${c.t1 ? 'over' : 'going on'} on record`);
      // ---- 3. lives
      for (const x of [A, B]) {
        const life = st.life(x.id), y = x === A ? B : A; if (!life) { say(bad3, `${tag}: no life for ${x.name}`); continue; }
        for (const e of [bl, ...(endE && endE.type === 'courtend' ? [endE] : [])]) {
          const ms = life.milestones.filter((m) => m.kind === 'court' && m.ids.includes(e.id)), r = e.text.slice(e.text.indexOf(': ') + 2, -1);
          const wantM = `${e.type === 'court' ? 'Began walking out with' : 'Stopped walking out with'} ${y.name}: ${r}.`;
          if (ms.length !== 1 || ms[0].text !== wantM || ms[0].ids.length !== 1) say(bad3, `${tag}: ${x.name}: ${ms.map((m) => `"${m.text}"`).join(', ') || 'no milestone'} for line ${e.id}, where the record says "${wantM}"`);
        }
        if (endE && endE.type === 'wedding' && life.milestones.filter((m) => m.kind === 'wed' && m.ids.includes(endE.id)).length !== 1) say(bad3, `${tag}: ${x.name}: the wedding is not one milestone`);
      }
      // ---- 4. the card's question
      for (const x of [A, B]) {
        const k = st.courting(x.id), y = x === A ? B : A, living = S.people.some((q) => q.id === x.id && !q.gone);
        if (!c.t1 && living) { if (!k || k.id !== c.id || k.with !== y.id || k.since !== c.t || k.walks !== c.walks || k.why !== bl.text.slice(bl.text.indexOf(': ') + 2, -1)) say(bad4, `${tag}: ${x.name}'s card: ${JSON.stringify(k)}`); }
        else if (k && k.id === c.id) say(bad4, `${tag}: ${x.name}'s card says courting, on record it is over`);
      }
    }
    const lived = E.filter((e) => e.type === 'wedding' && !(e.d && e.d.court) && e.t > (S.courts && S.courts.length ? Math.min(...S.courts.map((c) => c.t)) : Infinity));
    if (lived.length) say(bad1, `${lived.length} weddings since the first courtship hang on none: ${lived.map((e) => e.text).join(' / ')}`);
    const others = S.people.filter((p) => !p.gone && st.courting(p.id) && !K.some((c) => !c.t1 && (c.a === p.id || c.b === p.id)));
    if (others.length) say(bad4, `${others.map((p) => p.name).join(', ')} said to be courting with no open courtship`);
    T.check(`${name}: each courtship has its line saying what the two came to like each other over as its counts have it, and its ending line exactly when it is over; every wedding hangs on one`, !bad1.length, bad1.join(' | '));
    T.check(`${name}: each courtship is one story of exactly its lines, saying how long they walked out, why and how it ended`, !bad2.length, bad2.join(' | '));
    T.check(`${name}: both of the two have a milestone for its line and for the line that ended it, and a wedding stays one`, !bad3.length, bad3.join(' | '));
    T.check(`${name}: the card's question names the other, the day it began, the reason and the walks for both of every open courtship, and for nobody else`, !bad4.length, bad4.join(' | '));
    const [t1, rng, next, nE] = before;
    T.check(`${name}: the world is as it was, to the character (save text, dice, next id, lines)`, sim.save() === t1 && S.rng === rng && S.next === next && S.events.length === nE);
  }
  T.check(`courtships read: ${courts}, endings seen: ${[...ends].map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}`, courts > 0);
  console.log(`(ST4 in ${T.lap(t0)})`);
  T.done();
})().catch((e) => { console.error(e); process.exit(1); });
