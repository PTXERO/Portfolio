// Emberwick Saga, the page: marks laid over the picture (moved from demo/saga.js). The ring under whoever is chosen, and
// the aim where a power of the weather would land. Since build 35 the strokes from the sky the simulation sends (news.js):
// a bolt of lightning (drawn by weatherview.js), a falling star's streak and landing, and a bloom.
import * as THREE from 'three';
import { WALKS } from '../sim.js?b=65';
import { sim, N, stage, ground2, view, wx, TAU, hash, time, frame, light } from './hub.js?b=65';
import { folk } from './folk.js?b=65';
import { people, sky } from './news.js?b=65';
import { strike } from './weatherview.js?b=65';
import { unlanded, setResync } from './statics.js?b=65';
import { FLOWERS } from './groundview.js?b=65';

const at = [0, 0, -1];
export let ring = null, aim = null;
// The ring under whoever is chosen. It lies on the ground where their figure is drawn, as wide as they are, and it is
// drawn in two halves: the far half before anybody stands on it (after the ground: see bind()), so their figure hides
// it as it would a ring painted on the ground; the near half last of all, tested against what is drawn in front of it,
// so a house or a wall between it and the eye hides it as it hides them. That half is drawn a little nearer the eye than
// it lies (0.6 m along the line of sight: the view is square-on, so it is drawn on the same pixels), so the grass at
// their feet and their own figure do not hide it; anything further in front, a house they stand behind, does.
const circle = (from, n) => new THREE.BufferGeometry().setFromPoints(Array.from({ length: n }, (_, i) => { const a = (from + i / 20) * TAU; return new THREE.Vector3(Math.cos(a) * 0.5, 0.03, Math.sin(a) * 0.5); }));
function placeRing() {
  const { who } = view;
  // The ring goes where the figure is drawn (through a doorway, on the door's path, not the room's middle) and is as wide
  // as they are; once the doorway has taken them it marks nothing, so it goes too.
  const we = who && folk.get(who.id), c = who && people.get(who.id);                // (c: the page's copy of them, news.js)
  ring.visible = !!c && !c.in && c.age >= WALKS && !(we && we.sprite.object.visible && we.fade >= 1);
  if (ring.visible) { if (we) ring.position.set(wx(we.x), 0, wx(we.z)); else { sim.pos(c, at); ring.position.set(wx(at[0]), 0, wx(at[1])); } ring.scale.setScalar(we ? Math.max(0.5, Math.min(1, we.tall / 0.95)) : 1); }
}
// --- strokes from the sky (build 35) ---------------------------------------------------------------------------------
// Each 'sky' message is taken up in the frame it comes (before anything is drawn): a bolt goes to weatherview.js; a star
// and a bloom are drawn here. What the world changed on the ground at the spot (a star's scorch, a bloom's richer soil:
// sim.dirty) is held back from the ground's painting until the picture reaches it: the scorch until the star lands, the
// green tile by tile as the bloom spreads out to it; and a star's lump waits for its landing too (statics.js unlanded).
// Only the picture is held back, by a second or two: the world has them at once. All of it in whole texels: lines and
// points drawn on the picture's own grid, lit by the kit's lights (a stroke's light is one of the six).
const STARS = [], BLOOMS = [], held = new Map(), at2 = new THREE.Vector3();          // held: tile -> the time it is painted
const FALL = 1.2, RING = 0.9, GLOW = 1.4, SPREAD = 1.7, FLOWERED = 11;
const snap = (p) => { for (const axis of [stage.right, stage.up]) { const a = p.dot(axis); p.addScaledVector(axis, Math.round(a / stage.texel) * stage.texel - a); } return p; };
const additive = (r, g, b) => new THREE.LineBasicMaterial({ color: new THREE.Color(r, g, b), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });     // (on the ground: what stands in front hides it)
function hold(i, until) { if (sim.dirty.has(i)) { held.set(i, until); sim.dirty.delete(i); } }
// A falling star: a white-hot head with a tail that cools to nothing, across the sky from one side and down onto the spot,
// quicker as it comes; then a ring of light runs out over the ground, a second after it, and the spot glows white-gold.
function fall(x, z) {
  const gx = wx(x), gz = wx(z), r = stage.right, dir = (gx - stage.focus.x) * r.x + (gz - stage.focus.z) * r.z < 0 ? -1 : 1;      // (it comes from the side the middle of the picture is on)
  const from = new THREE.Vector3(gx - r.x * dir * 10, 11, gz - r.z * dir * 10), to = new THREE.Vector3(gx, 0.15, gz);
  const trail = new THREE.BufferGeometry(); trail.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)); trail.setAttribute('color', new THREE.BufferAttribute(new Float32Array([3.2, 3, 2.4, 2.4, 1.6, 0.6, 2.4, 1.6, 0.6, 0, 0, 0]), 3));
  const tail = new THREE.Group();                                                   // (three texels wide: a hot core, a cooler texel either side of it)
  for (const [off, k] of [[0, 1], [1, 0.45], [-1, 0.45]]) { const l = new THREE.LineSegments(trail, new THREE.LineBasicMaterial({ vertexColors: true, color: new THREE.Color(k, k * 0.85, k * 0.6), depthTest: false, transparent: true, blending: THREE.AdditiveBlending })); l.position.copy(stage.up).multiplyScalar(off * stage.texel); l.frustumCulled = false; l.renderOrder = 997; tail.add(l); }
  tail.geometry = trail; tail.material = { dispose: () => tail.children.forEach((l) => l.material.dispose()) };
  const head = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3)), new THREE.PointsMaterial({ size: 3, sizeAttenuation: false, color: new THREE.Color(4, 3.8, 3.2), depthTest: false, transparent: true, blending: THREE.AdditiveBlending }));
  const rings = [0, 1].map((k) => { const m = new THREE.LineLoop(circle(0, 20), additive(2.6, 2.1, 1.1)); m.position.set(gx, 0.03, gz); m.visible = false; return m; });
  for (const o of [tail, head, ...rings]) { o.frustumCulled = false; o.renderOrder = 997; stage.scene.add(o); }
  const key = `${x},${z}`; unlanded.add(key); hold(Math.floor(z) * N + Math.floor(x), Infinity);
  STARS.push({ x: gx, z: gz, tile: Math.floor(z) * N + Math.floor(x), key, t0: time, from, to, tail, head, rings, landed: false });
}
function stars() {
  for (let i = STARS.length - 1; i >= 0; i--) {
    const s = STARS[i], t = time - s.t0, k = Math.min(1, t / FALL), e = k ** 1.4;
    if (k < 1) {
      const p = snap(at2.copy(s.from).lerp(s.to, e)), pos = s.tail.geometry.attributes.position, back = (len) => snap(s.from.clone().lerp(s.to, Math.max(0, e - len)));
      const mid = back(0.08), end = back(0.3); pos.setXYZ(0, p.x, p.y, p.z); pos.setXYZ(1, mid.x, mid.y, mid.z); pos.setXYZ(2, mid.x, mid.y, mid.z); pos.setXYZ(3, end.x, end.y, end.z); pos.needsUpdate = true;
      s.head.geometry.attributes.position.setXYZ(0, p.x, p.y, p.z); s.head.geometry.attributes.position.needsUpdate = true;
    } else if (!s.landed) {
      s.landed = true; s.tail.visible = s.head.visible = false; unlanded.delete(s.key); setResync(true); held.set(s.tile, 0);   // it lands: the lump, the scorch
    }
    if (s.landed) s.rings.forEach((m, j) => { const u = (t - FALL - j * 0.18) / RING; m.visible = u > 0 && u < 1; if (m.visible) { const f = 1 - u; m.scale.setScalar(0.4 + 4.2 * (1 - f * f)); m.material.color.setRGB(2.6 * f, 2.1 * f, 1.1 * f); } });
    if (t > FALL + GLOW + 0.3) { for (const o of [s.tail, s.head, ...s.rings]) { stage.scene.remove(o); o.geometry.dispose(); o.material.dispose(); } STARS.splice(i, 1); }
  }
}
// A bloom: a ring of green-gold runs out from the spot to the edge of what was made richer, the ground greening tile by
// tile as it passes, and flowers (the ground's own colours, a pixel or two each) come up behind it, stay a while and go
// back into the grass, which keeps its richer green.
function bloom(x, z) {
  const gx = wx(x), gz = wx(z), cx = Math.floor(x), cz = Math.floor(z), tiles = [];
  for (let dz = -8; dz <= 8; dz++) for (let dx = -8; dx <= 8; dx++) { const tx = cx + dx, tz = cz + dz, i = tz * N + tx; if (tx < 0 || tz < 0 || tx >= N || tz >= N || !sim.dirty.has(i)) continue; const at = time + 0.1 + Math.hypot(dx, dz) / 8 * SPREAD; hold(i, at); tiles.push([tx, tz, at]); }
  const SPROUT = ['#3f8a34', '#58a843', '#7cc455'], fl = [], sp = [];
  for (const [tx, tz, at] of tiles) for (let k = 0; k < 6; k++) {
    const h = hash(tx * 7919 + tz * 104729 + k * 31), u = hash(h * 1e6 + 1), w = hash(h * 1e6 + 2);
    if (k < 2) { if (h < 0.55) fl.push([tx + 0.15 + 0.7 * u, tz + 0.15 + 0.7 * w, at + 0.3 + 0.2 * k, FLOWERS[1 + Math.floor(hash(h * 1e6 + 3) * (FLOWERS.length - 1))]]); }
    else if (h < 0.85) sp.push([tx + u, tz + w, at + 0.04 * k, SPROUT[k % 3]]);
  }
  const layer = (list, size, map, y) => {
    list.sort((p, q) => p[2] - q[2]);
    const pos = new Float32Array(list.length * 3), col = new Float32Array(list.length * 3), c = new THREE.Color();
    list.forEach(([fx2, fz2, , hex], i) => { const p = snap(at2.set(wx(fx2), y, wx(fz2))); pos.set([p.x, p.y, p.z], i * 3); c.set(hex); col.set([c.r, c.g, c.b], i * 3); });
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setDrawRange(0, 0);
    const o = new THREE.Points(g, new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, map: map || null, alphaTest: map ? 0.5 : 0 }));
    o.when = list.map((f) => f[2]); return o;
  };
  const layers = [layer(sp, 2, null, 0.22), layer(fl, 3, petals(), 0.45)];         // green shoots, and flowers on their stalks over the grass: a cross of five texels, the ground's own colours
  const ring = new THREE.LineLoop(circle(0, 20), additive(0.9, 1.7, 0.5)); ring.position.set(gx, 0.03, gz);
  for (const o of [...layers, ring]) { o.frustumCulled = false; o.renderOrder = 997; stage.scene.add(o); }
  BLOOMS.push({ x: gx, z: gz, t0: time, layers, ring });
}
// a flower, three texels by three: a cross (tinted by each flower's colour), its corners empty
let petalMap = null;
function petals() {
  if (petalMap) return petalMap;
  const c = document.createElement('canvas'); c.width = c.height = 3; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(1, 0, 1, 3); g.fillRect(0, 1, 3, 1);
  petalMap = new THREE.CanvasTexture(c); petalMap.magFilter = petalMap.minFilter = THREE.NearestFilter; petalMap.generateMipmaps = false; return petalMap;
}
function blooms() {
  for (let i = BLOOMS.length - 1; i >= 0; i--) {
    const b = BLOOMS[i], t = time - b.t0, u = t / SPREAD;
    b.ring.visible = u < 1; if (u < 1) { b.ring.scale.setScalar(0.5 + 8 * u); const f = 1 - u * u; b.ring.material.color.setRGB(0.9 * f, 1.7 * f, 0.5 * f); }
    for (const o of b.layers) { let n = 0; while (n < o.when.length && o.when[n] <= time) n++; o.geometry.setDrawRange(0, n); o.material.opacity = t < FLOWERED - 3 ? 1 : Math.max(0, (FLOWERED - t) / 3); o.material.color.setScalar(1 - 0.7 * view.dark); }
    if (t > FLOWERED) { for (const o of [...b.layers, b.ring]) { stage.scene.remove(o); o.geometry.dispose(); o.material.dispose(); } BLOOMS.splice(i, 1); }
  }
}
// --- the sign of a press (build 39) -------------------------------------------------------------------------------------
// Each press of a power shows its own sign at once where it was pointed, whatever the world makes of the press (it may
// wait its turn, or only add to what is gathering): a ring running out over the ground, and over it a sign of its own, in
// whole texels: a knot of cloud that flickers and rumbles (lightning), a cloud that lets a few drops go (rain), a glint
// high up (a falling star), motes rising off the ground (bounty), a second ring, like a call (wolves, a stranger). It
// changes nothing and lights nothing; it is gone in a second and a half.
const SIGNS = [], SIGN = 1.5;
const TINT = { rain: [0.5, 0.9, 1.6], lightning: [1.3, 1.3, 1.9], wolves: [1, 1, 1.1], stranger: [1.5, 1.2, 0.7], bounty: [0.9, 1.7, 0.5], star: [2, 1.8, 1.2], calm: [1.5, 1.7, 2], warn: [2, 2, 1.8], heal: [2, 1.6, 0.8], hasten: [2.2, 1.7, 0.5], blessing: [2.1, 1.9, 1.1] };
export function sign(kind, x, z) {
  const gx = wx(x), gz = wx(z), c = TINT[kind] || [1, 1, 1], sky = kind === 'lightning' || kind === 'rain' || kind === 'star' || kind === 'calm' || kind === 'warn', n = kind === 'star' ? 1 : 16;
  const rings = [0, 1].map(() => { const m = new THREE.LineLoop(circle(0, 20), additive(...c)); m.position.set(gx, 0.03, gz); m.visible = false; return m; });
  const pos = new Float32Array(n * 3), base = [];
  for (let i = 0; i < n; i++) { const k = Math.floor(x) * 7919 + Math.floor(z) * 104729 + i * 31, u = hash(k), w = hash(k + 17); base.push(kind === 'star' ? [0, 9, 0] : sky ? [(u - 0.5) * 2.2, 5.2 + w * 0.6, (w - 0.5) * 1.2] : [(u - 0.5) * 2.4, 0.1 + w * 0.3, (w - u) * 1.6]); }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: kind === 'star' ? 3 : sky ? 4 : 2, sizeAttenuation: false, color: new THREE.Color(...c), transparent: true, depthTest: false, depthWrite: false }));
  pts.name = 'sign'; for (const o of [...rings, pts]) { o.frustumCulled = false; o.renderOrder = 997; stage.scene.add(o); }
  SIGNS.push({ kind, gx, gz, base, pts, rings, t0: time, c, sky });
}
function signs() {
  for (let i = SIGNS.length - 1; i >= 0; i--) {
    const s = SIGNS[i], t = time - s.t0, f = Math.max(0, 1 - t / SIGN), pos = s.pts.geometry.attributes.position;
    s.rings.forEach((m, j) => { const u = (t - j * (s.kind === 'wolves' || s.kind === 'stranger' ? 0.45 : 0.2)) / 0.9; m.visible = u > 0 && u < 1; if (m.visible) { m.scale.setScalar(0.3 + 2.4 * u); m.material.color.setRGB(s.c[0] * (1 - u), s.c[1] * (1 - u), s.c[2] * (1 - u)); } });
    s.base.forEach((b, j) => { const fall = s.kind === 'rain' && j % 3 === 0 ? Math.min(5, t * 6) : 0, rise = s.kind === 'bounty' || s.kind === 'heal' ? t * (0.8 + (j % 4) * 0.3) : 0, apart = s.kind === 'calm' ? 1 + t * 1.6 : 1; at2.set(s.gx + b[0] * apart, b[1] - fall + rise, s.gz + b[2] * apart); snap(at2); pos.setXYZ(j, at2.x, at2.y, at2.z); });
    pos.needsUpdate = true;
    // (a cloud is dark, and flickers twice: the lightning's rumble before anything falls; a star's glint twinkles)
    const k = s.kind === 'lightning' ? (Math.abs(t - 0.25) < 0.06 || Math.abs(t - 0.6) < 0.05 ? 1 : 0.3) : s.kind === 'rain' ? 0.45 : s.kind === 'star' ? 0.6 + 0.4 * Math.sin(t * 24) : 1;
    s.pts.material.color.setRGB(s.c[0] * k, s.c[1] * k, s.c[2] * k); s.pts.material.opacity = Math.min(1, f * 3);
    if (t > SIGN) { for (const o of [...s.rings, s.pts]) { stage.scene.remove(o); o.geometry.dispose(); o.material.dispose(); } SIGNS.splice(i, 1); }
  }
}
function skyStep() {
  if (sky.length) { for (const m of sky) if (m.what === 'bolt') strike(m.x, m.z); else if (m.what === 'star') fall(m.x, m.z); else if (m.what === 'bloom') bloom(m.x, m.z); else if (m.what === 'howl') sign('wolves', m.x, m.z); else if (m.what === 'road') sign('stranger', m.x, m.z); else if (m.what === 'forge') sparks(m.x, m.z); else if (m.what === 'calm' || m.what === 'heron' || m.what === 'heal' || m.what === 'hasten' || m.what === 'bless' || m.what === 'unbless' || m.what === 'giveup' || m.what === 'decay') blessing(m.what, m.x, m.z); sky.length = 0; }
  if (held.size) { const d = sim.dirty; for (const [i, when] of held) { if (time >= when) { held.delete(i); d.add(i); } else d.delete(i); } }
}
function strokes() { if (STARS.length) stars(); if (BLOOMS.length) blooms(); if (SIGNS.length) signs(); if (SPARKS.length) sparked(); if (BLESS.length) blessed(); }
export function installPage() {
  ring = new THREE.Group(); ring.name = 'selection'; ring.rotation.y = Math.atan2(ground2.x, ground2.z);       // local +z towards the camera
  const nearer = new THREE.Vector3(0, stage.back.y, Math.hypot(stage.back.x, stage.back.z)).multiplyScalar(0.6);      // (towards the eye, in the ring's own frame)
  for (const [from, order, front] of [[0.5, -1, false], [0, 998, true]]) {
    const half = new THREE.Line(circle(from, 11), new THREE.LineBasicMaterial({ color: new THREE.Color(1.6, 1.3, 0.5), depthTest: front, depthWrite: false, transparent: front }));
    if (front) half.position.copy(nearer);
    half.renderOrder = order; half.frustumCulled = false; ring.add(half);
  }
  stage.scene.add(ring);
  aim = new THREE.LineLoop(circle(0, 20), new THREE.LineBasicMaterial({ color: new THREE.Color(0.6, 1.4, 1.8), depthTest: false, transparent: true })); aim.renderOrder = 998; aim.frustumCulled = false; aim.scale.setScalar(3); aim.visible = false; stage.scene.add(aim);
  frame(92, 'ring', placeRing);
  frame(31, 'sky', skyStep); frame(93, 'strokes', strokes); light('stroke', strokeLight);
}
// --- (build 40) the world's own answers to a god's gifts --------------------------------------------------------------
// 'howl': a called pack sets off back to the hills (the wolves' two pale rings, where they gather); 'road': a household
// comes in at the edge of the land (the stranger's warm rings), or (build 41) one the lightning drove out sets off down the
// road, where the road leaves the village; 'forge': sky-iron struck at the smithy or the fire, a
// burst of sparks: hot points thrown up and falling back, white to orange to nothing, in a second and a half, each a
// texel, lit by nothing (the fire beside them is the light). The world has gone on: these only show it.
const SPARKS = [], SPARK = 1.5;
function sparks(x, z) {
  const gx = wx(x), gz = wx(z), n = 24, pos = new Float32Array(n * 3), v = [];
  for (let i = 0; i < n; i++) { const k = Math.floor(x * 31) * 7919 + Math.floor(z * 31) * 104729 + i * 31 + Math.floor(time * 10), u = hash(k), w = hash(k + 7), a = u * TAU; v.push([Math.cos(a) * (0.4 + w), 1.6 + 2.2 * hash(k + 13), Math.sin(a) * (0.4 + w) * 0.6]); }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, color: new THREE.Color(3, 2.4, 1.2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.name = 'sparks'; pts.frustumCulled = false; pts.renderOrder = 997; stage.scene.add(pts);
  SPARKS.push({ gx, gz, v, pts, t0: time });
}
function sparked() {
  for (let i = SPARKS.length - 1; i >= 0; i--) {
    const s = SPARKS[i], t = time - s.t0, pos = s.pts.geometry.attributes.position, f = Math.max(0, 1 - t / SPARK);
    s.v.forEach((u, j) => { at2.set(s.gx + u[0] * t, 0.6 + u[1] * t - 4.5 * t * t, s.gz + u[2] * t); if (at2.y < 0.05) at2.y = 0.05; snap(at2); pos.setXYZ(j, at2.x, at2.y, at2.z); });
    pos.needsUpdate = true; s.pts.material.color.setRGB(3 * f, (2.4 * f) * f, 1.2 * f * f * f); s.pts.material.opacity = Math.min(1, f * 2);
    if (t > SPARK) { stage.scene.remove(s.pts); s.pts.geometry.dispose(); s.pts.material.dispose(); SPARKS.splice(i, 1); }
  }
}
// --- (build 42) the blessings, as the world answers them --------------------------------------------------------------
// 'calm': the storm cloud over the spot breaks up: a mass of dark grey texels high up that drift apart and pale to nothing
// over four seconds, the sky lightening through them. 'heron': a white heron circling three times over the village, a
// little cross of white texels (body and wings beating) wheeling at 5 m, six seconds. 'heal': a warm glow over the one
// eased, gold motes rising round them, three seconds. Each in whole texels, lit by nothing but its own colour.
// (build 58) 'hasten': gold motes spiralling down onto the one whose work was hastened, three seconds. 'bless': a wide
// ring of warm motes coming down over the whole village, five seconds; while the blessing holds the village keeps a soft
// warm light (strokeLight). 'unbless': the same motes rising off it and going out, four seconds, as the blessing passes.
// 'giveup' and 'decay' (a site given up, and a step of it falling in): a puff of grey-brown dust off the site that
// settles, three seconds and two and a half.
const BLESS = [], BLESSED = { calm: 4, heron: 6, heal: 3, hasten: 3, bless: 5, unbless: 4, giveup: 3, decay: 2.5 };
function blessing(what, x, z) {
  const gx = wx(x), gz = wx(z), n = what === 'calm' ? 48 : what === 'heron' ? 5 : what === 'bless' || what === 'unbless' ? 64 : 32, pos = new Float32Array(n * 3), base = [];
  for (let i = 0; i < n; i++) { const k = Math.floor(x * 7) * 7919 + Math.floor(z * 7) * 104729 + i * 31, u = hash(k), w = hash(k + 17), a = u * TAU; base.push(what === 'giveup' || what === 'decay' ? [Math.cos(a) * w * 1.6, 0.2 + hash(k + 5) * 0.5, Math.sin(a) * w * 1.2] : what === 'hasten' ? [a, 0.3 + w * 0.4, i / n] : what === 'bless' || what === 'unbless' ? [Math.cos(a) * (2 + w * 5), hash(k + 5), Math.sin(a) * (2 + w * 5)] : what === 'calm' ? [Math.cos(a) * w * 3, 5.6 + hash(k + 5) * 1.2, Math.sin(a) * w * 2] : what === 'heal' ? [Math.cos(a) * 0.5 * w, 0.2 + w * 0.6, Math.sin(a) * 0.4 * w] : [[0, 0], [0.18, 0], [-0.18, 0], [0, 0.12], [0, -0.12]][i].concat(0)); }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)), c = what === 'giveup' ? [0.62, 0.56, 0.48] : what === 'decay' ? [0.55, 0.45, 0.33] : what === 'calm' ? [0.35, 0.38, 0.45] : what === 'heron' ? [2.2, 2.2, 2.1] : what === 'bless' ? [2.1, 1.9, 1.1] : what === 'unbless' ? [1.5, 1.45, 1.2] : what === 'hasten' ? [2.2, 1.7, 0.45] : [1.9, 1.25, 0.3];
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: what === 'calm' ? 5 : 3, sizeAttenuation: false, color: new THREE.Color(...c), transparent: true, depthTest: false, depthWrite: false }));
  pts.name = what === 'heron' ? 'heron' : what; pts.frustumCulled = false; pts.renderOrder = 997; stage.scene.add(pts);
  BLESS.push({ what, gx, gz, base, pts, c, t0: time });
}
function blessed() {
  for (let i = BLESS.length - 1; i >= 0; i--) {
    const s = BLESS[i], t = time - s.t0, T = BLESSED[s.what], f = Math.max(0, 1 - t / T), pos = s.pts.geometry.attributes.position;
    s.base.forEach((b, j) => {
      if (s.what === 'calm') at2.set(s.gx + b[0] * (1 + t * 0.9), b[1] + t * 0.3, s.gz + b[2] * (1 + t * 0.9));
      else if (s.what === 'heal') at2.set(s.gx + b[0], b[1] + t * (0.5 + (j % 5) * 0.2), s.gz + b[2]);
      else if (s.what === 'giveup' || s.what === 'decay') { const u = t / T; at2.set(s.gx + b[0] * (1 + u * 0.8), b[1] + Math.sin(Math.min(1, u * 1.6) * Math.PI) * 1.4 * (0.5 + (j % 3) * 0.25), s.gz + b[2] * (1 + u * 0.8)); }
      else if (s.what === 'hasten') { const u = Math.min(1, t / T + b[2] * 0.4), a = b[0] + u * 3 * TAU, r = b[1] * (1 - u) + 0.15; at2.set(s.gx + Math.cos(a) * r, 3.2 * (1 - u) + 0.4, s.gz + Math.sin(a) * r); }
      else if (s.what === 'bless') { const u = Math.min(1, t / (T * 0.8) + b[1] * 0.2); at2.set(s.gx + b[0], 7 * (1 - u) + 0.3, s.gz + b[2]); }
      else if (s.what === 'unbless') at2.set(s.gx + b[0] * (1 + t * 0.15), 0.3 + t * (0.8 + b[1]), s.gz + b[2] * (1 + t * 0.15));
      else { const a = t / T * 3 * TAU, r = 3, flap = j > 2 ? 0 : Math.sin(t * 14) * 0.08; at2.set(s.gx + Math.cos(a) * r + b[0] * Math.sin(a), 5 + flap * (j ? 1 : 0) + b[1], s.gz + Math.sin(a) * r * 0.7 - b[0] * Math.cos(a)); }
      snap(at2); pos.setXYZ(j, at2.x, at2.y, at2.z);
    });
    pos.needsUpdate = true;
    const k = s.what === 'calm' ? 1 + (1 - f) * 2.5 : s.what === 'heal' ? 0.6 + 0.4 * Math.sin(t * 9) : 1;      // (the cloud pales as it breaks: the sky behind it shows)
    s.pts.material.color.setRGB(Math.min(2.4, s.c[0] * k), Math.min(2.4, s.c[1] * k), Math.min(2.4, s.c[2] * k)); s.pts.material.opacity = Math.min(1, f * 3);
    if (t > T) { stage.scene.remove(s.pts); s.pts.geometry.dispose(); s.pts.material.dispose(); BLESS.splice(i, 1); }
  }
}
function strokeLight(v, add) {
  for (const s of STARS) { const t = time - s.t0 - FALL; if (t >= 0 && t < GLOW) { const k = (1 - t / GLOW) ** 2; add([s.x, 1.2, s.z, 3.6 * k, 3 * k, 1.8 * k, 12]); } }
  for (const b of BLOOMS) { const t = time - b.t0; if (t < SPREAD * 1.5) { const k = 1 - t / (SPREAD * 1.5); add([b.x, 1.5, b.z, 0.9 * k, 2.1 * k, 0.55 * k, 10]); } }
  for (const s of BLESS) if (s.what === 'heal' || s.what === 'hasten') { const k = Math.max(0, 1 - (time - s.t0) / BLESSED[s.what]); add([s.gx, 1.2, s.gz, 2.2 * k, 1.7 * k, 0.7 * k, 5]); }
  // (build 58) a village under a blessing keeps a soft warm light over it until the blessing passes (village.bless)
  for (const u of (sim && sim.S && sim.S.villages) || []) if (u.bless && u.pop > 0) add([wx(u.x + 0.5), 3, wx(u.z + 0.5), 0.9, 0.8, 0.45, 14]);
}
// Another world bound (demo/saga.js bind): no stroke of the last one is drawn or held back.
export function clearStrokes() {
  for (const s of STARS) for (const o of [s.tail, s.head, ...s.rings]) { stage.scene.remove(o); o.geometry.dispose(); o.material.dispose(); }
  for (const b of BLOOMS) for (const o of [...b.layers, b.ring]) { stage.scene.remove(o); o.geometry.dispose(); o.material.dispose(); }
  for (const s of SIGNS) for (const o of [...s.rings, s.pts]) { stage.scene.remove(o); o.geometry.dispose(); o.material.dispose(); }
  for (const s of SPARKS) { stage.scene.remove(s.pts); s.pts.geometry.dispose(); s.pts.material.dispose(); }
  for (const s of BLESS) { stage.scene.remove(s.pts); s.pts.geometry.dispose(); s.pts.material.dispose(); }
  SIGNS.length = 0; STARS.length = 0; BLOOMS.length = 0; SPARKS.length = 0; BLESS.length = 0; held.clear(); unlanded.clear();
}
