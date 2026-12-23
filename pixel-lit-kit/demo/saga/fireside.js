// Emberwick (build 72): talk at the fire, and more ways out of a grudge. A world of the second land only.
//
// Talk at the fire. Two sitting at their own settlement's fire who fall to talking (sim.js talk) say what is on their
// minds, in turns: the first says one thing that is so (a birth, a death or a wedding at this fire within ten days, wolves
// about, a party gone or a scout out, the work being raised or one lost, a grudge they hold and how it began, that they
// are hungry, cold, worn out, hurt, with child or without a roof, whom they are walking out with, or what most of their
// hours go to), the other answers it from their own state, or says their own thing, and the first may answer that. Each
// turn has a gesture (say, nod, shrug: the step's fifth place, p.gest, for the page). Nothing is drawn at random. What
// one has said is not said again for five days (p.ft). What comes of it: fear of the wolves spreads a little to one who
// hears of them; one told "let it lie" by a friend of the one they hold a grudge against keeps that counsel ten days
// (p.mw) and may go and mend it; two who find they think alike of a third, or grieve the same death, think a little
// better of each other. (tests listen: C.fireSaid, each turn as it is spoken: (speaker, hearer, topic, words))
//
// Ways out of a grudge. One whom another holds a grudge against, and who does not hold one back (or who was counselled
// at the fire to let it lie), may go and mend it: in the berry months with a basket of berries picked for them, else
// with a word of sorry for how it began. Taken, the grudge eases both ways and the reason is kept ('gift' and 'gifted',
// 'pardon' and 'pardoned'); either way a line says what was done and why. Not tried again with the same one for sixty days.
import { DAY, YEAR, ADULT, HELPS } from './clock.js?b=73';
import { stepsOf } from './build.js?b=73';
import { num } from './legends.js?b=73';
import { LEVELS } from './standing.js?b=73';
import { chance, dist, best } from './world.js?b=73';

// (what is their own standing state is not said again so soon: a grudge, a roof, their hours)
const AGAIN = { mind: 30, craft: 60, bitter: 6, ration: 12, head: 12, ruins: 60, hours: 120, grudge: 45, roof: 30, child: 20, court: 20, famine: 8, hurt: 15, lost: 30, work: 10 };
export const SAID_AGAIN = 5, NEWS_DAYS = 10, NEWS_FAR = 4, AMENDS_AGAIN = 120, RIPE = 10, COUNSEL_DAYS = 10, TURN = 9;
export const WORKWORD = { farm: 'the fields', fish: 'the fishing', wood: 'the woodcutting', build: 'building', mine: 'the stone', hunt: 'the hunt', cook: 'the cooking', heal: 'the sick', lore: 'the tales', herd: 'the flock', forage: 'foraging', guard: 'the watch', haul: 'carrying', join: 'the joiner\'s bench', nets: 'the nets', shear: 'the shearing' };
const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// how long ago, by the day: "today", "yesterday", "four days ago"
export const agoDay = (d) => (d < 1 ? 'today' : d === 1 ? 'yesterday' : `${num(d)} days ago`);
// how a grudge began, said by the one who holds it (x) of the other (y): from the regard's own record, [hour, how, line, more]
export function beganMine(b, y, nameOf) {
  if (!b) return ''; const how = b[1], more = b[3], M = nameOf(more), him = y.sex === 'f' ? 'her' : 'him';
  switch (how) {
    case 'words': return `we had words${more === 'f' ? ' at the fire' : more === 'w' ? ' at our work' : more === 't' ? ' at a telling' : ''}`;
    case 'blows': return 'we came to blows';
    case 'heard': return `I heard ${y.name} speak ill of me`;
    case 'badmouth': return M ? `${M} spoke ill of ${him} to me` : '';
    case 'side': return M ? `I took ${M}'s side in a fight with ${him}` : '';
    case 'caught': return `${y.name} heard me speak ill of ${him}`;
    default: return '';
  }
}
// what one says sorry for, to one who holds a grudge that began so (the holder's record)
export const sorryFor = (how) => (how === 'words' ? 'the hard words between them' : how === 'blows' ? 'the blows between them' : how === 'heard' ? 'what was said behind a back' : 'the bad blood between them');

export function installFireside(C) {
  const { S, FX, emit, village, note, plan } = C;
  C.fireSaid = [];
  if ((S.gen || 1) < 2) return;
  const r2 = (x) => Math.round(x * 100) / 100, day = () => Math.floor(S.t / DAY), daysAgo = (t) => Math.max(0, Math.floor((S.t - t) / DAY));
  const nameOf = (id) => (typeof id === 'number' && id ? C.anyone(id)?.name : null) || null;
  const reg = (a, b) => a.rel[b.id]?.a ?? 0;
  const restless = (q) => q.age >= ADULT && q.age < 32 && q.g.zest + q.g.nerve > 1.1;
  const smallKids = (q, under) => q.kids.map(C.living).filter((c) => c && c.age < under);

  // --- what has happened at this fire of late (looked at afresh each hour; kept outside the world) ----------------------
  const NEWS = new Set(['birth', 'death', 'wedding', 'attack', 'prowl', 'exodus', 'standing', 'fallen', 'restored', 'roofbolt',
    // (build 73) what else happens at a fire and is spoken of there
    'brawl', 'moot', 'market', 'stranger', 'trader', 'harvest', 'accident', 'debate', 'ration', 'epithet', 'sick', 'wolfkill', 'trade', 'head']);
  // (build 73) one thing is not told round the same fire for ever: news that is not the speaker's own is told three times
  // at a fire, and a standing state (the hunger, a work lost or going up, old walls) twice in a day (v.fnews, and v.fday for the day's count of a standing state); who has heard
  // what at the fire is kept (p.fh: the hour they first heard it), so one who had not can say so
  const CAPPED = { famine: 2, lost: 1, work: 2, ruins: 1, bitter: 1 }, TOLD = { brawl: 1, trader: 1, drover: 1, stranger: 2, market: 2 };   // (a fight is told once by one who only saw it; the two who fought speak for themselves)
  const toldN = (v, key) => (v.fnews && v.fnews[key]) || 0;
  const told = (v, key) => { const m = v.fnews || (v.fnews = {}); m[key] = (m[key] || 0) + 1; const ks = Object.keys(m); if (ks.length > 40) for (const k of ks.slice(0, ks.length - 40)) delete m[k]; };
  const hears = (x, ev) => { const m = x.fh || (x.fh = {}); if (m[ev] != null) return; m[ev] = r2(S.t); const ks = Object.keys(m); if (ks.length > 16) delete m[ks[0]]; };
  const CRAFT = { join: ['Joiner', 'craft'], nets: ['Net-maker', 'craft'], shear: ['Shearer', 'herd'], gate: ['Gatekeeper', 'guard'], mason: ['Mason', 'mine'] };
  const kinTo = (a, b) => C.kin(a, b) || C.kin(b, a) || a.spouse === b.id, his = (o) => (o.sex === 'f' ? 'her' : 'his'), himOf = (o) => (o.sex === 'f' ? 'her' : 'him');
  const newsAt = new Map();
  function newsOf(v) {
    const key = Math.floor(S.t), had = newsAt.get(v.id); if (had && had.t === key && had.n === S.events.length) return had.list;
    const list = [];
    for (let i = S.events.length - 1; i >= 0; i--) { const e = S.events[i]; if (S.t - e.t > NEWS_DAYS * DAY) break; if (e.v === v.id && NEWS.has(e.type)) list.push(e); }
    newsAt.set(v.id, { t: key, n: S.events.length, list }); return list;
  }

  // --- what is on somebody's mind, to say to q at the fire of v: [{ k, id, worth, words, gest, f }], best first ---------
  function mindOf(p, v, q) {
    const out = [], add = (k, id, worth, words, f = null, gest = 'say') => { const key = `${k}${id || ''}`, t = p.ft && p.ft[key]; if (t != null && S.t - t < (AGAIN[k] || SAID_AGAIN) * DAY) return; if (f && f.ev && !(f.mine || f.kin || f.grief) && toldN(v, f.ev) >= (TOLD[k] || 3)) return; if (CAPPED[k] && v.fday && v.fday[k] && v.fday[k][0] === day() && v.fday[k][1] >= CAPPED[k]) return; out.push({ k, id: id || 0, key, worth, words, f, gest }); };
    const grown = p.age >= ADULT, pop = C.members(v).length, big = pop >= 30;      // (where thirty or more live, others' news is spoken of by their kin and friends)
    const nearTo = (ids) => ids.some((id) => { const o = C.anyone(id); return !!o && (o.id === p.id || C.kin(p, o) || C.kin(o, p) || p.spouse === o.id || reg(p, o) > C.FR); });
    // (build 73) the rest of what happens at a fire: a fight, the moot's ruling, a market, a stranger taken in, a trader, the
    // harvest, a hurt, what was put to the fire, lean rations, a name given, sickness, a wolf killed, the drover, a new head
    function more(e, d, fresh, old) {
      const ago = agoDay(d), who = (e.who || []).map(C.anyone).filter(Boolean), own = (e.who || []).includes(p.id); if (old && !own) return;
      if (who.some((o) => o.id === q.id) && e.type !== 'moot' && e.type !== 'market') return;      // (not told to one it is about)
      switch (e.type) {
        case 'brawl': { if (who.length < 2 || (d > 2 && !own)) return; const o = own ? who.find((x) => x.id !== p.id) : null;
          if (own) { const boast = p.g.nerve > 0.7 && p.g.warm < 0.5, sorry = !boast && p.g.warm > 0.6; add('brawl', e.id, 67 + fresh, `${o.name} and I came to blows ${ago}.${boast ? ' I would do it again.' : sorry ? ' I am sorry for it now.' : ''}`, { ev: e.id, mine: 1, a: o.id }, boast ? 'say' : 'shrug'); }
          else add('brawl', e.id, 41 + fresh, `${who[0].name} and ${who[1].name} came to blows ${ago}.`, { ev: e.id, a: who[0].id, b: who[1].id }); return; }
        case 'moot': { const cs = (e.d && e.d.cases) || [], c = cs.find((x) => x[0] === p.id || x[1] === p.id) || cs[0], X = c && C.anyone(c[0]), Y = c && C.anyone(c[1]); if (!e.d) return;
          let tail = '';
          if (c && X && Y && !(X.id === q.id || Y.id === q.id)) tail = Y.id === p.id ? (c[3] ? ` I said sorry to ${X.name} before them all, and it was ${c[4] ? 'taken' : 'not taken'}.` : ` I would not say sorry to ${X.name}, and I will not.`) : X.id === p.id ? ` ${Y.name} ${c[3] ? 'said sorry to me' : 'would not say sorry to me'} before them all.` : ` ${Y.name} answered to ${X.name} there, and ${c[3] ? 'said sorry' : 'would not say sorry'}.`;
          add('moot', e.id, (own ? 69 : 49) + fresh, `The moot sat ${ago}, ${num(e.d.there)} of us there.${tail}`, { ev: e.id, x: tail && X ? X.id : 0, y: tail && Y ? Y.id : 0, sorry: c ? c[3] : 0 }); return; }
        case 'market': add('market', e.id, 41 + fresh, `It was market day at ${v.name} ${ago}.${e.d && e.d.n ? ` ${cap1(num(e.d.n))} of us went round it.` : ''}`, { ev: e.id }); return;
        case 'stranger': { if (!who.length || !/asked .+ for a place at the fire/.test(e.text) || who[0].gone) return;
          if (own) add('stranger', e.id, 60 + fresh, `I came out of the wild ${ago}, and ${v.name} gave me a place at its fire.`, { ev: e.id, mine: 1 });
          else if (who[0].village === v.id) add('stranger', e.id, 44 + fresh, `${who[0].name} came out of the wild ${ago} and asked for a place at our fire.`, { ev: e.id }); return; }
        case 'trader': { const m = e.text.match(/: (.+?), and the news/); if (m) add('trader', e.id, 36 + fresh, `A trader stopped at ${v.name} ${ago}: ${m[1]}.`, { ev: e.id }); return; }
        case 'harvest': { const m = e.text.match(/brought in (\d+) measures of grain/); if (m) add('harvest', e.id, 52 + fresh, `The harvest is in, ${ago}: ${m[1]} measures of grain.`, { ev: e.id }); return; }
        case 'accident': if (!own && who.length && !who[0].gone) add('accident', e.id, (kinTo(p, who[0]) ? 62 : 46) + fresh, `${e.text.replace(/\.$/, '')}, ${ago}.`, { ev: e.id, o: who[0].id }); return;
        case 'debate': { const D = e.d, by = D && C.anyone(D.by); if (!D || !D.work || !C.WORKS[D.work] || !by) return; const mine = by.id === p.id; if (by.id === q.id) return;
          add('debate', e.id, (mine ? 63 : 45) + fresh, `${mine ? 'I' : by.name} put ${C.WORKS[D.work].a} to the fire ${ago}, and it was ${D.out === 'agreed' ? 'agreed' : 'not agreed'}.`, { ev: e.id, by: by.id }); return; }
        case 'ration': if (v.cond.ration === e.id && e.d) add('ration', e.id, 50 + fresh, `We went on lean rations ${ago}: the store would last ${e.d.days} days at full bowls.`, { ev: e.id }, 'shrug'); return;
        case 'epithet': { const m = e.text.match(/calling (\S+) "(.+?)"/), o = who[0]; if (!m || !o || o.gone) return;
          add('epithet', e.id, (own ? 58 : 40) + fresh, own ? `They have taken to calling me "${m[2]}".` : `They have taken to calling ${o.name} "${m[2]}".`, { ev: e.id, mine: own ? 1 : 0 }); return; }
        case 'sick': { const o = who.find((x) => !x.gone && x.sick && e.d && x.sick.k === e.d.k && x.village === v.id && x.id !== p.id); if (!o || !e.text.toLowerCase().includes(`the ${e.d.k}`)) return;
          add('sick', e.id * 10 + (o.id % 10), (kinTo(p, o) ? 60 : 47) + fresh, `${o.name} has the ${e.d.k}.`, { ev: e.id, o: o.id }, 'shrug'); return; }
        case 'wolfkill': { const o = who[0]; if (!o || o.gone) return;
          if (own) add('wolfkill', e.id, 74 + fresh, `I killed a wolf ${ago}.${p.g.nerve > 0.6 ? ' Let the pack remember it.' : ''}`, { ev: e.id, mine: 1 });
          else add('wolfkill', e.id, 55 + fresh, `${o.name} killed a wolf ${ago}.`, { ev: e.id, o: o.id }); return; }
        case 'trade': { const m = e.text.match(/bought (a sheep|\d+ sheep) from a drover/); if (m) add('drover', e.id, 37 + fresh, `We bought ${m[1]} from a drover ${ago}.`, { ev: e.id }); return; }
        case 'head': { const o = who[0]; if (!o || v.head !== o.id) return; add('head', e.id, (own ? 60 : 43) + fresh, own ? `${v.name} looks to me now.` : `${v.name} looks to ${o.name} now.`, { ev: e.id, o: o.id, mine: own ? 1 : 0 }); return; }
        default:
      }
    }
    for (const e of newsOf(v)) {
      const d = daysAgo(e.t), fresh = 10 - d, old = d > NEWS_FAR;      // (news of others is spoken of for four days; one's own, ten)
      if (e.type === 'birth') {
        const kids = e.who.filter((id) => { const c = C.living(id); return c && S.t - c.born < (NEWS_DAYS + 1) * DAY && c.age < 1; }).map(C.living); if (!kids.length) continue;
        const mine = kids[0].mother === p.id || kids[0].father === p.id; if ((old || (big && !nearTo([kids[0].mother, kids[0].father].filter(Boolean)))) && !mine) continue; const names = kids.map((c) => c.name).join(' and ');
        add('birth', e.id, (mine ? 80 : 50) + fresh, mine ? `Our ${names} ${kids.length > 1 ? 'were' : 'was'} born ${agoDay(d)}.` : `${names} ${kids.length > 1 ? 'were' : 'was'} born to ${nameOf(kids[0].mother) || 'one of us'} ${agoDay(d)}. We are ${num(pop)} at this fire now.`, { ev: e.id, kids: kids.map((c) => c.id), mine: mine ? 1 : 0, pop: mine ? 0 : pop });
      } else if (e.type === 'death') {
        const dead = C.anyone(e.who[0]); if (!dead || dead.id === p.id) continue; const near = C.kin(p, dead) || C.kin(dead, p) || p.spouse === dead.id || reg(p, dead) > C.FR; if ((old || big) && !near) continue; const grief = p.th.some((t) => t[0] === 'grief' && t[2] > S.t);
        add('death', e.id, (near ? 85 : 45) + fresh, near && grief ? `${dead.name} died ${agoDay(d)}. I grieve for ${dead.sex === 'f' ? 'her' : 'him'}.` : `${dead.name} died ${agoDay(d)}.`, { ev: e.id, dead: dead.id, grief: near && grief ? 1 : 0 });
      } else if (e.type === 'wedding') {
        const mine = e.who.includes(p.id), o = mine ? C.living(e.who.find((id) => id !== p.id)) : null; if ((mine && (!o || o.id === q.id)) || ((old || (big && !nearTo(e.who))) && !mine)) continue;
        add('wedding', e.id, (mine ? 70 : 35) + fresh, mine ? `${o.name} and I were wed ${agoDay(d)}.` : `${nameOf(e.who[0])} and ${nameOf(e.who[1])} were wed ${agoDay(d)}.`, { ev: e.id, mine: mine ? 1 : 0 });
      } else if (e.type === 'attack' || e.type === 'prowl') {
        const fear = (p.gripe.wolves || 0) > 0.15;
        add('wolves', e.id, (fear ? 62 : 40) + fresh, e.type === 'prowl' ? `The wolves were at our gate ${agoDay(d)}. It was barred.` : `The wolves came at ${v.name} ${agoDay(d)}.${fear ? ' I do not sleep easy.' : ''}`, { ev: e.id, fear: fear ? 1 : 0 }, 'say');
      } else if (e.type === 'exodus') {
        const went = e.who.map(C.living).filter((x) => x && x.village !== v.id), kin = went.find((x) => C.kin(p, x) || C.kin(x, p));
        add('party', e.id, (kin ? 66 : 42) + fresh, `A party of ${num(e.who.length)} left ${v.name} ${agoDay(d)} for new ground.${kin ? ` ${kin.name} went with them, my own kin.` : ''}`, { ev: e.id, n: e.who.length, kin: kin ? kin.id : 0 }, 'say');
      } else if (e.type === 'standing' && e.d && LEVELS[e.d.lv]) {
        add('raised', e.id, 58 + fresh, `We raised the ${C.WORKS[e.d.work].word} ${agoDay(d)}. ${v.name} is a ${LEVELS[e.d.lv].word} now.`, { ev: e.id, b: e.d.b });
      } else if (e.type === 'roofbolt' && e.d) {
        const b = C.building(e.d.b); add('bolt', e.id, 64 + fresh, b && b.prog >= 1 ? `Lightning struck the ${C.WORKS[b.kind].word} ${agoDay(d)}, and it still stands.` : `Lightning struck our great roof ${agoDay(d)}, and it burned.`, { ev: e.id, stands: b && b.prog >= 1 ? 1 : 0 }, 'say');
      } else if (e.type === 'restored' && e.d) add('mended', e.id, 44 + fresh, `The ${C.WORKS[e.d.work].word} is mended, ${agoDay(d)}. We have our standing back.`, { ev: e.id });
      else more(e, d, fresh, old);
    }
    { const rs = C.ruinSaid && C.ruinSaid(p, v); if (rs && (v.rf[2] === p.id || S.t - v.rf[1] < 20 * DAY)) add('ruins', rs[0], v.rf[2] === p.id ? 61 : 30, rs[1], { dead: rs[0] }); }
    // a work lost, or one being raised
    if (v.lost) add('lost', day(), 60, v.lost.id ? `The ${C.WORKS[v.lost.k].word} stands neglected. It wants mending.` : `We have lost our ${C.WORKS[v.lost.k].word}${v.lost.why === 'fire' ? ': it burned' : ': it fell in'}. It must be raised again.`, { k: v.lost.k, negl: v.lost.id ? 1 : 0, why: v.lost.why });
    const w = C.workOf(v);
    if (w && !w.gave) { const n = stepsOf(w).length, W0 = C.WORKS[w.kind].word; add('work', w.id * 100 + w.step, 46, w.step ? `The ${W0} stands at ${num(w.step)} of its ${num(n)} steps.` : `The ground is marked out for the ${W0}.`, { b: w.id, step: w.step, n }); }
    // a scout out from here, or back
    for (const t of S.trips || []) {
      if (t.v !== v.id || t.end || !(t.st === 'out' || t.st === 'back' || t.st === 'telling' || t.st === 'told')) continue; const sc = C.living(t.by); if (!sc || sc.id === q.id) continue;
      if (sc.id === p.id) { if (t.st !== 'out') add('trip', t.id, 72, `I have been to look at the ground ${t.where}.`, { trip: t.id, mine: 1 }, 'say'); }
      else add('trip', t.id, 48, t.st === 'out' ? `${sc.name} has walked out to look at new ground ${t.where}.` : `${sc.name} is back from looking at the ground ${t.where}.`, { trip: t.id, out: t.st === 'out' ? 1 : 0 }, 'say');
    }
    // their own: a grudge, with child, hurt, hungry, cold, worn out, no roof, walking out
    if (grown) {
      let worst = null, wa = C.BAD;
      for (const id in p.rel) { const r = p.rel[id]; if (r.a >= wa || !r.badWhy || +id === q.id) continue; const y = C.living(+id); if (y && y.village === v.id) { wa = r.a; worst = y; } }
      if (worst) { const cl = beganMine(p.rel[worst.id].badWhy, worst, nameOf); add('grudge', worst.id, 52 + Math.min(20, Math.round(-wa * 20)), `I hold a grudge against ${worst.name}${cl ? `: ${cl}` : ''}.`, { y: worst.id, how: p.rel[worst.id].badWhy[1] }, 'shrug'); }
      if (p.preg && p.preg.told) add('child', 0, 68, 'I am with child.', {});
      const ct = C.courtOf && C.courtOf(p), cq = ct && C.living(ct.a === p.id ? ct.b : ct.a); if (cq && cq.id !== q.id) add('court', cq.id, 50, `${cq.name} and I are walking out together.`, { y: cq.id });
      const h = C.home(p); if (!h) add('roof', 0, 54, 'I have no roof of my own yet.', {}, 'shrug'); else if (h.kind === 'tent') add('roof', 1, 34, 'We still sleep under canvas.', {}, 'shrug');
    }
    if (v.cond.famine) add('famine', 0, 75, `We are going hungry at ${v.name}.`, {}, 'shrug');
    else if (p.need.food < 0.3) add('hungry', 0, 56, 'I am hungry.', {}, 'shrug');
    if (p.need.warm < 0.3) add('cold', 0, 50, 'I am cold through.', {}, 'shrug');
    if (p.wounds.length) add('hurt', 0, 57, 'I am hurt, and it mends slowly.', {}, 'shrug');
    if (p.need.rest < 0.25) add('tired', 0, 40, 'I am worn out.', {}, 'shrug');
    // (build 73) a year's mind: in the days after the day a mother, father, child, husband or wife died, a year or years ago
    { const mine = [[p.mother, 'mother'], [p.father, 'father'], ...p.kids.map((id) => [id, 'child']), [p.spouse, null]];
      for (const [id, rel0] of mine) { const d = id ? S.dead[id] : null; if (!d || d.cause === 'left' || d.left || d.died == null) continue; const days = Math.floor((S.t - d.died) / DAY), yrs = Math.floor(days / 365); if (yrs < 1 || days - yrs * 365 > 3) continue;
        const rel = rel0 || (d.sex === 'f' ? 'wife' : 'husband'); add('mind', d.id, 72, `It is ${yrs === 1 ? 'a year' : `${num(yrs)} years`} since my ${rel} ${d.name} died.`, { dead: d.id, mine: 1 }, 'shrug'); break; } }
    // (build 73) their craft, said with pride by the proud; a bitter night; and their hours only when there is nothing else
    if (grown && v.craft) for (const k in CRAFT) if (v.craft[k] === p.id) { add('craft', k, 38, `I am the ${CRAFT[k][0]} of ${v.name}.${p.g.zest > 0.6 ? ' It is my craft, and I am proud of it.' : ''}`, { c: k, boast: p.g.zest > 0.6 ? 1 : 0 }); break; }
    if (S.weather.temp < -2 && C.sun().dark) add('bitter', 0, 33, 'It is a bitter night.', {}, 'shrug');
    const top = C.topWork(p); if (!out.length && top && top[1] >= 5 && WORKWORD[top[0]]) add('hours', top[0], 20, `${cap1(num(top[1]))} of every ten of my hours of late went to ${WORKWORD[top[0]]}.`, { w: top[0], n: top[1] });
    return out.sort((a, b) => b.worth - a.worth || (a.key < b.key ? -1 : 1));
  }
  // what q answers to what p said: every answer that is true of q, the likeliest first (build 73: by their ties to who is
  // spoken of, and by their temper: the warm, the bold, the plain-spoken and the lively do not answer alike)
  function answers(q, p, v, T) {
    const f = T.f || {}, out = [], A = (k, words, gest = 'nod', x = {}) => { out.push({ k, words, gest, f: {}, ...x }); };
    const friend = (a, b) => reg(a, b) > C.FR, foe = (a, b) => reg(a, b) < C.BAD, kidsOf = (x) => smallKids(x, 12), old = Math.floor(q.age);
    const store = () => A('store', `The store holds ${num(Math.floor(C.foodDays(v)))} days' food as we sit here.`, 'say');
    const fearKids = () => { const kids = kidsOf(q); if (kids.length) A('kids', `I fear for my ${kids.length === 1 ? 'child' : 'children'}.`, 'shrug', { f: { n: kids.length } }); };
    switch (T.k) {
      case 'birth': { const kid = C.living((f.kids || [])[0]);
        if (f.mine) { if (friend(q, p) && q.g.zest > 0.6 && p.need.rest < 0.5) A('tease', 'You look as if you had not slept since.', 'say', { warm: 1 }); A('glad', `A child is good for ${v.name}. We are ${num(C.members(v).length)} at this fire now.`, 'nod', { f: { pop: C.members(v).length } }); }
        else { if (kid && kinTo(q, kid)) A('kinchild', `${kid.name} is my kin, and I am glad of ${himOf(kid)}.`, 'nod', { warm: 1 }); const mine = smallKids(q, 5); if (mine.length) A('mine', `My ${mine[0].name} is ${mine[0].age < 1 ? 'not yet one' : num(Math.floor(mine[0].age))}.`, 'say', { f: { kid: mine[0].id } }); }
        break; }
      case 'death': { const d = C.anyone(f.dead); if (!d) break; const him = himOf(d);
        if (kinTo(q, d) || friend(q, d)) A('miss', `I miss ${him} too.`, 'nod', { f: { dead: d.id }, warm: 1 });
        else if (foe(q, d)) A('unmended', `There was bad blood between ${d.name} and me, and now it cannot be mended.`, 'shrug', { f: { dead: d.id } });
        if (q.age >= 55) A('old', `I am ${num(old)}. My own turn cannot be far off.`, 'shrug');
        if (d.age >= 1) A('age', `${d.name} was ${num(Math.floor(d.age))}.`, 'nod', { f: { dead: d.id } });
        break; }
      case 'wolves': case 'wolfkill': { const kids = kidsOf(q);
        if (T.k === 'wolfkill' && f.mine && (kinTo(q, p) || friend(q, p))) A('welldone', 'That was well done.', 'nod', { warm: 1 });
        if ((q.gripe.wolves || 0) > 0.15) A('fear', 'I fear them too.', 'nod');
        if (kids.length) A('kids', `I fear for my ${kids.length === 1 ? 'child' : 'children'}.`, 'shrug', { f: { n: kids.length }, fear: 1 });
        if (q.skill.hunt >= 5 && q.g.nerve > 0.5) A('hunter', 'Let them come. I have a hunter\'s hand.', 'say');
        if (q.g.nerve > 0.7) A('nerve', 'They do not frighten me.', 'shrug');
        if (T.k === 'wolves' && (q.gripe.wolves || 0) <= 0.15) A('heard', 'I had not thought them so near.', 'nod', { fear: 1 });
        break; }
      case 'party': case 'trip': { const h = C.home(q), e = T.k === 'party' ? C.eventById(f.ev) : null, went = e ? e.who.map(C.living).find((x) => x && x.village !== v.id && x.id !== p.id && kinTo(q, x)) : null;
        if (went) A('kinwent', `My own kin ${went.name} went with them. The fire is quieter for it.`, 'shrug');
        if (restless(q)) A('go', 'I would go with a party myself.', 'say');
        if (q.age >= 50) A('walked', `I am ${num(old)}. My walking is done.`, 'shrug');
        if (q.age >= ADULT && h && h.kind !== 'tent') A('stay', 'I have a roof here. I stay.', 'shrug');
        break; }
      case 'work': case 'raised': { const b = C.building(f.b); if (b && b.by && b.by[q.id]) A('hands', 'I worked on it with my own hands.', 'say'); break; }
      case 'grudge': { const y = C.living(f.y); if (!y) break;
        if (kinTo(q, y)) A('kin', `${y.name} is my kin. I would have it mended.`, 'shrug', { f: { y: y.id }, counsel: 1 });
        else if (friend(q, y)) A('lie', `${y.name} has been a friend to me. I would let it lie.`, 'shrug', { f: { y: y.id }, counsel: 1 });
        else if (foe(q, y)) A('same', `I think no better of ${y.name}.`, 'nod', { f: { y: y.id }, warm: 1 });
        else if (q.g.honest > 0.7) A('plain', `Then say it to ${y.name}, not to me.`, 'shrug', { f: { y: y.id } });
        break; }
      case 'brawl': { const a = C.anyone(f.a), b = f.b ? C.anyone(f.b) : null, both = [a, b].filter((x) => x && !x.gone && x.id !== q.id), k = both.find((x) => kinTo(q, x)), fr = both.find((x) => friend(q, x));
        if (k) A('part', `${k.name} is my kin. I take ${his(k)} part in it.`, 'say'); else if (fr) A('part', `${fr.name} has been a friend to me. I take ${his(fr)} part in it.`, 'say');
        if (q.g.warm > 0.6) A('peace', 'Blows mend nothing.', 'shrug');
        if (q.g.nerve > 0.7 && q.g.warm < 0.5) A('air', 'A fight clears the air.', 'say');
        break; }
      case 'moot': { const y = f.y ? C.living(f.y) : null;
        if (y && y.id !== q.id && y.id !== p.id && !f.sorry) { if (foe(q, y)) A('same', `I think no better of ${y.name}.`, 'nod', { f: { y: y.id } }); else if (friend(q, y)) A('side', `${y.name} has been a friend to me. I will not hear ${himOf(y)} blamed.`, 'shrug'); }
        if (q.g.honest > 0.7) A('fair', 'It was heard fairly, before us all.', 'nod');
        break; }
      case 'stranger':
        if (f.mine) { if (q.g.warm > 0.5) A('welcome', 'You are welcome at it.', 'nod', { warm: 1 }); }
        else if (q.g.warm > 0.6) A('hands2', 'Another pair of hands is welcome here.', 'nod'); else if (q.g.warm < 0.4) A('mouths', 'More mouths, and the store no fuller.', 'shrug');
        break;
      case 'mind': { const d = S.dead[f.dead]; if (d && q.born < d.died - 6 * YEAR && d.village === q.village) A('remember', `I remember ${himOf(d)}.`, 'nod', { f: { dead: d.id }, warm: 1 }); break; }
      // (build 73) old walls: the one who came on them; the faint of heart; the eager. A work lost: one whose hands raised it; how few they are
      case 'ruins': { const x = village(f.dead), n = x ? S.buildings.filter((b) => b.v === x.id && b.kind === 'ruin').length : 0; if (!n) break;
        if (v.rf && v.rf[0] === f.dead && v.rf[2] === q.id && v.rf[2] !== p.id) A('stood', `I stood among them. ${n === 1 ? 'One wall is' : `${cap1(num(n))} walls are`} left, and no roof.`, 'say', { f: { dead: f.dead, n } });
        if (q.g.nerve < 0.35) A('shun', 'I would not sleep near such a place.', 'shrug'); else if (q.g.zest > 0.7) A('see', 'I would see them for myself.', 'say');
        break; }
      case 'lost': { const lo = v.lost; if (!lo) break; const b = lo.id ? C.building(lo.id) : null;
        if (b && b.by && b.by[q.id]) A('hands', 'I worked on it with my own hands.', 'say');
        if (lo.few) { const n = C.members(v).length; if (n < lo.few[1]) A('few', `We are ${num(n)}, and it was raised for ${num(lo.few[1])}.`, 'shrug', { f: { n, r: lo.few[1] } }); }
        if (q.g.zest > 0.7) A('will', 'Then let us mend it.', 'say');
        break; }
      case 'harvest': store(); break;
      case 'ration': fearKids(); store(); break;
      case 'famine': if (q.need.food < 0.3) A('belly', 'My belly says the same.', 'nod'); fearKids(); break;
      case 'accident': case 'sick': { const o = C.living(f.o); if (o && o.id !== q.id && kinTo(q, o)) A('kinhurt', `${o.name} is my kin. I fear for ${himOf(o)}.`, 'shrug'); if (T.k === 'sick' && q.skill.heal >= 4) A('healer', 'I know a little of healing.', 'say'); break; }
      case 'debate': { const e = C.eventById(f.ev), vo = e && e.d && (e.d.voices || []).find((x) => x[0] === q.id);
        if (vo && vo[1] === 'f' && q.id !== f.by) A('for', 'I spoke for it.', 'nod'); else if (vo && vo[1] === 'a') A('against', e.d.out === 'agreed' ? 'I spoke against it, and I think the same still.' : 'I spoke against it, and the fire was with me.', 'shrug', { f: { ev: f.ev } });
        break; }
      case 'epithet': if (f.mine) { if (friend(q, p)) A('suits', 'It suits you.', 'nod', { warm: 1 }); else if (reg(q, p) < 0) A('plainname', `I will go on calling you ${p.name}.`, 'shrug'); } break;
      case 'drover': if (q.skill.herd >= 4) A('watch', 'More to watch at grass. I do not mind it.', 'say'); break;
      case 'head': { const o = C.living(f.o); if (!o || o.id === q.id) break; if (f.mine) { if (friend(q, p)) A('gladhead', 'I am glad of it.', 'nod', { warm: 1 }); } else if (foe(q, o)) A('same', `I think no better of ${o.name}.`, 'shrug', { f: { y: o.id } }); else if (friend(q, o)) A('gladfriend', `${o.name} has been a friend to me. I am glad of it.`, 'nod'); break; }
      case 'bitter': if (q.age >= 50) A('bones', 'My bones knew it before the sky did.', 'shrug'); else if (q.need.warm < 0.3) A('coldtoo', 'I am cold through too.', 'nod'); break;
      case 'craft': { const sk = CRAFT[f.c] && CRAFT[f.c][1]; if (sk && q.skill[sk] > p.skill[sk] + 0.5) A('better', 'I have the better hand at it, craft or no craft.', 'say'); else if (friend(q, p)) A('proud', `${v.name} is the better for it.`, 'nod', { warm: 1 }); break; }
      case 'child': if (kinTo(q, p) || friend(q, p)) A('gladchild', 'I am glad for you.', 'nod', { warm: 1 }); { const mine = smallKids(q, 5); if (mine.length) A('mine', `My ${mine[0].name} is ${mine[0].age < 1 ? 'not yet one' : num(Math.floor(mine[0].age))}.`, 'say', { f: { kid: mine[0].id } }); } break;
      case 'court': { const y = C.living(f.y); if (!y) break; if (kinTo(q, y)) A('kincourt', `${y.name} is my kin. Be good to ${himOf(y)}.`, 'say'); else if (foe(q, y)) A('better2', `You could do better than ${y.name}.`, 'shrug'); else if (friend(q, p)) A('gladboth', 'I am glad for you both.', 'nod', { warm: 1 }); break; }
      case 'roof': { const h = C.home(q); if (!h) A('nor', 'Nor have I a roof.', 'shrug'); else if (h.kind === 'tent') A('canvas', 'We are under canvas too.', 'shrug'); break; }
      case 'hungry': if (q.need.food < 0.3) A('too', 'So am I.', 'nod'); else if ((v.stock.stew || 0) >= 2) A('stew', 'There is stew in the pot.', 'say'); break;
      case 'cold': if (q.need.warm < 0.3) A('too', 'So am I.', 'nod'); break;
      case 'tired': if (q.need.rest < 0.25) A('too', 'So am I.', 'nod'); else if (q.need.rest > 0.75 && friend(q, p) && q.g.zest > 0.6) A('fresh', 'I could do the day over again.', 'say'); break;
      case 'hurt': if (q.skill.heal >= 4) A('healer', 'I know a little of healing.', 'say'); break;
      case 'hours': { const top = C.topWork(q); if (top && top[1] >= 5 && WORKWORD[top[0]]) A('hours', top[0] === f.w ? 'Mine too.' : `Mine went to ${WORKWORD[top[0]]}.`, 'nod', { f: { w: top[0] } }); break; }
      default:
    }
    // news of something that happened, which q had no part in and had not been told at the fire
    if (!out.length && f.ev && !(q.fh && q.fh[f.ev] != null) && !(q.ft && Object.keys(q.ft).some((k) => k.endsWith(String(f.ev))))) { const e = C.eventById(f.ev); if (e && !(e.who || []).includes(q.id)) A('news', 'I had not heard it said.', 'nod'); }
    return out;
  }
  // (build 73) what p says back to q's answer, where they do not see it alike
  function retort(p, q, v, A0, B) {
    const friend = reg(p, q) > C.FR;
    switch (B.k) {
      case 'nerve': case 'hunter': return smallKids(p, 12).length && !smallKids(q, 12).length ? { k: 'nokids', words: 'You have no children to fear for.', gest: 'shrug', f: {} } : null;
      case 'against': return B.words.endsWith('still.') ? { k: 'agreed', words: 'It was agreed all the same.', gest: 'shrug', f: {} } : null;
      case 'mouths': return p.g.warm > 0.6 && p.born < v.founded ? { k: 'once', words: 'I was a stranger at this fire once myself.', gest: 'say', f: {} } : null;
      case 'old': return kinTo(p, q) || friend ? { k: 'hush', words: 'Do not say so.', gest: 'shrug', f: {}, warm: 1 } : null;
      case 'air': return p.g.warm > 0.6 ? { k: 'peace', words: 'Blows mend nothing.', gest: 'shrug', f: {} } : null;
      case 'peace': return A0.f && A0.f.mine && p.g.nerve > 0.7 && p.g.warm < 0.5 ? { k: 'air', words: 'A fight clears the air.', gest: 'say', f: {} } : null;
      default: return null;
    }
  }
  const said = (p, key) => { const m = p.ft || (p.ft = {}); m[key] = r2(S.t); const ks = Object.keys(m); if (ks.length > 24) { let old = ks[0]; for (const k of ks) if (m[k] < m[old]) old = k; delete m[old]; } };
  const heard = (p, q, T, words) => { for (const f of C.fireSaid) f(p, q, T, words); };
  // (kept for the page's "happening now": who is talking with whom at which fire, and of what, until when)
  const NOW = { birth: 'a birth', death: 'a death', wedding: 'a wedding', wolves: 'the wolves', party: 'the party that left', trip: 'new ground', raised: 'the work they raised', work: 'the work being raised', lost: 'the work they lost', bolt: 'the lightning', mended: 'the mending', grudge: 'a grudge', child: 'a child to come', court: 'who is walking out with whom', roof: 'a roof', famine: 'the hunger', hungry: 'being hungry', cold: 'the cold', hurt: 'a hurt', tired: 'the day\'s work', hours: 'the day\'s work', ruins: 'the old walls', brawl: 'a fight', moot: 'the moot', market: 'the market', stranger: 'a stranger taken in', trader: 'the trader', harvest: 'the harvest', accident: 'a hurt', debate: 'what was put to the fire', ration: 'lean rations', epithet: 'a name given', sick: 'the sickness', wolfkill: 'a wolf killed', drover: 'the drover', head: 'who leads', bitter: 'the cold', craft: 'a craft', mind: 'one who died' };

  // Two fall to talking at the fire: the turns, as lines and steps for each (sim.js talkStep), or null (not at the fire,
  // one too young, or nothing to say)
  C.fireTalk = (p, q) => {
    if (p.age < HELPS || q.age < HELPS || C.talkPlaceOf(p, q) !== 'f') return null;
    const v = village(p.village); if (!v || (v.telling && v.telling.until > S.t)) return null;
    const A = mindOf(p, v, q)[0]; if (!A) return null;
    const pn = C.callName(q, p), qn = C.callName(p, q);
    const turns = [[p, q, A]];
    const fresh = (x, B0, T) => { if (!B0) return null; const key = B0.k === 'news' ? 're:news' : `re:${B0.k}${(T.f && (T.f.dead || T.f.y || T.f.ev)) || ''}`.slice(0, 40), t = x.ft && x.ft[key]; if (t != null && S.t - t < 20 * DAY) return null; B0.rkey = key; return B0; };
    let B = null; for (const c of answers(q, p, v, A)) if ((B = fresh(q, c, A))) break;
    if (B) { turns.push([q, p, { ...B, key: '', reply: A.k }]); const back = retort(p, q, v, A, B); if (back) turns.push([p, q, { ...back, key: '', reply: B.k }]); }
    else { const own = mindOf(q, v, p).find((t) => !(t.k === A.k && t.id === A.id)); if (own) { turns.push([q, p, own]); let back = null; for (const c of answers(p, q, v, own)) if ((back = fresh(p, c, own))) break; if (back) turns.push([p, q, { ...back, key: '', reply: own.k }]); } }
    // what comes of it
    for (const [x, y, T] of turns) {
      if (T.key) said(x, T.key); if (T.rkey) said(x, T.rkey);
      if (T.key && T.f && T.f.ev) { told(v, T.f.ev); hears(y, T.f.ev); } if (T.key && CAPPED[T.k]) { const m = v.fday || (v.fday = {}), d = day(); m[T.k] = m[T.k] && m[T.k][0] === d ? [d, m[T.k][1] + 1] : [d, 1]; }
      if (T.fear) C.gripe(x, 'wolves', 0.04);
      if (T.counsel && T.f && T.f.y) y.mw = [T.f.y, r2(S.t), x.id];
      if (T.warm) { C.like(x, y, 0.03, null, ['talk', 0, 'f']); C.like(y, x, 0.03, null, ['talk', 0, 'f']); }
      if (T.k === 'grudge' || T.k === 'death' || T.k === 'birth' || T.k === 'party' || T.k === 'brawl' || T.k === 'moot' || T.k === 'wolfkill' || T.k === 'debate') note(y, `${C.callName(y, x)} said at the fire: "${T.words}"`);
    }
    v.ftalk = [p.id, q.id, A.k, r2(S.t + turns.length * TURN / 3600)];
    const line = (x, y, T) => `Saying to ${C.callName(x, y)}: "${T.words}"`, hear = (x, y) => `Hearing ${C.callName(x, y)} out.`;
    const steps = (me, other) => { const ex = []; for (let i = 1; i < turns.length; i++) { const mine = turns[i][0] === me; ex.push(['fx', 'fturn', mine ? line(me, other, turns[i][2]) : hear(me, other), mine ? i : -1], ['do', TURN, 'talk', 0, mine ? turns[i][2].gest || 'say' : 'nod']); } return ex; };
    v.fturns = turns.map(([x, y, T]) => [x.id, y.id, T.k, T.words, T.f || null, T.reply || '']);
    heard(p, q, A, A.words);
    void pn; void qn;
    return { secs: TURN, p: [line(p, q, A), steps(p, q), A.gest || 'say'], q: [hear(q, p), steps(q, p), 'nod'] };
  };
  // a later turn begins: its line, and (the speaker's) the tests are told
  FX.fturn = (p, text, i) => {
    p.say = text; if (i >= 0) { C.flash.push({ p: p.id, icon: 'talk' }); const v = village(p.village), t = v && v.fturns && v.fturns[i]; if (t && t[0] === p.id) { const q = C.living(t[1]); if (q) heard(p, q, { k: t[2], f: t[4], reply: t[5] }, t[3]); } }
  };

  // --- ways out of a grudge: a gift, or a word of sorry -------------------------------------------------------------------
  const inBerries = () => { const doy = C.calendar().doy; return doy >= 75 && doy <= 215; };
  // whom p might go and mend it with now: one of this settlement who holds a grudge against p, with how it began on
  // record, where p holds none back or was counselled at the fire to let it lie; not tried within sixty days
  function owed(p, v) {
    let top = null, depth = 0;
    const mw = p.mw && S.t - p.mw[1] < COUNSEL_DAYS * DAY ? p.mw : null;
    for (const y of C.adults(v)) {
      if (y === p || y.sick || y.gone) continue; const r = y.rel[p.id]; if (!r || r.a >= C.BAD || !r.badWhy || S.t - r.badWhy[0] < RIPE * DAY || S.t - (r.gz ?? -1e9) < AMENDS_AGAIN * DAY) continue;
      const back = reg(p, y), counselled = mw && mw[0] === y.id; if (back < C.BAD && !counselled) continue;
      if (!(p.g.warm > 0.55 || counselled)) continue;
      const d = -r.a + (counselled ? 1 : 0); if (d > depth) { depth = d; top = y; }
    }
    return top ? { y: top, by: mw && mw[0] === top.id ? C.living(mw[2]) : null } : null;
  }
  C.amendsOption = (p, v, opt, np, H) => {
    if (p.age < ADULT || p.sick || (p.ft && p.ft.am != null && S.t - p.ft.am < 10 * DAY)) return;
    const o = owed(p, v); if (!o) return; const y = o.y, c = C.sun(); if (c.dark || c.h > c.down - 2) return;
    const why = `${y.name} holds a grudge against me${o.by ? `, and ${o.by.name} said at the fire to mend it` : ', and I hold none back'}`;
    const bush = inBerries() ? best(S.nodes.filter((n) => n.type === 'bush' && n.n >= 2 && !(n.res > S.t) && dist(n.x, n.z, v.x, v.z) < 44), (n) => -dist(n.x, n.z, p.x, p.z)) : null;
    if (bush) {
      opt(0.3 + 0.4 * p.g.warm + (o.by ? 0.3 : 0), `pick berries as a gift for ${y.name}`, () => {
        bush.res = S.t + 0.5; said(p, 'am'); const k = Math.min(Math.floor(bush.n), 6);
        plan(p, 'amends', [['go', bush.x + 0.1, bush.z + 0.5], ['face', bush.x, bush.z], ['do', 150 * k, 'pick'], ['fx', 'gather', bush.id, k], ['fx', 'amendsGo', y.id, 2]], `${np}Going to pick a basket of berries: a gift, to mend a grudge.`);
      }, why);
    } else if (H.inSight(y, H.spot(p)) && H.courtFree(y)) {
      opt(0.25 + 0.4 * p.g.warm + (o.by ? 0.3 : 0), `go and mend it with ${y.name}`, () => { const b = H.besideAt(p, y); if (!b) return false; const a = H.spot(y); said(p, 'am'); plan(p, 'idle', [['go', b[1], b[2]], ['face', a[0], a[1]], ['fx', 'amends', y.id, 0]], `${np}Going over to ${y.name}, to mend things.`); }, why);
    }
  };
  const toStore = (p, y, why) => { note(p, `${why} The berries go to the store.`); p.say = 'Carrying the berries to the store.'; FX.bring(p); };
  // the berries picked: to wherever the other is, if they are up and about in the settlement
  FX.amendsGo = (p, id, tries) => {
    const y = C.living(id), v = village(p.village); if (!p.carry || p.carry[0] !== 'berries') return false;
    if (!y || y.village !== p.village) return toStore(p, y, `${y ? y.name : 'They'} had gone.`);
    C.locate(y);
    if (y.asleep || y.in || y.io || y.sick || dist(y.x, y.z, v.x, v.z) > 45) return toStore(p, y, `${y.name} was not about.`);
    const a = C.spot(y); C.planWhy([[`carry the berries to ${y.name}`, 0, `I had picked them for ${y.sex === 'f' ? 'her' : 'him'}, to mend the grudge ${y.sex === 'f' ? 'she' : 'he'} held against me`]]);
    plan(p, 'amends', [['go', a[0] + (p.id % 2 ? 1 : -1), a[1] + 0.4], ['face', a[0], a[1]], ['fx', 'amends', y.id, tries]], `Carrying a basket of berries to ${y.name}.`);
  };
  // beside them: the gift offered, or the word said; taken or not
  FX.amends = (p, id, tries) => {
    const y = C.living(id), gift = !!p.carry && p.carry[0] === 'berries'; C.settle(p); if (!y) return gift ? toStore(p, y, 'They had gone.') : undefined;
    const r = y.rel[p.id];
    if (y.in || y.io || y.asleep || C.gapTo(y, C.spot(p)) >= 3.4 || !(C.canTalk(y) || C.wordable(p, y))) {
      if (gift && tries > 0 && !y.in && !y.io && !y.asleep) return FX.amendsGo(p, id, tries - 1);
      return gift ? toStore(p, y, `${y.name} ${y.in ? 'had gone in' : 'was busy'}.`) : note(p, y.in ? `${y.name} had gone in.` : `${y.name} was busy.`);
    }
    if (!r || r.a >= C.BAD || !r.badWhy) { if (gift) return toStore(p, y, `${y.name} holds nothing against me any more.`); return; }
    r.gz = r2(S.t); if (p.mw && p.mw[0] === y.id) p.mw = undefined;
    const how = r.badWhy[1], bad = C.badRec(y, p), he = y.sex === 'f' ? 'she' : 'he', kinTo = C.kin(p, y) || y.spouse === p.id;
    const took = chance(S, Math.max(0.05, Math.min(0.95, 0.3 + 0.45 * y.g.warm + 0.4 * (r.a + 0.3) + (kinTo ? 0.2 : 0) + (gift ? 0.15 : 0))));
    const what = gift ? `brought ${y.name} a basket of berries to mend the grudge ${he} held` : `said sorry to ${y.name} for ${sorryFor(how)}`;
    const e = emit('mend', `${p.name} ${what}, ${took ? `and ${y.name} took ${gift ? 'them' : 'it'}` : `but ${y.name} would not ${gift ? 'take them' : 'hear it'}`}.`,
      { who: [p.id, y.id], v: p.village, x: p.x, z: p.z, because: [r.badWhy[2]].filter(Boolean), w: took ? 2 : 1, d: { mend: [gift ? 'gift' : 'pardon', took ? 1 : 0], how, ...(bad ? { bad } : {}) } });
    if (took) {
      C.like(y, p, gift ? 0.32 : 0.28, [gift ? 'gift' : 'pardon', e, 0], [gift ? 'gift' : 'pardon', e]); C.like(p, y, 0.15, [gift ? 'gifted' : 'pardoned', e, 0], [gift ? 'gifted' : 'pardoned', e]);
      if (gift) { const k = p.carry[1]; p.carry = null; y.need.food = Math.min(1, y.need.food + 0.03 * k); y.need.joy = Math.min(1, y.need.joy + 0.1); C.touch(p); }
    }
    C.flash.push({ p: p.id, icon: took ? 'heart' : 'talk' }, { p: y.id, icon: 'talk' });
    for (const f of C.amendsRecs) f({ p, y, gift, took, how, e });
    const yn = C.callName(p, y), pn = C.callName(y, p);
    C.talkStep(p, 12, 'talk', gift ? `Offering ${yn} the berries.` : `Saying sorry to ${yn}.`, y, gift ? (took ? `Gave ${yn} the berries, and ${he} took them. It is mended, or begun.` : `Offered ${yn} the berries. ${cap1(he)} would not take them.`) : (took ? `Said sorry to ${yn}, and ${he} took it.` : `Said sorry to ${yn}, but ${he} would not hear it.`), null, 'say');
    if (y.task && y.task.steps[y.task.i]) C.talkStep(y, 12, 'talk', `Hearing ${pn} out.`, p, gift ? (took ? `${pn} brought me berries to mend things. I took them.` : `${pn} brought me berries to mend things. I would not take them.`) : (took ? `${pn} said sorry. I took it.` : `${pn} said sorry. I would not hear it.`), null, took ? 'nod' : 'shrug');
    if (gift && !took) { p.task.steps.push(['fx', 'amendsBack']); }
  };
  FX.amendsBack = (p) => { if (p.carry && p.carry[0] === 'berries') { p.say = 'Carrying the berries to the store.'; FX.bring(p); } };
  C.amendsRecs = [];

  // --- for the page: two talking at the fire now ---------------------------------------------------------------------------
  const more0 = C.watchMore;
  C.watchMore = (out) => {
    if (more0) more0(out);
    for (const v of S.villages) {
      const f = v.ftalk; if (!f || !(f[3] > S.t)) continue; const p = C.living(f[0]), q = C.living(f[1]); if (!p || !q || !NOW[f[2]]) continue;
      out.push({ key: `ftalk:${v.id}:${f[0]}:${f[1]}`, kind: 'talk', text: `${p.name} and ${q.name} are talking at the fire of ${v.name}, of ${NOW[f[2]]}`, who: p.id, at: null, v: v.id, worth: 18, score: 18, t: S.t, until: f[3], lead: null });
    }
  };
}
