// ST1: lives, families, villages and places (build 31, demo/saga/story.js), on the year-10 and year-3 worlds. Standalone:
//   node test/saga/ST1.cjs           (a few seconds; SAGA_DIR=<sim folder> to test another copy)
// Everything is checked against the raw record (the lines, the people, the dead, the villages, the head counts), read
// here and not through the module.
// 1. It writes nothing: the save text of each world is the same, character for character, before and after every
//    question below is asked, and so are the dice.
// 2. A life, for every person on record, alive or dead: every line that names them is in exactly one milestone or one
//    routine row, and no row holds a line that does not name them; a routine row's count is the number of its lines, and
//    is the count of that kind of line taken straight from the record; every count in a sentence stands for that many
//    lines; a sentence said to be a line of the record is that line (whole, or from after the person's name), and a made
//    sentence holds no number that is not a count, a span of days between two of its lines, or inside words it takes
//    from a line; a why is a line on the record in the record's words; milestones come in time order.
// 3. What a life says is so, by the people's own records: born to whom and where; each child; whom they wed; for the
//    dead, the cause, who laid them in the ground and the grave; a sickness got over, still on them, or the first of
//    its outbreak; a village that looks to them still; the first party; a founding party.
// 4. A family agrees with the world's records of mother, father, spouse and children, both ways: the person's parents
//    and children are the records', each child's family names the person as a parent, each spouse's family names the
//    person, brothers and sisters name each other, grandparents are the parents' parents, the dead are marked dead with
//    the year they died. A family name lists everyone who bore it, once, tied to the others as the records have them.
// 5. A village's history accounts for every line of that village: each is in exactly one story of its years; its
//    founding is the founding line; whom it looked to is the founding and 'now looks to' lines; its head counts are
//    the world's; the births, deaths and arrivals of a year are that year's lines; its dead are the world's dead of it.
// 6. Pins: every pin has a place inside the land and a story that holds its lines; the lines of a pin lie at it; pins
//    said to be clear of each other are; a crowded pin names a pin it is near; each pinned line is in one pin.
// 7. The same input gives the same output: a second copy of the world answers every question the same.
// 8. The time each question takes on the year-10 world, and that an answer once given is kept.
const H = require('./harness.cjs');
const T = H.tests('ST1');
const DAY = 24, YEAR = 365 * DAY;

(async () => {
  const M = await H.sim();
  const t0 = Date.now();
  const text10 = H.fixture('saga-b24-y10.json.gz'), text3 = H.fixture('saga-b24-y3.json.gz');
  const worlds = [['year 10', M.createSim({ state: text10 }), text10], ['year 3', M.createSim({ state: text3 }), text3]];
  console.log(`(worlds loaded in ${T.lap(t0)})`);
  const before = worlds.map(([, sim]) => [sim.save(), sim.S.rng, sim.S.next, sim.S.events.length]);
  const timings = {};
  const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1), digits = (s) => (s.match(/\d+/g) || []).map(Number);
  const words = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

  for (const [name, sim] of worlds) {
    const S = sim.S, st = sim.story, E = S.events, byId = new Map(E.map((e) => [e.id, e])), cal = (t) => sim.calendar(t);
    const folk = new Map(); for (const p of S.people) folk.set(p.id, p); for (const k in S.dead) folk.set(+k, S.dead[k]);
    const all = [...folk.values()], vById = new Map(S.villages.map((v) => [v.id, v])), vname = (id) => vById.get(id)?.name;
    const isDead = (r) => !!r.dead && !r.left, taleOf = new Set(S.tales.map((t) => t.ev).filter(Boolean));
    T.check(`${name}: sim.story answers life, family, familyName, village, pins and years`, st && ['life', 'family', 'familyName', 'village', 'pins', 'years'].every((k) => typeof st[k] === 'function'));

    // 8. timed first, on a world that has been asked nothing
    if (name === 'year 10') {
      const busiest = all.map((r) => [r.id, E.filter((e) => e.who.includes(r.id)).length]).sort((a, b) => b[1] - a[1])[0];
      let t = performance.now(); st.life(busiest[0]); timings.lifeCold = performance.now() - t; timings.busiest = busiest[1];
      t = performance.now(); for (const r of all) st.life(r.id); timings.lives = performance.now() - t; timings.people = all.length;
      t = performance.now(); for (const r of all) st.family(r.id); timings.families = performance.now() - t;
      t = performance.now(); st.village(S.villages[0].id); timings.villageCold = performance.now() - t;
      t = performance.now(); for (const v of S.villages) st.village(v.id); timings.villages = performance.now() - t;
      t = performance.now(); st.pins('year'); timings.pinsYear = performance.now() - t;
      t = performance.now(); st.pins('all'); timings.pinsAll = performance.now() - t;
      t = performance.now(); st.pins('all'); timings.pinsAgain = performance.now() - t;
    }

    // ---- 2. a life: every line once, counts true, sentences true ---------------------------------------------------------
    // the routine kinds, as the record has them: which row a line of that kind falls in, by the person's part in it
    const ROW = { brawl: () => 'fought', raid: (i) => (i ? 'sawraid' : 'raided'), gift: () => 'carried', tale: (i) => (i ? 'passed' : 'brought'), dispute: (i) => (i ? 'challenged' : 'corrected'), theft: (i) => (i ? 'caught' : 'stole'), rumour: () => 'blamed', truth: (i) => (i ? 'shown' : 'cleared'), plan: () => 'planned', built: () => 'built', sulk: () => 'sulked' };
    const bad2 = [], bad3 = []; let nMs = 0, nRows = 0, nCounts = 0, nQuoted = 0, nMade = 0, nWhy = 0, nLines = 0, most = 0;
    const lives = new Map();
    for (const r of all) {
      const L = st.life(r.id), mine = E.filter((e) => e.who.includes(r.id)), say = (m) => { if (bad2.length < 10) bad2.push(`${r.name} ${r.family}: ${m}`); }, say3 = (m) => { if (bad3.length < 10) bad3.push(`${r.name} ${r.family}: ${m}`); };
      if (!L) { say('has no life'); continue; }
      lives.set(r.id, L); nLines += mine.length; most = Math.max(most, mine.length);
      const seen = new Map(); for (const m of [...L.milestones, ...L.routine]) for (const id of m.ids) seen.set(id, (seen.get(id) || 0) + 1);
      const twice = [...seen.values()].filter((n) => n > 1).length, none = mine.filter((e) => !seen.has(e.id)).length, strange = [...seen.keys()].filter((id) => !byId.has(id) || !byId.get(id).who.includes(r.id)).length;
      if (twice || none || strange || L.lines !== mine.length) say(`${twice} lines in two rows, ${none} in none, ${strange} that do not name them, ${L.lines} lines said for ${mine.length}`);
      if (L.milestones.some((m, i) => i && m.t < L.milestones[i - 1].t)) say('milestones out of time order');
      if (L.dead !== isDead(r) || L.left !== !!r.left || L.name !== r.name || L.family !== r.family || L.bornDate !== (r.born >= 0 ? cal(r.born).label : null) || L.diedDate !== (r.dead ? cal(r.died).label : null) || L.age !== Math.floor(r.age)) say('is not the person on record');
      // routine rows: straight from the record
      const want = new Map(); for (const e of mine) { const f = ROW[e.type]; if (!f || taleOf.has(e.id) || (e.type === 'built' && !/ finished /.test(e.text))) continue; const k = f(e.who.indexOf(r.id)); if (!want.has(k)) want.set(k, []); want.get(k).push(e); }
      if (L.routine.length !== want.size) say(`${L.routine.length} routine rows where the record has ${want.size} kinds`);
      for (const row of L.routine) {
        nRows++;
        const raw = want.get(row.key) || [];
        if (row.n !== row.ids.length || row.n !== raw.length || raw.some((e, i) => e.id !== row.ids[i])) say(`"${row.text}" stands for ${row.ids.length} lines; the record has ${raw.length} of that kind`);
        if (!row.text.includes(words(row.n))) say(`"${row.text}" does not say ${words(row.n)}`);
        if (row.first !== cal(raw[0]?.t).label || row.last !== cal(raw[raw.length - 1]?.t).label) say(`"${row.text}" gives the wrong first or last day`);
        if (row.with) { const by = new Map(); for (const e of raw) for (const x of e.who) if (x !== r.id) by.set(x, (by.get(x) || 0) + 1); const top = Math.max(0, ...by.values()); if (by.get(row.with.id) !== row.with.n || (row.key !== 'sawraid' && row.with.n !== top)) say(`"${row.text}" names ${row.with.name} with ${row.with.n} lines; the commonest has ${top}`); }
        // 'most often X (so many times)': X is the party or village the row gives, with that many of the row's lines
        if (row.where) { const at = row.key === 'carried' ? raw.filter((e) => { const c = byId.get(e.because[0]); return c && c.type === 'famine' && c.v === row.where.v; }).length : raw.filter((e) => e.v === row.where.v).length; if (at !== row.where.n || row.where.name !== vname(row.where.v)) say(`"${row.text}" gives ${row.where.name} ${row.where.n} lines; the record has ${at}`); }
        const mo = /, most often (?:with |by |to |from |through |that of )?(.+?)(?:'s)? \((once|twice|\d+ times)\)/.exec(row.text);
        if (mo) { const x = [row.with, row.where].find((q) => q && q.name === mo[1]); if (!x || words(x.n) !== mo[2] || x.n < 2) say(`"${row.text}" but ${mo[1]} is in ${x ? x.n : 'none'} of its lines`); }
        // where there was only ever the one other, the row names them
        if (['fought', 'sawraid', 'passed', 'corrected', 'challenged', 'stole', 'caught'].includes(row.key)) { const o = new Set(raw.map((e) => (row.key === 'sawraid' ? e.who[0] : e.who.find((x) => x !== r.id))).filter((x) => x != null)); if (o.size === 1 && !row.text.includes(folk.get([...o][0]).name)) say(`"${row.text}" does not name the one other there ever was`); if (o.size > 1 && !mo && new RegExp(`\\b(${[...o].map((x) => folk.get(x).name).join('|')})\\b`).test(row.text)) say(`"${row.text}" names one of ${o.size} as if the only one`); }
        // 'with others' only where every line says there were others; a building is 'finished', which is all the record says of it
        if (row.key === 'built') {
          if (!/^Finished /.test(row.text) || /with others/.test(row.text) !== raw.every((e) => / and (?:\d+|one) others? finished /.test(e.text))) say(`"${row.text}" says more than its lines of who finished it`);
          // what was finished is what the lines name, each kind with its count ("a field", "4 fields and a hut"): a field is no building
          const by = new Map(); for (const e of raw) { const k = (/ finished ((?:an?|the) [a-z ]+?) in /.exec(e.text) || [])[1]; by.set(k, (by.get(k) || 0) + 1); }
          for (const [k, c] of by) { const bare = String(k).replace(/^an? /, ''), pl = bare.replace(/y$/, 'ie') + 's'; if (k === undefined || !(c === 1 && raw.length === 1 ? row.text.includes(k) : by.size === 1 ? row.text.includes(`Finished ${pl}`) : row.text.includes(c === 1 ? k : `${c} ${pl}`))) say(`"${row.text}" does not say that ${c} of its lines finished ${k}`); }
          if (/\bbuilding\b/.test(row.text) && by.size === 1) say(`"${row.text}" calls ${[...by.keys()][0]} a building`);
        }
        if (row.key === 'fought') { const others = new Set(raw.flatMap((e) => e.who).filter((x) => x !== r.id)); const m = / with (\d+) people/.exec(row.text); if (m && +m[1] !== others.size) say(`"${row.text}" but the record has ${others.size} others`); if (!m && others.size > 1) say(`"${row.text}" leaves out that there were ${others.size} others`); }
        if (row.key === 'blamed') { const wrong = raw.filter((e) => e.d && e.d.false).length; if (/every time wrongly|, wrongly\.$/.test(row.text) ? wrong !== raw.length : /wrongly (once|twice|\d+ times)/.test(row.text) ? !row.text.includes(`wrongly ${words(wrong)}`) : wrong !== 0) say(`"${row.text}" but ${wrong} of ${raw.length} were wrong`); }
        if (row.key === 'raided') { const seenN = raw.filter((e) => e.who.length > 1).length; if (/seen every time|and was seen\.$/.test(row.text) ? seenN !== raw.length : /never seen/.test(row.text) ? seenN !== 0 : !row.text.includes(`was seen ${words(seenN)}`)) say(`"${row.text}" but was seen ${seenN} times of ${raw.length}`); }
      }
      // a line of building that finished nothing (the stones set round a first fire) is told in the record's own words
      for (const e of mine) if (e.type === 'built' && !/ finished /.test(e.text) && !taleOf.has(e.id)) { const m = L.milestones.find((x) => x.lead === e.id); if (!m || (m.quoted !== true && m.quoted !== 'tail') || (/ ringed the first fire of /.test(e.text) && m.kind !== 'deed')) say(`"${e.text}" is not told in its own words`); }
      // every sentence: counts, quotes, numbers, why
      for (const m of [...L.milestones, ...L.routine]) {
        const own = new Set(m.ids), sayS = (x) => say3(`"${m.text}" ${x}`), allowed = [];
        if (typeof m.text !== 'string' || !/^\S.*[.”"!?]$/.test(m.text)) sayS('is not a whole sentence');
        if (/->|→|=>|\bundefined\b|\bnull\b|NaN|\bsome(one|body)\b|\[object/.test(m.text) && !m.quoted && !(m.quotes || []).length) sayS('holds a code word or a nameless one');
        for (const c of m.counts) {
          nCounts++;
          if (c.n !== c.ids.length || new Set(c.ids).size !== c.ids.length || c.ids.some((id) => !own.has(id))) sayS(`counts ${c.n} for ${c.ids.length} of its lines`);
          if (!m.text.includes(c.as)) sayS(`does not say '${c.as}'`);
          if (c.per === 'person' && new Set(c.ids.flatMap((id) => byId.get(id).who.filter((x) => x !== r.id))).size !== c.n) sayS('counts people wrongly');
          allowed.push(...digits(c.as));
        }
        for (const k of m.marks) { const a = byId.get(k.from), b = byId.get(k.to); if (k.what !== 'days' || !a || !b || !own.has(k.from) || !own.has(k.to) || Math.round((b.t - a.t) / DAY) !== k.n) sayS(`says ${k.n} days between lines that are not ${k.n} days apart`); allowed.push(k.n); }
        if (m.quoted !== undefined) {
          nMs++;
          const lead = byId.get(m.lead);
          if (m.ids.length && !own.has(m.lead)) sayS('opens a line that is not its own');
          if (!m.ids.length && !(m.also.length && m.also.every((id) => byId.has(id)))) sayS('stands on no line of the record');
          if (m.date !== cal(m.t).label) sayS('gives a date that is not its time');
          if (m.quoted === true) { nQuoted++; if (!lead || lead.text !== m.text) sayS('is said to be a line of the record and is not'); }
          else if (m.quoted === 'tail') { nQuoted++; if (!lead || !lead.text.endsWith(lower(m.text)) || !lead.text.startsWith(r.name) || lead.who[0] !== r.id) sayS('is said to be the end of a line that begins with their name, and is not'); }
          else {
            nMade++;
            let rest = m.text;
            for (const q of m.quotes) { const e = byId.get(q.id); if (!e || !e.text.includes(q.words) || !(own.has(q.id) || m.also.includes(q.id))) sayS(`takes words from a line that does not hold them: ${q.words}`); const i = rest.toLowerCase().indexOf(q.words.toLowerCase()); if (i < 0) sayS(`does not hold the words it takes: ${q.words}`); else rest = rest.slice(0, i) + rest.slice(i + q.words.length); }
            const loose = digits(rest).filter((n) => { const i = allowed.indexOf(n); if (i < 0) return true; allowed.splice(i, 1); return false; });
            if (loose.length) sayS(`holds a number that stands for nothing: ${loose.join(', ')}`);
          }
          if (m.why) { nWhy++; const c = byId.get(m.why.id); if (!c || (c.text !== m.why.text && !(c.d && c.d.why === m.why.text)) || m.why.date !== cal(c.t).label) sayS('gives a why that is not a line of the record in its words'); if (c && own.has(c.id) && m.kind !== 'sick' && m.kind !== 'death') sayS('gives one of its own lines as its why'); }
          if (m.tale) { const t = S.tales.find((x) => x.id === m.tale.id); if (!t || t.ev !== m.lead || sim.title(t) !== m.tale.title) sayS('names a tale its line did not become'); }
        } else {
          const loose = digits(m.text).filter((n) => { const i = allowed.indexOf(n); if (i < 0) return true; allowed.splice(i, 1); return false; });
          if (loose.length) sayS(`holds a number that stands for nothing: ${loose.join(', ')}`);
        }
      }
    }
    T.check(`${name}: every line that names a person is in exactly one milestone or routine row, and every routine count is the record's`, !bad2.length && nRows > 50, bad2.join(' | ') || `${all.length} people, ${nLines} namings (${most} for one person), ${nMs} milestones, ${nRows} routine rows`);
    T.check(`${name}: every sentence of a life is a line of the record or counts the lines it folds`, !bad3.length && nMade > 30 && nQuoted > 30 && nCounts > 50, bad3.join(' | ') || `${nMade} made sentences, ${nQuoted} lines of the record, ${nCounts} counts, ${nWhy} whys`);

    // ---- 3. what a life says is so, by the people's own records ------------------------------------------------------------
    const bad4 = []; let nBorn = 0, nChild = 0, nWed = 0, nDeath = 0, nSick = 0, nFirst = 0, nParty = 0, nHead = 0;
    const v0 = S.villages.find((v) => !v.parent), founding = (vid) => E.find((e) => e.type === 'founding' && e.v === vid);
    for (const r of all) {
      const L = lives.get(r.id); if (!L) continue;
      const say = (m) => { if (bad4.length < 10) bad4.push(`${r.name} ${r.family}: ${m}`); }, mine = E.filter((e) => e.who.includes(r.id)), of = (kind) => L.milestones.filter((m) => m.kind === kind);
      // born: to whom and where
      const birth = mine.find((e) => e.type === 'birth' && r.mother === e.who[0] && Math.abs(r.born - e.t) < DAY), born = of('born');
      if (!!birth !== (born.length === 1)) say(`born rows ${born.length}, birth line ${birth ? 'on record' : 'none'}`);
      if (birth && born[0]) { nBorn++; const b = born[0]; if (b.lead !== birth.id || !b.text.startsWith(`Born in ${vname(birth.v)} to ${folk.get(r.mother).name}`) || (r.father && birth.who.includes(r.father) && !b.text.includes(` and ${folk.get(r.father).name}`))) say(`"${b.text}" is not the birth on record`); if (/first child born/.test(b.text) !== /first child born/.test(birth.text) || /a twin with/.test(b.text) !== /bore twins/.test(birth.text)) say(`"${b.text}" says more or less than its line`); }
      // children: one row for each birth line that names them as a parent, with the children the records give
      const births = mine.filter((e) => e.type === 'birth' && e !== birth), kids = of('child');
      if (births.length !== kids.length) say(`${kids.length} child rows for ${births.length} births`);
      for (const k of kids) { nChild++; const e = byId.get(k.lead), got = all.filter((c) => (c.mother === r.id || c.father === r.id) && e.who.includes(c.id) && Math.abs(c.born - e.t) < DAY); if (!got.length || got.some((c) => !k.text.includes(c.name)) || k.children.length !== got.length) say(`"${k.text}" does not name the children born then`); const other = e.who.find((x) => x !== r.id && !got.some((c) => c.id === x)); if (other && !k.text.includes(folk.get(other).name)) say(`"${k.text}" leaves out the other parent`); if (/^After/.test(k.text) !== (!!r.dead && r.died < e.t)) say(`"${k.text}" is wrong about whether they lived to see it`); }
      // wed
      for (const w of of('wed')) { nWed++; const e = byId.get(w.lead), q = e.who.find((x) => x !== r.id); if (e.type !== 'wedding' || w.spouse !== q || !w.text.startsWith(`Wed ${folk.get(q).name}`)) say(`"${w.text}" is not the wedding on record`); if (/went to live in/.test(w.text) && !(Math.abs(r.joined - e.t) < 1 && w.text.includes(vname(r.village)))) say(`"${w.text}" but they did not join a village that hour`); if (/who came to live in/.test(w.text)) { const p = folk.get(q); if (!(Math.abs(p.joined - e.t) < 1 && w.text.includes(vname(p.village)))) say(`"${w.text}" but the other did not join a village that hour`); } }
      if (of('wed').length !== mine.filter((e) => e.type === 'wedding').length) say('weddings missing');
      // death
      const d = of('death');
      if (isDead(r)) {
        nDeath++;
        const line = mine.find((e) => e.type === 'death' && e.who[0] === r.id), burial = mine.find((e) => e.type === 'burial' && e.who[1] === r.id), grave = S.graves.find((g) => g.who === r.id);
        if (d.length !== 1 || !L.death) say('is dead and has no one death row');
        else {
          const m = d[0];
          if (m.lead !== line.id || L.death.ev !== line.id || L.death.cause !== r.cause || L.death.t !== line.t) say('death row is not the death on record');
          if (/^Died /.test(m.text) && !m.text.startsWith(`Died ${r.cause}, aged `)) say(`"${m.text}" gives another cause than the record's '${r.cause}'`);
          if (!!burial !== /laid (him|her|them) in the ground/.test(m.text) || (burial && (L.death.by !== burial.who[0] || !m.text.includes(`${folk.get(burial.who[0]).name} laid`) || !own(m, burial.id)))) say(`"${m.text}" is wrong about the burial`);
          if (/the first grave in/.test(m.text) !== (!!burial && /the first grave in/.test(burial.text))) say(`"${m.text}" is wrong about the first grave`);
          if ((L.death.grave ? L.death.grave.id : 0) !== (grave ? grave.id : 0)) say('gives the wrong grave');
          if (/falling ill/.test(m.text)) { const ill = m.ids.map((id) => byId.get(id)).find((e) => (e.type === 'ill' || e.type === 'sick') && e.who[0] === r.id); if (!ill || !line.because.some((b) => m.ids.includes(b) && ['ill', 'sick'].includes(byId.get(b).type))) say(`"${m.text}" but the death does not hang on a sickness line of theirs`); }
        }
      } else if (d.length || L.death) say('lives, and has a death row');
      // sickness: every sickness line of theirs is in a sick or a death row; what is said of its end is so
      for (const e of mine) if (['ill', 'sick'].includes(e.type) && !L.milestones.some((m) => (m.kind === 'sick' || m.kind === 'death') && m.ids.includes(e.id))) say('a sickness line is in no sickness row');
      for (const m of of('sick')) {
        nSick++;
        const lines = m.ids.map((id) => byId.get(id)), own1 = lines.filter((e) => e.who[0] === r.id), ob = S.outbreaks.find((o) => o.id === (lines[0].d && lines[0].d.ob));
        if (/is ill with it still/.test(m.text) && !(folk.get(r.id).sick && own1.some((e) => e.id === folk.get(r.id).sick.ev) && !r.dead)) say(`"${m.text}" but they are not ill with it now`);
        if (/got over it/.test(m.text)) { const row = ob && ob.cases ? ob.cases.find((c) => c[0] === r.id && own1.some((e) => e.id === c[8])) : null; if (!((!r.dead && !(r.sick && own1.some((e) => e.id === r.sick.ev))) || (row && row[5] === 1) || (ob && ob.t1 && r.died > ob.t1))) say(`"${m.text}" but the record does not show them over it`); }
        if (/the first/.test(m.text) && !(lines.some((e) => e.who[0] !== r.id && e.who[1] === r.id) || (ob && ob.first === r.id))) say(`"${m.text}" but they were not the first`);
        const k = (own1[0] || lines[0]).d.k, ill = { chill: 'a chill', chest: 'the lung fever', cough: 'the cough', flux: 'the flux', pox: 'the spotted fever', rot: 'wound-rot' }[k]; if (!m.text.includes(ill)) say(`"${m.text}" names another sickness than the line's`);
        if (m.why && m.why.said && !(ob && ob.say && ob.say.text === m.why.said && !!ob.say.right === m.why.right && ob.first === r.id)) say(`"${m.text}" gives a saying that is not the outbreak's`);
      }
      // whom a village looks to still
      for (const m of [...of('founded'), ...of('head')]) { nHead++; const e = byId.get(m.lead), v = vById.get(e.v); if (/ever since|does still/.test(m.text) !== (v.head === r.id && !r.dead)) say(`"${m.text}" is wrong about whether ${v.name} looks to them today`); if (/until (his|her|their) death/.test(m.text) && !r.dead) say(`"${m.text}" of someone alive`); }
      // the first party, and a founding party: said only where the records bear it out
      for (const m of of('came').filter((x) => !x.ids.length)) { nFirst++; const f = founding(v0.id); if (!(r.born < f.t && !mine.some((e) => e.type === 'stranger') && !birth && m.also[0] === f.id && m.text.includes(v0.name))) say(`"${m.text}" but the record does not put them in the first party`); }
      if (r.born < founding(v0.id).t && !mine.some((e) => e.type === 'stranger') && !birth && !of('came').length && !of('founded').some((m) => m.lead === founding(v0.id).id)) say('was of the first party, and no row says how they came');
      for (const m of of('moved').filter((x) => !x.ids.length)) { nParty++; const v = vById.get(r.village), f = founding(v.id); if (!(v.parent && f && Math.abs(r.joined - f.t) < 1 && !r.dead && m.also[0] === f.id && m.text.includes(v.name) && m.text.includes(vname(v.parent)))) say(`"${m.text}" but they did not join ${v.name} at its founding`); }
    }
    function own(m, id) { return m.ids.includes(id); }
    T.check(`${name}: what a life says of birth, children, wedding, death, sickness and leading is what the people's records hold`, !bad4.length && nDeath > 3 && nChild > 10, bad4.join(' | ') || `${nBorn} births, ${nChild} child rows, ${nWed} weddings, ${nDeath} deaths, ${nSick} sicknesses, ${nHead} foundings and headships, ${nFirst} of the first party, ${nParty} of a founding party`);
    T.check(`${name}: nobody of an unknown id has a life or a family`, st.life(999999999) === null && st.family(999999999) === null && st.familyName('No Such Name') === null && st.village(999999999) === null);

    // ---- 4. families, both ways ---------------------------------------------------------------------------------------------
    const bad5 = []; let nKin = 0, nGrand = 0, nSp = 0;
    const ids = (a) => a.map((n) => n.id).sort((x, y) => x - y).join(','), kidsOf = (id) => all.filter((c) => c.mother === id || c.father === id || (folk.get(id).kids || []).includes(c.id)).map((c) => c.id).sort((x, y) => x - y);
    const fams = new Map(); for (const r of all) fams.set(r.id, st.family(r.id));
    const nodeOk = (n) => { const q = folk.get(n.id); return !!q && n.name === q.name && n.family === q.family && n.sex === q.sex && n.bornDate === (q.born >= 0 ? cal(q.born).label : null) && n.dead === isDead(q) && n.left === !!q.left && n.village === q.village && n.place === vname(q.village) && (q.dead ? n.year === cal(q.died).year && n.died === q.died : n.year === null && n.died === null); };
    for (const r of all) {
      const f = fams.get(r.id), say = (m) => { if (bad5.length < 10) bad5.push(`${r.name} ${r.family}: ${m}`); };
      const flat = [f.person, f.mother, f.father, ...f.grandparents, ...f.spouses, ...f.siblings, ...f.children, ...f.children.flatMap((c) => c.children), f.guardian, ...f.wards].filter(Boolean);
      nKin += flat.length - 1;
      if (flat.some((n) => !nodeOk(n))) say('a node is not the person on record');
      if ((f.mother ? f.mother.id : 0) !== (folk.has(r.mother) ? r.mother : 0) || (f.father ? f.father.id : 0) !== (folk.has(r.father) ? r.father : 0)) say('parents are not the record\'s');
      if (ids(f.children) !== kidsOf(r.id).join(',')) say(`children ${ids(f.children)} where the records give ${kidsOf(r.id).join(',')}`);
      for (const c of f.children) { const cf = fams.get(c.id); if ((cf.mother && cf.mother.id) !== r.id && (cf.father && cf.father.id) !== r.id) say(`${c.name} does not name them as a parent`); if (ids(c.children) !== kidsOf(c.id).join(',')) say(`grandchildren through ${c.name} are not the record's`); nGrand += c.children.length; }
      for (const p of [f.mother, f.father]) if (p && !fams.get(p.id).children.some((c) => c.id === r.id)) say(`${p.name} does not list them as a child`);
      const gp = [r.mother, r.father].flatMap((p) => (folk.has(p) ? [folk.get(p).mother, folk.get(p).father] : [])).filter((x) => folk.has(x)).sort((x, y) => x - y).join(',');
      if (ids(f.grandparents) !== gp) say('grandparents are not the parents\' parents');
      // spouse: today's (or the one at death) is there and marked; everyone wed to them names them back
      if (folk.has(r.spouse) && !f.spouses.some((s) => s.id === r.spouse && s.now)) say('the spouse on record is missing');
      if (f.spouses.filter((s) => s.now).length > 1 || f.spouses.some((s) => s.now && s.id !== r.spouse)) say('marks a spouse the record does not');
      for (const s of f.spouses) { nSp++; const q = folk.get(s.id), wed = E.find((e) => e.type === 'wedding' && e.who.includes(r.id) && e.who.includes(s.id)); if (!(r.spouse === s.id || q.spouse === r.id || wed)) say(`${s.name} was never wed to them on record`); if ((s.wed || 0) !== (wed ? wed.id : 0)) say('gives the wrong wedding line'); if (!fams.get(s.id).spouses.some((x) => x.id === r.id)) say(`${s.name} does not name them back`); }
      for (const q of all) if (q.id !== r.id && (q.spouse === r.id || E.some((e) => e.type === 'wedding' && e.who.includes(r.id) && e.who.includes(q.id))) && (q.dead || r.spouse === q.id || E.some((e) => e.type === 'wedding' && e.who.includes(r.id) && e.who.includes(q.id))) && !f.spouses.some((s) => s.id === q.id)) say(`${q.name} was wed to them and is missing`);
      // brothers and sisters: everyone who shares a parent on record, each naming the other; half where they do not share both
      const sib = all.filter((q) => q.id !== r.id && ((r.mother && folk.has(r.mother) && kidsOf(r.mother).includes(q.id)) || (r.father && folk.has(r.father) && kidsOf(r.father).includes(q.id)))).map((q) => q.id).sort((x, y) => x - y).join(',');
      if (ids(f.siblings) !== sib) say('brothers and sisters are not those who share a parent');
      for (const s of f.siblings) { if (!fams.get(s.id).siblings.some((x) => x.id === r.id)) say(`${s.name} does not name them back`); const q = folk.get(s.id); if (s.half !== !(q.mother === r.mother && q.father === r.father)) say('half is wrong'); }
      if ((f.guardian ? f.guardian.id : 0) !== (!r.dead && folk.has(r.guardian) ? r.guardian : 0)) say('guardian is not the record\'s');
      for (const w of f.wards) if (folk.get(w.id).guardian !== r.id) say('a ward is not theirs');
    }
    T.check(`${name}: a family agrees with the records of mother, father, spouse and children, both ways`, !bad5.length && nKin > 50, bad5.join(' | ') || `${all.length} families, ${nKin} kin in all, ${nSp} spouses, ${nGrand} grandchildren, the dead marked with their year`);
    const bad5b = [], famNames = [...new Set(all.map((r) => r.family))]; let bearers = 0;
    for (const fam of famNames) {
      const n = st.familyName(fam), want = all.filter((r) => r.family === fam), say = (m) => { if (bad5b.length < 8) bad5b.push(`${fam}: ${m}`); };
      if (!n || n.n !== want.length || ids(n.people) !== ids(want) || n.living !== want.filter((r) => !r.dead).length || n.dead !== want.filter(isDead).length) { say('does not list everyone who bore the name, once'); continue; }
      bearers += n.n;
      for (const p of n.people) { const r = folk.get(p.id), m = folk.get(r.mother), f = folk.get(r.father); if (!nodeOk(p)) say('a node is not the person on record'); if ((p.by === 'birth') !== !!(m || f)) say(`${p.name}: by ${p.by}`); if (m && !p.how.includes(m.name)) say(`${p.name}: ${p.how} leaves out the mother`); if (f && !p.how.includes(f.name)) say(`${p.name}: ${p.how} leaves out the father`); if (/byname/.test(p.how) && !(f && f.epithet === fam && f.family !== fam)) say(`${p.name}: ${p.how}, but it is no byname of the father's`); const mate = /^(wife|husband|spouse) of (\w+)/.exec(p.how); if (mate && !all.some((q) => q.name === mate[2] && q.family === fam && (q.spouse === r.id || r.spouse === q.id || E.some((e) => e.type === 'wedding' && e.who.includes(r.id) && e.who.includes(q.id))))) say(`${p.name}: ${p.how}, but they were not wed`); }
      if (n.villages.reduce((k, v) => k + v.n, 0) !== n.living) say('the living are not all placed');
    }
    T.check(`${name}: a family name lists everyone who bore it, once, tied as the records have them`, !bad5b.length && bearers === all.length, bad5b.join(' | ') || `${famNames.length} names, ${bearers} bearers`);

    // ---- 5. a village's history accounts for every line of the village ---------------------------------------------------------
    const bad6 = []; let vLines = 0, vStories = 0, vLeft = 0, vOver = 0;
    const idsOf = (s) => (s.under && !s.bundle ? [...s.ids, ...s.under.flatMap(idsOf)] : s.ids);
    for (const v of S.villages) {
      const h = st.village(v.id), say = (m) => { if (bad6.length < 10) bad6.push(`${v.name}: ${m}`); }, mine = E.filter((e) => e.v === v.id), seen = new Map();
      let told = 0;
      for (const y of h.years) {
        // a year's count of lines is of the lines the village wrote in that year of the calendar, whatever story they are in
        // (a story that runs over the new year stands whole under the year it began: its lines are counted where they fall)
        const wrote = mine.filter((e) => cal(e.t).year === y.year).length; let n = 0;
        if (y.lines !== wrote) say(`Year ${y.year} says ${y.lines} lines; the village wrote ${wrote} in that year`);
        y.stories.forEach((s, i) => {
          vStories++; let here = 0;
          for (const id of idsOf(s)) { seen.set(id, (seen.get(id) || 0) + 1); if (byId.get(id).v === v.id) here++; }
          if (here !== s.here) say(`"${s.text}" says ${s.here} lines here for ${here}`);
          if (!s.villages.includes(v.id)) say(`"${s.text}" is not of this village`);
          if (s.year !== y.year) say('a story under the wrong year');
          if (s.own !== (st.where(s).v === v.id || here * 2 >= (s.all || s.n))) say(`"${s.text}" is wrong about whether it is this village's own story`);
          const p = y.stories[i - 1];
          if (p) { const a = [p.last ? 1 : 0, p.own ? 0 : 1], b = [s.last ? 1 : 0, s.own ? 0 : 1]; if (a[0] > b[0] || (a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && s.worth > p.worth)))) say(`Year ${y.year} is not in order (its own stories first, the most worth first, a closing story last)`); }
          n += here;
        });
        told += n; if (n !== wrote) vOver++;
      }
      if (told !== mine.length) say(`its stories stand for ${told} of its ${mine.length} lines`);
      const twice = [...seen.values()].filter((n) => n > 1).length, none = mine.filter((e) => !seen.has(e.id)).length;
      if (twice || none || h.lines !== mine.length || h.years.reduce((n, y) => n + y.lines, 0) !== mine.length) say(`${twice} lines in two stories, ${none} of its lines in none, ${h.lines} lines said for ${mine.length}`);
      if (h.years.some((y, i) => i && y.year >= h.years[i - 1].year)) say('years are not newest first');
      vLines += mine.length;
      // founding, and whom it looked to
      const f = E.find((e) => e.type === 'founding' && e.v === v.id), looks = E.filter((e) => (e.type === 'founding' || e.type === 'head') && e.v === v.id);
      if (!f || h.founded.id !== f.id || h.founded.text !== f.text || h.founded.by !== f.who[0] || h.founded.from !== (v.parent || null) || h.founded.t !== f.t) say('founding is not the founding line');
      // the founding as one story: the story that holds the founding line (and the leaving, where there was one), the very one the years list
      if (h.founded.story && !(idsOf(h.founded.story).includes(f.id) && (!h.founded.led || idsOf(h.founded.story).includes(h.founded.led.id)) && h.years.some((y) => y.stories.some((s) => s.key === h.founded.story.key || (s.under || []).some((c) => c.key === h.founded.story.key))))) say('the founding story is not the story of its founding line');
      if (v.parent && !h.founded.story) say('a village founded from another has no founding story');
      if (h.founded.led && !(byId.get(h.founded.led.id)?.type === 'exodus' && byId.get(h.founded.led.id).v === v.parent && byId.get(h.founded.led.id).text === h.founded.led.text)) say('the leaving is not a leaving from its parent');
      if (h.founded.why && !(byId.get(h.founded.why.id) && [byId.get(h.founded.why.id).text, byId.get(h.founded.why.id).d?.why].includes(h.founded.why.text))) say('the why of its founding is not on record');
      if (h.heads.length !== looks.length || h.heads.some((x, i) => x.ev !== looks[i].id || x.id !== looks[i].who[0] || x.from !== looks[i].t || (i + 1 < looks.length ? x.to !== looks[i + 1].t : false))) say('whom it looked to is not the founding and now-looks-to lines');
      if (h.heads.filter((x) => x.still).length !== (h.heads.length && h.heads[h.heads.length - 1].id === v.head && !folk.get(v.head)?.dead ? 1 : 0) || h.heads.some((x, i) => x.still && i !== h.heads.length - 1)) say('is wrong about whom it looks to today');
      for (const x of h.heads) if (!x.text.includes(v.name) || !x.text.includes(folk.get(x.id).name) || !x.text.includes(x.fromDate)) say(`"${x.text}" does not say who and from when`);
      // head counts, and the year's births, deaths and arrivals
      const col = 2 + S.villages.indexOf(v), rows = S.hist.filter((r) => r[col] != null).map((r) => [r[0], r[col]]);
      if (JSON.stringify(rows) !== JSON.stringify(h.numbers.rows) || h.numbers.now !== v.pop) say('head counts are not the world\'s');
      for (const y of h.numbers.years) {
        const inY = (e) => cal(e.t).year === y.year, raw = (type) => mine.filter((e) => e.type === type && inY(e)).map((e) => e.id).join(','), yr = rows.filter((r) => Math.floor(r[0] / 365) + 1 === y.year && !(r[1] === 0 && r[0] <= Math.floor(h.founded.t / 24)));      // (but for the count of none made on its founding day, before the founders had walked in)
        if (y.births.join(',') !== raw('birth') || y.deaths.join(',') !== raw('death') || y.arrivals.join(',') !== raw('stranger')) say(`Year ${y.year}: births, deaths or arrivals are not the lines'`);
        if (yr.length ? y.first !== yr[0][1] || y.last !== yr[yr.length - 1][1] || y.low !== Math.min(...yr.map((r) => r[1])) || y.high !== Math.max(...yr.map((r) => r[1])) || y.kept !== yr.length || y.firstDay !== yr[0][0] || y.lastDay !== yr[yr.length - 1][0] : y.first !== null || y.kept !== 0) say(`Year ${y.year}: head counts are not the record's`);
        // (a head count is said with the day it was made: the older years keep few counts)
        // those who left to found another village: that village's founding line says how many, and it was founded from here in this year
        for (const k of y.marks) if (k.what === 'left') { vLeft++; const fu = byId.get(k.id), u = vById.get(k.to); if (!fu || !u || fu.type !== 'founding' || fu.v !== k.to || u.parent !== v.id || cal(fu.t).year !== y.year || !fu.text.includes(` led ${k.n} people out of ${v.name}`) || !y.text.includes(`${k.n} left to found ${u.name}`) || !y.left.some((x) => x.to === k.to && x.n === k.n && x.id === k.id)) say(`"${y.text}" is wrong about who left to found a village`); }
        const went = S.villages.filter((u) => u.parent === v.id && founding(u.id) && cal(founding(u.id).t).year === y.year);
        if (went.length !== y.marks.filter((k) => k.what === 'left').length || (went.length > 0) !== /left to found/.test(y.text)) say(`"${y.text}" leaves out those who left to found a village`);
        for (const k of y.marks) if (k.what === 'left') continue; else if (k.on !== cal(k.day * DAY).label.replace(/^Year \d+, /, '') || !(y.text.includes(`${k.n} people on ${k.on}`) || y.text.includes(`${k.n} on ${k.on}`) || y.text.includes(`${k.n} people at the one count kept, on ${k.on}`))) say(`"${y.text}" does not say the count of ${k.n} with its day, ${k.on}`);
        const allowed = [y.year, ...y.counts.flatMap((c) => digits(c.as)), ...y.marks.flatMap((k) => (k.what === 'left' ? [k.n] : [k.n, ...digits(k.on)]))], loose = digits(y.text).filter((n) => { const i = allowed.indexOf(n); if (i < 0) return true; allowed.splice(i, 1); return false; });
        if (loose.length || y.counts.some((c) => c.n !== c.ids.length || !y.text.includes(c.as)) || y.marks.some((k) => k.what !== 'left' && !rows.some((r) => r[0] === k.day && r[1] === k.n))) say(`"${y.text}" holds a number that is not a count of lines or a head count on record`);
        const nb = y.births.length, nd = y.deaths.length; if ((nb > 0) !== /birth/.test(y.text) || (nd > 0) !== /death/.test(y.text) || (y.arrivals.length > 0) !== /strangers/.test(y.text)) say(`"${y.text}" leaves a count out`);
      }
      const dead = Object.values(S.dead).filter((d) => d.village === v.id && !d.left).sort((a, b) => a.died - b.died || a.id - b.id), gone = Object.values(S.dead).filter((d) => d.village === v.id && d.left);
      if (ids(h.dead) !== ids(dead) || h.dead.some((d, i) => d.id !== dead[i].id || d.cause !== dead[i].cause || d.t !== dead[i].died || (d.grave ? d.grave.id : 0) !== (S.graves.find((g) => g.who === d.id)?.id || 0)) || ids(h.gone) !== ids(gone)) say('its dead are not the world\'s dead of it');
      if (ids(h.daughters) !== ids(S.villages.filter((u) => u.parent === v.id))) say('its daughters are not the villages founded from it');
    }
    T.check(`${name}: a village's history accounts for every line of the village, its founding, whom it looked to, its numbers and its dead`, !bad6.length, bad6.join(' | ') || `${S.villages.length} villages, ${vLines} lines in ${vStories} stories; ${vOver} years hold a story that runs over a new year; ${vLeft} leavings to found a village counted`);

    // ---- 6. pins ----------------------------------------------------------------------------------------------------------------
    const bad7 = [], N = S.N, now = cal(S.t); let nPins = 0, nLoose = 0, nFire = 0, nOld = 0; const clearOf = {};
    for (const [label, sp, o] of [['this year', 'year', {}], ['all years', 'all', {}], ['a past year', { year: Math.max(1, now.year - 2) }, {}], ['a week', { from: S.t - 7 * DAY, to: S.t + 1 }, {}], ['this year, wider apart', 'year', { gap: 12 }]]) {
      const res = st.pins(sp, o), gap = o.gap ?? 6, say = (m) => { if (bad7.length < 10) bad7.push(`${label}: ${m}`); }, list = st.stories(sp).stories, keys = new Set(list.map((s) => s.key)), lineIn = new Map();
      clearOf[label] = `${res.clear} of ${res.pins.length}`;
      res.pins.forEach((p, i) => {
        nPins++;
        if (!(p.x >= 0 && p.x <= N && p.z >= 0 && p.z <= N)) say(`a pin at ${p.x}, ${p.z} is off the land`);
        if (!p.story || !keys.has(p.story.key) || p.story.w < 2 || p.text !== p.story.text || p.of !== p.story.n || p.kind !== p.story.kind) say('a pin without its story');
        if (!p.ids.length || p.n !== p.ids.length || p.ids.some((id) => !p.story.ids.includes(id))) say(`"${p.text}" has a pin with lines the story does not hold`);
        const L = p.ids.map((id) => byId.get(id));
        if (p.exact ? L.some((e) => e.x == null || Math.hypot(e.x - p.x, e.z - p.z) > 6) || !L.some((e) => e.x === p.x && e.z === p.z) : p.story.ids.some((id) => byId.get(id).x != null) || !S.villages.some((v) => v.x === p.x && v.z === p.z)) say(`"${p.text}" has a pin that is not where its lines are`);
        // a pin the record gives no spot stands at the fire of the one village the story is of, and names that village: never one village's fire under another's name
        if (!p.exact) { nFire++; const u = vById.get(p.v), w = st.where(p.story).v; if (!u || u.x !== p.x || u.z !== p.z || w !== p.v) say(`"${p.text}" has a pin said to be ${u ? u.name : 'no village'}'s that stands at ${S.villages.find((q) => q.x === p.x && q.z === p.z)?.name}'s fire`); }
        if (p.place) { const q = S.places.find((x) => x.id === p.place.id); if (!q || p.place.named !== (q.t == null || p.t1 >= q.t)) say(`"${p.text}" is wrong about whether ${p.place.name} had its name yet`); if (!p.place.named) nOld++; }
        if (p.exact) for (const id of p.ids) lineIn.set(`${p.story.key}|${id}`, (lineIn.get(`${p.story.key}|${id}`) || 0) + 1);
        if (p.v != null && !vById.has(p.v)) say('a pin of no village'); if (p.place && !S.places.some((q) => q.id === p.place.id && q.name === p.place.name && Math.hypot(q.x - p.x, q.z - p.z) < q.r)) say('a pin in a place it is not in');
        if (p.t0 !== L[0].t || p.t1 !== L[L.length - 1].t || p.date !== cal(p.t1).label || p.rank !== i + 1) say('a pin with the wrong time or rank');
        if (i < res.clear) { if (p.near !== null) say('a clear pin that names a neighbour'); for (let j = 0; j < i; j++) if (Math.hypot(res.pins[j].x - p.x, res.pins[j].z - p.z) < gap) { say(`pins ${j + 1} and ${i + 1} are ${Math.hypot(res.pins[j].x - p.x, res.pins[j].z - p.z).toFixed(1)} m apart`); break; } if (i && p.worth > res.pins[i - 1].worth) say('clear pins not by worth'); }
        else { const q = res.pins.find((x) => x.key === p.near); if (!q || q.rank > res.clear || Math.hypot(q.x - p.x, q.z - p.z) >= gap) say('a crowded pin that is near no clear pin'); }
      });
      if (res.pins.reduce((n, p) => n + p.more, 0) !== res.pins.length - res.clear) say('the pins behind others do not add up');
      if ([...lineIn.values()].some((n) => n > 1)) say('a line in two pins of one story');
      // a story the record gives no spot and no one village is listed, not pinned: every story of weight is the one or the other
      res.unplaced.forEach((u, i) => {
        nLoose++;
        const w = u.story ? st.where(u.story).v : 0, L = u.ids.map((id) => byId.get(id));
        if (!u.story || !keys.has(u.story.key) || u.key !== u.story.key || u.story.w < 2 || u.text !== u.story.text || u.n !== u.ids.length || u.ids.join() !== u.story.ids.join() || u.kind !== u.story.kind) say('a story without a place that is not a story of the span');
        else if (L.some((e) => e.x != null) || (w != null && vById.has(w))) say(`"${u.text}" is listed as having no place, and has one`);
        else if (u.t0 !== L[0].t || u.t1 !== L[L.length - 1].t || u.date !== cal(u.t1).label) say(`"${u.text}" is listed with the wrong time`);
        if (i && u.worth > res.unplaced[i - 1].worth) say('the stories without a place are not by worth');
      });
      for (const s of list) if (s.w >= 2) { const placed = s.ids.filter((id) => byId.get(id).x != null), pinned = res.pins.some((p) => p.story.key === s.key), loose = res.unplaced.some((u) => u.key === s.key); if (pinned === loose) say(`"${s.text}" is ${pinned ? 'both pinned and listed as having no place' : 'neither pinned nor listed as having no place'}`); if (placed.some((id) => !lineIn.has(`${s.key}|${id}`))) say(`"${s.text}" has a placed line in no pin`); }
    }
    T.check(`${name}: every pin has a place inside the land and a story that holds its lines; clear pins are clear of each other`, !bad7.length && nPins > 50, bad7.join(' | ') || `${nPins} pins over five askings, ${nFire} of them at the fire of their story's one village, ${nOld} in a place not yet named, and ${nLoose} stories with no one place listed without a pin; clear of each other: ${Object.entries(clearOf).map(([k, v]) => `${k} ${v}`).join(', ')}`);
    // answers are kept, and do not push out the Chronicle's listings: asked again, the same answer comes back unbuilt
    const y0 = st.stories('year'), one = all[0].id, l0 = st.life(one), f0 = st.family(one), h0 = st.village(S.villages[0].id), p0 = st.pins('year');
    for (const r of all.slice(1, 26)) { st.life(r.id); st.family(r.id); }
    T.check(`${name}: an answer is kept until the record changes (asked again it is the same answer; twenty-five more lives and families push out neither it nor the year's listing)`, st.stories('year') === y0 && st.village(S.villages[0].id) === h0 && st.pins('year') === p0 && st.life(one) === l0 && st.family(one) === f0 && JSON.stringify(st.life(one)) === JSON.stringify(l0) && JSON.stringify(st.family(one)) === JSON.stringify(f0));
    const ys = st.years();
    T.check(`${name}: the years on record hold every line`, ys.length === now.year && ys.reduce((n, y) => n + y.lines, 0) === E.length && ys.every((y, i) => y.year === i + 1 && y.lines === E.filter((e) => cal(e.t).year === y.year).length) && ys[ys.length - 1].now, ys.map((y) => `${y.year}: ${y.lines}`).join(', '));
  }

  // ---- 7. the same input gives the same output ----------------------------------------------------------------------------------
  const answers = (sim) => { const S = sim.S, st = sim.story, ids = [...S.people.map((p) => p.id), ...Object.keys(S.dead).map(Number)]; return JSON.stringify([ids.map((id) => [st.life(id), st.family(id)]), [...new Set(ids.map((id) => sim.person(id).family))].map((f) => st.familyName(f)), S.villages.map((v) => st.village(v.id)), st.pins('year'), st.pins('all'), st.pins({ year: 2 }), st.years()]); };
  for (const [name, sim, text] of worlds) {
    const a = answers(sim), b = answers(M.createSim({ state: text }));
    T.check(`${name}: the same world gives the same answers (a second copy, and the first asked again)`, a === b && a === answers(sim), `${(a.length / 1024).toFixed(0)} KB of answers`);
  }

  // ---- 1. nothing was written ----------------------------------------------------------------------------------------------------
  worlds.forEach(([name, sim], i) => {
    const [text, rng, next, n] = before[i];
    T.check(`${name}: the world is as it was, to the character (save text, dice, next id, lines)`, sim.save() === text && sim.S.rng === rng && sim.S.next === next && sim.S.events.length === n, `${(text.length / 1024).toFixed(0)} KB`);
  });

  // ---- 8. time -------------------------------------------------------------------------------------------------------------------
  const ms = (x) => `${x.toFixed(1)} ms`;
  console.log(`(year 10: the busiest life, ${timings.busiest} lines, cold with the index: ${ms(timings.lifeCold)}; all ${timings.people} lives: ${ms(timings.lives)}; all ${timings.people} families: ${ms(timings.families)}; one village, cold: ${ms(timings.villageCold)}; all five: ${ms(timings.villages)}; pins, this year: ${ms(timings.pinsYear)}; all years: ${ms(timings.pinsAll)}; asked again: ${ms(timings.pinsAgain)})`);
  T.check('year 10: each question is answered in well under a frame\'s worth of patience (a life 60 ms, a village 150 ms, pins 150 ms)', timings.lifeCold < 60 && timings.villageCold < 150 && timings.pinsAll < 150 && timings.pinsAgain < 2, `life ${ms(timings.lifeCold)}, village ${ms(timings.villageCold)}, pins ${ms(timings.pinsAll)}`);
  T.done();
})().catch((e) => { console.error(e); process.exit(1); });
