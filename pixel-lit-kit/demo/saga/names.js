// Emberwick Saga: names, in a world of the second land (build 63).
//
// A village's name is made from what the ground it stands on really is, as it is when the party sets out for it: water
// (a river, a lake, where the one runs into the other, a ford), trees, a hill or a hollow, reeds, stone, deer, the soil the
// scout turned, which way it lies from the village its people came from, and that village's own name. The facts it was
// named for are kept on it (v.named: { from: [[fact, words]], parts: [first, last], line }), and the line is shown on its
// card. No two villages of the valley ever share a name, the gone and the empty ones counted.
//
// Each village has its own way with names (v.tongue): the syllables its children's names are made from and the words its
// new families are named with. The first village has the ways the first party carried over the hills; a daughter village
// takes its mother's, shifted a little: one sound changed in about half of them (the same change for the whole village),
// and a few syllables and words from its own ground. So villages of one line sound alike, and drift apart as they go on.
// Strangers out of the wild bring a way of their own.
//
// A full name (first name and family name) is never given twice in a valley, the living and the dead and those who left
// counted. A first name alone may come again in another family. The one exception: a child may be named for a dead
// relative (namedFor: { id, kin }), and then even the full name may come again, so long as everyone who bore it before is
// dead. A new family never takes a family name somebody already has. When a village's syllables run short, names are made
// longer by its own rule (a middle syllable of its own), and family names joined with its own joining syllable.
//
// The draws here are their own (S.nameN counts them), so a name never moves anything else in the world.
import { dist, landRules, SHALLOW, ROCK } from './world.js?b=69';
import { farTrees } from './far.js?b=69';
import { CH, farKey } from './land.js?b=69';

const GIVEN_A = ['A', 'Bra', 'Ce', 'Da', 'E', 'Fe', 'Ga', 'Ha', 'I', 'Jo', 'Ka', 'Li', 'Mae', 'No', 'O', 'Pe', 'Ro', 'So', 'Ta', 'U', 'Ve', 'Wre', 'Y', 'Ze', 'Bri', 'Co', 'Du', 'Fa', 'Gwe', 'He', 'Ke', 'Lo', 'Mi', 'Ne', 'Pi', 'Ru', 'Si', 'To', 'Ty', 'Ael', 'Ei', 'Oa'];
const GIVEN_B = ['ric', 'dric', 'ra', 'la', 'rel', 'bin', 'wen', 've', 'ry', 'na', 'len', 'rin', 'da', 'mund', 'sa', 'ren', 'ka', 'vin', 'lia', 'gar', 'nna', 'wyn', 'ris', 'bel', 'ston', 'ya', 'mer', 'lin', 'dor', 'tha', 'sel', 'ran'];
const GIVEN_MID = ['li', 'ra', 'de', 'no', 'wa'];
const HOUSE_A = ['Ash', 'Oak', 'Stone', 'Reed', 'Black', 'Hazel', 'Wold', 'Marsh', 'Thorn', 'Elder', 'Fern', 'Hollow', 'Bright', 'Grey', 'Barley', 'Wren'];
const HOUSE_B = ['wood', 'brook', 'field', 'by', 'croft', 'wick', 'ford', 'hale', 'low', 'mere', 'well', 'bank', 'ridge', 'moor'];
// The sound changes a daughter village's speech may take: [what it is, the change to one syllable]
const SHIFTS = [
  ['a to e', (s) => s.replace(/a/, 'e')], ['o to u', (s) => s.replace(/o/, 'u')], ['e to i', (s) => s.replace(/e(?!$)/, 'i')],
  ['d to th', (s) => s.replace(/^d/, 'th').replace(/^D/, 'Th')], ['n to nd', (s) => s.replace(/n$/, 'nd')], ['i to y', (s) => s.replace(/i/, 'y')],
  ['c to k', (s) => s.replace(/^c/, 'k').replace(/^C/, 'K')], ['r to rh', (s) => s.replace(/^r/, 'rh').replace(/^R/, 'Rh')], ['w to v', (s) => s.replace(/^w/, 'v').replace(/^W/, 'V')],
];
// What a village's own ground adds to its speech: [given-name endings, family-name words]
const GROUND_SYL = {
  mouth: [['wyn', 'mor'], ['Mouth']], ford: [['ford', 'wen'], ['Ford']], river: [['rin', 'brin'], ['Brook']], lake: [['mer', 'lyn'], ['Mere']],
  marsh: [['ren', 'ly'], ['Reed']], hill: [['don', 'bert'], ['Hill']], hollow: [['dell', 'cot'], ['Combe']], woods: [['wald', 'holt'], ['Holt']],
  open: [['ley', 'lan'], ['Field']], rock: [['stan', 'grim'], ['Crag']], deer: [['hart', 'ra'], ['Hart']], soil: [['bern', 'dun'], ['Furrow']],
};
// The facts a village may be named for: the words said of it, and the names' first and last parts it gives
const FACT = {
  mouth: { say: 'where the river runs into the lake', last: ['mouth'] },
  ford: { say: 'the ford over the river', last: ['ford'] },
  river: { say: 'the river', first: ['Brook'], last: ['brook', 'burn'] },
  lake: { say: 'the lake', first: ['Mere'], last: ['mere', 'water'] },
  marsh: { say: 'the reeds by the water', first: ['Reed'], last: ['fen'] },
  hill: { say: 'the hill it stands on', last: ['don', 'hill', 'low'] },
  hollow: { say: 'the hollow it lies in', last: ['combe', 'den', 'dale'] },
  woods: { say: 'the woods round it', first: ['Holt'], last: ['holt', 'wood', 'hurst'] },
  open: { say: 'the open meadow', last: ['field', 'ley'] },
  rock: { say: 'the stone nearby', first: ['Stone'], last: ['stone'] },
  deer: { say: 'the deer that graze there', first: ['Hart', 'Deer'] },
  soil: { say: 'the dark soil the scout turned there', first: ['Black'] },
};
// (a place for people to live, said of no ground: the last part of a name when the ground gives none)
const DWELL = ['stead', 'thorpe', 'ham', 'wick', 'by'];
const WIND = { north: 'North', south: 'South', east: 'East', west: 'West' };
// how the facts are looked for (the checker, test/honest.mjs, has its own reading of each)
export const NAMING = { river: 8, mouthRiver: 6, mouthLake: 1.4, lake: 1.6, ford: 8, reeds: [10, 3], hill: 0.03, ring: 14, woods: [9, 12], open: 3, rock: [12, 4], deer: 20, soil: 0.6 };

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const low = (s) => s.toLowerCase();

export function installNames(C) {
  const { S } = C, N = S.N;
  const { X0: BX0, Z0: BZ0, W: BW, H: BH, X1: BX1, Z1: BZ1 } = C.T, IX = (x, z) => (z - BZ0) * BW + x - BX0;      // (build 67: the land's box, world.js boxOf)
  const on = () => (S.gen || 1) >= 2;
  // the name draws: a number from the world's seed and the count of draws so far
  const draw = () => { let h = (Math.imul((S.seed | 0) ^ 0x5bd1e995, 0x9e3779b1) + Math.imul((S.nameN = (S.nameN || 0) + 1), 0x85ebca6b)) | 0; h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const one = (a) => a[Math.floor(draw() * a.length)];
  let R = null; const rules = () => R || (R = landRules(S.seed, N, S.gen));

  // --- the ledger: every full name, first name and family name the valley has on record -------------------------------
  let book = null;
  const keyOf = (name, family) => `${name} ${family}`;
  function ledger() {
    if (book) return book;
    book = { full: new Map(), first: new Set(), fam: new Set() };
    const seen = new Set(), put = (r) => { if (seen.has(r.id)) return; seen.add(r.id); enter(r); };
    for (const p of S.people) put(p); for (const k in S.dead) put(S.dead[k]);
    return book;
  }
  function enter(r) { if (!book) return; const k = keyOf(r.name, r.family); const l = book.full.get(k); if (l) { if (!l.includes(r.id)) l.push(r.id); } else book.full.set(k, [r.id]); book.first.add(r.name); book.fam.add(r.family); }
  const holders = (name, family) => ledger().full.get(keyOf(name, family)) || [];
  const deadNow = (id) => { const d = S.dead[id]; return !!d && !d.left; };

  // --- ways with names ----------------------------------------------------------------------------------------------------
  const root = () => ({ of: 0, gA: GIVEN_A.slice(), gB: GIVEN_B.slice(), mid: GIVEN_MID.slice(), hA: HOUSE_A.slice(), hB: HOUSE_B.slice(), link: 'en', shift: '' });
  function shifted(T, from, ground) {
    const [label, f] = one(SHIFTS), t = { of: from, gA: [], gB: [], mid: [], hA: T.hA.slice(), hB: T.hB.slice(), link: T.link, shift: label };
    for (const k of ['gA', 'gB', 'mid']) { const out = t[k]; for (const s of T[k]) { const c = draw() < 0.5 ? f(s) : s; out.push(c && !out.includes(c) ? c : s); } t[k] = [...new Set(out)]; }
    const l2 = f(T.link); if (l2 && l2 !== T.link && draw() < 0.5) t.link = l2;
    for (const g of ground) { const add = GROUND_SYL[g]; if (!add) continue; for (const s of add[0]) if (!t.gB.includes(s)) t.gB.push(s); for (const w of add[1]) if (!t.hA.includes(w)) t.hA.push(w); }
    return t;
  }
  // a village's way: kept on it once made (a village from before build 63 has its own made the first time it is asked for)
  function tongueOf(v) {
    if (!v) return S.rootTongue || (S.rootTongue = root());
    if (v.tongue) return v.tongue;
    const mum = v.parent ? S.villages.find((u) => u.id === v.parent) : null;
    v.tongue = mum ? shifted(tongueOf(mum), mum.id, (v.named ? v.named.from.map((x) => x[0]) : facts(v.x, v.z, null, null).map((x) => x[0]))) : (S.rootTongue || (S.rootTongue = root()));
    return v.tongue;
  }
  // strangers out of the wild: a way of their own, one for the whole wild, made the first time
  const wild = () => S.wildTongue || (S.wildTongue = { ...shifted(root(), -1, []), hA: [...HOUSE_A.slice(8), 'Far', 'Heath', 'Scar', 'Gorse', 'Crow', 'Bram'], hB: [...HOUSE_B.slice(4), 'thwaite', 'shaw', 'garth'] });
  C.tongueOf = tongueOf;

  // a first name for one of a family: one nobody has had if one comes in a few tries, else one nobody of that family has had
  function first(T, family) {
    const L = ledger();
    for (let i = 0; i < 60; i++) { const n = cap(one(T.gA) + one(T.gB)); if (i < 24 && L.first.has(n)) continue; if (!L.full.has(keyOf(n, family))) return n; }
    for (let i = 0; i < 400; i++) { const n = cap(one(T.gA) + one(T.mid) + one(T.gB)); if (!L.full.has(keyOf(n, family))) return n; }
    for (let i = 0; ; i++) { const n = cap(one(T.gA) + one(T.mid) + one(T.mid) + one(T.gB)); if (!L.full.has(keyOf(n, family))) return n; }
  }
  // a family name nobody has
  function family(T, taken = []) {
    const L = ledger(), ok = (n) => !L.fam.has(n) && !taken.includes(n);
    for (let i = 0; i < 80; i++) { const a = one(T.hA), b = one(T.hB); if (low(a) === b || low(a).endsWith(b)) continue; const n = a + b; if (ok(n)) return n; }
    for (let i = 0; ; i++) { const a = one(T.hA), b = one(T.hB), n = a + (i < 400 ? T.link : T.link + one(T.mid)) + b; if (ok(n)) return n; }
  }
  C.firstName = (village, fam, stranger = false) => first(stranger ? wild() : tongueOf(village ? S.villages.find((u) => u.id === village) : null), fam);
  C.newFamily = (village, taken = [], stranger = false) => family(stranger ? wild() : tongueOf(village ? S.villages.find((u) => u.id === village) : null), taken);
  C.nameEntered = (p) => enter(p);
  C.nameLedger = ledger;
  C.nameHolders = holders;

  // --- a child named for a dead relative -----------------------------------------------------------------------------------
  // [record, kin word] for each dead relative of a child of m and f, of the child's sex
  function relatives(m, f, sex) {
    const out = [], A = C.anyone, w = (r, she, he) => (r.sex === 'f' ? she : he), seenR = new Set();
    const add = (r, kin) => { if (r && !seenR.has(r.id) && deadNow(r.id) && r.sex === sex && r.name) { seenR.add(r.id); out.push([r, kin]); } };
    for (const par of [m, f]) {
      if (!par) continue;
      for (const gid of [par.mother, par.father]) {
        const g = gid && A(gid); if (!g) continue;
        add(g, w(g, 'grandmother', 'grandfather'));
        for (const ggid of [g.mother, g.father]) { const gg = ggid && A(ggid); if (gg) add(gg, w(gg, 'great-grandmother', 'great-grandfather')); }
      }
      // (a parent's brothers and sisters: the other children of either of that parent's parents)
      const sibs = new Set(); for (const gid of [par.mother, par.father]) { const g = gid && A(gid); if (g) for (const k of g.kids || []) if (k !== par.id) sibs.add(k); }
      for (const k of sibs) { const r = A(k); if (r) add(r, w(r, 'aunt', 'uncle')); }
    }
    for (const k of m.kids || []) { const r = A(k); if (r) add(r, w(r, 'sister', 'brother')); }
    return out;
  }
  // The child's name: { name, namedFor } when named for a dead relative, else null. The full name it gives is either new, or
  // borne before only by the dead and by the relative among them.
  C.namedForKin = (m, f, sex, fam) => {
    if (!on()) return null;
    const rs = relatives(m, f, sex); if (!rs.length || draw() >= 0.3) return null;
    const [r, kin] = one(rs), hs = holders(r.name, fam);
    if (hs.some((id) => !deadNow(id))) return null;
    if (hs.length && !hs.includes(r.id)) return null;
    return { name: r.name, namedFor: { id: r.id, kin } };
  };
  C.namedForLine = (p) => { const nf = p.namedFor; if (!nf) return ''; const r = C.anyone(nf.id); return r ? `Named for ${p.sex === 'f' ? 'her' : 'his'} ${nf.kin} ${r.name} ${r.family}.` : ''; };

  // --- a village's name --------------------------------------------------------------------------------------------------
  // The facts of the ground at (x, z), as it is now: [[fact, words]], in the order they weigh in a name.
  function facts(x, z, mum, trip) {
    const Rl = rules(), cx = x + 0.5, cz = z + 0.5, L = S.land, out = [], has = (k) => out.some((f) => f[0] === k);
    const [rv, lk] = Rl.water ? Rl.water(cx, cz) : [1e9, 1e9];
    if (rv < NAMING.mouthRiver && lk < NAMING.mouthLake) out.push(['mouth']);
    let ford = false; for (let b = z - NAMING.ford; b <= z + NAMING.ford && !ford; b++) for (let a = x - NAMING.ford; a <= x + NAMING.ford; a++) { if (!C.T.inside(a, b) || L.kind[IX(a, b)] !== SHALLOW) continue; if (Rl.water && Rl.water(a + 0.5, b + 0.5)[0] < 0) { ford = true; break; } }
    if (ford) out.push(['ford']);
    if (rv < NAMING.river && !has('mouth') && !ford) out.push(['river']);
    if (lk < NAMING.lake && !has('mouth')) out.push(['lake']);
    let reeds = 0; for (const n of S.nodes) if (n.type === 'reed' && dist(n.x, n.z, cx, cz) < NAMING.reeds[0]) reeds++;
    if (reeds >= NAMING.reeds[1]) out.push(['marsh']);
    if (Rl.height) { const h0 = Rl.height(cx, cz); let m = 0; for (let k = 0; k < 16; k++) m += Rl.height(cx + Math.cos(k * Math.PI / 8) * NAMING.ring, cz + Math.sin(k * Math.PI / 8) * NAMING.ring) / 16; if (h0 - m > NAMING.hill) out.push(['hill']); else if (m - h0 > NAMING.hill) out.push(['hollow']); }
    let trees = 0; for (const t of S.trees) if (!t.stump && !t.gone && dist(t.x, t.z, cx, cz) < NAMING.woods[0]) trees++;
    if (trees >= NAMING.woods[1]) out.push(['woods']); else if (trees < NAMING.open && Rl.meadow && Rl.meadow(cx, cz)) out.push(['open']);
    let rock = 0; for (let b = z - NAMING.rock[0]; b <= z + NAMING.rock[0]; b++) for (let a = x - NAMING.rock[0]; a <= x + NAMING.rock[0]; a++) if (C.T.inside(a, b) && L.kind[IX(a, b)] === ROCK) rock++;
    if (rock >= NAMING.rock[1]) out.push(['rock']);
    if (S.animals.some((a) => a.type === 'deer' && !a.gone && a.hx != null && dist(a.hx, a.hz, cx, cz) < NAMING.deer)) out.push(['deer']);
    if (trip && trip.saw && trip.saw.soil >= NAMING.soil) out.push(['soil']);
    for (const f of out) f.push(FACT[f[0]].say);
    if (mum) {
      const wind = C.compass(cx - mum.x - 0.5, cz - mum.z - 0.5);
      if (WIND[wind]) out.push(['wind', `its place ${wind} of ${mum.name}`, wind, mum.id]);
      out.push(['mother', `${mum.name}, where its founders came from`, stem(mum), mum.id]);
    }
    return out;
  }
  // the first part of a village's name (Ember of Emberwick), for a daughter's name to take
  const stem = (v) => (v.named && v.named.parts ? v.named.parts[0] : v.name.replace(/(wick|stead|ham|ford|holt|combe|rest|by|den|thorpe|mouth|well|brook|burn|mere|water|fen|don|hill|low|dale|wood|hurst|field|ley|stone)$/, '') || v.name);
  const taken = (n) => S.villages.some((u) => low(u.name) === low(n)) || (S.rim || []).some((R) => R.name && low(R.name) === low(n));      // (build 65.1: and past the rim)
  // the name: the first part from one fact, the last from another (or a word for a dwelling, which claims nothing)
  function naming(v, mum, trip, F = facts(v.x, v.z, mum, trip)) {
    const firsts = [], lasts = [];
    for (const f of F) {
      const d = FACT[f[0]];
      if (f[0] === 'wind') firsts.push([WIND[f[2]], f]);
      else if (f[0] === 'mother') firsts.push([f[2], f]);
      else { if (d.first) for (const w of d.first) firsts.push([w, f]); if (d.last) for (const w of d.last) lasts.push([w, f]); }
    }
    for (const w of DWELL) lasts.push([w, null]);
    const cands = [];
    for (const [a, fa] of firsts) for (const [b, fb] of lasts) {
      if (fa === fb || low(a) === b || low(a).endsWith(b) || (fb && fa && fa[0] === fb[0])) continue;
      const n = a + b, score = (fb ? 2 : 0) + (fa[0] === 'mother' ? 0.5 : fa[0] === 'wind' ? 0.7 : 1.2) - (F.indexOf(fb) >= 0 ? F.indexOf(fb) * 0.05 : 0) + draw() * 0.6;
      cands.push([score, n, a, b, fa, fb]);
    }
    cands.sort((p, q) => q[0] - p[0]);
    const pickOf = (c, n) => ({ name: n, named: { from: [c[4], ...(c[5] ? [c[5]] : [])].map((f) => f.slice()), parts: [c[2], c[3]] } });
    for (const c of cands) if (!taken(c[1])) return pickOf(c, c[1]);
    // every such name is taken: a new one of the old, said so (the "New" names, then "Far")
    for (const pre of ['New', 'Far', 'Little']) for (const c of cands) { const n = `${pre} ${c[1]}`; if (!taken(n)) { const o = pickOf(c, n); o.named.again = c[1]; o.named.parts = [stem({ name: c[2] }), c[3]]; return o; } }
    return null;
  }
  const words = (named) => { const a = named.from.map((f) => f[1]); const line = `Named for ${a.length > 1 ? `${a[0]}, and for ${a[1]}` : a[0]}`; return named.again ? `${line}; there was a ${named.again} in the valley already.` : `${line}.`; };
  // a new village's name, made as it is founded (the first village is Emberwick, as it always was)
  C.nameVillage = (v, mum, trip) => {
    if (!S.villages.length || !mum) {
      v.name = 'Emberwick'; v.named = { from: [['fire', 'the embers of its first fire, lit where the first party stopped']], parts: ['Ember', 'wick'] }; v.named.line = words(v.named);
      v.tongue = S.rootTongue || (S.rootTongue = root());
      return;
    }
    const o = naming(v, mum, trip); if (!o) return;
    v.name = o.name; v.named = o.named; v.named.line = words(o.named);
    v.tongue = shifted(tongueOf(mum), mum.id, o.named.from.concat(facts(v.x, v.z, null, null)).map((f) => f[0]));
  };
  C.villageFacts = facts;
  // (build 65.1) The facts of ground past the rim, read off the land there as facts() reads the valley's: the river and the
  // lake, a ford, reeds, a hill or a hollow, the trees standing there now, a meadow, stone, the soil the scout turned (no
  // deer: nobody keeps count of the deer out there)
  function factsFar(x, z, mum, trip) {
    const Rl = rules(), cx = x + 0.5, cz = z + 0.5, LA = C.farLand(), out = [], has = (k) => out.some((f) => f[0] === k), kindAt = (a, b) => LA.tileAt(a, b)[0];
    const [rv, lk] = Rl.water ? Rl.water(cx, cz) : [1e9, 1e9];
    if (rv < NAMING.mouthRiver && lk < NAMING.mouthLake) out.push(['mouth']);
    let ford = false; for (let b = z - NAMING.ford; b <= z + NAMING.ford && !ford; b++) for (let a = x - NAMING.ford; a <= x + NAMING.ford; a++) { if (kindAt(a, b) !== SHALLOW) continue; if (Rl.water && Rl.water(a + 0.5, b + 0.5)[0] < 0) { ford = true; break; } }
    if (ford) out.push(['ford']);
    if (rv < NAMING.river && !has('mouth') && !ford) out.push(['river']);
    if (lk < NAMING.lake && !has('mouth')) out.push(['lake']);
    const pieces = [], R0 = Math.max(NAMING.reeds[0], NAMING.woods[0]);
    for (let b = Math.floor((cz - R0) / CH); b <= Math.floor((cz + R0) / CH); b++) for (let a = Math.floor((cx - R0) / CH); a <= Math.floor((cx + R0) / CH); a++) pieces.push(LA.piece(a, b));
    let reeds = 0; for (const p of pieces) for (const n of p.nodes) if (n.type === 'reed' && dist(n.x, n.z, cx, cz) < NAMING.reeds[0]) reeds++;
    if (reeds >= NAMING.reeds[1]) out.push(['marsh']);
    if (Rl.height) { const h0 = Rl.height(cx, cz); let m = 0; for (let k = 0; k < 16; k++) m += Rl.height(cx + Math.cos(k * Math.PI / 8) * NAMING.ring, cz + Math.sin(k * Math.PI / 8) * NAMING.ring) / 16; if (h0 - m > NAMING.hill) out.push(['hill']); else if (m - h0 > NAMING.hill) out.push(['hollow']); }
    let trees = 0; for (const p of pieces) for (const t of farTrees(S, p, S.far && S.far.pc[farKey(p.cx, p.cz)])) if (!t.cut && dist(t.x, t.z, cx, cz) < NAMING.woods[0]) trees++;
    if (trees >= NAMING.woods[1]) out.push(['woods']); else if (trees < NAMING.open && Rl.meadow && Rl.meadow(cx, cz)) out.push(['open']);
    let rock = 0; for (let b = z - NAMING.rock[0]; b <= z + NAMING.rock[0]; b++) for (let a = x - NAMING.rock[0]; a <= x + NAMING.rock[0]; a++) if (kindAt(a, b) === ROCK) rock++;
    if (rock >= NAMING.rock[1]) out.push(['rock']);
    if (trip && trip.saw && trip.saw.soil >= NAMING.soil) out.push(['soil']);
    for (const f of out) f.push(FACT[f[0]].say);
    if (mum) {
      const wind = C.compass(cx - mum.x - 0.5, cz - mum.z - 0.5);
      if (WIND[wind]) out.push(['wind', `its place ${wind} of ${mum.name}`, wind, mum.id]);
      out.push(['mother', `${mum.name}, where its founders came from`, stem(mum), mum.id]);
    }
    return out;
  }
  // a settlement past the rim's name (rim.js), made by the same rules from the ground it stands on
  C.nameRim = (R, mum, trip) => {
    const o = naming(R, mum, trip, factsFar(R.x, R.z, mum, trip));
    if (!o) { let i = 1; R.name = `${mum.name} Over the Rim`; while (taken(R.name)) R.name = `${mum.name} Over the Rim ${++i}`; R.named = { from: [['mother', `${mum.name}, where its founders came from`, stem(mum), mum.id]], parts: [mum.name, ''] }; R.named.line = words(R.named); return; }
    R.name = o.name; R.named = o.named; R.named.line = words(o.named);
    R.tongue = shifted(tongueOf(mum), mum.id, o.named.from.map((f) => f[0]));
  };
  C.villageFactsFar = factsFar;
}
