// Emberwick Saga, the page: houses lit and opened (moved from demo/saga.js). Where a building's door is, the step a
// building has reached and its door standing open while somebody goes through, hearth and fire flames; the lights (a
// hearth, a fire, a forge or a brazier, a lamp: hub.light) and the six that shine; and what a tap on a building says.
import * as THREE from 'three';
import { sim, S, stage, time, view, wx, clamp, village, frame, light, picker, LIGHT } from './hub.js?b=36';
import { BUILD, needBy } from '../build.js?b=36';
import { NAME } from '../town.js?b=36';
import { frac } from './groundview.js?b=36';
import { statics, lampsShown } from './statics.js?b=36';

// Where a building's door is, in the building's own space: found from what the open-door frame takes away (the shut door).
export function doorOf(m) {
  if (m.doorAt !== undefined) return m.doorAt; m.doorAt = null; if (!(m.openFrame >= 0) || !m.show) return null;
  const list = [], seen = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; }, box = new THREE.Box3();
  m.object.updateMatrixWorld(true); m.object.traverse((o) => { if (o.isMesh) list.push(o); });
  m.show(2 * m.steps); const shut = list.map(seen); m.show(m.openFrame);
  list.forEach((o, i) => { if (shut[i] && !seen(o)) box.expandByObject(o); }); m.show(2 * m.steps);
  if (!box.isEmpty()) m.doorAt = [(box.min.x + box.max.x) / 2, box.max.z];
  return m.doorAt;
}
export const doors = new Set();                                                 // the buildings somebody is going in or out of this frame (folk.js)
function open() {
  // buildings: the step they have reached, and a door standing open while somebody goes through it
  for (const [k, e] of statics) {
    if (e.b) { const m = e.sprites[0].sheet.model, b = e.b; e.sprites[0].frame(b.prog >= 1 && m.openFrame >= 0 && doors.has(b.id) ? m.openFrame : m.frameOf(b.step, frac(b))); }
    else if (e.hearth) { e.sprites[0].frame(time * 10); e.sprites[0].uniforms.uGlow.value = 0.6 + 1.4 * Math.min(1, e.hearth.fuel / 3); e.sprites[2].frame(time * 5); }
    else if (k[0] === 'f') e.sprites[0].frame(time * 10 + e.sprites[0].position.x);
  }
}
  // lights: hearths, anything burning, braziers
function hearths(view, add) {
  const { dark } = view;
  for (const v of S.villages) { if (!v.pop || !(v.fuel > 0)) continue; const burn = Math.min(1, v.fuel / 3) * (0.85 + 0.15 * Math.sin(time * 13 + v.id) * Math.sin(time * 7.3)) * (0.7 + 2.4 * dark); add([wx(v.x + 0.5), 0.75, wx(v.z + 0.5), 1.3 * burn, 0.62 * burn, 0.2 * burn, 9]); }
}
function fires(view, add) {
  const { dark } = view;
  for (const f of S.fires) { const k = (1 + 1.6 * dark) * (0.8 + 0.2 * Math.sin(time * 11 + f.x)); add([wx(f.x + 0.5), 1, wx(f.z + 0.5), 1.5 * k, 0.6 * k, 0.16 * k, 7]); }
}
function braziers(view, add) {
  const { dark } = view;
  if (dark > 0.05) for (const b of S.buildings) if ((b.kind === 'tower' || b.kind === 'smithy' || b.kind === 'shrine' || b.kind === 'oven') && b.prog >= 1) add([wx(b.x + b.w / 2), b.kind === 'tower' ? 3.4 : 1, wx(b.z + b.d / 2 + (b.kind === 'tower' ? 0 : 0.8)), 1.1 * dark, 0.55 * dark, 0.2 * dark, 6]);
}
function lamps(view, add) {
  const { dark } = view;
  // lamps by the paths: a torch gutters, a lantern burns steady
  for (const [l, sp] of lampsShown) sp.frame(l.lit ? 1 + Math.floor(time * (l.kind ? 3 : 9) + l.id * 1.7) % 3 : 0);
  for (const l of S.lamps) { if (!l.lit) continue; const k = (0.45 + 0.75 * dark) * (l.kind ? 1.15 + 0.04 * Math.sin(time * 5 + l.id) : 0.82 + 0.18 * Math.sin(time * 12 + l.id * 2.3) * Math.sin(time * 7.7 + l.id)); add([wx(l.x), l.kind ? 1.5 : 1.95, wx(l.z + 0.12), 1.25 * k, 0.66 * k, 0.26 * k, l.kind ? 7.5 : 6]); }
}
const lights = [], addLight = (l) => lights.push(l);
function shine() {
  lights.length = 0; for (let i = 0; i < LIGHT.length; i++) LIGHT[i].fn(view, addLight);
  // Six lights can shine at once: the six nearest the middle of the view, each fading out before it would give way to a nearer one.
  const far = (l) => Math.hypot(l[0] - stage.focus.x, l[2] - stage.focus.z);
  lights.sort((a, b) => far(a) - far(b));
  if (lights.length > 6) { const edge = far(lights[6]); for (let i = 0; i < 6; i++) { const l = lights[i], k = clamp((edge - far(l)) / (0.25 * edge + 0.5)); l[3] *= k; l[4] *= k; l[5] *= k; } }
  let slot = 0; for (; slot < Math.min(6, lights.length); slot++) { const l = lights[slot]; stage.setLight(slot, [l[0], l[1], l[2]], [l[3], l[4], l[5]], l[6]); }
  for (; slot < 6; slot++) stage.setLight(slot, [0, -50, 0], [0, 0, 0], 1);
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);
// What a building is, who decided it should stand there and why, and how far along it is.
export function describe(b) {
  const v = village(b.v), def = BUILD[b.kind], n = def.steps.length, owner = b.owner ? sim.person(b.owner) : null, home = S.people.filter((p) => p.home === b.id), name = NAME[b.kind] || `a ${b.kind}`;
  let t;
  if (b.prog < 1) {
    const need = needBy(b.kind, b.step), short = Object.keys(need).filter((k) => (b.got[k] || 0) < need[k]).map((k) => `${need[k] - (b.got[k] || 0)} ${k}`);
    t = `${cap(name)} in the making. Step ${b.step + 1} of ${n}: ${def.steps[b.step][0]}, ${Math.round(frac(b) * 100)}% done${short.length ? `, waiting for ${short.join(' and ')}` : ''}.`;
  } else if (b.kind === 'field') {
    const beds = b.w * b.d;
    t = `A field of ${v?.name}: ${b.stage === 'grow' ? `the corn is ${Math.round((b.grow || 0) * 100)}% grown` : b.stage === 'ripe' ? `ripe, ${b.reaped || 0} of ${beds} beds reaped` : b.stage === 'stubble' ? 'in stubble after the harvest' : b.sown ? `${b.sown} of ${beds} beds sown` : 'tilled and waiting for seed'}.`;
  } else t = `${cap(name)} in ${v?.name}.`;
  if (owner) t += ` ${owner.name} chose the spot${b.why ? `: ${b.why}` : ''}.`;
  if (home.length) t += ` Home to ${home.map((p) => p.name).join(', ')}.`;
  return t;
}
// A tap on a building: the building under the point (its card says what it is, who chose the spot and why, how far
// along it is). The village's fire is its own kind, picked before the buildings (38).
function pickBuilding(x, z) {
  let out = null;
  for (const q of S.buildings) if (q.kind !== 'hearth' && x >= q.x && x < q.x + q.w && z >= q.z - 0.5 && z < q.z + q.d) (out ||= []).push({ ref: `b${q.id}`, d: Math.hypot(q.x + q.w / 2 - x, q.z + q.d / 2 - z), r: Infinity });
  return out;
}
function pickFire(x, z) {
  let out = null;
  for (const q of S.buildings) if (q.kind === 'hearth' && x >= q.x - 0.25 && x < q.x + q.w + 0.25 && z >= q.z - 0.6 && z < q.z + q.d + 0.1) (out ||= []).push({ ref: `b${q.id}`, d: Math.hypot(q.x + 0.5 - x, q.z + 0.5 - z), r: Infinity });
  return out;
}
export function installPage() {
  frame(60, 'doors', open); frame(80, 'lights', shine);
  light('hearth', hearths); light('fire', fires); light('building', braziers); light('lamp', lamps);
  picker(38, 'fire', pickFire); picker(45, 'building', pickBuilding);
}
