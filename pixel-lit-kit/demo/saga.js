// Emberwick Saga: the view. Draws whatever is in the simulation's state, so a
// world can be saved, rewound or swapped for another at any moment.
import * as THREE from 'three';
import { createStage, bakeSprite, createSprite, createGround, createDayCycle, createCharacter, completeSpec } from '../src/index.js';
import { createSim, DAY, SEASON, YEAR, ADULT, ELDER, WALKS } from './saga/sim.js';
import { SEASONS, WATER, SHALLOW, SAND, GRASS, ROCK } from './saga/world.js';
import * as P from './saga/props.js';
import { createPanel } from './saga/panel.js';

const canvas = document.getElementById('stage'), panelEl = document.getElementById('panel'), status = document.getElementById('status');
const query = new URLSearchParams(location.search), manual = query.get('manual') === '1';
window.kitBusy = true;
const TAU = Math.PI * 2, say = (t) => { if (status) status.textContent = t; };

// --- stage sizing: whole window on a desktop, above the panel on a phone -------------
const dpr = devicePixelRatio || 1, desktop = matchMedia('(min-width:900px)'), wide = desktop.matches;
desktop.addEventListener('change', () => location.reload());
const column = () => canvas.parentElement.clientWidth || 360, tall = () => Math.max(160, innerHeight * 0.55);
const spanW = wide ? Math.max(innerWidth, screen.width || 0) : column(), spanH = Math.max(innerHeight, screen.height || 0);
const k0 = Math.max(1, Math.round(spanW * dpr / (wide ? 520 : 270))), kMin = wide ? Math.max(1, Math.min(k0 - 1, Math.ceil(k0 / 2))) : k0, kMax = k0 + 5;
let zoom = wide ? Math.max(kMin, k0 - 1) : k0, css = zoom / dpr;
const width = wide ? Math.ceil(spanW * dpr / kMin / 2) * 2 : Math.floor(spanW * dpr / k0 / 2) * 2;
const height = wide ? Math.ceil(spanH * dpr / kMin / 2) * 2 : Math.max(120, Math.floor(Math.min(width * 0.92, tall() * dpr / k0) / 2) * 2);
const size = () => {
  const ratio = devicePixelRatio || 1, snap = (v) => Math.round(v * ratio) / ratio;
  if (wide) { zoom = Math.max(zoom, Math.ceil(Math.max(innerWidth / width, innerHeight / height) * ratio - 0.02), 1); css = zoom / ratio; canvas.style.left = `${snap((innerWidth - width * css) / 2)}px`; canvas.style.top = `${snap((innerHeight - height * css) / 2)}px`; }
  else { const r = column(); css = Math.min(Math.max(1, Math.floor(Math.min(r / width, tall() / height) * ratio + 0.02)) / ratio, r / width); }
  canvas.style.width = `${width * css}px`; canvas.style.height = `${height * css}px`;
};
size(); addEventListener('resize', size);
const stage = createStage({ canvas, width, height, texel: 1 / 24 });
const cycle = createDayCycle(stage);
const ground2 = stage.back.clone().setY(0).normalize();

// --- the world being shown ----------------------------------------------------------
let sim, S, L, N, HALF;
const state = { rate: +(query.get('rate') ?? 4), sel: 0, follow: false, tool: null, pan: null, snaps: [], lastYear: 0 };
const wx = (x) => x - HALF, sx = (x) => x + HALF;

// --- ground: grass density, flowers and water in one map; soil colours in another ------
const MR = 8, TR = 4;
const mk = (n) => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
const tex = (c) => { const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; return t; };
let maskSrc, maskOut, tintSrc, tintOut, maskTex, tintTex, ground;
const hash = (i) => { let h = Math.imul(i, 374761393) ^ 668265263; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const fieldAt = (i) => L.occ[i] < -1 && S.buildings.find((b) => b.id === -L.occ[i])?.kind === 'field';
function paintTile(i, mc, tc) {
  const x = i % N, z = (i / N) | 0, k = L.kind[i], occ = L.occ[i], wear = L.wear[i], burnt = L.burnt[i], fert = L.fert[i];
  let r = 0, g = 0, b = 0, tint = null;
  if (k === WATER) { b = 255; tint = 'rgba(30,74,104,1)'; } else if (k === SHALLOW) { b = 255; tint = 'rgba(58,118,136,1)'; }
  else if (k === SAND) { r = 14; tint = 'rgba(176,152,106,1)'; } else if (k === ROCK) { r = 26; tint = 'rgba(112,110,116,1)'; }
  else {
    r = Math.max(8, 140 + fert * 0.42); g = hash(i * 7 + (x >> 2) * 31 + (z >> 2) * 17) < 0.3 ? 40 + fert * 0.75 : 18;
    if (occ > 0) { r = 18; tint = 'rgba(86,70,54,.85)'; } else if (fieldAt(i)) { r = 0; g = 0; tint = 'rgba(70,50,34,1)'; }
    if (burnt > 30) { r *= 1 - burnt / 255; g = 0; tint = `rgba(28,25,24,${(burnt / 255).toFixed(2)})`; }
  }
  mc.fillStyle = `rgb(${r | 0},${g | 0},${b})`; mc.fillRect(x * MR, z * MR, MR, MR);
  tc.clearRect(x * TR, z * TR, TR, TR); if (tint) { tc.fillStyle = tint; tc.fillRect(x * TR, z * TR, TR, TR); }
  // footpaths: drawn where feet actually fell, on a grid twice as fine as the tiles
  if (k === GRASS && occ <= 0 && burnt <= 30 && !(occ < -1 && fieldAt(i))) for (let q = 0; q < 4; q++) {
    const sx = q & 1, sz = q >> 1, w = L.trail[(z * 2 + sz) * 2 * N + x * 2 + sx]; if (w < 20) continue;
    mc.fillStyle = `rgb(${Math.max(8, 140 + fert * 0.42 - w * 2.2) | 0},${w > 40 ? 0 : g | 0},0)`; mc.fillRect(x * MR + sx * MR / 2, z * MR + sz * MR / 2, MR / 2, MR / 2);
    if (w > 22) { tc.fillStyle = `rgba(104,82,56,${Math.min(1, w / 80).toFixed(2)})`; tc.fillRect(x * TR + sx * TR / 2, z * TR + sz * TR / 2, TR / 2, TR / 2); }
  }
}
// Soften a region of the source map into the texture the shader reads.
function soften(src, out, px, x0, z0, x1, z1, blur) {
  const c = out.getContext('2d'), m = 3 * px, ax = Math.max(0, x0 * px - m), az = Math.max(0, z0 * px - m), bx = Math.min(out.width, x1 * px + m), bz = Math.min(out.height, z1 * px + m);
  c.save(); c.beginPath(); c.rect(ax, az, bx - ax, bz - az); c.clip(); c.clearRect(ax, az, bx - ax, bz - az); c.filter = `blur(${blur}px)`; c.drawImage(src, 0, 0); c.restore();
}
function paintAll() {
  const mc = maskSrc.getContext('2d'), tc = tintSrc.getContext('2d');
  for (let i = 0; i < N * N; i++) paintTile(i, mc, tc);
  soften(maskSrc, maskOut, MR, 0, 0, N, N, 3); soften(tintSrc, tintOut, TR, 0, 0, N, N, 1.6); maskTex.needsUpdate = tintTex.needsUpdate = true;
}
function repaint() {
  const dirty = sim.dirty; if (!dirty.size) return;
  const mc = maskSrc.getContext('2d'), tc = tintSrc.getContext('2d'); let x0 = N, z0 = N, x1 = 0, z1 = 0, n = 0;
  for (const i of dirty) { paintTile(i, mc, tc); const x = i % N, z = (i / N) | 0; x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x + 1); z1 = Math.max(z1, z + 1); if (++n > 400) break; }
  dirty.clear();
  soften(maskSrc, maskOut, MR, x0, z0, x1, z1, 3); soften(tintSrc, tintOut, TR, x0, z0, x1, z1, 1.6); maskTex.needsUpdate = tintTex.needsUpdate = true;
}
const BLADES = [['#3f7a3a', '#58984a', '#7db85a', '#a6d27a'], ['#2f6a34', '#3f8242', '#5c9a4c', '#86b866'], ['#6a6a30', '#8a8238', '#a89a44', '#c8b060'], ['#55604a', '#68725a', '#7d8770', '#98a08c']];
const FLOWERS = ['#e9e2cf', '#e2a232', '#d8443c', '#8b60b2', '#4b80c2', '#e58fb0'];

// --- sprites ------------------------------------------------------------------------
const sprites = new Set(), sheets = new Map();
function place(sh, x, z, options = {}) { const s = createSprite(stage, sh, options); s.position.set(wx(x), 0, wx(z)); stage.scene.add(s.object); sprites.add(s); return s; }
function kill(s) { sprites.delete(s); s.dispose(); }
function sheet(key, make, cell, directions = 4) { let s = sheets.get(key); if (!s) { const m = make(); s = bakeSprite(stage, m.object, { cell, directions, frames: m.frames ?? 1, pose: m.pose }); s.model = m; sheets.set(key, s); } return s; }
const shadow = (sh) => sh.model.object.clone();
const prop = (key, make, cell, x, z, dirs = 4, o = {}) => { const sh = sheet(key, make, cell, dirs); return place(sh, x, z, { caster: o.noShadow ? null : shadow(sh), ...o }); };
const VCOL = ['#c9453d', '#4b80c2', '#e2a232', '#4f7d44', '#8b60b2', '#c9762e'], ROOF = ['#b89a54', '#a8884c', '#c2a660', '#9c8a58', '#b09058', '#bfa25c'];

// Things that stand still: made when they come into view, dropped when they leave or change.
const statics = new Map(); let stamp = 0;
function syncStatics(inView) {
  stamp++; const season = Math.floor((S.t % YEAR) / SEASON);
  const keep = (key, o, make, update) => { let e = statics.get(key); if (!e) { e = { sprites: make() }; statics.set(key, e); } e.stamp = stamp; if (update) update(e.sprites); };
  for (const t of S.trees) { if (!inView(t.x, t.z, 5)) continue; const sz = t.age < 10 ? 0 : t.age < 30 ? 1 : 2, kind = t.kind ? 'oak' : 'pine', v = t.id % 2; keep(`t${t.id}:${sz}`, t, () => [prop(`tree${kind}${sz}${v}`, () => P.makeTree(kind, sz, v + 1), [40, 80, 128][sz], t.x, t.z).row(t.id % 4)], (s) => s[0].frame(season)); }
  for (const n of S.nodes) { if (!inView(n.x, n.z, 3)) continue; const full = n.type === 'bush' ? (n.n >= 2 ? 1 : 0) : 0; keep(`n${n.id}:${full}`, n, () => [n.star ? prop('star', P.makeStar, 64, n.x, n.z, 4, { glow: 2.2 }) : n.type === 'bush' ? prop('bush', () => P.makeBush(1), 40, n.x, n.z).row(n.id % 4).frame(full) : n.type === 'ore' ? prop(`ore${n.id % 2}`, () => P.makeOre(n.id % 2 + 1), 56, n.x, n.z).row(n.id % 4) : prop(`rock${n.id % 3}`, () => P.makeRock(n.id % 3 + 1), 56, n.x, n.z).row(n.id % 4)]); }
  for (const b of S.buildings) {
    const cx = b.x + b.w / 2, cz = b.z + b.d / 2; if (!inView(cx, cz, 5)) continue; const v = S.villages.find((u) => u.id === b.v), col = v ? v.color : 0, done = b.prog >= 1;
    if (b.kind === 'field') { if (!done) continue; const f = b.stage === 'grow' ? (b.grow < 0.4 ? 0 : 1) : b.stage === 'ripe' ? 2 : b.stage === 'stubble' ? 3 : -1; if (f < 0) continue; keep(`b${b.id}:${f}`, b, () => { const out = []; for (let dz = 0; dz < b.d; dz++) for (let dx = 0; dx < b.w; dx++) out.push(prop('crop', P.makeCrop, 40, b.x + dx + 0.5, b.z + dz + 0.5, 1, { noShadow: true }).frame(f)); return out; }); continue; }
    if (!done) { if (b.kind === 'pen') continue; const f = b.prog < 0.34 ? 0 : b.prog < 0.67 ? 1 : 2; keep(`b${b.id}:s${f}`, b, () => [prop('site', P.makeSite, 96, cx, cz).frame(f)]); continue; }
    keep(`b${b.id}`, b, () => {
      switch (b.kind) {
        case 'hearth': return [place(sheet('fire', () => P.makeFire(P.PALETTE), 48, 1), cx, cz, { glow: 1.8 }), prop(`banner${col}`, () => P.makeBanner(VCOL[col]), 72, cx - 1.3, cz - 0.9)];
        case 'tent': return [prop(`tent${b.var}`, () => P.makeTent(['#b9a27a', '#a8846a', '#8fa08a'][b.var]), 72, cx, cz, 8)];
        case 'hut': return [prop(`hut${b.var}${col}`, () => P.makeHut(b.var, ROOF[col]), 96, cx, cz, 8)];
        case 'store': return [prop('store', P.makeStore, 112, cx, cz)]; case 'smithy': return [prop('smithy', P.makeSmithy, 96, cx, cz, 4, { glow: 2 })]; case 'loom': return [prop('loom', P.makeLoom, 96, cx, cz)];
        case 'oven': return [prop('oven', P.makeOven, 48, cx, cz, 4, { glow: 1.8 })]; case 'well': return [prop('well', P.makeWell, 64, cx, cz)]; case 'shrine': return [prop('shrine', P.makeShrine, 72, cx, cz, 4, { glow: 2 })];
        case 'tower': return [prop('tower', P.makeTower, 112, cx, cz, 4, { glow: 2 })]; case 'monument': return [prop('monument', P.makeMonument, 72, cx, cz)]; case 'pen': return [prop('pen', P.makePen, 128, cx, cz)];
      }
      return [];
    });
  }
  for (const g of S.graves) if (inView(g.x, g.z, 2)) keep(`g${g.id}`, g, () => [prop(`grave${g.var}`, () => P.makeGrave(g.var), 32, g.x + 0.5, g.z + 0.5)]);
  for (const f of S.fires) if (inView(f.x, f.z, 3)) keep(`f${f.x},${f.z}`, f, () => [place(sheet('flame', P.makeFlame, 56, 1), f.x + 0.5, f.z + 0.5, { glow: 2.2 })]);
  if (S.cart && inView(S.cart.x, S.cart.z, 3)) keep('cart', S.cart, () => [prop('cart', P.makeCart, 64, S.cart.x, S.cart.z, 8).face(0.8)]);
  for (const [k, e] of statics) if (e.stamp !== stamp) { for (const s of e.sprites) kill(s); statics.delete(k); }
}

// People: a look grown from their genes, their work, their house and the weather.
const SKIN = ['#f0d2b4', '#e6c19c', '#d6a77e', '#c08c62', '#a06e4a', '#7a5238', '#5f3f2e'], HAIR = ['#231d22', '#3b2a20', '#5a3a24', '#7a4a2a', '#a8672e', '#c99a4a', '#dcc070'];
const CLOTH = ['#c9453d', '#e2a232', '#4b80c2', '#8b60b2', '#4f7d44', '#b8573f', '#2f5f9e', '#c9762e', '#35543b', '#7a2f8a', '#3f8b8a', '#a8804a'];
const famCol = (name) => { let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) | 0; return CLOTH[Math.abs(h) % CLOTH.length]; };
function lookOf(p) {
  const g = p.g, kid = p.age < ADULT, old = p.age > ELDER, v = S.villages.find((u) => u.id === p.village), role = p.role;
  const hair = old ? '#d9d6cc' : g.red > 0.88 ? '#c2502e' : HAIR[Math.min(6, Math.floor(g.hair * 7))], grow = kid ? Math.min(1, (p.age - WALKS) / (ADULT - WALKS)) : 1;
  const styles = p.sex === 'f' ? ['long', 'braids', 'bun', 'bob', 'ponytail', 'long', 'braids'] : ['crop', 'crop', 'bob', 'ponytail', 'mohawk', 'crop', 'none'];
  const s = { hair: [styles[Math.min(6, Math.floor(g.style * 7))], hair], eyes: [g.eye > 0.6 ? 'wide' : 'dots', '#20222b'], top: ['tunic', famCol(p.family)], bottom: [p.sex === 'f' && g.style > 0.35 ? 'skirt' : kid ? 'shorts' : 'trousers', '#4a4f5c'], shoes: [kid && p.age < 9 ? 'none' : 'boots', '#4a3628'], belt: ['sash', v ? VCOL[v.color] : '#5b4134'],
    beard: 'none', hat: 'none', cloak: 'none', scarf: 'none', back: 'none', right: 'none', left: 'none', gloves: 'none' };
  if (p.sex === 'm' && p.age > 24 && g.style > 0.45) s.beard = [old ? 'long' : g.style > 0.8 ? 'moustache' : 'short', hair];
  if (role === 'Farmer') { s.hat = ['straw', '#d9c07a']; s.top[0] = 'shirt'; } else if (role === 'Woodcutter') { s.right = ['axe', '#6b4a36']; s.top[0] = 'vest'; } else if (role === 'Builder' || role === 'Mason' || role === 'Crafter') s.top[0] = 'vest';
  else if (role === 'Lorekeeper' || role === 'Healer') { s.top[0] = 'robe'; s.bottom = 'none'; s.left = ['book', '#8a2f3a']; } else if (role === 'Watchman') { s.hat = ['helmet', '#b9c2ce']; s.right = ['torch', '#6b4a36']; }
  else if (role === 'Hunter') { s.hat = ['feathered', '#3f6b4a']; s.back = ['quiver', '#7a5a3c']; } else if (role === 'Fisher') s.hat = ['bandana', '#2f5f9e']; else if (role === 'Shepherd') s.right = ['staff', '#6b4a36']; else if (role === 'Forager' || role === 'Baker') s.left = ['basket', '#a8804a']; else if (role === 'Carrier') s.back = ['pack', '#7a5a3c'];
  if (old && s.right === 'none') s.right = ['staff', '#6b4a36'];
  if (v && v.head === p.id) s.scarf = ['scarf', '#e0b84a'];
  if (p.coat > 0) { s.cloak = [old ? 'hooded' : 'cape', '#7d6e5c']; s.gloves = ['gloves', '#5b4134']; }
  const slots = Object.fromEntries(Object.entries(s).map(([k, v2]) => [k, typeof v2 === 'string' ? { v: v2 } : { v: v2[0], c: v2[1] }]));
  return completeSpec({ slots, skin: SKIN[Math.min(6, Math.floor(g.skin * 7))], build: { height: (0.56 + 0.4 * grow) * (0.94 + 0.14 * g.tall) * (old ? 0.96 : 1), bulk: (0.85 + 0.35 * g.bulk) * (kid ? 0.9 : 1), head: 1.3 - 0.3 * grow } });
}
const CLIPS = [['walk', 4], ['idle', 2], ['work', 2], ['talk', 2], ['sit', 1], ['sleep', 1], ['cheer', 2]];
const COLS = CLIPS.reduce((a, [, n]) => a + n, 0), START = {}; { let c = 0; for (const [name, n] of CLIPS) { START[name] = [c, n]; c += n; } }
const allClips = (character) => (object, t) => { let col = Math.round(t * COLS) % COLS; for (const [name, n] of CLIPS) { if (col < n) return character.pose(name)(object, (col + 0.25) / n); col -= n; } };
const LOOP = { idle: 1.8, talk: 1.1, work: 0.9, sit: 2.6, sleep: 3.4, cheer: 0.8 };
const folk = new Map(), queue = [], CAP = wide ? 64 : 28;
function bakePerson(p) {
  const old = folk.get(p.id), model = createCharacter(lookOf(p)), sh = bakeSprite(stage, model.object, { cell: 64, directions: 8, frames: COLS, pose: allClips(model) });
  const sprite = place(sh, p.x, p.z, { caster: model.object, casterPose: allClips(model) });
  if (old) { kill(old.sprite); old.sheet.dispose(); old.model.dispose(); }
  folk.set(p.id, { sprite, model, sheet: sh, lk: p.lk, t: Math.random() * 3, used: performance.now() });
}
function dropPerson(id) { const e = folk.get(id); if (!e) return; kill(e.sprite); e.sheet.dispose(); e.model.dispose(); folk.delete(id); }
const beasts = new Map();
const BEAST = { sheep: () => P.makeSheep(), deer: () => P.makeDeer(), wolf: () => P.makeWolf() };

// --- emotes -----------------------------------------------------------------------
const GLYPHS = {
  talk: ['.......', '.......', '.......', '#.#.#..', '.......', '.......', '.......'], heart: ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...', '.......'],
  note: ['...##..', '...#.#.', '...#...', '...#...', '.###...', '.###...', '.......'], alert: ['..##...', '..##...', '..##...', '..##...', '..##...', '.......', '..##...'],
  cross: ['#...#..', '.#.#...', '..#....', '.#.#...', '#...#..', '.......', '.......'], zz: ['####...', '..#....', '.#..###', '####.#.', '....###', '.......', '.......'],
  wood: ['.......', '.#####.', '#######', '#.###.#', '#######', '.#####.', '.......'], food: ['...#...', '..#.#..', '.##.##.', '#######', '#######', '.#####.', '..#.#..'],
  stone: ['.......', '..###..', '.#####.', '#######', '#######', '.#####.', '.......'], sick: ['..###..', '.#####.', '#.###.#', '#######', '.#.#.#.', '.#####.', '.......'],
};
const INK = { talk: '#20222b', heart: '#d8443c', note: '#2f5f9e', alert: '#c9453d', cross: '#8a2f3a', zz: '#4b5fa0', wood: '#7a5a3c', food: '#c0483c', stone: '#8a8d96', sick: '#5f8a4a' };
const ICONS = Object.keys(GLYPHS), CELL = 16, atlas = document.createElement('canvas'); atlas.width = CELL * ICONS.length; atlas.height = CELL;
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
const bubbles = Array.from({ length: 40 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(CELL * stage.texel, CELL * stage.texel), bubbleMaterial); m.renderOrder = 1000; m.frustumCulled = false; m.visible = false; stage.scene.add(m); return m; });
let bubbleCount = 0; const snapped = new THREE.Vector3(), emotes = new Map();
function bubble(icon, x, y, z) {
  const m = bubbles[bubbleCount++]; if (!m) return; const i = ICONS.indexOf(icon), uv = m.geometry.attributes.uv, u0 = i / ICONS.length, u1 = (i + 1) / ICONS.length;
  uv.setXY(0, u0, 1); uv.setXY(1, u1, 1); uv.setXY(2, u0, 0); uv.setXY(3, u1, 0); uv.needsUpdate = true; snapped.set(x, y, z);
  for (const axis of [stage.right, stage.up]) { const a = snapped.dot(axis); snapped.addScaledVector(axis, Math.round(a / stage.texel) * stage.texel - a); }
  m.position.copy(snapped); m.quaternion.copy(stage.camera.quaternion); m.visible = true;
}
const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 20 }, (_, i) => new THREE.Vector3(Math.cos(i / 20 * TAU) * 0.5, 0.03, Math.sin(i / 20 * TAU) * 0.5))), new THREE.LineBasicMaterial({ color: new THREE.Color(1.6, 1.3, 0.5), depthTest: false, transparent: true }));
ring.renderOrder = 998; ring.frustumCulled = false; stage.scene.add(ring);
const aim = ring.clone(); aim.material = new THREE.LineBasicMaterial({ color: new THREE.Color(0.6, 1.4, 1.8), depthTest: false, transparent: true }); aim.scale.setScalar(3); aim.visible = false; stage.scene.add(aim);
// Rain and snow: a cloud of points that follows the camera.
const DROPS = 420, drops = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * 3), 3)), new THREE.PointsMaterial({ size: 1, sizeAttenuation: false, color: new THREE.Color(0.75, 0.85, 1), transparent: true, depthTest: false }));
drops.frustumCulled = false; drops.renderOrder = 996; stage.scene.add(drops);

// --- binding a world: on start, on load, on rewind ------------------------------------
function bind(next) {
  for (const [, e] of statics) for (const s of e.sprites) kill(s); statics.clear();
  for (const id of [...folk.keys()]) dropPerson(id); for (const [, s] of beasts) kill(s); beasts.clear(); queue.length = 0; emotes.clear();
  sim = next; S = sim.S; L = S.land; N = S.N; HALF = N / 2; window.saga.sim = sim;
  if (!ground) {
    maskSrc = mk(N * MR); maskOut = mk(N * MR); tintSrc = mk(N * TR); tintOut = mk(N * TR); maskTex = tex(maskOut); tintTex = tex(tintOut);
    ground = createGround(stage, { size: N, mask: maskTex, tint: tintTex, blades: BLADES[0], flowers: FLOWERS, soil: '#3a2f2a' }); stage.scene.add(ground.object);
  }
  sim.dirty.clear(); paintAll(); lastEvent = S.events.length ? S.events[S.events.length - 1].id : 0; state.lastYear = sim.calendar().year;
  if (state.sel && !sim.person(state.sel)) state.sel = 0;
}
let lastEvent = 0, flashLight = 0;
window.saga = { stage, state };

// --- frame --------------------------------------------------------------------------
let last = performance.now(), time = 0, frames = 0, snow = 0, rainAmt = 0, panel = null;
const target = new THREE.Vector3(), world = new THREE.Vector3(), tmp = new THREE.Color();
// The world moves in fixed ticks; the picture glides between them. Returns the tiles covered this frame.
let alpha = 0;
function glide(m, x, z, dt) {
  if (m.n === undefined || Math.hypot(x - m.cx, z - m.cz) > 5) { m.px = m.cx = m.rx = x; m.pz = m.cz = m.rz = z; m.n = S.n; m.walk = 0; }
  if (m.n !== S.n) { m.n = S.n; m.px = m.rx; m.pz = m.rz; m.cx = x; m.cz = z; }
  const nx = m.px + (m.cx - m.px) * alpha, nz = m.pz + (m.cz - m.pz) * alpha, d = Math.hypot(nx - m.rx, nz - m.rz);
  m.rx = nx; m.rz = nz; m.walk += Math.min(d, dt * 3.2); return m;
}
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; time += dt; frames++;
  if (state.rate > 0) sim.step(Math.min(1.6, dt * state.rate / 10));
  if (S !== sim.S) { S = sim.S; L = S.land; } alpha = state.rate > 0 ? sim.alpha : 1;
  const cal = sim.calendar(), hour = cal.hour, W = S.weather;
  // light, season and weather
  const c = cycle.set(hour), dark = 1 - c.daylight, wet = W.kind === 'rain' || W.kind === 'storm' ? 1 : 0, snowing = W.kind === 'snow' ? 1 : 0;
  rainAmt += (Math.max(wet, snowing) - rainAmt) * Math.min(1, dt * 1.5); snow += ((cal.season === 3 ? 0.62 + 0.38 * snowing : 0) - snow) * Math.min(1, dt * (state.rate > 30 ? 2 : 0.4));
  stage.uniforms.uSunColor.value.multiplyScalar(1 - 0.55 * rainAmt); stage.post.uMist.value += 0.3 * rainAmt; ground.uniforms.uSnow.value = snow;
  if (flashLight > 0) { stage.post.uExposure.value += flashLight * 2.2; flashLight = Math.max(0, flashLight - dt * 3); }
  const sp = (S.t % YEAR) / SEASON, s0 = Math.floor(sp) % 4, s1 = (s0 + 1) % 4, mixT = Math.max(0, (sp - s0) * 3 - 2);
  ground.uniforms.uBlade.value.forEach((col, i) => col.set(BLADES[s0][i]).lerp(tmp.set(BLADES[s1][i]), mixT));
  ground.uniforms.uFlowerCount.value = cal.season >= 2 ? 1 : 6;
  // camera
  const who = state.sel ? S.people.find((p) => p.id === state.sel) : null;
  if (who && state.follow && !state.pan) { target.set(wx(who.x), 0.8, wx(who.z)); stage.focus.lerp(target, 1 - Math.exp(-dt * 3)); }
  stage.focus.x = Math.max(-HALF + 6, Math.min(HALF - 6, stage.focus.x)); stage.focus.z = Math.max(-HALF + 6, Math.min(HALF - 6, stage.focus.z)); stage.focus.y = 0.8;
  const shownW = wide ? Math.min(width, innerWidth / css) : width, shownH = wide ? Math.min(height, innerHeight / css) : height, hw = shownW * stage.texel / 2, hh = shownH * stage.texel / 2 / stage.back.y;
  const inRect = (x, z, margin) => { const dx = x - stage.focus.x, dz = z - stage.focus.z, a = dx * stage.right.x + dz * stage.right.z, b = dx * ground2.x + dz * ground2.z; return Math.abs(a) < hw + margin && Math.abs(b) < hh + margin + 3; };
  if (frames % (state.rate > 30 ? 6 : 14) === 1) syncStatics((x, z, m) => inRect(wx(x), wx(z), m + 3));
  for (const s of sprites) s.object.visible = inRect(s.position.x, s.position.z, 4);
  for (const [k, e] of statics) { if (k === 'cart') continue; if (k[0] === 'f') e.sprites[0].frame(time * 10 + e.sprites[0].position.x); else if (k[0] === 'b' && e.sprites.length === 2) { e.sprites[0].frame(time * 10); e.sprites[1].frame(time * 5); } }
  // new events: lightning flashes
  for (let i = S.events.length - 1; i >= 0 && S.events[i].id > lastEvent; i--) { const e = S.events[i]; if (e.type === 'storm' || (e.type === 'omen' && e.text.startsWith('Lightning'))) flashLight = 1; }
  if (S.events.length) lastEvent = S.events[S.events.length - 1].id;
  for (const f of sim.flash) emotes.set(f.p, [f.icon, time + 2.2]); sim.flash.length = 0;

  // people
  bubbleCount = 0; const living = new Set();
  for (const p of S.people) {
    living.add(p.id); const shown = p.age >= WALKS && !p.inside && inRect(wx(p.x), wx(p.z), 3); let e = folk.get(p.id);
    if (shown && (!e || e.lk !== p.lk) && !queue.includes(p.id)) queue.push(p.id);
    if (!e) continue; e.sprite.object.visible = shown; if (!shown) continue; e.used = now;
    const [from, n] = START[p.clip] ?? START.idle; e.t += dt * (0.6 + Math.min(3, state.rate) * 0.4);
    const g = glide(e, p.x, p.z, dt); e.sprite.position.set(wx(g.rx), 0, wx(g.rz)); e.sprite.face(p.heading).frame(from + (p.clip === 'walk' ? Math.floor(g.walk / 1.4 * n) % n : Math.floor(e.t / LOOP[p.clip] * n) % n)); e.sprite.uniforms.uOwnLight.value = -1;
    const em = emotes.get(p.id), icon = em && em[1] > time ? em[0] : p.asleep ? (Math.sin(time * 1.5 + p.id) > 0 ? 'zz' : null) : p.sick ? 'sick' : p.carry ? ({ wood: 'wood', stone: 'stone', ore: 'stone' }[p.carry[0]] || 'food') : p.task?.k === 'flee' || p.task?.k === 'fight' ? 'alert' : null;
    if (icon) bubble(icon, wx(g.rx), (p.clip === 'sleep' ? 0.9 : p.clip === 'sit' ? 1.5 : 2.2) * (p.age < ADULT ? 0.75 : 1), wx(g.rz));
  }
  for (const id of folk.keys()) if (!living.has(id)) dropPerson(id);
  for (let i = 0; i < (queue.length > 6 ? 2 : 1) && queue.length; i++) { const p = S.people.find((q) => q.id === queue.shift()); if (p) bakePerson(p); }
  if (folk.size > CAP) { let oldest = null; for (const [id, e] of folk) if (!e.sprite.object.visible && (!oldest || e.used < oldest[1].used)) oldest = [id, e]; if (oldest) dropPerson(oldest[0]); }
  // animals
  const alive = new Set();
  for (const a of S.animals) {
    alive.add(a.id); let s = beasts.get(a.id);
    if (!s) { const sh = sheet(a.type, BEAST[a.type], 48, 8); s = place(sh, a.x, a.z, { caster: shadow(sh) }); beasts.set(a.id, s); }
    const [from, n] = a.clip === 'walk' ? [0, 4] : a.clip === 'graze' ? [4, 2] : [6, 1];
    const g = glide(s.glide || (s.glide = {}), a.x, a.z, dt); s.position.set(wx(g.rx), 0, wx(g.rz)); s.face(a.heading).frame(from + (a.clip === 'walk' ? Math.floor(g.walk / 0.7 * n) % n : Math.floor(time * 1.2 + a.id) % n));
  }
  for (const [id, s] of beasts) if (!alive.has(id)) { kill(s); beasts.delete(id); }
  for (; bubbleCount < bubbles.length; bubbleCount++) bubbles[bubbleCount].visible = false;

  // lights: hearths, anything burning, braziers, then torches
  const lights = [];
  for (const v of S.villages) { if (!v.pop || v.fuel <= 0) continue; const burn = Math.min(1, v.fuel / 3) * (0.85 + 0.15 * Math.sin(time * 13 + v.id) * Math.sin(time * 7.3)) * (0.7 + 2.4 * dark); lights.push([wx(v.x + 0.5), 0.75, wx(v.z + 0.5), 1.3 * burn, 0.62 * burn, 0.2 * burn, 9]); const e = statics.get(`b${S.buildings.find((b) => b.kind === 'hearth' && b.v === v.id)?.id}`); if (e) e.sprites[0].uniforms.uGlow.value = 0.3 + 1.6 * Math.min(1, v.fuel / 3); }
  for (const f of S.fires) { const k = (1 + 1.6 * dark) * (0.8 + 0.2 * Math.sin(time * 11 + f.x)); lights.push([wx(f.x + 0.5), 1, wx(f.z + 0.5), 1.5 * k, 0.6 * k, 0.16 * k, 7]); }
  if (dark > 0.05) for (const b of S.buildings) if ((b.kind === 'tower' || b.kind === 'smithy' || b.kind === 'shrine') && b.prog >= 1) lights.push([wx(b.x + b.w / 2), b.kind === 'tower' ? 3.4 : 1, wx(b.z + b.d / 2 + (b.kind === 'tower' ? 0 : 0.8)), 1.1 * dark, 0.55 * dark, 0.2 * dark, 6]);
  lights.sort((a, b) => (a[0] - stage.focus.x) ** 2 + (a[2] - stage.focus.z) ** 2 - (b[0] - stage.focus.x) ** 2 - (b[2] - stage.focus.z) ** 2);
  let slot = 0; for (; slot < Math.min(5, lights.length); slot++) { const l = lights[slot]; stage.setLight(slot, [l[0], l[1], l[2]], [l[3], l[4], l[5]], l[6]); }
  if (dark > 0.05) for (const p of S.people) { if (slot >= 6) break; const e = folk.get(p.id); if (!e || !e.sprite.object.visible || !e.model.lights.length || p.asleep) continue; e.sprite.sync(); e.model.object.updateMatrixWorld(true); const l = e.model.lights[0]; l.anchor.getWorldPosition(world); e.sprite.uniforms.uOwnLight.value = slot; stage.setLight(slot++, [world.x, world.y, world.z], l.color.map((x) => x * (0.2 + 0.8 * dark)), l.range); }
  for (; slot < 6; slot++) stage.setLight(slot, [0, -50, 0], [0, 0, 0], 1);
  const feet = S.people.filter((p) => folk.get(p.id)?.sprite.object.visible).sort((a, b) => (wx(a.x) - stage.focus.x) ** 2 + (wx(a.z) - stage.focus.z) ** 2 - (wx(b.x) - stage.focus.x) ** 2 - (wx(b.z) - stage.focus.z) ** 2);
  ground.press.forEach((d, i) => { const p = feet[i]; if (p) d.set(wx(p.x), wx(p.z), 0.5, snow > 0.3 ? 0 : 1); else d.set(0, 0, 1, 0); });
  ring.visible = !!who && !who.inside; if (who) { const g = folk.get(who.id); ring.position.set(wx(g?.rx ?? who.x), 0, wx(g?.rz ?? who.z)); }
  // rain and snow
  drops.visible = rainAmt > 0.03; drops.material.opacity = Math.min(1, rainAmt) * (snowing ? 0.9 : 0.55);
  if (drops.visible) { const pos = drops.geometry.attributes.position, fall = snowing ? 1.6 : 14; for (let i = 0; i < DROPS; i++) { const a = hash(i) * 2 - 1, b = hash(i + 999) * 2 - 1, ph = hash(i + 77) * 9, y = 9 - ((time * fall + ph * 3) % 9); pos.setXYZ(i, stage.focus.x + stage.right.x * a * hw + ground2.x * b * hh * 1.1 + (snowing ? Math.sin(time + ph) * 0.4 : y * 0.12), y, stage.focus.z + stage.right.z * a * hw + ground2.z * b * hh * 1.1); } pos.needsUpdate = true; }

  repaint();
  stage.render(time);
  // the turning of the year: keep a snapshot to return to
  if (cal.year !== state.lastYear) { state.lastYear = cal.year; state.snaps.push({ label: `Year ${cal.year}, Spring`, data: sim.save(), pop: S.people.length }); if (state.snaps.length > 12) state.snaps.shift(); }
  if (panel && frames % 20 === 0) panel.update();
  if (!manual) requestAnimationFrame(frame);
}

// --- input ---------------------------------------------------------------------------
function focusOn(x, z) { state.follow = false; stage.focus.set(wx(x), 0.8, wx(z)); }
function select(id, follow = true) { state.sel = id; const p = S.people.find((q) => q.id === id); state.follow = follow && !!p; if (p) stage.focus.set(wx(p.x), 0.8, wx(p.z)); else { const d = sim.person(id), g = d && S.graves.find((x) => x.who === id); if (g) focusOn(g.x, g.z); } panel?.show('people'); }
canvas.addEventListener('pointerdown', (e) => { state.pan = { x: e.clientX, y: e.clientY, fx: stage.focus.x, fz: stage.focus.z, moved: false }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (state.tool) { const at = stage.groundAt(e.clientX, e.clientY); aim.position.set(at.x, 0.05, at.z); }
  const pan = state.pan; if (!pan) return;
  if (!pan.moved && Math.hypot(e.clientX - pan.x, e.clientY - pan.y) > 4) { pan.moved = true; state.follow = false; canvas.style.cursor = 'grabbing'; }
  if (pan.moved) { const from = stage.groundAt(pan.x, pan.y), to = stage.groundAt(e.clientX, e.clientY); stage.focus.x = pan.fx + from.x - to.x; stage.focus.z = pan.fz + from.z - to.z; }
});
canvas.addEventListener('pointerup', (e) => {
  const pan = state.pan; state.pan = null; canvas.style.cursor = state.tool ? 'crosshair' : ''; if (!pan || pan.moved) return;
  const at = stage.groundAt(e.clientX, e.clientY), x = sx(at.x), z = sx(at.z);
  if (state.tool) { const ev = sim.god(state.tool, x, z); panel?.acted(state.tool, ev); setTool(null); return; }
  let bestP = null, bd = 1.3; for (const p of S.people) { if (p.inside || p.age < WALKS) continue; const d = Math.hypot(p.x - x, p.z - z - 0.3); if (d < bd) { bd = d; bestP = p; } }
  if (bestP) return select(bestP.id);
  const g = S.graves.find((q) => Math.abs(q.x + 0.5 - x) < 0.8 && Math.abs(q.z + 0.5 - z) < 0.9); if (g) return select(g.who, false);
  const b = S.buildings.find((q) => x >= q.x && x < q.x + q.w && z >= q.z - 0.5 && z < q.z + q.d);
  if (b) { const v = S.villages.find((u) => u.id === b.v), inside = S.people.filter((p) => p.home === b.id); say(`${b.prog < 1 ? 'A ' + b.kind + ' being built' : b.kind === 'field' ? `A field (${b.stage}${b.stage === 'grow' ? ` ${Math.round(b.grow * 100)}%` : ''})` : 'The ' + b.kind} in ${v?.name}${inside.length ? `. Home to ${inside.map((p) => p.name).join(', ')}.` : '.'}`); return; }
  const pl = sim.placeAt(x, z, 2); say(pl ? pl.name : 'Drag to look around, scroll to zoom. Tap a person to read their mind.');
});
canvas.addEventListener('pointercancel', () => { state.pan = null; });
function setTool(t) { state.tool = t; aim.visible = !!t; canvas.style.cursor = t ? 'crosshair' : ''; say(t ? `Choose where the ${t === 'star' ? 'star falls' : t === 'stranger' ? 'stranger appears' : t === 'bounty' ? 'bounty lands' : t + ' strikes'}. (Esc to cancel)` : 'Drag to look around, scroll to zoom. Tap a person to read their mind.'); panel?.update(); }
function zoomBy(step, x = innerWidth / 2, y = innerHeight / 2) {
  if (!wide) return; const was = zoom, from = stage.groundAt(x, y); zoom = Math.max(kMin, Math.min(kMax, zoom + step)); size(); if (zoom === was || (state.follow && state.sel)) return;
  const to = stage.groundAt(x, y); stage.focus.x += from.x - to.x; stage.focus.z += from.z - to.z;
}
let wheel = 0;
canvas.addEventListener('wheel', (e) => { if (!wide) return; e.preventDefault(); wheel += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY; while (Math.abs(wheel) >= 60) { const dir = Math.sign(wheel); wheel -= dir * 60; zoomBy(-dir, e.clientX, e.clientY); } }, { passive: false });
addEventListener('keydown', (e) => { if (e.target.closest?.('input,select,textarea') || e.ctrlKey || e.metaKey) return; if (e.key === '+' || e.key === '=') zoomBy(1); else if (e.key === '-') zoomBy(-1); else if (e.key === 'Escape') setTool(null); else if (e.key === ' ') { e.preventDefault(); state.rate = state.rate ? 0 : (state.was || 4); panel?.update(); } });

// --- start ---------------------------------------------------------------------------
const next = () => new Promise((r) => (manual ? r() : requestAnimationFrame(r)));
say('Raising the land…'); await next();
bind(createSim({ seed: +(query.get('seed') ?? 7) }));
const skip = +(query.get('skip') ?? 0); if (skip > 0) { say('Letting the years pass…'); await next(); for (let d = 0; d < skip; d++) { sim.step(DAY); if (d % 12 === 11) state.snaps.push({ label: `Year ${sim.calendar().year}, Spring`, data: sim.save(), pop: sim.S.people.length }); } bind(sim); }
const v0 = S.villages[0]; stage.focus.set(wx(v0.x), 0.8, wx(v0.z) + 2);
say('Carving the trees…'); await next();
for (const kind of ['pine', 'oak']) for (let sz = 0; sz < 3; sz++) for (let v = 0; v < 2; v++) sheet(`tree${kind}${sz}${v}`, () => P.makeTree(kind, sz, v + 1), [40, 80, 128][sz]);
say('Waking the people…'); await next();
for (const p of S.people) if (p.age >= WALKS) { bakePerson(p); if (folk.size % 3 === 0) await next(); }
panel = createPanel({ el: panelEl, get sim() { return sim; }, state, select, focusOn, setTool, bind, createSim, zoomBy, canvas, wide, say });
Object.assign(window.saga, { frame, select, focusOn, panel, folk, statics, bind });
say('Drag to look around, scroll to zoom. Tap a person to read their mind.');
if (!manual) requestAnimationFrame(frame);
