// Emberwick Saga, the page: the ground (moved from demo/saga.js). The land's tiles and footprints painted into two smooth
// maps the kit's grass reads (one of grass, flowers and water, one of soil colours), brought up to date where the world
// has changed; and what a tap on a path says.
import * as THREE from 'three';
import { createGround, softener } from '../../../src/index.js?b=73';
import { TROD, BARE, WATER, SHALLOW, SAND, GRASS, ROCK, TRAIL, boxOf } from '../world.js?b=73';
import { CH } from '../land.js?b=73';
import { stepsOf } from '../build.js?b=73';
import { sim, S, L, N, stage, look, time, view, clamp, hash, sx, wx, frame } from './hub.js?b=73';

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
// (build 67) The land has no edge: it grows as people come to live on it (grow.js), and the world keeps it in a box of
// tiles that holds every lived piece (world.js boxOf). The ground drawn here is a window on that box as large as the first
// valley (N tiles a side, the maps' own size), laid where the picture is: while the box is the valley the window is all of
// it, as always; once it is larger, the window follows the picture a piece at a time, and the rest of the box is drawn
// by beyond.js at its coarser grain. GX0, GZ0: the window's corner in tiles; B: the box it was painted from.
let GX0 = 0, GZ0 = 0, B = null, Bk = '';
export const win = () => [GX0, GZ0, N];
// the changed tiles of the box outside the window, by piece (beyond.js paints those again)
export const outside = new Map();
function makeMaps() {
  const P = N * MR, M = N * TRAIL, most = P * BAND * MR, nb = Math.ceil(N / BLOCK);
  const map = () => { const t = new THREE.DataTexture(new Uint8ClampedArray(P * P * 4), P, P); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  return { P, M, nb, mask: map(), tint: map(), look: new Float32Array(N * N * 3), soil: new Float32Array(N * N * 4), worn: new Float32Array(M * M), stone: new Float32Array(M * M), laid: false,
    tiles: softener(N, MR, 0.375), cells: softener(M, MR / TRAIL, 0.75), a: new Float32Array(most * 3), b: new Float32Array(most * 4), f: new Float32Array(most), g: new Float32Array(most),
    blocks: new Uint8Array(nb * nb) };
}
// How many beds of a field have had their turf lifted, and how many are tilled: the ground shows the work as it is done.
const fieldById = new Map();
export const frac = (b) => (b.prog >= 1 ? 1 : Math.min(1, b.work / stepsOf(b)[b.step][1]));
export const bedsCut = (b) => (b.prog >= 1 || b.step >= 1 ? b.w * b.d : Math.floor(frac(b) * b.w * b.d));
export const bedsTilled = (b) => (b.prog >= 1 ? b.w * b.d : b.step >= 1 ? Math.floor(frac(b) * b.w * b.d) : 0);
function soilAt(i, x, z) { const b = fieldById.get(-L.occ[i]); if (!b) return false; return (z - b.z) * b.w + (x - b.x) < bedsCut(b); }
// What one tile is: how thick its grass and flowers, whether it is water, what colour its bare earth; and its footprints.
// One tile of the box as the ground shows it, read from its index in the box (bi) at x, z (tiles): what tileLook gives
// is [grass, flowers, water] and [soil r, g, b, alpha], as paintTile lays them (beyond.js reads it too).
export function tileLook(bi, x, z, out) {
  const k = L.kind[bi], occ = L.occ[bi], burnt = L.burnt[bi], fert = L.fert[bi], soil = occ < -1 && soilAt(bi, x, z), h = z * N + x;
  let r = 0, g = 0, b = 0, tr = 0, tg = 0, tb = 0, ta = 0;
  if (k === WATER) { b = 255; tr = 30; tg = 74; tb = 104; ta = 1; } else if (k === SHALLOW) { b = 255; tr = 58; tg = 118; tb = 136; ta = 1; }
  else if (k === SAND) { r = 14; tr = 176; tg = 152; tb = 106; ta = 1; } else if (k === ROCK) { r = 26; tr = 112; tg = 110; tb = 116; ta = 1; }
  else {
    // Open grass grows thick: 0.85 of the most the grass can be on the poorest ground, all of it on the richest (four
    // lattice cells in five or more have a blade), and taller where the land is richer, so that the earth hardly shows
    // between the blades. (Build 26 had 0.65 to 0.97, and poor ground showed a dark speck of earth in a pixel in ten.)
    r = Math.min(255, 205 + fert * 0.2); g = hash(h * 7 + (x >> 2) * 31 + (z >> 2) * 17) < 0.3 ? 40 + fert * 0.75 : 18;
    if (occ > 0) { r = 18; tr = 86; tg = 70; tb = 54; ta = 0.85; } else if (soil) { r = 0; g = 0; tr = 70; tg = 50; tb = 34; ta = 1; }
    if (burnt > 30) { r *= 1 - burnt / 255; g = 0; tr = 28; tg = 25; tb = 24; ta = burnt / 255; }
  }
  out[0] = r; out[1] = g; out[2] = b; out[3] = tr * ta; out[4] = tg * ta; out[5] = tb * ta; out[6] = ta; out[7] = k === GRASS && occ <= 0 && burnt <= 30 && !soil ? 1 : 0;
  return out;
}
const one = new Float64Array(8);
// (i: the tile's place in the window, row by row)
function paintTile(i) {
  const x = (i % N) + GX0, z = ((i / N) | 0) + GZ0, [X0, Z0, BW] = B, bi = (z - Z0) * BW + x - X0, { look, soil: earth, worn, stone, M } = maps, FM = BW * TRAIL, fx = (x - X0) * TRAIL, fz = (z - Z0) * TRAIL, wxl = x - GX0, wzl = z - GZ0;
  const t = tileLook(bi, x, z, one);
  look[i * 3] = t[0]; look[i * 3 + 1] = t[1]; look[i * 3 + 2] = t[2];
  earth[i * 4] = t[3]; earth[i * 4 + 1] = t[4]; earth[i * 4 + 2] = t[5]; earth[i * 4 + 3] = t[6];
  // Footprints tell on open grass, slowly: a few passes leave no mark, a dozen or two a line of bent grass, sixty or
  // so a bare path (0 to 100 here, over TROD[0]..BARE[1]). Where stone has been laid, which kind.
  const open = t[7] === 1;
  for (let q = 0; q < TRAIL; q++) for (let n = 0, j = (wzl * TRAIL + q) * M + wxl * TRAIL, f = (fz + q) * FM + fx; n < TRAIL; n++, j++, f++) { worn[j] = open ? 100 * clamp((L.trail[f] - TROD[0]) / FOOT) : 0; const lv = open ? L.paved[f] : 0; stone[j] = lv; if (lv) maps.laid = true; }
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
// A changed tile of the box (its index there) as a tile of the window, or -1 (then its piece is noted for beyond.js)
function inWin(bi) {
  const [X0, Z0, BW] = B, x = (bi % BW) + X0, z = ((bi / BW) | 0) + Z0;
  if (x >= GX0 && z >= GZ0 && x < GX0 + N && z < GZ0 + N) return (z - GZ0) * N + x - GX0;
  const cx = Math.floor(x / CH), cz = Math.floor(z / CH); outside.set(`${cx},${cz}`, [cx, cz]); return -1;
}
// Where the window should lie: the whole box while it is the valley; else the N tiles about the middle of the picture, on
// whole pieces, kept inside the box. Moved (or the box grown): the window is laid there and painted afresh.
function anchor() {
  // (the same box is the same ground, whichever copy of the world holds it: a run ahead hands the page a new one each
  // moment, ahead.js, and its changed tiles come with it in sim.dirty)
  const b = boxOf(S), [X0, Z0, BW, BH] = b, same = Bk === b.join(); let x0 = X0, z0 = Z0;
  if (BW > N || BH > N) {
    const fx = sx(stage.focus.x), fz = sx(stage.focus.z), at = (f, lo, span, now) => {
      if (span <= N) return lo;
      if (same && Math.abs(f - (now + N / 2)) < CH * 1.5) return now;          // (a piece and a half off its middle before it follows)
      return Math.max(lo, Math.min(lo + span - N, Math.round((f - N / 2) / CH) * CH));
    };
    x0 = at(fx, X0, BW, GX0); z0 = at(fz, Z0, BH, GZ0);
  }
  if (same && x0 === GX0 && z0 === GZ0) return false;
  const moved = B !== null; B = b; Bk = b.join(); GX0 = x0; GZ0 = z0;
  if (ground) { ground.object.position.set(wx(GX0 + N / 2), 0, wx(GZ0 + N / 2)); ground.uniforms.uBounds.value.set(wx(GX0), wx(GZ0), N, N); }
  return moved;
}
export function paintAll() {
  anchor();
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
  if (anchor()) { sim.dirty.clear(); return paintAll(); }
  const dirty = sim.dirty; if (!dirty.size) return;
  // a long stretch of time went by: do the lot, but not every frame, nor (on a machine where it is slow) for more than an
  // eighth of the time
  if (dirty.size > 500) { if ((time - paintedAll < 0.4 && time >= paintedAll) || performance.now() - paintedAt < 8 * paintCost) return; dirty.clear(); return paintAll(); }
  const { blocks, nb, mask, tint } = maps; let marked = 0; fieldsNow();
  for (const bi of dirty) {
    const i = inWin(bi); if (i < 0) continue;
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
  if (anchor()) { sweep = -1; sim.dirty.clear(); return paintAll(); }
  const dirty = sim.dirty, { blocks, nb, mask, tint } = maps, t0 = performance.now(), more = () => performance.now() - t0 < budget;
  if (sweep < 0 && dirty.size > 500) { if (time - paintedAll < 0.4 && time >= paintedAll) return; sweep = 0; dirty.clear(); fieldsNow(); }
  if (sweep >= 0) {
    do { for (let i = sweep * N, e = i + N; i < e; i++) paintTile(i); } while (++sweep < N && more());
    if (sweep < N) return;
    sweep = -1; blocks.fill(1); paintedAll = time;
  }
  if (dirty.size && dirty.size <= 500) {
    fieldsNow(); let k = 0;
    for (const bi of dirty) {
      dirty.delete(bi); const i = inWin(bi); if (i < 0) continue;
      paintTile(i); const x = i % N, z = (i / N) | 0;
      for (let v = Math.max(0, ((z - 1) / BLOCK) | 0), ve = Math.min(nb - 1, ((z + 1) / BLOCK) | 0); v <= ve; v++) for (let u = Math.max(0, ((x - 1) / BLOCK) | 0), ue = Math.min(nb - 1, ((x + 1) / BLOCK) | 0); u <= ue; u++) blocks[v * nb + u] = 1;
      if ((++k & 31) === 0 && !more()) return;
    }
  }
  const bv = Math.max(0, Math.min(nb - 1, Math.floor((sx(stage.focus.z) - GZ0) / BLOCK))); let ran = false;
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
  if (!ground) { maps = makeMaps(); ground = createGround(stage, { size: N, mask: maps.mask, tint: maps.tint, blades: BLADES[0], flowers: FLOWERS, soil: '#3a2f2a', soft: 1 }); ground.object.renderOrder = -2; stage.scene.add(ground.object); B = null; anchor(); }      // first: the far half of the ring is laid on it before anything stands there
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
// (What a tap on the ground says of the path underfoot is the teller's since build 37: demo/saga/tell/lines.js.)
export function installPage() {
  frame(100, 'ground', groundStep);
}
