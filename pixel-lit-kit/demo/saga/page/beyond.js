// Emberwick Saga, the page: the land past the valley's rim (build 53). The valley's own ground (groundview.js) is one
// map of its tiles; past its rim the land goes on, and is drawn here: a second ground of the kit's grass, laid only on
// the pieces of land (land.js, 20 m square) near the picture that are not the valley's, each piece painted once from
// position alone (land.js landOf: the same kinds, soil and look the valley's own tiles would have had) into a map that
// wraps round, so that moving on paints only the pieces that come into reach. It shares the valley's grass (its blades,
// flowers, snow, wind and the feet pressing it), so the two meet without a seam. While the picture shows only the
// valley, it is not drawn at all and costs nothing. What grows there is drawn with the valley's trees (statics.js), and
// what a tap there says is told here: land nobody living has been to, and in the valley, land that sleeps.
import * as THREE from 'three';
import { createGround, softener } from '../../../src/index.js?b=54';
import { WATER, SHALLOW, SAND, ROCK } from '../world.js?b=54';
import { CH, pieceOf, MARGIN } from '../land.js?b=54';
import { sim, S, N, HALF, stage, ground2, view, frame, teller, hash, sx } from './hub.js?b=54';
import { ground, BLADES, FLOWERS } from './groundview.js?b=54';
import { landNow } from './statics.js?b=54';

const SLOTS = 8, W = SLOTS * CH, MR = 4, PAD = 3, SIDE = CH + 2 * PAD;       // pieces across the wrapped map; tiles; map pixels to a tile; tiles of margin a piece is softened with
const SHARED = ['uBlade', 'uFlower', 'uFlowerCount', 'uSoil', 'uPress', 'uSnow', 'uMaxH', 'uCols', 'uTuftField', 'uTuftTone'];
let far = null, mask = null, tint = null, slot = null, shown = '', soft = null, look = null, earth = null, a = null, b = null;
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
function paint(L, cx, cz) {
  const x0 = cx * CH - PAD, z0 = cz * CH - PAD;
  for (let z = 0; z < SIDE; z++) for (let x = 0; x < SIDE; x++) {
    const tx = x0 + x, tz = z0 + z, [k, fert] = L.tileAt(tx, tz), j = z * SIDE + x, i = tz * N + tx;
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
  for (let cz = az; cz <= bz; cz++) for (let cx = ax; cx <= bx; cx++) if (!L.home(cx, cz)) want.push([cx, cz]);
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
export function forget() { if (slot) slot.fill(NaN); shown = ''; if (far) far.object.visible = false; }
export const farGround = () => far;

// --- what a tap on the land says (after everything standing there, the path, and the teller's own) ---------------------
function landLine(x, z) {
  if (!S) return null;
  if (x < 0 || z < 0 || x >= N || z >= N) {
    const L = landNow(), [k] = L.tileAt(x, z), what = k === WATER ? 'Water' : k === SHALLOW ? 'Shallow water' : k === SAND ? 'Sand' : k === ROCK ? 'Rock' : 'Grass';
    return `${what}, past the rim of the valley. No one living has been here, or heard of it from anyone who has: the land goes on as it was born, and nobody can go there yet.`;
  }
  const n = sim.napAt ? sim.napAt(x, z) : null; if (!n) return null;
  if (n.asleep) return `This ground sleeps: nobody has come within ${MARGIN} metres of it since ${sinceWords(n.since)}, and every footprint on it has faded. Until somebody comes, its ground is left as it is, and costs the world nothing each day; its trees and beasts live on as anywhere.`;
  return null;
}
function sinceWords(t) {
  const ago = S.t - t, days = Math.floor(ago / 24);
  try { const w = sim.story && sim.story.ago ? sim.story.ago(t) : null; if (w && w.full) return `${w.full} (${w.rel})`; } catch { /* the plain words below */ }
  return days < 1 ? 'earlier today' : days === 1 ? 'yesterday' : `${days} days ago`;
}
export function installPage() {
  frame(101, 'beyond', step);
  teller(95, landLine);
}
