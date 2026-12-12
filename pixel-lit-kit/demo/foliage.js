import * as THREE from 'three';
import { seenOnly, castOnly } from '../src/bake.js?b=35';

// Foliage: what the trees and bushes of the demo pages are made of.
//
// A tree here is a plan first (where the stem bends, where each limb goes, where the leaves gather) and a drawing
// second. The drawing is written triangle by triangle into a heap, each triangle with its own colour and its own
// normal, and the heap becomes ONE mesh however many leaves there are: bakeSprite paints a geometry that has a
// `color` attribute vertex by vertex.
//
// Leaves are tufts: small lopsided gems set on the outside of a dark heart. A tuft's faces do not keep their own
// normals. Each is bent most of the way toward the direction the crown faces at that spot, so the light sees a
// round crown made of round clumps and the eye still sees leaves. Which of its five tones a tuft takes says where
// it sits: pale on top of a clump and at the top of the crown, deep underneath and inside.
//
// The lights never see a leaf. Leaves are for the eye only; what throws a tree's shadow is its limbs and a few
// plates lying level under its crown (see shade, below), a dozen triangles where the leaves are thousands.

const TAU = Math.PI * 2, GOLDEN = Math.PI * (3 - Math.sqrt(5));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const WHITE = new THREE.MeshBasicMaterial({ color: '#ffffff' });
export const rand = (seed) => { let s = (seed * 2654435761 + 1013904223) >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

const paints = new Map();
const paint = (hex) => { let c = paints.get(hex); if (!c) { const k = new THREE.Color(hex); paints.set(hex, c = [k.r, k.g, k.b]); } return c; };
const balls = [];
const unitBall = (detail) => balls[detail] ?? (balls[detail] = new THREE.IcosahedronGeometry(1, detail).attributes.position.array);
const grit = (x, y, z, seed) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.19) * 43758.5453; return h - Math.floor(h); };

// createHeap() -> a pile of flat triangles that becomes one mesh.
//   tri(p, q, r, color, inside, lean, much)   one triangle. It faces away from `inside` (a point within the piece it
//                                             belongs to); its normal is then bent `much` (0..1) toward `lean`.
//   limb(a, b, r0, r1, color, sides)          a round limb from a to b, tapering from r0 to r1
//   leaf(c, ax, ay, az, color, lean, much, under)  a tuft: a kite about c that points along ax, is ay wide to each side
//                                             and stands az proud; the half that faces -az may take another colour
//   ball(c, rx, ry, rz, color, options)       a faceted ball: { detail, rough, seed, much }; its faces are bent
//                                             `much` toward the way a smooth ball would face there
//   disc(c, radius, color, sides)             a flat plate lying level about c
//   mesh(kind, bare), geometry(bare), count   what was piled up. `bare` leaves out colours and normals: enough for a shade.
//   seen(kind), cast()                        the same mesh for the eye only (leaves), or for the lights only (a shade)
export function createHeap() {
  const pos = [], nor = [], col = [];
  const e1 = V(), e2 = V(), n = V(), m = V(), dir = V(), u = V(), v = V(), mid = V(), p0 = V(), p1 = V(), q0 = V(), q1 = V(), a = V(), b = V(), c3 = V(), out = V();
  const corner = [V(), V(), V(), V(), V(), V()];
  const heap = {
    tri(p, q, r, color, inside = null, lean = null, much = 0) {
      e1.subVectors(q, p); e2.subVectors(r, p); n.crossVectors(e1, e2); const len = n.length(); if (len < 1e-10) return heap;
      n.divideScalar(len);
      if (inside && m.addVectors(p, q).add(r).divideScalar(3).sub(inside).dot(n) < 0) { const t = q; q = r; r = t; n.negate(); }
      if (lean && much > 0) n.multiplyScalar(1 - much).addScaledVector(lean, much).normalize();
      const c = paint(color);
      pos.push(p.x, p.y, p.z, q.x, q.y, q.z, r.x, r.y, r.z);
      nor.push(n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z); col.push(c[0], c[1], c[2], c[0], c[1], c[2], c[0], c[1], c[2]);
      return heap;
    },
    limb(from, to, r0, r1, color, sides = 6) {
      dir.subVectors(to, from); if (dir.lengthSq() < 1e-10) return heap; dir.normalize();
      u.set(0, 0, 1); if (Math.abs(dir.z) > 0.9) u.set(1, 0, 0); u.cross(dir).normalize(); v.crossVectors(dir, u); mid.addVectors(from, to).multiplyScalar(0.5);
      const at = (c, rad, i, o) => { const t = (i + 0.5) / sides * TAU; return o.copy(c).addScaledVector(u, Math.cos(t) * rad).addScaledVector(v, Math.sin(t) * rad); };
      for (let i = 0; i < sides; i++) {
        at(from, r0, i, p0); at(from, r0, i + 1, p1); at(to, r1, i, q0); at(to, r1, i + 1, q1);
        heap.tri(p0, p1, q1, color, mid); heap.tri(p0, q1, q0, color, mid);
        if (r1 > 0.03) heap.tri(q0, q1, to, color, from);                                  // a blunt end is closed
      }
      return heap;
    },
    leaf(c, ax, ay, az, color, lean = null, much = 0, under = color) {
      corner[0].copy(c).add(ax); corner[1].copy(c).addScaledVector(ax, -0.7); corner[2].copy(c).addScaledVector(ax, -0.1).add(ay); corner[3].copy(c).addScaledVector(ax, -0.1).sub(ay);
      corner[4].copy(c).add(az); corner[5].copy(c).addScaledVector(az, -0.6);
      for (let k = 4; k < 6; k++) {
        const hue = k === 4 ? color : under;
        heap.tri(corner[0], corner[2], corner[k], hue, c, lean, much).tri(corner[2], corner[1], corner[k], hue, c, lean, much).tri(corner[1], corner[3], corner[k], hue, c, lean, much).tri(corner[3], corner[0], corner[k], hue, c, lean, much);
      }
      return heap;
    },
    ball(c, rx, ry, rz, color, { detail = 1, rough = 0, seed = 0, much = 0 } = {}) {
      const P = unitBall(detail), set = (i, o) => { const x = P[i], y = P[i + 1], z = P[i + 2], k = 1 + (grit(x, y, z, seed) - 0.5) * rough; return o.set(c.x + x * rx * k, c.y + y * ry * k, c.z + z * rz * k); };
      for (let i = 0; i < P.length; i += 9) {
        set(i, a); set(i + 3, b); set(i + 6, c3);
        if (much > 0) out.addVectors(a, b).add(c3).divideScalar(3).sub(c).set(out.x / (rx * rx), out.y / (ry * ry), out.z / (rz * rz)).normalize();
        heap.tri(a, b, c3, color, c, much > 0 ? out : null, much);
      }
      return heap;
    },
    disc(c, radius, color = '#000000', sides = 9) {
      for (let i = 0; i < sides; i++) { const t0 = i / sides * TAU, t1 = (i + 1) / sides * TAU; heap.tri(c, p0.set(c.x + Math.cos(t1) * radius, c.y, c.z + Math.sin(t1) * radius), p1.set(c.x + Math.cos(t0) * radius, c.y, c.z + Math.sin(t0) * radius), color); }
      return heap;
    },
    geometry(bare = false) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      if (!bare) { g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); }
      return g;
    },
    mesh(kind = 'matte', bare = false) { const mesh = new THREE.Mesh(heap.geometry(bare), WHITE); mesh.userData.kind = kind; return mesh; },
    seen(kind = 'matte') { return seenOnly(heap.mesh(kind)); },            // for the eye only: leaves
    cast() { return castOnly(heap.mesh('matte', true)); },                 // for the lights only: a shade
    get count() { return pos.length / 9; },
  };
  return heap;
}

// --- leaves -------------------------------------------------------------------------------------
// A clump is { c, rx, ry, rz } (a centre and three radii). It may carry `tones`, its own five colours, and `others`,
// sets of five that a share of its tufts take instead (an autumn crown is one colour here and another there).
// leaves(heap, clumps, tones, options): the heart of every clump, and tufts all over it.
//   tones      five colours, deepest first
//   r          a random source: rand(seed). The same source gives the same tufts, whatever the other options.
//   tuft       the size of a tuft, in world units                        (0.16)
//   cover      how much of a clump its tufts would cover laid side by side: over 1 they overlap (1)
//   thin       how many tufts are left out, 0..1: a tree losing its leaves (0)
//   fleck      [colour, share]: tufts that are something else, blossom say
//   stray      the share of a clump's tufts that take one of its `others` (0.3)
//   heart      how big the heart is beside the clump, 0..1               (0.84)
//   low, high  the heights where the crown starts and ends: tufts pale toward `high`
//   centre     the middle of the whole crown: where its tufts face away from
//   much       how far a tuft's faces are bent toward the way the crown faces there (0.7)
const o3 = V(), t1 = V(), t2 = V(), ax = V(), ay = V(), az = V(), spot = V(), lean = V(), away = V(), down = V();
export function leaves(heap, clumps, tones, { r, tuft = 0.16, cover = 1, thin = 0, fleck = null, stray = 0.3, heart = 0.84, low = 0, high = 1, centre = null, much = 0.7 } = {}) {
  const span = Math.max(1e-6, high - low);
  clumps.forEach((k, index) => {
    const own = k.tones ?? tones;
    heap.ball(k.c, k.rx * heart, k.ry * heart, k.rz * heart, own[0], { detail: 1, rough: 0.16, seed: index + 1, much: 0.5 });
    const n = Math.max(6, Math.round(cover * 9 * (k.rx * k.ry + k.ry * k.rz + k.rz * k.rx) / 3 / (tuft * tuft))), turn = r() * TAU;
    for (let i = 0; i < n; i++) {
      // evenly round the ball (a sunflower's spiral), then nudged. Every tuft draws the same numbers whether it is used or not.
      const y = 1 - 2 * (i + 0.5) / n, ring = Math.sqrt(1 - y * y), t = turn + i * GOLDEN, reach = 0.94 + r() * 0.16, long = 1 + r() * 0.45, wide = 0.55 + r() * 0.3, spin = r() * TAU, pick = r(), odd = r(), gone = r(), other = r();
      o3.set(Math.cos(t) * ring, y, Math.sin(t) * ring);
      spot.set(k.c.x + o3.x * k.rx * reach, k.c.y + o3.y * k.ry * reach, k.c.z + o3.z * k.rz * reach);
      if (gone < thin) continue;
      // nothing is drawn where another clump's heart already is
      let buried = false;
      for (let j = 0; j < clumps.length && !buried; j++) {
        if (j === index) continue; const q = clumps[j], dx = (spot.x - q.c.x) / (q.rx * heart), dy = (spot.y - q.c.y) / (q.ry * heart), dz = (spot.z - q.c.z) / (q.rz * heart);
        buried = dx * dx + dy * dy + dz * dz < 0.9;
      }
      if (buried) continue;
      // which way the clump faces here, and which way the whole crown does
      az.set(o3.x / k.rx, o3.y / k.ry, o3.z / k.rz).normalize();
      lean.copy(az); if (centre) lean.multiplyScalar(0.7).addScaledVector(away.subVectors(spot, centre).normalize(), 0.3).normalize();
      // a tuft lies on the clump and hangs: it points downhill, more surely the steeper the clump is there
      t1.set(0, 1, 0); if (Math.abs(az.y) > 0.9) t1.set(1, 0, 0); t1.cross(az).normalize(); t2.crossVectors(az, t1);
      ax.copy(t1).multiplyScalar(Math.cos(spin)).addScaledVector(t2, Math.sin(spin));
      const steep = Math.sqrt(Math.max(0, 1 - az.y * az.y));
      if (steep > 0.15) { down.set(0, -1, 0).addScaledVector(az, az.y).normalize(); ax.multiplyScalar(0.55).addScaledVector(down, steep * 1.3).normalize(); }
      ay.crossVectors(az, ax).normalize();
      ax.multiplyScalar(tuft * long); ay.multiplyScalar(tuft * wide); az.multiplyScalar(tuft * 0.45);
      // tone: how far up its clump a tuft sits, how far up the crown, and chance
      const lit = 0.68 * o3.y + 0.32 * (2 * (spot.y - low) / span - 1) + (pick - 0.5) * 0.5;
      const tone = lit < -0.52 ? 0 : lit < -0.16 ? 1 : lit < 0.3 ? 2 : lit < 0.66 ? 3 : 4;
      const T = k.others && other < stray ? k.others[Math.floor(other / stray * k.others.length) % k.others.length] : own;
      heap.leaf(spot, ax, ay, az, fleck && odd < fleck[1] && lit > -0.2 ? fleck[0] : T[tone], lean, much, T[Math.max(0, tone - 1)]);
    }
  });
  return heap;
}
// What throws the shadow of a crown: not its leaves, and not its clumps either. A clump that threw a shadow would
// throw a round one on the clump beside it, and the lit side of the crown would be spotted with them. So the
// leaves are for the eye only (seenOnly, in the kit) and the shadow comes from plates that lie level under the
// crown, for the lights only (castOnly): one under each of the lowest clumps and one between them. Light from
// above never finds a plate between itself and a leaf, so the crown is shaded by its own shape alone; the stem,
// the ground and whoever stands beneath are in its shade; and a fire below lights the rim of the crown and not its top.
//   clumps   the clumps to lay plates under
//   share    how wide a plate is beside its clump (0.86)
//   drop     how far under the middle of its clump a plate lies, in clump heights: 0 at the middle, 1 at the bottom (0.75)
// A plate throws its shadow as far as it is high, so what stands on the ground (a bush, a felled crown) wants
// drop 0: a plate at the bottom of it would shade nothing but the grass it stands on.
export function shade(heap, clumps, share = 0.86, drop = 0.75) {
  let cx = 0, cz = 0, y = 0, d = 0;
  for (const k of clumps) { const h = k.c.y - k.ry * drop; cx += k.c.x / clumps.length; cz += k.c.z / clumps.length; y += h / clumps.length; heap.disc(V(k.c.x, h, k.c.z), k.rx * share); }
  for (const k of clumps) d = Math.max(d, Math.hypot(k.c.x - cx, k.c.z - cz));
  if (clumps.length > 1) heap.disc(V(cx, y, cz), d);
  return heap;
}
// The shade of a tree grown by growBroadleaf: plates under the lower ring of its crown.
export const crownShade = (heap, plan) => shade(heap, plan.clumps.slice(1, 1 + plan.rings[0]));

// --- a broadleaf tree ---------------------------------------------------------------------------
// growBroadleaf(seed, height, size) -> a plan: { height, size, wood: [[from, to, r0, r1, sides]], twigs: [...], clumps, rings, low, high, centre, fork, girth }
//   size 0 a sapling, 1 a young tree, 2 a grown one. `wood` is the stem, its roots and its limbs, which show all year;
//   `twigs` are the fine ends, which show when the leaves are down. clumps[0] is the one over the stem; `rings` says
//   how many follow it in the lower ring, and how many after those in the upper.
export function growBroadleaf(seed, height, size = 2) {
  const r = rand(seed), H = height, wood = [], twigs = [], clumps = [];
  const rb = H * 0.045 + 0.035, forkY = H * 0.3, tilt = V((r() - 0.5) * 0.09 * H, 0, (r() - 0.5) * 0.09 * H);
  const knee = V(tilt.x * 0.2 + (r() - 0.5) * 0.04 * H, forkY * 0.5, tilt.z * 0.2 + (r() - 0.5) * 0.04 * H), fork = V(tilt.x, forkY, tilt.z), rt = rb * 0.62;
  wood.push([V(0, -0.02, 0), knee, rb, rb * 0.78, 7], [knee, fork, rb * 0.78, rt, 7]);
  // roots: the foot of the stem spreads
  if (size) { const n = size === 2 ? 5 : 4, a0 = r() * TAU; for (let i = 0; i < n; i++) { const a = a0 + (i + (r() - 0.5) * 0.5) / n * TAU, reach = rb * (1.75 + r() * 0.5); wood.push([V(Math.cos(a) * rb * 0.35, rb * 1.5, Math.sin(a) * rb * 0.35), V(Math.cos(a) * reach, -0.02, Math.sin(a) * reach), rb * 0.5, rb * 0.2, 5]); } }
  // the crown is built in layers, each clump wider than it is tall: a ring of them low and wide, a second ring
  // above and inside it (turned to sit over the gaps), and one over the stem
  const flat = () => 0.66 + r() * 0.1, a0 = r() * TAU, rings = [[2, 0], [3, 2], [5, 4]][size];
  const topR = H * [0.24, 0.185, 0.15][size], top = { c: V(tilt.x * 1.5 + (r() - 0.5) * 0.04 * H, H * [0.66, 0.78, 0.83][size], tilt.z * 1.5 + (r() - 0.5) * 0.04 * H), rx: topR, ry: topR * (size ? 0.74 : 0.9), rz: topR };
  clumps.push(top);
  for (let i = 0; i < rings[0]; i++) {
    const a = a0 + (i + (r() - 0.5) * 0.4) / rings[0] * TAU, d = H * (size ? 0.19 + r() * 0.03 : 0.15), y = H * (size ? 0.53 + r() * 0.05 : 0.48 + r() * 0.06), rad = H * (size === 2 ? 0.15 + r() * 0.025 : size ? 0.17 + r() * 0.02 : 0.17);
    clumps.push({ c: V(fork.x + Math.cos(a) * d, y, fork.z + Math.sin(a) * d), rx: rad, ry: rad * flat(), rz: rad });
  }
  for (let i = 0; i < rings[1]; i++) {
    const a = a0 + (i + 0.5 + (r() - 0.5) * 0.4) / rings[1] * TAU, d = H * (0.115 + r() * 0.035), y = H * (0.655 + r() * 0.05), rad = H * (size === 2 ? 0.145 + r() * 0.025 : 0.15);
    clumps.push({ c: V(top.c.x * 0.7 + Math.cos(a) * d, y, top.c.z * 0.7 + Math.sin(a) * d), rx: rad, ry: rad * flat(), rz: rad });
  }
  const sides = rings[0];
  // limbs: the leader goes on up into the top clump, and a limb goes out to each of the others, bending as it goes
  const thin = size ? 1 : 0.8, bough = (from, to, r0, r1, bow) => {
    const midway = V().lerpVectors(from, to, 0.5); midway.y += bow; midway.x += (r() - 0.5) * 0.05 * H; midway.z += (r() - 0.5) * 0.05 * H;
    wood.push([from, midway, r0, (r0 + r1) / 2, 6], [midway, to, (r0 + r1) / 2, r1, 5]); return midway;
  };
  clumps.forEach((k, i) => {
    const end = V(k.c.x, k.c.y - k.ry * (i ? 0.2 : 0.1), k.c.z), from = i > sides ? V().lerpVectors(fork, clumps[0].c, 0.55) : fork;
    const r0 = (i ? rt * 0.6 : rt * 0.85) * thin, r1 = Math.max(0.028, r0 * 0.42);
    bough(from, end, r0, r1, i && i <= sides ? -H * 0.02 : 0);
    // the fine ends: branchlets fanning up through the clump, each forking once
    const n = size === 0 ? 3 : i === 0 ? 6 : 5, turn = r() * TAU;
    for (let j = 0; j < n; j++) {
      const a = turn + (j + r() * 0.6) / n * TAU, up = 0.15 + r() * 0.75, flat = Math.sqrt(1 - up * up), reach = 0.72 + r() * 0.2;
      const tip = V(k.c.x + Math.cos(a) * flat * k.rx * reach, k.c.y + up * k.ry * reach, k.c.z + Math.sin(a) * flat * k.rz * reach), mid = V().lerpVectors(end, tip, 0.55);
      mid.y += k.ry * 0.08;
      twigs.push([end, mid, Math.max(0.03, r1 * 0.8), 0.026, 4], [mid, tip, 0.026, 0.021, 3]);
      for (let f = 0; f < (size ? 2 : 1); f++) {
        const b = a + (f ? 0.9 : -0.9) + (r() - 0.5) * 0.5, up2 = Math.min(0.95, up + (r() - 0.3) * 0.5), flat2 = Math.sqrt(1 - up2 * up2), far = 0.8 + r() * 0.22;
        twigs.push([mid, V(k.c.x + Math.cos(b) * flat2 * k.rx * far, k.c.y + up2 * k.ry * far, k.c.z + Math.sin(b) * flat2 * k.rz * far), 0.023, 0.021, 3]);
      }
    }
  });
  let low = Infinity, high = -Infinity; const centre = V();
  for (const k of clumps) { low = Math.min(low, k.c.y - k.ry); high = Math.max(high, k.c.y + k.ry); centre.add(k.c); }
  centre.divideScalar(clumps.length); centre.y = low + (high - low) * 0.3;
  return { height: H, size, wood, twigs, clumps, rings, low, high, centre, fork, girth: rb };
}
// Draw the parts of a plan into a heap.
export function timber(heap, limbs, bark) { for (const [from, to, r0, r1, sides] of limbs) heap.limb(from, to, r0, r1, bark, sides); return heap; }
// Snow lying along the top of every limb that is not too steep, and a cap where the limbs part.
const lift = V(), lift2 = V(), along = V();
export function snowOn(heap, limbs, snow, { least = 0.03, steep = 0.8 } = {}) {
  for (const [from, to, r0, r1] of limbs) {
    along.subVectors(to, from); const len = along.length(); if (len < 1e-6 || Math.max(r0, r1) < least || Math.abs(along.y) / len > steep) continue;
    lift.copy(from); lift.y += r0 * 0.75; lift2.copy(to); lift2.y += r1 * 0.75;
    heap.limb(lift, lift2, Math.max(0.024, r0 * 0.8), Math.max(0.022, r1 * 0.8), snow, 4);
  }
  return heap;
}

// --- a conifer ----------------------------------------------------------------------------------
// growConifer(seed, height, size) -> a plan: { height, size, wood, tiers: [{ y, rise, reach, at, width, boughs }], top, stem(y) }
//   Each tier is a ring of boughs that leave the stem `rise` above y and droop out to `reach`.
export function growConifer(seed, height, size = 2) {
  const r = rand(seed), H = height, wood = [], tiers = [];
  const rb = H * 0.032 + 0.03, tilt = V((r() - 0.5) * 0.05 * H, 0, (r() - 0.5) * 0.05 * H), top = V(tilt.x, H, tilt.z);
  const stem = (y) => V(tilt.x * y / H, y, tilt.z * y / H);
  wood.push([V(0, -0.02, 0), stem(H * 0.5), rb, rb * 0.55, 6], [stem(H * 0.5), stem(H * 0.93), rb * 0.55, 0.03, 5]);
  if (size) { const n = 4, a0 = r() * TAU; for (let i = 0; i < n; i++) { const a = a0 + (i + (r() - 0.5) * 0.5) / n * TAU, reach = rb * (1.6 + r() * 0.4); wood.push([V(Math.cos(a) * rb * 0.3, rb * 1.3, Math.sin(a) * rb * 0.3), V(Math.cos(a) * reach, -0.02, Math.sin(a) * reach), rb * 0.45, rb * 0.2, 4]); } }
  // a dead stub or two under the green
  if (size === 2) for (let i = 0; i < 2; i++) { const a = r() * TAU, y = H * (0.09 + r() * 0.06), from = stem(y); wood.push([from, V(from.x + Math.cos(a) * 0.3, y + 0.06, from.z + Math.sin(a) * 0.3), 0.035, 0.022, 4]); }
  const n = [4, 6, 9][size];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), y = H * (0.18 + 0.72 * Math.pow(t, 0.92)), reach = H * ((size ? 0.225 : 0.27) * Math.pow(1 - t, 0.8) + 0.035) * (0.94 + r() * 0.12), rise = reach * (0.55 + 0.35 * t) + H * 0.015;
    tiers.push(tier(r, stem(y), reach, rise, size ? 0.42 : 0.3));
  }
  return { height: H, size, wood, tiers, top, girth: rb, stem };
}
// One ring of boughs round the point `at` on a stem: they leave it `rise` higher and droop out to `reach`,
// one for every `spacing` of the way round.
export function tier(r, at, reach, rise, spacing = 0.42) {
  const count = Math.max(5, Math.round(TAU * reach / spacing)), turn = r() * TAU, boughs = [];
  for (let j = 0; j < count; j++) boughs.push({ a: turn + (j + (r() - 0.5) * 0.5) / count * TAU, reach: reach * (0.84 + r() * 0.3), drop: (r() - 0.3) * 0.12 * reach, tone: r(), wide: 0.9 + r() * 0.35, bare: r() });
  return { y: at.y, rise, reach, at, boughs, width: TAU * reach / count };
}
// boughs(heap, plan, tones, options): every bough of a conifer, and the dark heart behind them.
//   A bough is a spray that leaves the stem high and droops out to three points, in three bands: the innermost lies
//   under the tier above, the middle is in that tier's shade, and the ends are out in the light.
//   tones   five colours, deepest first
//   tip     the colour of the ends (tones[4])
//   snow    a colour: snow lies on every bough but its ends (and a few have shed it)
const A = V(), T = V(), L1 = V(), R1 = V(), M1 = V(), L2 = V(), R2 = V(), M2 = V(), SL = V(), SR = V(), NL = V(), NR = V(), B = V(), side = V(), outward = V();
export function boughs(heap, plan, tones, { tip = tones[4], snow = null } = {}) {
  const { tiers, height: H } = plan, small = plan.size === 0, shed = plan.size === 2 ? 0.14 : 0.3;     // a small tree is paler (less of it is in its own shade) and holds less snow
  // the heart: a dark spire inside the boughs, so that no gap between them shows what is behind the tree
  for (let i = 0; i < tiers.length; i++) {
    const k = tiers[i], next = tiers[i + 1], from = V(k.at.x, k.y + k.rise * 0.12, k.at.z), to = next ? V(next.at.x, next.y + next.rise * 0.12, next.at.z) : V(plan.top.x, H * 0.985, plan.top.z);
    heap.limb(from, to, k.reach * 0.5, next ? next.reach * 0.5 : 0.015, !next ? snow ?? tip : i >= tiers.length - 3 ? tones[1] : tones[0], 7);
  }
  tiers.forEach((k, index) => { for (const g of k.boughs) {
    const high = small || index >= tiers.length - 2;                                                       // the top of the tree is out in the light
    outward.set(Math.cos(g.a), 0, Math.sin(g.a)); side.set(-outward.z, 0, outward.x);
    A.set(k.at.x, k.y + k.rise, k.at.z); T.copy(k.at).addScaledVector(outward, g.reach); T.y = k.y - g.drop;
    const w = k.width * 0.8 * g.wide, sag = 0.04 + g.reach * 0.06;
    M1.lerpVectors(A, T, 0.4); M1.y += g.reach * 0.03; M2.lerpVectors(A, T, 0.7); M2.y += g.reach * 0.03;        // the ridge bows up a little before it droops
    L1.lerpVectors(A, T, 0.44).addScaledVector(side, w * 0.9); L1.y -= sag * 0.7; R1.lerpVectors(A, T, 0.44).addScaledVector(side, -w * 0.9); R1.y -= sag * 0.7;
    L2.lerpVectors(A, T, 0.66).addScaledVector(side, w * 0.84); L2.y -= sag; R2.lerpVectors(A, T, 0.66).addScaledVector(side, -w * 0.84); R2.y -= sag;
    // the end: a point on each side, shorter than the one in the middle, and a notch between
    SL.lerpVectors(A, T, 0.86).addScaledVector(side, w * 0.66); SL.y -= sag * 1.5; SR.lerpVectors(A, T, 0.86).addScaledVector(side, -w * 0.66); SR.y -= sag * 1.5;
    NL.lerpVectors(A, T, 0.76).addScaledVector(side, w * 0.3); NL.y -= sag * 0.4; NR.lerpVectors(A, T, 0.76).addScaledVector(side, -w * 0.3); NR.y -= sag * 0.4;
    B.lerpVectors(A, T, 0.5); B.y -= 0.1 + g.reach * 0.15;
    const white = snow && g.bare > shed, dim = g.tone < 0.4;
    const inner = white ? snow : tones[high ? 2 : 1], middle = white ? snow : tones[high ? (dim ? 2 : 3) : dim ? 1 : 2], end = snow ? tones[dim ? 2 : 3] : dim ? tones[3] : tip;
    heap.tri(A, L1, M1, inner, B).tri(A, M1, R1, inner, B);
    heap.tri(L1, L2, M2, middle, B).tri(L1, M2, M1, middle, B).tri(M1, M2, R2, middle, B).tri(M1, R2, R1, middle, B);
    heap.tri(L2, SL, NL, end, B).tri(L2, NL, M2, end, B).tri(NL, T, M2, end, B).tri(M2, T, NR, end, B).tri(M2, NR, R2, end, B).tri(NR, SR, R2, end, B);
    heap.tri(A, B, L1, tones[0], M1).tri(L1, B, L2, tones[0], M1).tri(L2, B, SL, tones[0], M1).tri(SL, B, T, tones[1], M1).tri(T, B, SR, tones[1], M1).tri(SR, B, R2, tones[0], M1).tri(R2, B, R1, tones[0], M1).tri(R1, B, A, tones[0], M1);
  } });
  return heap;
}
// What throws a conifer's shadow: a plain spire inside its boughs, for the lights only. (Were the boughs to throw
// their own, each tier would lie in the shade of the one above, all the way round.)
export function spire(heap, plan, share = 0.62) {
  const { tiers } = plan;
  for (let i = 0; i < tiers.length; i++) {
    const k = tiers[i], next = tiers[i + 1];
    heap.limb(V(k.at.x, k.y, k.at.z), next ? V(next.at.x, next.y, next.at.z) : V(plan.top.x, plan.height * 0.97, plan.top.z), k.reach * share, next ? next.reach * share : 0.02, '#000000', 7);
  }
  return heap;
}

// Five tones from three (a palette that names its leaves dark, middle, light): deepest first.
export function ramp([dark, middle, light]) {
  const a = new THREE.Color(dark), b = new THREE.Color(middle), c = new THREE.Color(light), hex = (k) => `#${k.getHexString()}`;
  return [hex(a.clone().multiplyScalar(0.62)), dark, middle, hex(b.clone().lerp(c, 0.55)), light];
}
