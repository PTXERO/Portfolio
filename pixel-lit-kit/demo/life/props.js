import * as THREE from 'three';
import { createHeap, leaves, rand } from '../foliage.js?b=24';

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
export function makeShrine() {
  const root = new THREE.Group();
  const stone = put(root, part(new THREE.CylinderGeometry(0.28, 0.42, 2.3, 5), '#737b88'), 0, 1.15, 0); stone.rotation.y = 0.3;
  put(root, part(new THREE.CylinderGeometry(0.6, 0.7, 0.14, 7), '#4a505c'), 0, 0.07, 0);
  for (const [y, w] of [[1.7, 0.2], [1.35, 0.12], [1.0, 0.2]]) put(root, part(new THREE.BoxGeometry(w, 0.07, 0.03), '#9fe8ff', 'glow'), 0, y, 0.35 + (1.7 - y) * 0.04);
  put(root, part(new THREE.BoxGeometry(0.05, 0.75, 0.03), '#9fe8ff', 'glow'), 0, 1.35, 0.37);
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.4; put(root, part(new THREE.IcosahedronGeometry(0.13, 0), i % 2 ? '#737b88' : '#4a505c'), Math.cos(a) * 1.0, 0.08, Math.sin(a) * 1.0); }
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
