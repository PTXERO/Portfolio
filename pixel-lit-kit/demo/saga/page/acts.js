// Emberwick Saga: what work looks like. Every action a person performs has a pose of its own, layered on
// the kit's character rig, and the tool or load that belongs to it is in the hands only while it is in use.
import * as THREE from 'three';

const TAU = Math.PI * 2, PI = Math.PI, FIST = 0.04, FRONT = [0, 0, 1];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;
const mix3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const WOOD = '#7a5a3c', PALE = '#b08a58', BARK = '#6b4a36', CUT = '#c9a877', IRON = '#aab2bd', DARK = '#5b6570', STONE = '#737b88';
const STRAW = '#c4a352', STRAW_DARK = '#8f7238', GRAIN = '#dcb548', SACK = '#b9a27a', SACK_DARK = '#8f7a56', LINEN = '#ded5bd', CLAY = '#a8684a', SOIL = '#5a4030', WATER = '#6fb0e0';
const part = (geometry, color, kind = 'matte') => { const m = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color })); m.userData.kind = kind; return m; };
const box = (w, h, d, color, kind) => part(new THREE.BoxGeometry(w, h, d), color, kind);
const cyl = (r0, r1, h, color, n = 7, kind) => part(new THREE.CylinderGeometry(r0, r1, h, n), color, kind);
const lying = (r0, r1, len, color, n = 7) => part(new THREE.CylinderGeometry(r0, r1, len, n).rotateX(PI / 2), color);      // along Z, r0 at the front
const lump = (r, color, sx = 1, sy = 1, sz = 1, detail = 0) => { const m = part(new THREE.IcosahedronGeometry(r, detail), color); m.scale.set(sx, sy, sz); return m; };
const shaft = (len, r = 0.035, color = WOOD, kind) => part(new THREE.CylinderGeometry(r, r, len, 5).translate(0, len / 2, 0), color, kind);
const at = (m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m; };
const set = (...kids) => { const g = new THREE.Group(); for (const k of kids) g.add(k); return g; };
const named = (g, parts) => { Object.assign(g.userData, parts); return g; };

// Everything that can be in a hand (R, L), on the body (C: the chest) or on the ground in front (G).
// Hand things are modelled along +Y from the butt, working edge toward +Z.
const THINGS = {
  axe: ['R', () => set(shaft(0.64), at(box(0.08, 0.2, 0.24, IRON, 'metal'), 0, 0.53, 0.12))],
  hatchet: ['R', () => set(shaft(0.38), at(box(0.07, 0.16, 0.2, IRON, 'metal'), 0, 0.3, 0.1))],
  saw: ['R', () => set(at(box(0.05, 0.05, 0.27, PALE), 0, 0, -0.085), at(box(0.05, 0.05, 0.27, PALE), 0, 0.66, -0.085), at(box(0.05, 0.7, 0.05, PALE), 0, 0.33, -0.2), at(box(0.035, 0.66, 0.08, IRON, 'metal'), 0, 0.33, 0.035))],
  pick: ['R', () => set(shaft(0.68), at(box(0.08, 0.09, 0.32, DARK, 'metal'), 0, 0.63, 0), at(box(0.06, 0.07, 0.16, IRON, 'metal'), 0, 0.6, 0.22, 0.35), at(box(0.06, 0.07, 0.16, IRON, 'metal'), 0, 0.6, -0.22, -0.35))],
  hammer: ['R', () => set(shaft(0.38), at(box(0.13, 0.13, 0.26, DARK, 'metal'), 0, 0.33, 0))],
  // (build 69) a rope's end for a team on the ropes, and a brand lifted burning from the fire
  rope: ['R', () => shaft(1.7, 0.02, '#cdb98a')],
  brand: ['R', () => set(shaft(0.5, 0.03, BARK), at(lump(0.05, '#ff6a2a', 1, 1.2, 1), 0, 0.5, 0), at(lump(0.075, '#ffb347', 0.9, 1.6, 0.9), 0, 0.6, 0), at(lump(0.04, '#fff0b0', 1, 1.4, 1), 0, 0.6, 0))],
  mallet: ['R', () => set(shaft(0.34), at(box(0.15, 0.15, 0.26, PALE), 0, 0.29, 0))],
  spade: ['R', () => { const clod = at(lump(0.085, SOIL, 1.2, 0.7, 1), 0, 0.9, 0.06); return named(set(shaft(0.8), at(box(0.15, 0.04, 0.045, WOOD), 0, 0.02, 0), at(box(0.19, 0.26, 0.035, IRON, 'metal'), 0, 0.9, 0), clod), { clod }); }],
  sickle: ['R', () => set(shaft(0.17), at(part(new THREE.TorusGeometry(0.16, 0.036, 4, 7, PI * 1.15), IRON, 'metal'), 0, 0.32, 0.01, 0, -PI / 2, -PI / 2))],
  flail: ['R', () => { const beater = set(at(shaft(0.28, 0.045, PALE), 0, 0.03, 0)); return named(set(shaft(0.6), at(beater, 0, 0.6, 0)), { beater }); }],
  rod: ['R', () => { const thread = part(new THREE.BoxGeometry(0.043, 1, 0.043).translate(0, -0.5, 0), '#c9ccd2'), float = box(0.09, 0.09, 0.09, '#d8443c'), line = set(thread, float); return named(set(shaft(0.85, 0.03, '#8f7448'), at(line, 0, 0.85, 0)), { line, thread, float }); }],
  spear: ['R', () => set(shaft(1.28, 0.03), at(part(new THREE.ConeGeometry(0.06, 0.24, 5), IRON, 'metal'), 0, 1.38, 0))],
  bucket: ['R', () => { const water = at(cyl(0.1, 0.1, 0.02, WATER), 0, 0.082, 0), splash = at(lump(0.1, WATER, 0.8, 2.4, 0.8), 0, -0.22, 0); return named(set(box(0.22, 0.022, 0.022, DARK), at(box(0.022, 0.1, 0.022, DARK), 0.105, 0.05, 0), at(box(0.022, 0.1, 0.022, DARK), -0.105, 0.05, 0), at(cyl(0.085, 0.115, 0.22, WOOD), 0, 0.2, 0), water, splash), { water, splash }); }],
  bread: ['R', () => set(at(box(0.13, 0.09, 0.1, '#c9954f'), 0, 0.03, 0.02))],
  ladle: ['R', () => set(shaft(0.44, 0.03, PALE), at(box(0.13, 0.07, 0.13, PALE), 0, 0.46, 0))],
  clay: ['R', () => set(at(lump(0.08, CLAY), 0, 0, 0.02))],
  seed: ['R', () => set(...[[0.05, 0.12, 0.1], [-0.06, 0.2, 0.16], [0.02, 0.3, 0.05], [-0.03, 0.4, 0.2], [0.08, 0.48, 0.12]].map(([x, y, z]) => at(box(0.035, 0.035, 0.035, '#f0dc8a'), x, y, z)))],
  straw: ['R', () => set(at(box(0.15, 0.36, 0.15, STRAW), 0, 0.18, 0), at(box(0.16, 0.05, 0.16, STRAW_DARK), 0, 0.18, 0))],
  chisel: ['L', () => set(shaft(0.28, 0.03, IRON, 'metal'))],
  // (build 57) a froe: a handle up from the fist and the long blade across its foot, laid on a bolt of oak and struck with the mallet
  froe: ['L', () => set(shaft(0.26, 0.03, PALE), at(box(0.03, 0.06, 0.38, IRON, 'metal'), 0, 0.27, 0.12))],
  shingle: ['L', () => set(at(box(0.13, 0.3, 0.025, PALE), 0, 0.12, 0.04), at(box(0.13, 0.04, 0.03, WOOD), 0, 0.25, 0.04))],
  // (build 65) the first works: a scythe for the hay, a pitchfork to lift it into the barn, a sack of corn tipped into the
  // granary's bins, a split fish hung by its tail on the smokehouse racks
  scythe: ['R', () => set(shaft(0.95, 0.03, PALE), at(box(0.12, 0.03, 0.03, PALE), 0, 0.5, 0.06), at(box(0.025, 0.05, 0.52, IRON, 'metal'), 0, 0.95, 0.24, 0.25))],
  fork: ['R', () => set(shaft(0.9, 0.03, PALE), at(box(0.16, 0.03, 0.03, IRON, 'metal'), 0, 0.9, 0), at(box(0.025, 0.2, 0.025, IRON, 'metal'), 0.065, 1.0, 0), at(box(0.025, 0.2, 0.025, IRON, 'metal'), -0.065, 1.0, 0), at(lump(0.13, STRAW, 1.4, 0.7, 1.2), 0, 1.1, 0.02))],
  grainsack: ['R', () => set(at(lump(0.17, SACK, 1, 1.4, 0.9, 1), 0, 0.12, 0.08), at(box(0.07, 0.07, 0.07, SACK_DARK), 0, 0.32, 0.08), at(box(0.05, 0.05, 0.05, GRAIN), 0, 0.36, 0.12))],
  fish: ['R', () => set(at(lump(0.07, '#9aa7b2', 0.7, 2.4, 0.4), 0, 0.12, 0.03), at(box(0.1, 0.05, 0.02, '#7d8a95'), 0, -0.05, 0.03))],
  tuft: ['R', () => set(at(lump(0.1, '#6f6247', 1, 1.5, 1), 0, 0.12, 0.02), at(lump(0.07, '#55503a', 1.3, 1, 1), 0.04, 0.22, 0))],
  bolt: ['G', (d) => { const k = 0.6 + 0.4 * Math.min(1.1, d.H), h = Math.max(0.15, (0.5 * d.H - 0.27 * k) / k);
    return at(set(at(cyl(0.15, 0.16, h, BARK), 0, h / 2, 0), at(cyl(0.135, 0.135, 0.012, CUT), 0, h + 0.004, 0), at(box(0.13, 0.025, 0.3, PALE), 0.24, 0.02, 0.05, 0, 0.4), at(box(0.13, 0.025, 0.3, PALE), 0.26, 0.05, 0.02, 0, 0.2, 0.05)), 0, 0, 0.42 * d.H); }],
  basket: ['L', () => set(at(box(0.022, 0.13, 0.022, SACK_DARK), 0.11, 0.06, 0), at(box(0.022, 0.13, 0.022, SACK_DARK), -0.11, 0.06, 0), box(0.24, 0.022, 0.022, SACK_DARK), at(cyl(0.12, 0.17, 0.18, '#a8804a'), 0, 0.2, 0), at(cyl(0.15, 0.15, 0.03, '#8a2f4a'), 0, 0.105, 0))],
  log: ['C', (d) => at(set(lying(0.09, 0.1, 0.95, BARK), at(lying(0.07, 0.07, 0.012, CUT), 0, 0, 0.478), at(lying(0.08, 0.08, 0.012, CUT), 0, 0, -0.478)), -(d.sx + 0.07), d.torsoH + 0.1, 0.04, 0.1)],
  stone: ['C', (d) => at(set(lump(0.17, STONE, 1.15, 0.85, 1)), 0, d.torsoH * 0.42, d.tr * 0.8 + 0.2)],
  sack: ['C', (d) => at(set(lump(0.2, SACK, 1.8, 0.85, 1, 1), at(box(0.09, 0.09, 0.09, SACK_DARK), -0.37, 0.03, 0.02)), 0, d.torsoH + 0.07, -(d.tr * 0.8 + 0.05), 0.2)],
  bundle: ['C', (d) => at(set(lying(0.12, 0.12, 0.66, STRAW, 8), at(lying(0.15, 0.12, 0.1, '#d8bc68', 8), 0, 0, 0.38), at(lying(0.12, 0.15, 0.1, '#d8bc68', 8), 0, 0, -0.38), at(lying(0.127, 0.127, 0.05, STRAW_DARK, 8), 0, 0, 0.17), at(lying(0.127, 0.127, 0.05, STRAW_DARK, 8), 0, 0, -0.17)), d.sx + 0.05, d.torsoH * 0.22, 0.06, -0.2)],
  baby: ['C', (d, model) => at(set(lump(0.1, LINEN, 1.7, 1, 1.05, 1), at(lump(0.085, model.spec.skin, 1, 1, 1, 1), 0.2, 0.035, 0), at(box(0.1, 0.04, 0.11, '#4a3526'), 0.23, 0.1, -0.01)), 0.01, d.torsoH * 0.5, d.tr * 0.8 + 0.11, 0, 0, 0.22)],
  body: ['C', (d) => {
    const front = at(set(at(cyl(0.12, 0.1, 0.6, LINEN), 0, -0.3, 0), at(cyl(0.125, 0.12, 0.05, SACK_DARK), 0, -0.2, 0), at(cyl(0.11, 0.105, 0.05, SACK_DARK), 0, -0.45, 0)), 0, 0, 0, -0.4);
    const back = at(set(at(cyl(0.13, 0.12, 0.5, LINEN), 0, -0.25, 0), at(lump(0.13, LINEN, 1, 1.1, 1, 1), 0, -0.56, 0), at(cyl(0.135, 0.13, 0.05, SACK_DARK), 0, -0.18, 0)), 0, 0, 0, 0.45);
    return at(set(lump(0.15, LINEN, 1, 0.9, 1.1, 1), front, back), -d.sx * 0.8, d.torsoH + 0.1, 0);
  }],
  pouch: ['C', (d) => at(set(box(0.17, 0.15, 0.1, SACK), at(box(0.035, d.torsoH * 1.05, 0.02, WOOD), -d.sx * 0.72, d.torsoH * 0.42, -0.02, 0, 0, 0.73)), d.sx * 0.7, 0.07, d.tr * 0.8 + 0.08)],
  sheaf: ['G', (d) => at(set(at(cyl(0.085, 0.11, 0.36, '#c9a23e'), 0, 0.18, 0), at(cyl(0.17, 0.085, 0.24, GRAIN), 0, 0.46, 0), at(cyl(0.095, 0.095, 0.05, STRAW_DARK), 0, 0.35, 0)), 0, 0, 0.4 * d.H)],
};

// name: [frames, seconds per loop at real speed (0: the frame follows the distance walked), tool, load]
export const ACTS = {
  chop: [4, 1.5, 'axe', null], limb: [4, 0.9, 'hatchet', null], buck: [4, 1.1, 'saw', null], mine: [4, 1.7, 'pick', null],
  hammer: [4, 0.8, 'hammer', null], dig: [4, 2.4, 'spade', null], weave: [4, 1.4, null, null], daub: [4, 1.8, 'clay', null],
  raise: [4, 2.4, null, null], thatch: [4, 2.2, 'straw', null], carve: [4, 0.9, 'mallet', null], sow: [4, 1.7, 'seed', null],
  reap: [4, 1.3, 'sickle', null], bind: [4, 1.8, null, 'sheaf'], thresh: [4, 1.5, 'flail', null], pick: [4, 1.7, 'basket', null],
  fish: [4, 4.2, 'rod', null], tend: [2, 1.4, null, null], drink: [2, 2.6, null, null], eat: [2, 1.8, 'bread', null],
  cook: [4, 1.7, 'ladle', null], throw: [4, 1.4, 'bucket', null], guard: [2, 5.0, 'spear', null], hunt: [2, 2.2, 'spear', null],
  fight: [4, 0.9, 'spear', null], warm: [2, 2.4, null, null], dance: [4, 1.0, null, null], pray: [2, 4.4, null, null],
  lift: [4, 2.6, null, null], rock: [2, 2.6, null, 'baby'], sit: [2, 5.0, null, null], sleep: [2, 4.0, null, null], tell: [4, 2.6, null, null],
  carry_log: [4, 0, null, 'log'], carry_stone: [4, 0, null, 'stone'], carry_sack: [4, 0, null, 'sack'], carry_bundle: [4, 0, null, 'bundle'],
  carry_bucket: [4, 0, null, 'bucket'], carry_baby: [4, 0, null, 'baby'], carry_body: [4, 0, null, 'body'],
  // (build 60) pulling a handcart or a sledge of logs: leaned into it, both hands back on the shafts
  carry_pull: [4, 0, null, null],
  // through a low door, played once from the first frame to the last (and backwards on the way out)
  duck: [6, 0, null, null], duck_baby: [6, 0, null, 'baby'],
  // a loop of -1 is no loop: the frames are spread once over however long the deed takes
  cast: [4, -1, 'spear', null],
  // The kit's own clips, given rows so that the table names every pose a card or a test can ask for: talking, cheering,
  // standing, walking (folk.js draws these four from the base sheet, frame for frame as before), and a hand laid on
  // something in front of them (a stone, a door, a shoulder), two held poses.
  talk: [2, 1.1, null, null], cheer: [2, 0.8, null, null], idle: [2, 1.8, null, null], walk: [4, 0, null, null], touch: [2, 1.6, null, null],
  // (build 72) talk at the fire, sitting: saying something with a hand lifted, nodding at what is said, a shrug
  say: [4, 1.6, null, null], nod: [4, 1.8, null, null], shrug: [4, 2.4, null, null],
  // (build 41) looking up at a storm gathering: the head back, a hand to the brow
  lookup: [2, 2.2, null, null],
  // (build 43) looking over new ground: stood square to it, a hand to the brow, the head turning slowly from one side to the other
  survey: [4, 3.2, null, null],
  // (build 57) roofing: splitting shingles from a bolt with froe and mallet, nailing them on overhead, tearing old thatch down
  split: [4, 1.3, 'mallet', 'bolt'], nail: [4, 0.8, 'hammer', null], strip: [4, 1.9, null, null],
  // (build 62) a tent: pegs driven in on one knee with a mallet; struck by pulling them up and rolling the canvas; patched
  // with a needle, the canvas held up close
  pitch: [4, 1.1, 'mallet', null], strike: [4, 2.0, null, null], sew: [4, 1.6, null, null],
  // (build 65) the first works: the first sack tipped into the granary's bins, fish hung on the smokehouse racks, hay mown
  // with the scythe, and forked into the barn
  pour: [4, 2.2, 'grainsack', null], hang: [4, 1.9, 'fish', null], mow: [4, 1.6, 'scythe', null], fork: [4, 1.5, 'fork', null],
  // (build 69) the second works: a team on ropes dragging a great timber along the ground (leaned right into it, the rope
  // over the shoulder), a line heaving one upright (leaned back on the rope, hand over hand), and a brand from the
  // fire carried burning, held up and out
  haul: [4, 1.6, 'rope', null], heave: [4, 1.8, 'rope', null], carry_brand: [4, 0, 'brand', null],
};
// Heavy work and close work: the cloak comes off for it, however cold the day, and goes back on afterwards.
const BARE = new Set(['chop', 'limb', 'buck', 'mine', 'hammer', 'dig', 'weave', 'daub', 'raise', 'thatch', 'carve', 'sow', 'reap', 'bind', 'thresh', 'lift', 'throw', 'split', 'nail', 'strip', 'fight', 'dance', 'cook', 'tend', 'pitch', 'strike', 'pour', 'hang', 'mow', 'fork', 'haul', 'heave']);
// How each thing a person can have in their arms is carried.
export const CARRY = { wood: 'carry_log', stone: 'carry_stone', ore: 'carry_stone', thatch: 'carry_bundle', food: 'carry_sack', water: 'carry_bucket', baby: 'carry_baby', body: 'carry_body', cart: 'carry_pull', sledge: 'carry_pull', pack: 'carry_sack', hay: 'carry_bundle', brand: 'carry_brand' };
// The older plan kinds, for anything that still asks by them.
export const ACT_OF = { build: 'hammer', settle: 'hammer', chop: 'chop', mine: 'mine', fish: 'fish', hunt: 'hunt', sow: 'sow', plant: 'dig', bury: 'dig', harvest: 'reap', bake: 'cook', weave: 'weave', smith: 'hammer', shear: 'tend', stoke: 'tend', heal: 'tend', mourn: 'pray', guard: 'guard', douse: 'throw', fight: 'fight', eat: 'eat' };

// Give a character its working poses. equip(model).pose(name) is a pose(object, t) for bakeSprite and for the
// shadow caster; it knows every name in ACTS and passes the kit's own clips through with the hands empty.
// (sit and sleep are redone here so that they stay on the ground and inside a 64 px cell; base('sit') is the kit's.)
export function equip(model) {
  const R = model.rig, root = R.root, d = R.d, H = d.H, { hips, chest, head, armL, armR, legL, legR } = R.j;
  const k = 0.6 + 0.4 * Math.min(1.1, H), ANKLE = d.legLen - d.thigh - d.shin, debug = { miss: 0, who: '' };
  const gripR = new THREE.Group(), gripL = new THREE.Group(); gripR.position.y = gripL.position.y = -FIST; armR.hand.add(gripR); armL.hand.add(gripL);
  const home = { R: gripR, L: gripL, C: chest, G: root }, made = {};
  // Things are built the first time the character needs them.
  const show = (name) => { let o = made[name]; if (!o) { const [where, make] = THINGS[name]; o = made[name] = make(d, model); o.scale.multiplyScalar(k); home[where].add(o); } o.visible = true; return o; };
  // Skirts, robes and hems hang from the hips; when the hips come down they stop at the ground.
  const hang = (g) => { let low = 0; for (const m of g.children) if (m.isMesh) { m.geometry.computeBoundingBox(); low = Math.min(low, m.position.y + m.geometry.boundingBox.min.y * m.scale.y); } return { g, low }; };
  const cloth = hips.children.filter((g) => !g.isMesh && g !== chest && g !== legL.hip && g !== legR.hip).map(hang).filter((c) => c.low < -0.1);
  // A cloak hangs from the shoulders: bent far over it gathers on the back, and near the ground it trails instead of sinking in.
  const capes = chest.children.filter((g) => !g.isMesh && g !== armL.shoulder && g !== armR.shoulder && g !== R.j.neck && g !== R.j.back).map(hang).filter((c) => c.low < -d.torsoH);
  const settle = () => {
    for (const { g, low } of cloth) { g.scale.y = 1; const y0 = where(g).y, y1 = where(g, 0, low, 0).y; if (y1 < 0.02 && y0 - y1 > 0.05) g.scale.y = Math.max(0.2, (y0 - 0.02) / (y0 - y1)); }
    if (!capes.length) return;
    const stoop = Math.acos(clamp(where(chest, 0, 1, 0).y - where(chest).y, -1, 1));
    for (const { g, low } of capes) {
      g.scale.y = 1; const y0 = where(g).y, tilt = Math.acos(clamp((y0 - where(g, 0, low, 0).y) / -low, -1, 1)), room = y0 - 0.03;
      let scale = mix(1, 0.62, clamp((stoop - 0.45) / 0.4, 0, 1)), want = tilt;
      if (room < -low * scale * Math.cos(want)) { want = Math.max(want, Math.min(0.4, Math.acos(clamp(room / (-low * scale), -1, 1)))); scale = Math.min(scale, room / (-low * Math.cos(want))); }
      g.rotation.x += want - tilt; g.scale.y = Math.max(0.3, scale);
    }
  };

  const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), vd = new THREE.Vector3(), ve = new THREE.Vector3();
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), mat = new THREE.Matrix4();
  // Bring a fist to a point in world space: two bones, the elbow hinging in the plane the shoulder turns to.
  // swivel lifts the elbow outward.
  function reachW(arm, p, swivel = 0) {
    const t = chest.worldToLocal(va.copy(p)).sub(arm.shoulder.position), a = d.armU, b = d.armF + FIST, far = t.length() || 1e-6;
    const D = clamp(far, Math.abs(a - b) + 0.01, a + b - 0.003), bend = PI - Math.acos(clamp((a * a + b * b - D * D) / (2 * a * b), -1, 1));
    if (far - (a + b) > debug.miss) { debug.miss = far - (a + b); debug.who = arm.side > 0 ? 'left arm' : 'right arm'; }
    const ry = -(a + b * Math.cos(bend)) / D, rz = b * Math.sin(bend) / D;      // where the fist hangs before the shoulder turns
    t.divideScalar(far);
    const side = Math.asin(clamp(t.x / -ry, -1, 1));
    let to = Math.atan2(t.z, -t.y); if (to < -PI / 2) to += TAU;                 // up and over goes by the front
    arm.shoulder.rotation.set(Math.atan2(rz, -ry * Math.cos(side)) - to, 0, side);
    arm.elbow.rotation.set(-bend, 0, 0);
    if (swivel) arm.shoulder.quaternion.premultiply(qa.setFromAxisAngle(t, arm.side * swivel));
  }
  // The same, for a point given in the body's own space in body heights, or in the chest's space in world units.
  const hand = (arm, p, swivel) => reachW(arm, root.localToWorld(vb.set(p[0] * H, p[1] * H, p[2] * H)), swivel);
  const handC = (arm, x, y, z, swivel) => reachW(arm, chest.localToWorld(vb.set(x, y, z)), swivel);
  // Set a foot flat on the ground at z (ahead of the body's centre line), wherever the hips are.
  function plant(leg, z, out = 0.06) {
    const fz = z - hips.position.z, h = hips.position.y - ANKLE, a = d.thigh, b = d.shin, far = Math.hypot(fz, h), D = Math.min(far, a + b - 0.002);
    if (far - (a + b) > debug.miss) { debug.miss = far - (a + b); debug.who = leg.side > 0 ? 'left leg' : 'right leg'; }
    const knee = PI - Math.acos(clamp((a * a + b * b - D * D) / (2 * a * b), -1, 1)), hip = Math.atan2(fz, h) + Math.acos(clamp((a * a + D * D - b * b) / (2 * a * D), -1, 1));
    leg.hip.rotation.set(-hip, 0, leg.side * out - hips.position.x / Math.max(0.2, hips.position.y)); leg.knee.rotation.x = knee;
    leg.ankle.rotation.set(hip - knee, 0, -leg.hip.rotation.z);
  }
  // Turn something so its length (+Y) runs along `dir` and its edge (+Z) faces `face`, both in the body's own space.
  function point(node, dir, face = FRONT) {
    const y = va.set(dir[0], dir[1], dir[2]).normalize(), z = vb.set(face[0], face[1], face[2]); z.addScaledVector(y, -z.dot(y));
    if (z.lengthSq() < 1e-4) { z.set(1, 0, 0); z.addScaledVector(y, -z.dot(y)); }
    z.normalize(); qa.setFromRotationMatrix(mat.makeBasis(vc.crossVectors(y, z), y, z));
    node.parent.getWorldQuaternion(qb).invert(); root.getWorldQuaternion(qc);
    node.quaternion.copy(qb).multiply(qc).multiply(qa);
  }
  // A point of something, in the body's own space.
  const where = (node, x = 0, y = 0, z = 0) => root.worldToLocal(node.localToWorld(vd.set(x, y, z)));
  // Take a tool in the right or left fist, `slide` up from its butt; put the other fist on it, `s` from the butt.
  const hold = (name, slide = 0) => { const o = show(name); o.position.set(0, -slide * k, 0); return o; };
  const onto = (arm, tool, s, swivel) => {      // the hands as far apart as the body is big, and no further than the arm is long
    const s0 = -tool.position.y / k, reach = d.armU + d.armF + FIST - 0.004; arm.shoulder.getWorldPosition(vc);
    for (let f = H / k, i = 0; i < 4; i++, f *= 0.8) if (tool.localToWorld(vb.set(0, s0 + (s - s0) * f, 0)).distanceTo(vc) < reach) break;
    reachW(arm, vb, swivel);
  };
  // Slide a tool back through the fist until its far end rests on the ground instead of under it.
  const rest = (tool, len) => { const b = where(tool, 0, len, 0).y, a = where(tool, 0, 0, 0).y, dy = (b - a) / (len * k); if (b < 0.02 && dy < -0.2) tool.position.y += (0.02 - b) / dy; };

  // Where the hips are and how the trunk leans; then feet, a kneel, a load in the arms.
  const body = (drop = 0, lean = 0, twist = 0, fwd = 0, side = 0) => { hips.position.set(side * H, d.legLen - drop * H, fwd * H); hips.rotation.set(0, 0, 0); chest.rotation.set(lean, twist, 0); };
  const feet = (zl, zr, out) => { plant(legL, zl * H, out); plant(legR, zr * H, out); };
  const down = (leg, back) => { leg.hip.rotation.set(back, 0, leg.side * 0.05); leg.knee.rotation.x = 1.75 - back; leg.ankle.rotation.set(0.75, 0, 0); };     // a knee on the ground, the shin laid back, toes tucked
  const kneel = (lean, both) => {
    hips.position.set(0, d.thigh * 0.98 + d.legR + 0.03, 0); hips.rotation.set(0, 0, 0); chest.rotation.set(lean, 0, 0);
    down(legR, both ? 0.1 : 0.2); if (both) down(legL, 0.1); else plant(legL, 0.27 * H, 0.1);
  };
  const ground = () => { const a = where(legL.ankle).y, b = where(legR.ankle).y; hips.position.y -= Math.min(a, b) - ANKLE; };     // the lower foot on the ground
  const heavy = () => { for (const l of [legL, legR]) { l.hip.rotation.x *= 0.75; l.knee.rotation.x += 0.18; l.ankle.rotation.x -= 0.09; } ground(); };
  const cradle = () => { show('baby'); const y = d.torsoH * 0.5, z = d.tr * 0.8 + 0.11 * k; handC(armL, 0.13 * k, y - 0.07 * k, z + 0.07 * k, 0.4); handC(armR, -0.1 * k, y - 0.03 * k, z + 0.1 * k, 0.5); };
  const mouth = () => head.localToWorld(ve.set(-0.02, d.cy - d.hr * 0.4, d.faceZ + 0.06));

  const kit = {}, clipOf = (name) => kit[name] ?? (kit[name] = model.pose(name));
  const clear = (items) => { for (const n in made) made[n].visible = false; for (const it of R.items) it.item.visible = items; };
  const ang = (a, x = 0) => [x, Math.cos(a), Math.sin(a)];                       // a direction tipped forward from straight up
  let s = 0, w = 0, u = 0, q = 0;                                              // sine and cosine of the loop; u: 1 wound up, 0 struck; q: how far through it
  const DO = {
    // --- timber ---
    chop() {      // an axe swung from over the right shoulder into a trunk standing in front
      body(0.04 + 0.05 * (1 - u), 0.12 + 0.2 * (1 - u), mix(0.3, -0.65, u)); feet(0.2, -0.16, 0.1); head.rotation.y = mix(-0.15, 0.5, u);
      const axe = hold('axe', 0.3), p = mix3([0.03, 0.96, 0.4], [-0.3, 1.46, -0.1], u); p[2] += 0.14 * Math.sin(PI * u);
      hand(armR, p, 0.3); point(gripR, mix3([0.3, -0.12, 0.95], [-0.3, 0.75, -0.6], u), [0.3, -1, 0.2]); onto(armL, axe, 0.07);
    },
    limb() {      // stooped over a felled trunk, one hand on a branch, short hatchet strokes
      body(0.12, 0.74 + 0.08 * (1 - u), 0.12 * w); feet(0.22, -0.16, 0.08); head.rotation.x = -0.35;
      hold('hatchet', 0.06); hand(armL, [0.16, 0.55, 0.5]);
      hand(armR, mix3([-0.16, 0.62, 0.38], [-0.3, 1.02, 0.1], u), 0.2); point(gripR, mix3([0.1, -0.6, 0.8], [0, 0.9, -0.45], u), [0, -1, 0.3]);
    },
    buck() {      // sawing a trunk into lengths: one hand braced on it, the saw pushed and drawn
      body(0.12, 0.78, -0.12 * w, -0.03 * w); feet(0.24, -0.18, 0.08); head.rotation.x = -0.35;
      hold('saw'); hand(armL, [0.2, 0.54, 0.5]);
      hand(armR, [-0.14, 0.66 + 0.04 * s, 0.24 - 0.14 * w], 0.2); point(gripR, [0, -0.1 - 0.08 * s, 1], [0, -1, 0]);
    },
    // --- stone and building ---
    mine() {      // a pick brought down from over the head
      body(0.03 + 0.1 * (1 - u), mix(0.55, -0.08, u)); feet(0.1, -0.08, 0.16); head.rotation.x = mix(-0.25, -0.1, u);
      const pick = hold('pick', 0.3), p = mix3([-0.04, 0.74, 0.42], [-0.04, 1.58, 0.22], u); p[2] += 0.1 * Math.sin(PI * u);
      hand(armR, p, 0.25); point(gripR, ang(mix(2.15, -0.6, u)), [0, -1, 0.4]); onto(armL, pick, 0.07);
    },
    hammer() {    // one hand steadies the piece, the other drives the hammer onto it
      body(0.05, 0.22, -0.15 * u); feet(0.16, -0.12, 0.08); head.rotation.x = 0.05;
      hold('hammer', 0.05); hand(armL, [0.1, 0.98, 0.44]);
      hand(armR, mix3([-0.14, 1.1, 0.24], [-0.27, 1.36, 0.02], u), 0.35); point(gripR, ang(mix(2.0, -0.55, u), 0.12 * (1 - u)), [0, -1, 0.3]);
    },
    dig() {       // a spade driven into the ground ahead, then lifted with its load and turned aside
      body(0.05 + 0.1 * (1 - u), mix(0.8, 0.3, u), 0.3 * u); feet(0.2, -0.16, 0.1); head.rotation.x = -0.3 * (1 - u);
      const spade = hold('spade', 0.05); spade.userData.clod.visible = w > 0;
      hand(armR, mix3([-0.1, 0.9, 0.1], [-0.2, 1.0, 0.0], u), 0.3); point(gripR, mix3([0.08, -0.9, 0.36], [0.45, -0.2, 0.87], u), [0, 1, -0.4]);
      rest(spade, 1.03); onto(armL, spade, mix(0.38, 0.44, u));
    },
    pitch() {     // (build 62) down on one knee at a peg, the left hand holding it, the mallet lifted and brought down on it
      kneel(0.42, false); head.rotation.x = 0.35;
      hand(armL, [0.12, 0.22, 0.46], 0.3);
      hold('mallet', 0.05); hand(armR, mix3([-0.06, 0.3, 0.44], [-0.18, 0.78, 0.3], u), 0.35); point(gripR, ang(mix(2.3, 0.2, u)), [0, -1, 0.3]);
    },
    strike() {    // (build 62) stooped, a peg pulled up, then the canvas gathered and rolled against the chest
      if (w > 0) { body(0.3 * (1 - u) + 0.08, 0.85 * (1 - u) + 0.2, 0.1 * s); feet(0.14, -0.1, 0.1); head.rotation.x = -0.3; for (const arm of [armL, armR]) hand(arm, mix3([arm.side * 0.08, 0.3, 0.45], [arm.side * 0.12, 0.8, 0.35], u), 0.2); }
      else { body(0.06, 0.3, 0.12 * s); feet(0.12, -0.08, 0.08); head.rotation.x = 0.2; hand(armL, [0.18 - 0.06 * s, 0.86 + 0.08 * s, 0.38], 0.6); hand(armR, [-0.18 + 0.06 * s, 0.86 - 0.08 * s, 0.38], 0.6); }
    },
    sew() {       // (build 62) a needle drawn up and away through canvas held up close at the chest
      body(0.04, 0.18, 0.05 * s); feet(0.12, -0.08, 0.07); head.rotation.x = 0.3;
      hand(armL, [0.1, 0.98, 0.36], 0.5); hand(armR, mix3([0.02, 1.0, 0.36], [-0.26, 1.18, 0.24], u), 0.4);
    },
    weave() {     // hand over hand at chest height: wattle, the loom, a basket
      body(0.02 + 0.03 * Math.abs(s), 0.14, 0.24 * s); feet(0.1, -0.06, 0.07); head.rotation.set(0.08, -0.1 * s, 0);
      hand(armL, [0.13 + 0.08 * w, 1.02 + 0.14 * s, 0.4 + 0.07 * w], 0.8); hand(armR, [-0.13 + 0.08 * w, 1.02 - 0.14 * s, 0.4 - 0.07 * w], 0.8);
    },
    daub() {      // a fistful of clay slapped on high and smeared down the wall
      const lo = 1 - u; body(0.02 + 0.1 * lo, 0.1 + 0.2 * lo, -0.1); feet(0.14, -0.1, 0.08); head.rotation.x = -0.1 + 0.25 * lo;
      show('clay'); hand(armR, [-0.08 + 0.05 * s, mix(1.38, 0.82, lo), 0.44], 0.4); hand(armL, [0.2, 0.86 - 0.08 * lo, 0.3]);
    },
    raise() {     // both arms up under a post or a rafter, heaving it upright
      const lo = u; body(0.04 + 0.11 * lo, 0.26 - 0.1 * lo, 0, 0.06 * (1 - lo)); feet(0.2, -0.16, 0.08); head.rotation.x = -0.35;
      for (const arm of [armL, armR]) hand(arm, [arm.side * 0.15, mix(1.58, 1.34, lo), mix(0.46, 0.3, lo)], 0.5);
    },
    thatch() {    // a bundle lifted up onto the roof, then patted into place
      body(0, -0.05, 0.08 * s); feet(0.12, -0.08, 0.07); head.rotation.x = -0.4;
      if (w > 0) { const st = hold('straw', 0.04); hand(armR, [-0.14, mix(0.2, 1.52, u), 0.36], 0.4); point(gripR, [1, 0, 0]); onto(armL, st, 0.32, 0.4); }
      else { hand(armL, [0.15, 1.42 - 0.08 * s, 0.36], 0.4); hand(armR, [-0.15, 1.42 + 0.08 * s, 0.36], 0.4); }
    },
    carve() {     // a chisel held to the stone and tapped with a mallet
      body(0.03, 0.2, -0.1 * u); feet(0.14, -0.1, 0.08); head.rotation.x = 0.1;
      hold('chisel', 0.1); hand(armL, [0.08, 1.02, 0.4]); point(gripL, [-0.05, -0.12, 1]);
      hold('mallet', 0.05); hand(armR, mix3([-0.1, 1.1, 0.2], [-0.28, 1.3, 0.04], u), 0.35); point(gripR, mix3([0.55, -0.3, 0.65], [0.1, 0.9, -0.3], u), [0, -1, 0.3]);
    },
    split() {     // stooped over a bolt of wood, the froe held upright on it, the mallet brought down on the back of the blade
      body(0.08, 0.5, -0.08 * u); feet(0.16, -0.12, 0.12); head.rotation.x = -0.25; show('bolt');
      hold('froe', 0.02); hand(armL, [0.08, 0.5, 0.42], 0.3); point(gripL, [0, -1, 0], [0, 0, 1]);
      hold('mallet', 0.05); hand(armR, mix3([-0.06, 0.58, 0.4], [-0.24, 1.05, 0.2], u), 0.3); point(gripR, mix3([0.9, 0.1, 0.4], [0.1, 0.9, -0.3], u), [0, -1, 0.3]);
    },
    nail() {      // a shingle held up against the roof above, and a nail driven through it
      body(0, -0.12, -0.1 * u); feet(0.12, -0.1, 0.08); head.rotation.x = -0.45;
      hold('shingle'); hand(armL, [0.1, 1.5, 0.34], 0.4); point(gripL, [0, 0.6, 1], [0, 1, 0]);
      hold('hammer', 0.05); hand(armR, mix3([-0.06, 1.46, 0.3], [-0.24, 1.38, 0.06], u), 0.4); point(gripR, ang(mix(1.1, -0.4, u), 0.1), [0, -1, 0.3]);
    },
    strip() {     // old thatch pulled down from the eaves in grey handfuls and thrown aside
      const lo = 1 - u; body(0.03 * lo, mix(-0.1, 0.35, lo), 0.3 * lo); feet(0.14, -0.1, 0.1); head.rotation.x = mix(-0.45, 0.1, lo);
      show('tuft'); hand(armR, mix3([-0.12, 1.5, 0.34], [-0.42, 0.78, 0.2], lo), 0.3); hand(armL, [0.14, mix(1.46, 1.0, lo), mix(0.34, 0.3, lo)], 0.4);
    },
    // --- (build 65) the first works ---
    pour() {      // a sack hoisted to the chest and tipped forward over the bin's lip, the corn running out
      const up = u; body(0.03, mix(0.15, 0.35, up), 0); feet(0.14, -0.1, 0.08); head.rotation.x = 0.25;
      const sk = hold('grainsack', 0.04); hand(armR, [-0.1, mix(1.0, 1.2, up), mix(0.3, 0.46, up)], 0.4); point(gripR, mix3([0, 1, 0.1], [0, 0.2, 1], up), [0, 0, 1]); onto(armL, sk, 0.2, 0.3);
    },
    hang() {      // a split fish lifted up and hung by its tail from the rack overhead
      body(0, -0.1, 0.06 * s); feet(0.12, -0.08, 0.07); head.rotation.x = -0.45;
      hold('fish', 0.02); hand(armR, [-0.1, mix(1.0, 1.55, u), 0.34], 0.4); point(gripR, [0, -1, 0]); hand(armL, [0.14, 1.5 - 0.05 * s, 0.32], 0.4);
    },
    mow() {       // the scythe swung low from right to left, the body turning with it
      body(0.06, 0.4, mix(0.45, -0.45, u)); feet(0.24, -0.16, 0.1); head.rotation.x = -0.3;
      const sc = hold('scythe', 0.35); hand(armR, mix3([-0.34, 0.75, 0.3], [0.2, 0.72, 0.36], u), 0.3); point(gripR, mix3([-0.6, -0.5, 0.6], [0.6, -0.5, 0.6], u), [0, 0, 1]); onto(armL, sc, 0.55);
    },
    fork() {      // the pitchfork driven into the heap and a forkful lifted high and over
      body(0.04 + 0.08 * (1 - u), mix(0.5, -0.05, u)); feet(0.16, -0.12, 0.1); head.rotation.x = mix(-0.3, -0.35, u);
      const f = hold('fork', 0.1); hand(armR, mix3([-0.12, 0.6, 0.3], [-0.12, 1.4, 0.24], u), 0.3); point(gripR, mix3([0, 0.3, 1], [0, 1, 0.3], u), [0, 0, 1]); onto(armL, f, 0.4);
    },
    // --- field and food ---
    sow() {       // a hand dipped in the seed pouch and swept wide
      const out = 1 - u; body(0.02, 0.08, mix(0.35, -0.45, out)); feet(0.14, -0.12, 0.07); head.rotation.y = mix(-0.25, 0.3, out);
      show('pouch'); hand(armL, [0.2, 0.86, 0.22]);
      const p = mix3([0.08, 0.9, 0.26], [-0.62, 1.02, 0.12], out); p[2] += 0.3 * Math.sin(PI * out); hand(armR, p, 0.2);
      const seed = show('seed'); seed.visible = out > 0.25 && s > -0.5; seed.scale.setScalar(k * (0.5 + 0.8 * out)); point(gripR, [-0.6, 0.15, 0.8]);
    },
    reap() {      // stooped low, one hand gathering the stalks, the sickle drawn across them
      body(0.14, 0.92, 0.3 * w); feet(0.2, -0.16, 0.12); head.rotation.x = -0.45;
      hold('sickle', 0.05); hand(armL, [0.14, 0.55, 0.5]);
      hand(armR, [mix(-0.03, -0.4, u), 0.53, mix(0.44, 0.32, u)], 0.2); point(gripR, mix3([0.9, -0.15, 0.4], [0.2, -0.15, 1], u), mix3([-0.3, 0, -1], [1, 0, -0.2], u));
    },
    bind() {      // on both knees, the hands going round a sheaf to tie it
      kneel(0.6 + 0.05 * s, true); head.rotation.x = -0.15; show('sheaf');
      hand(armL, [0.14, 0.46 + 0.05 * s, 0.37 + 0.06 * w], 0.3); hand(armR, [-0.14, 0.46 - 0.05 * s, 0.37 - 0.06 * w], 0.3);
    },
    thresh() {    // a flail swung over the head and down flat on the floor
      body(0.03 + 0.11 * (1 - u), mix(0.75, -0.06, u)); feet(0.12, -0.1, 0.14); head.rotation.x = mix(-0.35, -0.1, u);
      const fl = hold('flail', 0.2), p = mix3([-0.04, 0.52, 0.24], [-0.04, 1.58, 0.22], u); p[2] += 0.16 * Math.sin(PI * u);
      hand(armR, p, 0.25); point(gripR, ang(mix(2.35, -0.5, u)), [0, -1, 0.4]); onto(armL, fl, 0.03);
      point(fl.userData.beater, ang(mix(1.7, -2.6, u)));
    },
    pick() {      // berries taken from the bush and dropped in the basket on the other arm
      const out = 1 - u; body(0.03, 0.18 + 0.3 * out, 0.15 * out - 0.1); feet(0.12, -0.1, 0.07); head.rotation.x = -0.05;
      hold('basket'); hand(armL, [0.22, 0.92, 0.22], 0.3); point(gripL, [0, -1, 0]);
      hand(armR, mix3([0.14, 0.9, 0.26], [-0.12, 1.0, 0.6], out), 0.3);
    },
    fish() {      // a rod held out over the water, lifted when something bites
      const tug = Math.max(0, -w) ** 2; body(0.01, -0.04 - 0.1 * tug); feet(0.1, -0.08, 0.08); head.rotation.x = 0.1;
      const rod = hold('rod', 0.05); hand(armR, [-0.04, 0.92 + 0.08 * tug, 0.18 - 0.04 * tug], 0.2); point(gripR, ang(0.47 - 0.26 * tug + 0.04 * s)); onto(armL, rod, 0.3);
      const { line, thread, float } = rod.userData, y = where(line).y; point(line, [0, 1, 0]); thread.scale.y = Math.max(0.05, y - 0.11) / k; float.position.y = -(y - 0.11 - 0.1 * tug) / k;
    },
    tend() {      // on one knee, both hands at work: healing, shearing, stoking, butchering
      kneel(0.7 + 0.06 * s); head.rotation.x = -0.05;
      hand(armL, [0.02, 0.54 + 0.08 * s, 0.46]); hand(armR, [-0.22, 0.54 - 0.08 * s, 0.46]);
    },
    drink() {     // on one knee at the water, a cupped hand dipped and lifted to the mouth
      kneel(mix(1.1, 0.35, u)); head.rotation.x = mix(-0.35, 0.2, u); hand(armL, [0.12, 0.56, 0.3]);
      if (u) reachW(armR, mouth(), 0.3); else hand(armR, [-0.13, 0.24, 0.46], 0.3);
    },
    eat() {       // bread lifted to the mouth, a bite, a chew
      hold('bread'); head.rotation.x = 0.12 * u;
      if (u) reachW(armR, mouth(), 0.3); else hand(armR, [-0.16, 1.02, 0.24], 0.3);
    },
    cook() {      // stirring a pot, or working dough
      body(0.03 + 0.02 * w, 0.3, 0.22 * s, 0, 0.02 * w); feet(0.1, -0.08, 0.08); head.rotation.set(0.15, -0.12 * s, 0);
      hold('ladle', 0.04); hand(armL, [0.2, 0.8, 0.36]); hand(armR, [-0.05 + 0.14 * w, 0.94, 0.4 + 0.12 * s], 0.3); point(gripR, [-0.16 * w, -1, -0.16 * s]);
    },
    // --- danger ---
    throw() {     // a bucket swung back and its water flung forward
      const out = 1 - u; body(0.05, mix(0.22, 0.12, out), mix(-0.55, 0.2, out), 0.06 * out); feet(0.2, -0.17, 0.08); head.rotation.y = 0.45 * u;
      const bk = hold('bucket'), p = mix3([-0.32, 0.66, -0.16], [-0.06, 1.22, 0.46], out); p[0] -= 0.12 * Math.sin(PI * out);
      bk.userData.splash.visible = out > 0.8; bk.userData.water.visible = out < 0.8;
      hand(armR, p, 0.2); point(gripR, mix3([0, -1, -0.25], [0, -0.3, -0.95], out)); if (out > 0.75) onto(armL, bk, 0.24); else hand(armL, [0.22, 0.95, 0.3]);
    },
    guard() {     // standing watch, the spear grounded, looking one way and the other
      body(0, 0, 0.12 * s); head.rotation.y = 0.75 * s;
      const sp = hold('spear'); sp.scale.set(k, k * 1.35, k); hand(armR, [-0.42, 1.0, 0.16], 0.3); point(gripR, [0, 1, 0]); sp.position.y = -where(gripR).y; hand(armL, [0.25, 0.84, 0.05], 0.9);
    },
    hunt() {      // crouched, creeping, the spear poised by the ear
      body(0.2 + 0.03 * s, 0.38, -0.5, 0.02 * s); feet(0.26, -0.2, 0.1); head.rotation.set(-0.3, 0.45, 0);
      hold('spear', 0.6).scale.setScalar(k); hand(armR, [-0.34, 1.1 + 0.03 * s, -0.1 - 0.05 * u], 0.6); point(gripR, [0.1, -0.06, 1]); hand(armL, [0.12, 0.9, 0.5], 0.2);
    },
    cast() {      // the spear thrown: poised, drawn right back, let fly, and the empty hand following it
      const f = Math.min(3, Math.floor(q * 4)), back = f === 1, flown = f >= 2;
      body(f === 2 ? 0.07 : 0.03, back ? -0.14 : f === 2 ? 0.34 : 0.06, back ? -0.75 : f === 2 ? 0.4 : -0.35, f === 2 ? 0.05 : back ? -0.04 : 0); feet(0.3, -0.24, 0.1); head.rotation.set(-0.05, back ? 0.55 : f === 2 ? -0.25 : 0.3, 0);
      if (!flown) { hold('spear', 0.6).scale.setScalar(k); hand(armR, back ? [-0.36, 1.12, -0.34] : [-0.34, 1.13, -0.1], 0.6); point(gripR, [0.1, back ? 0.14 : 0.03, 1]); hand(armL, [0.12, 0.94, 0.5], 0.2); }
      else { hand(armR, f === 2 ? [-0.08, 0.98, 0.62] : [-0.2, 0.72, 0.32], 0.3); hand(armL, [0.22, 0.74, 0.08], 0.5); }
    },
    fight() {     // a spear drawn back in both hands and thrust home
      const out = 1 - u; body(0.1 + 0.03 * out, 0.12 + 0.22 * out, mix(-0.45, 0.15, out), 0.12 * out - 0.04); feet(0.28, -0.24, 0.1); head.rotation.y = 0.3 * u;
      const sp = hold('spear', 0.4); sp.scale.setScalar(k); hand(armR, mix3([-0.26, 0.95, -0.2], [-0.12, 1.0, 0.12], out), 0.3); point(gripR, [0.06, 0.03, 1]); onto(armL, sp, 0.76);
    },
    // --- rest and company ---
    warm() {      // sitting by the fire, knees up, hands held out to it
      hips.rotation.set(0, 0, 0); hips.position.set(0, d.legR + 0.08, -0.2 * H); chest.rotation.set(0.3 + 0.05 * s, 0, 0); head.rotation.x = -0.1;
      plant(legL, 0.19 * H, 0.14); plant(legR, 0.25 * H, 0.14);
      hand(armL, [0.12, 0.55 + 0.03 * s, 0.36 + 0.02 * s], 0.3); hand(armR, [-0.12, 0.55 - 0.03 * s, 0.36 - 0.02 * s], 0.3);
    },
    sit() {       // cross-legged on the ground, hands on the knees, looking about
      hips.rotation.set(0, 0, 0); hips.position.set(0, d.legR + 0.07, -0.08 * H); chest.rotation.set(0.2, 0.1 * s, 0); head.rotation.set(0.02, 0.4 * s, 0);
      for (const leg of [legL, legR]) {      // the thigh out and forward, the shin folded in across the front
        const o = leg.side; point(leg.hip, [-o * 0.74, -0.06, -0.67], [o * 0.9, 0.12, -0.3 - 0.12 * o]); leg.knee.rotation.x = 2.05; leg.ankle.rotation.set(0.5, 0, 0);
      }
      hand(armL, [0.31, 0.36, 0.12], 0.2); hand(armR, [-0.31, 0.36, 0.12], 0.2);
    },
    // (build 72) talk at the fire: seated as in sit(), then the gesture
    say() {       // one hand lifted and beating time to the words, the head towards the other
      DO.sit(); chest.rotation.set(0.24, 0.12, 0); head.rotation.set(-0.04 + 0.05 * s, 0.12, 0);
      hand(armR, [-0.2 - 0.05 * s, 0.6 + 0.1 * s, 0.34 + 0.05 * s], 0.3);
    },
    nod() {       // hands on the knees, the head going down and up
      DO.sit(); chest.rotation.set(0.24, 0, 0); head.rotation.set(0.16 + 0.2 * s, 0, 0);
    },
    shrug() {     // both hands turned out and up from the knees, the head to one side
      DO.sit(); const up = 0.5 + 0.5 * s; chest.rotation.set(0.16, 0, 0); head.rotation.set(0.04, 0, 0.14 * up);
      hand(armL, [0.4, 0.42 + 0.14 * up, 0.2], 0.4); hand(armR, [-0.4, 0.42 + 0.14 * up, 0.2], 0.4);
    },
    sleep() {     // curled up on one side on the ground, breathing slowly, eyes shut
      hips.rotation.set(-PI / 2, PI / 2, 0); hips.position.set(-0.1 * H, d.tr + 0.04, 0.2 * H);
      chest.rotation.set(0.45, 0, 0.25); chest.scale.set(1, 1, 1.03 + 0.04 * s); head.rotation.set(0.25, 0, -0.6); if (R.eyes) R.eyes.scale.y = 0.12;
      legL.hip.rotation.set(-1.15, 0, 0.05); legL.knee.rotation.x = 1.7; legR.hip.rotation.set(-0.95, 0, -0.05); legR.knee.rotation.x = 1.5;
      armL.shoulder.rotation.set(-1.3, 0, 0.1); armL.elbow.rotation.set(-1.5, 0, 0); armR.shoulder.rotation.set(-0.55, 0, -0.1); armR.elbow.rotation.set(-1.0, 0, 0);
      for (const { g, low } of cloth) { g.rotation.x = -0.9; if (low < -0.5 * H) g.scale.y = 0.6; }
    },
    dance() {     // a skipping jig, arms up and seesawing
      hips.position.set(0.03 * H * s, d.legLen + 0.07 * H * Math.abs(s), 0); hips.rotation.set(0, -0.2 * s, 0); chest.rotation.set(0, 0.35 * s, -0.12 * s); head.rotation.set(-0.1, 0, 0.1 * s);
      for (const [leg, lift] of [[legL, Math.max(0, s)], [legR, Math.max(0, -s)]]) { leg.hip.rotation.set(-1.0 * lift, 0, leg.side * 0.08); leg.knee.rotation.x = 1.3 * lift; leg.ankle.rotation.set(0.3 * lift, 0, 0); }
      for (const arm of [armL, armR]) { arm.shoulder.rotation.set(0, 0, arm.side * (1.7 + 0.7 * s * arm.side)); arm.elbow.rotation.set(0, 0, arm.side * 0.6); }
    },
    pray() {      // on both knees, hands together, head bowed
      kneel(0.2 + 0.12 * (1 - u), true); head.rotation.x = 0.4 + 0.1 * (1 - u); if (R.eyes) R.eyes.scale.y = 0.15;
      for (const arm of [armL, armR]) handC(arm, arm.side * 0.03, d.torsoH * 0.6, d.tr * 0.8 + 0.1, 0.5);
    },
    lookup() {    // stood still, the head tipped back to the sky and a hand raised to shade the eyes, turning a little
      body(0, -0.12, 0.08 * s); feet(0.07, -0.05, 0.1); head.rotation.set(-0.62 - 0.06 * w, 0.18 * s, 0);
      hand(armR, [-0.07, 0.94, 0.16], 0.45); hand(armL, [0.21, 0.47, 0.03], 0.1);
    },
    survey() {    // stood looking out over the ground, a hand shading the eyes, the head and shoulders turning from side to side
      body(0, -0.04, 0.12 * s); feet(0.1, -0.05, 0.1); head.rotation.set(-0.08, 0.55 * s, 0);
      hand(armR, [-0.06, 0.9, 0.2], 0.45); hand(armL, [0.21, 0.5, 0.04], 0.1);
    },
    touch() {     // a hand reached out and laid on what is before them, the head bowed to it; then drawn back a little
      body(0.03 + 0.03 * u, 0.08 + 0.1 * u); feet(0.12, -0.06, 0.1); head.rotation.set(0.18 + 0.12 * u, 0, 0);
      hand(armR, [-0.1, 0.8, 0.28 + 0.14 * u], 0.3); hand(armL, [0.2, 0.52, 0.05], 0.15);
    },
    tell() {      // on their feet by the fire with a tale to tell: drawn in close, one arm flung wide, drawn in again, then the other
      const out = Math.abs(s), near = 1 - out;
      body(0.02 + 0.03 * near * (w < 0 ? 1 : 0), w < 0 ? 0.2 : 0.04, 0.34 * s, 0.03 * near, 0.03 * s); feet(0.11, -0.08, 0.1); head.rotation.set(w < 0 ? 0.1 : -0.12 * out, 0.42 * s, 0);
      hand(armR, mix3([-0.16, 0.92, 0.36], [-0.56, 1.24, 0.14], Math.max(0, s)), 0.5);
      hand(armL, mix3([0.16, 0.92, 0.36], [0.54, 1.18, 0.18], Math.max(0, -s)), 0.5);
    },
    lift() {      // a squat down to the ground and up again with the hands full
      const lo = 1 - u; body(0.36 * lo, 0.1 + 0.9 * lo); feet(0.08, -0.04, 0.06 + 0.24 * lo); head.rotation.x = -0.4 * lo;
      for (const arm of [armL, armR]) hand(arm, mix3([arm.side * 0.15, 0.86, 0.3], [arm.side * 0.1, 0.2, 0.45], lo), 0.2);
    },
    rock() {      // a baby in the arms, swayed from side to side
      body(0, 0.02, 0.22 * s, 0, 0.03 * s); feet(0.03, -0.01, 0.06); chest.rotation.z = -0.06 * s; head.rotation.set(0.3, 0.1 * s, 0); cradle();
    },
    // --- carrying: the kit's walk, with the arms busy ---
    carry_log() { show('log'); chest.rotation.x += 0.08; head.rotation.z = -0.14; handC(armR, -(d.sx + 0.1), d.torsoH + 0.17 * k, 0.24 * H, 0.6); armL.shoulder.rotation.x *= 0.7; },
    carry_stone() { show('stone'); chest.rotation.x = -0.16; heavy(); head.rotation.x = 0.1; for (const arm of [armL, armR]) handC(arm, arm.side * (0.15 * k + 0.02), d.torsoH * 0.3, d.tr * 0.8 + 0.2 * k, 0.5); },
    carry_sack() { show('sack'); chest.rotation.x += 0.3; head.rotation.x -= 0.25; handC(armR, -(d.sx + 0.16 * k), d.torsoH + 0.13 * k, -0.1, 0.2); armL.shoulder.rotation.x *= 0.7; },
    carry_bundle() { show('bundle'); handC(armL, d.sx + 0.15 * k, d.torsoH * 0.22 - 0.08 * k, 0.22 * H, 1.0); },
    carry_bucket() {
      const bk = hold('bucket'); bk.userData.splash.visible = false; bk.userData.water.visible = true; chest.rotation.z = -0.08;
      handC(armR, -(d.sx + 0.1), d.torsoH - 0.06 - (d.armU + d.armF) * 0.97, 0.03); point(gripR, [0, -1, 0.06 * s]);
      armL.shoulder.rotation.x *= 0.6; armL.shoulder.rotation.z = 0.45;
    },
    carry_baby() { cradle(); head.rotation.x += 0.15; },
    carry_pull() { chest.rotation.x += 0.3; head.rotation.x -= 0.22; heavy(); for (const arm of [armL, armR]) handC(arm, arm.side * (d.sx + 0.04), -0.02 * k, -(d.tr * 0.6 + 0.16 * k), 0.3); },
    carry_brand() { hold('brand', 0.04); handC(armR, -(d.sx + 0.12 * k), d.torsoH * 0.78, d.tr + 0.2 * k, 0.4); point(gripR, [-0.12, 1, 0.2 + 0.04 * s]); armL.shoulder.rotation.x *= 0.6; head.rotation.x -= 0.05; },
    // --- a team on the ropes ---
    haul() {      // dragging a great timber: the back to it, leaned right over, the rope over the right shoulder, short hard steps
      body(0.1 + 0.03 * u, 0.78 + 0.08 * u, 0.1 * s, 0.05); feet(0.22 * s, -0.22 * s, 0.08); head.rotation.x = -0.3;
      hold('rope', 0.04); hand(armR, [-0.13, 0.92, 0.3], 0.5); point(gripR, [-0.02, -0.22, -1], [0, 1, 0]); hand(armL, [0.02, 0.84, 0.36], 0.4);
    },
    heave() {     // raising one on a rope: faced to it, the feet braced, leaned back and pulling hand over hand
      const pull = 1 - u; body(0.1 + 0.08 * pull, -0.16 - 0.3 * pull, 0, -0.04 * pull); feet(0.24, -0.14, 0.12); head.rotation.x = -0.25 + 0.15 * pull;
      const rope = hold('rope', 0.3); hand(armR, mix3([-0.08, 1.02, 0.5], [-0.1, 0.9, 0.24], pull), 0.4); point(gripR, [0, 0.5, 1], [0, 1, -0.5]); onto(armL, rope, 0.62);
    },
    // --- through a door lower than they are: half down on the first step, then bent double and creeping under the lintel ---
    duck() {
      const c = q < 0.17 ? 0.55 : 1;
      for (const l of [legL, legR]) { l.hip.rotation.x = l.hip.rotation.x * (1 - 0.35 * c) - 0.95 * c; l.knee.rotation.x += 1.6 * c; l.ankle.rotation.x -= 0.65 * c; }
      chest.rotation.x = 1.4 * c; head.rotation.x = -0.7 * c; ground();
      for (const arm of [armL, armR]) hand(arm, [arm.side * 0.14, mix(0.5, 0.26, c), 0.3 + 0.05 * arm.side * s], 0.3);
    },
    duck_baby() { DO.duck(); chest.rotation.x *= 0.85; cradle(); },
    carry_body() { show('body'); chest.rotation.x += 0.24; heavy(); head.rotation.z = -0.15; handC(armR, -d.sx * 0.8 + 0.02, d.torsoH * 0.55, d.tr * 0.8 + 0.2 * k, 0.3); armL.shoulder.rotation.x *= 0.5; },
  };
  function act(name, t) {
    const phi = t * TAU, walking = name.startsWith('carry_') || name.startsWith('duck'); s = Math.sin(phi); w = Math.cos(phi); u = 0.5 + 0.5 * w; q = t - Math.floor(t);
    if (ACTS[name][0] === 2) { s = w = t - Math.floor(t) < 0.5 ? 1 : -1; u = s > 0 ? 1 : 0; }      // a two-frame loop is two held poses
    clear(false); clipOf(walking ? 'walk' : 'idle')(null, t); for (const c of capes) c.g.visible = !BARE.has(name);
    chest.scale.set(1, 1, 1); gripR.quaternion.identity(); gripL.quaternion.identity(); debug.miss = 0;
    if (R.eyes) R.eyes.scale.y = 1; if (!walking) head.rotation.set(0, 0, 0);
    DO[name](); if (name !== 'sleep') settle();
  }
  const base = (name) => { const f = clipOf(name); return (o, t) => { clear(true); for (const c of capes) { c.g.scale.y = 1; c.g.visible = true; } f(o, t); }; };
  return { pose: (name) => (DO[name] ? (o, t) => act(name, t) : base(name)), base, things: made, debug };
}
