// Emberwick Saga, the teller (build 37): what a tap on the picture finds and says, asked of the world beside the
// simulation (moved here from the page's beasts.js, statics.js, houseview.js, groundview.js, folk.js and inview.js, which
// read the world to answer it). The page asks for these through the route, of the world it shows (page/route.js 'shown').
//   lines      a thing's line: an animal (its sex and age, its young, its fleece, whose flock), a lamp, a tree, a stump,
//              a bush, a building (what it is, who chose its spot and why, how far along), the path underfoot
//   tell(x, z) what a tap that found nothing to open says: an animal, a lamp, a tree, a bush, the path (build 24's order)
//   pick(kind, x, z, s)  the candidates of one picker that stands still or is the world's own (the gathering 12, a grave
//              30, an animal 35, a lamp 36, the fire 38, a building 45, a tree or a bush 80, the village's green 85)
//   list(kind) a pickable kind's instances, as refs ('Pick from what is in view')
//   colorsOf(p) the colours of somebody's face and clothes, for the small face on their card
//   belt()     the weather's powers: each with its allowance left and what the last press came to
import { YEAR, DAY, ADULT, ELDER, WALKS } from '../sim.js?b=72';
import { BUILD, needBy, stepsOf } from '../build.js?b=72';
import { roofLines } from '../roofs.js?b=72';
import { NAME } from '../town.js?b=72';
import { GRASS, boxOf } from '../world.js?b=72';
import { sim, S, village, years } from './base.js?b=72';

const at = [0, 0, -1];
// --- animals ----------------------------------------------------------------------------------------------------------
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
// What a tap on an animal says (and its card's line): what it is, its age, its young, its fleece, whose flock.
export function animalLine(a) {
  const y = (S.t - a.born) / YEAR, f = a.sex === 'f', small = y < 0.75, v = a.v && village(a.v), due = a.due ? Math.max(1, Math.round((a.due - S.t) / 24)) : 0;
  const name = a.type === 'sheep' ? (small ? `A ${f ? 'ewe' : 'ram'} lamb` : f ? 'A ewe' : 'A ram') : a.type === 'deer' ? (small ? `A ${f ? 'doe' : 'buck'} fawn` : f ? 'A doe' : 'A stag') : small ? `A wolf cub, ${f ? 'female' : 'male'}` : f ? 'A she-wolf' : 'A dog wolf';
  return `${name}, ${years(y)}${due ? `, ${a.type === 'sheep' ? 'in lamb' : 'carrying a fawn'}, due in ${due > 13 ? `${Math.round(due / 7)} weeks` : `${due} day${due === 1 ? '' : 's'}`}` : ''}${HEEL[a.type] && y * 12 < HEEL[a.type] && a.mum && S.animals.some((m) => m.id === a.mum && !m.gone) ? ', keeping by its mother' : ''}${fleece(a, y, v)}${v ? `. One of ${v.name}'s flock` : ''}.${a.type === 'wolf' ? packWhy(a) : ''}`;
}
// (build 40) what a pack a god called in is about, from the pack's own state (wild.js called): its card says why
function packWhy(a) {
  const pk = S.packs.find((x) => x.id === a.pack); if (!pk || !pk.sent) return '';
  const near = (x, z) => { let b = null, bd = 45; for (const u of S.villages) { if (!u.pop) continue; const d = Math.hypot(u.x - x, u.z - z); if (d < bd) { bd = d; b = u; } } return b; }, v = near(pk.x, pk.z), tv = pk.target && village(pk.target);
  const hrs = (h) => { const n = Math.max(1, Math.round(h)); return n < 48 ? `${n} hour${n === 1 ? '' : 's'}` : `${Math.round(n / 24)} days`; };
  if (pk.mode === 'leave') return ` Its pack is going back to the hills: ${pk.left}.`;
  if (pk.mode === 'raid' && tv) return ` Hunger has brought its pack down on ${tv.name} in the dark.`;
  if (pk.mode === 'stalk' && tv) return ` Hungry, its pack is working down toward ${tv.name}.`;
  const since = S.t - (pk.fed ?? pk.t0 ?? S.t);
  if (pk.why === 'fed' && since < 12) return ` Its pack pulled down a deer ${hrs(since)} ago.`;
  if (pk.why === 'deer') return ` Its pack is following the deer${v ? ` near ${v.name}` : ''}: nothing caught for ${hrs(since)}.`;
  if (pk.why === 'hungry') return ` Its pack is hungry: nothing caught for ${hrs(since)}${v ? ` about ${v.name}` : ''}.`;
  return ` It came in from the edge of the land with its pack, as if called${v ? `, toward ${v.name}` : ''}.`;
}
function nearestAnimal(x, z) { let a = null, bd = 1.0; for (const o of S.animals) { if (o.gone) continue; sim.pos(o, at); const d = Math.hypot(at[0] - x, at[1] - z - 0.2); if (d < bd) { bd = d; a = o; } } return a ? [a, bd] : null; }

// --- lamps, trees, bushes ---------------------------------------------------------------------------------------------
// What a lamp, a tree or a bush is, in a line: said by a tap that finds nothing else (tellers), and the now-line of its card.
export function lampLine(l) { const by = sim.person(l.by); return `${l.kind ? 'An iron lantern' : 'A torch on a post'} beside the path${by ? `, set there by ${by.name}` : ''}. ${l.lit ? (l.kind ? 'It will burn till morning.' : 'It is lit: a torch lasts about six hours.') : 'Somebody lights it at dusk with a brand from the fire.'}`; }
export function treeLine(t) {
  const oak = !!t.kind, kind = oak ? 'oak' : 'pine', an = oak ? 'An' : 'A', yrs = Math.max(1, Math.round(t.age * 0.6));       // a tree's age counts growing seasons at five to three
  if (t.stump) return oak && !t.rot ? 'An oak stump. It will send up new shoots.' : `${an} ${kind} stump, rotting where it stands.`;
  if (t.dead) return `A dead ${kind}, still standing. It will come down in a few years, if nobody fells it for firewood first.`;
  return `${an} ${kind}${t.age < 10 ? ' sapling' : ''}, about ${yrs} year${yrs === 1 ? '' : 's'} old${t.cop ? ', grown again from a cut stump' : ''}${t.age / t.span > 0.8 ? ', and near the end of its time' : t.age >= 30 ? ', old enough to seed' : ''}.`;
}
export function bushLine(n) { const y = (S.t - n.born) / YEAR; return y < 2 ? `A young bush, ${years(y)}: it will not bear for another ${Math.max(1, Math.round((2 - y) * 12))} months.` : `A berry bush, ${years(y)}: ${n.n >= 2 ? `${Math.floor(n.n)} handfuls of berries on it` : 'nothing on it now'}.`; }

// --- buildings --------------------------------------------------------------------------------------------------------
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const frac = (b) => (b.prog >= 1 ? 1 : Math.min(1, b.work / stepsOf(b)[b.step][1]));
// What a building is, who decided it should stand there and why, and how far along it is.
export function describe(b) {
  const v = village(b.v), def = BUILD[b.kind], n = def.steps.length, owner = b.owner ? sim.person(b.owner) : null, home = S.people.filter((p) => p.home === b.id), name = NAME[b.kind] || `a ${b.kind}`;
  let t;
  // (build 72) a ruin: what it was, since when it stood empty, and why (ruins.js)
  if (b.kind === 'ruin' && b.ruin) { const wn = (NAME[b.was] || `a ${b.was}`).replace(/^an? /, ''), y = sim.calendar(b.ruin[2]).year; return b.ruin[1] === 'dead' ? `A ruin: once the ${wn} of ${v ? v.name : 'a settlement'}, where nobody has lived since Year ${y}. Its roof has fallen in.` : `A ruin: once ${owner ? `${owner.name}'s` : 'a'} ${wn}${v ? ` at ${v.name}` : ''}. Nobody lived in it from Year ${y}, and its roof has fallen in.`; }
  if (b.gave) {
    // (build 58) a site given up: when and why, as the record has it (work.js giveUp), what still stands, what lies loose
    const g = b.gave, loose = ['stone', 'wood', 'thatch'].map((r) => [r, Math.floor(sim.C.siteLoose(b, r))]).filter((x) => x[1] >= 1).map(([r, n]) => `${n} ${r}`);
    t = `${cap(name)}, given up. ${v ? v.name : 'Its village'} gave it up on ${sim.calendar(g.t).label}: ${g.why}. ${b.step ? `${b.step} of its ${n} steps still stand${b.step === 1 ? 's' : ''}; it is falling in, a step a week.` : 'Nothing of it stands; the ground will be bare within the week.'}${loose.length ? ` ${loose.join(' and ')} lie loose for the taking.` : ''}`;
  } else if (b.prog < 1) {
    const need = needBy(b, b.step), short = Object.keys(need).filter((k) => (b.got[k] || 0) < need[k]).map((k) => `${need[k] - (b.got[k] || 0)} ${k}`);
    t = `${cap(name)} in the making. Step ${b.step + 1} of ${n}: ${stepsOf(b)[b.step][0]}, ${Math.round(frac(b) * 100)}% done${short.length ? `, waiting for ${short.join(' and ')}` : ''}.`;
  } else if (b.kind === 'field') {
    const beds = b.w * b.d;
    t = `A field of ${v?.name}: ${b.stage === 'grow' ? `the corn is ${Math.round((b.grow || 0) * 100)}% grown` : b.stage === 'ripe' ? `ripe, ${b.reaped || 0} of ${beds} beds reaped` : b.stage === 'stubble' ? 'in stubble after the harvest' : b.sown ? `${b.sown} of ${beds} beds sown` : 'tilled and waiting for seed'}.`;
  } else t = `${cap(name)} in ${v?.name}.`;
  if (owner) t += ` ${owner.name} chose the spot${b.why ? `: ${b.why}` : ''}.`;
  if (home.length) t += ` Home to ${home.map((p) => p.name).join(', ')}.`;
  return t;
}
// (build 57) A hut's roof, and why it is thatch or shingles (roofs.js roofLines): [why, how it is wearing], or null.
export const roofOf = (b) => roofLines(b, S.t);

// --- the path underfoot -----------------------------------------------------------------------------------------------
function pathLine(x, z) {
  const L = S.land, [X0, Z0, W, H] = boxOf(S);
  if (x >= X0 && z >= Z0 && x < X0 + W && z < Z0 + H) {
    const i = (Math.floor(z) - Z0) * W + Math.floor(x) - X0, r = L.road[i], w = L.wear[i];
    if (r) return r > 1 ? 'A cobbled road: dressed stone, firm in any weather. People walk three tenths faster on it than over grass, and choose it when they can.' : 'A gravelled path: a quarter faster than walking over grass, and no mud when it rains.';
    if (L.kind[i] === GRASS && w >= 200) return 'A path beaten bare by feet: a fifth faster than the grass beside it, except when rain turns it to mud.';
    if (L.kind[i] === GRASS && w > 40) return 'A line worn in the grass. If people keep walking it, it will become a path; if they stop, the grass will have it back by the end of a summer.';
  }
  return null;
}

// What a tap on something that opens nothing says, asked in build 24's order: an animal, a lamp, a tree, a bush, the path.
const TELLERS = [
  (x, z) => { const n = nearestAnimal(x, z); return n ? animalLine(n[0]) : null; },
  (x, z) => { const l = S.lamps.find((q) => Math.hypot(q.x - x, q.z - z - 0.3) < 0.8); return l ? lampLine(l) : null; },
  (x, z) => { let t = null, bd = 0.9; for (const o of S.trees) { const d = Math.hypot(o.x - x, o.z - z - 0.25); if (d < bd) { bd = d; t = o; } } return t ? treeLine(t) : null; },
  (x, z) => { const n = S.nodes.find((q) => q.type === 'bush' && Math.hypot(q.x - x, q.z - z - 0.2) < 0.8); return n ? bushLine(n) : null; },
  pathLine,
];
export function tell(x, z) { for (const t of TELLERS) { const line = t(x, z); if (line) return line; } return null; }

// --- what a tap finds ---------------------------------------------------------------------------------------------------
const GREEN = 9;
const PICK = {
  // the gathering (12): CV3 makes conversations records; until then a tap at the fire's centre finds the fire itself
  gathering: (x, z) => { let out = null; for (const b of S.buildings) if (b.kind === 'hearth') { const d = Math.hypot(b.x + 0.5 - x, b.z + 0.5 - z); if (d < 0.6) (out ||= []).push({ ref: `b${b.id}`, d, r: Infinity }); } return out; },
  // a grave finds the grave (its card names who lies in it and opens theirs)
  grave: (x, z) => { let out = null; for (const g of S.graves) if (Math.abs(g.x + 0.5 - x) < 0.8 && Math.abs(g.z + 0.5 - z) < 0.9) (out ||= []).push({ ref: `g${g.id}`, d: Math.hypot(g.x + 0.5 - x, g.z + 0.5 - z), r: Infinity }); return out; },
  animal: (x, z, s) => { const n = nearestAnimal(x, z); return n ? [{ ref: `an${n[0].id}`, d: n[1], r: 1.0 * s }] : null; },
  // a lamp (36), or a tree, a stump or a bush (80): each within the reach its line was always told at
  lamp: (x, z) => { let out = null; for (const l of S.lamps) { const d = Math.hypot(l.x - x, l.z - z - 0.3); if (d < 0.8) (out ||= []).push({ ref: `lp${l.id}`, d, r: Infinity }); } return out; },
  // the building under the point; the village's fire is its own kind, picked before the buildings (38)
  fire: (x, z) => { let out = null; for (const q of S.buildings) if (q.kind === 'hearth' && x >= q.x - 0.25 && x < q.x + q.w + 0.25 && z >= q.z - 0.6 && z < q.z + q.d + 0.1) (out ||= []).push({ ref: `b${q.id}`, d: Math.hypot(q.x + 0.5 - x, q.z + 0.5 - z), r: Infinity }); return out; },
  building: (x, z) => { let out = null; for (const q of S.buildings) if (q.kind !== 'hearth' && x >= q.x && x < q.x + q.w && z >= q.z - 0.5 && z < q.z + q.d) (out ||= []).push({ ref: `b${q.id}`, d: Math.hypot(q.x + q.w / 2 - x, q.z + q.d / 2 - z), r: Infinity }); return out; },
  tree: (x, z) => {
    let out = null;
    for (const o of S.trees) { const d = Math.hypot(o.x - x, o.z - z - 0.25); if (d < 0.9) (out ||= []).push({ ref: `tr${o.id}`, d, r: Infinity }); }
    for (const n of S.nodes) if (n.type === 'bush') { const d = Math.hypot(n.x - x, n.z - z - 0.2); if (d < 0.8) (out ||= []).push({ ref: `tr${n.id}`, d, r: Infinity }); }
    return out;
  },
  // the village (85): a tap on its green, the ground about its fire that nothing else claims
  village: (x, z) => { let out = null; for (const v of S.villages) { if (!v.pop) continue; const d = Math.hypot(v.x + 0.5 - x, v.z + 0.5 - z); if (d < GREEN) (out ||= []).push({ ref: `v${v.id}`, d, r: Infinity }); } return out; },
  // (a person is not picked at the very middle of a fire: that is the fire's, folk.js)
  hearth: (x, z) => (S.buildings.some((b) => b.kind === 'hearth' && Math.abs(b.x + 0.5 - x) < 0.4 && Math.abs(b.z + 0.5 - z) < 0.4) ? [] : null),
};
export const pick = (kind, x, z, s = 1) => (PICK[kind] ? PICK[kind](x, z, s) : null);
// every pickable kind's instances, as refs (the same records the pickers find)
const LIST = {
  person: () => S.people.filter((p) => !p.gone && !p.in && p.age >= WALKS).map((p) => `p${p.id}`),
  gathering: () => [],                                                       // (until conversations are records, CV3)
  grave: () => S.graves.map((g) => `g${g.id}`),
  animal: () => S.animals.map((a) => `an${a.id}`),
  lamp: () => (S.lamps || []).map((l) => `lp${l.id}`),
  fire: () => S.buildings.filter((b) => b.kind === 'hearth').map((b) => `b${b.id}`),
  building: () => S.buildings.filter((b) => b.kind !== 'hearth').map((b) => `b${b.id}`),
  tree: () => [...S.trees.map((t) => `tr${t.id}`), ...S.nodes.filter((n) => n.type === 'bush').map((n) => `tr${n.id}`)],
  village: () => S.villages.filter((v) => v.pop).map((v) => `v${v.id}`),
};
export const list = (kind) => (LIST[kind] ? LIST[kind]() : []);

// --- a face -------------------------------------------------------------------------------------------------------------
// The colours of somebody's face and clothes, for the small face on their card (drawn from their looks, as the sprite is:
// folk.js keeps the same colours for the picture).
const SKIN = ['#f0d2b4', '#e6c19c', '#d6a77e', '#c08c62', '#a06e4a', '#7a5238', '#5f3f2e'], HAIR = ['#231d22', '#3b2a20', '#5a3a24', '#7a4a2a', '#a8672e', '#c99a4a', '#dcc070'];
const CLOTH = ['#c9453d', '#e2a232', '#4b80c2', '#8b60b2', '#4f7d44', '#b8573f', '#2f5f9e', '#c9762e', '#35543b', '#7a2f8a', '#3f8b8a', '#a8804a'];
const famCol = (name) => { let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) | 0; return CLOTH[Math.abs(h) % CLOTH.length]; };
export function colorsOf(p) {
  const g = p.g, old = p.age > ELDER;
  return { skin: SKIN[Math.min(6, Math.floor(g.skin * 7))], hair: old ? '#d9d6cc' : g.red > 0.88 ? '#c2502e' : HAIR[Math.min(6, Math.floor(g.hair * 7))], cloth: famCol(p.family), kid: p.age < ADULT };
}
// the belt (page/belt.js, and valley.html's powers; moved here from tell.js so that a page may ask it without the
// cards and books): each power, how much of its allowance is left, and what the last press came to, from the
// world's own record of it (sim.hand: wild.js). Said only of what is so: 'now' it was answered then; 'wait' it waits its
// turn behind the god's own wait; 'spent' none was left, and it went only to what is gathering, which fades by the hour.
const POWERS = [['rain', 'Rain', 'Rain', 'Breaks a drought, puts out fires, swells the crops.'], ['lightning', 'Lightning', 'Bolt', 'Strikes the tallest thing near where you point. Trees and roofs burn.'], ['wolves', 'Wolves', 'Pack', 'A hungry pack comes in from the wild toward where you point. It hunts what is there, and goes back to the hills when nothing is left.'], ['stranger', 'Stranger', 'Guest', 'A household comes up the road, a week at the most. A settlement that cannot feed them to the harvest sends them on.'], ['bounty', 'Bounty', 'Bloom', 'Feeds the hungry, in any season: the land about a settlement short of food bears. Elsewhere, rich soil and heavy bushes.'], ['star', 'Falling star', 'Star', 'Sky-iron lands where you point. Whoever finds it carries it to a smith.'],
  // (build 42) the blessings: each answers a harm, and with none where it is pressed it does nothing, and is not spent
  ['calm', 'Calm the storm', 'Calm', 'Breaks up the storm, or one gathering from your lightning. Those sheltering come out. Two a day.'], ['warn', 'Warn a settlement', 'Omen', 'A white heron circles over the settlement nearest you. They act on the harm truly coming (fire, wolves, a storm, hunger), or wonder at it if none is. Three a day.'], ['heal', 'Help the sick', 'Heal', 'Eases the sick one nearest where you press, or all the sick under a roof you press on. Three a day.'],
  // (build 58) a hand to the work: neither waits its turn, and with nothing to answer it does nothing and is not spent
  ['hasten', 'Hasten', 'Hasten', 'Whoever you press on works faster at the task in hand: what is left of its work takes half the time, an hour less at the most. Only the labour: nothing it is made of changes. Once a task. Twelve a day.'],
  ['blessing', 'A blessing', 'Bless', 'The settlement nearest where you press works 15% faster for six hours. Not on a settlement blessed already. Three a day.']];
const hm = (t) => { const m = Math.floor(((t % 24) + 24) % 24 * 60 + 1e-6); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const secs = (ms) => { const s = Math.max(1, Math.ceil(ms / 1000)); return s < 90 ? `${s} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`; };
export function belt() {
  const all = sim.hand ? sim.hand() : {};
  return POWERS.map(([k, label, short, tip]) => {
    const H = all[k] || { max: 0, a: 0, q: 0, how: '' }, left = Math.max(0, Math.floor(H.a + 1e-9) - H.q), more = H.a < H.max ? S.t + (Math.floor(H.a + 1e-9) + 1 - H.a) * (H.per || 24) / H.max : null;
    const by = more == null ? '' : more - S.t >= 24 ? `in ${Math.ceil((more - S.t) / 24 - 1e-9)} days` : `by ${hm(more)}`;      // (build 40: a household a week fills over days)
    const of = `${left} of ${H.max} left${left < H.max && more != null ? `; one more ${by}` : ''}.`, fresh = H.tp != null && H.m >= 0.5;
    const why = H.how === 'wait' && H.q ? `${H.q} of your presses ${H.q > 1 ? 'wait' : 'waits'} ${H.q > 1 ? 'their' : 'its'} turn: the next in ${secs(H.next - S.ms)}. ${of}`
      : k === 'lightning' && H.calm > S.t && H.m >= 0.5 ? `The sky is calmed until ${hm(H.calm)}: no storm gathers before then. ${of}`
      : H.how === 'spent' && fresh ? `${k === 'lightning' ? 'The storm is gathering' : k === 'rain' ? 'The rain is gathering' : 'Nothing more comes of it now'}: ${H.n} of your presses since ${hm(H.from)}. ${of}`
        : H.how === 'none' && H.tn != null && S.t - H.tn < 1 ? `Nothing came of your press at ${hm(H.tn)}: ${H.no}. It was not spent. ${of}`
        : H.how === 'now' && H.last != null && S.ms - H.last < 3600000 ? `Your press was answered at ${hm(H.last / 3600000)}. ${of}` : `${tip} ${of}`;
    return { k, label, short, tip, left, max: H.max, frac: H.max ? Math.max(0, H.a - H.q) / H.max : 0, n: H.n || 0, how: H.how, why };
  });
}
