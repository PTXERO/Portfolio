import * as THREE from 'three';
import { PALETTE as BASE, makeTent, makeBush, makeSheep, SHEEP_CLIPS, makeShrine } from '../../life/props.js?b=24';
import { makeFire, makeStone } from '../../models.js?b=24';
import { createHeap, leaves, crownShade, timber, snowOn, boughs, spire, growBroadleaf, growConifer } from '../../foliage.js?b=24';

// Props, buildings, plants and animals for Emberwick Saga. Same rules as every
// model in the kit: plain geometry, flat colours, a `kind` per mesh.
// One world unit is one map tile. Doors face +Z.
export { makeTent, makeBush, makeSheep, SHEEP_CLIPS, makeShrine, makeFire, makeStone };   // makeFire(PALETTE), makeStone(PALETTE, seed)

export const PALETTE = {
  ...BASE,
  timber: '#6b4a36', timberDark: '#4a3628', timberLight: '#8a6a48', wattle: '#b59a6e', daub: '#c9b48a', thatch: '#b8974e', thatchDark: '#8f7238',
  clay: '#a8684a', cloth: ['#c9453d', '#3f6b9e', '#d9a441', '#6a8f5a'], snow: '#e8eef2', door: '#2a221d',
  // leaves and needles come in five tones, deepest first; an autumn oak takes one of three such sets for each of its clumps
  pine: ['#173f3a', '#24584c', '#2f6b58', '#3d7a5e', '#4f9068'], pineSpring: '#78b472',
  oak: {
    spring: ['#2a6040', '#3f8348', '#5a9f52', '#7cba5e', '#a2d470'], summer: ['#1d4a3c', '#27603f', '#32774a', '#479458', '#6db365'], sunlit: ['#2a5a34', '#3b7340', '#4c8a48', '#68a552', '#8cc060'],
    autumn: [['#8a3a24', '#b4552a', '#d9772e', '#e89a3c', '#f4bf58'], ['#742a2c', '#9e3530', '#c9453d', '#de6a45', '#ee9455'], ['#96672a', '#c08a30', '#e0aa3a', '#eec458', '#f8dd80']],
  },
  blossom: '#f2c2d2', grain: '#dcb548', grainDark: '#b8923a', sprout: '#7fb85a', furrow: '#3a2a22', furrowLight: '#4c382c',
  iron: '#8a94a6', rust: '#b8623a', azure: '#5fa0d8', star: '#9fe8ff', scorch: '#1c1a1e',
};
const P = PALETTE, TAU = Math.PI * 2;

const part = (geometry, color, kind = 'matte') => { const m = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color })); m.userData.kind = kind; return m; };
const put = (parent, m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); parent.add(m); return m; };
const box = (w, h, d, color, kind) => part(new THREE.BoxGeometry(w, h, d), color, kind);
const cyl = (r0, r1, h, color, n = 7, kind) => part(new THREE.CylinderGeometry(r0, r1, h, n), color, kind);
const group = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
const rand = (seed) => { let s = (seed * 2654435761 + 1013904223) >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
// Faceted blob: nudge each vertex by a hash of its position, then flat normals.
function lump(radius, detail, jitter, seed) {
  const g = new THREE.IcosahedronGeometry(radius, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.19) * 43758.5453, k = 1 + ((h - Math.floor(h)) - 0.5) * jitter;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  return g;
}
// Frame f of n shows exactly groups[f] (plus whatever is always there).
const states = (root, groups) => { const n = groups.length, pose = (_, t) => { const f = Math.round(t * n) % n; groups.forEach((g, i) => { g.visible = i === f; }); }; pose(null, 0); return { object: root, frames: n, pose }; };
// A pitched roof: a triangular prism along X (ridge along X), w wide, d deep, h tall.
function gable(w, d, h, color) {
  const s = new THREE.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2);
  return part(g, color);
}
const door = (parent, x, z, w = 0.42, h = 0.9) => put(parent, box(w, h, 0.06, P.door), x, h / 2, z);

// --- homes and workshops ----------------------------------------------------------
// A 2x2 hut. 0: gabled timber-and-daub; 1: round wattle hut with a cone roof; 2: long low house with a hipped roof and a lean-to.
export function makeHut(variant = 0, roof = P.thatch) {
  const root = new THREE.Group();
  if (variant === 1) {
    put(root, cyl(0.88, 0.92, 1.05, P.wattle, 10), 0, 0.525, 0);
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + 0.31; put(root, box(0.07, 1.05, 0.07, P.timberDark), Math.cos(a) * 0.9, 0.525, Math.sin(a) * 0.9); }
    put(root, part(new THREE.ConeGeometry(1.22, 1.3, 10), roof), 0, 1.68, 0);
    put(root, part(new THREE.ConeGeometry(0.5, 0.5, 10), P.thatchDark), 0, 2.12, 0);
    door(root, 0, 0.9);
  } else if (variant === 2) {
    put(root, box(1.8, 0.9, 1.3, P.daub), 0, 0.45, -0.15);
    for (const x of [-0.9, -0.3, 0.3, 0.9]) put(root, box(0.08, 0.92, 0.08, P.timber), x, 0.46, 0.5);
    const top = put(root, part(new THREE.ConeGeometry(1.42, 1.15, 4), roof), 0, 1.47, -0.15); top.rotation.y = Math.PI / 4; top.scale.set(1, 1, 0.78);
    put(root, box(0.7, 0.06, 0.5, P.thatchDark), 0.5, 0.8, 0.72).rotation.x = 0.35;
    for (const x of [0.2, 0.8]) put(root, box(0.06, 0.7, 0.06, P.timberDark), x, 0.35, 0.92);
    door(root, -0.35, 0.51); put(root, box(0.26, 0.22, 0.05, P.door), 0.45, 0.6, 0.51);
  } else {
    put(root, box(1.7, 1.0, 1.5, P.daub), 0, 0.5, 0);
    for (const [x, z] of [[-0.85, 0.75], [0.85, 0.75], [-0.85, -0.75], [0.85, -0.75]]) put(root, box(0.1, 1.02, 0.1, P.timber), x, 0.51, z);
    put(root, box(1.72, 0.08, 0.06, P.timber), 0, 0.98, 0.76); put(root, box(1.72, 0.08, 0.06, P.timber), 0, 0.5, 0.76);
    put(root, gable(1.96, 1.9, 1.15, roof), 0, 1.0, 0); put(root, box(2.0, 0.07, 0.14, P.thatchDark), 0, 2.14, 0);
    for (const s of [-1, 1]) put(root, box(0.05, 0.9, 1.3, P.wattle), s * 0.86, 1.3, 0).scale.set(1, 0.6, 0.6);
    door(root, -0.3, 0.77); put(root, box(0.28, 0.24, 0.05, P.door), 0.42, 0.62, 0.77);
    put(root, box(0.16, 0.5, 0.16, P.stoneDark), 0.55, 1.95, -0.3);
  }
  return { object: root };
}
// A building site for a 2x2 footprint. Frames: stakes and rope / walls half up / frame with roof beams.
export function makeSite() {
  const root = new THREE.Group(), a = new THREE.Group(), b = new THREE.Group(), c = new THREE.Group(); root.add(a, b, c);
  const corners = [[-0.85, 0.75], [0.85, 0.75], [0.85, -0.75], [-0.85, -0.75]];
  put(root, box(0.5, 0.16, 0.34, P.timberLight), 1.0, 0.08, 0.95); put(root, box(0.5, 0.12, 0.3, P.timber), 1.02, 0.22, 0.95).rotation.y = 0.3;      // a stack of planks
  corners.forEach(([x, z], i) => {
    put(a, box(0.07, 0.42, 0.07, P.timberLight), x, 0.21, z);
    const [nx, nz] = corners[(i + 1) % 4], rope = put(a, box(Math.hypot(nx - x, nz - z), 0.03, 0.03, '#d9c07a'), (x + nx) / 2, 0.36, (z + nz) / 2); rope.rotation.y = Math.atan2(-(nz - z), nx - x);
    for (const [g, h] of [[b, 0.7], [c, 1.05]]) put(g, box(0.1, h, 0.1, P.timber), x, h / 2, z);
  });
  for (const g of [b, c]) { put(g, box(1.7, 0.08, 0.08, P.timber), 0, 0.3, -0.75); put(g, box(0.08, 0.08, 1.5, P.timber), -0.85, 0.3, 0); put(g, box(0.08, 0.08, 1.5, P.timber), 0.85, 0.3, 0); put(g, box(1.7, 0.36, 0.05, P.wattle), 0, 0.18, -0.75); }
  put(b, box(0.06, 0.36, 1.5, P.wattle), -0.85, 0.18, 0);
  for (const z of [-0.75, 0.75]) put(c, box(1.7, 0.08, 0.08, P.timber), 0, 1.02, z);
  for (const x of [-0.85, 0.85]) put(c, box(0.08, 0.08, 1.5, P.timber), x, 1.02, 0);
  for (const x of [-0.85, -0.28, 0.28, 0.85]) for (const s of [-1, 1]) { const r = put(c, box(0.07, 1.2, 0.07, P.timberLight), x, 1.5, s * 0.42); r.rotation.x = -s * 0.72; }
  put(c, box(1.8, 0.08, 0.08, P.timberLight), 0, 1.95, 0); put(c, box(0.06, 0.7, 1.5, P.wattle), -0.85, 0.35, 0);
  return states(root, [a, b, c]);
}
// 3x2 storehouse on stone footings, with sacks and barrels by the door.
export function makeStore() {
  const root = new THREE.Group();
  put(root, box(2.7, 0.16, 1.7, P.stoneDark), 0, 0.08, -0.05);
  put(root, box(2.6, 1.05, 1.6, P.timberLight), 0, 0.68, -0.05);
  for (let i = 0; i < 7; i++) put(root, box(0.07, 1.05, 0.05, P.timber), -1.3 + i * 0.433, 0.68, 0.76);
  put(root, gable(2.9, 2.0, 1.1, P.thatch), 0, 1.2, -0.05); put(root, box(2.94, 0.07, 0.14, P.thatchDark), 0, 2.3, -0.05);
  put(root, box(0.7, 0.95, 0.06, P.door), 0, 0.63, 0.77); put(root, box(0.8, 0.07, 0.08, P.timberDark), 0, 1.13, 0.78);
  for (const [x, z, c] of [[0.75, 1.0, '#c9b48a'], [1.0, 0.95, '#b59a6e'], [0.88, 1.0, '#d9c8a0']]) { const s = put(root, part(lump(0.2, 1, 0.2, x * 9), c), x, c === '#d9c8a0' ? 0.42 : 0.17, z); s.scale.set(1, 0.85, 0.8); }
  for (const [x, z] of [[-0.8, 0.98], [-1.12, 0.95]]) { put(root, cyl(0.17, 0.17, 0.42, P.timber, 9), x, 0.21, z); put(root, cyl(0.18, 0.18, 0.05, P.iron, 9, 'metal'), x, 0.32, z); put(root, cyl(0.18, 0.18, 0.05, P.iron, 9, 'metal'), x, 0.1, z); }
  return { object: root };
}
// 2x2 stone forge: chimney, glowing mouth, anvil out front.
export function makeSmithy() {
  const root = new THREE.Group();
  put(root, box(1.7, 1.0, 1.2, P.stone), 0, 0.5, -0.3);
  for (let i = 0; i < 7; i++) put(root, box(0.36, 0.2, 0.04, P.stoneDark), -0.65 + (i % 4) * 0.44 + (i > 3 ? 0.2 : 0), 0.3 + (i > 3 ? 0.4 : 0), 0.31);
  put(root, gable(1.9, 1.5, 0.6, P.timberDark), 0, 1.0, -0.3);
  put(root, box(0.42, 1.5, 0.42, P.stoneDark), 0.55, 1.35, -0.55); put(root, box(0.5, 0.1, 0.5, P.stone), 0.55, 2.12, -0.55);
  put(root, box(0.5, 0.42, 0.08, '#1c1a1e'), -0.3, 0.42, 0.31); put(root, box(0.36, 0.26, 0.06, P.ember, 'glow'), -0.3, 0.38, 0.35); put(root, box(0.2, 0.12, 0.05, P.flame, 'glow'), -0.3, 0.33, 0.38);
  for (const x of [-0.82, 0.82]) put(root, box(0.08, 1.0, 0.08, P.timber), x, 0.5, 0.82);
  put(root, box(1.8, 0.06, 0.7, P.timberDark), 0, 1.02, 0.6).rotation.x = 0.16;
  put(root, cyl(0.16, 0.18, 0.36, P.timber, 8), 0.45, 0.18, 0.72); put(root, box(0.36, 0.12, 0.16, P.iron, 'metal'), 0.45, 0.42, 0.72); put(root, box(0.14, 0.08, 0.12, P.iron, 'metal'), 0.68, 0.43, 0.72);
  put(root, cyl(0.15, 0.13, 0.3, P.timberDark, 8), -0.72, 0.15, 0.78); put(root, cyl(0.13, 0.13, 0.02, '#3f6b9e', 8), -0.72, 0.3, 0.78);
  return { object: root };
}
// 2x2 open-sided weaver's shed with a loom and dyed cloth on a line.
export function makeLoom() {
  const root = new THREE.Group();
  for (const [x, z] of [[-0.85, 0.7], [0.85, 0.7], [-0.85, -0.7], [0.85, -0.7]]) put(root, box(0.09, 1.3, 0.09, P.timber), x, 0.65, z);
  put(root, box(1.8, 0.9, 0.06, P.wattle), 0, 0.45, -0.72);
  put(root, gable(2.0, 1.8, 0.7, P.thatch), 0, 1.3, 0); put(root, box(2.04, 0.06, 0.12, P.thatchDark), 0, 2.0, 0);
  for (const x of [-0.32, 0.32]) put(root, box(0.07, 1.0, 0.07, P.timberLight), x - 0.25, 0.5, -0.1).rotation.x = -0.18;
  put(root, box(0.78, 0.07, 0.07, P.timberLight), -0.25, 0.98, -0.19); put(root, box(0.78, 0.07, 0.07, P.timberLight), -0.25, 0.2, -0.04);
  const web = put(root, box(0.56, 0.74, 0.02, '#e9e2cf'), -0.25, 0.58, -0.1); web.rotation.x = -0.18;
  put(root, box(0.56, 0.26, 0.03, P.cloth[1]), -0.25, 0.34, -0.045).rotation.x = -0.18;
  put(root, box(1.7, 0.03, 0.03, '#d9c07a'), 0, 1.22, 0.7);
  P.cloth.slice(0, 3).forEach((c, i) => put(root, box(0.32, 0.5 + (i % 2) * 0.12, 0.03, c), -0.45 + i * 0.45, 0.95 - (i % 2) * 0.06, 0.7));
  put(root, part(lump(0.16, 1, 0.2, 3), '#e9e2cf'), 0.55, 0.14, 0.1); put(root, part(lump(0.13, 1, 0.2, 5), '#d9c8a0'), 0.72, 0.11, -0.12);
  return { object: root };
}
// 1x1 clay dome oven with a glowing mouth.
export function makeOven() {
  const root = new THREE.Group();
  put(root, cyl(0.44, 0.46, 0.22, P.stoneDark, 9), 0, 0.11, 0);
  const dome = put(root, part(new THREE.SphereGeometry(0.4, 9, 6, 0, TAU, 0, Math.PI / 2), P.clay), 0, 0.2, 0); dome.scale.y = 1.15;
  put(root, cyl(0.07, 0.09, 0.22, P.clay, 6), 0, 0.72, -0.1);
  put(root, box(0.24, 0.2, 0.06, '#1c1a1e'), 0, 0.33, 0.37); put(root, box(0.17, 0.12, 0.05, P.ember, 'glow'), 0, 0.31, 0.4); put(root, box(0.09, 0.06, 0.04, P.flame, 'glow'), 0, 0.29, 0.42);
  return { object: root };
}
// 1x1 well: stone ring, little roof, bucket.
export function makeWell() {
  const root = new THREE.Group();
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; put(root, box(0.26, 0.42, 0.14, i % 2 ? P.stone : P.stoneDark), Math.cos(a) * 0.36, 0.21, Math.sin(a) * 0.36).rotation.y = -a + Math.PI / 2; }
  put(root, cyl(0.3, 0.3, 0.02, '#24405a', 9), 0, 0.3, 0);
  for (const x of [-0.42, 0.42]) put(root, box(0.07, 1.25, 0.07, P.timber), x, 0.62, 0);
  put(root, cyl(0.04, 0.04, 0.9, P.timberDark, 6), 0, 1.02, 0).rotation.z = Math.PI / 2;
  put(root, gable(1.1, 0.8, 0.34, P.thatch), 0, 1.22, 0);
  put(root, box(0.02, 0.4, 0.02, '#d9c07a'), 0.1, 0.82, 0); put(root, cyl(0.09, 0.07, 0.14, P.timberLight, 7), 0.1, 0.6, 0);
  return { object: root };
}
// A grave. 0: headstone; 1: wooden marker; 2: small cairn.
export function makeGrave(variant = 0) {
  const root = new THREE.Group();
  const mound = put(root, part(lump(0.3, 1, 0.15, 4 + variant), '#4c382c'), 0, 0, 0.18); mound.scale.set(0.8, 0.22, 1.25);
  if (variant === 1) { put(root, box(0.07, 0.62, 0.06, P.timberLight), 0, 0.31, -0.2); put(root, box(0.34, 0.07, 0.06, P.timberLight), 0, 0.42, -0.2); }
  else if (variant === 2) { [[0, 0.1, -0.2, 0.17], [0.16, 0.08, -0.12, 0.12], [-0.15, 0.08, -0.16, 0.13], [0.02, 0.28, -0.2, 0.12], [0, 0.42, -0.2, 0.08]].forEach(([x, y, z, r], i) => put(root, part(lump(r, 0, 0.3, i + 2), i % 2 ? P.stone : P.stoneDark), x, y, z)); }
  else { put(root, box(0.34, 0.42, 0.1, P.stone), 0, 0.21, -0.2); put(root, cyl(0.17, 0.17, 0.1, P.stone, 8), 0, 0.42, -0.2).rotation.x = Math.PI / 2; put(root, box(0.16, 0.03, 0.02, P.stoneDark), 0, 0.34, -0.14); put(root, box(0.2, 0.03, 0.02, P.stoneDark), 0, 0.26, -0.14); }
  return { object: root };
}
// A tall carved standing stone with a painted band.
export function makeMonument() {
  const root = new THREE.Group();
  put(root, cyl(0.62, 0.7, 0.16, P.stoneDark, 8), 0, 0.08, 0);
  const stone = put(root, cyl(0.24, 0.38, 2.3, P.stone, 5), 0, 1.3, 0); stone.rotation.y = 0.3;
  put(root, cyl(0.335, 0.35, 0.2, '#c9453d', 5), 0, 1.0, 0).rotation.y = 0.3; put(root, cyl(0.305, 0.315, 0.07, '#d9a441', 5), 0, 1.24, 0).rotation.y = 0.3;
  put(root, part(new THREE.ConeGeometry(0.24, 0.3, 5), P.stone), 0, 2.6, 0).rotation.y = 0.3;
  for (const y of [1.6, 1.85, 2.1]) put(root, box(0.16 - (y - 1.6) * 0.1, 0.05, 0.03, P.stoneDark), 0, y, 0.27 - (y - 1.6) * 0.045);
  return { object: root };
}
// Watchtower on a 1x1 base with a brazier on the platform.
export function makeTower() {
  const root = new THREE.Group();
  for (const [x, z] of [[-0.42, 0.42], [0.42, 0.42], [0.42, -0.42], [-0.42, -0.42]]) { const leg = put(root, box(0.1, 2.7, 0.1, P.timber), x, 1.35, z); leg.rotation.set(-z * 0.1, 0, x * 0.1); }
  for (const y of [0.9, 1.8]) for (const s of [-1, 1]) { put(root, box(0.95, 0.07, 0.06, P.timberDark), 0, y, s * 0.4); put(root, box(0.06, 0.07, 0.95, P.timberDark), s * 0.4, y, 0); }
  const brace = put(root, box(1.25, 0.06, 0.05, P.timberDark), 0, 1.35, 0.42); brace.rotation.z = 0.78;
  put(root, box(1.3, 0.1, 1.3, P.timberLight), 0, 2.72, 0);
  for (const s of [-1, 1]) { put(root, box(1.3, 0.34, 0.06, P.timber), 0, 2.94, s * 0.62); put(root, box(0.06, 0.34, 1.3, P.timber), s * 0.62, 2.94, 0); }
  for (const [x, z] of [[-0.6, 0.6], [0.6, 0.6], [0.6, -0.6], [-0.6, -0.6]]) put(root, box(0.07, 0.85, 0.07, P.timber), x, 3.17, z);
  put(root, part(new THREE.ConeGeometry(1.05, 0.45, 4), P.thatch), 0, 3.8, 0).rotation.y = Math.PI / 4;
  put(root, cyl(0.16, 0.1, 0.16, P.iron, 7, 'metal'), 0, 2.9, 0); put(root, part(new THREE.ConeGeometry(0.13, 0.32, 6), P.ember, 'glow'), 0, 3.1, 0); put(root, part(new THREE.ConeGeometry(0.07, 0.2, 5), P.flame, 'glow'), 0, 3.06, 0);
  for (let i = 0; i < 6; i++) put(root, box(0.3, 0.05, 0.05, P.timberLight), -0.52, 0.3 + i * 0.4, 0.5);
  return { object: root };
}
// Fenced pen, 4x3, gate open on +Z, empty inside.
export function makePen() {
  const root = new THREE.Group(), W = 1.9, D = 1.4;
  const run = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 0.8)), yaw = Math.atan2(-(z1 - z0), x1 - x0);
    for (let i = 0; i <= n; i++) put(root, box(0.09, 0.62, 0.09, P.timber), x0 + (x1 - x0) * i / n, 0.31, z0 + (z1 - z0) * i / n);
    for (const y of [0.24, 0.48]) put(root, box(len, 0.06, 0.05, P.timberLight), (x0 + x1) / 2, y, (z0 + z1) / 2).rotation.y = yaw;
  };
  run(-W, -D, W, -D); run(-W, -D, -W, D); run(W, -D, W, D); run(-W, D, -0.6, D); run(0.6, D, W, D);
  const gate = group(root, 0.6, 0, D); gate.rotation.y = -1.1;
  for (const y of [0.22, 0.46]) put(gate, box(1.1, 0.06, 0.05, P.timberLight), -0.55, y, 0); put(gate, box(0.07, 0.56, 0.07, P.timber), -1.1, 0.28, 0); put(gate, box(1.2, 0.05, 0.04, P.timber), -0.55, 0.34, 0).rotation.z = 0.22;
  put(root, box(0.7, 0.2, 0.3, P.timberDark), -1.45, 0.1, -1.05); put(root, box(0.62, 0.03, 0.22, '#3f6b9e'), -1.45, 0.2, -1.05);       // trough
  const hay = put(root, part(lump(0.3, 1, 0.25, 8), P.grain), 1.4, 0.16, -1.0); hay.scale.set(1.2, 0.7, 1);
  return { object: root };
}
// One field tile. Frames: tilled with sprouts / knee-high green / tall golden grain / stubble.
export function makeCrop() {
  const root = new THREE.Group(), stages = [0, 1, 2, 3].map(() => group(root)), r = rand(5);
  put(root, box(1.06, 0.04, 1.06, P.furrow), 0, 0.02, 0);
  for (let i = 0; i < 4; i++) put(root, box(1.06, 0.07, 0.13, P.furrowLight), 0, 0.045, -0.39 + i * 0.26);
  for (let row = 0; row < 4; row++) for (let i = 0; i < 6; i++) {
    const x = -0.44 + i * 0.176 + (r() - 0.5) * 0.06, z = -0.39 + row * 0.26 + (r() - 0.5) * 0.05, k = 0.85 + r() * 0.3;
    put(stages[0], box(0.04, 0.09, 0.04, P.sprout), x, 0.12, z);
    put(stages[1], box(0.07, 0.4 * k, 0.07, i % 2 ? P.sprout : '#5a9a52'), x, 0.08 + 0.2 * k, z);
    put(stages[2], box(0.06, 0.78 * k, 0.06, i % 2 ? P.grainDark : P.grain), x, 0.08 + 0.39 * k, z); put(stages[2], box(0.1, 0.16, 0.1, P.grain), x, 0.1 + 0.78 * k, z);
    if ((i + row) % 2) put(stages[3], box(0.05, 0.1, 0.05, P.grainDark), x, 0.12, z);
  }
  return states(root, stages);
}

// --- plants and stone ----------------------------------------------------------------
// Sizes: 0 sapling (about 0.9 tall), 1 young (2.2), 2 grown (4.2); no two seeds are quite the same height.
// Frames are the seasons: spring, summer, autumn, winter. The stem and limbs are the same mesh in every frame;
// each season adds its leaves (the same tufts in other colours, with blossom among them in spring and some
// already down in autumn), or the bare twigs with snow lying along them.
// All of that is for the eye only. What throws the shadow is one plain mesh for the lights only: the wood again,
// with plates under an oak's crown (its thicker twigs in winter) or a spire inside a pine's boughs. One mesh,
// so a tree costs each light one draw.
// Leaves and needles are of kind 'tint', so a sprite's tint colours them and leaves the bark (and the snow) alone:
// no two trees of a wood need be the same green.
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
// Five frames: spring, summer, autumn, winter, and standing dead.
export function makeTree(kind = 'pine', size = 2, seed = 1) {
  const pine = kind === 'pine', root = new THREE.Group(), key = seed * 7 + size * 31 + (pine ? 3 : 11), H = [0.9, 2.2, 4.2][size] * (0.93 + rand(key + 97)() * 0.14);
  let frames;
  if (pine) {
    const plan = growConifer(key, H, size);
    const shade = timber(spire(createHeap(), plan), plan.wood, P.bark).cast();
    root.add(timber(createHeap(), plan.wood, P.bark).seen());
    frames = SEASONS.map((_, s) => { const frame = put(root, new THREE.Group()); frame.add(boughs(createHeap(), plan, P.pine, { tip: s === 0 ? P.pineSpring : s === 2 ? P.pine[3] : P.pine[4], snow: s === 3 ? P.snow : null }).seen(s === 3 ? 'matte' : 'tint'), s ? shade.clone() : shade); return frame; });
    frames.push(put(root, timber(createHeap(), plan.wood, P.bark).cast()));                // dead: the bare pole, and no more shadow than a pole throws
  } else {
    const plan = growBroadleaf(key, H, size), { clumps, low, high, centre } = plan, tuft = [0.1, 0.15, 0.17][size], turn = Math.floor(rand(key + 5)() * 3), A = P.oak.autumn;
    const plates = timber(crownShade(createHeap(), plan), plan.wood, P.bark).cast();
    root.add(timber(createHeap(), plan.wood, P.bark).seen());
    frames = SEASONS.map((name, s) => {
      const heap = createHeap(), r = rand(key + 41), frame = put(root, new THREE.Group());                     // the same tufts every season
      if (s === 3) {
        timber(heap, plan.twigs, P.bark); snowOn(heap, plan.wood.concat(plan.twigs), P.snow);
        if (size) heap.ball(plan.fork, plan.girth * 0.9, plan.girth * 0.5, plan.girth * 0.9, P.snow, { detail: 0, rough: 0.3, seed });
        frame.add(heap.seen(), timber(createHeap(), plan.wood.concat(plan.twigs.filter((t) => t[4] > 3)), P.bark).cast());
      } else {
        leaves(heap, s === 2 ? clumps.map((k, i) => ({ ...k, tones: A[(i + turn) % 3], others: [A[(i + turn + 1) % 3], A[(i + turn + 2) % 3]] })) : s === 1 ? clumps.map((k) => ({ ...k, others: [P.oak.sunlit] })) : clumps, P.oak[name], { r, tuft, low, high, centre, thin: [0.04, 0, 0.16][s], stray: s === 1 ? 0.22 : 0.3, fleck: s === 0 ? [P.blossom, 0.07] : null });
        frame.add(heap.seen('tint'), plates.clone());
      }
      return frame;
    });
    // dead: the limbs and the stouter twigs, bare in every season
    { const heap = createHeap(), frame = put(root, new THREE.Group()), left = plan.twigs.filter((t, i) => i % 5 < 3); timber(heap, left, P.bark); frame.add(heap.seen(), timber(createHeap(), plan.wood.concat(left.filter((t) => t[4] > 3)), P.bark).cast()); frames.push(frame); }
  }
  return states(root, frames);
}
export function makeStump() {
  const root = new THREE.Group();
  put(root, cyl(0.16, 0.21, 0.24, P.bark, 8), 0, 0.12, 0); put(root, cyl(0.14, 0.14, 0.02, '#c9a877', 8), 0, 0.245, 0); put(root, cyl(0.07, 0.07, 0.022, '#b08e5e', 8), 0, 0.247, 0);
  for (let i = 0; i < 3; i++) { const a = i * 2.2 + 0.4, root_ = put(root, box(0.2, 0.08, 0.09, P.bark), Math.cos(a) * 0.22, 0.04, Math.sin(a) * 0.22); root_.rotation.y = -a; }
  return { object: root };
}
// A grey boulder cluster about a tile across.
export function makeRock(seed = 1) {
  const root = new THREE.Group(), r = rand(seed);
  const main = put(root, part(lump(0.42, 1, 0.32, seed), P.stone), 0, 0.26, 0); main.scale.set(1.1, 0.75 + r() * 0.3, 0.9); main.rotation.y = r() * TAU;
  for (let i = 0; i < 3; i++) { const a = r() * TAU, d = 0.34 + r() * 0.14, s = 0.14 + r() * 0.12; put(root, part(lump(s, 0, 0.35, seed + i * 5), i % 2 ? P.stoneDark : P.stone), Math.cos(a) * d, s * 0.6, Math.sin(a) * d); }
  return { object: root };
}
// A boulder shot through with ore: rusty and blue glints.
export function makeOre(seed = 1) {
  const { object: root } = makeRock(seed + 40), r = rand(seed + 9);
  root.children.forEach((m) => { m.material.color.set(m.material.color.getHex() === new THREE.Color(P.stone).getHex() ? '#5c5a66' : '#3e3c48'); });
  for (let i = 0; i < 9; i++) { const a = r() * TAU, e = r() * 1.1, d = 0.4 * Math.cos(e * 0.9); put(root, part(new THREE.IcosahedronGeometry(0.09 + r() * 0.06, 0), i % 3 ? P.rust : P.azure, 'metal'), Math.cos(a) * d * 1.05, 0.22 + 0.32 * Math.sin(e), Math.sin(a) * d * 0.9); }
  return { object: root };
}

// --- animals: the sheep's clip layout, so one piece of code animates all three -----------
function beast({ coat, dark, length, height, girth, legLen, neckLen, headLen, extras }) {
  const root = new THREE.Group(), body = group(root, 0, height, 0), neck = group(body, 0, girth * 0.25, length * 0.42), legs = [], tail = group(body, 0, girth * 0.2, -length * 0.5);
  put(body, box(girth, girth * 0.95, length, coat), 0, 0, 0); put(body, box(girth * 0.85, girth * 0.3, length * 0.9, dark), 0, -girth * 0.42, 0);
  const n = put(neck, box(girth * 0.55, girth * 0.55, neckLen, coat), 0, neckLen * 0.3, neckLen * 0.3); n.rotation.x = -0.75;
  const head = group(neck, 0, neckLen * 0.62, neckLen * 0.62);
  put(head, box(girth * 0.56, girth * 0.52, headLen, coat), 0, 0, headLen * 0.3); put(head, box(girth * 0.36, girth * 0.3, headLen * 0.5, dark), 0, -girth * 0.07, headLen * 0.85);
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const g = group(body, x * girth * 0.34, -girth * 0.35, z * length * 0.36); put(g, box(girth * 0.2, legLen, girth * 0.2, dark), 0, -legLen / 2, 0); legs.push(g); }
  extras({ head, tail, body, girth });
  const total = SHEEP_CLIPS.reduce((a, [, k]) => a + k, 0);
  const pose = (_, t) => {
    let col = Math.round(t * total) % total, clip = 'idle', phase = 0;
    for (const [name, k] of SHEEP_CLIPS) { if (col < k) { clip = name; phase = col / k * TAU; break; } col -= k; }
    legs.forEach((g, i) => { g.rotation.x = clip === 'walk' ? Math.sin(phase + (i % 3 === 0 ? 0 : Math.PI)) * 0.6 : 0; });
    body.position.y = height + (clip === 'walk' ? Math.abs(Math.sin(phase)) * 0.03 : 0);
    neck.rotation.x = clip === 'graze' ? 1.15 + 0.12 * Math.sin(phase) : clip === 'walk' ? 0.15 + 0.08 * Math.sin(phase * 2) : -0.05;
    head.rotation.x = clip === 'graze' ? -0.35 : 0.3;
    tail.rotation.x = clip === 'walk' ? 0.25 * Math.sin(phase) : 0;
  };
  pose(null, 0);
  return { object: root, pose, frames: total };
}
export const makeDeer = () => beast({
  coat: '#b07a4c', dark: '#6b4a36', length: 0.85, height: 0.7, girth: 0.34, legLen: 0.54, neckLen: 0.4, headLen: 0.26,
  extras: ({ head, tail }) => {
    put(tail, box(0.12, 0.16, 0.08, '#f3e7c4'), 0, 0, -0.02);
    for (const s of [-1, 1]) { put(head, box(0.07, 0.12, 0.04, '#b07a4c'), s * 0.14, 0.13, 0); const a = put(head, box(0.045, 0.32, 0.045, '#e6d8b0'), s * 0.11, 0.3, 0.02); a.rotation.z = -s * 0.45; put(head, box(0.045, 0.16, 0.045, '#e6d8b0'), s * 0.22, 0.36, 0.1).rotation.x = 0.7; }
  },
});
export const makeWolf = () => beast({
  coat: '#69717e', dark: '#3a3f4a', length: 0.86, height: 0.5, girth: 0.33, legLen: 0.36, neckLen: 0.26, headLen: 0.3,
  extras: ({ head, tail }) => {
    const brush = put(tail, box(0.14, 0.14, 0.42, '#4a505c'), 0, -0.06, -0.18); brush.rotation.x = 0.45;
    for (const s of [-1, 1]) { put(head, part(new THREE.ConeGeometry(0.06, 0.14, 4), '#3a3f4a'), s * 0.1, 0.16, 0.02); put(head, box(0.045, 0.045, 0.02, '#ffd45a', 'glow'), s * 0.08, 0.05, 0.24); }
  },
});

// --- the rest -----------------------------------------------------------------------------
// A trader's handcart, loaded.
export function makeCart() {
  const root = new THREE.Group();
  put(root, box(0.72, 0.08, 1.0, P.timberLight), 0, 0.4, 0);
  for (const s of [-1, 1]) { put(root, box(0.05, 0.22, 1.0, P.timber), s * 0.36, 0.52, 0); const w = put(root, cyl(0.3, 0.3, 0.06, P.timberDark, 10), s * 0.43, 0.3, -0.05); w.rotation.z = Math.PI / 2; put(root, cyl(0.07, 0.07, 0.08, P.iron, 6, 'metal'), s * 0.43, 0.3, -0.05).rotation.z = Math.PI / 2; put(root, box(0.05, 0.05, 0.7, P.timber), s * 0.3, 0.42, 0.8).rotation.x = 0.12; }
  put(root, box(0.72, 0.22, 0.05, P.timber), 0, 0.52, -0.5); put(root, box(0.06, 0.38, 0.06, P.timber), 0, 0.19, 0.42);
  put(root, box(0.3, 0.26, 0.3, P.timber), -0.15, 0.57, -0.25); put(root, part(lump(0.17, 1, 0.2, 2), '#d9c8a0'), 0.17, 0.58, -0.2); put(root, part(lump(0.15, 1, 0.2, 6), '#b59a6e'), 0.1, 0.56, 0.2);
  put(root, cyl(0.07, 0.07, 0.5, P.cloth[0], 7), -0.18, 0.5, 0.2).rotation.x = Math.PI / 2; put(root, cyl(0.07, 0.07, 0.5, P.cloth[1], 7), -0.05, 0.62, 0.2).rotation.x = Math.PI / 2;
  put(root, cyl(0.09, 0.07, 0.16, P.clay, 7), 0.2, 0.78, -0.2);
  return { object: root };
}
// A standalone blaze about 1.6 tall, for burning trees and buildings.
export function makeFlame() {
  const root = new THREE.Group(), tongues = [];
  // Darker, taller tongues at the back; brighter, shorter ones in front and to the sides.
  [[0, -0.12, 0.26, 1.6, '#ff5a1e'], [-0.3, -0.04, 0.2, 1.05, '#ff5a1e'], [0.3, 0.0, 0.2, 1.15, P.ember], [-0.12, 0.12, 0.2, 1.1, P.ember], [0.14, 0.16, 0.17, 0.85, P.flame], [-0.26, 0.24, 0.13, 0.55, P.flame], [0.02, 0.3, 0.12, 0.5, '#fff0a8'], [0.32, 0.26, 0.1, 0.42, '#fff0a8']].forEach(([x, z, r, h, c], i) => {
    const m = put(root, part(new THREE.ConeGeometry(r, h, 6), c, 'glow'), x, h / 2, z); tongues.push([m, h, i]);
  });
  for (let i = 0; i < 5; i++) put(root, part(lump(0.11, 0, 0.3, i), '#2a2428'), Math.cos(i * 1.3) * 0.38, 0.05, Math.sin(i * 1.3) * 0.3);
  const pose = (_, t) => { const a = t * TAU; for (const [m, h, i] of tongues) { const k = 1 + 0.22 * Math.sin(a + i * 1.9) + 0.1 * Math.sin(a * 2 + i); m.scale.set(1 + 0.12 * Math.cos(a * 2 + i), k, 1 + 0.12 * Math.sin(a * 2 + i * 0.7)); m.position.y = h * k / 2; m.rotation.y = a * (i % 2 ? 1 : -1); m.rotation.z = 0.12 * Math.sin(a + i * 2.3); } };
  pose(null, 0);
  return { object: root, frames: 6, pose };
}
// A light beside a path. Frame 0 is unlit; frames 1 to 3 are lit, the flame never twice the same.
// kind 0: a torch, a head of pitch and rag bound to a post. kind 1: an iron lantern hung from an arm on a taller post.
export function makeLamp(kind = 0) {
  const root = new THREE.Group(), frames = [0, 1, 2, 3].map(() => put(root, new THREE.Group()));
  for (let i = 0; i < 3; i++) put(root, part(lump(0.1, 0, 0.3, i + 3), i % 2 ? P.stone : P.stoneDark), Math.cos(i * 2.1) * 0.12, 0.05, Math.sin(i * 2.1) * 0.12);
  if (!kind) {
    put(root, cyl(0.035, 0.05, 1.5, P.timberDark, 6), 0, 0.75, 0); put(root, cyl(0.07, 0.05, 0.2, '#33271f', 6), 0, 1.58, 0); put(root, cyl(0.055, 0.055, 0.05, '#8a6a3c', 6), 0, 1.47, 0);
    put(frames[0], cyl(0.06, 0.07, 0.04, '#17151a', 6), 0, 1.7, 0);
    for (let f = 1; f < 4; f++) { const k = [1, 1.25, 0.85][f - 1], lean = [0.05, -0.08, 0.1][f - 1];
      for (const [r, h, c, dx] of [[0.085, 0.34 * k, '#ff5a1e', lean], [0.06, 0.25 * k, P.ember, -lean * 0.6], [0.035, 0.16 * k, P.flame, lean * 0.3]]) { const m = put(frames[f], part(new THREE.ConeGeometry(r, h, 6), c, 'glow'), dx * 0.5, 1.68 + h / 2, 0); m.rotation.z = -dx; } }
  } else {
    put(root, cyl(0.04, 0.055, 2.05, P.timberDark, 6), 0, 1.025, 0); put(root, box(0.4, 0.04, 0.04, P.iron, 'metal'), 0.18, 2.0, 0); put(root, box(0.03, 0.2, 0.03, P.iron, 'metal'), 0.02, 1.88, 0).rotation.z = -0.7;
    put(root, cyl(0.012, 0.012, 0.1, P.iron, 4, 'metal'), 0.32, 1.94, 0);
    put(root, part(new THREE.ConeGeometry(0.11, 0.08, 4), P.iron, 'metal'), 0.32, 1.88, 0).rotation.y = Math.PI / 4; put(root, box(0.14, 0.02, 0.14, P.iron, 'metal'), 0.32, 1.64, 0);
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) put(root, box(0.016, 0.2, 0.016, P.iron, 'metal'), 0.32 + a * 0.062, 1.74, b * 0.062);
    put(frames[0], box(0.1, 0.17, 0.1, '#2b2a33'), 0.32, 1.74, 0);
    for (let f = 1; f < 4; f++) { put(frames[f], box(0.11, 0.18, 0.11, '#ffd27a', 'glow'), 0.32, 1.74, 0); put(frames[f], box(0.05, [0.1, 0.12, 0.09][f - 1], 0.05, '#fff3c4', 'glow'), 0.32, 1.72, 0); }
  }
  return states(root, frames);
}
// A village's banner pole. Four frames of the flag waving. The cloth is one surface, bent by the wave, in three
// panels (the pale stripe between two of the village's colour) whose edges are worked out by the same sum, so it
// folds as it waves and never comes apart.
export const BANNER = { x0: 0.03, x1: 0.99, ny: 3, k: 4.7, sway: 0.15, lift: 0.045 };
export function makeBanner(color = '#c9453d') {
  const root = new THREE.Group(), B = BANNER;
  put(root, cyl(0.035, 0.05, 2.6, P.timberDark, 6), 0, 1.3, 0); put(root, part(new THREE.IcosahedronGeometry(0.08, 0), '#d9a441', 'metal'), 0, 2.64, 0);
  for (let i = 0; i < 4; i++) put(root, part(lump(0.13, 0, 0.3, i), i % 2 ? P.stone : P.stoneDark), Math.cos(i * 1.6) * 0.16, 0.07, Math.sin(i * 1.6) * 0.16);
  // [from, to, colour, columns]: about one column for every 10 cm of cloth
  const cloth = [[B.x0, 0.41, color, 4], [0.41, 0.61, '#f3e7c4', 2], [0.61, B.x1, color, 4]].map(([a, b, c, nx]) => {
    const m = put(root, part(new THREE.PlaneGeometry(1, 1, nx, B.ny), c)); m.userData.span = [a, b, nx]; return m;
  });
  // A point of the cloth: x out from the pole, v down from its top edge (0 to 1), a the wave's phase. It tapers a
  // little from the pole to the fly end, is held still at the pole, and swings more the further out it is.
  const at = (x, v, a) => { const top = 2.48 - 0.32 * (x - 0.13), bot = 1.76 + 0.05 * (x - 0.13), ph = a - B.k * (x - B.x0), w = (x - B.x0) / (B.x1 - B.x0); return [top + (bot - top) * v + Math.cos(ph) * B.lift * w, Math.sin(ph) * B.sway * w]; };
  const pose = (_, t) => {
    const a = t * TAU;
    for (const m of cloth) {
      const [x0, x1, nx] = m.userData.span, p = m.geometry.attributes.position;
      for (let r = 0; r <= B.ny; r++) for (let c = 0; c <= nx; c++) { const x = x0 + (x1 - x0) * c / nx, [y, z] = at(x, r / B.ny, a); p.setXYZ(r * (nx + 1) + c, x, y, z); }
      p.needsUpdate = true; m.geometry.computeVertexNormals(); m.geometry.computeBoundingSphere(); m.geometry.computeBoundingBox();
    }
  };
  pose(null, 0);
  return { object: root, frames: 4, pose };
}
// Where a star fell: a scorched ring with glowing lumps of sky-metal.
export function makeStar() {
  const root = new THREE.Group();
  put(root, cyl(0.95, 1.0, 0.03, P.scorch, 11), 0, 0.015, 0); put(root, cyl(0.5, 0.55, 0.035, '#0e0d10', 9), 0, 0.02, 0);
  for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + 0.2, d = 0.78 + (i % 3) * 0.06; const m = put(root, part(lump(0.13 + (i % 2) * 0.05, 0, 0.35, i), i % 2 ? '#3a2f2a' : '#2a2428'), Math.cos(a) * d, 0.07, Math.sin(a) * d); m.scale.y = 0.75; }
  put(root, part(lump(0.26, 1, 0.3, 3), '#4a505c', 'metal'), 0, 0.14, 0);
  for (const [x, y, z, s] of [[0.1, 0.3, 0.08, 0.1], [-0.14, 0.2, 0.12, 0.08], [0.3, 0.08, -0.2, 0.07], [-0.36, 0.07, -0.1, 0.06], [0.05, 0.1, 0.4, 0.05]]) put(root, part(new THREE.IcosahedronGeometry(s, 0), P.star, 'glow'), x, y, z);
  for (const [x, z] of [[0.45, 0.25], [-0.3, 0.4], [-0.2, -0.42]]) put(root, part(new THREE.IcosahedronGeometry(0.07, 0), P.azure, 'metal'), x, 0.06, z);
  return { object: root };
}
