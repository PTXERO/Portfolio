// Emberwick Saga: buildings as they go up, one frame per step of the work (and one for each step half done),
// and the things that work leaves lying about: felled trunks, piles, sheaves, a pot on the fire.
// Same rules as every model in the kit: plain geometry, flat colours, a `kind` per mesh. One unit is one tile.
// Doors face +Z. Building frames are baked in one direction only.
import * as THREE from 'three';
import { PALETTE, makeTent, gableRoof, hipRoof, coneRoof, roofTones, courses, eave, snowCover, block, pane, mixHue, SMITHY_ROOF, shrineParts, SHRINE, menhir } from './props.js?b=73';
import { seenOnly } from '../../../src/bake.js?b=73';
import { BUILD } from '../build.js?b=73';
import { createHeap, leaves, boughs, tier, spire, shade } from '../../foliage.js?b=73';

const P = PALETTE, TAU = Math.PI * 2, PI = Math.PI;
const ROPE = '#d9c07a', EARTH = '#5a4332', DUG = '#1a1512', WITHY = ['#7c6747', '#574631'], LEAF = '#4a3426', WETCLAY = '#6e4434', CUT = '#c9a877';
const STRAW = '#c4a352', STRAW_DARK = '#8f7238', LINEN = '#ded5bd', SACK = '#b9a27a', SACK_DARK = '#8f7a56', MEAT = '#9a3f38', BONE = '#e6dcc0';

const part = (geometry, color, kind = 'matte') => { const m = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color })); m.userData.kind = kind; return m; };
const at = (m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m; };
const box = (w, h, d, color, kind) => part(new THREE.BoxGeometry(w, h, d), color, kind);
const cyl = (r0, r1, h, color, n = 7, kind) => part(new THREE.CylinderGeometry(r0, r1, h, n), color, kind);
const cone = (r, h, color, n = 7, kind) => part(new THREE.ConeGeometry(r, h, n), color, kind);
const set = (...kids) => { const g = new THREE.Group(); for (const k of kids) g.add(k); return g; };
const group = (parent) => { const g = new THREE.Group(); parent.add(g); return g; };
const rand = (seed) => { let s = (seed * 2654435761 + 1013904223) >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
// Faceted blob: nudge each vertex by a hash of its position, then flat normals.
function lumpGeo(radius, detail, jitter, seed) {
  const g = new THREE.IcosahedronGeometry(radius, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.19) * 43758.5453, k = 1 + ((h - Math.floor(h)) - 0.5) * jitter;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  return g;
}
const blob = (r, color, seed = 1, detail = 1, jitter = 0.25, kind) => part(lumpGeo(r, detail, jitter, seed), color, kind);
const scaled = (m, sx, sy, sz) => { m.scale.set(sx, sy, sz); return m; };
// A square timber from one point to another.
const UP = new THREE.Vector3(0, 1, 0);
function beam(x0, y0, z0, x1, y1, z1, t, color) {
  const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), m = box(t, a.distanceTo(b), t, color);
  m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, b.sub(a).normalize()); return m;
}
// A round pole from one point to another.
function pole(x0, y0, z0, x1, y1, z1, r, color, n = 5) {
  const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), m = cyl(r, r, a.distanceTo(b), color, n);
  m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, b.sub(a).normalize()); return m;
}
// A pitched roof: a triangular prism along X (ridge along X), w wide, d deep, h tall.
function gable(w, d, h, color) {
  const s = new THREE.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2);
  return part(g, color);
}
// Frame f of n shows exactly groups[f] (plus whatever is always there).
const states = (root, groups) => { const n = groups.length, pose = (_, t) => { const f = ((Math.round(t * n) % n) + n) % n; groups.forEach((g, i) => { g.visible = i === f; }); }; pose(null, 0); return { object: root, frames: n, pose }; };

// --- how a building goes up ---------------------------------------------------------------
// A building of n steps has 2n + 1 frames: frame 2k is k steps finished, frame 2k + 1 is step k + 1 half done.
// A building with a door gets one more: finished, with the door standing open.
//   add(part, step, tags, until): the part belongs to step 1..n (0: there from the first stake) and goes once `until` steps are done.
//   tags: 'half'   only while its step is half done        'whole'  only once its step is finished
//         'early'  from the half-done frame on              'leaves' gone as soon as step `until` is half done
//         'shut'   hidden while the door stands open        'open'   only while it does
//   Untagged parts of a step arrive in the order they were added: the first half of them make the half-done frame.
// What comes back: { object, frames, pose, steps, openFrame (-1 without a door), frameOf(step, fraction of the next step done), show(frame) }.
function staged(n, door = false) {
  const root = new THREE.Group(), parts = [];
  // A bare mesh goes in a holder, so showing and hiding never touches the mesh itself: a sprite's shadow caster keeps its glowing meshes hidden for good.
  const add = (m, stage, tag = '', until = 99) => { const holder = m.isMesh ? set(m) : m; root.add(holder); parts.push({ m: holder, stage, until, tag: ` ${tag} ` }); return m; };
  const frames = 2 * n + 1 + (door ? 1 : 0), openFrame = door ? 2 * n + 1 : -1, has = (p, w) => p.tag.includes(` ${w} `);
  const plain = (p) => !has(p, 'half') && !has(p, 'whole') && !has(p, 'early') && !has(p, 'open');
  const show = (f) => {
    const open = f === openFrame, step = open ? n : f >> 1, half = !open && (f & 1) === 1;
    let count = 0, i = 0;
    if (half) for (const p of parts) if (p.stage === step + 1 && plain(p)) count++;
    for (const p of parts) {
      let v;
      if (has(p, 'open')) v = open;
      else if (has(p, 'half')) v = half && p.stage === step + 1;
      else if (half && p.stage === step + 1) v = has(p, 'early') ? true : has(p, 'whole') ? false : i++ < Math.ceil(count / 2);
      else v = step >= p.stage;
      if (step >= p.until || (half && step + 1 === p.until && has(p, 'leaves'))) v = false;
      if (open && has(p, 'shut')) v = false;
      p.m.visible = v;
    }
  };
  const pose = (_, t) => show(((Math.round(t * frames) % frames) + frames) % frames);
  const done = () => { show(2 * n); return { object: root, frames, pose, show, steps: n, openFrame, frameOf: (step, frac = 0) => (step >= n ? 2 * n : 2 * Math.max(0, step) + (frac >= 0.5 ? 1 : 0)) }; };
  return { root, add, done, n };
}
const farFirst = (list) => list.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]));          // [x, z, ...] points, those farthest from the lens first

// The ground as its owner marked it: a stake at each corner and a rope round them.
function stakes(points) {
  const g = new THREE.Group();
  points.forEach(([x, z], i) => {
    const [nx, nz] = points[(i + 1) % points.length];
    g.add(at(box(0.07, 0.42, 0.07, P.timberLight), x, 0.21, z), at(box(Math.hypot(nx - x, nz - z), 0.03, 0.03, ROPE), (x + nx) / 2, 0.36, (z + nz) / 2, 0, Math.atan2(-(nz - z), nx - x), 0));
  });
  return g;
}
const marker = (S, hw, hd, cz = 0, until = 2, tag = '') => S.add(stakes([[-hw, cz - hd], [hw, cz - hd], [hw, cz + hd], [-hw, cz + hd]]), 0, tag, until);
// Turf off, earth bare: the far half first.
function floor(S, w, d, cz = 0, stage = 1) { S.add(at(box(w, 0.03, d / 2, EARTH), 0, 0.015, cz - d / 4), stage); S.add(at(box(w, 0.03, d / 2, EARTH), 0, 0.015, cz + d / 4), stage); }
function disc(S, r, stage = 1, color = EARTH, until = 99) {
  for (const from of [PI * 0.75, -PI * 0.25]) S.add(at(part(new THREE.CylinderGeometry(r, r, 0.03, 6, 1, false, from, PI), color), 0, 0.015, 0), stage, '', until);
}
// A woven hurdle: bands of withies, light and dark.
function weave(w, h, d) { const n = Math.max(2, Math.round(h / 0.125)), g = new THREE.Group(); for (let i = 0; i < n; i++) g.add(at(box(w, h / n, d, WITHY[i % 2]), 0, -h / 2 + (i + 0.5) * h / n, 0)); return g; }
const solid = (color) => (w, h, d) => box(w, h, d, color);
// Four walls round the box hw x hd, their outer faces on it, with a doorway in the front one: back, far side, near side, front.
//   panel(w, h, d) makes one wall panel; `inset` keeps a layer inside the layer that will cover it; `far` tags the two far walls.
function walls(S, stage, panel, t, hw, hd, h, cz, [dx, dw, dh], { until = 99, y0 = 0, inset = 0, far = '' } = {}) {
  const H = h - inset, y = y0 + H / 2, c = t / 2 + inset, zb = cz - hd + c, zf = cz + hd - c, x0 = -hw + inset, x1 = hw - inset, l = dx - dw / 2, r = dx + dw / 2, front = new THREE.Group();
  S.add(at(panel(x1 - x0, H, t), 0, y, zb), stage, far, until);
  S.add(at(panel(t, H, zf - zb - t), -hw + c, y, (zb + zf) / 2), stage, far, until);
  S.add(at(panel(t, H, zf - zb - t), hw - c, y, (zb + zf) / 2), stage, '', until);
  if (x1 - r > 0.01) front.add(at(panel(x1 - r, H, t), (x1 + r) / 2, y, zf));
  if (l - x0 > 0.01) front.add(at(panel(l - x0, H, t), (l + x0) / 2, y, zf));
  if (H - dh > 0.03) front.add(at(panel(dw, H - dh, t), dx, y0 + dh + (H - dh) / 2, zf));
  S.add(front, stage, '', until);
}
// A band of a many-sided round wall between two angles (from +Z toward +X), true to the flat faces of the whole wall.
function ringWall(rTop, rBot, y0, y1, from, to, color, sides = 10) {
  const step = TAU / sides, flat = (a) => Math.cos(step / 2) / Math.cos((((a % step) + step) % step) - step / 2), cuts = [from], v = [];
  for (let k = Math.ceil(from / step + 1e-6); k * step < to - 1e-6; k++) cuts.push(k * step);
  cuts.push(to);
  const p = (a, r, y) => [Math.sin(a) * r * flat(a), y, Math.cos(a) * r * flat(a)];
  for (let i = 0; i + 1 < cuts.length; i++) { const a0 = p(cuts[i], rBot, y0), b0 = p(cuts[i + 1], rBot, y0), a1 = p(cuts[i], rTop, y1), b1 = p(cuts[i + 1], rTop, y1); v.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
  return part(g, color);
}
// The timbers of a pitched roof, all of them inside where the roofing will lie: ridge on its posts, the far rafters, the near rafters.
function roofFrame(S, stage, xs, w, d, h, y0, cz, tag = '') {
  const ridge = set(at(box(0.08, h - 0.16, 0.08, P.timber), xs[0], y0 + (h - 0.16) / 2, cz), at(box(0.08, h - 0.16, 0.08, P.timber), xs[xs.length - 1], y0 + (h - 0.16) / 2, cz), at(box(w - 0.04, 0.08, 0.08, P.timber), 0, y0 + h - 0.19, cz));
  const side = (s) => set(...xs.map((x) => beam(x, y0 + 0.02, cz + s * (d / 2 - 0.17), x, y0 + h - 0.16, cz, 0.07, P.timberLight)));
  if (tag) return S.add(set(ridge, side(-1), side(1)), stage, tag);
  S.add(ridge, stage); S.add(side(-1), stage); S.add(side(1), stage);
}
// Roofing going on: the far slope and the lower courses of the near one while the work is half done, then the whole
// roof (props.js gableRoof: its courses, eaves, verges and ridge, the gable ends filled in; snow on it in a snowy look),
// one painted mesh either way.
// A roof for the eye, and its plain shell for the lights (props.js { plain }: a slab to a slope, the eaves, the gable
// ends): the same shadow but for the ridge cap's hand's breadth, without the lips, joints and caps only the picture
// needs, so the lights draw a roof in a fraction of its triangles (kit seenOnly / castOnly).
const thatched = (S, stage, tag, roof, spec) => { S.add(roof(createHeap(), spec).seen(), stage, tag); S.add(roof(createHeap(), { ...spec, plain: true }).cast(), stage, tag); };
function roofing(S, stage, spec) {
  thatched(S, stage, 'half', gableRoof, { ...spec, half: true });
  thatched(S, stage, 'whole', gableRoof, { ...spec, snow: S.look.snow });
}
// The house's own looks (build 25): a window, dark or lit from within; the dark of the doorway, warm when lit.
const INSIDE_LIT = '#8a5428';
const windowAt = (S, stage, w, h, x, y, z, turn = 0) => {
  const g = pane(w, h, S.look.lit);
  { const sh = createHeap(), c = HOUSE[S.look.house ?? 0].shutter; for (const s of [-1, 1]) block(sh, s * (w * 0.75 + 0.05), 0, 0.02, w * 0.5, h + 0.06, 0.03, c); g.add(sh.seen()); }       // the shutters, folded back
  return S.add(at(g, x, y, z, 0, turn, 0), stage, 'whole');
};
const leaf = (dw, dh, c = LEAF) => set(box(dw, dh, 0.05, c), at(box(dw, 0.05, 0.064, P.timberDark), 0, dh * 0.24, 0), at(box(dw, 0.05, 0.064, P.timberDark), 0, -dh * 0.24, 0));
// A doorway in a wall whose outer face is at z: dark within once the roof is on, a plank door when it is hung, and the same door swung outward.
//   lean: [x, z, turn] where the door stands leaning while it waits to be hung.
function doorway(S, roofStage, doorStage, [dx, dw, dh], z, { t = 0.07, y0 = 0, lean = null } = {}) {
  S.add(at(S.look.lit ? box(dw + 0.12, dh, 0.02, INSIDE_LIT, 'glow') : box(dw + 0.12, dh, 0.02, P.door), dx, y0 + dh / 2, z - t + 0.012), roofStage, 'whole');
  const c = S.look.house != null ? HOUSE[S.look.house].door : LEAF;
  S.add(at(leaf(dw, dh, c), dx, y0 + dh / 2, z + 0.02), doorStage, 'whole shut');
  const a = -1.75, hx = dx - dw / 2, hz = z + 0.03;
  S.add(at(leaf(dw, dh, c), hx + 0.5 * dw * Math.cos(a), y0 + dh / 2, hz - 0.5 * dw * Math.sin(a), 0, a, 0), doorStage, 'open');
  if (lean) S.add(at(set(at(leaf(dw, dh), 0, y0 + dh / 2 - 0.01, 0.1, -0.2, 0, 0)), lean[0], 0, lean[1], 0, lean[2] || 0, 0), doorStage, 'half');
}
const doorstep = (x, z, w = 0.54) => at(box(w, 0.05, 0.22, P.stoneDark), x, 0.025, z);

// --- the dark timber look (build 57: the only look; it was ?art=dark) ------------------------------------------------
// What makes the smithy read: stone at its foot, dark timber standing out of the wall, a roof whose courses and eaves
// throw hard dark lines, a stack of stone above the roof, and warm light in a deep doorway. The homes and workshops take
// the same: a course of stones round the foot of every daubed wall, dark braces in the near walls, smoke-dulled straw
// or split shingles, and a stone chimney. All but the chimneys are for the eye only (seenOnly): they add nothing to what
// a building's shadow costs.
// (build 57) A hut's look is its roof, as its household chose it (roofs.js; statics.js roofOf): 0 thatch, 1 the same
// thatch two years on, greyed and gone mossy, 2 split shingles; and with it its door's paint and its shutters.
const SHINGLE = '#4f3b2c';
const HOUSE = [
  { door: '#4a3426', shutter: '#3b2c22' },                       // the village's straw, a plank door
  { door: '#36424a', shutter: '#2c373e' },                       // the straw two years on, mossed; a door painted blue-grey
  { door: '#5a2e26', shutter: '#47241e' },                       // split shingles, an oxblood door
];
const SHINGLED = { t: 0.07, pitch: 0.12, shingle: 0.22 };
function roofLook(S, roof) {
  const h = S.look.house || 0;
  if (h === 2) return { ...SHINGLED, tones: roofTones(SHINGLE, true) };
  return { tones: h === 1 ? roofTones(mixHue(roof, '#3a4a2e', 0.18), false, true) : roofTones(roof) };
}
// The roofer's gear while a roof is half on (its 'half' frame): a ladder up to the eave at x on the wall face z, and at its
// foot the bundles of straw (yealms) for thatch, or for shingles the riving block, a log being split, and the stack split.
function roofWork(S, stage, x, z, ye) {
  const g = new THREE.Group(), rail = (dx) => beam(x + dx, 0, z + 0.42, x + dx, ye + 0.12, z - 0.02, 0.035, P.timberLight);
  g.add(rail(-0.13), rail(0.13)); for (let k = 1; k <= 4; k++) { const f = k / 5; g.add(at(box(0.27, 0.03, 0.03, P.timberLight), x, f * (ye + 0.12), z + 0.42 - f * 0.44)); }
  if ((S.look.house || 0) === 2) {
    g.add(at(cyl(0.13, 0.15, 0.24, P.timber, 7), x + 0.5, 0.12, z + 0.5), at(box(0.06, 0.3, 0.22, CUT), x + 0.5, 0.39, z + 0.5), at(box(0.06, 0.3, 0.22, P.timberLight), x + 0.57, 0.36, z + 0.52, 0, 0, -0.3));
    for (let k = 0; k < 4; k++) g.add(at(box(0.24, 0.03, 0.12, k % 2 ? CUT : P.timberLight), x - 0.42, 0.015 + k * 0.03, z + 0.5, 0, k * 0.15, 0));
  } else for (let k = 0; k < 3; k++) g.add(at(cyl(0.075, 0.09, 0.5, k % 2 ? STRAW_DARK : STRAW, 7), x - 0.4 + (k % 2) * 0.05, 0.08 + (k > 1 ? 0.13 : 0), z + 0.45 + (k % 2) * 0.17 - (k > 1 ? 0.08 : 0), 0, 0.3 * k, PI / 2));
  S.add(g, stage, 'half');
}
// A course of stones round the foot of the walls whose outer faces are x = +-hw and z = cz +- hd, the doorway [dx, dw] left
// open in the front wall: stones of two greys, not all the same height.
function plinth(hw, hd, cz, [dx, dw], h = 0.2) {
  const heap = createHeap(), t = 0.1;
  let k = 0;
  const run = (len, put) => { const n = Math.max(1, Math.round(len / 0.3)); for (let i = 0; i < n; i++) { const a = -len / 2 + (i + 0.5) * len / n; put(a, len / n - 0.012, h * (k % 3 === 1 ? 0.8 : k % 3 === 2 ? 1.12 : 1), k++ % 2 ? P.stone : P.stoneDark); } };
  run(2 * hw, (a, l, hh, c) => block(heap, a, hh / 2, cz - hd + t / 2 - 0.03, l, hh, t, c));
  run(2 * hd, (a, l, hh, c) => block(heap, -hw + t / 2 - 0.03, hh / 2, cz + a, t, hh, l, c));
  run(2 * hd, (a, l, hh, c) => block(heap, hw - t / 2 + 0.03, hh / 2, cz + a, t, hh, l, c));
  run(2 * hw, (a, l, hh, c) => { if (Math.abs(a - dx) < dw / 2 + l / 2 - 0.02) return; block(heap, a, hh / 2, cz + hd - t / 2 + 0.03, l, hh, t, c); });
  return heap.seen();
}
// A stone chimney stack from y0 to y1 at x, z: dressed stone, a darker course every so often, a cap.
function chimney(x, z, y0, y1, w = 0.28) {
  const g = set(at(box(w, y1 - y0, w, P.stone), x, (y0 + y1) / 2, z), at(box(w + 0.07, 0.08, w + 0.07, P.stoneDark), x, y1 + 0.02, z)), bands = createHeap();
  for (let y = y1 - 0.2; y > y0 + 0.15; y -= 0.22) block(bands, x, y, z, w + 0.012, 0.035, w + 0.012, P.stoneDark);
  g.add(bands.seen());
  return g;
}
// Dark timbers on the face of a wall: beams [x0, y0, z0, x1, y1, z1], for the eye only.
const braces = (list, t = 0.055) => seenOnly(set(...list.map(([x0, y0, z0, x1, y1, z1]) => beam(x0, y0, z0, x1, y1, z1, t, P.timberDark))));

// --- homes --------------------------------------------------------------------------------
function hutGabled(S, roof) {
  const D = [-0.3, 0.42, 0.9], post = (x, z, t = 0.1) => at(box(t, t < 0.1 ? 1.0 : 1.02, t, P.timber), x, t < 0.1 ? 0.5 : 0.51, z);
  marker(S, 0.9, 0.8); floor(S, 1.7, 1.5);
  // posts: the back row and the middles of the sides, then the front. Only the corner posts and the front rails will show through the daub.
  S.add(post(-0.85, -0.75), 2); S.add(post(0.85, -0.75), 2); S.add(post(0, -0.715, 0.06), 2); S.add(set(post(-0.815, 0, 0.06), post(0.815, 0, 0.06)), 2); S.add(at(box(1.72, 0.08, 0.06, P.timber), 0, 0.98, -0.76), 2);
  S.add(post(-0.85, 0.75), 2); S.add(post(0.85, 0.75), 2); S.add(set(post(-0.56, 0.715, 0.06), post(-0.04, 0.715, 0.06)), 2); S.add(at(box(1.72, 0.08, 0.06, P.timber), 0, 0.98, 0.76), 2);
  S.add(set(at(box(0.35, 0.08, 0.06, P.timber), -0.685, 0.5, 0.76), at(box(0.95, 0.08, 0.06, P.timber), 0.385, 0.5, 0.76)), 2);
  walls(S, 3, weave, 0.04, 0.85, 0.75, 1.0, 0, D, { until: 4, inset: 0.015, far: 'leaves' });
  walls(S, 4, solid(P.daub), 0.07, 0.85, 0.75, 1.0, 0, D);
  S.add(plinth(0.85, 0.75, 0, D), 2); S.add(braces([[0.87, 0.2, 0.68, 0.87, 0.95, 0.1], [0.87, 0.42, -0.7, 0.87, 0.42, 0.7], [0.4, 0.22, 0.77, 0.8, 0.95, 0.77]]), 4, 'whole');
  roofFrame(S, 5, [-0.9, -0.3, 0.3, 0.9], 1.96, 1.9, 1.15, 1.0, 0);
  // the thatch overhangs the walls 0.28 at the eaves and 0.19 at the verges, its eaves high enough to leave the door and window in sight
  roofing(S, 6, { xv: 1.04, ze: 1.03, ye: 1.1, yr: 2.18, ...roofLook(S, roof), infill: { x: 0.85, z: 0.75, y: 1.0, color: P.daub, post: P.timber } });
  roofWork(S, 6, 0.55, 1.03, 1.1);
  S.add(chimney(0.55, -0.32, 1.45, 2.5), 6, 'whole'); if (S.look.snow) S.add(at(box(0.37, 0.05, 0.37, P.snow), 0.55, 2.585, -0.32), 6, 'whole');
  S.add(doorstep(-0.3, 0.9), 7);
  windowAt(S, 7, 0.28, 0.24, 0.42, 0.62, 0.765); windowAt(S, 7, 0.26, 0.22, 0.86, 0.62, -0.35, PI / 2);
  doorway(S, 6, 7, D, 0.75, { lean: [0.3, 0.8] });
}
function hutRound(S, roof) {
  const D = [0, 0.42, 0.9], G = 0.235, DEG = PI / 180, FAR = [144 * DEG, 324 * DEG], NEAR = [[-36 * DEG, -G], [G, 144 * DEG]];
  const ring = []; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; ring.push([Math.sin(a) * 0.95, Math.cos(a) * 0.95]); }
  S.add(stakes(ring), 0, '', 2); disc(S, 0.9);
  const posts = []; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + 0.31; if (i !== 2) posts.push([Math.cos(a) * 0.9, Math.sin(a) * 0.9]); }      // none in the doorway
  for (const [x, z] of farFirst(posts)) S.add(at(box(0.07, 1.05, 0.07, P.timberDark), x, 0.525, z), 2);
  const hurdle = (from, to) => { const g = new THREE.Group(), n = 8, h = 1.02; for (let i = 0; i < n; i++) g.add(ringWall(0.89 - 0.04 * (i + 1) / n, 0.89 - 0.04 * i / n, h * i / n, h * (i + 1) / n, from, to, WITHY[i % 2])); return g; };
  S.add(hurdle(...FAR), 3, 'leaves', 4); S.add(set(...NEAR.map((arc) => hurdle(...arc))), 3, '', 4);
  S.add(ringWall(0.88, 0.92, 0, 1.05, ...FAR, P.wattle), 4); S.add(set(...NEAR.map((arc) => ringWall(0.88, 0.92, 0, 1.05, ...arc, P.wattle))), 4);
  {
    // a ring of stones round its foot (none in the doorway), and two dark bands of the wall's withies showing through the daub
    const stones = []; for (let i = 0; i < 10; i++) { const a0 = i / 10 * TAU, a1 = (i + 1) / 10 * TAU; if (a1 > TAU - G || a0 < G) { if (a0 < G && a1 > G) stones.push(ringWall(0.95, 0.96, 0, 0.19, G, a1, P.stoneDark)); else if (a0 < TAU - G && a1 > TAU - G) stones.push(ringWall(0.95, 0.96, 0, 0.17, a0, TAU - G, P.stone)); continue; } stones.push(ringWall(0.95, 0.96, 0, i % 3 === 1 ? 0.15 : 0.19, a0, a1, i % 2 ? P.stone : P.stoneDark)); }
    S.add(seenOnly(set(...stones)), 2);
    S.add(seenOnly(set(...[0.55, 0.85].flatMap((y) => [FAR, ...NEAR].map((arc) => ringWall(0.925, 0.925, y, y + 0.05, ...arc, P.timberDark))))), 4, 'whole');
  }
  // roof poles from the wall head to a point, round a prop that stays inside
  S.add(at(cyl(0.05, 0.05, 1.1, P.timber, 6), 0, 1.6, 0), 5);
  const feet = []; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + 0.31; feet.push([Math.cos(a) * 0.94, Math.sin(a) * 0.94]); }
  for (const [x, z] of farFirst(feet)) S.add(pole(x, 1.05, z, 0, 2.12, 0, 0.03, P.timberLight), 5);
  const thatch = { r0: 1.22, ye: 1.03, yr: 2.33, sides: 10, capY: 1.87, ...roofLook(S, roof) };
  thatched(S, 6, 'half', coneRoof, { ...thatch, half: true });
  thatched(S, 6, 'whole', coneRoof, { ...thatch, snow: S.look.snow });
  roofWork(S, 6, 0.62, 1.12, 1.03);
  S.add(doorstep(0, 1.04), 7);
  windowAt(S, 7, 0.24, 0.22, Math.sin(54 * DEG) * 0.865, 0.6, Math.cos(54 * DEG) * 0.865, 54 * DEG);         // in the middle of a face of the wall, toward the morning
  doorway(S, 6, 7, D, 0.9, { t: 0.1, lean: [0.62, 0.74, 40 * DEG] });
}
function hutLong(S, roof) {
  const cz = -0.15, D = [-0.35, 0.42, 0.9], thin = (x, z) => at(box(0.06, 0.9, 0.06, P.timber), x, 0.45, z);
  marker(S, 0.95, 0.7, cz); floor(S, 1.8, 1.3, cz);
  S.add(set(thin(-0.865, -0.765), thin(0.865, -0.765)), 2); S.add(set(thin(-0.3, -0.765), thin(0.3, -0.765)), 2); S.add(set(thin(-0.865, cz), thin(0.865, cz)), 2);
  for (const x of [-0.9, -0.6, -0.1, 0.3, 0.9]) S.add(at(box(0.08, 0.92, 0.08, P.timber), x, 0.46, 0.5), 2);         // the front posts stand proud of the wall
  walls(S, 3, weave, 0.04, 0.9, 0.65, 0.9, cz, D, { until: 4, inset: 0.015, far: 'leaves' });
  walls(S, 4, solid(P.daub), 0.07, 0.9, 0.65, 0.9, cz, D);
  S.add(plinth(0.9, 0.65, cz, D), 2); S.add(braces([[0.92, 0.15, 0.42, 0.92, 0.85, -0.2], [0.92, 0.15, -0.72, 0.92, 0.85, -0.3]]), 4, 'whole');
  // The roof is a four-sided cone turned an eighth and squeezed front to back, so its corners are these (near, right, far, left) and its rafters must follow them.
  const C = [[0.783, 0.783], [1.004, -1.004], [-0.783, -0.783], [-1.004, 1.004]], mid = (i, j) => [(C[i][0] + C[j][0]) / 2, (C[i][1] + C[j][1]) / 2];
  const rafter = ([x, z]) => beam(x * 0.8, 0.93, cz + z * 0.8, 0, 1.9, cz, 0.07, P.timberLight);
  S.add(at(box(0.08, 1.0, 0.08, P.timber), 0, 1.4, cz), 5);
  for (const c of [C[2], mid(1, 2), mid(2, 3), C[1], C[3], mid(3, 0), mid(0, 1), C[0]]) S.add(rafter(c), 5);
  S.add(set(at(box(0.06, 0.7, 0.06, P.timberDark), 0.2, 0.35, 0.92), at(box(0.06, 0.7, 0.06, P.timberDark), 0.8, 0.35, 0.92)), 5);
  // a hipped roof proper: a short ridge, four hips capped, the same pitch on every side; its eaves stand out 0.2 over
  // the walls and a band of daub fills up to the thatch above their heads; and a lean-to over the bench by the door
  const look = roofLook(S, roof), { tones } = look, thatch = { cz, x0: 1.1, zb: cz - 0.85, zf: cz + 0.85, ye: 1.0, rx: 0.25, yr: 2.08, ...look };
  thatched(S, 6, 'half', hipRoof, { ...thatch, half: true });
  const top = hipRoof(createHeap(), { ...thatch, snow: S.look.snow }), shell = hipRoof(createHeap(), { ...thatch, plain: true });
  const lean = [new THREE.Vector3(0.15, 0.68, 1.0), new THREE.Vector3(0.85, 0.68, 1.0), new THREE.Vector3(0.15, 0.86, 0.55), new THREE.Vector3(0.85, 0.86, 0.55)];
  for (const h of [top, shell]) {
    for (const z of [0.465, -0.765]) block(h, 0, 0.99, z, 1.8, 0.18, 0.07, P.daub);
    for (const x of [-0.865, 0.865]) block(h, x, 0.99, cz, 0.07, 0.18, 1.23, P.daub);
    courses(h, ...lean, { n: look.shingle ? 4 : 2, t: 0.05, color: tones.color, lip: tones.lip, plain: h === shell, shingle: look.shingle || 0, band: tones.band, ...(tones.straw && h === top ? { straw: tones.straw, seed: 17 } : {}) });
  }
  roofWork(S, 6, -0.75, cz + 0.85, 1.0);
  eave(top, lean[0], lean[1], { out: new THREE.Vector3(0, 0, 1), drop: 0.05, color: tones.eave });
  if (S.look.snow) snowCover(top, ...lean, { from: 0.2, lift: 0.02 });
  S.add(top.seen(), 6, 'whole'); S.add(shell.cast(), 6, 'whole');
  S.add(chimney(-0.5, cz - 0.35, 1.4, 2.32), 6, 'whole'); if (S.look.snow) S.add(at(box(0.37, 0.05, 0.37, P.snow), -0.5, 2.405, cz - 0.35), 6, 'whole');
  S.add(doorstep(-0.35, 0.65), 7);
  windowAt(S, 7, 0.2, 0.2, -0.74, 0.58, 0.505); windowAt(S, 7, 0.24, 0.2, 0.905, 0.56, -0.3, PI / 2);
  doorway(S, 6, 7, D, 0.5, { lean: [0.2, 0.56] });
}
// (build 62) wear: 0 taut, 1 sagging (the cloth lower and slack, the pole leaning), 2 sagging and patched, 3 worn through
// (the cloth greyed and torn)
function tent(S, color, wear = 0) {
  if (wear === 3) color = new THREE.Color(color).lerp(new THREE.Color('#6a6a66'), 0.5).getStyle();
  marker(S, 0.9, 0.9, 0, 1);
  // half pitched: the pole up, pegs driven, the cloth still in its roll
  const pegs = new THREE.Group(); for (const [x, z] of [[-0.88, -0.88], [0.88, -0.88], [0.88, 0.88], [-0.88, 0.88]]) pegs.add(at(box(0.06, 0.16, 0.06, P.timberLight), x, 0.08, z));
  S.add(set(at(cyl(0.03, 0.03, 1.8, '#5b4134', 5), 0, 0.9, 0), pegs, scaled(at(blob(0.32, color, 4, 1, 0.3), 0.4, 0.11, 0.25), 1.4, 0.36, 0.9), at(box(0.5, 0.03, 0.03, ROPE), 0.4, 0.2, 0.25, 0, 0.5, 0)), 1, 'half');
  const kids = [...makeTent(color).object.children];
  if (wear) { const [cloth, door, pole, flag] = kids; cloth.scale.set(1.05, 0.86, 1.05); cloth.position.y = 0.775 * 0.86; door.scale.set(1, 0.9, 1); door.position.y = 0.47 * 0.9; pole.position.y = 1.65 - 0.2; pole.rotation.z = 0.12; flag.position.y = 1.72 - 0.22; flag.position.x = 0.07; flag.rotation.z = 0.5; }
  for (const k of kids) S.add(k, 1, 'whole');
  // patches on the sloping cloth (the pyramid's faces lean in about 0.52 rad from upright), and in a worn one, holes
  // (a face on x is a thin box across x, tipped about z; one on z, across z and tipped about x)
  const onFace = (w, h, col, x, y, z, rx, rz) => at(rz ? box(0.04, h, w, col) : box(w, h, 0.04, col), x, y, z, rx, 0, rz);
  if (wear >= 2) for (const [x, z, rx, rz] of [[0.61, 0.12, 0, 0.52], [-0.1, -0.61, 0.52, 0]]) S.add(onFace(0.26, 0.3, wear === 3 ? '#7a6a52' : '#a0885e', x, 0.52, z, rx, rz), 1, 'whole');
  if (wear === 3) for (const [x, z, rx, rz] of [[-0.68, 0.2, 0, -0.52], [0.25, -0.68, 0.52, 0]]) S.add(onFace(0.16, 0.2, '#1d1a17', x, 0.4, z, rx, rz), 1, 'whole');
  // laced shut: the flap over the dark of the doorway
  S.add(set(at(part(new THREE.ConeGeometry(0.44, 0.97, 3, 1), new THREE.Color(color).multiplyScalar(0.86)), 0, 0.485, 0.735, 0, PI, 0), at(box(0.03, 0.8, 0.02, '#4a3f36'), 0, 0.42, 0.955, -0.39, 0, 0)), 1, 'whole shut');
}

// --- everything else that is built ----------------------------------------------------------
function hearth(S) {
  marker(S, 0.45, 0.45, 0, 1);
  const stones = []; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; stones.push([Math.cos(a) * 0.42, Math.sin(a) * 0.42, i]); }
  for (const [x, z, i] of farFirst(stones)) S.add(at(blob(0.13, i % 2 ? P.stone : P.stoneDark, i, 0, 0.35), x, 0.08, z), 1);
  // stones still to be set, and the first wood, lying behind
  S.add(set(at(blob(0.12, P.stone, 9, 0, 0.35), -0.72, 0.07, -0.5), at(blob(0.11, P.stoneDark, 12, 0, 0.35), -0.52, 0.06, -0.72), at(blob(0.1, P.stone, 15, 0, 0.35), -0.6, 0.17, -0.58)), 1, 'half');
  S.add(at(cyl(0.3, 0.3, 0.025, '#2a2428', 9), 0, 0.0125, 0), 1, 'whole');
  for (const r of [0.5, -0.6]) { const log = cyl(0.05, 0.05, 0.6, P.bark, 6); log.rotation.order = 'YXZ'; log.rotation.set(PI / 2, r * 2, r); log.position.y = 0.08; S.add(log, 1, 'whole'); }
}
function store(S) {
  const cz = -0.05, D = [0, 0.7, 0.95], Y = 0.155, post = (x, z) => at(box(0.08, 1.05, 0.08, P.timber), x, 0.68, z);
  marker(S, 1.35, 0.85, cz); floor(S, 2.7, 1.7, cz);
  S.add(at(box(2.7, 0.16, 0.85, P.stoneDark), 0, 0.08, cz - 0.425), 2); S.add(at(box(2.7, 0.16, 0.85, P.stoneDark), 0, 0.08, cz + 0.425), 2);
  // the frame: back posts, then the sides, then the studs of the front (none where the door will hang)
  S.add(set(...[-1.25, -0.42, 0.42, 1.25].map((x) => post(x, -0.8))), 3);
  S.add(set(at(box(2.58, 0.07, 0.08, P.timber), 0, 1.15, -0.8), post(-1.25, cz), post(1.25, cz)), 3);
  S.add(set(...[0, 1, 2, 4, 5, 6].map((i) => at(box(0.07, 1.05, 0.05, P.timber), -1.3 + i * 0.433, 0.68, 0.76))), 3);
  S.add(set(at(box(2.66, 0.07, 0.05, P.timber), 0, 1.15, 0.76), at(box(0.08, 0.07, 1.5, P.timber), -1.25, 1.15, cz), at(box(0.08, 0.07, 1.5, P.timber), 1.25, 1.15, cz)), 3);
  S.add(at(box(2.42, 0.03, 1.42, P.timberLight), 0, Y + 0.02, cz), 4);
  walls(S, 4, solid(P.timberLight), 0.1, 1.3, 0.8, 1.05, cz, D, { y0: Y });
  S.add(at(box(0.8, 0.07, 0.08, P.timberDark), 0, 1.13, 0.78), 4, 'whole');
  roofFrame(S, 5, [-1.38, -0.69, 0, 0.69, 1.38], 2.9, 2.0, 1.1, 1.2, cz);
  roofing(S, 6, { cz, xv: 1.45, ze: 1.0, ye: 1.2, yr: 2.3, t: 0.07, pitch: 0.12, shingle: 0.24, tones: roofTones(SHINGLE, true), infill: { x: 1.3, z: 0.8, y: 1.2, color: P.timberLight, post: P.timber } });
  {
    // the joints between the boards, and a dark sill along the footings
    const j = createHeap(), H = 1.05; for (let x = -1.2; x < 1.25; x += 0.2) if (Math.abs(x) > 0.42) block(j, x, Y + H / 2, cz + 0.805, 0.022, H, 0.012, P.timberDark);
    for (let z = cz - 0.68; z < cz + 0.75; z += 0.2) block(j, 1.305, Y + H / 2, z, 0.012, H, 0.022, P.timberDark);
    block(j, 0, Y + 0.03, cz + 0.81, 2.6, 0.06, 0.03, P.timberDark); block(j, 1.31, Y + 0.03, cz, 0.03, 0.06, 1.6, P.timberDark);
    S.add(j.seen(), 4, 'whole');
  }
  doorway(S, 6, 4, D, 0.75, { t: 0.1, y0: Y });
  const goods = new THREE.Group();
  for (const [x, z, c] of [[0.75, 1.0, '#c9b48a'], [1.0, 0.95, '#b59a6e'], [0.88, 1.0, '#d9c8a0']]) goods.add(scaled(at(blob(0.2, c, x * 9, 1, 0.2), x, c === '#d9c8a0' ? 0.42 : 0.17, z), 1, 0.85, 0.8));
  for (const [x, z] of [[-0.8, 0.98], [-1.12, 0.95]]) goods.add(at(cyl(0.17, 0.17, 0.42, P.timber, 9), x, 0.21, z), at(cyl(0.18, 0.18, 0.05, P.iron, 9, 'metal'), x, 0.32, z), at(cyl(0.18, 0.18, 0.05, P.iron, 9, 'metal'), x, 0.1, z));
  S.add(goods, 6, 'whole');
}
// (build 71) A settlement's ring, seven by five: a palisade of stakes in a trench, a moat with a fence on its inner bank and
// a bridge, or a dyke of dry stone; each with a gate in the middle of its front. The flock is folded inside.
function ring(S, kind) {
  const W = 3.3, D = 2.3, G = 0.7, runs = [[-W, -D, W, -D], [-W, -D, -W, D], [W, -D, W, D], [-W, D, -G, D], [G, D, W, D]];
  const along = (step) => { const out = []; for (const [x0, z0, x1, z1] of runs) { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / step)); for (let i = 0; i <= n; i++) out.push([x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, i]); } return out; };
  const bar = (w, h, d, c, y, [x0, z0, x1, z1], off = 0) => { const l = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0), nx = Math.sign((x0 + x1) / 2) * (z0 === z1 ? 0 : 1), nz = Math.sign((z0 + z1) / 2) * (z0 === z1 ? 1 : 0); return at(box(l + w, h, d, c), (x0 + x1) / 2 + nx * off, y, (z0 + z1) / 2 + nz * off, 0, a, 0); };
  marker(S, W, D, 0, 2);
  if (kind === 'palisade') {
    for (const r of runs) S.add(bar(0.3, 0.03, 0.3, EARTH, 0.015, r), 1);
    S.add(set(...[0, 1, 2, 3].map((i) => at(box(1.6, 0.12, 0.12, P.timber), -1.2 + i * 0.14, 0.07 + (i % 2) * 0.1, 0.2 + i * 0.16, 0, 0.5, 0))), 2, '', 3);
    for (const [x, z, i] of along(0.3)) S.add(at(box(0.13, 0.95 + (i % 3) * 0.07, 0.13, i % 2 ? P.timber : P.timberDark), x, 0.5, z), 3);
  } else if (kind === 'moat') {
    for (const r of runs) S.add(bar(1.0, 0.03, 1.0, EARTH, 0.015, r, 0.55), 1, '', 2);
    for (const r of runs) S.add(bar(0.95, 0.05, 0.95, '#4f86c6', 0.03, r, 0.55), 2);
    S.add(at(box(2 * G, 0.05, 0.95, '#4f86c6'), 0, 0.03, D + 0.55), 2);
    for (const [x, z] of along(0.55)) S.add(at(box(0.08, 0.6, 0.08, P.timber), x, 0.3, z), 3);
    for (const r of runs) S.add(set(bar(0, 0.06, 0.05, P.timberLight, 0.26, r), bar(0, 0.06, 0.05, P.timberLight, 0.5, r)), 3);
    S.add(at(box(2 * G - 0.1, 0.08, 1.2, P.timberLight), 0, 0.1, D + 0.55), 4);
  } else {
    for (const r of runs) S.add(bar(0.4, 0.03, 0.4, EARTH, 0.015, r), 1, '', 2);
    for (const r of runs) S.add(bar(0.34, 0.34, 0.34, '#8d919a', 0.17, r), 2);
    for (const r of runs) S.add(bar(0.3, 0.32, 0.3, '#a4a8b0', 0.5, r), 3);
    for (const [x, z, i] of along(0.45)) if (i % 2) S.add(at(box(0.2, 0.1, 0.32, '#7d828c'), x, 0.71, z), 4);
  }
  for (const s of [-1, 1]) S.add(at(box(0.16, 1.15, 0.16, P.timberDark), s * G, 0.58, D), 4);
  S.add(set(at(box(2 * G - 0.2, 0.07, 0.06, P.timberLight), 0, 0.3, D), at(box(2 * G - 0.2, 0.07, 0.06, P.timberLight), 0, 0.62, D), at(box(2 * G, 0.06, 0.05, P.timber), 0, 0.46, D + 0.04, 0, 0, 0.28), at(box(2 * G + 0.3, 0.09, 0.09, P.timberDark), 0, 0.82, D + 0.07)), 4);
  S.add(at(box(0.9, 0.22, 0.34, P.timberDark), -2.4, 0.11, -1.6), 5); S.add(at(box(0.8, 0.03, 0.26, '#3f6b9e'), -2.4, 0.22, -1.6), 5, 'whole');
  S.add(scaled(at(blob(0.34, P.grain, 8, 1, 0.25), 2.3, 0.18, -1.5), 1.2, 0.7, 1), 5, 'whole');
}
function pen(S) {
  const W = 1.9, D = 1.4, runs = [[-W, -D, W, -D], [-W, -D, -W, D], [W, -D, W, D], [-W, D, -0.6, D], [0.6, D, W, D]], spots = [];
  marker(S, W, D, 0, 3);
  for (const [x0, z0, x1, z1] of runs) { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.8)); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; if (!spots.some((s) => Math.abs(s[0] - x) < 0.01 && Math.abs(s[1] - z) < 0.01)) spots.push([x, z]); } }
  farFirst(spots);
  for (const [x, z] of spots) if (Math.abs(Math.abs(x) - W) > 0.01 || Math.abs(Math.abs(z) - D) > 0.01) S.add(at(box(0.06, 0.26, 0.06, P.timberLight), x, 0.13, z), 1, '', 2);      // a peg where each post will stand
  for (const [x, z] of spots) S.add(at(box(0.09, 0.62, 0.09, P.timber), x, 0.31, z), 2);
  for (const [x0, z0, x1, z1] of runs) S.add(set(...[0.24, 0.48].map((y) => at(box(Math.hypot(x1 - x0, z1 - z0), 0.06, 0.05, P.timberLight), (x0 + x1) / 2, y, (z0 + z1) / 2, 0, Math.atan2(-(z1 - z0), x1 - x0), 0))), 3);
  const gate = new THREE.Group(); gate.position.set(0.6, 0, D); gate.rotation.y = -1.1;
  gate.add(at(box(1.1, 0.06, 0.05, P.timberLight), -0.55, 0.22, 0), at(box(1.1, 0.06, 0.05, P.timberLight), -0.55, 0.46, 0), at(box(0.07, 0.56, 0.07, P.timber), -1.1, 0.28, 0), at(box(1.2, 0.05, 0.04, P.timber), -0.55, 0.34, 0, 0, 0, 0.22));
  S.add(gate, 4); S.add(at(box(0.7, 0.2, 0.3, P.timberDark), -1.45, 0.1, -1.05), 4);
  S.add(at(box(0.62, 0.03, 0.22, '#3f6b9e'), -1.45, 0.2, -1.05), 4, 'whole'); S.add(scaled(at(blob(0.3, P.grain, 8, 1, 0.25), 1.4, 0.16, -1.0), 1.2, 0.7, 1), 4, 'whole');
}
function well(S) {
  marker(S, 0.45, 0.45, 0, 3);
  S.add(at(cyl(0.38, 0.38, 0.02, EARTH, 10), 0, 0.01, 0), 1, '', 3); S.add(set(at(box(0.05, 0.34, 0.05, P.timberLight), 0, 0.17, 0), at(box(0.14, 0.1, 0.02, '#c9453d'), 0.07, 0.29, 0)), 1, 'leaves', 2);
  // digging: the hole deepens and the spoil heap grows beside it; a ladder stands in the shaft until it is lined
  S.add(at(cyl(0.2, 0.2, 0.03, DUG, 10), 0, 0.016, 0), 2, 'half'); S.add(scaled(at(blob(0.2, '#6a5040', 5, 1, 0.3), 0.6, 0.07, -0.25), 1.1, 0.6, 1), 2, 'early', 4);
  S.add(at(cyl(0.3, 0.3, 0.03, DUG, 10), 0, 0.016, 0), 2, 'whole');
  S.add(set(scaled(at(blob(0.24, EARTH, 2, 1, 0.3), 0.68, 0.1, -0.02), 1.1, 0.7, 1), scaled(at(blob(0.18, '#6a5040', 7, 1, 0.3), 0.6, 0.22, -0.16), 1, 0.7, 1)), 2, 'whole', 4);
  S.add(set(pole(-0.2, 0, -0.05, -0.24, 0.62, -0.2, 0.022, P.timberLight), pole(-0.02, 0, -0.2, -0.06, 0.62, -0.35, 0.022, P.timberLight), ...[0.14, 0.32, 0.5].map((y) => pole(-0.21, y, -0.05 - y * 0.24, -0.03, y, -0.2 - y * 0.24, 0.018, P.timberLight))), 2, 'whole', 3);
  const ring = []; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; ring.push([Math.cos(a) * 0.36, Math.sin(a) * 0.36, a, i]); }
  for (const [x, z, a, i] of farFirst(ring)) S.add(at(box(0.26, 0.42, 0.14, i % 2 ? P.stone : P.stoneDark), x, 0.21, z, 0, -a + PI / 2, 0), 3);
  S.add(at(cyl(0.3, 0.3, 0.02, '#24405a', 9), 0, 0.3, 0), 3, 'whole');
  for (const x of [-0.42, 0.42]) S.add(at(box(0.07, 1.25, 0.07, P.timber), x, 0.62, 0), 4);
  S.add(at(cyl(0.04, 0.04, 0.9, P.timberDark, 6), 0, 1.02, 0, 0, 0, PI / 2), 4);
  S.add(set(at(box(0.02, 0.4, 0.02, ROPE), 0.1, 0.82, 0), at(cyl(0.09, 0.07, 0.14, P.timberLight, 7), 0.1, 0.6, 0)), 4);
  S.add(at(gable(1.1, 0.8, 0.34, SHINGLE), 0, 1.22, 0), 4, 'whole');
  S.add(seenOnly(set(at(box(1.14, 0.05, 0.1, P.timberDark), 0, 1.565, 0), at(box(1.13, 0.03, 0.05, P.timberDark), 0, 1.39, 0.205, -0.7, 0, 0))), 4, 'whole');
  if (S.look.snow) S.add(at(gable(1.06, 0.66, 0.28, P.snow), 0, 1.3, 0), 4, 'whole');
}
function oven(S) {
  marker(S, 0.48, 0.48); disc(S, 0.47);
  const dome = (color, from, len) => scaled(at(part(new THREE.SphereGeometry(0.4, 9, 6, 0, TAU, from, len), color), 0, 0.2, 0), 1, 1.15, 1), flue = (color) => at(cyl(0.07, 0.09, 0.22, color, 6), 0, 0.72, -0.1);
  S.add(at(cyl(0.45, 0.46, 0.1, P.stoneDark, 9), 0, 0.05, 0), 2, 'half'); S.add(at(cyl(0.44, 0.46, 0.22, P.stoneDark, 9), 0, 0.11, 0), 2, 'whole');
  // the dome goes up in wet clay, darker than it will fire
  S.add(dome(WETCLAY, PI / 4, PI / 4), 3, 'half'); S.add(set(dome(WETCLAY, 0, PI / 2), flue(WETCLAY)), 3, 'whole leaves', 4);
  S.add(at(box(0.24, 0.2, 0.06, '#1c1a1e'), 0, 0.33, 0.37), 3, 'whole');
  // a small fire dries it from the top down, its firewood lying by; then it is fired pale and hard
  S.add(set(dome(P.clay, 0, PI / 4), dome(WETCLAY, PI / 4, PI / 4), flue(P.clay), at(box(0.12, 0.07, 0.05, P.ember, 'glow'), 0, 0.29, 0.4),
    pole(0.5, 0.04, 0.3, 0.8, 0.04, 0.1, 0.04, P.bark), pole(0.54, 0.04, 0.38, 0.82, 0.04, 0.18, 0.04, P.timber), pole(0.52, 0.11, 0.35, 0.8, 0.11, 0.14, 0.04, P.bark)), 4, 'half');
  S.add(set(dome(P.clay, 0, PI / 2), flue(P.clay)), 4, 'whole');
  S.add(set(at(box(0.17, 0.12, 0.05, P.ember, 'glow'), 0, 0.31, 0.4), at(box(0.09, 0.06, 0.04, P.flame, 'glow'), 0, 0.29, 0.42)), 4, 'whole');
}
function smithy(S) {
  marker(S, 0.88, 0.86, -0.02); floor(S, 1.7, 1.76, -0.02);
  // the forge: walls of stone and the chimney, half up and then whole
  S.add(set(at(box(1.7, 0.5, 1.2, P.stone), 0, 0.25, -0.3), at(box(1.34, 0.02, 0.84, '#3d4049'), 0, 0.5, -0.3), at(box(0.42, 0.36, 0.42, P.stoneDark), 0.55, 0.62, -0.55), at(box(0.5, 0.28, 0.08, '#1c1a1e'), -0.3, 0.3, 0.31)), 2, 'half');
  const courses = new THREE.Group(); for (let i = 0; i < 7; i++) courses.add(at(box(0.36, 0.2, 0.04, P.stoneDark), -0.65 + (i % 4) * 0.44 + (i > 3 ? 0.2 : 0), 0.3 + (i > 3 ? 0.4 : 0), 0.31));
  S.add(set(at(box(1.7, 1.0, 1.2, P.stone), 0, 0.5, -0.3), at(box(1.34, 0.02, 0.84, '#3d4049'), 0, 1.0, -0.3), courses, at(box(0.42, 1.5, 0.42, P.stoneDark), 0.55, 1.35, -0.55), at(box(0.5, 0.1, 0.5, P.stone), 0.55, 2.12, -0.55), at(box(0.5, 0.42, 0.08, '#1c1a1e'), -0.3, 0.42, 0.31)), 2, 'whole');
  // the frame: roof timbers on the stone walls, then the posts and beam of the porch
  const side = (s) => set(...[-0.9, 0, 0.9].map((x) => beam(x, 1.02, -0.3 + s * 0.6, x, 1.46, -0.3, 0.06, P.timberLight)));
  S.add(set(at(box(0.07, 0.44, 0.07, P.timber), -0.9, 1.22, -0.3), at(box(0.07, 0.44, 0.07, P.timber), 0.9, 1.22, -0.3), at(box(1.86, 0.07, 0.07, P.timber), 0, 1.44, -0.3)), 3); S.add(side(-1), 3); S.add(side(1), 3);
  S.add(set(at(box(0.08, 1.0, 0.08, P.timber), -0.82, 0.5, 0.82), at(box(0.08, 1.0, 0.08, P.timber), 0.82, 0.5, 0.82)), 3); S.add(at(box(1.72, 0.06, 0.06, P.timber), 0, 0.92, 0.82), 3);
  roofing(S, 4, { cz: -0.3, xv: 0.95, ze: 0.75, ye: 1.0, yr: 1.6, t: 0.07, pitch: 0.12, shingle: 0.22, tones: roofTones(SMITHY_ROOF, true), infill: { x: 0.85, z: 0.6, y: 1.0, color: P.timber } });
  S.add(at(box(1.8, 0.06, 0.7, SMITHY_ROOF), 0, 1.02, 0.6, 0.16, 0, 0), 4, 'whole');
  if (S.look.snow) S.add(at(box(1.72, 0.04, 0.6, P.snow), 0, 1.07, 0.62, 0.16, 0, 0), 4, 'whole');
  S.add(set(at(cyl(0.16, 0.18, 0.36, P.timber, 8), 0.45, 0.18, 0.72), at(box(0.36, 0.12, 0.16, P.iron, 'metal'), 0.45, 0.42, 0.72), at(box(0.14, 0.08, 0.12, P.iron, 'metal'), 0.68, 0.43, 0.72)), 5);
  S.add(set(at(cyl(0.15, 0.13, 0.3, P.timberDark, 8), -0.72, 0.15, 0.78), at(cyl(0.13, 0.13, 0.02, '#3f6b9e', 8), -0.72, 0.3, 0.78)), 5);
  S.add(set(at(box(0.36, 0.26, 0.06, P.ember, 'glow'), -0.3, 0.38, 0.35), at(box(0.2, 0.12, 0.05, P.flame, 'glow'), -0.3, 0.33, 0.38)), 5, 'whole');
}
function loom(S) {
  const post = (x, z) => at(box(0.09, 1.3, 0.09, P.timber), x, 0.65, z);
  marker(S, 0.9, 0.78); floor(S, 1.7, 1.4);
  S.add(post(-0.85, -0.7), 2); S.add(post(0.85, -0.7), 2); S.add(at(box(1.7, 0.07, 0.07, P.timber), 0, 1.25, -0.7), 2); S.add(post(-0.85, 0.7), 2);
  S.add(post(0.85, 0.7), 2); S.add(set(at(box(0.07, 0.07, 1.4, P.timber), -0.85, 1.25, 0), at(box(0.07, 0.07, 1.4, P.timber), 0.85, 1.25, 0)), 2); S.add(at(box(1.7, 0.07, 0.07, P.timber), 0, 1.25, 0.7), 2);
  S.add(at(weave(1.8, 0.88, 0.04), 0, 0.44, -0.72), 3, 'half'); S.add(at(box(1.8, 0.9, 0.06, P.wattle), 0, 0.45, -0.72), 3, 'whole');
  roofFrame(S, 4, [-0.92, 0, 0.92], 2.0, 1.8, 0.7, 1.3, 0, 'early');
  roofing(S, 4, { xv: 1.0, ze: 0.9, ye: 1.3, yr: 2.0, tones: roofTones(P.thatch) });
  // the loom itself: uprights, beams, then the web and the cloth
  S.add(set(at(box(0.07, 1.0, 0.07, P.timberLight), -0.57, 0.5, -0.1, -0.18, 0, 0), at(box(0.07, 1.0, 0.07, P.timberLight), 0.07, 0.5, -0.1, -0.18, 0, 0)), 5, 'early');
  S.add(set(at(box(0.78, 0.07, 0.07, P.timberLight), -0.25, 0.98, -0.19), at(box(0.78, 0.07, 0.07, P.timberLight), -0.25, 0.2, -0.04)), 5, 'early');
  S.add(set(at(box(0.9, 0.07, 0.07, CUT), 0.3, 0.05, 0.4, 0, 0.3, 0), at(box(0.8, 0.07, 0.07, CUT), 0.36, 0.05, 0.56, 0, -0.15, 0), at(box(0.7, 0.07, 0.07, P.timberLight), 0.3, 0.12, 0.48, 0, 1.2, 0)), 5, 'half');        // timbers still to be fitted
  S.add(set(at(box(0.56, 0.74, 0.02, '#e9e2cf'), -0.25, 0.58, -0.1, -0.18, 0, 0), at(box(0.56, 0.26, 0.03, P.cloth[1]), -0.25, 0.34, -0.045, -0.18, 0, 0)), 5, 'whole');
  const line = set(at(box(1.7, 0.03, 0.03, ROPE), 0, 1.22, 0.7)); P.cloth.slice(0, 3).forEach((c, i) => line.add(at(box(0.32, 0.5 + (i % 2) * 0.12, 0.03, c), -0.45 + i * 0.45, 0.95 - (i % 2) * 0.06, 0.7)));
  S.add(line, 5, 'whole'); S.add(set(at(blob(0.16, '#e9e2cf', 3, 1, 0.2), 0.55, 0.14, 0.1), at(blob(0.13, '#d9c8a0', 5, 1, 0.2), 0.72, 0.11, -0.12)), 5, 'whole');
}
// Stand a thing up from its foot, leaning `lean` radians off upright toward [dx, dz]. Things lean toward -X or -Z: up the screen, where a lying stone reads as lying.
function tipped(thing, lean, [dx, dz], x = 0, y = 0, z = 0) { const g = set(thing); g.quaternion.setFromUnitVectors(UP, new THREE.Vector3(dx * Math.sin(lean), Math.cos(lean), dz * Math.sin(lean))); g.position.set(x, y, z); return g; }
// (build 62) The shrine of props.js shrineParts, as it goes up: the place cleared; the base stones laid, the back row
// first, the rest waiting in a heap beside it; the altar stone levered up onto its edge with a rope on it, then standing;
// then the offerings, the greens first, and last the bread, the bowl and the candles lit.
function shrine(S) {
  const { base, altar, greens, gifts, flames } = shrineParts({ snow: S.look.snow }), { altarY, altarZ } = SHRINE;
  marker(S, 0.6, 0.6); disc(S, 0.74, 1, S.look.snow ? P.snow : EARTH);
  const [back, rest] = base.children;
  S.add(set(...[[-0.95, 0.06, 0.15, 0.15, 1], [-0.78, 0.06, 0.34, 0.14, 2], [-0.9, 0.17, 0.27, 0.13, 3], [-1.0, 0.05, -0.12, 0.13, 4]].map(([x, y, z, r, i]) => scaled(at(blob(r, i % 2 ? P.stone : P.stoneDark, i + 7, 0, 0.3), x, y, z), 1.2, 0.8, 1))), 2, 'half');        // stones waiting
  S.add(back, 2, 'early'); S.add(rest, 2, 'whole');
  // the altar stone levered up onto its edge, a rope from its top
  const lying = new THREE.Group(), body = altar.clone(); body.position.set(0, -altarY, -altarZ); lying.add(body);
  S.add(set(tipped(lying, 0.85, [-1, 0], -0.3, altarY, altarZ), pole(0.5, 0.02, altarZ + 0.05, -0.15, 0.32, altarZ + 0.05, 0.035, P.timberLight), at(blob(0.08, P.stoneDark, 9, 0, 0.3), 0.22, 0.06, altarZ + 0.05),
    pole(-0.62, 0.55, altarZ, -1.3, 0.02, altarZ + 0.9, 0.02, ROPE)), 3, 'half');
  S.add(altar, 3, 'whole');
  S.add(greens, 4, 'early'); S.add(set(gifts, flames), 4, 'whole');
}
function tower(S) {
  marker(S, 0.5, 0.5);
  const legs = farFirst([[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]);
  for (const [x, z] of legs) S.add(set(at(box(0.3, 0.04, 0.3, EARTH), x, 0.02, z), at(box(0.17, 0.045, 0.17, DUG), x, 0.0225, z)), 1, '', 3);          // a pit for each leg
  for (const [x, z] of legs) S.add(at(box(0.1, 2.7, 0.1, P.timber), x, 1.35, z, -z * 0.1, 0, x * 0.1), 2);
  for (const y of [0.9, 1.8]) { S.add(at(box(0.95, 0.07, 0.06, P.timberDark), 0, y, -0.4), 3); S.add(at(box(0.06, 0.07, 0.95, P.timberDark), -0.4, y, 0), 3); S.add(at(box(0.06, 0.07, 0.95, P.timberDark), 0.4, y, 0), 3); S.add(at(box(0.95, 0.07, 0.06, P.timberDark), 0, y, 0.4), 3); }
  S.add(at(box(1.25, 0.06, 0.05, P.timberDark), 0, 1.35, 0.42, 0, 0, 0.78), 3);
  S.add(set(...[0, 1, 2, 3, 4, 5].map((i) => at(box(0.3, 0.05, 0.05, P.timberLight), -0.52, 0.3 + i * 0.4, 0.5))), 3);
  S.add(at(box(1.3, 0.1, 1.3, P.timberLight), 0, 2.72, 0), 4);
  S.add(at(box(1.3, 0.34, 0.06, P.timber), 0, 2.94, -0.62), 4); S.add(at(box(0.06, 0.34, 1.3, P.timber), -0.62, 2.94, 0), 4);
  S.add(at(box(0.06, 0.34, 1.3, P.timber), 0.62, 2.94, 0), 4); S.add(at(box(1.3, 0.34, 0.06, P.timber), 0, 2.94, 0.62), 4);
  S.add(set(...[[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]].map(([x, z]) => at(box(0.07, 0.85, 0.07, P.timber), x, 3.17, z))), 5, 'early');
  S.add(at(cyl(0.16, 0.1, 0.16, P.iron, 7, 'metal'), 0, 2.9, 0), 5, 'early');
  S.add(at(cone(1.05, 0.45, SHINGLE, 4), 0, 3.8, 0, 0, PI / 4, 0), 5, 'whole');
  if (S.look.snow) S.add(at(cone(0.86, 0.37, P.snow, 4), 0, 3.865, 0, 0, PI / 4, 0), 5, 'whole');
  S.add(set(at(cone(0.13, 0.32, P.ember, 6, 'glow'), 0, 3.1, 0), at(cone(0.07, 0.2, P.flame, 5, 'glow'), 0, 3.06, 0)), 5, 'whole');
}
// (build 62) The standing stone of props.js menhir: dragged in on rollers, raised on props, its foot packed with stones,
// and then the earth heaped about it, and its marks cut and its band of ochre rubbed on.
function monument(S) {
  const RED = '#c9453d', BACK = [0, -1], { body, marks, bed } = menhir({ snow: S.look.snow }), great = () => set(body.clone());     // its foot at y = 0
  const roller = (z) => pole(-0.45, 0.07, z, 0.45, 0.07, z, 0.07, P.bark, 6);
  marker(S, 0.55, 0.55, 0, 2, 'leaves'); disc(S, 0.62, 1, S.look.snow ? P.snow : EARTH);
  S.add(set(at(box(0.05, 0.5, 0.05, P.timberLight), 0, 0.25, 0), at(box(0.2, 0.12, 0.02, RED), 0.1, 0.44, 0)), 1, 'whole', 2);
  // dragged in on rollers from behind, foot first, and left lying with its foot over the spot
  S.add(set(tipped(great(), 1.632, BACK, 0, 0.38, -0.3), ...[-0.7, -1.4, -2.1, -2.75].map(roller), roller(0.45), pole(-0.15, 0.3, -0.3, -0.3, 0.03, 1.0, 0.02, ROPE), pole(0.15, 0.3, -0.3, 0.3, 0.03, 1.0, 0.02, ROPE)), 2, 'half');
  S.add(set(tipped(great(), 1.632, BACK, 0, 0.38, 0.2), ...[-0.2, -0.9, -1.6, -2.3].map(roller)), 2, 'whole leaves', 3);
  // tipped up over its foot, on two props, steadied by two ropes
  S.add(set(tipped(great(), 0.8, BACK, 0, 0.12, 0.05), ...[-1.6, -2.3].map(roller), pole(-0.7, 0, -1.95, -0.1, 1.05, -1.3, 0.04, P.timberLight), pole(0.7, 0, -1.95, 0.1, 1.05, -1.3, 0.04, P.timberLight),
    pole(0, 1.9, -1.75, -1.5, 0.02, -0.6, 0.02, ROPE), pole(0, 1.9, -1.75, 1.0, 0.02, -1.8, 0.02, ROPE)), 3, 'half');
  S.add(great(), 3, 'whole');
  S.add(at(cyl(0.5, 0.62, 0.17, EARTH, 8), 0, 0.085, 0), 3, 'whole', 4);
  S.add(set(pole(-0.6, 0, -0.95, -0.1, 1.45, -0.3, 0.04, P.timberLight), pole(0.6, 0, -0.95, 0.1, 1.45, -0.3, 0.04, P.timberLight)), 3, 'whole', 4);
  // stones packed round the foot, then the earth heaped over them, and the marks and the paint
  const pack = []; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.2; pack.push([Math.cos(a) * 0.52, Math.sin(a) * 0.45, i]); }
  for (const [x, z, i] of farFirst(pack)) S.add(at(blob(0.13, i % 2 ? P.stone : P.stoneDark, i + 3, 0, 0.3), x, 0.12, z), 4, '', 4);
  S.add(set(bed, marks), 4, 'whole');
}

// (build 54) One tile of a plank bridge, along x: stakes and a rope across the water where it will go, stone piers set in
// the riverbed on either side, two beams laid over them, the deck planked across, posts and a handrail. A bridge is drawn
// as a row of these, one to a tile of water, turned to run the way the bridge runs (statics.js).
function bridge(S) {
  S.add(set(at(box(0.07, 0.5, 0.07, P.timberLight), -0.45, 0.1, -0.5), at(box(0.07, 0.5, 0.07, P.timberLight), -0.45, 0.1, 0.5), at(box(0.07, 0.5, 0.07, P.timberLight), 0.45, 0.1, -0.5), at(box(0.07, 0.5, 0.07, P.timberLight), 0.45, 0.1, 0.5),
    at(box(0.98, 0.03, 0.03, ROPE), 0, 0.3, -0.5), at(box(0.98, 0.03, 0.03, ROPE), 0, 0.3, 0.5)), 0, '', 3);
  for (const z of [-0.42, 0.42]) S.add(set(at(blob(0.2, P.stoneDark, 3 + (z > 0 ? 1 : 0), 0, 0.3), 0, 0.02, z), at(blob(0.15, P.stone, 5, 0, 0.3), 0.08, 0.2, z), at(cyl(0.11, 0.13, 0.3, P.stone, 6), 0, 0.22, z)), 2);
  for (const z of farFirst([[0, -0.36], [0, 0.36]]).map((q) => q[1])) S.add(at(box(1.02, 0.12, 0.12, P.timberDark), 0, 0.38, z), 3);
  for (let i = 0; i < 5; i++) S.add(at(box(0.18, 0.05, 1.0, i % 2 ? P.timberLight : P.timber), -0.4 + i * 0.2, 0.465, 0), 4);
  for (const z of [-0.47, 0.47]) S.add(set(at(box(0.07, 0.45, 0.07, P.timber), -0.45, 0.7, z), at(box(0.07, 0.45, 0.07, P.timber), 0.45, 0.7, z), at(box(1.0, 0.06, 0.06, P.timberLight), 0, 0.9, z)), 5);
}
// (build 65, the second land) The first common works. A granary: nine staddle stones, a floor of beams on them, a
// boarded frame and a steep thatch, the first sacks tipped in at its door; a ladder up to it, its door off the ground.
function granary(S) {
  const cz = 0, Y = 0.5, H = 1.0;
  marker(S, 1.3, 1.3, cz, 2); floor(S, 2.6, 2.6, cz);
  const st = []; for (const x of [-1.0, 0, 1.0]) for (const z of [-1.0, 0, 1.0]) st.push([x, z]);
  for (const [x, z] of farFirst(st)) S.add(set(at(cyl(0.09, 0.13, 0.38, P.stone, 6), x, 0.19, z), at(cyl(0.2, 0.17, 0.1, P.stoneDark, 7), x, 0.42, z)), 2);
  for (const z of [-1.0, 0, 1.0]) S.add(at(box(2.4, 0.1, 0.12, P.timberDark), 0, Y - 0.02, z), 3);
  for (let i = 0; i < 6; i++) S.add(at(box(0.4, 0.04, 2.4, i % 2 ? P.timberLight : P.timber), -1.0 + i * 0.4, Y + 0.05, 0), 3, 'whole');
  for (const [x, z] of farFirst([[-1.15, -1.15], [1.15, -1.15], [-1.15, 1.15], [1.15, 1.15], [0, -1.15], [0, 1.15]])) S.add(at(box(0.09, H, 0.09, P.timber), x, Y + H / 2, z), 4);
  S.add(set(at(box(2.4, 0.07, 0.08, P.timber), 0, Y + H, -1.15), at(box(2.4, 0.07, 0.08, P.timber), 0, Y + H, 1.15), at(box(0.08, 0.07, 2.4, P.timber), -1.15, Y + H, 0), at(box(0.08, 0.07, 2.4, P.timber), 1.15, Y + H, 0)), 4);
  // the boards: back and far side first, then the near side, then the front round a door
  S.add(at(box(2.36, H, 0.05, P.timberLight), 0, Y + H / 2, -1.17), 5); S.add(at(box(0.05, H, 2.36, P.timberLight), -1.17, Y + H / 2, 0), 5);
  S.add(at(box(0.05, H, 2.36, P.timberLight), 1.17, Y + H / 2, 0), 5);
  S.add(set(at(box(0.9, H, 0.05, P.timberLight), -0.73, Y + H / 2, 1.17), at(box(0.9, H, 0.05, P.timberLight), 0.73, Y + H / 2, 1.17), at(box(0.56, 0.2, 0.05, P.timberLight), 0, Y + H - 0.1, 1.17)), 5);
  S.add(at(box(0.5, 0.78, 0.04, P.door), 0, Y + 0.4, 1.19), 5, 'whole');
  { const j = createHeap(); for (let x = -1.0; x < 1.1; x += 0.22) if (Math.abs(x) > 0.3) block(j, x, Y + H / 2, 1.2, 0.02, H, 0.012, P.timberDark); for (let z = -1.0; z < 1.1; z += 0.22) block(j, 1.2, Y + H / 2, z, 0.012, H, 0.02, P.timberDark); S.add(j.seen(), 5, 'whole'); }
  // the thatch, steep and deep at the eaves, half then whole
  S.add(at(gable(2.7, 2.7, 0.6, P.thatch), 0, Y + H, 0), 6, 'half');
  S.add(set(at(gable(2.8, 2.9, 1.15, P.thatch), 0, Y + H - 0.05, 0), at(box(2.9, 0.08, 0.14, P.thatchDark), 0, Y + H + 1.1, 0)), 6, 'whole');
  if (S.look.snow) S.add(at(gable(2.7, 2.6, 1.0, P.snow), 0, Y + H + 0.12, 0), 6, 'whole');
  // the ladder to the door, and the first sacks of corn waiting at its foot
  S.add(set(pole(-0.22, 0, 1.75, -0.22, Y + 0.45, 1.22, 0.025, P.timberLight), pole(0.22, 0, 1.75, 0.22, Y + 0.45, 1.22, 0.025, P.timberLight), ...[0.15, 0.32, 0.5, 0.68].map((y) => at(box(0.44, 0.03, 0.03, P.timberLight), 0, y * 0.95, 1.75 - y * 0.55 / 0.95))), 5, 'whole');
  for (const [x, z, k] of [[0.62, 1.6, 1], [0.86, 1.52, 2], [-0.66, 1.58, 3]]) S.add(scaled(at(blob(0.18, k === 2 ? '#b59a6e' : '#c9b48a', k * 5, 1, 0.2), x, 0.15, z), 1, 1.1, 0.85), 7, k === 3 ? 'whole' : '');
  S.add(scaled(at(blob(0.12, P.grain, 4, 1, 0.3), -0.38, 0.06, 1.62), 1.3, 0.4, 1), 7, 'whole');
}
// A smokehouse by the water: a stone footing round its fire pit, a frame hung with racks, boarded walls and a shingled
// roof with a vent along its ridge; at the first smoking, fish on the racks and smoke out of the vent.
function smokehouse(S) {
  const Y = 0.2, H = 1.05;
  marker(S, 1.2, 1.2, 0, 2); floor(S, 2.4, 2.4, 0);
  S.add(set(at(box(2.3, Y, 0.18, P.stoneDark), 0, Y / 2, -1.06), at(box(0.18, Y, 2.3, P.stoneDark), -1.06, Y / 2, 0)), 2, 'half');
  S.add(set(at(box(2.3, Y, 0.18, P.stoneDark), 0, Y / 2, -1.06), at(box(0.18, Y, 2.3, P.stoneDark), -1.06, Y / 2, 0), at(box(0.18, Y, 2.3, P.stone), 1.06, Y / 2, 0), at(box(2.3, Y, 0.18, P.stone), 0, Y / 2, 1.06),
    at(cyl(0.34, 0.36, 0.12, P.stoneDark, 8), 0, 0.06, 0), at(cyl(0.24, 0.24, 0.02, '#1c1a1e', 8), 0, 0.13, 0)), 2, 'whole');
  for (const [x, z] of farFirst([[-1.06, -1.06], [1.06, -1.06], [-1.06, 1.06], [1.06, 1.06]])) S.add(at(box(0.1, H, 0.1, P.timber), x, Y + H / 2, z), 3);
  S.add(set(...[-0.5, 0, 0.5].map((z) => at(box(2.0, 0.04, 0.04, P.timberLight), 0, Y + H - 0.2, z)), at(box(2.2, 0.07, 0.08, P.timber), 0, Y + H, -1.06), at(box(2.2, 0.07, 0.08, P.timber), 0, Y + H, 1.06)), 3, 'whole');
  S.add(at(box(2.2, H, 0.05, P.timberLight), 0, Y + H / 2, -1.09), 4); S.add(at(box(0.05, H, 2.2, P.timberLight), -1.09, Y + H / 2, 0), 4);
  S.add(set(at(box(0.05, H, 2.2, P.timberLight), 1.09, Y + H / 2, 0), at(box(0.8, H, 0.05, P.timberLight), -0.7, Y + H / 2, 1.09), at(box(0.8, H, 0.05, P.timberLight), 0.7, Y + H / 2, 1.09)), 4);
  S.add(at(box(0.6, 0.9, 0.04, P.door), 0, Y + 0.45, 1.1), 4, 'whole');
  roofing(S, 5, { cz: 0, xv: 1.25, ze: 1.25, ye: Y + H, yr: Y + H + 0.85, t: 0.07, pitch: 0.12, shingle: 0.22, tones: roofTones(SHINGLE, true), infill: { x: 1.1, z: 1.1, y: Y + H, color: P.timberLight, post: P.timber } });
  S.add(set(at(box(0.7, 0.16, 0.3, P.timberDark), 0, Y + H + 0.95, 0), at(box(0.78, 0.04, 0.38, SHINGLE), 0, Y + H + 1.05, 0)), 5, 'whole');
  if (S.look.snow) S.add(at(gable(2.3, 2.2, 0.76, P.snow), 0, Y + H + 0.1, 0), 5, 'whole');
  // the first smoking: split fish on a rack at the door, the fire lit, the smoke going up through the vent
  S.add(set(at(box(1.0, 0.04, 0.04, P.timberLight), 0, 0.95, 1.5), at(box(0.04, 0.95, 0.04, P.timber), -0.5, 0.47, 1.5), at(box(0.04, 0.95, 0.04, P.timber), 0.5, 0.47, 1.5),
    ...[-0.35, -0.17, 0, 0.17, 0.35].map((x, i) => scaled(at(blob(0.06, i % 2 ? '#8d98a2' : '#a3aeb7', i + 2, 1, 0.2), x, 0.78, 1.5), 0.7, 2.2, 0.4))), 6);
  S.add(set(at(box(0.3, 0.12, 0.05, P.ember, 'glow'), 0, 0.3, 1.12), ...[[0, 0.2], [0.08, 0.45], [-0.05, 0.72]].map(([x, y], i) => scaled(at(blob(0.16 + 0.05 * i, '#9a9a96', 9 + i, 1, 0.3), x, Y + H + 1.2 + y, 0), 1, 0.8, 1))), 6, 'whole');
}
// A hay barn and fold: a roofed barn open at the front on the left, the fold of woven hurdles on the right, and at last the
// hay forked in under the roof.
function fold(S) {
  const W = 1.9, D = 1.4, bx0 = -1.85, bx1 = -0.25, bc = (bx0 + bx1) / 2, bw = bx1 - bx0, Hb = 1.35;
  marker(S, W, D, 0, 2); floor(S, bw, 2.7, 0); S.root.children[S.root.children.length - 1].position.x = bc; S.root.children[S.root.children.length - 2].position.x = bc;
  for (const [x, z] of farFirst([[bx0, -1.25], [bx1, -1.25], [bx0, 0], [bx1, 0], [bx0, 1.25], [bx1, 1.25]])) S.add(at(box(0.11, Hb, 0.11, P.timber), x, Hb / 2, z), 2);
  S.add(set(at(box(0.08, 0.08, 2.6, P.timber), bx0, Hb, 0), at(box(0.08, 0.08, 2.6, P.timber), bx1, Hb, 0)), 2, 'whole');
  S.add(at(gable(2.0, bw + 0.3, 0.5, P.thatch), bc, Hb, 0), 3, 'half');
  S.add(set(at(gable(2.9, bw + 0.5, 0.75, P.thatch), bc, Hb - 0.03, 0), at(box(0.12, 0.08, 2.95, P.thatchDark), bc, Hb + 0.73, 0), at(box(0.05, Hb * 0.9, 2.5, P.timberLight), bx0 - 0.02, Hb * 0.45, 0)), 3, 'whole');
  if (S.look.snow) S.add(at(gable(2.8, bw + 0.36, 0.65, P.snow), bc, Hb + 0.06, 0), 3, 'whole');
  // the hurdles of the fold: far side first, then the near ones, a gap at the front for the gate
  const x0 = -0.15, x1 = W - 0.05, h = 0.6;
  S.add(at(weave(x1 - x0, h, 0.06), (x0 + x1) / 2, h / 2, -1.3), 4); S.add(at(weave(0.06, h, 2.6), x1, h / 2, 0), 4);
  S.add(set(at(weave(0.8, h, 0.06), x0 + 0.4, h / 2, 1.3), at(weave(0.6, h, 0.06), x1 - 0.3, h / 2, 1.3)), 4);
  S.add(at(weave(0.56, h * 0.9, 0.05), x1 - 0.85, h * 0.45, 1.6, 0, -0.9, 0), 4, 'whole');
  // the hay: forked in under the barn's roof in a high stack, a little spilled at its foot
  S.add(scaled(at(blob(0.5, P.grain, 3, 1, 0.25), bc, 0.3, -0.5), 1.3, 0.7, 1.4), 5, '');
  S.add(set(scaled(at(blob(0.55, '#c8a95a', 6, 1, 0.25), bc, 0.55, 0.3), 1.25, 1.1, 1.3), scaled(at(blob(0.2, P.grainDark, 7, 1, 0.3), bc + 0.4, 0.06, 1.1), 1.3, 0.35, 1)), 5, 'whole');
}
// (build 73, the second land) The stone way's works. A stone cellar: a pit dug and its spoil heaped beside it, dry-stone
// walls laid course on course out of the pit, a great lintel over the door and turf on the roof; steps down to the door,
// and the first sacks carried down them. Nothing in it burns.
const TURF = '#4f7a44', TURF_DARK = '#3d6238';
function cellar(S) {
  const hw = 1.2, hd = 1.2;
  marker(S, 1.3, 1.3, 0, 2); floor(S, 2.6, 2.6, 0);
  // the pit, far half then near, and the spoil thrown up at the far side
  S.add(at(box(2.1, 0.03, 1.05, DUG), 0, 0.035, -0.52), 2, '', 5); S.add(at(box(2.1, 0.03, 1.05, DUG), 0, 0.035, 0.52), 2, '', 5);
  S.add(scaled(at(blob(0.42, EARTH, 5, 1, 0.3), -1.55, 0.12, -0.6), 1, 0.6, 1.5), 2, '', 6);
  S.add(scaled(at(blob(0.34, '#6a503c', 9, 1, 0.3), -1.5, 0.1, 0.5), 1, 0.6, 1.3), 2, 'whole', 6);
  // the walls in dry stone: two courses to the lower step, two more to the lintel; back and far side first
  const stones = (y, n, tag) => {
    const g = createHeap();
    for (let i = 0; i < 8; i++) { const x = -hw + 0.15 + i * 0.3, t = (i + n) % 2 ? P.stone : P.stoneDark; block(g, x, y, -hd + 0.14, 0.29, 0.2, 0.28, t); if (Math.abs(x) > 0.42) block(g, x, y, hd - 0.14, 0.29, 0.2, 0.28, (i + n) % 2 ? P.stoneDark : P.stone); }
    for (let i = 1; i < 7; i++) { const z = -hd + 0.15 + i * 0.3, t = (i + n) % 2 ? P.stoneDark : P.stone; block(g, -hw + 0.14, y, z, 0.28, 0.2, 0.29, t); block(g, hw - 0.14, y, z, 0.28, 0.2, 0.29, (i + n) % 2 ? P.stone : P.stoneDark); }
    return g.seen();
  };
  S.add(stones(0.1, 0), 3, 'early'); S.add(stones(0.3, 1), 3, 'whole');
  S.add(stones(0.5, 0), 4, 'early'); S.add(stones(0.7, 1), 4, 'whole');
  // a heap of broken stone waiting at the near side while the walls go up
  for (const [x, z, k] of [[1.6, 0.9, 1], [1.75, 0.6, 2], [1.55, 0.55, 3]]) S.add(at(blob(0.14, k % 2 ? P.stone : P.stoneDark, k + 11, 0, 0.3), x, 0.1, z), 2, 'whole', 5);
  // the lintel, a single great stone over the door; then the turf, laid from the back
  S.add(at(box(1.1, 0.2, 0.34, P.stone), 0, 0.9, hd - 0.14), 5, 'early');
  S.add(scaled(at(blob(1.0, TURF_DARK, 4, 1, 0.12), 0, 0.82, -0.45), 1.28, 0.42, 0.85), 5, 'half');
  S.add(set(scaled(at(blob(1.0, TURF, 4, 1, 0.12), 0, 0.84, 0), 1.3, 0.5, 1.26), scaled(at(blob(0.5, TURF_DARK, 8, 1, 0.2), -0.5, 1.12, -0.3), 1.2, 0.3, 1)), 5, 'whole');
  if (S.look.snow) S.add(scaled(at(blob(0.9, P.snow, 4, 1, 0.12), 0, 0.95, 0), 1.25, 0.45, 1.2), 5, 'whole');
  // the door in the shadow under the lintel, and two steps cut down to it
  S.add(at(box(0.62, 0.72, 0.04, P.door), 0, 0.42, hd - 0.02), 5, 'whole');
  S.add(set(at(box(0.7, 0.07, 0.22, P.stoneDark), 0, 0.035, hd + 0.14), at(box(0.7, 0.05, 0.22, P.stone), 0, 0.025, hd + 0.38)), 5, 'whole');
  // the first filling: sacks set down at the head of the steps
  for (const [x, z, k] of [[0.62, 1.62, 1], [0.86, 1.52, 2], [-0.66, 1.6, 3]]) S.add(scaled(at(blob(0.18, k === 2 ? SACK : '#c9b48a', k * 5, 1, 0.2), x, 0.15, z), 1, 1.1, 0.85), 6, k === 3 ? 'whole' : '');
}
// A moot ring: twelve great stones dragged in on rollers and ropes, six and then six, and left lying each with its foot
// at its place; all heaved upright on ropes; a bench of turf cut inside them; and the first moot fire lit in the middle.
// It has no roof at all.
function mootring(S) {
  const R = 2.1, great = (i) => scaled(blob(0.3, i % 3 ? P.stone : P.stoneDark, 31 + i, 1, 0.22), 0.85, 2.3, 0.62);
  // (twelve stones, a gap toward the fire of the settlement between the two nearest: the way in)
  const all = []; for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU; all.push([Math.cos(a) * R, Math.sin(a) * R, i]); }
  marker(S, 2.3, 2.3, 0, 2); disc(S, 2.35, 1, S.look.snow ? P.snow : EARTH, 5); disc(S, 2.35, 5, S.look.snow ? P.snow : '#5d6b3c');
  const lying = (x, z, i) => { const out = [x / R, z / R]; return tipped(great(i), 1.5, out, x * 1.12, 0.2, z * 1.12); };
  const leaning = (x, z, i) => set(tipped(great(i), 0.75, [x / R, z / R], x * 1.04, 0.5, z * 1.04), beam(x * 1.05, 1.0, z * 1.05, x * 0.35, 0.05, z * 0.35, 0.03, ROPE));
  const upright = (x, z, i) => at(great(i), x, 0.62, z, 0, -Math.atan2(z, x), 0);
  const first = farFirst(all.filter((q) => q[2] % 2 === 0)), second = farFirst(all.filter((q) => q[2] % 2 === 1));
  // dragged in: a great stone out in front on its rollers with the ropes run to the ring, while a haul is on
  const sled = (stage) => S.add(set(scaled(at(blob(0.3, P.stone, 77, 1, 0.22), 0, 0.3, 5.3), 0.85, 0.62, 2.3), ...[4.7, 5.3, 5.9].map((z) => pole(-0.45, 0.07, z, 0.45, 0.07, z, 0.07, P.bark, 6)), beam(-0.14, 0.3, 4.3, -0.14, 0.72, 3.0, 0.035, ROPE), beam(0.14, 0.3, 4.3, 0.14, 0.72, 3.0, 0.035, ROPE)), stage, 'half');
  sled(2); for (const [x, z, i] of first) S.add(lying(x, z, i), 2, '', 4);
  sled(3); for (const [x, z, i] of second) S.add(lying(x, z, i), 3, '', 4);
  for (const [x, z, i] of farFirst(all.slice())) S.add(leaning(x, z, i), 4, 'half');
  for (const [x, z, i] of farFirst(all.slice())) S.add(upright(x, z, i), 4, 'whole');
  if (S.look.snow) for (const [x, z] of all) S.add(scaled(at(blob(0.2, P.snow, 3, 0, 0.2), x, 1.3, z), 1, 0.4, 0.8), 4, 'whole');
  // the turf bench: a low ring inside the stones, cut in lengths, the far ones first, open at the way in
  const bench = []; for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * TAU; if (Math.abs(a - PI / 2) < 0.3) continue; bench.push([Math.cos(a) * 1.45, Math.sin(a) * 1.45, a, i]); }
  for (const [x, z, a, i] of farFirst(bench)) S.add(at(box(0.5, 0.2, 0.3, S.look.snow ? P.snow : i % 2 ? TURF : TURF_DARK), x, 0.1, z, 0, -a + PI / 2, 0), 5);
  // the moot fire: a ring of small stones, the households' firewood, and once it is lit the flame and its smoke
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; S.add(at(blob(0.09, i % 2 ? P.stone : P.stoneDark, i + 2, 0, 0.3), Math.cos(a) * 0.36, 0.06, Math.sin(a) * 0.36), 5, 'whole'); }
  for (const [x, y, r] of [[-0.12, 0.08, 0.5], [0.12, 0.08, -0.4], [0, 0.19, 1.2]]) S.add(at(box(0.1, 0.1, 0.46, P.timber), x, y, 0, 0, r, 0), 6);
  S.add(set(at(cone(0.2, 0.5, P.ember, 6, 'glow'), 0, 0.42, 0), at(cone(0.11, 0.34, P.flame, 5, 'glow'), 0.02, 0.4, 0.03), ...[[0, 0.9], [0.1, 1.2], [-0.06, 1.5]].map(([dx, y], i) => scaled(at(blob(0.15 + 0.05 * i, '#9a9a96', 21 + i, 1, 0.3), dx, y, 0), 1, 0.8, 1))), 6, 'whole');
}
// (build 69, the second land) The second common works: a roof where 48 can sit together round a long hearth.
// What all three share: ropes run out over the front of the ground while a team drags the great timbers to it, and the
// timbers stand half raised, leaning on their ropes, while a line heaves them up; a stack of the households' firewood at
// the door; and, once the first fire is lit, smoke from the roof and (lit) the doorway warm from within.
const SOOT = '#1d1815';      // the smoke hole on a ridge
const ropes = (xs, z0, z1, y0 = 0.06, y1 = 0.06) => set(...xs.map((x) => beam(x, y0, z0, x, y1, z1, 0.035, ROPE)));
// A great timber out in front of the ground, on its way to it: lying across the way it is dragged, two ropes run from it
// toward the work, between the two files of the team that lean into them (work.js ropeAt: the team stands out from the
// front, two abreast, facing the work). There from the step before the haul is done until the haul is.
const dragged = (S, stage, zf, len = 2.3, tone = P.timberDark) => S.add(set(at(box(len, 0.17, 0.17, tone), 0, 0.1, zf + 3.0), at(box(0.2, 0.19, 0.19, CUT), len / 2 - 0.1, 0.1, zf + 3.0), beam(-0.14, 0.2, zf + 3.0, -0.14, 0.72, zf + 0.7, 0.035, ROPE), beam(0.14, 0.2, zf + 3.0, 0.14, 0.72, zf + 0.7, 0.035, ROPE)), stage, 'whole', stage + 1);
function firstFire(S, n, x, z, smokeY, smokeX = 0) {
  // the households' firewood, stacked by the door log by log; then the smoke of the first fire
  const logs = []; for (let i = 0; i < 6; i++) logs.push([x + (i % 3) * 0.16, 0.07 + Math.floor(i / 3) * 0.13, z]);
  for (const [lx, ly, lz] of logs) S.add(set(at(box(0.13, 0.12, 0.5, P.timber), lx, ly, lz), at(box(0.1, 0.09, 0.02, CUT), lx, ly, lz + 0.255)), n);
  S.add(set(...[[0, 0.15], [0.1, 0.42], [-0.06, 0.72]].map(([dx, y], i) => scaled(at(blob(0.17 + 0.05 * i, '#9a9a96', 21 + i, 1, 0.3), smokeX + dx, smokeY + y, 0), 1, 0.8, 1))), n, 'whole');
}
const doorGlow = (S, n, w, h, y0, z) => { if (S.look.lit) S.add(at(box(w, h, 0.03, '#ffb15e', 'glow'), 0, y0 + h / 2, z), n, 'whole'); };
// A hall: a stone footing, three pairs of crucks dragged to it and heaved upright, wall plates and rafters, wattle and
// daub, a deep thatch with a smoke hole, two carved door posts.
function hall(S) {
  const hw = 2.3, hd = 1.3, Y = 0.16, H = 1.0, RY = 2.45, xs = [-1.8, 0, 1.8];
  marker(S, hw, hd, 0, 2); floor(S, 2 * hw, 2 * hd, 0);
  S.add(at(box(2 * hw, Y, 0.2, P.stoneDark), 0, Y / 2, -hd + 0.1), 2); S.add(at(box(0.2, Y, 2 * hd, P.stoneDark), -hw + 0.1, Y / 2, 0), 2);
  S.add(at(box(0.2, Y, 2 * hd, P.stone), hw - 0.1, Y / 2, 0), 2);
  S.add(set(at(box(hw - 0.45, Y, 0.2, P.stone), -(hw + 0.45) / 2, Y / 2, hd - 0.1), at(box(hw - 0.45, Y, 0.2, P.stone), (hw + 0.45) / 2, Y / 2, hd - 0.1)), 2);
  // the crucks: dragged in and lying on the ground, their ropes run out over the front; then leaning, half raised; then upright
  for (const x of xs) S.add(set(at(box(0.16, 0.16, 2.3, P.timberDark), x - 0.12, 0.24, 0.1), at(box(0.16, 0.16, 2.3, P.timber), x + 0.12, 0.24, -0.1)), 3, 'leaves', 4);
  dragged(S, 2, hd);
  for (const x of xs) S.add(set(beam(x, Y, -hd + 0.15, x, 1.75, 0.55, 0.15, P.timberDark), beam(x, Y, hd - 0.15, x, 1.4, 0.95, 0.15, P.timber), beam(x, 1.7, 0.6, x, 0.1, 2.9, 0.035, ROPE)), 4, 'half');
  for (const x of xs) S.add(set(beam(x, Y, -hd + 0.15, x, RY, 0, 0.15, P.timberDark), beam(x, Y, hd - 0.15, x, RY, 0, 0.15, P.timber), at(box(0.1, 0.1, 1.3, P.timber), x, 1.75, 0)), 4, 'whole');
  S.add(at(box(2 * 1.8 + 0.3, 0.1, 0.1, P.timberDark), 0, RY - 0.02, 0), 4, 'whole');
  // wall plates, then the rafters between the crucks
  S.add(at(box(2 * hw - 0.1, 0.09, 0.1, P.timber), 0, Y + H, -hd + 0.12), 5); S.add(at(box(2 * hw - 0.1, 0.09, 0.1, P.timber), 0, Y + H, hd - 0.12), 5);
  for (const x of [-1.2, -0.6, 0.6, 1.2]) S.add(set(beam(x, Y + H, -hd + 0.12, x, RY - 0.05, 0, 0.07, P.timberLight), beam(x, Y + H, hd - 0.12, x, RY - 0.05, 0, 0.07, P.timberLight)), 5);
  // wattle between the posts (back and far side first), then the daub over it
  const D = [0, 0.8, 0.92];
  walls(S, 6, weave, 0.06, hw - 0.06, hd - 0.06, H, 0, D, { y0: Y, until: 7, inset: 0.02 });
  walls(S, 7, solid(P.daub), 0.08, hw - 0.04, hd - 0.04, H, 0, D, { y0: Y });
  { const j = createHeap(); for (const x of [-2.26, -1.5, -0.75, 0.75, 1.5, 2.26]) block(j, x, Y + H / 2, hd - 0.03, 0.08, H, 0.03, P.timber); for (const z of [-1.26, -0.42, 0.42, 1.26]) block(j, hw - 0.03, Y + H / 2, z, 0.03, H, 0.08, P.timber); S.add(j.seen(), 7, 'whole'); }
  // the thatch: half laid from the far end, then whole, deep at the eaves, with the smoke hole on its ridge
  roofing(S, 8, { xv: hw + 0.25, ze: hd + 0.32, ye: Y + H + 0.02, yr: RY + 0.14, tones: roofTones(P.thatch), infill: { x: hw - 0.04, z: hd - 0.04, y: Y + H, color: P.daub, post: P.timber } });
  S.add(at(box(0.5, 0.1, 0.3, SOOT), 0.6, RY + 0.17, 0), 8, 'whole');
  S.add(at(box(0.74, 0.9, 0.04, P.door), 0, Y + 0.45, hd - 0.02), 8, 'whole');
  // a bench under the eaves, and the two carved door posts, painted in bands
  S.add(set(at(box(1.1, 0.06, 0.24, P.timberLight), -1.45, 0.3, hd + 0.22), at(box(0.07, 0.28, 0.2, P.timber), -1.9, 0.14, hd + 0.22), at(box(0.07, 0.28, 0.2, P.timber), -1.0, 0.14, hd + 0.22)), 9);
  for (const sx of [-1, 1]) S.add(set(at(box(0.14, 1.25, 0.14, P.timberDark), sx * 0.5, Y + 0.62, hd + 0.06), at(box(0.16, 0.1, 0.16, P.cloth[0]), sx * 0.5, Y + 0.95, hd + 0.06), at(box(0.16, 0.08, 0.16, P.cloth[2]), sx * 0.5, Y + 0.62, hd + 0.06), at(blob(0.11, P.timberLight, 3 + sx, 0, 0.3), sx * 0.5, Y + 1.3, hd + 0.06)), 9, sx > 0 ? 'whole' : '');
  firstFire(S, 10, 1.1, hd + 0.4, RY + 0.15, 0.6);
  doorGlow(S, 10, 0.7, 0.86, Y, hd + 0.005);
}
// A net loft by the water: great straight posts dragged to it and heaved upright, planked walls and a loft under a
// shingled roof, and the net frames outside with the first nets knotted on them.
function loft(S) {
  const hw = 1.8, hd = 1.3, Y = 0.16, H = 1.35, RY = 2.5, ps = [[-1.7, -1.2], [0, -1.2], [1.7, -1.2], [-1.7, 1.2], [0, 1.2], [1.7, 1.2]];
  marker(S, hw, hd, 0, 2); floor(S, 2 * hw, 2 * hd, 0);
  S.add(at(box(2 * hw, Y, 0.2, P.stoneDark), 0, Y / 2, -hd + 0.1), 2); S.add(at(box(0.2, Y, 2 * hd, P.stoneDark), -hw + 0.1, Y / 2, 0), 2);
  S.add(at(box(0.2, Y, 2 * hd, P.stone), hw - 0.1, Y / 2, 0), 2); S.add(at(box(2 * hw, Y, 0.2, P.stone), 0, Y / 2, hd - 0.1), 2);
  for (const x of [-1.2, -0.6, 0, 0.6, 1.2, 1.5]) S.add(at(box(0.15, 0.15, 2.2, x % 1.2 ? P.timber : P.timberDark), x, 0.24, 0), 3, 'leaves', 4);
  dragged(S, 2, hd, 2.2, P.timber);
  for (const [x, z] of ps) S.add(set(beam(x, Y, z, x, 1.25, z + 0.9, 0.15, P.timber), beam(x, 1.2, z + 0.9, x, 0.1, z > 0 ? 2.9 : 2.6, 0.035, ROPE)), 4, 'half');
  for (const [x, z] of farFirst(ps.slice())) S.add(at(box(0.15, H + 0.35, 0.15, z < 0 ? P.timberDark : P.timber), x, Y + (H + 0.35) / 2, z), 4, 'whole');
  S.add(set(at(box(2 * hw - 0.1, 0.09, 0.1, P.timber), 0, Y + H, -1.2), at(box(2 * hw - 0.1, 0.09, 0.1, P.timber), 0, Y + H, 1.2), ...[-1.7, 0, 1.7].map((x) => at(box(0.1, 0.1, 2.4, P.timberDark), x, Y + 0.85, 0))), 5);
  for (const x of [-1.7, -0.85, 0, 0.85, 1.7]) S.add(set(beam(x, Y + H, -1.2, x, RY, 0, 0.07, P.timberLight), beam(x, Y + H, 1.2, x, RY, 0, 0.07, P.timberLight)), 5);
  const D = [0, 0.8, 0.95];
  walls(S, 6, solid(P.timberLight), 0.07, hw - 0.04, hd - 0.04, H, 0, D, { y0: Y });
  { const j = createHeap(); for (let x = -1.6; x < 1.7; x += 0.24) if (Math.abs(x) > 0.44) block(j, x, Y + H / 2, hd - 0.03, 0.022, H, 0.012, P.timberDark); for (let z = -1.1; z < 1.2; z += 0.24) block(j, hw - 0.03, Y + H / 2, z, 0.012, H, 0.022, P.timberDark); block(j, 0, Y + 0.85, hd - 0.03, 2 * hw - 0.1, 0.05, 0.02, P.timberDark); S.add(j.seen(), 6, 'whole'); }
  S.add(at(box(0.74, 0.92, 0.04, P.door), 0, Y + 0.46, hd - 0.02), 6, 'whole');
  roofing(S, 7, { cz: 0, xv: hw + 0.2, ze: hd + 0.2, ye: Y + H, yr: RY + 0.05, t: 0.07, pitch: 0.12, shingle: 0.22, tones: roofTones(SHINGLE, true), infill: { x: hw - 0.05, z: hd - 0.05, y: Y + H, color: P.timberLight, post: P.timber } });
  S.add(at(box(0.5, 0.1, 0.3, SOOT), 0.5, RY + 0.1, 0), 7, 'whole');
  // a bench under the eaves; then the net frames out in front, and the nets knotted on them
  S.add(set(at(box(1.0, 0.06, 0.24, P.timberLight), -1.1, 0.3, hd + 0.22), at(box(0.07, 0.28, 0.2, P.timber), -1.5, 0.14, hd + 0.22), at(box(0.07, 0.28, 0.2, P.timber), -0.7, 0.14, hd + 0.22)), 8);
  for (const x of [0.85, 1.55]) S.add(set(pole(x, 0, hd + 0.75, x, 1.1, hd + 0.75, 0.035, P.timber)), 9, 'early');
  S.add(pole(0.85, 1.05, hd + 0.75, 1.55, 1.05, hd + 0.75, 0.03, P.timberLight), 9, 'early');
  { const net = new THREE.Group(); for (let i = 0; i < 5; i++) net.add(at(box(0.02, 0.8, 0.015, ROPE), 0.93 + i * 0.14, 0.62, hd + 0.75)); for (let k = 0; k < 4; k++) net.add(at(box(0.68, 0.02, 0.015, ROPE), 1.2, 0.3 + k * 0.22, hd + 0.75)); S.add(net, 9, 'whole'); }
  firstFire(S, 10, -0.2, hd + 0.5, RY + 0.15, 0.5);
  doorGlow(S, 10, 0.7, 0.88, Y, hd + 0.005);
}
// A shearing barn: dry-stone walls raised course by course to the eaves, tie beams dragged to it and heaved up onto the
// walls, rafters and a deep thatch, and great doors in the long side.
function barn(S) {
  const hw = 2.3, hd = 1.3, H = 1.2, RY = 2.4, D = [0, 1.3, 1.05], ties = [-1.7, -0.6, 0.6, 1.7];
  marker(S, hw, hd, 0, 2); floor(S, 2 * hw, 2 * hd, 0);
  const course = (st, y0, h, tone) => walls(S, st, (w, hh, d) => { const g = set(box(w, hh, d, tone)); const n = Math.max(1, Math.round(Math.max(w, d) / 0.45)); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n - 0.5; g.add(at(box(w > d ? 0.2 : w + 0.012, 0.08, w > d ? d + 0.012 : 0.2, i % 2 ? P.stone : P.stoneDark), w > d ? u * w : 0, ((i * 7) % 3 - 1) * hh * 0.25, w > d ? 0 : u * d)); } return g; }, 0.22, hw, hd, h, 0, [0, 1.3, y0 + h > 1.05 ? Math.max(0.01, 1.05 - y0) : h + 0.01], { y0 });
  course(2, 0, 0.4, P.stoneDark); course(3, 0.4, 0.4, P.stone); course(4, 0.8, 0.4, P.stoneDark);
  for (const [i, x] of ties.entries()) S.add(at(box(0.16, 0.16, 2.3, i % 2 ? P.timber : P.timberDark), 1.0 + i * 0.22, 0.09, 2.2, 0, PI / 2 - 0.08 * i, 0), 5, 'leaves', 6);
  dragged(S, 4, hd, 2.3, P.timber);
  for (const x of ties) S.add(set(beam(x, 0.1, 1.9, x, H + 0.1, -hd + 0.1, 0.15, P.timber), beam(x, H + 0.2, -hd, x - 0.02, 0.1, -hd - 0.9, 0.035, ROPE)), 6, 'half');
  for (const x of ties) S.add(at(box(0.15, 0.15, 2 * hd, P.timber), x, H + 0.07, 0), 6, 'whole');
  S.add(at(box(2 * hw - 0.3, 0.09, 0.09, P.timberDark), 0, RY - 0.05, 0), 7);
  for (const x of [-2.1, -1.7, -1.15, -0.6, 0, 0.6, 1.15, 1.7, 2.1]) S.add(set(beam(x, H + 0.1, -hd + 0.1, x, RY - 0.05, 0, 0.07, P.timberLight), beam(x, H + 0.1, hd - 0.1, x, RY - 0.05, 0, 0.07, P.timberLight)), 7);
  roofing(S, 8, { xv: hw + 0.25, ze: hd + 0.32, ye: H + 0.12, yr: RY + 0.16, tones: roofTones(P.thatch), infill: { x: hw - 0.1, z: hd - 0.1, y: H, color: P.stoneDark } });
  S.add(at(box(0.5, 0.1, 0.3, SOOT), -0.7, RY + 0.19, 0), 8, 'whole');
  // the great doors, one leaf then both, with their cross bars; and the threshing floor's flags at the threshold
  for (const sx of [-1, 1]) S.add(set(at(box(0.62, 1.0, 0.05, P.timberLight), sx * 0.325, 0.52, hd - 0.02), at(box(0.62, 0.06, 0.065, P.timberDark), sx * 0.325, 0.8, hd - 0.02), at(box(0.62, 0.06, 0.065, P.timberDark), sx * 0.325, 0.28, hd - 0.02), at(box(0.7, 0.05, 0.065, P.timberDark), sx * 0.325, 0.54, hd - 0.02, 0, 0, sx * 0.72)), 9, sx > 0 ? 'whole' : '');
  S.add(at(box(1.5, 0.03, 0.4, P.stone), 0, 0.015, hd + 0.25), 9, 'whole');
  firstFire(S, 10, 1.2, hd + 0.45, RY + 0.2, -0.7);
  doorGlow(S, 10, 1.26, 0.98, 0.02, hd + 0.02);
}
// Sprite sizes: the cell each kind is baked in (24 pixels to the tile, one direction).
// A baked cell reaches only an eighth of its height below the model's origin, so a cell has to be eight times the
// number of pixel rows the near corner of the ground plan comes down the screen: that, not the width, sets these.
export const BUILDING = {
  tent: { cell: 152 }, hearth: { cell: 80 }, hut: { cell: 144 }, store: { cell: 184 }, pen: { cell: 272 }, well: { cell: 80 }, oven: { cell: 88, glow: 1.8 },
  smithy: { cell: 144, glow: 2 }, loom: { cell: 144 }, shrine: { cell: 120, glow: 2 }, tower: { cell: 112, glow: 2 }, monument: { cell: 112 }, bridge: { cell: 80 },
  granary: { cell: 216 }, smokehouse: { cell: 216 }, fold: { cell: 272 },
  hall: { cell: 328, glow: 1.6 }, loft: { cell: 296, glow: 1.6 }, barn: { cell: 328, glow: 1.6 },
  palisade: { cell: 456 }, moat: { cell: 560 }, dyke: { cell: 456 },
  cellar: { cell: 216 }, mootring: { cell: 328, glow: 1.6 },
};
const DOORS = { hut: true, tent: true, store: true };
// A building at every step of its making. See staged() for what the frames mean.
//   lit: the windows and the doorway glow (somebody awake inside after dark); snow: snow lies on the roof (build 25).
export function makeBuilding(kind, { variant = 0, roof = P.thatch, color = '#b9a27a', lit = false, snow = false, house = 0, wear = 0 } = {}) {
  const S = staged(BUILD[kind].steps.length, !!DOORS[kind]); S.look = { lit, snow, house: kind === 'hut' ? house % 3 : null };
  switch (kind) {
    case 'hut': (variant === 1 ? hutRound : variant === 2 ? hutLong : hutGabled)(S, roof); break;
    case 'tent': tent(S, color, wear); break;
    case 'hearth': hearth(S); break;
    case 'store': store(S); break;
    case 'pen': pen(S); break;
    case 'well': well(S); break;
    case 'oven': oven(S); break;
    case 'smithy': smithy(S); break;
    case 'loom': loom(S); break;
    case 'shrine': shrine(S); break;
    case 'tower': tower(S); break;
    case 'monument': monument(S); break;
    case 'bridge': bridge(S); break;
    case 'granary': granary(S); break;
    case 'smokehouse': smokehouse(S); break;
    case 'fold': fold(S); break;
    case 'hall': hall(S); break;
    case 'loft': loft(S); break;
    case 'barn': barn(S); break;
    case 'cellar': cellar(S); break;
    case 'mootring': mootring(S); break;
    case 'palisade': case 'moat': case 'dyke': ring(S, kind); break;
    default: marker(S, 0.45, 0.45, 0, 99);
  }
  return S.done();
}
// A finished building alone, shut and (if it has a door) with the door open: all a house's lit or snowy sheet holds,
// two frames to the sixteen of a hut's own. statics.js shows it in place of the building's own sheet while the house is
// lit or snow lies; its frames answer frameOf and openFrame as the building's own do once it is finished.
export function houseLook(m) {
  const done = 2 * m.steps, door = m.openFrame >= 0, show = (f) => m.show(f === 1 && door ? m.openFrame : done);
  return { object: m.object, frames: door ? 2 : 1, steps: 0, openFrame: door ? 1 : -1, show, pose: (_, t) => show(Math.round(t * 2) % 2), frameOf: () => 0 };
}

// Cells that hold each of the things below whole, baked the same way. All but the bed are drawn to fit the cell the view
// already gave them; a bed is a whole tile, and a whole tile needs 88.
export const PROP = {
  flame: { cell: 48, glow: 1.8 }, pot: { cell: 64 }, jar: { cell: 40 }, trunk: { cell: [72, 96] }, pile: { cell: 48 }, reeds: { cell: 48 },
  bed: { cell: 88 }, stook: { cell: 40 }, carcass: { cell: 48 }, body: { cell: 56 },
};

// --- fire, pot and jar -----------------------------------------------------------------------
// The campfire's flame alone, so the fire can go out while the ring stays: a bed of embers, the body of the flame, bright tongues on it and two that lick up beside it.
export function makeHearthFlame() {
  const root = new THREE.Group(), tongue = (r, h, color, n = 6) => { const m = cone(r, h, color, n, 'glow'); m.geometry.translate(0, h / 2, 0); return m; };        // grows from its foot
  const body = tongue(0.19, 0.6, P.ember, 7), bright = [0, 1, 2].map(() => tongue(0.085, 0.34, P.flame, 5)), licks = [0, 1].map(() => tongue(0.065, 0.3, '#ff5a1e', 5));
  root.add(at(cyl(0.21, 0.25, 0.05, '#e2551c', 8, 'glow'), 0, 0.075, 0), body, ...bright, ...licks);
  // every turn below comes back to where it began after one cycle, so the six frames loop
  const pose = (_, t) => {
    const a = t * TAU;
    body.position.y = 0.08; body.scale.set(1 + 0.1 * Math.sin(a * 2), 1 + 0.2 * Math.sin(a), 1 + 0.1 * Math.cos(a * 2)); body.rotation.y = a / 7;
    bright.forEach((m, i) => { const b = a / 3 + i * TAU / 3; m.position.set(Math.cos(b) * 0.13, 0.07, Math.sin(b) * 0.13); m.scale.y = 1 + 0.4 * Math.sin(a * 2 + b); });
    licks.forEach((m, i) => { const c = -a / 2 + i * PI + 0.6; m.position.set(Math.cos(c) * 0.2, 0.07, Math.sin(c) * 0.2); m.scale.y = 1 + 0.45 * Math.sin(a + i * PI); });
  };
  pose(null, 0);
  return { object: root, frames: 6, pose };
}
// Three poles over the fire and a pot hanging from them. Frames: empty, full and steaming.
export function makePot() {
  const root = new THREE.Group(), empty = group(root), full = group(root), IRON = '#33302f';
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + PI * 7 / 12; root.add(pole(Math.cos(a) * 0.56, 0, Math.sin(a) * 0.56, Math.cos(a) * -0.03, 1.36, Math.sin(a) * -0.03, 0.035, P.timberDark)); }
  root.add(at(cyl(0.06, 0.06, 0.07, ROPE, 6), 0, 1.24, 0), at(box(0.022, 0.3, 0.022, '#4a4a50'), 0, 1.07, 0));
  root.add(at(cyl(0.2, 0.15, 0.22, IRON, 9), 0, 0.81, 0), at(cyl(0.215, 0.215, 0.03, '#454142', 9), 0, 0.925, 0));
  empty.add(at(cyl(0.17, 0.17, 0.012, '#151313', 9), 0, 0.942, 0));
  full.add(at(cyl(0.175, 0.175, 0.012, '#a8743c', 9), 0, 0.944, 0), at(blob(0.035, '#d8b060', 1, 0, 0.2), 0.05, 0.955, 0.03), at(blob(0.03, '#7a9a4a', 2, 0, 0.2), -0.06, 0.955, -0.02));
  for (const [x, y, z, r] of [[0.05, 1.04, 0.02, 0.05], [-0.07, 1.15, 0.05, 0.065], [0.06, 1.27, -0.02, 0.05]]) full.add(at(blob(r, '#e6e2da', x * 50 + 3, 0, 0.3), x, y, z));
  return states(root, [empty, full]);
}
// The big water jar by the fire. Frames: empty, half, full.
export function makeJar() {
  const root = new THREE.Group(), CLAY = '#b0714e', levels = [0, 1, 2].map(() => group(root));
  root.add(at(cyl(0.13, 0.11, 0.08, '#955c40', 9), 0, 0.04, 0), scaled(at(part(new THREE.SphereGeometry(0.25, 9, 7), CLAY), 0, 0.32, 0), 1, 1.1, 1), at(cyl(0.12, 0.17, 0.14, CLAY, 9), 0, 0.6, 0), at(cyl(0.145, 0.125, 0.045, '#955c40', 9), 0, 0.685, 0));
  root.add(at(cyl(0.2, 0.2, 0.03, '#c9905e', 9), 0, 0.36, 0));
  levels[0].add(at(cyl(0.115, 0.115, 0.012, '#1c1512', 9), 0, 0.708, 0));
  levels[1].add(at(cyl(0.115, 0.115, 0.012, '#1f3a4e', 9), 0, 0.708, 0));
  levels[2].add(at(cyl(0.118, 0.118, 0.012, '#5fa0d8', 9), 0, 0.71, 0), at(cyl(0.05, 0.05, 0.014, '#9fd0f0', 6), 0.03, 0.712, 0.02));
  return states(root, levels);
}

// --- timber -----------------------------------------------------------------------------------
// A tapering round timber from one point to another.
function taper(x0, y0, z0, r0, x1, y1, z1, r1, color, n = 7) {
  const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), m = cyl(r1, r0, a.distanceTo(b), color, n);
  m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, b.sub(a).normalize()); return m;
}
// A felled tree, lying along +Z with its butt toward -Z. Frames: felled / limbed / bucked, all logs / two thirds / a third.
// Whichever way it is turned it stays inside a diamond round its middle (|x| + |z| under 1.1 for the big one, 0.8 for the small),
// which is what lets a 96 or a 72 pixel cell hold it. Its crown is in the leaves of the season it fell in (0 spring .. 3
// winter, when an oak has none and only its twigs show); a pine is green all year.
const OAK = ['spring', 'summer', 'autumn'], V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export function makeTrunk(kind = 'pine', size = 1, season = 1) {
  const root = new THREE.Group(), L = size ? 2.2 : 1.56, rb = size ? 0.17 : 0.11, rt = size ? 0.1 : 0.065, k = size ? 1 : 0.68, r = rand(size * 7 + (kind === 'pine' ? 3 : 11));
  const whole = group(root), crown = group(root), brush = group(root), logs = [], rAt = (f) => rb + (rt - rb) * f;
  const cut = (rad, z, y) => at(part(new THREE.CylinderGeometry(rad * 0.86, rad * 0.86, 0.012, 7).rotateX(PI / 2), CUT), 0, y, z);
  whole.add(taper(0, rb, -L / 2, rb, 0, rt, L / 2, rt, P.bark), cut(rb, -L / 2 - 0.005, rb));
  // the brush, beside the trunk once it is limbed
  const heap = size ? [[0.5, 0.2, 0.26], [0.56, -0.18, 0.24], [0.42, 0.02, 0.2], [0.7, 0.04, 0.2]] : [[0.36, 0.14, 0.18], [0.4, -0.12, 0.17], [0.3, 0.02, 0.14], [0.5, 0.02, 0.14]];
  const lying = (list, squash, lift) => list.map(([x, z, rad], i) => ({ c: V3(x, rad * squash + (i > lift ? 0.05 : 0), z), rx: rad, ry: rad * squash, rz: rad }));
  const bare = kind !== 'pine' && season === 3, tones = kind === 'pine' ? P.pine : season === 2 ? P.oak.autumn[size ? 0 : 2] : P.oak[OAK[season] ?? 'summer'];
  const others = kind !== 'pine' && season === 2 ? [P.oak.autumn[1], P.oak.autumn[size ? 2 : 0]] : null, tuft = size ? 0.13 : 0.1;
  if (kind === 'pine') {
    // boughs: rings of them along the upper trunk, pointing toward the top of the tree, flattened where they lie.
    // They are drawn about an upright stem and then laid down, each ring lifted so that it rests on the ground.
    const tiers = size ? [[0.58, 0.85, 0.0], [0.48, 0.8, 0.3], [0.38, 0.7, 0.55], [0.27, 0.6, 0.8]] : [[0.4, 0.62, 0.02], [0.31, 0.56, 0.27], [0.22, 0.5, 0.53]], last = tiers[tiers.length - 1];
    const plan = { size: 1, height: last[2] + last[1] * 0.5 + 0.12, top: V3(0, last[2] + last[1] * 0.5 + 0.12, -last[0] * 0.8), tiers: tiers.map(([rad, h, z]) => tier(r, V3(0, z - h * 0.5, -rad), rad, h * 0.8, 0.36)) };
    for (const m of [boughs(createHeap(), plan, P.pine).seen(), spire(createHeap(), plan).cast()]) { m.geometry.rotateX(PI / 2); m.scale.y = 0.62; crown.add(m); }
  } else {
    // the crown: clumps of leaves round the top of the trunk, and two boughs showing
    const clumps = lying(size ? [[0, 0.6, 0.42], [-0.3, 0.38, 0.32], [0.3, 0.42, 0.32], [0, 0.9, 0.26], [0.12, 0.2, 0.26]] : [[0, 0.4, 0.3], [-0.2, 0.26, 0.22], [0.2, 0.3, 0.22], [0, 0.62, 0.18]], 0.62, 2);
    if (bare) {
      const twigs = createHeap();
      for (const c of clumps) for (let i = 0; i < 5; i++) { const a = r() * TAU, up = 0.2 + r() * 0.75, flat = Math.sqrt(1 - up * up), from = V3(0, rt, Math.min(L / 2, c.c.z - c.rz * 0.4)); twigs.limb(from, V3(c.c.x + Math.cos(a) * flat * c.rx, c.c.y + up * c.ry, c.c.z + Math.sin(a) * flat * c.rz), 0.03, 0.021, 4); }
      crown.add(twigs.mesh());
    } else crown.add(leaves(createHeap(), others ? clumps.map((c) => ({ ...c, others })) : clumps, tones, { r: rand(size + 5), tuft, low: 0, high: size ? 0.62 : 0.45, centre: V3(0, 0, L * 0.27) }).seen(), shade(createHeap(), clumps, 0.86, 0).cast());
    crown.add(pole(0, rb, L * 0.08, -0.34 * k, 0.24 * k, L * 0.26, 0.035 * k, P.bark), pole(0, rb, L * 0.02, 0.36 * k, 0.2 * k, L * 0.2, 0.035 * k, P.bark));
  }
  if (bare) for (let i = 0; i < 5; i++) { const [x, z] = heap[i % 4]; brush.add(at(box(0.03, 0.03, (0.36 + r() * 0.2) * k, P.bark), x + (r() - 0.5) * 0.12, 0.05 + i * 0.035, z + (r() - 0.5) * 0.1, 0.1, (r() - 0.5) * 2.4, 0)); }
  else { const piles = lying(heap, 0.5, 1); brush.add(leaves(createHeap(), piles.map((c) => (others ? { ...c, others } : c)), tones, { r: rand(size + 9), tuft: tuft * 0.85, low: 0, high: size ? 0.3 : 0.22, centre: V3(heap[0][0], 0, 0) }).seen(), shade(createHeap(), piles, 0.86, 0).cast()); }
  for (let i = 0; i < 3; i++) { const [x, z] = heap[i]; brush.add(at(box(0.035, 0.035, (0.42 + r() * 0.16) * k, P.bark), x - 0.04, 0.2 * k + i * 0.03, z * 0.6, 0.12, (r() - 0.5) * 1.6, 0)); }
  // bucked: the same trunk in lengths, each rolled a little out of line
  const count = size ? 6 : 4, gap = 0.05, seg = (L - gap * (count - 1)) / count;
  for (let i = 0; i < count; i++) {
    const z0 = -L / 2 + i * (seg + gap), r0 = rAt((z0 + L / 2) / L), r1 = rAt((z0 + seg + L / 2) / L), g = new THREE.Group(), edge = i === 0 || i === count - 1;
    g.add(taper(0, 0, -seg / 2, r0, 0, 0, seg / 2, r1, i % 2 ? P.bark : '#6b4a36'), cut(r0, -seg / 2 - 0.005, 0), cut(r1, seg / 2 + 0.005, 0));
    g.position.set(edge ? 0 : (r() - 0.5) * 0.08, (r0 + r1) / 2, z0 + seg / 2); g.rotation.y = edge ? 0 : (r() - 0.5) * 0.36; root.add(g); logs.push(g);
  }
  const keep = [0, 0, count, Math.round(count * 2 / 3), Math.max(1, Math.round(count / 3))];
  const pose = (_, t) => { const f = ((Math.round(t * 5) % 5) + 5) % 5; crown.visible = f === 0; whole.visible = f < 2; brush.visible = f >= 1; logs.forEach((g, i) => { g.visible = f >= 2 && i < keep[f]; }); };
  pose(null, 0);
  return { object: root, frames: 5, pose };
}

// --- piles: frame 0 is a single item, frame 4 a heap -------------------------------------------
// A heap sits a little behind its origin (its `back`), so that its near edge stays within a 48 pixel cell.
const AMOUNT = { wood: [1, 3, 6, 10, 15], stone: [1, 3, 5, 8, 12], thatch: [1, 2, 4, 6, 9], food: [1, 2, 4, 6, 9], sheaf: [1, 3, 5, 8, 12], ore: [1, 3, 5, 8, 12] };
const centreOut = (n) => { const out = [], mid = (n - 1) / 2; for (let i = 0; i < n; i++) out.push(i); return out.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid) || a - b); };
export function makePile(kind = 'wood') {
  const root = new THREE.Group(), heap = group(root), items = [], r = rand(kind.length * 17 + kind.charCodeAt(0));
  const add = (m) => { const g = m.isMesh ? set(m) : m; heap.add(g); items.push(g); return g; }, back = (d) => heap.position.set(-d, 0, -d);
  const alongX = (r0, r1, len, color, n = 7) => part(new THREE.CylinderGeometry(r0, r1, len, n).rotateZ(PI / 2), color);
  if (kind === 'wood') {
    back(0.15);
    for (let row = 0; row < 5; row++) for (const i of centreOut(5 - row)) {
      const g = new THREE.Group(), rad = 0.066; g.add(alongX(rad, rad, 0.95, (i + row) % 2 ? P.bark : '#6b4a36'), at(alongX(rad * 0.84, rad * 0.84, 0.012, CUT), 0.478, 0, 0), at(alongX(rad * 0.84, rad * 0.84, 0.012, CUT), -0.478, 0, 0));
      g.position.set((r() - 0.5) * 0.05, rad + row * 0.116, (i - (4 - row) / 2) * 0.136); add(g);
    }
  } else if (kind === 'thatch') {
    back(0.16);
    for (let row = 0; row < 3; row++) for (const i of centreOut(4 - row)) {
      const g = new THREE.Group(); g.add(alongX(0.095, 0.095, 0.7, row % 2 ? '#b89a4e' : STRAW, 8), at(alongX(0.103, 0.103, 0.05, STRAW_DARK, 8), 0.18, 0, 0), at(alongX(0.103, 0.103, 0.05, STRAW_DARK, 8), -0.18, 0, 0), at(alongX(0.115, 0.095, 0.08, '#d8bc68', 8), 0.39, 0, 0));
      g.position.set(-0.04 + (r() - 0.5) * 0.06, 0.095 + row * 0.17, (i - (3 - row) / 2) * 0.19); add(g);
    }
  } else if (kind === 'sheaf') {
    back(0.14);
    for (let row = 0; row < 3; row++) for (const i of centreOut(5 - row)) {
      const g = new THREE.Group(), flip = (i + row) % 2 ? 1 : -1; g.add(alongX(0.065, 0.09, 0.44, '#c9a23e', 7), at(alongX(0.08, 0.145, 0.2, P.grain, 7), -0.32, 0, 0), at(alongX(0.09, 0.09, 0.05, STRAW_DARK, 7), -0.12, 0, 0));
      g.scale.x = flip; g.position.set(flip * 0.05, 0.085 + row * 0.14, (i - (4 - row) / 2) * 0.14); add(g);
    }
  } else if (kind === 'food') {
    back(0.06);
    const sack = (x, y, z, c, s) => scaled(at(blob(0.2, c, s, 1, 0.2), x, y, z), 1, 0.85, 0.85);
    const basket = (x, z, fill) => set(at(cyl(0.16, 0.12, 0.2, '#a8804a', 8), x, 0.1, z), at(cyl(0.145, 0.145, 0.03, fill, 8), x, 0.2, z));
    const barrel = (x, z) => set(at(cyl(0.16, 0.16, 0.42, P.timber, 9), x, 0.21, z), at(cyl(0.17, 0.17, 0.05, P.iron, 9, 'metal'), x, 0.32, z), at(cyl(0.17, 0.17, 0.05, P.iron, 9, 'metal'), x, 0.1, z));
    add(sack(-0.08, 0.17, 0.06, SACK, 2)); add(basket(0.2, 0.14, '#8a2f4a')); add(sack(-0.28, 0.16, -0.2, '#c9b48a', 5)); add(barrel(0.22, -0.2));
    add(sack(-0.16, 0.44, -0.06, '#d9c8a0', 7)); add(basket(-0.3, 0.3, '#c9954f')); add(sack(0.0, 0.15, 0.3, SACK_DARK, 9)); add(barrel(-0.02, -0.34)); add(sack(0.1, 0.5, -0.24, SACK, 11));
  } else {
    back(0.03);
    const ore = kind === 'ore', spots = [[0, 0.1, 0], [0.26, 0.1, 0.08], [-0.24, 0.1, 0.1], [0.05, 0.1, -0.27], [0.1, 0.1, 0.3], [0.12, 0.28, 0.03], [-0.1, 0.27, -0.08], [0, 0.26, 0.17], [-0.3, 0.09, -0.22], [0.33, 0.09, -0.2], [0.02, 0.43, 0.02], [-0.3, 0.09, 0.32]];
    spots.forEach(([x, y, z], i) => {
      const g = new THREE.Group(), rad = 0.13 + r() * 0.04;
      g.add(scaled(blob(rad, ore ? (i % 2 ? '#3e3c48' : '#5c5a66') : (i % 2 ? P.stoneDark : P.stone), i + (ore ? 40 : 3), 0, 0.3), 1.1, 0.85, 1));
      if (ore) for (let k = 0; k < 2; k++) { const a = r() * TAU; g.add(at(part(new THREE.IcosahedronGeometry(0.04 + r() * 0.02, 0), k ? P.rust : P.azure, 'metal'), Math.cos(a) * rad * 0.8, rad * 0.45, Math.sin(a) * rad * 0.8)); }
      g.position.set(x, y, z); g.rotation.y = r() * TAU; add(g);
    });
  }
  const amount = AMOUNT[kind] || AMOUNT.stone, pose = (_, t) => { const f = ((Math.round(t * 5) % 5) + 5) % 5; items.forEach((m, i) => { m.visible = i < amount[f]; }); };
  pose(null, 0);
  return { object: root, frames: 5, pose };
}

// --- at the water and in the field --------------------------------------------------------------
// A reed clump. Frames: cut / half grown / full.
export function makeReeds(seed = 1) {
  const root = new THREE.Group(), r = rand(seed * 13 + 5), g = [0, 1, 2].map(() => group(root)), GREEN = ['#7a9a4a', '#93a65a', '#6a8a44'];
  for (let i = 0; i < 15; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * 0.4, x = Math.cos(a) * d, z = Math.sin(a) * d * 0.8, lz = (r() - 0.5) * 0.36, lx = (r() - 0.5) * 0.3, h = 0.95 + r() * 0.35;
    g[0].add(at(box(0.045, 0.1 + r() * 0.07, 0.045, '#8f8a4e'), x, 0.06, z));
    const young = new THREE.Group(), grown = new THREE.Group();
    young.add(at(box(0.04, h * 0.55, 0.04, GREEN[i % 3]), 0, h * 0.275, 0)); young.position.set(x, 0, z); young.rotation.set(lx, 0, lz); g[1].add(young);
    grown.add(at(box(0.04, h, 0.04, GREEN[i % 3]), 0, h / 2, 0)); if (i % 3 !== 2) grown.add(at(box(0.07, 0.18, 0.07, '#6b4a36'), 0, h + 0.05, 0)); else grown.add(at(box(0.03, 0.4, 0.07, GREEN[(i + 1) % 3]), 0.04, h * 0.7, 0, 0, 0, -0.5));
    grown.position.set(x, 0, z); grown.rotation.set(lx, 0, lz); g[2].add(grown);
  }
  return states(root, g);
}
// One bed of a field. Frames: turf lifted / tilled / sown / sprouts / knee-high / coming into ear / ripe / stubble.
export function makeBed() {
  const root = new THREE.Group(), g = Array.from({ length: 8 }, () => group(root)), r = rand(5), tilled = new THREE.Group();
  tilled.add(at(box(1.06, 0.04, 1.06, P.furrow), 0, 0.02, 0)); for (let i = 0; i < 4; i++) tilled.add(at(box(1.06, 0.07, 0.13, P.furrowLight), 0, 0.045, -0.39 + i * 0.26));
  g[0].add(at(box(1.06, 0.04, 1.06, '#4f3b2c'), 0, 0.02, 0));
  for (let i = 0; i < 9; i++) g[0].add(scaled(at(blob(0.07 + r() * 0.04, i % 2 ? '#5f4836' : '#44322a', i, 0, 0.35), (r() - 0.5) * 0.85, 0.05, (r() - 0.5) * 0.85), 1.2, 0.6, 1));
  g[0].add(set(at(box(0.3, 0.07, 0.22, '#5f4836'), -0.36, 0.075, -0.4, 0, 0.3, 0), at(box(0.3, 0.03, 0.22, '#4c7d44'), -0.36, 0.125, -0.4, 0, 0.3, 0)));
  for (let f = 1; f < 8; f++) g[f].add(tilled.clone());
  for (let row = 0; row < 4; row++) for (let i = 0; i < 6; i++) {
    const x = -0.44 + i * 0.176 + (r() - 0.5) * 0.06, z = -0.39 + row * 0.26 + (r() - 0.5) * 0.05, k = 0.85 + r() * 0.3;
    g[2].add(at(box(0.035, 0.03, 0.035, '#ead99a'), x, 0.09, z));
    g[3].add(at(box(0.04, 0.09, 0.04, P.sprout), x, 0.12, z));
    g[4].add(at(box(0.07, 0.4 * k, 0.07, i % 2 ? P.sprout : '#5a9a52'), x, 0.08 + 0.2 * k, z));
    g[5].add(at(box(0.06, 0.7 * k, 0.06, i % 2 ? '#6fa84e' : '#5a9a52'), x, 0.08 + 0.35 * k, z), at(box(0.09, 0.14, 0.09, '#a9c46a'), x, 0.1 + 0.7 * k, z));
    g[6].add(at(box(0.06, 0.78 * k, 0.06, i % 2 ? P.grainDark : P.grain), x, 0.08 + 0.39 * k, z), at(box(0.1, 0.16, 0.1, P.grain), x, 0.1 + 0.78 * k, z));
    if ((i + row) % 2) g[7].add(at(box(0.05, 0.1, 0.05, P.grainDark), x, 0.12, z));
  }
  return states(root, g);
}
// A bound sheaf standing on its butt: straw below the band, the ears spreading above it.
const sheaf = () => set(at(cyl(0.065, 0.115, 0.34, '#c9a23e'), 0, 0.17, 0), at(cyl(0.08, 0.08, 0.05, STRAW_DARK), 0, 0.345, 0), at(cyl(0.16, 0.07, 0.2, P.grain), 0, 0.46, 0), at(cyl(0.07, 0.16, 0.1, P.grainDark), 0, 0.61, 0));
// Sheaves stood together in the field. Frames: one / two / a stook.
export function makeStook() {
  const root = new THREE.Group(), g = [0, 1, 2].map(() => group(root)), lean = (x, z, by = 0.3) => { const m = sheaf(), d = Math.hypot(x, z) || 1; m.position.set(x, 0, z); m.rotation.set(-z / d * by, 0, x / d * by); return m; };
  g[0].add(at(sheaf(), 0, 0, 0, 0.06, 0, 0.05));
  g[1].add(lean(-0.17, 0), lean(0.17, 0));
  for (const [x, z] of [[-0.2, -0.16], [0.2, -0.16], [-0.2, 0.16], [0.2, 0.16]]) g[2].add(lean(x, z, 0.34));
  g[2].add(lean(0, -0.3, 0.4), lean(0, 0.3, 0.4));
  return states(root, g);
}
// A deer brought down, lying on its side: legs toward +X, the two underneath folded and the upper two standing out stiff,
// its neck bent back so the head lies by its shoulder. Frames: whole / butchered.
// It is drawn in close on purpose: nothing on the ground is further than 0.6 from the middle (|x| + |z|), so a 48 pixel cell holds it whichever way it is turned.
export function makeCarcass() {
  const root = new THREE.Group(), whole = group(root), cutUp = group(root), COAT = '#b07a4c', DARK = '#6b4a36', PALE = '#e6d8b0';
  whole.add(at(box(0.32, 0.28, 0.82, COAT), 0, 0.14, 0), at(box(0.05, 0.2, 0.72, DARK), 0.17, 0.12, 0), at(box(0.12, 0.1, 0.07, '#f3e7c4'), -0.04, 0.2, -0.43));
  whole.add(beam(0.17, 0.05, 0.28, 0.37, 0.05, 0.06, 0.07, DARK), beam(0.17, 0.05, -0.3, 0.38, 0.05, -0.07, 0.07, DARK));
  whole.add(beam(0.14, 0.22, 0.3, 0.52, 0.2, 0.33, 0.07, DARK), beam(0.14, 0.22, -0.3, 0.52, 0.2, -0.33, 0.07, DARK));
  whole.add(beam(-0.06, 0.11, 0.37, -0.27, 0.095, 0.22, 0.15, COAT), at(box(0.16, 0.15, 0.24, COAT), -0.28, 0.08, 0.08), at(box(0.1, 0.1, 0.1, DARK), -0.28, 0.06, -0.08));
  whole.add(at(box(0.04, 0.1, 0.06, COAT), -0.36, 0.17, 0.17), beam(-0.33, 0.14, 0.14, -0.45, 0.4, 0.18, 0.04, PALE), beam(-0.25, 0.14, 0.14, -0.19, 0.42, 0.22, 0.04, PALE), beam(-0.41, 0.3, 0.17, -0.5, 0.36, 0.06, 0.035, PALE));
  // butchered: the hide spread flesh side up, the ribs on it, the joints stacked beside, the antlers kept
  cutUp.add(at(box(0.56, 0.03, 0.4, COAT), 0.04, 0.015, 0), at(box(0.46, 0.032, 0.3, '#d9b890'), 0.04, 0.02, 0), at(box(0.035, 0.04, 0.3, BONE), -0.02, 0.07, 0));
  for (let i = 0; i < 4; i++) cutUp.add(at(box(0.24, 0.035, 0.035, BONE), 0.1, 0.06, -0.12 + i * 0.08, 0, 0, 0.12));
  for (const [x, y, z, rad, i] of [[-0.3, 0.07, 0.12, 0.11, 1], [-0.32, 0.06, -0.1, 0.1, 2], [-0.24, 0.17, 0.02, 0.09, 3]]) cutUp.add(scaled(at(blob(rad, i % 2 ? MEAT : '#b04c42', i, 1, 0.25), x, y, z), 1.15, 0.7, 1));
  cutUp.add(at(box(0.04, 0.04, 0.16, BONE), -0.3, 0.1, 0.24, 0, 0.5, 0), beam(0.0, 0.04, 0.27, 0.16, 0.14, 0.33, 0.035, PALE), beam(0.02, 0.04, 0.27, -0.1, 0.14, 0.36, 0.035, PALE));
  return states(root, [whole, cutUp]);
}
// Someone wrapped for burial, lying along Z, head toward +Z. About 1.4 long, so a 56 pixel cell holds it whichever way it is turned.
export function makeBody() {
  const root = new THREE.Group(), zc = -0.07, half = 0.62;
  root.add(scaled(at(blob(0.2, LINEN, 4, 1, 0.1), 0, 0.125, zc), 1, 0.62, half / 0.2), scaled(at(blob(0.14, LINEN, 7, 1, 0.1), 0, 0.125, 0.55), 1, 0.85, 1.05));
  for (const z of [-0.45, -0.1, 0.25]) { const w = 0.212 * Math.sqrt(1 - ((z - zc) / half) ** 2) + 0.004, band = part(new THREE.CylinderGeometry(w, w, 0.05, 8).rotateX(PI / 2), SACK_DARK); band.scale.y = 0.62; band.position.set(0, 0.125, z); root.add(band); }
  return { object: root, frames: 1, pose: () => {} };
}
