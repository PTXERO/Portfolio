// ST0: the record read as stories (build 29, demo/saga/story.js), on the year-10 and year-3 worlds. Standalone:
//   node test/saga/ST0.cjs           (a few seconds; SAGA_DIR=<sim folder> to test another copy)
// 1. It writes nothing: the save text of each world is the same, character for character, before and after every
//    question below is asked, and so are the dice.
// 2. Every line of a span belongs to exactly one story (the day, the season, the year, all years, one past year, the
//    lines since an event, a week).
// 3. Every sentence is true to the lines it folds. A sentence that is a line of the record is that line, word for
//    word, and one of the story's own. In a made sentence every count is the number of lines it stands for (and they
//    are lines of the kind it names, the story's own unless it says it reaches back), every other number is the whole
//    days between two of its lines, and no number stands in it unaccounted for. The counts of the main kinds are
//    counted again straight from the raw lines: a village's hungers and the food carried to it, a pair's fights in the
//    span and before it, raids by the two villages, blame and truth in a village.
// 4. A why names a cause that is on the record and of another kind: an event that is not one of the story's lines and
//    not the kind of any of them (for a sickness, the outbreak's own recorded cause), in the record's words, and marked
//    long-standing exactly when it is more than a year older than the story.
// 5. The default view of 'This year' (stories with a line of weight 2 or more): no sentence twice, and no one kind more
//    than a third of the top twenty by worth. The numbers are printed; a threshold that fails is a failure, not tuned.
// 6. A listing tidied (fold, lesser): no story and no line is lost or told twice; a story put under another is one the
//    record ties to it (a tale to the very line it tells of, a death to the outbreak it came of, which then names the dead); a
//    story made of others counts their pairs, tales and lines truly. The digest is the tidied listing's five of most
//    worth and a true count of the rest; headlines, the rest and the small talk left out add up to every line since the
//    mark; a headline whose why is a line of another headline says which.
// 7. The same input gives the same output: a second copy of the world, and the same copy asked twice.
// 8. Glosses are true against the record at that time: the year-10 world is the year-3 world lived on, so who each
//    person was at the year-3 world's hour is checked against that world itself (village, baby or child, whom a
//    village looked to); at the present hour against the people as they stand; for the dead against their death.
// 9. Dates in words, and the time it takes on the year-10 world.
const H = require('./harness.cjs');
const T = H.tests('ST0');
const DAY = 24, YEAR = 365 * DAY;

(async () => {
  const M = await H.sim();
  const t0 = Date.now();
  const text10 = H.fixture('saga-b24-y10.json.gz'), text3 = H.fixture('saga-b24-y3.json.gz');
  const worlds = [['year 10', M.createSim({ state: text10 })], ['year 3', M.createSim({ state: text3 })]];
  console.log(`(worlds loaded in ${T.lap(t0)})`);
  const before = worlds.map(([, sim]) => [sim.save(), sim.S.rng, sim.S.next, sim.S.events.length]);

  const timings = {};
  for (const [name, sim] of worlds) {
    const S = sim.S, st = sim.story, E = S.events, byId = new Map(E.map((e) => [e.id, e]));
    T.check(`${name}: sim.story answers stories, digest, lines, gloss and ago`, st && ['stories', 'digest', 'lines', 'gloss', 'ago', 'rank', 'became', 'stamp', 'fold', 'lesser'].every((k) => typeof st[k] === 'function'));
    if (name === 'year 10') {                                               // (timed first, before anything is remembered)
      let t = performance.now(); st.stories('year'); timings.yearCold = performance.now() - t;
      t = performance.now(); st.stories('all'); timings.all = performance.now() - t;
      t = performance.now(); st.stories('year'); timings.yearAgain = performance.now() - t;
    }
    const cal = sim.calendar(), week = { from: S.t - 7 * DAY, to: S.t + 1, words: 'that week' }, mark = E[Math.max(0, E.length - 60)].id;
    const spans = [['day', 'day'], ['season', 'season'], ['year', 'year'], ['all', 'all'], ['a past year', { year: Math.max(1, cal.year - 2) }], ['since an event', { since: mark }], ['a week', week]];
    const inSpan = { day: (e) => sim.calendar(e.t).day === cal.day, season: (e) => { const c = sim.calendar(e.t); return c.year === cal.year && c.season === cal.season; }, year: (e) => sim.calendar(e.t).year === cal.year, all: () => true,
      'a past year': (e) => sim.calendar(e.t).year === Math.max(1, cal.year - 2), 'since an event': (e) => e.id > mark, 'a week': (e) => e.t >= week.from && e.t < week.to };

    // 2. every line in exactly one story
    const bad2 = []; let nStories = 0, nLines = 0;
    for (const [label, sp] of spans) {
      const res = st.stories(sp), want = E.filter(inSpan[label]), seen = new Map();
      for (const s of res.stories) for (const id of s.ids) seen.set(id, (seen.get(id) || 0) + 1);
      const twice = [...seen.values()].filter((n) => n > 1).length, missing = want.filter((e) => !seen.has(e.id)).length, extra = [...seen.keys()].filter((id) => !byId.has(id) || !inSpan[label](byId.get(id))).length;
      if (twice || missing || extra || res.lines !== want.length) bad2.push(`${label}: ${twice} in two stories, ${missing} in none, ${extra} from outside, ${res.lines} lines said for ${want.length}`);
      nStories += res.stories.length; nLines += want.length;
    }
    T.check(`${name}: every line of a span is in exactly one story (${spans.length} spans)`, !bad2.length, bad2.join('; ') || `${nLines} lines in ${nStories} stories`);

    // 3. every sentence true to its lines
    const KIND = { case: ['sick', 'ill'] }, bad3 = []; let made = 0, quoted = 0, counts = 0, marks = 0;
    const recordNames = new Set([...S.tales.map((t) => sim.title(t)), ...S.outbreaks.map((o) => o.name).filter(Boolean), ...S.villages.flatMap((v) => v.customs.map((c) => c.name).filter(Boolean)), ...E.map((e) => (/^.+ keeps (.+) tonight\.$/.exec(e.text) || [])[1]).filter(Boolean)]);
    const digits = (s) => (s.match(/\d+/g) || []).map(Number), pairKey = (e) => e.who.slice(0, 2).sort((a, b) => a - b).join('-'), dayOf = (e) => sim.calendar(e.t).day;
    // one story's sentence against the lines it stands for (own: every line under it, its own and those of stories put under it)
    const sentence = (s, label, bad) => {
      const own = new Set(s.ids), say = (m) => { if (bad.length < 8) bad.push(`${label}: "${s.text}" ${m}`); };
      const under = (x) => { for (const c of x.under || []) { for (const id of c.ids) own.add(id); under(c); } }; under(s);
      if (!s.ids.length || s.n !== s.ids.length || s.ids.some((id, i) => i && id <= s.ids[i - 1])) say('has no lines, or not in order');
      if (!own.has(s.lead)) say('opens a line that is not its own');
      if (typeof s.text !== 'string' || !/^\S.*[.”"!?]$/.test(s.text)) say('is not a whole sentence');
      if (/->|→|=>|\bundefined\b|\bnull\b|NaN|\bsomeone\b|\[object/.test(s.text) && !s.quoted) say('holds a code word, an arrow or a nameless one');
      // (since build 39 a line is quoted as the record tells it at this hour: sim.said, the omen's argument told for its hour)
      if (s.quoted) { quoted++; const L = byId.get(s.lead); if (!L || (sim.said ? sim.said(L) : L.text) !== s.text) say('is said to be a line of the record and is not'); return; }
      made++;
      const allowed = [];
      for (const c of s.counts) {
        counts++;
        if (c.n !== c.ids.length + (c.sealed || 0) || new Set(c.ids).size !== c.ids.length) say(`counts ${c.n} for ${c.ids.length} lines`);      // (sealed: fights of years sealed, build 47)
        if (!s.text.includes(c.as)) say(`does not say '${c.as}'`);
        const want = KIND[c.what] || [c.what];
        for (const id of c.ids) { const e = byId.get(id); if (!e || !want.includes(e.type)) { say(`counts a line that is no ${c.what}`); break; } if (!c.all && !own.has(id)) { say('counts a line outside the story'); break; } }
        if (c.all && !c.ids.some((id) => own.has(id))) say('reaches back from no line of its own');
        // (a count of pairs or of tales: one line for each, no pair or tale twice, and none of the story's left out)
        if (c.per) { const of = (e) => (c.per === 'pair' ? pairKey(e) : String(e.d && e.d.tale)), got = new Set(c.ids.map((id) => of(byId.get(id)))), all = new Set(s.ids.map((id) => byId.get(id)).filter((e) => want.includes(e.type)).map(of)); if (got.size !== c.n || all.size !== c.n) say(`counts ${c.n} ${c.per}s where its lines hold ${all.size}`); }
        allowed.push(...digits(c.as)); if (!digits(c.as).length && !/^(once|twice|a|an|one)\b/.test(c.as)) say(`states a count as '${c.as}'`);
      }
      for (const m of s.marks) {
        marks++;
        const a = byId.get(m.from), b = byId.get(m.to);
        if (m.what !== 'days' || !a || !b || !own.has(m.from) || !own.has(m.to) || Math.round((b.t - a.t) / DAY) !== m.n) say(`says ${m.n} days between lines that are not ${m.n} days apart`);
        allowed.push(m.n);
      }
      // (what it says of the day: 'all on one day' of fights that share a day, 'all in one night' of raids within twelve hours)
      const L = s.ids.map((id) => byId.get(id));
      if (/, all on one day/.test(s.text) && new Set(L.filter((e) => e.type === 'brawl').map(dayOf)).size !== 1) say('says one day of fights on several');
      if (/, all in one night/.test(s.text) && !(L[L.length - 1].t - L[0].t < 12)) say('says one night of raids more than twelve hours apart');
      // (a made sentence may quote a line of its own whole, as 'The corn stands ripe at Millden. That happened 4 times':
      // the numbers inside that line are the record's)
      // (or, of a line of one sentence, without its full stop: 'Mika killed another wolf, 3 times that year.')
      let rest = s.text; for (const id of own) { const t = byId.get(id).text; if (rest.startsWith(t)) { rest = rest.slice(t.length); break; } if (/^[^.!?]+\.$/.test(t) && rest.startsWith(`${t.slice(0, -1)}, `)) { rest = rest.slice(t.length); break; } }
      if (s.under && !s.bundle) for (const c of s.under) if ((c.base || c).quoted) rest = rest.split((c.base || c).text).join('');      // (a story said after it in the record's own words)
      // (and the names the record gives: a tale's title, a sickness's name, a festival's)
      for (const nm of s.names) { if (!recordNames.has(nm)) say(`uses a name the record does not give: ${nm}`); rest = rest.split(nm).join(''); }
      const loose = digits(rest).filter((n) => { const i = allowed.indexOf(n); if (i < 0) return true; allowed.splice(i, 1); return false; });
      if (loose.length) say(`holds a number that stands for nothing: ${loose.join(', ')}`);
    };
    for (const [label, sp] of spans) for (const s of st.stories(sp).stories) sentence(s, label, bad3);
    T.check(`${name}: every sentence is a line of the record or counts the lines it folds`, !bad3.length && made > 20 && quoted > 20 && counts > 20, bad3.join(' | ') || `${made} made sentences with ${counts} counts and ${marks} spans of days, ${quoted} lines of the record`);

    // 3b. the main kinds counted again from the raw lines
    const bad3b = []; let recounted = 0;
    const vname = (id) => S.villages.find((v) => v.id === id)?.name, cause0 = (e) => (e.because.length ? byId.get(e.because[0]) : null);
    for (const [label, sp] of [['year', 'year'], ['a past year', { year: Math.max(1, cal.year - 2) }], ['a week', week]]) {
      const lines = E.filter(inSpan[label]), res = st.stories(sp).stories;
      const num = (s, re) => { const m = re.exec(s.text); return !m ? null : m[1] === 'once' ? 1 : m[1] === 'twice' ? 2 : parseInt(m[1], 10); };
      for (const s of res) {
        if (s.quoted) continue;
        const say = (m) => bad3b.push(`${label}: "${s.text}" ${m}`);
        if (s.kind === 'hunger') {
          const v = +s.key.split(':')[1].split('|')[0], fam = lines.filter((e) => e.type === 'famine' && e.v === v).length, gifts = lines.filter((e) => e.type === 'gift' && cause0(e)?.type === 'famine' && cause0(e).v === v).length;
          const f = num(s, /went hungry (once|twice|\d+) /) ?? num(s, /for the (\d+)\w\w time/), g = num(s, /carried food (once|twice|\d+)/) ?? num(s, /to hungry \w+ (once|twice|\d+)/);
          if (f != null && f !== fam) say(`but the record has ${fam} hungers`); if (g != null && g !== gifts) say(`but the record has ${gifts} gifts`);
          if (!s.text.includes(vname(v))) say('does not name its village'); recounted++;
        } else if (s.kind === 'quarrel') {
          const [a, b] = s.key.split(':')[1].split('|')[0].split('-').map(Number), pair = (e) => e.type === 'brawl' && e.who.includes(a) && e.who.includes(b);
          const here = lines.filter(pair).length, last = Math.max(...s.ids), ever = E.filter((e) => pair(e) && e.id <= last).length;
          const n = num(s, /came to blows (once|twice|\d+)/), k = num(s, /their (\d+)\w\w fight/);
          if (n !== here) say(`but the record has ${here} fights in the span`); if (k != null && k !== ever) say(`but it was their ${ever}th`); if (k == null && ever !== here) say(`and leaves out that it was their ${ever}th`); recounted++;
        } else if (s.kind === 'raids') {
          const [a, b] = s.key.split(':')[1].split('|')[0].split('-').map(Number), from = (e) => { const c = cause0(e); return c && c.type === 'famine' && c.v !== e.v ? c.v : 0; };
          const here = lines.filter((e) => e.type === 'raid' && Math.min(from(e), e.v) === a && Math.max(from(e), e.v) === b).length, said = s.counts.reduce((n, c) => n + c.n, 0);
          if (said !== here) say(`but the record has ${here} raids between them`); recounted++;
        } else if (s.kind === 'blame') {
          const v = +s.key.split(':')[1].split('|')[0], rum = lines.filter((e) => e.type === 'rumour' && e.v === v).length, tru = lines.filter((e) => e.type === 'truth' && e.v === v).length;
          const r = num(s, /word went round (once|twice|\d+)/), k = num(s, /truth came out (?:in \w+ )?(once|twice|\d+)/);
          if (r != null && r !== rum) say(`but the record has ${rum} rumours`); if (k != null && k !== tru) say(`but the truth came out ${tru} times`); recounted++;
        } else if (s.kind === 'storm') {
          const n = num(s, /struck the trees (?:near \w+ )?(once|twice|\d+)/), here = lines.filter((e) => e.type === 'storm' && e.v != null).length;
          if (n !== here) say(`but the record has ${here} storms`); recounted++;
        } else if (s.kind === 'festival') {
          const what = s.names[0], mine = lines.filter((e) => e.type === 'festival' && e.text.includes(` keeps ${what} tonight.`)), vs = [...new Set(mine.map((e) => vname(e.v)))];
          if (!what || mine.length !== s.n || vs.some((v) => !s.text.includes(v))) say(`but ${vs.join(', ')} kept it, in ${mine.length} lines`); recounted++;
        }
      }
    }
    T.check(`${name}: hungers, gifts, fights, raids and blame counted again from the raw lines`, !bad3b.length && recounted > 5, bad3b.slice(0, 6).join(' | ') || `${recounted} sentences`);

    // 4. whys
    const bad4 = [], subjOf = new Map(); let whys = 0, old = 0, none = 0;
    for (const s of st.stories('all').stories) for (const id of s.ids) subjOf.set(id, s.key.replace(/\+\d+$/, '').replace(/\|\d+$/, ''));
    for (const [label, sp] of spans) for (const s of st.stories(sp).stories) {
      const w = s.why; if (!w) { none++; continue; } whys++; if (w.old) old++;
      const say = (m) => { if (bad4.length < 6) bad4.push(`${label}: "${s.text}" why "${w.text}" ${m}`); };
      if (s.kind === 'outbreak' && !w.kind) { const ob = S.outbreaks.find((o) => `outbreak:${o.id}` === s.key.replace(/\+\d+$/, '')); if (!ob) { say('has no outbreak on record'); continue; } if (ob.why !== w.text) say('is not the outbreak\'s recorded cause'); if (w.id != null && byId.get(w.id)?.d?.why !== w.text) say('opens a line that says something else'); if (w.said != null && (!ob.say || ob.say.text !== w.said || !!ob.say.right !== w.right)) say('misreports what the village says'); continue; }
      const c = byId.get(w.id);
      if (!c) { say('is not on the record'); continue; }
      if (s.ids.includes(w.id)) say('is one of the story\'s own lines');
      if (s.ids.some((id) => byId.get(id).type === c.type)) say('is of the story\'s own kind');
      if (w.text !== c.text && w.text !== c.d?.why) say('is not in the record\'s words');
      if (w.old !== (s.t0 - c.t > YEAR)) say('is wrongly marked long-standing');
      // (it is reached from one of the story's lines by the causes on record, going on only through lines of the same story)
      const reach = new Set(), walk = (id, d) => { const e = byId.get(id); if (!e || d > 2000) return; for (const c2 of e.because) { if (reach.has(c2)) continue; reach.add(c2); if (subjOf.get(c2) === subjOf.get(id)) walk(c2, d + 1); } };
      for (const id of s.ids) walk(id, 0);
      if (!reach.has(w.id)) say('is not a cause of any of its lines');
      // (back: 0 only where one of the story's own lines names that very line as its cause)
      if (typeof w.back !== 'number' || (w.back === 0) !== s.ids.some((id) => byId.get(id).because.includes(w.id))) { if (w.back === 0 || !(w.back > 0)) say(`is said to lie ${w.back} lines back`); }
    }
    T.check(`${name}: a why is a cause on the record, of another kind, in the record's words`, !bad4.length && whys > 20, bad4.join(' | ') || `${whys} whys (${old} long-standing), ${none} stories with none on record`);

    // 5. the default view of This year
    const view = st.stories('year').stories.filter((s) => s.w >= 2), sentences = new Map(); for (const s of view) sentences.set(s.text, (sentences.get(s.text) || 0) + 1);
    const dup = [...sentences].filter(([, n]) => n > 1);
    T.check(`${name}: in This year's default view no sentence appears twice`, !dup.length, dup.length ? dup.slice(0, 3).map(([t, n]) => `${n} x "${t}"`).join(' | ') : `${view.length} stories for ${view.reduce((n, s) => n + s.n, 0)} lines`);
    const top = view.slice().sort(st.byWorth).slice(0, 20), kinds = {}; for (const s of top) kinds[s.kind] = (kinds[s.kind] || 0) + 1;
    const most = Object.entries(kinds).sort((a, b) => b[1] - a[1])[0] || ['none', 0];
    T.check(`${name}: no one kind takes more than a third of This year's top twenty by worth`, top.length >= 12 && most[1] <= top.length / 3, `most: ${most[0]} ${most[1]} of ${top.length}; ${Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`);

    // 5b. the same view tidied, as the Chronicle shows it (fold, then lesser): the same two lines hold
    {
      const tidy = st.lesser(st.fold(view)), seen = new Map(); for (const s of tidy) seen.set(s.text, (seen.get(s.text) || 0) + 1);
      const dup2 = [...seen].filter(([, n]) => n > 1), top2 = tidy.slice().sort(st.byWorth).slice(0, 20), kinds2 = {}; for (const s of top2) kinds2[s.kind] = (kinds2[s.kind] || 0) + 1;
      const most2 = Object.entries(kinds2).sort((a, b) => b[1] - a[1])[0] || ['none', 0];
      T.check(`${name}: tidied, This year is ${tidy.length} rows for the same ${view.reduce((n, s) => n + s.n, 0)} lines; no sentence twice, no kind over a third of the top twenty`, !dup2.length && tidy.reduce((n, s) => n + s.all, 0) === view.reduce((n, s) => n + s.n, 0) && top2.length >= 12 && most2[1] <= top2.length / 3,
        dup2.length ? dup2.slice(0, 3).map(([t, n]) => `${n} x "${t}"`).join(' | ') : `most: ${most2[0]} ${most2[1]} of ${top2.length}`);
    }

    // 6. a listing tidied: nothing lost, nothing twice, every story under another tied to it by the record
    const flat = (x) => (x.bundle ? x.under.flatMap(flat) : [x.base || x, ...(x.under || []).flatMap(flat)]);
    const linesOf = (x) => (x.bundle ? x.n : x.n + (x.under || []).reduce((n, c) => n + linesOf(c), 0));
    const person = (id) => sim.person(id)?.name, timesWord = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
    const tidied = (list, o, label, bad) => {
      const F = st.fold(list, o), G = st.lesser(F), got = G.flatMap(flat), say = (m) => { if (bad.length < 8) bad.push(`${label}: ${m}`); };
      if (got.length !== list.length || new Set(got).size !== got.length || got.some((x) => !list.includes(x))) say(`${list.length} stories went in and ${got.length} (${new Set(got).size} different) came out`);
      if (G.reduce((n, x) => n + x.all, 0) !== list.reduce((n, x) => n + x.n, 0) || G.some((x) => x.all !== linesOf(x))) say('the lines do not add up');
      const visit = (x) => {
        if (x.under) sentence(x, label, bad);
        if (x.bundle) {
          if (x.n !== x.under.reduce((n, c) => n + c.all, 0) || x.under.some((c) => c.ids.some((id) => !x.ids.includes(id)))) say(`"${x.text}" does not hold its parts' lines`);
          if (x.kind === 'quarrel' && !x.last) {                              // one person against three or more others
            const id = +x.key.split(':')[1].split('|')[0], brawls = x.ids.map((i) => byId.get(i));
            if (x.under.length < 3 || brawls.some((e) => e.type !== 'brawl' || !e.who.includes(id)) || !x.text.startsWith(`${person(id)} came to blows with ${x.under.length} others ${timesWord(x.n)} `)) say(`"${x.text}" is not ${person(id)}'s ${x.n} fights with ${x.under.length} others`);
            for (const c of x.under.slice().sort((p, q) => q.n - p.n).slice(0, x.under.length <= 4 ? 4 : 3).filter((c) => x.under.length <= 4 || c.n > 1)) { const other = person(c.key.split(':')[1].split('|')[0].split('-').map(Number).find((y) => y !== id)); if (!x.text.includes(`${other} ${timesWord(c.n)}`) && !x.text.includes(`${other} (${timesWord(c.n)})`)) say(`"${x.text}" miscounts the fights with ${other} (${c.n})`); }
          } else if (x.kind === 'quarrel') {
            const pairs = new Set(x.ids.map((i) => pairKey(byId.get(i)))).size; if (x.text !== `${pairs} other pairs came to blows ${x.words}, ${timesWord(x.n)} in all.` || x.under.length < 2) say(`"${x.text}" for ${pairs} pairs and ${x.n} fights`);
          } else if (x.text !== `${x.under.length} other tales travelled to another settlement ${x.words}.` || x.under.length < 2 || x.ids.some((i) => byId.get(i).type !== 'tale')) say(`"${x.text}" for ${x.under.length} tales`);
        } else for (const c of x.under || []) {
          const p = x.base, k = c.base || c;
          if (k.kind === 'tale' && p.kind !== 'tale') { const tale = S.tales.find((t) => t.id === parseInt(k.key.split(':')[1], 10)); if (!tale || tale.ev !== p.lead || !k.clause || !x.text.includes(k.clause)) say(`"${k.text}" is put under "${p.text}", which is not what it tells`); }
          else if (k.kind === 'death' && p.kind === 'outbreak') { const d = byId.get(k.lead); if (!d || d.type !== 'death' || !p.ids.includes(d.because[0]) || !x.text.includes(person(d.who[0]))) say(`"${k.text}" is put under an outbreak that does not name the dead`); }
          else if (k.kind === 'hunger' && p.kind === 'hunger' && o.digest) { if (!x.text.includes(k.text)) say(`"${k.text}" is under another hunger that does not say it`); }
          else say(`"${k.text}" is put under "${p.text}" for no reason on record`);
        }
        for (const c of x.under || []) visit(c);
      };
      for (const x of G) visit(x);
      return G;
    };
    const bad6 = []; let rows = 0, went = 0, folded = 0, bundles = 0;
    for (const [label, sp, o] of [['year', 'year', {}], ['a past year', { year: Math.max(1, cal.year - 2) }, {}], ['a week', week, { digest: true }], ['since an event', { since: mark }, { digest: true }], ['season', 'season', {}]]) {
      const list = st.stories(sp).stories.filter((s) => s.w >= 2), G = tidied(list, o, label, bad6); rows += G.length; went += list.length;
      const count = (x) => { if (x.bundle) bundles++; else if (x.under) folded++; for (const c of x.under || []) count(c); }; G.forEach(count);
    }
    for (let y = 1; y <= cal.year; y++) { const list = st.stories('all').stories.filter((s) => s.year === y && s.w >= 2); if (list.length) { const G = tidied(list, {}, `Year ${y} of all`, bad6); rows += G.length; went += list.length; } }
    T.check(`${name}: a listing tidied loses no story and no line, and tells none twice; what stands under a story is tied to it by the record`, !bad6.length && rows < went, bad6.join(' | ') || `${went} stories in ${rows} rows; ${folded} with others under them, ${bundles} made of others`);

    // 6a. the digest
    const all = st.stories({ since: mark, words: 'since then' }).stories.filter((s) => s.w >= 2);
    const dg = st.digest(mark), told = st.lesser(st.fold(all, { digest: true })).sort((p, q) => (p.last ? 1 : 0) - (q.last ? 1 : 0) || st.byWorth(p, q)), sumAll = (L) => L.reduce((n, x) => n + x.all, 0);
    const holds = (x, id) => x.ids.includes(id) || (x.under || []).some((c) => holds(c, id));
    const whyAt = dg.heads.every((h, i) => { const k = h.why && h.why.id != null ? dg.heads.findIndex((x, j) => j !== i && holds(x, h.why.id)) : -1; return k < 0 ? h.whyAt === undefined : h.whyAt === k + 1; });
    T.check(`${name}: the digest is the tidied listing's five of most worth and a true count of the rest`, dg.heads.length === Math.min(5, told.length) && dg.rest === told.length - dg.heads.length && dg.stories === told.length && dg.heads.every((h, i) => h.text === told[i].text && h.key === told[i].key)
      && dg.more.every((x, i) => x.key === told[dg.heads.length + i].key && (x.last || x.worth <= Math.min(...dg.heads.map((h) => h.worth)))) && dg.restLines === sumAll(dg.more) && dg.heads.every((h, i) => !i || h.last || h.worth <= dg.heads[i - 1].worth) && whyAt
      && dg.heads.every((h) => h.text && (h.at === null || (typeof h.at.x === 'number' && typeof h.at.z === 'number')) && (h.why === null || typeof h.why.text === 'string')),
    `${dg.heads.length} headlines and ${dg.rest} smaller things (${dg.restLines} lines) since event ${mark}, from ${all.length} stories; ${dg.heads.filter((h) => h.why).length} with a why (${dg.heads.filter((h) => h.whyAt).length} of them another headline), ${dg.heads.filter((h) => h.at).length} with a place`);
    const hl = sumAll(dg.heads);
    T.check(`${name}: the digest loses no line: headlines, the smaller things and the small talk add up to every line since the mark`, dg.more.length === dg.rest && hl + dg.restLines + dg.faintLines === dg.lines && dg.lines === S.events.filter((e) => e.id > mark).length && [...dg.heads, ...dg.more].flatMap(flat).length === all.length,
      `${hl} + ${dg.restLines} + ${dg.faintLines} = ${dg.lines} lines (${dg.faint} small-talk stories)`);
    const wk = st.digest({ from: week.from, to: week.to }, { max: 3 });
    T.check(`${name}: a digest of a named week, three headlines`, wk.heads.length === Math.min(3, wk.stories) && wk.rest === wk.stories - wk.heads.length, `${wk.heads.length} + ${wk.rest}`);

    // 6b. what the page asks beside these: a year of the all-years span ranked among its own, the tale a line became, the stamp
    {
      const whole = st.stories('all').stories, was = whole.map((x) => x.worth), yr = whole.filter((x) => x.year === cal.year && x.w >= 2), R = st.rank(yr), bad = [];
      const perKind = new Map(); for (const x of R) { if (!perKind.has(x.kind)) perKind.set(x.kind, []); perKind.get(x.kind).push(x); }
      for (const [k, a] of perKind) { a.sort((p, q) => p.rank - q.rank); a.forEach((x, r) => { if (x.rank !== r + 1 || x.worth !== Math.round(x.worth0 / (1 + r / 2) * 10) / 10 || (r && x.worth0 > a[r - 1].worth0)) bad.push(`${k} ${r + 1}`); }); }
      if (R.some((x, i) => i && x.worth > R[i - 1].worth)) bad.push('not most worth first');
      if (R.length !== yr.length || R.some((x) => !yr.some((y) => y.key === x.key && y.text === x.text && y !== x))) bad.push('not the same stories, copied');
      if (whole.some((x, i) => x.worth !== was[i])) bad.push('the listing was changed');
      const tales = S.tales.filter((t) => t.ev != null), first = new Map(); for (const t of tales) if (!first.has(t.ev)) first.set(t.ev, t);
      const wrong = [...first].filter(([ev, t]) => { const b = st.became(ev); return !b || b.id !== t.id || b.title !== sim.title(t); }), none = E.find((e) => !first.has(e.id));
      const stamp = st.stamp();
      T.check(`${name}: a year of the all-years span ranks among its own by the listing's rule; a line's tale is the record's; the stamp is steady`, !bad.length && !wrong.length && (!none || st.became(none.id) === null) && typeof stamp === 'string' && st.stamp() === stamp && (st.stories('year'), st.stamp() === stamp),
        bad.join('; ') || `${R.length} stories of Year ${cal.year} ranked, ${first.size} lines that became tales, stamp ${stamp}`);
    }

    // 9. dates in words
    if (name === 'year 10') {
      const rel = (t) => st.ago(t).rel, d0 = cal.day * DAY + 12;
      const got = [rel(S.t), rel(d0 - DAY), rel(d0 - 12 * DAY), rel(d0 - 100 * DAY), rel(d0 - 365 * DAY), rel(d0 - 500 * DAY), rel(d0 - 3 * 365 * DAY - DAY)].join(' / ');
      T.check('dates read in words beside the full date', got === 'today / yesterday / 12 days ago / last summer / last autumn / last year / 3 years ago' && st.ago(d0 - 12 * DAY).full === sim.calendar(d0 - 12 * DAY).label, got);
      // (hotfix 59) years are whole years gone by, as ages count them: late in one year to early in the year after next is
      // 'last year' (under two years), and 'N years ago' only once N whole years have gone by
      const Y0 = (cal.year - 1) * YEAR, late = Y0 - 2 * YEAR + YEAR - 10 * DAY, early = Y0 + 20 * DAY, Y = (t, now) => st.ago(t, now).rel;
      const yr = [Y(late, early), Y(early - 2 * YEAR + DAY, early), Y(early - 2 * YEAR, early), Y(early - 3 * YEAR + DAY, early), Y(early - 3 * YEAR - DAY, early)].join(' / ');
      T.check('years ago are whole years gone by, as ages are', yr === 'last year / last year / 2 years ago / 2 years ago / 3 years ago', yr);
    }
  }
  // 7. the same input, the same output
  const again = M.createSim({ state: text10 }), a = worlds[0][1].story, b = again.story, mark10 = worlds[0][1].S.events[worlds[0][1].S.events.length - 60].id;
  const flat = (st) => JSON.stringify([st.stories('year'), st.stories('all'), st.digest(mark10), st.gloss(worlds[0][1].S.people[0].id, worlds[0][1].S.t - YEAR), st.ago(1000)]);
  const one = flat(a), two = flat(b);
  T.check('the same world gives the same stories, digest and gloss: a second copy, and the same copy asked twice', one === two && flat(a) === one, `${one.length} characters`);

  // 8. glosses against the record at that time
  {
    const now = worlds[0][1], then = worlds[1][1], t3 = then.S.t, st = now.story, bad = []; let village = 0, role = 0, leads = 0, asked = 0;
    for (const p of [...then.S.people]) {
      const g = st.gloss(p.id, t3); if (!g) continue; asked++;
      const age = (t3 - p.born) / YEAR, want = age < 1.2 ? 'Infant' : age < 16 ? 'Child' : null;
      if (g.then.village != null) { village++; if (g.then.village !== p.village) bad.push(`${p.name}: of ${g.then.village}, was of ${p.village}`); }
      if (g.then.role) { role++; if (g.then.role !== want) bad.push(`${p.name}: ${g.then.role}, was ${want}`); } else if (want) bad.push(`${p.name}: was ${want}, not said`);
      if (g.then.leads != null) { leads++; if (then.S.villages.find((v) => v.id === g.then.leads)?.head !== p.id) bad.push(`${p.name}: said to lead ${g.then.leads}`); }
      if (g.text && !g.text.startsWith(p.name)) bad.push(`${p.name}: gloss "${g.text}"`);
    }
    T.check('a gloss for the year-3 hour, from the year-10 record, is true of the year-3 world', !bad.length && village >= 10 && role >= 3 && leads >= 1, bad.slice(0, 5).join('; ') || `${asked} people: ${village} with a village, ${role} a baby or a child, ${leads} whom a village looked to`);
    const S = now.S, bad2 = []; let n = 0;
    for (const p of S.people) { const g = st.gloss(p.id, S.t); n++; if (!g || g.then.village !== p.village || g.then.role !== p.role) bad2.push(`${p.name}: ${g && g.then.role} of ${g && g.then.village}, is ${p.role} of ${p.village}`); }
    for (const v of S.villages) { const g = v.head && st.gloss(v.head, S.t); if (g && S.people.some((p) => p.id === v.head && p.village === v.id) && g.then.leads !== v.id) bad2.push(`${v.name} looks to ${v.head}, not said`); }
    for (const id in S.dead) { const d = S.dead[id]; if (d.left) continue; const g = st.gloss(d.id, d.died); n++; if (!g || g.then.village !== d.village || g.then.role !== (d.age < 1.2 ? 'Infant' : d.age < 16 ? 'Child' : d.role)) bad2.push(`${d.name} at death: ${g && g.then.role}, was ${d.role}`); }
    const before0 = st.gloss(S.people[S.people.length - 1].id, 0), old = S.people.find((p) => p.age > 30 && p.joined > 5000), og = old && st.gloss(old.id, old.joined - 100);
    T.check('a gloss for now is who they are, for the dead who they were at death, and it says less where the record cannot say', !bad2.length && (!before0 || before0.text === null) && (!og || (og.then.village === null && og.then.role === null)), bad2.slice(0, 5).join('; ') || `${n} people; before someone joined their village: ${og ? JSON.stringify(og.text) : 'no such person'}`);
  }

  // 1. nothing written
  const after = worlds.map(([, sim]) => [sim.save(), sim.S.rng, sim.S.next, sim.S.events.length]);
  T.check('the worlds are as they were: the save text, the dice, the next id and the lines, after every question', before.every((b, i) => b[0] === after[i][0] && b[1] === after[i][1] && b[2] === after[i][2] && b[3] === after[i][3]), before.map((b) => `${b[0].length} characters`).join(', '));
  T.check(`the year-10 world's stories are quick: This year ${timings.yearCold.toFixed(1)} ms cold (the index with it), all years ${timings.all.toFixed(1)} ms, This year again ${timings.yearAgain.toFixed(2)} ms`, timings.yearCold < 250 && timings.all < 250 && timings.yearAgain < 5);
  T.done();
})().catch((e) => { console.error(e); process.exit(1); });
