// Emberwick Saga: roofs (build 57, worlds of the second land). A household that plans a home, or must roof its hut
// again, weighs thatch against split shingles, and keeps its reasons (b.rw) for the building's and the people's cards.
//   Thatch is cheap and quick: reeds from the water's edge or straw from the harvest, laid in courses in a couple of
//   days. It greys and greens after a couple of years, lets the rain in after about four, and must be stripped and laid
//   again; and it catches more easily when a fire is about (wild.js burn).
//   Shingles want much more timber, split by a skilled hand (a woodworker, or with a froe from the smithy), and take
//   longer; but they last.
// The needs come first, in order: nobody plans shingles while the household has no roof over its head, while the
// stores are thin, or while the woodpile is short of what the fire wants laid by. Only once those are secure, and
// there is timber to spare beyond them, a hand who can split shingles, and the standing or the envy to want them (the
// head of the village, somebody well thought of, or a neighbour already under shingles), does a household choose them.
// Going from thatch to shingles later is a project of its own.
// Nothing here runs in a world of the first land: its huts are thatched as they always were, bit for bit.
import { best } from './world.js?b=65';
import { YEAR, ADULT } from './clock.js?b=65';
import { REROOF, stepsOf, needBy } from './build.js?b=65';
import { num } from './legends.js?b=65';

export const THATCH_LIFE = 4, MOSSY = 2, SPLITTER = 4.5, SHINGLE_WOOD = 14, STRAW_AT_HAND = 7, RENOWNED = 3;
// How good a hand is at riving wood into shingles: the better of their work with an axe and their craft.
export const splits = (q) => Math.max(q.skill.wood, q.skill.craft);
// The food a household wants put by before it spends on its roof: more as winter comes on.
export const foodWanted = (season) => (season >= 2 ? 120 : 60);
// How old a roof is, in years: from when it was laid (b.rt), or when the hut was finished.
export const roofAge = (b, t) => (t - (b.rt ?? b.t)) / YEAR;
// A roof's own lines for a card, from its record: what it is and why, and how it is wearing. [why, state]
export function roofLines(b, t) {
  if (b.kind !== 'hut') return null;
  const rw = b.rw, shingle = b.roof === 'shingle', word = shingle ? 'Shingled' : 'Thatched';
  const why = !rw ? `${word}, as every roof of the first land is.` : rw.old ? 'Thatched before records were kept.' : `${word}: ${rw.why}.`;
  let state = '';
  if (b.re) { const s = stepsOf(b.re)[b.re.step]; state = `Being ${b.re.roof === 'shingle' ? 'shingled' : 're-thatched'} now: ${s[0]}.`; }
  else if (b.prog >= 1 && !shingle && rw) { const y = roofAge(b, t); state = y >= THATCH_LIFE ? 'The thatch is worn through and lets the rain in.' : y >= MOSSY ? `The thatch is ${num(Math.floor(y))} years old, grey and mossy; it keeps the rain out about ${num(THATCH_LIFE)} years.` : 'The thatch is new.'; }
  else if (b.prog >= 1 && shingle) state = 'Split shingles last: they will not want doing again.';
  return { why, state };
}

export function installRoofs(C) {
  const { S, FX, emit, nm, calendar, village, note, gripe, plan, building } = C;
  const on = () => (S.gen || 1) >= 2;
  C.roofs = on;
  const huts = (v) => S.buildings.filter((b) => b.v === v.id && b.kind === 'hut');
  // Who can split shingles in a village: its best hand at woodwork (with an axe, or a crafter's tools), if good enough.
  const splitter = (v) => best(C.adults(v).filter((q) => splits(q) >= SPLITTER), (q) => splits(q) * 100 - q.id / 1e6);
  const reedsNear = (v) => S.nodes.some((n) => n.type === 'reed' && n.n >= 1 && Math.abs(n.x - v.x) < 60 && Math.abs(n.z - v.z) < 60);
  const and = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')}, and ${a[a.length - 1]}`);
  // Weigh thatch against shingles for p's household: a new home (h null), or their hut h roofed again.
  // Returns { roof, why (the words), k (each reason as [what, ...the facts it stands on]) }. (Called as C.chooseRoof, so
  // that test/honest.mjs can read each choice as it is made.)
  function chooseRoof(p, v, h = null) {
    const st = v.stock, se = calendar().season, k = [], words = [], need = [];
    // the needs, in order
    const home = C.home(p);
    if (!h && !(home && home.kind === 'hut' && home.prog >= 1)) { const tent = home && home.kind === 'tent'; need.push([tent ? 'canvas' : 'roofless', home ? home.id : 0]); words.push(tent ? 'the household slept under canvas and wanted the quickest roof' : 'the household had no roof over its head and wanted the quickest roof'); }
    const days = Math.floor(C.foodDays(v)), wantF = foodWanted(se);
    if (!need.length && days < wantF) { need.push(['food', days, se]); words.push(`${days < 1 ? 'the stores were empty' : `the stores held only ${days === 1 ? "one day's" : `${num(days)} days'`} food`}${se === 2 ? ' before winter' : se === 3 ? ' in winter' : ''}`); }
    const wood = Math.floor(st.wood), fire = Math.ceil(C.woodFor());
    if (!need.length && wood < fire) { need.push(['firewood', wood, fire]); words.push(`the woodpile held ${num(wood)}, short of the ${num(fire)} the fire wants laid by`); }
    // then the means, the hand, and the standing or the envy
    // (a neighbour's shingled roof: a hut of the village not their own, named by its owner while they live)
    const spare = wood - fire, sp = splitter(v), envied = huts(v).find((b) => b.roof === 'shingle' && b.prog >= 1 && b.id !== (h && h.id) && b.owner !== p.id && !(p.spouse && b.owner === p.spouse) && b.id !== p.home), eo = envied && C.living(envied.owner);
    const head = v.head === p.id, known = p.renown >= RENOWNED;
    const cando = [], cannot = [];
    if (!need.length) {
      if (spare >= SHINGLE_WOOD) { const hv = !!(v.firsts.harvest && S.t - (S.events.find((e) => e.id === v.firsts.harvest)?.t ?? -1e9) < 60 * 24); k.push(['spare', wood, fire, hv ? 1 : 0]); cando.push(`wood to spare${hv ? ' after the harvest' : ''} (${num(wood)} in the pile)`); }
      else { k.push(['nospare', wood, fire]); cannot.push(`the woodpile (${num(wood)}) had too little to spare for shingles`); }
      if (sp) { k.push(['splitter', sp.id, sp.name]); cando.push(sp.id === p.id ? `${p.name} can split shingles` : `${sp.name} can split shingles`); }
      else if (v.has.smithy) { k.push(['smithy']); cando.push('the smithy can forge a froe to split them'); }
      else { k.push(['nosplitter']); cannot.push(`nobody in ${v.name} can split shingles`); }
      if (envied) { k.push(['envy', envied.id, eo ? eo.name : '']); cando.push(eo ? `${eo.name}'s roof is shingled` : `a neighbour's roof is shingled`); }
      else if (head) { k.push(['head', p.id]); cando.push(`${p.name} is the head of ${v.name}`); }
      else if (known) { k.push(['renown', p.id]); cando.push(`${p.name} is well thought of`); }
      else { k.push(['plain']); cannot.push(`nobody in ${v.name} had a shingled roof to match`); }
    }
    if (!need.length && !cannot.length) return { roof: 'shingle', why: and(cando), k };
    // thatch: the first need not met, or what stood in the way of shingles; and what the thatch is to come from
    const out = need.length ? [...need] : k.filter((x) => x[0] === 'nospare' || x[0] === 'nosplitter' || x[0] === 'plain');
    const said = need.length ? words.slice() : cannot.slice();
    if (st.thatch >= STRAW_AT_HAND) { out.push(['straw', Math.floor(st.thatch)]); said.push('straw was to hand'); }
    else if (reedsNear(v)) { out.push(['reeds']); said.push('reeds grow by the water nearby'); }
    return { roof: 'thatch', why: and(said), k: out };
  }
  C.chooseRoof = chooseRoof;
  // A hut being marked out (town.js FX.mark): its roof chosen now, and why.
  C.roofPlanned = (p, v, b) => { if (!on() || b.kind !== 'hut') return; const c = C.chooseRoof(p, v); b.roof = c.roof; b.rw = { t: S.t, by: p.id, why: c.why, k: c.k }; };
  // A world saved before roofs were chosen: every hut thatched, its record saying so.
  C.roofRecords = () => { if (!on()) return; for (const b of S.buildings) if (b.kind === 'hut' && !b.rw) { b.roof = 'thatch'; b.rw = { old: 1 }; } };
  // --- wear, and the wish for something better ----------------------------------------------------------------------
  // Once a day: the households under thatch past its time grumble at every wet night; those whose needs are met, with
  // timber to spare, a splitter and a neighbour under shingles (or standing of their own), come to want shingles.
  C.roofDaily = (v) => {
    if (!on()) return;
    const wet = S.weather.rained || S.weather.kind !== 'clear';
    for (const b of huts(v)) {
      if (b.prog < 1 || b.re || b.roof === 'shingle') continue;
      const age = roofAge(b, S.t), folk = C.adults(v).filter((q) => q.home === b.id); if (!folk.length) continue;
      const lead = folk.find((q) => q.id === b.owner) || folk.find((q) => q.id === C.living(b.owner)?.spouse) || folk[0];
      if (age >= THATCH_LIFE) { for (const q of folk) { gripe(q, 'leak', wet ? 0.35 : 0.06); if (wet) note(q, 'The old thatch let the rain in.'); } }
      else if (age >= 1 && shingleable(lead, v, b)) gripe(lead, 'shingle', 0.1);
    }
  };
  const shingleable = (p, v, h) => C.chooseRoof(p, v, h).roof === 'shingle';
  // (town.js WANT) whether p's home is a hut whose roof wants doing, and nobody in the village is at one already
  C.roofDue = (p, v, k) => {
    if (!on()) return false; const h = C.home(p);
    if (!h || h.kind !== 'hut' || h.prog < 1 || h.re || h.roof === 'shingle' || S.buildings.some((b) => b.v === v.id && b.re)) return false;
    return k === 'leak' ? roofAge(h, S.t) >= THATCH_LIFE : roofAge(h, S.t) >= 1;
  };
  C.roofLabel = (k) => (k === 'leak' ? 'see to the old thatch' : 'plan shingles for the roof');
  C.proposeRoof = (p, v, k) => {
    const h = C.home(p); if (!h || h.kind !== 'hut') return false;
    if (k === 'shingle' && !shingleable(p, v, h)) { p.gripe.shingle = 0; note(p, 'Shingles will have to wait.'); return false; }
    const [dx, dz] = C.door(h);
    plan(p, 'reroof', [['go', dx + 0.3, dz + 0.6], ['face', h.x + h.w / 2, h.z + h.d / 2], ['do', 90, 'lookup'], ['fx', 'reroof', h.id, k]], k === 'leak' ? 'The old thatch lets the rain in. The roof must be done again.' : 'We could put shingles on the roof now.');
  };
  FX.reroof = (p, id, k) => {
    const h = building(id), v = village(p.village);
    if (!h || h.prog < 1 || h.re || h.roof === 'shingle' || S.buildings.some((b) => b.v === v.id && b.re)) { note(p, 'The roof is in hand already.'); return false; }
    const c = C.chooseRoof(p, v, h);
    if (k === 'shingle' && c.roof !== 'shingle') { p.gripe.shingle = 0; note(p, `Shingles will have to wait: ${c.why}.`); return false; }
    const doing = c.roof === 'shingle' ? 'shingle' : 're-thatch', o = C.living(h.owner), whose = h.owner === p.id || (p.spouse && h.owner === p.spouse) ? 'the household\'s' : o ? `${o.name}'s` : 'a';
    const ev = emit('plan', `${nm(p)} set out to ${doing} ${whose} hut in ${v.name}: ${c.why}.`, { who: [p.id], v: v.id, x: h.x, z: h.z, w: 1, d: { roof: c.roof, b: h.id, re: k } });
    h.re = { kind: 'reroof', roof: c.roof, step: 0, work: 0, got: { wood: 0, thatch: 0 }, by: {}, t: S.t, owner: p.id, gripe: k, why: c.why, k: c.k, ev };
    for (const q of S.people) if (!q.gone && q.home === h.id) { q.gripe.leak = 0; q.gripe.shingle = 0; if (q.age >= ADULT) q.proj = h.id; }
    p.proj = h.id; C.treeRev++; C.postJobs(v);
  };
  // Work on a roof being done again (work.js FX.build): its two steps, then the roof is the new one and its record with it.
  C.reroofWork = (p, b, eff, hours) => {
    const r = b.re, steps = stepsOf(r), v = village(b.v); r.work += eff; r.by[p.id] = (r.by[p.id] || 0) + hours; C.learn(p, 'build', 'build', hours);
    while (r.step < steps.length && r.work >= steps[r.step][1] - 1e-6) {
      const done = steps[r.step]; r.work -= done[1]; r.step++; C.treeRev++; C.flash.push({ b: b.id, step: -r.step });
      note(p, r.step < steps.length ? `Done: ${done[0]}. Next, ${steps[r.step][0]}.` : `Done: ${done[0]}.`);
      if (r.step < steps.length) { const need = needBy(r, r.step); for (const x in need) if ((r.got[x] || 0) < need[x]) r.work = 0; }
    }
    if (r.step < steps.length) return;
    b.roof = r.roof; b.rw = { t: r.t, by: r.owner, why: r.why, k: r.k, re: 1 }; b.rt = S.t; b.re = undefined; C.buildRev++; C.treeRev++;
    for (let dz = 0; dz < b.d; dz++) for (let dx = 0; dx < b.w; dx++) C.dirty.add((b.z + dz) * S.N + b.x + dx);
    for (const q of S.people) if (q.proj === b.id) q.proj = 0;
    const top = C.living(+best(Object.keys(r.by), (x) => r.by[x])) || p, n = Object.keys(r.by).length, o = C.living(b.owner);
    const did = r.roof === 'shingle' ? 'shingled' : 're-thatched', others = n > 1 ? `${n - 1} other${n > 2 ? 's' : ''}` : '';
    emit('built', o === top ? `${nm(top)} ${did} their own hut in ${v.name}${others ? `, with ${others} to help` : ''}.` : `${nm(top)} ${others ? `and ${others} ` : ''}${did} ${o ? `${o.name}'s hut` : 'a hut'} in ${v.name}.`, { who: [top.id], v: v.id, x: b.x, z: b.z, because: [r.ev], w: 1, d: { roof: r.roof, b: b.id } });
    C.postJobs(v);
  };
  // How readily a roof catches when a fire is beside it (wild.js burn): thatch more, shingles less.
  C.roofCatch = (b) => (!on() || !b || b.kind !== 'hut' ? 1 : b.roof === 'shingle' ? 0.5 : 1.5);
}
