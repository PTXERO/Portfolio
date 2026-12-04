import * as THREE from 'three';

// Modular characters. A character is a jointed rig plus a set of independent
// parts, one per slot. Every slot (body parts included) can be set to 'none',
// every part is built from plain geometry so the baker can light it, and
// every part moves: limbs from the clip, the rest from small follow-through
// animators (capes trail, lanterns swing, hats bob, flames flicker).
//
//   const hero = createCharacter(spec);       // { object, pose, clips, lights }
//   bakeSprite(stage, hero.object, { pose: hero.pose('walk'), frames: 8, cell: 96 });
//
// The model faces +Z. Its left side is +X.

const TAU = Math.PI * 2;
const FIXED = { steel: '#aab3c0', gold: '#d9b065', wood: '#6b4a36', dark: '#23262f', flame: '#ffc45a', ember: '#ff7a2e', paper: '#efe6cf' };

const mesh = (geometry, color, kind = 'matte') => {
  const m = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color }));
  m.userData.kind = kind;
  return m;
};
const put = (parent, m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); parent.add(m); return m; };
// A tapered tube hanging down from its origin, like a limb from a joint.
const tube = (top, bottom, length, sides = 8, open = false, from = 0, sweep = TAU) =>
  new THREE.CylinderGeometry(top, bottom, length, sides, 1, open, from, sweep).translate(0, -length / 2, 0);
const ball = (r, ...rest) => new THREE.SphereGeometry(r, 10, 8, ...rest);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const shade = (hex, f) => '#' + new THREE.Color(hex).multiplyScalar(f).getHexString();

// ---------------------------------------------------------------------------
// Slots: what can be chosen. `color: false` means the slot uses the skin tone.
export const SLOTS = [
  { id: 'head', group: 'Body', label: 'Head', options: ['none', 'round', 'blocky'], color: false },
  { id: 'torso', group: 'Body', label: 'Torso', options: ['none', 'standard'], color: false },
  { id: 'arms', group: 'Body', label: 'Arms', options: ['none', 'standard'], color: false },
  { id: 'legs', group: 'Body', label: 'Legs', options: ['none', 'standard'], color: false },
  { id: 'eyes', group: 'Head', label: 'Eyes', options: ['none', 'dots', 'wide'] },
  { id: 'hair', group: 'Head', label: 'Hair', options: ['none', 'crop', 'bob', 'long', 'ponytail', 'bun', 'mohawk', 'braids'] },
  { id: 'beard', group: 'Head', label: 'Beard', options: ['none', 'short', 'long', 'moustache'] },
  { id: 'hat', group: 'Head', label: 'Hat', options: ['none', 'pointed', 'straw', 'cap', 'feathered', 'tophat', 'bandana', 'crown', 'helmet'] },
  { id: 'top', group: 'Clothing', label: 'Top', options: ['none', 'tunic', 'shirt', 'vest', 'robe', 'armor'] },
  { id: 'bottom', group: 'Clothing', label: 'Bottom', options: ['none', 'trousers', 'shorts', 'skirt'] },
  { id: 'shoes', group: 'Clothing', label: 'Shoes', options: ['none', 'boots', 'shoes'] },
  { id: 'gloves', group: 'Clothing', label: 'Gloves', options: ['none', 'gloves'] },
  { id: 'belt', group: 'Clothing', label: 'Belt', options: ['none', 'belt', 'sash'] },
  { id: 'cloak', group: 'Clothing', label: 'Cloak', options: ['none', 'cape', 'poncho', 'hooded'] },
  { id: 'scarf', group: 'Clothing', label: 'Scarf', options: ['none', 'scarf'] },
  { id: 'back', group: 'Gear', label: 'Back', options: ['none', 'pack', 'quiver', 'shield'] },
  { id: 'right', group: 'Gear', label: 'Right hand', options: ['none', 'staff', 'sword', 'torch', 'axe', 'wand'] },
  { id: 'left', group: 'Gear', label: 'Left hand', options: ['none', 'shield', 'lantern', 'book', 'basket'] },
];
export const CLIPS = ['idle', 'walk', 'run', 'wave', 'cheer', 'talk', 'work', 'sit', 'sleep'];

export const DEFAULT_SPEC = {
  build: { height: 1, bulk: 1, head: 1 },
  skin: '#e1b991',
  slots: {
    head: { v: 'round' }, torso: { v: 'standard' }, arms: { v: 'standard' }, legs: { v: 'standard' },
    eyes: { v: 'dots', c: '#20222b' }, hair: { v: 'crop', c: '#4a3526' }, beard: { v: 'none', c: '#4a3526' },
    hat: { v: 'none', c: '#252a36' }, top: { v: 'tunic', c: '#c9453d' }, bottom: { v: 'trousers', c: '#3d4658' },
    shoes: { v: 'boots', c: '#4a3628' }, gloves: { v: 'none', c: '#5b4134' }, belt: { v: 'belt', c: '#5b4134' },
    cloak: { v: 'none', c: '#4b80c2' }, scarf: { v: 'none', c: '#e2a232' }, back: { v: 'none', c: '#7a5a3c' },
    right: { v: 'none', c: '#6b4a36' }, left: { v: 'none', c: '#8a5f3a' },
  },
};
// Fill in anything a partial spec leaves out.
export function completeSpec(spec = {}) {
  const out = { build: { ...DEFAULT_SPEC.build, ...spec.build }, skin: spec.skin ?? DEFAULT_SPEC.skin, slots: {} };
  for (const s of SLOTS) out.slots[s.id] = { ...DEFAULT_SPEC.slots[s.id], ...(spec.slots?.[s.id] ?? {}) };
  return out;
}

// ---------------------------------------------------------------------------
// The rig: named joints, each a THREE.Group, with rest poses remembered.
function makeRig(build) {
  const joints = [];
  const J = (parent, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
    joints.push({ g, rest: g.position.clone() });
    return g;
  };
  const H = build.height, W = build.bulk;
  const d = {
    H, W, hr: 0.2 * build.head, legLen: 0.78 * H, torsoH: 0.46 * H, tr: 0.17 * W, depth: 0.74,
    sx: 0.2 * W + 0.02, armU: 0.25 * H, armF: 0.23 * H, armR: 0.055 * Math.sqrt(W), legR: 0.075 * Math.sqrt(W),
  };
  d.thigh = (d.legLen - 0.04) * 0.52; d.shin = (d.legLen - 0.04) * 0.48; d.cy = d.hr * 0.95; d.faceZ = d.hr * 0.93;
  const root = new THREE.Group();
  const hips = J(root, 0, d.legLen, 0), chest = J(hips, 0, 0.04, 0), neck = J(chest, 0, d.torsoH, 0), head = J(neck, 0, 0.03, 0);
  const crown = J(head, 0, d.cy + d.hr * 0.8, -d.hr * 0.12), back = J(chest, 0, d.torsoH * 0.55, -(d.tr * d.depth + 0.02));
  const arm = (side) => {
    const shoulder = J(chest, side * d.sx, d.torsoH - 0.06, 0), elbow = J(shoulder, 0, -d.armU, 0), hand = J(elbow, 0, -d.armF, 0);
    return { shoulder, elbow, hand, side };
  };
  const leg = (side) => {
    const hip = J(hips, side * 0.1 * W, 0, 0), knee = J(hip, 0, -d.thigh, 0), ankle = J(knee, 0, -d.shin, 0);
    return { hip, knee, ankle, side };
  };
  // hop: how high this body leaves the ground in a jump, as a share of a grown body's leap. Set it below 1 for a
  // small child, who barely gets its feet off the ground; every clip that jumps multiplies its lift by it.
  return {
    root, d, J, joints, anim: [], hold: {}, upright: [], lights: [], items: [], boxes: [], eyes: null, stride: 1, hop: 1,
    j: { hips, chest, neck, head, crown, back, armL: arm(1), armR: arm(-1), legL: leg(1), legR: leg(-1) },
    reset() { for (const { g, rest } of joints) { g.rotation.set(0, 0, 0); g.position.copy(rest); g.scale.set(1, 1, 1); } },
  };
}

// A joint that swings with the stride: rests at `base`, trails by `trail` at
// full speed, and oscillates by `amp` a little behind the body.
const swing = (R, joint, axis, { base = 0, trail = 0, amp = 0.1, lag = 0.9, idle = 0.04 } = {}) =>
  R.anim.push((phi, k, harm) => { joint.rotation[axis] = base + trail * k + Math.sin(harm * phi - lag) * amp * k + Math.sin(phi + lag) * idle; });

// A lamp: dark cage with a glowing core, registered as a light source.
function lamp(R, parent, y, color = [1.5, 1.05, 0.5]) {
  put(parent, mesh(tube(0.035, 0.05, 0.03, 6), FIXED.dark), 0, y, 0);
  const core = put(parent, mesh(ball(0.06), FIXED.flame, 'glow'), 0, y - 0.08, 0);
  put(parent, mesh(tube(0.05, 0.04, 0.025, 6), FIXED.dark), 0, y - 0.135, 0);
  R.lights.push({ anchor: core, color, range: 4.2 });
  R.anim.push((phi) => core.scale.setScalar(1 + 0.08 * Math.sin(3 * phi)));
}
// A flame: two glowing cones that flicker.
function flame(R, parent, y, size = 1) {
  const outer = put(parent, mesh(new THREE.ConeGeometry(0.075 * size, 0.24 * size, 6).translate(0, 0.12 * size, 0), FIXED.ember, 'glow'), 0, y, 0);
  const inner = put(parent, mesh(new THREE.ConeGeometry(0.04 * size, 0.15 * size, 5).translate(0, 0.075 * size, 0), FIXED.flame, 'glow'), 0, y, 0);
  R.lights.push({ anchor: inner, color: [1.7, 0.85, 0.3], range: 5 });
  R.anim.push((phi) => {
    outer.scale.set(1 + 0.15 * Math.sin(2 * phi), 1 + 0.25 * Math.sin(3 * phi), 1 + 0.15 * Math.cos(2 * phi)); outer.rotation.y = phi;
    inner.scale.y = 1 + 0.3 * Math.cos(3 * phi); inner.rotation.y = -2 * phi;
  });
}
// Something held in a hand. `upright` items ignore the arm's rotation.
function held(R, side, pose, { upright = false, ground = null } = {}) {
  const arm = side < 0 ? R.j.armR : R.j.armL, item = R.J(arm.hand, 0, -0.04, 0);
  R.hold[side < 0 ? 'R' : 'L'] = pose;
  if (upright) R.upright.push({ item, ground });
  R.items.push({ item, kind: side < 0 ? 'hit' : 'item', name: side < 0 ? 'right' : 'left' });
  return item;
}

// ---------------------------------------------------------------------------
// Parts. Each builder adds meshes to joints. c is the slot's colour.
const PARTS = {
  head: {
    round(R, c) { const { hr, cy } = R.d; put(R.j.neck, mesh(tube(0.06, 0.07, 0.09, 6), c), 0, 0.06, 0); const m = put(R.j.head, mesh(ball(hr), c), 0, cy, 0); m.scale.set(1, 0.96, 0.95); },
    blocky(R, c) { const { hr, cy } = R.d; put(R.j.neck, mesh(tube(0.06, 0.07, 0.09, 6), c), 0, 0.06, 0); put(R.j.head, mesh(box(hr * 1.75, hr * 1.7, hr * 1.6), c), 0, cy, 0); R.d.faceZ = hr * 0.81; },
  },
  torso: {
    standard(R, c) {
      const { tr, torsoH, depth } = R.d;
      const t = put(R.j.chest, mesh(tube(tr * 1.08, tr * 0.9, torsoH, 10), c), 0, torsoH, 0); t.scale.z = depth;
      const p = put(R.j.hips, mesh(tube(tr * 0.9, tr * 0.78, 0.14, 10), c), 0, 0.05, 0); p.scale.z = depth;
    },
  },
  arms: {
    standard(R, c) {
      const { armR: r, armU, armF } = R.d;
      for (const a of [R.j.armL, R.j.armR]) {
        put(a.shoulder, mesh(ball(r * 1.2), c)); put(a.shoulder, mesh(tube(r, r * 0.9, armU), c));
        put(a.elbow, mesh(tube(r * 0.9, r * 0.8, armF), c)); put(a.hand, mesh(ball(r * 1.1), c), 0, -0.03, 0);
      }
    },
  },
  legs: {
    standard(R, c) {
      const { legR: r, thigh, shin } = R.d;
      for (const l of [R.j.legL, R.j.legR]) {
        put(l.hip, mesh(tube(r, r * 0.85, thigh), c)); put(l.knee, mesh(tube(r * 0.85, r * 0.7, shin), c));
        put(l.ankle, mesh(box(r * 1.7, 0.07, 0.2), c), 0, -0.005, 0.05);
      }
    },
  },
  eyes: {
    dots(R, c) { const { hr, cy, faceZ } = R.d; R.eyes = R.J(R.j.head, 0, cy + hr * 0.05, faceZ); for (const s of [-1, 1]) put(R.eyes, mesh(box(hr * 0.24, hr * 0.34, 0.03), c), s * hr * 0.4, 0, 0); },
    wide(R, c) {
      const { hr, cy, faceZ } = R.d; R.eyes = R.J(R.j.head, 0, cy + hr * 0.05, faceZ);
      for (const s of [-1, 1]) { put(R.eyes, mesh(box(hr * 0.36, hr * 0.38, 0.03), '#f4f1e6'), s * hr * 0.42, 0, 0); put(R.eyes, mesh(box(hr * 0.17, hr * 0.22, 0.04), c), s * hr * 0.42, -hr * 0.03, 0.005); }
    },
  },
  hair: {
    crop(R, c) { const { hr, cy } = R.d; const m = put(R.j.head, mesh(ball(hr * 1.07, 0, TAU, 0, Math.PI * 0.58), c), 0, cy, 0); m.rotation.x = -0.32; },
    bob(R, c) { const { hr, cy } = R.d; PARTS.hair.crop(R, c); put(R.j.head, mesh(tube(hr * 1.08, hr * 1.14, hr * 1.15, 12, true, Math.PI / 3, TAU - TAU / 3), c), 0, cy + hr * 0.25, 0).material.side = THREE.DoubleSide; },
    long(R, c) {
      const { hr, cy } = R.d; PARTS.hair.bob(R, c);
      const tail = R.J(R.j.head, 0, cy - hr * 0.6, -hr * 0.85); put(tail, mesh(box(hr * 1.6, hr * 2.1, 0.06), shade(c, 0.9)), 0, -hr * 1.0, 0);
      swing(R, tail, 'x', { base: 0.08, trail: 0.4, amp: 0.14 });
    },
    ponytail(R, c) {
      const { hr, cy } = R.d; PARTS.hair.crop(R, c);
      const tail = R.J(R.j.head, 0, cy + hr * 0.45, -hr * 0.95); put(tail, mesh(ball(hr * 0.3), shade(c, 0.85))); put(tail, mesh(tube(0.055, 0.02, hr * 2.2, 6), c));
      swing(R, tail, 'x', { base: 0.35, trail: 0.7, amp: 0.3 }); swing(R, tail, 'z', { amp: 0.2, lag: 0.3 });
    },
    bun(R, c) { const { hr, cy } = R.d; PARTS.hair.crop(R, c); put(R.j.head, mesh(ball(hr * 0.48), c), 0, cy + hr * 0.75, -hr * 0.6); },
    mohawk(R, c) { const { hr, cy } = R.d; const m = put(R.j.head, mesh(box(0.06, hr * 0.75, hr * 1.9), c), 0, cy + hr * 0.95, -hr * 0.1); R.anim.push((phi, k, harm) => { m.rotation.z = Math.sin(harm * phi - 0.6) * 0.12 * k; }); },
    braids(R, c) {
      const { hr, cy } = R.d; PARTS.hair.crop(R, c);
      for (const s of [-1, 1]) {
        const tail = R.J(R.j.head, s * hr * 0.95, cy - hr * 0.2, -hr * 0.1);
        put(tail, mesh(tube(0.05, 0.03, hr * 2.3, 6), c)); put(tail, mesh(ball(0.04), FIXED.gold, 'metal'), 0, -hr * 2.3, 0);
        swing(R, tail, 'x', { trail: 0.5, amp: 0.3, lag: 0.9 + s * 0.4 }); swing(R, tail, 'z', { base: s * 0.12, amp: 0.1 });
      }
    },
  },
  beard: {
    short(R, c) { const { hr, cy, faceZ } = R.d; const m = put(R.j.head, mesh(ball(hr * 0.8, 0, TAU, Math.PI * 0.5, Math.PI * 0.5), c), 0, cy - hr * 0.25, faceZ * 0.42); m.scale.set(1, 0.95, 0.85); },
    long(R, c) {
      const { hr, cy, faceZ } = R.d; PARTS.beard.short(R, c);
      const tip = R.J(R.j.head, 0, cy - hr * 0.75, faceZ * 0.75); put(tip, mesh(tube(hr * 0.5, 0.02, hr * 1.7, 7), shade(c, 0.92)));
      swing(R, tip, 'x', { base: -0.05, trail: 0.25, amp: 0.18 });
    },
    moustache(R, c) { const { hr, cy, faceZ } = R.d; put(R.j.head, mesh(box(hr * 1.0, hr * 0.2, 0.04), c), 0, cy - hr * 0.3, faceZ + 0.01); },
  },
  hat: {
    pointed(R, c) {
      const { hr } = R.d, y = -hr * 0.5;
      put(R.j.crown, mesh(tube(hr * 1.6, hr * 1.6, 0.035, 12), c), 0, y + 0.02, 0);
      put(R.j.crown, mesh(tube(hr * 0.45, hr * 0.98, hr * 1.0, 10), c), 0, y + hr * 1.0, 0);
      put(R.j.crown, mesh(tube(hr * 1.0, hr * 1.0, 0.05, 10), FIXED.gold, 'metal'), 0, y + 0.07, 0);
      const tip = R.J(R.j.crown, 0, y + hr * 1.0, 0); put(tip, mesh(new THREE.ConeGeometry(hr * 0.45, hr * 1.0, 8).translate(0, hr * 0.5, 0), c));
      swing(R, tip, 'x', { base: -0.25, trail: -0.5, amp: 0.2 }); swing(R, tip, 'z', { amp: 0.12, lag: 0.2 });
    },
    straw(R, c) { const { hr } = R.d; put(R.j.crown, mesh(new THREE.ConeGeometry(hr * 1.85, hr * 0.9, 12), c), 0, hr * 0.05, 0); put(R.j.crown, mesh(tube(hr * 0.9, hr * 1.0, 0.04, 10), shade(c, 0.6)), 0, -hr * 0.2, 0); },
    cap(R, c) { const { hr } = R.d; put(R.j.crown, mesh(ball(hr * 1.09, 0, TAU, 0, Math.PI * 0.5), c), 0, -hr * 0.8, 0); put(R.j.crown, mesh(box(hr * 1.3, 0.03, hr * 0.8), shade(c, 0.75)), 0, -hr * 0.72, hr * 1.2); },
    feathered(R, c) {
      const { hr } = R.d; PARTS.hat.cap(R, c);
      const quill = R.J(R.j.crown, hr * 0.8, -hr * 0.5, -hr * 0.2); put(quill, mesh(box(0.035, hr * 1.9, 0.09), '#f1ecdc'), 0, hr * 0.9, 0);
      swing(R, quill, 'x', { base: -0.5, trail: -0.4, amp: 0.3 }); swing(R, quill, 'z', { base: -0.25, amp: 0.15 });
    },
    tophat(R, c) { const { hr } = R.d, y = -hr * 0.45; put(R.j.crown, mesh(tube(hr * 1.6, hr * 1.6, 0.035, 12), c), 0, y + 0.02, 0); put(R.j.crown, mesh(tube(hr * 0.95, hr * 0.9, hr * 1.4, 12), c), 0, y + hr * 1.4, 0); put(R.j.crown, mesh(tube(hr * 0.93, hr * 0.93, 0.06, 12), '#b8433a'), 0, y + 0.09, 0); },
    bandana(R, c) {
      const { hr } = R.d; put(R.j.crown, mesh(tube(hr * 1.04, hr * 1.06, hr * 0.4, 12), c), 0, -hr * 0.45, 0);
      const knot = R.J(R.j.crown, 0, -hr * 0.65, -hr * 1.0); put(knot, mesh(box(0.07, hr * 1.1, 0.03), c), 0, -hr * 0.5, 0);
      swing(R, knot, 'x', { base: 0.3, trail: 0.8, amp: 0.3 });
    },
    crown(R, c) {
      const { hr } = R.d; put(R.j.crown, mesh(tube(hr * 0.95, hr * 0.85, hr * 0.45, 10), c, 'metal'), 0, -hr * 0.2, 0);
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; put(R.j.crown, mesh(new THREE.ConeGeometry(hr * 0.16, hr * 0.4, 4), c, 'metal'), Math.sin(a) * hr * 0.9, -hr * 0.02, Math.cos(a) * hr * 0.9); }
      put(R.j.crown, mesh(ball(hr * 0.14), '#d8443c', 'glow'), 0, -hr * 0.4, hr * 0.92);
    },
    helmet(R, c) {
      const { hr } = R.d; put(R.j.crown, mesh(ball(hr * 1.12, 0, TAU, 0, Math.PI * 0.56), c, 'metal'), 0, -hr * 0.8, 0);
      put(R.j.crown, mesh(box(hr * 0.22, hr * 0.8, 0.04), c, 'metal'), 0, -hr * 0.95, hr * 1.05);
      const plume = R.J(R.j.crown, 0, hr * 0.3, 0); put(plume, mesh(box(0.06, hr * 0.7, hr * 1.5), '#c9453d'), 0, hr * 0.2, -hr * 0.3);
      swing(R, plume, 'x', { trail: -0.3, amp: 0.15 });
    },
  },
  top: {
    vest(R, c) { const { tr, torsoH, depth } = R.d; put(R.j.chest, mesh(tube(tr * 1.08 + 0.025, tr * 0.9 + 0.03, torsoH * 0.98, 10), c), 0, torsoH + 0.005, 0).scale.z = depth + 0.06; },
    tunic(R, c) {
      const { tr, torsoH, depth, armR: r, armU } = R.d; PARTS.top.vest(R, c);
      const hem = R.J(R.j.hips, 0, 0.06, 0); put(hem, mesh(tube(tr * 0.92 + 0.03, tr * 1.2 + 0.03, 0.24, 10), shade(c, 0.88))).scale.z = depth + 0.08;
      swing(R, hem, 'x', { amp: 0.06, lag: 0.5 });
      for (const a of [R.j.armL, R.j.armR]) put(a.shoulder, mesh(tube(r + 0.022, r + 0.03, armU * 0.7), c), 0, 0.02, 0);
    },
    shirt(R, c) {
      const { armR: r, armU, armF } = R.d; PARTS.top.vest(R, c);
      for (const a of [R.j.armL, R.j.armR]) { put(a.shoulder, mesh(ball(r * 1.2 + 0.02), c)); put(a.shoulder, mesh(tube(r + 0.02, r + 0.015, armU), c)); put(a.elbow, mesh(tube(r + 0.015, r + 0.012, armF * 0.9), c)); }
    },
    robe(R, c) {
      const { tr, depth, armR: r, armU, armF, legLen } = R.d; PARTS.top.vest(R, c);
      const skirt = R.J(R.j.hips, 0, 0.08, 0); put(skirt, mesh(tube(tr * 0.95 + 0.03, tr * 1.75 + 0.06, legLen * 0.9, 12), shade(c, 0.9))).scale.z = depth + 0.2;
      R.stride = 0.42;
      R.anim.push((phi, k, harm) => { skirt.rotation.x = R.clip === 'sit' ? -1.3 : Math.sin(harm * phi - 0.4) * 0.05 * k; skirt.rotation.z = Math.sin(phi - 0.4) * 0.05 * k; skirt.scale.set(1 + 0.05 * k, 1, 1 + 0.12 * k + 0.05 * k * Math.sin(harm * phi)); });
      for (const a of [R.j.armL, R.j.armR]) { put(a.shoulder, mesh(ball(r * 1.2 + 0.02), c)); put(a.shoulder, mesh(tube(r + 0.02, r + 0.03, armU), c)); put(a.elbow, mesh(tube(r + 0.03, r + 0.07, armF * 0.95), shade(c, 0.9))); }
    },
    armor(R, c) {
      const { tr, torsoH, depth, armR: r } = R.d;
      put(R.j.chest, mesh(tube(tr * 1.12 + 0.03, tr * 0.92 + 0.03, torsoH * 0.98, 10), c, 'metal'), 0, torsoH + 0.005, 0).scale.z = depth + 0.08;
      put(R.j.hips, mesh(tube(tr * 0.95 + 0.03, tr * 1.15 + 0.03, 0.16, 10), shade(c, 0.8), 'metal'), 0, 0.06, 0).scale.z = depth + 0.08;
      for (const a of [R.j.armL, R.j.armR]) put(a.shoulder, mesh(ball(r * 1.9), c, 'metal'), a.side * 0.02, 0.03, 0);
    },
  },
  bottom: {
    shorts(R, c) { const { tr, depth, legR: r, thigh } = R.d; put(R.j.hips, mesh(tube(tr * 0.9 + 0.025, tr * 0.8 + 0.025, 0.15, 10), c), 0, 0.055, 0).scale.z = depth + 0.05; for (const l of [R.j.legL, R.j.legR]) put(l.hip, mesh(tube(r + 0.022, r + 0.02, thigh * 0.55), c)); },
    trousers(R, c) {
      const { tr, depth, legR: r, thigh, shin } = R.d; put(R.j.hips, mesh(tube(tr * 0.9 + 0.025, tr * 0.8 + 0.025, 0.15, 10), c), 0, 0.055, 0).scale.z = depth + 0.05;
      for (const l of [R.j.legL, R.j.legR]) { put(l.hip, mesh(tube(r + 0.022, r * 0.85 + 0.02, thigh), c)); put(l.knee, mesh(tube(r * 0.85 + 0.02, r * 0.7 + 0.02, shin * 0.95), c)); }
    },
    skirt(R, c) {
      const { tr, depth, thigh } = R.d; const s = R.J(R.j.hips, 0, 0.07, 0);
      put(s, mesh(tube(tr * 0.92 + 0.03, tr * 1.6 + 0.03, thigh * 1.05, 12), c)).scale.z = depth + 0.12;
      put(s, mesh(tube(tr * 1.6 + 0.035, tr * 1.6 + 0.035, 0.04, 12), shade(c, 0.7)), 0, -thigh * 1.0, 0).scale.z = depth + 0.12;
      R.stride = Math.min(R.stride, 0.8);
      R.anim.push((phi, k, harm) => { s.rotation.x = R.clip === 'sit' ? -1.3 : Math.sin(harm * phi - 0.5) * 0.07 * k; s.scale.set(1 + 0.08 * k, 1, 1 + 0.08 * k + 0.05 * k * Math.sin(harm * phi)); });
    },
  },
  shoes: {
    shoes(R, c) { const { legR: r } = R.d; for (const l of [R.j.legL, R.j.legR]) put(l.ankle, mesh(box(r * 1.7 + 0.04, 0.09, 0.24), c), 0, 0, 0.055); },
    boots(R, c) { const { legR: r, shin } = R.d; PARTS.shoes.shoes(R, c); for (const l of [R.j.legL, R.j.legR]) { put(l.knee, mesh(tube(r * 0.8 + 0.03, r * 0.7 + 0.03, shin * 0.5), c), 0, -shin * 0.5, 0); put(l.knee, mesh(tube(r * 0.8 + 0.04, r * 0.8 + 0.04, 0.04), shade(c, 1.35)), 0, -shin * 0.48, 0); } },
  },
  gloves: {
    gloves(R, c) { const { armR: r, armF } = R.d; for (const a of [R.j.armL, R.j.armR]) { put(a.hand, mesh(ball(r * 1.1 + 0.018), c), 0, -0.03, 0); put(a.elbow, mesh(tube(r * 0.85 + 0.03, r * 0.8 + 0.02, armF * 0.3), shade(c, 1.2)), 0, -armF * 0.7, 0); } },
  },
  belt: {
    belt(R, c) { const { tr, depth } = R.d; put(R.j.hips, mesh(tube(tr * 0.95 + 0.04, tr * 0.95 + 0.04, 0.06, 10), c), 0, 0.085, 0).scale.z = depth + 0.1; put(R.j.hips, mesh(box(0.07, 0.07, 0.03), FIXED.gold, 'metal'), 0, 0.055, (tr * 0.95 + 0.04) * (depth + 0.1)); },
    sash(R, c) {
      const { tr, depth } = R.d; put(R.j.hips, mesh(tube(tr * 0.95 + 0.04, tr * 0.95 + 0.04, 0.09, 10), c), 0, 0.1, 0).scale.z = depth + 0.1;
      const tail = R.J(R.j.hips, tr * 0.8, 0.03, tr * 0.5); put(tail, mesh(box(0.08, 0.34, 0.03), shade(c, 0.9)), 0, -0.17, 0);
      swing(R, tail, 'x', { trail: 0.5, amp: 0.3 }); swing(R, tail, 'z', { base: 0.1, amp: 0.1, lag: 0.3 });
    },
  },
  cloak: {
    cape(R, c) {
      const { tr, torsoH, thigh } = R.d, len = torsoH + thigh * 0.95;
      const j = R.J(R.j.chest, 0, torsoH - 0.02, 0);
      const pts = [[tr + 0.06, 0], [tr + 0.1, -len * 0.3], [tr + 0.2, -len * 0.75], [tr + 0.24, -len]].map(([x, y]) => new THREE.Vector2(x, y));
      const m = put(j, mesh(new THREE.LatheGeometry(pts, 10, Math.PI * 0.5, Math.PI), c)); m.material.side = THREE.DoubleSide; m.scale.z = 0.8;
      put(R.j.chest, mesh(tube(tr * 0.75, tr * 1.0, 0.08, 10), shade(c, 0.8)), 0, torsoH + 0.04, 0);
      put(R.j.chest, mesh(ball(0.035), FIXED.gold, 'metal'), 0, torsoH - 0.02, tr * 0.74);
      R.anim.push((phi, k, harm) => { j.rotation.x = (R.clip === 'sit' ? 0.5 : R.clip === 'sleep' ? -0.05 : 0.03) + 0.42 * k + Math.sin(harm * phi - 0.9) * 0.13 * k + Math.sin(phi + 0.5) * 0.03; j.rotation.z = Math.sin(phi - 0.4) * 0.05 * k; });
    },
    poncho(R, c) {
      const { tr, torsoH } = R.d, j = R.J(R.j.chest, 0, torsoH + 0.03, 0);
      const pts = [[0.07, 0], [tr + 0.09, -0.1], [tr * 1.45 + 0.1, -torsoH * 0.7], [tr * 1.5 + 0.1, -torsoH * 0.95]].map(([x, y]) => new THREE.Vector2(x, y));
      const m = put(j, mesh(new THREE.LatheGeometry(pts, 12), c)); m.material.side = THREE.DoubleSide; m.scale.z = 0.86;
      put(j, mesh(tube(tr * 1.48 + 0.1, tr * 1.5 + 0.1, 0.05, 12, true), FIXED.gold), 0, -torsoH * 0.9, 0).scale.z = 0.86;
      R.anim.push((phi, k, harm) => { j.rotation.x = Math.sin(harm * phi - 0.7) * 0.07 * k; j.scale.y = 1 - 0.05 * k * (0.5 + 0.5 * Math.sin(harm * phi)); });
    },
    hooded(R, c) { const { hr, cy } = R.d; PARTS.cloak.cape(R, c); const m = put(R.j.head, mesh(ball(hr * 1.22, Math.PI / 2 + 1.2, TAU - 2.4), c), 0, cy + 0.01, -0.03); m.material.side = THREE.DoubleSide; m.rotation.x = -0.4; },
  },
  scarf: {
    scarf(R, c) {
      put(R.j.neck, mesh(tube(0.1, 0.12, 0.09, 8), c), 0, 0.08, 0);
      const tail = R.J(R.j.neck, 0.07, 0.03, -0.09); put(tail, mesh(box(0.08, 0.34, 0.03), c), 0, -0.17, 0); put(tail, mesh(box(0.085, 0.05, 0.035), shade(c, 0.7)), 0, -0.33, 0);
      swing(R, tail, 'x', { base: 0.15, trail: 0.9, amp: 0.3 }); swing(R, tail, 'z', { amp: 0.15, lag: 0.3 });
    },
  },
  back: {
    pack(R, c) {
      const j = R.J(R.j.back, 0, 0, 0); put(j, mesh(box(0.3, 0.34, 0.17), c), 0, -0.02, -0.09); put(j, mesh(box(0.31, 0.1, 0.18), shade(c, 0.75)), 0, 0.1, -0.09);
      put(j, mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.36, 8).rotateZ(Math.PI / 2), '#8fa06a'), 0, 0.22, -0.08);
      R.anim.push((phi, k, harm) => { j.position.y = -Math.sin(harm * phi - 1.0) * 0.025 * k; j.rotation.x = Math.sin(harm * phi - 1.0) * 0.05 * k; });
    },
    quiver(R, c) {
      const j = R.J(R.j.back, 0.02, 0.05, -0.06); j.rotation.z = -0.5; put(j, mesh(tube(0.065, 0.05, 0.44, 7), c), 0, 0.2, 0);
      for (const [x, z] of [[0.02, 0.01], [-0.025, 0.0], [0.0, -0.025]]) { put(j, mesh(tube(0.008, 0.008, 0.16, 4), FIXED.wood), x, 0.34, z); put(j, mesh(box(0.035, 0.06, 0.01), '#d8443c'), x, 0.33, z); }
      R.anim.push((phi, k, harm) => { j.rotation.x = Math.sin(harm * phi - 1.0) * 0.06 * k; });
    },
    shield(R, c) {
      const j = R.J(R.j.back, 0, 0, -0.05); put(j, mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.04, 12).rotateX(Math.PI / 2), c)); put(j, mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.025, 12).rotateX(Math.PI / 2), FIXED.steel, 'metal'), 0, 0, 0.01); put(j, mesh(ball(0.07), FIXED.steel, 'metal'), 0, 0, -0.03);
      R.anim.push((phi, k, harm) => { j.rotation.z = Math.sin(harm * phi - 1.0) * 0.05 * k; });
    },
  },
  right: {
    staff(R, c) {
      const item = held(R, -1, { sh: -0.75, el: -0.8, keep: 0.12 }, { upright: true, ground: 1.05 });
      put(item, mesh(tube(0.024, 0.03, 1.8, 6), c), 0, 0.75, 0); put(item, mesh(box(0.03, 0.03, 0.2), c), 0, 0.72, 0.09);
      const hang = R.J(item, 0, 0.71, 0.18); lamp(R, hang, 0);
      swing(R, hang, 'x', { amp: 0.4, lag: 1.3, idle: 0.06 }); swing(R, hang, 'z', { amp: 0.15, lag: 0.4 });
    },
    sword(R, c) {
      const item = held(R, -1, { sh: 0, el: -0.2, keep: 0.75 }); item.rotation.x = 1.25;
      put(item, mesh(tube(0.022, 0.022, 0.14, 6), c), 0, 0.05, 0); put(item, mesh(box(0.2, 0.035, 0.05), FIXED.gold, 'metal'), 0, 0.06, 0);
      put(item, mesh(box(0.06, 0.62, 0.018), FIXED.steel, 'metal'), 0, 0.38, 0); put(item, mesh(ball(0.03), FIXED.gold, 'metal'), 0, -0.1, 0);
    },
    torch(R, c) {
      const item = held(R, -1, { sh: -1.15, el: -0.75, keep: 0.1 }, { upright: true });
      put(item, mesh(tube(0.03, 0.022, 0.5, 6), c), 0, 0.3, 0); put(item, mesh(tube(0.05, 0.04, 0.09, 6), FIXED.dark), 0, 0.36, 0); flame(R, item, 0.34);
    },
    axe(R, c) {
      const item = held(R, -1, { sh: 0, el: -0.25, keep: 0.75 }); item.rotation.x = 1.0;
      put(item, mesh(tube(0.022, 0.026, 0.6, 6), c), 0, 0.45, 0); put(item, mesh(box(0.035, 0.2, 0.2), FIXED.steel, 'metal'), 0, 0.36, 0.1);
    },
    wand(R, c) {
      const item = held(R, -1, { sh: -0.5, el: -1.2, keep: 0.3 }); item.rotation.x = 0.9;
      put(item, mesh(tube(0.014, 0.02, 0.34, 5), c), 0, 0.3, 0);
      const star = put(item, mesh(ball(0.05), '#9fe8ff', 'glow'), 0, 0.34, 0); R.lights.push({ anchor: star, color: [0.5, 1.0, 1.5], range: 3.6 });
      R.anim.push((phi) => star.scale.setScalar(1 + 0.3 * Math.sin(2 * phi)));
    },
  },
  left: {
    shield(R, c) {
      R.hold.L = { sh: -0.3, el: -1.25, keep: 0.25 };
      const e = R.j.armL.elbow, y = -R.d.armF * 0.6;
      R.boxes.push({ name: 'shield', kind: 'block', anchor: e, a: [0.08, y, 0], b: [0.08, y, 0], radius: 0.27 });
      put(e, mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.04, 12).rotateZ(Math.PI / 2), c), 0.08, y, 0); put(e, mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.025, 12).rotateZ(Math.PI / 2), FIXED.steel, 'metal'), 0.07, y, 0); put(e, mesh(ball(0.065), FIXED.steel, 'metal'), 0.1, y, 0);
    },
    lantern(R, c) {
      const item = held(R, 1, { sh: -0.55, el: -1.0, keep: 0.1 }, { upright: true });
      put(item, mesh(tube(0.012, 0.012, 0.1, 4), c), 0, 0.02, 0);
      const hang = R.J(item, 0, -0.08, 0); lamp(R, hang, 0); swing(R, hang, 'x', { amp: 0.45, lag: 1.3, idle: 0.06 }); swing(R, hang, 'z', { amp: 0.15, lag: 0.4 });
    },
    book(R, c) {
      const item = held(R, 1, { sh: -0.7, el: -1.45, keep: 0.08 }); item.rotation.x = 0.4;
      put(item, mesh(box(0.2, 0.05, 0.26), c), 0, 0.0, 0.02); put(item, mesh(box(0.18, 0.035, 0.24), FIXED.paper), 0, 0.012, 0.02);
    },
    basket(R, c) {
      const item = held(R, 1, { sh: 0, el: -0.15, keep: 0.6 }, { upright: true });
      const j = R.J(item, 0, 0, 0); put(j, mesh(tube(0.15, 0.11, 0.14, 9), c), 0, -0.14, 0); put(j, mesh(tube(0.13, 0.13, 0.03, 9), '#c0483c'), 0, -0.13, 0);
      put(j, mesh(new THREE.TorusGeometry(0.14, 0.012, 4, 10, Math.PI), shade(c, 0.8)), 0, -0.14, 0);
      swing(R, j, 'x', { amp: 0.3, lag: 1.2 });
    },
  },
};

// ---------------------------------------------------------------------------
// Clips. t runs 0..1 over one loop; every term is a whole number of cycles, so
// the loop closes exactly.
const quat = new THREE.Quaternion(), vec = new THREE.Vector3();
function applyPose(R, clip, t) {
  const phi = t * TAU, s = Math.sin, c = Math.cos, { hips, chest, head, armL, armR, legL, legR } = R.j, d = R.d;
  R.reset(); R.clip = clip;
  let k = 0.12, harm = 1, free = null;       // k: how hard things trail; harm: bounces per loop; free: an arm the clip owns
  if (clip === 'walk' || clip === 'run') {
    const run = clip === 'run', A = (run ? 0.95 : 0.55) * R.stride, B = (run ? 1.5 : 0.95) * R.stride, C = run ? 1.0 : 0.5, lean = run ? 0.3 : 0.06;
    k = run ? 1 : 0.55; harm = 2;
    for (const [leg, arm, ph] of [[legL, armL, phi], [legR, armR, phi + Math.PI]]) {
      leg.hip.rotation.x = -s(ph) * A; leg.knee.rotation.x = B * Math.max(0, c(ph - 0.4)) + (run ? 0.15 : 0);
      leg.ankle.rotation.x = -leg.knee.rotation.x * 0.25 + s(ph) * 0.15;
      arm.shoulder.rotation.x = s(ph) * C; arm.elbow.rotation.x = -(run ? 1.3 : 0.25 + 0.25 * Math.max(0, -s(ph)));
    }
    hips.position.y += (c(2 * phi) * 0.5 - 0.5) * (run ? 0.07 : 0.035);
    hips.rotation.y = -s(phi) * 0.1; hips.rotation.z = s(phi) * 0.04; chest.rotation.y = s(phi) * 0.2; chest.rotation.x = lean;
    head.rotation.x = -lean * 0.6; head.rotation.y = -s(phi) * 0.1;
  } else if (clip === 'cheer') {
    const up = Math.max(0, s(phi)), crouch = Math.max(0, -s(phi)), bend = crouch * 0.55 + up * 0.25, raise = 0.5 + 0.5 * s(phi);
    k = 0.8;
    hips.position.y += (up * 0.3 - crouch * 0.1) * R.hop;          // the whole leap, crouch and all, sized to the body (R.hop)
    for (const leg of [legL, legR]) { leg.hip.rotation.x = -bend; leg.knee.rotation.x = 2 * bend; leg.ankle.rotation.x = -bend; }
    for (const arm of [armL, armR]) { arm.shoulder.rotation.z = arm.side * (0.15 + 2.5 * raise); arm.elbow.rotation.z = arm.side * 0.25 * raise; }
    head.rotation.x = -0.25 * up; chest.rotation.x = 0.12 * crouch; free = 'both';
  } else if (clip === 'sit') {
    // On the ground, legs out in front, hands in the lap.
    const b = s(phi);
    hips.position.y = d.legR + 0.07; hips.rotation.x = -0.12; chest.rotation.x = 0.22 + 0.02 * b; chest.scale.set(1, 1 + 0.02 * b, 1 + 0.03 * b);
    for (const leg of [legL, legR]) { leg.hip.rotation.x = -1.42; leg.hip.rotation.z = leg.side * 0.12; leg.knee.rotation.x = 0.18; leg.ankle.rotation.x = -0.3; }
    for (const arm of [armL, armR]) { arm.shoulder.rotation.x = -0.45; arm.shoulder.rotation.z = arm.side * 0.1; arm.elbow.rotation.x = -0.75; }
    head.rotation.x = 0.05 + 0.04 * b; head.rotation.y = s(phi) * 0.25; k = 0.05;
    if (R.eyes) R.eyes.scale.y = t > 0.55 && t < 0.68 ? 0.15 : 1;
  } else if (clip === 'sleep') {
    // Flat on the back, breathing slowly, eyes shut.
    const b = s(phi);
    hips.rotation.x = -Math.PI / 2 + 0.04; hips.position.y = d.tr * d.depth + 0.05; hips.position.z = d.legLen * 0.45;
    chest.scale.set(1, 1, 1 + 0.07 * (0.5 + 0.5 * b)); chest.rotation.x = 0.03 * b;
    for (const arm of [armL, armR]) { arm.shoulder.rotation.z = arm.side * 0.22; arm.elbow.rotation.x = -0.2 - 0.03 * b; }
    legL.hip.rotation.z = 0.1; legR.hip.rotation.z = -0.1; legL.hip.rotation.x = -0.05; legR.hip.rotation.x = 0.03;
    head.rotation.x = 0.15; head.rotation.z = 0.2 + 0.03 * b; k = 0;
    if (R.eyes) R.eyes.scale.y = 0.12;
  } else if (clip === 'work') {
    if (R.hold.R) {
      // A tool in hand: raise it and bring it down.
      const lift = 0.5 + 0.5 * c(phi), drop = Math.max(0, s(phi + 0.6));
      armR.shoulder.rotation.x = -0.7 - 1.9 * lift; armR.elbow.rotation.x = -0.25 - 0.6 * lift; armR.shoulder.rotation.z = -0.1;
      armL.shoulder.rotation.x = -0.3 - 0.3 * lift; armL.elbow.rotation.x = -0.5;
      chest.rotation.x = 0.28 - 0.3 * lift; chest.rotation.y = 0.25 * lift; hips.position.y -= 0.03 * drop;
      for (const leg of [legL, legR]) { leg.hip.rotation.x = -0.12 + leg.side * 0.2; leg.knee.rotation.x = 0.2; leg.ankle.rotation.x = -0.08 - leg.side * 0.2; }
      head.rotation.x = 0.1 - 0.2 * lift; free = 'R'; k = 0.5; harm = 1;
    } else {
      // Empty hands: stoop and gather.
      const reach = 0.5 + 0.5 * s(phi), bend = 0.55 + 0.35 * reach;
      hips.position.y -= 0.1 + 0.12 * reach; chest.rotation.x = bend; head.rotation.x = -0.3;
      for (const leg of [legL, legR]) { leg.hip.rotation.x = -0.5 - 0.3 * reach; leg.knee.rotation.x = 1.0 + 0.6 * reach; leg.ankle.rotation.x = -0.5 - 0.3 * reach; }
      armL.shoulder.rotation.x = -0.9 - 0.5 * s(phi); armR.shoulder.rotation.x = -0.9 + 0.5 * s(phi);
      for (const arm of [armL, armR]) arm.elbow.rotation.x = -0.25;
      k = 0.3;
    }
  } else {
    const b = s(phi);
    chest.scale.set(1 + 0.012 * b, 1 + 0.02 * b, 1 + 0.03 * b); hips.position.x = b * 0.012;
    for (const arm of [armL, armR]) { arm.shoulder.rotation.z = arm.side * (0.08 + 0.02 * b); arm.elbow.rotation.x = -0.12; }
    legL.hip.rotation.z = 0.04; legR.hip.rotation.z = -0.04;
    head.rotation.y = b * 0.18; head.rotation.x = s(2 * phi) * 0.03;
    if (clip === 'wave') {
      // Wave with whichever hand is empty; the right one if both are full.
      const arm = R.hold.R && !R.hold.L ? armL : armR; free = arm === armL ? 'L' : 'R';
      arm.shoulder.rotation.z = arm.side * 2.5; arm.elbow.rotation.z = arm.side * (0.35 + s(2 * phi) * 0.45); arm.elbow.rotation.x = 0;
      head.rotation.y = 0; head.rotation.z = arm.side * -0.08; k = 0.2;
    }
    if (clip === 'talk') {
      // Nod along and talk with the hands.
      const beat = s(2 * phi);
      head.rotation.y = 0.06 * b; head.rotation.x = 0.1 * beat; chest.rotation.y = 0.08 * b;
      armR.shoulder.rotation.x = -0.45 - 0.2 * beat; armR.elbow.rotation.x = -1.25 + 0.45 * beat; armR.shoulder.rotation.z = -0.2;
      armL.shoulder.rotation.x = -0.15 + 0.1 * beat; armL.elbow.rotation.x = -0.6 - 0.3 * beat; k = 0.2;
    }
    if (R.eyes) R.eyes.scale.y = t > 0.55 && t < 0.68 ? 0.15 : 1;       // blink
  }
  // A hand that holds something keeps its grip pose and only a little of the swing.
  for (const [key, arm] of [['L', armL], ['R', armR]]) {
    const hold = R.hold[key]; if (!hold || free === key || free === 'both') continue;
    arm.shoulder.rotation.x = arm.shoulder.rotation.x * hold.keep + hold.sh; arm.shoulder.rotation.z *= hold.keep;
    arm.elbow.rotation.x = arm.elbow.rotation.x * hold.keep + hold.el;
  }
  for (const a of R.anim) a(phi, k, harm, t);
  // Upright items (staffs, lanterns, torches) cancel the arm's rotation.
  for (const { item, ground } of R.upright) {
    quat.identity(); for (let n = item.parent; n && n !== R.root; n = n.parent) quat.premultiply(n.quaternion);
    item.quaternion.copy(quat).invert();
    if (ground !== null) {
      // Planted on the ground: slide through the hand so the foot stays down.
      item.position.set(0, -0.04, 0); item.parent.updateWorldMatrix(true, false); R.root.updateWorldMatrix(true, false);
      item.getWorldPosition(vec); R.root.worldToLocal(vec);
      item.position.add(vec.set(0, ground - vec.y, 0).applyQuaternion(item.quaternion));
    }
  }
}

// Hitboxes for whatever parts the character actually has. Each is a capsule
// in the space of one joint, so it follows the animation: a 'body' capsule
// for blocking movement, 'hurt' capsules on the head, torso and limbs, a
// 'hit' capsule along anything in the right hand, an 'item' capsule for the
// left, and a 'block' disc for a shield.
const bounds = new THREE.Box3(), part = new THREE.Box3(), inverse = new THREE.Matrix4(), local = new THREE.Matrix4();
function describeHitboxes(R, spec) {
  const has = (id) => spec.slots[id].v !== 'none', d = R.d, j = R.j, out = [];
  const neckY = d.legLen + 0.04 + d.torsoH, top = has('head') ? neckY + 0.03 + d.cy + d.hr : has('torso') ? neckY : d.legLen;
  const bottom = has('legs') ? 0 : has('torso') ? d.legLen - 0.1 : neckY + 0.03 + d.cy - d.hr;
  if (has('head') || has('torso') || has('legs')) {
    const radius = Math.min(has('torso') ? d.sx + 0.05 : has('legs') ? 0.1 * d.W + d.legR + 0.03 : d.hr, Math.max(0.05, (top - bottom) / 2));
    out.push({ name: 'body', kind: 'body', anchor: R.root, a: [0, bottom + radius, 0], b: [0, Math.max(bottom + radius, top - radius), 0], radius });
  }
  if (has('head')) out.push({ name: 'head', kind: 'hurt', anchor: j.head, a: [0, d.cy, 0], b: [0, d.cy, 0], radius: d.hr * 1.05 });
  if (has('torso')) out.push({ name: 'torso', kind: 'hurt', anchor: j.chest, a: [0, 0.04, 0], b: [0, d.torsoH - d.tr * 0.9, 0], radius: d.tr * 1.05 });
  if (has('arms')) for (const [side, arm] of [['left', j.armL], ['right', j.armR]]) {
    out.push({ name: `${side} upper arm`, kind: 'hurt', anchor: arm.shoulder, a: [0, 0, 0], b: [0, -d.armU, 0], radius: d.armR * 1.25 });
    out.push({ name: `${side} forearm`, kind: 'hurt', anchor: arm.elbow, a: [0, 0, 0], b: [0, -d.armF - 0.03, 0], radius: d.armR * 1.2 });
  }
  if (has('legs')) for (const [side, leg] of [['left', j.legL], ['right', j.legR]]) {
    out.push({ name: `${side} thigh`, kind: 'hurt', anchor: leg.hip, a: [0, 0, 0], b: [0, -d.thigh, 0], radius: d.legR * 1.2 });
    out.push({ name: `${side} shin`, kind: 'hurt', anchor: leg.knee, a: [0, 0, 0], b: [0, -d.shin, 0], radius: d.legR * 1.1 });
  }
  // Held things: a capsule along the item's long (Y) axis, measured from its meshes.
  R.root.updateWorldMatrix(true, true);
  for (const { item, kind, name } of R.items) {
    bounds.makeEmpty(); inverse.copy(item.matrixWorld).invert();
    item.traverse((m) => { if (!m.isMesh) return; m.geometry.computeBoundingBox(); bounds.union(part.copy(m.geometry.boundingBox).applyMatrix4(local.multiplyMatrices(inverse, m.matrixWorld))); });
    if (bounds.isEmpty()) continue;
    const cx = (bounds.min.x + bounds.max.x) / 2, cz = (bounds.min.z + bounds.max.z) / 2;
    const radius = Math.min(0.2, Math.max(0.05, Math.max(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z) / 2), (bounds.max.y - bounds.min.y) / 2);
    out.push({ name: `${name} hand: ${spec.slots[name].v}`, kind, anchor: item, a: [cx, bounds.min.y + radius, cz], b: [cx, bounds.max.y - radius, cz], radius });
  }
  return out.concat(R.boxes);
}

// Build a character from a spec. Returns the model, a pose function per clip
// (in the shape bakeSprite and createSprite want), and its light anchors.
export function createCharacter(input) {
  const spec = completeSpec(input), R = makeRig(spec.build);
  for (const slot of SLOTS) {
    const { v, c } = spec.slots[slot.id], build = PARTS[slot.id][v];
    if (build) build(R, slot.color === false ? spec.skin : c);
  }
  applyPose(R, 'idle', 0);
  const hitboxes = describeHitboxes(R, spec);
  return {
    object: R.root, spec, rig: R, clips: CLIPS,
    pose: (clip = 'idle') => (_, t) => applyPose(R, clip, t),
    // [{ anchor: Object3D, color: [r,g,b], range }] for every lamp, flame or glow the character carries.
    lights: R.lights,
    // [{ name, kind, anchor, a, b, radius }] capsules that follow the joints; see src/collide.js.
    hitboxes,
    dispose() { R.root.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } }); },
  };
}

// ---------------------------------------------------------------------------
// Ready-made variations and a random generator.
const P = (slots, extra = {}) => completeSpec({ slots: Object.fromEntries(Object.entries(slots).map(([k, v]) => [k, typeof v === 'string' ? { v } : { v: v[0], c: v[1] }])), ...extra });
export const PRESETS = {
  Shepherd: P({ hair: ['crop', '#3b2a20'], hat: ['pointed', '#252a36'], top: ['shirt', '#e9e2cf'], cloak: ['poncho', '#c9453d'], bottom: ['trousers', '#4a4f5c'], belt: 'none', right: ['staff', '#6b4a36'], back: ['pack', '#7a5a3c'] }),
  Knight: P({ hair: 'none', hat: ['helmet', '#b9c2ce'], top: ['armor', '#b9c2ce'], bottom: ['trousers', '#3a4152'], shoes: ['boots', '#5a606c'], gloves: ['gloves', '#5a606c'], cloak: ['cape', '#a8322c'], right: ['sword', '#5b4134'], left: ['shield', '#2f5f9e'] }, { build: { height: 1.06, bulk: 1.18, head: 0.95 } }),
  Witch: P({ hair: ['long', '#7a3fa0'], hat: ['pointed', '#3a2a55'], eyes: ['wide', '#3d7a4a'], top: ['robe', '#4b3a78'], bottom: 'none', belt: ['sash', '#e2a232'], shoes: ['shoes', '#2a2333'], right: ['wand', '#3a2a22'], left: ['book', '#8a2f3a'] }, { build: { height: 0.96, bulk: 0.9, head: 1.05 }, skin: '#d9c2a8' }),
  Ranger: P({ hair: ['ponytail', '#b5672e'], hat: ['feathered', '#3f6b4a'], top: ['tunic', '#4f7d44'], bottom: ['trousers', '#5b4a3a'], cloak: ['hooded', '#35543b'], back: ['quiver', '#7a5a3c'], gloves: ['gloves', '#5b4134'], right: ['axe', '#6b4a36'], scarf: ['scarf', '#d9a441'] }, { skin: '#c99a72' }),
  Monk: P({ hair: 'none', beard: ['long', '#d9d6cc'], top: ['robe', '#c9762e'], bottom: 'none', belt: ['sash', '#7a2f2a'], shoes: 'none', left: ['lantern', '#3a3a40'], scarf: 'none' }, { build: { height: 0.98, bulk: 1.1, head: 1.0 }, skin: '#b98a63' }),
  Farmer: P({ hair: ['braids', '#d9b24a'], hat: ['straw', '#d9c07a'], top: ['shirt', '#8fb7d9'], bottom: ['skirt', '#b8573f'], belt: ['belt', '#5b4134'], shoes: ['boots', '#6b4a36'], left: ['basket', '#a8804a'], scarf: ['scarf', '#e9e2cf'] }, { build: { height: 0.94, bulk: 1.0, head: 1.08 }, skin: '#e8c4a0' }),
  Royal: P({ hair: ['bob', '#2a2430'], beard: ['moustache', '#2a2430'], hat: ['crown', '#e0b84a'], top: ['tunic', '#7a2f8a'], bottom: ['trousers', '#e9e2cf'], cloak: ['cape', '#b8322c'], belt: ['belt', '#e0b84a'], shoes: ['boots', '#2a2430'], gloves: ['gloves', '#e9e2cf'], right: ['torch', '#6b4a36'] }, { build: { height: 1.02, bulk: 1.08, head: 1.0 }, skin: '#8a5e44' }),
  Rogue: P({ hair: ['mohawk', '#d8443c'], hat: ['bandana', '#2f3440'], eyes: ['dots', '#20222b'], beard: ['short', '#3a2a22'], top: ['vest', '#3a4152'], bottom: ['shorts', '#5b4a3a'], shoes: ['shoes', '#2f3440'], belt: ['sash', '#b8322c'], scarf: ['scarf', '#2f3440'], right: ['sword', '#2f3440'] }, { build: { height: 1.0, bulk: 0.92, head: 1.0 }, skin: '#d6a77e' }),
};
const SKINS = ['#f0d2b4', '#e1b991', '#c99a72', '#b0805a', '#8a5e44', '#5f3f2e', '#d9c2a8'];
const HAIRS = ['#2a2430', '#4a3526', '#7a4a2a', '#b5672e', '#d9b24a', '#d9d6cc', '#d8443c', '#7a3fa0', '#3f8b8a'];
const CLOTHS = ['#c9453d', '#e2a232', '#4b80c2', '#8b60b2', '#4f7d44', '#e9e2cf', '#3a4152', '#b8573f', '#2f5f9e', '#c9762e', '#35543b', '#7a2f8a', '#5b4a3a', '#252a36'];
export function randomSpec(random = Math.random) {
  const pick = (list) => list[Math.floor(random() * list.length)], hair = pick(HAIRS), slots = {};
  // Body parts stay; everything else is on about two times in three.
  for (const s of SLOTS) {
    if (s.group === 'Body') { slots[s.id] = { v: s.options[1 + Math.floor(random() * (s.options.length - 1))] }; continue; }
    const wear = ['eyes', 'top', 'bottom', 'shoes'].includes(s.id) ? 0.93 : ['gloves', 'scarf', 'back', 'left', 'beard', 'cloak'].includes(s.id) ? 0.35 : 0.65;
    const v = random() < wear ? s.options[1 + Math.floor(random() * (s.options.length - 1))] : 'none';
    const c = s.id === 'eyes' ? '#20222b' : s.id === 'hair' || s.id === 'beard' ? hair : ['right', 'back', 'left', 'shoes', 'belt'].includes(s.id) && random() < 0.6 ? pick(['#6b4a36', '#5b4134', '#7a5a3c', '#3a3a40']) : pick(CLOTHS);
    slots[s.id] = { v, c };
  }
  return completeSpec({ skin: pick(SKINS), slots, build: { height: 0.9 + random() * 0.22, bulk: 0.85 + random() * 0.4, head: 0.92 + random() * 0.2 } });
}
