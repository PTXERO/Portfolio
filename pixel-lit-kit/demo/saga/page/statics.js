// Emberwick Saga, the page: what stands still (moved from demo/saga.js). Trees, bushes, rocks and reeds, buildings and
// what is heaped at them, the villages' stores, logs, carcasses, bodies, graves, fires, lamps and the cart: made when they
// come into view, dropped when they leave or change; a tree felled tipping over; a tree thinned to show who is behind
// it; and what a tap on a grave finds and on a lamp, a tree or a bush says.
import { sim, S, N, tix, stage, ground2, look, K, frames, state, view, wx, sx, village, frame, STATIC } from './hub.js?b=72';
import { landOf, CH, pieceOf, pieceBox } from '../land.js?b=72';
import { farTrees, tentWear } from '../far.js?b=72';
import { HELPS, YEAR, SEASON } from '../sim.js?b=72';
import { needBy, stepsOf } from '../build.js?b=72';
import { roofAge, MOSSY } from '../roofs.js?b=72';
import { PILE, pileAt, yardSpot } from '../work.js?b=72';
import * as P from './props.js?b=72';
import * as G from './stages.js?b=72';
import { sprites, sheets, sheet, place, kill, shadow, shadowPose, prop, making } from './sheets.js?b=72';
import { frac, bedsCut, bedsTilled } from './groundview.js?b=72';
import { snow, snowFell, setTurning } from './weatherview.js?b=72';

export const VCOL = ['#c9453d', '#4b80c2', '#e2a232', '#4f7d44', '#8b60b2', '#c9762e'], ROOF = ['#7c6845', '#726042', '#84714e', '#6b6547', '#776345', '#806d4a'], CANVAS = ['#8c7a5a', '#836656', '#6c7766'];
// (build 57) A hut wears the roof its household chose (roofs.js): 0 thatch, 1 thatch two years old and more, greyed and
// mossy, 2 split shingles (stages.js HOUSE: with its door's paint and shutters). Up to three hut sheets to a shape and
// village. While a roof is being done again (b.re), from the moment the old one is half off the hut shows the new one
// going on (reroofFrame), in the look of the roof to come.
const roofOf = (b, re = b.re && (b.re.step > 0 || reFrac(b) >= 0.5)) => (b.kind !== 'hut' ? -1 : re ? (b.re.roof === 'shingle' ? 2 : 0) : b.roof === 'shingle' ? 2 : b.rw && roofAge(b, S.t) >= MOSSY ? 1 : 0);
const reFrac = (b) => Math.min(1, b.re.work / stepsOf(b.re)[b.re.step][1]);
// The frame of a hut being roofed again: whole while the old roof is less than half off; then its rafters bare (the frame
// with the roof's step not begun), and then the new roof half on, as the hut was when it went up.
const reroofFrame = (b, model) => (b.re.step === 0 ? (reFrac(b) < 0.5 ? model.frameOf(model.steps) : model.frameOf(5, 0)) : model.frameOf(5, reFrac(b)));
export const frameNow = (b, model) => (b.re ? reroofFrame(b, model) : model.frameOf(b.step, frac(b)));
const level = (n, steps) => { let f = -1; for (const s of steps) if (n >= s) f++; return f; };       // which frame of a pile: -1 is nothing there
const show = (s, f) => { s.off = f < 0; if (f >= 0) s.frame(f); };
// How a finished building looks tonight (build 25): a hut's windows and doorway lit while somebody of its household old
// enough to tend a rushlight (7) is inside and awake after dark (a baby awake beside its sleeping parents lights
// nothing); snow on the roof once snow has fallen and while the ground lies white (weatherview's snowFell: snow since the
// last thaw; and its snow at 0.45 of its depth or more: it lies at 0.62 when the weather is below freezing, 0.3 in a cold
// spell, none in summer). A dry frost whitens the ground and not the roofs: no snow has fallen on them. Nothing here
// burns a fire of its own, so nothing here smokes: the hearth's flame and the fires on the ground are drawn where the sim
// has them, as build 24 draws them.
// (build 69) A settlement's great roof (its hall, net loft or shearing barn) shows its doorway warm after dark while
// somebody old enough to tend a light sits awake under it, and snow on its roof as any roof.
const ROOFED = { hall: 1, loft: 1, barn: 1 };
const LOOKS = { hut: 1, store: 1, smithy: 1, loom: 1, well: 1, tower: 1, shrine: 1, monument: 1, hall: 1, loft: 1, barn: 1, cellar: 1, mootring: 1 }, DUSK = 0.4, WHITE = 0.45;      // (build 62: snow on the shrine's stones and the standing stone's top too)
export const lookOf = (b, night, awake, snowy) => (b.prog < 1 || b.re || !LOOKS[b.kind] ? '' : ((b.kind === 'hut' || ROOFED[b.kind]) && night && awake.has(b.id) ? 'lit' : '') + (snowy ? 'snow' : ''));
const roofs = new Set();
export function awakeIn(people, out = new Set()) { out.clear(); roofs.clear(); for (const v of S.villages) if (v.lvW2) roofs.add(v.lvW2); for (const p of people) if (p.in && (p.in === p.home || roofs.has(p.in)) && !p.asleep && !p.gone && p.age >= HELPS) out.add(p.in); return out; }
export const roofsWhite = () => snowFell && snow >= WHITE;
const awake = new Set(), dressed = new Set();                                              // (dressed: the entries showing a look)
// Its shadow is the building's own (the light passes a window, and a hand's depth of snow throws none worth the drawing):
// the look's frame, shut or open, poses the building's caster as the building's own sheet would.
export const lookPose = (sh) => sh.lookPose || (sh.lookPose = ((pose, m, n) => pose && ((o, t) => pose(o, (Math.round(t * 2) % 2 && m.openFrame >= 0 ? m.openFrame : 2 * m.steps) / n)))(shadowPose(sh), sh.model, sh.frames));
// The building's own sheet's name, and its look's sheet (made now, whole, if it is not there: for test/page/HL.cjs).
// (build 62: a tent of the second land wears: sagging, patched, worn through; far.js tentWear. A tent of the first land
// is drawn as it always was.)
const wearOf = (b) => (b.kind === 'tent' && (S.gen || 1) >= 2 && b.prog >= 1 ? Math.min(3, tentWear(b, S.t)) : 0);
export const sheetName = (b) => { const v = village(b.v), col = v ? v.color : 0; return `B${b.kind}${b.kind === 'hut' ? `${b.var}:${col}h${roofOf(b)}` : b.kind === 'tent' ? `${b.var}${wearOf(b) ? `w${wearOf(b)}` : ''}` : ''}`; };
const optOf = (b) => { const v = village(b.v), col = v ? v.color : 0; return b.kind === 'hut' ? { variant: b.var, roof: ROOF[col], house: roofOf(b) } : b.kind === 'tent' ? { color: CANVAS[b.var], wear: wearOf(b) } : {}; };
const makeLook = (b, want) => () => G.houseLook(G.makeBuilding(b.kind, { ...optOf(b), lit: want.startsWith('lit'), snow: want.endsWith('snow') }));
export const lookSheet = (b, want) => sheet(`${sheetName(b)}|${want}`, makeLook(b, want), 1);
// The look is a sheet of the building alone in it (stages.js houseLook: two frames, shut and open, to a hut's sixteen),
// shown in place of the building's own and given back when the look goes. On Full a look not yet drawn is drawn at once,
// as every sheet is; on a lighter step only while the sync's budget holds and the frame has not used its share (look.js
// bakeShare), a few tiles a frame as any sheet is. Meanwhile the house stays as it was, unless what it shows is no longer
// so (a window lit where nobody is awake now, snow on its roof after the thaw): then it is given its own sheet back at
// once, and the look wanted when it is drawn.
const untrue = (was, want) => (was.startsWith('lit') && !want.startsWith('lit')) || (was.endsWith('snow') && !want.endsWith('snow'));
const undress = (sp, e) => { sp.use(e.own, sp.pose0); sp.base = null; e.look = ''; dressed.delete(e); };
function dress(sp, e, b, want, budget, t0) {
  const was = e.look || ''; if (was === want) return;
  if (!want) return undress(sp, e);
  let vs = sheets.get(`${sheetName(b)}|${want}`);
  if (!vs) {
    const now = performance.now(); if (e.own.pending || now - t0 > budget || now - view.frameT0 > K.bakeShare * look.state.goal) { if (untrue(was, want)) undress(sp, e); return; }
    vs = budget === Infinity ? lookSheet(b, want) : making(() => lookSheet(b, want));
  }
  if (vs.pending) { if (untrue(was, want)) undress(sp, e); return; }
  sp.use(vs, lookPose(e.own)); sp.base = e.own; e.look = want; dressed.add(e);
}
// Whether a look shown is no longer so, to be put right on this frame and not left till the sync comes round (every 14th
// frame, or 6th): a window lit where the household has all gone to sleep, or the night is over; snow on a roof after the
// thaw. Only the buildings showing a look are looked at, and the people only while a window shows lit at night.
const awakeNow = new Set();
function stale() {
  if (!dressed.size) return false;
  const snowy = roofsWhite(); let lit = false;
  for (const e of dressed) { if (e.gone) { dressed.delete(e); continue; } if (!snowy && e.look.endsWith('snow')) return true; if (e.look.startsWith('lit')) lit = true; }
  if (!lit) return false; if (!(view.dark > DUSK)) return true;
  awakeIn(S.people, awakeNow); for (const e of dressed) if (e.look.startsWith('lit') && !awakeNow.has(e.b.id)) return true;
  return false;
}

// How each kind of plant sways: how many texels its top leans in a gust of a breeze, how it bends (curve: higher keeps the
// lower part stiffer), how fast it sways between gusts. Trunks hardly move and crowns more; saplings flick and grown trees
// roll; a pine is stiff low down and whippy at the top; bare winter boughs and dead wood give little. Reeds and corn bend
// most for their size. Stumps, logs and everything built stand still.
const TREE_SWAY = [1.2, 1.8, 2.4], TREE_RATE = [4.9, 3.7, 3.1];
// (build 72) Which of its frames a living tree shows today. The year turns for every tree, but not on one day: each oak
// comes into leaf, turns colour and drops its leaves on days of its own (settled by its number: spread over the first
// weeks of spring, the weeks either side of the start of autumn, and the last weeks of autumn), so a wood goes over a
// little at a time. Snow is on the boughs only while snow lies (as on the roofs: roofsWhite); a bare oak without snow
// shows its twigs, a pine in a winter without snow is as dark as in autumn. For the eye only: the world is not asked.
export function treeFrame(pine, hash, yearPart, white) {
  const s = Math.floor(yearPart) % 4;
  if (pine) return white ? 3 : s === 3 ? 5 : s;
  const o = ((hash >>> 12) & 255) / 255, out = 0.03 + 0.2 * o, turn = 1.9 + 0.3 * o, fall = 2.7 + 0.28 * o;
  if (yearPart < out || yearPart >= fall) return white ? 3 : 5;
  return yearPart < 1 ? 0 : yearPart < turn ? 1 : 2;
}
export const swayTree = (s, pine, sz, f) => s.sway(TREE_SWAY[sz] * (pine ? 0.8 : 1) * (f === 4 ? 0.35 : f === 3 || f === 5 ? (pine ? 0.7 : 0.6) : 1), { curve: pine ? 2.5 : 2, rate: TREE_RATE[sz] });
const swayReeds = (s, f) => s.sway(f === 2 ? 2 : f === 1 ? 1.4 : 0, { curve: 1.5, rate: 4, height: s.sheet.top * (f === 2 ? 1 : 0.5) });
const BED_TALL = [0, 0, 0, 0, 0.5, 0.95, 1.05, 0];                                                // how tall the corn stands in each frame of a bed
const swayBed = (s, f) => s.sway(f === 4 ? 1 : f === 5 ? 1.3 : f === 6 ? 1.5 : 0, { curve: 1.5, rate: 4.3, band: f === 5 || f === 6 ? 0.22 : 0, height: (BED_TALL[f] || 0) * stage.up.y / stage.texel });

// Things that stand still: made when they come into view, dropped when they leave or change.
export const statics = new Map(), falling = [], hidden = new Map(), lampsShown = []; let stamp = 0, woods = [];
// (build 72) the oaks in view that stand in autumn leaf: where the leaves on the wind come from (weatherview.js)
export const turning = () => woods.filter((e) => e.leaf && !e.gone && e.tree);
setTurning(turning);
// Whether what stands in view is to be made again on the next frame (a building's step finished, the view moved on, a
// budget run out: demo/saga.js and this module set it).
export let resync = true;
// Fallen stars not yet come down in the picture (fx.js draws the fall): their lumps wait until they land (build 35).
export const unlanded = new Set();
export function setResync(v) { resync = v; }
// (Given a budget, as on a lighter picture step, what has come into view is made only while there is time for it: past
// `budget` ms the rest waits for the next frame, and nothing already standing is let go meanwhile; keep() then gives null.
// And a sheet that has never been drawn is drawn a few tiles a frame, as a person's is (bakeBit), whatever uses it not
// shown until it is whole.)
// (build 53) The tiles in view, as a box [x0, z0, x1, z1] (the picture's turned rectangle, m tiles more each way).
function viewBox(m) {
  const r = stage.right, g = ground2, a = stage.width * stage.texel / 2 + m + 3, b = stage.height * stage.texel / 2 / Math.max(0.2, stage.back.y) + m + 6, ex = Math.abs(r.x) * a + Math.abs(g.x) * b, ez = Math.abs(r.z) * a + Math.abs(g.z) * b, cx = sx(stage.focus.x), cz = sx(stage.focus.z);
  return [cx - ex, cz - ez, cx + ex, cz + ez];
}
// The world's trees and nodes kept by the piece of land they stand on, made again when the lists change (a tree felled,
// grown or dead, a bush picked: C.treeRev); asked for by the pieces a box touches, in the world's own order.
let byPiece = null;
function nearOf(what, box) {
  const list = S[what], C = sim.C, rev = C ? C.treeRev : 0;
  if (!byPiece || byPiece.S !== S || byPiece.rev !== rev || byPiece.trees !== S.trees || byPiece.nodes !== S.nodes || byPiece.nt !== S.trees.length || byPiece.nn !== S.nodes.length) {
    byPiece = { S, rev, trees: S.trees, nodes: S.nodes, nt: S.trees.length, nn: S.nodes.length, n: Math.ceil(N / CH), map: { trees: new Map(), nodes: new Map() } };
    for (const w of ['trees', 'nodes']) { const m = byPiece.map[w]; S[w].forEach((o, i) => { const k = pieceOf(o.x) * 4096 + pieceOf(o.z); let a = m.get(k); if (!a) m.set(k, (a = [])); a.push(i); }); }
  }
  const m = byPiece.map[what], out = [];
  for (let cz = pieceOf(box[1]); cz <= pieceOf(box[3]); cz++) for (let cx = pieceOf(box[0]); cx <= pieceOf(box[2]); cx++) { const a = m.get(cx * 4096 + cz); if (a) for (const i of a) out.push(i); }
  out.sort((a, b) => a - b);
  return out.map((i) => list[i]);
}
// The pieces of land past the valley's rim that a box touches, worked out from position alone (land.js landOf).
let land = null;
export const landNow = () => (land && land.seed === S.seed && land.N === N && land.gen === (S.gen || 1) ? land : (land = landOf(S.seed, N, S.gen || 1)));
function farPieces(box) {
  const L = landNow(), out = [];
  // (build 67: past the land's box, which grows with the land lived on: inside it the world's own trees stand, nearOf)
  const [a, b, w, h] = pieceBox(S);
  for (let cz = pieceOf(box[1]); cz <= pieceOf(box[3]); cz++) for (let cx = pieceOf(box[0]); cx <= pieceOf(box[2]); cx++) if (cx < a || cz < b || cx >= a + w || cz >= b + h) out.push(farGrown(L.piece(cx, cz)));
  return out;
}
// (a piece's growth given numbers of its own, from where each stands, so that it keeps its look and its key)
function farGrown(p) {
  if (!p.grown) { const id = (o) => (Math.imul(Math.floor(o.x * 8) + 0x8000, 73856093) ^ Math.imul(Math.floor(o.z * 8) + 0x8000, 19349663)) >>> 1; for (const t of p.trees) t.id = id(t); for (const n of p.nodes) n.id = id(n); p.grown = true; }
  return p;
}
export function syncStatics(inView, budget = Infinity) {
  stamp++; const season = sim.calendar().season, t0 = performance.now(), yearPart = (S.t % YEAR) / SEASON, white = roofsWhite(), g2 = (S.gen || 1) >= 2;      // (build 72: a tree's own days, in a world of the second land; the first land's pictures are as they were)
  const keep = (key, make, update) => { let e = statics.get(key); if (!e) { if (performance.now() - t0 > budget) { resync = true; return null; } e = { sprites: budget === Infinity ? make() : making(make) }; statics.set(key, e); } e.stamp = stamp; if (update) update(e.sprites, e); return e; };
  // (build 53: what grows is asked for by the pieces of land in view, not looked for among everything in the world; and
  // past the valley's rim the land's own first growth is drawn, worked out from position alone, land.js)
  const box = viewBox(8), tree = (t, key) => {
    if (t.stump) { keep(`${key}:s`, () => [prop('stump', P.makeStump, t.x, t.z, 1)]); return; }
    // which of its kind a tree is, and which way it is turned, is settled by its number: two shapes from four sides each
    const sz = t.age < 10 ? 0 : t.age < 30 ? 1 : 2, kind = t.kind ? 'oak' : 'pine', hash = Math.imul(t.id, 0x9e3779b1) >>> 0, look = (hash >>> 20) & 7, v = look >> 2;
    const e = keep(`${key}:${sz}`, () => {
      const s = prop(`tree${kind}${sz}${v}`, () => P.makeTree(kind, sz, v + 1), t.x, t.z).row(look & 3), bright = 0.9 + ((hash >>> 8) & 255) / 255 * 0.2, warm = (((hash >>> 3) & 31) / 31 - 0.5) * 0.14;
      s.tint.setRGB(bright * (1 + warm), bright, bright * (1 - warm)); return [s];                      // its own green: a little paler or deeper, warmer or cooler
    }, (s, e0) => { const f = t.dead ? 4 : g2 ? treeFrame(kind === 'pine', hash, yearPart, white) : season; e0.leaf = g2 && f === 2 && sz > 0; swayTree(s[0].frame(f), kind === 'pine', sz, f); });
    if (e && sz && !t.dead && !e.tree) { e.tree = [wx(t.x), wx(t.z), sz === 2 ? 1.7 : 1.0, sz === 2 ? 5.2 : 3.2]; e.fade = 0; e.fadeTo = 0; woods.push(e); }
  };
  const node = (n, key) => {
    if (n.type === 'reed') { keep(key, () => [prop(`reed${n.id % 3}`, () => G.makeReeds(n.id % 3 + 1), n.x, n.z, 1).frame(2)], (s) => { const f = n.n < 1 ? 0 : n.n < n.max * 0.6 ? 1 : 2; swayReeds(s[0].frame(f), f); }); return; }
    if (n.star && unlanded.size && unlanded.has(`${n.x},${n.z}`)) return;
    const full = n.type === 'bush' ? (n.n >= 2 ? 1 : 0) : 0;
    keep(`${key}:${full}:${n.dug || 0}`, () => [n.star ? prop(`star${n.dug || 0}`, () => P.makeStar(n.dug || 0), n.x, n.z, 4, { glow: 2.2 }) : n.type === 'bush' ? prop('bush', () => P.makeBush(1), n.x, n.z).row(n.id % 4).frame(full).sway(1, { rate: 5 }) : n.type === 'ore' ? prop(`ore${n.id % 2}`, () => P.makeOre(n.id % 2 + 1), n.x, n.z).row(n.id % 4) : prop(`rock${n.id % 3}`, () => P.makeRock(n.id % 3 + 1), n.x, n.z).row(n.id % 4)]);
  };
  for (const t of nearOf('trees', box)) { if (inView(t.x, t.z, 5)) tree(t, `t${t.id}`); }
  for (const n of nearOf('nodes', box)) { if (inView(n.x, n.z, 3)) node(n, `n${n.id}`); }
  for (const p of farPieces(box)) {
    // (build 60: what was felled there stands as a stump, then grows again: far.js farTrees, from the piece's record)
    const rec = S.far && S.far.pc && S.far.pc[`${p.cx},${p.cz}`];
    if (rec && rec.cut.length) { const now = farTrees(S, p, rec); p.trees.forEach((t, i) => { if (!inView(t.x, t.z, 5)) return; const f = now[i]; if (!f.cut) { tree(t, `F${t.id}`); return; } tree({ id: t.id, x: t.x, z: t.z, kind: t.kind, age: f.age, stump: f.age <= 0 ? 1 : 0 }, `F${t.id}`); }); }
    else for (const t of p.trees) if (inView(t.x, t.z, 5)) tree(t, `F${t.id}`);
    for (const n of p.nodes) if (inView(n.x, n.z, 3)) node(n, `F${n.id}`);
  }
  const night = view.dark > DUSK, snowy = roofsWhite(); if (night) awakeIn(S.people, awake); else awake.clear();
  for (const b of S.buildings) {
    const cx = b.x + b.w / 2, cz = b.z + b.d / 2; if (!inView(cx, cz, 5)) continue; const v = village(b.v), col = v ? v.color : 0, done = b.prog >= 1;
    if (b.kind === 'field') {
      // one sprite to a bed: lifted turf, tilled, sown, growing, ripe, reaped
      const beds = b.w * b.d, cut = bedsCut(b), tilled = bedsTilled(b), sig = `${cut}|${tilled}`; if (!cut) continue;
      const e = keep(`b${b.id}`, () => Array.from({ length: beds }, (_, i) => prop('bed', G.makeBed, b.x + (i % b.w) + 0.5, b.z + Math.floor(i / b.w) + 0.5, 1, { noShadow: true })), (s) => {
        const g = b.grow || 0, growing = g < 0.1 ? 2 : g < 0.3 ? 3 : g < 0.6 ? 4 : 5;
        for (let i = 0; i < beds; i++) { const f = i >= cut ? -1 : !done ? (i < tilled ? 1 : 0) : b.stage === 'grow' ? growing : b.stage === 'ripe' ? (i < b.reaped ? 7 : 6) : b.stage === 'stubble' ? 7 : i < b.sown ? 2 : 1; show(s[i], f); swayBed(s[i], f); }
      });
      if (e && e.sig !== sig) { e.sig = sig; for (let i = 0; i < beds; i++) sim.dirty.add(tix(b.x + (i % b.w), b.z + Math.floor(i / b.w))); }     // the soil under it has changed too
      const stooks = Math.min(beds, Math.ceil((b.sheaves || 0) / 6));
      if (stooks > 0) keep(`b${b.id}:k`, () => Array.from({ length: beds }, (_, i) => prop('stook', G.makeStook, b.x + (i % b.w) + 0.55, b.z + Math.floor(i / b.w) + 0.45, 1)), (s) => { for (let i = 0; i < beds; i++) show(s[i], i < stooks ? Math.min(2, Math.ceil(b.sheaves - 6 * i) - 1) : -1); });
      continue;
    }
    // (build 72) a ruin: the building it was with its roof gone (the frame of its walls standing), weathered grey-green,
    // and a few fallen stones at its foot
    if (b.kind === 'ruin') {
      const was = { ...b, kind: b.was }, n = stepsOf(b.was).length, at = Math.max(1, Math.ceil(n * 0.55));
      keep(`b${b.id}:ruin`, () => { const sh = sheet(sheetName(was), () => G.makeBuilding(b.was, optOf(was)), 1), pose = shadowPose(sh); const s = place(sh, cx, cz, { caster: shadow(sh), casterPose: pose }); s.pose0 = pose; s.frame(sh.model.frameOf(at, 0)); s.tint.setRGB(0.6, 0.68, 0.58); return [s, prop('pilestone', () => G.makePile('stone'), b.x + 0.3, b.z + b.d + 0.2, 1)]; }, (s) => show(s[1], 1));
      continue;
    }
    const kind = b.kind, def = G.BUILDING[kind];
    // (build 54) a bridge: one sprite to a tile of the water it spans, all at the same step of the work, turned to run its way
    if (kind === 'bridge') keep(`b${b.id}`, () => Array.from({ length: b.w * b.d }, (_, i) => prop('bridge', () => G.makeBuilding('bridge'), b.x + (b.var ? 0 : i) + 0.5, b.z + (b.var ? i : 0) + 0.5, 4).row(b.var ? 1 : 0)), (s) => { const f = s[0].sheet.model.frameOf(b.step, frac(b)); for (const x of s) x.frame(f); });
    // (build 57: a hut is kept by its sheet's name too, so that a roof done again, or greyed with the years, is made anew)
    else keep(kind === 'hut' ? `b${b.id}:${sheetName(b)}` : `b${b.id}`, () => { const sh = sheet(sheetName(b), () => G.makeBuilding(kind, optOf(b)), 1), pose = shadowPose(sh); const s = place(sh, cx, cz, { caster: shadow(sh), casterPose: pose, glow: def.glow ?? 1.5 }); s.pose0 = pose; s.frame(frameNow(b, sh.model)); return [s]; }, (s, e) => { e.b = b; e.own ||= s[0].sheet; if (LOOKS[kind]) dress(s[0], e, b, lookOf(b, night, awake, snowy), budget, t0); });
    if (!done || b.re) {
      // what has been carried to the site and not yet built in (a roof being done again: what is carried for it)
      const o = b.re || b, used = o.step > 0 ? needBy(o, o.step - 1) : {}, to = pileAt(b), left = (res) => Math.max(0, (o.got[res] || 0) - (used[res] || 0));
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
  // and the kinds later page modules register (hub.registerStatic), keyed apart from these
  for (const [kind, r] of STATIC) for (const o of r.each(S)) { const [x, z] = r.place(o); if (inView(x, z, 3)) keep(`+${kind}:${r.key(o)}`, () => { const [k, make] = r.make(o); return [prop(k, make, x, z, r.dirs ?? 4, r.opts || {})]; }, r.frame ? (s) => show(s[0], r.frame(o)) : null); }
  for (const [k, e] of statics) if (e.stamp !== stamp) { for (const s of e.sprites) kill(s); statics.delete(k); e.gone = true; }
  woods = woods.filter((e) => !e.gone);
}
// A tree has just been cut through: the standing tree tips over where it stood, and only then is the trunk on the ground.
export function fell(f) {
  for (const [k, e] of statics) {
    if (!k.startsWith(`t${f.fell}:`) || k.endsWith(':s')) continue; statics.delete(k); e.gone = true;
    if (state.rate > 20 || state.skip) { for (const s of e.sprites) kill(s); return; }
    const key = `${(f.x + f.dir * 1.25).toFixed(2)},${(f.z + 0.05).toFixed(2)}`;
    hidden.set(key, 1); falling.push({ s: e.sprites[0].sway(0), t: 0, thin: e.fade || 0, to: Math.atan2(-stage.right.x * f.dir, stage.up.x * f.dir), key }); return;
  }
}
const FALL = 2.1;                                                                        // seconds a cut tree takes to come down
function fallen() {
  const { adv, fast } = view;
  for (let i = falling.length - 1; i >= 0; i--) {
    const f = falling[i]; f.t += adv; const k = Math.min(1, f.t / FALL);
    f.s.fade(f.thin * Math.max(0, 1 - f.t / 0.3));                                           // if it had been thinned to show the cutter, it comes back whole as it goes
    f.s.roll(f.to * (k < 0.92 ? (k / 0.92) ** 2.4 : 1 - 0.035 * Math.sin((k - 0.92) / 0.08 * Math.PI)));        // slow, then all at once, then a bounce
    if (k >= 1 || fast) { kill(f.s); hidden.delete(f.key); falling.splice(i, 1); resync = true; }
  }
}
function sync() {
  const { rate, whole, starting, inRect } = view;
  if (resync || frames % (rate > 30 ? 6 : 14) === 1 || stale()) { resync = false; syncStatics((x, z, m) => inRect(wx(x), wx(z), m + 3), whole ? Infinity : starting ? 150 : 0.5 * look.state.goal); }
  for (const s of sprites) s.object.visible = !s.off && !s.sheet.pending && inRect(s.position.x, s.position.z, 4);
}
function thin() {
  const { dt, shownFolk } = view;
  // a tree standing between you and somebody thins to a lattice, so that nobody works unseen
  const sinP = stage.back.y, cosP = Math.sqrt(1 - sinP * sinP);
  for (const w of woods) {
    if (w.gone) continue;
    const [tx, tz, r, H] = w.tree; let hide = 0;
    for (const e of shownFolk) { const dx = tx - wx(e.x), dz = tz - wx(e.z), b = dx * ground2.x + dz * ground2.z; if (b <= 0.05 || b * sinP > H * cosP) continue; if (Math.abs(dx * stage.right.x + dz * stage.right.z) < r + 0.35 && b * sinP + 1.5 > 0.3 * H * cosP) { hide = 0.75; break; } }
    w.fadeTo = hide; if (w.fade !== hide) { w.fade += (hide - w.fade) * Math.min(1, dt * 7); if (Math.abs(w.fade - hide) < 0.02) w.fade = hide; w.sprites[0].fade(w.fade); }
  }
}
// Another world bound (demo/saga.js bind): nothing of this one stands any more.
export function clearStatics() {
  for (const [, e] of statics) for (const s of e.sprites) kill(s); statics.clear(); woods = []; dressed.clear();
  for (const f of falling) kill(f.s); falling.length = 0; hidden.clear();
}
// (What a tap on a grave, a lamp, a tree or a bush finds and says is the teller's since build 37: demo/saga/tell/lines.js.)
export function installPage() {
  frame(40, 'falling', fallen); frame(44, 'sync', sync); frame(52, 'woods', thin);
}
