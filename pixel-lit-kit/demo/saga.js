// Emberwick Saga: the view. Draws whatever is in the simulation's state at this instant, so a world can be
// saved, rewound or swapped for another at any moment. The simulation keeps real time; the picture asks it
// where everyone is right now and what they are doing, and shows exactly that.
import * as THREE from 'three';
import { createStage, bakeSprite, freeScratch, createSprite, createGround, softener, createDayCycle, createCharacter, completeSpec } from '../src/index.js?b=24';
import { kitWind } from '../src/glsl.js?b=24';
import { createSim, SPEEDS, ADULT, ELDER, WALKS, YEAR, SEASON, MS, DAY } from './saga/sim.js?b=24';
import { TROD, BARE, WATER, SHALLOW, SAND, GRASS, ROCK, TRAIL } from './saga/world.js?b=24';
import { BUILD, needBy } from './saga/build.js?b=24';
import { PILE, pileAt, yardSpot } from './saga/work.js?b=24';
import { NAME } from './saga/town.js?b=24';
import { ACTS, equip } from './saga/page/acts.js?b=24';
import * as P from './saga/page/props.js?b=24';
import * as G from './saga/page/stages.js?b=24';
import { createPanel } from './saga/page/panel.js?b=24';
import { createKeeper } from './saga/keep.js?b=24';
import { createLook } from './saga/page/look.js?b=24';
import { createChip } from './saga/page/chip.js?b=24';

const canvas = document.getElementById('stage'), panelEl = document.getElementById('panel'), status = document.getElementById('status');
const query = new URLSearchParams(location.search), manual = query.get('manual') === '1';
window.kitBusy = true;
// How much of the picture this machine can draw in time (saga/page/look.js): remembered in this browser; ?look=0 to 6
// holds a step, ?look=auto lets it choose, ?look=debug shows what it sees. Frames drawn by hand (manual=1) hold Full.
const look = createLook({
  coarse: matchMedia('(pointer: coarse)').matches, memory: navigator.deviceMemory || 0, cores: navigator.hardwareConcurrency || 0, build: 24,
  stored: (() => { try { return JSON.parse(localStorage.getItem('emberwick-look')); } catch { return null; } })(),
  ask: query.get('look') ?? (manual ? '0' : null),
  save: (o) => { try { localStorage.setItem('emberwick-look', JSON.stringify(o)); } catch { /* private window */ } },
  held: () => own !== null,                                         // (the view held closer than the watcher left it: see own)
});
let K = look.knobs(), zoomUp = K.zoomUp;
// the frame clock's own (see loop, below the frame)
let drawnAt = -Infinity, firstAt = 0, calm = 3000, lastWork = 0, lastInput = 0, panelAt = 0, frameT0 = 0, noisy = false, paid = 0, bakeMs = 0;
let repayMs = 0, backAt = -Infinity, stepped = false, bakeEnd = 0, postMs = 0, idleMs = 0;     // a frame's time repaying (and when the page was last come back to, or repaid), whether it drew tiles of a sheet, its time after the bakes, and how long the page sat idle before it
let saidAt = -1e9, asideDue = 0, lookLine = null;
const TAU = Math.PI * 2, say = (t) => { if (!status) return; status.textContent = t; status.classList.remove('said'); void status.offsetWidth; status.classList.add('said'); saidAt = performance.now(); lookLine = null; };
// A line about the picture itself (the look's) waits until the line before it has been up six seconds, so that it never
// covers what a skip or a return just said.
// (Given a function, the line is worked out when it is shown, so that it tells of the picture as it is by then; or of
// nothing, if that has changed back.)
// (And while such a line is still up, it is written again whenever the step changes, so that it always names the step the
// button does: see applyLook.)
// (`when`, if given, is asked when the line is due: it is not shown if that no longer holds.)
function aside(t, when = null) { clearTimeout(asideDue); const wait = saidAt + 6000 - performance.now(); if (wait > 0) asideDue = setTimeout(() => aside(t, when), wait); else { const line = when && !when() ? null : typeof t === 'function' ? t() : t; if (line) { say(line); if (typeof t === 'function') lookLine = t; } } }

// --- stage sizing: the picture fills the window, and the page's furniture lies on top of it ---------
// One texel of the world is drawn on `zoom` device pixels: a whole number at rest, so that every texel comes out
// the same size, and anything in between only while fingers are pinching. The buffer holds just the texels that
// can be seen at that zoom in the part of the window the panel leaves free, so a closer look costs less to draw.
const ratio = () => devicePixelRatio || 1, wide = matchMedia('(min-width:900px)').matches;
const k0 = Math.max(1, Math.round(wide ? Math.max(innerWidth, screen.width || 0) * ratio() / 520 : Math.min(innerWidth, innerHeight) * ratio() / 290)), kMax = k0 + 5;
const kLow = wide ? Math.max(1, Math.min(k0 - 1, Math.ceil(k0 / 2))) : Math.max(1, k0 - 2, Math.ceil(k0 / 2));
// How far out the view may go: never so far that the picture is more texels than a small machine can shade.
// A lighter picture step can bring that a whole step or two closer (look.js: zoomUp).
const kMin = () => { let k = kLow; while (k < k0 && innerWidth * innerHeight * ratio() ** 2 / (k * k) > 9e5) k++; return Math.min(kMax, k + zoomUp); };
let zoom = wide ? Math.max(kMin(), k0 - 1) : k0, css = zoom / ratio(), bufW = 0, bufH = 0, tidy = 0, stage = null, panel = null, settling = null, resync = true, wiped = false;
// The watcher's own zoom while a lighter step holds the view closer than it (null: the view is as the watcher left it).
// When the step climbs back the view goes back to it; a zoom by hand meanwhile becomes the watcher's own. (steering: the
// step itself is moving the view.)
let own = null, steering = false;
const even = (v) => Math.ceil(v / 2) * 2;
// The part of the window the panel leaves free, in CSS pixels. Whatever is being looked at sits in the middle of that.
const freeRect = () => panel?.free() ?? { x: 0, y: 0, w: innerWidth, h: innerHeight };
function layout(now = false) {
  const r = ratio(), f = freeRect(), level = Math.max(1, Math.floor(zoom + 1e-3)), needW = even(f.w * r / level) + 2, needH = even(f.h * r / level) + 2;
  // Too small: take room for the whole window at once, so that dragging the panel about does not mean a new buffer every frame.
  if (needW > bufW || needH > bufH) { bufW = Math.max(needW, even(innerWidth * r / level) + 2); bufH = Math.max(needH, even(innerHeight * r / level) + 2); resync = true; }
  // More than shows: once things have stopped moving, keep only what does. (Not while time is let pass: the card grows
  // a line for it and gives it back at the end, and a new buffer each time would cost two frames of the skip.)
  if (bufW > needW || bufH > needH) { clearTimeout(tidy); if (now) { bufW = needW; bufH = needH; } else tidy = setTimeout(function later() { if (state.skip) tidy = setTimeout(later, 400); else layout(!state.pinch && !settling); }, 400); }
  // A canvas that changes size is wiped. If that happens between two frames, the picture is drawn again as soon as
  // whatever asked for the change has finished, before the page is next shown.
  if (stage?.resize(bufW, bufH) && !wiped) { wiped = true; queueMicrotask(() => { if (wiped && frames) frame(last); }); }
  css = zoom / r;
  const snap = (v) => Math.round(v * r) / r;
  canvas.style.width = `${bufW * css}px`; canvas.style.height = `${bufH * css}px`;
  canvas.style.left = `${snap(f.x + (f.w - bufW * css) / 2)}px`; canvas.style.top = `${snap(f.y + (f.h - bufH * css) / 2)}px`;
}
layout(); addEventListener('resize', () => { noisy = true; layout(); if (started && !manual) wake(); });
stage = createStage({ canvas, width: bufW, height: bufH, texel: 1 / 24 });
const cycle = createDayCycle(stage);
const ground2 = stage.back.clone().setY(0).normalize();

// --- the world being shown ----------------------------------------------------------
let sim, S, L, N, HALF;
const remembered = (() => { try { return +localStorage.getItem('emberwick-rate'); } catch { return 0; } })();
const state = { rate: query.has('rate') ? +query.get('rate') : SPEEDS.includes(remembered) ? remembered : 1, was: 1, sel: 0, follow: false, tool: null, pan: null, pinch: null, snaps: [], lastDay: 0, skip: null, away: (() => { try { return localStorage.getItem('emberwick-away') !== '0'; } catch { return true; } })() };
const wx = (x) => x - HALF, sx = (x) => x + HALF;
const village = (id) => S.villages.find((u) => u.id === id);

// --- ground: grass density, flowers and water in one map; soil colours in another ------
// The land is kept in tiles and the footprints in cells a quarter of a tile across; the ground reads two smooth maps
// made from them. The softening is the kit's own arithmetic and not the canvas's blur: iPhones have no such blur, and
// there every tile and every footprint showed as a square.
const MR = 8, BAND = 8, BLOCK = 4;                 // map pixels to a tile; tile rows softened in one go; tiles along a block of repainting
const PATH = [104, 82, 56], GRAVEL = [126, 117, 100], COBBLE = [88, 90, 100];      // trodden earth, gravel, cobbles
const BENT = [128, 132, 78];                                                         // grass trodden flat: pale, the straw showing
// How footprints show, in the numbers the world keeps them in (world.js): the grass is bent and thinned from TROD[0]
// to TROD[1], and worn through to earth from BARE[0] to BARE[1]. The map carries a cell's number as 0..100 over
// TROD[0]..BARE[1]; softening halves a line one cell wide, so the ramp is read that much steeper than the numbers.
const FOOT = BARE[1] - TROD[0], STEEP = 1.4, BENT1 = (TROD[1] - TROD[0]) / FOOT * 100 / STEEP, BARE0 = (BARE[0] - TROD[0]) / FOOT * 100 / STEEP, BARE1 = 100 / STEEP;
let ground, maps = null, paintedAll = -1, paintedAt = -1e9, paintCost = 0;
function makeMaps() {
  const P = N * MR, M = N * TRAIL, most = P * BAND * MR, nb = Math.ceil(N / BLOCK);
  const map = () => { const t = new THREE.DataTexture(new Uint8ClampedArray(P * P * 4), P, P); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  return { P, M, nb, mask: map(), tint: map(), look: new Float32Array(N * N * 3), soil: new Float32Array(N * N * 4), worn: new Float32Array(M * M), stone: new Float32Array(M * M), laid: false,
    tiles: softener(N, MR, 0.375), cells: softener(M, MR / TRAIL, 0.75), a: new Float32Array(most * 3), b: new Float32Array(most * 4), f: new Float32Array(most), g: new Float32Array(most),
    blocks: new Uint8Array(nb * nb) };
}
const hash = (i) => { let h = Math.imul(i, 374761393) ^ 668265263; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// How many beds of a field have had their turf lifted, and how many are tilled: the ground shows the work as it is done.
const fieldById = new Map();
const frac = (b) => (b.prog >= 1 ? 1 : Math.min(1, b.work / BUILD[b.kind].steps[b.step][1]));
const bedsCut = (b) => (b.prog >= 1 || b.step >= 1 ? b.w * b.d : Math.floor(frac(b) * b.w * b.d));
const bedsTilled = (b) => (b.prog >= 1 ? b.w * b.d : b.step >= 1 ? Math.floor(frac(b) * b.w * b.d) : 0);
function soilAt(i, x, z) { const b = fieldById.get(-L.occ[i]); if (!b) return false; return (z - b.z) * b.w + (x - b.x) < bedsCut(b); }
// What one tile is: how thick its grass and flowers, whether it is water, what colour its bare earth; and its footprints.
function paintTile(i) {
  const x = i % N, z = (i / N) | 0, k = L.kind[i], occ = L.occ[i], burnt = L.burnt[i], fert = L.fert[i], soil = occ < -1 && soilAt(i, x, z), { look, soil: earth, worn, stone, M } = maps;
  let r = 0, g = 0, b = 0, tr = 0, tg = 0, tb = 0, ta = 0;
  if (k === WATER) { b = 255; tr = 30; tg = 74; tb = 104; ta = 1; } else if (k === SHALLOW) { b = 255; tr = 58; tg = 118; tb = 136; ta = 1; }
  else if (k === SAND) { r = 14; tr = 176; tg = 152; tb = 106; ta = 1; } else if (k === ROCK) { r = 26; tr = 112; tg = 110; tb = 116; ta = 1; }
  else {
    r = Math.max(8, 140 + fert * 0.42); g = hash(i * 7 + (x >> 2) * 31 + (z >> 2) * 17) < 0.3 ? 40 + fert * 0.75 : 18;
    if (occ > 0) { r = 18; tr = 86; tg = 70; tb = 54; ta = 0.85; } else if (soil) { r = 0; g = 0; tr = 70; tg = 50; tb = 34; ta = 1; }
    if (burnt > 30) { r *= 1 - burnt / 255; g = 0; tr = 28; tg = 25; tb = 24; ta = burnt / 255; }
  }
  look[i * 3] = r; look[i * 3 + 1] = g; look[i * 3 + 2] = b;
  earth[i * 4] = tr * ta; earth[i * 4 + 1] = tg * ta; earth[i * 4 + 2] = tb * ta; earth[i * 4 + 3] = ta;
  // Footprints tell on open grass, slowly: a few passes leave no mark, a dozen or two a line of bent grass, sixty or
  // so a bare path (0 to 100 here, over TROD[0]..BARE[1]). Where stone has been laid, which kind.
  const open = k === GRASS && occ <= 0 && burnt <= 30 && !soil;
  for (let q = 0; q < TRAIL; q++) for (let n = 0, j = (z * TRAIL + q) * M + x * TRAIL; n < TRAIL; n++, j++) { worn[j] = open ? 100 * clamp((L.trail[j] - TROD[0]) / FOOT) : 0; const lv = open ? L.paved[j] : 0; stone[j] = lv; if (lv) maps.laid = true; }
}
// Work out the maps over a rectangle of tiles: the tiles softened into one another, and the footprints laid over them
// as a smooth ribbon (a line of trodden cells, straight or slanting, comes out as one even path).
function soften(x0, z0, x1, z1) {
  const { P, M, mask, tint, look, soil, worn, stone, tiles, cells, a, b, f, g: gv } = maps, md = mask.image.data, td = tint.image.data, ax = x0 * MR, bx = x1 * MR, w = bx - ax, far = cells.reach + 1;
  for (let zt = z0; zt < z1; zt += BAND) {
    const ze = Math.min(z1, zt + BAND), az = zt * MR, bz = ze * MR, h = bz - az;
    tiles(look, 3, ax, az, bx, bz, a); tiles(soil, 4, ax, az, bx, bz, b);
    let trod = false;                                                          // is any footprint in reach of these pixels?
    for (let cz = Math.max(0, zt * TRAIL - far), ce = Math.min(M, ze * TRAIL + far); cz < ce && !trod; cz++) for (let j = cz * M + Math.max(0, x0 * TRAIL - far), e = cz * M + Math.min(M, x1 * TRAIL + far); j < e; j++) if (worn[j] > 0) { trod = true; break; }
    if (trod) { cells(worn, 1, ax, az, bx, bz, f); if (maps.laid) cells(stone, 1, ax, az, bx, bz, gv); }
    for (let z = 0, i = 0; z < h; z++) for (let x = 0, o = ((az + z) * P + ax) * 4; x < w; x++, i++, o += 4) {
      const r = a[i * 3], g = a[i * 3 + 1], wet = a[i * 3 + 2], F = trod ? f[i] : 0; let sr = b[i * 4], sg = b[i * 4 + 1], sb = b[i * 4 + 2], sa = b[i * 4 + 3];
      if (F > 0.5) {
        // trodden: first the grass is bent and thinned, its flowers gone and its straw showing; then it wears through to
        // the colour of a path, or of the stone laid on it
        const dry = 1 - wet / 255, bent = clamp(F / BENT1), thru = clamp((F - BARE0) / (BARE1 - BARE0)), p = thru * dry, q = 1 - p, G = maps.laid ? gv[i] : 0; let pr = PATH[0], pg = PATH[1], pb = PATH[2];
        if (G > 0.02) {
          // gravel is speckled pebble by pebble; cobbles are set in courses, each stone a little lighter or darker than the next
          const px = ax + x, pz = az + z, k1 = Math.min(1, G), k2 = clamp(G - 1), row = pz >> 1, n1 = hash(pz * 8191 + px) - 0.5, n2 = hash(row * 4099 + ((px + (row & 1) * 2) >> 2)) - 0.5, tone = 1 + (n1 * 0.34 * (1 - k2) + (n2 * 0.3 + n1 * 0.08) * k2) * k1;
          pr = (PATH[0] + (GRAVEL[0] - PATH[0]) * k1 + (COBBLE[0] - GRAVEL[0]) * k2) * tone; pg = (PATH[1] + (GRAVEL[1] - PATH[1]) * k1 + (COBBLE[1] - GRAVEL[1]) * k2) * tone; pb = (PATH[2] + (GRAVEL[2] - PATH[2]) * k1 + (COBBLE[2] - GRAVEL[2]) * k2) * tone;
        }
        const short = r * (1 - 0.45 * bent), bare = Math.min(r, 8) * (1 - Math.min(1, G)); md[o] = short + (bare - short) * thru; md[o + 1] = g * (1 - bent);       // (a weed or two in a dirt path; none in stone)
        const s = bent * 0.8 * dry * (1 - thru), u = 1 - s; sr = BENT[0] * s + sr * u; sg = BENT[1] * s + sg * u; sb = BENT[2] * s + sb * u; sa = s + sa * u;
        sr = pr * p + sr * q; sg = pg * p + sg * q; sb = pb * p + sb * q; sa = p + sa * q;
      } else { md[o] = r; md[o + 1] = g; }
      md[o + 2] = wet; md[o + 3] = 255;
      if (sa > 0.002) { td[o] = sr / sa; td[o + 1] = sg / sa; td[o + 2] = sb / sa; td[o + 3] = sa * 255; } else td[o] = td[o + 1] = td[o + 2] = td[o + 3] = 0;
    }
  }
}
const fieldsNow = () => { fieldById.clear(); for (const b of S.buildings) if (b.kind === 'field') fieldById.set(b.id, b); };
function paintAll() {
  const t0 = performance.now();
  fieldsNow(); for (let i = 0; i < N * N; i++) paintTile(i);
  soften(0, 0, N, N); maps.blocks.fill(0); maps.mask.needsUpdate = maps.tint.needsUpdate = true; paintedAll = time;
  paintedAt = performance.now(); paintCost = paintedAt - t0;
}
// Tiles that changed are painted again, and the maps worked out afresh in blocks around them: a tile tells in its
// neighbours' pixels too. Only those blocks are sent to the graphics card.
function repaint(budget = Infinity) {
  if (budget !== Infinity) return repaintSome(budget);
  if (sweep >= 0) { sweep = -1; sim.dirty.clear(); return paintAll(); }              // (a lighter step's whole repaint, left half done)
  const dirty = sim.dirty; if (!dirty.size) return;
  // a long stretch of time went by: do the lot, but not every frame, nor (on a machine where it is slow) for more than an
  // eighth of the time
  if (dirty.size > 500) { if ((time - paintedAll < 0.4 && time >= paintedAll) || performance.now() - paintedAt < 8 * paintCost) return; dirty.clear(); return paintAll(); }
  const { blocks, nb, mask, tint } = maps; let marked = 0; fieldsNow();
  for (const i of dirty) {
    paintTile(i); const x = i % N, z = (i / N) | 0;
    for (let v = Math.max(0, ((z - 1) / BLOCK) | 0), ve = Math.min(nb - 1, ((z + 1) / BLOCK) | 0); v <= ve; v++) for (let u = Math.max(0, ((x - 1) / BLOCK) | 0), ue = Math.min(nb - 1, ((x + 1) / BLOCK) | 0); u <= ue; u++) if (!blocks[v * nb + u]) { blocks[v * nb + u] = 1; marked++; }
  }
  dirty.clear();
  if (marked > nb * nb / 4) { soften(0, 0, N, N); blocks.fill(0); mask.needsUpdate = tint.needsUpdate = true; paintedAll = time; return; }
  for (let v = 0; v < nb; v++) for (let u = 0; u < nb; u++) {
    if (!blocks[v * nb + u]) continue;
    let ue = u; while (ue < nb && blocks[v * nb + ue]) blocks[v * nb + ue++] = 0;                                     // a run of blocks side by side goes as one
    const x0 = u * BLOCK, x1 = Math.min(N, ue * BLOCK), z0 = v * BLOCK, z1 = Math.min(N, z0 + BLOCK);
    soften(x0, z0, x1, z1); stage.patch(mask, x0 * MR, z0 * MR, (x1 - x0) * MR, (z1 - z0) * MR); stage.patch(tint, x0 * MR, z0 * MR, (x1 - x0) * MR, (z1 - z0) * MR);
    u = ue;
  }
}
// On a lighter picture step the ground is brought up to date a little each frame instead, for about `budget` ms (and at
// least one row of tiles or run of blocks): the changed tiles, then the blocks round them, nearest the middle of the view
// first, in runs of up to four; and when a long stretch of time went by, every tile again a few rows a frame, then every
// block, as paintAll would. What is drawn meanwhile is the ground as it was, a block at a time catching up.
let sweep = -1;                                                                     // the next row of tiles of a whole repaint (-1: none under way)
function repaintSome(budget) {
  const dirty = sim.dirty, { blocks, nb, mask, tint } = maps, t0 = performance.now(), more = () => performance.now() - t0 < budget;
  if (sweep < 0 && dirty.size > 500) { if (time - paintedAll < 0.4 && time >= paintedAll) return; sweep = 0; dirty.clear(); fieldsNow(); }
  if (sweep >= 0) {
    do { for (let i = sweep * N, e = i + N; i < e; i++) paintTile(i); } while (++sweep < N && more());
    if (sweep < N) return;
    sweep = -1; blocks.fill(1); paintedAll = time;
  }
  if (dirty.size && dirty.size <= 500) {
    fieldsNow(); let k = 0;
    for (const i of dirty) {
      paintTile(i); dirty.delete(i); const x = i % N, z = (i / N) | 0;
      for (let v = Math.max(0, ((z - 1) / BLOCK) | 0), ve = Math.min(nb - 1, ((z + 1) / BLOCK) | 0); v <= ve; v++) for (let u = Math.max(0, ((x - 1) / BLOCK) | 0), ue = Math.min(nb - 1, ((x + 1) / BLOCK) | 0); u <= ue; u++) blocks[v * nb + u] = 1;
      if ((++k & 31) === 0 && !more()) return;
    }
  }
  const bv = Math.max(0, Math.min(nb - 1, Math.floor(sx(stage.focus.z) / BLOCK))); let ran = false;
  for (let k = 0; k <= 2 * nb; k++) {
    const v = bv + (k & 1 ? (k + 1) >> 1 : -(k >> 1)); if (v < 0 || v >= nb) continue;
    for (let u = 0; u < nb; u++) {
      if (!blocks[v * nb + u]) continue;
      if (ran && !more()) return;
      let ue = u; while (ue < nb && ue < u + 4 && blocks[v * nb + ue]) blocks[v * nb + ue++] = 0;
      const x0 = u * BLOCK, x1 = Math.min(N, ue * BLOCK), z0 = v * BLOCK, z1 = Math.min(N, z0 + BLOCK);
      soften(x0, z0, x1, z1); stage.patch(mask, x0 * MR, z0 * MR, (x1 - x0) * MR, (z1 - z0) * MR); stage.patch(tint, x0 * MR, z0 * MR, (x1 - x0) * MR, (z1 - z0) * MR);
      ran = true; u = ue - 1;
    }
  }
}
const BLADES = [['#3f7a3a', '#58984a', '#7db85a', '#a6d27a'], ['#2f6a34', '#3f8242', '#5c9a4c', '#86b866'], ['#6a6a30', '#8a8238', '#a89a44', '#c8b060'], ['#55604a', '#68725a', '#7d8770', '#98a08c']];
const FLOWERS = ['#e9e2cf', '#e2a232', '#d8443c', '#8b60b2', '#4b80c2', '#e58fb0'];

// --- sprites ------------------------------------------------------------------------
const sprites = new Set(), sheets = new Map();
function place(sh, x, z, options = {}) { const s = createSprite(stage, sh, options); s.position.set(wx(x), 0, wx(z)); stage.scene.add(s.object); sprites.add(s); return s; }
function kill(s) { sprites.delete(s); s.dispose(); }
// The smallest cell that holds a model whole, in every frame and from every side it is drawn from, and where its
// origin falls in that cell. (A wide thing on the ground reaches well below its own middle on the screen.)
// (Every part is measured, shown in that frame or not; so a frame whose parts all stand just where they stood in a frame
// already measured, as in a tree's seasons or a building's steps, which only show and hide parts, is not measured again;
// a banner, whose cloth is moved point by point, is measured in every frame.)
const probe = new THREE.Vector3(), clamp = (x) => Math.max(0, Math.min(1, x));
function fit(m, directions) {
  const n = m.frames ?? 1, R = stage.right, U = stage.up, lean = Math.hypot(U.x, U.z), met = []; let W = 0, lo = 0, hi = 0, top = 0;
  for (let f = 0; f < n; f++) {
    m.pose?.(m.object, f / n); m.object.updateMatrixWorld(true);
    if (n > 1) { const at = []; m.object.traverse((o) => { if (o.isMesh) at.push(o.geometry, o.geometry.attributes.position.version, ...o.matrixWorld.elements); }); if (met.some((b) => b.length === at.length && b.every((x, i) => x === at[i]))) continue; met.push(at); }
    m.object.traverse((o) => {
      if (!o.isMesh) return; const at = o.geometry.attributes.position;
      for (let i = 0; i < at.count; i++) {
        probe.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld); top = Math.max(top, probe.y);
        if (directions > 1) { const r = Math.hypot(probe.x, probe.z); W = Math.max(W, r); lo = Math.min(lo, probe.y * U.y - r * lean); hi = Math.max(hi, probe.y * U.y + r * lean); }
        else { const y = probe.dot(U); W = Math.max(W, Math.abs(probe.dot(R))); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      }
    });
  }
  if (n > 1) m.pose(m.object, 0);
  const t = stage.texel, cell = Math.ceil((Math.max(2 * W, hi - lo) / t + 6) / 8) * 8;
  return { cell, anchor: (Math.ceil(-lo / t) + 3) / cell, top: top * U.y / t };          // top: how tall it stands on the screen, in texels
}
// On a lighter step, a thing's sheet that nothing in the world has shown for twenty seconds is let go (it is drawn again
// if it is wanted again): what has gone out of view, or changed, no longer holds its share of the graphics' memory.
// (And actions beyond the step's number, the longest unused first, as long as they have not been shown for five seconds.)
function trimSheets(now) {
  for (let most = K.acts || ACT_MAX; actTotal > most;) {
    let old = null; for (const o of folk.values()) for (const [k, a] of o.acts) if (o.sprite.sheet !== a.sheet && now - a.used > 5000 && (!old || a.used < old[2].used)) old = [o, k, a];
    if (!old) break; old[2].sheet.dispose(); old[0].acts.delete(old[1]); actTotal--;
  }
  const shown = new Set(); for (const s of sprites) shown.add(s.sheet);
  for (const [key, s] of sheets) {
    if (shown.has(s) || s.pending) { s.unused = 0; continue; }
    if (!s.unused) s.unused = now; else if (now - s.unused > 20000) { sheets.delete(key); s.dispose(); s.model?.object?.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); }
  }
}
function sheet(key, make, directions = 4) { let s = sheets.get(key); if (!s) { const m = make(), f = fit(m, directions); s = bakeSprite(stage, m.object, { ...f, directions, frames: m.frames ?? 1, pose: m.pose }); s.model = m; s.top = f.top; sheets.set(key, s); } return s; }
// What the lights see: a copy of the model (sharing its geometry) that shows the same parts as the frame being drawn.
// (What a model keeps for the eye only, a tree's leaves say, the lights pass over; what it keeps for the lights only, they see.)
function visible(sh) {
  if (sh.vis) return sh.vis; const m = sh.model, n = sh.frames, list = []; m.object.traverse((o) => list.push(o)); sh.vis = [];
  for (let f = 0; f < n; f++) { m.pose?.(m.object, f / n); sh.vis.push(Uint8Array.from(list, (o) => (o.visible && o.userData.kind !== 'glow' ? 1 : 0))); }
  m.pose?.(m.object, 0); return sh.vis;
}
const shadowPose = (sh) => { if (sh.frames < 2) return null; const vis = visible(sh), n = sh.frames; return (obj, t) => { const f = Math.round(t * n) % n; if (obj.userData.shown === f) return; obj.userData.shown = f; let i = 0; obj.traverse((o) => { if (i) o.visible = vis[f][i] === 1; i++; }); }; };
const shadow = (sh) => sh.model.object.clone();
// Where a building's door is, in the building's own space: found from what the open-door frame takes away (the shut door).
function doorOf(m) {
  if (m.doorAt !== undefined) return m.doorAt; m.doorAt = null; if (!(m.openFrame >= 0) || !m.show) return null;
  const list = [], seen = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; }, box = new THREE.Box3();
  m.object.updateMatrixWorld(true); m.object.traverse((o) => { if (o.isMesh) list.push(o); });
  m.show(2 * m.steps); const shut = list.map(seen); m.show(m.openFrame);
  list.forEach((o, i) => { if (shut[i] && !seen(o)) box.expandByObject(o); }); m.show(2 * m.steps);
  if (!box.isEmpty()) m.doorAt = [(box.min.x + box.max.x) / 2, box.max.z];
  return m.doorAt;
}
const prop = (key, make, x, z, dirs = 4, o = {}) => { const sh = sheet(key, make, dirs); return place(sh, x, z, o.noShadow ? o : { caster: shadow(sh), casterPose: shadowPose(sh), ...o }); };
const VCOL = ['#c9453d', '#4b80c2', '#e2a232', '#4f7d44', '#8b60b2', '#c9762e'], ROOF = ['#b89a54', '#a8884c', '#c2a660', '#9c8a58', '#b09058', '#bfa25c'], CANVAS = ['#b9a27a', '#a8846a', '#8fa08a'];
const level = (n, steps) => { let f = -1; for (const s of steps) if (n >= s) f++; return f; };       // which frame of a pile: -1 is nothing there
const show = (s, f) => { s.off = f < 0; if (f >= 0) s.frame(f); };

// --- the wind ------------------------------------------------------------------------
// One wind for the grass, the trees, the bushes, the reeds and the corn, as the picture shows the weather. It is read from
// the weather and never written back: the world unfolds the same whether anybody watches it blow or not. If the weather
// keeps a wind of its own (0 to 1, and a heading in radians), that; otherwise it comes from the kind of day: a gale in a
// storm, a stiff breeze in rain, a light one in snow, and on a clear day calm and breezy by turns, changing over hours.
const air = kitWind(stage), windDir = new THREE.Vector2(0.8, 0.6); let windAngle = Math.atan2(0.6, 0.8);
const breeze = (h) => { const i = Math.floor(h), f = h - i, a = hash(i * 7919 + 101), s = f * f * (3 - 2 * f); return a + (hash((i + 1) * 7919 + 101) - a) * s; };
const windOf = (W) => (Number.isFinite(W.wind) ? 0.3 + 2.7 * W.wind : W.kind === 'storm' ? 2.6 : W.kind === 'rain' ? 1.5 : W.kind === 'snow' ? 0.9 : 0.35 + 0.9 * breeze(S.t / 5));
function blow(W, dt) {
  air.uWind.value += (windOf(W) - air.uWind.value) * Math.min(1, dt * 0.4);                   // a gale builds and dies away; it does not snap
  if (Number.isFinite(W.dir)) { let d = W.dir - windAngle; d -= Math.round(d / TAU) * TAU; windAngle += Math.sign(d) * Math.min(Math.abs(d), dt * 0.4); windDir.set(Math.cos(windAngle), Math.sin(windAngle)); }
  air.uWindDir.value.copy(windDir); air.uSide.value = windDir.x * stage.right.x + windDir.y * stage.right.z < 0 ? -1 : 1;
  // the gusts drift downwind, quicker the harder it blows; moved here a little at a time, so that the wind can turn without the whole field leaping
  const k = (0.5 + 0.5 * Math.min(air.uWind.value, 2)) * dt; air.uGustA.value.addScaledVector(windDir, 0.7 * k); air.uGustB.value.addScaledVector(windDir, 1.3 * k); air.uGustOn.value = 1;
}
// How each kind of plant sways: how many texels its top leans in a gust of a breeze, how it bends (curve: higher keeps the
// lower part stiffer), how fast it sways between gusts. Trunks hardly move and crowns more; saplings flick and grown trees
// roll; a pine is stiff low down and whippy at the top; bare winter boughs and dead wood give little. Reeds and corn bend
// most for their size. Stumps, logs and everything built stand still.
const TREE_SWAY = [1.2, 1.8, 2.4], TREE_RATE = [4.9, 3.7, 3.1];
const swayTree = (s, pine, sz, f) => s.sway(TREE_SWAY[sz] * (pine ? 0.8 : 1) * (f === 4 ? 0.35 : f === 3 ? (pine ? 0.7 : 0.6) : 1), { curve: pine ? 2.5 : 2, rate: TREE_RATE[sz] });
const swayReeds = (s, f) => s.sway(f === 2 ? 2 : f === 1 ? 1.4 : 0, { curve: 1.5, rate: 4, height: s.sheet.top * (f === 2 ? 1 : 0.5) });
const BED_TALL = [0, 0, 0, 0, 0.5, 0.95, 1.05, 0];                                                // how tall the corn stands in each frame of a bed
const swayBed = (s, f) => s.sway(f === 4 ? 1 : f === 5 ? 1.3 : f === 6 ? 1.5 : 0, { curve: 1.5, rate: 4.3, band: f === 5 || f === 6 ? 0.22 : 0, height: (BED_TALL[f] || 0) * stage.up.y / stage.texel });

// Things that stand still: made when they come into view, dropped when they leave or change.
const statics = new Map(), falling = [], hidden = new Map(), lampsShown = []; let stamp = 0, woods = [];
// (Given a budget, as on a lighter picture step, what has come into view is made only while there is time for it: past
// `budget` ms the rest waits for the next frame, and nothing already standing is let go meanwhile; keep() then gives null.
// And a sheet that has never been drawn is drawn a few tiles a frame, as a person's is (bakeBit), whatever uses it not
// shown until it is whole.)
const sheetJobs = [], takeSheet = (job) => { job.sheet.pending = true; sheetJobs.push(job); };
const making = (make) => { stage.later = takeSheet; try { return make(); } finally { stage.later = null; } };
function syncStatics(inView, budget = Infinity) {
  stamp++; const season = sim.calendar().season, t0 = performance.now();
  const keep = (key, make, update) => { let e = statics.get(key); if (!e) { if (performance.now() - t0 > budget) { resync = true; return null; } e = { sprites: budget === Infinity ? make() : making(make) }; statics.set(key, e); } e.stamp = stamp; if (update) update(e.sprites, e); return e; };
  for (const t of S.trees) {
    if (!inView(t.x, t.z, 5)) continue;
    if (t.stump) { keep(`t${t.id}:s`, () => [prop('stump', P.makeStump, t.x, t.z, 1)]); continue; }
    // which of its kind a tree is, and which way it is turned, is settled by its number: two shapes from four sides each
    const sz = t.age < 10 ? 0 : t.age < 30 ? 1 : 2, kind = t.kind ? 'oak' : 'pine', hash = Math.imul(t.id, 0x9e3779b1) >>> 0, look = (hash >>> 20) & 7, v = look >> 2;
    const e = keep(`t${t.id}:${sz}`, () => {
      const s = prop(`tree${kind}${sz}${v}`, () => P.makeTree(kind, sz, v + 1), t.x, t.z).row(look & 3), bright = 0.9 + ((hash >>> 8) & 255) / 255 * 0.2, warm = (((hash >>> 3) & 31) / 31 - 0.5) * 0.14;
      s.tint.setRGB(bright * (1 + warm), bright, bright * (1 - warm)); return [s];                      // its own green: a little paler or deeper, warmer or cooler
    }, (s) => { const f = t.dead ? 4 : season; swayTree(s[0].frame(f), kind === 'pine', sz, f); });
    if (e && sz && !t.dead && !e.tree) { e.tree = [wx(t.x), wx(t.z), sz === 2 ? 1.7 : 1.0, sz === 2 ? 5.2 : 3.2]; e.fade = 0; e.fadeTo = 0; woods.push(e); }
  }
  for (const n of S.nodes) {
    if (!inView(n.x, n.z, 3)) continue;
    if (n.type === 'reed') { keep(`n${n.id}`, () => [prop(`reed${n.id % 3}`, () => G.makeReeds(n.id % 3 + 1), n.x, n.z, 1).frame(2)], (s) => { const f = n.n < 1 ? 0 : n.n < n.max * 0.6 ? 1 : 2; swayReeds(s[0].frame(f), f); }); continue; }
    const full = n.type === 'bush' ? (n.n >= 2 ? 1 : 0) : 0;
    keep(`n${n.id}:${full}`, () => [n.star ? prop('star', P.makeStar, n.x, n.z, 4, { glow: 2.2 }) : n.type === 'bush' ? prop('bush', () => P.makeBush(1), n.x, n.z).row(n.id % 4).frame(full).sway(1, { rate: 5 }) : n.type === 'ore' ? prop(`ore${n.id % 2}`, () => P.makeOre(n.id % 2 + 1), n.x, n.z).row(n.id % 4) : prop(`rock${n.id % 3}`, () => P.makeRock(n.id % 3 + 1), n.x, n.z).row(n.id % 4)]);
  }
  for (const b of S.buildings) {
    const cx = b.x + b.w / 2, cz = b.z + b.d / 2; if (!inView(cx, cz, 5)) continue; const v = village(b.v), col = v ? v.color : 0, done = b.prog >= 1;
    if (b.kind === 'field') {
      // one sprite to a bed: lifted turf, tilled, sown, growing, ripe, reaped
      const beds = b.w * b.d, cut = bedsCut(b), tilled = bedsTilled(b), sig = `${cut}|${tilled}`; if (!cut) continue;
      const e = keep(`b${b.id}`, () => Array.from({ length: beds }, (_, i) => prop('bed', G.makeBed, b.x + (i % b.w) + 0.5, b.z + Math.floor(i / b.w) + 0.5, 1, { noShadow: true })), (s) => {
        const g = b.grow || 0, growing = g < 0.1 ? 2 : g < 0.3 ? 3 : g < 0.6 ? 4 : 5;
        for (let i = 0; i < beds; i++) { const f = i >= cut ? -1 : !done ? (i < tilled ? 1 : 0) : b.stage === 'grow' ? growing : b.stage === 'ripe' ? (i < b.reaped ? 7 : 6) : b.stage === 'stubble' ? 7 : i < b.sown ? 2 : 1; show(s[i], f); swayBed(s[i], f); }
      });
      if (e && e.sig !== sig) { e.sig = sig; for (let i = 0; i < beds; i++) sim.dirty.add((b.z + Math.floor(i / b.w)) * N + b.x + (i % b.w)); }     // the soil under it has changed too
      const stooks = Math.min(beds, Math.ceil((b.sheaves || 0) / 6));
      if (stooks > 0) keep(`b${b.id}:k`, () => Array.from({ length: beds }, (_, i) => prop('stook', G.makeStook, b.x + (i % b.w) + 0.55, b.z + Math.floor(i / b.w) + 0.45, 1)), (s) => { for (let i = 0; i < beds; i++) show(s[i], i < stooks ? Math.min(2, Math.ceil(b.sheaves - 6 * i) - 1) : -1); });
      continue;
    }
    const kind = b.kind, def = G.BUILDING[kind], opt = kind === 'hut' ? { variant: b.var, roof: ROOF[col] } : kind === 'tent' ? { color: CANVAS[b.var] } : {};
    keep(`b${b.id}`, () => { const sh = sheet(`B${kind}${kind === 'hut' ? `${b.var}:${col}` : kind === 'tent' ? b.var : ''}`, () => G.makeBuilding(kind, opt), 1); const s = place(sh, cx, cz, { caster: shadow(sh), casterPose: shadowPose(sh), glow: def.glow ?? 1.5 }); s.frame(sh.model.frameOf(b.step, frac(b))); return [s]; }, (s, e) => { e.b = b; });
    if (!done) {
      // what has been carried to the site and not yet built in
      const used = b.step > 0 ? needBy(kind, b.step - 1) : {}, to = pileAt(b), left = (res) => Math.max(0, (b.got[res] || 0) - (used[res] || 0));
      if (left('wood') + left('stone') + left('thatch') > 0) keep(`b${b.id}:p`, () => [prop('pilewood', () => G.makePile('wood'), to[0], to[1], 1), prop('pilestone', () => G.makePile('stone'), to[0] + 0.6, to[1] + 0.4, 1), prop('pilethatch', () => G.makePile('thatch'), to[0] - 0.05, to[1] + 0.8, 1)], (s) => { show(s[0], level(left('wood'), [1, 3, 6, 10, 16])); show(s[1], level(left('stone'), [1, 3, 6, 10, 14])); show(s[2], level(left('thatch'), [1, 4, 8, 12, 16])); });
    } else if (kind === 'hearth' && v) {
      keep(`b${b.id}:x`, () => [place(sheet('flame0', G.makeHearthFlame, 1), cx, cz, { glow: 1.8 }), prop('pot', G.makePot, cx, cz, 1), prop(`banner${col}`, () => P.makeBanner(VCOL[col]), cx - 1.3, cz - 0.9)], (s, e) => { e.hearth = v; s[0].off = !(v.fuel > 0); s[1].frame(v.stock.stew >= 1 ? 1 : 0); });
    }
  }
  // the village's stores, stacked where everybody can see how much is left
  for (const v of S.villages) {
    if (!v.pop || !inView(v.sx, v.sz, 5)) continue; const st = v.stock, at = (res, dx = 0, dz = 0) => yardSpot(v, PILE[res], dx, dz);
    keep(`v${v.id}`, () => [prop('pilewood', () => G.makePile('wood'), ...at('wood'), 1), prop('pilestone', () => G.makePile('stone'), ...at('stone'), 1), prop('pilethatch', () => G.makePile('thatch'), ...at('thatch'), 1), prop('pilefood', () => G.makePile('food'), ...at('food'), 1), prop('pilesheaf', () => G.makePile('sheaf'), ...at('sheaf'), 1), prop('jar', G.makeJar, ...at('water'), 1), prop('pileore', () => G.makePile('ore'), ...at('stone', 0.55, 0.5), 1)],
      (s) => { show(s[0], level(st.wood, [1, 5, 15, 40, 100])); show(s[1], level(st.stone, [1, 3, 8, 20, 50])); show(s[2], level(st.thatch, [1, 4, 12, 40, 100])); show(s[3], level(st.grain + st.bread + st.meat + st.fish + st.berries + st.seed, [1, 100, 500, 2000, 8000])); show(s[4], level(st.sheaf, [1, 3, 10, 30, 80])); s[5].frame(st.water < 1 ? 0 : st.water < 8 ? 1 : 2); show(s[6], level(st.ore, [1, 2, 4, 8, 16])); });
  }
  for (const it of S.items) {
    if (!inView(it.x, it.z, 4)) continue;
    if (it.type === 'trunk') { const kind = it.kind ? 'oak' : 'pine', sn = it.bare ? 3 : season; keep(`i${it.id}`, () => [prop(`trunk${kind}${it.size}${it.kind ? sn : ''}`, () => G.makeTrunk(kind, it.size, sn), it.x, it.z, 4).face(it.dir > 0 ? Math.PI / 2 : -Math.PI / 2)], (s) => { s[0].off = hidden.has(`${it.x.toFixed(2)},${it.z.toFixed(2)}`); s[0].frame(it.stage < 2 ? it.stage : it.n > it.n0 * 0.67 ? 2 : it.n > it.n0 * 0.34 ? 3 : 4); }); }
    else if (it.type === 'carcass') keep(`i${it.id}`, () => [prop('carcass', G.makeCarcass, it.x, it.z, 4).row(it.id % 4)], (s) => s[0].frame(it.stage ? 1 : 0));
  }
  for (const d of S.bodies) if (!d.held && inView(d.x, d.z, 2)) keep(`d${d.id}`, () => [prop('body', G.makeBody, d.x, d.z, 4).row(d.id % 4)]);
  for (const g of S.graves) if (inView(g.x, g.z, 2)) keep(`g${g.id}`, () => [prop(`grave${g.var}`, () => P.makeGrave(g.var), g.x + 0.5, g.z + 0.5)]);
  for (const f of S.fires) if (inView(f.x, f.z, 3)) keep(`f${f.x},${f.z}`, () => [place(sheet('flame', P.makeFlame, 1), f.x + 0.5, f.z + 0.5, { glow: 2.2 })]);
  lampsShown.length = 0; for (const l of S.lamps) if (inView(l.x, l.z, 3)) { const e = keep(`l${l.id}:${l.kind}`, () => [prop(`lamp${l.kind}`, () => P.makeLamp(l.kind), l.x, l.z, 4, { glow: 2.1 }).row(l.id % 4)]); if (e) lampsShown.push([l, e.sprites[0]]); }
  if (S.cart && inView(S.cart.x, S.cart.z, 3)) keep('cart', () => [prop('cart', P.makeCart, S.cart.x, S.cart.z, 8).face(0.8)]);
  for (const [k, e] of statics) if (e.stamp !== stamp) { for (const s of e.sprites) kill(s); statics.delete(k); e.gone = true; }
  woods = woods.filter((e) => !e.gone);
}
// A tree has just been cut through: the standing tree tips over where it stood, and only then is the trunk on the ground.
function fell(f) {
  for (const [k, e] of statics) {
    if (!k.startsWith(`t${f.fell}:`) || k.endsWith(':s')) continue; statics.delete(k); e.gone = true;
    if (state.rate > 20 || state.skip) { for (const s of e.sprites) kill(s); return; }
    const key = `${(f.x + f.dir * 1.25).toFixed(2)},${(f.z + 0.05).toFixed(2)}`;
    hidden.set(key, 1); falling.push({ s: e.sprites[0].sway(0), t: 0, thin: e.fade || 0, to: Math.atan2(-stage.right.x * f.dir, stage.up.x * f.dir), key }); return;
  }
}

// People: a look grown from their genes, their work, their house and the weather.
const SKIN = ['#f0d2b4', '#e6c19c', '#d6a77e', '#c08c62', '#a06e4a', '#7a5238', '#5f3f2e'], HAIR = ['#231d22', '#3b2a20', '#5a3a24', '#7a4a2a', '#a8672e', '#c99a4a', '#dcc070'];
const CLOTH = ['#c9453d', '#e2a232', '#4b80c2', '#8b60b2', '#4f7d44', '#b8573f', '#2f5f9e', '#c9762e', '#35543b', '#7a2f8a', '#3f8b8a', '#a8804a'];
const famCol = (name) => { let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) | 0; return CLOTH[Math.abs(h) % CLOTH.length]; };
// Hands are left empty: whatever a person is using or carrying is put into them by the action itself.
// Coats are worn when the day is cold and left at home when it is not.
let coldDay = false;
function lookOf(p) {
  const g = p.g, kid = p.age < ADULT, old = p.age > ELDER, v = village(p.village), role = p.role;
  const hair = old ? '#d9d6cc' : g.red > 0.88 ? '#c2502e' : HAIR[Math.min(6, Math.floor(g.hair * 7))], grow = kid ? Math.min(1, (p.age - WALKS) / (ADULT - WALKS)) : 1;
  const styles = p.sex === 'f' ? ['long', 'braids', 'bun', 'bob', 'ponytail', 'long', 'braids'] : ['crop', 'crop', 'bob', 'ponytail', 'mohawk', 'crop', 'none'];
  const s = { hair: [styles[Math.min(6, Math.floor(g.style * 7))], hair], eyes: [g.eye > 0.6 ? 'wide' : 'dots', '#20222b'], top: ['tunic', famCol(p.family)], bottom: [p.sex === 'f' && g.style > 0.35 ? 'skirt' : kid ? 'shorts' : 'trousers', '#4a4f5c'], shoes: [kid && p.age < 9 ? 'none' : 'boots', '#4a3628'], belt: ['sash', v ? VCOL[v.color] : '#5b4134'],
    beard: 'none', hat: 'none', cloak: 'none', scarf: 'none', back: 'none', right: 'none', left: 'none', gloves: 'none' };
  if (p.sex === 'm' && p.age > 24 && g.style > 0.45) s.beard = [old ? 'long' : g.style > 0.8 ? 'moustache' : 'short', hair];
  if (role === 'Farmer') { s.hat = ['straw', '#d9c07a']; s.top[0] = 'shirt'; } else if (role === 'Woodcutter' || role === 'Builder' || role === 'Mason' || role === 'Crafter') s.top[0] = 'vest';
  else if (role === 'Lorekeeper' || role === 'Healer') { s.top[0] = 'robe'; s.bottom = 'none'; } else if (role === 'Watchman') s.hat = ['helmet', '#b9c2ce'];
  else if (role === 'Hunter') { s.hat = ['feathered', '#3f6b4a']; s.back = ['quiver', '#7a5a3c']; } else if (role === 'Fisher') s.hat = ['bandana', '#2f5f9e']; else if (role === 'Carrier') s.back = ['pack', '#7a5a3c'];
  if (v && v.head === p.id) s.scarf = ['scarf', '#e0b84a'];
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
const CARRIED = { wood: 'carry_log', stone: 'carry_stone', ore: 'carry_stone', thatch: 'carry_bundle', sheaf: 'carry_bundle', water: 'carry_bucket', pot: 'carry_bucket', body: 'carry_body' };
const folk = new Map(), queue = [], wanted = [], CAP = wide ? 64 : 28, ACT_MAX = wide ? 96 : 36; let actTotal = 0;
// How high somebody leaves the ground when they jump for joy, as a share of a grown body's leap: all of it from about
// fifteen, less and less below that, and for a toddler a hop of a few fingers (rig.hop, src/character.js).
const hopOf = (H) => Math.max(0.2, clamp((H - 0.5) / 0.36) ** 1.5);
function bakePerson(p) {
  const old = folk.get(p.id), model = createCharacter(lookOf(p)); model.rig.hop = hopOf(model.rig.d.H);
  const kit = equip(model), pose = basePose(kit), base = bakeSprite(stage, model.object, { cell: 64, directions: 8, frames: BASE_COLS, pose });
  const at = sim.pos(p), sprite = place(base, at[0], at[1], { caster: model.object, casterPose: pose });
  if (old) dropPerson(p.id);
  folk.set(p.id, { sprite, model, kit, base, pose, acts: new Map(), lk: p.lk, cold: coldDay, t: Math.random() * 3, stride: Math.random(), x: at[0], z: at[1], used: performance.now(), tall: model.rig.d.H });
}
function bakeAct(e, name) {
  const pose = actPose(e.kit, name), sh = bakeSprite(stage, e.model.object, { cell: 64, directions: name.startsWith('duck') ? 2 : 8, frames: ACTS[name][0], pose, spin: e.base.spin });      // doors all face the same way: a stoop is only seen from in front or behind
  e.acts.set(name, { sheet: sh, pose, used: performance.now() }); actTotal++;
  // only so many are kept: the one that has gone longest unused, and is not on screen, makes room
  while (actTotal > (K.acts || ACT_MAX)) { let old = null; for (const o of folk.values()) for (const [k, a] of o.acts) if (o.sprite.sheet !== a.sheet && a.sheet !== sh && (!old || a.used < old[2].used)) old = [o, k, a]; if (!old) break; old[2].sheet.dispose(); old[0].acts.delete(old[1]); actTotal--; }
}
function dropPerson(id) { const e = folk.get(id); if (!e) return; kill(e.sprite); e.base.dispose(); for (const a of e.acts.values()) a.sheet.dispose(); actTotal -= e.acts.size; e.model.dispose(); folk.delete(id); }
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
let baking = null; const ahead = new Set();                                       // ahead: queued before they come into view (see the start)
let starting = true, startEnd = -Infinity, shownAt = -Infinity, blind = false;   // (see tick, where it ends, and when); when the picture was last drawn; whether this frame draws none (see the catch-up)
function bakeBit(fast) {
  const own = performance.now() - frameT0 + postMs, missing = queue.reduce((n, id) => n + (!folk.has(id) && !ahead.has(id)), +!!(baking?.e && !baking.name && !folk.has(baking.id))), waiting = sheetJobs.length > 0 || (baking && !baking.e) || missing > 0, t0 = performance.now();
  const back = t0 - backAt < 3000, cap = back ? 70 : 85, spare = Math.max(look.state.goal - own, missing ? cap - own : Math.min((waiting ? 2 : 1) * own, cap - own), idleMs > 2 * look.state.goal && !back ? Math.min(own + idleMs, missing > 2 ? 400 : waiting ? 200 : 150) - own : 0, (starting || t0 - startEnd < 3000) && !back ? 500 : 0);
  do {
    if (baking && baking.e && (baking.sim !== sim || (baking.name && folk.get(baking.id) !== baking.e))) dropJob();       // (another world, or they have gone)
    if (!baking && !nextJob(fast)) break;
    stepped = true;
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
    const id = queue.splice(i, 1)[0], p = S.people.find((q) => q.id === id), old = folk.get(id);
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
  if (!S.people.some((q) => q.id === b.id)) { kill(b.e.sprite); b.e.base.dispose(); b.e.model.dispose(); return; }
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
function finishJobs() {
  if (baking) { if (baking.e && (baking.sim !== sim || (baking.name && folk.get(baking.id) !== baking.e))) dropJob(); else { baking.job.step(); doneJob(); } }
  while (sheetJobs.length) { const job = sheetJobs.shift(); job.step(); job.sheet.pending = false; }
}
// A mother with a child too small to walk has it with her.
const nursing = (p, e, now) => { if (p.sex !== 'f' || !p.kids.length) return false; if (!(now - e.babyAt < 2000)) { e.babyAt = now; e.baby = p.kids.some((id) => { const k = S.people.find((q) => q.id === id); return k && k.age < WALKS; }); } return e.baby; };
// Which animation shows what this person is doing at this instant.
function animOf(p, e, now) {
  if (p.asleep) return 'sleep';
  const a = p.act, load = p.carry ? CARRIED[p.carry[0]] || 'carry_sack' : null;
  if (p.leg || p.io) return load || (a === 'run' ? 'run' : a === 'sneak' ? 'hunt' : nursing(p, e, now) ? 'carry_baby' : 'walk');
  if (ACTS[a]) return a;
  if (a === 'talk' || a === 'cheer') return a;
  if (load) return load;                                              // standing with it in their arms
  return a === 'work' ? 'hammer' : nursing(p, e, now) ? 'rock' : 'idle';
}
const beasts = new Map();
const BEAST = { sheep: () => P.makeSheep(), deer: () => P.makeDeer(), wolf: () => P.makeWolf() };
// The young are small: a lamb, a fawn or a cub is half its mother's size at first, three quarters by three months, grown by nine.
const SCALE = [0.5, 0.74, 1], sizeOf = (a) => { const y = (S.t - a.born) / YEAR; return y < 0.25 ? 0 : y < 0.75 ? 1 : 2; };
const beastSheet = (a, k) => sheet(k === 2 ? a.type : `${a.type}:${k}`, () => { const m = BEAST[a.type](); m.object.scale.setScalar(SCALE[k]); return m; }, 8);

// --- emotes -----------------------------------------------------------------------
const GLYPHS = {
  talk: ['.......', '.......', '.......', '#.#.#..', '.......', '.......', '.......'], heart: ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...', '.......'],
  note: ['...##..', '...#.#.', '...#...', '...#...', '.###...', '.###...', '.......'], alert: ['..##...', '..##...', '..##...', '..##...', '..##...', '.......', '..##...'],
  cross: ['#...#..', '.#.#...', '..#....', '.#.#...', '#...#..', '.......', '.......'], zz: ['####...', '..#....', '.#..###', '####.#.', '....###', '.......', '.......'],
  wood: ['.......', '.#####.', '#######', '#.###.#', '#######', '.#####.', '.......'], food: ['...#...', '..#.#..', '.##.##.', '#######', '#######', '.#####.', '..#.#..'],
  stone: ['.......', '..###..', '.#####.', '#######', '#######', '.#####.', '.......'], sick: ['..###..', '.#####.', '#.###.#', '#######', '.#.#.#.', '.#####.', '.......'],
  tale: ['######.', '.......', '####...', '.......', '######.', '.......', '###....'],      // a bubble full of words: somebody is telling a tale
};
const INK = { talk: '#20222b', heart: '#d8443c', note: '#2f5f9e', alert: '#c9453d', cross: '#8a2f3a', zz: '#4b5fa0', wood: '#7a5a3c', food: '#c0483c', stone: '#8a8d96', sick: '#5f8a4a', tale: '#a05a1e' };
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
// A bubble over somebody for 1.6 s, starting `after` seconds from now: [icon, until, from]. None above 20x, and none
// again for anyone who had one in the last few seconds. A quarrel is drawn as talk.
function emote(id, icon, after, rate) { const was = emotes.get(id); if (rate <= 20 && !(was && was[1] > time - 5)) emotes.set(id, [icon === 'cross' ? 'talk' : icon, time + after + 1.6, time + after]); }
function bubble(icon, x, y, z) {
  const m = bubbles[bubbleCount++]; if (!m) return; const i = ICONS.indexOf(icon), uv = m.geometry.attributes.uv, u0 = i / ICONS.length, u1 = (i + 1) / ICONS.length;
  uv.setXY(0, u0, 1); uv.setXY(1, u1, 1); uv.setXY(2, u0, 0); uv.setXY(3, u1, 0); uv.needsUpdate = true; snapped.set(x, y, z);
  for (const axis of [stage.right, stage.up]) { const a = snapped.dot(axis); snapped.addScaledVector(axis, Math.round(a / stage.texel) * stage.texel - a); }
  m.position.copy(snapped); m.quaternion.copy(stage.camera.quaternion); m.visible = true;
}
// The ring under whoever is chosen. It lies on the ground where their figure is drawn, as wide as they are, and it is
// drawn in two halves: the far half before anybody stands on it (after the ground: see bind()), so their figure hides
// it as it would a ring painted on the ground; the near half last of all, tested against what is drawn in front of it,
// so a house or a wall between it and the eye hides it as it hides them. That half is drawn a little nearer the eye than
// it lies (0.6 m along the line of sight: the view is square-on, so it is drawn on the same pixels), so the grass at
// their feet and their own figure do not hide it; anything further in front, a house they stand behind, does.
const circle = (from, n) => new THREE.BufferGeometry().setFromPoints(Array.from({ length: n }, (_, i) => { const a = (from + i / 20) * TAU; return new THREE.Vector3(Math.cos(a) * 0.5, 0.03, Math.sin(a) * 0.5); }));
const ring = new THREE.Group(); ring.name = 'selection'; ring.rotation.y = Math.atan2(ground2.x, ground2.z);       // local +z towards the camera
const nearer = new THREE.Vector3(0, stage.back.y, Math.hypot(stage.back.x, stage.back.z)).multiplyScalar(0.6);      // (towards the eye, in the ring's own frame)
for (const [from, order, front] of [[0.5, -1, false], [0, 998, true]]) {
  const half = new THREE.Line(circle(from, 11), new THREE.LineBasicMaterial({ color: new THREE.Color(1.6, 1.3, 0.5), depthTest: front, depthWrite: false, transparent: front }));
  if (front) half.position.copy(nearer);
  half.renderOrder = order; half.frustumCulled = false; ring.add(half);
}
stage.scene.add(ring);
const aim = new THREE.LineLoop(circle(0, 20), new THREE.LineBasicMaterial({ color: new THREE.Color(0.6, 1.4, 1.8), depthTest: false, transparent: true })); aim.renderOrder = 998; aim.frustumCulled = false; aim.scale.setScalar(3); aim.visible = false; stage.scene.add(aim);
// Rain and snow: a cloud of points that follows the camera.
const DROPS = 420, drops = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * 3), 3)), new THREE.PointsMaterial({ size: 1, sizeAttenuation: false, color: new THREE.Color(0.75, 0.85, 1), transparent: true, depthTest: false }));
drops.frustumCulled = false; drops.renderOrder = 996; stage.scene.add(drops);

// --- binding a world: on start, on load, on rewind ------------------------------------
let lastEvent = 0, flashLight = 0;
function bind(next) {
  for (const [, e] of statics) for (const s of e.sprites) kill(s); statics.clear(); woods = [];
  for (const f of falling) kill(f.s); falling.length = 0; hidden.clear();
  for (const id of [...folk.keys()]) dropPerson(id); for (const [, s] of beasts) kill(s); beasts.clear(); queue.length = 0; wanted.length = 0; emotes.clear();
  sim = next; S = sim.S; L = S.land; N = S.N; HALF = N / 2; window.saga.sim = sim;
  if (!ground) { maps = makeMaps(); ground = createGround(stage, { size: N, mask: maps.mask, tint: maps.tint, blades: BLADES[0], flowers: FLOWERS, soil: '#3a2f2a' }); ground.object.renderOrder = -2; stage.scene.add(ground.object); }      // first: the far half of the ring is laid on it before anything stands there
  sim.dirty.clear(); sim.flash.length = 0; paintAll(); lastEvent = S.events.length ? S.events[S.events.length - 1].id : 0;
  const cal = sim.calendar(); state.lastDay = cal.day; state.lastYear = cal.year; state.skip = null; resync = true; snow = S.weather.base < 0 ? 0.62 : 0; coldDay = S.weather.base < 4;
  if (state.sel && !sim.person(state.sel)) state.sel = 0;
  owed = 0; unkept = true;
}
window.saga = { stage, state };

// --- time ---------------------------------------------------------------------------
// One second of the world is one second of yours, times the speed chosen. To cross a night or a season without
// watching it, time can be let pass: the world runs as fast as the machine will go until the moment asked for.
function setRate(rate) { tally(); state.rate = rate; if (rate !== 1) state.held = null; if (rate) state.was = rate; unkept = true; try { localStorage.setItem('emberwick-rate', String(rate || state.was)); } catch { /* private window */ } panel?.update(true); }
// A skip somebody is watching plays as a time-lapse: long enough to see the light swing round and the day's work
// get done, never a wait. (An hour or two takes two seconds, a day four, a week six; a season or a year goes as fast
// as the machine will.) When it ends, or is stopped, the page says what went by and what time it has become.
const paceOf = (ms) => (ms <= 2 * MS ? 2 : ms <= 30 * MS ? 4 : ms <= 8 * 24 * MS ? 6 : 0);
const hhmm = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
const went = (ms) => { const m = Math.round(ms / 60000), t = m === 60 ? 'an hour' : m === 1440 ? 'a day' : m === 10080 ? 'a week' : lapse(ms); return t.charAt(0).toUpperCase() + t.slice(1); };
function pass(hours, o = {}) {
  const was = state.skip; if (hours > 0 && !o.sync) state.held = null;
  state.skip = hours > 0 ? { from: S.ms, until: S.ms + Math.round(hours * MS), began: last, secs: paceOf(hours * MS), ...o } : null;
  if (was) ended(was, true); panel?.update(true);
}
function ended(k, stopped = false) {
  if (k.away) return welcome(k);
  const span = S.ms - k.from, now = `It is ${hhmm(S.t % 24)} on ${sim.calendar().label}.`;
  if (k.sync && !stopped) return inStep(k.sync);
  if (span >= 60000) say(`${went(span)} went by. ${now}`); else if (stopped) say(now);
}
// Run on toward the moment being let pass to, for at most `budget` milliseconds of this machine's time; when somebody
// is watching, no further than the time-lapse has got to.
// The goal follows your clock, not the last frame's, so that time between frames is not lost. In the last ten days of a
// skip every midnight is stopped at and marked (the markers keep ten days), however many a frame would have stepped over.
function leap(budget, watched = false) {
  const k = state.skip, t0 = performance.now(); let goal = k.until;
  if (watched && k.secs) goal = Math.min(goal, k.from + Math.round((k.until - k.from) * clamp((t0 - k.began) / (k.secs * 1000))));
  while (S.ms < goal && performance.now() - t0 < budget) {
    const mid = (Math.floor(S.ms / DAYMS) + 1) * DAYMS, mark = mid <= goal && mid < k.until && k.until - mid <= 10 * DAYMS;
    sim.stepMs(Math.min((mark ? mid : goal) - S.ms, 60000));
    if (mark && S.ms === mid) { const cal = sim.calendar(); if (cal.day !== state.lastDay && cal.year === state.lastYear) { state.lastDay = cal.day; snapAt = last; snapshot(cal.label); } }   // (a new year's is the frame's)
  }
  if (watched) k.behind = S.ms < goal;                                      // the world cannot keep up with the time-lapse (see loop)
  if (S.ms >= k.until) { state.skip = null; resync = true; ended(k); panel?.update(true); }
}
// Your own clock. The valley's year begins at the spring equinox, so its first day is the 20th of March; its days
// are as long as yours. To bring the two together the valley lets time pass until its hour (and, if asked, its day
// of the year) is yours, and then goes on at one second to the second. It cannot be set like a watch: everything in
// it has to live through the time between.
const DAYMS = 24 * MS, YEARMS = YEAR * MS;
function yours(d = new Date()) {
  const y = d.getFullYear(), eq = new Date(y, 2, 20), from = d >= eq ? eq : new Date(y - 1, 2, 20);
  const doy = Math.min(364, Math.round((new Date(y, d.getMonth(), d.getDate()) - from) / 86400000));
  return { doy, ms: d.getHours() * MS + d.getMinutes() * 60000 + d.getSeconds() * 1000 + d.getMilliseconds() };
}
// How far the valley is behind your clock: by the hour alone, or by the day of the year as well.
function behind(date = false, d = new Date()) { const r = yours(d), span = date ? YEARMS : DAYMS; return (((date ? r.doy * DAYMS + r.ms : r.ms) - S.ms % span) % span + span) % span; }
const stepWith = () => { if (state.held && !state.skip && state.rate === 1) return state.held; const off = (date) => { const b = behind(date); return Math.min(b, (date ? YEARMS : DAYMS) - b); }; return state.rate !== 1 || state.skip || off(false) > 90000 ? null : off(true) <= 90000 ? 'date' : 'time'; };
function syncClock(date = false) {
  const gap = behind(date); if (state.skip) pass(0);
  if (gap < 1000) return inStep(date ? 'date' : 'time');
  snapshot(`Before keeping your time: ${sim.calendar().label}, ${hhmm(S.t % 24)}`);
  pass(gap / MS, { sync: date ? 'date' : 'time' });
}
// The skip took a little of your time too: make that up, and go on at your pace.
function inStep(kind) {
  const gap = behind(kind === 'date'); if (gap < 2 * MS) stepBy(gap);
  setRate(1); state.held = kind; unkept = true; say(`The valley keeps your ${kind === 'date' ? 'time and date' : 'time'} now: it is ${hhmm(S.t % 24)} on ${sim.calendar().label}.`);
}

// --- kept, and going on unwatched ------------------------------------------------------
// Nobody has to press Save: the world puts itself away in this browser at once when something is done to it, whenever
// the page is hidden or left, and now and then as it runs (every half minute once ten minutes of its own time have
// gone by, every five minutes otherwise: the world unfolds the same way however it is played, so whatever was not put
// away is simply lived through again). With it goes the moment it was put away. So the page always knows how much of
// your time has gone by uncounted (hidden behind another tab, asleep in a pocket, or closed for a week), and the
// world is owed that much of its own, at the speed it was left running at: at most a year of it, and none at all if it
// was paused or told to wait.
const keeper = manual ? null : createKeeper(), MOST = YEAR * MS;
let owed = 0, seenAt = Date.now(), keptAt = 0, keptMs = -1, unkept = false, started = false, hidLived = 0;     // hidLived: what the world lived through while the page was hidden, not yet told
// Count the time of yours that has gone by since it was last counted. A frame counts its own sixtieth of a second as it
// draws, so while frames are being drawn only a gap longer than `least` is owed.
function tally(least = 1000) {
  const now = Date.now(), gone = now - seenAt; seenAt = now;
  if (!(gone > least && keeper && state.away && state.rate > 0) || (state.skip && !state.skip.away)) return false;
  owed = Math.min(owed + gone * state.rate, MOST); return true;
}
// Live through `ms` of the world's time a minute at a time, as repay and leap do (the world comes out the same whatever
// the strides: a stride only bounds how much is done in one go).
function stepBy(ms) { while (ms > 0) { const n = Math.min(ms, 60000); sim.stepMs(n); ms -= n; } }
// Live through what is owed, a minute at a time, until `budget` ms have gone by; returns the time it took. The turn of an
// hour brings that hour's work (at 05:00 the whole day's), so in a frame it goes first, in a stride that ends just past
// it, or waits for the next frame, rather than land on a frame already spent (unless `any`: nobody is looking).
// (No further stride is begun that would by the look of the last few run past the budget: one that turns an hour takes
// longer than the rest.)
let strideMs = 0, turnMs = 0;
function repay(budget, any = false) {
  const t0 = performance.now();
  for (let first = true; owed > 0; first = false) {
    let n = Math.min(owed, 60000);
    const turns = Math.floor((S.ms + n) / MS) !== Math.floor(S.ms / MS);
    if (!any && turns) { if (!first) break; n = Math.min(n, MS - (S.ms % MS) + 1); }
    const s0 = performance.now();
    if (!first && s0 - t0 + (turns ? turnMs : strideMs) > budget) break;
    sim.stepMs(n); owed -= n;
    const t1 = performance.now(), took = t1 - s0;
    if (turns) turnMs = turnMs ? 0.6 * turnMs + 0.4 * took : took; else strideMs = strideMs ? 0.6 * strideMs + 0.4 * took : took;
    if (t1 - t0 >= budget) break;
  }
  return performance.now() - t0;
}
const lapse = (ms) => { const m = Math.round(ms / 60000), h = Math.round(m / 60), d = Math.round(h / 24); return m < 90 ? `${Math.max(1, m)} minute${m === 1 ? '' : 's'}` : h < 48 ? `${h} hours` : d < 350 ? `${d} days` : d < 380 ? 'a year' : `${(d / 365).toFixed(1)} years`; };
// Back after time away: how long the world went on by itself, and who came and went meanwhile.
function welcome(k) {
  const news = S.events.filter((e) => e.id > k.event), count = (type) => news.filter((e) => e.type === type).length, born = count('birth'), died = count('death');
  say(`While you were away, ${lapse(S.ms - k.from + (k.before || 0))} went by${born || died ? `: ${[born && `${born} born`, died && `${died} died`].filter(Boolean).join(', ')}` : ''}.`);
}
function keep() {
  if (!keeper || !started) return Promise.resolve(false);
  const debt = owed + (state.skip?.away ? state.skip.until - S.ms : 0);              // what it is still owed goes with it: put away as if that much earlier
  unkept = false; keptAt = Date.now(); keptMs = S.ms;
  return keeper.write({ v: 1, at: seenAt - (state.rate > 0 ? debt / state.rate : 0), rate: state.rate, was: state.was, away: state.away, held: state.held, view: { x: stage.focus.x, z: stage.focus.z, zoom: Math.round(own ?? zoom), sel: state.sel, follow: state.follow } }, S, () => sim.save());
}
function setAway(on) { tally(); state.away = !!on; if (!on) owed = 0; unkept = true; try { localStorage.setItem('emberwick-away', on ? '1' : '0'); } catch { /* private window */ } panel?.update(true); }
if (keeper) {
  setInterval(() => {
    if (!started) return;
    if (document.hidden) { tally(0); if (state.skip) leap(250); else { const m0 = S.ms; repay(250, true); hidLived += S.ms - m0; } }      // nobody is looking: the world goes on all the same
    const since = Date.now() - keptAt;
    if ((unkept || (since >= 30000 && S.ms - keptMs >= MS / 6) || (since >= 300000 && S.ms !== keptMs)) && !state.pan && !state.pinch) keep();
  }, 1000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); });
  addEventListener('pagehide', keep);
}
// Markers to return to: where the watcher came in, the moment before each thing they did, each midnight, each new year.
// The ten newest are kept, and six new years.
function snapshot(label, yearly = false) {
  noisy = true;
  state.snaps.push({ label, data: sim.save(), pop: S.people.length, yearly });
  let days = 0, years = 0; for (let i = state.snaps.length - 1; i >= 0; i--) { const s = state.snaps[i]; if (s.yearly ? ++years > 6 : ++days > 10) state.snaps.splice(i, 1); }
}
// The kit's sky rises at 6 and sets at 18. Real days stretch and shrink with the season: lay one over the other.
const skyHour = (c) => (c.h >= c.up && c.h <= c.down ? 6 + 12 * (c.h - c.up) / (c.down - c.up) : (18 + 12 * (c.h > c.down ? c.h - c.down : c.h + 24 - c.down) / (24 - c.down + c.up)) % 24);

// --- frame --------------------------------------------------------------------------
let last = performance.now(), time = 0, frames = 0, snow = 0, rainAmt = 0, snapAt = 0;
const target = new THREE.Vector3(), tmp = new THREE.Color(), at = [0, 0, -1], doors = new Set();
const FALL = 2.1;                                                                        // seconds a cut tree takes to come down
function frame(now) {
  frameT0 = performance.now(); const own = Math.max(0, lastWork - repayMs - bakeMs); repayMs = 0; stepped = false; blind = false;      // (own: what the last frame took for itself)
  // (Sheets are drawn whole, as build 19 draws them, on Full; and at any step when frames are drawn by hand (manual=1),
  // where no frame has a time to keep to, so that a scene drawn by hand comes out the same at every step but in quality.)
  const whole = K.bakeShare === Infinity || manual;
  // What is drawn moves by at most a tenth of a second a frame, so that nothing leaps after a stutter. The world itself
  // keeps true time however slowly frames come: it is given all the time that has really gone by, up to a second, and
  // anything longer than that is counted below as time it is owed.
  const real = Math.max(0, Math.min(1000, now - last)), dt = Math.min(0.1, real / 1000); last = now; time += dt; frames++;
  // after a pinch the zoom eases onto the nearest whole number of pixels, about the place the fingers left
  if (settling) { const d = settling.to - zoom; zoomTo(Math.abs(d) < 0.03 ? settling.to : zoom + d * Math.min(1, dt * 16), settling.x, settling.y); if (zoom === settling.to) settling = null; }
  // What the world is owed for time that went by with no frame drawn: a little is simply lived through here; more is
  // let pass the way a day or a season is, where it can be watched going by and stopped.
  let lived = real;
  if (keeper) {
    if (tally()) { lived = 0; if (kept || !starting) backAt = performance.now(); }      // (the slow first frames of a new world are not a coming back)
    if (owed > 0 && !state.skip) {
      // up to three hours: a few seconds at once, more a little each frame (the whole of the frame aimed at, or less if what
      // the frame takes for itself would leave less than 70 ms; an hour's turning goes first in a frame: see repay), so that
      // a slow machine coming back is not stopped dead for as long as the world takes to live through them, nor kept
      // waiting for it long, nor shown frames far apart meanwhile (a frame that turns an hour, the world's heaviest step,
      // draws no picture: the last one stays up a frame longer)
      if (owed <= 3 * MS) {
        if (owed < 10000) { paid += owed; sim.stepMs(owed); owed = 0; } else { const o = owed; blind = Math.floor((S.ms + Math.min(owed, 60000)) / MS) !== Math.floor(S.ms / MS); repayMs = repay(Math.max(4, Math.min(look.state.goal, 70 - own))); backAt = performance.now(); paid += o - owed; noisy = true; }
      } else {
        const n = owed; owed = 0; snapshot(`When you left: ${sim.calendar().label}, ${hhmm(S.t % 24)}`); state.skip = { from: S.ms, until: S.ms + n, away: true, before: paid, event: S.events.length ? S.events[S.events.length - 1].id : 0 }; paid = 0; panel?.update(true); }
    }
    if (owed <= 0 && paid && !state.skip) { if (paid >= MS / 2) say(`While you were away, ${lapse(paid)} went by.`); paid = 0; }
  }
  // A valley that keeps your time follows your clock itself, not a count of frames, so it cannot fall behind it
  // however slowly the frames come. If it finds itself far from your clock (it was told to wait), it lets go.
  if (state.held && !state.skip && state.rate === 1) { const span = state.held === 'date' ? YEARMS : DAYMS, gap = behind(state.held === 'date'); if (gap <= 600000) lived = gap; else if (span - gap <= 600000) lived = 0; else { state.held = null; panel?.update(true); } }
  if (state.skip) leap(Math.min(250, Math.max(22, 0.6 * lastWork)), true);
  else if (state.rate > 0) stepBy(Math.round(lived * state.rate));
  // How fast things move on screen: true to life at 1x, a little brisker as time speeds up, never a blur.
  const rate = state.skip ? 1e6 : state.rate, tempo = rate <= 0 ? 0 : rate <= 1 ? 1 : Math.min(2.5, 1 + Math.log2(rate) * 0.3), adv = dt * tempo, fast = rate > 100;
  const cal = sim.calendar(), sun = sim.sun(), W = S.weather; coldDay = W.base < 4;
  blow(W, dt);
  // light, season and weather
  const c = cycle.set(skyHour(sun)); stage.sunShadows = K.moonShadows || c.sunHeight > 0; ground.uniforms.uMaxH.value = K.grassRows; ground.uniforms.uCols.value = K.grassCols;
  const dark = 1 - c.daylight, wet = W.kind === 'rain' || W.kind === 'storm' ? 1 : 0, snowing = W.kind === 'snow' ? 1 : 0;
  rainAmt += (Math.max(wet, snowing) - rainAmt) * Math.min(1, dt * 1.5); snow += ((snowing ? 1 : W.base < 0 ? 0.62 : W.base < 2.5 ? 0.3 : 0) - snow) * Math.min(1, dt * (rate > 30 ? 2 : 0.25));
  stage.uniforms.uSunColor.value.multiplyScalar(1 - 0.55 * rainAmt); stage.post.uMist.value += 0.3 * rainAmt; ground.uniforms.uSnow.value = snow;
  if (flashLight > 0) { stage.post.uExposure.value += flashLight * 2.2; flashLight = Math.max(0, flashLight - dt * 3); }
  const sp = (S.t % YEAR) / SEASON, s0 = Math.floor(sp) % 4, s1 = (s0 + 1) % 4, mixT = Math.max(0, (sp - Math.floor(sp)) * 3 - 2);
  ground.uniforms.uBlade.value.forEach((col, i) => col.set(BLADES[s0][i]).lerp(tmp.set(BLADES[s1][i]), mixT));
  ground.uniforms.uFlowerCount.value = cal.season >= 2 ? 1 : 6;
  // camera
  const who = state.sel ? S.people.find((p) => p.id === state.sel) : null;
  if (who && state.follow && !state.pan) { sim.pos(who, at); target.set(wx(at[0]), 0.8, wx(at[1])); stage.focus.lerp(target, 1 - Math.exp(-dt * (fast ? 12 : 3))); }
  stage.focus.x = Math.max(-HALF + 6, Math.min(HALF - 6, stage.focus.x)); stage.focus.z = Math.max(-HALF + 6, Math.min(HALF - 6, stage.focus.z)); stage.focus.y = 0.8;
  const hw = stage.width * stage.texel / 2, hh = stage.height * stage.texel / 2 / stage.back.y;
  const inRect = (x, z, margin) => { const dx = x - stage.focus.x, dz = z - stage.focus.z, a = dx * stage.right.x + dz * stage.right.z, b = dx * ground2.x + dz * ground2.z; return Math.abs(a) < hw + margin && Math.abs(b) < hh + margin + 3; };

  // what has just happened: a word exchanged (by both of them: a flash that names the one spoken to as q shows them
  // answering a moment later), a step of building finished, a tree cut through, lightning
  for (const f of sim.flash) { if (f.p) { emote(f.p, f.icon, 0, rate); if (f.q) emote(f.q, f.icon, 0.7, rate); } else if (f.fell) fell(f); else if (f.b) resync = true; } sim.flash.length = 0;
  for (let i = S.events.length - 1; i >= 0 && S.events[i].id > lastEvent; i--) { const e = S.events[i]; if (e.type === 'storm' || (e.type === 'omen' && e.text.startsWith('Lightning'))) flashLight = 1; }
  if (S.events.length) lastEvent = S.events[S.events.length - 1].id;
  for (let i = falling.length - 1; i >= 0; i--) {
    const f = falling[i]; f.t += adv; const k = Math.min(1, f.t / FALL);
    f.s.fade(f.thin * Math.max(0, 1 - f.t / 0.3));                                           // if it had been thinned to show the cutter, it comes back whole as it goes
    f.s.roll(f.to * (k < 0.92 ? (k / 0.92) ** 2.4 : 1 - 0.035 * Math.sin((k - 0.92) / 0.08 * Math.PI)));        // slow, then all at once, then a bounce
    if (k >= 1 || fast) { kill(f.s); hidden.delete(f.key); falling.splice(i, 1); resync = true; }
  }
  if (whole && (baking || sheetJobs.length)) finishJobs();
  if (resync || frames % (rate > 30 ? 6 : 14) === 1) { resync = false; syncStatics((x, z, m) => inRect(wx(x), wx(z), m + 3), whole ? Infinity : starting ? 150 : 0.5 * look.state.goal); }
  for (const s of sprites) s.object.visible = !s.off && !s.sheet.pending && inRect(s.position.x, s.position.z, 4);

  // people: where each one is at this instant, and the animation of what they are doing
  bubbleCount = 0; doors.clear(); const living = new Set(), shownFolk = [];
  for (const p of S.people) {
    living.add(p.id); if (p.io) doors.add(p.io[0]); let e = folk.get(p.id);
    sim.pos(p, at); let gone = 0, door = -1, turn = p.heading;
    // Whoever is about to go in at a door, or is indoors and will come out of one, needs the stoop drawn ready.
    const stoop = e && (p.in || p.io || p.task?.steps[p.task.i + 1]?.[0] === 'in') ? (nursing(p, e, now) ? 'duck_baby' : 'duck') : null;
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
    const shown = p.age >= WALKS && !p.in && inRect(wx(at[0]), wx(at[1]), 3);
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
      : loop < 0 ? Math.min(n - 1, Math.floor((p.task && p.task.t1 > p.task.t0 ? clamp((S.ms - p.task.t0) / (p.task.t1 - p.task.t0)) : 0) * n))      // done once, over the length of the deed
        : moving || !loop ? Math.floor(e.stride * n) % n : Math.floor(e.t / loop * n) % n;
    e.sprite.use(sh, pose).fade(e.fade = gone); e.sprite.position.set(wx(at[0]), 0, wx(at[1])); e.sprite.face(turn).frame(from + f); e.sprite.uniforms.uOwnLight.value = -1;
    const em = emotes.get(p.id), icon = em && em[1] > time && !(em[2] > time) ? em[0] : p.act === 'tell' && p.task?.k === 'tell' ? 'tale' : p.asleep ? (Math.sin(time * 1.5 + p.id) > 0 ? 'zz' : null) : p.sick ? 'sick' : p.task?.k === 'flee' || p.task?.k === 'fight' ? 'alert' : null;
    if (icon) bubble(icon, wx(at[0]), (name === 'sleep' ? 0.9 : name === 'sit' || name === 'warm' ? 1.5 : 2.3) * (0.4 + 0.6 * e.tall), wx(at[1]));
  }
  for (const id of folk.keys()) if (!living.has(id)) dropPerson(id);
  // a tree standing between you and somebody thins to a lattice, so that nobody works unseen
  const sinP = stage.back.y, cosP = Math.sqrt(1 - sinP * sinP);
  for (const w of woods) {
    if (w.gone) continue;
    const [tx, tz, r, H] = w.tree; let hide = 0;
    for (const e of shownFolk) { const dx = tx - wx(e.x), dz = tz - wx(e.z), b = dx * ground2.x + dz * ground2.z; if (b <= 0.05 || b * sinP > H * cosP) continue; if (Math.abs(dx * stage.right.x + dz * stage.right.z) < r + 0.35 && b * sinP + 1.5 > 0.3 * H * cosP) { hide = 0.75; break; } }
    w.fadeTo = hide; if (w.fade !== hide) { w.fade += (hide - w.fade) * Math.min(1, dt * 7); if (Math.abs(w.fade - hide) < 0.02) w.fade = hide; w.sprites[0].fade(w.fade); }
  }
  // draw whoever is new, then whatever action somebody has begun that has not been drawn for them yet (a second at once
  // while more than six are still waiting); on a lighter picture step, a few tiles of a sheet at a time instead (bakeBit)
  const tb = performance.now();
  if (state.skip) wanted.length = 0;
  if (!whole) { if (!owed && !repayMs) bakeBit(fast); }
  else if (!state.skip) {
    for (let i = 0; i < (queue.length > 6 ? 2 : 1) && queue.length; i++) { const id = queue.shift(), p = S.people.find((q) => q.id === id); if (p && p.age >= WALKS && !p.in) bakePerson(p); }
    for (let i = 0; i < 2 && wanted.length && !fast; i++) { const [id, name] = wanted.shift(), e = folk.get(id); if (e && !e.acts.has(name) && (e.sprite.object.visible || name.startsWith('duck'))) bakeAct(e, name); }
  }
  bakeMs = performance.now() - tb; bakeEnd = performance.now() - frameT0;
  if (folk.size > (K.people || CAP)) { let oldest = null; for (const [id, e] of folk) if (!e.sprite.object.visible && e.whole !== frames && (!oldest || e.used < oldest[1].used)) oldest = [id, e]; if (oldest) dropPerson(oldest[0]); }   // (not whoever was finished just now, not yet shown)

  // buildings: the step they have reached, and a door standing open while somebody goes through it
  for (const [k, e] of statics) {
    if (e.b) { const m = e.sprites[0].sheet.model, b = e.b; e.sprites[0].frame(b.prog >= 1 && m.openFrame >= 0 && doors.has(b.id) ? m.openFrame : m.frameOf(b.step, frac(b))); }
    else if (e.hearth) { e.sprites[0].frame(time * 10); e.sprites[0].uniforms.uGlow.value = 0.6 + 1.4 * Math.min(1, e.hearth.fuel / 3); e.sprites[2].frame(time * 5); }
    else if (k[0] === 'f') e.sprites[0].frame(time * 10 + e.sprites[0].position.x);
  }
  // animals
  const alive = new Set();
  for (const a of S.animals) {
    if (a.gone) continue; alive.add(a.id); sim.pos(a, at); let s = beasts.get(a.id); const k = sizeOf(a);
    if (s && s.size !== k) { kill(s); beasts.delete(a.id); s = null; }                                 // it has grown
    if (!s) { if (!inRect(wx(at[0]), wx(at[1]), 3)) continue; const sh = beastSheet(a, k); s = place(sh, at[0], at[1], { caster: shadow(sh) }); s.size = k; s.ax = at[0]; s.az = at[1]; s.walk = (a.id % 7) / 7; beasts.set(a.id, s); }
    const d = Math.hypot(at[0] - s.ax, at[1] - s.az), moving = !!a.leg, run = a.act === 'run'; s.ax = at[0]; s.az = at[1];
    if (moving && tempo) s.walk += Math.min(d / ((run ? 1.6 : 0.75) * SCALE[k]), dt * (run ? 4 : 2.4) / SCALE[k]);
    const [from, n] = moving ? [0, 4] : a.act === 'graze' ? [4, 2] : [6, 1];
    s.position.set(wx(at[0]), 0, wx(at[1])); s.face(a.heading).frame(from + (moving ? Math.floor(s.walk * n) % n : Math.floor(time * 0.8 * (tempo ? 1 : 0) + a.id) % n));
  }
  for (const [id, s] of beasts) if (!alive.has(id)) { kill(s); beasts.delete(id); }
  for (; bubbleCount < bubbles.length; bubbleCount++) bubbles[bubbleCount].visible = false;

  // lights: hearths, anything burning, braziers
  const lights = [];
  for (const v of S.villages) { if (!v.pop || !(v.fuel > 0)) continue; const burn = Math.min(1, v.fuel / 3) * (0.85 + 0.15 * Math.sin(time * 13 + v.id) * Math.sin(time * 7.3)) * (0.7 + 2.4 * dark); lights.push([wx(v.x + 0.5), 0.75, wx(v.z + 0.5), 1.3 * burn, 0.62 * burn, 0.2 * burn, 9]); }
  for (const f of S.fires) { const k = (1 + 1.6 * dark) * (0.8 + 0.2 * Math.sin(time * 11 + f.x)); lights.push([wx(f.x + 0.5), 1, wx(f.z + 0.5), 1.5 * k, 0.6 * k, 0.16 * k, 7]); }
  if (dark > 0.05) for (const b of S.buildings) if ((b.kind === 'tower' || b.kind === 'smithy' || b.kind === 'shrine' || b.kind === 'oven') && b.prog >= 1) lights.push([wx(b.x + b.w / 2), b.kind === 'tower' ? 3.4 : 1, wx(b.z + b.d / 2 + (b.kind === 'tower' ? 0 : 0.8)), 1.1 * dark, 0.55 * dark, 0.2 * dark, 6]);
  // lamps by the paths: a torch gutters, a lantern burns steady
  for (const [l, sp] of lampsShown) sp.frame(l.lit ? 1 + Math.floor(time * (l.kind ? 3 : 9) + l.id * 1.7) % 3 : 0);
  for (const l of S.lamps) { if (!l.lit) continue; const k = (0.45 + 0.75 * dark) * (l.kind ? 1.15 + 0.04 * Math.sin(time * 5 + l.id) : 0.82 + 0.18 * Math.sin(time * 12 + l.id * 2.3) * Math.sin(time * 7.7 + l.id)); lights.push([wx(l.x), l.kind ? 1.5 : 1.95, wx(l.z + 0.12), 1.25 * k, 0.66 * k, 0.26 * k, l.kind ? 7.5 : 6]); }
  // Six lights can shine at once: the six nearest the middle of the view, each fading out before it would give way to a nearer one.
  const far = (l) => Math.hypot(l[0] - stage.focus.x, l[2] - stage.focus.z);
  lights.sort((a, b) => far(a) - far(b));
  if (lights.length > 6) { const edge = far(lights[6]); for (let i = 0; i < 6; i++) { const l = lights[i], k = clamp((edge - far(l)) / (0.25 * edge + 0.5)); l[3] *= k; l[4] *= k; l[5] *= k; } }
  let slot = 0; for (; slot < Math.min(6, lights.length); slot++) { const l = lights[slot]; stage.setLight(slot, [l[0], l[1], l[2]], [l[3], l[4], l[5]], l[6]); }
  for (; slot < 6; slot++) stage.setLight(slot, [0, -50, 0], [0, 0, 0], 1);
  shownFolk.sort((a, b) => (wx(a.x) - stage.focus.x) ** 2 + (wx(a.z) - stage.focus.z) ** 2 - (wx(b.x) - stage.focus.x) ** 2 - (wx(b.z) - stage.focus.z) ** 2);
  ground.press.forEach((d, i) => { const e = shownFolk[i]; if (e) d.set(wx(e.x), wx(e.z), 0.5, snow > 0.3 ? 0 : 1); else d.set(0, 0, 1, 0); });
  // The ring goes where the figure is drawn (through a doorway, on the door's path, not the room's middle) and is as wide
  // as they are; once the doorway has taken them it marks nothing, so it goes too.
  const we = who && folk.get(who.id);
  ring.visible = !!who && !who.in && who.age >= WALKS && !(we && we.sprite.object.visible && we.fade >= 1);
  if (ring.visible) { if (we) ring.position.set(wx(we.x), 0, wx(we.z)); else { sim.pos(who, at); ring.position.set(wx(at[0]), 0, wx(at[1])); } ring.scale.setScalar(we ? Math.max(0.5, Math.min(1, we.tall / 0.95)) : 1); }
  // rain and snow
  drops.visible = rainAmt > 0.03; drops.material.opacity = Math.min(1, rainAmt) * (snowing ? 0.9 : 0.55);
  if (drops.visible) { const pos = drops.geometry.attributes.position, fall = snowing ? 1.6 : 14; for (let i = 0; i < DROPS; i++) { const a = hash(i) * 2 - 1, b = hash(i + 999) * 2 - 1, ph = hash(i + 77) * 9, y = 9 - ((time * fall + ph * 3) % 9); pos.setXYZ(i, stage.focus.x + stage.right.x * a * hw + ground2.x * b * hh * 1.1 + (snowing ? Math.sin(time + ph) * 0.4 : y * 0.12), y, stage.focus.z + stage.right.z * a * hw + ground2.z * b * hh * 1.1); } pos.needsUpdate = true; }

  repaint(whole ? Infinity : 0.15 * look.state.goal);
  // Until the start is drawn, on a lighter step, the picture is drawn every two seconds (and whenever the view is being moved):
  // each picture costs the graphics as much as a great many tiles of sheets, and on a slow machine they are what the start
  // waits on, while the page (time, people, sheets) goes on between them as ever.
  if (!blind && !(starting && !whole && now - shownAt < 2000 && performance.now() - lastInput > 1000 && !state.pan && !state.pinch && !settling)) { stage.render(time); wiped = false; shownAt = now; }
  // each midnight, and each new year, leave a marker to come back to; and one where the watcher came in
  if (cal.day !== state.lastDay) {
    state.lastDay = cal.day; const yearly = cal.year !== state.lastYear; state.lastYear = cal.year;
    if (yearly || now - snapAt > (state.skip ? 10000 : 2500)) { snapAt = now; snapshot(yearly ? `Year ${cal.year} begins` : cal.label, yearly); }
  } else if (!state.snaps.length) snapshot(`${cal.label}, ${hhmm(S.t % 24)}`);
  // the open card: every twelfth frame (every sixth in a skip), or on a lighter step twice a second in a skip and once otherwise
  // (on a lighter step the card is redrawn after the frame, when the page has a moment, so that it does not hold one up)
  if (panel && (K.panelEvery ? now - panelAt >= (state.skip ? K.panelEvery / 2 : K.panelEvery) : frames % (state.skip ? 6 : 12) === 0)) { panelAt = now; if (K.panelEvery) cardLater(); else panel.update(); }
}
let cardDue = false;
const cardLater = () => { if (cardDue) return; cardDue = true; const go = () => { cardDue = false; panel?.update(); }; if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 400 }); else setTimeout(go, 0); };
// --- the frame clock ------------------------------------------------------------------
// A frame is drawn whenever the screen shows one, but no oftener than the picture's step allows (look.js: cap); on a
// lighter step, ten a second while time stands still and nobody has touched anything for three seconds, and after six
// none at all (the picture holds as it was, the grass with it) until something is touched or changes (Full draws every
// frame as build 19 does, the grass swaying on while time stands still); and while a skip runs that the world cannot keep
// up with, four a second at most, the time between spent running the world on (a fifth of a second at a time, so that a
// press of Stop is still felt). Each drawn frame tells the look how long it took.
let quietSince = 0, rafDue = false, nap = 0, skipHeld = false;
function tick(now) {
  const since = now - drawnAt, quiet = K.rung > 0 && state.rate === 0 && !state.skip && !settling && !state.pan && !state.pinch && !falling.length && !queue.length && !wanted.length && !baking && !sheetJobs.length && !resync && !noisy && !owed;
  if (!quiet) quietSince = 0; else if (!quietSince) quietSince = now;
  const stillFor = quiet ? now - Math.max(lastInput, quietSince) : 0, still = stillFor > 3000;
  if (stillFor > 6000) return false;                                        // asleep: see wake()
  let every = K.cap ? 1000 / K.cap : 0, held = false;
  if (still) { every = Math.max(every, 100); held = true; }
  if (state.skip?.behind) { if (since < Math.max(250, 4 * lastWork)) { leap(200, true); return; } held = true; }
  if (every && since < every - 2) return;
  const b0 = stage.bakes || 0, t0 = performance.now(); idleMs = since < 1000 ? Math.max(0, since - lastWork) : 0;
  frame(now);
  lastWork = performance.now() - t0; drawnAt = now; postMs = Math.max(0, lastWork - bakeEnd);
  const baked = (stage.bakes || 0) !== b0 || stepped;
  // on a lighter step, the scratch the sheets are drawn in is let go whenever nothing is left to draw
  if (K.trim && !baking && !sheetJobs.length && !queue.length && !wanted.length) freeScratch(stage.renderer);
  if (K.trim && frames % 120 === 0) trimSheets(now);
  if (!firstAt) firstAt = now;                                              // the first seconds (shaders built, maps sent) are not judged (one, if the first picture was rehearsed)
  // the start is over once nothing it asked for is left to draw (or after half a minute whatever); until then no frame is
  // judged (its frames are slow because the start is being drawn, not because the picture is too heavy for the machine)
  if (starting && ((!queue.length && !wanted.length && !baking && !sheetJobs.length && !resync && !owed) || now - firstAt > 30000)) { starting = false; startEnd = performance.now(); }
  if (!!state.skip !== skipHeld) { skipHeld = !!state.skip; look.freeze(skipHeld); }   // nor a skip's frames, nor those from before it
  // (A frame that drew new sheets is judged only if it was far too slow even without the time they took, and then
  // without it: so that while a crowd is being drawn a machine that cannot keep up is still seen to, and the picture
  // lightened before more of them are drawn at a view it would leave.)
  const net = since - bakeMs, unclear = baked && net < 2.5 * look.state.goal;
  look.frame(lastWork - (baked ? bakeMs : 0), baked ? net : since, held || noisy || unclear || starting || !!state.skip || now - firstAt < calm, now); noisy = false;
}
// Asleep, the loop looks in four times a second (and at once when something is touched, resized or chosen).
const loop = (now) => { rafDue = false; if (tick(now) === false) { if (!nap) nap = setTimeout(() => { nap = 0; wake(); }, 250); } else wake(); };
function wake() { if (!rafDue) { rafDue = true; requestAnimationFrame(loop); } }
for (const type of ['pointerdown', 'pointermove', 'wheel', 'keydown']) addEventListener(type, () => { lastInput = performance.now(); if (!manual) wake(); }, { capture: true, passive: true });
// Coming back to the page: what the world lived through while it was hidden is told on the next frame, with whatever is
// still owed (the catch-up's line, or the away skip's, counts it in).
document.addEventListener('visibilitychange', () => {
  noisy = true; backAt = performance.now();
  if (!document.hidden && hidLived > 0) { paid += hidLived; hidLived = 0; }
  if (!manual) wake();
});

// --- input ---------------------------------------------------------------------------
const coarse = matchMedia('(pointer: coarse)').matches;
const HINT = `Drag to look around, ${coarse ? 'pinch' : 'scroll'} to zoom. Tap a person to read their mind; tap a building, an animal, a tree or a path to hear about it.`;
const cap = (s) => s[0].toUpperCase() + s.slice(1);
function focusOn(x, z) { state.follow = false; stage.focus.set(wx(x), 0.8, wx(z)); }
function select(id, follow = true) {
  state.sel = id; const p = S.people.find((q) => q.id === id); state.follow = follow && !!p;
  if (p) { sim.pos(p, at); stage.focus.set(wx(at[0]), 0.8, wx(at[1])); } else { const d = sim.person(id), g = d && S.graves.find((x) => x.who === id); if (g) focusOn(g.x, g.z); }
  panel?.show('people');
}
// What a building is, who decided it should stand there and why, and how far along it is.
function describe(b) {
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
// What a touch on something that is neither a person nor a building says: an animal's sex and age and whether she is
// carrying, a tree's kind and years, a lamp, the path underfoot.
const years = (y) => { const m = Math.round(y * 12); return y < 1 / 12 ? 'newborn' : y < 1 ? `${m} month${m === 1 ? '' : 's'} old` : `${Math.floor(y)} year${Math.floor(y) === 1 ? '' : 's'} old`; };
// A young one keeps by its mother only while it is at heel, as wild.js heel() has it: a lamb to four months, a fawn to
// eight. Wolf cubs run with the pack, not at their mother's heel.
const HEEL = { sheep: 4, deer: 8 };
// A grown sheep's fleece, from what is known of it. The flock is reckoned on the morning of the 40th day of the year
// (town.js): every sheep grown by then is to be shorn, and is in full fleece until it is. Shearing (work.js FX.shear)
// leaves held at 0. A lamb is marked shorn so that nobody shears it, and so is a sheep bought from a drover: neither has
// been shorn here, so neither is 'shorn this year'. Of a drover's sheep nothing is said: nobody here knows. A sheep the
// reckoning has never touched is the first flock before its first shearing, or else a ram from a drover.
function fleece(a, y, v) {
  if (a.type !== 'sheep' || y < 0.8) return '';
  if (a.shorn === undefined) return S.t < 40 * DAY + 5 ? ', in full fleece' : '';
  if (!a.shorn) return ', in full fleece';
  const since = S.t % YEAR - (40 * DAY + 5);                                 // hours since this year's reckoning; below 0, not yet
  if (a.held === 0) return !v?.pop ? '' : since < 0 ? ', shorn last year' : y - since / YEAR >= 0.8 ? ', shorn this year' : '';
  return a.mum ? ', in its first fleece' : '';
}
function tell(x, z) {
  let a = null, bd = 1.0; for (const o of S.animals) { if (o.gone) continue; sim.pos(o, at); const d = Math.hypot(at[0] - x, at[1] - z - 0.2); if (d < bd) { bd = d; a = o; } }
  if (a) {
    const y = (S.t - a.born) / YEAR, f = a.sex === 'f', small = y < 0.75, v = a.v && village(a.v), due = a.due ? Math.max(1, Math.round((a.due - S.t) / 24)) : 0;
    const name = a.type === 'sheep' ? (small ? `A ${f ? 'ewe' : 'ram'} lamb` : f ? 'A ewe' : 'A ram') : a.type === 'deer' ? (small ? `A ${f ? 'doe' : 'buck'} fawn` : f ? 'A doe' : 'A stag') : small ? `A wolf cub, ${f ? 'female' : 'male'}` : f ? 'A she-wolf' : 'A dog wolf';
    return `${name}, ${years(y)}${due ? `, ${a.type === 'sheep' ? 'in lamb' : 'carrying a fawn'}, due in ${due > 13 ? `${Math.round(due / 7)} weeks` : `${due} day${due === 1 ? '' : 's'}`}` : ''}${HEEL[a.type] && y * 12 < HEEL[a.type] && a.mum && S.animals.some((m) => m.id === a.mum && !m.gone) ? ', keeping by its mother' : ''}${fleece(a, y, v)}${v ? `. One of ${v.name}'s flock` : ''}.`;
  }
  const l = S.lamps.find((q) => Math.hypot(q.x - x, q.z - z - 0.3) < 0.8);
  if (l) { const by = sim.person(l.by); return `${l.kind ? 'An iron lantern' : 'A torch on a post'} beside the path${by ? `, set there by ${by.name}` : ''}. ${l.lit ? (l.kind ? 'It will burn till morning.' : 'It is lit: a torch lasts about six hours.') : 'Somebody lights it at dusk with a brand from the fire.'}`; }
  let t = null; bd = 0.9; for (const o of S.trees) { const d = Math.hypot(o.x - x, o.z - z - 0.25); if (d < bd) { bd = d; t = o; } }
  if (t) {
    const oak = !!t.kind, kind = oak ? 'oak' : 'pine', an = oak ? 'An' : 'A', yrs = Math.max(1, Math.round(t.age * 0.6));       // a tree's age counts growing seasons at five to three
    if (t.stump) return oak && !t.rot ? 'An oak stump. It will send up new shoots.' : `${an} ${kind} stump, rotting where it stands.`;
    if (t.dead) return `A dead ${kind}, still standing. It will come down in a few years, if nobody fells it for firewood first.`;
    return `${an} ${kind}${t.age < 10 ? ' sapling' : ''}, about ${yrs} year${yrs === 1 ? '' : 's'} old${t.cop ? ', grown again from a cut stump' : ''}${t.age / t.span > 0.8 ? ', and near the end of its time' : t.age >= 30 ? ', old enough to seed' : ''}.`;
  }
  const n = S.nodes.find((q) => q.type === 'bush' && Math.hypot(q.x - x, q.z - z - 0.2) < 0.8);
  if (n) { const y = (S.t - n.born) / YEAR; return y < 2 ? `A young bush, ${years(y)}: it will not bear for another ${Math.max(1, Math.round((2 - y) * 12))} months.` : `A berry bush, ${years(y)}: ${n.n >= 2 ? `${Math.floor(n.n)} handfuls of berries on it` : 'nothing on it now'}.`; }
  if (x >= 0 && z >= 0 && x < N && z < N) {
    const i = Math.floor(z) * N + Math.floor(x), r = L.road[i], w = L.wear[i];
    if (r) return r > 1 ? 'A cobbled road: dressed stone, firm in any weather. People walk three tenths faster on it than over grass, and choose it when they can.' : 'A gravelled path: a quarter faster than walking over grass, and no mud when it rains.';
    if (L.kind[i] === GRASS && w >= 200) return 'A path beaten bare by feet: a fifth faster than the grass beside it, except when rain turns it to mud.';
    if (L.kind[i] === GRASS && w > 40) return 'A line worn in the grass. If people keep walking it, it will become a path; if they stop, the grass will have it back by the end of a summer.';
  }
  return null;
}
// One finger, or the mouse, drags the land about. Two fingers pinch it nearer or further, and carry it along with them.
const fingers = new Map(), clampK = (z) => Math.max(kMin(), Math.min(kMax, z));
const between = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(30, Math.hypot(a.x - b.x, a.y - b.y)) }; };
const grip = () => { const m = between(); state.pinch = { d: m.d, zoom, x: m.x, y: m.y }; settling = null; };
// Draw a texel on z device pixels, keeping whatever is under (x, y) on the page under it. With no place given, the middle of the view.
function zoomTo(z, x, y) {
  z = clampK(z); if (z === zoom) return;
  if (!steering) own = null;
  const f = freeRect(), px = x ?? f.x + f.w / 2, py = y ?? f.y + f.h / 2, from = stage.groundAt(px, py); zoom = z; layout();
  if (state.follow && state.sel) return;                                    // whoever is being followed stays in the middle
  const to = stage.groundAt(px, py); stage.focus.x += from.x - to.x; stage.focus.z += from.z - to.z;
}
function zoomBy(step, x, y) { settling = null; zoomTo(Math.round(zoom) + step, x, y); }
canvas.addEventListener('pointerdown', (e) => {
  if (e.isPrimary) { fingers.clear(); state.pinch = null; }                 // a first finger: whatever was thought to be down before is not
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId);
  if (state.tool) { const p = stage.groundAt(e.clientX, e.clientY); aim.position.set(p.x, 0.05, p.z); aim.visible = true; }
  const hush = panel?.fold();                                                // a touch that puts the title page away is not also a choice of somebody
  if (fingers.size === 1) state.pan = { x: e.clientX, y: e.clientY, fx: stage.focus.x, fz: stage.focus.z, moved: false, hush, slack: e.pointerType === 'touch' ? 10 : 4 };
  else { grip(); if (state.pan) state.pan.moved = true; }
});
canvas.addEventListener('pointermove', (e) => {
  if (state.tool) { const p = stage.groundAt(e.clientX, e.clientY); aim.position.set(p.x, 0.05, p.z); }
  const f = fingers.get(e.pointerId); if (f) { f.x = e.clientX; f.y = e.clientY; }
  const pinch = state.pinch;
  if (pinch) {
    const m = between();
    if (!(state.follow && state.sel)) { const from = stage.groundAt(pinch.x, pinch.y), to = stage.groundAt(m.x, m.y); stage.focus.x += from.x - to.x; stage.focus.z += from.z - to.z; }
    pinch.x = m.x; pinch.y = m.y; zoomTo(pinch.zoom * m.d / pinch.d, m.x, m.y);
    return;
  }
  const pan = state.pan; if (!pan) return;
  if (!pan.moved && Math.hypot(e.clientX - pan.x, e.clientY - pan.y) > pan.slack) { pan.moved = true; state.follow = false; canvas.style.cursor = 'grabbing'; }
  if (pan.moved) { const from = stage.groundAt(pan.x, pan.y), to = stage.groundAt(e.clientX, e.clientY); stage.focus.x = pan.fx + from.x - to.x; stage.focus.z = pan.fz + from.z - to.z; }
});
// A finger has gone. If that ends a pinch, a finger still down goes on dragging; once none is left the zoom settles on whole pixels.
let pinchedAt = null;
function lift(e) {
  fingers.delete(e.pointerId); const p = state.pinch;
  if (p && fingers.size >= 2) { grip(); return true; }
  if (p) { const rest = [...fingers.values()][0]; state.pinch = null; pinchedAt = { x: p.x, y: p.y }; state.pan = rest ? { x: rest.x, y: rest.y, fx: stage.focus.x, fz: stage.focus.z, moved: true, slack: 0 } : null; }
  if (!fingers.size && zoom !== Math.round(zoom)) settling = { to: clampK(Math.round(zoom)), ...pinchedAt };
  return !!p;
}
canvas.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'touch') aim.visible = false;
  if (lift(e)) return;
  const pan = state.pan; state.pan = null; canvas.style.cursor = state.tool ? 'crosshair' : ''; if (!pan || pan.moved || pan.hush) return;
  const p0 = stage.groundAt(e.clientX, e.clientY), x = sx(p0.x), z = sx(p0.z);
  if (state.tool) { snapshot(`Before the ${state.tool === 'star' ? 'falling star' : state.tool}, ${hhmm(S.t % 24)}`); const ev = sim.god(state.tool, x, z); unkept = true; panel?.acted(state.tool, ev); setTool(null); return; }
  let bestP = null, bd = 1.3; for (const p of S.people) { if (p.in || p.age < WALKS) continue; sim.pos(p, at); const d = Math.hypot(at[0] - x, at[1] - z - 0.3); if (d < bd) { bd = d; bestP = p; } }
  if (bestP) return select(bestP.id);
  const g = S.graves.find((q) => Math.abs(q.x + 0.5 - x) < 0.8 && Math.abs(q.z + 0.5 - z) < 0.9); if (g) return select(g.who, false);
  const b = S.buildings.find((q) => x >= q.x && x < q.x + q.w && z >= q.z - 0.5 && z < q.z + q.d);
  if (b) return say(describe(b));
  const told = tell(x, z); if (told) return say(told);
  const pl = sim.placeAt(x, z, 2); say(pl ? pl.name : HINT);
});
canvas.addEventListener('pointercancel', (e) => { if (!lift(e)) state.pan = null; });
// After a finger lifts, a browser sends a click to whatever is under it by then. A tap on somebody brings their card up
// under the finger, and that click would press something on it: so a touch on the picture ends here, with no click after it.
canvas.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
function setTool(t) { state.tool = t; aim.visible = !!t && !coarse; canvas.style.cursor = t ? 'crosshair' : ''; say(t ? `Choose where the ${t === 'star' ? 'star falls' : t === 'stranger' ? 'stranger appears' : t === 'bounty' ? 'bounty lands' : t + ' strikes'}.${coarse ? '' : ' (Esc to cancel)'}` : HINT); panel?.update(); }
let wheel = 0, wheelRest = 0;
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  // Two fingers spreading on a trackpad arrive as a wheel with ctrl held: follow them, then settle on whole pixels.
  if (e.ctrlKey) { const x = e.clientX, y = e.clientY; settling = null; zoomTo(zoom * Math.exp(-Math.max(-30, Math.min(30, e.deltaY)) * 0.012), x, y); clearTimeout(wheelRest); wheelRest = setTimeout(() => { settling = { to: clampK(Math.round(zoom)), x, y }; }, 160); return; }
  wheel += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY; while (Math.abs(wheel) >= 60) { const dir = Math.sign(wheel); wheel -= dir * 60; zoomBy(-dir, e.clientX, e.clientY); }
}, { passive: false });
// Safari on a Mac sends a trackpad pinch as gesture events of its own. (On a phone the fingers are handled above.)
let trackpad = false, gestured = 0;
canvas.addEventListener('gesturestart', (e) => { e.preventDefault(); trackpad = fingers.size < 2; gestured = zoom; if (trackpad) settling = null; });
canvas.addEventListener('gesturechange', (e) => { e.preventDefault(); if (trackpad && e.scale > 0) zoomTo(gestured * e.scale, e.clientX, e.clientY); });
canvas.addEventListener('gestureend', (e) => { e.preventDefault(); if (trackpad) settling = { to: clampK(Math.round(zoom)), x: e.clientX, y: e.clientY }; trackpad = false; });
// Space pauses; the comma and full stop keys step down and up through the speeds.
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input,select,textarea') || e.ctrlKey || e.metaKey) return;
  if (e.key === '+' || e.key === '=') zoomBy(1); else if (e.key === '-') zoomBy(-1); else if (e.key === 'Escape') { if (state.skip) pass(0); setTool(null); }
  else if (e.key === ' ') { e.preventDefault(); setRate(state.rate ? 0 : state.was || 1); }
  else if (e.key === ',' || e.key === '.') { const i = SPEEDS.indexOf(state.rate || state.was) + (e.key === '.' ? 1 : -1); setRate(SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, i))]); }
});

// --- start ---------------------------------------------------------------------------
const next = () => new Promise((r) => (manual ? r() : requestAnimationFrame(r)));
// The world that was put away here last time, if there is one. (An address that names a seed asks for that world, new.)
let kept = keeper && !query.has('seed') ? await keeper.read() : null;
say(kept ? 'Finding the valley as you left it…' : 'Raising the land…'); await next();
if (kept) try { bind(createSim({ state: kept.state })); } catch (error) { console.warn('The world that was kept could not be brought back. It has been put aside, not thrown away.', error); kept = null; await keeper.aside(); }
if (!kept) bind(createSim({ seed: +(query.get('seed') ?? 7) }));
const skipDays = +(query.get('skip') ?? 0);
if (skipDays > 0) { say('Letting the days pass…'); await next(); for (let d = 0; d < skipDays; d++) { sim.stepMs(24 * MS); if (d % 6 === 5) await next(); } bind(sim); }
const v0 = S.villages[0]; stage.focus.set(wx(v0.x), 0.8, wx(v0.z) + 2);
if (kept) {
  // as it was left: the speed (or the pause), the place being looked at and how near, and whoever was being followed
  if (!query.has('rate')) { state.rate = SPEEDS.includes(kept.rate) ? kept.rate : 0; state.was = SPEEDS.includes(kept.was) ? kept.was : state.rate || 1; }
  if (state.rate === 1 && (kept.held === 'time' || kept.held === 'date')) state.held = kept.held;
  const view = kept.view || {};
  if (Number.isFinite(view.x) && Number.isFinite(view.z)) stage.focus.set(view.x, 0.8, view.z);
  if (view.zoom > 0) { const z = Math.round(view.zoom); zoom = clampK(z); if (zoomUp && z < zoom) own = z; layout(true); }
  if (view.sel && sim.person(view.sel)) { state.sel = view.sel; state.follow = !!view.follow; }
  if (kept.away === false) state.away = false;
}
// (On a lighter picture step a tree's sheet is drawn when a tree of its kind first comes into view instead, a few a frame:
// see syncStatics.)
const lighter = K.bakeShare !== Infinity && !manual, gl = stage.renderer.getContext();          // (frames by hand start as Full does: see frame's whole)
if (!lighter) { say('Carving the trees…'); await next(); for (const kind of ['pine', 'oak']) for (let sz = 0; sz < 3; sz++) for (let v = 0; v < 2; v++) sheet(`tree${kind}${sz}${v}`, () => P.makeTree(kind, sz, v + 1)); }
say('Waking the people…'); await next();
{
  // On Full, everybody who is out and about is drawn before the first frame, as build 19 does. On a lighter step, nobody:
  // the first frames draw those within reach, nearest first, a few tiles at a time, whoever is in view and not there yet
  // first (bakeBit), and then the rest of them, so that a look round soon after finds them there (unless that would leave
  // no room under the number of people kept drawn for those who come into view); anybody further off is drawn on the
  // frame they come into view, as a newcomer is.
  if (lighter) {
    const near = (p) => { const at = sim.pos(p); return Math.hypot(wx(at[0]) - stage.focus.x, wx(at[1]) - stage.focus.z); }, reach = Math.hypot(stage.width, stage.height / stage.back.y) * stage.texel / 2 + 4;
    const walkers = S.people.filter((p) => p.age >= WALKS && !p.in).map((p) => [p, near(p)]).filter(([, d]) => d <= reach).sort((a, b) => a[1] - b[1]);
    const hw = stage.width * stage.texel / 2, hh = stage.height * stage.texel / 2 / stage.back.y;
    const seen = (p) => { const at = sim.pos(p), dx = wx(at[0]) - stage.focus.x, dz = wx(at[1]) - stage.focus.z; return Math.abs(dx * stage.right.x + dz * stage.right.z) < hw + 3 && Math.abs(dx * ground2.x + dz * ground2.z) < hh + 6; };
    for (const [p] of walkers) { queue.push(p.id); if (!seen(p)) ahead.add(p.id); }
  }
  // (Full is build 19: everybody who is out and about, before the first frame, in the world's own order.)
  else for (const p of S.people) if (p.age >= WALKS && !p.in) { bakePerson(p); if (folk.size % 3 === 0) await next(); }
}
panel = createPanel({ el: panelEl, get sim() { return sim; }, state, select, focusOn, setTool, bind, createSim, zoomBy, layout, canvas, say, setRate, pass, syncClock, stepWith, yours, describe, setAway, get keeps() { return keeper ? keeper.how : 'none'; } });
if (kept) panel.fold();                                                             // no title page for somebody coming back
// The picture step: applied now and whenever it changes, and shown among the tools over the picture, where it can be
// chosen. The first time this machine is given a lighter picture, the status line says so, once.
// When a step brings the view closer, the watcher's own zoom is remembered, and given back as the step climbs again.
// (Each line about the picture names the step it is at when the line is shown, as the button does; and if the step changes
// while the line is still up, it is written again for the step it is at by then.)
const stepName = () => look.rungs[look.state.rung].name;
// What the status line says of a change of step, naming the step the button now shows: lighter (and, when it is the
// first time on this machine, where to change it), closer, back to the view the watcher had, or fuller again. The reason
// it gives is the true one: this machine keeping up, or the watcher's own choice (chosen). (pulled: the view itself came
// closer, by `steps`, and not only how far out it may go.)
const pictureLine = (kind, chosen = false, pulled = true, steps = 1, auto = false) => () => {
  const r = look.state.rung, name = stepName(), by = steps > 1 ? 'two steps' : 'a step';
  if (auto && kind === 'held') return `The picture is chosen for this machine again (Auto): ${name} for now.`;
  if (chosen) {
    if (r <= 1) return `The picture is drawn in full${r ? ', at most 30 frames a second' : ''}, as you chose: ${name}.${kind === 'back' ? ' The view is back where you had it.' : ''}`;
    if (kind === 'held') return `The picture stays at ${name}, as you chose.`;
    if (kind === 'closer' && look.knobs().zoomUp > 0) return pulled ? `The view is ${by} closer, as you chose (${name}): zooming out stops sooner.` : `Zooming out stops ${by} sooner, as you chose: ${name}.`;
    if (kind === 'back') return `The picture is drawn at ${name}, as you chose: the view is back where you had it.`;
    return kind === 'up' ? `The picture is drawn at ${name}, as you chose.` : `The picture is drawn more lightly, as you chose: ${name}.`;
  }
  if (r === 0) return `The picture is drawn in full again: ${name}.`;
  if (r === 1) return kind === 'down' ? `Everything is still drawn, at most 30 frames a second: ${name}.` : `The picture is drawn in full again, at most 30 frames a second: ${name}.`;
  if (kind === 'closer' && look.knobs().zoomUp > 0) return pulled ? `The view came ${by} closer to keep up (${name}): zooming out stops sooner.` : `To keep up, zooming out stops ${by} sooner (${name}).`;
  if (kind === 'back') return `There is time to spare again (${name}): the view is back where you had it.`;
  if (kind === 'up') return `There is time to spare again: the picture is drawn at ${name}.`;
  if (kind === 'light') return `To keep up on this machine, the picture is drawn more lightly: ${name}. The button by the zoom buttons changes it.`;
  return `To keep up on this machine, the picture is drawn more lightly: ${name}.`;
};
let lookWas = look.state.rung;
function applyLook(st = null) {
  K = look.knobs();
  stage.setTier({ sunSize: K.sunSize, cubeSize: K.cubeSize, taps: K.taps, cubesPerFrame: K.cubesPerFrame, shadowLamps: K.shadowLamps, sway: K.casterSway, sunHold: K.sunHold, sunBits: K.sunBits }); stage.lean = K.lean;
  const was = zoomUp, closer = K.zoomUp > was, z0 = zoom; zoomUp = K.zoomUp; let back = false;
  steering = true;
  try {
    if (zoom < kMin()) { if (own === null) own = Math.round(zoom); settling = null; zoomTo(kMin()); }
    else if (own !== null && zoomUp < was) { const to = Math.max(kMin(), own); if (to < zoom) { settling = null; zoomTo(to); back = true; } if (to === own) own = null; }
  } finally { steering = false; }
  const up = look.state.rung < lookWas, moved = look.state.rung !== lookWas; lookWas = look.state.rung;
  if (!st) return;
  // A line about the picture still up is replaced at once by one about this change, so that it and the button always
  // agree; otherwise the change is told only if it is news (the first lightening, a closer view, the view given back).
  // (Auto chosen again with the step as it was rewrites such a line too, so that it no longer says the step was chosen.)
  const chosen = st.why === 'chosen', mine = chosen || st.why === 'auto', kind = !moved ? 'held' : up ? (back ? 'back' : 'up') : closer ? 'closer' : 'down';
  const pulled = zoom > z0, line = pictureLine(kind, chosen, pulled, pulled ? Math.round(zoom - z0) : K.zoomUp - was, st.why === 'auto');
  if (lookLine && status) { if (moved || mine) { clearTimeout(asideDue); say(line()); lookLine = line; } }
  else if (!mine && !up && st.rung >= 2 && look.tell()) aside(pictureLine('light'), () => look.state.rung >= 2);
  else if (closer) aside(line, () => look.knobs().zoomUp > 0);
  else if (back && !mine) aside(line, () => look.state.rung < st.rung + 1 && own === null);
}
applyLook(); look.on('change', (st) => { noisy = true; applyLook(st); if (!manual) wake(); });
const tools = canvas.parentElement.querySelector('.tools'), chip = tools ? createChip(look, { tools, debug: look.state.debug }) : null;
layout();
Object.assign(window.saga, { look, chip, applyLook, tell, syncClock, stepWith, behind, frame, select, focusOn, zoomBy, zoomTo, layout, view: () => ({ zoom, css, buffer: [bufW, bufH], min: kMin(), max: kMax, settling: !!settling }), panel, folk, statics, bind, setRate, pass, falling, sheets, beasts, bakeAct, animOf, ACTS, queue, wanted, bakePerson, keeper, keep, setAway, owes: () => ({ owed, seenAt, keptAt, keptMs, unkept, started }), found: kept ? { at: kept.at, rate: kept.rate, ms: S.ms } : null });
say(HINT);
// From here on the world is kept (and can be put away while the first picture is made ready, below). Whatever time has
// gone by since it was last put away is counted on the first frame.
seenAt = kept && kept.at > 0 ? Math.min(kept.at, Date.now()) : Date.now(); started = true;
// On a lighter step the first picture is rehearsed before it is shown (stage.rehearse), with what is in view and quickest
// to make (the rest comes on the first frames); the first marker is taken (a new world's; a kept one's is the first
// frame's, after what it is owed); and the graphics card is let finish all it has been given, working meanwhile with the
// page free, rather than the first frame waiting for it inside one long task. Meanwhile (and for up to a second more), what
// a kept world is owed for the time it was away, up to three hours, is lived through a little at a time, so that the
// first frames draw the world as it is now rather than wait on it.
if (lighter) {
  const hw = stage.width * stage.texel / 2, hh = stage.height * stage.texel / 2 / stage.back.y;
  const view = (x, z, m) => { const dx = wx(x) - stage.focus.x, dz = wx(z) - stage.focus.z; return Math.abs(dx * stage.right.x + dz * stage.right.z) < hw + m + 3 && Math.abs(dx * ground2.x + dz * ground2.z) < hh + m + 6; };
  syncStatics(view, 0.5 * look.state.goal);
  const drawn = stage.rehearse(time); calm = 1000;
  if (!kept) snapshot(`${sim.calendar().label}, ${hhmm(S.t % 24)}`);
  if (keeper) tally();
  // (and meanwhile the rest of what stands in view is made, its sheets left to the first frames: until the graphics card is done, or
  // for a world coming back, which has more to make ready, for up to a second more)
  const f = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null, t = performance.now(); let busy = 0; gl.flush();
  for (let done = !f; ;) {
    done ||= gl.getSyncParameter(f, gl.SYNC_STATUS) === gl.SIGNALED;
    const due = owed > 0 && owed <= 3 * MS && !state.skip && busy < (done ? 1000 : 4000), more = resync && busy < (done ? (kept ? 1000 : 0) : 4000);
    if ((done && !due && !more) || performance.now() - t > 4000) break;
    const t1 = performance.now();
    if (due) { const o = owed; repay(25, true); paid += o - owed; if (owed <= 0) { if (paid >= MS / 2) say(`While you were away, ${lapse(paid)} went by.`); paid = 0; } }
    else if (more) { resync = false; syncStatics(view, 25); }
    busy += performance.now() - t1;
    await new Promise((r) => setTimeout(r, due || more ? 0 : 20));
  }
  if (f) gl.deleteSync(f);
  drawn.dispose();
  if (keeper) tally();                                                            // (the time this took is the world's too)
}
// (and after a lighter start the first frame lives through its own moment only; on Full it lives through what build 19's
// does, the time since the page's frame clock was made, up to a second)
if (lighter) last = performance.now();
if (!manual) wake();
