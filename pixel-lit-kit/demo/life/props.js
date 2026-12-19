import * as THREE from 'three';
import { createHeap, leaves, rand } from '../foliage.js?b=69';

// Props and animals for Emberwick. Same rules as every model in the kit:
// plain geometry, flat colours, a `kind` per mesh; the baker does the rest.
const part = (geometry, color, kind = 'matte') => { const m = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color })); m.userData.kind = kind; return m; };
const put = (parent, m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); parent.add(m); return m; };
const TAU = Math.PI * 2;

export const PALETTE = {
  blades: ['#1d3a36', '#2c5942', '#4c7d44', '#8aab4e'], flowers: ['#f3e7c4', '#eaa23a', '#d9583a', '#b9a2e2', '#7fc5d8'], soil: '#3b302a',
  stone: '#737b88', stoneDark: '#4a505c', bark: '#5b4134', leaves: ['#2c6a5a', '#3f8b63', '#80b16a'], flame: '#ffc45a', ember: '#ff7a2e',
};

// A model whose look depends on a level: frame f of n shows level f.
const levels = (root, groups) => ({ object: root, frames: groups.length + 1, pose: (_, t) => { const level = Math.round(t * (groups.length + 1)); groups.forEach((g, i) => { g.visible = i < level; }); } });

export function makeTent(color = '#b9a27a') {
  const root = new THREE.Group();
  const cloth = put(root, part(new THREE.ConeGeometry(1.25, 1.55, 4, 1), color), 0, 0.775, 0); cloth.rotation.y = Math.PI / 4;
  put(root, part(new THREE.ConeGeometry(0.42, 0.95, 3, 1), '#2a221d'), 0, 0.47, 0.72).rotation.y = Math.PI;
  put(root, part(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 5), '#5b4134'), 0, 1.65, 0);
  put(root, part(new THREE.BoxGeometry(0.22, 0.14, 0.02), '#c9453d'), 0.12, 1.72, 0);
  return { object: root };
}
export function makeWoodpile() {
  const root = new THREE.Group(), groups = [];
  put(root, part(new THREE.BoxGeometry(0.08, 0.5, 0.08), '#4a3628'), -0.55, 0.25, 0); put(root, part(new THREE.BoxGeometry(0.08, 0.5, 0.08), '#4a3628'), 0.55, 0.25, 0);
  for (let row = 0; row < 3; row++) {
    const g = new THREE.Group(); root.add(g); groups.push(g);
    for (let i = 0; i < 4 - row; i++) {
      const log = put(g, part(new THREE.CylinderGeometry(0.11, 0.11, 0.8, 7), i % 2 ? '#6b4a36' : '#7a5a3c'), -0.36 + i * 0.24 + row * 0.12, 0.11 + row * 0.2, 0); log.rotation.x = Math.PI / 2;
      put(g, part(new THREE.CylinderGeometry(0.075, 0.075, 0.81, 7), '#c9a877'), log.position.x, log.position.y, 0).rotation.x = Math.PI / 2;
    }
  }
  return levels(root, groups);
}
export function makePantry() {
  const root = new THREE.Group(), groups = [];
  put(root, part(new THREE.BoxGeometry(0.9, 0.5, 0.65), '#7a5a3c'), 0, 0.25, 0); put(root, part(new THREE.BoxGeometry(0.94, 0.08, 0.69), '#5b4134'), 0, 0.12, 0); put(root, part(new THREE.BoxGeometry(0.94, 0.06, 0.69), '#5b4134'), 0, 0.47, 0);
  put(root, part(new THREE.BoxGeometry(0.8, 0.02, 0.55), '#2a221d'), 0, 0.505, 0);
  const berry = ['#c0483c', '#8b3a6a', '#d9583a'];
  for (let level = 0; level < 3; level++) {
    const g = new THREE.Group(); root.add(g); groups.push(g);
    for (let i = 0; i < 7; i++) { const a = i * 2.4 + level, r = 0.1 + (i % 3) * 0.1; put(g, part(new THREE.SphereGeometry(0.085, 6, 5), berry[(i + level) % 3]), Math.cos(a) * r * 1.3, 0.54 + level * 0.11, Math.sin(a) * r * 0.9); }
  }
  return levels(root, groups);
}
// A berry bush. Frames: bare of fruit, in fruit. Leaves and berries are for the eye only; one plate through its middle throws its shadow.
const BUSH = ['#1e4b40', '#2c6a5a', '#357a5c', '#3f8b63', '#5aa070'];
export function makeBush(seed = 1) {
  const root = new THREE.Group(), r = rand(seed * 17 + 3), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const clumps = [[0, 0.3, 0, 0.36], [0.26, 0.25, 0.08, 0.26], [-0.25, 0.27, -0.07, 0.27], [0.04, 0.47, -0.08, 0.25]].map(([x, y, z, rad]) => ({ c: V(x, y, z), rx: rad, ry: rad * 0.86, rz: rad }));
  root.add(leaves(createHeap(), clumps, BUSH, { r, tuft: 0.09, low: 0, high: 0.72, centre: V(0, 0.1, 0) }).seen(), createHeap().disc(V(0, 0.3, 0), 0.42).cast());
  // berries sit out on the leaves, where a hand can reach them
  const berries = createHeap();
  for (let i = 0, n = 0; n < 10 && i < 40; i++) {
    const k = clumps[i % clumps.length], a = r() * TAU, up = 0.1 + r() * 0.75, flat = Math.sqrt(1 - up * up), at = V(k.c.x + Math.cos(a) * flat * k.rx * 1.13, k.c.y + up * k.ry * 1.13, k.c.z + Math.sin(a) * flat * k.rz * 1.13);
    if (clumps.some((q) => q !== k && at.distanceTo(q.c) < q.rx * 1.08)) continue;
    berries.ball(at, 0.062, 0.062, 0.062, '#d8443c', { detail: 0 }); n++;
  }
  const fruit = berries.seen(); root.add(fruit);
  return levels(root, [fruit]);
}
// --- stone that reads as stone (build 62) --------------------------------------------------
// A stone is a stack of rings of points (the same number in each), bottom to top, closed over by a fan to its crown.
// Each facet between two rings is two flat triangles that do not lie in one plane (the points are nudged), so the light
// breaks on it in chunks; and each takes a tone of its own, the greys and the ochre-stained stone a step apart in value,
// so the stone reads as rough at the scale it is drawn (a facet is two or three texels across, never a fine grain).
// Low down the facets go to moss, and here and there a patch of lichen lies on one, a little proud of it. All colour is
// painted into one mesh (foliage.js createHeap), so a stone is one draw.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// A hash in [0, 1) of three small whole numbers: which tone a facet takes, the same at every bake.
const hash = (a, b, c) => { let x = Math.imul(a + 0x9e37, 0x85ebca6b) ^ Math.imul(b + 0x7f4a, 0xc2b2ae35) ^ Math.imul(c + 0x1656, 0x27d4eb2f); x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); x ^= x >>> 12; return (x >>> 0) / 4294967296; };
export const ROCK = {
  dark: '#4b4e56', mid: '#686b72', light: '#8a8985', warm: '#7f735e', ochre: '#8e7550',
  lichen: '#b3ae78', lichenGold: '#c39446', moss: '#557236', mossDark: '#38502c', cut: '#2e3036', snow: '#e8eef2',
};
// rings: [[V, ...], ...] bottom to top; crown: the point the top ring closes to.
//   seed: which tones; moss: up to what height facets may be moss (and how likely, mossShare); lichen: how likely a facet
//   higher up carries a patch; warm: how likely a facet is the ochre-stained stone; snow: the crown under snow
export function roughStone(heap, rings, crown, { seed = 1, tones = ROCK, moss = 0, mossShare = 0.6, lichen = 0.12, warm = 0.16, snow = false } = {}) {
  const k = rings[0].length, mid = V(), n = V(), e1 = V(), e2 = V();
  const axis = (i) => rings[i].reduce((s, p) => s.add(p), V()).multiplyScalar(1 / k);
  const toneOf = (i, j, half, low) => {
    const h = hash(i * 7 + half, j, seed);
    if (low < moss && hash(j, i, seed + 11) < mossShare * (1 - low / moss)) return h < 0.5 ? tones.moss : tones.mossDark;
    return h < 0.2 ? tones.dark : h < 0.2 + warm ? tones.warm : h < 0.62 ? tones.mid : h < 0.9 ? tones.light : tones.ochre;
  };
  // a patch of lichen on the triangle a b c: the triangle drawn smaller about its middle, a hair proud of it
  const patch = (a, b, c, color, s) => {
    mid.copy(a).add(b).add(c).multiplyScalar(1 / 3); e1.subVectors(b, a); e2.subVectors(c, a); n.crossVectors(e1, e2).normalize();
    const shrink = (p) => p.clone().sub(mid).multiplyScalar(s).add(mid).addScaledVector(n, 0.01);
    heap.tri(shrink(a), shrink(b), shrink(c), color, mid.clone().addScaledVector(n, -1));
  };
  for (let i = 0; i + 1 < rings.length; i++) {
    const inside = axis(i).add(axis(i + 1)).multiplyScalar(0.5);
    for (let j = 0; j < k; j++) {
      const a = rings[i][j], b = rings[i][(j + 1) % k], c = rings[i + 1][(j + 1) % k], d = rings[i + 1][j], low = Math.min(a.y, b.y) - rings[0][0].y;
      const t0 = toneOf(i, j, 0, low), t1 = hash(i, j, seed + 5) < 0.55 ? t0 : toneOf(i, j, 1, low);
      heap.tri(a, b, c, t0, inside).tri(a, c, d, t1, inside);
      if (low > moss * 0.6 && hash(i, j, seed + 23) < lichen) patch(a, c, d, hash(j, i, seed + 29) < 0.6 ? tones.lichen : tones.lichenGold, 0.55 + 0.2 * hash(i, j, seed + 31));
    }
  }
  const top = rings[rings.length - 1], under = axis(rings.length - 1).setY(crown.y - 1);
  for (let j = 0; j < k; j++) {
    const a = top[j], b = top[(j + 1) % k];
    heap.tri(a, b, crown, hash(rings.length, j, seed) < 0.5 ? tones.light : tones.mid, under);
    if (snow) heap.tri(a.clone().setY(a.y + 0.035), b.clone().setY(b.y + 0.035), crown.clone().setY(crown.y + 0.04), tones.snow, under);
  }
  return heap;
}
// A ring of eight points round a rounded box w x d at height y (corners and the middles of the sides), each pushed in or
// out a little (by seed, ring i), the ring shifted by [dx, dz].
export function stoneRing(y, w, d, i, seed, { jitter = 0.1, lift = 0, dx = 0, dz = 0, round = 0.72 } = {}) {
  const out = [];
  for (let j = 0; j < 8; j++) {
    const t = j / 8 * Math.PI * 2 + Math.PI / 8, c = Math.cos(t), s = Math.sin(t), r = 1 + (hash(i, j, seed + 41) - 0.5) * 2 * jitter;
    const x = Math.sign(c) * Math.pow(Math.abs(c), round) * w / 2 * r, z = Math.sign(s) * Math.pow(Math.abs(s), round) * d / 2 * r;
    out.push(V(x + dx, y + (hash(j, i, seed + 43) - 0.5) * 2 * lift, z + dz));
  }
  return out;
}
// A hewn block w x h x d standing on y0 about x, z: its sides, a bevel where the edges have been knocked off, and a top
// that is not quite flat.
export function hewn(heap, x, y0, z, w, h, d, { seed = 1, bevel = 0.05, turn = 0, ...o } = {}) {
  const rot = (p) => { const c = Math.cos(turn), s = Math.sin(turn), px = p.x, pz = p.z; p.x = x + px * c + pz * s; p.z = z - px * s + pz * c; return p; };
  const rings = [stoneRing(y0, w, d, 0, seed, { jitter: 0.04 }), stoneRing(y0 + h - bevel, w, d, 1, seed, { jitter: 0.06, lift: 0.025 }), stoneRing(y0 + h, w - 2.2 * bevel, d - 2.2 * bevel, 2, seed, { jitter: 0.05, lift: 0.015 })].map((r) => r.map(rot));
  return roughStone(heap, rings, rot(V(0.02 * (hash(seed, 1, 2) - 0.5), y0 + h + 0.025, 0)), { seed, ...o });
}

// A village shrine, for the dead: an altar stone, rough-hewn, on a base of laid stones, and offerings on it and at its
// foot. The parts, by the step of the work that brings them (stages.js builds it in these steps; makeShrine shows it whole):
//   base       the base stones: a platform of six and two lower step stones in front, the joints between them dark
//   altar      the altar stone, about 0.65 wide and as tall, standing on the platform; moss at its foot, lichen on it
//   greens     the first offerings: a wreath leant on the altar's front, a sheaf of bound grass, a posy on the step
//   gifts      the rest: bread and a bowl on the altar, two candles, a clay lamp on the step
//   flames     the candles' and the lamp's flames (kind 'glow'; the Saga's page lights the shrine after dark too, page/houseview.js)
// Each is a group made afresh. { snow: true } lays snow on the stones and the altar's top.
export const SHRINE = { altarY: 0.18, altarH: 0.64, altarZ: -0.08 };
export function shrineParts({ snow = false } = {}) {
  const { altarY, altarH, altarZ } = SHRINE, top = altarY + altarH, EARTH = '#2f2620', P = PALETTE;
  const base = new THREE.Group(), altar = new THREE.Group(), greens = new THREE.Group(), gifts = new THREE.Group(), flames = new THREE.Group();
  {
    // (two meshes: the back row, with the earth packed between and under the stones, what shows in their joints; and the
    // front row and the step stones)
    const back = createHeap(), front = createHeap();
    back.tri(V(-0.5, 0.1, -0.44), V(-0.5, 0.1, 0.3), V(0.5, 0.1, 0.3), EARTH, V(0, 0, 0)).tri(V(-0.5, 0.1, -0.44), V(0.5, 0.1, 0.3), V(0.5, 0.1, -0.44), EARTH, V(0, 0, 0));
    back.tri(V(-0.36, 0.05, 0.3), V(-0.36, 0.05, 0.52), V(0.4, 0.05, 0.52), EARTH, V(0, 0, 0.4)).tri(V(-0.36, 0.05, 0.3), V(0.4, 0.05, 0.52), V(0.4, 0.05, 0.3), EARTH, V(0, 0, 0.4));
    const stones = [[-0.34, -0.26, 0.3, 0.33], [0, -0.27, 0.34, 0.32], [0.34, -0.25, 0.31, 0.35], [-0.33, 0.1, 0.32, 0.36], [0.01, 0.12, 0.33, 0.33], [0.35, 0.1, 0.29, 0.35]];
    stones.forEach(([x, z, w, d], i) => hewn(i < 3 ? back : front, x, 0, z, w, altarY + 0.01 * (i % 3), d, { seed: 31 + i, bevel: 0.04, turn: (hash(i, 3, 5) - 0.5) * 0.12, moss: 0.06, lichen: 0.2, snow }));
    [[-0.17, 0.42, 0.36, 0.24], [0.21, 0.43, 0.32, 0.22]].forEach(([x, z, w, d], i) => hewn(front, x, 0, z, w, 0.11, d, { seed: 51 + i, bevel: 0.035, turn: (i - 0.5) * 0.14, moss: 0.05, mossShare: 0.8, lichen: 0.15, snow }));
    base.add(back.mesh(), front.mesh());
  }
  {
    const h = createHeap();
    // the body of it, and a broad capstone laid over it, paler, standing out over the body all round (a dark line of shade
    // under its lip: what makes it read as a table of stone, an altar, and not a block)
    hewn(h, 0, altarY - 0.02, altarZ, 0.56, altarH - 0.1, 0.36, { seed: 7, bevel: 0.05, turn: 0.04, moss: 0.12, mossShare: 0.55, lichen: 0.2, warm: 0.12 });
    hewn(h, 0.01, altarY + altarH - 0.14, altarZ + 0.01, 0.86, 0.14, 0.56, { seed: 9, bevel: 0.035, turn: -0.03, lichen: 0.3, warm: 0.08, tones: { ...ROCK, dark: '#5c5e63', mid: '#7b7b7c', light: '#9a978e' }, snow });
    altar.add(h.mesh());
  }
  {
    const h = createHeap(), front = altarZ + 0.2, GREEN = ['#3d5f32', '#5a7d3c', '#2f4a2a'], FLOWER = P.flowers;
    // a wreath of greenery and flowers, leant back against the altar's front
    for (let i = 0; i < 10; i++) { const t = i / 10 * Math.PI * 2, x = Math.cos(t) * 0.14, y = altarY + 0.19 + Math.sin(t) * 0.14; h.ball(V(x, y, front + 0.02 - (y - altarY) * 0.1), 0.06, 0.06, 0.045, i % 3 === 2 ? FLOWER[(i / 3 | 0) + 1] : GREEN[i % 2], { detail: 0, rough: 0.3, seed: i }); }
    // a sheaf of grass bound at the waist, leant against the altar's side
    h.limb(V(0.38, altarY, altarZ + 0.08), V(0.36, altarY + 0.2, altarZ + 0.07), 0.06, 0.04, '#9a8a40', 6).limb(V(0.36, altarY + 0.2, altarZ + 0.07), V(0.34, altarY + 0.38, altarZ + 0.06), 0.04, 0.075, '#c2a64c', 6);
    h.limb(V(0.362, altarY + 0.17, altarZ + 0.07), V(0.358, altarY + 0.23, altarZ + 0.07), 0.05, 0.05, '#5a3c22', 6);
    // a posy laid on the step: stalks, and the heads at one end
    h.limb(V(0.06, 0.12, 0.47), V(0.3, 0.13, 0.4), 0.03, 0.035, GREEN[0], 5);
    [[0.3, 0.16, 0.41, 2], [0.34, 0.15, 0.45, 0], [0.27, 0.15, 0.36, 3], [0.33, 0.17, 0.37, 1]].forEach(([x, y, z, c], i) => h.ball(V(x, y, z), 0.042, 0.036, 0.042, FLOWER[c], { detail: 0, rough: 0.25, seed: 40 + i }));
    greens.add(h.mesh());
  }
  {
    const h = createHeap(), CANDLE = '#e2d6ae', CLAY = '#94573a';
    // a round loaf, and a clay bowl of something offered, on the altar's top
    h.ball(V(-0.08, top + 0.05, altarZ - 0.06), 0.11, 0.06, 0.09, '#a86c34', { detail: 1, rough: 0.15, seed: 3 }).ball(V(-0.09, top + 0.085, altarZ - 0.07), 0.07, 0.03, 0.05, '#d09a52', { detail: 0, seed: 4 });
    h.limb(V(0.15, top - 0.005, altarZ - 0.04), V(0.15, top + 0.08, altarZ - 0.04), 0.075, 0.11, CLAY, 7).disc(V(0.15, top + 0.082, altarZ - 0.04), 0.085, '#3a2418', 7);
    // two candles at the front corners, and a clay lamp on the step
    const CANDLES = [[-0.3, altarZ + 0.16, 0.2], [0.3, altarZ + 0.18, 0.14], [-0.19, altarZ + 0.19, 0.1]];
    for (const [x, z, tall] of CANDLES) h.limb(V(x, top - 0.01, z), V(x, top + tall, z), 0.038, 0.038, CANDLE, 6);
    h.limb(V(-0.17, 0.1, 0.44), V(-0.17, 0.17, 0.44), 0.06, 0.08, CLAY, 7).disc(V(-0.17, 0.172, 0.44), 0.06, '#2a1c14', 7);
    gifts.add(h.mesh());
    const f = createHeap();
    for (const [x, y, z] of [...CANDLES.map(([x, z, tall]) => [x, top + tall, z]), [-0.17, 0.17, 0.44]]) f.ball(V(x, y + 0.045, z), 0.045, 0.07, 0.045, P.ember, { detail: 0 }).ball(V(x, y + 0.06, z + 0.014), 0.028, 0.05, 0.028, P.flame, { detail: 0 });
    flames.add(f.mesh('glow'));
  }
  return { base, altar, greens, gifts, flames };
}
export function makeShrine() {
  const root = new THREE.Group(), { base, altar, greens, gifts, flames } = shrineParts();
  root.add(base, altar, greens, gifts, flames);
  return { object: root };
}
export function makeDummy() {
  const root = new THREE.Group();
  put(root, part(new THREE.CylinderGeometry(0.06, 0.07, 1.5, 6), '#5b4134'), 0, 0.75, 0); put(root, part(new THREE.BoxGeometry(1.0, 0.08, 0.08), '#5b4134'), 0, 1.15, 0);
  put(root, part(new THREE.CylinderGeometry(0.2, 0.17, 0.6, 8), '#d9c07a'), 0, 0.95, 0); put(root, part(new THREE.SphereGeometry(0.17, 8, 6), '#d9c07a'), 0, 1.5, 0);
  put(root, part(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 10), '#c9453d'), 0, 1.0, 0.16).rotation.x = Math.PI / 2;
  return { object: root };
}

// Sheep. One sheet serves the whole flock. Columns: walk x4, graze x2, idle x1.
export const SHEEP_CLIPS = [['walk', 4], ['graze', 2], ['idle', 1]];
export function makeSheep() {
  const root = new THREE.Group(), body = new THREE.Group(), neck = new THREE.Group(), legs = [];
  root.add(body); body.position.y = 0.42;
  const wool = put(body, part(new THREE.IcosahedronGeometry(0.3, 1), '#e9e2cf'), 0, 0, 0); wool.scale.set(0.95, 0.85, 1.3);
  put(body, part(new THREE.IcosahedronGeometry(0.1, 0), '#e9e2cf'), 0, 0.08, -0.38);
  neck.position.set(0, 0.1, 0.32); body.add(neck);
  put(neck, part(new THREE.BoxGeometry(0.17, 0.17, 0.24), '#2a2430'), 0, 0.05, 0.14);
  for (const s of [-1, 1]) put(neck, part(new THREE.BoxGeometry(0.1, 0.04, 0.06), '#2a2430'), s * 0.12, 0.1, 0.06);
  for (const [x, z] of [[-0.14, 0.22], [0.14, 0.22], [-0.14, -0.22], [0.14, -0.22]]) { const g = new THREE.Group(); g.position.set(x, -0.12, z); body.add(g); put(g, part(new THREE.CylinderGeometry(0.04, 0.035, 0.3, 5), '#2a2430'), 0, -0.15, 0); legs.push(g); }
  const total = SHEEP_CLIPS.reduce((a, [, n]) => a + n, 0);
  const pose = (_, t) => {
    let col = Math.round(t * total) % total, clip = 'idle', phase = 0;
    for (const [name, n] of SHEEP_CLIPS) { if (col < n) { clip = name; phase = col / n * TAU; break; } col -= n; }
    legs.forEach((g, i) => { g.rotation.x = clip === 'walk' ? Math.sin(phase + (i % 3 === 0 ? 0 : Math.PI)) * 0.6 : 0; });
    body.position.y = 0.42 + (clip === 'walk' ? Math.abs(Math.sin(phase)) * 0.03 : 0);
    neck.rotation.x = clip === 'graze' ? 1.0 + 0.15 * Math.sin(phase) : clip === 'walk' ? 0.1 * Math.sin(phase * 2) : -0.1;
  };
  pose(null, 0);
  return { object: root, pose, frames: total };
}
