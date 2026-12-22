// Emberwick Saga: the land past the rim (build 60). A world of the second land only. The valley is the first few pieces
// of a land with no edge (land.js), and its people cut its trees faster than they grow back. When the wood within easy
// reach is thin (or the village is crowded, or hungry), a village sends scouts out past the rim: they pack food, walk out
// from piece to piece looking the land over, sleep rough at a fire, and come home to tell what they saw at the fire.
// What they saw is kept (S.far.pc: a record of each far piece, who remembers it, what stood there) and passed on by the
// telling. A wood they found within reach is fetched from with a handcart (a sledge on snow); farther, or when much is
// wanted before winter, a camp is set up there (a lean-to and a fire) and cutters stay out, stacking logs that a hauler
// brings home. A camp's haul beyond what the fire needs is the village's to trade (work.js).
//
//   S.far: { pc: { 'cx,cz': piece }, camps: [camp], lost: [[id, trip]] }
//     piece: { cx, cz, t (first seen), by (who first), who, when (rememberers: land.js farKnownOf), wood (grown trees
//              standing when last seen), oak, water (tiles of water), good (tiles of good soil), rock, cut: [[i, hour]] }
//     camp:  { id, v, k (piece key), x, z, t0, until, by ([ids]), logs, lean (built), fire (the last night lit), why,
//              shut (when it was broken up), ev }
//     (build 62) tent: { id, v, by (whose), k ('scout', 'cart', 'camp'), of (the trip or the camp), x, z, t (pitched), why
//              (the reason, in words), seen (the last hour its owner slept in it or was at it), patch (when it was
//              patched), fell (when, left unattended, it fell in) }: S.far.tents, the tents standing past the rim
//   A scouting trip is kept in S.trips with kind 'far' (town.js keeps the founding trips there): { id, kind, v, by ([ids]),
//     st ('due', 'out', 'home', 'telling', 'told', 'off' as far trips spell them: fdue fout fhome ftell fdone foff), why
//     ([[kind, words]]), side, ex, ez (where they go out over the rim), route ([[x, z]]), walked ([[x, z]]: the map's
//     line), camps ([[x, z, hour]]), seen ([keys]), t, t0, home, said, ev, told, heard, lost ([[id, cause, hour, x, z,
//     witness]]), end }
import { rnd, chance, between, best, dist, clamp, WATER, SHALLOW, ROCK, GRASS } from './world.js?b=72';
import { DAY, YEAR, ADULT } from './clock.js?b=72';
import { num } from './legends.js?b=72';
import { landOf, CH, pieceOf, FAR_KNOW, FORGET, farKey, farKnownOf } from './land.js?b=72';

export const REACH = 48;                       // a woodcutter looks for a tree this far either way of the village (work.js fell)
export const REGROW = [12, 3];                 // years until a felled far tree stands grown again: a pine from seed, an oak from its stool
export const CART = 10;                        // logs a handcart or a sledge carries
// (build 62) Tents, the canvas anyone away from a roof sleeps under: a scout's each night out, a cart's caught out by the
// dark, a cutter's at a logging camp; and in a village (town.js), a household's until its first house is up. Canvas in
// the open does not last: it sags after SAG days, wants patching by PATCH, and is worn through by ROT (a patched one
// holds out to ROT2). A tent past the rim left with nobody to sleep in it falls in after FALL days and is gone LIE days
// after that. (days)
export const TENT = { SAG: 10, PATCH: 20, ROT: 40, ROT2: 60, FALL: 3, LIE: 10 };
// how worn a tent is now: 0 taut, 1 sagging, 2 patched, 3 worn through, 4 fallen in (t: the hour; tent: its record, or
// a village tent's building)
export function tentWear(tent, t) {
  if (tent.fell) return 4;
  const d = (t - tent.t) / DAY;
  if (d >= (tent.patch ? TENT.ROT2 : TENT.ROT)) return 3;
  return tent.patch ? 2 : d >= TENT.SAG ? 1 : 0;
}
export const WEAR_WORDS = ['The canvas is new and taut.', 'The canvas has begun to sag.', 'The canvas has been patched.', 'The canvas is worn through.', 'It has fallen in and is rotting where it stood.'];
const ORDN = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
const LIVE = { fdue: 1, fout: 1, fhome: 1, ftell: 1 };

// What stands on a far piece now, from its first growth (land.js) and what was cut there: [{ i, x, z, kind, age, cut }]
// (age: a felled one's years since, grown again at REGROW). Pure: the page draws the same.
export function farTrees(S, p, rec) {
  const cut = new Map(); if (rec) for (const [i, h] of rec.cut) cut.set(i, h);
  return p.trees.map((t, i) => { const h = cut.get(i); if (h === undefined) return { i, x: t.x, z: t.z, kind: t.kind, age: t.age, cut: 0 }; const y = (S.t - h) / YEAR, back = REGROW[t.kind ? 1 : 0]; return { i, x: t.x, z: t.z, kind: t.kind, age: y >= back ? 10 + (y - back) * 1.6 : y < 0.4 ? 0 : 10 * (y - 0.4) / (back - 0.4), cut: y >= back ? 0 : h }; });
}
export const grownOf = (list) => list.filter((t) => !t.cut && t.age >= 10);

export function installFar(C) {
  const { S, T, FX, emit, nm, village, plan, note } = C, N = S.N, L = S.land;
  // (build 67: the rim is the edge of the land's box, world.js boxOf: the valley's own rim until the land grows)
  const { X0: BX0, Z0: BZ0, X1: BX1, Z1: BZ1 } = T, PX0 = Math.floor(BX0 / CH), PZ0 = Math.floor(BZ0 / CH), PX1 = Math.ceil(BX1 / CH), PZ1 = Math.ceil(BZ1 / CH);
  const on = (S.gen || 1) >= 2;
  C.farHour = () => {}; C.farDaily = () => {}; C.farDecide = () => false; C.farJobs = () => {}; C.farJob = () => null; C.farReach = () => 0;
  if (!on) return;
  if (!S.far) S.far = { pc: {}, camps: [], lost: [] };
  const F = S.far; let land = null;
  if (!F.tents) F.tents = [];                       // (build 62; a world saved before it pitched none)
  const LAND = () => land || (land = landOf(S.seed, N, 2));
  const home = (cx, cz) => cx >= PX0 && cz >= PZ0 && cx < PX1 && cz < PZ1;
  const trips = () => S.trips || (S.trips = []);
  const tripOf = (id) => trips().find((t) => t.id === id) || null;
  const campOf = (id) => F.camps.find((c) => c.id === id) || null;
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
  const alive = (id) => { const q = C.living(id); return !!q && !q.gone && !q.lost; };
  let pw = null; const planW = (p, k, steps, say) => { C.planWhy(pw && pw.map((r) => [r[0], r[1], C.past(r[2])])); pw = null; plan(p, k, steps, say); };

  // --- the record of a far piece -------------------------------------------------------------------------------------
  function put(r, id, h) {
    let slot = r.who.indexOf(id);
    if (slot < 0) { if (r.who.length < FAR_KNOW) slot = r.who.length; else { let old = Infinity; for (let k = 0; k < r.who.length; k++) { const age = alive(r.who[k]) ? r.when[k] : -Infinity; if (age < old) { old = age; slot = k; } } } }
    r.who[slot] = id; r.when[slot] = h;
  }
  // a piece looked over now: what stands there as it is now, and the one who looked at it remembers it
  function see(cx, cz, p) {
    if (home(cx, cz)) return null;
    const k = farKey(cx, cz), pc = LAND().piece(cx, cz); let r = F.pc[k];
    if (!r) { r = F.pc[k] = { cx, cz, t: Math.floor(S.t), by: p.id, who: [], when: [], wood: 0, oak: 0, water: 0, good: 0, rock: 0, cut: [] }; }
    const g = grownOf(farTrees(S, pc, r)); r.wood = g.length; r.oak = g.filter((t) => t.kind).length;
    let w = 0, good = 0, rock = 0; for (let i = 0; i < CH * CH; i++) { const kd = pc.kind[i]; if (kd === WATER || kd === SHALLOW) w++; else if (kd === ROCK) rock++; else if (kd === GRASS && pc.fert[i] >= 150) good++; }
    r.water = w; r.good = good; r.rock = rock; put(r, p.id, Math.floor(S.t));
    return r;
  }
  const knownBy = (r, ids) => ids.some((id) => r.who.includes(id) && S.t - r.when[r.who.indexOf(id)] < FORGET);
  // the far pieces a village knows of now (one of its living people remembers it)
  function known(v) { const ids = C.members(v).map((q) => q.id), out = []; for (const k in F.pc) { const r = F.pc[k]; if (farKnownOf(S, r, alive) && knownBy(r, ids)) out.push(r); } return out; }
  const centre = (r) => [r.cx * CH + CH / 2, r.cz * CH + CH / 2];
  // how far past the rim a piece lies (m), and on which side of the valley
  const past = (x, z) => Math.max(BX0 - x, x - BX1, BZ0 - z, z - BZ1, 0);
  const sideOf = (x, z) => { const d = [BX0 - x, x - BX1, BZ0 - z, z - BZ1], k = d.indexOf(Math.max(...d)); return ['west', 'east', 'north', 'south'][k]; };
  const farWords = (m) => (m < 25 ? 'just past the rim' : m < 60 ? 'a short walk past the rim' : 'a long walk past the rim');
  // (a far wood a village knows: the piece with the most grown trees standing, nearest first among equals)
  const woodScore = (v, r) => r.wood - dist(...centre(r), v.x, v.z) / 12;

  // --- the wood within easy reach: what a woodcutter of the village would find now (counted once per change of trees) --
  let reachMemo = null;
  function reach(v) {
    if (!reachMemo || reachMemo.rev !== C.treeRev || reachMemo.trees !== S.trees || reachMemo.n !== S.trees.length || reachMemo.ms !== S.ms) reachMemo = { rev: C.treeRev, trees: S.trees, n: S.trees.length, ms: S.ms, by: new Map() };
    let k = reachMemo.by.get(v.id); if (k !== undefined) return k; k = 0;
    for (const t of S.trees) if (!t.stump && (t.dead || t.age >= 10) && Math.abs(t.x - v.x) < REACH && Math.abs(t.z - v.z) < REACH && !C.taboo(v, 'chop', t.x, t.z)) k++;
    reachMemo.by.set(v.id, k); return k;
  }
  C.farReach = reach;
  const thin = (v) => reach(v) < 10 + v.pop;

  // --- why a village sends scouts ------------------------------------------------------------------------------------
  const FAR_LOOK = 18;
  function reasons(v) {
    const out = [], r = reach(v), woods = known(v).filter((x) => x.wood >= 12);
    if (thin(v) && !woods.length) out.push(['wood', r ? `only ${num(r)} grown ${r === 1 ? 'tree stands' : 'trees stand'} within easy reach of ${v.name}` : `no grown tree stands within easy reach of ${v.name}`]);
    // (build 65.1: good ground it knows of is no answer when none of it can be settled: all of it is near a fire, held by
    // another party, or beyond a party's walk; then it looks again, rim.js)
    const noGround = () => !known(v).some((x) => x.good >= 120) || (C.rimGround && !C.foundGround(v));
    if (v.pop >= 18 && v.cond.crowd && noGround()) out.push(['roofs', `${v.name} is short of roofs`]);
    if (v.pop >= 18 && v.cond.famine && noGround()) out.push(['hunger', `${v.name} is going hungry`]);
    // (build 65.1, the second land: a settlement grown to its room, every household roofed, with no ground it could send a
    // party to, sends scouts to find some, as pressing() would send founders: town.js)
    // (build 69.1: "its room" here is the founding room, never more than a Hamlet's 30, at any standing: standing.js)
    // (build 73: from eighteen at any standing. A settlement with no ground known that a party could go to looks for some
    // before it is full, so that its first party does not wait on the count: the ground is known by the time it presses)
    if (S.gen >= 2 && C.rimGround && !out.length) { const pop = C.members(v).length; const day = Math.floor(S.t / 24); if (pop >= FAR_LOOK && (!v.fg || v.fg[0] !== day)) v.fg = [day, C.foundGround(v) ? 1 : 0]; if (pop >= FAR_LOOK && !v.fg[1]) out.push(['many', `${v.name} has grown to ${num(pop)} people`]); }
    return out;
  }
  const fit = (q, v) => q.age >= 18 && q.age < 46 && !q.gone && !q.sick && !q.lost && !q.far && q.id !== v.head && !q.preg && !q.settling && !q.wounds.some((w) => w.sev > 0.4) && !q.kids.some((id) => { const k = C.living(id); return k && k.age < 2; });
  function scouts(v) {
    const can = C.adults(v).filter((q) => fit(q, v)); if (!can.length) return [];
    const by = can.sort((a, b) => b.g.nerve + b.g.zest + (b.skill.hunt || 0) * 0.04 - (a.g.nerve + a.g.zest + (a.skill.hunt || 0) * 0.04) || a.id - b.id);
    return by.slice(0, C.adults(v).length >= 8 ? 2 : 1);
  }
  C.farDaily = (v) => {
    if (!v.pop || v.pop < 6) return;
    if (trips().some((t) => t.kind === 'far' && t.v === v.id && LIVE[t.st])) return;
    if (S.t - (v.farAt ?? -1e9) < 40 * DAY) return;
    const doy = C.sun().doy; if ((doy < 45 || doy > 305) && !v.cond.famine) return;          // (nobody goes out to look in the dead of winter)
    const why = reasons(v); if (!why.length) return;
    const by = scouts(v); if (!by.length) return;
    v.farAt = S.t;
    trips().push({ id: S.next++, kind: 'far', v: v.id, by: by.map((q) => q.id), st: 'fdue', why, side: '', ex: 0, ez: 0, route: [], walked: [], camps: [], seen: [], t: S.t, t0: 0, home: 0, said: '', saw: null, ev: 0, told: 0, heard: [], lost: [], end: 0 });
  };

  // --- the route: out over the rim on the side the village knows least of, piece to piece and back ---------------------
  function route(v, t) {
    const sides = [['west', v.x - BX0], ['east', BX1 - v.x], ['north', v.z - BZ0], ['south', BZ1 - v.z]].map(([s, d]) => {
      let k = 0; for (let a = -3; a <= 3; a++) for (let b = 1; b <= 4; b++) { const [cx, cz] = sidePiece(s, v, a, b); if (F.pc[farKey(cx, cz)]) k++; }
      return [s, d + k * 9 + rnd(S) * 12];
    });
    const side = sides.sort((a, b) => a[1] - b[1])[0][0];
    const [ix, iz] = side === 'west' ? [BX0 + 2, v.z] : side === 'east' ? [BX1 - 3, v.z] : side === 'north' ? [v.x, BZ0 + 2] : [v.x, BZ1 - 3];
    const ex = T.near(Math.floor(ix), Math.floor(iz), 14, (x, z) => T.open(x, z)) || [Math.floor(ix), Math.floor(iz)];
    t.side = side; t.ex = ex[0] + 0.5; t.ez = ex[1] + 0.5;
    const deep = 4 + Math.floor(rnd(S) * 4), pts = []; let lat = 0;
    const at = (a, b) => { const [cx, cz] = sidePiece(side, { x: t.ex, z: t.ez }, a, b), x0 = cx * CH, z0 = cz * CH; for (let k = 0; k < 6; k++) { const x = x0 + 3 + rnd(S) * (CH - 6), z = z0 + 3 + rnd(S) * (CH - 6), kd = LAND().tileAt(x, z)[0]; if (kd !== WATER && kd !== SHALLOW) return [Math.round(x * 10) / 10, Math.round(z * 10) / 10]; } return null; };
    for (let b = 1; b <= deep; b++) { lat += Math.round(between(S, -1, 1)); const q = at(lat, b); if (q) pts.push(q); }
    lat += rnd(S) < 0.5 ? -2 : 2;
    for (let b = deep - 1; b >= 1; b--) { lat += Math.round(between(S, -0.6, 0.6)); const q = at(lat, b); if (q) pts.push(q); }
    t.route = pts;
  }
  // the piece a steps along the rim and b out past it, on that side, from where (o.x, o.z) is
  function sidePiece(side, o, a, b) {
    const px = pieceOf(o.x), pz = pieceOf(o.z);
    return side === 'west' ? [PX0 - b, pz + a] : side === 'east' ? [PX1 - 1 + b, pz + a] : side === 'north' ? [px + a, PZ0 - b] : [px + a, PZ1 - 1 + b];
  }

  // --- the scouts' plans ------------------------------------------------------------------------------------------------
  const offset = (t, p) => (t.by.indexOf(p.id) > 0 ? 1.1 : 0);
  function setOut(t) {
    const v = village(t.v); t.why = reasons(v);                                        // (weighed again as they go: the reasons hold now)
    if (!t.why.length) { t.st = 'foff'; t.end = S.t; return; }
    const why = t.why.map((r) => r[1]).join(', and ');
    route(v, t); t.st = 'fout'; t.t0 = S.t;
    const names = t.by.map((id) => C.living(id)).filter(Boolean);
    for (const p of names) {
      p.farT = t.id;
      pw = [['scout past the rim', 0, why]];
      planW(p, 'far', [['do', 6, 'lift'], ['fx', 'farpack'], ['go', t.ex + offset(t, p), t.ez], ['fx', 'farout', t.id], ...leg(t, p, 0)],
        `Setting out to scout past the rim to the ${t.side}: ${t.why[0][1]}.`);
    }
    t.ev = emit('farscout', `${list(names.map((q) => nm(q)))} packed food and set out from ${v.name} to scout past the rim to the ${t.side}: ${why}.`, { who: t.by.slice(), v: v.id, x: t.ex, z: t.ez, because: [v.cond.bare, v.cond.crowd, v.cond.famine].filter(Boolean), w: 3, d: { trip: t.id, why: t.why } });
  }
  // the steps to the i-th place on the route, and the look round it; or home when the route is walked
  function leg(t, p, i) {
    const o = offset(t, p);
    if (i >= t.route.length) return [['far', t.ex + o, t.ez], ['fx', 'farin', t.id], ['go', village(t.v).sx + o * 0.6, village(t.v).sz], ['fx', 'farhome', t.id]];
    const [x, z] = t.route[i];
    return [['far', x + o, z], ['fx', 'farlook', t.id], ['face', x + o + 3, z - 2], ['do', Math.round(between(S, 4200, 7800)), 'survey'], ['fx', 'farsee', t.id, i]];
  }
  FX.farpack = (p) => { p.carry = ['pack', 1]; };
  FX.farout = (p, id) => { const t = tripOf(id); if (!t) return false; p.far = [t.id, t.ex + offset(t, p), t.ez]; p.say = `Scouting past the rim to the ${t.side}, looking at the land.`; if (t.by[0] === p.id) t.walked.push([t.ex, t.ez]); };
  // At a place on the route: the piece underfoot and those round it are looked over (the fog parts), and the next leg is
  // set going: on, or to camp for the night when the light is going, or home.
  FX.farlook = (p, id) => {
    const t = tripOf(id); if (!t || t.st !== 'fout') return false;
    const cx = pieceOf(p.x), cz = pieceOf(p.z), lead = t.by[0] === p.id || !alive(t.by[0]);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const r = see(cx + a, cz + b, p); if (r && !t.seen.includes(farKey(r.cx, r.cz))) t.seen.push(farKey(r.cx, r.cz)); }
    if (lead) { t.walked.push([Math.round(p.x * 10) / 10, Math.round(p.z * 10) / 10]); C.treeRev++; }
    const r = F.pc[farKey(cx, cz)];
    if (r) note(p, r.wood >= 30 ? `A thick wood here: ${num(r.wood)} grown trees, ${r.oak > r.wood / 2 ? 'mostly oak' : 'mostly pine'}.` : r.wood >= 12 ? `Some wood here: ${num(r.wood)} grown trees.` : r.water > 40 ? 'Open water here.' : r.good > 150 ? 'Good dark soil here.' : 'Little here worth the walk.');
  };
  // After looking the place over: the next leg is set going: on, or to camp for the night when the light is going, or
  // home. (Among rocks, a fall.)
  FX.farsee = (p, id, i) => {
    const t = tripOf(id); if (!t || t.st !== 'fout') return false;
    const r = F.pc[farKey(pieceOf(p.x), pieceOf(p.z))];
    if (r && r.rock > 60 && danger(p, t, 'fall', 0.01)) return false;
    const c = C.sun(), late = c.h >= c.down - 0.6 || c.h < c.up;
    if (!late) { p.task.steps.splice(p.task.i + 1, 0, ...leg(t, p, i + 1)); return; }
    // (build 62) the light is going: a night out, in a tent, chosen now and for this reason
    const v = village(t.v), why = nightWhy(t, p, v);
    pw = [['pitch a tent for the night', 0, why]];
    planW(p, 'far', [['far', p.x, p.z], ...campSteps(t, p, i + 1)], 'Making camp for the night, out past the rim.');
  };
  // (build 62) why a scout pitched a tent where they did: the night came on, which day out from home it is, and how far
  // past the rim they are
  function nightWhy(t, p, v) {
    const d = Math.floor((S.t - t.t0) / DAY);
    return `the night came on ${d < ORDN.length ? `the ${ORDN[d]} day` : 'more than ten days'} out from ${v ? v.name : 'home'}, ${farWords(past(p.x, p.z))}`;
  }
  // a night out: a fire laid from what lies about, a tent pitched by it, food from the pack, and sleep in the tent; struck
  // at first light (build 62: before, they slept on the ground)
  function campSteps(t, p, next) {
    const c = C.sun(), dawn = ((c.up + 0.2 - c.h + 48) % 24) * 3600;
    return [['fx', 'camp', t.id], ['do', 360, 'pick'], ['do', 240, 'tend'], ['fx', 'pitching'], ['do', 540, 'pitch'], ['fx', 'pitch', 'scout', t.id], ['do', 900, 'eat'], ['fx', 'campsleep', t.id], ['do', Math.max(1800, Math.round(dawn - 2100)), 'sleep'], ['fx', 'campwake', t.id, next]];
  }
  FX.camp = (p, id) => {
    const t = tripOf(id); if (!t) return false;
    const last = t.camps[t.camps.length - 1];
    if (!last || S.t - last[2] > 10) { t.camps.push([Math.round(p.x * 10) / 10, Math.round(p.z * 10) / 10 + 0.8, Math.floor(S.t)]); C.treeRev++; }
    p.say = 'Making camp for the night: a fire, and food from the pack.';
  };
  FX.campsleep = (p) => { const tn = tentOf(p); if (tn) tn.seen = Math.floor(S.t); p.asleep = true; p.say = tn ? `Asleep in a tent, out past the rim to the ${sideOf(tn.x, tn.z)}.` : 'Sleeping rough by the fire, out past the rim.'; };
  FX.campwake = (p, id, next) => {
    p.asleep = false; const t = tripOf(id); if (!t) return false;
    const cold = S.weather.temp < -2 ? 0.03 * (p.coat > 0 ? 0.5 : 1) : 0, wolves = S.packs.some((pk) => !pk.gone) ? 0.025 : 0.008;
    if (cold && danger(p, t, 'cold', cold)) return false;
    if (danger(p, t, 'wolves', wolves)) return false;
    // (build 62) the tent struck at first light, and on
    const tn = tentOf(p);
    if (tn) { p.say = 'Striking the tent at first light.'; p.task.steps.splice(p.task.i + 1, 0, ['do', 420, 'strike'], ['fx', 'strike'], ...leg(t, p, next)); return; }
    p.say = `Scouting past the rim to the ${t.side}, looking at the land.`;
    p.task.steps.splice(p.task.i + 1, 0, ...leg(t, p, next));
  };
  // --- (build 62) tents past the rim --------------------------------------------------------------------------------------
  // Whoever sleeps away from a roof pitches a tent (a few pegs, a pole and the canvas: steps 'pitch', and 'strike' to take it
  // down and roll it). Each keeps the reason it was pitched for. A scout's or a carter's is struck at first light; a
  // cutter's at a camp stands until the camp is broken up. One left with nobody to sleep in it (its owner lost, or gone
  // home another way) falls in after TENT.FALL days and is gone TENT.LIE days later.
  const tentOf = (p) => F.tents.find((tn) => tn.by === p.id && !tn.fell) || null;
  FX.pitching = (p) => { p.say = 'Pitching a tent for the night, out past the rim.'; };
  FX.pitch = (p, k, of) => {
    if (tentOf(p)) return;
    const why = p.why && p.why[0] && p.why[0][0].startsWith('pitch a tent') ? p.why[0][2] : '';
    const tn = { id: S.next++, v: p.village, by: p.id, k, of: of || 0, x: Math.round((p.x + 0.9) * 10) / 10, z: Math.round((p.z - 0.5) * 10) / 10, t: Math.floor(S.t), why, seen: Math.floor(S.t), patch: 0, fell: 0 };
    F.tents.push(tn); C.treeRev++;
    note(p, why ? `Pitched a tent: ${why}.` : 'Pitched a tent.');
    p.say = k === 'camp' ? 'The tent is up, by the camp.' : 'The tent is up. Food from the pack, then sleep.';
  };
  FX.striking = (p) => { p.say = 'Striking the tent and rolling it up.'; };
  FX.patching = (p) => { p.say = 'Patching the tent: the canvas has begun to sag and wear.'; };
  FX.strike = (p) => {
    const tn = tentOf(p); if (!tn) return; F.tents.splice(F.tents.indexOf(tn), 1); C.treeRev++; note(p, 'Struck the tent and rolled it up.');
    const t = p.farT && tripOf(p.farT), c = p.carry;
    p.say = c && (c[0] === 'cart' || c[0] === 'sledge') && c[1] > 0 ? `Hauling ${num(c[1])} logs home on the ${c[0]}.` : t && t.st === 'fout' ? `Scouting past the rim to the ${t.side}, looking at the land.` : 'Walking back in over the rim.';
  };
  FX.tentsleep = (p) => { const tn = tentOf(p); if (tn) tn.seen = Math.floor(S.t); p.asleep = true; p.say = tn ? `Asleep in a tent, out past the rim to the ${sideOf(tn.x, tn.z)}.` : 'Sleeping rough by the fire, out past the rim.'; };
  // patched by its owner at a camp, the evening it is found worn thin
  FX.patch = (p) => { const tn = tentOf(p); if (!tn || tn.patch) return; tn.patch = Math.floor(S.t); C.treeRev++; note(p, 'Patched the tent where the canvas had worn thin.'); };
  // once a day: a tent nobody has slept in or come back to falls in, and in time is gone
  function tentsDaily() {
    for (const tn of F.tents) {
      const q = C.living(tn.by), by = q && !q.lost && q.far && dist(q.x, q.z, tn.x, tn.z) < 30;
      if (by) tn.seen = Math.floor(S.t);
      if (!tn.fell && S.t - tn.seen > TENT.FALL * DAY) { tn.fell = Math.floor(S.t); C.treeRev++; }
    }
    const n = F.tents.length; F.tents = F.tents.filter((tn) => !tn.fell || S.t - tn.fell < TENT.LIE * DAY); if (F.tents.length !== n) C.treeRev++;
  }
  // a night out for a cart caught past the rim by the dark: a tent by the loaded cart, food from the pack, and on at first
  // light (the rest of the trip as it was)
  function cartNight(p, v) {
    const c = C.sun(), dawn = ((c.up + 0.1 - c.h + 48) % 24) * 3600, rest = p.task.steps.slice(p.task.i + 1), k = p.task.k, j = p.task.j, tree = p.task.tree;
    pw = [['pitch a tent for the night', 0, `the night came on with the ${p.carry[0]} loaded, ${farWords(past(p.x, p.z))} from ${v.name}`]];
    planW(p, k, [['far', p.x, p.z], ['fx', 'pitching'], ['do', 540, 'pitch'], ['fx', 'pitch', 'cart', 0], ['do', 600, 'eat'], ['fx', 'tentsleep'], ['do', Math.max(1800, Math.round(dawn - 1500)), 'sleep'], ['fx', 'campup'], ['fx', 'striking'], ['do', 420, 'strike'], ['fx', 'strike'], ...rest], 'Making camp for the night, out past the rim.');
    if (p.task) Object.assign(p.task, { j, tree });
  }

  // Lost out there: to the cold, the wolves, or a fall among the rocks. A companion on the trip saw it and carries it
  // home; alone, nobody knows what became of them, and the village waits.
  function danger(p, t, cause, odds) {
    if (!chance(S, odds)) return false;
    const mate = t.by.map((id) => C.living(id)).find((q) => q && q !== p && !q.lost && q.far && q.far[0] === t.id);
    t.lost.push([p.id, cause, Math.floor(S.t), Math.round(p.x), Math.round(p.z), mate ? mate.id : 0]);
    C.halt(p); p.lost = t.id; p.asleep = false; p.carry = null; p.say = `Out past the rim to the ${t.side}.`;
    plan(p, 'far', [['do', 400 * 24 * 3600, 'idle']], p.say);
    F.lost.push([p.id, t.id]); C.treeRev++;
    if (mate) { const how = cause === 'wolves' ? `The wolves took ${p.name} in the night` : cause === 'cold' ? `${p.name} did not wake from the cold` : `${p.name} fell among the rocks and did not get up`; note(mate, `${how}. I must go home and tell of it.`); mate.say = `${how}. Going home to tell of it.`; const mt = mate.task; if (mt) { mt.steps.splice(mt.i + 1); mt.steps.push(...leg(t, mate, t.route.length)); } }
    return true;
  }
  FX.farin = (p, id) => { p.far = null; p.farT = 0; if (p.carry && p.carry[0] === 'pack') p.carry = null; const t = id && tripOf(id); if (t && t.by[0] === p.id) t.walked.push([t.ex, t.ez]); if (t) p.say = `Walking home to ${village(t.v)?.name ?? 'the village'} from scouting past the rim.`; };
  FX.farhome = (p, id) => {
    const t = tripOf(id); if (!t) return; const v = village(t.v);
    if (t.st === 'fout') { t.st = 'fhome'; t.home = S.t; t.saw = sawOf(t); t.said = sawWords(t, v); }
    C.look(p, v, true);
    note(p, t.lost.some((l) => l[5] === p.id) ? `Home from scouting past the rim. I must tell them what happened out there.` : `Home from scouting past the rim. I will tell of it at the fire this evening.`);
    p.say = `Back from scouting past the rim to the ${t.side}.`;
  };
  // what the trip saw: the best wood, water, good ground, among the pieces looked over
  function sawOf(t) {
    const rs = t.seen.map((k) => F.pc[k]).filter(Boolean), v = village(t.v);
    const wood = best(rs.filter((r) => r.wood >= 12), (r) => r.wood - past(...centre(r)) / 10), water = best(rs.filter((r) => r.water >= 30), (r) => r.water), good = best(rs.filter((r) => r.good >= 120), (r) => r.good);
    const at = (r) => r && { k: farKey(r.cx, r.cz), n: r.wood, oak: r.oak, m: Math.round(past(...centre(r))), d: Math.round(dist(...centre(r), v.x, v.z)) };
    return { wood: at(wood), water: at(water), good: at(good), pieces: rs.length };
  }
  function sawWords(t) {
    const s = t.saw, out = [];
    if (s.wood) out.push(`${s.wood.n >= 30 ? 'a thick wood' : 'a wood'} of ${num(s.wood.n)} grown trees, ${s.wood.oak > s.wood.n / 2 ? 'mostly oak' : 'mostly pine'}, ${farWords(s.wood.m)}`);
    if (s.water) out.push(`open water ${farWords(s.water.m)}`);
    if (s.good) out.push(`good dark soil ${farWords(s.good.m)}`);
    return out.length ? list(out) : 'little worth the walk';
  }
  // the telling: as town.js's, the scout on their feet at the fire and those about come to hear; what was seen is theirs now
  function tell(p, t) {
    const v = village(t.v), dur = Math.round(between(S, 300, 420));
    pw = [['tell of the land past the rim', 0, `I walked out past the rim to the ${t.side} and saw ${t.said}`]];
    planW(p, 'tell', [['go', ...C.seat(p, v, 1.3)], ['fx', 'fartell', t.id, dur], ['do', dur, 'tell'], ['fx', 'fartold', t.id]], `Going to tell of the land past the rim ${v.fuel > 0 ? 'by the fire' : 'at the hearth'}.`);
    t.st = 'ftell';
  }
  const HEAR = new Set(['flee', 'fight', 'douse', 'bury', 'settle', 'shelter', 'away', 'tell', 'listen', 'tended', 'heal', 'star', 'haul', 'scout', 'far', 'eat', 'drink', 'sleep', 'warned', 'eased', 'stoke']);
  FX.fartell = (p, id, dur) => {
    const t = tripOf(id), v = village(p.village); if (!t || !v || t.st !== 'ftell') return false;
    if (v.telling && v.telling.until > S.t && v.telling.by !== p.id) { note(p, `${C.living(v.telling.by)?.name ?? 'Somebody'} has begun a tale. Mine can wait.`); t.st = 'fhome'; return false; }
    C.settle(p);
    v.telling = { by: p.id, tale: 0, report: t.id, ver: 0, t: S.t, until: S.t + dur / 3600, why: `to tell of the land past the rim to the ${t.side}`, note: '', how: '', out: [] };
    p.say = `Telling of the land past the rim to the ${t.side}: ${t.said}.`; C.flash.push({ p: p.id, icon: 'tale' });
    const he = p.sex === 'f' ? 'she' : 'he';
    for (const q of S.people) {
      if (q === p || q.gone || q.lost || q.far || q.village !== v.id || q.age < 4 || q.asleep || q.sick || q.io || (q.task && HEAR.has(q.task.k)) || (q.carry && q.carry[0] === 'body')) continue;
      C.locate(q); if (dist(q.x, q.z, v.x, v.z) > 40) continue;
      const pn = C.callName(q, p);
      pw = [['go and listen', 0, `${pn} went scouting past the rim and is telling of it`]];
      planW(q, 'listen', [['go', ...C.seat(q, v, 2.4 + (q.id % 4) * 0.45)], ['face', p.x, p.z], ['fx', 'company', 'tale', p.id], ['do', dur + 20 + (q.id % 5) * 6, 'sit']], `${pn} is back from scouting past the rim. Going to hear what ${he} saw.`);
      if (q.task && q.task.k === 'listen') C.hold(p, q);
    }
  };
  FX.fartold = (p, id) => {
    const t = tripOf(id), v = village(p.village), tg = v && v.telling; if (!t || !tg || tg.report !== id || tg.by !== p.id) return;
    const ears = S.people.filter((q) => !q.gone && q.task && q.task.k === 'listen' && q.task.held === p.id && !q.asleep && dist(C.pos(q)[0], C.pos(q)[1], p.x, p.z) < 9);
    C.release(p, (q) => (ears.includes(q) ? `${C.callName(q, p)} told of the land past the rim: ${t.said}.` : ''), false);
    C.settle(p); tg.until = Math.min(tg.until, S.t);
    v.lastTold = { by: p.id, tale: 0, report: t.id, ver: 0, t: S.t, n: ears.length, sat: ears.length, why: tg.why, note: '', how: '', obj: 0 };
    const h = Math.floor(S.t); for (const k of t.seen) { const r = F.pc[k]; if (r) for (const q of ears) put(r, q.id, h); }
    t.heard = ears.map((q) => q.id); t.st = 'fdone'; t.end = S.t;
    const gone = t.lost.filter((l) => l[5] === p.id).map((l) => C.living(l[0])).filter(Boolean);
    for (const q of gone) mourn(q, t, p);
    t.told = emit('fartold', `${nm(p)} came back from scouting past the rim to the ${t.side} and told of it at the fire in ${v.name}: ${t.said}. ${cap(num(ears.length))} heard it.`, { who: [p.id], v: v.id, x: t.ex, z: t.ez, because: [t.ev], w: 2, d: { trip: t.id, n: ears.length, saw: t.saw } });
    C.note(p, `I told of the land past the rim. ${cap(num(ears.length))} heard it.`);
  };
  // the dead out there, as the village learns of it: from the one who saw it, or when it gives up waiting
  function mourn(q, t, by) {
    const l = t.lost.find((x) => x[0] === q.id), v = village(t.v), cause = l ? l[1] : '';
    const how = cause === 'wolves' ? 'killed by wolves' : cause === 'cold' ? 'of the cold' : cause === 'fall' ? 'in a fall among the rocks' : '';
    const text = by ? `${nm(q)} ${cause === 'wolves' ? 'was' : 'died'} ${how} out past the rim to the ${t.side}, aged ${C.years(q)}. ${by.name} came home and told of it.` : `${nm(q)} never came back from scouting past the rim to the ${t.side}. ${v ? v.name : 'The village'} waited ${num(Math.round((S.t - t.t0) / DAY))} days and mourned ${q.sex === 'f' ? 'her' : 'him'}.`;
    q.far = null; q.lost = 0; q.x = t.ex; q.z = t.ez;
    const e = C.die(q, by ? `${how} out past the rim` : 'out past the rim, nobody knows how', t.ev, { text, place: null, because: [t.ev] });
    S.bodies = S.bodies.filter((b) => b.id !== q.id);                         // (nobody brought the body home)
    F.lost = F.lost.filter((x) => x[0] !== q.id);
    return e;
  }

  // --- each hour: the trips set going, waited for, told of -------------------------------------------------------------
  const KEEPF = new Set(['flee', 'fight', 'douse', 'bury', 'settle', 'shelter', 'away', 'tell', 'listen', 'tended', 'heal', 'star', 'haul', 'scout', 'far', 'warned', 'eased', 'found']);
  const free = (p) => !!p && !p.gone && !p.lost && !p.asleep && !p.sick && !(p.task && KEEPF.has(p.task.k)) && !(p.carry && p.carry[0] === 'body') && p.need.food >= 0.2 && p.need.thirst >= 0.2;
  C.farHour = (c) => {
    for (const t of trips()) {
      if (t.kind !== 'far' || !LIVE[t.st]) continue;
      const v = village(t.v), off = () => { t.st = 'foff'; t.end = S.t; };
      if (!v || !v.pop) { off(); continue; }
      if (t.st === 'fdue') {
        if (S.t - t.t > 5 * DAY) { off(); continue; }
        if (c.h < 7 || c.h > 11 || S.weather.kind === 'storm') continue;
        const by = t.by.map((id) => C.living(id)).filter((q) => q && q.village === v.id && fit(q, v));
        if (!by.length) { off(); continue; }
        if (!by.every(free)) continue;
        t.by = by.map((q) => q.id); setOut(t);
      } else if (t.st === 'fout') {
        // (a scout called back in by something else is home, or on the way: the trip ends with what was seen so far)
        const out = t.by.map((id) => C.living(id)).filter((q) => q && !q.lost && q.far && q.far[0] === t.id);
        if (!out.length && t.by.some((id) => { const q = C.living(id); return q && !q.lost; })) { t.st = 'fhome'; t.home = S.t; t.saw = sawOf(t); t.said = sawWords(t); }
        else if (!t.by.some((id) => { const q = C.living(id); return q && !q.lost; })) {
          // every one of them gone: the village waits, and after five days past when they were looked for, mourns
          if (S.t - t.t0 > 8 * DAY) { for (const id of t.by) { const q = C.living(id); if (q && q.lost) mourn(q, t, null); } off(); }
          else if (!t.wait && S.t - t.t0 > 4 * DAY) { t.wait = emit('farwait', `${v.name} waits for ${list(t.by.map((id) => C.anyone(id)?.name ?? 'them'))}, out scouting past the rim to the ${t.side} for ${num(Math.floor((S.t - t.t0) / DAY))} days.`, { who: t.by.slice(), v: v.id, x: t.ex, z: t.ez, because: [t.ev], w: 2, d: { trip: t.id } }); }
        }
      } else if (t.st === 'fhome') {
        const p = t.by.map((id) => C.living(id)).find((q) => q && !q.lost && !q.far && q.village === v.id);
        if (!p) { if (S.t - t.home > 5 * DAY) off(); continue; }
        if (S.t - t.home > 5 * DAY) { for (const l of t.lost) { const q = C.living(l[0]); if (q && q.lost) mourn(q, t, l[5] ? C.living(l[5]) : null); } off(); continue; }
        if (c.h >= c.down - 0.5 && c.h < 22 && free(p) && S.weather.kind !== 'storm' && !(v.telling && v.telling.until > S.t)) tell(p, t);
      } else if (t.st === 'ftell') {
        const p = t.by.map((id) => C.living(id)).find((q) => q && q.task && q.task.k === 'tell');
        if (!p) t.st = 'fhome';
      }
    }
    camps(c);
    if (Math.round(S.t) % 24 === 10) tentsDaily();
  };

  // --- a scout out past the rim choosing again (a plan of theirs cut short): back to it, or home ------------------------
  // and anyone else out there who must think again: a cutter at a camp, or one on the way back
  C.farDecide = (p) => {
    const v = village(p.village);
    if (!p.far) {                                   // (home over the rim with a load, or the pack: put down at the store)
      const c = p.carry; if (!c || !v) return false;
      if (c[0] === 'pack') { p.carry = null; return false; }
      if (c[1] < 1) { p.carry = null; return false; }
      pw = [['put the logs on the pile', 0, `I had ${num(c[1])} logs on the ${c[0]}`]];
      planW(p, 'farhaul', [['go', ...C.yardAt(v, 0.95, 0.3)], ['do', 120, 'lift'], ['fx', 'farunload', 0]], `Bringing ${num(c[1])} logs to the pile.`); return true;
    }
    if (p.lost) { plan(p, 'far', [['do', 400 * 24 * 3600, 'idle']], p.say); return true; }
    const cm = p.camp && campOf(p.camp);
    if (cm && !cm.shut) return campPlan(p, cm);
    const t = p.farT && tripOf(p.farT);
    if (t && t.st === 'fout') { const i = t.route.reduce((b, q, k) => (dist(q[0], q[1], p.x, p.z) < dist(t.route[b][0], t.route[b][1], p.x, p.z) ? k : b), 0); pw = [['go on scouting past the rim', 0, t.why[0][1]]]; planW(p, 'far', leg(t, p, i + 1), `Scouting past the rim to the ${t.side}, looking at the land.`); return true; }
    const ex = p.far, tn = tentOf(p);
    // (build 62) a tent of theirs standing out here (a camp broken up): struck and rolled first
    if (tn && tn.k === 'camp') { const c2 = campOf(tn.of), ill = c2 && !c2.shut; pw = [['strike the tent', 0, ill ? 'I was not well enough to stay on at the camp' : 'the camp past the rim was broken up']]; planW(p, 'far', [['far', tn.x - 0.9, tn.z + 0.5], ['face', tn.x, tn.z], ['fx', 'striking'], ['do', 420, 'strike'], ['fx', 'strike'], ['far', ex[1], ex[2]], ['fx', 'farin', 0]], ill ? 'Striking my tent: I am not well enough to stay at the camp.' : 'Striking my tent: the camp is broken up.'); return true; }
    pw = [['walk back in over the rim', 0, 'I was out past the rim with nothing more to do there']];
    planW(p, 'far', [['far', ex[1], ex[2]], ['fx', 'farin', 0]], 'Walking back in over the rim.'); return true;
  };

  // --- wood from past the rim --------------------------------------------------------------------------------------------
  // the far wood a village knows of with the most grown trees, and its standing trees: [piece record, trees, the land]
  function bestWood(v) {
    const r = best(known(v).filter((x) => x.wood >= 3), (x) => woodScore(v, x)); if (!r) return null;
    const pc = LAND().piece(r.cx, r.cz), g = grownOf(farTrees(S, pc, r)); r.wood = g.length; if (!g.length) return null;
    return [r, g];
  }
  const rimOf = (v, x, z) => { const ix = clamp(x, BX0 + 2, BX1 - 3), iz = clamp(z, BZ0 + 2, BZ1 - 3), s = T.near(Math.floor(ix), Math.floor(iz), 14, (a, b) => T.open(a, b)); return s ? [s[0] + 0.5, s[1] + 0.5] : null; };
  const sledge = () => S.weather.kind === 'snow' || (C.sun().doy >= 330 || C.sun().doy < 50) && S.weather.base < 1;
  const scoutName = (r) => C.anyone(r.by)?.name ?? 'a scout';
  const woodWhere = (v, r) => `the wood past the rim to the ${sideOf(...centre(r))} of ${v.name}`;
  // Jobs for the village (work.js postJobs, second land only): fetch a cartload from the far wood while none stands within
  // reach and the pile is short; at a camp, the cutters and a hauler.
  C.farJobs = (v, add, have, want) => {
    const st = v.stock;
    for (const cm of F.camps) if (cm.v === v.id && cm.logs >= 6 && !campHauler(cm)) add('farhaul', 0.6, v.x, v.z, 'bring logs home from the camp', { id: cm.id, adult: true, why: `${num(Math.floor(cm.logs))} logs are stacked at the camp past the rim` });
    const open = F.camps.find((cm) => cm.v === v.id && !cm.shut);
    if (open) { const on = S.people.filter((q) => q.camp === open.id && !q.gone).length; if (on < 3) add('camp', 0.58, v.x, v.z, 'go out to the camp past the rim', { id: open.id, n: 3 - on, adult: true, skill: 'wood', why: open.why }); return; }
    if (have >= want || reach(v) > 0) return;
    const w = bestWood(v), lt = longTree(v), dl = lt ? dist(lt.x, lt.z, v.x, v.z) : 1e9, dw = w ? dist(...centre(w[0]), v.x, v.z) : 1e9;
    // (a grown tree still standing in the valley, past easy reach, is nearer than the wood past the rim: the cart goes there)
    if (lt && dl <= dw) { add('farfell', clamp(0.36 + 0.5 * (1 - have / want)), v.x, v.z, 'fetch a cartload of wood from across the valley', { n: 1 + Math.ceil(v.pop / 10), adult: true, skill: 'wood', near: 1, why: `no grown tree stands within easy reach of ${v.name}, and the nearest grown tree stands across the valley` }); return; }
    if (!w) return;
    add('farfell', clamp(0.36 + 0.5 * (1 - have / want)), v.x, v.z, 'fetch a cartload of wood from past the rim', { n: 1 + Math.ceil(v.pop / 10), adult: true, skill: 'wood', id: farKey(w[0].cx, w[0].cz), why: `no grown tree stands within easy reach of ${v.name}, and ${scoutName(w[0])} found ${w[0].wood >= 30 ? 'a thick wood' : 'a wood'} past the rim to the ${sideOf(...centre(w[0]))}` });
    void st;
  };
  const campHauler = (cm) => S.people.some((q) => !q.gone && q.task && q.task.k === 'farhaul' && q.task.j === cm.id);
  // A cartload from the far wood: the cart from the yard, out over the rim to the tree, felled, limbed, bucked and loaded,
  // and home to the store.
  function fellSteps(p, v, r, tr) {
    const big = tr.age >= 30, k = farKey(r.cx, r.cz);
    return [['face', tr.x, tr.z], ['do', C.quick(v, p, 'wood', big ? 1300 : 760), 'chop'], ['fx', 'farfell', k, tr.i], ['do', C.quick(v, p, 'wood', big ? 700 : 400), 'limb'], ['do', C.quick(v, p, 'wood', big ? 800 : 420), 'buck'], ['do', 120, 'lift'], ['fx', 'farload', big ? CART : 4]];
  }
  C.farJob = (p, v, job) => {
    if (job.k === 'farfell' && job.near) {
      const t = longTree(v, p); if (!t) return null; const big = t.age >= 30, sd = p.x <= t.x ? -0.6 : 0.6;
      return [['fx', 'cart', sledge() ? 1 : 0, `v${t.id}`, -1], ['go', t.x + sd, t.z + 0.35], ['face', t.x, t.z], ['do', C.quick(v, p, 'wood', big ? 1300 : 760), 'chop'], ['fx', 'cartfell', t.id], ['do', C.quick(v, p, 'wood', big ? 700 : 400), 'limb'], ['do', C.quick(v, p, 'wood', big ? 800 : 420), 'buck'], ['do', 120, 'lift'], ['fx', 'farload', big ? CART : 4], ['go', ...C.yardAt(v, 0.95, 0.3)], ['do', 120, 'lift'], ['fx', 'farunload', 0]];
    }
    if (job.k === 'farfell') {
      const w = bestWood(v); if (!w) return null; const [r, g] = w, mine = g.filter((t) => !S.people.some((q) => q.task && q.task.tree === `${r.cx},${r.cz},${t.i}`));
      const ex = rimOf(v, ...centre(r)); if (!ex || !mine.length) return null;
      const tr = best(mine, (t) => -dist(t.x, t.z, ex[0], ex[1])), sd = p.x <= tr.x ? -0.6 : 0.6;
      p.far = null;
      return [['fx', 'cart', sledge() ? 1 : 0, `${r.cx},${r.cz},${tr.i}`, 0], ['go', ex[0], ex[1]], ['fx', 'farset', ex[0], ex[1]], ['far', tr.x + sd, tr.z + 0.35], ...fellSteps(p, v, r, tr), ['far', ex[0], ex[1]], ['fx', 'farin', 0], ['go', ...C.yardAt(v, 0.95, 0.3)], ['do', 120, 'lift'], ['fx', 'farunload', 0]];
    }
    if (job.k === 'farhaul') {
      const cm = campOf(job.id); if (!cm || cm.logs < 1) return null; const ex = rimOf(v, cm.x, cm.z); if (!ex) return null;
      return [['fx', 'cart', sledge() ? 1 : 0], ['go', ex[0], ex[1]], ['fx', 'farset', ex[0], ex[1]], ['far', cm.x + 1.2, cm.z + 0.6], ['face', cm.x + 1.6, cm.z], ['do', 300, 'lift'], ['fx', 'campload', cm.id], ['far', ex[0], ex[1]], ['fx', 'farin', 0], ['go', ...C.yardAt(v, 0.95, 0.3)], ['do', 120, 'lift'], ['fx', 'farunload', cm.id]];
    }
    if (job.k === 'camp') {
      const cm = campOf(job.id); if (!cm || cm.shut) return null; const ex = rimOf(v, cm.x, cm.z); if (!ex) return null;
      p.camp = cm.id; if (!cm.by.includes(p.id)) cm.by.push(p.id);
      return [['do', 6, 'lift'], ['fx', 'farpack'], ['go', ex[0], ex[1]], ['fx', 'farset', ex[0], ex[1]], ['far', cm.x + (p.id % 3 - 1) * 1.2, cm.z + 1.4], ['fx', 'atcamp', cm.id]];
    }
    return null;
  };
  // (the cart taken from the yard: which tree it goes for, kept on the task so that nobody else goes for it, and where from)
  FX.cart = (p, sl, tree = '', from = 0) => { p.carry = [sl ? 'sledge' : 'cart', 0, from]; if (tree && p.task) p.task.tree = tree; };
  // the nearest grown tree in the valley past easy reach of the village (none taboo, none another has gone for)
  function longTree(v, p = null) {
    let b = null, bd = 1e9;
    for (const t of S.trees) {
      if (t.stump || !(t.dead || t.age >= 10) || (Math.abs(t.x - v.x) < REACH && Math.abs(t.z - v.z) < REACH) || C.taboo(v, 'chop', t.x, t.z)) continue;
      const d = dist(t.x, t.z, v.x, v.z); if (d >= bd) continue;
      if (p && S.people.some((q) => q !== p && q.task && q.task.tree === `v${t.id}`)) continue;
      b = t; bd = d;
    }
    return b;
  }
  // a tree across the valley comes down for the cart (as work.js fell, but bucked where it lies and loaded on the cart)
  FX.cartfell = (p, id) => {
    const t = S.trees.find((x) => x.id === id); if (!t || t.stump || !(t.dead || t.age >= 10)) { note(p, 'Somebody has had that one already.'); return false; }
    const dir = p.x <= t.x ? 1 : -1, big = t.age >= 30;
    t.rot = t.dead || !t.kind || chance(S, 0.15) ? 1 : 0; t.dead = 0; t.stump = S.t; t.age = 0; t.res = 0; C.treeRev++;
    C.flash.push({ fell: t.id, x: t.x, z: t.z, dir, kind: t.kind, size: big ? 1 : 0 });
    C.learn(p, 'wood', 'wood', big ? 0.36 : 0.2); note(p, 'Timber! Down it comes.');
  };
  FX.farset = (p, x, z) => { p.far = [0, x, z]; };
  // the far tree comes down: the cut is kept on the piece's record (the land beyond keeps only what was done to it)
  FX.farfell = (p, k, i) => {
    const r = F.pc[k]; if (!r) return false; const pc = LAND().piece(r.cx, r.cz), t = farTrees(S, pc, r)[i];
    if (!t || t.cut || t.age < 10) { note(p, 'Somebody has had that one already.'); return false; }
    r.cut = r.cut.filter((c) => c[0] !== i); r.cut.push([i, Math.floor(S.t)]); r.wood = Math.max(0, r.wood - 1); C.treeRev++;
    C.flash.push({ fell: -1, x: t.x, z: t.z, dir: p.x <= t.x ? 1 : -1, kind: t.kind, size: t.age >= 30 ? 1 : 0 });
    C.learn(p, 'wood', 'wood', t.age >= 30 ? 0.36 : 0.2); note(p, 'Timber! Down it comes.');
  };
  FX.farload = (p, k) => {
    if (!p.carry || (p.carry[0] !== 'cart' && p.carry[0] !== 'sledge')) return false; p.carry = [p.carry[0], p.carry[1] + k]; p.say = `Hauling ${num(p.carry[1])} logs home on the ${p.carry[0]}.`;
    // (build 62) loaded past the rim as the dark comes on: a night in a tent there, and home in the morning
    const c = C.sun(), v = village(p.village); if (p.far && v && (c.h >= c.down - 0.3 || c.h < c.up - 0.5) && outside(p.x, p.z)) cartNight(p, v);
  };
  const outside = (x, z) => past(x, z) > 0;
  FX.farunload = (p, cid) => {
    const v = village(p.village); if (!p.carry || (p.carry[0] !== 'cart' && p.carry[0] !== 'sledge')) return false;
    const [how, k, from] = p.carry; p.carry = null; if (k < 1) return;
    v.stock.wood += k; C.look(p, v, true); C.learn(p, null, 'haul', 0.4);
    const key = cid ? 'camphaul' : from === -1 ? 'longwood' : 'farwood', on = how === 'sledge' ? 'a sledge' : 'a handcart';
    if (cid) { const cm = campOf(cid); if (cm) cm.home = (cm.home || 0) + k; }
    if (!v.firsts[key]) v.firsts[key] = emit('farwood', cid ? `${nm(p)} brought the first ${num(k)} logs home to ${v.name} from the camp past the rim, on ${on}.` : from === -1 ? `${nm(p)} hauled the first load of ${num(k)} logs home to ${v.name} from across the valley, on ${on}: no grown tree stood within easy reach any more.` : `${nm(p)} hauled the first load of ${num(k)} logs home to ${v.name} from past the rim, on ${on}: no grown tree stood within easy reach any more.`, { who: [p.id], v: v.id, x: p.x, z: p.z, w: 2 });
    note(p, `${cap(num(k))} logs on the pile.`);
  };

  // --- the logging camp ----------------------------------------------------------------------------------------------
  // Set up in the autumn by a village with no grown tree within easy reach and less wood laid by than the winter wants,
  // at the far wood it knows best; kept until the pile holds what the winter wants and some over, or the snow comes.
  function camps(c) {
    if (Math.round(S.t) % 24 !== 9) return;
    const doy = c.doy;
    for (const cm of F.camps) {
      if (cm.shut) continue; const v = village(cm.v), r = F.pc[cm.k];
      const done = !v || !v.pop || doy > 330 || doy < 150 || S.t - cm.t0 > 20 * DAY || !r || r.wood < 2 || (v.stock.wood + cm.logs >= C.woodFor() + 4 + v.pop * 2.2 + 12);
      if (done) {
        cm.shut = S.t;
        for (const q of S.people) if (q.camp === cm.id && !q.gone) { q.camp = 0; if (q.far && q.task && q.task.k === 'far') C.drop(q); }
        if (v && v.pop) emit('camp', `${v.name} broke up the camp past the rim to the ${sideOf(cm.x, cm.z)}${cm.logs >= 1 ? `, with ${num(Math.floor(cm.logs))} logs still stacked there to bring home` : ''}.`, { v: v.id, x: cm.x, z: cm.z, because: [cm.ev], w: 1 });
      }
    }
    F.camps = F.camps.filter((cm) => !cm.shut || cm.logs >= 1 || S.t - cm.shut < YEAR);
    if (doy < 200 || doy > 300) return;
    for (const v of S.villages) {
      if (!v.pop || v.pop < 6 || F.camps.some((cm) => cm.v === v.id && !cm.shut) || reach(v) > 4) continue;
      const want = C.woodFor() + 30, have = v.stock.wood; if (have >= want * 0.7) continue;
      const w = bestWood(v); if (!w || w[0].wood < 15) continue; const [r] = w, [x, z] = centre(r);
      const spot = campSpot(r, x, z); if (!spot) continue;
      const n0 = reach(v), why = `the winter wants ${num(Math.round(want))} logs laid by and the pile at ${v.name} holds ${num(Math.floor(have))}, with ${n0 ? `only ${num(n0)} grown ${n0 === 1 ? 'tree' : 'trees'}` : 'no grown tree'} within easy reach; ${scoutName(r)} found the wood past the rim`;
      const cm = { id: S.next++, v: v.id, k: farKey(r.cx, r.cz), x: spot[0], z: spot[1], t0: S.t, until: 0, by: [], logs: 0, lean: 0, fire: 0, why, shut: 0, ev: 0 };
      cm.ev = emit('camp', `${v.name} set up a logging camp in the wood past the rim to the ${sideOf(x, z)}: ${why}.`, { v: v.id, x: cm.x, z: cm.z, w: 2, d: { camp: cm.id } });
      F.camps.push(cm); C.treeRev++; C.postJobs(v);
    }
  }
  function campSpot(r, x, z) { for (let k = 0; k < 12; k++) { const a = x + (k % 4 - 1.5) * 3.5, b = z + (Math.floor(k / 4) - 1) * 3.5, kd = LAND().tileAt(a, b)[0]; if (kd === GRASS || kd === 0x03) return [Math.round(a * 10) / 10, Math.round(b * 10) / 10]; } return null; }
  FX.atcamp = (p, id) => {
    const cm = campOf(id); if (!cm || cm.shut) return false; if (p.carry && p.carry[0] === 'pack') p.carry = null;
    if (!cm.lean) { p.task.steps.splice(p.task.i + 1, 0, ['face', cm.x, cm.z - 1], ['do', C.quick(village(cm.v), p, 'build', 2400), 'raise'], ['fx', 'leanto', id]); return; }
  };
  FX.leanto = (p, id) => { const cm = campOf(id); if (!cm) return false; if (!cm.lean) { cm.lean = S.t; C.treeRev++; note(p, 'The lean-to is up: poles, and boughs laid over them.'); } };
  // what a cutter at the camp does next: by day, fell the nearest grown tree and stack its logs at the camp; at dusk, the
  // fire, food from the camp's stores and sleep under the lean-to; when the camp is broken up, home.
  function campPlan(p, cm) {
    const v = village(cm.v), c = C.sun(), r = F.pc[cm.k];
    if (!v || p.sick || p.wounds.some((w) => w.sev > 0.5)) { p.camp = 0; return C.farDecide(p); }
    if (c.h >= c.down - 0.4 || c.h < c.up - 0.2) {
      const dawn = ((c.up + 0.1 - c.h + 48) % 24) * 3600, tn = tentOf(p);
      // (build 62) a tent of their own at the camp: pitched the first night, slept in after, patched once it sags
      const at = tn ? [tn.x - 0.9, tn.z + 0.5] : [cm.x + (p.id % 3 - 1) * 2.2 - 0.9, cm.z + 2.6];
      const pitch = tn ? (tentWear(tn, S.t) === 1 ? [['fx', 'patching'], ['do', 900, 'sew'], ['fx', 'patch']] : []) : [['fx', 'pitching'], ['do', 540, 'pitch'], ['fx', 'pitch', 'camp', cm.id]];
      pw = tn ? [['sleep at the camp', 0, 'the light was gone and the camp is a long walk from home']] : [['pitch a tent at the camp', 0, `I am to stay at the logging camp ${farWords(past(cm.x, cm.z))} until it is broken up, and the light was going`]];
      planW(p, 'far', [['far', cm.x + (p.id % 3 - 1) * 1.1, cm.z + 0.9], ['fx', 'campfire', cm.id], ['do', 300, 'tend'], ['do', 900, 'eat'], ['far', ...at], ...pitch, ['fx', 'tentsleep'], ['do', Math.max(1800, Math.round(dawn - 1500)), 'sleep'], ['fx', 'campup']], tn ? 'At the camp past the rim for the night.' : 'At the camp past the rim for the night: a tent to pitch.');
      return true;
    }
    const pc = r && LAND().piece(r.cx, r.cz), g = pc ? grownOf(farTrees(S, pc, r)).filter((t) => !S.people.some((q) => q !== p && q.task && q.task.tree === `${r.cx},${r.cz},${t.i}`)) : [];
    if (!g.length) { const tn = tentOf(p), st = tn ? [['far', tn.x - 0.9, tn.z + 0.5], ['face', tn.x, tn.z], ['fx', 'striking'], ['do', 420, 'strike'], ['fx', 'strike']] : []; pw = [['walk home from the camp', 0, 'no grown tree was left standing near the camp']]; planW(p, 'far', [...st, ['far', p.far[1], p.far[2]], ['fx', 'farin', 0], ['go', v.sx, v.sz]], 'Walking home from the camp: the wood about it is cut.'); p.camp = 0; return true; }
    const tr = best(g, (t) => -dist(t.x, t.z, cm.x, cm.z)), sd = p.x <= tr.x ? -0.6 : 0.6;
    pw = [['fell a tree at the camp', 0, cm.why]];
    planW(p, 'far', [['far', tr.x + sd, tr.z + 0.35], ...fellSteps(p, v, r, tr).filter((s) => !(s[0] === 'fx' && s[1] === 'farload')), ['far', cm.x + 0.8, cm.z - 0.6], ['do', 240, 'lift'], ['fx', 'campstack', cm.id, tr.age >= 30 ? CART : 4]], `Felling a tree at the camp past the rim: ${cm.why}.`);
    if (p.task) p.task.tree = `${r.cx},${r.cz},${tr.i}`;
    return true;
  }
  FX.campfire = (p, id) => { const cm = campOf(id); if (cm) { cm.fire = Math.floor(S.t); C.treeRev++; } };
  FX.campup = (p) => { p.asleep = false; const tn = tentOf(p); if (tn) tn.seen = Math.floor(S.t); };
  FX.campstack = (p, id, k) => { const cm = campOf(id); if (!cm) return false; cm.logs += k; C.treeRev++; p.say = `${cap(num(Math.floor(cm.logs)))} logs stacked at the camp.`; };
  FX.campload = (p, id) => { const cm = campOf(id); if (!cm || !p.carry) return false; const k = Math.min(CART, Math.floor(cm.logs)); if (k < 1) { note(p, 'Nothing stacked at the camp.'); return false; } cm.logs -= k; p.carry = [p.carry[0], k]; C.treeRev++; p.say = `Hauling ${num(k)} logs home from the camp on the ${p.carry[0]}.`; };

  // the far wood a village knows nearest a place within r m of it (the pieces' edges), for weighing new ground (town.js)
  C.farWoodNear = (v, x, z, r) => best(known(v).filter((q) => q.wood >= 12 && Math.max(Math.abs(x - (q.cx * CH + CH / 2)), Math.abs(z - (q.cz * CH + CH / 2))) - CH / 2 <= r), (q) => q.wood) || null;
  // (for the page and the tests: what is known past the rim, the camps, the trips' lines)
  C.farSides = sideOf; C.farPast = past;
  C.farKnown = known; C.farLand = LAND;                                       // (build 65.1: ground past the rim for a party, rim.js)
}
