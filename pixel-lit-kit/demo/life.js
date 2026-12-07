import * as THREE from 'three';
import { createStage, bakeSprite, createSprite, createGround, paintMask, createDayCycle, createCharacter, completeSpec, PRESETS } from '../src/index.js?b=29';
import { createSim, PLACES } from './life/sim.js?b=29';
import { PALETTE, makeTent, makeWoodpile, makePantry, makeBush, makeShrine, makeDummy, makeSheep, SHEEP_CLIPS } from './life/props.js?b=29';
import { makeStone, makeTree, makeFire } from './models.js?b=29';

// Emberwick, drawn. The simulation (life/sim.js) knows nothing about
// pictures; this file gives every person a sprite, keeps the camera and the
// lights, and fills the page with what the people are thinking.

const canvas = document.getElementById('stage'), panel = document.getElementById('panel'), status = document.getElementById('status');
const query = new URLSearchParams(location.search), manual = query.get('manual') === '1';
const TAU = Math.PI * 2;

// A texel is a whole number of device pixels, so the upscale stays crisp.
// On a desktop the scene covers the whole window (the buffer is sized for the screen, so
// maximising or going fullscreen needs no rebuild); on a phone it sits above the panel.
const dpr = devicePixelRatio || 1, desktop = matchMedia('(min-width:900px)'), wide = desktop.matches;
desktop.addEventListener('change', () => location.reload());
const column = () => canvas.parentElement.clientWidth || 360;
const tall = () => Math.max(160, innerHeight * 0.55);
const spanW = wide ? Math.max(innerWidth, screen.width || 0) : column(), spanH = Math.max(innerHeight, screen.height || 0);
const k0 = Math.max(1, Math.round(spanW * dpr / (wide ? 480 : 270)));
// Zooming changes how many device pixels a texel covers, so the art stays pixel-perfect.
// The buffer is sized for the widest zoom.
const kMin = wide ? Math.max(1, Math.min(k0 - 1, Math.ceil(k0 / 2))) : k0, kMax = k0 + 5;
let zoom = k0;
const width = wide ? Math.ceil(spanW * dpr / kMin / 2) * 2 : Math.floor(spanW * dpr / k0 / 2) * 2;
const height = wide ? Math.ceil(spanH * dpr / kMin / 2) * 2 : Math.max(120, Math.floor(Math.min(width * 0.92, tall() * dpr / k0) / 2) * 2);
let css = k0 / dpr;
const size = () => {
  const ratio = devicePixelRatio || 1, snap = (v) => Math.round(v * ratio) / ratio;
  if (wide) {
    zoom = Math.max(zoom, Math.ceil(Math.max(innerWidth / width, innerHeight / height) * ratio - 0.02), 1); css = zoom / ratio;
    canvas.style.left = `${snap((innerWidth - width * css) / 2)}px`; canvas.style.top = `${snap((innerHeight - height * css) / 2)}px`;
  } else {
    const r = column(); css = Math.min(Math.max(1, Math.floor(Math.min(r / width, tall() / height) * ratio + 0.02)) / ratio, r / width);
  }
  canvas.style.width = `${width * css}px`; canvas.style.height = `${height * css}px`;
};
size(); addEventListener('resize', size);
const stage = createStage({ canvas, width, height, texel: 1 / 24 });
stage.focus.set(0, 0.8, 0);
const cycle = createDayCycle(stage);
const sim = createSim({ seed: +(query.get('seed') ?? 7), stage });

// Two people who are not in the kit's presets.
const P2 = (slots, extra) => completeSpec({ slots: Object.fromEntries(Object.entries(slots).map(([k, v]) => [k, typeof v === 'string' ? { v } : { v: v[0], c: v[1] }])), ...extra });
const SPECS = {
  ...PRESETS,
  Pip: P2({ hair: ['bun', '#c9762e'], eyes: ['wide', '#3a5a8a'], top: ['tunic', '#e2a232'], bottom: ['shorts', '#4b80c2'], shoes: 'none', belt: 'none', scarf: ['scarf', '#c9453d'] }, { build: { height: 0.8, bulk: 0.85, head: 1.25 }, skin: '#e8c4a0' }),
  Ysolt: P2({ hair: ['long', '#e6e2d8'], eyes: ['dots', '#20222b'], top: ['robe', '#6a7f8a'], bottom: 'none', belt: ['sash', '#c9a877'], shoes: ['shoes', '#4a3628'], cloak: ['poncho', '#8a5a6a'], scarf: 'none' }, { build: { height: 0.9, bulk: 1.05, head: 1.05 }, skin: '#d2a784' }),
};

// --- ground: worn paths between the places people actually walk --------------
const SIZE = 56;
const mask = paintMask(SIZE, 512, (ctx, at, s) => {
  ctx.fillStyle = 'rgb(220,18,0)'; ctx.fillRect(0, 0, 512, 512);
  const blob = (x, z, r, color) => { const [cx, cy] = at(x, z), g = ctx.createRadialGradient(cx, cy, r * s * 0.25, cx, cy, r * s); g.addColorStop(0, color.replace('A', '1')); g.addColorStop(1, color.replace('A', '0')); ctx.fillStyle = g; ctx.fillRect(cx - r * s, cy - r * s, r * s * 2, r * s * 2); };
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) blob(PLACES.meadow.x + (rnd() - 0.5) * 12, PLACES.meadow.z + (rnd() - 0.5) * 10, 1.5 + rnd() * 2.5, 'rgba(225,255,0,A)');      // meadow flowers
  for (let i = 0; i < 14; i++) blob((rnd() - 0.5) * 44, (rnd() - 0.5) * 44, 1 + rnd() * 2, 'rgba(225,200,0,A)');
  blob(PLACES.pasture.x, PLACES.pasture.z, 5.5, 'rgba(150,0,0,A)');                                                      // grazed short
  ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(75,0,0,.8)'; ctx.lineWidth = 0.9 * s;
  const path = (a, b, bend = 0) => { ctx.beginPath(); ctx.moveTo(...at(a.x, a.z)); const mx = (a.x + b.x) / 2 - (b.z - a.z) * bend, mz = (a.z + b.z) / 2 + (b.x - a.x) * bend; ctx.quadraticCurveTo(...at(mx, mz), ...at(b.x, b.z)); ctx.stroke(); };
  path(PLACES.hearth, PLACES.woods, 0.12); path(PLACES.hearth, PLACES.meadow, -0.1); path(PLACES.hearth, PLACES.pen, 0.1); path(PLACES.pen, PLACES.pasture, -0.15); path(PLACES.hearth, PLACES.shrine, 0.08); path(PLACES.hearth, PLACES.dummy, 0.1);
  for (const [x, z] of PLACES.tents) path(PLACES.hearth, { x, z: z + 1.2 }, 0.05);
  blob(0, 0, 4.6, 'rgba(22,0,0,A)'); blob(PLACES.pen.x, PLACES.pen.z, 2.2, 'rgba(60,0,0,A)'); blob(PLACES.dummy.x, PLACES.dummy.z, 1.6, 'rgba(50,0,0,A)');
  for (const [x, z] of PLACES.tents) blob(x, z + 0.6, 1.9, 'rgba(60,0,0,A)');
});
const ground = createGround(stage, { size: SIZE, mask, blades: PALETTE.blades, flowers: PALETTE.flowers, soil: PALETTE.soil });
stage.scene.add(ground.object);

// --- sprites ------------------------------------------------------------------
const sprites = [];           // everything with a place, for culling
const place = (sheet, x, z, options = {}) => { const s = createSprite(stage, sheet, options); s.position.set(x, 0, z); stage.scene.add(s.object); sprites.push(s); return s; };
const still = (make, cell, directions = 4) => { const m = make(); return bakeSprite(stage, m.object, { cell, directions, frames: m.frames ?? 1, pose: m.pose }); };
const next = () => new Promise((r) => (manual ? r() : requestAnimationFrame(r)));

// People: one sheet each holding every clip side by side.
const CLIPS = [['walk', 8], ['idle', 2], ['talk', 4], ['work', 4], ['sit', 2], ['sleep', 2], ['cheer', 4], ['wave', 2]];
const COLS = CLIPS.reduce((a, [, n]) => a + n, 0), START = {}; { let c = 0; for (const [name, n] of CLIPS) { START[name] = [c, n]; c += n; } }
const allClips = (character) => (object, t) => { let col = Math.round(t * COLS) % COLS; for (const [name, n] of CLIPS) { if (col < n) return character.pose(name)(object, (col + 0.25) / n); col -= n; } };
const LOOP = { idle: 1.8, talk: 1.2, work: 0.95, sit: 2.6, sleep: 3.4, cheer: 0.8, wave: 1.0 };        // seconds per loop
// The shadow copy leaves out what a shadow cannot show.
const lean = (spec) => { const s = JSON.parse(JSON.stringify(spec)); for (const k of ['eyes', 'beard', 'belt', 'gloves', 'scarf', 'shoes']) s.slots[k].v = 'none'; return s; };

const view = { people: [], sheep: [], fire: null, woodpile: null, pantry: null, bushes: [] };
async function build() {
  const say = (text) => { if (status) status.textContent = text; };
  say('Raising the tents…'); await next();
  const treeModels = [1, 2, 3].map((seed) => makeTree(PALETTE, seed)), trees = treeModels.map((m) => still(() => m, 112)), stones = [1, 2].map((seed) => still(() => makeStone(PALETTE, seed), 72));
  PLACES.trees.forEach(([x, z], i) => place(trees[i % 3], x, z, { caster: treeModels[i % 3].object.clone() }).row(i));
  PLACES.stones.forEach(([x, z], i) => place(stones[i % 2], x, z, { caster: makeStone(PALETTE, i % 2 + 1).object }).row(i));
  const cloths = ['#b9a27a', '#a8846a', '#8fa08a', '#b08a6a', '#9a8fb0'];
  PLACES.tents.forEach(([x, z], i) => place(still(() => makeTent(cloths[i]), 72, 8), x, z, { caster: makeTent().object }).face(Math.atan2(-x, -z)));
  const bushModel = makeBush(1), bush = still(() => bushModel, 48, 4);
  PLACES.bushes.forEach(([x, z], i) => view.bushes.push(place(bush, x, z, { caster: bushModel.object.clone() }).row(i)));
  place(still(makeShrine, 72, 4), PLACES.shrine.x, PLACES.shrine.z, { caster: makeShrine().object, glow: 2.2 }).face(-0.6);
  place(still(makeDummy, 48, 4), PLACES.dummy.x, PLACES.dummy.z, { caster: makeDummy().object });
  view.woodpile = place(still(makeWoodpile, 40, 1), PLACES.woodpile.x, PLACES.woodpile.z, { caster: makeWoodpile().object });
  view.pantry = place(still(makePantry, 40, 1), PLACES.pantry.x, PLACES.pantry.z, { caster: makePantry().object });
  const fire = makeFire(PALETTE), fireShadow = makeFire(PALETTE);
  view.fire = place(bakeSprite(stage, fire.object, { cell: 48, directions: 1, frames: 8, pose: fire.pose }), 0, 0, { glow: 1.8, caster: fireShadow.object, casterPose: fireShadow.pose });

  say('Gathering the flock…'); await next();
  const sheep = makeSheep(), wool = bakeSprite(stage, sheep.object, { cell: 40, directions: 8, frames: sheep.frames, pose: sheep.pose });
  for (const sh of sim.sheep) { const shadow = makeSheep(); view.sheep.push({ sh, sprite: place(wool, sh.x, sh.z, { caster: shadow.object, casterPose: shadow.pose }) }); }

  for (const p of sim.people) {
    say(`Waking ${p.name}…`); await next();
    const spec = SPECS[p.preset], model = createCharacter(spec), shadow = createCharacter(lean(spec));
    const sheet = bakeSprite(stage, model.object, { cell: 64, directions: 8, frames: COLS, pose: allClips(model) });
    model.dispose();
    view.people.push({ p, shadow, sprite: place(sheet, p.x, p.z, { caster: shadow.object, casterPose: allClips(shadow) }), t: Math.random() * 3 });
  }
  say('');
}

// --- emotes: little pixel bubbles over heads -------------------------------------
const GLYPHS = {
  talk: ['.......', '.......', '.......', '#.#.#..', '.......', '.......', '.......'], heart: ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...', '.......'],
  note: ['...##..', '...#.#.', '...#...', '...#...', '.###...', '.###...', '.......'], question: ['.###...', '#...#..', '...#...', '..#....', '..#....', '.......', '..#....'],
  alert: ['..##...', '..##...', '..##...', '..##...', '..##...', '.......', '..##...'], cross: ['#...#..', '.#.#...', '..#....', '.#.#...', '#...#..', '.......', '.......'],
  spark: ['...#...', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '...#...'], wave: ['.#.#.#.', '.#.#.#.', '.#####.', '.#####.', '..###..', '..###..', '.......'],
  zz: ['####...', '..#....', '.#..###', '####.#.', '....###', '.......', '.......'], wood: ['.......', '.#####.', '#######', '#.###.#', '#######', '.#####.', '.......'],
  food: ['...#...', '..#.#..', '.##.##.', '#######', '#######', '.#####.', '..#.#..'],
};
const INK = { talk: '#20222b', heart: '#d8443c', note: '#2f5f9e', question: '#b8573f', alert: '#c9453d', cross: '#8a2f3a', spark: '#d9a441', wave: '#3f6b4a', zz: '#4b5fa0', wood: '#7a5a3c', food: '#c0483c' };
const ICONS = Object.keys(GLYPHS), CELL = 16;
const atlas = document.createElement('canvas'); atlas.width = CELL * ICONS.length; atlas.height = CELL;
{
  const ctx = atlas.getContext('2d');
  ICONS.forEach((name, i) => {
    const x0 = i * CELL, bare = name === 'wood' || name === 'food';
    if (!bare) { ctx.fillStyle = '#1b1d26'; ctx.fillRect(x0 + 2, 0, 12, 12); ctx.fillRect(x0 + 1, 1, 14, 10); ctx.fillRect(x0 + 5, 12, 3, 2); ctx.fillStyle = '#f4f1e6'; ctx.fillRect(x0 + 2, 1, 12, 10); ctx.fillRect(x0 + 6, 11, 2, 2); }
    else { ctx.fillStyle = '#1b1d26'; GLYPHS[name].forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') ctx.fillRect(x0 + 3 + x, 2 + y, 3, 3); })); }
    ctx.fillStyle = INK[name]; GLYPHS[name].forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') ctx.fillRect(x0 + 4 + x + (name === 'talk' ? 1 : 0), 3 + y - (bare ? 0 : 1), 1, 1); }));
  });
}
const atlasTexture = new THREE.CanvasTexture(atlas); atlasTexture.magFilter = atlasTexture.minFilter = THREE.NearestFilter; atlasTexture.generateMipmaps = false; atlasTexture.colorSpace = THREE.SRGBColorSpace;
const bubbleMaterial = new THREE.MeshBasicMaterial({ map: atlasTexture, transparent: true, depthTest: false, depthWrite: false });
const bubbles = Array.from({ length: 28 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(CELL * stage.texel, CELL * stage.texel), bubbleMaterial); m.renderOrder = 1000; m.frustumCulled = false; m.visible = false; stage.scene.add(m); return m; });
let bubbleCount = 0;
const snapped = new THREE.Vector3();
function bubble(icon, x, y, z) {
  const m = bubbles[bubbleCount++]; if (!m) return;
  const i = ICONS.indexOf(icon), uv = m.geometry.attributes.uv, u0 = i / ICONS.length, u1 = (i + 1) / ICONS.length;
  uv.setXY(0, u0, 1); uv.setXY(1, u1, 1); uv.setXY(2, u0, 0); uv.setXY(3, u1, 0); uv.needsUpdate = true;
  snapped.set(x, y, z);
  for (const axis of [stage.right, stage.up]) { const a = snapped.dot(axis); snapped.addScaledVector(axis, Math.round(a / stage.texel) * stage.texel - a); }
  m.position.copy(snapped); m.quaternion.copy(stage.camera.quaternion); m.visible = true;
}

// Selection ring and fireflies.
const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 20 }, (_, i) => new THREE.Vector3(Math.cos(i / 20 * TAU) * 0.5, 0.03, Math.sin(i / 20 * TAU) * 0.5))), new THREE.LineBasicMaterial({ color: new THREE.Color(1.6, 1.3, 0.5), depthTest: false, transparent: true }));
ring.renderOrder = 998; ring.frustumCulled = false; stage.scene.add(ring);
const FLIES = 46, flyHome = Array.from({ length: FLIES }, (_, i) => { const a = i * 2.399, r = 5 + (i * 7 % 13); return [Math.cos(a) * r + (i % 3 ? 4 : -6), 0.4 + (i % 5) * 0.25, Math.sin(a) * r + (i % 2 ? 5 : -2), i * 1.7]; });
const flies = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(FLIES * 3), 3)), new THREE.PointsMaterial({ size: 1, sizeAttenuation: false, color: new THREE.Color(1.6, 1.9, 0.6), transparent: true, depthTest: false }));
flies.frustumCulled = false; flies.renderOrder = 997; stage.scene.add(flies);

// --- the frame ------------------------------------------------------------------
const state = { rate: +(query.get('rate') ?? 1), selected: null, follow: true, boxes: false, pan: null };
const HOURS_PER_SECOND = 0.1;          // at 1x a day lasts four minutes
const world = new THREE.Vector3(), target = new THREE.Vector3();
const ground2 = stage.back.clone().setY(0).normalize();          // toward the camera along the ground
let last = null;
function frame(time) {
  const dt = last === null ? 0 : Math.min(0.1, Math.max(0, time - last)); last = time;
  sim.step(dt * HOURS_PER_SECOND * state.rate);
  const sky = cycle.set(sim.hour), dark = 1 - sky.daylight, pace = Math.min(state.rate, 3) || 0;

  // Camera: follow whoever is selected, gently.
  const who = state.selected;
  if (who && state.follow && !state.pan) { target.set(who.x, 0.8, who.z); stage.focus.lerp(target, 1 - Math.exp(-dt * 3)); }
  const far = Math.hypot(stage.focus.x, stage.focus.z); if (far > 17) { stage.focus.x *= 17 / far; stage.focus.z *= 17 / far; }
  const shownW = wide ? Math.min(width, innerWidth / css) : width, shownH = wide ? Math.min(height, innerHeight / css) : height;
  const seen = (s, margin = 4) => { const dx = s.position.x - stage.focus.x, dz = s.position.z - stage.focus.z, a = dx * stage.right.x + dz * stage.right.z, b = dx * ground2.x + dz * ground2.z; return Math.abs(a) < shownW * stage.texel / 2 + margin && Math.abs(b) < shownH * stage.texel / 2 / stage.back.y + margin + 3; };
  for (const s of sprites) s.object.visible = seen(s);

  bubbleCount = 0;
  for (const v of view.people) {
    const { p, sprite } = v, [from, n] = START[p.clip] ?? START.idle;
    v.t += dt * pace;
    const col = p.clip === 'walk' ? Math.floor(p.moved / 1.5 * n) % n : Math.floor(v.t / LOOP[p.clip] * n) % n;
    sprite.position.set(p.x, 0, p.z); sprite.face(p.heading).frame(from + col);
    sprite.uniforms.uOwnLight.value = -1;
    if (!sprite.object.visible) continue;
    const head = p.clip === 'sleep' ? 0.9 : p.clip === 'sit' ? 1.5 : 2.2;
    const icon = p.emote?.icon ?? (p.asleep ? (Math.sin(time * 1.5 + p.id) > 0 ? 'zz' : null) : p.carrying);
    if (icon) bubble(icon, p.x, head + (icon === 'zz' ? 0.15 * Math.sin(time * 1.5 + p.id) : 0), p.z);
  }
  for (const { sh, sprite } of view.sheep) {
    const [from, n] = sh.clip === 'walk' ? [0, 4] : sh.clip === 'graze' ? [4, 2] : [6, 1];
    sprite.position.set(sh.x, 0, sh.z); sprite.face(sh.heading).frame(from + (sh.clip === 'walk' ? Math.floor(sh.moved / 0.7 * n) % n : Math.floor(time * 1.2 + sh.id) % n));
  }
  for (; bubbleCount < bubbles.length; bubbleCount++) bubbles[bubbleCount].visible = false;

  // The camp's stores are visible: the pile shrinks, the pantry empties, the fire sinks.
  view.woodpile.frame(Math.min(3, Math.ceil(sim.wood / 4))); view.pantry.frame(Math.min(3, Math.ceil(sim.food / 5)));
  view.bushes.forEach((b, i) => b.frame(sim.bushes[i].berries >= 1 ? 1 : 0));
  view.fire.frame(time * 10); view.fire.uniforms.uGlow.value = 0.25 + 1.6 * Math.min(1, sim.fuel * 2.5);

  // Lights: the fire, then the nearest carried lamps, each casting real shadows.
  const burn = Math.min(1, sim.fuel * 3) * (0.85 + 0.15 * Math.sin(time * 13) * Math.sin(time * 7.3)) * (0.8 + 2.4 * dark);
  stage.setLight(0, [0.05 * Math.sin(time * 9), 0.75, 0.05 * Math.cos(time * 7)], [1.3 * burn, 0.62 * burn, 0.2 * burn], 9);
  let slot = 1;
  if (dark > 0.04) {
    const holders = view.people.filter((v) => v.shadow.lights.length && v.sprite.object.visible && !v.p.asleep).sort((a, b) => Math.hypot(a.p.x - stage.focus.x, a.p.z - stage.focus.z) - Math.hypot(b.p.x - stage.focus.x, b.p.z - stage.focus.z));
    for (const v of holders) {
      if (slot >= 6) break;
      v.sprite.sync(); v.shadow.object.updateMatrixWorld(true);
      const l = v.shadow.lights[0], k = 0.2 + 0.8 * dark; l.anchor.getWorldPosition(world);
      v.sprite.uniforms.uOwnLight.value = slot;
      stage.setLight(slot++, [world.x, world.y, world.z], l.color.map((c) => c * k), l.range);
    }
  }
  for (; slot < 6; slot++) stage.setLight(slot, [0, -50, 0], [0, 0, 0], 1);

  // Grass bends under the four pairs of feet nearest the camera.
  const feet = view.people.filter((v) => v.sprite.object.visible).sort((a, b) => Math.hypot(a.p.x - stage.focus.x, a.p.z - stage.focus.z) - Math.hypot(b.p.x - stage.focus.x, b.p.z - stage.focus.z));
  ground.press.forEach((d, i) => { const v = feet[i]; if (v) d.set(v.p.x, v.p.z, v.p.asleep ? 0.9 : 0.5, 1); else d.set(0, 0, 1, 0); });

  ring.visible = !!who; if (who) ring.position.set(who.x, 0, who.z);
  const fly = flies.geometry.attributes.position; flies.visible = dark > 0.35; flies.material.opacity = Math.min(1, (dark - 0.35) * 3);
  flyHome.forEach(([x, y, z, ph], i) => fly.setXYZ(i, x + Math.sin(time * 0.31 + ph) * 1.6 + Math.sin(time * 1.3 + ph) * 0.25, Math.sin(time * 2.1 + ph * 3) > 0.2 ? y + Math.sin(time * 0.7 + ph) * 0.3 : -9, z + Math.cos(time * 0.27 + ph * 2) * 1.6));
  fly.needsUpdate = true;
  sim.boxes.draw(state.boxes, ['body']);
  stage.render(time);
}

// --- the page -------------------------------------------------------------------
const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); for (const k of kids) e.append(k); return e; };
const clock = h('output', { className: 'clock' }), dayLabel = h('span', { className: 'day' });
const meter = (label) => { const fill = h('i'); return { el: h('div', { className: 'stock' }, h('span', { textContent: label }), h('b', {}, fill)), set: (v) => { fill.style.width = `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`; fill.className = v < 0.2 ? 'low' : ''; } }; };
const stocks = { wood: meter('Wood'), food: meter('Food'), fire: meter('Fire') };
const speeds = h('div', { className: 'segmented', role: 'group', ariaLabel: 'Speed' }, ...[[0, 'Pause'], [1, '1×'], [4, '4×'], [16, '16×']].map(([rate, label]) => { const b = h('button', { type: 'button', textContent: label }); b.dataset.rate = rate; b.onclick = () => { state.rate = rate; paint(true); }; return b; }));
const roster = h('div', { className: 'roster' });
const chips = sim.people.map((p) => { const dot = h('i'), b = h('button', { type: 'button' }, dot, p.name); b.onclick = () => select(p); roster.append(b); return { p, b, dot }; });
const card = h('div', { className: 'card' }), chronicle = h('ol', { className: 'chronicle' });
const check = (label, key) => { const box = h('input', { type: 'checkbox', checked: state[key] }); box.onchange = () => { state[key] = box.checked; }; return h('label', { className: 'check' }, box, label); };
panel.append(
  h('section', { className: 'top' }, h('div', { className: 'when' }, dayLabel, clock), speeds, h('div', { className: 'stocks' }, stocks.wood.el, stocks.food.el, stocks.fire.el)),
  h('section', {}, h('h2', { textContent: 'The people' }), roster, card, h('div', { className: 'actions' }, check('Camera follows', 'follow'), check('Show hitboxes', 'boxes'))),
  h('section', {}, h('h2', { textContent: 'Chronicle' }), chronicle),
);

const fmt = (hour) => `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor(hour % 1 * 60)).padStart(2, '0')}`;
const moodColor = (m) => `hsl(${Math.round(m * 120)} 70% 50%)`;
const bar = (label, v) => `<div class="need"><span>${label}</span><b><i class="${v < 0.25 ? 'low' : ''}" style="width:${Math.round(v * 100)}%"></i></b></div>`;
const feeling = (p) => p.asleep ? 'asleep' : p.mood > 0.8 ? 'content' : p.mood > 0.62 ? 'fine' : p.mood > 0.45 ? 'out of sorts' : 'miserable';
function select(p) { state.selected = p; state.follow = true; panel.querySelector('.check input').checked = true; paint(true); }
let logged = -1, cardText = '';
function paint(force = false) {
  dayLabel.textContent = `Day ${sim.day}`; clock.textContent = fmt(sim.hour);
  stocks.wood.set(sim.wood / 14); stocks.food.set(sim.food / 18); stocks.fire.set(sim.fuel);
  for (const b of speeds.children) b.setAttribute('aria-pressed', +b.dataset.rate === state.rate);
  for (const c of chips) { c.dot.style.background = moodColor(c.p.mood); c.b.setAttribute('aria-pressed', c.p === state.selected); c.b.classList.toggle('asleep', c.p.asleep); }
  const p = state.selected;
  if (p) {
    const ties = sim.people.filter((q) => q !== p).map((q) => [q, p.rel[q.id]]).sort((a, b) => b[1] - a[1]);
    const tie = ([q, v]) => `<li><button type="button" data-id="${q.id}">${q.name}</button> <span>${v > 0.62 ? 'dear friend' : v > 0.3 ? 'friend' : v > 0.08 ? 'gets along' : v > -0.15 ? 'neutral' : v > -0.45 ? 'wary' : 'not speaking'}</span></li>`;
    const html = `<header><div><strong>${p.name}</strong><span>${p.title} · ${feeling(p)}</span></div><i style="background:${moodColor(p.mood)}"></i></header>
      <p class="about">${p.about}</p>
      <p class="doing">${p.doing[0].toUpperCase() + p.doing.slice(1)}${p.carrying ? `, carrying ${p.carrying}` : ''}.</p><blockquote>${p.thought}</blockquote>
      <div class="needs">${bar('Fed', p.needs.hunger)}${bar('Rested', p.needs.energy)}${bar('Warm', p.needs.warmth)}${bar('Company', p.needs.social)}</div>
      <div class="cols"><div><h3>Closest</h3><ul>${ties.slice(0, 3).map(tie).join('')}</ul></div><div><h3>Coolest</h3><ul>${ties.slice(-2).reverse().map(tie).join('')}</ul></div></div>
      <h3>Remembers</h3><ul class="memory">${p.memory.slice(0, 4).map((m) => `<li><time>${fmt(m.hour)}</time> ${m.text}</li>`).join('') || '<li>Nothing much yet.</li>'}</ul>`;
    if (html !== cardText) { card.innerHTML = cardText = html; }
  } else if (force || !cardText) card.innerHTML = cardText = '<p class="about">Tap anyone in the picture, or a name above, to follow them and read their mind.</p>';
  if (sim.log.length && sim.log[sim.log.length - 1] !== logged) {
    logged = sim.log[sim.log.length - 1];
    chronicle.replaceChildren(...sim.log.slice(-40).reverse().map((l) => {
      const li = h('li', {}, h('time', { textContent: `Day ${l.day}, ${fmt(l.hour)}` }), ` ${l.text}`);
      if (l.who.length) { li.tabIndex = 0; li.className = 'link'; li.onclick = () => select(sim.people[l.who[0]]); li.onkeydown = (e) => { if (e.key === 'Enter') li.onclick(); }; }
      return li;
    }));
  }
}
card.addEventListener('click', (e) => { const id = e.target.dataset?.id; if (id !== undefined) select(sim.people[+id]); });

// Wheel, +/- keys or the buttons zoom, keeping the ground under the pointer where it is.
function zoomBy(step, x = innerWidth / 2, y = innerHeight / 2) {
  if (!wide) return;
  const was = zoom, from = stage.groundAt(x, y);
  zoom = Math.max(kMin, Math.min(kMax, zoom + step)); size();
  if (zoom === was) return;
  if (state.follow && state.selected) return;                     // following someone: zoom on them
  const to = stage.groundAt(x, y); stage.focus.x += from.x - to.x; stage.focus.z += from.z - to.z;
}
let wheel = 0;
canvas.addEventListener('wheel', (e) => {
  if (!wide) return; e.preventDefault();
  wheel += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
  while (Math.abs(wheel) >= 60) { const dir = Math.sign(wheel); wheel -= dir * 60; zoomBy(-dir, e.clientX, e.clientY); }
}, { passive: false });
addEventListener('keydown', (e) => { if (e.target.closest?.('input,select,textarea') || e.ctrlKey || e.metaKey) return; if (e.key === '+' || e.key === '=') zoomBy(1); else if (e.key === '-') zoomBy(-1); });

// Desktop: hide the panel or go fullscreen.
{
  const hide = h('button', { type: 'button', textContent: 'Hide panel' }), full = h('button', { type: 'button', textContent: 'Fullscreen' });
  hide.onclick = () => { hide.textContent = document.body.classList.toggle('life-bare') ? 'Show panel' : 'Hide panel'; };
  full.onclick = () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())?.catch?.(() => { status.textContent = 'Fullscreen is not allowed here. Try F11.'; }); };
  document.addEventListener('fullscreenchange', () => { full.textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen'; });
  const out = h('button', { type: 'button', textContent: '−', ariaLabel: 'Zoom out' }), into = h('button', { type: 'button', textContent: '+', ariaLabel: 'Zoom in' });
  out.onclick = () => zoomBy(-1); into.onclick = () => zoomBy(1);
  canvas.parentElement.append(h('div', { className: 'tools' }, out, into, hide, full));
}

// Drag to look around; tap someone to follow them.
canvas.addEventListener('pointerdown', (e) => { state.pan = { x: e.clientX, y: e.clientY, fx: stage.focus.x, fz: stage.focus.z, moved: false }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  const pan = state.pan; if (!pan) return;
  if (!pan.moved && Math.hypot(e.clientX - pan.x, e.clientY - pan.y) > 4) { pan.moved = true; state.follow = false; panel.querySelector('.check input').checked = false; canvas.style.cursor = 'grabbing'; }
  // The ground you grabbed stays under the pointer.
  if (pan.moved) { const from = stage.groundAt(pan.x, pan.y), to = stage.groundAt(e.clientX, e.clientY); stage.focus.x = pan.fx + from.x - to.x; stage.focus.z = pan.fz + from.z - to.z; }
});
canvas.addEventListener('pointerup', (e) => {
  const pan = state.pan; state.pan = null; canvas.style.cursor = ''; if (!pan || pan.moved) return;
  const at = stage.groundAt(e.clientX, e.clientY), hit = sim.boxes.ray(at.clone().addScaledVector(stage.back, 30), stage.back.clone().negate(), { kinds: ['body'] });
  const person = hit?.box.data?.needs ? hit.box.data : sim.people.map((p) => [p, Math.hypot(p.x - at.x, p.z - at.z - 0)]).filter(([, d]) => d < 1.1).sort((a, b) => a[1] - b[1])[0]?.[0];
  if (person) select(person);
});
canvas.addEventListener('pointercancel', () => { state.pan = null; });

// Start at dusk on the first day: the flock coming home, the fire catching.
sim.step(+(query.get('skip') ?? 10.9));
await build();
state.selected = sim.people[query.get('who') ? sim.people.findIndex((p) => p.name === query.get('who')) : 9] ?? null;
paint(true);
window.life = { sim, stage, state, frame, view, select, paint };
if (!manual) { let tick = 0; const loop = (ms) => { frame(ms / 1000); if (++tick % 12 === 0) paint(); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
else frame(0);
