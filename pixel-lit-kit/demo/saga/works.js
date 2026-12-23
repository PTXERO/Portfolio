// Emberwick (build 65): the first common work, by culture. A world of the second land only.
// A settlement past what its works were raised to hold (its room: standing.js) feels it, a grown one's 'room' gripe. Once
// that has grown far enough, and the settlement could raise its first work (the prerequisites, each said when missing),
// they put it to the settlement at the fire at dusk: stood up as a teller is, the rest sat round. Each grown one there
// speaks in turn, for, against, sooner go and find new ground, or for the other work (a granary, not a smokehouse), each
// from their own state that evening, with the facts kept. The proposer's work is the settlement's way of life's (its
// lean, read from the hours and the land), or their own where it has none; the land can bar one, and the proposer says so.
// The weighed voices decide: agreed (the work is marked out by the proposer), the other work agreed, the restless carry
// it (a scout walks out, as a settlement past its room sends one), or it is set aside with the top reason against, to
// come again in thirty days.
// Agreed, the work is a building like any other (build.js: granary, smokehouse, fold), carried to below every need and
// above a monument or shingles; whoever holds back says why. Its last step is a share from each household, carried by one
// of its own (or for them by kin, when none of them can). A material it has waited on for ten days may come as a gift
// from a kin settlement that has it to spare by its own needs order, one way. When it is done, the settlement gathers at
// dusk, the proposer does the rite, and the settlement stands a Hamlet: room for 30. The work then keeps a winter's
// reserve apart (grain, smoked fish or hay), opened only when the store is empty (for the fold, fed out through the winter),
// tended by whoever keeps it: the Steward, a role read from their hours, as every role is.
//
//   b.common (a common work, on its building): { k (kind), by (who put it), deb (the debate's line), t, hh (households
//     asked for a share, fixed as the last step is reached), shares { hh: [carrier, hour, n, for] }, gifts ([[from, res,
//     n, carrier, hour]]), wait { res: since }, res (the reserve kept in it), ded (dedicated, hour), st (the standing's
//     line), name, open (the last hour it was opened), fed (the winter its hay was first fed out) }
//   v.wk   the common work under way (its building id), or 0; v.lvW the work that gave the standing
//
// (build 69) The second common work, by culture: a Hamlet (its first work raised, or its storehouse counted as one when
// standings were first kept) past its room raises a roof under which 48 can sit together round a long hearth, and stands a
// Village: a hall (fields), a net loft (water) or a shearing barn (flock). Put, debated, pooled and dedicated as the first
// is; the voices at the fire are a hamlet's own (the old, who get no tale at the fire in rain; those in bad blood; the
// builders; those who worked on the first work; the woodcutters who think the wood short; those who would have a smithy
// first). An elder's voice weighs half as much again; "as we raised the smokehouse" a quarter more. Each household's share is
// firewood for the first fire, and at the dedication a brand is carried from the settlement's fire to the long hearth.
// Once it stands, a settlement sits, tells and gathers under its roof in rain, snow or deep cold (C.indoors), up to the
// 48 it seats.
//   v.lvW2 the second work (its building id), once dedicated
//   v.deb  the last debate: { t, k, out, why, next (not again before), ev, open: { by, k, t } while one is under way }
import { best, dist, between } from './world.js?b=73';
import { DAY, YEAR, ADULT, HELPS, ELDER, calendarOf } from './clock.js?b=73';
import { BUILD, stepsOf, needBy, needOf } from './build.js?b=73';
import { num } from './legends.js?b=73';
import { CAP, PILE, pileAt, yardSpot } from './work.js?b=73';
import { LEVELS, lvOf, room } from './standing.js?b=73';

// The works, by way of life: what each is called, what it keeps, the household's share, the rite at its dedication, and
// the line its room is given by (plan 3.2, 3.6). All three meet the Hamlet's need: food for 30 through a winter.
export const WORKS = {
  granary: { kind: 'fields', word: 'granary', Word: 'Granary', a: 'a granary', food: 'grain', share: 30, sw: 'corn', anim: 'pour', cap: 13725,
    roomLine: "the granary holds a winter's corn for 30", rite: (n) => `${n} tipped the first sack into the bins` },
  smokehouse: { kind: 'water', word: 'smokehouse', Word: 'Smokehouse', a: 'a smokehouse', food: 'fish', share: 20, sw: 'fish', anim: 'hang', cap: 13725,
    roomLine: "the smokehouse smokes a winter's fish for 30", rite: (n) => `${n} hung the first fish on the racks and lit the smoke` },
  fold: { kind: 'flock', word: 'hay barn and fold', Word: 'Hay Barn', a: 'a hay barn and fold', food: 'hay', share: 40, sw: 'hay', anim: 'fork', cap: 9000,
    roomLine: 'the barn holds hay to keep a flock of 60 through the winter', rite: (n) => `${n} folded the flock for its first night` },
  // (build 73) the stone way's first work: a cellar half sunk in the ground, which keeps whatever food the settlement has
  // most of when it is filled (b.common.fk), cool and dry, and cannot burn
  cellar: { kind: 'stone', word: 'stone cellar', Word: 'Stone Cellar', a: 'a stone cellar', food: 'grain', any: 1, share: 30, sw: 'food', anim: 'pour', cap: 13725, stone: 1,
    roomLine: "the cellar keeps a winter's food for 30, cool and dry", rite: (n) => `${n} carried the first sack down its steps` },
  // (build 69) the second works: lv 2 (a Village, room for 48). Each household's share is two logs of firewood for the first
  // fire on the long hearth; the rite is a brand carried to it from the settlement's fire (brand: it was, and so it is said)
  hall: { kind: 'fields', lv: 2, word: 'hall', Word: 'Hall', a: 'a hall', food: 'wood', share: 2, sw: 'firewood', anim: 'lift', cap: 0,
    roomLine: 'the hall seats 48 round its long hearth', rite: (n, brand) => (brand ? `${n} carried a brand from the fire to its long hearth and lit it` : `${n} lit its long hearth`) },
  loft: { kind: 'water', lv: 2, word: 'net loft', Word: 'Net Loft', a: 'a net loft', food: 'wood', share: 2, sw: 'firewood', anim: 'lift', cap: 0,
    roomLine: 'the net loft seats 48 round its long hearth', rite: (n, brand) => (brand ? `${n} carried a brand from the fire to its long hearth and lit it` : `${n} lit its long hearth`) },
  barn: { kind: 'flock', lv: 2, word: 'shearing barn', Word: 'Shearing Barn', a: 'a shearing barn', food: 'wood', share: 2, sw: 'firewood', anim: 'lift', cap: 0,
    roomLine: 'the shearing barn seats 48 round its long hearth', rite: (n, brand) => (brand ? `${n} carried a brand from the fire to its long hearth and lit it` : `${n} lit its long hearth`) },
  // (build 73) the stone way's second work: twelve great stones round a fire, with a turf bench inside them, open to the sky:
  // 48 stand or sit round its fire at a moot, four to a stone, but nobody sits under it out of the rain
  mootring: { kind: 'stone', lv: 2, word: 'moot ring', Word: 'Moot Ring', a: 'a moot ring', food: 'wood', share: 2, sw: 'firewood', anim: 'lift', cap: 0, stone: 1, open: 1,
    roomLine: 'the moot ring stands 48 round its fire, four to a stone, open to the sky', rite: (n, brand) => (brand ? `${n} carried a brand from the fire and lit the first moot fire inside the stones` : `${n} lit the first moot fire inside the stones`) },
  // (build 71) the third works: lv 3 (a Town, room for 72): a ring with a gate. Each household's share is two stakes for it; the rite is its gate barred
  palisade: { kind: 'fields', lv: 3, word: 'palisade', Word: 'Palisade', a: 'a palisade', food: 'wood', share: 2, sw: 'stakes', anim: 'lift', cap: 0,
    roomLine: 'the flock is folded behind the palisade and its gate is barred at night', rite: (n) => `${n} barred its gate for the first night` },
  moat: { kind: 'water', lv: 3, word: 'moat', Word: 'Moat', a: 'a moat', food: 'wood', share: 2, sw: 'stakes', anim: 'lift', cap: 0,
    roomLine: 'the flock is folded behind the moat and its gate is barred at night', rite: (n) => `${n} barred its gate for the first night` },
  dyke: { kind: 'flock', lv: 3, word: 'dyke', Word: 'Dyke', a: 'a dyke', food: 'wood', share: 2, sw: 'stakes', anim: 'lift', cap: 0, stone: 1,
    roomLine: 'the flock is folded behind the dyke and its gate is barred at night', rite: (n) => `${n} barred its gate for the first night` },
};
export const WORK_OF = { fields: 'granary', water: 'smokehouse', flock: 'fold', stone: 'cellar' };
export const WORK_OF2 = { fields: 'hall', water: 'loft', flock: 'barn', stone: 'mootring' };                 // (build 69) the second rung's work, by way of life
export const WORK_OF3 = { fields: 'palisade', water: 'moat', flock: 'dyke', stone: 'dyke' };             // (build 71) the third rung's
export const WORK_AT = [null, WORK_OF, WORK_OF2, WORK_OF3];
export const lvOfWork = (k) => (WORKS[k] && WORKS[k].lv) || 1;
export const SEATS = 48;                     // (build 69) the places round the long hearth of a second work
export const DEEP_COLD = -2;                 // (build 69) colder than this, in clear weather, is deep cold: under the roof, if there is one
export const TOP = 3;                        // the highest standing a work of this build gives
export const SIDES = { f: 'for', a: 'against', l: 'sooner go', o: 'the other work', n: 'no say' };
export const STONE_NEED = { cellar: 120, dyke: 330 };   // (build 73, plan 3.6) the rock left within reach a cellar and a dyke want
export const KEEPD = 30;                     // a household's share is given only while the store would still hold this many days' food after it
export const KIN_WAIT = 10;                  // days a raising waits on a material before a kin settlement sends what it has spare
export const HAY = [100, 200];               // the hay month: the days of the year mowing is done
export const WINTER = (doy) => doy >= 273 || doy < 30;
export const HUNGRY_FOR = 0.35;
export const SPEC_EVERY = 90, SPEC_GIFT = 12, SPEC_LEAST = 4, SPEC_KEEP = 60;     // (build 65.1) a daughter's gift of its way of life's good: days between, most, least, days' food kept              // a grown one hungrier than this says the store comes first
const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const ORD = ['zeroth', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth'];
export const ordinal = (n) => ORD[n] || `${n}th`;
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

// The words of a voice, from what is kept of it: [id, side, key, weight, ...facts]. Pure: the page and the tests read it.
//   name(id) the name of anyone; V the settlement's name; w the work's kind; o the other work's kind (or null)
// (build 68) how long ago, in words: whole days under 45 of them, else whole months (a twelfth of the year)
export const agoWords = (days) => (days < 45 ? (days <= 1 ? 'a day' : `${num(days)} days`) : ((m) => (m === 1 ? 'a month' : `${num(m)} months`))(Math.floor(days * 12 / 365)));
export function voiceWords(c, V, w, o, name) {
  const [, , k, , a, b, d] = c, W = WORKS[w], O = o ? WORKS[o] : null, L0 = LEVELS[lvOfWork(w) - 1], R = L0.room, was = L0.word.toLowerCase();
  switch (k) {
    case 'prop': return `We are ${num(a)} under ${b === 1 ? 'one roof' : `${num(b)} roofs`}, and the store holds ${num(d)} days' food. A ${was} is full at ${R}.`;
    // (build 72) a ring put to a Village for the wolves' sake, before it is near its room: a pop, b days since they came, d days' food
    case 'propw': return `Wolves were at ${V} ${b < 1 ? 'today' : `${agoWords(b)} ago`}. We are ${num(a)} now, and the store holds ${num(d)} days' food. A ring with a gate to bar at night would keep them out.`;
    case 'crowd': return `We are ${num(a)} at one fire, and a ${was} is full at ${R}.`;
    // (build 69) a hamlet's own voices, for and against its second work
    case 'old': return `I am ${num(a)}. In rain or snow nobody sits at the fire, and no tale is told. Under a roof one would be.`;
    case 'blood': return `There is bad blood between ${name(a)} and me. ${w === 'mootring' ? 'One ring of stones' : 'One long hearth'} would make us sit down together at last.`;
    case 'builder': return `${cap1(num(a))} of every 10 of my hours of late went to building. I would raise it.`;
    case 'as': return `I worked on the ${WORKS[b] ? WORKS[b].word : 'first work'} in Year ${a}. We raised that together, and we can raise this.`;
    case 'sent': return `A party went out from ${V} only ${agoWords(a)} ago. No other goes before a year has passed. Better to build here.`;
    case 'wood': return `${a ? `Only ${num(a)} grown ${a === 1 ? 'tree stands' : 'trees stand'}` : 'No grown tree stands'} within easy reach of ${V}, and ${W.a} wants ${num(b)} logs. The fire comes first.`;
    case 'kids3': return `I have ${a === 1 ? 'a child' : `${num(a)} children`} under five. I would have a gate to bar at night.`;
    case 'wolves': return `There were wolves about ${V} ${a < 1 ? 'today' : `${agoWords(a)} ago`}. A ring with a gate would keep them from the flock.`;
    case 'smithy': return 'We have no smithy, and I work with poor tools. A smithy comes first.';
    // (build 73) the stone way's voices: one who breaks stone; one who saw a roof burn; one who would have a roof over the moot
    case 'mason': return `${cap1(num(a))} of every 10 of my hours of late went to breaking stone. ${cap1(W.a)} is work I know, and stone does not burn.`;
    case 'burned': return `I saw the fire take a roof at ${V} ${agoWords(a)} ago. Stone does not burn.`;
    case 'sky': return `I am ${num(a)}. A ring of stones keeps no rain off an old head. I would have a roof.`;
    case 'kids': return `I have ${a === 1 ? 'a child' : `${num(a)} children`} under five. ${cap1(W.a)} would see ${a === 1 ? 'it' : 'them'} through a winter.`;
    case 'hungry-past': return `${V} went hungry in Year ${a}. I would not see another winter like it.`;
    case 'spoil': return 'I have watched good food spoil in the open.';
    case 'nofree': return 'There is no free ground left in the valley. Better to build here.';
    case 'young': return `${V} was founded only ${agoWords(a)} ago. No party goes out from it before it has stood a year. Better to build here.`;      // (build 68)
    case 'canvas': return 'We still sleep under canvas. A roof of our own comes first.';
    case 'noroof': return 'We have no roof of our own. That comes first.';
    case 'hungry': return 'I am hungry now. The store comes first.';
    case 'grudge': return `Not if ${name(a)} puts it.`;
    case 'leave': return `There is free ground ${d}${c[7] ? `, ${c[7]}` : ''}. Why build for more here?`;      // (build 65.1: and what the ground has for us, rim.js)
    case 'other': return `${cap1(O ? O.a : 'another work')}, not ${W.a}: ${num(a)} of every 10 of my own hours go to ${['farming', 'fishing', 'herding'][b] || 'that'}.`;
    default: return 'No say.';
  }
}
// what the head says of how it fell (out: agreed, other, leave, aside), and why it was set aside, in words
export const ASIDE = { sky: 'the old would have a roof over them, not a ring open to the sky', canvas: 'most would see their own roofs first', noroof: 'most would see their own roofs first', hungry: 'the hungry would see the store filled first', grudge: 'some would not follow the one who put it', leave: 'most would sooner go and find new ground', few: 'too few spoke for it', wood: 'the woodcutters think the wood too short for it', smithy: 'some would have a smithy first' };

export function installWorks(C) {
  const { S, FX, emit, nm, calendar, village, note, plan, gripe, building } = C, N = S.N;
  const nop = () => {}, on = (S.gen || 1) >= 2;
  Object.assign(C, { flockKeep: () => 12, flockWant: () => 3, flockTended: () => false, stoneWay: () => false, masonOf: () => null,
    worksDaily: nop, worksHour: nop, workOption: nop, worksJobs: nop, worksJob: () => null, workDone: nop, shareFor: () => true, workOf: () => null, shareWhy: null, worksRead: () => null, WORKS, indoors: () => null, roofOf: () => null, sentWait: () => null, teamStep: nop, brandOut: nop });
  if (!on) return;
  const W = (b) => WORKS[b.kind];
  const isWork = (b) => !!b && !!BUILD[b.kind] && !!BUILD[b.kind].common;
  // the common work under way at a settlement, or null; the one that gave it its standing
  const workOf = (v) => { const b = v.wk ? building(v.wk) : null; return b && isWork(b) && b.prog < 1 && !b.gave ? b : null; };
  const raisedOf = (v) => { const b = v.lvW ? building(v.lvW) : null; return b && isWork(b) && b.prog >= 1 ? b : null; };
  // (build 69) the second work, raised and dedicated: the roof a Village sits under
  const raised2Of = (v) => { const b = v.lvW2 ? building(v.lvW2) : null; return b && isWork(b) && b.prog >= 1 && b.common && b.common.ded ? b : null; };
  const rungOf = (v) => lvOf(v) + 1;                                       // the rung its next work would give
  const wasWord = (v) => LEVELS[lvOf(v)].word.toLowerCase();
  const doy = () => calendar().doy, day = () => Math.floor(S.t / DAY);
  const days = (v) => C.foodDays(v);
  // households: whoever shares one (p.hh, else their own id), those living there now
  function households(v) {
    const m = new Map(); for (const p of C.members(v)) { const k = p.hh || p.id; if (!m.has(k)) m.set(k, []); m.get(k).push(p); }
    return [...m.entries()].map(([hh, folk]) => ({ hh, folk })).sort((a, b) => a.hh - b.hh);
  }
  const houseOf = (v, hh) => { const h = households(v).find((x) => x.hh === hh); return h ? h.folk : []; };
  const headOf = (folk, hh) => folk.find((q) => q.id === hh) || folk.find((q) => q.age >= ADULT) || folk[0];
  const famOf = (folk, hh) => { const head = headOf(folk, hh); return head ? head.family : ''; };
  // a household by name: "the Ashwoods", or where two households asked share a family name, "Keren's household"
  function hhName(v, cm, hh) {
    const folk = houseOf(v, hh), fam = famOf(folk, hh), head = headOf(folk, hh) || C.anyone(hh);
    const twin = (cm.hh || []).some((x) => x !== hh && famOf(houseOf(v, x), x) === fam);
    return twin || !fam ? [`${head ? head.name : 'a'}'s household`, `${head ? head.name : 'their'}'s household's`] : [`the ${fam}s`, `the ${fam}s'`];
  }
  const SHARE_WAIT = 5;
  const able = (q) => q && !q.gone && !q.sick && q.age >= ADULT && q.age < 70;
  const sheepOf = (v) => S.animals.reduce((n, a) => n + (a.type === 'sheep' && a.v === v.id && !a.gone ? 1 : 0), 0);
  const homeless = (v) => C.adults(v).filter((p) => !C.home(p)).length;

  // --- which work: the settlement's way of life, else the proposer's own; the land may bar one -------------------------
  const LAND_OK = { fields: (l) => l.fields > 0, water: (l) => l.water != null, flock: (l) => l.sheep >= 20, stone: (l) => (l.rocky || 0) >= 20 };
  const BARRED = { fields: () => 'it has no field of its own to fill it from', water: () => 'no water lies within 60 m of its fire', flock: (l, k) => `it keeps only ${num(l.sheep)} sheep, and ${k === 'barn' ? 'a shearing barn' : 'a fold'} wants twenty`, stone: () => 'it does not stand on rocky ground' };
  const KINDS = ['fields', 'water', 'flock'], SKILL = { fields: 'farm', water: 'fish', flock: 'herd' };
  function mineOf(p) { let k = null, h = 0; for (const x of KINDS) { const n = p.work[SKILL[x]] || 0; if (n > h) { h = n; k = x; } } return k; }
  function pickWork(v, p) {
    const le = C.leanOf(v), land = le.land; let kind = le.kind, how = 'lean', barred = null;
    // (build 65.1: a daughter founded for a way of life, whose own hours do not lean yet, keeps to it where the land bears it)
    if (!kind && v.spec && LAND_OK[v.spec.k] && LAND_OK[v.spec.k](land)) { kind = v.spec.k; how = 'spec'; }
    if (!kind) { kind = mineOf(p) || 'fields'; how = 'mine'; }
    const OF = WORK_AT[rungOf(v)] || WORK_OF;
    if (!LAND_OK[kind](land)) { barred = [kind, BARRED[kind](land, OF[kind]), OF[kind]]; kind = KINDS.find((x) => LAND_OK[x](land)) || null; how = 'land'; }
    return kind ? { k: OF[kind], kind, how, barred, lean: le } : { k: null, kind: null, how, barred, lean: le };
  }
  // (build 73) a settlement builds in stone: it leans that way now, or a stone work of its own stands or is going up
  const stoneWork = (v) => [v.lvW, v.lvW2, v.lvW3, v.wk].some((id) => { const b = id ? building(id) : null; return !!b && !!WORKS[b.kind] && !!WORKS[b.kind].stone && (b.kind !== 'dyke' || C.leanOf(v).kind === 'stone'); });
  C.stoneWay = (v) => C.leanOf(v).kind === 'stone' || stoneWork(v);
  const masonOf = (v) => { const m = v.craft && v.craft.mason ? C.living(v.craft.mason) : null; return m && m.village === v.id ? m : null; };
  C.masonOf = masonOf;
  // the food a cellar keeps: what it was first filled with (b.common.fk); any other work, its own
  const fk = (b) => (WORKS[b.kind].any ? b.common.fk || WORKS[b.kind].food : WORKS[b.kind].food);
  const fkPick = (v) => ['grain', 'fish', 'meat'].reduce((a, k) => ((v.stock[k] || 0) > (v.stock[a] || 0) ? k : a), 'grain');
  // (build 72) the wolves' way to a ring: a Village of RING_POP and more, short of its room, that wolves came at within the year
  const RING_POP = 30;
  const wolfLate = (v) => { const at = C.wolfAt(v); return at && S.t - at.t < YEAR ? at : null; };
  const wolfWay = (v) => lvOf(v) === 2 && C.members(v).length >= RING_POP && C.members(v).length < room(v) - 3 && !!wolfLate(v);
  C.wolfWay = wolfWay;
  // What stands in the way of raising it now, in words (null: nothing)
  function wanting(v, k) {
    const pop = C.members(v).length, R = room(v), d = days(v), rung = k ? lvOfWork(k) : rungOf(v);
    // (build 71) a work lost comes first: it is raised again without a debate (moot.js)
    if (v.lost) return `its ${WORKS[v.lost.k].word} ${v.lost.id ? 'stands neglected, and is to be mended first' : 'is lost, and is to be raised again first'}`;
    if (lvOf(v) >= TOP) return 'it has raised its third work already';
    if (rung === 3 && lvOf(v) < 2) return 'it has not raised its second work yet';
    // (build 71: a Village stands a year under its great roof before it puts a ring to itself)
    if (rung === 3) { const r2 = raised2Of(v); if (r2 && S.t - r2.common.ded < YEAR) return `its ${WORKS[r2.kind].word} has stood only ${num(Math.floor((S.t - r2.common.ded) / DAY))} days`; }
    if (rung === 1 && lvOf(v) >= 1) return 'it has raised its first work already';
    if (rung === 2 && lvOf(v) < 1) return 'it has not raised its first work yet';
    // (build 72: a Village of thirty that wolves came at within the year may put a ring to itself for their sake, short of its room)
    if (pop < R - 3 && !(rung === 3 && wolfWay(v))) return `${v.name} is only ${num(pop)}`;
    const age = Math.floor((S.t - v.founded) / DAY); if (age < 120) return `${v.name} has stood only ${num(age)} days`;
    if (v.cond.famine) return `${v.name} is going hungry`;
    const hl = homeless(v); if (hl) return `${hl === 1 ? 'one of us has' : `${num(hl)} of us have`} no roof yet`;
    if (d < 30) return `the store holds only ${num(Math.floor(d))} days' food`;
    if (k === 'granary' && !v.firsts.harvest) return 'no harvest has been brought in yet';
    if (k === 'smokehouse' && !C.members(v).some((q) => q.age >= ADULT && q.skill.fish >= 4)) return 'nobody here fishes well enough to keep a smokehouse';
    if (!k) return 'the land here bears no work for it';
    // (build 73, plan 3.6) the stone way: rock enough left within reach, and a Mason (whoever of the settlement has broken most stone of late)
    if (STONE_NEED[k] && (k !== 'dyke' || C.leanOf(v).kind === 'stone')) {
      const rock = C.rockLeft(v); if (rock < STONE_NEED[k]) return `only ${num(rock)} stone is left to quarry within reach of ${v.name}, and ${WORKS[k].a} wants ${num(STONE_NEED[k])} left`;
      if (!masonOf(v)) return `${v.name} has no mason yet: nobody here has broken stone enough of late`;
    }
    if (k === 'mootring' && !masonOf(v)) return `${v.name} has no mason yet: nobody here has broken stone enough of late`;
    if (rung >= 2) {
      // (build 69) the second work (and, build 71, the third): wood laid by; stone to be had; and the culture's own (plan 3.3, 3.6)
      const st = v.stock, fire = Math.ceil(C.woodFor()), need = needOf(k);
      if (Math.floor(st.wood) * 2 < fire) return `the woodpile holds ${num(Math.floor(st.wood))} logs, under half of the ${num(fire)} the season's fires want laid by`;
      const rock = C.rockLeft(v) + Math.floor(st.stone || 0); if (rock < (need.stone || 0)) return `only ${num(rock)} stone is to be had within reach of ${v.name}, and ${WORKS[k].a} wants ${num(need.stone)}`;
      if (k === 'hall' && !(v.has.shrine || v.has.monument || v.customs.some((c) => c.k === 'festival'))) return `${v.name} has no shrine and no standing stone, and keeps no festival yet`;
      if (k === 'loft' && !C.members(v).some((q) => q.age >= ADULT && q.skill.fish >= 4)) return 'nobody here fishes well enough to keep the nets';
      if (k === 'barn' && !(v.has.pen || v.has.fold)) return `${v.name} has no pen or fold for its flock`;
    }
    return null;
  }
  // (build 69) a settlement that has itself sent a party within the year sends no other (town.js found()): what is said of
  // it, in whole days since that party left: { days } while it is so, else null (the restless at its fire say so)
  C.sentWait = (v) => {
    if (!v.lastSplit || S.t - v.lastSplit >= YEAR || C.splitWait(v)) return null;
    if ((v.parent != null || v.came) && v.lastSplit === v.founded) return null;
    return { days: Math.max(0, Math.floor((S.t - v.lastSplit) / DAY)) };
  };

  // --- the room gripe, daily; and the reserve, the shares' fixing, the waits --------------------------------------------
  C.worksDaily = (v) => {
    if (!v.pop) return;
    // (build 73) the day a settlement on rocky ground takes to building in stone: four hours and more of stone-breaking of late,
    // in its first two years or not at all (a settlement long set in its ways does not change them for a little stone)
    if (S.gen >= 2 && v.sw == null && S.t - v.founded < 2 * YEAR && C.rockyOf(v) >= 20 && C.mineHours(v) >= 4) v.sw = round2(S.t);
    const R = room(v), pop = v.pop, b = workOf(v), c = calendar();
    // (a work given up: the settlement waits a year before another is put)
    if (v.wk && !b && (!raisedOf(v) || lvOf(v) >= 1)) { const g = building(v.wk); if (!g || g.gave) { v.wk = 0; v.deb = { ...(v.deb || {}), next: Math.max(v.deb?.next || 0, S.t + YEAR) }; } }
    if (lvOf(v) < TOP && !b) {
      // (build 69: a Hamlet feels its room only from three short of it; a Camp as before, crowded or thin in winter too)
      const amt = wolfWay(v) ? 0.05 : lvOf(v) >= 1 && pop < R - 3 ? 0 : (pop >= R - 3 ? 0.04 * (pop - (R - 4)) : 0) + (v.cond.crowd ? 0.04 : 0) + (WINTER(c.doy) && days(v) < 60 ? 0.04 : 0);
      if (amt > 0) for (const p of C.adults(v)) {
        gripe(p, 'room', amt);
        if (p.gripe.room >= 1 && !(v.deb && v.deb.next > S.t)) {
          const w = pickWork(v, p), why = wanting(v, w.k);
          if (why) { note(p, `No ${w.k ? WORKS[w.k].word : 'common work'} yet: ${why}.`); p.gripe.room *= 0.6; }
        }
      }
    }
    if (b) {
      // a material the step now waits on that the settlement cannot spare: the day the wait began (kin gifts)
      const now = needBy(b, b.step), cm = b.common;
      for (const res of ['wood', 'stone', 'thatch']) { const short = (now[res] || 0) > (b.got[res] || 0) && spare(v, res) < 1; if (short) { if (cm.wait[res] == null) cm.wait[res] = Math.round(S.t * 100) / 100; } else delete cm.wait[res]; }
      // (the hay waits for the hay month: the fold's site is not given up for waiting on summer grass)
      if (b.kind === 'fold' && b.step === stepsOf(b).length - 1 && (c.doy < HAY[0] || c.doy > HAY[1])) b.last = S.t;
    }
    const r = raisedOf(v); if (r) reserveDaily(v, r, c);
  };
  // (build 69) the roof a Village has: its second work, dedicated and not alight. And whether its people sit under it now:
  // in rain or snow, or in deep cold (never in a storm: then everyone goes in under the nearest roof, sim.js shelter).
  // { b, word, why ('rain', 'snow', 'cold'), out ('out of the rain' ...) } or null
  C.roofOf = (v) => { const b = raised2Of(v); return b && !WORKS[b.kind].open && !(C.alight && C.alight(b)) ? b : null; };      // (build 73: a moot ring is open to the sky: nobody sits under it)
  C.indoors = (v) => {
    const b = v && C.roofOf(v); if (!b) return null; const W0 = S.weather;
    const why = W0.kind === 'rain' ? 'rain' : W0.kind === 'snow' ? 'snow' : W0.kind === 'clear' && W0.temp < DEEP_COLD ? 'cold' : null; if (!why) return null;
    return { b, word: WORKS[b.kind].word, why, out: `out of the ${why}` };
  };
  // how many are under it now, or on their way in; and whether there is a place for one more (it seats 48)
  C.roofFull = (b, p) => { let n = 0; for (const q of S.people) if (q !== p && !q.gone && (q.in === b.id || (q.io && q.io[0] === b.id && q.io[1] > 0))) n++; return n >= SEATS; };
  // what a settlement has spare of a building material, by its own needs order: the fire's wood for the season first,
  // and whatever its own sites still want (wood, stone, thatch)
  function spare(v, res) {
    let want = 0; for (const b of S.buildings) { if (b.v !== v.id || b.prog >= 1 || b.gave || isWork(b)) continue; const n = needBy(b, stepsOf(b).length - 1); want += Math.max(0, (n[res] || 0) - (b.got[res] || 0)); }
    const keep = res === 'wood' ? C.woodFor() + C.fireKeep(v) : 0;
    return Math.floor((v.stock[res] || 0) - keep - want);
  }
  C.spareFor = spare;

  // --- the proposal: put to the settlement at the fire at dusk ---------------------------------------------------------
  C.workOption = (p, v, add, gr, c) => {
    if (lvOf(v) >= TOP || workOf(v) || (v.deb && (v.deb.next > S.t || (v.deb.open && S.t - v.deb.open.t < 3)))) return;
    if (c.h < c.down - 0.75 || c.h >= 21.5 || S.weather.kind !== 'clear' || v.gather || (v.telling && v.telling.until > S.t)) return;
    const w = pickWork(v, p); if (!w.k || wanting(v, w.k)) return;
    const pop = C.members(v).length, ww = lvOfWork(w.k) === 3 && wolfWay(v), why = ww ? `wolves were at ${v.name} within the year, and we are ${num(pop)}` : `we are ${num(pop)} at one fire, and a ${wasWord(v)} is full at ${room(v)}`;
    add(0.6 + 0.3 * gr, `put ${WORKS[w.k].a} to ${v.name} at the fire`, () => proposePlan(p, v, w), why);
  };
  const HEAR = new Set(['flee', 'fight', 'douse', 'bury', 'settle', 'shelter', 'away', 'tell', 'listen', 'tended', 'heal', 'star', 'haul', 'scout', 'eat', 'drink', 'sleep', 'warned', 'eased', 'stoke', 'far']);
  function proposePlan(p, v, w) {
    const W0 = WORKS[w.k], dur = Math.round(between(S, 360, 480)), pop = C.members(v).length;
    if (w.barred) note(p, `No ${WORKS[w.barred[2] || WORK_OF[w.barred[0]]].word}: ${w.barred[1]}. ${cap1(W0.a)} it must be.`);
    else if (w.how === 'spec') note(p, `${v.name} was founded ${v.spec.to}. ${cap1(W0.a)} it is.`);
    C.planWhy([[`put ${W0.a} to ${v.name} at the fire`, 0, lvOfWork(w.k) === 3 && wolfWay(v) ? `wolves had been at ${v.name} within the year, and we were ${num(pop)}` : C.past(`we are ${num(pop)} at one fire, and a ${wasWord(v)} is full at ${room(v)}`)]]);
    plan(p, 'tell', [['go', ...C.seat(p, v, 1.3)], ['face', v.x + 0.5, v.z + 0.5], ['fx', 'propose', w.k, dur, w.how], ['do', dur, 'tell'], ['fx', 'proposed', w.k]], `Going to put ${W0.a} to ${v.name} at the fire.`);
  }
  FX.propose = (p, k, dur, how) => {
    const v = village(p.village), W0 = WORKS[k]; if (!v || workOf(v) || lvOf(v) >= lvOfWork(k)) return false;
    if (v.telling && v.telling.until > S.t && v.telling.by !== p.id) { note(p, `${C.living(v.telling.by)?.name ?? 'Somebody'} has the fire tonight. It can wait.`); return false; }
    const ears = [];
    for (const q of S.people) {
      if (q === p || q.gone || q.village !== v.id || q.age < 4 || q.asleep || q.sick || q.io || (q.task && HEAR.has(q.task.k)) || (q.carry && q.carry[0] === 'body')) continue;
      C.locate(q); if (dist(q.x, q.z, v.x, v.z) > 40) continue; ears.push(q);
    }
    const grown = ears.filter((q) => q.age >= ADULT), slot = (dur - 60) / Math.max(1, grown.length);
    // (a work is put to the settlement, not to a few: half its grown ones at least, and three, must be there to hear it)
    const want = Math.max(3, Math.ceil(C.adults(v).length / 2));
    if (grown.length + 1 < want) { note(p, `Too few at the fire tonight to put ${W0.a} to ${v.name}: ${num(grown.length + 1)} of the ${num(C.adults(v).length)} grown ones are about. Another evening.`); return false; }
    C.settle(p);
    const pop = C.members(v).length, homes = C.homes(v).length, d = Math.floor(days(v));
    const wl = lvOfWork(k) === 3 && wolfWay(v) ? wolfLate(v) : null;
    const mine = wl ? [p.id, 'f', 'propw', weight(p, v, k), pop, Math.floor((S.t - wl.t) / DAY), d] : [p.id, 'f', 'prop', weight(p, v, k), pop, homes, d];
    v.telling = { by: p.id, tale: 0, report: 0, debate: k, ver: 0, t: S.t, until: S.t + dur / 3600, why: `to put ${W0.a} to ${v.name}`, note: '', how: '', out: [], voices: [mine], other: null, lean: how };
    v.deb = { ...(v.deb || {}), open: { by: p.id, k, t: S.t } };
    const words = voiceWords(mine, v.name, k, null, nameOf);
    p.say = `Putting ${W0.a} to ${v.name}: "${words}"`; C.flash.push({ p: p.id, icon: 'tale' });
    note(p, `Put ${W0.a} to ${v.name} at the fire: "${words}"`);
    for (const q of ears) {
      const i = grown.indexOf(q), seat = C.seat(q, v, 2.4 + (q.id % 4) * 0.45), pn = C.callName(q, p), sit = dur + 20 + (q.id % 5) * 6;
      const steps = i < 0 ? [['go', ...seat], ['face', p.x, p.z], ['fx', 'company', 'tale', p.id], ['do', sit, 'sit']]
        : [['go', ...seat], ['face', p.x, p.z], ['fx', 'company', 'tale', p.id], ['do', Math.max(5, Math.round(25 + i * slot)), 'sit'], ['fx', 'voice', p.id], ['do', 9, 'tell'], ['do', Math.max(5, Math.round(sit - 34 - i * slot)), 'sit']];
      C.planWhy([['go and listen', 0, C.past(`${pn} is putting ${W0.a} to ${v.name} at the fire`)]]);
      plan(q, 'listen', steps, `${pn} is putting ${W0.a} to us at the fire. Going to hear it.`);
      if (q.task && q.task.k === 'listen') C.hold(p, q);
    }
  };
  const nameOf = (id) => C.anyone(id)?.name ?? 'someone';
  // (build 69: on a second work an elder's voice weighs half as much again, plan 4.1)
  const weight = (q, v, k) => Math.round((1 + Math.min(2, (q.renown || 0) / 5) + (q.id === v.head ? 1 : 0)) * (k && lvOfWork(k) >= 2 && q.age >= ELDER ? 1.5 : 1) * 100) / 100;
  const AS_WE = 1.25;                          // "as we raised the smokehouse": a voice for the next work of the same way of life
  const round2 = (x) => Math.round(x * 100) / 100;
  // what one's own hours of late went to most, of all their work, and how many tenths of them: [skill, tenths] (or null)
  function topWork(q) { let k = null, h = 0, tot = 0; for (const x in q.work) { const n = q.work[x] || 0; tot += n; if (n > h) { h = n; k = x; } } return k && tot >= 2 ? [k, Math.round(h / tot * 10)] : null; }
  C.topWork = topWork;
  // One grown one's voice, from their own state as they speak: [id, side, key, weight, ...facts]
  function voiceOf(q, v, k, by) {
    const wt = weight(q, v, k), W0 = WORKS[k], h = C.home(q), r = q.rel[by]?.a ?? 0, kind = W0.kind, rung = lvOfWork(k), OF = WORK_AT[rung];
    if (r < C.BAD && by !== q.id) return [q.id, 'a', 'grudge', wt, by];
    if (q.need.food < HUNGRY_FOR) return [q.id, 'a', 'hungry', wt];
    if (!h) return [q.id, 'a', 'noroof', wt];
    if (h.kind === 'tent' && C.developed(v)) return [q.id, 'a', 'canvas', wt];
    // the other work: their own hours lean another way, five tenths and more, and the land bears its work
    const mine = mineOf(q), tot = (q.work.farm || 0) + (q.work.fish || 0) + (q.work.herd || 0) + (q.work.hunt || 0);
    // (build 73: but not, for a work of stone, one with a stone-breaker's hand: skill two and more at the rock)
    if (mine && mine !== kind && tot >= 5 && !(S.gen >= 2 && W0.stone && kind === 'stone' && ((q.work.mine || 0) >= 1 || (q.skill.mine || 0) >= 2))) { const n = Math.round((q.work[SKILL[mine]] || 0) / tot * 10), land = C.leanOf(v).land; if (n >= 5 && LAND_OK[mine](land) && !wanting(v, OF[mine])) return [q.id, 'o', 'other', wt, n, KINDS.indexOf(mine)]; }
    // the restless young: free ground somewhere, or none
    if (q.age < 32 && q.g.zest + q.g.nerve > 1.1 && (h.kind !== 'hut' || q.g.zest > 0.75)) {
      // (build 68) a settlement a party founded under a year ago sends no founders (town.js found()): the restless say so
      const yw = C.splitWait(v); if (yw) return [q.id, 'f', 'young', wt, yw.days];
      // (build 69) nor does one that has itself sent a party within the year: said so, in place of "There is free ground"
      const sw = C.sentWait(v); if (sw) return [q.id, 'f', 'sent', wt, sw.days];
      const s = C.foundGround(v); if (s) return [q.id, 'l', 'leave', wt, s.x, s.z, s.rim ? `past the rim to the ${s.rim.side}` : groundWords(v, s.x, s.z), ...(s.spec ? [s.spec.to] : [])];      // (build 65.1: or past the rim; and why)
      return [q.id, 'f', 'nofree', wt];
    }
    // (build 73) for a work of stone: one whose hours of late went three in ten and more to breaking stone; one who saw a
    // roof burn here within two years
    if (W0.stone && (k !== 'dyke' || C.leanOf(v).kind === 'stone')) {
      const tw = topWork(q); if (tw && tw[0] === 'mine' && tw[1] >= 3) return [q.id, 'f', 'mason', round2(wt * AS_WE), tw[1]];
      const fire = lastFire(v); if (fire != null) return [q.id, 'f', 'burned', wt, fire];
    }
    if (rung >= 2) {
      // (build 69) a hamlet's own voices. Against: one whose own hours go most to the wood, where the grown trees within easy
      // reach are fewer than the logs the work wants; one who works with poor tools where there is no smithy
      const top = topWork(q), logs = needOf(k).wood || 0, reach = C.farReach(v);
      if (top && top[0] === 'wood' && reach < logs) return [q.id, 'a', 'wood', wt, reach, logs];
      if (!v.has.smithy && (q.gripe.tools || 0) >= 0.5) return [q.id, 'a', 'smithy', wt];
      // (build 73) a moot ring is open to the sky: the old speak against it, and say why
      if (k === 'mootring' && q.age >= ELDER) return [q.id, 'a', 'sky', wt, Math.floor(q.age)];
      // For: the old; one in bad blood with another of the settlement (each holding the other under the mark: it is
      // "between" them); one who worked on its first work of the same way of
      // life ("as we raised the smokehouse"); one whose hours go most to building; one who counts heads (a
      // hamlet counts them from three short of its room, where the gripe that brings its second work begins)
      if (rung >= 3) {
        // (build 71) a village's own voices for its ring: one with a child under five; one who fears the wolves (the last time they came at the settlement)
        const small = q.kids.map(C.living).filter((c) => c && c.age < 5).length; if (small) return [q.id, 'f', 'kids3', wt, small];
        const at = C.wolfAt(v); if (at && (q.gripe.wolves || 0) > 0.05) return [q.id, 'f', 'wolves', wt, Math.floor((S.t - at.t) / DAY)];
        const mine3 = []; if (top && top[0] === 'build' && top[1] >= 3) mine3.push([q.id, 'f', 'builder', wt, top[1]]);
        const pop3 = C.members(v).length; if (pop3 >= room(v) - 3) mine3.push([q.id, 'f', 'crowd', wt, pop3]);
        if (mine3.length) return mine3[q.id % mine3.length];
      } else {
      if (q.age >= ELDER) return [q.id, 'f', 'old', wt, Math.floor(q.age)];
      // (one with more than one of these true says one of them, and which is theirs for good: by their own number, no dice)
      const mine2 = [];
      const foe = best(C.members(v).filter((x) => x !== q && x.id !== by && x.age >= ADULT && (q.rel[x.id]?.a ?? 0) < C.BAD && (x.rel[q.id]?.a ?? 0) < C.BAD), (x) => -(q.rel[x.id]?.a ?? 0)); if (foe) mine2.push([q.id, 'f', 'blood', wt, foe.id]);
      const first = raisedOf(v); if (first && first.common.ded && WORKS[first.kind].kind === kind && (first.by[q.id] || 0) > 0) mine2.push([q.id, 'f', 'as', round2(wt * AS_WE), calendarOf(first.common.ded).year, first.kind]);
      if (top && top[0] === 'build' && top[1] >= 3) mine2.push([q.id, 'f', 'builder', wt, top[1]]);
      const pop2 = C.members(v).length; if (pop2 >= room(v) - 3) mine2.push([q.id, 'f', 'crowd', wt, pop2]);
      if (mine2.length) return mine2[q.id % mine2.length];
      }
    } else {
      const small = q.kids.map(C.living).filter((c) => c && c.age < 5).length; if (small) return [q.id, 'f', 'kids', wt, small];
      const f = lastFamine(v); if (f) return [q.id, 'f', 'hungry-past', wt, f];
      if ((q.gripe.spoil || 0) > 0.3) return [q.id, 'f', 'spoil', wt];
    }
    const pop = C.members(v).length; if (pop >= room(v) - 2) return [q.id, 'f', 'crowd', wt, pop];
    return [q.id, 'n', 'none', wt];
  }
  // (build 73) whole days since a building last burned down here, within two years, from the record (or null)
  function lastFire(v) { for (let i = S.events.length - 1; i >= 0; i--) { const e = S.events[i]; if (S.t - e.t > 2 * YEAR) break; if (e.type === 'fire' && e.v === v.id && / burned down\.$/.test(e.text)) return Math.floor((S.t - e.t) / DAY); } return null; }
  // the year of the last time it went hungry, within two years, from the record (or null)
  function lastFamine(v) { for (let i = S.events.length - 1; i >= 0; i--) { const e = S.events[i]; if (S.t - e.t > 2 * YEAR) break; if (e.type === 'famine' && e.v === v.id) return calendarOf(e.t).year; } return null; }
  const groundWords = (v, x, z) => { const pl = C.placeAt(x + 0.5, z + 0.5, 6); return pl ? `at ${pl.name}` : `${C.compass(x + 0.5 - v.x - 0.5, z + 0.5 - v.z - 0.5)} of ${v.name}`; };
  C.voiceOf = voiceOf;
  FX.voice = (q, by) => {
    const v = village(q.village), tg = v && v.telling; if (!tg || !tg.debate || tg.by !== by || tg.until <= S.t || q.age < ADULT) return;
    if (tg.voices.some((c) => c[0] === q.id)) return;
    C.settle(q); const c = voiceOf(q, v, tg.debate, by); tg.voices.push(c);
    if (c[1] === 'o' && !tg.other) tg.other = WORK_AT[lvOfWork(tg.debate)][KINDS[c[5]]];
    const words = voiceWords(c, v.name, tg.debate, tg.other, nameOf);
    q.say = c[1] === 'n' ? 'Listening at the fire. No say.' : `Speaking ${c[1] === 'f' ? 'for it' : c[1] === 'a' ? 'against it' : c[1] === 'l' ? 'for new ground instead' : `for ${WORKS[tg.other].a}`}: "${words}"`;
    if (c[1] !== 'n') note(q, `Spoke at the fire ${c[1] === 'f' ? 'for' : c[1] === 'a' ? 'against' : c[1] === 'l' ? 'for going instead of' : 'for the other work instead of'} ${WORKS[tg.debate].a}: "${words}"`);
  };
  // the outcome, from the weighed voices (kept, so it can be weighed again)
  function outcome(voices, free, k, other) {
    const w = { f: 0, a: 0, l: 0, o: 0, n: 0 }; for (const c of voices) w[c[1]] += c[3];
    const al = w.a + w.l; let out;
    if (other && w.o > w.f && w.o > al * 1.2) out = 'other';
    else if (w.f > al * 1.2 && w.f >= w.o) out = 'agreed';
    else if (w.l >= w.f && w.l > w.a && free) out = 'leave';
    else out = 'aside';
    let why = '';
    if (out === 'aside') { const by = {}; for (const c of voices) if (c[1] === 'a' || c[1] === 'l') by[c[2]] = (by[c[2]] || 0) + c[3]; const top = Object.keys(by).sort((x, y) => by[y] - by[x] || (x < y ? -1 : 1))[0]; why = top || 'few'; }
    return { out, why, w };
  }
  C.debateOutcome = outcome;
  FX.proposed = (p, k) => {
    const v = village(p.village), tg = v && v.telling; if (!tg || tg.debate !== k || tg.by !== p.id) return;
    const W0 = WORKS[k], voices = tg.voices, other = tg.other, ears = S.people.filter((q) => !q.gone && q.task && q.task.k === 'listen' && q.task.held === p.id);
    tg.until = Math.min(tg.until, S.t); C.settle(p);
    // (the restless can carry it only where a party could set out: found() is asked, and the trip it begins has this cause)
    const free = !!C.foundGround(v);
    let { out, why, w } = outcome(voices, free, k, other);
    const head = C.living(v.head) && C.living(v.head).village === v.id ? C.living(v.head) : best(C.adults(v), (q) => q.age), cnt = { f: 0, a: 0, l: 0, o: 0, n: 0 }; for (const c of voices) cnt[c[1]]++;
    const parts = [cnt.f && `${num(cnt.f)} for`, cnt.a && `${num(cnt.a)} against`, cnt.l && `${num(cnt.l)} would sooner go and find new ground`, cnt.o && `${num(cnt.o)} for ${WORKS[other].a} instead`, cnt.n && `${num(cnt.n)} had no say`].filter(Boolean);
    const d = { work: k, other, voices, out, why, w, by: p.id, head: head ? head.id : 0, lean: tg.lean };
    let trip = null;
    if (out === 'leave') { trip = C.foundNow(v); if (!trip) { out = 'aside'; why = 'leave'; d.out = out; d.why = why; } }
    const kOut = out === 'other' ? other : k, Wo = WORKS[kOut];
    const say = out === 'agreed' || out === 'other' ? `We will raise ${Wo.a}. ${p.name === head?.name ? 'I' : p.name} will mark out the ground.` : out === 'leave' ? `The restless have it. ${nameOf(trip.by)} will walk out to look at new ground.` : `We will leave it for now: ${ASIDE[why]}. It may come again in thirty days.`;
    d.say = say;
    const text = `${nm(p)} put ${W0.a} to ${v.name} at the fire: ${list(parts)}. ${out === 'agreed' ? `It was agreed: ${v.name} will raise ${W0.a}.` : out === 'other' ? `${cap1(WORKS[other].a)} was agreed instead.` : out === 'leave' ? `The restless carried it: ${nameOf(trip.by)} will walk out to look at new ground.` : `It was set aside: ${ASIDE[why]}.`}`;
    const ev = emit('debate', text, { who: [p.id, ...(head && head.id !== p.id ? [head.id] : [])], v: v.id, x: v.x + 0.5, z: v.z + 0.5, because: [p.gev?.room, v.cond.crowd], w: 2, d });
    if (trip) trip.deb = ev;
    v.deb = { t: S.t, k, out, why, next: out === 'aside' ? S.t + 30 * DAY : 0, ev };
    // (what the head says aloud names nobody who may have walked off from the fire already: the note and the page keep the name)
    const aloud = out === 'agreed' || out === 'other' ? `We will raise ${Wo.a}.${head && head.id === p.id ? ' I will mark out the ground.' : ''}` : out === 'leave' ? 'The restless have it. One of us will walk out to look at new ground.' : say;
    if (head) { note(head, `Said how it fell at the fire: "${say}"`); head.say = `"${aloud}"`; }
    C.release(p, (q) => (ears.includes(q) && q !== head ? (out === 'agreed' || out === 'other' ? `${v.name} will raise ${Wo.a}.` : out === 'leave' ? `The restless carried it at the fire. ${nameOf(trip.by)} will look at new ground.` : `${v.name} set ${W0.a} aside at the fire.`) : ''), false);
    for (const q of C.members(v)) if (q.gripe.room) q.gripe.room = out === 'aside' ? q.gripe.room * 0.5 : 0;
    if (out === 'agreed' || out === 'other') {
      const s = C.chooseSite(p, v, kOut);
      if (!s) { note(p, `There is nowhere fit for ${Wo.a}.`); v.deb.next = S.t + 30 * DAY; return; }
      const b = C.raise(v, kOut, s.x, s.z, false, { owner: p.id, why: s.why.join(' and '), ev });
      b.gripe = 'room'; b.common = { k: kOut, by: p.id, deb: ev, t: S.t, hh: null, shares: {}, gifts: [], wait: {}, res: 0, ded: 0, st: 0, name: '', open: 0, fed: 0, dedAt: 0, top: 0, rite: 0, giftEv: null };
      if (lvOfWork(kOut) >= 2) { b.common.team = {}; b.common.brand = 0; }      // (build 69: who was on the ropes at each team step; the brand carried in)
      v.wk = b.id; p.proj = b.id; C.postJobs(v);
    }
  };

  // --- pooling: carried below the needs, and holding back said; shares; kin gifts; the keeping --------------------------
  const holdNote = (v, q, key, text) => { const hd = v.hold || (v.hold = {}); if (hd[key] === day() || !q || q.gone) return; hd[key] = day(); note(q, text); };
  // --- (build 73) the flock: how many a settlement carries through the winter, how many it would buy up to, and its watching ---
  // Twelve, as it always was; two more for each grown one who is a shepherd by skill (4 and up) or by their hours of late,
  // thirty at the most; sixty where a hay barn stands. A settlement with such a shepherd buys of the drover up to that.
  const FLOCK = C.FLOCK = { base: 12, per: 2, most: 30, barn: 60, watch: 6, tended: 30 };
  const shepherds = (v) => C.adults(v).filter((q) => q.skill.herd >= 4 || (q.work.herd || 0) >= 2).length;
  C.flockKeep = (v) => { const r = raisedOf(v); if (r && r.kind === 'fold') return FLOCK.barn; return Math.min(FLOCK.most, FLOCK.base + FLOCK.per * shepherds(v)); };
  C.flockWant = (v) => (shepherds(v) ? C.flockKeep(v) : 3);
  // (a flock watched at grass on thirty days and more since the last lambing drops more twins: v.herdN, counted a day at most)
  C.flockTended = (v) => (v.herdN || 0) >= FLOCK.tended;
  FX.herded = (p) => { const v = village(p.village); C.learn(p, 'herd', 'herd', 0.67); if (v && v.herdD !== day()) { v.herdD = day(); v.herdN = (v.herdN || 0) + 1; } };
  const mine0 = FX.mine; FX.mine = (p, id) => { const r = mine0(p, id); if (r === false || p.gone) return r; const v = village(p.village); if (v && p.carry && p.carry[0] === 'stone' && masonOf(v) === p) { p.carry[1] += 1; if (!(p.ft && p.ft.ms != null && S.t - p.ft.ms < 20 * DAY)) { (p.ft || (p.ft = {})).ms = Math.round(S.t * 100) / 100; note(p, 'A clean split along the grain: two stones from the one blow. That is the mason\'s knack.'); } } return r; };
  C.worksJobs = (v, add) => {
    const st = v.stock, b = workOf(v);
    {
      // (build 73) the flock watched at grass by day; and stone laid by where a settlement builds in stone or stands on rock
      const c0 = C.sun(), n = sheepOf(v);
      if (n >= FLOCK.watch && !c0.dark && S.weather.kind === 'clear') add('herd', 0.47, v.px, v.pz, 'watch the flock at grass', { key: `hd${v.id}`, n: Math.min(3, Math.ceil(n / 10)), skill: 'herd', light: true, why: `${num(n)} sheep are out at grass, and a flock wants watching` });
      const rocky = C.rockyOf(v) >= 20, pile = 24 + v.pop;
      if ((rocky || stoneWork(v)) && (st.stone || 0) < pile && C.rockLeft(v) > 0) add('quarry', 0.38, v.x, v.z, 'break stone to lay by', { res: 'rock', key: 'lay', n: 1 + Math.ceil(v.pop / 12), skill: 'mine', adult: true, why: `${v.name} ${rocky ? 'stands on rocky ground' : 'builds in stone'}, and keeps a pile of ${num(pile)} stone laid by: there ${Math.floor(st.stone || 0) === 1 ? 'is one' : `are ${num(Math.floor(st.stone || 0))}`}` });
    }
    if (b) {
      const W0 = W(b), cm = b.common, steps = stepsOf(b), last = steps.length - 1, now = needBy(b, b.step), o = C.living(b.owner);
      // (holding back is said: the owner of the work, once a day, for a material the step now waits on that is not spare)
      for (const res of ['wood', 'stone', 'thatch']) {
        if ((now[res] || 0) <= (b.got[res] || 0) || !o || o.village !== v.id) continue;
        if (res === 'wood' && st.wood >= 1 && st.wood - C.fireKeep(v) < 1) holdNote(v, o, 'wood', `Not carrying wood to the ${W0.word} yet: the woodpile holds ${num(Math.floor(st.wood))}, and ${num(C.fireKeep(v))} ${C.fireKeep(v) === 1 ? 'is' : 'are'} kept back for tonight's fire.`);
        else if (st[res] < 1) holdNote(v, o, res, `Not carrying ${res} to the ${W0.word} yet: there is no ${res} put by.`);
      }
      // the last step: the households asked (those there as it is reached), and a share from each not yet given
      if (b.step === last) {
        const hs = households(v), have = new Set(hs.map((h) => h.hh));
        if (!cm.hh) { cm.hh = hs.map((h) => h.hh); if (W0.any && !cm.fk) cm.fk = fkPick(v); } else cm.hh = cm.hh.filter((hh) => have.has(hh) || cm.shares[hh]);
        b.got.share = cm.hh.filter((hh) => cm.shares[hh]).length;
        for (const hh of cm.hh) {
          if (cm.shares[hh]) continue;
          const folk = houseOf(v, hh), [, whose] = hhName(v, cm, hh), who = folk.find(able) || folk.find((q) => q.age >= ADULT) || folk[0];
          const held = shareHeld(v, b);
          if (held) { holdNote(v, who, `share${hh}`, `Not carrying our share of ${W0.any ? fk(b) : W0.sw} to the ${W0.word} yet: ${held}.`); continue; }
          const sw = W0.any ? fk(b) : W0.sw, label = `carry ${whose} share of ${sw} to the ${W0.word}`;
          // (build 72: the longer the work waits on a share, the more it presses, so a work one step from done is not left)
          add('share', Math.round((0.82 + Math.min(0.8, 0.1 * Math.max(0, (S.t - (b.last ?? S.t)) / DAY))) * 100) / 100, b.x + b.w / 2, b.z + b.d, label, { id: b.id, key: `${b.id}h${hh}`, hh, n: 1, adult: true, why: `each household gives its own share to the ${b.kind === 'fold' ? 'hay for the' : lvOfWork(b.kind) >= 3 ? 'gate of the' : b.kind === 'mootring' ? 'first moot fire of the' : lvOfWork(b.kind) >= 2 ? 'first fire of the' : 'first filling of the'} ${W0.word}` });
        }
      }
    }
    // kin gifts: a raising elsewhere that has waited ten days on what this settlement has spare
    for (const u of S.villages) {
      if (u === v || !u.pop) continue; const g = workOf(u); if (!g) continue;
      const kin = kinOf(v, u); if (!kin || (v.rel[u.id] ?? 0) <= 0.3 || (C.warOf && C.warOf(v.id, u.id))) continue;
      for (const res in g.common.wait) {
        const waited = (S.t - g.common.wait[res]) / DAY; if (waited < KIN_WAIT || spare(v, res) < 1) continue;
        add('kingift', 0.55, v.sx, v.sz, `carry ${res} to ${u.name}'s ${WORKS[g.kind].word}`, { id: g.id, key: `kg${g.id}${res}`, res, to: u.id, n: 1, adult: true, why: `${kinWords(kin, v, u)}, and the ${WORKS[g.kind].word} at ${u.name} has waited on ${res} for ${num(Math.floor(waited))} days` });
      }
    }
    // (build 65.1) a daughter founded for a way of life sends some of that good to the settlement it came from, once a season,
    // as much as it has spare by its own needs (specSpare)
    const sg = specGift(v);
    if (sg) add('specgift', 0.5, v.sx, v.sz, `carry ${sg.words} to ${sg.u.name}`, { key: `sg${v.id}`, to: sg.u.id, res: sg.res, n: 1, adult: true, why: `${v.name} was founded from ${sg.u.name} ${v.spec.to}, and has ${sg.res} to spare` });
    // the keeping of a raised work
    const r = raisedOf(v);
    if (r) {
      const R0 = W(r), cm = r.common, cx = r.x + r.w / 2, cz = r.z + r.d + 0.4, c = C.sun();
      if (r.kind === 'fold') {
        if (c.doy >= HAY[0] && c.doy <= HAY[1] && cm.res < R0.cap * 0.5) add('mow', 0.45, v.px, v.pz, 'mow hay for the barn', { id: r.id, key: `mow${r.id}`, n: 2, adult: true, why: `it is the hay month, and the barn holds hay for ${num(Math.floor(cm.res / Math.max(1, sheepOf(v))))} days for ${num(sheepOf(v))} sheep` });
      } else {
        const d = days(v), food = fk(r);
        if (d > 75 && (st[food] || 0) >= CAP.grain && cm.res < R0.cap) add('keep', 0.42, cx, cz, `carry ${food} into the ${R0.word}`, { id: r.id, key: `kf${r.id}`, n: 1, adult: true, why: `the store holds ${num(Math.floor(d))} days' food, more than the season wants, and the ${R0.word} has room` });
      }
      if (cm.res >= 1 && v.kept !== day() && !c.dark) add('keep', 0.4, cx, cz, `see to the ${R0.word}`, { id: r.id, key: `kt${r.id}`, tend: 1, n: 1, adult: true, why: `what is kept in the ${R0.word} must be turned and aired, and counted` });
    }
  };
  // why no household can give its share now (null: they can)
  function shareHeld(v, b) {
    const W0 = W(b), st = v.stock, c = calendar();
    // (build 69: a share of firewood is given from what the woodpile holds beyond tonight's fire, as any wood for a site is)
    if (lvOfWork(b.kind) >= 2) { const keep = C.fireKeep(v); return st.wood - keep < W0.share ? `the woodpile holds ${num(Math.floor(st.wood))}, and ${num(keep)} ${keep === 1 ? 'is' : 'are'} kept back for tonight's fire` : null; }
    if (b.kind === 'fold') return c.doy < HAY[0] || c.doy > HAY[1] ? `the hay is mown only in the hay month, from the ${ordinal(Math.floor((HAY[0] - 91) / 7) + 1)} week of summer` : null;
    const d = days(v), after = (C.foodOf(v) - W0.share) / (C.eaters(v) * 3.05);
    const F0 = fk(b);
    if ((st[F0] || 0) < W0.share) return `there ${Math.floor(st[F0] || 0) === 1 ? 'is one measure' : `are ${num(Math.floor(st[F0] || 0))} measures`} of ${F0} in the store, and a share is ${num(W0.share)}`;
    if (after < KEEPD) return `the store holds ${num(Math.floor(d))} days' food, and ${num(KEEPD)} days are kept back before a share is given`;
    return null;
  }
  // (build 72: where some had given, the line says whose never came, and how many had)
  C.shareWhy = (v, b, n) => {
    const h = shareHeld(v, b), cm = b.common, all = (cm.hh || []).length, miss = (cm.hh || []).filter((hh) => !cm.shares[hh]), given = all - miss.length;
    if (given > 0 && miss.length) return `${miss.length === 1 ? `${hhName(v, cm, miss[0])[1]} share` : `the shares of ${num(miss.length)} households`} never came in ${num(n)} days, though ${num(given)} of ${num(all)} households had given${h ? `: ${h}` : ''}`;
    return `no household's share came for ${num(n)} days${h ? `: ${h}` : ''}`;
  };
  // (kin: a daughter settlement, or the one it was founded from)
  const kinOf = (v, u) => (v.parent === u.id ? 'mother' : u.parent === v.id ? 'daughter' : null);
  const kinWords = (kin, v, u) => (kin === 'mother' ? `${v.name} was founded from ${u.name}` : `${u.name} was founded from ${v.name}`);
  C.kinOf = kinOf;
  // who may take a household's share: one of that household; or, when none of them is able, their kin or a friend
  C.shareFor = (p, job) => {
    if (job.k !== 'share') return true; const v = village(p.village), folk = houseOf(v, job.hh);
    if (folk.includes(p)) return true;
    // (build 72) a share nobody of the household has brought in five days: anybody may carry it for them
    const sb = building(job.id); if (sb && sb.last != null && S.t - sb.last > SHARE_WAIT * DAY) return true;
    if (folk.some(able)) return false;
    if (folk.some((q) => C.kin(p, q) || (p.rel[q.id]?.a ?? 0) > C.FR)) return true;
    // (build 71) a household with nobody able and no able kin or friend in the settlement (a child left alone): a neighbour carries it
    return !ownFor(v, folk);
  };
  // whether an able one of the settlement, not of that household, is kin or a friend to one of it
  const ownFor = (v, folk) => C.members(v).some((x) => able(x) && !folk.includes(x) && folk.some((q) => C.kin(x, q) || (x.rel[q.id]?.a ?? 0) > C.FR));
  C.shareOwn = ownFor;
  const meadow = (v, p) => [v.px + ((p.id % 5) - 2) * 1.3, v.pz + 3 + (p.id % 3) * 1.1];
  // what a settlement has spare of its way of life's good, by its own needs: wood and stone as a kin gift reckons them;
  // fish and grain beyond 60 days' food for all who eat there; half its wool
  function specSpare(v, res) {
    if (res === 'wood' || res === 'stone') return Math.max(0, spare(v, res));
    if (res === 'wool') return Math.floor((v.stock.wool || 0) / 2);
    return Math.max(0, Math.floor(Math.min(v.stock[res] || 0, C.foodOf(v) - SPEC_KEEP * C.eaters(v) * 3.05)));
  }
  C.specSpare = specSpare;
  function specGift(v) {
    if (!v.spec || !v.pop || S.t - (v.specAt ?? v.founded) < SPEC_EVERY * DAY) return null;
    const u = village(v.spec.from); if (!u || !u.pop || (v.rel[u.id] ?? 0) <= 0.3 || (C.warOf && C.warOf(v.id, u.id))) return null;
    const res = C.SPEC[v.spec.k].good, n = Math.min(SPEC_GIFT, specSpare(v, res)); if (n < SPEC_LEAST) return null;
    return { u, res, n, words: res === 'wool' ? 'wool' : res === 'wood' ? 'logs' : res };
  }
  C.worksJob = (p, v, job) => {
    if (job.k === 'specgift') { const u = village(job.to); if (!u || !specGift(v)) return null; const to = yardSpot(u, PILE[job.res] || PILE.food); return [['go', ...yardSpot(v, PILE[job.res] || PILE.food)], ['do', 4, 'lift'], ['fx', 'specTake', u.id, job.res], ['go', to[0], to[1]], ['do', 3, 'lift'], ['fx', 'specGive', u.id], ['go', v.sx, v.sz]]; }
    if (job.k === 'herd') { const m = [v.px + ((p.id % 7) - 3) * 1.2, v.pz + 2 + (p.id % 4) * 1.3]; return [['go', m[0], m[1]], ['face', v.px, v.pz + 3], ['do', 2400, 'tend'], ['fx', 'herded']]; }
    const b = building(job.id); if (!b) return null; const W0 = W(b);
    const go = (x, z) => ['go', x, z], door = [b.x + b.w / 2, b.z + b.d + 0.45], face = ['face', b.x + b.w / 2, b.z + b.d / 2];
    switch (job.k) {
      case 'share': {
        if (!isWork(b) || b.prog >= 1 || b.gave || !b.common.hh || b.common.shares[job.hh]) return null;
        if (b.kind === 'fold') { const m = meadow(v, p); return [go(m[0], m[1]), ['face', m[0] + 1, m[1] + 1], ['do', 1500, 'mow'], ['fx', 'mown', b.id, job.hh], go(...door), face, ['do', 50, 'fork'], ['fx', 'shareGive', b.id, job.hh]]; }
        if (lvOfWork(b.kind) >= 2) return [go(...yardSpot(v, PILE.wood)), ['do', 4, 'lift'], ['fx', 'shareTake', b.id, job.hh], go(...door), face, ['do', 30, W0.anim], ['fx', 'shareGive', b.id, job.hh]];
        return [go(...yardSpot(v, PILE.food)), ['do', 4, 'lift'], ['fx', 'shareTake', b.id, job.hh], go(...door), face, ['do', 50, W0.anim], ['fx', 'shareGive', b.id, job.hh]];
      }
      case 'kingift': {
        const u = village(job.to); if (!u || !isWork(b) || b.prog >= 1 || b.gave) return null; const to = pileAt(b);
        return [go(...yardSpot(v, PILE[job.res] || PILE.food)), ['do', 4, 'lift'], ['fx', 'kinTake', b.id, job.res], go(to[0], to[1] + 0.3), ['do', 3, 'lift'], ['fx', 'kinGive', b.id], go(v.sx, v.sz)];
      }
      case 'keep': {
        if (!isWork(b) || b.prog < 1) return null;
        if (job.tend) return [go(...door), face, ['do', 1500, 'tend'], ['fx', 'kept', b.id]];
        return [go(...yardSpot(v, PILE.food)), ['do', 4, 'lift'], ['fx', 'keepTake', b.id], go(...door), face, ['do', 40, W0.anim], ['fx', 'keepGive', b.id]];
      }
      case 'mow': { if (!isWork(b) || b.prog < 1) return null; const m = meadow(v, p); return [go(m[0], m[1]), ['face', m[0] + 1, m[1] + 1], ['do', 2400, 'mow'], ['fx', 'mownKeep'], go(...door), face, ['do', 50, 'fork'], ['fx', 'hayIn', b.id]]; }
    }
    return null;
  };
  const learn = (p, h) => { p.work.keep = (p.work.keep || 0) + h; };
  FX.shareTake = (p, id, hh) => {
    const b = building(id), v = village(p.village); if (!b || !isWork(b) || b.common.shares[hh]) return false;
    const W0 = W(b), held = shareHeld(v, b); if (held) { note(p, `Not carrying a share of ${W0.any ? fk(b) : W0.sw} to the ${W0.word} yet: ${held}.`); return false; }
    v.stock[fk(b)] -= W0.share; p.carry = [fk(b), W0.share]; C.treeRev++;
  };
  FX.mown = (p, id, hh) => { const b = building(id); if (!b || !isWork(b) || b.common.shares[hh]) return false; p.carry = ['hay', WORKS.fold.share]; C.learn(p, 'herd', 'herd', 0.4); };
  FX.shareGive = (p, id, hh) => {
    const b = building(id), v = village(p.village); if (!p.carry) return false; const [res, n] = p.carry;
    if (!b || !isWork(b) || b.prog >= 1 || b.gave || b.common.shares[hh] || res !== fk(b)) { if (res !== 'hay') v.stock[res] = (v.stock[res] || 0) + n; p.carry = null; return false; }
    const W0 = W(b), cm = b.common, folk = houseOf(v, hh), mine = folk.includes(p), [them, whose0] = hhName(v, cm, hh), whose = mine && /household's$/.test(whose0) ? `${p.sex === 'f' ? 'her' : 'his'} own household's` : whose0;
    p.carry = null; cm.shares[hh] = [p.id, Math.round(S.t * 100) / 100, n, mine ? 0 : hh]; if (lvOfWork(b.kind) < 2) cm.res += n; b.got.share = cm.hh.filter((x) => cm.shares[x]).length; b.last = S.t; C.treeRev++;
    const given = b.got.share, all = cm.hh.length, he = p.sex === 'f' ? 'she' : 'he', late = !mine && folk.some(able), why = mine ? '' : late ? ` for them: it had not come in ${num(SHARE_WAIT)} days, and the ${W0.word} waited on it` : ` for them: none of ${them} could carry it, and ${folk.some((q) => C.kin(p, q)) ? `${he} is their kin` : folk.some((q) => (p.rel[q.id]?.a ?? 0) > C.FR) ? `${he} is their friend` : `they have no grown kin or friend in ${v.name}, so a neighbour did`}`;
    const sw = W0.any ? res : W0.sw;
    note(p, `Carried ${mine ? 'our' : whose} share of ${sw} to the ${W0.word}.`);
    emit('share', `${nm(p)} carried ${whose} share of ${sw} to the ${W0.word} at ${v.name}${why}: ${num(n)} ${res === 'hay' ? 'bundles of hay' : res === 'wood' ? 'logs' : 'measures'}. ${given === all ? `Every household has given, ${num(all)} of ${num(all)}.` : `${cap1(num(given))} of ${num(all)} households ${given === 1 ? 'has' : 'have'} given.`}`, { who: [p.id], v: v.id, x: b.x + b.w / 2, z: b.z + b.d / 2, because: [cm.deb], w: 1, d: { b: b.id, hh, n, mine: mine ? 1 : 0, given, all } });
    C.learn(p, null, 'haul', 0.1); C.postJobs(v);
  };
  FX.kinTake = (p, id, res) => {
    const b = building(id), v = village(p.village), u = b && village(b.v); if (!b || !u || !isWork(b) || b.prog >= 1 || b.gave) return false;
    const sp = spare(v, res), w0 = b.common.wait[res];
    if (sp < 1 || w0 == null) { note(p, sp < 1 ? `${v.name} has no ${res} to spare for ${u.name}'s ${W(b).word}: our own needs come first.` : `${u.name}'s ${W(b).word} no longer waits on ${res}.`); return false; }
    const want = (needBy(b, stepsOf(b).length - 1)[res] || 0) - (b.got[res] || 0), k = Math.max(1, Math.min(CAP[res] || 1, sp, want));
    v.stock[res] -= k; p.carry = [res, k]; C.treeRev++;
    const kin = kinOf(v, u), waited = Math.floor((S.t - w0) / DAY), gk = `${v.id}:${res}:${Math.round(w0 * 100)}`, ge = b.common.giftEv || (b.common.giftEv = {});
    // (one gift, however many carry it: the line is written as the first load sets out; the others carry the same gift)
    if (ge[gk]) { note(p, `Carrying ${res} from ${v.name} to the ${W(b).word} at ${u.name}: ${kinWords(kin, v, u)}.`); return; }
    ge[gk] = emit('kingift', `${nm(p)} set out from ${v.name} with ${res} for the ${W(b).word} at ${u.name}: ${kinWords(kin, v, u)}, and the ${W(b).word} had waited on ${res} for ${num(waited)} days.`, { who: [p.id], v: u.id, x: v.sx, z: v.sz, because: [b.common.deb], w: 1, d: { b: b.id, from: v.id, res, n: k, kin, waited, spare: sp, wood: res === 'wood' ? [Math.floor(v.stock.wood + k), C.woodFor(), C.fireKeep(v)] : null } });
  };
  FX.kinGive = (p, id) => {
    const b = building(id), u = b && village(b.v); if (!p.carry) return false; const [res, n] = p.carry; p.carry = null;
    if (!b || !isWork(b) || b.prog >= 1 || b.gave) { const v = village(p.village); if (v) v.stock[res] = (v.stock[res] || 0) + n; return false; }
    b.got[res] = (b.got[res] || 0) + n; b.last = S.t; C.treeRev++;
    const g = b.common.gifts.find((x) => x[0] === p.village && x[1] === res); if (g) { g[2] += n; if (!g[5]) g[5] = []; if (g[3] !== p.id && !g[5].includes(p.id)) g[5].push(p.id); } else b.common.gifts.push([p.village, res, n, p.id, Math.round(S.t * 100) / 100]);
    note(p, `Carried ${res} from ${village(p.village)?.name ?? 'home'} to the ${W(b).word} at ${u.name}. Nothing is owed for it.`);
    C.learn(p, null, 'haul', 0.1); if (u) C.postJobs(u);
  };
  // (build 65.1) the gift taken up and carried, and set down in the other settlement's yard
  FX.specTake = (p, uid, res) => {
    const v = village(p.village), u = village(uid), g = v && specGift(v); if (!g || !u || g.u !== u || g.res !== res) { if (v && u) note(p, `${v.name} has no ${res} to spare for ${u.name} now: our own needs come first.`); return false; }
    v.stock[res] -= g.n; p.carry = [res, g.n]; v.specAt = S.t; C.treeRev++;
    emit('specgift', `${nm(p)} set out from ${v.name} with ${num(g.n)} ${g.words === 'logs' ? 'logs' : g.words === 'wool' ? 'fleeces of wool' : g.words === 'grain' ? 'measures of grain' : g.words} for ${u.name}: ${v.name} was founded from ${u.name} ${v.spec.to}, and had ${res} to spare.`, { who: [p.id], v: u.id, x: v.sx, z: v.sz, because: [v.firsts.fire], w: 1, d: { from: v.id, res, n: g.n, spare: specSpare(v, res) + g.n, k: v.spec.k } });
  };
  FX.specGive = (p, uid) => {
    const u = village(uid); if (!p.carry) return false; const [res, n] = p.carry; p.carry = null;
    if (!u) { const v = village(p.village); if (v) v.stock[res] = (v.stock[res] || 0) + n; return false; }
    u.stock[res] = (u.stock[res] || 0) + n; C.treeRev++; note(p, `Carried ${res} from ${village(p.village)?.name ?? 'home'} to ${u.name}. Nothing is owed for it.`); C.learn(p, null, 'haul', 0.1);
  };
  FX.keepTake = (p, id) => { const b = building(id), v = village(p.village); if (!b || b.prog < 1) return false; const f = fk(b), k = Math.min(CAP.grain, Math.floor(v.stock[f] || 0)); if (k < 1 || days(v) <= 75) return false; v.stock[f] -= k; p.carry = [f, k]; };
  FX.keepGive = (p, id) => { const b = building(id), v = village(p.village); if (!p.carry) return false; const [res, n] = p.carry; p.carry = null; if (!b || b.prog < 1) { v.stock[res] = (v.stock[res] || 0) + n; return false; } b.common.res += n; learn(p, 0.2); C.treeRev++; };
  FX.mownKeep = (p) => { p.carry = ['hay', 20]; C.learn(p, 'herd', 'herd', 0.6); };
  FX.hayIn = (p, id) => { const b = building(id); if (!p.carry) return false; const n = p.carry[1]; p.carry = null; if (!b || b.prog < 1) return false; b.common.res += n; learn(p, 0.1); };
  // the Steward's tally, said as it is now: what is kept, and how long it would last
  FX.kept = (p, id) => {
    const b = building(id), v = village(p.village); if (!b || b.prog < 1) return false; const W0 = W(b), cm = b.common;
    v.kept = day(); learn(p, 0.42);
    note(p, tally(v, b));
    void W0; void cm;
  };
  function tally(v, b) {
    const W0 = W(b), res = Math.floor(b.common.res);
    if (b.kind === 'fold') { const n = sheepOf(v); return `The barn holds ${num(res)} bundles of hay: enough for about ${num(Math.floor(res / Math.max(1, n)))} days for ${n === 1 ? 'one sheep' : `${num(n)} sheep`}.`; }
    const e = C.eaters(v), babes = C.members(v).length > e ? ', not counting the babes in arms' : '';
    return `The ${W0.word} holds ${num(res)} measures of ${fk(b)}: about ${num(Math.floor(res / (e * 3.05)))} days for ${num(e)}${babes}.`;
  }
  C.workTally = tally;

  // --- the work done: the dedication at dusk, and the standing --------------------------------------------------------
  C.workDone = (b, v, top) => {
    if (!isWork(b) || !b.common) return;
    const c = C.sun(), today = Math.floor(S.t / DAY) * DAY, dusk = today + c.down - 0.25;
    b.common.dedAt = Math.round((S.t < dusk - 1 ? dusk : dusk + DAY) * 100) / 100; b.common.top = top ? top.id : b.owner;
    if (v.wk === b.id) v.wk = 0;
  };
  C.worksHour = () => {
    for (const v of S.villages) {
      if (!v.pop) continue;
      for (const b of S.buildings) {
        if (b.v !== v.id || !isWork(b) || b.prog < 1 || !b.common || b.common.ded || !b.common.dedAt) continue;
        const cm = b.common, W0 = W(b);
        if (!v.gather && S.t >= cm.dedAt - 1.5) {
          const at = Math.max(cm.dedAt, Math.ceil(S.t * 4) / 4);
          v.gather = { kind: 'raising', at, until: at + 3, work: b.id, say: `Dedicating the ${W0.word}.` };
          v.gather.guests = S.villages.filter((u) => u.id !== v.id && u.pop > 3 && ((u.rel[v.id] ?? 0) > 0.3 || cm.gifts.some((g) => g[0] === u.id))).map((u) => u.id);
        }
        const g = v.gather; if (!g || g.kind !== 'raising' || g.work !== b.id) continue;
        if (S.t >= g.at - 0.5 && !cm.rite) {
          const who = [C.living(cm.by), C.living(cm.top), ...C.adults(v)].find((q) => q && !q.gone && q.village === v.id && !q.asleep && !q.sick && !(q.task && HEAR.has(q.task.k) && q.task.k !== 'listen'));
          if (who && lvOfWork(b.kind) === 2) {
            // (build 69) the rite of a second work: a brand taken from the settlement's fire and carried to the long hearth
            cm.rite = who.id; C.planWhy([['dedicate the work', 0, C.past(`the ${W0.word} is done, and ${v.name} is gathering at dusk`)]]);
            plan(who, 'feast', [['go', ...C.seat(who, v, 1.3)], ['face', v.x + 0.5, v.z + 0.5], ['do', 20, 'tend'], ['fx', 'brandTake', b.id], ['go', b.x + b.w / 2, b.z + b.d + 0.6], ['face', b.x + b.w / 2, b.z + b.d / 2], ['do', 40, 'tend'], ['fx', 'dedicate', b.id], ['do', 30, 'cheer']], b.kind === 'mootring' ? 'The moot ring is done. Going to carry the first fire in among the stones.' : `The ${W0.word} is done. Going to carry the first fire to its long hearth.`);
          } else
          if (who) { cm.rite = who.id; C.planWhy([['dedicate the work', 0, C.past(`the ${W0.word} is done, and ${v.name} is gathering at dusk`)]]); plan(who, 'feast', [['go', b.x + b.w / 2, b.z + b.d + 0.6], ['face', b.x + b.w / 2, b.z + b.d / 2], ['do', 40, W0.anim === 'fork' ? 'tend' : W0.anim], ['fx', 'dedicate', b.id], ['do', 30, 'cheer']], `The ${W0.word} is done. Going to dedicate it.`); }
        }
        if (S.t >= g.until - 0.01 && !cm.ded) dedicate(v, b, null);
      }
    }
  };
  FX.dedicate = (p, id) => { const b = building(id), v = village(p.village); if (p.carry && p.carry[0] === 'brand') p.carry = null; if (!b || !v || b.common.ded) return; dedicate(v, b, p); };
  // (build 69) a brand lifted out of the settlement's fire, if it burns: carried in the hand to the long hearth
  FX.brandTake = (p, id) => {
    const b = building(id), v = village(p.village); if (!b || !v || !b.common || b.common.ded) return false;
    if (v.fuel > 0 && !p.carry) { p.carry = ['brand', 1]; b.common.brand = p.id; note(p, b.kind === 'mootring' ? 'Took a brand from the fire for the first moot fire in the ring.' : `Took a brand from the fire for the long hearth of the ${W(b).word}.`); }
    else note(p, b.kind === 'mootring' ? (v.fuel > 0 ? 'My hands are full. The moot fire will be lit there.' : 'The fire is out. The moot fire will be lit there.') : v.fuel > 0 ? 'My hands are full. The long hearth will be lit there.' : 'The fire is out. The long hearth will be lit there.');
  };
  // (a brand not carried to a hearth burns out in the hand: it is no good put by)
  C.brandOut = (p) => { if (p.carry && p.carry[0] === 'brand') { p.carry = null; for (const b of S.buildings) if (b.common && b.common.brand === p.id && !b.common.ded) b.common.brand = 0; return true; } return false; };
  function dedicate(v, b, p) {
    const cm = b.common, W0 = W(b), top = C.anyone(cm.top) || C.anyone(b.owner), was = lvOf(v), LEVEL = lvOfWork(b.kind);
    cm.ded = Math.round(S.t * 100) / 100; cm.name = top ? `${top.name}'s ${W0.Word}` : `the ${W0.Word}`;
    // (build 71: a work raised again gives back the rung its loss took)
    const again = !!cm.re && !!v.lost && v.lost.k === b.kind;
    v.lv = again ? Math.min(LEVELS.length - 1, was + 1) : Math.max(was, LEVEL); if (LEVEL >= 3) v.lvW3 = b.id; else if (LEVEL >= 2) v.lvW2 = b.id; else v.lvW = b.id;
    if (again) v.lost = undefined;
    if (LEVEL >= 3) cm.bar = 1;                                             // (build 71: the gate of a ring is barred as it is dedicated)
    const guests = (v.gather && v.gather.work === b.id ? v.gather.guests || [] : []).map(village).filter(Boolean), L1 = LEVELS[LEVEL];
    const builders = Object.keys(b.by).length, brand = !!p && cm.brand === p.id; if (!brand && cm.brand) cm.brand = 0;
    const L2 = LEVELS[lvOf(v)];
    const text = again ? `${v.name} raised its ${W0.word} again and is a ${L2.word} once more, with room for ${L2.room}.${p ? ` ${W0.rite(nm(p), brand)}.` : ''}${guests.length ? ` Guests came from ${list(guests.map((u) => u.name))}.` : ''}` : `${v.name} raised its ${W0.word} and is a ${L1.word} now. Room for ${L1.room}: ${W0.roomLine}.${p ? ` ${W0.rite(nm(p), brand)}.` : ''}${guests.length ? ` Guests came from ${list(guests.map((u) => u.name))}.` : ''}`;
    cm.st = emit('standing', text, { who: [...(p ? [p.id] : []), ...(top && (!p || top.id !== p.id) ? [top.id] : [])], v: v.id, x: b.x + b.w / 2, z: b.z + b.d / 2, because: [cm.deb], w: 4, d: { b: b.id, work: b.kind, lv: again ? lvOf(v) : LEVEL, was, room: again ? L2.room : L1.room, ...(again ? { again: 1 } : {}), name: cm.name, rite: p ? p.id : 0, guests: guests.map((u) => u.id), gifts: cm.gifts.length, ...(LEVEL >= 2 ? { brand: brand ? 1 : 0 } : {}) },
      tale: { kind: 'raising', tone: 'glory', hero: top ? top.id : p ? p.id : 0, n: builders, x: v.name, y: W0.Word } });
    for (const q of C.members(v)) { C.think(q, 'raised', 0.08, 6 * DAY, cm.st); q.gripe.room = 0; }
  }

  // --- the reserve: kept apart, spoiling slowly; opened when the store is empty; hay fed out in the winter ----------------
  function reserveDaily(v, b, c) {
    const cm = b.common, W0 = W(b); if (!cm || !cm.ded) return;
    const cold = S.weather.base < 4 ? 0.3 : 1;
    if (b.kind === 'granary' || (b.kind === 'cellar' && fk(b) === 'grain')) cm.res -= cm.res * 0.0006 / 8;
    else if (b.kind === 'cellar') cm.res -= cm.res * 0.04 * 0.3 / 8;      // (build 73: fish or meat in a cellar keeps as in the cold, the year round)
    else if (b.kind === 'smokehouse') cm.res -= cm.res * 0.04 * cold / 8;
    else cm.res -= cm.res * 0.001;
    if (cm.res < 0.01) cm.res = 0;
    if (b.kind === 'fold') {
      if (!WINTER(c.doy) || cm.res < 1) return; const n = sheepOf(v); if (!n) return;
      const yr = c.doy >= 273 ? c.year : c.year - 1;
      if (cm.fed !== yr) { cm.fed = yr; const wk = Math.floor(((c.doy - 273 + 365) % 365) / 7) + 1; cm.open = S.t;
        emit('opened', `${v.name} began to feed the flock from the hay barn in the ${ordinal(wk)} week of winter: ${num(n)} sheep, and hay for about ${num(Math.floor(cm.res / n))} days.`, { v: v.id, x: b.x + b.w / 2, z: b.z + b.d / 2, because: [cm.st], w: 2, d: { b: b.id, week: wk, sheep: n, res: Math.floor(cm.res) } }); }
      cm.res = Math.max(0, cm.res - n);
      return;
    }
    // (build 73: a settlement of the second land opens its reserve when the store holds less than a day's food for those who
    // eat from it, and says so; before, crumbs of a measure or two kept the door shut on a starving settlement)
    const low = S.gen >= 2 ? C.eaters(v) * 3.05 : 1, has = C.foodOf(v);
    if (has >= low || cm.res < 1) return;
    const move = Math.min(cm.res, C.eaters(v) * 3.05 * 7), wk = c.dos <= 0 ? 1 : Math.floor((c.dos - 1) / 7) + 1, before = Math.floor(cm.res);
    if (!cm.open || S.t - cm.open > 60 * DAY) emit('opened', `${v.name} opened the ${W0.word}: the store ${has < 1 ? 'was empty' : 'held less than a day\'s food'} in the ${ordinal(wk)} week of ${['spring', 'summer', 'autumn', 'winter'][c.season]}.`, { v: v.id, x: b.x + b.w / 2, z: b.z + b.d / 2, because: [cm.st, v.cond.famine], w: 3, d: { b: b.id, week: wk, season: c.season, res: before, move: Math.floor(move), ...(has >= 1 ? { low: 1 } : {}) } });
    cm.open = S.t; v.stock[fk(b)] = (v.stock[fk(b)] || 0) + move; cm.res -= move;
  }

  // --- for the page: a settlement's work, read ---------------------------------------------------------------------------
  C.worksRead = (v) => {
    const b = workOf(v), r = raisedOf(v), r2 = raised2Of(v), out = { raising: null, raised: null };
    const gaveOf = (g) => {
      const cm = g.common, rows = [];
      for (const hh of cm.hh || []) { const s = cm.shares[hh], folk = houseOf(v, hh); rows.push({ hh, name: hhName(v, cm, hh)[0], fam: famOf(folk, hh) || (s ? C.anyone(s[0])?.family : ''), given: !!s, by: s ? s[0] : 0, n: s ? s[2] : 0, mine: s ? !s[3] : 1 }); }
      return { shares: rows, gifts: cm.gifts.map((x) => ({ from: x[0], name: village(x[0])?.name ?? 'a settlement', res: x[1], n: x[2], by: x[3], t: x[4], also: x[5] || [] })) };
    };
    if (b) { const steps = stepsOf(b), W0 = W(b); out.raising = { id: b.id, k: b.kind, word: W0.word, a: W0.a, lv: lvOfWork(b.kind), step: b.step, n: steps.length, steps: steps.map((s, i) => [s[0], i < b.step]), wait: Object.keys(b.common.wait).map((res) => [res, Math.floor((S.t - b.common.wait[res]) / DAY)]), held: b.step === steps.length - 1 ? shareHeld(v, b) : null, deb: b.common.deb, by: b.common.by, ...gaveOf(b) }; }
    if (r) { const W0 = W(r); out.raised = { id: r.id, k: r.kind, word: W0.word, name: r.common.name, roomLine: W0.roomLine, res: Math.floor(r.common.res), tally: tally(v, r), deb: r.common.deb, st: r.common.st, ...gaveOf(r) }; }
    // (build 69) the second work raised: its name, its room line, who gave, its debate; and who was on the ropes
    if (r2) { const W0 = W(r2), tm = r2.common.team || {}; out.raised2 = { id: r2.id, k: r2.kind, word: W0.word, name: r2.common.name, roomLine: W0.roomLine, deb: r2.common.deb, st: r2.common.st, team: Object.keys(tm).map((i) => ({ step: stepsOf(r2)[+i][0], who: Object.keys(tm[i]).map(Number) })), ...gaveOf(r2) }; }
    return out;
  };
  // (build 69) a team step (work.js FX.build): each hand's hours on the ropes are kept by step; as the step is done, one
  // line names those who were on them
  const TEAMSAY = {
    palisade: { haul: 'dragged the great stakes to the trench on ropes' },
    hall: { haul: 'dragged the three pairs of crucks to the ground on ropes', heave: 'heaved the crucks upright on ropes' },
    loft: { haul: 'dragged the great posts to the ground on ropes', heave: 'heaved the posts upright on ropes' },
    barn: { haul: 'dragged the tie beams to the ground on ropes', heave: 'heaved the tie beams up onto the walls on ropes' },
    mootring: { haul: 'dragged great stones to the ring on rollers and ropes', heave: 'heaved the twelve great stones upright on ropes' },
  };
  C.teamStep = (b, v, p, i, hours, done) => {
    const cm = b.common, tm = cm.team[i] || (cm.team[i] = {});
    if (!done) { tm[p.id] = Math.round(((tm[p.id] || 0) + hours) * 1000) / 1000; return; }
    const anim = stepsOf(b)[i][3], say = TEAMSAY[b.kind] && TEAMSAY[b.kind][anim]; if (!say) return;
    const ids = Object.keys(tm).map(Number).sort((x, y) => tm[y] - tm[x] || x - y), shown = ids.slice(0, ids.length > 6 ? 5 : 6), rest = ids.length - shown.length;
    const names = shown.map((id) => (id === shown[0] ? nm(C.anyone(id)) : C.anyone(id)?.name ?? 'someone'));
    emit('heave', `${list(rest ? [...names, `${num(rest)} others`] : names)} ${say} for the ${W(b).word} at ${v.name}.`, { who: shown.slice(0, 4), v: v.id, x: b.x + b.w / 2, z: b.z + b.d / 2, because: [cm.deb], w: anim === 'heave' ? 2 : 1, d: { b: b.id, step: i, anim, team: ids } });
  };
  C.greatRoof = (v) => { const r2 = raised2Of(v), r1 = raisedOf(v), b = (r2 && !WORKS[r2.kind].stone ? r2 : null) || (r1 && !WORKS[r1.kind].stone ? r1 : null); return b && b.common && b.common.ded && !b.gave ? b : null; };      // (build 73: a stone work has no roof for the lightning to fire)      // (build 72: the tallest roof a settlement has)
  C.workOf = workOf; C.raisedOf = raisedOf; C.raised2Of = raised2Of; C.ringOf = (v) => { const b = v.lvW3 ? building(v.lvW3) : null; return b && isWork(b) && b.prog >= 1 && b.common && b.common.ded ? b : null; };
  // (build 71) the last time wolves came at the settlement (its line), if it is still on record
  C.wolfAt = (v) => { for (let i = S.events.length - 1; i >= 0; i--) { const e = S.events[i]; if (S.t - e.t > 2 * YEAR) break; if ((e.type === 'attack' || e.type === 'wolves') && e.v === v.id) return e; } return null; };
  C.voiceText = (c, V, w, o) => voiceWords(c, V, w, o, nameOf);
}
