import * as THREE from 'three';
import { createStage, bakeSprite, createSprite, createGround, paintMask, createDayCycle, seenOnly, castOnly, softener } from '../src/index.js?b=19';
import { makeWanderer, makeStone, makeTree, makeFire } from './models.js?b=19';

// The whole picture is drawn from this handful of colours.
const P = {
  blades: ['#1d3a36', '#2c5942', '#4c7d44', '#8aab4e'],
  flowers: ['#f3e7c4', '#eaa23a', '#d9583a', '#b9a2e2', '#7fc5d8'],
  soil: '#3b302a', stone: '#737b88', stoneDark: '#4a505c', bark: '#5b4134',
  leaves: ['#2c6a5a', '#3f8b63', '#80b16a'], skin: '#e1b991', felt: '#252a36',
  brass: '#d9b065', flame: '#ffc45a', ember: '#ff7a2e',
  cloaks: ['#c9453d', '#e2a232', '#4b80c2', '#8b60b2'],
};

// Named times of day, as hours on the clock.
const MODES = { day: 12.5, dusk: 17.3, night: 23 };

const canvas = document.getElementById('stage');
const stage = createStage({ canvas, width: 480, height: 270, texel: 1 / 32 });
// A canvas marked data-fluid is sized by the page's own CSS instead.
if (!canvas.dataset.fluid) { stage.fit(); addEventListener('resize', () => stage.fit()); }

// Ground: dense grass, a trodden clearing round the fire, a path out, and
// flower drifts.
const SIZE = 40;
const mask = paintMask(SIZE, 512, (ctx, at, scale) => {
  ctx.fillStyle = 'rgb(225,22,0)'; ctx.fillRect(0, 0, 512, 512);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 30; i++) {                       // flower drifts
    const [x, y] = at((rnd() - 0.5) * 30, (rnd() - 0.5) * 30), r = (1.2 + rnd() * 2.6) * scale;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(225,255,0,.9)'); g.addColorStop(1, 'rgba(225,255,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.strokeStyle = 'rgba(70,0,0,.85)'; ctx.lineWidth = 1.1 * scale; ctx.lineCap = 'round';   // path
  ctx.beginPath(); ctx.moveTo(...at(0, 0)); ctx.bezierCurveTo(...at(3, 4), ...at(1, 9), ...at(7, 16)); ctx.stroke();
  const [cx, cy] = at(0, 0), r = 2.3 * scale, g = ctx.createRadialGradient(cx, cy, r * 0.45, cx, cy, r);   // clearing
  g.addColorStop(0, 'rgba(18,0,0,1)'); g.addColorStop(1, 'rgba(18,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
});
const ground = createGround(stage, { size: SIZE, mask, blades: P.blades, flowers: P.flowers, soil: P.soil });
stage.scene.add(ground.object);

// Bake each model once; every sprite below is lit live from these sheets.
const wanderer = makeWanderer(P), fireModel = makeFire(P), treeModels = [1, 2].map((s) => makeTree(P, s));
const sheets = {
  wanderer: bakeSprite(stage, wanderer.object, { cell: 64, directions: 16, frames: 8, pose: wanderer.pose }),
  fire: bakeSprite(stage, fireModel.object, { cell: 64, directions: 1, frames: 8, pose: fireModel.pose }),
  stones: [1, 2, 3].map((s) => bakeSprite(stage, makeStone(P, s).object, { cell: 96, directions: 4 })),
  trees: treeModels.map((m) => bakeSprite(stage, m.object, { cell: 144, directions: 4 })),
};

// Each sprite gets its own copy of the model as a shadow caster.
const add = (sheet, x, z, options) => {
  const s = createSprite(stage, sheet, options); s.position.set(x, 0, z); stage.scene.add(s.object); return s;
};
const fireCaster = makeFire(P);
const fire = add(sheets.fire, 0, 0, { glow: 1.8, caster: fireCaster.object, casterPose: fireCaster.pose });
for (let i = 0; i < 7; i++) {
  const a = i / 7 * Math.PI * 2 + 0.3;
  add(sheets.stones[i % 3], Math.cos(a) * 5.2, Math.sin(a) * 5.2, { caster: makeStone(P, i % 3 + 1).object }).row(i);
}
[[-7.5, -3, 0], [6.5, -6.5, 1], [-3.5, 7.2, 1], [8.5, 3.5, 0], [-9, 4.5, 1], [1.5, -9, 0]]
  .forEach(([x, z, k], i) => add(sheets.trees[k], x, z, { caster: treeModels[k].object.clone() }).row(i));
const walkers = P.cloaks.map((tint, i) => {
  const model = makeWanderer(P);
  return {
    sprite: add(sheets.wanderer, 0, 0, { tint, caster: model.object, casterPose: model.pose, ownLight: i + 1 }),
    radius: 2.9 + i * 0.75, speed: (i % 2 ? -1 : 1) * (0.9 - i * 0.1), phase: i * 1.7,
  };
});

// The clock. One full day takes two and a half minutes while playing.
const cycle = createDayCycle(stage);
const query = new URLSearchParams(location.search), manual = query.get('manual') === '1';
const clock = { hour: MODES[query.get('mode')] ?? 16.4, playing: !manual, hoursPerSecond: 24 / 150 };
function applyMode(name) { clock.hour = MODES[name]; }

const LAMP = [0.44, 1.6, 0.12];        // where a wanderer's lantern hangs, in model space
let last = null;
function frame(time) {
  if (clock.playing && last !== null) clock.hour = (clock.hour + Math.max(0, time - last) * clock.hoursPerSecond) % 24;
  last = time;
  const sky = cycle.set(clock.hour), dark = 1 - sky.daylight;
  walkers.forEach((w, i) => {
    const a = w.phase + time * w.speed / w.radius, dir = Math.sign(w.speed);
    const x = Math.cos(a) * w.radius, z = Math.sin(a) * w.radius;
    w.sprite.position.set(x, 0, z);
    w.sprite.face(Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir)).frame(time * Math.abs(w.speed) * 9 + i * 3);
    ground.press[i].set(x, z, 0.55, 1);
    // Every lantern is a real light that casts its own shadows.
    const h = w.sprite.heading, c = Math.cos(h), s = Math.sin(h), k = 0.25 + 0.75 * dark;
    stage.setLight(i + 1, [x + LAMP[0] * c + LAMP[2] * s, LAMP[1], z - LAMP[0] * s + LAMP[2] * c], [1.5 * k, 1.05 * k, 0.5 * k], 4.2);
  });
  fire.frame(time * 10);
  const flicker = (0.85 + 0.15 * Math.sin(time * 13) * Math.sin(time * 7.3)) * (0.8 + 2.4 * dark);
  stage.setLight(0, [0.05 * Math.sin(time * 9), 0.75, 0.05 * Math.cos(time * 7)], [1.3 * flicker, 0.62 * flicker, 0.2 * flicker], 9);
  stage.render(time);
}

// Optional page controls: wired up if the page has them.
const el = (id) => document.getElementById(id);
const label = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}`;
el('hour')?.addEventListener('input', (e) => { clock.hour = +e.target.value; });
el('play')?.addEventListener('click', (e) => { clock.playing = !clock.playing; e.currentTarget.textContent = clock.playing ? 'Pause' : 'Play'; });
el('wind')?.addEventListener('input', (e) => { ground.uniforms.uWind.value = +e.target.value; });
el('shadows')?.addEventListener('change', (e) => { stage.uniforms.uShadows.value = e.target.checked ? 1 : 0; });
el('post')?.addEventListener('change', (e) => { stage.post.uPost.value = e.target.checked ? 1 : 0; });
document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => applyMode(b.dataset.mode)));
addEventListener('keydown', (e) => { const m = { 1: 'day', 2: 'dusk', 3: 'night' }[e.key]; if (m) applyMode(m); });
function showClock() {
  if (el('clock')) el('clock').textContent = label(clock.hour);
  if (el('hour') && document.activeElement !== el('hour')) el('hour').value = clock.hour;
}

// Hooks for the validation script (test/validate.cjs) and for tinkering.
window.demo = { stage, ground, sheets, walkers, frame, applyMode, MODES, clock, cycle, kit: { THREE, bakeSprite, createSprite, seenOnly, castOnly, softener } };      // `kit` is for test/validate.cjs, which builds models of its own
if (!manual) {
  const loop = (ms) => { frame(ms / 1000); showClock(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
} else frame(0);
