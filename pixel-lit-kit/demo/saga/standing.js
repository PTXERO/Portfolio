// Emberwick (build 64): settlements and their standings, read only. A settlement (any place people live together: the
// word for all of them) has a standing, a rung of the ladder Camp, Hamlet, Village, Town, each with its own room: the
// size past which it is too many for what it has raised. In this build nothing is raised and nothing reads a standing or
// a room: they are shown, never used, and the world lives exactly as it did.
//
//   v.lv       the standing (0 Camp, 1 Hamlet, 2 Village, 3 Town). Kept only where it is not a Camp, so a world in which
//              nothing was taken up saves as it always did.
//   room(v)    16, 30, 48 or 72.
//   foundRoom(v)  16 or 30: the room founding pressure reads (build 69.1), never more than a Hamlet's.
//   S.lvAt     when standings were first kept in this world (ms). Absent: not yet. A world is taken up once (takeUp):
//              the page or the server does it as a world from before standings is opened, as a grown world opens, or
//              as a new world is begun; a world lived on its own (a test, a bench) is never taken up, and is all Camps.
//   v.lvBy     what the take-up found there: { t (hour), n (people), st (the hour its first storehouse was finished, or
//              null) }. The rule: a storehouse and 16 people or more is a Hamlet; anything else a Camp. Nothing is a
//              Village or a Town until it raises one, and no world of this build can have raised one.
//
// lean(v) is a settlement's way of life, read from what its grown people do and the land it stands on (plan 3.6):
// of the hours they have lately spent farming, fishing, herding or hunting (p.work, which fades by 1.5% a day, so about
// the last two months), the share in each. Hunting counts to the hours but to no way of life. A settlement leans to
// fields, water or flock when that kind is 4 in 10 of the hours or more and its land allows it (a field of its own; water
// within 60 m of its fire; a flock of 20 sheep of its own). Otherwise it has no one way yet. Its line is said with its
// evidence and nothing else. Cooking is not counted: the record does not tell the pot from the oven.
// (owner, answer 6) A culture comes from work and land "and more": the founders' origin, their tales, tastes and
// beliefs. Those are not read yet. heritage(v) is the hook for them: whatever it returns is kept beside the lean (as
// lean.heritage) and may later settle a settlement with no one way; it must never overrule the hours on record.
import { calendarOf, ADULT, YEAR } from './clock.js?b=73';
import { SHALLOW, ROCK } from './world.js?b=73';

export const LEVELS = [
  { key: 'camp', word: 'Camp', room: 16 },
  { key: 'hamlet', word: 'Hamlet', room: 30 },
  { key: 'village', word: 'Village', room: 48 },
  { key: 'town', word: 'Town', room: 72 },
];
export const lvOf = (v) => Math.max(0, Math.min(LEVELS.length - 1, v && v.lv ? v.lv : 0));
export const room = (v) => LEVELS[lvOf(v)].room;
// (build 69.1) The room a settlement counts when it weighs sending founders: its own room, but never more than a
// Hamlet's 30. A higher standing adds room (births slow later, the card says more) and must never delay a founding
// party: a Village or a Town presses to send founders from 22 and whatever else from 30, exactly as a Hamlet does
// (town.js pressing(), far.js reasons()). Nothing else reads this.
export const FOUND_ROOM = LEVELS[1].room;
export const foundRoom = (v) => Math.min(room(v), FOUND_ROOM);
export const TAKE = { pop: 16 };                                     // a storehouse and this many people: a Hamlet
export const LEAN = { share: 0.4, water: 60, flock: 20, least: 1, rocky: 20, reach: 22, stoneH: 4 };  // the share, the reach of water (m), the flock, the least hours to say anything; (build 73) rocky ground, its reach, the hours at the stone
export const KINDS = {
  fields: { work: 'farm', verb: 'farms', doing: 'farming', folk: 'farmers' },
  water: { work: 'fish', verb: 'fishes', doing: 'fishing', folk: 'fishers' },
  flock: { work: 'herd', verb: 'herds', doing: 'herding', folk: 'herders' },
  // (build 73, the second land) the stone way: read from the ground a settlement stands on and its hours at the stone
  stone: { work: 'mine', verb: 'builds in stone', doing: 'breaking stone', folk: 'masons' },
};
export const HUNT = { work: 'hunt', doing: 'hunting' };
const ORDER = ['fields', 'water', 'flock', 'hunt'];
const ALL = 'farming, fishing, herding or hunting';

// The hours a settlement's grown people have lately spent at each, from p.work: { fields, water, flock, hunt, total }
export function hoursOf(people, vid) {
  const h = { fields: 0, water: 0, flock: 0, hunt: 0, total: 0 };
  for (const p of people) {
    if (p.gone || p.village !== vid || p.age < ADULT || !p.work) continue;
    const w = p.work; h.fields += w.farm || 0; h.water += w.fish || 0; h.flock += w.herd || 0; h.hunt += w.hunt || 0;
  }
  h.total = h.fields + h.water + h.flock + h.hunt;
  return h;
}
// tenths, each rounded (the line says "n of every 10")
export const tenths = (h) => Object.fromEntries(ORDER.map((k) => [k, h.total > 0 ? Math.round((h[k] / h.total) * 10) : 0]));

export function installStanding(C) {
  const S = C.S, L = S.land, N = S.N;
  const { X0: BX0, Z0: BZ0, W: BW, H: BH, X1: BX1, Z1: BZ1 } = C.T, IX = (x, z) => (z - BZ0) * BW + x - BX0;      // (build 67: the land's box, world.js boxOf)
  const year = (t) => calendarOf(t).year;
  // (the land a way of life needs, as it stands now)
  const wet = new Map();
  // the nearest water to its fire, in whole metres, if any lies within LEAN.water (null: none does)
  function waterNear(v) {
    const key = `${v.id}:${v.x},${v.z}`; if (wet.has(key)) return wet.get(key);
    const cx = v.x + 0.5, cz = v.z + 0.5, R = LEAN.water; let best = Infinity;
    for (let z = Math.max(BZ0, Math.floor(cz - R)); z <= Math.min(BZ1 - 1, Math.ceil(cz + R)); z++)
      for (let x = Math.max(BX0, Math.floor(cx - R)); x <= Math.min(BX1 - 1, Math.ceil(cx + R)); x++)
        if (L.kind[IX(x, z)] <= SHALLOW) { const d = (x + 0.5 - cx) ** 2 + (z + 0.5 - cz) ** 2; if (d < best) best = d; }
    const m = best <= R * R ? Math.round(Math.sqrt(best)) : null;
    wet.set(key, m); return m;
  }
  const sheepOf = (v) => S.animals.reduce((n, a) => n + (a.type === 'sheep' && a.v === v.id && !a.gone ? 1 : 0), 0);
  const fieldsOf = (v) => S.buildings.reduce((n, b) => n + (b.kind === 'field' && b.v === v.id ? 1 : 0), 0);
  // (build 73, the second land) rocky ground: the tiles of bare rock about its fire, every second tile within LEAN.reach
  // counted (rim.js reads new ground the same way); worked out once for where a fire stands
  const rocks = new Map();
  function rockyOf(v) {
    if ((S.gen || 1) < 2) return 0; const key = `${v.id}:${v.x},${v.z}:${BW}x${BH}`; if (rocks.has(key)) return rocks.get(key);
    let n = 0; const R = LEAN.reach, cx = Math.floor(v.x), cz = Math.floor(v.z);
    for (let z = cz - R; z <= cz + R; z += 2) for (let x = cx - R; x <= cx + R; x += 2) if (x >= BX0 && z >= BZ0 && x < BX1 && z < BZ1 && L.kind[IX(x, z)] === ROCK) n++;
    rocks.set(key, n); return n;
  }
  const mineHours = (v) => { let h = 0; for (const p of S.people) if (!p.gone && p.village === v.id && p.age >= ADULT && p.work) h += p.work.mine || 0; return h; };
  const landOf = (v) => ({ water: waterNear(v), sheep: sheepOf(v), fields: fieldsOf(v), ...((S.gen || 1) >= 2 ? { rocky: rockyOf(v) } : null) });
  // the land that bears a way of life out, said beside it
  const landSaid = (k, land) => (k === 'fields' ? `It has ${land.fields === 1 ? 'one field' : `${land.fields} fields`}.` : k === 'water' ? `Water lies ${land.water} m from its fire.` : `It keeps ${land.sheep} sheep.`);
  // why the land does not allow a way of life (null: it does)
  const barred = (k, land) => (k === 'fields' ? (land.fields ? null : 'it has no field of its own')
    : k === 'water' ? (land.water != null ? null : `no water lies within ${LEAN.water} m of its fire`)
    : land.sheep >= LEAN.flock ? null : land.sheep ? `it keeps only ${land.sheep} sheep` : 'it keeps no sheep');
  // (the hook for the rest of a culture: origin, tales, tastes, beliefs. Nothing is read from them yet)
  const heritage = (v) => null;      // eslint-disable-line no-unused-vars

  function lean(v) {
    const h = hoursOf(S.people, v.id), n = tenths(h), land = landOf(v), V = v.name;
    const out = { kind: null, n, hours: h, land, line: '', landLine: '', heritage: heritage(v) };
    // (build 73, the second land) a settlement on rocky ground builds in stone, whatever feeds it, from the day its grown
    // people had four hours and more of stone-breaking between them (v.sw: kept by works.js, daily); said with the ground and
    // the year
    if ((land.rocky || 0) >= LEAN.rocky && v.sw != null) {
      out.kind = 'stone'; out.stoneY = Math.floor(v.sw / YEAR) + 1;
      out.line = `${V} builds in stone: bare rock crops out all about its fire, and its people have broken it for their building since Year ${out.stoneY}.`;
      out.landLine = `Rock shows at ${land.rocky} of the places looked at within ${LEAN.reach} m of its fire.`;
      // (what feeds it, kept beside: out.food, for the ones who ask which of its people are the few of another way)
      if (h.total >= LEAN.least) { const top = ['fields', 'water', 'flock'].reduce((a, k) => (h[k] > h[a] ? k : a), 'fields'); if (h[top] / h.total >= LEAN.share && !barred(top, land)) out.food = top; }
      return out;
    }
    if (h.total < LEAN.least) { out.line = `Hardly any ${ALL} by ${V}'s grown people is on record yet.`; return out; }
    const top = ['fields', 'water', 'flock'].reduce((a, k) => (h[k] > h[a] ? k : a), 'fields'), share = h[top] / h.total, no = share >= LEAN.share ? barred(top, land) : null;
    const lead = `of every 10 hours its grown people have lately spent ${ALL}`;
    if (share >= LEAN.share && !no) { out.kind = top; out.line = `${V} ${KINDS[top].verb}: ${lead}, ${n[top]} were spent ${KINDS[top].doing}.`; out.landLine = landSaid(top, land); return out; }
    const parts = ORDER.filter((k) => n[k] > 0).sort((a, b) => n[b] - n[a] || ORDER.indexOf(a) - ORDER.indexOf(b)).map((k, i) => `${n[k]}${i ? '' : ' were spent'} ${(KINDS[k] || HUNT).doing}`);
    const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
    out.line = `${V} has no one way of life yet: ${lead}, ${list}${no ? `, but ${no}` : ''}.`;
    return out;
  }

  // What a settlement is: its standing, its room, the line the card shows and the lines its page shows
  function standing(v) {
    const lv = lvOf(v), L0 = LEVELS[lv], pop = C.members(v).length, le = lean(v), by = v.lvBy;
    const head = `A ${L0.word.toLowerCase()}${le.kind ? ` of ${KINDS[le.kind].folk}` : ''}.`;
    let roomLine; const r = C.raisedOf ? C.raisedOf(v) : null;
    // (build 65, the second land: a standing raised by the settlement's own first work, works.js)
    // (build 69: or by its second, the roof a Village sits under)
    const r2 = lv >= 2 && C.raised2Of ? C.raised2Of(v) : null;
    // (build 71) a work lost, and not yet raised again or mended: the room is what is left (moot.js)
    const lo = v.lost && C.WORKS[v.lost.k] ? v.lost : null;
    if (lo) roomLine = `Room for ${L0.room}: its ${C.WORKS[lo.k].word} ${lo.id ? `has stood neglected since Year ${year(lo.t)}` : `${lo.why === 'fire' ? 'burned down' : 'fell in'} in Year ${year(lo.t)}`}, and until it is ${lo.id ? 'mended' : 'raised again'} ${v.name} is a ${L0.word.toLowerCase()}.`;
    else if (lv >= 3 && C.ringOf && C.ringOf(v)) { const r3 = C.ringOf(v); roomLine = `Room for ${L0.room}: ${C.WORKS[r3.kind].roomLine}. ${r3.common.name} was raised in Year ${year(r3.common.ded)}.`; }
    else if (r2) roomLine = `Room for ${L0.room}: ${C.WORKS[r2.kind].roomLine}. ${r2.common.name} was raised in Year ${year(r2.common.ded)}.`;
    else if (lv >= 1 && r && v.lvW === r.id && r.common.ded) roomLine = `Room for ${L0.room}: ${C.WORKS[r.kind].roomLine}. ${r.common.name} was raised in Year ${year(r.common.ded)}.`;
    else if (lv === 1 && by && by.st != null) roomLine = `Room for ${L0.room}: when standings were first kept, in Year ${year(by.t)}, it had ${by.n} people and a storehouse finished in Year ${year(by.st)}, which was counted as its granary.`;
    else if (lv === 0 && by && by.st != null) roomLine = `Room for ${L0.room}: when standings were first kept, in Year ${year(by.t)}, it had a storehouse but only ${by.n} ${by.n === 1 ? 'person' : 'people'}, too few to count it a hamlet.`;
    else if (lv === 0 && by) roomLine = `Room for ${L0.room}: when standings were first kept, in Year ${year(by.t)}, it had no storehouse.`;
    else roomLine = `Room for ${L0.room}: it has raised no common work yet.`;
    return { lv, key: L0.key, word: L0.word, room: L0.room, pop, card: `${L0.word} · ${pop} of ${L0.room}`, head, roomLine, lives: `${pop} ${pop === 1 ? 'lives' : 'live'} here.`, lean: le, works: C.worksRead ? C.worksRead(v) : null, civic: C.mootRead ? C.mootRead(v) : null };
  }

  // Standings taken up, once. fresh: a world just begun (nothing in it can be counted from before standings were kept).
  // -> true if taken up now, false if it was already
  function takeUp(fresh = false) {
    if (S.lvAt != null) return false;
    S.lvAt = S.ms;
    if (fresh) return true;
    for (const v of S.villages) {
      const n = C.members(v).length; if (!n) continue;
      const st = S.buildings.filter((b) => b.v === v.id && b.kind === 'store' && b.prog >= 1).reduce((t, b) => (t == null || b.t < t ? b.t : t), null);
      v.lvBy = { t: S.t, n, st };
      if (st != null && n >= TAKE.pop) v.lv = 1;
    }
    return true;
  }
  // (C.lean is wild.js's lean rations: the lean of a settlement's ways is C.leanOf)
  Object.assign(C, { leanOf: lean, standing, takeUp, room, foundRoom, lvOf, LEVELS, rockyOf, mineHours });
}
