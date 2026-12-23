// Emberwick Saga: how things are built. Each building is a list of real steps.
// A step is [what it is, hours of one person's work, materials that must be on site first, how the work looks].
// The simulation works through the steps in order; the picture shows one frame per finished step.
export const BUILD = {
  tent: { w: 2, d: 2, cap: 3, home: true, block: 1, steps: [
    ['pitch the tent', 0.7, {}, 'raise']] },
  // (build 72, the second land) what is left of a building nobody lives in or keeps: ruins.js. Never built: it only stands
  ruin: { w: 2, d: 2, block: 1, steps: [
    ['stand as a ruin', 1, {}, 'lift']] },
  hearth: { w: 1, d: 1, block: 1, steps: [
    ['ring the fire with stones', 0.4, {}, 'lift']] },
  hut: { w: 2, d: 2, cap: 5, home: true, block: 1, gap: 2, steps: [
    ['clear and mark out the ground', 3, {}, 'dig'],
    ['dig the holes and set the posts', 10, { wood: 6 }, 'raise'],
    ['weave the wattle walls', 16, { wood: 5 }, 'weave'],
    ['daub the walls with clay', 14, {}, 'daub'],
    ['raise the rafters', 10, { wood: 6 }, 'hammer'],
    ['thatch the roof', 16, { thatch: 14 }, 'thatch'],
    ['hang the door and lay the hearthstone', 4, { wood: 2, stone: 3 }, 'hammer']] },
  store: { w: 3, d: 2, block: 1, gap: 2, steps: [
    ['clear and mark out the ground', 3, {}, 'dig'],
    ['lay the stone footings', 10, { stone: 8 }, 'lift'],
    ['raise the frame', 14, { wood: 10 }, 'raise'],
    ['plank the walls and floor', 18, { wood: 12 }, 'hammer'],
    ['raise the rafters', 10, { wood: 6 }, 'hammer'],
    ['thatch the roof', 18, { thatch: 16 }, 'thatch']] },
  field: { w: 4, d: 3, steps: [
    ['cut and lift the turf', 6, {}, 'dig'],
    ['break the soil', 8, {}, 'dig']] },
  pen: { w: 4, d: 3, steps: [
    ['mark out the pen', 1.5, {}, 'dig'],
    ['set the fence posts', 8, { wood: 7 }, 'raise'],
    ['fix the rails', 8, { wood: 7 }, 'hammer'],
    ['hang the gate and fill the trough', 3, { wood: 2 }, 'hammer']] },
  well: { w: 1, d: 1, block: 1, steps: [
    ['mark the spot', 0.5, {}, 'dig'],
    ['dig the shaft', 30, {}, 'dig'],
    ['line it with stone', 16, { stone: 12 }, 'lift'],
    ['build the windlass and its roof', 8, { wood: 4 }, 'hammer']] },
  oven: { w: 1, d: 1, block: 1, steps: [
    ['level the ground', 1.5, {}, 'dig'],
    ['lay the stone base', 6, { stone: 6 }, 'lift'],
    ['build the clay dome', 12, { stone: 2 }, 'daub'],
    ['dry it and fire it', 6, { wood: 3 }, 'tend']] },
  smithy: { w: 2, d: 2, block: 1, gap: 2, steps: [
    ['clear and mark out the ground', 3, {}, 'dig'],
    ['lay the stone forge', 16, { stone: 14 }, 'lift'],
    ['raise the frame', 14, { wood: 8 }, 'raise'],
    ['roof it', 14, { wood: 4, thatch: 8 }, 'thatch'],
    ['set the anvil and the bellows', 6, { stone: 2, wood: 1 }, 'hammer']] },
  loom: { w: 2, d: 2, block: 1, gap: 2, steps: [
    ['clear and mark out the ground', 3, {}, 'dig'],
    ['raise the frame', 14, { wood: 9 }, 'raise'],
    ['wattle and daub the walls', 20, { wood: 4 }, 'daub'],
    ['roof it', 14, { wood: 4, thatch: 10 }, 'thatch'],
    ['build the loom', 10, { wood: 4 }, 'hammer']] },
  shrine: { w: 1, d: 1, block: 1, steps: [
    ['choose and clear the place', 2, {}, 'dig'],
    ['lay the base stones', 8, { stone: 8 }, 'lift'],
    ['raise the altar stone', 10, { stone: 4 }, 'raise'],
    ['dress it with offerings', 2, {}, 'tend']] },
  tower: { w: 1, d: 1, block: 1, steps: [
    ['mark the footing', 2, {}, 'dig'],
    ['set the four legs', 12, { wood: 8 }, 'raise'],
    ['brace the frame', 10, { wood: 6 }, 'hammer'],
    ['build the platform', 10, { wood: 6 }, 'hammer'],
    ['roof the platform', 6, { wood: 3, thatch: 4 }, 'thatch']] },
  monument: { w: 1, d: 1, block: 1, steps: [
    ['choose the place', 1, {}, 'dig'],
    ['drag the great stone to it', 20, { stone: 8 }, 'lift'],
    ['raise it upright', 14, { wood: 2 }, 'raise'],
    ['pack the footing', 6, { stone: 4 }, 'dig']] },
  // (build 54) A plank bridge over a river, w x d tiles of water, along x or z (b.var: 0 or 1); its builders stand on the
  // banks (b.ends) and its timber and stone are stacked on the near bank.
  bridge: { w: 1, d: 1, steps: [
    ['drive stakes to mark the crossing', 2, {}, 'dig'],
    ['set the stone piers in the riverbed', 10, { wood: 4, stone: 8 }, 'lift'],
    ['lay the beams from bank to bank', 8, { wood: 8 }, 'raise'],
    ['plank the deck', 10, { wood: 8 }, 'hammer'],
    ['fix the handrails', 4, { wood: 3 }, 'hammer']] },
  // (build 65, the second land) The first common works, one to a culture (plan 3.2 and 3.6): a settlement raises one to
  // become a Hamlet, room for 30. Each ends in a step every household gives to (b.common.hh: its 'share' is one load from
  // each household, carried by one of its own: works.js), and is raised in front of everyone. Only the second land.
  granary: { w: 3, d: 3, block: 1, gap: 2, common: 1, steps: [
    ['clear and mark out the ground', 4, {}, 'dig'],
    ['dress and set the nine staddle stones', 26, { stone: 24 }, 'lift'],
    ['lay the floor beams across the staddles', 16, { wood: 12 }, 'raise'],
    ['raise the frame', 22, { wood: 16 }, 'raise'],
    ['plank the walls and floor', 30, { wood: 20 }, 'hammer'],
    ['thatch the roof', 24, { thatch: 24 }, 'thatch'],
    ['the first filling', 1, { share: 1 }, 'pour']] },
  smokehouse: { w: 3, d: 3, block: 1, gap: 2, common: 1, steps: [
    ['mark out the ground by the water', 4, {}, 'dig'],
    ['lay the stone footing and the fire pit', 24, { stone: 20 }, 'lift'],
    ['raise the frame and hang the racks', 22, { wood: 16 }, 'raise'],
    ['plank the walls', 26, { wood: 18 }, 'hammer'],
    ['split and nail the shingles, with a smoke vent', 30, { wood: 30 }, 'nail'],
    ['the first smoking', 1, { share: 1 }, 'hang']] },
  fold: { w: 4, d: 3, block: 1, gap: 2, common: 1, steps: [
    ['mark out the barn and the fold', 4, {}, 'dig'],
    ['set the barn posts', 24, { wood: 16 }, 'raise'],
    ['roof the barn', 30, { thatch: 26, wood: 10 }, 'thatch'],
    ['weave the hurdles of the fold', 26, { wood: 18 }, 'weave'],
    ['bring in the hay', 1, { share: 1 }, 'fork']] },
  // (build 73, the second land) the stone way's works (plan 3.6): a cellar half sunk in the ground, walled in dry stone and
  // roofed with turf on a stone lintel, which cannot burn; and a ring of twelve great stones dragged in and heaved
  // upright, with a turf bench cut inside them, open to the sky. Its third is the dyke, below.
  cellar: { w: 3, d: 3, block: 1, gap: 2, common: 1, steps: [
    ['mark out the ground', 4, {}, 'dig'],
    ['dig the cellar pit', 20, {}, 'dig'],
    ['lay the lower courses in dry stone', 12, { stone: 30 }, 'lift'],
    ['raise the walls to the lintel', 12, { stone: 30 }, 'lift'],
    ['set the lintel and turf the roof', 12, { stone: 6 }, 'lift'],
    ['the first filling', 1, { share: 1 }, 'pour']] },
  mootring: { w: 5, d: 5, gap: 1, common: 2, steps: [
    ['mark out the ring', 4, {}, 'dig'],
    ['drag six great stones to the ring', 18, { stone: 36 }, 'haul'],
    ['drag the other six to the ring', 18, { stone: 36 }, 'haul'],
    ['heave the twelve stones upright', 12, {}, 'heave'],
    ['cut the turf bench inside the stones', 8, {}, 'dig'],
    ['firewood for the first moot fire', 1, { share: 1 }, 'lift']] },
  // (build 69, the second land) The second common works, one to a culture (plan 3.3 and 3.6): a Hamlet raises one to become
  // a Village, room for 48: a roof under which 48 can sit together round a long hearth. A hall on three pairs of crucks,
  // dragged to the ground by a team on ropes and heaved upright by a line; a net loft on straight posts, planked and
  // shingled, with a loft for the nets; a shearing barn walled in dry stone to the eaves. No step wants more than 36 of one
  // thing. The last step is each household's share of firewood for the long hearth's first fire (works.js).
  hall: { w: 5, d: 3, block: 1, gap: 2, common: 2, steps: [
    ['clear and mark out the ground', 4, {}, 'dig'],
    ['lay the stone footing', 24, { stone: 30 }, 'lift'],
    ['drag the three pairs of crucks to the ground', 30, { wood: 24 }, 'haul'],
    ['heave the crucks upright on ropes', 12, {}, 'heave'],
    ['fix the wall plates and the rafters', 20, { wood: 20 }, 'hammer'],
    ['weave the wattle walls', 24, { wood: 12 }, 'weave'],
    ['daub the walls with clay', 20, {}, 'daub'],
    ['thatch the roof', 30, { thatch: 36 }, 'thatch'],
    ['build the benches and the long hearth, and carve the door posts', 20, { wood: 10, stone: 8 }, 'carve'],
    ['firewood for the first fire', 1, { share: 1 }, 'lift']] },
  loft: { w: 4, d: 3, block: 1, gap: 2, common: 2, steps: [
    ['mark out the ground by the water', 4, {}, 'dig'],
    ['lay the stone footing', 22, { stone: 22 }, 'lift'],
    ['drag the great posts to the ground', 26, { wood: 24 }, 'haul'],
    ['heave the posts upright on ropes', 12, {}, 'heave'],
    ['fix the wall plates, the loft beams and the rafters', 20, { wood: 20 }, 'hammer'],
    ['plank the walls and the loft floor', 30, { wood: 24 }, 'hammer'],
    ['split and nail the shingles', 30, { wood: 28 }, 'nail'],
    ['build the benches and the long hearth', 16, { stone: 8 }, 'lift'],
    ['twist reed cord and knot the first nets on their frames', 12, { thatch: 6 }, 'weave'],
    ['firewood for the first fire', 1, { share: 1 }, 'lift']] },
  // (build 71, the second land) the third common works, a Village's (works.js): a ring beside its fire with a gate to bar at
  // night, where the flock is folded: a palisade of stakes, a moat let in from the water with a fence on its bank, a dyke
  // of dry stone. Nobody lives in it and it stops no path (the settlement's huts and fields lie all about it).
  palisade: { w: 7, d: 5, gap: 1, common: 3, steps: [
    ['mark out the ring', 6, {}, 'dig'],
    ['dig the trench', 80, {}, 'dig'],
    ['drag the stakes to the trench', 60, { wood: 36 }, 'haul'],
    ['set the stakes and ram the earth', 90, { wood: 30 }, 'hammer'],
    ['hang the gate', 24, { wood: 8 }, 'hammer'],
    ['a stake from every household', 1, { share: 1 }, 'lift']] },
  moat: { w: 7, d: 5, gap: 1, common: 3, steps: [
    ['mark out the ring', 6, {}, 'dig'],
    ['dig the ditch', 140, {}, 'dig'],
    ['cut the channel and let the water in', 60, {}, 'dig'],
    ['set the fence on the bank', 50, { wood: 30 }, 'hammer'],
    ['build the bridge and hang the gate', 30, { wood: 20, stone: 12 }, 'hammer'],
    ['a stake from every household', 1, { share: 1 }, 'lift']] },
  dyke: { w: 7, d: 5, gap: 1, common: 3, steps: [
    ['mark out the ring', 6, {}, 'dig'],
    ['dig the footing', 50, {}, 'dig'],
    ['lay the lower courses', 90, { stone: 36 }, 'lift'],
    ['lay the upper courses', 90, { stone: 36 }, 'lift'],
    ['set the coping and hang the gate', 30, { stone: 20, wood: 6 }, 'hammer'],
    ['a stake from every household', 1, { share: 1 }, 'lift']] },
  barn: { w: 5, d: 3, block: 1, gap: 2, common: 2, steps: [
    ['clear and mark out the ground', 4, {}, 'dig'],
    ['lay the first course of dry stone', 24, { stone: 30 }, 'lift'],
    ['raise the dry-stone walls to the sills', 24, { stone: 30 }, 'lift'],
    ['raise the dry-stone walls to the eaves', 24, { stone: 30 }, 'lift'],
    ['drag the tie beams to the ground', 20, { wood: 18 }, 'haul'],
    ['heave the tie beams up onto the walls', 12, {}, 'heave'],
    ['fix the rafters', 16, { wood: 12 }, 'hammer'],
    ['thatch the roof', 30, { thatch: 36 }, 'thatch'],
    ['hang the great doors, lay the threshing floor and the long hearth', 20, { wood: 10, stone: 30 }, 'hammer'],
    ['firewood for the first fire', 1, { share: 1 }, 'lift']] },
};
// (build 65) the last step of a common work takes a share from each household asked (b.common.hh, fixed as the step is
// reached); until then it is counted as one
const shared = new Map();
const withShares = (b) => { const st = BUILD[b.kind].steps, n = Math.max(1, b.common && b.common.hh ? b.common.hh.length : 1), k = `${b.kind}:${n}`; let o = shared.get(k); if (!o) { o = st.map((s, i) => (i === st.length - 1 ? [s[0], s[1], { share: n }, s[3]] : s)); shared.set(k, o); } return o; };
// (build 57, worlds of the second land) A hut's roof is chosen: thatch, or split shingles. A shingled hut goes up as a
// thatched one does but for its roofing step, which wants much more timber, split by a skilled hand, and takes longer.
// Its frames are a thatched hut's, so a hut has as many steps either way.
export const SHINGLE_STEP = ['split and nail the shingles', 28, { wood: 14 }, 'nail'];
const HUT_SHINGLED = BUILD.hut.steps.map((s, i) => (i === 5 ? SHINGLE_STEP : s));
// Roofing a standing hut again (b.re: town.js roofs): the old thatch stripped, then new thatch laid in courses or shingles
// split and nailed on. Its own two steps, worked while the household goes on living under it.
export const REROOF = {
  thatch: [['strip the old thatch', 4, {}, 'strip'], ['lay new thatch in courses', 14, { thatch: 14 }, 'thatch']],
  shingle: [['strip the old thatch', 4, {}, 'strip'], SHINGLE_STEP],
};
// The steps of a building (or of a roofing under way, b.re), or of a kind of building.
// (build 62, the second land) a hut whose village has no stone left to break within reach: the hearth is of beaten clay,
// as a great many cottages' were, and the door hung (b.clay: when it was so decided; b.cw: why)
export const CLAY_STEP = ['hang the door and beat a clay hearth', 4, { wood: 2 }, 'daub'];
const withClay = (st) => st.map((s, i) => (i === 6 ? CLAY_STEP : s));
const HUT_CLAY = withClay(BUILD.hut.steps), HUT_SHINGLED_CLAY = withClay(HUT_SHINGLED);
export const stepsOf = (b) => (typeof b === 'string' ? BUILD[b].steps : BUILD[b.kind] && BUILD[b.kind].common ? withShares(b) : b.kind === 'reroof' ? REROOF[b.roof] : b.kind === 'hut' && b.clay ? (b.roof === 'shingle' ? HUT_SHINGLED_CLAY : HUT_CLAY) : b.kind === 'hut' && b.roof === 'shingle' ? HUT_SHINGLED : BUILD[b.kind].steps);
// Everything a building needs in total, and the work in it.
export const needOf = (kind) => { const out = {}; for (const [, , m] of stepsOf(kind)) for (const k in m) out[k] = (out[k] || 0) + m[k]; return out; };
export const hoursOf = (kind) => stepsOf(kind).reduce((a, s) => a + s[1], 0);
// What must have arrived on site before step i can start: everything for steps 0..i.
export const needBy = (kind, i) => { const st = stepsOf(kind), out = {}; for (let s = 0; s <= i; s++) for (const k in st[s][2]) out[k] = (out[k] || 0) + st[s][2][k]; return out; };
