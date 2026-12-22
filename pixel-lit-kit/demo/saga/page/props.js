import * as THREE from 'three';
import { PALETTE as BASE, makeTent, makeBush, makeSheep, SHEEP_CLIPS, makeShrine, shrineParts, SHRINE, roughStone, stoneRing, hewn, ROCK } from '../../life/props.js?b=71';
import { makeFire, makeStone } from '../../models.js?b=71';
import { createHeap, leaves, crownShade, timber, snowOn, boughs, spire, growBroadleaf, growConifer } from '../../foliage.js?b=71';

// Props, buildings, plants and animals for Emberwick Saga. Same rules as every
// model in the kit: plain geometry, flat colours, a `kind` per mesh.
// One world unit is one map tile. Doors face +Z.
export { makeTent, makeBush, makeSheep, SHEEP_CLIPS, makeShrine, shrineParts, SHRINE, roughStone, stoneRing, hewn, ROCK, makeFire, makeStone };   // makeFire(PALETTE), makeStone(PALETTE, seed)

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
// (build 57: the dark timber look, once ?art=dark, is the only look: the smithy's language carried to every building,
// weathered timber a step darker, smoke-dulled clay and straw in place of cream and gold, every roof's lips and eaves deeper)
export const SMITHY_ROOF = '#4a3628';              // the smithy's shingles, the look the rest follows (kept whatever timberDark is)
Object.assign(PALETTE, {
  timber: '#56402f', timberDark: '#3b2c22', timberLight: '#6c5641', wattle: '#7a6549', daub: '#968266', thatch: '#7c6845', thatchDark: '#52422a',
  clay: '#7c4c38', door: '#1d1713',
});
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

// --- roofs and windows (build 25) ---------------------------------------------------
// A roof is one painted mesh (foliage.js createHeap) however many pieces it has, so a whole roof is one draw in a bake
// and one in each shadow, as build 24's single prism was. Each piece writes flat-coloured faces into the heap:
//   courses(heap, e0, e1, t0, t1, o)   a slope from its eave edge (e0-e1) to its top edge (t0-t1: the ridge, or one
//                                      point for a hip's end or a cone's face): the body of the thatch, and a darker
//                                      lip under each course; or shingles in rows, their joints staggered
//   eave(heap, a, b, o)                the cut ends of the thatch along the eave, a band of the darkest colour
//   ridge(...), hip(...)               a cap along the ridge or down a hip, its binding rod (the ligger) pale at its foot
//   gableInfill(heap, x, pts, o)       a gable end filled in under the roof (daub or boards), not an open triangle
//   snowCover(heap, e0, e1, t0, t1, o) snow lying on a slope, its lower edge ragged
// gableRoof, hipRoof and coneRoof put them together for the valley's three shapes of roof: stages.js uses them for the
// buildings as they go up, and makeHut below for the old hut model. Points are on the roof's top surface (the thatch,
// t thick, lies under it). pane() is a window: dark, or lit warm from within (a rushlight), for the picture a house
// shows while somebody is awake inside after dark.
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP3 = V3(0, 1, 0);
const hues = new Map();
export const mixHue = (a, b, t) => { const k = `${a}|${b}|${t}`; let h = hues.get(k); if (!h) hues.set(k, (h = `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`)); return h; };
export const LIGGER = '#d9c07a', RUSH = [P.ember, P.flame];          // the pale rod along a ridge; a rushlight's glow, its edge and its heart
const lerp3 = (a, b, s) => V3().lerpVectors(a, b, s);
const quad = (heap, a, b, c, d, color, inside) => heap.tri(a, b, c, color, inside).tri(a, c, d, color, inside);
// A solid four-cornered plate: a, b, c, d round its foot (in one plane), raised t along n.
// (m: the way b and c stand out, where it is not n's: two plates of a cone's facets standing out along the line between
// their facets, so that they meet with no crack between them. faces: which of its six faces are drawn, those that can
// be seen, the rest left out as so many triangles for nothing: FOOT, TOP, and the edges AB, BC, CD, DA.)
const FOOT = 1, TOP = 2, AB = 4, BC = 8, CD = 16, DA = 32, ENDS = BC | DA;
function plate(heap, a, b, c, d, n, t, color, m = n, faces = 63) {
  const A = a.clone().addScaledVector(n, t), B = b.clone().addScaledVector(m, t), C = c.clone().addScaledVector(m, t), D = d.clone().addScaledVector(n, t);
  const inside = V3().add(a).add(b).add(c).add(d).multiplyScalar(0.25).addScaledVector(n, t / 4).addScaledVector(m, t / 4);
  if (faces & FOOT) quad(heap, a, b, c, d, color, inside); if (faces & TOP) quad(heap, A, B, C, D, color, inside);
  if (faces & AB) quad(heap, a, b, B, A, color, inside); if (faces & BC) quad(heap, b, c, C, B, color, inside); if (faces & CD) quad(heap, c, d, D, C, color, inside); if (faces & DA) quad(heap, d, a, A, D, color, inside);
  return heap;
}
// A box w x h x d about x, y, z (faces: as plate's, its foot the bottom, AB the back, BC the +x side, CD the front).
export const block = (heap, x, y, z, w, h, d, color, faces = 63) => plate(heap, V3(x - w / 2, y - h / 2, z - d / 2), V3(x + w / 2, y - h / 2, z - d / 2), V3(x + w / 2, y - h / 2, z + d / 2), V3(x - w / 2, y - h / 2, z + d / 2), UP3, h, color, UP3, faces);
const SEEN = TOP | BC | CD | DA;                 // a box in a wall, whichever way the wall faces: not its back or bottom
// The way out of a slope (its normal, upward).
const outOf = (e0, e1, t0) => { const n = V3().subVectors(e1, e0).cross(V3().subVectors(t0, e0)).normalize(); return n.y < 0 ? n.negate() : n; };
//   side: [na, nb], the ways out at the e0-t0 and e1-t1 edges where those are shared with other facets at an angle (a cone's)
//   ends: whether its ends show (a gable's verges), or are under a cap or meet the next facet (a hip's, a cone's)
//   plain: the slab alone, for the lights (stages.js thatched)
// (build 57) straw: the tones of thatch that reads as thatch (strawTones), on a slope that is seen: each course's straw
//   striated down the slope, light and dark, every so often a course weathered darker, and on old thatch moss
//   (straw.moss) in the lower courses and under the ridge; seed: which strokes, bands and patches (a slope of its own)
export function courses(heap, e0, e1, t0, t1, { n, t = 0.12, color, lip, from = 0, to = n, lipW = 0.055, shingle = 0, band = null, side = null, ends = !side, plain = false, straw = null, seed = 1 } = {}) {
  const N = outOf(e0, e1, t0), [nA, nB] = side || [N, N], len = e0.distanceTo(t0), P = (s) => lerp3(e0, t0, s), Q = (s) => lerp3(e1, t1, s), s0 = from / n, s1 = to / n, ds = lipW / len;
  const below = V3().addVectors(e0, t1).multiplyScalar(0.5).addScaledVector(N, -1), lift = (p, k) => p.addScaledVector(N, k);
  plate(heap, P(s0).addScaledVector(nA, -t), Q(s0).addScaledVector(nB, -t), Q(s1).addScaledVector(nB, -t), P(s1).addScaledVector(nA, -t), nA, t, color, nB, TOP | AB | (ends ? ENDS : 0));      // (its underside, and the top edge under the ridge, are never seen)
  if (plain) return heap;
  for (let i = from; i < to; i++) {
    const s = i / n;
    // the butts of the course above, a band of the darker straw over this one: laid flat on it, a hair proud, with no edge
    // standing out (an edge thinner than a texel turns up in a pixel here and there, facing the wrong way, as a dark speck)
    if (i > 0) quad(heap, P(s).addScaledVector(nA, 0.006), Q(s).addScaledVector(nB, 0.006), Q(s + ds).addScaledVector(nB, 0.006), P(s + ds).addScaledVector(nA, 0.006), lip, below);
    if (band) quad(heap, lift(P(s + ds), 0.006), lift(Q(s + ds), 0.006), lift(Q(s + 2.2 * ds), 0.006), lift(P(s + 2.2 * ds), 0.006), band, below);
    if (shingle) {
      // shingles: a joint every `shingle` along the row, each row staggered by half of one
      const wide = P(s).distanceTo(Q(s)), k = Math.max(1, Math.round(wide / shingle)), jw = 0.045 / wide, s2 = Math.min(s1, s + 1 / n);
      for (let j = 0; j < k; j++) {
        const u = (j + (i % 2 ? 0.25 : 0.75)) / k; if (u - jw / 2 <= 0 || u + jw / 2 >= 1) continue;
        quad(heap, lift(lerp3(P(s + ds), Q(s + ds), u - jw / 2), 0.006), lift(lerp3(P(s + ds), Q(s + ds), u + jw / 2), 0.006), lift(lerp3(P(s2), Q(s2), u + jw / 2), 0.006), lift(lerp3(P(s2), Q(s2), u - jw / 2), 0.006), lip, below);
      }
    }
    if (straw && !shingle) strawCourse(heap, P, Q, lift, below, i, n, s + (i > 0 ? ds : 0), Math.min(s1, (i + 1) / n), straw, seed);
  }
  return heap;
}
// A hash in [0, 1) of three small whole numbers: which strokes, bands and patches a course has, the same at every bake.
const h3 = (a, b, c) => { let x = Math.imul(a + 0x9e37, 0x85ebca6b) ^ Math.imul(b + 0x7f4a, 0xc2b2ae35) ^ Math.imul(c + 0x1656, 0x27d4eb2f); x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); x ^= x >>> 12; return (x >>> 0) / 4294967296; };
// One course of thatch made to read as straw: across it (u) strokes running down the slope from under the next course's
// butts toward its own, a darker one and a paler one by turns, a hand's breadth apart; one course in three or so weathered
// darker over part of its width; on old thatch, patches of moss low down and near the top.
function strawCourse(heap, P, Q, lift, below, i, n, a, b, straw, seed) {
  if (b - a < 1e-3) return;
  const wide = P(a).distanceTo(Q(a)), k = Math.max(3, Math.round(wide / 0.1)), at = (s, u, h) => lift(lerp3(P(s), Q(s), u), h);
  const patch = (s0, s1, u0, u1, c, h) => quad(heap, at(s0, u0, h), at(s0, u1, h), at(s1, u1, h), at(s1, u0, h), c, below);
  if (h3(i, seed, 7) < 0.38) { const u0 = 0.04 + 0.5 * h3(i, seed, 8), u1 = Math.min(0.97, u0 + 0.25 + 0.45 * h3(i, seed, 9)); patch(a + (b - a) * 0.3, b, u0, u1, straw.weather, 0.007); }
  if (straw.moss && (i <= 1 || i === n - 1)) for (let m = 0; m < 2; m++) { if (h3(i, seed, 20 + m) < 0.35) continue; const u0 = 0.05 + 0.75 * h3(i, seed, 30 + m), w = 0.06 + 0.12 * h3(i, seed, 40 + m); patch(a, a + (b - a) * (0.35 + 0.5 * h3(i, seed, 50 + m)), u0, Math.min(0.97, u0 + w), m ? straw.mossDark : straw.moss, 0.008); }
  for (let j = 0; j < k; j++) {
    const u = (j + 0.25 + 0.5 * h3(i, j, seed)) / k, w = 0.022 / Math.max(0.05, wide); if (u - w <= 0.01 || u + w >= 0.99) continue;
    const len = 0.45 + 0.5 * h3(j, i, seed + 3);
    patch(a, a + (b - a) * len, u - w / 2, u + w / 2, (i + j) % 2 ? straw.hi : straw.streak, 0.009);
  }
}
// The tones of a thatch of colour c (roofTones): its strokes dark and pale, its weathered bands, moss when it is old.
export const strawTones = (c, moss = false) => ({ streak: mixHue(c, '#1e160e', 0.38), hi: mixHue(c, '#c4ab78', moss ? 0.12 : 0.24), weather: mixHue(c, '#2e2a22', 0.32), moss: moss ? mixHue(c, '#4f6a34', 0.55) : null, mossDark: moss ? mixHue(c, '#33452a', 0.6) : null, tuft: mixHue(c, '#1c140e', 0.42) });
// The eave of a thatch: the straw's cut ends, not one straight band but bundle by bundle, each hanging its own way below
// the eave a-b (out: the way its face looks; outB, at b, where that turns), the ends darker and paler by turns.
const HANG = [1, 0.62, 1.3, 0.85, 1.15, 0.7, 1.4, 0.9, 0.55, 1.2];
export function dripEdge(heap, a, b, { out, outB = out, drop = 0.08, depth = 0.08, color, tuft, seed = 1, ends = true }) {
  const len = a.distanceTo(b), k = Math.max(2, Math.round(len / 0.1)), o = V3();
  for (let j = 0; j < k; j++) {
    const u0 = j / k, u1 = (j + 1) / k, d = drop * HANG[(j + seed * 3) % HANG.length], A = lerp3(a, b, u0), B = lerp3(a, b, u1), oa = o.copy(out).lerp(outB, u0).clone(), ob = o.copy(out).lerp(outB, u1).clone();
    A.addScaledVector(oa, 0.014 + 0.012 * (j % 2)); B.addScaledVector(ob, 0.014 + 0.012 * (j % 2));
    plate(heap, A, B, B.clone().setY(B.y - d), A.clone().setY(A.y - d), oa.clone().negate(), depth, (j + seed) % 3 ? color : tuft, ob.clone().negate(), FOOT | (ends || (j > 0 && j < k - 1) ? ENDS : 0));
  }
  return heap;
}
// A bound roll of straw along a ridge from a to b (its top at the line a-b, lifted r): the roll, and a binding every so often.
export function ridgeRoll(heap, a, b, { r = 0.07, color, bind }) {
  const A = a.clone().setY(a.y + r * 0.7), B = b.clone().setY(b.y + r * 0.7), len = A.distanceTo(B), k = Math.max(1, Math.round(len / 0.32));
  const M = lerp3(A, B, 0.5); heap.limb(M, A, r, r, color, 6); heap.limb(M, B, r, r, color, 6);      // (from the middle out, so both ends are closed)
  for (let j = 0; j < k; j++) { const m = (j + 0.5) / k; heap.limb(lerp3(A, B, m - 0.025 / len), lerp3(A, B, m + 0.025 / len), r + 0.012, r + 0.012, bind, 6); }
  return heap;
}
// The eave: a band hanging `drop` below the eave edge a-b, its face `out` (level, away from the wall).
export function eave(heap, a, b, { out, outB = out, drop = 0.07, depth = 0.08, color, ends = true }) {
  const A = a.clone().addScaledVector(out, 0.012), B = b.clone().addScaledVector(outB, 0.012);
  return plate(heap, A, B, B.clone().setY(B.y - drop), A.clone().setY(A.y - drop), out.clone().negate(), depth, color, outB.clone().negate(), FOOT | (ends ? ENDS : 0));      // (the face, and its ends; above it the thatch, below it out of sight)
}
// A cap along the line a-b where two slopes meet: a plate laid w onto each (s1, s2: along each slope, away from the
// line), the notch between them closed over, and the ligger along each foot.
function cap(heap, a, b, s1, n1, s2, n2, { w = 0.13, t = 0.05, color, ligger = null }) {
  for (const [s, n] of [[s1, n1], [s2, n2]]) {
    const a1 = a.clone().addScaledVector(s, w), b1 = b.clone().addScaledVector(s, w);
    plate(heap, a, b, b1, a1, n, t, color, n, TOP | CD | ENDS);
    if (ligger) plate(heap, a.clone().addScaledVector(s, w - 0.035), b.clone().addScaledVector(s, w - 0.035), b1, a1, n, t + 0.012, ligger, n, TOP | CD | ENDS);
  }
  const A1 = a.clone().addScaledVector(n1, t), B1 = b.clone().addScaledVector(n1, t), A2 = a.clone().addScaledVector(n2, t), B2 = b.clone().addScaledVector(n2, t);
  return plate(heap, A1, B1, B2, A2, UP3, 0.03, color, UP3, TOP | ENDS);
}
// In a slope, square to one of its edges and pointing into the slope (toward a point on it).
const across = (line, n, toward) => { const s = V3().crossVectors(n, line).normalize(); return s.dot(toward) < 0 ? s.negate() : s; };
// A cap on the line a-b between slope A (normal nA, a point on it: onA) and slope B.
export const ridge = (heap, a, b, nA, nB, onA, onB, o) => { const line = V3().subVectors(b, a).normalize(); return cap(heap, a, b, across(line, nA, V3().subVectors(onA, a)), nA, across(line, nB, V3().subVectors(onB, a)), nB, o); };
export const hip = ridge;
// A gable end filled in: the polygon pts ([z, y], in order round it) in the plane x, `thick` deep toward the middle (inward: -1 or 1).
export function gableInfill(heap, x, pts, { inward, thick = 0.04, color }) {
  const F = pts.map(([z, y]) => V3(x, y, z)), B = pts.map(([z, y]) => V3(x + inward * thick, y, z)), inside = F.reduce((s, p) => s.add(p), V3()).multiplyScalar(1 / F.length); inside.x += inward * thick / 2;
  for (let i = 1; i + 1 < F.length; i++) { heap.tri(F[0], F[i], F[i + 1], color, inside); heap.tri(B[0], B[i], B[i + 1], color, inside); }
  for (let i = 0; i < F.length; i++) { const j = (i + 1) % F.length; quad(heap, F[i], F[j], B[j], B[i], color, inside); }
  return heap;
}
// Snow on a slope: from `from` of the way up to the top, lying `t` deep on the thatch, its lower edge ragged.
const HEM = [0.55, 1, 0.35, 0.8, 0.2, 0.95, 0.6];
export function snowCover(heap, e0, e1, t0, t1, { from = 0.12, to = 1, t = 0.05, lift = 0.02, hem = 0.08, color = P.snow, side = null } = {}) {
  const N = outOf(e0, e1, t0), [nA, nB] = side || [N, N], len = e0.distanceTo(t0), P = (s) => lerp3(e0, t0, s).addScaledVector(nA, lift), Q = (s) => lerp3(e1, t1, s).addScaledVector(nB, lift);
  plate(heap, P(from), Q(from), Q(to), P(to), nA, t, color, nB, TOP | AB | (side ? 0 : ENDS));
  const k = Math.max(1, Math.round(e0.distanceTo(e1) / 0.11));
  for (let j = 0; j < k; j++) {
    const u0 = (j + 0.1) / k, u1 = (j + 0.85) / k, s = Math.max(0, from - hem * HEM[j % HEM.length] / len);
    plate(heap, lerp3(P(s), Q(s), u0), lerp3(P(s), Q(s), u1), lerp3(P(from), Q(from), u1), lerp3(P(from), Q(from), u0), N, t * 0.8, color, N, TOP | AB | ENDS);
  }
  return heap;
}
// The roofs whole, in the colours roofTones gives ({ color, lip, eave, cap, ligger, band }), written into `heap`:
//   gableRoof: the ridge along X at height yr over z = cz, the eaves at z = cz +- ze at height ye, ending at x = +-xv (the
//     verges); infill { x, z, y, color, post } fills each gable end x = +-x from the wall head y up to the thatch
//     between z = cz +- z (with a king post, if `post` gives its colour), and the long walls too wherever the thatch
//     rises above their heads
//   hipRoof: the eaves round x = +-x0 and z from zb to zf at ye, the ridge from x = -rx to rx at yr over z = cz
//   coneRoof: a cone of `sides` faces from radius r0 at ye to its point at yr, turned `turn`; a cap from capY up
// { half: true } lays the far slope and the lower courses of the near one, a roof half thatched; { snow: true } lays
// snow on it; { shingle: width } lays shingles in rows, their joints `width` apart; { plain: true } lays its shell alone,
// a slab to a slope, the eaves and the gable ends, for the lights to see in its place (stages.js thatched).
export const roofTones = (color, shingle = false, moss = false) => shingle
  ? { color, lip: mixHue(color, '#1c140e', 0.45), eave: mixHue(color, '#1c140e', 0.6), cap: P.timber, ligger: null, band: mixHue(color, '#c9a877', 0.18) }
  : { color, lip: mixHue(color, '#241a10', 0.55), eave: mixHue(color, '#1c140e', 0.7), cap: mixHue(color, '#2a2016', 0.45), ligger: '#8f7a50', band: null, straw: strawTones(color, moss) };
export function gableRoof(heap, { cz = 0, xv, ze, ye, yr, t = 0.12, pitch = 0.26, tones, infill = null, half = false, snow = false, shingle = 0, plain = false }) {
  const { color, lip, eave: eaveColor, cap: capColor, ligger, band, straw = null } = tones, F = cz + ze, B = cz - ze, thatch = !shingle && straw && !plain;
  const front = [V3(-xv, ye, F), V3(xv, ye, F), V3(-xv, yr, cz), V3(xv, yr, cz)], back = [V3(xv, ye, B), V3(-xv, ye, B), V3(xv, yr, cz), V3(-xv, yr, cz)];
  const len = front[0].distanceTo(front[2]), n = Math.max(2, Math.round(len / pitch)), o = { n, t, color, lip, shingle, band, plain }, oF = thatch ? { ...o, straw, seed: 3 } : o;
  courses(heap, ...back, o); courses(heap, ...front, half ? { ...oF, to: Math.ceil(n / 2) } : oF);
  // (build 57) thatch: the eave course first, its ends ragged, the drip of it standing out over the wall
  const frontEave = () => (thatch ? dripEdge(heap, front[0], front[1], { out: V3(0, 0, 1), drop: 0.09, color: eaveColor, tuft: straw.tuft, seed: 2 }) : eave(heap, front[0], front[1], { out: V3(0, 0, 1), drop: shingle ? 0.05 : 0.07, color: eaveColor }));
  if (half) { if (thatch) frontEave(); return heap; }
  const nF = outOf(front[0], front[1], front[2]), nB = outOf(back[0], back[1], back[2]), capT = shingle ? 0.035 : 0.05;
  frontEave(); eave(heap, back[1], back[0], { out: V3(0, 0, -1), drop: shingle ? 0.05 : 0.07, color: eaveColor });
  if (!plain) {
    ridge(heap, front[2], front[3], nF, nB, front[0], back[0], { color: capColor, ligger, w: shingle ? 0.09 : 0.13, t: capT });
    if (thatch) ridgeRoll(heap, V3(-xv - 0.02, yr + capT, cz), V3(xv + 0.02, yr + capT, cz), { r: 0.07, color: capColor, bind: straw.tuft });
    // the verges: the cut edge of the thatch down each gable end, darker
    for (const s of [-1, 1]) for (const [e, r, nn] of [[front[s < 0 ? 0 : 1], front[2], nF], [back[s < 0 ? 1 : 0], back[2], nB]]) {
      const x = s * (xv + 0.004), a = V3(x, e.y, e.z), b = V3(x, r.y, r.z);
      quad(heap, a.clone().addScaledVector(nn, -t), a, b, b.clone().addScaledVector(nn, -t), eaveColor, V3(0, (e.y + r.y) / 2, cz));
    }
  }
  const under = (z) => yr + (ye - yr) * Math.abs(z - cz) / ze - t * len / ze;      // the underside of the thatch over z
  if (infill) {
    const { x, z, y, color: c, post = null } = infill, rise = (zz) => Math.max(y, under(zz));
    for (const s of [-1, 1]) {
      gableInfill(heap, s * x, [[cz - z, y], [cz + z, y], [cz + z, rise(cz + z)], [cz, under(cz)], [cz - z, rise(cz - z)]], { inward: -s, color: c });
      if (post && !plain) block(heap, s * (x + 0.012), (y + under(cz)) / 2, cz, 0.03, under(cz) - y, 0.07, post);       // the king post
    }
    for (const s of [-1, 1]) if (under(cz + s * z) > y + 0.01) { const zz = cz + s * (z - 0.035); block(heap, 0, (y + under(cz + s * z)) / 2 + 0.01, zz, 2 * x - 0.01, under(cz + s * z) - y + 0.04, 0.07, c); }
  }
  if (snow && !plain) { for (const sl of [front, back]) snowCover(heap, ...sl, { from: 0.14, lift: 0.02 + (shingle ? 0 : 0.018) }); block(heap, 0, yr + capT + (thatch ? 0.16 : 0.06), cz, 2 * xv - 0.06, 0.05, thatch ? 0.13 : 0.16, P.snow); }
  return heap;
}
export function hipRoof(heap, { cz = 0, x0, zb, zf, ye, rx, yr, t = 0.12, pitch = 0.26, tones, snow = false, half = false, plain = false, shingle = 0 }) {
  const { color, lip, eave: eaveColor, cap: capColor, ligger, band, straw = null } = tones, thatch = !shingle && straw && !plain;
  const A = V3(-x0, ye, zf), B = V3(x0, ye, zf), C = V3(x0, ye, zb), D = V3(-x0, ye, zb), R0 = V3(-rx, yr, cz), R1 = V3(rx, yr, cz);
  const planes = [[A, B, R0, R1], [B, C, R1, R1], [C, D, R1, R0], [D, A, R0, R0]], n = Math.max(2, Math.round(A.distanceTo(R0) / pitch));
  // (build 57: the front and the two ends, the slopes that are seen, in straw that reads as straw; or shingles, in rows)
  planes.forEach((pl, i) => courses(heap, ...pl, { n, t, color, lip, ends: false, plain, shingle, band, to: half && i !== 2 ? Math.ceil(n / 2) : n, ...(thatch && i !== 2 ? { straw, seed: 5 + i } : {}) }));
  const EAVES = [[A, B, 0, 1], [B, C, 1, 0], [C, D, 0, -1], [D, A, -1, 0]], seenEave = ([a, b, ox, oz], k) => dripEdge(heap, a, b, { out: V3(ox, 0, oz), drop: 0.08, color: eaveColor, tuft: straw.tuft, seed: k, ends: false });
  if (half) { if (thatch) EAVES.forEach((e, k) => k !== 2 && seenEave(e, k)); return heap; }
  const ns = planes.map((pl) => outOf(pl[0], pl[1], pl[2])), on = (pl) => V3().add(pl[0]).add(pl[1]).add(pl[2]).add(pl[3]).multiplyScalar(0.25);
  EAVES.forEach((e, k) => { if (thatch && k !== 2) seenEave(e, k); else eave(heap, e[0], e[1], { out: V3(e[2], 0, e[3]), drop: shingle ? 0.05 : 0.06, color: eaveColor }); });
  if (plain) return heap;
  // the four hips, and the ridge over them (on thatch, a bound roll along it)
  const cw = shingle ? 0.07 : 0.085, ct = shingle ? 0.03 : 0.04, cap2 = shingle ? P.timber : capColor, lg = shingle ? null : ligger;
  for (const [a, b, i, j] of [[A, R0, 3, 0], [B, R1, 0, 1], [C, R1, 1, 2], [D, R0, 2, 3]]) hip(heap, a, b, ns[i], ns[j], on(planes[i]), on(planes[j]), { color: cap2, ligger: lg, w: cw, t: ct });
  ridge(heap, R0, R1, ns[0], ns[2], on(planes[0]), on(planes[2]), { color: cap2, ligger: lg, w: shingle ? 0.09 : 0.12, t: shingle ? 0.035 : 0.05 });
  if (thatch) ridgeRoll(heap, V3(-rx - 0.06, yr + 0.05, cz), V3(rx + 0.06, yr + 0.05, cz), { r: 0.065, color: capColor, bind: straw.tuft });
  if (snow) { for (const pl of planes) snowCover(heap, ...pl, { from: 0.16, lift: 0.04 }); block(heap, 0, yr + (thatch ? 0.2 : 0.12), cz, 2 * rx + 0.12, 0.05, thatch ? 0.12 : 0.15, P.snow); }
  return heap;
}
export function coneRoof(heap, { r0, ye, yr, sides = 10, turn = 0, t = 0.12, pitch = 0.26, tones, capY = null, snow = false, half = false, plain = false, shingle = 0 }) {
  const { color, lip, eave: eaveColor, cap: capColor, ligger, band, straw = null } = tones, apex = V3(0, yr, 0), ring = (i, r = r0, y = ye) => { const a = turn + i / sides * TAU; return V3(Math.sin(a) * r, y, Math.cos(a) * r); };
  const thatch = !shingle && straw && !plain;
  const n = Math.max(2, Math.round(Math.hypot(r0, yr - ye) / pitch)), top = capY == null ? n : Math.min(n, Math.ceil(n * (capY - ye) / (yr - ye)));
  // the ways out of each facet, and along the line between two of them (as far out as stands t off each facet)
  const face = (i, r = r0, y = ye, at = apex) => outOf(ring(i, r, y), ring(i + 1, r, y), at), miter = (a, b) => { const m = V3().addVectors(a, b).normalize(); return m.divideScalar(m.dot(b)); };
  const level = (i) => V3(Math.sin(turn + (i + 0.5) / sides * TAU), 0, Math.cos(turn + (i + 0.5) / sides * TAU)), edge = (f, i) => [miter(f(i - 1), f(i)), miter(f(i + 1), f(i))];
  for (let i = 0; i < sides; i++) {
    const e0 = ring(i), e1 = ring(i + 1), side = edge(face, i);
    const seen = e0.z + e1.z > -0.5;                                                     // (build 57: the facets in sight, their straw striated)
    courses(heap, e0, e1, apex, apex, { n, t, color, lip, side, plain, shingle, band, to: half && e0.z + e1.z > 0 ? Math.ceil(top / 2) : plain && !half ? n : shingle && !plain ? n : top, ...(thatch && seen ? { straw, seed: 11 + i } : {}) });          // half thatched: the far side whole, the near side's lower courses
    const [oA, oB] = edge(level, i);
    if (half) { if (thatch && seen) dripEdge(heap, e0, e1, { out: oA, outB: oB, drop: 0.08, color: eaveColor, tuft: straw.tuft, seed: i, ends: false }); continue; }
    if (thatch && seen) dripEdge(heap, e0, e1, { out: oA, outB: oB, drop: 0.08, color: eaveColor, tuft: straw.tuft, seed: i, ends: false });
    else eave(heap, e0, e1, { out: oA, outB: oB, drop: shingle ? 0.05 : 0.06, color: eaveColor, ends: false });
    if (snow && !plain) snowCover(heap, e0, e1, apex, apex, { from: 0.16, lift: 0.035, side });
  }
  if (shingle && !half && !plain) {
    // (build 57) shingles to the point, and a turned timber finial over it
    heap.limb(V3(0, yr - 0.08, 0), V3(0, yr + 0.22, 0), 0.07, 0.035, P.timber, 6); heap.limb(V3(0, yr + 0.02, 0), V3(0, yr + 0.07, 0), 0.085, 0.085, P.timberDark, 6);
    if (snow) block(heap, 0, yr + 0.06, 0, 0.18, 0.05, 0.18, P.snow);
  } else if (capY != null && !half && !plain) {
    // the cap: a cone of the darker straw from capY to the point, bound at its foot
    const rc = r0 * (1 - (capY - ye) / (yr - ye)) + 0.06, peak = V3(0, yr + 0.05, 0), capFace = (i) => face(i, rc, capY, peak);
    for (let i = 0; i < sides; i++) {
      const a = ring(i, rc, capY), b = ring(i + 1, rc, capY), [sA, sB] = edge(capFace, i);
      courses(heap, a, b, peak, peak, { n: 1, t: 0.025, color: snow ? P.snow : capColor, lip: capColor, side: [sA, sB] });
      if (ligger) quad(heap, ring(i, rc, capY).addScaledVector(sA, 0.006), ring(i + 1, rc, capY).addScaledVector(sB, 0.006), lerp3(ring(i + 1, rc, capY), peak, 0.14).addScaledVector(sB, 0.006), lerp3(ring(i, rc, capY), peak, 0.14).addScaledVector(sA, 0.006), ligger, V3(0, capY - 1, 0));
    }
    // (build 57) the topknot: the last of the straw gathered at the point, bound, and its ends standing up out of the binding
    if (thatch) { heap.limb(V3(0, yr - 0.02, 0), V3(0, yr + 0.2, 0), 0.1, 0.06, snow ? P.snow : capColor, 6); heap.limb(V3(0, yr + 0.06, 0), V3(0, yr + 0.11, 0), 0.095, 0.09, straw.tuft, 6); heap.limb(V3(0, yr + 0.19, 0), V3(0, yr + 0.3, 0), 0.05, 0.085, snow ? P.snow : straw.hi, 6); }
  }
  return heap;
}
// A window w x h (its middle at the origin, facing +Z): timber sill, head and jambs, a mullion, and the opening dark,
// or glowing (lit: a rushlight within, the glow's edge deeper than its heart).
// (Two meshes, the timbers and the glow, not one to each piece: a sheet is drawn a mesh at a time, frame by frame.)
export function pane(w, h, lit = false) {
  const g = new THREE.Group(), edge = 0.045, wood = createHeap();
  if (lit) { const glow = createHeap(); block(glow, 0, 0, 0, w, h, 0.02, RUSH[0], CD); block(glow, 0, 0, 0.006, w - 2 * edge, h - 2 * edge, 0.02, RUSH[1], CD); g.add(glow.mesh('glow')); }
  else block(wood, 0, 0, 0, w, h, 0.02, P.door, CD);
  block(wood, 0, -h / 2 - 0.02, 0.02, w + 0.1, 0.05, 0.07, P.timber, SEEN); block(wood, 0, h / 2 + 0.02, 0.015, w + 0.08, 0.045, 0.06, P.timber, SEEN);
  block(wood, 0, 0, 0.018, 0.035, h, 0.04, P.timberDark, BC | CD | DA);
  for (const s of [-1, 1]) block(wood, s * (w / 2 + 0.012), 0, 0.012, 0.035, h + 0.04, 0.05, P.timber, SEEN);
  g.add(wood.seen());          // (for the eye only: it lies on the wall, and throws no shadow the wall does not)
  return g;
}

// --- homes and workshops ----------------------------------------------------------
// A 2x2 hut. 0: gabled timber-and-daub; 1: round wattle hut with a cone roof; 2: long low house with a hipped roof and a lean-to.
// (The old model, kept beside stages.js's huts as they go up: since build 25 it has the same roofs and windows.)
export function makeHut(variant = 0, roof = P.thatch) {
  const root = new THREE.Group(), tones = roofTones(roof), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const glass = (w, h, x, y, z, turn = 0) => { const g = put(root, pane(w, h), x, y, z); g.rotation.y = turn; };
  if (variant === 1) {
    put(root, cyl(0.88, 0.92, 1.05, P.wattle, 10), 0, 0.525, 0);
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + 0.31; put(root, box(0.07, 1.05, 0.07, P.timberDark), Math.cos(a) * 0.9, 0.525, Math.sin(a) * 0.9); }
    root.add(coneRoof(createHeap(), { r0: 1.22, ye: 1.03, yr: 2.33, sides: 10, capY: 1.87, tones }).mesh());
    door(root, 0, 0.9); glass(0.24, 0.22, Math.sin(0.3 * Math.PI) * 0.865, 0.6, Math.cos(0.3 * Math.PI) * 0.865, 0.3 * Math.PI);
  } else if (variant === 2) {
    put(root, box(1.8, 0.9, 1.3, P.daub), 0, 0.45, -0.15);
    for (const x of [-0.9, -0.3, 0.3, 0.9]) put(root, box(0.08, 0.92, 0.08, P.timber), x, 0.46, 0.5);
    const top = hipRoof(createHeap(), { cz: -0.15, x0: 1.1, zb: -1.0, zf: 0.7, ye: 1.0, rx: 0.25, yr: 2.08, tones }), lean = [V(0.15, 0.68, 1.0), V(0.85, 0.68, 1.0), V(0.15, 0.86, 0.55), V(0.85, 0.86, 0.55)];
    block(top, 0, 0.99, -0.15, 1.73, 0.18, 1.23, P.daub);
    courses(top, ...lean, { n: 2, t: 0.05, color: roof, lip: tones.lip }); eave(top, lean[0], lean[1], { out: V(0, 0, 1), drop: 0.05, color: tones.eave });
    root.add(top.mesh());
    for (const x of [0.2, 0.8]) put(root, box(0.06, 0.7, 0.06, P.timberDark), x, 0.35, 0.92);
    door(root, -0.35, 0.51); glass(0.2, 0.2, -0.74, 0.58, 0.505); glass(0.24, 0.2, 0.905, 0.56, -0.3, Math.PI / 2);
  } else {
    put(root, box(1.7, 1.0, 1.5, P.daub), 0, 0.5, 0);
    for (const [x, z] of [[-0.85, 0.75], [0.85, 0.75], [-0.85, -0.75], [0.85, -0.75]]) put(root, box(0.1, 1.02, 0.1, P.timber), x, 0.51, z);
    put(root, box(1.72, 0.08, 0.06, P.timber), 0, 0.98, 0.76); put(root, box(1.72, 0.08, 0.06, P.timber), 0, 0.5, 0.76);
    root.add(gableRoof(createHeap(), { xv: 1.04, ze: 1.03, ye: 1.04, yr: 2.18, tones, infill: { x: 0.85, z: 0.75, y: 1.0, color: P.daub, post: P.timber } }).mesh());
    door(root, -0.3, 0.77); glass(0.28, 0.24, 0.42, 0.62, 0.765); glass(0.26, 0.22, 0.86, 0.62, -0.35, Math.PI / 2);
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
// A standing stone (build 62): a menhir, raised where a village wants its old deeds to stand in stone (town.js, 'glory'),
// and the stone its people later cut those deeds into (town.js C.inspired: the Carver). An undressed slab, broader than it
// is deep, tapering, its top broken off at a slant, leaning a little back; its faces rough (life/props.js roughStone: the
// facets in greys and ochre-stained stone, lichen on them, moss low down). The parts:
//   body   the stone, its foot at y = 0 (it stands 0.08 into the ground)
//   marks  what was cut and painted on its broad face: a cup and ring, cup marks, a tally of notches, and a band of ochre
//          rubbed round it, worn away in places (each a plate a hair proud of the face, found on it by a ray)
//   bed    the earth heaped about its foot, packing stones half sunk in it, moss on them and grass round the edge
// all three turned TURN about the upright, so that its broad face looks out toward the lens and a narrow side shows.
// { snow: true } lays snow on its broken top and on the bed.
const MENHIR_TURN = 0.5, STONE_H = 2.3;
function menhirRings(seed) {
  // (w, d: the width and depth at each ring; the top ring slants, high at one shoulder; the whole leans back toward -x)
  const plan = [[-0.08, 0.86, 0.46], [0.3, 0.84, 0.46], [0.78, 0.78, 0.43], [1.28, 0.7, 0.39], [1.62, 0.62, 0.35], [1.92, 0.52, 0.31]];
  const rings = plan.map(([y, w, d], i) => stoneRing(y, w, d, i, seed, { jitter: i ? 0.1 : 0.05, lift: i ? 0.03 : 0, dx: -0.06 * Math.max(0, y), dz: -0.015 * Math.max(0, y), round: 0.6 }));
  // (the break slants down toward the front and one side, toward the lens, so that what lies on it, snow, is seen)
  const top = rings[rings.length - 1].map((p, j) => V3(p.x, STONE_H - 0.08 - 0.32 * (p.x + 0.06 * STONE_H) / 0.5 - 0.5 * p.z + 0.04 * Math.sin(j * 2.3 + seed), p.z));
  rings.push(top);
  return { rings, crown: V3(-0.08 - 0.06 * STONE_H, STONE_H - 0.02, -0.05) };
}
export function menhir({ seed = 3, snow = false } = {}) {
  const { rings, crown } = menhirRings(seed), body = createHeap();
  roughStone(body, rings, crown, { seed, moss: 0.34, mossShare: 0.5, lichen: 0.2, warm: 0.18, snow });
  const bodyMesh = body.mesh();
  // marks, laid on the face where a ray from in front (+z) or from the side (+x) meets it
  const ray = new THREE.Raycaster(), hits = (x, y, dir = V3(0, 0, -1)) => { ray.set(dir.z ? V3(x, y, 2) : V3(2, y, x), dir); const h = ray.intersectObject(bodyMesh, false)[0]; return h ? { p: h.point, n: h.face.normal.clone() } : null; };
  bodyMesh.updateMatrixWorld(true);
  const marks = createHeap(), CUT = ROCK.cut;
  // a plate on the face about the point where the ray at (x, y) lands, w wide and h tall, square to the face
  const spot = (x, y, w, h, color, dir, lift = 0.012) => {
    const at = hits(x, y, dir); if (!at) return;
    const n = at.n, side = V3(0, 1, 0).cross(n).normalize(), up = V3().crossVectors(n, side).normalize(), c = at.p.clone().addScaledVector(n, lift), in_ = at.p.clone().addScaledVector(n, -1);
    const A = c.clone().addScaledVector(side, -w / 2).addScaledVector(up, -h / 2), B = c.clone().addScaledVector(side, w / 2).addScaledVector(up, -h / 2), C = c.clone().addScaledVector(side, w / 2).addScaledVector(up, h / 2), D = c.clone().addScaledVector(side, -w / 2).addScaledVector(up, h / 2);
    marks.tri(A, B, C, color, in_).tri(A, C, D, color, in_);
  };
  // a ring of short strokes about (x, y) on the front face, radius r; a stroke as thick as two texels or so
  const circle = (x, y, r, n) => { for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * TAU; spot(x + Math.cos(t) * r, y + Math.sin(t) * r, 0.06, 0.06, CUT); } };
  // the band of ochre, rubbed on all round at about the height of a man's chest, the paint gone here and there
  const OCHRE = ['#9c4a2c', '#b45f34', '#a86a3e'];
  for (let i = 0; i < 12; i++) {
    const x = -0.36 + i * 0.065, y = 1.05 - 0.06 * x + 0.04 * (h3(i, 1, seed) - 0.5); if (h3(i, 2, seed) < 0.22) continue;
    spot(x, y, 0.08, 0.16 + 0.08 * h3(i, 3, seed), OCHRE[i % 3], V3(0, 0, -1), 0.01);
  }
  for (let i = 0; i < 6; i++) { const z = -0.16 + i * 0.06, y = 1.07 + 0.04 * (h3(i, 4, seed) - 0.5); if (h3(i, 5, seed) < 0.25) continue; spot(z, y, 0.07, 0.15 + 0.07 * h3(i, 6, seed), OCHRE[(i + 1) % 3], V3(-1, 0, 0), 0.01); }
  // a cup and ring high on the face, a tally of notches down its edge, and cups below the band
  circle(0.06, 1.52, 0.15, 12); spot(0.06, 1.52, 0.07, 0.07, CUT);
  for (let i = 0; i < 5; i++) spot(-0.26, 1.78 - i * 0.1, 0.12, 0.05, CUT);
  for (const [x, y] of [[-0.14, 0.72], [0.02, 0.62], [0.16, 0.74], [-0.02, 0.44]]) spot(x, y, 0.075, 0.075, CUT);
  // the bed: earth heaped about the foot, packing stones half sunk, moss at the foot and tufts of grass round the edge
  const bed = createHeap(), EARTH = snow ? P.snow : '#4a3a2e', EARTH2 = snow ? '#d6dde2' : '#5a4636', m = 11, centre = V3(-0.02, 0.12, 0);
  const rim = Array.from({ length: m }, (_, i) => { const t = i / m * TAU, r = 0.66 + 0.12 * (h3(i, 7, seed) - 0.5); return V3(Math.cos(t) * r, 0.04, Math.sin(t) * r * 0.85); });
  rim.forEach((p, i) => bed.tri(centre, rim[(i + 1) % m], p, i % 3 ? EARTH : EARTH2, V3(0, -1, 0)));
  for (let i = 0; i < 7; i++) { const t = i / 7 * TAU + 0.4, r = 0.5 + 0.06 * h3(i, 8, seed); bed.ball(V3(Math.cos(t) * r, 0.04, Math.sin(t) * r * 0.85), 0.12, 0.08, 0.1, i % 3 ? ROCK.mid : ROCK.dark, { detail: 0, rough: 0.35, seed: i + 5 }); if (snow && i % 2) bed.ball(V3(Math.cos(t) * r, 0.1, Math.sin(t) * r * 0.85), 0.09, 0.03, 0.07, P.snow, { detail: 0 }); }
  for (let i = 0; i < 6; i++) { const t = i / 6 * TAU + 1.1; bed.ball(V3(Math.cos(t) * 0.42 - 0.03, 0.06, Math.sin(t) * 0.25), 0.1, 0.06, 0.08, i % 2 ? ROCK.moss : ROCK.mossDark, { detail: 0, rough: 0.3, seed: 20 + i }); }
  for (let i = 0; i < 14; i++) {
    const t = i / 14 * TAU + 0.2, r = 0.66 + 0.1 * h3(i, 9, seed), x = Math.cos(t) * r, z = Math.sin(t) * r * 0.85, g = P.blades[1 + (i % 3)], tall = 0.1 + 0.07 * h3(i, 10, seed);
    bed.tri(V3(x - 0.05, 0, z), V3(x + 0.05, 0, z + 0.01), V3(x + 0.01, tall, z + 0.005), g, V3(x, 0.03, z - 0.1)).tri(V3(x, 0, z - 0.04), V3(x + 0.01, 0, z + 0.05), V3(x - 0.01, tall * 0.8, z), g, V3(x - 0.1, 0.03, z));
  }
  const turn = (mesh) => { mesh.rotation.y = MENHIR_TURN; return mesh; };
  return { body: turn(bodyMesh), marks: turn(marks.mesh()), bed: turn(bed.mesh()) };
}
// A tall carved standing stone: the stone, its marks, its bed.
export function makeMonument() {
  const root = new THREE.Group(), { body, marks, bed } = menhir();
  root.add(body, marks, bed);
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
// Six frames: spring, summer, autumn, winter (snow lying on it), standing dead, and (build 72) winter with no snow on
// it: an oak's bare twigs, a pine as dark as in autumn.
export function makeTree(kind = 'pine', size = 2, seed = 1) {
  const pine = kind === 'pine', root = new THREE.Group(), key = seed * 7 + size * 31 + (pine ? 3 : 11), H = [0.9, 2.2, 4.2][size] * (0.93 + rand(key + 97)() * 0.14);
  let frames;
  if (pine) {
    const plan = growConifer(key, H, size);
    const shade = timber(spire(createHeap(), plan), plan.wood, P.bark).cast();
    root.add(timber(createHeap(), plan.wood, P.bark).seen());
    frames = SEASONS.map((_, s) => { const frame = put(root, new THREE.Group()); frame.add(boughs(createHeap(), plan, P.pine, { tip: s === 0 ? P.pineSpring : s === 2 ? P.pine[3] : P.pine[4], snow: s === 3 ? P.snow : null }).seen(s === 3 ? 'matte' : 'tint'), s ? shade.clone() : shade); return frame; });
    frames.push(put(root, timber(createHeap(), plan.wood, P.bark).cast()));                // dead: the bare pole, and no more shadow than a pole throws
    { const frame = put(root, new THREE.Group()); frame.add(boughs(createHeap(), plan, P.pine, { tip: P.pine[3], snow: null }).seen('tint'), shade.clone()); frames.push(frame); }      // (build 72) winter, no snow on it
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
    // (build 72) bare, and no snow on it: the leaves down before the snow has come, or after it has gone
    { const heap = createHeap(), frame = put(root, new THREE.Group()); timber(heap, plan.twigs, P.bark); frame.add(heap.seen(), timber(createHeap(), plan.wood.concat(plan.twigs.filter((t) => t[4] > 3)), P.bark).cast()); frames.push(frame); }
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
// (build 57) dug: 0 as it fell; 1 the earth dug back in a ring round it, heaped at the rim; 2 worked loose, tipped up
// out of its bed, a pick left lying against the spoil.
export function makeStar(dug = 0) {
  const root = new THREE.Group();
  if (dug >= 1) {
    put(root, cyl(0.62, 0.5, 0.02, '#2b2019', 12), 0, 0.035, 0);                                    // the trench, dark and fresh
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.5, d = 0.7 + (i % 2) * 0.05; const m = put(root, part(lump(0.12 + (i % 3) * 0.03, 0, 0.3, i + 20), i % 2 ? '#6a4b33' : '#5a4030'), Math.cos(a) * d, 0.09, Math.sin(a) * d); m.scale.y = 0.7; }
  }
  if (dug >= 2) { const pick = put(root, cyl(0.025, 0.025, 0.7, '#7a5a3c', 5), 0.58, 0.2, 0.3); pick.rotation.set(0.2, 0, 1.15); put(root, part(new THREE.BoxGeometry(0.06, 0.05, 0.26), '#8a94a6', 'metal'), 0.86, 0.33, 0.3); }
  put(root, cyl(0.95, 1.0, 0.03, P.scorch, 11), 0, 0.015, 0); put(root, cyl(0.5, 0.55, 0.035, '#0e0d10', 9), 0, 0.02, 0);
  for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + 0.2, d = 0.78 + (i % 3) * 0.06; const m = put(root, part(lump(0.13 + (i % 2) * 0.05, 0, 0.35, i), i % 2 ? '#3a2f2a' : '#2a2428'), Math.cos(a) * d, 0.07, Math.sin(a) * d); m.scale.y = 0.75; }
  const ore = put(root, part(lump(0.26, 1, 0.3, 3), '#4a505c', 'metal'), 0, dug >= 2 ? 0.2 : 0.14, 0); if (dug >= 2) ore.rotation.set(0.35, 0, 0.25);
  for (const [x, y, z, s] of [[0.1, 0.3, 0.08, 0.1], [-0.14, 0.2, 0.12, 0.08], [0.3, 0.08, -0.2, 0.07], [-0.36, 0.07, -0.1, 0.06], [0.05, 0.1, 0.4, 0.05]]) put(root, part(new THREE.IcosahedronGeometry(s, 0), P.star, 'glow'), x, y, z);
  for (const [x, z] of [[0.45, 0.25], [-0.3, 0.4], [-0.2, -0.42]]) put(root, part(new THREE.IcosahedronGeometry(0.07, 0), P.azure, 'metal'), x, 0.06, z);
  return { object: root };
}

// --- past the rim (build 60) --------------------------------------------------------------------------------------------
// A lean-to at a logging camp: two forked posts, a ridge pole, poles leaned against it and boughs laid over them, open to
// the fire on the +Z side; a bed of bracken under it.
export function makeLeanTo() {
  const root = new THREE.Group();
  for (const s of [-1, 1]) { const p = put(root, cyl(0.045, 0.055, 1.15, P.timberDark, 6), s * 0.75, 0.57, 0.25); p.rotation.z = s * 0.05; }
  const ridge = put(root, cyl(0.04, 0.04, 1.7, P.timber, 6), 0, 1.12, 0.25); ridge.rotation.z = Math.PI / 2;
  for (let i = 0; i < 7; i++) { const x = -0.72 + i * 0.24, pole = put(root, cyl(0.03, 0.035, 1.38, P.timberLight, 5), x, 0.58, -0.2); pole.rotation.x = -0.62; }
  for (let i = 0; i < 6; i++) { const x = -0.6 + i * 0.24, b = put(root, part(lump(0.26, 1, 0.45, i + 3), P.pine[1 + (i % 3)]), x, 0.66 - (i % 2) * 0.05, -0.18); b.scale.set(1.1, 0.42, 1.9); b.rotation.x = -0.62; }
  put(root, box(1.3, 0.06, 0.7, '#7a6a3c'), 0, 0.03, -0.05);
  return { object: root };
}
// A rough fire ringed with stones, lit (frames 0-5, the tongues never twice the same) or cold (frame 6: ash and black ends).
export function makeCampFire() {
  const root = new THREE.Group(), lit = put(root, new THREE.Group()), cold = put(root, new THREE.Group()), tongues = [];
  for (let i = 0; i < 7; i++) { const a = i * TAU / 7; put(root, part(lump(0.09, 0, 0.35, i), '#6e6a66'), Math.cos(a) * 0.34, 0.05, Math.sin(a) * 0.3); }
  for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.3, l = put(root, cyl(0.04, 0.04, 0.5, P.timberDark, 5), Math.cos(a) * 0.08, 0.07, Math.sin(a) * 0.08); l.rotation.z = Math.PI / 2 - 0.25; l.rotation.y = a; }
  put(lit, cyl(0.16, 0.2, 0.04, '#e2551c', 8, 'glow'), 0, 0.06, 0);
  [[0, 0, 0.13, 0.5, P.ember], [0.06, 0.05, 0.07, 0.34, P.flame], [-0.07, 0.02, 0.07, 0.3, P.flame], [0.02, -0.06, 0.06, 0.26, '#ff5a1e']].forEach(([x, z, r, h, c], i) => { const m = put(lit, part(new THREE.ConeGeometry(r, h, 5), c, 'glow'), x, h / 2 + 0.06, z); tongues.push([m, h, i]); });
  put(cold, cyl(0.2, 0.22, 0.03, '#5a5552', 8), 0, 0.04, 0);
  const pose = (_, t) => {
    const f = Math.round(t * 7) % 7; lit.visible = f < 6; cold.visible = f === 6; const a = (f / 6) * TAU;
    for (const [m, h, i] of tongues) { const k = 1 + 0.25 * Math.sin(a + i * 1.7); m.scale.set(1, k, 1); m.position.y = h * k / 2 + 0.06; m.rotation.y = a * (i % 2 ? 1 : -1); }
  };
  pose(null, 0);
  return { object: root, frames: 7, pose };
}
// (build 62) A small ridge tent of canvas, for a night away from a roof (far.js): two forked poles, a ridge, the canvas
// pegged out on both sides, the doorway at the +X end. Frames, as it wears (far.js tentWear): 0 new and taut, 1 sagging, 2 sagging
// and patched, 3 worn through (torn, the canvas grey), 4 fallen in (the canvas in a heap over a broken pole).
export function makeFieldTent(color = '#8c7a5a') {
  const root = new THREE.Group(), frames = [];
  const dark = new THREE.Color(color).multiplyScalar(0.72).getStyle(), grey = new THREE.Color(color).lerp(new THREE.Color('#6a6a66'), 0.55).getStyle(), patch = '#a0885e';
  const panel = (g, col, side, sag) => { const p = put(g, box(1.45, 0.03, 0.82, col), 0, 0.5 - sag * 0.1, side * (0.33 + sag * 0.03)); p.rotation.x = -side * (0.95 - sag * 0.15); return p; };
  // (the gable ends: a triangle of canvas each; the doorway's end dark where the flap is tied back)
  const tri = (w, h) => { const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(0, h); sh.closePath(); return new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false }); };
  const ends = (g, col, sag) => { for (const x of [-1, 1]) { const t = put(g, part(tri(1.2, 0.88 - sag * 0.14), x > 0 ? '#2a221d' : col), x * 0.72, 0, 0); t.rotation.y = Math.PI / 2; } };
  const poles = (g, sag, broken) => {
    for (const x of [-0.72, 0.72]) put(g, cyl(0.025, 0.025, 0.9 - sag * 0.12, P.timberDark, 5), x, 0.45 - sag * 0.06, 0);
    if (broken) { const r = put(g, cyl(0.022, 0.022, 0.8, P.timber, 5), 0.3, 0.12, 0.05); r.rotation.z = 1.35; return; }
    if (sag) { for (const s of [-1, 1]) { const r = put(g, cyl(0.022, 0.022, 0.74, P.timber, 5), s * 0.36, 0.86 - sag * 0.16, 0); r.rotation.z = Math.PI / 2 + s * 0.12 * sag; } }
    else { const r = put(g, cyl(0.022, 0.022, 1.46, P.timber, 5), 0, 0.88, 0); r.rotation.z = Math.PI / 2; }
  };
  const pegs = (g) => { for (const x of [-0.6, 0.6]) for (const z of [-0.72, 0.72]) put(g, box(0.035, 0.1, 0.035, P.timberLight), x, 0.05, z); };
  for (let f = 0; f < 5; f++) {
    const g = put(root, new THREE.Group());
    if (f === 4) { poles(g, 1, true); const h = put(g, part(lump(0.5, 1, 0.4, 7), grey), 0, 0.12, 0); h.scale.set(1.6, 0.35, 1.2); frames.push(g); continue; }
    const sag = f === 0 ? 0 : 1, col = f === 3 ? grey : color;
    poles(g, sag, false); pegs(g); panel(g, col, -1, sag); panel(g, col, 1, sag); ends(g, f === 3 ? grey : dark, sag);
    if (f >= 2) for (const [x, z] of [[-0.35, 1], [0.28, -1]]) { const p = put(g, box(0.28, 0.035, 0.24, f === 3 ? '#7a6a52' : patch), x, 0.43, z * 0.4); p.rotation.x = -z * 0.8; }
    if (f === 3) for (const [x, z] of [[0.1, 1], [-0.4, -1]]) { const h = put(g, box(0.2, 0.04, 0.14, '#1d1a17'), x, 0.3, z * 0.5); h.rotation.x = -z * 0.8; }
    frames.push(g);
  }
  return states(root, frames);
}
// Logs stacked at a camp: frames from a few to a full stack.
export function makeLogStack() {
  const root = new THREE.Group(), frames = [];
  for (let f = 0; f < 4; f++) {
    const g = put(root, new THREE.Group()), rows = f + 1;
    for (let r = 0; r < rows; r++) for (let i = 0; i < 4 - (r % 2); i++) { const l = put(g, cyl(0.1, 0.1, 1.2, i % 2 ? P.timber : P.timberLight, 7), -0.33 + i * 0.22 + (r % 2) * 0.11, 0.1 + r * 0.18, 0); l.rotation.x = Math.PI / 2; put(g, cyl(0.085, 0.085, 0.01, '#c9a877', 7), -0.33 + i * 0.22 + (r % 2) * 0.11, 0.1 + r * 0.18, 0.605).rotation.x = Math.PI / 2; }
    frames.push(g);
  }
  return states(root, frames);
}
// A handcart for logs (kind 0) or a sledge for the snow (kind 1), empty (frame 0) or loaded (frame 1). The shafts point
// along +Z, toward whoever pulls it; it is drawn behind them.
export function makeLogCart(kind = 0) {
  const root = new THREE.Group(), load = put(root, new THREE.Group());
  const bed = kind ? 0.2 : 0.42;
  put(root, box(0.62, 0.06, 1.1, P.timberLight), 0, bed, 0);
  for (const s of [-1, 1]) {
    put(root, box(0.05, 0.16, 1.1, P.timber), s * 0.31, bed + 0.1, 0);
    if (kind) { const r = put(root, box(0.06, 0.06, 1.3, P.timberDark), s * 0.27, 0.04, 0.05); r.rotation.x = -0.05; put(root, box(0.05, 0.14, 0.05, P.timberDark), s * 0.27, 0.12, 0.3); put(root, box(0.05, 0.14, 0.05, P.timberDark), s * 0.27, 0.12, -0.35); }
    else { const w = put(root, cyl(0.32, 0.32, 0.06, P.timberDark, 10), s * 0.38, 0.32, -0.1); w.rotation.z = Math.PI / 2; put(root, cyl(0.07, 0.07, 0.08, P.iron, 6, 'metal'), s * 0.38, 0.32, -0.1).rotation.z = Math.PI / 2; }
    const sh = put(root, box(0.04, 0.04, 0.8, P.timber), s * 0.24, bed + (kind ? 0.12 : -0.02), 0.85); sh.rotation.x = kind ? -0.15 : 0.32;
  }
  for (let r = 0; r < 2; r++) for (let i = 0; i < 3 - r; i++) { const l = put(load, cyl(0.09, 0.09, 1.05, i % 2 ? P.timber : P.timberLight, 7), -0.18 + i * 0.18 + r * 0.09, bed + 0.12 + r * 0.16, -0.02); l.rotation.x = Math.PI / 2; }
  const pose = (_, t) => { load.visible = Math.round(t * 2) % 2 === 1; };
  pose(null, 0);
  return { object: root, frames: 2, pose };
}
