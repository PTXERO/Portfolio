// Emberwick (build 71): what a settlement does with its standing. A world of the second land only.
//
// The moot. A Village (its second work raised: a hall, a net loft or a shearing barn) holds a moot about once a month,
// at its fire at dusk on a dry evening, when there is something to bring before it. Whoever it looks to calls it (or its
// eldest) and stands, the rest sit round. Up to three grudges are heard, the deepest first: one who holds a grudge on
// record against another who is there stands and says so, the other answers (sorry, or not), and as the moot closes the
// one who held it takes the sorry or does not. A sorry taken eases the grudge both ways (kept as 'moot' with the regard).
// Once a year, or when the one it looked to is gone, the moot gives its voices: each grown one there names whom they
// would look to (kin, a friend, one they think well of, else the best known), and the most voices have it. And a moot
// may agree a way of its own from a real cause on record (wolves at the flock within the season: a watch every night; a
// blow struck since the last moot: whoever strikes a blow answers for it at the next), by the voices there.
//   v.moot  { next (not before this hour), n (moots held), last (its line), headAt (when voices were last given), fights
//            (the hour up to which blows have been answered for) }
//
// Crafts under the great roof: a Joiner at the hall's bench (a log into hafts and pegs: tools), a Net-maker in the loft
// (reeds into a net: a net takes half as many fish again, and wears), a Shearer where there is a shearing barn (the
// fleece rolled and kept dry: three fleeces' worth where two were kept). Roles read from their hours, as every role is.
//
// Keeping a standing. A common work is mended once a year (a hand, an hour, two bundles of thatch or two logs). One not
// mended for two years stands neglected and the settlement falls back a rung until it is; one a year neglected falls in.
// A work burned or fallen in is lost: the settlement falls back a rung, and raises it again without a new debate (half
// its stone lies where it stood). When a raising is given up, each household's share comes home to the store.
//   v.lost  { k (kind), t, why ('fire', 'neglect', 'fell'), id (the work, while it stands neglected), x, z, said, try }
import { dist, best, between, chance } from './world.js?b=73';
import { DAY, YEAR, ADULT, ELDER, calendarOf } from './clock.js?b=73';
import { BUILD, stepsOf, needOf } from './build.js?b=73';
import { num } from './legends.js?b=73';
import { PILE, yardSpot } from './work.js?b=73';
import { LEVELS, lvOf } from './standing.js?b=73';
import { WORKS, lvOfWork } from './works.js?b=73';

export const MOOT_EVERY = 30, MOOT_FIRST = 6, HEARD_AGAIN = 240, CASES = 3, GRUDGE_EVERY = 60;      // (build 72: a pair is not heard again for 240 days, was 120; a moot with only old grudges to hear waits sixty days, not thirty)
export const LAWS = {
  watch: { text: 'Every household takes a turn at the watch.', said: 'every household takes a turn at the watch' },
  blows: { text: 'Whoever strikes a blow answers for it at the next moot.', said: 'whoever strikes a blow answers for it at the next moot' },
};
const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
export const MEND = { granary: ['thatch', 'laid new thatch where the old had gone thin'], smokehouse: ['wood', 'nailed on new shingles where the smoke had cracked the old'], fold: ['wood', 'wove new hurdles where the old had rotted'],
  hall: ['thatch', 'laid new thatch where the old had gone thin'], loft: ['wood', 'nailed on new shingles where the old had split'], barn: ['thatch', 'laid new thatch where the old had gone thin'],
  palisade: ['wood', 'set new stakes where the old had rotted'], moat: ['wood', 'dug out the silt and set the fence straight'], dyke: ['stone', 'set back the stones the frost had thrown down'],
  cellar: ['stone', 'set back the stones that had slipped, and cut new turf for the roof'], mootring: ['stone', 'packed the footings of the stones that leaned, and cut the bench afresh'] };

export function installMoot(C) {
  const { S, FX, emit, nm, village, note, plan, building } = C;
  const nop = () => {};
  Object.assign(C, { mootDaily: nop, mootHour: nop, mootOption: nop, mootJobs: nop, mootJob: () => null, watchMore: nop, mootRead: () => null, prowl: nop, marketDay: () => false, marketOption: nop, LAWS });
  if ((S.gen || 1) < 2) return;
  const day = () => Math.floor(S.t / DAY), r2 = (x) => Math.round(x * 100) / 100;
  const isWork = (b) => !!b && !!BUILD[b.kind] && !!BUILD[b.kind].common;
  const worksOf = (v) => S.buildings.filter((b) => b.v === v.id && isWork(b) && b.prog >= 1 && b.common && b.common.ded);
  const nameOf = (id) => C.anyone(id)?.name ?? 'someone';
  const HEAR = new Set(['flee', 'fight', 'douse', 'bury', 'settle', 'shelter', 'away', 'tell', 'listen', 'tended', 'heal', 'star', 'haul', 'scout', 'eat', 'drink', 'sleep', 'warned', 'eased', 'stoke', 'far']);
  const evOf = (id) => { if (!id) return null; for (let i = S.events.length - 1; i >= 0; i--) { const e = S.events[i]; if (e.id === id) return e; if (e.id < id) return null; } return null; };
  const agoDays = (t) => { const d = Math.max(0, Math.floor((S.t - t) / DAY)); return d < 1 ? 'today' : d === 1 ? 'a day ago' : d < 45 ? `${num(d)} days ago` : `${num(Math.floor(d * 12 / 365))} months ago`; };

  // --- the moot -----------------------------------------------------------------------------------------------------
  const mootOf = (v) => v.moot || (v.moot = { next: r2(S.t + (MOOT_FIRST + (v.id % 5)) * DAY), n: 0, last: 0, headAt: 0, fights: r2(S.t) });
  const caller = (v) => { const h = C.living(v.head); return h && h.village === v.id && !h.sick && h.age >= ADULT ? h : best(C.adults(v).filter((q) => !q.sick), (q) => q.age); };
  // how a grudge began, as a clause, from the regard's own record (story.js reads the same record)
  const began = (x, y) => { const g = (C.story.grudges(x.id) || []).find((o) => o.with === y.id); return g && g.began ? g.began : ''; };
  // the grudges that could be heard: held (a regard under BAD, with how it began on record) by one of these against another
  // of these, not heard or talked over within forty days; the deepest first, three at most
  function grudges(folk, taken = []) {
    const by = new Map(folk.map((q) => [q.id, q])), seen = new Set(), out = [];
    for (const x of folk) for (const id in x.rel) {
      const r = x.rel[id], y = by.get(+id); if (!y || r.a >= C.BAD || !r.badWhy || S.t - (r.pz ?? -1e9) < HEARD_AGAIN * DAY) continue;
      const k = x.id < y.id ? `${x.id}:${y.id}` : `${y.id}:${x.id}`; if (seen.has(k)) continue;
      const back = y.rel[x.id], deeper = back && back.a < r.a && back.badWhy; if (deeper) continue;      // (their own is the deeper: taken up as theirs)
      seen.add(k); out.push({ x: x.id, y: y.id, depth: r2(-r.a), mutual: back && back.a < C.BAD ? 1 : 0 });
    }
    // (one grudge of each holder's at a moot, their deepest: the rest wait their turn)
    const had = new Set(); for (const c of taken) { had.add(c.x); had.add(c.y); } return out.sort((a, b) => b.depth - a.depth || a.x - b.x).filter((c) => !had.has(c.x) && !had.has(c.y) && had.add(c.x) && had.add(c.y)).slice(0, CASES);
  }
  // blows struck in the settlement since they were last answered for, where that is its way (the 'blows' law)
  function blows(v, folk) {
    if (!v.customs.some((c) => c.k === 'law' && c.law === 'blows')) return [];
    const m = mootOf(v), by = new Set(folk.map((q) => q.id)), out = [];
    for (let i = S.events.length - 1; i >= 0; i--) { const e = S.events[i]; if (e.t <= (m.fights || 0)) break; if (e.type === 'brawl' && e.v === v.id && e.who.length > 1 && by.has(e.who[0]) && by.has(e.who[1]) && !(e.d && e.d.war)) out.push({ x: e.who[1], y: e.who[0], depth: 0, mutual: 0, blow: e.id }); }
    return out.slice(0, 1);
  }
  const headDue = (v) => { const m = mootOf(v), h = C.living(v.head); return !h || h.village !== v.id || !m.headAt || S.t - m.headAt >= YEAR; };
  // a way the moot could agree now, from a cause on record: { k, cause (its line), why (words) } or null
  function lawDue(v) {
    const has = (k) => v.customs.some((c) => c.k === k || (c.k === 'law' && c.law === k));
    const at = evOf(v.lastAttack);
    if (!has('watch') && at && S.t - at.t < 120 * DAY) return { k: 'watch', cause: at.id, why: `${at.text.replace(/\.$/, '')}, ${agoDays(at.t)}` };
    if (!has('blows')) for (let i = S.events.length - 1; i >= 0; i--) { const e = S.events[i]; if (S.t - e.t > 60 * DAY) break; if (e.type === 'brawl' && e.v === v.id && e.who.length > 1 && !(e.d && e.d.war)) return { k: 'blows', cause: e.id, why: `${nameOf(e.who[0])} and ${nameOf(e.who[1])} came to blows ${agoDays(e.t)}` }; }
    return null;
  }
  C.mootOption = (p, v, add, c) => {
    if (!C.raised2Of(v) || (v.gather && v.gather.until > S.t) || (v.telling && v.telling.until > S.t)) return;
    const m = mootOf(v); if (S.t < m.next || c.h < c.down - 0.75 || c.h >= 21.5 || S.weather.kind !== 'clear') return;
    const who = caller(v); if (!who || who.id !== p.id) return;
    const folk = C.adults(v), n = grudges(folk).length + blows(v, folk).length, hd = headDue(v), law = lawDue(v);
    // (a moot with nothing to bring before it is not called: looked at again in ten days)
    if (!n && !hd && !law) { m.next = r2(S.t + 10 * DAY); return; }
    // (build 72: with nothing to bring but grudges already on record, no blow to answer for, no voices to give and no way
    // to settle, it meets every other month: thirty-odd moots in three years all read alike)
    if (!hd && !law && !blows(v, folk).length && m.t && S.t - m.t < GRUDGE_EVERY * DAY) { m.next = r2(m.t + GRUDGE_EVERY * DAY); return; }
    const why = n ? `${n === 1 ? 'a grudge is' : `${num(n)} grudges are`} held in ${v.name}, and ${m.t && S.t - m.t >= 45 * DAY ? 'two months have' : 'a month has'} gone by since the last moot` : hd ? `${v.name} has not given its voices for a year` : `${law.why}`;
    add(1.5, `call the moot of ${v.name}`, () => {
      const dur = Math.round(180 + 75 * n + (hd ? 60 : 0) + (law ? 60 : 0));
      C.planWhy([[`call the moot of ${v.name}`, 0, C.past(why)]]);
      plan(p, 'tell', [['go', ...C.seat(p, v, 1.3)], ['face', v.x + 0.5, v.z + 0.5], ['fx', 'mootOpen', dur], ['do', dur, 'tell'], ['fx', 'mootClose']], `Going to call the moot of ${v.name} at the fire.`);
    }, why);
  };
  FX.mootOpen = (p, dur) => {
    const v = village(p.village); if (!v || !C.raised2Of(v)) return false; const m = mootOf(v);
    if (v.telling && v.telling.until > S.t && v.telling.by !== p.id) { note(p, `${C.living(v.telling.by)?.name ?? 'Somebody'} has the fire tonight. The moot can wait.`); return false; }
    const ears = [];
    for (const q of S.people) {
      if (q === p || q.gone || q.village !== v.id || q.age < ADULT || q.asleep || q.sick || q.io || (q.task && HEAR.has(q.task.k)) || (q.carry && q.carry[0] === 'body')) continue;
      C.locate(q); if (dist(q.x, q.z, v.x, v.z) > 40) continue; ears.push(q);
    }
    const want = Math.max(3, Math.ceil(C.adults(v).length / 2));
    if (ears.length + 1 < want) { note(p, `Too few about for a moot tonight: ${num(ears.length + 1)} of the ${num(C.adults(v).length)} grown ones of ${v.name}. Another evening.`); m.next = r2(S.t + 0.5 * DAY); return false; }
    C.settle(p);
    const folk = [p, ...ears], bl = blows(v, folk), cases = [...bl, ...grudges(folk, bl)].slice(0, CASES), hd = headDue(v), law = lawDue(v);
    if (!cases.length && !hd && !law) { note(p, 'Nothing to bring before a moot tonight.'); m.next = r2(S.t + 10 * DAY); return false; }
    v.telling = { by: p.id, tale: 0, report: 0, moot: 1, ver: 0, t: S.t, until: S.t + dur / 3600, why: `to hold the moot of ${v.name}`, note: '', how: '', out: [], cases, hd: hd ? 1 : 0, law: law || null, n: folk.length };
    p.say = `Holding the moot of ${v.name}: "${cases.length ? 'Who has a quarrel to bring?' : hd ? 'Whom do we look to?' : 'There is a thing to settle.'}"`; C.flash.push({ p: p.id, icon: 'tale' });
    note(p, `Called the moot of ${v.name} at the fire: ${num(folk.length)} of us there.`);
    for (const q of ears) {
      const seat = C.seat(q, v, 2.4 + (q.id % 4) * 0.45), pn = C.callName(q, p), sit = dur + 20 + (q.id % 5) * 6, steps = [['go', ...seat], ['face', p.x, p.z], ['fx', 'company', 'tale', p.id]];
      let at = 0;
      cases.forEach((c, i) => { const t = c.x === q.id ? 60 + i * 75 : c.y === q.id ? 82 + i * 75 : 0; if (!t) return; steps.push(['do', Math.max(5, t - at), 'sit'], ['fx', 'mootSay', p.id, i], ['do', 9, 'tell']); at = t + 9; });
      steps.push(['do', Math.max(5, sit - at), 'sit']);
      C.planWhy([['go to the moot', 0, C.past(`${pn} is holding the moot of ${v.name} at the fire`)]]);
      plan(q, 'listen', steps, `${pn} has called the moot. Going to the fire.`);
      if (q.task && q.task.k === 'listen') C.hold(p, q);
    }
    // (the one who called it may be a party too: they speak from where they stand)
    cases.forEach((c, i) => { if (c.x === p.id) mootSay(p, v, i); });
  };
  function mootSay(q, v, i) {
    const tg = v.telling, c = tg && tg.cases && tg.cases[i]; if (!c) return;
    if (c.x === q.id && !c.said) {
      const y = C.living(c.y); if (!y) return; c.said = 1;
      c.began = c.blow ? '' : began(q, y); const words = c.blow ? `${y.name} struck me, and a blow is answered for here.` : `I hold a grudge against ${y.name}, and I would have it heard.`;
      q.say = `Before the moot: "${words}"`; note(q, c.blow ? `Brought ${y.name}'s blow before the moot.` : `Brought my grudge against ${y.name} before the moot.`); C.flash.push({ p: q.id, icon: 'talk' });
    } else if (c.y === q.id && c.said && c.sorry == null) {
      const x = C.living(c.x); if (!x) return; const mine = q.rel[x.id]?.a ?? 0, hd = C.living(tg.by);
      const will = Math.max(0.1, Math.min(0.9, (mine < C.BAD ? 0.55 : 0.8) + 0.5 * (q.g.warm - 0.5) + (hd && (q.rel[hd.id]?.a ?? 0) > C.FR ? 0.12 : 0)));
      c.sorry = chance(S, will) ? 1 : 0;
      q.say = c.sorry ? `Before the moot: "I was in the wrong, ${x.name}. I am sorry for it."` : 'Before the moot: "I will not say sorry for it."';
      note(q, c.sorry ? `Said sorry to ${x.name} before the moot.` : `Would not say sorry to ${x.name} before the moot.`); C.flash.push({ p: q.id, icon: 'talk' });
    }
  }
  // what was heard of one quarrel, in one of three shapes (by the moot's own count: the same words do not open every case).
  // Each says the same four things: who brought what against whom, how it began where that is on record, whether sorry
  // was said, and whether it was taken.
  function caseWords(x, y, c, took, k) {
    const X = x.name, Y = y.name, bg = c.began ? ` (${c.began})` : '', sh = ((k % 3) + 3) % 3;
    if (c.blow) {
      if (sh === 1) return c.sorry ? `${Y} answered for the blow struck at ${X}: ${Y} said sorry, and ${took ? `${X} took it` : `${X} would not take it`}.` : `${Y} was called to answer for the blow struck at ${X}, and would not say sorry.`;
      if (sh === 2) return c.sorry ? `${X} brought ${Y}'s blow before them. ${Y} said sorry for it, ${took ? `and ${X} let it go` : `but ${X} would not let it go`}.` : `${X} brought ${Y}'s blow before them. ${Y} would not say sorry for it.`;
      return `${Y}'s blow against ${X} was answered for: ${c.sorry ? `${Y} said sorry, and ${took ? `${X} took it` : `${X} would not take it`}` : `${Y} would not say sorry`}.`;
    }
    if (sh === 1) return c.sorry ? `${X} stood up against ${Y}${bg}. ${Y} said sorry before them all, ${took ? `and ${X} let it go` : `but ${X} would not let it go`}.` : `${X} stood up against ${Y}${bg}. ${Y} had no sorry to give, and the grudge stands.`;
    if (sh === 2) return c.sorry ? `${Y} was asked to answer ${X}'s grudge${bg}, and said sorry: ${took ? `${X} took it` : `${X} would not take it`}.` : `${Y} was asked to answer ${X}'s grudge${bg}, and would not say sorry. It holds.`;
    return `${X}'s grudge against ${Y} was heard${bg}: ${c.sorry ? `${Y} said sorry, and ${took ? `${X} took it` : `${X} would not take it`}` : `${Y} would not say sorry, and it holds`}.`;
  }
  FX.mootSay = (q, by, i) => { const v = village(q.village), tg = v && v.telling; if (!tg || !tg.moot || tg.by !== by || tg.until <= S.t) return; C.settle(q); mootSay(q, v, i); };
  // whom one would look to, and why: [id, key] (kin, friend, well: thinks well of them, known: the best known, head)
  function voiceFor(q, v, cands) {
    let top = null, s = -1e9;
    for (const c of cands) { if (c === q) continue; const a = (q.rel[c.id]?.a ?? 0) + (C.kin(q, c) ? 0.3 : 0), w = a + 0.02 * Math.min(12, c.renown || 0) + (c.age > ELDER ? 0.1 : 0) + (c.id === v.head ? 0.12 : 0) + 0.1 * c.g.wit; if (w > s) { s = w; top = c; } }
    if (!top) return null; const a = q.rel[top.id]?.a ?? 0;
    return [top.id, C.kin(q, top) ? 'kin' : a > C.FR ? 'friend' : a > 0.05 ? 'well' : top.id === v.head ? 'head' : 'known'];
  }
  const VOICE = { kin: (c) => `${c.sex === 'f' ? 'she' : 'he'} is my kin`, friend: (c) => `${c.sex === 'f' ? 'she' : 'he'} is my friend`, well: (c) => `I think well of ${c.sex === 'f' ? 'her' : 'him'}`, head: (c) => `we look to ${c.sex === 'f' ? 'her' : 'him'} already`, known: (c) => `none of us is better known than ${c.sex === 'f' ? 'she' : 'he'} is` };
  FX.mootClose = (p) => {
    const v = village(p.village), tg = v && v.telling; if (!tg || !tg.moot || tg.by !== p.id) return;
    const m = mootOf(v), there = S.people.filter((q) => !q.gone && q.task && q.task.k === 'listen' && q.task.held === p.id && q.age >= ADULT), folk = [p, ...there];
    tg.until = Math.min(tg.until, S.t); C.settle(p);
    const parts = [], who = [p.id], d = { n: m.n + 1, there: folk.length, cases: [], by: p.id };
    // (one who came late to their place answers as the moot closes)
    tg.cases.forEach((c, i) => { const x = C.living(c.x), y = C.living(c.y); if (!x || !y || !folk.includes(x) || !folk.includes(y)) return; if (!c.said) mootSay(x, v, i); if (c.sorry == null) mootSay(y, v, i); });
    const e0 = S.next;                                                     // (the line's own number, as emit will give it: kept with the regards it moves)
    for (const c of tg.cases) {
      const x = C.living(c.x), y = C.living(c.y); if (!x || !y || !c.said) continue;
      const rx = x.rel[y.id], ry = y.rel[x.id]; if (rx) rx.pz = S.t; if (ry) ry.pz = S.t;
      let took = 0;
      if (c.sorry) { took = chance(S, Math.max(0.1, Math.min(0.92, 0.68 + 0.4 * (x.g.warm - 0.5) - 0.5 * Math.max(0, c.depth - 0.5) + ((x.rel[p.id]?.a ?? 0) > C.FR || x === p ? 0.15 : 0)))) ? 1 : 0; }
      if (took) { C.like(x, y, 0.3, ['moot', e0, p.id]); C.like(y, x, c.mutual ? 0.3 : 0.15, ['mooted', e0, p.id]); note(x, `Took ${y.name}'s sorry at the moot.`); note(y, `${x.name} took my sorry at the moot.`); }
      else if (c.sorry) { note(x, `Heard ${y.name} say sorry at the moot. I am not ready to let it go.`); note(y, `${x.name} would not take my sorry at the moot.`); }
      else { y.renown = Math.max(0, (y.renown || 0) - (c.blow ? 0.3 : 0.1)); note(x, `${y.name} would not say sorry at the moot.`); }
      parts.push(caseWords(x, y, c, took, m.n + parts.length));
      d.cases.push([x.id, y.id, c.blow ? 'blow' : 'grudge', c.sorry ? 1 : 0, took, c.depth]); for (const id of [x.id, y.id]) if (!who.includes(id) && who.length < 6) who.push(id);
    }
    if (tg.cases.some((c) => c.blow) || v.customs.some((c) => c.k === 'law' && c.law === 'blows')) m.fights = r2(S.t);
    // the voices: whom the settlement looks to
    if (tg.hd && folk.length >= 3) {
      const cands = C.adults(v).filter((q) => !q.sick), tally = new Map(), voices = [];
      for (const q of folk) { const c = voiceFor(q, v, cands); if (!c) continue; voices.push([q.id, c[0], c[1]]); tally.set(c[0], (tally.get(c[0]) || 0) + 1); const to = C.living(c[0]); if (to) note(q, `Gave my voice to ${to.name} at the moot: ${VOICE[c[1]](to)}.`); }
      const was = C.living(v.head), rank = [...tally.entries()].sort((a, b) => b[1] - a[1] || (a[0] === v.head ? -1 : b[0] === v.head ? 1 : (C.living(b[0])?.age ?? 0) - (C.living(a[0])?.age ?? 0))), top = rank[0];
      if (top) {
        const h = C.living(top[0]), n = top[1], all = voices.length; d.head = { to: h.id, n, all, was: was ? was.id : 0, voices };
        if (!was || was.id !== h.id || was.village !== v.id) {
          const wn = was && was.village === v.id ? tally.get(was.id) || 0 : -1;
          parts.push(`The voices were given: ${num(n)} of ${num(all)} named ${h.name}, and ${v.name} looks to ${h.sex === 'f' ? 'her' : 'him'} now${wn >= 0 ? `; ${was.name}, whom it looked to before, had ${wn ? num(wn) : 'none'}` : ''}.`);
          v.head = h.id; h.renown = (h.renown || 0) + 1; C.touch(h); d.head.changed = 1; if (!who.includes(h.id)) who.push(h.id);
        } else parts.push(`The voices were given: ${num(n)} of ${num(all)} named ${h.name}, whom ${v.name} looks to still.`);
        m.headAt = r2(S.t);
      }
    }
    // a way agreed, or not, by the voices there
    if (tg.law && folk.length >= 3) {
      const L = tg.law, K = LAWS[L.k]; let f = 0, a = 0;
      for (const q of folk) {
        const side = q === p ? 1 : L.k === 'watch' ? ((q.gripe.wolves || 0) > 0.15 || q.kids.some((id) => { const c = C.living(id); return c && c.age < 12; }) ? 1 : q.g.nerve > 0.7 ? -1 : (q.rel[p.id]?.a ?? 0) >= 0 ? 1 : -1)
          : (q.wounds.length || q.g.warm > 0.45 ? 1 : q.g.nerve > 0.75 ? -1 : (q.rel[p.id]?.a ?? 0) >= 0 ? 1 : -1);
        if (side > 0) f++; else a++;
      }
      d.law = { k: L.k, f, a, cause: L.cause, ok: f > a ? 1 : 0 };
      if (f > a) {
        v.customs.push(L.k === 'watch' ? { k: 'watch', law: 1, since: S.t, text: K.text, ev: e0 } : { k: 'law', law: L.k, since: S.t, text: K.text, ev: e0 }); S.loreRev++;
        parts.push(`A way was agreed, ${num(f)} ${f === 1 ? 'voice' : 'voices'} to ${a ? num(a) : 'none'}: ${K.said}. ${cap1(L.why)}.`);
      } else parts.push(`${cap1(nameOf(p.id))} put it that ${K.said}, but the voices were ${num(f)} for and ${num(a)} against, and it was let lie.`);
    }
    const text = `${m.n % 3 === 1 ? `${cap1(num(folk.length))} came to the moot of ${v.name} at the fire.` : m.n % 3 === 2 ? `${v.name} held its moot at the fire, ${num(folk.length)} there.` : `The moot of ${v.name} met at the fire, ${num(folk.length)} there.`} ${parts.join(' ') || 'Nobody who had a quarrel stood up to bring it.'}`;
    const ev = emit('moot', text, { who, v: v.id, x: v.x + 0.5, z: v.z + 0.5, because: [tg.law ? tg.law.cause : 0].filter(Boolean), w: d.head && d.head.changed ? 3 : 2, d });
    m.n++; m.last = ev; m.t = r2(S.t); m.next = r2((day() + MOOT_EVERY) * DAY + 12);
    p.say = '"The moot is done."'; note(p, `Closed the moot of ${v.name}.`);
    C.release(p, (q) => (there.includes(q) ? `The moot of ${v.name} is over.` : ''), false);
  };

  // --- crafts under the great roof ---------------------------------------------------------------------------------------
  const work = (p, k, h) => { p.work[k] = (p.work[k] || 0) + h; };
  const door = (b) => [b.x + b.w / 2, b.z + b.d + 0.45];
  function craftJobs(v, add, c) {
    const r = C.raised2Of(v); if (!r || c.dark || (C.alight && C.alight(r))) return; const st = v.stock, [dx, dz] = door(r);
    if (r.kind === 'hall' && (st.tools || 0) < Math.max(3, v.pop / 3) && C.spareFor(v, 'wood') >= 3) add('join', 0.44, dx, dz, 'make hafts and pegs at the hall', { id: r.id, key: `jn${r.id}`, n: 1, adult: true, skill: 'craft', why: `there is wood to spare, and ${v.name} has few tools` });
    if (r.kind === 'loft' && (st.nets || 0) < 3 && (st.thatch || 0) >= 6) add('nets', 0.44, dx, dz, 'knot a net in the loft', { id: r.id, key: `nt${r.id}`, n: 1, adult: true, skill: 'craft', why: `there are reeds put by, and ${v.name} has ${(st.nets || 0) < 1 ? 'no net' : 'few nets'} for its fishers` });
  }
  FX.joined = (p, id) => { const v = village(p.village); if (!p.carry || p.carry[0] !== 'wood') return false; p.carry = null; v.stock.tools = (v.stock.tools || 0) + 0.5; C.learn(p, 'craft', 'join', 1); note(p, 'Made hafts and pegs at the bench in the hall.'); };
  FX.netted = (p, id) => { const v = village(p.village); if (!p.carry || p.carry[0] !== 'thatch') return false; p.carry = null; v.stock.nets = (v.stock.nets || 0) + 1; C.learn(p, 'craft', 'nets', 1); note(p, 'Knotted a net of reed cord in the loft.'); };
  // a net from the loft takes half as many fish again, and wears
  const fish0 = FX.fish; FX.fish = (p) => {
    const v = village(p.village), had = p.carry && p.carry[0] === 'fish' ? p.carry[1] : 0, r = fish0(p); if (r === false || p.gone) return r;
    const got = (p.carry && p.carry[0] === 'fish' ? p.carry[1] : 0) - had;
    if (got > 0 && (v.stock.nets || 0) >= 1 && C.raised2Of(v) && C.raised2Of(v).kind === 'loft') { const more = Math.ceil(got / 2); p.carry[1] += more; v.stock.nets = Math.max(0, v.stock.nets - 0.03); note(p, `The net from the loft took ${more === 2 ? 'a fish' : `${num(more / 2)} fish`} more.`); }
    return r;
  };
  // where there is a shearing barn, the fleece is rolled and kept dry under it: three where two were kept
  const shear0 = FX.shear; FX.shear = (p, id) => {
    const v = village(p.village), r = shear0(p, id); if (r === false) return r;
    // (build 72: the shearing is a craft wherever sheep are shorn, and whoever shears four and more of a flock in a season is
    // known for it; the barn's own gain, the third fleece kept dry, is the barn's still)
    work(p, 'shear', 0.9);
    const b = C.raised2Of(v); if (b && b.kind === 'barn') { v.stock.wool += 1; note(p, 'Rolled the fleece for the shearing barn, where it keeps dry.'); }
    return r;
  };

  // --- keeping a standing ------------------------------------------------------------------------------------------------
  const lastMend = (b) => b.common.mend || b.common.ded;
  // (build 73) too few to keep up the work its standing rests on: [the people, the room that work gives] or null
  const THIN = C.THIN = { share: 0.45, days: 183, over: 30, loads: 3, wait: 20, kept: 3 };
  const topWork = (v, b) => (v.lvW3 ? v.lvW3 === b.id : v.lvW2 ? v.lvW2 === b.id : v.lvW === b.id);
  const thinOf = (v, b) => { if (!topWork(v, b)) return null; const n = C.members(v).length, R = LEVELS[lvOfWork(b.kind)].room; return n < THIN.share * R ? [n, R] : null; };
  const wordOf = (k) => WORKS[k].word;
  function lose(v, b, why) {
    const was = lvOf(v), k = b.kind, L = lvOfWork(k);
    if (L >= 3) v.lvW3 = 0; else if (L >= 2) v.lvW2 = 0; else v.lvW = 0;
    v.lv = Math.max(0, was - 1); if (!v.lv) v.lv = undefined;
    v.lost = { k, t: r2(S.t), why, id: why === 'neglect' ? b.id : 0, x: b.x, z: b.z, said: 0, try: 0, was };
  }
  // (a work burned down or fallen in: marked as it goes, and said within the hour, once the fire's own line is written)
  const razed0 = C.razed; C.razed = (b) => {
    if (isWork(b) && b.prog >= 1 && b.common && b.common.ded && !b.gave) { const v = village(b.v); if (v && (v.lvW === b.id || v.lvW2 === b.id || v.lvW3 === b.id)) lose(v, b, b.common.fell ? 'fell' : 'fire'); else if (v && v.lost && v.lost.id === b.id) { v.lost.id = 0; v.lost.why = b.common.fell ? 'fell' : 'fire'; v.lost.said = 0; } }
    return razed0(b);
  };
  const roomOf = (v) => LEVELS[lvOf(v)];
  C.mootHour = () => {
    marketHour();
    for (const v of S.villages) {
      const lo = v.lost; if (!lo || lo.said || !v.pop) continue; lo.said = 1;
      const W0 = wordOf(lo.k), L = roomOf(v), fire = lo.why === 'fire' ? [...S.events].reverse().find((e) => e.type === 'fire' && e.v === v.id && S.t - e.t < 3) : null;
      lo.ev = emit('fallen', lo.why === 'neglect' && lo.few ? `The ${W0} at ${v.name} stands neglected: ${v.name} has been too few to keep it up, ${num(lo.few[0])} where it gave room for ${num(lo.few[1])}, and its yearly mending was not done. ${v.name} is a ${L.word} again, with room for ${L.room}, until it is mended.`
        : lo.why === 'neglect' ? `The ${W0} at ${v.name} stands neglected: nobody has mended it in two years. ${v.name} is a ${L.word} again, with room for ${L.room}, until it is mended.`
        : `${v.name} has lost its ${W0}: ${lo.why === 'fire' ? 'it burned down' : 'it stood neglected for a year, and fell in'}. ${v.name} is a ${L.word} again, with room for ${L.room}, until the ${W0} is raised again.`,
      { v: v.id, x: lo.x + 1, z: lo.z + 1, because: [fire ? fire.id : 0].filter(Boolean), w: 3, d: { work: lo.k, why: lo.why, lv: lvOf(v), was: lo.was, ...(lo.few ? { few: lo.few } : {}) } });
      for (const q of C.adults(v)) C.think(q, 'lost', -0.06, 8 * DAY, lo.ev);
    }
  };
  C.mootDaily = (v) => {
    if (!v.pop) return;
    marketDaily(v);
    // whose craft each of the settlement's is: the one who has given it most hours of late
    // (build 72: and it stays theirs between spells of it: the nets are knotted when nets are wanted and the shearing is a
    // season, so the hours fall away and the name went with them. Now the one who last had the craft keeps it while they
    // live there grown and well enough to work, until another has given it more hours of late)
    { let cr; const was = v.craft || {}, r2k = C.raised2Of(v), can = { join: !!r2k && r2k.kind === 'hall', nets: !!r2k && r2k.kind === 'loft', shear: true, gate: !!C.ringOf(v), mason: C.stoneWay(v) };      // (build 73: the Mason: whoever has broken most stone of late, where the settlement builds in stone)      // (build 72: a craft is held only where the work for it stands)
      for (const k of ['join', 'nets', 'shear', 'gate', 'mason']) { if (!can[k]) continue; const wk = k === 'mason' ? 'mine' : k, top = best(C.adults(v).filter((q) => (q.work[wk] || 0) >= (k === 'shear' ? 3 : 1.5)), (q) => q.work[wk]), old = C.living(was[k]), keep = old && old.village === v.id && old.age >= ADULT ? old : null;
      const has = top && (!keep || top === keep || (top.work[wk] || 0) > (keep.work[wk] || 0)) ? top : keep; if (has) (cr || (cr = {}))[k] = has.id; } v.craft = cr; }
    // works from before upkeep was kept: the first mending falls due within sixty days, never at once
    for (const b of worksOf(v)) { const cm = b.common; if (!cm.mend && S.t - cm.ded > YEAR && !cm.negl) cm.mend = r2(S.t - YEAR + (b.id % 60) * DAY); }
    for (const b of worksOf(v)) {
      const cm = b.common, since = S.t - lastMend(b);
      // (build 73) decline: the work a settlement's standing now rests on wants a settlement's hands. Each day it stands with
      // under four in ten of the people that work gives room for is counted (cm.thin, since its last mending); with half a
      // year of such days its yearly mending is not taken up while it is still so few, and thirty days past due the work
      // stands neglected (v.lost.few: [the people, the room]). Winning it back then takes three mendings, not one.
      const few = thinOf(v, b);
      // (once let go and won back, it is kept up three years whatever their number: cm.won)
      if (few && !cm.negl && !(cm.won && S.t - cm.won < THIN.kept * YEAR)) cm.thin = (cm.thin || 0) + 1;
      if (!cm.negl && !v.lost && few && since >= YEAR + THIN.over * DAY && (cm.thin || 0) >= THIN.days) { cm.negl = r2(S.t); cm.nm = 0; lose(v, b, 'neglect'); v.lost.few = few; }
      else
      if (!cm.negl && since >= 2 * YEAR && !v.lost && (v.lvW === b.id || v.lvW2 === b.id || v.lvW3 === b.id)) { cm.negl = r2(S.t); lose(v, b, 'neglect'); }
      else if (cm.negl && S.t - cm.negl >= YEAR) { cm.fell = 1; C.razed(b); C.buildRev++; }
    }
    const lo = v.lost;
    // a work lost is raised again without a new debate: marked out where it stood (or where there is room), half its stone to hand
    if (lo && !lo.id && lo.said && !C.workOf(v) && !v.cond.famine && S.t - lo.t >= 3 * DAY && S.t - (lo.try || 0) >= 60 * DAY) {
      const p = caller(v); if (!p) return; lo.try = r2(S.t);
      const def = BUILD[lo.k]; let x = lo.x, z = lo.z, same = true;
      for (let dz = 0; dz < def.d && same; dz++) for (let dx = 0; dx < def.w; dx++) if (!C.T.inside(x + dx, z + dz) || S.land.occ[C.T.idx(x + dx, z + dz)] !== 0) { same = false; break; }
      if (!same) { const s = C.chooseSite(p, v, lo.k); if (!s) return; x = s.x; z = s.z; }
      const stone = Math.floor((needOf(lo.k).stone || 0) / 2), W0 = wordOf(lo.k);
      const ev = emit('rebuild', `${nm(p)} marked out the ${W0} of ${v.name} again${same ? ' where the old one stood' : ''}: ${lo.why === 'fire' ? 'it burned' : 'it fell in'} ${agoDays(lo.t)}${stone ? `, and ${num(stone)} of its stones lie there still` : ''}.`, { who: [p.id], v: v.id, x: x + 1, z: z + 1, because: [lo.ev], w: 2, d: { work: lo.k, stone, same: same ? 1 : 0 } });
      const b = C.raise(v, lo.k, x, z, false, { owner: p.id, why: 'where the old one stood', ev });
      b.gripe = 'room'; b.got.stone = stone;
      b.common = { k: lo.k, by: p.id, deb: ev, t: S.t, hh: null, shares: {}, gifts: [], wait: {}, res: 0, ded: 0, st: 0, name: '', open: 0, fed: 0, dedAt: 0, top: 0, rite: 0, giftEv: null, re: 1 };
      if (lvOfWork(lo.k) === 2) { b.common.team = {}; b.common.brand = 0; }
      v.wk = b.id; p.proj = b.id; C.postJobs(v);
    }
  };
  // the yearly mending; and a work standing neglected is mended back to its standing
  function keepJobs(v, add, c) {
    if (c.dark) return;
    for (const b of worksOf(v)) {
      const cm = b.common, since = S.t - lastMend(b); if (since < YEAR || (C.alight && C.alight(b))) continue;
      const M = MEND[b.kind] || ['wood', 'mended it'], have = Math.floor(v.stock[M[0]] || 0) - (M[0] === 'wood' ? C.fireKeep(v) : 0); if (have < 2) continue;
      // (build 73: too few for it, half the year and still: the mending is let go, and the one they look to says so, once)
      const few = !cm.negl && (cm.thin || 0) >= THIN.days ? thinOf(v, b) : null;
      if (few) { if (!cm.thinSaid) { const h = caller(v); if (h) { cm.thinSaid = 1; note(h, `We are ${num(few[0])}, and the ${wordOf(b.kind)} was raised for ${num(few[1])}. Its mending is more than we can spare hands for this year.`); } } continue; }
      // (build 73) a work let go for want of hands is taken up again twenty days on, when the loss has been felt, a mending a day
      if (cm.negl && v.lost && v.lost.id === b.id && v.lost.few && (S.t - cm.negl < THIN.wait * DAY || cm.nmd === Math.floor(S.t / DAY))) continue;
      const [dx, dz] = door(b);
      add('upkeep', cm.negl ? 0.7 : 0.5, dx, dz, `mend the ${wordOf(b.kind)}`, { id: b.id, key: `md${b.id}`, n: 1, adult: true, skill: 'build', why: cm.negl ? `the ${wordOf(b.kind)} stands neglected, and ${v.name} has lost a standing by it` : `the ${wordOf(b.kind)} has not been mended for ${S.t - lastMend(b) >= 2 * YEAR ? 'two years' : 'a year'}` });
    }
  }
  FX.mended = (p, id) => {
    const b = building(id), v = village(p.village); if (!b || !isWork(b) || !p.carry) return false; const M = MEND[b.kind] || ['wood', 'mended it'];
    if (p.carry[0] !== M[0]) return false; const cm = b.common, was = cm.negl;
    if (was && v.lost && v.lost.id === b.id && v.lost.few && (S.t - cm.negl < THIN.wait * DAY || cm.nmd === Math.floor(S.t / DAY))) return false;   // (build 73: not yet, see keepJobs)
    p.carry = null;
    // (build 73) a work let go for want of hands is won back by three mendings: the first two are said, and it stands neglected still
    if (was && v.lost && v.lost.id === b.id && v.lost.few && (cm.nm || 0) + 1 < THIN.loads) {
      cm.nm = (cm.nm || 0) + 1; cm.nmd = Math.floor(S.t / DAY); C.learn(p, 'build', 'build', 0.4); note(p, `Worked at the ${wordOf(b.kind)}: ${M[1]}. It wants ${cm.nm === THIN.loads - 1 ? 'one more day' : `${num(THIN.loads - cm.nm)} more days`} of mending before it is sound.`);
      C.postJobs(v); return;
    }
    cm.mend = r2(S.t); cm.thin = 0; cm.thinSaid = 0; C.learn(p, 'build', 'build', 0.4); note(p, `Mended the ${wordOf(b.kind)}: ${M[1]}.`);
    if (was && v.lost && v.lost.id === b.id) {
      cm.negl = 0; if (v.lost.few) cm.won = r2(S.t); const L = lvOfWork(b.kind); if (L >= 3) v.lvW3 = b.id; else if (L >= 2) v.lvW2 = b.id; else v.lvW = b.id;
      v.lv = Math.min(LEVELS.length - 1, lvOf(v) + 1); const lo = v.lost; v.lost = undefined; const R = roomOf(v);
      emit('restored', `${nm(p)} mended the ${wordOf(b.kind)} at ${v.name}: ${M[1]}. ${v.name} is a ${R.word} again, with room for ${R.room}.`, { who: [p.id], v: v.id, x: b.x + b.w / 2, z: b.z + b.d / 2, because: [lo.ev], w: 2, d: { work: b.kind, lv: lvOf(v) } });
    }
    C.postJobs(v);
  };
  // a raising given up: what the households gave comes home to the store
  const give0 = C.giveUp; C.giveUp = (v, b) => {
    const e = give0(v, b);
    if (isWork(b) && b.common) {
      const cm = b.common, W0 = WORKS[b.kind], n = Object.keys(cm.shares || {}).length; let back = 0;
      if (lvOfWork(b.kind) < 2) { back = Math.floor(cm.res || 0); cm.res = 0; if (W0.food !== 'hay') v.stock[W0.food] = (v.stock[W0.food] || 0) + back; else back = 0; }
      else { back = n * W0.share; v.stock[W0.food] = (v.stock[W0.food] || 0) + back; }
      if (back > 0 && v.pop) emit('pledge', `What the households gave to the ${W0.word} at ${v.name} came home: ${num(back)} ${W0.food === 'wood' ? 'logs' : W0.food === 'stone' ? 'stones' : `measures of ${W0.food}`} went back to the ${W0.food === 'wood' ? 'woodpile' : W0.food === 'stone' ? 'stone heap' : 'store'}, from ${n === 1 ? 'one household' : `${num(n)} households`}.`, { v: v.id, x: b.x + b.w / 2, z: b.z + b.d / 2, because: [typeof e === 'object' ? e.id : e], w: 1, d: { b: b.id, back, n } });
      cm.shares = {}; cm.hh = null; b.got.share = 0;
    }
    return e;
  };

  // --- the ring and its gate (a Town's) -----------------------------------------------------------------------------------
  // The gate is barred at dusk and opened in the morning by whoever takes the job; a gate nobody bars stands open all night.
  const gateAt = (b) => [b.x + b.w / 2, b.z + b.d + 0.5];
  function gateJobs(v, add, c) {
    const b = C.ringOf(v); if (!b) return; const cm = b.common, [gx, gz] = gateAt(b), W0 = wordOf(b.kind), dusk = c.dark || c.h >= c.down - 0.75;
    if (dusk && !cm.bar) add('gate', 0.86, gx, gz, 'bar the gate', { id: b.id, key: `gt${b.id}`, n: 1, adult: true, why: `night is coming on, and the gate of the ${W0} stands open` });
    else if (!dusk && cm.bar && c.h >= c.up + 0.25) add('gate', 0.7, gx, gz, 'open the gate', { id: b.id, key: `gt${b.id}`, n: 1, adult: true, why: `it is day, and the gate of the ${W0} is still barred` });
  }
  FX.gateBar = (p, id) => {
    const b = building(id), c = C.sun(); if (!b || !b.common) return false; const dusk = c.dark || c.h >= c.down - 0.75, cm = b.common;
    if (dusk === !!cm.bar) return false;
    cm.bar = dusk ? 1 : 0; cm.barBy = p.id; C.learn(p, null, 'gate', 0.5); note(p, dusk ? `Barred the gate of the ${wordOf(b.kind)} for the night.` : `Opened the gate of the ${wordOf(b.kind)} for the day.`);
  };
  // wolves gone round a ring whose gate is barred: said once in ten days
  C.prowl = (v, ring, pk, empty = false) => {
    if (S.t - (v.prowl || -1e9) < 10 * DAY) return; v.prowl = r2(S.t); const by = C.living(ring.common.barBy);
    const pm = mootOf(v); pm.pn = (pm.pn || 0) + 1;
    if (empty) { emit('prowl', pm.pn % 2 ? `Wolves came down on ${v.name} in the night and went round its ${wordOf(ring.kind)}. The gate was barred${by ? ` (${by.name} had barred it)` : ''}, and they found no way in.` : `The pack was at the gate of ${v.name} again in the night. ${by ? `${by.name} had barred it` : 'It was barred'}, and they could not get in.`, { who: by ? [by.id] : [], v: v.id, x: ring.x + ring.w / 2, z: ring.z + ring.d, because: [pk.ev], w: 2, d: { b: ring.id, empty: 1 } }); return; }
    emit('prowl', pm.pn % 2 ? `Wolves came down on ${v.name} in the night and went round its ${wordOf(ring.kind)}. The gate was barred${by ? ` (${by.name} had barred it)` : ''}, and they could not get at the flock inside.`
      : `The pack was at the gate of ${v.name} again in the night. ${by ? `${by.name} had barred it` : 'It was barred'}, and the flock inside the ${wordOf(ring.kind)} was not touched.`, { who: by ? [by.id] : [], v: v.id, x: ring.x + ring.w / 2, z: ring.z + ring.d, because: [pk.ev], w: 2, d: { b: ring.id } });
  };

  // --- market day ---------------------------------------------------------------------------------------------------------
  // A Village or a Town keeps a market every twentieth day, from late morning, if another settlement is on good enough
  // terms to come: carriers from the others bring their goods to it that day (work.js), and what changed hands is said.
  //   v.mkt  { day, deals: [[carrier, from, res, n, want, k]], n (how many of its own came to look), ev }
  const marketOn = (v) => !!C.raised2Of(v) && day() % 20 === v.id % 20 && S.villages.some((u) => u.id !== v.id && u.pop > 0 && (u.rel[v.id] ?? 0) > -0.25 && dist(u.x, u.z, v.x, v.z) < 140);
  C.marketDay = (v) => !!v.mkt && v.mkt.day === day() && !v.mkt.ev;
  function marketDaily(v) {
    if (!marketOn(v) || (v.mkt && v.mkt.day === day()) || v.gather || v.cond.famine) return;
    const at = day() * DAY + 10.5; v.mkt = { day: day(), deals: [], n: 0, ev: 0, until: at + 4.5, last: v.mkt ? v.mkt.last : 0, from: v.mkt ? v.mkt.from : [] };
    v.gather = { kind: 'market', at, until: at + 4.5, say: `Market day at ${v.name}.` };
  }
  C.marketOption = (p, v, add, g) => {
    if (S.t < g.at || S.t >= g.until || p.age < ADULT || S.weather.kind === 'storm' || !v.mkt || (p.mkt || 0) === v.mkt.day) return;
    const n = v.mkt.deals.length; if (!n) return;                           // (nothing to walk round until a load has come in)
    add(1.3, 'walk round the market', () => {
      p.mkt = v.mkt.day; v.mkt.n++;
      plan(p, 'feast', [['go', v.sx + ((p.id % 5) - 2) * 0.8, v.sz + 1.2 + (p.id % 3) * 0.6], ['face', v.sx, v.sz], ['do', between(S, 200, 420), 'idle'], ['fx', 'marketed']], n ? `Market day at ${v.name}. Going to see what has come in.` : `Market day at ${v.name}. Going to see if anybody has come.`);
    }, `it is market day at ${v.name}`);
  };
  FX.marketed = (p) => { C.settle(p); const v = village(p.village), n = v.mkt ? v.mkt.deals.length : 0; if (n) { p.need.joy = Math.min(1, p.need.joy + 0.12); p.need.social = Math.min(1, p.need.social + 0.15); } note(p, n ? `Walked round the market: ${num(n)} ${n === 1 ? 'load' : 'loads'} had come in.` : 'Walked round the market. Nobody had come yet.'); };
  const trade0 = FX.trade; FX.trade = (p, uid, want) => {
    const u = village(uid), had = p.carry ? [...p.carry] : null, r = trade0(p, uid, want);
    if (u && had && C.marketDay(u)) { const k = p.carry && p.carry[0] === want ? p.carry[1] : 0; u.mkt.deals.push([p.id, p.village, had[0], had[1], want, k]); note(p, `Traded at the market of ${u.name}: ${had[1]} ${had[0]} for ${k} ${want}.`); }
    return r;
  };
  function marketHour() {
    for (const v of S.villages) {
      const m = v.mkt, g = v.gather; if (!m || m.ev || S.t < m.until) continue;
      if (g && g.kind === 'market') v.gather = null; m.ev = -1; if (!m.deals.length) continue;
      // (one carrier's loads of the same goods are told as one)
      const sum = []; for (const [id, vid, res, n, want, k] of m.deals) { const o = sum.find((x) => x[0] === id && x[2] === res && x[4] === want); if (o) { o[3] += n; o[5] += k; o[6]++; } else sum.push([id, vid, res, n, want, k, 1]); }
      const who = [], from = [], parts = sum.slice(0, 4).map(([id, vid, res, n, want, k, trips]) => { const u = village(vid); if (who.length < 4) who.push(id); if (u && !from.includes(u.id)) from.push(u.id); return `${nameOf(id)} of ${u ? u.name : 'elsewhere'} brought ${n} ${res}${trips > 1 ? ` in ${num(trips)} loads` : ''} and took home ${k ? `${k} ${want}` : 'nothing'}`; });
      m.ev = emit('market', `Market day at ${v.name}: ${list(parts)}${sum.length > 4 ? `, and ${num(sum.length - 4)} more came with goods` : ''}.${m.n ? (Math.floor(m.day / 20) % 2 ? ` ${cap1(num(m.n))} of ${v.name} came to look.` : ` ${cap1(num(m.n))} of ${v.name} walked round it.`) : ''}`, { who, v: v.id, x: v.sx, z: v.sz, w: 2, d: { deals: m.deals, from, n: m.n } });
      m.last = m.ev; m.from = from;
    }
  }

  // --- jobs, and their steps ---------------------------------------------------------------------------------------------
  C.mootJobs = (v, add) => { const c = C.sun(); craftJobs(v, add, c); keepJobs(v, add, c); gateJobs(v, add, c); };
  C.mootJob = (p, v, job) => {
    const b = building(job.id); if (!b) return null; const go = (x, z) => ['go', x, z], [dx, dz] = door(b), face = ['face', b.x + b.w / 2, b.z + b.d / 2];
    switch (job.k) {
      case 'join': return [go(...yardSpot(v, PILE.wood)), ['do', 4, 'lift'], ['fx', 'take', 'wood', 1, 1], go(dx, dz), face, ['do', 1500, 'carve'], ['fx', 'joined', b.id]];
      case 'nets': return [go(...yardSpot(v, PILE.thatch || PILE.wood)), ['do', 4, 'lift'], ['fx', 'take', 'thatch', 2], go(dx, dz), face, ['do', 1500, 'weave'], ['fx', 'netted', b.id]];
      case 'gate': return [go(...gateAt(b)), face, ['do', 20, 'lift'], ['fx', 'gateBar', b.id]];
      case 'upkeep': { const M = MEND[b.kind] || ['wood']; return [go(...yardSpot(v, PILE[M[0]] || PILE.wood)), ['do', 4, 'lift'], ['fx', 'take', M[0], 2, ...(M[0] === 'wood' ? [1] : [])], go(dx, dz), face, ['do', 1800, M[0] === 'thatch' ? 'thatch' : M[0] === 'stone' ? 'lift' : 'hammer'], ['fx', 'mended', b.id]]; }
    }
    return null;
  };

  // --- for the page ------------------------------------------------------------------------------------------------------
  C.mootRead = (v) => {
    const out = { moot: null, laws: !(C.raised2Of(v) || v.moot) ? [] : v.customs.filter((c) => c.law).map((c) => ({ text: c.text, since: c.since })), lost: null };
    if (C.raised2Of(v) || v.moot) { const m = v.moot, e = m && m.last ? evOf(m.last) : null; out.moot = { n: m ? m.n : 0, last: e ? { id: e.id, text: e.text, t: e.t } : null, due: !!m && S.t >= m.next }; }
    if (v.mkt && v.mkt.last > 0) { const e = evOf(v.mkt.last); if (e) out.market = { id: e.id, text: e.text, t: e.t, from: v.mkt.from || [] }; }
    const rg = C.ringOf(v); if (rg) out.ring = { id: rg.id, k: rg.kind, word: wordOf(rg.kind), barred: !!rg.common.bar };
    if (v.lost) out.lost = { k: v.lost.k, word: wordOf(v.lost.k), why: v.lost.why, t: v.lost.t, negl: !!v.lost.id };
    return out;
  };
  // happening now: a moot at the fire
  C.watchMore = (out) => {
    for (const v of S.villages) {
      const tg = v.telling; if (!tg || !tg.moot || !(tg.until > S.t)) continue; const p = C.living(tg.by); if (!p) continue;
      let n = 0; for (const q of S.people) if (!q.gone && q.task && q.task.k === 'listen' && q.task.held === p.id) n++;
      out.push({ key: `mootnow:${v.id}:${tg.t}`, kind: 'moot', text: `${p.name} is holding the moot of ${v.name} at the fire`, who: p.id, at: null, v: v.id, worth: 46 + 2 * n, score: 46 + 2 * n, t: tg.t, until: tg.until, lead: null });
    }
  };
  void between; void stepsOf;
}
