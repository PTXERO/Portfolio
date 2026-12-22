// Emberwick Saga, the page: the weather as the picture shows it (moved from demo/saga.js). The wind in the grass and the
// trees, the sky's light through the day and the year, rain, snow lying and falling, and lightning: a bolt from the
// cloud to what it strikes, its flash and the afterglow on the ground (build 35).
import * as THREE from 'three';
import { kitWind } from '../../../src/glsl.js?b=71';
import { YEAR, SEASON } from '../sim.js?b=71';
import { S, stage, cycle, ground2, K, time, view, TAU, hash, frame, light, wx } from './hub.js?b=71';
import { ground, BLADES } from './groundview.js?b=71';

// --- the wind ------------------------------------------------------------------------
// One wind for the grass, the trees, the bushes, the reeds and the corn, as the picture shows the weather. It is read from
// the weather and never written back: the world unfolds the same whether anybody watches it blow or not. If the weather
// keeps a wind of its own (0 to 1, and a heading in radians), that; otherwise it comes from the kind of day: a gale in a
// storm, a stiff breeze in rain, a light one in snow, and on a clear day calm and breezy by turns, changing over hours.
let air = null; const windDir = new THREE.Vector2(0.8, 0.6); let windAngle = Math.atan2(0.6, 0.8);           // (air: the kit's wind uniforms, kitWind's, once the stage is made)
const breeze = (h) => { const i = Math.floor(h), f = h - i, a = hash(i * 7919 + 101), s = f * f * (3 - 2 * f); return a + (hash((i + 1) * 7919 + 101) - a) * s; };
export const airNow = () => air;                                                   // (build 54: the wind as the picture blows it, for the clouds)
export const windOf = (W) => (Number.isFinite(W.wind) ? 0.3 + 2.7 * W.wind : W.kind === 'storm' ? 2.6 : W.kind === 'rain' ? 1.5 : W.kind === 'snow' ? 0.9 : 0.35 + 0.9 * breeze(S.t / 5));
export function blow(W, dt) {
  air.uWind.value += (windOf(W) - air.uWind.value) * Math.min(1, dt * 0.4);                   // a gale builds and dies away; it does not snap
  if (Number.isFinite(W.dir)) { let d = W.dir - windAngle; d -= Math.round(d / TAU) * TAU; windAngle += Math.sign(d) * Math.min(Math.abs(d), dt * 0.4); windDir.set(Math.cos(windAngle), Math.sin(windAngle)); }
  air.uWindDir.value.copy(windDir); air.uSide.value = windDir.x * stage.right.x + windDir.y * stage.right.z < 0 ? -1 : 1;
  // the gusts drift downwind, quicker the harder it blows; moved here a little at a time, so that the wind can turn without the whole field leaping
  const k = (0.5 + 0.5 * Math.min(air.uWind.value, 2)) * dt; air.uGustA.value.addScaledVector(windDir, 0.7 * k); air.uGustB.value.addScaledVector(windDir, 1.3 * k); air.uGustOn.value = 1;
}
// The kit's sky rises at 6 and sets at 18. Real days stretch and shrink with the season: lay one over the other.
const skyHour = (c) => (c.h >= c.up && c.h <= c.down ? 6 + 12 * (c.h - c.up) / (c.down - c.up) : (18 + 12 * (c.h > c.down ? c.h - c.down : c.h + 24 - c.down) / (24 - c.down + c.up)) % 24);
const tmp = new THREE.Color(), DROPS = 420; let drops = null;
// (build 72) leaves on the wind: in autumn the oaks in colour (statics.js turning) let leaves go, a few in a breeze and
// many in a gale; each falls from a crown and is carried downwind. For the eye only.
const LEAVES = 96, LEAF_TONES = ['#d9772e', '#e89a3c', '#c9453d', '#e0aa3a', '#b4552a']; let leavesPts = null, oaks = () => [];
export function setTurning(f) { oaks = f; }
export let snow = 0;
// Snow lying on the roofs (build 25) needs snow to have fallen: `snowFell` is whether any has since the weather was last
// above freezing (the day's warmth, W.base, at nought or more: the ground's snow then sinks below the roofs' white too,
// see sky). A dry frost whitens the ground with rime, as build 24 draws it, and leaves the roofs as they are (page/statics.js
// lookOf). watchSky is called after every stride the world is lived (an hour at most: demo/saga.js live, ?skip's an hour
// a stride) and on every frame, so neither a fall of snow (an hour at the least: the sky changes on the hour) nor a thaw (a
// day) goes by unseen, however fast time is let pass. A world bound has snow on its roofs only while it is snowing there,
// or if the page saw snow lying on it before: the keeper's note when the world was put away, a marker's own when it was
// left (build 26), or what ?skip's days brought (demo/saga.js binds again after them). What fell before that, the page
// cannot know.
export let snowFell = false;
export function setSnow(v) { snowFell = !!v; }                                     // (what the worker saw: demo/saga/page/ahead.js)
export function watchSky() { const W = S.weather; if (W.kind === 'snow') snowFell = true; else if (W.base >= 0) snowFell = false; }
let rainAmt = 0, flashLight = 0;
function wind() {
  const { W, dt } = view;
  blow(W, dt);
}
function sky() {
  const { sun, W, dt, rate, cal } = view;
  // light, season and weather
  const c = cycle.set(skyHour(sun)); stage.sunShadows = K.moonShadows || c.sunHeight > 0; ground.uniforms.uMaxH.value = K.grassRows; ground.uniforms.uCols.value = K.grassCols;
  watchSky(); const dark = 1 - c.daylight, wet = W.kind === 'rain' || W.kind === 'storm' ? 1 : 0, snowing = W.kind === 'snow' ? 1 : 0;
  rainAmt += (Math.max(wet, snowing) - rainAmt) * Math.min(1, dt * 1.5); snow += ((snowing ? 1 : W.base < 0 ? 0.62 : W.base < 2.5 ? 0.3 : 0) - snow) * Math.min(1, dt * (rate > 30 ? 2 : 0.25));
  stage.uniforms.uSunColor.value.multiplyScalar(1 - 0.55 * rainAmt); stage.post.uMist.value += 0.3 * rainAmt; ground.uniforms.uSnow.value = snow;
  if (flashLight > 0) { stage.post.uExposure.value += flashLight * 0.55; flashLight = Math.max(0, flashLight - dt * 5); }       // (a brief brightening, not a white screen)
  const sp = (S.t % YEAR) / SEASON, s0 = Math.floor(sp) % 4, s1 = (s0 + 1) % 4, mixT = Math.max(0, (sp - Math.floor(sp)) * 3 - 2);
  ground.uniforms.uBlade.value.forEach((col, i) => col.set(BLADES[s0][i]).lerp(tmp.set(BLADES[s1][i]), mixT));
  ground.uniforms.uFlowerCount.value = cal.season >= 2 ? 1 : 6;
  view.dark = dark; view.snowing = snowing;
}
// --- lightning (build 35) ---------------------------------------------------------------------------------------------
// A stroke the simulation sends ('sky', what 'bolt': demo/saga/sim.js, wild.js; handed on by fx.js) is drawn as a bolt:
// a jagged line of whole texels from the cloud, high over the spot, down to what it strikes (the tree, or the ground), a
// white core between two of blue-white, with a fork off it. It shows for a tenth of a second, goes, and strikes again,
// the picture brightening a little with each and the ground under it lit blue-white by the stroke's own light; then the
// ground where it struck glows ember-red and dies away over four seconds (the fire the world lit there burns on as ever).
const BOLTS = [], SEG = 16, H = 18;
let boltLines = null;
export function strike(x, z) {
  const r = stage.right, pts = [], at = (p) => { for (const axis of [stage.right, stage.up]) { const a = p.dot(axis); p.addScaledVector(axis, Math.round(a / stage.texel) * stage.texel - a); } return p; };
  const seed = Math.floor(time * 977 + x * 13 + z * 7), rnd = (i) => hash(seed * 31 + i) * 2 - 1, gx = wx(x), gz = wx(z);
  let side = rnd(0) * 2.5; const top = new THREE.Vector3(gx + r.x * side, H, gz + r.z * side), path = [top];
  for (let i = 1; i <= SEG; i++) { const k = i / SEG, kick = (i % 2 ? 1 : -1) * (0.35 + 0.45 * Math.abs(rnd(i))); side = side * (1 - k) * 0.8 + kick * (1 - k * k) * 1.1; path.push(new THREE.Vector3(gx + r.x * side, H * (1 - k), gz + r.z * side)); }      // (zig and zag, closing on the spot)
  path[SEG].set(gx, 0.1, gz);
  for (let i = 0; i < SEG; i++) pts.push(at(path[i].clone()), at(path[i + 1].clone()));
  const from = 5 + Math.floor((rnd(40) + 1) * 2); let p = path[from].clone(), dir = rnd(41) > 0 ? 1 : -1;      // a fork off the bolt, three or four strides long
  for (let i = 0; i < 4; i++) { const w = i % 2 ? 0.25 : 1.1 + 0.5 * hash(seed + i), q = p.clone().add(new THREE.Vector3(r.x * dir * w, -H / SEG * (0.7 + 0.5 * hash(seed + 9 + i)), r.z * dir * w)); pts.push(at(p.clone()), at(q.clone())); p = q; }
  const geo = new THREE.BufferGeometry().setFromPoints(pts), group = new THREE.Group();
  for (const [off, col] of [[0, boltLines.core], [1, boltLines.side], [-1, boltLines.side]]) { const l = new THREE.LineSegments(geo, col); l.position.copy(stage.right).multiplyScalar(off * stage.texel); l.frustumCulled = false; l.renderOrder = 997; group.add(l); }
  group.visible = false; stage.scene.add(group);
  const embers = [0.35, 0.75].map((rad) => { const m = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 12 }, (_, i) => new THREE.Vector3(Math.cos(i / 12 * TAU) * rad, 0.04, Math.sin(i / 12 * TAU) * rad))), new THREE.LineBasicMaterial({ color: new THREE.Color(2.2, 0.7, 0.15), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.set(gx, 0, gz); m.visible = false; m.renderOrder = 997; m.frustumCulled = false; stage.scene.add(m); return m; });
  BOLTS.push({ x: gx, z: gz, t0: time, group, geo, embers });
}
const SHOW = [[0, 0.11], [0.19, 0.33]], AFTER = 4;                                // when the bolt is seen (s after it strikes); how long the ground glows
function lightning() {
  for (let i = BOLTS.length - 1; i >= 0; i--) {
    const b = BOLTS[i], t = time - b.t0, on = SHOW.some(([a, e]) => t >= a && t < e);
    if (on && !b.group.visible && t < 0.5) flashLight = Math.max(flashLight, t < 0.15 ? 1 : 0.7);
    b.group.visible = on;
    const k = t > 0.33 ? (1 - (t - 0.33) / (AFTER - 0.33)) ** 1.5 : 0; b.embers.forEach((m, j) => { m.visible = k > 0.05 && (j === 0 || k > 0.4); m.material.color.setRGB(2.2 * k, 0.7 * k, 0.15 * k); });      // the ground where it struck, glowing ember-red
    if (t > AFTER) { dropBolt(b); BOLTS.splice(i, 1); }
  }
}
// its light: blue-white while the bolt is seen, then the ember-red glow where it struck
function boltLight(v, add) {
  for (const b of BOLTS) { const t = time - b.t0; if (b.group.visible) add([b.x, 2.5, b.z, 5, 5.4, 7, 16]); else if (t > 0.33) { const k = (1 - (t - 0.33) / (AFTER - 0.33)) ** 2; if (k > 0) add([b.x, 0.4, b.z, 1.8 * k, 0.55 * k, 0.12 * k, 3.2]); } }
}
// Another world bound: no bolt of the last one is still in the sky.
function dropBolt(b) { stage.scene.remove(b.group); b.geo.dispose(); for (const m of b.embers) { stage.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } }
function clearBolts() { for (const b of BOLTS) dropBolt(b); BOLTS.length = 0; flashLight = 0; }
function rain() {
  const { snowing, hw, hh } = view;
  // rain and snow
  drops.visible = rainAmt > 0.03; drops.material.opacity = Math.min(1, rainAmt) * (snowing ? 0.9 : 0.55);
  if (drops.visible) { const pos = drops.geometry.attributes.position, fall = snowing ? 1.6 : 14; for (let i = 0; i < DROPS; i++) { const a = hash(i) * 2 - 1, b = hash(i + 999) * 2 - 1, ph = hash(i + 77) * 9, y = 9 - ((time * fall + ph * 3) % 9); pos.setXYZ(i, stage.focus.x + stage.right.x * a * hw + ground2.x * b * hh * 1.1 + (snowing ? Math.sin(time + ph) * 0.4 : y * 0.12), y, stage.focus.z + stage.right.z * a * hw + ground2.z * b * hh * 1.1); } pos.needsUpdate = true; }
}
function leavesFall() {
  const from = air && leavesPts ? oaks() : [], blowing = air ? air.uWind.value : 0, n = from.length ? Math.min(LEAVES, Math.round(from.length * (1.5 + 3.5 * Math.min(blowing, 2.6)))) : 0;
  leavesPts.visible = n > 0; if (!n) return;
  const pos = leavesPts.geometry.attributes.position, d = air.uWindDir.value;
  for (let i = 0; i < LEAVES; i++) {
    if (i >= n) { pos.setXYZ(i, 0, -50, 0); continue; }
    const e = from[Math.floor(hash(i * 31 + 7) * from.length) % from.length].tree, life = 3.2 + 2.2 * hash(i + 401), ph = ((time + hash(i + 55) * life) % life) / life;
    const top = e[3] * (0.55 + 0.35 * hash(i + 90)), drift = (0.6 + 1.5 * blowing) * ph * life * 0.45, flutter = Math.sin(time * 3.1 + i) * 0.18;
    pos.setXYZ(i, e[0] + (hash(i + 13) - 0.5) * e[2] * 1.6 + d.x * drift + flutter * d.y, Math.max(0.03, top * (1 - ph * ph)), e[1] + (hash(i + 29) - 0.5) * e[2] * 1.6 + d.y * drift - flutter * d.x);
  }
  pos.needsUpdate = true;
}
// A world bound (demo/saga.js bind): no bolt of the last one is drawn, and the snow lies as its weather has it
// (on the roofs, if snow is falling or `lay` says it lay there: the keeper's note, a marker's, or the page's own after
// ?skip; and no thaw has come since).
export function bindWeather(lay = false) { clearBolts(); snow = S.weather.base < 0 ? 0.62 : 0; snowFell = !!lay; watchSky(); }
export function installPage() {
  air = kitWind(stage);
  // Rain and snow: a cloud of points that follows the camera.
  drops = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * 3), 3)), new THREE.PointsMaterial({ size: 1, sizeAttenuation: false, color: new THREE.Color(0.75, 0.85, 1), transparent: true, depthTest: false }));
  drops.frustumCulled = false; drops.renderOrder = 996; stage.scene.add(drops);
  boltLines = { core: new THREE.LineBasicMaterial({ color: new THREE.Color(4, 4, 4.6), depthTest: false, transparent: true }), side: new THREE.LineBasicMaterial({ color: new THREE.Color(0.55, 0.75, 2.4), depthTest: false, transparent: true }) };
  { const col = new Float32Array(LEAVES * 3); for (let i = 0; i < LEAVES; i++) { tmp.set(LEAF_TONES[i % LEAF_TONES.length]); col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b; }
    leavesPts = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(LEAVES * 3), 3)).setAttribute('color', new THREE.BufferAttribute(col, 3)), new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.95, depthTest: false }));
    leavesPts.frustumCulled = false; leavesPts.renderOrder = 995; leavesPts.visible = false; stage.scene.add(leavesPts); }
  frame(10, 'wind', wind); frame(12, 'sky', sky); frame(32, 'lightning', lightning); frame(94, 'drops', rain); frame(95, 'leaves', leavesFall);
  light('bolt', boltLight);
}
