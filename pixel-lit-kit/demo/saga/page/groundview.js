// Emberwick Saga, the page: the ground (moved from demo/saga.js). The land's tiles and footprints painted into two smooth
// maps the kit's grass reads (one of grass, flowers and water, one of soil colours), brought up to date where the world
// has changed; and what a tap on a path says.
import * as THREE from 'three';
import { createGround, softener } from '../../../src/index.js?b=36';
import { TROD, BARE, WATER, SHALLOW, SAND, GRASS, ROCK, TRAIL } from '../world.js?b=36';
import { BUILD } from '../build.js?b=36';
import { sim, S, L, N, stage, look, time, view, clamp, hash, sx, frame, teller } from './hub.js?b=36';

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
export let ground;
let maps = null, paintedAll = -1, paintedAt = -1e9, paintCost = 0;
function makeMaps() {
  const P = N * MR, M = N * TRAIL, most = P * BAND * MR, nb = Math.ceil(N / BLOCK);
  const map = () => { const t = new THREE.DataTexture(new Uint8ClampedArray(P * P * 4), P, P); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  return { P, M, nb, mask: map(), tint: map(), look: new Float32Array(N * N * 3), soil: new Float32Array(N * N * 4), worn: new Float32Array(M * M), stone: new Float32Array(M * M), laid: false,
    tiles: softener(N, MR, 0.375), cells: softener(M, MR / TRAIL, 0.75), a: new Float32Array(most * 3), b: new Float32Array(most * 4), f: new Float32Array(most), g: new Float32Array(most),
    blocks: new Uint8Array(nb * nb) };
}
// How many beds of a field have had their turf lifted, and how many are tilled: the ground shows the work as it is done.
const fieldById = new Map();
export const frac = (b) => (b.prog >= 1 ? 1 : Math.min(1, b.work / BUILD[b.kind].steps[b.step][1]));
export const bedsCut = (b) => (b.prog >= 1 || b.step >= 1 ? b.w * b.d : Math.floor(frac(b) * b.w * b.d));
export const bedsTilled = (b) => (b.prog >= 1 ? b.w * b.d : b.step >= 1 ? Math.floor(frac(b) * b.w * b.d) : 0);
function soilAt(i, x, z) { const b = fieldById.get(-L.occ[i]); if (!b) return false; return (z - b.z) * b.w + (x - b.x) < bedsCut(b); }
// What one tile is: how thick its grass and flowers, whether it is water, what colour its bare earth; and its footprints.
function paintTile(i) {
  const x = i % N, z = (i / N) | 0, k = L.kind[i], occ = L.occ[i], burnt = L.burnt[i], fert = L.fert[i], soil = occ < -1 && soilAt(i, x, z), { look, soil: earth, worn, stone, M } = maps;
  let r = 0, g = 0, b = 0, tr = 0, tg = 0, tb = 0, ta = 0;
  if (k === WATER) { b = 255; tr = 30; tg = 74; tb = 104; ta = 1; } else if (k === SHALLOW) { b = 255; tr = 58; tg = 118; tb = 136; ta = 1; }
  else if (k === SAND) { r = 14; tr = 176; tg = 152; tb = 106; ta = 1; } else if (k === ROCK) { r = 26; tr = 112; tg = 110; tb = 116; ta = 1; }
  else {
    // Open grass grows thick: 0.85 of the most the grass can be on the poorest ground, all of it on the richest (four
    // lattice cells in five or more have a blade), and taller where the land is richer, so that the earth hardly shows
    // between the blades. (Build 26 had 0.65 to 0.97, and poor ground showed a dark speck of earth in a pixel in ten.)
    r = Math.min(255, 205 + fert * 0.2); g = hash(i * 7 + (x >> 2) * 31 + (z >> 2) * 17) < 0.3 ? 40 + fert * 0.75 : 18;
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
        // the colour of a path, or of the stone laid on it (bent flat, the thicker grass thins to about what build 26's did)
        const dry = 1 - wet / 255, bent = clamp(F / BENT1), thru = clamp((F - BARE0) / (BARE1 - BARE0)), p = thru * dry, q = 1 - p, G = maps.laid ? gv[i] : 0; let pr = PATH[0], pg = PATH[1], pb = PATH[2];
        if (G > 0.02) {
          // gravel is speckled pebble by pebble; cobbles are set in courses, each stone a little lighter or darker than the next
          const px = ax + x, pz = az + z, k1 = Math.min(1, G), k2 = clamp(G - 1), row = pz >> 1, n1 = hash(pz * 8191 + px) - 0.5, n2 = hash(row * 4099 + ((px + (row & 1) * 2) >> 2)) - 0.5, tone = 1 + (n1 * 0.34 * (1 - k2) + (n2 * 0.3 + n1 * 0.08) * k2) * k1;
          pr = (PATH[0] + (GRAVEL[0] - PATH[0]) * k1 + (COBBLE[0] - GRAVEL[0]) * k2) * tone; pg = (PATH[1] + (GRAVEL[1] - PATH[1]) * k1 + (COBBLE[1] - GRAVEL[1]) * k2) * tone; pb = (PATH[2] + (GRAVEL[2] - PATH[2]) * k1 + (COBBLE[2] - GRAVEL[2]) * k2) * tone;
        }
        const short = r * (1 - 0.54 * bent), bare = Math.min(r, 8) * (1 - Math.min(1, G)); md[o] = short + (bare - short) * thru; md[o + 1] = g * (1 - bent);       // (a weed or two in a dirt path; none in stone)
        const s = bent * 0.8 * dry * (1 - thru), u = 1 - s; sr = BENT[0] * s + sr * u; sg = BENT[1] * s + sg * u; sb = BENT[2] * s + sb * u; sa = s + sa * u;
        sr = pr * p + sr * q; sg = pg * p + sg * q; sb = pb * p + sb * q; sa = p + sa * q;
      } else { md[o] = r; md[o + 1] = g; }
      md[o + 2] = wet; md[o + 3] = 255;
      if (sa > 0.002) { td[o] = sr / sa; td[o + 1] = sg / sa; td[o + 2] = sb / sa; td[o + 3] = sa * 255; } else td[o] = td[o + 1] = td[o + 2] = td[o + 3] = 0;
    }
  }
}
const fieldsNow = () => { fieldById.clear(); for (const b of S.buildings) if (b.kind === 'field') fieldById.set(b.id, b); };
export function paintAll() {
  const t0 = performance.now();
  fieldsNow(); for (let i = 0; i < N * N; i++) paintTile(i);
  soften(0, 0, N, N); maps.blocks.fill(0); maps.mask.needsUpdate = maps.tint.needsUpdate = true; paintedAll = time;
  paintedAt = performance.now(); paintCost = paintedAt - t0;
}
// Tiles that changed are painted again, and the maps worked out afresh in blocks around them: a tile tells in its
// neighbours' pixels too. Only those blocks are sent to the graphics card.
export function repaint(budget = Infinity) {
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
export const BLADES = [['#3f7a3a', '#58984a', '#7db85a', '#a6d27a'], ['#2f6a34', '#3f8242', '#5c9a4c', '#86b866'], ['#6a6a30', '#8a8238', '#a89a44', '#c8b060'], ['#55604a', '#68725a', '#7d8770', '#98a08c']];
export const FLOWERS = ['#e9e2cf', '#e2a232', '#d8443c', '#8b60b2', '#4b80c2', '#e58fb0'];
// The ground itself, made once, when the first world is bound.
export function makeGround() {
  if (!ground) { maps = makeMaps(); ground = createGround(stage, { size: N, mask: maps.mask, tint: maps.tint, blades: BLADES[0], flowers: FLOWERS, soil: '#3a2f2a', soft: 1 }); ground.object.renderOrder = -2; stage.scene.add(ground.object); }      // first: the far half of the ring is laid on it before anything stands there
}
// (A world handed back from the worker, demo/saga/page/ahead.js, is brought up to date a little each frame even on Full,
// as a lighter step does it, so that showing it never holds a frame up: softly.)
let soft = false;
export function softly() { soft = true; }
function groundStep() {
  const { whole } = view;
  if (soft && sweep < 0 && !sim.dirty.size && !maps.blocks.includes(1)) soft = false;
  repaint(whole && !soft ? Infinity : Math.max(soft ? 6 : 0, 0.15 * look.state.goal));
}
// What a tap on the ground says of a road or a path underfoot.
function tellPath(x, z) {
  if (x >= 0 && z >= 0 && x < N && z < N) {
    const i = Math.floor(z) * N + Math.floor(x), r = L.road[i], w = L.wear[i];
    if (r) return r > 1 ? 'A cobbled road: dressed stone, firm in any weather. People walk three tenths faster on it than over grass, and choose it when they can.' : 'A gravelled path: a quarter faster than walking over grass, and no mud when it rains.';
    if (L.kind[i] === GRASS && w >= 200) return 'A path beaten bare by feet: a fifth faster than the grass beside it, except when rain turns it to mud.';
    if (L.kind[i] === GRASS && w > 40) return 'A line worn in the grass. If people keep walking it, it will become a path; if they stop, the grass will have it back by the end of a summer.';
  }
  return null;
}
export function installPage() {
  frame(100, 'ground', groundStep);
  teller(50, tellPath);
}
