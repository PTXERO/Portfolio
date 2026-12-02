import * as THREE from 'three';
import { createStage, bakeSprite, createSprite, createGround, paintMask, shadowLook } from '../src/index.js';
import { makeWanderer, makeStone, makeTree, makeFire } from './models.js';

// The whole picture is drawn from this handful of colours.
const P = {
  blades: ['#1d3a36', '#2c5942', '#4c7d44', '#8aab4e'],
  flowers: ['#f3e7c4', '#eaa23a', '#d9583a', '#b9a2e2', '#7fc5d8'],
  soil: '#3b302a', stone: '#737b88', stoneDark: '#4a505c', bark: '#5b4134',
  leaves: ['#2c6a5a', '#3f8b63', '#80b16a'], skin: '#e1b991', felt: '#252a36',
  brass: '#d9b065', flame: '#ffc45a', ember: '#ff7a2e',
  cloaks: ['#c9453d', '#e2a232', '#4b80c2', '#8b60b2'],
};

// Sun, sky fill and extras per time of day.
const MODES = {
  day: { sun: [-0.55, 0.72, 0.3], sunColor: [1.05, 0.98, 0.86], sky: [0.4, 0.48, 0.6], ground: [0.16, 0.15, 0.12], rim: 0.45, shadow: 0.42, mist: 0.2, mistColor: [0.8, 0.86, 0.9], fire: 0.6 },
  dusk: { sun: [-0.8, 0.28, -0.45], sunColor: [1.25, 0.62, 0.3], sky: [0.3, 0.26, 0.4], ground: [0.12, 0.09, 0.1], rim: 1.1, shadow: 0.5, mist: 0.45, mistColor: [0.85, 0.6, 0.55], fire: 2.2 },
  night: { sun: [0.45, 0.7, 0.4], sunColor: [0.16, 0.22, 0.38], sky: [0.07, 0.09, 0.17], ground: [0.03, 0.03, 0.05], rim: 0.6, shadow: 0.35, mist: 0.5, mistColor: [0.28, 0.34, 0.5], fire: 4.5 },
};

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
const wanderer = makeWanderer(P), fireModel = makeFire(P);
const sheets = {
  wanderer: bakeSprite(stage, wanderer.object, { cell: 64, directions: 8, frames: 8, pose: wanderer.pose }),
  fire: bakeSprite(stage, fireModel.object, { cell: 64, directions: 1, frames: 8, pose: fireModel.pose }),
  stones: [1, 2, 3].map((s) => bakeSprite(stage, makeStone(P, s).object, { cell: 96, directions: 4 })),
  trees: [1, 2].map((s) => bakeSprite(stage, makeTree(P, s).object, { cell: 144, directions: 4 })),
};

const add = (sheet, x, z, options) => {
  const s = createSprite(stage, sheet, options); s.position.set(x, 0, z); stage.scene.add(s.object); return s;
};
const fire = add(sheets.fire, 0, 0, { shadow: false, glow: 1.8 });
for (let i = 0; i < 7; i++) {
  const a = i / 7 * Math.PI * 2 + 0.3;
  add(sheets.stones[i % 3], Math.cos(a) * 5.2, Math.sin(a) * 5.2).row(i);
}
[[-7.5, -3, 0], [6.5, -6.5, 1], [-3.5, 7.2, 1], [8.5, 3.5, 0], [-9, 4.5, 1], [1.5, -9, 0]]
  .forEach(([x, z, k], i) => add(sheets.trees[k], x, z).row(i));
const walkers = P.cloaks.map((tint, i) => ({
  sprite: add(sheets.wanderer, 0, 0, { tint }), radius: 2.9 + i * 0.75, speed: (i % 2 ? -1 : 1) * (0.9 - i * 0.1), phase: i * 1.7,
}));

let mode = 'dusk';
function applyMode(name) {
  const m = MODES[name], u = stage.uniforms; mode = name;
  u.uSunDir.value.set(...m.sun).normalize(); u.uSunColor.value.setRGB(...m.sunColor);
  u.uSkyColor.value.setRGB(...m.sky); u.uGroundColor.value.setRGB(...m.ground); u.uRim.value = m.rim;
  shadowLook.uOpacity.value = m.shadow; stage.post.uMist.value = m.mist; stage.post.uMistColor.value.setRGB(...m.mistColor);
}

function frame(time) {
  const u = stage.uniforms;
  walkers.forEach((w, i) => {
    const a = w.phase + time * w.speed / w.radius, dir = Math.sign(w.speed);
    const x = Math.cos(a) * w.radius, z = Math.sin(a) * w.radius;
    w.sprite.position.set(x, 0, z);
    w.sprite.face(Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir)).frame(time * Math.abs(w.speed) * 9 + i * 3);
    ground.press[i].set(x, z, 0.55, 1);
  });
  fire.frame(time * 10);
  // The fire is a real light: grass, stones and cloaks all take its colour.
  const flicker = 0.85 + 0.15 * Math.sin(time * 13) * Math.sin(time * 7.3);
  u.uPointPos.value[0].set(0, 0.9, 0);
  u.uPointColor.value[0].setRGB(1.0, 0.5, 0.18).multiplyScalar(MODES[mode].fire * flicker);
  u.uPointRange.value[0] = 7.5;
  stage.render(time);
}

applyMode(new URLSearchParams(location.search).get('mode') || 'dusk');
addEventListener('keydown', (e) => {
  if (e.key === '1') applyMode('day'); if (e.key === '2') applyMode('dusk'); if (e.key === '3') applyMode('night');
});

// Hooks for the validation script (test/validate.cjs) and for tinkering.
window.demo = { stage, ground, sheets, walkers, frame, applyMode, MODES, shadowLook };
if (new URLSearchParams(location.search).get('manual') !== '1') {
  const loop = (ms) => { frame(ms / 1000); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
} else frame(0);
