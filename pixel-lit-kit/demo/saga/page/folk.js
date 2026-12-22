// Emberwick Saga, the page: the people (moved from demo/saga.js). A look grown from each one's genes, work, house and the
// weather; their sheets, and one for every action they are seen doing, drawn whole or a few tiles a frame; which
// animation shows what they are doing at this instant, and where they are, through doors too; the bubbles over their
// heads; and what a tap on somebody chooses.
import * as THREE from 'three';
import { bakeSprite, createCharacter, completeSpec } from '../../../src/index.js?b=72';
import { ADULT, ELDER, WALKS } from '../sim.js?b=72';
import { ACTS, equip } from './acts.js?b=72';
import { sim, stage, K, look, time, frames, state, view, wx, clamp, frame, picker } from './hub.js?b=72';
import { people as copy, clock } from './news.js?b=72';
import { askNow } from './hub.js?b=72';
import { sprites, sheets, place, kill, sheetJobs } from './sheets.js?b=72';
import { statics, VCOL, fell, setResync } from './statics.js?b=72';
import { doorOf, doors } from './houseview.js?b=72';
import { ground } from './groundview.js?b=72';
import { snow } from './weatherview.js?b=72';

const wide = matchMedia('(min-width:900px)').matches, at = [0, 0, -1];
// People: a look grown from their genes, their work, their house and the weather.
const SKIN = ['#f0d2b4', '#e6c19c', '#d6a77e', '#c08c62', '#a06e4a', '#7a5238', '#5f3f2e'], HAIR = ['#231d22', '#3b2a20', '#5a3a24', '#7a4a2a', '#a8672e', '#c99a4a', '#dcc070'];
const CLOTH = ['#c9453d', '#e2a232', '#4b80c2', '#8b60b2', '#4f7d44', '#b8573f', '#2f5f9e', '#c9762e', '#35543b', '#7a2f8a', '#3f8b8a', '#a8804a'];
const famCol = (name) => { let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) | 0; return CLOTH[Math.abs(h) % CLOTH.length]; };
// Hands are left empty: whatever a person is using or carrying is put into them by the action itself.
// Coats are worn when the day is cold and left at home when it is not.
let coldDay = false;
export function setCold(cold) { coldDay = cold; }
// (p is the page's copy of them, news.js: their village's colour and whether they are its head come with it)
function lookOf(p) {
  const g = p.g, kid = p.age < ADULT, old = p.age > ELDER, role = p.role;
  const hair = old ? '#d9d6cc' : g.red > 0.88 ? '#c2502e' : HAIR[Math.min(6, Math.floor(g.hair * 7))], grow = kid ? Math.min(1, (p.age - WALKS) / (ADULT - WALKS)) : 1;
  const styles = p.sex === 'f' ? ['long', 'braids', 'bun', 'bob', 'ponytail', 'long', 'braids'] : ['crop', 'crop', 'bob', 'ponytail', 'mohawk', 'crop', 'none'];
  const s = { hair: [styles[Math.min(6, Math.floor(g.style * 7))], hair], eyes: [g.eye > 0.6 ? 'wide' : 'dots', '#20222b'], top: ['tunic', famCol(p.family)], bottom: [p.sex === 'f' && g.style > 0.35 ? 'skirt' : kid ? 'shorts' : 'trousers', '#4a4f5c'], shoes: [kid && p.age < 9 ? 'none' : 'boots', '#4a3628'], belt: ['sash', p.color >= 0 ? VCOL[p.color] : '#5b4134'],
    beard: 'none', hat: 'none', cloak: 'none', scarf: 'none', back: 'none', right: 'none', left: 'none', gloves: 'none' };
  if (p.sex === 'm' && p.age > 24 && g.style > 0.45) s.beard = [old ? 'long' : g.style > 0.8 ? 'moustache' : 'short', hair];
  if (role === 'Farmer') { s.hat = ['straw', '#d9c07a']; s.top[0] = 'shirt'; } else if (role === 'Woodcutter' || role === 'Builder' || role === 'Mason' || role === 'Crafter') s.top[0] = 'vest';
  else if (role === 'Lorekeeper' || role === 'Healer') { s.top[0] = 'robe'; s.bottom = 'none'; } else if (role === 'Watchman') s.hat = ['helmet', '#b9c2ce'];
  else if (role === 'Hunter') { s.hat = ['feathered', '#3f6b4a']; s.back = ['quiver', '#7a5a3c']; } else if (role === 'Fisher') s.hat = ['bandana', '#2f5f9e']; else if (role === 'Carrier') s.back = ['pack', '#7a5a3c'];
  if (p.head) s.scarf = ['scarf', '#e0b84a'];
  if (p.coat > 0 && coldDay) { s.cloak = [old ? 'hooded' : 'cape', '#7d6e5c']; s.gloves = ['gloves', '#5b4134']; }
  const slots = Object.fromEntries(Object.entries(s).map(([k, v2]) => [k, typeof v2 === 'string' ? { v: v2 } : { v: v2[0], c: v2[1] }]));
  return completeSpec({ slots, skin: SKIN[Math.min(6, Math.floor(g.skin * 7))], build: { height: (0.56 + 0.4 * grow) * (0.94 + 0.14 * g.tall) * (old ? 0.96 : 1), bulk: (0.85 + 0.35 * g.bulk) * (kid ? 0.9 : 1), head: 1.3 - 0.3 * grow } });
}
// Everyone has one sheet of the ways of getting about, baked when they first come into view. Every action a
// person performs (see acts.js) gets a sheet of its own the first time that person is seen doing it.
const BASE = [['walk', 4], ['run', 4], ['idle', 2], ['talk', 2], ['cheer', 2]], BASE_COLS = BASE.reduce((a, c) => a + c[1], 0), BASE_AT = {}, BASE_LOOP = { idle: 1.8, talk: 1.1, cheer: 0.8 };
{ let c = 0; for (const [name, n] of BASE) { BASE_AT[name] = [c, n]; c += n; } }
const basePose = (kit) => { const fns = BASE.map(([name]) => kit.pose(name)); return (object, t) => { let col = Math.round(t * BASE_COLS) % BASE_COLS; for (let i = 0; i < BASE.length; i++) { const n = BASE[i][1]; if (col < n) return fns[i](object, (col + 0.25) / n); col -= n; } }; };
const actPose = (kit, name) => { const n = ACTS[name][0], f = kit.pose(name); return (object, t) => f(object, ((Math.round(t * n) % n) + 0.25) / n); };
const CARRIED = { wood: 'carry_log', stone: 'carry_stone', ore: 'carry_stone', star: 'carry_stone', grain: 'carry_sack', thatch: 'carry_bundle', sheaf: 'carry_bundle', water: 'carry_bucket', pot: 'carry_bucket', body: 'carry_body', cart: 'carry_pull', sledge: 'carry_pull', pack: 'carry_sack', hay: 'carry_bundle', brand: 'carry_brand' };
export const folk = new Map(), queue = [], wanted = [], CAP = wide ? 64 : 28, ACT_MAX = wide ? 96 : 36; let actTotal = 0;
// How high somebody leaves the ground when they jump for joy, as a share of a grown body's leap: all of it from about
// fifteen, less and less below that, and for a toddler a hop of a few fingers (rig.hop, src/character.js).
const hopOf = (H) => Math.max(0.2, clamp((H - 0.5) / 0.36) ** 1.5);
export function bakePerson(p) {
  const old = folk.get(p.id), model = createCharacter(lookOf(p)); model.rig.hop = hopOf(model.rig.d.H);
  const kit = equip(model), pose = basePose(kit), base = bakeSprite(stage, model.object, { cell: 64, directions: 8, frames: BASE_COLS, pose });
  const at = sim.pos(p), sprite = place(base, at[0], at[1], { caster: model.object, casterPose: pose });
  if (old) dropPerson(p.id);
  folk.set(p.id, { sprite, model, kit, base, pose, acts: new Map(), lk: p.lk, cold: coldDay, t: Math.random() * 3, stride: Math.random(), x: at[0], z: at[1], used: performance.now(), tall: model.rig.d.H });
}
export function bakeAct(e, name) {
  const pose = actPose(e.kit, name), sh = bakeSprite(stage, e.model.object, { cell: 64, directions: name.startsWith('duck') ? 2 : 8, frames: ACTS[name][0], pose, spin: e.base.spin });      // doors all face the same way: a stoop is only seen from in front or behind
  e.acts.set(name, { sheet: sh, pose, used: performance.now() }); actTotal++;
  // only so many are kept: the one that has gone longest unused, and is not on screen, makes room
  while (actTotal > (K.acts || ACT_MAX)) { let old = null; for (const o of folk.values()) for (const [k, a] of o.acts) if (o.sprite.sheet !== a.sheet && a.sheet !== sh && (!old || a.used < old[2].used)) old = [o, k, a]; if (!old) break; old[2].sheet.dispose(); old[0].acts.delete(old[1]); actTotal--; }
}
export function dropPerson(id) { const e = folk.get(id); if (!e) return; kill(e.sprite); e.base.dispose(); for (const a of e.acts.values()) a.sheet.dispose(); actTotal -= e.acts.size; e.model.dispose(); folk.delete(id); }
// On a lighter step, a thing's sheet that nothing in the world has shown for twenty seconds is let go (it is drawn again
// if it is wanted again): what has gone out of view, or changed, no longer holds its share of the graphics' memory.
// (And actions beyond the step's number, the longest unused first, as long as they have not been shown for five seconds.)
export function trimSheets(now) {
  for (let most = K.acts || ACT_MAX; actTotal > most;) {
    let old = null; for (const o of folk.values()) for (const [k, a] of o.acts) if (o.sprite.sheet !== a.sheet && now - a.used > 5000 && (!old || a.used < old[2].used)) old = [o, k, a];
    if (!old) break; old[2].sheet.dispose(); old[0].acts.delete(old[1]); actTotal--;
  }
  const shown = new Set(); for (const s of sprites) { shown.add(s.sheet); if (s.base) shown.add(s.base); }      // (a house in a look keeps its own sheet: statics.js dress)
  for (const [key, s] of sheets) {
    if (shown.has(s) || s.pending) { s.unused = 0; continue; }
    if (!s.unused) s.unused = now; else if (now - s.unused > 20000) { sheets.delete(key); s.dispose(); s.model?.object?.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); }
  }
}
// On a lighter picture step a sheet is drawn a few tiles a frame (bake.js bakeLater), so that a slow machine is never
// held up for the whole of one (a person's takes a slow phone a tenth of a second and more). A frame gives it whatever
// is left of the frame aimed at once the frame's own work is done (as the last frame took it), and at least as long as
// that work again, or twice as long while something in view is not there at all yet, as far as 85 ms a frame (and all of
// that while somebody in view is not there at all); at least one tile, whatever. And where the page sat idle before the
// frame (the last within a second) for more than two frames' worth, waiting on the picture (a machine whose drawing, not
// its thinking, holds the frames back), a frame takes that time too, up to 150 ms of work a frame, or 200 while something
// in view is missing (400 while three or more people are): so that the view fills in a few frames rather than in a great
// many slow ones, each drawing the whole scene again (but not for three seconds after the page is come back to, or time
// owed paid back: those frames stay short, as far as 70 ms). A new person goes before a new action. Whoever is being
// drawn is shown as before meanwhile (or not yet, if they are new), and the new sheet takes over once it is whole.
// From the first frame until all that the start asked for is drawn (the people within reach, what stands in view and
// the actions begun meanwhile: see starting), and for three seconds after (actions begun then are drawn in one go, as
// build 19 draws them, rather than over several frames), each frame takes up to half a second for it, whatever the frame's
// own work: on a machine whose page is the slow part (a busy or throttled one) that share would otherwise come to a
// tile or two a frame, and the start would drag on over hundreds of frames, each drawing the whole scene again.
export let baking = null; export const ahead = new Set();                                       // ahead: queued before they come into view (see the start)
function bakeBit(fast) {
  const { frameT0, postMs, idleMs, backAt, starting, startEnd } = view;
  const own = performance.now() - frameT0 + postMs, missing = queue.reduce((n, id) => n + (!folk.has(id) && !ahead.has(id)), +!!(baking?.e && !baking.name && !folk.has(baking.id))), waiting = sheetJobs.length > 0 || (baking && !baking.e) || missing > 0, t0 = performance.now();
  const back = t0 - backAt < 3000, cap = back ? 70 : 85, spare = Math.max(look.state.goal - own, missing ? cap - own : Math.min((waiting ? 2 : 1) * own, cap - own), idleMs > 2 * look.state.goal && !back ? Math.min(own + idleMs, missing > 2 ? 400 : waiting ? 200 : 150) - own : 0, (starting || t0 - startEnd < 3000) && !back ? 500 : 0);
  do {
    if (baking && baking.e && (baking.sim !== sim || (baking.name && folk.get(baking.id) !== baking.e))) dropJob();       // (another world, or they have gone)
    if (!baking && !nextJob(fast)) break;
    view.stepped = true;
    if (baking.job.step(Math.max(0, spare - (performance.now() - t0)))) doneJob();
  } while (performance.now() - t0 < spare);
}
// The next sheet to draw: a thing's that has come into view (syncStatics), then a person's who is on screen and not
// drawn at all, then whoever looks different now, then an action (none of these three in a skip). (The same person or
// action can be asked for again while it is being drawn; once it is, it is passed over.)
function nextJob(fast) {
  if (sheetJobs.length) { const job = sheetJobs.shift(); baking = { job }; return true; }
  if (state.skip) return false;
  let job = null; const take = (j) => { job = j; };
  while (queue.length) {
    let i = queue.findIndex((id) => !folk.has(id) && !ahead.has(id)); if (i < 0) i = Math.max(0, queue.findIndex((id) => !folk.has(id)));
    const id = queue.splice(i, 1)[0], p = copy.get(id), old = folk.get(id);
    if (!p || p.age < WALKS || p.in || (old && old.lk === p.lk && old.cold === coldDay) || (ahead.has(id) && folk.size >= (K.people || CAP) - 1)) { ahead.delete(id); continue; }
    ahead.delete(id); folk.delete(id); stage.later = take;
    try { bakePerson(p); } finally { stage.later = null; }
    const e = folk.get(id); if (old) folk.set(id, old); else folk.delete(id);
    e.sprite.off = true; e.sprite.object.visible = false; e.model.object.removeFromParent();          // not shown, nor its shadow, till its sheet is whole
    baking = { id, e, job, sim }; return true;
  }
  while (wanted.length && !fast) {
    const [id, name] = wanted.shift(), e = folk.get(id);
    if (!e || e.acts.has(name) || !(e.sprite.object.visible || name.startsWith('duck'))) continue;
    stage.later = take;
    try { bakeAct(e, name); } finally { stage.later = null; }
    const a = e.acts.get(name); e.acts.delete(name);
    baking = { id, e, name, a, job, sim }; return true;
  }
  return false;
}
function doneJob() {
  const b = baking; baking = null;
  if (!b.e) { b.job.sheet.pending = false; return; }
  if (b.name) { b.a.used = performance.now(); b.e.acts.set(b.name, b.a); return; }
  if (!copy.has(b.id)) { kill(b.e.sprite); b.e.base.dispose(); b.e.model.dispose(); return; }
  if (folk.has(b.id)) dropPerson(b.id);
  stage.casters.add(b.e.model.object); b.e.sprite.off = false; b.e.used = performance.now(); b.e.whole = frames; folk.set(b.id, b.e);
}
function dropJob() {
  const b = baking; baking = null; b.job.cancel();
  if (b.name) { b.a.sheet.dispose(); actTotal--; } else { kill(b.e.sprite); b.e.base.dispose(); b.e.model.dispose(); }
}
// Once sheets are drawn whole again (Full chosen, or climbed back to, while a lighter step had some half drawn), whatever
// is still left of them is drawn at once: nothing waits for a few tiles a frame any more, and a sheet left waiting would
// keep everything that uses it from being shown.
export function finishJobs() {
  if (baking) { if (baking.e && (baking.sim !== sim || (baking.name && folk.get(baking.id) !== baking.e))) dropJob(); else { baking.job.step(); doneJob(); } }
  while (sheetJobs.length) { const job = sheetJobs.shift(); job.step(); job.sheet.pending = false; }
}
// A mother with a child too small to walk has it with her.
const nursing = (p, e, now) => { if (p.sex !== 'f' || !p.kids.length) return false; if (!(now - e.babyAt < 2000)) { e.babyAt = now; e.baby = p.kids.some((id) => { const k = copy.get(id); return k && k.age < WALKS; }); } return e.baby; };
// Which animation shows what this person is doing at this instant.
export function animOf(p, e, now) {
  if (p.asleep) return 'sleep';
  const a = p.act, load = p.carry ? CARRIED[p.carry] || 'carry_sack' : null;
  if (p.leg || p.io) return load || (a === 'run' ? 'run' : a === 'sneak' ? 'hunt' : nursing(p, e, now) ? 'carry_baby' : 'walk');
  if (a === 'talk' && p.gest && ACTS[p.gest] && !load) return p.gest;      // (build 72: a turn of talk at the fire, sitting, with its gesture)
  if (ACTS[a] && !BASE_AT[a]) return a;                               // (talk, cheer, idle and walk are the base sheet's, as ever)
  if (a === 'talk' || a === 'cheer') return a;
  if (load) return load;                                              // standing with it in their arms
  return a === 'work' ? 'hammer' : nursing(p, e, now) ? 'rock' : 'idle';
}

// --- emotes -----------------------------------------------------------------------
export const GLYPHS = {
  talk: ['.......', '.......', '.......', '#.#.#..', '.......', '.......', '.......'], heart: ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...', '.......'],
  note: ['...##..', '...#.#.', '...#...', '...#...', '.###...', '.###...', '.......'], alert: ['..##...', '..##...', '..##...', '..##...', '..##...', '.......', '..##...'],
  cross: ['#...#..', '.#.#...', '..#....', '.#.#...', '#...#..', '.......', '.......'], zz: ['####...', '..#....', '.#..###', '####.#.', '....###', '.......', '.......'],
  wood: ['.......', '.#####.', '#######', '#.###.#', '#######', '.#####.', '.......'], food: ['...#...', '..#.#..', '.##.##.', '#######', '#######', '.#####.', '..#.#..'],
  stone: ['.......', '..###..', '.#####.', '#######', '#######', '.#####.', '.......'], sick: ['..###..', '.#####.', '#.###.#', '#######', '.#.#.#.', '.#####.', '.......'],
  tale: ['######.', '.......', '####...', '.......', '######.', '.......', '###....'],      // a bubble full of words: somebody is telling a tale
};
const INK = { talk: '#20222b', heart: '#d8443c', note: '#2f5f9e', alert: '#c9453d', cross: '#8a2f3a', zz: '#4b5fa0', wood: '#7a5a3c', food: '#c0483c', stone: '#8a8d96', sick: '#5f8a4a', tale: '#a05a1e' };
const ICONS = Object.keys(GLYPHS), CELL = 16; let bubbles = [];
function makeBubbles() {
  const atlas = document.createElement('canvas'); atlas.width = CELL * ICONS.length; atlas.height = CELL;
  {
    const ctx = atlas.getContext('2d');
    ICONS.forEach((name, i) => {
      const x0 = i * CELL, bare = name === 'wood' || name === 'food' || name === 'stone';
      if (!bare) { ctx.fillStyle = '#1b1d26'; ctx.fillRect(x0 + 2, 0, 12, 12); ctx.fillRect(x0 + 1, 1, 14, 10); ctx.fillRect(x0 + 5, 12, 3, 2); ctx.fillStyle = '#f4f1e6'; ctx.fillRect(x0 + 2, 1, 12, 10); ctx.fillRect(x0 + 6, 11, 2, 2); }
      else { ctx.fillStyle = '#1b1d26'; GLYPHS[name].forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') ctx.fillRect(x0 + 3 + x, 2 + y, 3, 3); })); }
      ctx.fillStyle = INK[name]; GLYPHS[name].forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') ctx.fillRect(x0 + 4 + x + (name === 'talk' ? 1 : 0), 3 + y - (bare ? 0 : 1), 1, 1); }));
    });
  }
  const atlasTexture = new THREE.CanvasTexture(atlas); atlasTexture.magFilter = atlasTexture.minFilter = THREE.NearestFilter; atlasTexture.generateMipmaps = false; atlasTexture.colorSpace = THREE.SRGBColorSpace;
  const bubbleMaterial = new THREE.MeshBasicMaterial({ map: atlasTexture, transparent: true, depthTest: false, depthWrite: false });
  bubbles = Array.from({ length: 40 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(CELL * stage.texel, CELL * stage.texel), bubbleMaterial); m.renderOrder = 1000; m.frustumCulled = false; m.visible = false; stage.scene.add(m); return m; });
}
let bubbleCount = 0; const snapped = new THREE.Vector3(), emotes = new Map();
// A bubble over somebody for 1.6 s, starting `after` seconds from now: [icon, until, from]. None above 20x, and none
// again for anyone who had one in the last few seconds. A quarrel is drawn as talk.
function emote(id, icon, after, rate) { const was = emotes.get(id); if (rate <= 20 && !(was && was[1] > time - 5)) emotes.set(id, [icon === 'cross' ? 'talk' : icon, time + after + 1.6, time + after]); }
function bubble(icon, x, y, z) {
  const m = bubbles[bubbleCount++]; if (!m) return; const i = ICONS.indexOf(icon), uv = m.geometry.attributes.uv, u0 = i / ICONS.length, u1 = (i + 1) / ICONS.length;
  uv.setXY(0, u0, 1); uv.setXY(1, u1, 1); uv.setXY(2, u0, 0); uv.setXY(3, u1, 0); uv.needsUpdate = true; snapped.set(x, y, z);
  for (const axis of [stage.right, stage.up]) { const a = snapped.dot(axis); snapped.addScaledVector(axis, Math.round(a / stage.texel) * stage.texel - a); }
  m.position.copy(snapped); m.quaternion.copy(stage.camera.quaternion); m.visible = true;
}
function cold() {
  const { W } = view;
  coldDay = W.base < 4;
}
function flash() {
  const { rate } = view;
  // what has just happened: a word exchanged (by both of them: a flash that names the one spoken to as q shows them
  // answering a moment later), a step of building finished, a tree cut through, lightning
  for (const f of sim.flash) { if (f.p) { emote(f.p, f.icon, 0, rate); if (f.q) emote(f.q, f.icon, 0.7, rate); } else if (f.fell) fell(f); else if (f.b) setResync(true); } sim.flash.length = 0;
}
function finish() {
  const { whole } = view;
  if (whole && (baking || sheetJobs.length)) finishJobs();
}
function people() {
  const { now, dt, adv, tempo, fast, inRect } = view;
  // people: where each one is at this instant, and the animation of what they are doing
  bubbleCount = 0; doors.clear(); const living = new Set(), shownFolk = [];
  for (const p of copy.values()) {
    living.add(p.id); if (p.io) doors.add(p.io[0]); let e = folk.get(p.id);
    sim.pos(p, at); let gone = 0, door = -1, turn = p.heading;
    // Whoever is about to go in at a door, or is indoors and will come out of one, needs the stoop drawn ready.
    const stoop = e && (p.in || p.io || p.task?.next === 'in') ? (nursing(p, e, now) ? 'duck_baby' : 'duck') : null;
    if (stoop) { const a = e.acts.get(stoop); if (a) a.used = now; else if (!fast && !wanted.some((w) => w[0] === p.id && w[1] === stoop)) wanted.push([p.id, stoop]); }
    // Through a door. The doors are lower than the people, so they stoop: half down on the first step, then bent double in
    // under the lintel, and the dark of the doorway takes them (or gives them back). With their arms full, or before the
    // stoop is drawn for them, they are simply gone at the threshold.
    if (at[2] >= 0) {
      const en = statics.get(`b${p.io[0]}`), b = en && en.b, dr = b && doorOf(en.sprites[0].sheet.model), k = at[2];
      if (dr && !p.carry && e && e.acts.has(stoop)) {
        const x0 = b.x + b.w / 2, z0 = b.z + b.d + 0.45, x1 = x0 + dr[0], z1 = b.z + b.d / 2 + dr[1] + 0.25, a = Math.hypot(x1 - x0, z1 - z0), far = k * (a + 0.7);
        if (far < a) { at[0] = x0 + (x1 - x0) * far / a; at[1] = z0 + (z1 - z0) * far / a; } else { at[0] = x1; at[1] = z1 - (far - a); }
        door = k; gone = clamp((k - 0.74) / 0.24); turn = Math.atan2(far < a ? x1 - x0 : 0, far < a ? z1 - z0 : -1) + (p.io[1] > 0 ? 0 : Math.PI);
      } else { if (b) { at[0] = b.x + b.w / 2; at[1] = b.z + b.d + 0.45 - 0.3 * Math.min(1, k / 0.5); } gone = clamp(k / 0.5); }
    }
    const shown = p.age >= WALKS && !p.in && !p.lost && inRect(wx(at[0]), wx(at[1]), 3);      // (build 60: one lost out past the rim is not seen)
    if (shown && (!e || e.lk !== p.lk || e.cold !== coldDay) && !queue.includes(p.id)) queue.push(p.id);
    if (shown && ahead.size) ahead.delete(p.id);
    // Whoever's new sheet is being drawn a few tiles a frame keeps time meanwhile as if it were whole (their clock while in
    // view, their stride with the ground covered: below), so that where they are in what they are doing does not hang on
    // how long the drawing takes; build 19 drew it in the frame it was asked for.
    if (baking && baking.e && !baking.name && baking.id === p.id) {
      const be = baking.e, d = Math.hypot(at[0] - be.x, at[1] - be.z); be.x = at[0]; be.z = at[1];
      if (shown) { be.t += adv; if ((p.leg || p.io) && tempo) { const run = animOf(p, be, now) === 'run', len = (run ? 2.3 : 1.45) * (0.45 + 0.55 * be.tall); be.stride += Math.min(d / len, dt * (run ? 3.2 : 2.3)); } }
    }
    if (!e) continue; e.sprite.object.visible = shown; if (!shown) { e.x = at[0]; e.z = at[1]; continue; } e.used = now; shownFolk.push(e);
    const d = Math.hypot(at[0] - e.x, at[1] - e.z), moving = !!(p.leg || p.io); e.x = at[0]; e.z = at[1]; e.t += adv;
    let name = door >= 0 ? stoop : animOf(p, e, now), sh = e.base, pose = e.pose, from = 0, n = 1, loop = 0;
    if (!BASE_AT[name]) {
      const a = e.acts.get(name);
      if (a) { sh = a.sheet; pose = a.pose; n = ACTS[name][0]; loop = ACTS[name][1]; a.used = now; }
      else { if (!fast && !wanted.some((w) => w[0] === p.id && w[1] === name)) wanted.push([p.id, name]); name = moving ? 'walk' : 'idle'; }       // until it is drawn, the nearest thing
    }
    if (BASE_AT[name]) { [from, n] = BASE_AT[name]; loop = BASE_LOOP[name] ?? 0; }
    // feet keep time with the ground covered; everything else keeps time with the clock
    if (moving && tempo) { const run = name === 'run', len = (run ? 2.3 : name === 'hunt' ? 0.9 : 1.45) * (0.45 + 0.55 * e.tall); e.stride += Math.min(d / len, dt * (run ? 3.2 : 2.3)); }
    const f = door >= 0 ? Math.min(n - 1, Math.floor(door * n))
      : loop < 0 ? Math.min(n - 1, Math.floor((p.task && p.task.t1 > p.task.t0 ? clamp((clock.ms - p.task.t0) / (p.task.t1 - p.task.t0)) : 0) * n))      // done once, over the length of the deed
        : moving || !loop ? Math.floor(e.stride * n) % n : Math.floor(e.t / loop * n) % n;
    e.sprite.use(sh, pose).fade(e.fade = gone); e.sprite.position.set(wx(at[0]), 0, wx(at[1])); e.sprite.face(turn).frame(from + f); e.sprite.uniforms.uOwnLight.value = -1;
    const em = emotes.get(p.id), icon = em && em[1] > time && !(em[2] > time) ? em[0] : p.act === 'tell' && p.task?.k === 'tell' ? 'tale' : p.asleep ? (Math.sin(time * 1.5 + p.id) > 0 ? 'zz' : null) : p.sick ? 'sick' : p.task?.k === 'flee' || p.task?.k === 'fight' ? 'alert' : null;
    if (icon) bubble(icon, wx(at[0]), (name === 'sleep' ? 0.9 : name === 'sit' || name === 'warm' || name === 'say' || name === 'nod' || name === 'shrug' ? 1.5 : 2.3) * (0.4 + 0.6 * e.tall), wx(at[1]));
  }
  for (const id of folk.keys()) if (!living.has(id)) dropPerson(id);
  view.shownFolk = shownFolk;
}
function bakes() {
  const { whole, fast, owed, repayMs, frameT0 } = view;
  // draw whoever is new, then whatever action somebody has begun that has not been drawn for them yet (a second at once
  // while more than six are still waiting); on a lighter picture step, a few tiles of a sheet at a time instead (bakeBit)
  const tb = performance.now();
  if (state.skip) wanted.length = 0;
  if (!whole) { if (!owed && !repayMs) bakeBit(fast); }
  else if (!state.skip) {
    for (let i = 0; i < (queue.length > 6 ? 2 : 1) && queue.length; i++) { const id = queue.shift(), p = copy.get(id); if (p && p.age >= WALKS && !p.in) bakePerson(p); }
    for (let i = 0; i < 2 && wanted.length && !fast; i++) { const [id, name] = wanted.shift(), e = folk.get(id); if (e && !e.acts.has(name) && (e.sprite.object.visible || name.startsWith('duck'))) bakeAct(e, name); }
  }
  view.bakeMs = performance.now() - tb; view.bakeEnd = performance.now() - frameT0;
  if (folk.size > (K.people || CAP)) { let oldest = null; for (const [id, e] of folk) if (!e.sprite.object.visible && e.whole !== frames && (!oldest || e.used < oldest[1].used)) oldest = [id, e]; if (oldest) dropPerson(oldest[0]); }   // (not whoever was finished just now, not yet shown)
}
function hideBubbles() {
  for (; bubbleCount < bubbles.length; bubbleCount++) bubbles[bubbleCount].visible = false;
}
function press() {
  const { shownFolk } = view;
  shownFolk.sort((a, b) => (wx(a.x) - stage.focus.x) ** 2 + (wx(a.z) - stage.focus.z) ** 2 - (wx(b.x) - stage.focus.x) ** 2 - (wx(b.z) - stage.focus.z) ** 2);
  ground.press.forEach((d, i) => { const e = shownFolk[i]; if (e) d.set(wx(e.x), wx(e.z), 0.5, snow > 0.3 ? 0 : 1); else d.set(0, 0, 1, 0); });
}
// Another world bound (demo/saga.js bind): nobody of this one is drawn any more, nor waits to be.
export function clearFolk() {
  for (const id of [...folk.keys()]) dropPerson(id); queue.length = 0; wanted.length = 0; emotes.clear();
}
// A tap near somebody out of doors chooses the nearest within 1.3 m.
// A tap: everybody out of doors within 1.3 tiles of the finger (a little behind their feet, where their body is), nearest
// first by the shell's pick. Nobody stands in a fire: a tap in the middle of a hearth's tile finds nobody here.
function pickPerson(x, z, s) {
  if (askNow({ q: 'pick', kind: 'hearth', x, z })) return null;                     // (the very middle of a fire is the fire's: asked of the teller, tell/lines.js)
  let out = null; for (const p of copy.values()) { if (p.in || p.age < WALKS) continue; sim.pos(p, at); const d = Math.hypot(at[0] - x, at[1] - z - 0.3); if (d < 1.3) (out ||= []).push({ ref: `p${p.id}`, d, r: 1.3 * s }); }
  return out;
}
export function installPage() {
  makeBubbles();
  frame(0, 'cold', cold); frame(30, 'flash', flash); frame(42, 'finish', finish); frame(50, 'people', people); frame(54, 'bakes', bakes);
  frame(72, 'bubbles', hideBubbles); frame(90, 'press', press);
  picker(10, 'person', pickPerson);
}
