// Emberwick Saga: how things are built. Each building is a list of real steps.
// A step is [what it is, hours of one person's work, materials that must be on site first, how the work looks].
// The simulation works through the steps in order; the picture shows one frame per finished step.
export const BUILD = {
  tent: { w: 2, d: 2, cap: 3, home: true, block: 1, steps: [
    ['pitch the tent', 0.7, {}, 'raise']] },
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
};
// Everything a building needs in total, and the work in it.
export const needOf = (kind) => { const out = {}; for (const [, , m] of BUILD[kind].steps) for (const k in m) out[k] = (out[k] || 0) + m[k]; return out; };
export const hoursOf = (kind) => BUILD[kind].steps.reduce((a, s) => a + s[1], 0);
// What must have arrived on site before step i can start: everything for steps 0..i.
export const needBy = (kind, i) => { const out = {}; for (let s = 0; s <= i; s++) for (const k in BUILD[kind].steps[s][2]) out[k] = (out[k] || 0) + BUILD[kind].steps[s][2][k]; return out; };
