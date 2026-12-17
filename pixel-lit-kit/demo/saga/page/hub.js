// Emberwick Saga: the page's hub. What the page's modules share, and how one joins the picture.
// Shared: the world being shown (sim, S, L, N, HALF), the stage and its handles, the picture step (look, K), the page's
// own state, this frame's values (view) and the frame's clock (time, frames). They are live bindings: demo/saga.js sets
// them (setWorld when a world is bound, setStage once, setKnobs when the step changes, advance each frame) and every page
// module reads them as they are now. Nothing in page/ writes to the world: the sim is read, never changed.
// The registries: a kind of thing that stands still (registerStatic), a step of the frame (frame, in order), a light
// (light), what a tap on the ground finds (picker, in order: pick) and what a tap on anything else says (teller, in
// order: tell), and the height of the ground (groundAt). Build 24's own steps, lights, pickers and tellers are
// registered here by the modules that hold them (camera, sheets, groundview, statics, houseview, folk, beasts, fx,
// weatherview: see manifest.js), in build 24's order.
// (No three.js here, and no objects of its: the page makes its objects in the order build 24 made them.)
// The shell (UI-0's core, shell.js): one for the page, handed here (setShell) so that every module registers its pickers,
// books and clock items into the same one. Since build 37 it holds no world: what a ref is, what a card says, what a book's
// page holds and what a tap finds are asked of the teller through the route (page/route.js), and the cards and books are
// registered in the teller's own shell, beside the simulation (demo/saga/tell.js). saga.html's is made by manifest.js,
// with the route's askNow; valley.html hands a small one of its own (bind, picker, pickAt) and its own askNow, and loads
// neither shell.js nor route.js for the picture.
export let UI = null;
let asker = () => null;
export function setShell(ui, ask) { UI = ui; asker = ask; }
export const askNow = (req) => asker(req);

// --- the world being shown, and what it is shown on -----------------------------------------------------------------
export let sim = null, S = null, L = null, N = 0, HALF = 0;
export let stage = null, cycle = null, ground2 = null, look = null, K = null;
export let time = 0, frames = 0;                                                  // seconds drawn (a tenth at most a frame), frames drawn
export const state = {};                                                          // the page's own: speed, who is chosen, the tool, pan and pinch, a skip, the markers (filled by demo/saga.js)
// This frame's values, written by the frame skeleton (demo/saga.js frame) before the steps run and read by them: when
// (now, ms), how far the picture moves (dt, adv: s), how fast things move on screen (tempo), the world's speed (rate, fast),
// whether sheets are drawn whole (whole), the calendar, sun and weather; the frame clock's own figures that the bakes
// keep to (frameT0, postMs, idleMs, backAt, starting, startEnd, owed, repayMs); and what the steps hand on to those after
// them (dark, snowing: the sky; who, hw, hh, inRect: the camera; shownFolk: the people; stepped, bakeMs, bakeEnd: the bakes).
export const view = {
  now: 0, dt: 0, adv: 0, tempo: 0, rate: 0, fast: false, whole: true, cal: null, sun: null, W: null,
  frameT0: 0, postMs: 0, idleMs: 0, backAt: -Infinity, starting: true, startEnd: -Infinity, owed: 0, repayMs: 0,
  dark: 0, snowing: 0, who: null, hw: 0, hh: 0, inRect: null, shownFolk: null, stepped: false, bakeMs: 0, bakeEnd: 0,
};
const WORLDS = [];
export function onWorld(fn) { WORLDS.push(fn); }                                   // (told each world shown: demo/saga.js binds its teller)
export function setWorld(next) { sim = next; S = sim.S; L = S.land; N = S.N; HALF = N / 2; for (const f of WORLDS) f(next); UI.bind({ seed: S.seed }); }
export function setStage(st) { stage = st; }
export function setHandles(sky, flat) { cycle = sky; ground2 = flat; }          // the day's sky; the camera's back along the ground
export function setLook(l) { look = l; }
export function setKnobs(k) { K = k; }
export function advance(dt) { time += dt; frames++; }

// --- small things everybody needs ------------------------------------------------------------------------------------
export const TAU = Math.PI * 2, clamp = (x) => Math.max(0, Math.min(1, x));
export const wx = (x) => x - HALF, sx = (x) => x + HALF;                          // tile to world, world to tile
// (build 67) the land's box of tiles (world.js boxOf: the valley's N by N until the land grows): a tile's place in it, by
// its metres, as the world's own arrays and sim.dirty count it; -1 outside
export const tix = (x, z) => { const b = S.land.box, X0 = b ? b[0] : 0, Z0 = b ? b[1] : 0, W = b ? b[2] : N, H = b ? b[3] : N, tx = Math.floor(x) - X0, tz = Math.floor(z) - Z0; return tx >= 0 && tz >= 0 && tx < W && tz < H ? tz * W + tx : -1; };
export const village = (id) => S.villages.find((u) => u.id === id);
export const VCOL = ['#c9453d', '#4b80c2', '#e2a232', '#4f7d44', '#8b60b2', '#c9762e'];        // a village's colour (v.color), on the map and in the books
export const hash = (i) => { let h = Math.imul(i, 374761393) ^ 668265263; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const years = (y) => { const m = Math.round(y * 12); return y < 1 / 12 ? 'newborn' : y < 1 ? `${m} month${m === 1 ? '' : 's'} old` : `${Math.floor(y)} year${Math.floor(y) === 1 ? '' : 's'} old`; };

// --- registries ------------------------------------------------------------------------------------------------------
const into = (list, entry) => { let i = list.length; while (i > 0 && list[i - 1].order > entry.order) i--; list.splice(i, 0, entry); return entry; };
export const FRAME = [], LIGHT = [], PICKER = [], TELLER = [], STATIC = new Map();
// A kind of thing that stands still, made when it comes into view and dropped when it leaves or changes (statics.js
// syncStatics walks build 24's kinds and then these): each(S) lists them; place(o) is where, [x, z] in tiles; key(o)
// names its look (a new key makes it anew); make(o) gives [sheet key, model maker] for the sheet it is drawn from, with
// `dirs` sides (4 unless said); frame(o), if given, the frame it shows each sync (-1: hidden).
export function registerStatic(kind, spec) { STATIC.set(kind, spec); }
// A step of the frame: fn(view), run in `order` (equal orders in the order they were registered). Build 24's steps:
// -5 news (news.js, build 35: the page's copy of the people and animals brought up to date from the simulation's messages),
// 0 cold (folk), 10 wind, 12 sky (weatherview), 20 focus (camera), 30 flash (folk), 31 sky's strokes taken up (fx, build
// 35), 32 lightning (weatherview), 40 falling, 44 sync (statics), 50 people (folk), 52 woods (statics), 54 bakes (folk),
// 60 doors (houseview), 70 animals (beasts), 72 bubbles (folk), 80 lights (houseview), 90 press (folk), 92 ring (fx),
// 93 a star's fall and a bloom (fx, build 35), 94 drops (weatherview), 100 ground (groundview); then demo/saga.js draws the picture, leaves its markers and redraws the card.
export function frame(order, name, fn) { return into(FRAME, { order, name, fn }); }
export function runFrame(v) { for (let i = 0; i < FRAME.length; i++) FRAME[i].fn(v); }
// A light: fn(view, add) adds [x, y, z, r, g, b, reach] (world units) for each it has lit this frame. Six shine at once,
// the nearest the middle of the view (houseview.js). Build 24's: hearths, fires, buildings that burn something, lamps.
export function light(name, fn) { LIGHT.push({ name, fn }); }
// What a tap on the ground at (x, z) (tiles, on the flat ground under the finger) finds: fn(x, z, s) -> a list of
// candidates [{ref, d, r?}], d their distance in tiles and r, if given, how near the finger must come in screen px (s is
// screen px per tile there; without r, the shell's touch box, 22 px). Kept in the shell (UI.picker), in `order`.
// pick(x, z, s) -> {ref, order, kind, also, all} or null: the lowest order wins, ties go to the nearer, then the lower ref;
// up to three others are Also (never the village, 85, or the ground, 90). The pick never reads how worth telling a thing is.
// The orders (ui.md 2.4): 10 person (folk), 12 gathering (cards: until conversations are records, the fire's centre gives
// the fire), 30 grave (statics), 35 animal (beasts), 36 lamp (statics), 38 fire (houseview), 45 building (houseview: a
// home and a field too, until their own pickers), 80 tree (statics: trees, stumps and bushes), 85 village (cards: its
// green). Then the tellers.
export function picker(order, kind, fn) { UI.picker(order, kind, fn); PICKER.push({ order, kind }); PICKER.sort((a, b) => a.order - b.order); }
export function pick(x, z, s = 1) { return UI.pickAt(x, z, s); }
// What a tap on something else says: build 24's, asked of the teller in its order (demo/saga/tell/lines.js tell: an
// animal, a lamp, a tree, a bush, the path); then fn(x, z) -> a line or null of the page's own, in `order`. Nothing
// found: the place's name (demo/saga.js).
export function teller(order, fn) { return into(TELLER, { order, fn }); }
export function tell(x, z) { const told = askNow({ q: 'tell', x, z }); if (told) return told; for (const t of TELLER) { const line = t.fn(x, z); if (line) return line; } return null; }
// The height of the ground at (x, z), in world units: flat (0) until the land has relief.
export let groundAt = (x, z) => 0;
export function setGroundAt(fn) { groundAt = fn; }
// The panel's context: demo/saga.js fills it and hands it to the panel through here, so that a page module can find it.
export let panelCtx = null;
export function panel(ctx) { panelCtx = ctx; return ctx; }
