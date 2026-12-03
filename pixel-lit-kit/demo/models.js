import * as THREE from 'three';
import { createHeap, leaves, crownShade, timber, growBroadleaf, ramp, rand } from './foliage.js?b=15';

// Demo models. Everything is plain three.js geometry with flat colours; the
// baker turns each into a lit sprite sheet. `kind` picks the material class.
function part(geometry, color, kind = 'matte') {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color }));
  mesh.userData.kind = kind;
  return mesh;
}

// Faceted rock-like blob: nudge each vertex by a hash of its position (so
// shared corners move together), then take flat face normals.
function lump(radius, detail, jitter, seed) {
  const g = new THREE.IcosahedronGeometry(radius, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.19) * 43758.5453;
    const k = 1 + ((h - Math.floor(h)) - 0.5) * jitter;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  return g;
}

export function makeWanderer(P) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const profile = [[0.001, 1.28], [0.17, 1.22], [0.3, 0.95], [0.4, 0.5], [0.36, 0.42], [0.001, 0.42]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  body.add(part(new THREE.LatheGeometry(profile, 12), '#ffffff', 'tint'));
  const head = part(new THREE.SphereGeometry(0.17, 10, 8), P.skin); head.position.y = 1.36; body.add(head);
  const brim = part(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 12), P.felt); brim.position.y = 1.46; body.add(brim);
  const crown = part(new THREE.ConeGeometry(0.2, 0.36, 10), P.felt); crown.position.y = 1.65; body.add(crown);
  const clasp = part(new THREE.SphereGeometry(0.05, 8, 6), P.brass, 'metal'); clasp.position.set(0, 1.14, 0.2); body.add(clasp);
  const staff = part(new THREE.CylinderGeometry(0.025, 0.03, 1.55, 6), P.bark); staff.position.set(0.44, 0.78, 0.12); body.add(staff);
  const lamp = part(new THREE.SphereGeometry(0.08, 8, 6), P.flame, 'glow'); lamp.position.set(0.44, 1.6, 0.12); body.add(lamp);
  const legs = [-1, 1].map((side) => {
    const hip = new THREE.Group(); hip.position.set(side * 0.11, 0.44, 0);
    const leg = part(new THREE.BoxGeometry(0.11, 0.44, 0.12), P.felt); leg.position.y = -0.22;
    hip.add(leg); root.add(hip); return hip;
  });
  // One walk cycle over t in [0,1). t=0 is the standing pose.
  const pose = (_, t) => {
    const s = Math.sin(t * Math.PI * 2);
    legs[0].rotation.x = s * 0.65; legs[1].rotation.x = -s * 0.65;
    body.position.y = Math.abs(s) * 0.035; body.rotation.z = s * 0.04;
  };
  return { object: root, pose };
}

export function makeStone(P, seed) {
  const root = new THREE.Group();
  const main = part(lump(0.5, 1, 0.28, seed), P.stone);
  main.scale.set(0.75, 1.7 + (seed % 3) * 0.25, 0.55); main.position.y = 0.72; main.rotation.z = 0.08 * (seed % 5 - 2);
  const foot = part(lump(0.3, 0, 0.3, seed + 7), P.stoneDark); foot.scale.set(1.2, 0.6, 1); foot.position.set(0.32, 0.12, 0.1);
  root.add(main, foot);
  return { object: root };
}

// A broadleaf tree about 3.3 tall, in leaf. P.leaves names three greens (dark, middle, light); the tree is drawn in
// five. What is drawn is for the eye only; its shadow is thrown by one plain mesh for the lights only (its limbs
// again, and plates under its crown).
export function makeTree(P, seed) {
  const plan = growBroadleaf(seed * 13 + 5, 3.3, 2), root = new THREE.Group();
  root.add(timber(createHeap(), plan.wood, P.bark).seen());
  root.add(leaves(createHeap(), plan.clumps, ramp(P.leaves), { r: rand(seed + 41), tuft: 0.14, low: plan.low, high: plan.high, centre: plan.centre }).seen());
  root.add(timber(crownShade(createHeap(), plan), plan.wood, P.bark).cast());
  return { object: root };
}

export function makeFire(P) {
  const root = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, rock = part(lump(0.13, 0, 0.35, i), i % 2 ? P.stone : P.stoneDark);
    rock.position.set(Math.cos(a) * 0.42, 0.08, Math.sin(a) * 0.42); root.add(rock);
  }
  [0.5, -0.6].forEach((r) => {
    const log = part(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 6), P.bark);
    log.rotation.set(Math.PI / 2, 0, r); log.rotation.order = 'YXZ'; log.rotation.y = r * 2; log.position.y = 0.08; root.add(log);
  });
  const outer = part(new THREE.ConeGeometry(0.2, 0.6, 7), P.ember, 'glow'); outer.position.y = 0.38;
  const inner = part(new THREE.ConeGeometry(0.11, 0.38, 6), P.flame, 'glow'); inner.position.y = 0.3;
  root.add(outer, inner);
  const pose = (_, t) => {
    const a = t * Math.PI * 2;
    outer.scale.set(1 + 0.12 * Math.sin(a * 2), 1 + 0.22 * Math.sin(a), 1 + 0.12 * Math.cos(a * 2));
    outer.position.y = 0.08 + 0.3 * outer.scale.y; outer.rotation.y = a;
    inner.scale.y = 1 + 0.3 * Math.cos(a * 2); inner.position.y = 0.08 + 0.19 * inner.scale.y; inner.rotation.y = -a * 2;
  };
  return { object: root, pose };
}
