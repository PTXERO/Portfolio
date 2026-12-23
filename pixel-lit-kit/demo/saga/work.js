// Emberwick Saga: work. What anyone can see needs doing, how each job breaks down into real steps
// that take real time, and what each finished step changes. One log is one trip. One bed is sown at a time.
import { rnd, pick, chance, between, best, dist, clamp, lifeOf, WATER, SHALLOW, SAND, GRASS } from './world.js?b=73';
import { DAY, YEAR, WALKS, ADULT } from './clock.js?b=73';
import { BUILD, needOf, needBy, stepsOf } from './build.js?b=73';
import { NAME } from './town.js?b=73';
import { num } from './legends.js?b=73';
import { TENT } from './far.js?b=73';

// How much of each thing one person carries in one trip.
export const CAP = { wood: 1, stone: 1, ore: 1, thatch: 2, sheaf: 2, water: 10, seed: 18, grain: 40, wool: 6, cloth: 6, food: 12 };
// Where each pile sits beside the store, and where materials are stacked beside a building site.
export const PILE = { wood: [0.95, 0.3], stone: [1.05, -0.5], thatch: [-0.35, 0.95], food: [0, 0.15], water: [-0.9, 0.45], sheaf: [1.3, 1.0] };
export const pileAt = (b) => (b.ends ? [b.ends[0][0] + (b.var ? 0.6 : 0), b.ends[0][1] + (b.var ? 0 : 0.6)] : [b.x + b.w + 0.42, b.z + b.d - 0.25]);      // (a bridge's: on its near bank)
// Where one heap of the village's goods lies: PILE is laid out for a yard in front of the storehouse, the far side from
// it being +z; a yard on another side of it (v.yr: 1 to the right, 2 behind, 3 to the left) turns the layout with it.
// The goods yard's own frame: a runs along the storehouse wall, b runs out from it, on whichever side the yard was laid.
export const yardAt = (v, a, b) => { const r = v.yr || 0; return r === 1 ? [v.sx + b, v.sz - a] : r === 2 ? [v.sx - a, v.sz - b] : r === 3 ? [v.sx - b, v.sz + a] : [v.sx + a, v.sz + b]; };
export const yardAlong = (v) => [[1, 0], [0, -1], [-1, 0], [0, 1]][v.yr || 0];
export const yardSpot = (v, o, dx = 0, dz = 0) => yardAt(v, o[0] + dx, o[1] + 0.3 + dz);
const SURPLUS = { wood: 2.2, thatch: 1.5, stone: 0.8, wool: 0.4, cloth: 0.3, tools: 0.6, bread: 20, grain: 150, meat: 10, fish: 10, berries: 6, ore: 0.3 };

export function installWork(C) {
  const { S, T, FX, emit, nm, calendar, village, think, like, plan, note, gripe, building, settle } = C, L = S.land, N = S.N, aniById = C.aniById;
  const { X0: BX0, Z0: BZ0, W: BW, H: BH, X1: BX1, Z1: BZ1 } = C.T, IX = (x, z) => (z - BZ0) * BW + x - BX0;      // (build 67: the land's box, world.js boxOf)
  const item = (id) => S.items.find((x) => x.id === id), node = (id) => S.nodes.find((x) => x.id === id);
  const unitem = (it) => { S.items.splice(S.items.indexOf(it), 1); C.treeRev++; };
  const learn = (p, skill, cat, hours) => { if (skill) p.skill[skill] = Math.min(10, p.skill[skill] + hours * 0.006 * (0.6 + 0.8 * p.g.wit) * (1 - p.skill[skill] / 12)); p.work[cat] = (p.work[cat] || 0) + hours; };
  // How fast this person works: skill, a decent tool and whole arms all count.
  const pace = (v, p, skill) => { let f = 0.7 + 0.07 * (skill ? p.skill[skill] : 3); if (v.stock.tools >= 1) { f *= 1.35; if (v.starTools > 0) { v.starTools = Math.max(0, v.starTools - 0.0001); v.stock.tools = Math.max(0, v.stock.tools - 0.00005); } else v.stock.tools = Math.max(0, v.stock.tools - 0.0001); } else gripe(p, 'tools', 0.02); if (p.marks.includes('arm') || p.marks.includes('hand')) f *= 0.75; return f; };
  const quick = (v, p, skill, secs) => Math.round(secs / pace(v, p, skill));
  const mishap = (p, skill, base) => chance(S, base * (1.3 - 0.1 * p.skill[skill]) * (p.need.rest < 0.25 ? 2 : 1));
  const spot = (v, res) => yardSpot(v, PILE[res] || PILE.food);
  const whose = (b) => { const o = C.living(b.owner); return o ? `${o.name}'s ${b.kind}` : `the ${b.kind}`; };
  // (build 69) a team step of a second work (a haul on ropes, a heave): the line stands out from the front of the work, two
  // abreast along the ropes, each at the next place free; and more hands are wanted at it than at a plain step
  const TEAM = { haul: 6, heave: 8 };
  function ropeAt(b, p) {
    const on = new Set(); for (const q of S.people) if (q !== p && !q.gone && q.task && q.task.k === 'build' && q.task.j === b.id) { const st = q.task.steps.find((x) => x[0] === 'fx' && x[1] === 'rope'); if (st) on.add(st[3]); }
    let i = 0; while (on.has(i) && i < 11) i++;
    return [i, b.x + b.w / 2 + (i % 2 ? 0.42 : -0.42), b.z + b.d + 0.9 + Math.floor(i / 2) * 0.7];
  }
  // (build 62) whose household, still under canvas in a village past its first roofs, a hut is for ('' if none)
  const rockNear = (v) => S.nodes.some((o) => o.type === 'rock' && o.n > 0 && Math.abs(o.x - v.x) < 62 && Math.abs(o.z - v.z) < 62 && !C.taboo(v, 'mine', o.x, o.z));
  const canvasOf = (b, v) => { if (!(S.gen >= 2) || !C.developed(v)) return ''; const o = C.living(b.owner), h = o && o.village === v.id && C.home(o); return h && h.kind === 'tent' ? `${o.name}'s household` : ''; };      // (build 65.1: one gone to a new village is not this village's household under canvas)
  const bed = (b, i) => [b.x + (i % b.w) + 0.5, b.z + Math.floor(i / b.w) % b.d + 0.6];
  Object.assign(C, { learn, quick, yardAt: (v, a, b) => yardAt(v, a, b), yardAlong });

  // --- what needs doing: plain facts anyone in the village can see ------------------
  function postJobs(v) {
    const J = [], st = v.stock, pop = Math.max(1, v.pop), c = C.sun(), doy = c.doy, h = c.h, dark = c.dark, W = S.weather, day = calendar().day;
    const add = (k, prio, x, z, label, o = {}) => J.push({ k, prio, x, z, label, n: 1, ...o });
    const lack = { wood: 0, stone: 0, thatch: 0 }, keep = fireKeep(v), spareOf = (res) => st[res] - (res === 'wood' ? keep : 0); let fields = 0;
    // (build 57) a standing hut being roofed again (b.re: town.js roofs): its own two steps, their goods carried to it first
    const reroofJobs = (b) => {
      const r = b.re, step = stepsOf(r)[r.step], now = needBy(r, r.step), all = needOf(r), name = whose(b); let short = false;
      for (const res in all) {
        const want = all[res] - (r.got[res] || 0); if (want <= 0) continue;
        const urgent = (now[res] || 0) > (r.got[res] || 0); if (urgent) short = true; lack[res] += want;
        if (spareOf(res) >= 1) add('supply', urgent ? 0.86 : 0.58, b.x, b.z, `carry ${res} to ${name}`, { id: b.id, re: 1, key: b.id + res, res, n: Math.min(3, Math.ceil(want / CAP[res])), light: res === 'thatch', owner: b.owner, gripe: r.gripe, why: urgent ? `the new roof of ${name} cannot go on without ${res}` : `the new roof of ${name} will need ${res} soon` });
      }
      if (!short) add('build', 0.86, b.x + b.w / 2, b.z + b.d, `${step[0]}: ${name}`, { id: b.id, re: 1, n: 2, skill: 'build', owner: b.owner, gripe: r.gripe, why: r.step ? `the old thatch is off ${name}` : `${name} is to have a new roof` });
    };
    for (const b of S.buildings) {
      if (b.v !== v.id) continue; if (b.kind === 'field') fields++; if (b.prog >= 1) { if (b.re) reroofJobs(b); continue; }
      if (b.gave) { for (const res of ['stone', 'wood', 'thatch']) { const n = Math.floor(loose(b, res)); if (n >= 1) add('salvage', 0.42, b.x, b.z, `carry ${res} back from the ${b.kind} given up`, { id: b.id, key: b.id + 's' + res, res, n: Math.min(2, Math.ceil(n / CAP[res])), light: res === 'thatch', why: `${num(n)} ${res} ${n === 1 ? 'lies' : 'lie'} at the ${b.kind} ${v.name} gave up on` }); } continue; }
      // (build 62, the second land) no stone to be had for the hearthstone: none put by, and none left to break within reach
      if (S.gen >= 2 && b.kind === 'hut' && !b.clay && b.step >= 5 && (b.got.stone || 0) + st.stone < 3 && !rockNear(v)) { b.clay = S.t; b.cw = `no stone was left to break within reach of ${v.name}`; C.buildRev++; }
      const def = BUILD[b.kind], step = stepsOf(b)[b.step], now = needBy(b, b.step), all = needOf(b), name = whose(b); let short = false;
      // (build 62, the second land) a house for a household still under canvas in a village past its first roofs comes first
      const canvas = b.kind === 'hut' && canvasOf(b, v);
      // (build 65, the second land: a common work is carried to below every need and above a monument or shingles, and is
      // everyone's; its households' shares are carried by their own, works.js, not from the yard)
      const common = def.common ? 1 : 0;
      for (const res in all) {
        const want = all[res] - (b.got[res] || 0); if (want <= 0) continue;
        const urgent = (now[res] || 0) > (b.got[res] || 0); if (urgent) short = true; if (res === 'share') continue; lack[res] += want;
        if (spareOf(res) >= 1) add('supply', common ? (urgent ? 0.72 : 0.5) : canvas ? (urgent ? 0.93 : 0.8) : urgent ? 0.88 : 0.6, b.x, b.z, `carry ${res} to ${name}`, { id: b.id, key: b.id + res, res, n: Math.min(3, Math.ceil(want / CAP[res])), light: res === 'thatch', owner: b.owner, gripe: b.gripe, ...(common ? { common } : {}), why: canvas ? `${canvas} still sleeps under canvas, and ${name} ${urgent ? `cannot go on without ${res}` : `will need ${res} soon`}` : urgent ? `${name} cannot go on without ${res}` : `${name} will need ${res} soon` });
      }
      if (!short) add('build', b.kind === 'hearth' ? 1.4 : b.kind === 'tent' ? 1.15 : canvas ? 0.95 : common ? (TEAM[step[3]] ? 0.86 : 0.8) : 0.92, b.x + def.w / 2, b.z + def.d, b.kind === 'hearth' ? 'ring the fire with stones' : `${step[0]}: ${name}`, { id: b.id, n: TEAM[step[3]] || (def.w * def.d >= 6 ? 4 : def.w * def.d >= 4 ? 3 : 2), skill: b.kind === 'field' ? 'farm' : 'build', owner: b.owner, gripe: b.gripe, ...(common ? { common } : {}), why: (canvas ? `${canvas} still sleeps under canvas, and ${name} is ready for the next stage` : `${name} is ready for the next stage`) + (b.clay && b.step === 6 ? `, with a clay hearth: ${b.cw}` : '') });
    }
    // (build 62, the second land) tents: one nobody sleeps in struck and rolled up; one worn thin patched
    if (S.gen >= 2) for (const b of S.buildings) {
      if (b.v !== v.id || b.kind !== 'tent' || b.prog < 1) continue; const name = whose(b).replace(/'s tent$/, "'s old tent").replace(/^the tent$/, 'the old tent');
      if (b.strike) add('strike', 0.62, b.x + 1, b.z + 2.4, `strike ${name}`, { id: b.id, adult: true, why: b.sw || 'nobody sleeps in it any more' });
      else if (!b.patch && (S.t - b.t) >= TENT.PATCH * DAY && C.dwellers(b)) add('patch', 0.55, b.x + 1, b.z + 2.4, `patch ${whose(b)}`, { id: b.id, adult: true, why: `the canvas of ${whose(b)} has sagged and worn thin in ${num(Math.floor((S.t - b.t) / DAY))} days` });
    }
    // wood: what the fire will eat before long, plus what the builders are waiting on
    let pending = 0;
    for (const it of S.items) {
      if (it.v !== v.id) continue;
      if (it.type === 'trunk') { pending += it.stage < 2 ? it.n0 : it.n; if (it.stage < 2) { if (!(it.res > S.t)) add('dress', 0.8, it.x, it.z, it.stage ? 'cut the trunk into logs' : 'limb the felled tree', { id: it.id, skill: 'wood', adult: true, why: 'a felled tree is lying where it dropped' }); } else if (it.n > 0) add('logs', 0.82, it.x, it.z, 'carry logs in', { id: it.id, n: Math.min(3, it.n), adult: true, why: `${it.n} cut logs are lying in the wood` }); }
      else if (it.type === 'carcass' && !(it.res > S.t)) add('meat', 0.9, it.x, it.z, it.stage ? 'bring in the meat' : 'butcher the deer', { id: it.id, n: it.stage ? 2 : 1, skill: 'hunt', adult: true, why: 'meat is lying out and will spoil' });
    }
    // (the woodpile is "down to" a figure only when that is short of what the fire wants laid by for the season; a pile
    // that would see the fire through, and is short only of what the building wants as well, is said as it is: "at")
    const fire = C.woodFor(), wantWood = fire + lack.wood, have = st.wood + pending;
    if (have < wantWood) add('fell', clamp(0.34 + 0.62 * (1 - have / wantWood)), v.x, v.z, 'fell a tree', { n: 1 + Math.ceil(pop / 8), skill: 'wood', adult: true, why: lack.wood > st.wood ? 'the builders are waiting on timber' : `the woodpile is ${st.wood < fire ? 'down to' : 'at'} ${Math.floor(st.wood)}` });
    if (S.gen >= 2) C.farJobs(v, add, have, wantWood);                 // (build 60: wood from past the rim, the camp there)
    if (have < wantWood && (v.deadwood ?? 8) >= 1) add('sticks', clamp(0.3 + 0.5 * (1 - have / wantWood)), v.x, v.z, 'gather firewood', { n: 2, light: true, why: 'there is dead wood lying under the trees for the taking' });
    const wantStone = 2 + lack.stone + (v.pave ? 3 : 0); if (st.stone < wantStone) add('quarry', clamp(0.3 + 0.5 * (1 - st.stone / wantStone)), v.x, v.z, 'break stone', { res: 'rock', n: 1 + Math.ceil(pop / 10), skill: 'mine', adult: true, why: lack.stone ? 'the builders are waiting on stone' : 'there is no stone put by' });
    if (lack.thatch > st.thatch) add('reeds', clamp(0.4 + 0.5 * (1 - st.thatch / lack.thatch)), v.x, v.z, 'cut reeds for thatch', { n: 2, light: true, why: 'a roof is waiting on thatch' });
    if (v.has.smithy && st.tools < pop * 0.4 && st.ore < 3) add('quarry', 0.45, v.x, v.z, 'dig ore for the smithy', { res: 'ore', key: 'ore', skill: 'mine', adult: true, why: 'the smithy has nothing to work' });
    if (st.water < Math.max(8, pop)) add('water', st.water < 2 ? 0.95 : 0.6, v.sx, v.sz, 'fetch water', { n: st.water < 2 ? 2 : 1, light: true, why: st.water < 2 ? 'the water jar is dry' : 'the water jar is low' });
    // food: a store is never full enough with a winter ahead
    const days = C.foodDays(v), fp = clamp(1.12 - days / 110, 0.2, 1.05), fwhy = days < 12 ? 'the store will not last the fortnight' : days < 60 ? 'the store is thinner than I like' : 'there is a winter to lay in for';
    if (doy >= 75 && doy <= 215) add('forage', fp * 0.95, v.x, v.z, 'gather berries', { n: 3, light: true, why: fwhy });
    const river = v.fishery ?? 1; add('fish', fp * (W.base < 1 ? 0.6 : 0.85) * (0.45 + 0.55 * river), v.x, v.z, 'fish', { n: 1 + Math.ceil(pop / 8), skill: 'fish', light: true, why: river < 0.3 ? `the pools are nearly fished out, but ${fwhy}` : fwhy });
    // Hunters leave a thin herd to breed, and leave it alone while the does are dropping their fawns, unless the village is starving.
    let herd = 0; for (const a of S.animals) if (a.type === 'deer' && !a.gone && Math.abs(a.x - v.x) < 60 && Math.abs(a.z - v.z) < 60) herd++;
    v.herd = herd; if ((herd >= 8 && !(doy >= 40 && doy <= 110)) || (herd && days < 6)) add('hunt', fp * 0.8, v.x, v.z, 'hunt deer', { n: herd >= 12 ? 2 : 1, skill: 'hunt', adult: true, why: herd < 6 ? 'the herd is thin, but we are starving' : fwhy });
    for (const b of S.buildings) {
      if (b.v !== v.id || b.prog < 1) continue; const cx = b.x + b.w / 2, cz = b.z + b.d / 2;
      if (b.kind === 'field') {
        const busy = S.people.some((q) => q.task && q.task.j === b.id && (q.task.k === 'sow' || q.task.k === 'reap')); if (!busy) b.next = b.stage === 'ripe' ? b.reaped : b.sown;
        // (with no seed corn put by, the seed comes from the grain in the store: build 34. Until then a village with no seed
        // sowed only when it held more than sixty measures of grain a head, so one founded with none, and never that well
        // off, never sowed at all: Sunby's fourteen fields lay fallow for eight years while it went hungry every ten days
        // and lived on its neighbours' gifts. Now it sows from its grain while it is not going hungry; one going hungry
        // eats it.)
        const seedless = st.seed < 6 && st.grain >= 6 && st.grain <= pop * 60 && !v.cond.famine;
        if (b.stage === 'fallow' && (doy >= 345 || doy <= 90) && (st.seed >= 6 || st.grain > pop * 60 || seedless)) add('sow', 0.9, cx, cz, 'sow the field', { id: b.id, n: 2, skill: 'farm', why: seedless ? 'it is sowing time and the ground is ready; with no seed corn put by, the seed must come from the grain' : 'it is sowing time and the ground is ready' });
        else if (b.stage === 'grow' && b.weeds > 0.3) add('weed', 0.45 + 0.3 * b.weeds, cx, cz, 'hoe the weeds', { id: b.id, light: true, skill: 'farm', why: 'the weeds are getting ahead of the corn' });
        else if (b.stage === 'ripe') add('reap', 0.97, cx, cz, 'bring in the harvest', { id: b.id, n: 3, skill: 'farm', light: true, why: 'the corn is ripe and will not wait' });
        if (b.sheaves >= 1) add('sheaves', 0.9, cx, cz, 'carry the sheaves in', { id: b.id, key: b.id + 's', n: 2, light: true, why: 'sheaves are standing in the field' });
      } else if (b.kind === 'oven' && st.grain >= 40 && st.bread < pop * 6 && spareOf('wood') >= 1) add('bake', 0.62, b.x, b.z, 'bake bread', { id: b.id, skill: 'cook', why: 'there is corn in the store and no bread' });
      else if (b.kind === 'smithy' && st.ore >= 1 && spareOf('wood') >= 1 && st.tools < pop * 0.5) add('smith', 0.5, b.x, b.z, 'forge tools', { id: b.id, skill: 'craft', night: true, adult: true, why: 'the tools are wearing out' });
      else if (b.kind === 'loom' && (st.wool >= 2 || st.cloth >= 2) && st.coats < 2 + S.people.filter((p) => p.village === v.id && p.age >= WALKS && p.coat <= 0).length) add('weave', 0.5, b.x, b.z, 'weave cloth', { id: b.id, skill: 'craft', night: true, why: 'there is wool, and people without coats' });
    }
    // (build 40) sky-iron set down at the smithy, or at the fire where there is none, waits for the best hands to work it
    // (build 57) a fallen star's lump that its finder could not free (a child, or called away, or dead), for a grown-up
    // to dig out, from where the digging got to (town.js C.starSteps)
    for (const o of S.nodes) if (o.star && o.hand && o.v === v.id && !C.starDigger(o)) add('stardig', 0.9, o.x, o.z, 'dig out the sky-iron', { id: o.id, adult: true, why: o.dug ? 'the sky-iron lies half dug out where the star fell' : 'the sky-iron lies where the star fell, half buried' });
    if (st.star >= 1) { const f = C.forge(v); add('starwork', 0.95, f.x, f.z, 'work the sky-iron', { skill: 'craft', adult: true, night: true, why: `a lump of sky-iron lies at ${f.smithy ? 'the smithy' : 'the fire'}, and wants working` }); }
    const from = fireFrom(v);
    if (v.has.hearth && st.meat + st.fish + st.grain >= 3 && st.stew < pop * 0.8 && h > c.up - 0.3 && h < Math.min(c.down + 1.5, 21) && (v.fuel >= 1 || (h > from ? st.wood : spareOf('wood')) >= 1)) add('cook', st.stew < 1 ? 0.93 : 0.7, v.x, v.z, 'cook a pot', { n: 1 + Math.floor(pop / 15), skill: 'cook', why: st.stew < 1 ? 'the pot is empty and people will be hungry' : 'the pot is nearly empty' });
    if (st.sheaf >= 1) add('thresh', st.grain < pop * 30 ? 0.9 : 0.55, v.sx, v.sz, 'thresh the corn', { n: 2, light: true, skill: 'farm', why: 'the sheaves are in and the corn is still in the ear' });
    if (doy >= 45 && doy <= 100 && S.animals.some((a) => a.type === 'sheep' && a.v === v.id && !a.shorn && !a.gone)) add('shear', 0.6, v.px, v.pz, 'shear the sheep', { skill: 'herd', light: true, why: 'the fleeces are ready to come off' });
    // (the fire is fed from the evening (an hour and a half before sunset, or at dusk in a village short of wood: fireFrom)
    // until the day's work stops at the late hour (decide; the job stands until half past ten, and a gathering's fire is fed
    // to its end: C.gatherFire), and through a cold day as well, but by day only with wood beyond what tonight's fire must
    // have: a village short of wood keeps it for the dark, see fireKeep)
    if (v.has.hearth && v.fuel < fireLow() && st.wood >= 1 && ((h > from && h < 22.5) || (W.temp < 8 && h > c.up - 0.5 && h < 22.5 && spareOf('wood') >= 1))) add('stoke', 0.95, v.x, v.z, 'feed the fire', { light: true, night: true, why: fireWhy(v) });
    for (const b of S.bodies) if (b.v === v.id && !b.held) add('bury', 0.97, b.x, b.z, `bury ${C.anyone(b.id)?.name ?? 'the dead'}`, { id: b.id, adult: true, why: 'the dead cannot be left lying' });
    for (const p of S.people) if (p.village === v.id && !p.gone && (p.sick?.sev > 0.3 || p.wounds.some((w) => w.sev > 0.35)) && !p.sick?.tended && p.tended !== day) add('heal', 0.7, p.x, p.z, `tend ${p.name}`, { id: p.id, skill: 'heal', night: true, adult: true, why: `${p.name} is in a bad way` });
    // (at war, and raided in it, a village keeps watch over its store by night: see war, town.js)
    const foe = dark && !(v.alert > S.t) ? C.foeOf(v) : null;
    if (foe) add('guard', 0.7, v.sx + 1.2, v.sz + 1.6, 'keep watch over the store', { n: 1, night: true, adult: true, foe: foe.id, why: `we are at war with ${foe.name}, and their people have taken food from our store by night` });
    else if ((v.alert > S.t || v.customs.some((cu) => cu.k === 'watch')) && dark) { const t = C.built(v, 'tower')[0]; add('guard', v.alert > S.t ? 0.8 : 0.45, t ? t.x + 0.5 : v.px, t ? t.z + 1.6 : v.pz + 2.5, 'keep watch', { n: v.alert > S.t ? 2 : 1, night: true, adult: true, why: v.alert > S.t ? 'the wolves may come back tonight' : 'a watch is always kept' }); }
    for (const f of S.fires) if (dist(f.x, f.z, v.x, v.z) < 26) { add('douse', 1.25, f.x, f.z, 'fight the fire', { n: 5, night: true, light: true, why: `it is close to ${v.name}` }); break; }
    // (a lesson is given out of doors by the fire: not in rain, snow or a storm, when nobody sits out in it; see leisure)
    if (h > 9 && h < 15 && v.taught !== day && W.kind === 'clear' && S.people.some((p) => p.village === v.id && p.age >= 4 && p.age < ADULT)) add('teach', 0.36, v.x, v.z, 'teach the children', { skill: 'lore', adult: true, why: 'the children should learn something today' });
    // streets: stone on the busiest paths when there is some to spare and daylight to work by; a light beside them; and somebody to light it at dusk
    if (v.pave && !dark && st.stone >= 1 + lack.stone) add('pave', 0.42, v.pave.x, v.pave.z, v.pave.level > 1 ? 'cobble the road' : 'lay gravel on the path', { skill: 'build', adult: true, why: v.pave.level > 1 ? 'gravel washes out, and we can dress stone now' : 'the path is mud every time it rains' });
    if (v.lampAt && !dark && spareOf('wood') >= 1 + lack.wood) add('lamp', 0.46, v.lampAt.x, v.lampAt.z, v.lampAt.kind ? 'hang a lantern by the road' : 'set a torch by the path', { adult: true, why: 'the way home is black dark after sunset' });
    if (v.fuel > 0 && h > c.down - 0.3 && h < 23 && S.lamps.some((l) => l.v === v.id && !l.lit && !(l.res > S.t))) add('light', 0.86, v.x, v.z, 'light the lamps', { light: true, night: true, why: 'it is getting dark' });
    if (v.plantDue > 0 || (v.treesNear < 25 && doy < 180)) add('plant', 0.34, v.x, v.z, 'plant a sapling', { light: true, why: v.plantDue > 0 ? 'a sapling is owed for a child born' : 'the wood is getting thin' });
    for (const u of S.villages) {
      if (u.id === v.id || u.pop < 1) continue; const r = v.rel[u.id] ?? 0;
      if (u.cond.famine && days > 40 && r > -0.2 && !v.cond.famine) { if (C.giftOpen(v, u)) add('gift', 0.7, v.x, v.z, `carry food to hungry ${u.name}`, { id: u.id, adult: true, why: `${u.name} is starving and we are not` }); }      // (only while some is still wanted: see giftOpen)
      else if (r > -0.25 && (day % 20 === v.id % 20 || C.marketDay(u)) && tradeGoods(v, u)) add('trade', 0.42, v.x, v.z, `carry goods to ${u.name}`, { id: u.id, adult: true, why: tradeWhy(v, u, tradeGoods(v, u)) });
      else if (r < -0.45 && v.cond.famine && C.foodOf(u) > 200 && dark && !C.warned(v, u)) add('raid', 0.75, v.x, v.z, `take food from ${u.name}`, { id: u.id, night: true, adult: true, why: 'we are starving and they are not' });
    }
    // An offer of peace (build 33): at war, with no raid or blow between the two for thirty days, by daylight, not going
    // hungry and with food to spare (forty days' food once a load has gone), and nobody already on the way with one.
    for (const w of S.wars || []) {
      if (w.t1 || (w.a !== v.id && w.b !== v.id) || dark || v.cond.famine || S.t - w.last < 30 * DAY) continue;
      const u = village(w.a === v.id ? w.b : w.a); if (!u || u.pop < 1 || !spare(v)) continue;
      if (S.people.some((q) => !q.gone && q.task && q.task.k === 'peace' && q.task.j === u.id)) continue;
      add('peace', 0.66, v.x, v.z, `carry food to ${u.name} as an offer of peace`, { id: u.id, adult: true, why: `we are at war with ${u.name}, there has been no raid or blow between us for a month, and we have food to spare` });
    }
    C.worksJobs(v, add); C.mootJobs(v, add);                                                 // (build 65, the second land: shares, kin gifts, the keeping: works.js)
    v.jobs = J; v.jobsAt = S.ms;
  }
  C.postJobs = postJobs;

  // --- (build 58) a site given up ------------------------------------------------------------------------------------------
  // The owner's rule: if people stop sending resources for a long time, a building fails and decays. b.last is when the
  // site last had anything (a load delivered, an hour of work); a site with nothing for GIVE_UP is given up by its
  // village, with the reason as it stands that morning (what the step waits on, and what the village had to spare of
  // it), said in a line. Thirty days: in four lived years of four worlds (two of each land) no site that was finished
  // ever went longer than a day without a load or an hour's work, so thirty is far past any honest wait, a whole
  // winter month included, and still short of a season. A site from before build 58 has no b.last: its count begins
  // the first morning it is seen, so no wait it had before is claimed.
  // Then it decays, a step every DECAY: the last step done falls in (the wood and thatch in it rot; its stone lies loose),
  // loose wood and thatch weather away by half, and when nothing is left standing the ground is bare again (razed: a
  // later plan may mark it). Until then anyone may carry the loose stuff home (salvage). b.gave = { t, e, why, step:
  // steps done when given up, fell: steps fallen since, rot: { wood, thatch } weathered away, took: { res: n } salvaged,
  // next: when the next step falls }.
  const cap1 = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const GIVE_UP = 30 * DAY, DECAY = 7 * DAY, DECAYS = new Set(['wood', 'thatch']);
  const used = (b, res) => (b.step > 0 ? needBy(b, b.step - 1)[res] || 0 : 0);
  const loose = (b, res) => Math.max(0, (b.got[res] || 0) - used(b, res));
  C.siteLoose = loose;
  C.sitesDaily = (v) => {
    for (const b of S.buildings.slice()) {
      if (b.v !== v.id || b.prog >= 1 || b.kind === 'hearth') continue;
      if (b.last == null) { b.last = S.t; continue; }
      if (!b.gave) { if (S.t - b.last >= GIVE_UP) C.giveUp(v, b); }
      else if (S.t >= b.gave.next) C.siteDecay(v, b);
    }
  };
  C.giveUp = (v, b) => {
    const def = { steps: stepsOf(b) }, need = needBy(b, b.step), days = Math.floor((S.t - b.last) / DAY), st = v.stock;
    const short = Object.keys(need).filter((r) => (b.got[r] || 0) < need[r]).sort((x, y) => (need[y] - (b.got[y] || 0)) - (need[x] - (b.got[x] || 0)) || (x < y ? -1 : 1));
    let why, res = '', want = 0, spare = 0;
    if (!v.pop) why = `nobody was left in ${v.name} to build it`;
    else if (short.length) {
      res = short[0]; want = need[res] - (b.got[res] || 0); spare = Math.max(0, Math.floor((st[res] || 0) - (res === 'wood' ? fireKeep(v) : 0)));
      why = `no ${res} came for ${days} days, and ${spare < 1 ? `${v.name} had none to spare` : spare < want ? `${v.name} had only ${num(spare)} to spare of the ${num(want)} it wanted` : `nobody carried the ${num(want)} it wanted, though ${v.name} had ${num(spare)} to spare`}`;
    } else why = `nobody worked on it for ${days} days`;
    if (res === 'share') why = C.shareWhy(v, b, days);                    // (build 65: a common work's last step, each household's share: works.js)
    const o = C.living(b.owner), was = C.anyone(b.owner), cx = b.x + b.w / 2, cz = b.z + b.d / 2, name = was ? `${was.name}'s ${b.kind}` : `the ${b.kind}`;
    const e = emit('giveup', `${v.name} gave up on ${name}${b.step ? ` with ${num(b.step)} of its ${num(def.steps.length)} steps done` : ' before it was begun'}: ${why}.`, { who: o ? [o.id] : [], v: v.id, x: cx, z: cz, because: [b.ev], w: 1, d: { b: b.id, days, res, want, spare, step: b.step } });
    b.gave = { t: S.t, e: e.id ?? e, why, step: b.step, fell: 0, rot: { wood: 0, thatch: 0 }, took: {}, next: S.t + DECAY };
    b.work = 0; b.prog = b.step / def.steps.length;
    for (const p of S.people) if (p.proj === b.id) { p.proj = 0; if (!p.gone && p.village === v.id) note(p, `We gave up on ${o === p ? `my ${b.kind}` : name}: ${why}.`); }
    C.sky('giveup', cx, cz); C.buildRev++; C.treeRev++;
    if (v.pop) C.postJobs(v);
    return e;
  };
  C.siteDecay = (v, b) => {
    const def = { steps: stepsOf(b) }, g = b.gave, cx = b.x + b.w / 2, cz = b.z + b.d / 2, rot = {}, o = C.anyone(b.owner), name = o ? `${o.name}'s ${b.kind}` : `the ${b.kind}`;
    for (const r of DECAYS) { const n = Math.ceil(loose(b, r) / 2); if (n > 0) { b.got[r] -= n; g.rot[r] += n; rot[r] = n; } }
    if (b.step > 0) {
      b.step--; g.fell++; const m = def.steps[b.step][2];
      for (const r in m) if (DECAYS.has(r)) { b.got[r] = Math.max(0, (b.got[r] || 0) - m[r]); g.rot[r] += m[r]; rot[r] = (rot[r] || 0) + m[r]; }
      b.prog = b.step / def.steps.length; g.next = S.t + DECAY; C.buildRev++; C.treeRev++;
      for (let dz = 0; dz < b.d; dz++) for (let dx = 0; dx < b.w; dx++) C.dirty.add(IX(b.x + dx, (b.z + dz)));
      const left = ['stone', 'wood', 'thatch'].map((r) => [r, Math.floor(loose(b, r))]).filter((x) => x[1] >= 1).map(([r, n]) => `${num(n)} ${r}`);
      const e = emit('decay', `At ${name}, given up by ${v.name}, what was done of "${def.steps[b.step][0]}" fell in${b.step ? `; ${num(b.step)} of its ${num(def.steps.length)} steps still ${b.step === 1 ? 'stands' : 'stand'}` : ': nothing of it stands now'}${left.length ? `. ${left.join(' and ')} lie loose for the taking` : ''}.`, { v: v.id, x: cx, z: cz, because: [g.e], w: 0, d: { b: b.id, step: b.step, rot } });
      C.sky('decay', cx, cz); return e;
    }
    const left = ['stone', 'wood', 'thatch'].map((r) => [r, Math.floor(loose(b, r))]).filter((x) => x[1] >= 1);
    const e = emit('decay', `${cap1(name)}, given up by ${v.name}, is gone; the ground is bare again${left.length ? `, and the ${left.map(([r, n]) => `${num(n)} ${r}`).join(' and ')} left lying there went with it` : ''}.`, { v: v.id, x: cx, z: cz, because: [g.e], w: 0, d: { b: b.id, step: -1, gone: true } });
    C.sky('decay', cx, cz); C.razed(b); return e;
  };
  FX.salvage = (p, id, res) => { const b = building(id); if (!b || !b.gave) return false; const k = Math.min(CAP[res] || 1, Math.floor(loose(b, res))); if (k < 1) return false; b.got[res] -= k; b.gave.took[res] = (b.gave.took[res] || 0) + k; p.carry = [res, k]; C.treeRev++; learn(p, null, 'haul', 0.1); };
  // --- food for a starving neighbour ---------------------------------------------------------
  // A village's hunger is over once its store holds more than ten days' food when it is looked at, at the morning round
  // (05:00, see townDaily). What a starving village still wants is that: ten days' food at the next round, and what its
  // people will eat until then, less what it has and what is already on its way to it: carried by somebody on a gift
  // trip, or about to be taken from a store for one (a load is forty). (Ten days and no more would keep the hunger topped
  // up and never over: it is eaten into before the round.) A load goes only while some is still wanted, and only from a
  // village that will still have forty days' food once it has gone. (Read from the store, the clock and the plans:
  // nothing drawn at random.)
  const LOAD = 40, RELIEF = 10, toRound = () => ((29 - S.t % 24) % 24) || 24;      // (hours to the next 05:00)
  function onTheWay(u, but = null) {
    let n = 0;
    for (const q of S.people) {
      const t = q.task; if (q === but || q.gone || !t || t.k !== 'gift' || t.j !== u.id) continue;
      let gave = -1, take = -1; for (let i = 0; i < t.steps.length; i++) { const s = t.steps[i]; if (s[0] === 'fx' && s[1] === 'gift') gave = i; else if (s[0] === 'fx' && s[1] === 'takeFood') take = i; }
      if (gave < 0 || t.i > gave) continue;                                  // (given already: on the way home)
      n += q.carry && q.carry[0] === 'bread' ? q.carry[1] : t.i <= take ? LOAD : 0;
    }
    return n;
  }
  const wanted = (u, but = null) => (RELIEF + toRound() / 24) * C.eaters(u) * 3.05 - C.foodOf(u) - onTheWay(u, but);
  const spare = (v) => (C.foodOf(v) - LOAD) / (C.eaters(v) * 3.05) > 40;
  C.giftOpen = (v, u, but = null) => !!u && !!u.cond.famine && !v.cond.famine && spare(v) && wanted(u, but) > 0;
  // What the fire must have kept for it at the store, whatever else is waiting on wood: two logs for tonight's fire (a log
  // burns six hours: one lit at dusk, and one to keep it in), and one more while the village has a gathering to come or
  // under way. Builders, the oven, the forge and one setting a lamp take only what is above it, and so does a fire lit by
  // day (to cook, or on a cold day); from the evening (fireFrom) the fire burns it. (Lighting the lamps takes no wood from
  // the store: see FX.lit.) (Read from the store and the gathering: nothing drawn at random.)
  function fireKeep(v) { return v.has.hearth ? 2 + (v.gather && v.gather.until > S.t ? 1 : 0) : 0; }
  // The hour of the day from which the evening fire may burn the wood kept for it, and a cold fire be lit with it for the
  // pot: an hour and a half before sunset where the store holds a whole log beyond the keep (the test every other take of
  // wood is held to: a part of a log cannot be taken, FX.take); where it holds no more, at dusk (a fifth of an hour after
  // sunset, before the dark at half an hour), or from an hour before a gathering due today if that is sooner (its fire is
  // fed from then, C.gatherFire; a gathering begins at five, so this is four o'clock, before any dusk of the year). Lit
  // earlier, the last of a village's wood would burn away in daylight and leave the dark, and the gathering, cold, though
  // the wood was in the store that afternoon. (Read from the store, the clock and the gathering: nothing drawn at random.)
  function fireFrom(v) {
    const c = C.sun(); if (v.stock.wood - fireKeep(v) >= 1) return c.down - 1.5;
    const g = v.gather, dusk = c.down + 0.3; return g && g.until > S.t ? Math.min(dusk, g.at - (S.t - c.h) - 1) : dusk;
  }
  // How low the fire may burn before it wants feeding: to 1.2 hours of fuel; but in the hour and a half before the day's
  // work stops (the late hour, as decide has it), to enough to last until half past ten, when the job stands down. Nobody
  // takes up a job after the late hour, so a fire left to burn out after it would leave the evening cold with the wood kept
  // for it still at the store. (Read from the fire and the clock: nothing drawn at random.)
  function fireLow() { const c = C.sun(), h = c.h, lateAt = Math.max(c.down + 1.5, 20.5); return h >= lateAt - 1.5 && h < lateAt ? Math.max(1.2, 22.5 - h) : 1.2; }
  // The reason for feeding it, as it is when weighed: out, burning low (under 1.2 hours), or burning but not enough to last
  // the evening (fireLow).
  const fireWhy = (v) => (!(v.fuel > 0) ? 'the fire is out' : v.fuel < 1.2 ? 'the fire is burning low' : 'the fire will not last the evening');
  Object.assign(C, { fireKeep, fireFrom, fireLow, fireWhy });
  const KEPT = 'The wood left at the store is kept for tonight\'s fire.';      // (said when the keep stops a take: wood only)
  // What the fire wants laid by now: a little in summer, more through the autumn, most in winter, and more again in a cold valley.
  C.woodFor = () => { const doy = C.sun().doy, reserve = doy >= 180 && doy < 300 ? 8 + (doy - 180) / 120 * 40 : doy >= 300 || doy < 20 ? 25 : 6; return 4 + (S.weather.base < 8 ? 4 : 1.6) * reserve; };
  // (build 60, the second land: wood is spare only beyond what the fire wants laid by now, C.woodFor, and four)
  const surplus = (v, res) => (v.stock[res] || 0) - 4 - (res === 'wood' && S.gen >= 2 ? C.woodFor() : v.pop * SURPLUS[res]);
  function tradeGoods(v, u) { const give = best(Object.keys(SURPLUS).filter((r) => surplus(v, r) >= 4 && surplus(u, r) < 0), (r) => surplus(v, r)), take = best(Object.keys(SURPLUS).filter((r) => r !== give && surplus(u, r) >= 3 && surplus(v, r) < 0), (r) => surplus(u, r)); return give && take ? [give, take] : null; }
  Object.assign(C, { surplus, SURPLUS });
  // (build 60) why goods go: wood beyond what the fire needs says where it came from, a camp's haul or not
  const tradeWhy = (v, u, g) => {
    if (g[0] !== 'wood' || !(S.gen >= 2)) return 'we have more than we need of one thing and too little of another';
    const cm = (S.far?.camps || []).find((c) => c.v === v.id && (c.home || 0) >= 1 && S.t - c.t0 < YEAR);
    return `${cm ? 'the camp at the far wood brought' : `${v.name} has`} more wood than the fire needs; ${u.name} is short of wood, and has ${g[1]} to spare`;
  };

  // Where on the bank this village goes for water and fish: found once, a few spots spread along the shore. [x, z, waterX, waterZ]
  function shores(v) {
    if (!v.shore) v.shore = [];
    while (v.shore.length < 6 && !v.noShore) {
      const s = T.near(v.x, v.z, 40, (x, z) => { const k = L.kind[IX(x, z)]; return (k === SAND || k === GRASS) && L.occ[IX(x, z)] <= 0 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => T.kindAt(x + a, z + b) === WATER || T.kindAt(x + a, z + b) === SHALLOW) && !v.shore.some((q) => Math.abs(q[0] - x) + Math.abs(q[1] - z) < 3); }, 2);
      if (!s) { v.noShore = true; break; }
      const w = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([a, b]) => T.kindAt(s[0] + a, s[1] + b) <= SHALLOW); v.shore.push([s[0], s[1], s[0] + w[0], s[1] + w[1]]);
    }
    return v.shore;
  }
  // Room on the bank, for one person each: at every place the village goes down to the water, the middle of it and 0.9 m
  // either way along the bank (room for a rod each), a step out towards the water. Whoever draws water, fishes or sits by the water is handed
  // the first of these nobody else holds (C.claim), along the places in the order given. [slot, x, z, water x, water z]
  const bankSlots = (list) => { const out = []; for (const s of list) { const ux = s[2] - s[0], uz = s[3] - s[1]; for (const r of C.row(s[0] + 0.5 + ux * 0.2, s[1] + 0.5 + uz * 0.2, -uz, ux, 0.9, 3, (s[1] * N + s[0]) * 3)) out.push([r[0], r[1], r[2], r[1] + ux, r[2] + uz]); } return out; };
  const toBank = (p, list) => { const s = C.claim(p, 'bank', bankSlots(list)); return s ? { x: s[1], z: s[2], fx: s[3], fz: s[4] } : list.length ? { x: list[0][0] + 0.5, z: list[0][1] + 0.5, fx: list[0][2] + 0.5, fz: list[0][3] + 0.5 } : null; };
  const nearFire = (v, list) => list.slice().sort((a, b) => dist(a[0], a[1], v.x, v.z) - dist(b[0], b[1], v.x, v.z) || a[0] - b[0] || a[1] - b[1]);
  // From in or near the village, down to the landing, the place on the bank nearest the fire, so the way down to the
  // water is one way; the next place along only when there is no room left there. From out in the fields or the wood,
  // wherever on the bank is nearest. A well, once there is one, is closer than any of it.
  C.toWater = (p, v) => toBank(p, nearFire(v, shores(v)));
  C.atWell = (p, w) => { const s = C.claim(p, `well:${w.id}`, C.row(w.x + 0.5, w.z + 1.45, 1, 0, 0.6, 5)); return { x: s ? s[1] : w.x + 0.5, z: s ? s[2] : w.z + 1.45, fx: w.x + 0.5, fz: w.z + 0.5, well: true }; };
  C.waterKnown = (v) => !!C.built(v, 'well')[0] || shores(v).length > 0;      // (whether there is anywhere to drink: waterFor without holding a place)
  C.waterFor = (p, v) => {
    const well = C.built(v, 'well')[0]; if (well) return C.atWell(p, well);
    return dist(p.x, p.z, v.x, v.z) < 20 ? C.toWater(p, v) : toBank(p, shores(v).slice().sort((a, b) => dist(a[0], a[1], p.x, p.z) - dist(b[0], b[1], p.x, p.z) || a[0] - b[0] || a[1] - b[1]));
  };
  // A village fishes from the landing, and from the next places along the bank when there is no room left there, so
  // that one path goes down to the water and not six.
  // (a place on the bank of one's own to fish from, or no fishing: with the bank full, nobody is sent to stand in another's place)
  const fishing = (v, p) => { const ok = nearFire(v, shores(v).filter((s) => !C.taboo(v, 'fish', s[0], s[1]))), s = ok.length ? C.claim(p, 'bank', bankSlots(ok)) : null; return s ? { x: s[1], z: s[2], fx: s[3], fz: s[4] } : null; };
  // The places free time and errands go to. The landing: the place on the bank nearest the fire.
  C.landing = (v) => { let top = null, td = 0; for (const s of shores(v)) { const d = dist(s[0], s[1], v.x, v.z); if (!top || d < td || (d === td && (s[0] - top[0] || s[1] - top[1]) < 0)) { top = s; td = d; } } return top; };
  // A field or a pen is gone into from the side that faces the fire, at the middle of that side; whoever stops there
  // stands along that side, one beside the other.
  C.gateOf = (v, b) => { const fx = v.x + 0.5, fz = v.z + 0.5, cx = b.x + b.w / 2, cz = b.z + b.d / 2, dx = fx - cx, dz = fz - cz; return Math.abs(dx) * b.d > Math.abs(dz) * b.w ? [dx > 0 ? b.x + b.w + 0.4 : b.x - 0.4, cz] : [cx, dz > 0 ? b.z + b.d + 0.4 : b.z - 0.4]; };
  C.gateAt = (p, v, b) => { const g = C.gateOf(v, b), side = g[0] < b.x || g[0] > b.x + b.w, s = C.claim(p, `gate:${b.id}`, C.row(g[0], g[1], side ? 0 : 1, side ? 1 : 0, 0.6, 5)); return s ? [s[1], s[2]] : null; };
  // Where the wood begins: up to three places 14 to 45 m out (past the huts) where a grown tree stands among others, the nearest in
  // their part of the compass, looked at again each month. [x, z, tree x, tree z]
  function woodEdges(v) {
    if (v.edges && S.t - v.edgesAt < 30 * DAY) return v.edges;
    const fx = v.x + 0.5, fz = v.z + 0.5, grown = S.trees.filter((t) => !t.stump && !t.dead && t.age >= 10 && Math.abs(t.x - fx) < 46 && Math.abs(t.z - fz) < 46), sector = [];
    for (const t of grown) {
      const d = dist(t.x, t.z, fx, fz); if (d < 14 || d > 45) continue; const s = Math.floor((Math.atan2(t.z - fz, t.x - fx) + Math.PI) / (Math.PI / 4)) & 7; if (sector[s] && sector[s][0] <= d) continue;
      let k = 0; for (const o of grown) if (o !== t && Math.abs(o.x - t.x) < 4 && Math.abs(o.z - t.z) < 4) k++; if (k < 3) continue;
      const x = t.x + (fx - t.x) / d * 1.5, z = t.z + (fz - t.z) / d * 1.5; if (T.open(x, z)) sector[s] = [d, x, z, t.x, t.z];
    }
    v.edges = sector.filter(Boolean).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 3).map((e) => e.slice(1)); v.edgesAt = S.t; return v.edges;
  }
  // Where somebody walking out there stops: the place their turn of the days gives them, or the next, with room for
  // three side by side at each. [x, z, tree x, tree z]
  C.woodEdges = woodEdges;
  // (alone: one who wants to be on their own goes only to a stretch of the edge with nobody there, or on the way there, within
  // 6 m: where anyone is, the place they hold, whatever it is for (a child's place at play, a place at the edge), and where
  // the walk they are on ends; with none such, they do not go)
  C.woodEdge = (v, p, alone = false) => {
    const e = woodEdges(v), slots = [], by = [];
    if (alone) for (const q of S.people) {
      if (q === p || q.gone || q.asleep || q.in) continue; const t = q.task, s = t && t.spot; by.push(C.pos(q));
      if (s && s.length > 3) by.push([s[2], s[3]]); const st = q.leg && t && t.steps[t.i]; if (st && st[0] === 'go') by.push([st[1], st[2]]);
    }
    for (let j = 0; j < e.length; j++) {
      const k = (p.id + calendar().day + j) % e.length, [x, z, tx, tz] = e[k], d = dist(x, z, tx, tz) || 1;
      // (each place in the stretch is looked at for itself: one 6 m from the middle of it can be nearer one end)
      for (const r of C.row(x, z, (z - tz) / d, (tx - x) / d, 0.7, 3, k * 3)) {
        if (alone && by.some((q) => Math.abs(q[0] - r[1]) < 6 && Math.abs(q[1] - r[2]) < 6 && dist(q[0], q[1], r[1], r[2]) < 6)) continue;
        slots.push([r[0], r[1], r[2], tx, tz]);
      }
    }
    const s = C.claim(p, `edge:${v.id}`, slots); return s ? [s[1], s[2], s[3], s[4]] : null;
  };
  function noTrees(v) { if (v.cond.bare && S.t - v.cond.bareAt < YEAR) return; v.cond.bareAt = S.t; v.cond.bare = emit('scarcity', `${v.name} has cut down every tree within easy reach.`, { v: v.id, w: 3 }); if (!v.customs.some((c) => c.k === 'plant')) { v.customs.push({ k: 'plant', since: S.t, text: 'A sapling is planted for every child born.' }); v.plantDue = 6; emit('custom', `${v.name} resolved to plant a sapling for every child born.`, { v: v.id, because: [v.cond.bare], w: 2 }); } }
  function graveSpot(v) {
    if (v.gx == null) { const s = C.ringSite(v, 'pen', 7, 22) || [v.x + 8, v.z - 8]; v.gx = s[0]; v.gz = s[1]; for (let dz = 0; dz < 3; dz++) for (let dx = 0; dx < 4; dx++) if (T.inside(s[0] + dx, s[1] + dz) && L.occ[IX(s[0] + dx, (s[1] + dz))] === 0) L.occ[IX(s[0] + dx, (s[1] + dz))] = -1; }
    const i = v.graves; return [v.gx + (i % 4), v.gz + Math.floor(i / 4) % 3];
  }
  // Where a builder stands: along the front and at the sides, never behind where nobody could see the work.
  function standAt(b, p, k = 0) {
    if (b.ends) { const e = b.ends[(p.id + k) % 2], o = ((p.id >> 1) % 3 - 1) * 0.45; return b.var ? [e[0] + o, e[1]] : [e[0], e[1] + o]; }      // (a bridge: on either bank)
    if (!BUILD[b.kind].block) return bed(b, (p.id + k * 5) % (b.w * b.d));
    const s = (p.id + k) % 5; if (s === 3) return [b.x - 0.4, b.z + b.d * 0.7]; if (s === 4) return [b.x + b.w + 0.4, b.z + b.d * 0.55];
    return [b.x + 0.2 + (b.w - 0.4) * [0.12, 0.88, 0.5][s], b.z + b.d + 0.4];
  }

  // --- turning a job into steps for this person. null = cannot be done right now. -------
  function jobPlan(p, v, job) {
    const go = (x, z, m) => (m ? ['go', x, z, m] : ['go', x, z]), at = (res) => go(...spot(v, res)), lift = ['do', 4, 'lift'];
    const nearest = (list, r, ok = () => true) => best(list.filter((o) => Math.abs(o.x - v.x) < r && Math.abs(o.z - v.z) < r && !(o.res > S.t) && ok(o)), (o) => -dist(o.x, o.z, p.x, p.z) - dist(o.x, o.z, v.x, v.z) * 0.5);
    switch (job.k) {
      case 'salvage': { const b = building(job.id); if (!b || !b.gave || loose(b, job.res) < 1) return null; const to = pileAt(b); return [go(to[0], to[1] + 0.3), ['face', b.x + b.w / 2, b.z + b.d / 2], ['do', 3, 'lift'], ['fx', 'salvage', b.id, job.res], at(job.res), ['do', 3, 'lift'], ['fx', 'deliver', 0]]; }
      case 'supply': { const b = building(job.id), o = b && (job.re ? b.re : b.prog < 1 && !b.gave && b); if (!o) return null; const want = (needOf(o)[job.res] || 0) - (o.got[job.res] || 0); if (want <= 0) return null; const wood = job.res === 'wood'; if (wood && v.stock.wood - fireKeep(v) < 1) return null; const to = pileAt(b); return [at(job.res), lift, ['fx', 'take', job.res, Math.min(CAP[job.res], want), ...(wood ? [1] : [])], go(to[0], to[1] + 0.3), ['do', 3, 'lift'], ['fx', 'deliver', b.id, ...(job.re ? [1] : [])]]; }
      case 'build': {
        const b = building(job.id), o = b && (job.re ? b.re : b.prog < 1 && !b.gave && b); if (!o) return null; const step = stepsOf(o)[o.step], sk = b.kind === 'field' ? 'farm' : 'build', rate = pace(v, p, sk), left = Math.max(0.01, step[1] - o.work);
        const secs = Math.max(20, Math.min(1500, Math.round(left / rate * 3600) + 2)), s = standAt(b, p, o.step), fx = ['fx', 'build', b.id, secs / 3600 * rate, secs / 3600, ...(job.re ? [1] : [])];
        // (build 57) shingles are split from a log on the block, then nailed on, turn and turn about: half the time each
        // (build 69) a team on the ropes, out from the front of the work and facing it: on a haul the load lies behind them and
        // they lean into the ropes over their shoulders; on a heave they lean back on ropes run up to the timber
        if (TEAM[step[3]] && !job.re) { const r = ropeAt(b, p); return [go(r[1], r[2]), ['face', r[1], b.z + b.d / 2], ['fx', 'rope', b.id, r[0]], ['do', secs, step[3]], fx]; }
        if (step[3] === 'nail') { const half = Math.max(10, Math.round(secs / 2)); return [go(s[0], s[1]), ['face', b.x + b.w / 2, b.z + b.d / 2], ['do', half, 'split'], ['do', half, 'nail'], fx]; }
        return [go(s[0], s[1]), ['face', b.x + b.w / 2, b.z + b.d / 2], ['do', secs, b.kind === 'tent' && S.gen >= 2 ? 'pitch' : step[3]], fx];      // (build 62: a tent pitched, pegs driven, in the second land)
      }
      case 'farfell': case 'farhaul': case 'camp': return C.farJob(p, v, job);
      case 'join': case 'nets': case 'upkeep': case 'gate': case 'stall': return C.mootJob(p, v, job);      // (build 71, the second land: moot.js)
      case 'share': case 'kingift': case 'keep': case 'mow': case 'specgift': case 'herd': return C.worksJob(p, v, job);      // (build 65.1: specgift)      // (build 65, the second land: works.js)
      // (build 62) a tent struck, or patched: at its door, the pegs pulled and the canvas rolled; or a needle through it
      case 'strike': { const b = building(job.id); if (!b || !b.strike || b.kind !== 'tent') return null; return [go(b.x + 1, b.z + 2.4), ['face', b.x + 1, b.z + 1], ['do', 480, 'strike'], ['fx', 'tentstrike', b.id]]; }
      case 'patch': { const b = building(job.id); if (!b || b.patch || b.kind !== 'tent') return null; return [go(b.x + 1, b.z + 2.4), ['face', b.x + 1, b.z + 1], ['do', 1200, 'sew'], ['fx', 'tentpatch', b.id]]; }
      case 'fell': {
        const ok = (o) => !o.stump && !C.taboo(v, 'chop', o.x, o.z), t = nearest(S.trees, 48, (o) => o.dead && ok(o)) || nearest(S.trees, 48, (o) => o.age >= 30 && ok(o)) || nearest(S.trees, 48, (o) => o.age >= 10 && ok(o)); if (!t) { noTrees(v); return null; }
        t.res = S.t + 1; const side = p.x <= t.x ? -1 : 1;
        return [go(t.x + side * 0.6, t.z + 0.35), ['face', t.x, t.z], ['do', quick(v, p, 'wood', t.age >= 30 ? 1300 : 760), 'chop'], ['fx', 'fell', t.id]];
      }
      case 'dress': { const it = item(job.id); if (!it || it.stage >= 2) return null; it.res = S.t + 1; const big = it.size; return [go(it.x, it.z + 0.55), ['face', it.x, it.z], ...(it.stage < 1 ? [['do', quick(v, p, 'wood', big ? 700 : 400), 'limb'], ['fx', 'dress', it.id, 1]] : []), ['do', quick(v, p, 'wood', big ? 800 : 420), 'buck'], ['fx', 'dress', it.id, 2], lift, ['fx', 'log', it.id]]; }
      case 'logs': { const it = item(job.id); if (!it || it.stage < 2 || it.n < 1) return null; return [go(it.x + ((p.id % 3) - 1) * 0.5, it.z + 0.55), ['face', it.x, it.z], lift, ['fx', 'log', it.id]]; }
      case 'quarry': { const n = nearest(S.nodes, 62, (o) => o.type === job.res && o.n > 0 && !o.hand && !C.taboo(v, 'mine', o.x, o.z)); if (!n) return null; return [go(n.x + ((p.id % 2) ? 0.55 : -0.55), n.z + 0.5), ['face', n.x, n.z], ['do', quick(v, p, 'mine', 780), 'mine'], ['fx', 'mine', n.id]]; }
      case 'reeds': { const n = nearest(S.nodes, 60, (o) => o.type === 'reed' && o.n >= 1); if (!n) return null; n.res = S.t + 0.4; const cut = [['do', 420, 'reap'], ['fx', 'cut', n.id]]; return [go(n.x + 0.1, n.z + 0.45), ['face', n.x, n.z], ...cut, ...(n.n >= 2 ? cut : []), ['fx', 'bring']]; }
      case 'forage': { const n = nearest(S.nodes, 44, (o) => o.type === 'bush' && o.n >= 3); if (!n) return null; n.res = S.t + 0.5; const k = Math.min(Math.floor(n.n), p.age < ADULT ? 5 : 8); return [go(n.x + 0.1, n.z + 0.5), ['face', n.x, n.z], ['do', 150 * k, 'pick'], ['fx', 'gather', n.id, k], ['fx', 'bring']]; }
      case 'fish': { const s = fishing(v, p); if (!s) return null; const bout = [['do', 2700, 'fish'], ['fx', 'fish']]; return [go(s.x, s.z), ['face', s.fx, s.fz], ...bout, ...bout, ['fx', 'bring']]; }
      case 'hunt': { const d = nearest(S.animals, 55, (o) => o.type === 'deer' && !o.gone && C.ageOf(o) >= 0.6 && !C.taboo(v, 'hunt', o.x, o.z)); if (!d) return null; d.res = S.t + 2; return [['fx', 'stalk', d.id, 0]]; }
      case 'meat': { const it = item(job.id); if (!it || it.n < 1) return null; it.res = S.t + 0.3; return it.stage ? [go(it.x + 0.3, it.z + 0.5), lift, ['fx', 'meat', it.id]] : [go(it.x + 0.3, it.z + 0.5), ['face', it.x, it.z], ['do', quick(v, p, 'hunt', 2400), 'carve'], ['fx', 'butcher', it.id], ['fx', 'meat', it.id]]; }
      case 'water': { const w = C.waterFor(p, v); if (!w || v.stock.water >= Math.max(8, v.pop) + 6) return null; return [at('water'), ['fx', 'bucket'], go(w.x, w.z), ['face', w.fx, w.fz], ['do', 25, 'lift'], ['fx', 'fill'], at('water'), ['do', 6, 'lift'], ['fx', 'pour']]; }
      case 'sow': {
        const b = building(job.id); if (!b || b.stage !== 'fallow') return null; const beds = b.w * b.d, i0 = Math.max(b.next || 0, b.sown), k = Math.min(3, beds - i0); if (k <= 0) return null; b.next = i0 + k;
        const steps = [at('food'), lift, ['fx', 'take', 'seed', 6 * k]]; for (let j = 0; j < k; j++) steps.push(go(...bed(b, i0 + j)), ['do', quick(v, p, 'farm', 720), 'sow'], ['fx', 'sowBed', b.id]); return steps;
      }
      case 'weed': { const b = building(job.id); if (!b || b.stage !== 'grow') return null; const steps = []; for (let j = 0; j < 2; j++) steps.push(go(...bed(b, (p.id + calendar().day * 3 + j * 5) % (b.w * b.d))), ['do', 600, 'dig'], ['fx', 'weed', b.id]); return steps; }
      case 'reap': {
        const b = building(job.id); if (!b || b.stage !== 'ripe') return null; const beds = b.w * b.d, i0 = Math.max(b.next || 0, b.reaped), k = Math.min(2, beds - i0); if (k <= 0) return null; b.next = i0 + k;
        const steps = []; for (let j = 0; j < k; j++) steps.push(go(...bed(b, i0 + j)), ['do', quick(v, p, 'farm', 1200), 'reap'], ['do', 300, 'bind'], ['fx', 'reapBed', b.id]); steps.push(['fx', 'sheaf', b.id]); return steps;
      }
      case 'sheaves': { const b = building(job.id); if (!b || b.sheaves < 1) return null; return [go(...bed(b, (p.id * 5) % (b.w * b.d))), lift, ['fx', 'sheaf', b.id]]; }
      case 'thresh': { const s = spot(v, 'sheaf'), bout = [['do', quick(v, p, 'farm', 900), 'thresh'], ['fx', 'thresh']]; return [go(s[0] + (p.id % 2) * 0.9, s[1] + 0.3), ['face', s[0], s[1] - 0.6], ...bout, ...bout, ...bout]; }
      case 'bake': { const b = building(job.id); if (!b || v.stock.bread >= v.pop * 6 || v.stock.grain < 40 || v.stock.wood - fireKeep(v) < 1) return null; return [at('food'), lift, ['fx', 'take', 'grain', 40], go(b.x + 0.5, b.z + b.d + 0.45), ['face', b.x + 0.5, b.z + 0.5], ['do', 1500, 'cook'], ['do', 3300, 'tend'], ['fx', 'bake'], ['fx', 'bring']]; }
      case 'smith': case 'weave': { const b = building(job.id); if (!b || (job.k === 'smith' && v.stock.wood - fireKeep(v) < 1)) return null; return [go(b.x + b.w / 2 + ((p.id % 2) - 0.5) * 0.6, b.z + b.d + 0.45), ['face', b.x + b.w / 2, b.z + b.d / 2], ['do', quick(v, p, 'craft', 5400), job.k === 'smith' ? 'hammer' : 'weave'], ['fx', job.k]]; }
      case 'stardig': { const o = S.nodes.find((x) => x.id === job.id && x.star); if (!o || C.starDigger(o)) return null; o.by = p.id; return C.starSteps(p, v, o, 0); }
      case 'starwork': { const f = C.forge(v); if (!(v.stock.star >= 1)) return null; return [go(f.x + ((p.id % 2) - 0.5) * 0.5, f.z), ['face', f.fx, f.fz], ['fx', 'forge'], ['do', quick(v, p, 'craft', 2400), 'hammer'], ['fx', 'forge'], ['do', quick(v, p, 'craft', 2400), 'hammer'], ['fx', 'forge'], ['fx', 'starwork']]; }
      case 'shear': { const a = best(S.animals.filter((x) => x.type === 'sheep' && x.v === v.id && !x.shorn && !x.gone && !(x.held > S.t)), (x) => -dist(C.locate(x).x, x.z, p.x, p.z)); if (!a) return null; C.halt(a); a.held = S.t + 0.6; a.act = 'idle'; return [go(a.x + 0.45, a.z + 0.25), ['face', a.x, a.z], ['do', quick(v, p, 'herd', 1100), 'tend'], ['fx', 'shear', a.id]]; }
      case 'cook': {
        // (a cold fire lit by day for the pot takes only wood beyond what tonight's fire needs: with less, the pot waits for the evening fire)
        const st = v.stock, day = C.sun().h <= fireFrom(v); if (st.stew >= v.pop * 0.8 || st.meat + st.fish + st.grain < 3 || !(v.fuel >= 1 || (day ? st.wood - fireKeep(v) : st.wood) >= 1)) return null;
        const f = C.seat(p, v, 1.15), fire = v.fuel >= 1 ? [] : [at('wood'), lift, ['fx', 'take', 'wood', 1, ...(day ? [1] : [])], go(f[0], f[1]), ['face', v.x + 0.5, v.z + 0.5], ['do', 40, 'tend'], ['fx', 'stoke']];
        return [...fire, at('food'), lift, ['fx', 'takeRaw', Math.min(CAP.food, Math.max(4, Math.ceil(v.pop * 1.1)))], go(f[0], f[1]), ['face', v.x + 0.5, v.z + 0.5], ['do', quick(v, p, 'cook', 2100), 'cook'], ['fx', 'cooked']];
      }
      case 'sticks': { const t = nearest(S.trees, 46, (o) => !o.stump && o.age >= 10) || nearest(S.trees, 46, (o) => !o.stump && o.age >= 4); if (!t || (v.deadwood ?? 8) < 1) return null; t.res = S.t + 0.3; const side = p.id % 2 ? 0.7 : -0.7; return [go(t.x + side, t.z + 0.5), ['face', t.x + side * 2, t.z + 0.8], ['do', 240, 'pick'], go(t.x - side * 0.8, t.z + 0.9), ['do', 240, 'pick'], ['fx', 'sticks'], ['fx', 'bring']]; }
      case 'stoke': { if (v.fuel >= fireLow()) return null; const day = C.sun().h <= fireFrom(v); if (day && v.stock.wood - fireKeep(v) < 1) return null; return [at('wood'), lift, ['fx', 'take', 'wood', 1, ...(day ? [1] : [])], go(...C.seat(p, v, 1.2)), ['face', v.x + 0.5, v.z + 0.5], ['do', 40, 'tend'], ['fx', 'stoke']]; }
      case 'bury': { const b = S.bodies.find((x) => x.id === job.id); if (!b || b.held) return null; b.held = p.id; const g = graveSpot(v); return [go(b.x, b.z + 0.3), ['do', 8, 'lift'], ['fx', 'lift', b.id], go(g[0] + 0.5, g[1] + 1.2), ['face', g[0] + 0.5, g[1] + 0.5], ['do', quick(v, p, null, 3000), 'dig'], ['fx', 'bury', b.id, g[0], g[1]], ['do', 240, 'pray']]; }
      case 'heal': { const q = C.living(job.id); if (!q || q.id === p.id) return null; const a = C.pos(q), hb = q.in && building(q.in); q.tended = calendar().day; return [hb ? go(...C.door(hb)) : go(a[0] + 0.6, a[1] + 0.3), ['fx', 'tendee', q.id]]; }      // (the rest is worked out at the patient's side: see FX.tendee)
      case 'guard': { const w = ['do', 1800, 'guard'], f = ['fx', 'guard'], s = C.claim(p, `guard:${v.id}`, C.row(job.x, job.z, 1, 0, 1, 3)); return [go(s ? s[1] : job.x + (p.id % 3) - 1, s ? s[2] : job.z), w, f, w, f]; }
      case 'douse': { const s = C.claim(p, `douse:${v.id}`, C.row(job.x + 0.5, job.z + 1.2, 1, 0, 0.7, 5)); return [go(s ? s[1] : job.x + 0.5, s ? s[2] : job.z + 1.2, 'run'), ['face', job.x + 0.5, job.z + 0.5], ['do', 60, 'throw'], ['fx', 'douse', job.x, job.z]]; }
      case 'teach': return [go(...C.seat(p, v, 2.6)), ['face', v.x + 0.5, v.z + 0.5], ['fx', 'lesson'], ['do', 2700, 'tell'], ['fx', 'teach']];
      case 'plant': { const s = T.near(v.x + between(S, -14, 14), v.z + between(S, -14, 14), 6, (x, z) => L.kind[IX(x, z)] === GRASS && L.occ[IX(x, z)] === 0 && L.wear[IX(x, z)] < 30, 0); if (!s) return null; return [go(s[0] + 0.5, s[1] + 0.8), ['face', s[0] + 0.5, s[1] + 0.5], ['do', 600, 'dig'], ['fx', 'plant', s[0] + 0.5, s[1] + 0.5]]; }
      case 'pave': { const r = v.pave; if (!r || L.road[IX(r.x, r.z)] >= r.level || v.stock.stone < 1) return null; return [at('stone'), lift, ['fx', 'take', 'stone', 1], go(r.x + 0.5, r.z + 0.5), ['do', quick(v, p, 'build', r.level > 1 ? 4200 : 2400), 'dig'], ['fx', 'pave', r.x, r.z, r.level]]; }
      case 'lamp': { const l = v.lampAt; if (!l || v.stock.wood - fireKeep(v) < 1) return null; return [at('wood'), lift, ['fx', 'take', 'wood', 1, 1], go(l.x + 0.1, l.z + 0.45), ['face', l.x, l.z], ['do', quick(v, p, 'craft', l.kind ? 900 : 1500), l.kind ? 'hammer' : 'raise'], ['fx', 'lamp', l.id || 0, l.x, l.z, l.kind]]; }
      case 'light': {
        const left = S.lamps.filter((l) => l.v === v.id && !l.lit && !(l.res > S.t)); if (!left.length || !(v.fuel > 0)) return null;
        const steps = [go(...C.seat(p, v, 1.15)), ['face', v.x + 0.5, v.z + 0.5], ['do', 20, 'tend']]; let cx = v.x, cz = v.z;      // a brand from the fire, then round the lamps by the shortest way
        for (let k = 0; k < 8 && left.length; k++) { const l = best(left, (o) => -dist(o.x, o.z, cx, cz)); left.splice(left.indexOf(l), 1); l.res = S.t + 1; steps.push(go(l.x + 0.1, l.z + 0.45), ['face', l.x, l.z], ['do', 12, 'raise'], ['fx', 'lit', l.id]); cx = l.x; cz = l.z; }
        return steps;
      }
      case 'trade': { const u = village(job.id), goods = tradeGoods(v, u); if (!goods) return null; return [at(goods[0]), lift, ['fx', 'take', goods[0], Math.max(1, Math.min(40, Math.floor(surplus(v, goods[0]))))], go(u.sx, u.sz), ['do', 40, 'lift'], ['fx', 'trade', u.id, goods[1]], ['fx', 'visit'], ['fx', 'bring']]; }
      case 'peace': { const u = village(job.id); if (!u || !C.warOf(v.id, u.id)) return null; return [at('food'), lift, ['fx', 'takeFood', LOAD], go(u.sx, u.sz), ['do', 40, 'lift'], ['fx', 'peace', u.id], ['fx', 'visit'], go(v.sx, v.sz), ['fx', 'bring']]; }      // (there and back; an offer not taken comes home)
      case 'gift': { const u = village(job.id); if (!C.giftOpen(v, u)) return null; return [at('food'), lift, ['fx', 'takeFood', LOAD], go(u.sx, u.sz), ['do', 40, 'lift'], ['fx', 'gift', u.id], ['fx', 'visit'], go(v.sx, v.sz)]; }      // (there and back, walked)
      case 'raid': { const u = village(job.id); if (C.warned(v, u)) return null; return [go(u.sx, u.sz), ['do', 30, 'lift'], ['fx', 'raid', u.id], ['fx', 'bring']]; }
    }
    return null;
  }
  C.jobPlan = jobPlan;
  // When the store is empty people fend for themselves and eat what they find.
  C.selfFeed = (p, v) => {
    const c = C.sun(), n = c.doy >= 75 && c.doy <= 215 && best(S.nodes.filter((o) => o.type === 'bush' && o.n >= 2 && Math.abs(o.x - v.x) < 40 && Math.abs(o.z - v.z) < 40), (o) => -dist(o.x, o.z, p.x, p.z));
    if (n) return () => plan(p, 'forage', [['go', n.x + 0.1, n.z + 0.5], ['face', n.x, n.z], ['do', 240, 'pick'], ['fx', 'gather', n.id, 5], ['do', 300, 'eat'], ['fx', 'snack']], 'The store is empty. Looking for anything to eat.');
    if (shores(v).some((s) => !C.taboo(v, 'fish', s[0], s[1]))) return () => { const s = fishing(v, p); if (!s) return false; plan(p, 'fish', [['go', s.x, s.z], ['face', s.fx, s.fz], ['do', 2700, 'fish'], ['fx', 'fish'], ['do', 600, 'eat'], ['fx', 'snack']], 'The store is empty. Trying the water.'); };
    return null;
  };

  // --- what each finished step changes ---------------------------------------------
  // Carrying something home: straight to a building that is waiting for it if there is one, otherwise to the store. Wood
  // goes to the store first while it holds less than the fire's keep (fireKeep): the fire is not left cold for a wall.
  function bring(p) {
    if (!p.carry) return; const v = village(p.village), res = p.carry[0], task = p.task; C.took(v, res, p.carry[1]);
    const b = (res === 'wood' || res === 'stone' || res === 'thatch') && (res !== 'wood' || v.stock.wood >= fireKeep(v)) && best(S.buildings.filter((x) => x.v === v.id && x.prog < 1 && !x.gave && (needOf(x)[res] || 0) > (x.got[res] || 0)), (x) => ((needBy(x, x.step)[res] || 0) > (x.got[res] || 0) ? 30 : 0) - dist(x.x, x.z, p.x, p.z));
    if (b) { const to = pileAt(b); task.steps.push(['go', to[0], to[1] + 0.3], ['do', 3, 'lift'], ['fx', 'deliver', b.id]); p.say = `Taking this straight to ${whose(b)}.`; }
    else { const to = spot(v, FOODISH[res] ? 'food' : res); task.steps.push(['go', to[0], to[1]], ['do', 3, 'lift'], ['fx', 'give']); }
  }
  const FOODISH = { bread: 1, meat: 1, fish: 1, berries: 1, grain: 1, seed: 1, wool: 1, cloth: 1, tools: 1, ore: 1 };
  FX.bring = (p) => { bring(p); };
  FX.take = (p, res, n, spare) => { const v = village(p.village), st = v.stock; let from = res; if (res === 'seed' && st.seed < n && st.grain >= n) from = 'grain'; const k = Math.min(n, Math.floor((st[from] || 0) - (spare ? fireKeep(v) : 0))); C.look(p, v, true); if (k < 1) { note(p, spare && st[from] >= 1 ? KEPT : `There is no ${res} at the store.`); return false; } st[from] -= k; p.carry = [res, k]; };
  // The cook takes what will not keep first, and makes it go further with grain.
  FX.takeRaw = (p, n) => { const st = village(p.village).stock, m = Math.min(Math.floor(st.meat), Math.ceil(n / 2)), f = Math.min(Math.floor(st.fish), Math.ceil(n / 2) - m), g = Math.min(Math.floor(st.grain), n - m - f), rest = n - m - f - g, m2 = Math.min(Math.floor(st.meat) - m, rest), f2 = Math.min(Math.floor(st.fish) - f, rest - m2), k = m + f + g + m2 + f2; if (k < 1) { note(p, 'There is nothing to cook.'); return false; } st.meat -= m + m2; st.fish -= f + f2; st.grain -= g; p.carry = ['pot', k, m + m2, f + f2, g]; };
  FX.cooked = (p) => { const v = village(p.village); if (!p.carry || p.carry[0] !== 'pot') return false; if (v.fuel <= 0) { note(p, 'The fire went out under the pot.'); return false; } const k = p.carry[1]; v.stock.stew += k; v.cooked = S.t; C.sickCooked(p); v.porridge = p.carry[4] / k; p.carry = null; learn(p, 'cook', 'cook', 0.5); C.treeRev++; note(p, v.porridge > 0.75 ? 'Porridge again, but it is hot.' : 'The pot is ready.'); for (const q of S.people) if (q.village === v.id && !q.gone && Math.abs(q.x - v.x) < 9 && Math.abs(q.z - v.z) < 9) C.look(q, v, true); };
  FX.sticks = (p) => { const v = village(p.village); if ((v.deadwood ?? 8) < 1) { note(p, 'Picked clean. Nothing but twigs.'); return false; } v.deadwood = (v.deadwood ?? 8) - 1; p.carry = ['wood', 1]; learn(p, null, 'haul', 0.1); };
  // (food for a starving neighbour is taken from the store only while it is still wanted there: others may have set out
  // with enough since this trip was planned, and then this one is not made)
  // (what the one sent finds at the store is that the village sends no more: what the hungry village has, and what others
  // carry to it, are not seen from here, and the note says only what is so at home)
  FX.takeFood = (p, n) => { const v = village(p.village); if (p.task && p.task.k === 'gift') { const u = village(p.task.j); if (!C.giftOpen(v, u, p)) { note(p, `We are sending no more food to ${u ? u.name : 'them'} just now.`); return false; } } let got = 0; for (const f of ['grain', 'bread', 'fish', 'meat', 'berries']) { const k = Math.min(n - got, Math.floor(v.stock[f])); v.stock[f] -= k; got += k; } if (!got) return false; p.carry = ['bread', got]; };
  FX.deliver = (p, id, re) => { const b = building(id), v = village(p.village); if (!p.carry) return; const [res, n] = p.carry; p.carry = null; C.treeRev++; const o = b && (re ? b.re : b.prog < 1 && !b.gave && b); if (!o) { v.stock[res] = (v.stock[res] || 0) + n; return; } const need = (needOf(o)[res] || 0) - (o.got[res] || 0), k = Math.min(n, Math.max(0, need)); o.got[res] = (o.got[res] || 0) + k; if (k > 0 && !re) b.last = S.t; v.stock[res] += n - k; learn(p, null, 'haul', 0.1); };
  FX.tentstrike = (p, id) => { const b = building(id); if (!b || !b.strike) { note(p, 'Somebody has struck it already.'); return false; } C.strikeTent(p, b); };
  FX.tentpatch = (p, id) => { const b = building(id); if (!b || b.patch) return false; b.patch = S.t; C.buildRev++; note(p, `Patched ${whose(b)} where the canvas had worn thin.`); };
  // (the place on the rope taken: the step itself is the mark the next hand reads, ropeAt)
  FX.rope = () => {};
  FX.build = (p, id, eff, hours, re) => {
    const b = building(id), v = village(p.village); if (re) return b && b.re ? C.reroofWork(p, b, eff, hours) : undefined; if (!b || b.prog >= 1 || b.gave) return;
    const steps = stepsOf(b), sk = b.kind === 'field' ? 'farm' : 'build';
    // (build 65: a common work's step is not worked until what it wants is there: a hand that set out before the last step
    // was reached does not do it without the households' shares)
    if (BUILD[b.kind].common) { const need = needBy(b, b.step); for (const r in need) if ((b.got[r] || 0) < need[r]) return false; }
    // (build 69: a step for a team on the ropes is worked only by a hand that was on the ropes for it; one who set out for
    // the haul and finds the heave begun, or the ropes done with, has not done the step that is there now)
    if (b.common && b.common.team) { const st = p.task && p.task.steps[p.task.i - 1], did = st && st[0] === 'do' ? st[2] : null, want = steps[b.step][3]; if ((TEAM[want] || TEAM[did]) && did !== want) return false; }
    b.work += eff; b.last = S.t; b.by[p.id] = (b.by[p.id] || 0) + hours; learn(p, sk, sk, hours);
    if (b.common && b.common.team && TEAM[steps[b.step][3]]) C.teamStep(b, v, p, b.step, hours, 0);      // (build 69: who was on the ropes)
    while (b.step < steps.length && b.work >= steps[b.step][1] - 1e-6) {
      const done = steps[b.step]; if (b.common && b.common.team && TEAM[done[3]]) C.teamStep(b, v, p, b.step, 0, 1);
      b.work -= done[1]; b.step++; C.treeRev++; C.flash.push({ b: b.id, step: b.step });
      note(p, b.step < steps.length ? `Done: ${done[0]}. Next, ${steps[b.step][0]}.` : `Done: ${done[0]}.`);
      if (b.step < steps.length) { const need = needBy(b, b.step); for (const r in need) if ((b.got[r] || 0) < need[r]) b.work = 0; }
    }
    if (b.step >= steps.length) return complete(b, v, p);
    b.prog = Math.min(0.99, (b.step + Math.min(1, b.work / steps[b.step][1])) / steps.length);
  };
  function complete(b, v, p) {
    b.prog = 1; b.work = 0; b.t = S.t; C.buildRev++; v.has[b.kind] = (v.has[b.kind] || 0) + 1; for (let dz = 0; dz < b.d; dz++) for (let dx = 0; dx < b.w; dx++) C.dirty.add(IX(b.x + dx, (b.z + dz)));
    const top = C.living(+best(Object.keys(b.by), (k) => b.by[k])) || p, n = Object.keys(b.by).length, first = !v.firsts[b.kind]; v.firsts[b.kind] = v.firsts[b.kind] || 1;
    for (const q of S.people) if (q.proj === b.id) q.proj = 0;
    if (b.kind === 'store') { C.settleYard(v, b); C.treeRev++; }
    if (b.kind === 'field') b.stage = 'fallow';
    if (b.kind === 'bridge') {
      C.bridgeDone(b); const f = C.fordOf(b.ford);
      emit('built', `${nm(top)} ${n > 1 ? `and ${n - 1} other${n > 2 ? 's' : ''} ` : ''}finished a bridge over the river near ${v.name}: nobody need wade across there now.`, { who: [top.id], v: v.id, x: b.x + b.w / 2, z: b.z + b.d / 2, because: [b.ev], w: first ? 2 : 1, d: { ford: b.ford, span: b.span, wades: f ? f.n : 0 } });
      return C.postJobs(v);
    }
    if (b.kind === 'hearth') { emit('built', `${nm(top)} ringed the first fire of ${v.name} with stones.`, { who: [top.id], v: v.id, x: b.x, z: b.z, because: [b.ev], w: 2 }); return C.postJobs(v); }
    let extra = ''; if (BUILD[b.kind].home) { const who = C.moveIn(v, b), sp = who && C.living(who.spouse); if (who) extra = b.kind === 'tent' ? '' : ` ${who.name}${sp ? ` and ${sp.name}` : ''} moved in.`; }
    emit('built', b.kind === 'tent' ? `${nm(top)} pitched a tent${b.why ? ` ${b.why}` : ''}.` : `${nm(top)} ${n > 1 ? `and ${n - 1} other${n > 2 ? 's' : ''} ` : ''}finished ${NAME[b.kind]}${b.roof === 'shingle' ? ' with a roof of split shingles' : ''} in ${v.name}.${extra}`, { who: [top.id], v: v.id, x: b.x, z: b.z, because: [b.ev], w: b.kind === 'tent' ? 1 : first || b.kind === 'monument' ? 2 : 1 });
    C.workDone(b, v, top);                                                 // (build 65: a common work is dedicated at dusk: works.js)
    C.postJobs(v);
  }
  FX.fell = (p, id) => {
    const t = S.trees.find((x) => x.id === id), v = village(p.village); if (!t || t.stump) return false;
    if (mishap(p, 'wood', 0.003)) { const sev = between(S, 0.3, 1.05), e = emit('accident', `A falling tree caught ${p.name}.`, { who: [p.id], v: v.id, x: p.x, z: p.z, w: 2 }); if (sev > 0.95) { C.die(p, 'under a falling tree', e, { taboo: 'chop', verb: 'was killed by a falling tree', place: `${p.name}'s Fall` }); return false; } C.wound(p, sev, 'under a falling tree', e); if (p.gone) return false; }
    const big = t.age >= 30, dir = p.x <= t.x ? 1 : -1;                    // it falls away from whoever cut it
    const it = { id: S.next++, type: 'trunk', x: t.x + dir * 1.25, z: t.z + 0.05, kind: t.kind, size: big ? 1 : 0, bare: t.dead ? 1 : 0, stage: 0, n: 0, n0: big ? 10 : 4, dir, v: v.id, t: S.t, res: S.t + 1.5 };
    S.items.push(it); t.rot = t.dead || !t.kind || chance(S, 0.15) ? 1 : 0; t.dead = 0; t.stump = S.t; t.age = 0; t.res = 0; C.treeRev++; C.flash.push({ fell: t.id, x: t.x, z: t.z, dir, kind: t.kind, size: it.size });
    learn(p, 'wood', 'wood', big ? 0.36 : 0.2); note(p, 'Timber! Down it comes.');
    p.task.steps.push(['go', it.x, it.z + 0.55], ['face', it.x, it.z], ['do', quick(v, p, 'wood', big ? 700 : 400), 'limb'], ['fx', 'dress', it.id, 1], ['do', quick(v, p, 'wood', big ? 800 : 420), 'buck'], ['fx', 'dress', it.id, 2], ['do', 4, 'lift'], ['fx', 'log', it.id]);
  };
  FX.dress = (p, id, stage) => { const it = item(id); if (!it) return false; it.stage = Math.max(it.stage, stage); if (stage === 2) it.n = it.n0; it.res = S.t + 0.5; learn(p, 'wood', 'wood', 0.2); C.treeRev++; };
  FX.log = (p, id) => { const it = item(id); if (!it || it.stage < 2 || it.n < 1) return false; it.n--; C.treeRev++; if (it.n <= 0) unitem(it); p.carry = ['wood', 1]; learn(p, null, 'haul', 0.05); bring(p); };
  FX.mine = (p, id) => {
    const n = node(id); if (!n || n.n <= 0) return false; const ore = n.type === 'ore'; n.n--; if (n.n <= 0) { S.nodes.splice(S.nodes.indexOf(n), 1); C.treeRev++; } p.carry = [ore ? 'ore' : 'stone', 1]; learn(p, 'mine', 'mine', 0.25);
    if (mishap(p, 'mine', 0.001)) { C.wound(p, between(S, 0.2, 0.7), 'breaking stone', emit('accident', `${p.name} was hurt breaking stone.`, { who: [p.id], v: p.village, w: 1 })); if (p.gone) return false; }
    bring(p);
  };
  FX.cut = (p, id) => { const n = node(id); if (!n || n.n < 1) return p.carry ? undefined : false; n.n--; if (n.n < 1) C.treeRev++; p.carry = ['thatch', (p.carry ? p.carry[1] : 0) + 1]; learn(p, null, 'forage', 0.12); };
  FX.gather = (p, id, k) => { const n = node(id); if (!n || n.n < 1) return false; k = Math.min(k, Math.floor(n.n)); n.n -= k; p.carry = ['berries', k]; learn(p, null, 'forage', 0.15); };
  FX.snack = (p) => { if (!p.carry) return false; settle(p); const eat = Math.min(p.carry[1], 3); p.need.food = Math.min(1, p.need.food + eat * 0.3); p.carry[1] -= eat; if (p.carry[1] <= 0) p.carry = null; };
  FX.fish = (p) => {
    const v = village(p.village), ice = S.weather.base < -1, x = v.fishery ?? 1, e = (0.35 + 0.16 * p.skill.fish) * (ice ? 0.5 : 1) * (0.15 + 0.85 * x) * between(S, 0.2, 1.7), k = Math.floor(e) + (chance(S, e % 1) ? 1 : 0);
    learn(p, 'fish', 'fish', 0.75);
    if (chance(S, 0.00004 * (ice ? 4 : 1))) { C.die(p, ice ? 'through the ice' : 'in the water', 0, { taboo: 'fish', verb: ice ? 'went through the ice and drowned' : 'drowned', place: 'Drowning Pool' }); return false; }
    if (k > 0) { v.fishery = Math.max(0, x - 0.003 * k); p.carry = ['fish', (p.carry && p.carry[0] === 'fish' ? p.carry[1] : 0) + k * 2]; }
    note(p, k > 1 ? `${num(k).charAt(0).toUpperCase()}${num(k).slice(1)} fish that time.` : k ? 'One fish.' : x < 0.3 ? 'Nothing. These pools are fished out.' : 'Nothing is biting.');
  };
  // The hunt: creep close, and if the deer has moved, creep again. Then one throw.
  const creep = (p, d) => { const dd = dist(p.x, p.z, d.x, d.z) || 1, r = Math.min(1, Math.max(0, (dd - 7.5) / dd)); return ['go', p.x + (d.x - p.x) * r, p.z + (d.z - p.z) * r, dd < 30 ? 'sneak' : null]; };
  FX.stalk = (p, id, tries) => {
    const d = aniById.get(id); if (!d || d.gone) return false; C.locate(d); const dd = dist(p.x, p.z, d.x, d.z);
    if (dd > 10.5) { if (tries >= 4) { note(p, 'Lost the deer in the trees.'); learn(p, 'hunt', 'hunt', 0.3); return false; } p.task.steps.push(creep(p, d), ['fx', 'stalk', id, tries + 1]); return; }
    if (chance(S, clamp(0.5 - 0.045 * p.skill.hunt, 0.08, 0.5))) { C.flee(d, p.x, p.z); note(p, 'It heard me.'); if (tries >= 3) { learn(p, 'hunt', 'hunt', 0.3); return false; } p.task.steps.push(['do', between(S, 300, 700), 'hunt'], ['fx', 'stalk', id, tries + 1]); return; }
    p.task.steps.push(['face', d.x, d.z], ['do', between(S, 240, 900), 'hunt'], ['face', d.x, d.z], ['do', 9, 'cast'], ['fx', 'shoot', id, tries]);
  };
  FX.shoot = (p, id, tries) => {
    const d = aniById.get(id), v = village(p.village); if (!d || d.gone) return false; C.locate(d); learn(p, 'hunt', 'hunt', 0.5);
    if (dist(p.x, p.z, d.x, d.z) < 14 && chance(S, clamp(0.07 + 0.035 * p.skill.hunt - (p.marks.includes('eye') ? 0.1 : 0)))) {
      C.halt(d); d.gone = true; C.sweep = true; const it = { id: S.next++, type: 'carcass', x: d.x, z: d.z, stage: 0, n: C.ageOf(d) < 1.5 ? 30 : 48, v: v.id, t: S.t, res: S.t + 1.5 }; S.items.push(it); C.treeRev++;
      think(p, 'hunt', 0.05, 2 * DAY); note(p, 'A clean kill.');
      p.task.steps.push(['go', it.x + 0.3, it.z + 0.5], ['face', it.x, it.z], ['do', quick(v, p, 'hunt', 2400), 'carve'], ['fx', 'butcher', it.id], ['fx', 'meat', it.id]); return;
    }
    C.flee(d, p.x, p.z); note(p, 'Missed. It is away.');
    if (mishap(p, 'hunt', 0.004)) { C.wound(p, between(S, 0.2, 0.6), 'hunting', emit('accident', `${p.name} came back from the hunt limping.`, { who: [p.id], v: p.village, w: 1 })); return false; }
    if (tries >= 3) return false; p.task.steps.push(['do', between(S, 300, 600), 'hunt'], ['fx', 'stalk', id, tries + 2]);
  };
  FX.butcher = (p, id) => { const it = item(id); if (!it) return false; it.stage = 1; it.res = 0; C.treeRev++; };
  FX.meat = (p, id) => { const it = item(id); if (!it || it.n < 1 || it.stage < 1) return false; const k = Math.min(CAP.food, it.n); it.n -= k; if (it.n <= 0) unitem(it); p.carry = ['meat', k]; C.sickMeat(p, it); bring(p); };
  FX.bucket = (p) => { p.carry = ['water', 0]; };
  FX.fill = (p) => { if (!p.carry) return false; settle(p); p.carry[1] = CAP.water; C.sickFill(p); C.sickDrink(p); p.need.thirst = Math.min(1, p.need.thirst + 0.5); C.drankNow(p); };
  FX.pour = (p) => { const v = village(p.village); if (p.carry) { C.sickPour(p, p.carry[1], v.stock.water); v.stock.water = Math.min(60, v.stock.water + p.carry[1]); p.carry = null; } C.look(p, v, true); learn(p, null, 'haul', 0.05); };
  FX.sowBed = (p, id) => {
    const b = building(id); if (!b || b.stage !== 'fallow' || !p.carry || p.carry[0] !== 'seed' || p.carry[1] < 6) return false;
    p.carry[1] -= 6; if (p.carry[1] <= 0) p.carry = null; b.sown++; const v = village(b.v); v.sownBeds = (v.sownBeds || 0) + 1; learn(p, 'farm', 'farm', 0.2); C.treeRev++;
    if (b.sown >= b.w * b.d) { let f = 0; for (let dz = 0; dz < b.d; dz++) for (let dx = 0; dx < b.w; dx++) f += L.fert[IX(b.x + dx, (b.z + dz))]; const doy = C.sun().doy, late = doy > 50 && doy < 300 ? Math.max(0.4, 1 - (doy - 50) / 110) : 1; Object.assign(b, { stage: 'grow', grow: 0, weeds: 0, reaped: 0, blight: 0, next: 0, health: (0.5 + 0.5 * f / (b.w * b.d * 255)) * late }); note(p, 'That is the whole field sown.'); }
  };
  FX.weed = (p, id) => { const b = building(id); if (!b || b.stage !== 'grow') return false; b.weeds = Math.max(0, b.weeds - 0.11); learn(p, 'farm', 'farm', 0.17); };
  FX.reapBed = (p, id) => {
    const b = building(id), v = village(p.village); if (!b || b.stage !== 'ripe') return false;
    let y = Math.max(1, Math.round(6 * b.health)); if (v.customs.some((c) => c.b === 'dead-feed') && v.graves && !b.offered) { b.offered = true; y = Math.max(0, y - 1); }      // the first sheaf goes on a grave
    b.reaped++; b.sheaves += y; v.harvested += y * 30; learn(p, 'farm', 'farm', 0.4); C.treeRev++;
    if (b.reaped >= b.w * b.d) { b.stage = 'stubble'; b.offered = false; b.next = 0; }
  };
  FX.sheaf = (p, id) => { const b = building(id); if (!b) return false; const k = Math.min(CAP.sheaf, Math.floor(b.sheaves)); if (k < 1) return false; b.sheaves -= k; p.carry = ['sheaf', k]; C.treeRev++; bring(p); };
  FX.thresh = (p) => {
    const v = village(p.village), st = v.stock; if (st.sheaf < 1) return false; st.sheaf--; let g = 30;
    const want = S.buildings.reduce((n, b) => n + (b.v === v.id && b.kind === 'field' ? b.w * b.d * 6 : 0), 0) * 1.15; if (st.seed < want) { const s = Math.min(8, want - st.seed); st.seed += s; g -= s; }      // next year's seed is put by first
    st.grain += g; st.thatch += 0.5; learn(p, 'farm', 'farm', 0.25);
  };
  // (the oven and the forge burn their log when the work is done, and only one beyond the fire's keep, as it is then: the
  // store may have fallen while they worked)
  FX.bake = (p) => { const v = village(p.village), st = v.stock; if (!p.carry || p.carry[0] !== 'grain' || st.wood < 1) return false; if (st.wood - fireKeep(v) < 1) { note(p, KEPT); return false; } st.wood -= 1; p.carry = ['bread', p.carry[1]]; learn(p, 'cook', 'cook', 1.3); note(p, `${num(p.carry[1]).charAt(0).toUpperCase()}${num(p.carry[1]).slice(1)} loaves, hot from the oven.`); };
  // (build 40) sky-iron worked: sparks off it at every heat (the page draws them), and at the end, by the smith's hands (craft),
  // a blade with a name, which is a tale; or tools, which wear half as fast as the village's others while they last (pace)
  const BLADE = ['Skyfall', 'Nightedge', 'Starbite', 'Coldfire', 'Farlight', 'Greywake', 'Hollowsong', 'Emberfang'];
  FX.forge = (p) => { C.sky('forge', p.x, p.z); };
  FX.starwork = (p) => {
    const v = village(p.village); if (!v || !(v.stock.star >= 1)) return false; v.stock.star -= 1; const f = C.forge(v), where = f.smithy ? `the smithy at ${v.name}` : `the fire at ${v.name}`, k = p.skill.craft; learn(p, 'craft', 'craft', 1.5); C.sky('forge', p.x, p.z);
    if (chance(S, clamp(0.1 + k * 0.07, 0, 0.8))) {
      const name = pick(S, BLADE); p.blade = name; p.renown += 3; note(p, `I beat the sky-iron into a blade. I have called it ${name}.`);
      return void emit('skyiron', `${nm(p)} beat the sky-iron into a blade at ${where} and named it ${name}.`, { who: [p.id], v: v.id, x: p.x, z: p.z, because: [v.starEv || 0], w: 4, d: { blade: name, craft: k }, tale: { kind: 'starblade', tone: 'wonder', hero: p.id, x: name, y: v.name } });
    }
    const n = 3 + (k > 6 ? 1 : 0); v.stock.tools += n; v.starTools = (v.starTools || 0) + n; note(p, `I made ${num(n)} tools of the sky-iron. They will keep their edge.`);
    emit('skyiron', `${nm(p)} worked the sky-iron at ${where} into ${num(n)} tools for ${v.name}. Sky-iron keeps its edge: while those last, the tools there wear half as fast.`, { who: [p.id], v: v.id, x: p.x, z: p.z, because: [v.starEv || 0], w: 2, d: { tools: n, craft: k } });
  };
  FX.smith = (p) => { const v = village(p.village), st = v.stock; if (st.ore < 1 || st.wood < 1) return false; if (st.wood - fireKeep(v) < 1) { note(p, KEPT); return false; } st.ore--; st.wood--; st.tools += 1 + (p.skill.craft > 6 ? 1 : 0); learn(p, 'craft', 'craft', 1.5); };
  FX.weave = (p) => { const st = village(p.village).stock; learn(p, 'craft', 'craft', 1.5); if (st.cloth >= 2) { st.cloth -= 2; st.coats++; } else if (st.wool >= 2) { st.wool -= 2; st.cloth++; } else return false; };
  FX.pave = (p, x, z, level) => { const v = village(p.village); if (!p.carry || p.carry[0] !== 'stone' || L.road[IX(x, z)] >= level) return false; p.carry = null; C.layRoad(v, x, z, level, p); learn(p, 'build', 'build', 0.4); note(p, level > 1 ? 'Cobbles set. That will outlast me.' : 'Gravel down. No more mud here.'); };
  FX.lamp = (p, id, x, z, kind) => { const v = village(p.village); if (!p.carry || p.carry[0] !== 'wood') return false; p.carry = null; const l = v.lampAt; if (!l || Math.abs(l.x - x) > 0.01 || Math.abs(l.z - z) > 0.01) return false; if (C.setLamp(v, l, p) === false) return false; learn(p, 'craft', 'build', 0.3); };
  // (a lamp is lit with a brand from the fire and burns what it was made of when it was set: nothing is taken from the
  // store, so no lighting leaves the fire's last log nibbled below a whole one, which no take can lift)
  FX.lit = (p, id) => { const v = village(p.village), l = S.lamps.find((x) => x.id === id); if (!l || l.lit) return false; l.lit = S.t; l.res = 0; C.treeRev++; if (!v.firsts.lit) v.firsts.lit = emit('lamp', `${nm(p)} lit the lights along the path at ${v.name} as the sun went down.`, { who: [p.id], v: v.id, x: l.x, z: l.z, w: 1 }); };
  FX.shear = (p, id) => { const v = village(p.village), a = aniById.get(id); if (!a || a.gone || a.shorn) return false; a.shorn = true; a.held = 0; v.stock.wool += 2; learn(p, 'herd', 'herd', 0.3); };
  FX.stoke = (p) => { const v = village(p.village); if (!p.carry || p.carry[0] !== 'wood') return false; const was = v.fuel; v.fuel += p.carry[1] * 6; p.carry = null; if (was <= 0) { C.dirty.add(IX(v.x, v.z)); C.stirFire(v); note(p, 'The fire is lit.'); } C.look(p, v, true); };
  FX.lift = (p, id) => { const b = S.bodies.find((x) => x.id === id); if (!b) return false; C.sickBody(p, b); b.held = p.id; b.x = -99; p.carry = ['body', 1, id]; };
  FX.bury = (p, id, gx, gz) => {
    const i = S.bodies.findIndex((x) => x.id === id), v = village(p.village), d = S.dead[id]; p.carry = null; if (i < 0) return;
    C.sickBody(p, S.bodies[i]); S.bodies.splice(i, 1); const g = { id: S.next++, who: id, x: gx, z: gz, v: v.id, t: S.t, var: v.graves % 3 }; S.graves.push(g); v.graves++; if (d) d.grave = g.id; C.treeRev++;
    const e = emit('burial', `${nm(p)} laid ${d ? d.name : 'the dead'} in the ground${v.graves === 1 ? `: the first grave in ${v.name}` : ''}.`, { who: [p.id, id], v: v.id, x: gx, z: gz, because: [d?.ev], w: 2 });
    if (S.weather.kind === 'rain' && v.customs.some((c) => c.b === 'sky-weeps') && d) emit('omen', `It rained as ${d.name} was buried. ${v.name} took it as an honour.`, { v: v.id, because: [e], w: 1 });
    if (v.customs.some((c) => c.b === 'dead-wolves')) v.alert = S.t + 2 * DAY;
    v.firsts.grave = v.firsts.grave || e; gripe(p, 'dead', 0.4, e);
  };
  // Seeing to somebody happens at their side: in their house, or wherever they are out and about. The healer goes to where
  // the patient is now; one who is up is asked to sit while they are seen to (they are kept: C.hold) and let go when it is
  // done; one who has wandered off is followed, a few times and not far; the dead, and the gone, are not tended at all.
  const STAYS = new Set(['flee', 'fight', 'douse', 'settle', 'found', 'star', 'tell', 'feast', 'bury', 'sleep', 'tended']);      // (what a patient does not break off to be seen to; one asleep is seen to where they lie, and the healer stops when they get up; a babe in arms is seen to as they are)
  // (one up and at something they will not break off is seen to as they are, and not kept; when that is over they may
  // walk off, so whoever is seeing to them is told then, as when one kept goes first: task.tender, read by tenderLooks in sim.js)
  const sitFor = (p, q, indoors) => { if (q.age < WALKS) return; if (q.asleep && q.task) { C.hold(p, q); return; } if (q.task && STAYS.has(q.task.k)) { q.task.tender = p.id; return; } plan(q, 'tended', [['face', p.x, p.z], ['do', 1260, 'sit']], `${p.name} is seeing to me.`, indoors); if (q.task && q.task.k === 'tended') C.hold(p, q); };
  const beside = (p, q) => { if (p.in || q.in) return !!p.in && p.in === q.in; const a = C.pos(q), b = C.pos(p); return Math.hypot(a[0] - b[0], a[1] - b[1]) <= 2.4; };
  FX.tendee = (p, id) => {
    const q = C.living(id), t = p.task, name = q ? q.name : C.anyone(id)?.name ?? 'them', tries = t.tries = (t.tries || 0) + 1;
    if (!q || q.village !== p.village) { note(p, q ? `Could not find ${name}.` : `${name} is dead.`); return false; }
    if (q.in) {
      if (p.in === q.in) { sitFor(p, q, true); t.steps.splice(t.i + 1, 0, ['do', 1200, 'tend'], ['fx', 'heal', id], ['out']); return; }
      const b = building(q.in); if (!b || tries > 4) { note(p, `Could not get to ${name}.`); return false; }
      t.steps.splice(t.i + 1, 0, ['go', ...C.door(b)], ['in', b.id], ['fx', 'tendee', id]); return;
    }
    const a = C.pos(q), qs = q.task && q.task.steps[q.task.i], walking = !!q.leg || (!!qs && qs[0] === 'go');
    // (one walking is not tended where they stand: they are going, a walk home to bed as much as any; they are gone after)
    if (beside(p, q) && !walking) { sitFor(p, q, false); t.steps.splice(t.i + 1, 0, ['face', a[0], a[1]], ['do', 1200, 'tend'], ['fx', 'heal', id]); return; }
    const b = C.pos(p), off = Math.hypot(a[0] - b[0], a[1] - b[1]); if (off > 40) { note(p, `Could not find ${name}.`); return false; }
    // (where their walk ends, if they are walking)
    const end = walking && qs && qs[0] === 'go' ? [qs[1], qs[2]] : null;
    // (walking, and close by, or coming to where I wait for them: I wait, facing them, until they stop, and do not run on
    // ahead nor give up on one who is coming; not for ever, though)
    if (walking && (off < 4 || (end && Math.hypot(end[0] + 0.6 - b[0], end[1] + 0.3 - b[1]) < 2))) {
      const waits = t.waits = (t.waits || 0) + 1; t.tries = tries - 1;
      if (waits > 40) { note(p, `Gave up waiting for ${name}.`); return false; }
      t.steps.splice(t.i + 1, 0, ['face', a[0], a[1]], ['do', 3, 'idle'], ['fx', 'tendee', id]); return;
    }
    if (tries > 6) { note(p, `Gave up going after ${name}.`); return false; }
    // (after them: to where their walk ends when they are nearly there, else to where they are now, looked at again on
    // getting there; never far ahead of them)
    const to = end && Math.hypot(end[0] - a[0], end[1] - a[1]) < 8 ? end : a;
    t.steps.splice(t.i + 1, 0, ['go', to[0] + 0.6, to[1] + 0.3], ['fx', 'tendee', id]);
  };
  // (build 51) Seen to by one they hold a grudge against (regard under BAD), ill or hurt: the one seen to thinks better of
  // them for it (0.12 more, the reason kept: 'tend'), and the one who saw to them a little better of them (0.05), once in
  // three days for the two. Said: a line in the record and a thought in the mind of the one seen to (not of a babe).
  const mendTend = (p, q) => {
    const r = q.rel[p.id]; if (!r || !(r.a < C.BAD) || q.age < ADULT) return;
    const g = r.gWhy; if (g && g.some((x) => x[1] === 'tended' && S.t - x[0] < 3 * DAY)) return;
    const he = q.sex === 'f' ? 'she' : 'he', e = emit('mend', `${p.name} saw to ${q.name} when ${he} was ${q.sick ? 'ill' : 'hurt'}, though there was bad blood between them.`, { who: [p.id, q.id], v: p.village, x: q.x, z: q.z, because: [r.badWhy?.[2]], w: 1, d: { mend: ['tend', 1], ...(C.badRec(p, q) ? { bad: C.badRec(p, q) } : {}) } });
    C.act50('tend', { p, q, a: r.a, e });
    like(q, p, 0.12, ['tended', e]); like(p, q, 0.05, ['tend', e]); note(q, `${p.name} saw to me, bad blood or no. I think the better of ${p.sex === 'f' ? 'her' : 'him'} for it.`);
  };
  FX.heal = (p, id) => {
    const q = C.living(id); if (!q) { note(p, `${C.anyone(id)?.name ?? 'They'} is dead.`); return false; }
    if (!beside(p, q)) { p.task.holds = 0; p.task.steps.splice(p.task.i + 1, 0, ['fx', 'tendee', id]); return; }      // (got up and went before it was done: after them)
    const s = 0.06 + 0.02 * p.skill.heal, ill = q.sick ? 1 : 2; C.sickTend(p, q); C.sawAwake(p, q); if (q.sick) C.sickHeal(q, s); for (const w of q.wounds) w.sev -= s; learn(p, 'heal', 'heal', 0.35); mendTend(p, q); like(q, p, 0.12, null, ['nursed', 0, ill]); think(q, 'tended', 0.06, 3 * DAY); if (C.courtable(q, p)) C.courtNote(q, p, 'k');      // (C.sawAwake: tended awake, so seen awake; see sim.js sawIn)
    // (build 45: one who knew it was catching, and saw to them all the same, says why: their own, or somebody must)
    if (C.knowsSick(p, q)) { const w = C.kinWord(p, q), she = q.sex === 'f' ? 'she' : 'he'; note(p, `Saw to ${q.name}, though ${C.sickSince(p, q)}: ${w ? `${she} is my ${w}` : `${she} needed seeing to`}.`); }
    const said = q.asleep || q.age < WALKS ? '' : `${p.name} came and saw to me.`; if (said) note(q, said); C.release(p, (x) => (x === q ? said : ''));      // (a babe in arms says nothing of it)
    // (a tale of sitting up "night after night" counts the nights spent with this one patient, between sunset and sunrise)
    if (q.sick && q.sick.sev > 0.5 && C.sun().dark) {
      const sat = p.sat || (p.sat = {}), night = Math.floor((S.t - 12) / 24), r = sat[q.id] || (sat[q.id] = [0, -1]); if (r[1] !== night) { r[0]++; r[1] = night; }
      if (r[0] >= 4 && !p.healTale) { p.healTale = true; emit('healing', `${nm(p)} sat up night after night with ${q.name}.`, { who: [p.id, q.id], v: p.village, because: [q.sick.ev], w: 3, tale: { kind: 'healing', tone: 'glory', hero: p.id, n: r[0], x: q.name } }); }
    }
  };
  FX.guard = (p) => { learn(p, null, 'guard', 0.5); p.renown += 0.004; };
  FX.douse = (p, x, z) => { const water = village(p.village).has.well || T.near(x, z, 10, (a, b) => T.kindAt(a, b) <= SHALLOW); const before = S.fires.length; S.fires = S.fires.filter((f) => !(Math.abs(f.x - x) <= 1 && Math.abs(f.z - z) <= 1 && chance(S, water ? 0.6 : 0.3))); if (S.fires.length < before) { p.renown += 0.1; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (T.inside(x + dx, z + dz)) C.dirty.add(IX(x + dx, (z + dz))); } if (chance(S, 0.02)) C.wound(p, between(S, 0.2, 0.6), 'fighting the fire', S.blaze?.ev); };
  // A lesson by the fire: the children within call come and sit, and stay to the end (they are kept: C.hold). Those still
  // sitting there when it ends are given a skill and a tale, and nobody else: one who never came, or came too late, or was
  // called away, was not taught. If the teacher is called away first, the children are told so and get up.
  const pupils = (v, r) => S.people.filter((q) => q.village === v.id && q.age >= 4 && q.age < ADULT && !q.gone && !q.in && !q.io && !q.asleep && dist(C.locate(q).x, q.z, v.x, v.z) < r);
  FX.lesson = (p) => { const v = village(p.village), day = calendar().day; if (v.taught === day) return false; v.taught = day;      // one lesson a day: whoever gets to the fire second finds it already begun
    for (const q of pupils(v, 30)) {
      const k = q.task && q.task.k; if (k !== 'play' && k !== 'idle' && k !== 'social') continue;
      plan(q, 'listen', [['go', ...C.seat(q, v, 2.2 + (q.id % 3) * 0.5)], ['face', p.x, p.z], ['fx', 'company', 'lesson', p.id], ['do', 2700 + 150, 'sit']], `${C.callName(q, p)} is teaching ${v.fuel > 0 ? 'by the fire' : 'at the hearth'}. Going to listen.`);
      if (q.task && q.task.k === 'listen') { q.task.lesson = p.id; C.hold(p, q); }
    } };
  FX.teach = (p) => {
    const v = village(p.village); v.taught = calendar().day; const top = best(Object.keys(p.skill), (k) => p.skill[k]);
    const kids = S.people.filter((q) => !q.gone && !q.leg && q.task && q.task.held === p.id && q.task.lesson === p.id && (q.task.steps[q.task.i] || [])[0] === 'do');
    for (const q of kids) { q.skill.lore = Math.min(10, q.skill.lore + 0.02); q.skill[top] = Math.min(6, q.skill[top] + 0.02); settle(q); q.need.joy = clamp(q.need.joy + 0.05); }
    const tale = C.teachTale(p, kids); learn(p, 'lore', 'lore', 0.75);
    C.release(p, (q) => (!kids.includes(q) ? `${C.callName(q, p)} had finished teaching.` : tale ? `${C.callName(q, p)} taught us ${C.title(tale)}.` : `${C.callName(q, p)} has finished teaching.`));
  };
  C.burial = (p, v, id) => { if (!S.bodies.some((x) => x.id === id)) return null; const g = graveSpot(v); return [['go', g[0] + 0.5, g[1] + 1.2], ['face', g[0] + 0.5, g[1] + 0.5], ['do', quick(v, p, null, 3000), 'dig'], ['fx', 'bury', id, g[0], g[1]], ['do', 240, 'pray']]; };
  FX.plant = (p, x, z) => { const v = village(p.village); S.trees.push(lifeOf({ id: S.next++, x, z, kind: chance(S, 0.5) ? 0 : 1, age: 0.5 })); C.treeRev++; if (v.plantDue > 0) v.plantDue--; };
  FX.trade = (p, uid, want) => {
    const v = village(p.village), u = village(uid); if (!p.carry || !u) return;
    const [res, n] = p.carry, k = Math.min(Math.max(n, 12), Math.floor(u.stock[want] || 0)); u.stock[res] = (u.stock[res] || 0) + n; u.stock[want] -= k; p.carry = k > 0 ? [want, k] : null;
    C.rel(v, u, 0.05); C.rel(u, v, 0.05);
    const key = `trade${Math.min(v.id, u.id)}_${Math.max(v.id, u.id)}`; if (!S.firsts) S.firsts = {};
    if (!S.firsts[key]) S.firsts[key] = emit('trade', `${nm(p)} carried ${n} ${res} from ${v.name} to ${u.name} and came home with ${k} ${want}: the first trade between them.`, { who: [p.id], v: v.id, w: 2 });
    C.exchange(p, u);                                                        // news travels with goods: a tale each way, with whoever is at the fire
  };
  // A word with somebody of the other village who is right there (within 4 m), seen as a talk if they are free to stop: see C.talk.
  FX.visit = (p) => { const q = best(C.around(p, 4, (x) => x.village !== p.village && x.age >= ADULT && !x.asleep && C.wordable(p, x)), (x) => (p.rel[x.id]?.a ?? 0) + (!x.spouse && !p.spouse && x.sex !== p.sex ? 0.6 : 0) + rnd(S) * 0.5); if (q) C.talkTo(p, q); };
  // A load carried to a starving village goes into its store whatever: it has been carried there. The trip counts (renown,
  // the two villages' goodwill, the hungry glad of it, the tale) only if the food was still wanted when it came, the loads
  // already there or on the way counted: one that comes after the need has been met is no deed. The chronicle keeps one
  // entry for each day's relief of one village by another, naming those who carried it ("Eren, Dulin and three others
  // carried food from Emberwick to starving Coldden."), written again as each new carrier gets there.
  const listed = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0]);
  const giftText = (v, u, who) => { const n = who.map((id) => nm(C.anyone(id))); return `${n.length <= 3 ? listed(n) : `${n[0]}, ${n[1]} and ${num(n.length - 2)} others`} carried food from ${v.name} to starving ${u.name}.`; };
  FX.gift = (p, uid) => {
    const v = village(p.village), u = village(uid); if (!p.carry || !u) return; const n = p.carry[1], needed = !!u.cond.famine && wanted(u, p) > 0;
    u.stock.bread += n; p.carry = null;
    if (needed) {
      C.rel(v, u, 0.3); C.rel(u, v, 0.35); p.renown += 1;
      // The first to carry food over is the one the tale is about. Whoever carries after them in the same hungry season was there, and the chronicle says so, but it stays one tale.
      const more = C.again('gift', p.id, 0, YEAR / 4), part = more ? null : C.joined('gift', v.id, u.name, p, YEAR / 4), tale = more || part;
      const day = calendar().day, e = v.gave && v.gave[0] === u.id && v.gave[1] === day ? C.eventById(v.gave[2]) : null;
      if (e) { if (!e.who.includes(p.id)) { e.who.push(p.id); e.text = giftText(v, u, e.who); p.mem.push([S.t, e.text, e.id]); if (p.mem.length > 14) p.mem.shift(); } }
      else v.gave = [u.id, day, emit('gift', giftText(v, u, [p.id]), { who: [p.id], v: v.id, because: [u.cond.famine], w: tale ? 2 : 4, ...(tale ? { d: { tale: tale.id } } : { tale: { kind: 'gift', tone: 'glory', hero: p.id, n: 1, x: u.name, also: [u.id] } }) })];
      for (const q of C.members(u)) think(q, 'gift', 0.12, 12 * DAY);
    }
    C.feudCheck(v, u);
  };
  // An offer of peace carried to the other's store: taken while they are still at war and no raid or blow has come
  // between them for thirty days (C.peaceTaken, town.js); the food is theirs. Otherwise it is carried home again.
  FX.peace = (p, uid) => {
    const v = village(p.village), u = village(uid), w = v && u ? C.warOf(v.id, u.id) : null; if (!w || !p.carry || S.t - w.last < 30 * DAY) { note(p, w ? `${u.name} would not take it.` : 'There is no war to end now.'); return; }
    u.stock.bread += p.carry[1]; p.carry = null; p.renown += 1; C.peaceTaken(p, v, u, w);
  };
  FX.raid = (p, uid) => {
    const v = village(p.village), u = village(uid); if (C.warned(v, u)) { note(p, `One of us was seen at ${u.name}'s store tonight.`); return false; } let got = 0; for (const f of ['bread', 'grain', 'meat', 'fish']) { const k = Math.min(30 - got, Math.floor(u.stock[f])); u.stock[f] -= k; got += k; } if (!got) return false;
    p.carry = ['bread', got]; p.thief = true;
    const seen = best(C.around(p, 10, (q) => q.village === u.id && !q.asleep), (q) => q.g.nerve);
    C.rel(v, u, seen ? -0.3 : -0.1); C.rel(u, v, seen ? -0.4 : -0.2);
    const e = emit('raid', seen ? `${p.name} of ${v.name} was seen taking food from ${u.name}'s store by night.` : `Food vanished from ${u.name}'s store in the night. They suspect ${v.name}.`, { who: [p.id, ...(seen ? [seen.id] : [])], v: u.id, because: [v.cond.famine], w: 3, d: { from: v.id } });
    const w = C.warRaid(v, u, e);                                            // (part of a war between them, or the raid that begins one)
    if (w && seen) w.seen[w.a === v.id ? 0 : 1] = S.t;                                             // (seen at their store in a war: none of them goes back there tonight)
    if (seen && seen.g.nerve > 0.5) C.brawl(seen, p, e, ['raid']);
    C.feudCheck(v, u, e);
  };
}
