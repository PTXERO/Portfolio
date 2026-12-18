// Emberwick Saga, the page: the land past the valley's rim (build 53). The valley's own ground (groundview.js) is one
// map of its tiles; past its rim the land goes on, and is drawn here: a second ground of the kit's grass, laid only on
// the pieces of land (land.js, 20 m square) near the picture that are not the valley's, each piece painted once from
// position alone (land.js landOf: the same kinds, soil and look the valley's own tiles would have had) into a map that
// wraps round, so that moving on paints only the pieces that come into reach. It shares the valley's grass (its blades,
// flowers, snow, wind and the feet pressing it), so the two meet without a seam. While the picture shows only the
// valley, it is not drawn at all and costs nothing. What grows there is drawn with the valley's trees (statics.js), and
// what a tap there says is told here: land nobody living has been to, and in the valley, land that sleeps.
import * as THREE from 'three';
import { createGround, softener } from '../../../src/index.js?b=68';
import { WATER, SHALLOW, SAND, ROCK, boxOf } from '../world.js?b=68';
import { CH, pieceOf, MARGIN, farKey, farKnownSet } from '../land.js?b=68';
import { farTrees, grownOf, tentWear, WEAR_WORDS } from '../far.js?b=68';
import { sim, S, N, HALF, stage, ground2, view, frame, teller, hash, sx, wx, time, registerStatic, light } from './hub.js?b=68';
import * as P from './props.js?b=68';
import { sheet, place, kill } from './sheets.js?b=68';
import { people as copy } from './news.js?b=68';
import { ground, BLADES, FLOWERS, win, tileLook, outside } from './groundview.js?b=68';
import { landNow } from './statics.js?b=68';

const SLOTS = 8, W = SLOTS * CH, MR = 4, PAD = 3, SIDE = CH + 2 * PAD;       // pieces across the wrapped map; tiles; map pixels to a tile; tiles of margin a piece is softened with
const SHARED = ['uBlade', 'uFlower', 'uFlowerCount', 'uSoil', 'uPress', 'uSnow', 'uMaxH', 'uCols', 'uTuftField', 'uTuftTone'];
let boxKey = '', far = null, mask = null, tint = null, slot = null, shown = '', soft = null, look = null, earth = null, a = null, b = null;
const mod = (v, m) => ((v % m) + m) % m;
function make() {
  const map = () => { const t = new THREE.DataTexture(new Uint8ClampedArray(W * MR * W * MR * 4), W * MR, W * MR); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; };
  mask = map(); tint = map(); slot = new Float64Array(SLOTS * SLOTS).fill(NaN);
  soft = softener(SIDE, MR, 0.375); look = new Float32Array(SIDE * SIDE * 3); earth = new Float32Array(SIDE * SIDE * 4);
  far = createGround(stage, { size: 1, mask, tint, blades: BLADES[0], flowers: FLOWERS, soil: '#3a2f2a', soft: 1 });
  for (const k of SHARED) far.uniforms[k] = ground.uniforms[k];                     // (one grass: the valley's)
  far.object.geometry.dispose(); far.object.geometry = new THREE.BufferGeometry(); far.object.renderOrder = -2; far.object.visible = false;
  stage.scene.add(far.object);
}
// One piece painted into its place in the wrapped map, as groundview.js paintTile and soften paint the valley's tiles
// that nobody has walked, built on or burnt.
// (build 67: a piece of the land's box the ground's window does not hold is painted from the box's own tiles, as the
// window paints them without the footprints: lived land, with its fields, roofs and burnt ground)
const one = new Float32Array(8);
function paint(L, cx, cz) {
  const x0 = cx * CH - PAD, z0 = cz * CH - PAD, [BX, BZ, BW, BH] = boxOf(S);
  for (let z = 0; z < SIDE; z++) for (let x = 0; x < SIDE; x++) {
    const tx = x0 + x, tz = z0 + z, j = z * SIDE + x;
    if (tx >= BX && tz >= BZ && tx < BX + BW && tz < BZ + BH) {
      tileLook((tz - BZ) * BW + tx - BX, tx, tz, one);
      look[j * 3] = one[0]; look[j * 3 + 1] = one[1]; look[j * 3 + 2] = one[2]; earth[j * 4] = one[3]; earth[j * 4 + 1] = one[4]; earth[j * 4 + 2] = one[5]; earth[j * 4 + 3] = one[6];
      continue;
    }
    const [k, fert] = L.tileAt(tx, tz), i = tz * N + tx;
    let r = 0, g = 0, w = 0, tr = 0, tg = 0, tb = 0, ta = 0;
    if (k === WATER) { w = 255; tr = 30; tg = 74; tb = 104; ta = 1; } else if (k === SHALLOW) { w = 255; tr = 58; tg = 118; tb = 136; ta = 1; }
    else if (k === SAND) { r = 14; tr = 176; tg = 152; tb = 106; ta = 1; } else if (k === ROCK) { r = 26; tr = 112; tg = 110; tb = 116; ta = 1; }
    else { r = Math.min(255, 205 + fert * 0.2); g = hash(i * 7 + (tx >> 2) * 31 + (tz >> 2) * 17) < 0.3 ? 40 + fert * 0.75 : 18; }
    look[j * 3] = r; look[j * 3 + 1] = g; look[j * 3 + 2] = w;
    earth[j * 4] = tr * ta; earth[j * 4 + 1] = tg * ta; earth[j * 4 + 2] = tb * ta; earth[j * 4 + 3] = ta;
  }
  const p0 = PAD * MR, p1 = (PAD + CH) * MR, P = W * MR, md = mask.image.data, td = tint.image.data, ox = mod(cx, SLOTS) * CH * MR, oz = mod(cz, SLOTS) * CH * MR;
  a = soft(look, 3, p0, p0, p1, p1, a); b = soft(earth, 4, p0, p0, p1, p1, b);
  for (let z = 0, q = 0; z < CH * MR; z++) for (let x = 0, o = ((oz + z) * P + ox) * 4; x < CH * MR; x++, q++, o += 4) {
    md[o] = a[q * 3]; md[o + 1] = a[q * 3 + 1]; md[o + 2] = a[q * 3 + 2]; md[o + 3] = 255;
    const sa = b[q * 4 + 3]; if (sa > 0.002) { td[o] = b[q * 4] / sa; td[o + 1] = b[q * 4 + 1] / sa; td[o + 2] = b[q * 4 + 2] / sa; td[o + 3] = sa * 255; } else td[o] = td[o + 1] = td[o + 2] = td[o + 3] = 0;
  }
  stage.patch(mask, ox, oz, CH * MR, CH * MR); stage.patch(tint, ox, oz, CH * MR, CH * MR);
  slot[mod(cz, SLOTS) * SLOTS + mod(cx, SLOTS)] = cx * 65536 + cz;
}
// The ground laid on the pieces painted for where they are now: a square of the plane to each (in the kit's ground's own
// frame, a plane turned to lie flat: its y is the world's -z).
function lay(pieces) {
  const key = pieces.map((p) => p.join(',')).join(';'); if (key === shown) return; shown = key;
  const pos = new Float32Array(pieces.length * 12), idx = [];
  pieces.forEach(([cx, cz], n) => {
    const x0 = cx * CH - HALF, x1 = x0 + CH, z0 = cz * CH - HALF, z1 = z0 + CH;
    pos.set([x0, -z0, 0, x0, -z1, 0, x1, -z1, 0, x1, -z0, 0], n * 12); const v = n * 4; idx.push(v, v + 1, v + 3, v + 1, v + 2, v + 3);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  far.object.geometry.dispose(); far.object.geometry = g;
}
// Each frame: which pieces past the rim are in reach of the picture; those not yet painted are painted (nearest first,
// for a few milliseconds a frame, at least one); the ground is laid on those that are, or hidden when there are none.
function step() {
  if (!ground || !S) return;
  const L = landNow(), r = stage.right, g = ground2, hw = stage.width * stage.texel / 2 + 4, hh = stage.height * stage.texel / 2 / Math.max(0.2, stage.back.y) + 8;
  const ex = Math.abs(r.x) * hw + Math.abs(g.x) * hh, ez = Math.abs(r.z) * hw + Math.abs(g.z) * hh, fx = sx(stage.focus.x), fz = sx(stage.focus.z);
  const ax = pieceOf(fx - ex), bx = pieceOf(fx + ex), az = pieceOf(fz - ez), bz = pieceOf(fz + ez), want = [];
  const [gx, gz, gn] = win(), bk = boxOf(S).join(), held = (cx, cz) => cx * CH >= gx && cz * CH >= gz && cx * CH < gx + gn && cz * CH < gz + gn;
  if (bk !== boxKey) { boxKey = bk; if (slot) slot.fill(NaN); }                      // (the box grew: what it now holds is lived land)
  for (const [k, [cx, cz]] of outside) { outside.delete(k); if (slot && slot[mod(cz, SLOTS) * SLOTS + mod(cx, SLOTS)] === cx * 65536 + cz) slot[mod(cz, SLOTS) * SLOTS + mod(cx, SLOTS)] = NaN; }
  for (let cz = az; cz <= bz; cz++) for (let cx = ax; cx <= bx; cx++) if (!held(cx, cz)) want.push([cx, cz]);
  if (!want.length) { if (far) far.object.visible = false; return; }
  if (!far) make();
  const pcx = pieceOf(fx), pcz = pieceOf(fz), fit = want.filter(([cx, cz]) => Math.abs(cx - pcx) < SLOTS / 2 && Math.abs(cz - pcz) < SLOTS / 2);
  fit.sort((p, q) => Math.hypot(p[0] - pcx, p[1] - pcz) - Math.hypot(q[0] - pcx, q[1] - pcz));
  const t0 = performance.now(), budget = view.whole ? 12 : 3; let painted = 0;
  for (const [cx, cz] of fit) {
    if (slot[mod(cz, SLOTS) * SLOTS + mod(cx, SLOTS)] === cx * 65536 + cz) continue;
    if (painted && performance.now() - t0 > budget) break;
    paint(L, cx, cz); painted++;
  }
  lay(fit.filter(([cx, cz]) => slot[mod(cz, SLOTS) * SLOTS + mod(cx, SLOTS)] === cx * 65536 + cz));
  far.uniforms.uBounds.value.set(-HALF, -HALF, W, W);
  far.object.visible = true;
}
// Another world bound: whatever was painted was another land.
export function forget() { if (slot) slot.fill(NaN); shown = ''; boxKey = ''; outside.clear(); if (far) far.object.visible = false; }
export const farGround = () => far;

// --- what a tap on the land says (after everything standing there, the path, and the teller's own) ---------------------
function landLine(x, z) {
  if (!S) return null;
  const [BX, BZ, BW, BH] = boxOf(S);
  if (x < BX || z < BZ || x >= BX + BW || z >= BZ + BH) {
    // (build 67: once the land has grown past the valley, its rim is the edge of the land lived on)
    const rimW = S.land.box ? 'past the edge of the land lived on' : 'past the rim of the valley', L = landNow(), [k] = L.tileAt(x, z), what = k === WATER ? 'Water' : k === SHALLOW ? 'Shallow water' : k === SAND ? 'Sand' : k === ROCK ? 'Rock' : 'Grass';
    // (build 60) known past the rim: who walked it first, and what stood there when last looked at
    const r = S.far && S.far.pc && S.far.pc[farKey(pieceOf(x), pieceOf(z))];
    if (r && farKnownSet(S).has(farKey(r.cx, r.cz))) {
      const by = sim.person(r.by), here = farTrees(S, L.piece(r.cx, r.cz), r), cut = here.filter((t) => t.cut).length, grown = grownOf(here).length;
      return `${what}, ${rimW}. ${by ? by.name : 'A scout'} first walked here ${sinceWords(r.t)}. ${grown ? `${grown} grown ${grown === 1 ? 'tree stands' : 'trees stand'} on this piece` : 'No grown tree stands on this piece'}${cut ? `; ${cut} ${cut === 1 ? 'was' : 'were'} felled and ${cut === 1 ? 'is' : 'are'} growing back` : ''}.`;
    }
    return `${what}, ${rimW}. No one living has been here, or heard of it from anyone who has: the land goes on as it was born.`;
  }
  const n = sim.napAt ? sim.napAt(x, z) : null; if (!n) return null;
  // (land asleep is the server's own saving of work, invisible on the ground: a tap says nothing of it)
  return null;
}
function sinceWords(t) {
  const ago = S.t - t, days = Math.floor(ago / 24);
  try { const w = sim.story && sim.story.ago ? sim.story.ago(t) : null; if (w && w.full) return `${w.full} (${w.rel})`; } catch { /* the plain words below */ }
  return days < 1 ? 'earlier today' : days === 1 ? 'yesterday' : `${days} days ago`;
}
// --- what people have made past the rim (build 60): a camp's lean-to, its stacked logs, the fires of a camp and of scouts
// sleeping rough, and the handcart or sledge behind whoever pulls one ------------------------------------------------------
// A fire is lit when it was lit within the last twelve hours (a camp's at dusk, a scout's camp as they lay down: far.js);
// its ashes lie cold for three days after.
function fires(S) {
  const out = [], F = S.far; if (!F) return out;
  for (const c of F.camps) if (c.fire && S.t - c.fire < 72) out.push({ key: `c${c.id}:${c.fire}`, x: c.x, z: c.z + 0.6, lit: S.t - c.fire < 12 && !c.shut });
  for (const t of S.trips || []) if (t.kind === 'far') for (const [x, z, h] of t.camps) if (S.t - h < 72 && S.t >= h) out.push({ key: `t${t.id}:${h}`, x, z, lit: S.t - h < 12 });
  return out;
}
let fireList = [], fireAt = -1;
const firesNow = () => { if (fireAt !== S.t) { fireList = fires(S); fireAt = S.t; } return fireList; };
const carts = new Map();
function pulled() {
  if (!S) return; const seen = new Set();
  for (const p of copy.values()) {
    if (p.carry !== 'cart' && p.carry !== 'sledge') continue; seen.add(p.id);
    const k = `${p.id}:${p.carry}`; let e = carts.get(p.id);
    if (e && e.k !== k) { kill(e.s); e = null; }
    if (!e) { const sl = p.carry === 'sledge' ? 1 : 0; e = { k, s: place(sheet(`logcart${sl}`, () => P.makeLogCart(sl), 8), p.x, p.z) }; carts.set(p.id, e); }
    const at = sim.pos(p), h = p.heading || 0, bx = at[0] - Math.sin(h) * 1.25, bz = at[1] - Math.cos(h) * 1.25;
    e.s.position.set(wx(bx), 0, wx(bz)); e.s.face(h); e.s.frame(p.load > 0 ? 1 : 0); e.s.off = !!p.in;
  }
  for (const [id, e] of carts) if (!seen.has(id)) { kill(e.s); carts.delete(id); }
}
// (build 62) a tap on a tent past the rim: whose, why it was pitched, and how it is wearing
function tentLine(x, z) {
  const tn = (S.far?.tents || []).find((t) => Math.abs(t.x - x) < 1.1 && Math.abs(t.z - z) < 1.1); if (!tn) return null;
  const q = sim.person(tn.by), w = tentWear(tn, S.t), what = tn.k === 'camp' ? 'at the logging camp' : tn.k === 'cart' ? 'by a loaded cart' : 'on a scouting trip';
  return `${q ? `${q.name}'s tent` : 'A tent'}, pitched ${what} past the rim${tn.why ? `: ${tn.why}` : ''}. ${WEAR_WORDS[w]}`;
}
export function installPage() {
  frame(101, 'beyond', step);
  frame(55, 'carts', pulled);
  teller(95, landLine);
  registerStatic('leanto', { each: (S) => (S.far?.camps || []).filter((c) => c.lean), place: (c) => [c.x, c.z - 1.1], key: (c) => c.id, make: () => ['leanto', P.makeLeanTo] });
  // (build 62) the tents past the rim: a scout's for the night, a carter's caught out by the dark, a cutter's at a camp
  registerStatic('fieldtent', { each: (S) => S.far?.tents || [], place: (tn) => [tn.x, tn.z], key: (tn) => tn.id, make: () => ['fieldtent', P.makeFieldTent], frame: (tn) => tentWear(tn, S.t) });
  teller(94, tentLine);
  registerStatic('logstack', { each: (S) => (S.far?.camps || []).filter((c) => c.logs >= 1), place: (c) => [c.x + 0.9, c.z - 0.5], key: (c) => c.id, make: () => ['logstack', P.makeLogStack], frame: (c) => (c.logs < 5 ? 0 : c.logs < 12 ? 1 : c.logs < 25 ? 2 : 3) });
  registerStatic('campfire', { each: firesNow, place: (f) => [f.x, f.z], key: (f) => f.key, make: () => ['campfire', P.makeCampFire], dirs: 1, opts: { glow: 1.8 }, frame: (f) => (f.lit ? Math.floor(time * 7) % 6 : 6) });
  light('campfire', (v, add) => { for (const f of firesNow()) if (f.lit) { const k = (1 + 1.6 * v.dark) * (0.8 + 0.2 * Math.sin(time * 11 + f.x)); add([wx(f.x), 0.8, wx(f.z), 1.4 * k, 0.6 * k, 0.16 * k, 6]); } });
}
