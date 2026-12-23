// Emberwick, the new page: what the views read of the world. Everything here is read from the simulation as it stands
// (sim.S, and sim.story: the record read as stories, lives, families, villages, legends and customs) and from the
// teller's lines (tell/lines.js: what a building, an animal, a lamp or a tree is). Nothing is written to the world, and
// no sentence about a villager is made up here: what they are doing is their own line (p.say), why is the reason the
// simulation recorded when they chose (p.why), a story's sentence and cause are the record's (sim.story).
import { ADULT, ELDER, WALKS, MS, YEAR } from '../saga/sim.js?b=73';
import { boxOf } from '../saga/world.js?b=73';
import { NAME } from '../saga/town.js?b=73';
import { ILL } from '../saga/sick.js?b=73';
import { colorsOf, describe, animalLine, lampLine, treeLine, bushLine } from '../saga/tell/lines.js?b=73';
import { roofLines } from '../saga/roofs.js?b=73';
import { cap, many } from './dom.js?b=73';

export { colorsOf };
export const time12 = (h) => { const m = Math.floor((((h % 24) + 24) % 24) * 60 + 1e-6), hh = Math.floor(m / 60), mm = m % 60; return `${hh % 12 || 12}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'am' : 'pm'}`; };
export const span = (ms) => { const m = Math.round(ms / 60000), h = Math.round(m / 60), d = Math.round(h / 24); return m < 90 ? many(Math.max(1, m), 'minute') : h < 48 ? `${h} hours` : d < 350 ? `${d} days` : d < 380 ? 'a year' : `${(d / 365).toFixed(1)} years`; };
// the hour in words, from where the sun is (sim.sun: when it rises and sets today)
export function clock(sim) {
  const S = sim.S, h = S.t % 24, sun = sim.sun(), cal = sim.calendar();
  const part = Math.abs(h - sun.up) <= 0.75 ? 'Dawn' : Math.abs(h - sun.down) <= 0.75 ? 'Dusk' : h < sun.up || h > sun.down + 3 ? 'Night' : h > sun.down ? 'Evening' : h < 12 ? 'Morning' : 'Afternoon';
  return { time: time12(h), part, dark: h < sun.up || h > sun.down, date: cal.label, cal, up: time12(sun.up), down: time12(sun.down) };
}
export const SKY = { clear: 'Clear', rain: 'Raining', storm: 'A storm', snow: 'Snowing', cloud: 'Cloudy', fog: 'Fog' };
export const weather = (sim) => { const w = sim.S.weather; return `${SKY[w.kind] || cap(w.kind)}, ${Math.round(w.temp)}°`; };
export const when = (sim, t) => { const a = sim.story.ago(t); return { rel: cap(a.rel), full: a.full, time: time12(t % 24) }; };

// --- people -----------------------------------------------------------------------------------------------------------
export const village = (sim, id) => sim.S.villages.find((v) => v.id === id) || null;
export const alive = (sim, id) => sim.S.people.find((p) => p.id === id && !p.gone) || null;
export const anyone = (sim, id) => sim.person(id) || null;
export const isDead = (sim, p) => !!(p && (p.dead || sim.S.dead[p.id]));
const ageWords = (p) => (p.age < 1 / 12 ? 'newborn' : p.age < 1 ? `${many(Math.floor(p.age * 12), 'month')} old` : `${many(Math.floor(p.age), 'year')} old`);
const roleOf = (p) => (p.age < WALKS ? 'Infant' : cap(p.role || 'villager'));
// what somebody is like, from what they were born with (p.g): only what stands out
const TRAITS = [['str', 'Strong'], ['wit', 'Sharp'], ['warm', 'Warm-hearted'], ['nerve', 'Brave'], ['dil', 'Hard-working'], ['zest', 'Lively'], ['honest', 'Honest']];
const traitsOf = (p) => (p.g ? TRAITS.filter(([k]) => p.g[k] >= 0.72).sort((a, b) => p.g[b[0]] - p.g[a[0]]).slice(0, 3).map((t) => t[1]) : []);
const NEEDS = [['food', 'Fed'], ['thirst', 'Watered'], ['rest', 'Rested'], ['warm', 'Warm'], ['social', 'Company'], ['joy', 'Joy']];
export const short = (sim, p) => { const v = village(sim, p.village); return `${roleOf(p)}${v ? ` of ${v.name}` : ''}`; };
// One row of a list of people: who, what they are, and one word for how they are.
export function row(sim, p) {
  const dead = isDead(sim, p);
  return { id: p.id, name: p.name, family: p.family, full: `${p.name} ${p.family}`, sub: dead ? (p.left ? (p.rim ? 'Went over the rim' : 'Left the valley') : `Died ${sim.calendar(p.died).label}`) : short(sim, p), state: dead ? '' : p.sick ? 'sick' : p.asleep ? 'asleep' : '', dead, colors: colorsOf(p), village: p.village };
}
export const everyone = (sim) => sim.S.people.filter((p) => !p.gone).map((p) => row(sim, p)).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id - b.id));
// A person's page. The living: their own line now, the reason recorded when they chose, what else they weighed, their
// mind's last lines, how they are. The dead: when and of what, as the record has it.
// (build 63) a child named for a dead relative: whom, and the line said of it
function namedFor(sim, p) { const nf = p.namedFor, r = nf && anyone(sim, nf.id); return r ? { id: r.id, text: `Named for ${p.sex === 'f' ? 'her' : 'his'} ${nf.kin} ${r.name} ${r.family}.` } : null; }
export function person(sim, id) {
  const S = sim.S, p = anyone(sim, id); if (!p) return null;
  const dead = isDead(sim, p), v = village(sim, p.village), life = sim.story.life(id), fam = sim.story.family(id);
  const base = { id, name: p.name, family: p.family, full: `${p.name} ${p.family}`, epithet: p.epithet || '', sex: p.sex, dead, left: !!p.left, colors: colorsOf(p), village: v ? { id: v.id, name: v.name } : null, life, fam, age: ageWords(p),
    hero: S.tales.filter((t) => t.truth && t.truth.hero === id && !t.lost).map((t) => ({ id: t.id, title: sim.title(t) })), namedFor: namedFor(sim, p) };
  if (dead) {
    const d = life && life.death;
    return { ...base, rim: rimFate(sim, p), sub: p.left ? `${p.rim ? 'Went over the rim' : 'Left the valley'}, ${sim.calendar(p.died).label}` : `Died ${sim.calendar(p.died).label}, aged ${Math.floor(p.age)}`, death: d, cause: p.left ? '' : p.cause || '', grave: d && d.grave ? d.grave : null };
  }
  const why = p.why || [], first = why[0] || null;
  return { ...base, sub: `${short(sim, p)} · ${ageWords(p)}`, head: !!v && v.head === id, traits: traitsOf(p),
    now: p.say || (p.asleep ? 'Asleep.' : 'Nothing in particular.'), act: p.farT && (S.trips || []).some((t) => t.id === p.farT && t.kind === 'far') ? 'Scout' : '', asleep: !!p.asleep, indoors: !!p.in, at: sim.pos(p),
    why: first ? { what: first[0], because: first[2] || '', t: p.whyT, at: p.whyT != null ? time12(p.whyT % 24) : '', day: p.whyT != null ? sim.story.ago(p.whyT).rel : '' } : null,
    also: why.slice(1).map(([what, , bc]) => ({ what, because: bc || '' })),
    mind: (p.mind || []).slice().reverse().map(([ms, text]) => ({ at: time12((ms / MS) % 24), text })),
    needs: NEEDS.map(([k, label]) => { const x = Math.max(0, Math.min(1, p.need[k] ?? 0)); return { label, v: x, word: x < 0.25 ? 'low' : x < 0.5 ? 'so-so' : 'fine' }; }),
    body: [p.sick ? cap(ILL[p.sick.k]?.ing || 'sick') : '', p.preg ? 'Expecting a child' : '', ...(p.wounds || []).map((w) => `A wounded ${w.part}`)].filter(Boolean),
    court: sim.story.courting(id), hastened: sim.story.hastened(id), taught: taughtBy(sim, p), grudges: sim.story.grudges ? sim.story.grudges(id) : [], home: homeOf(sim, p) };
}
// (build 57) Where somebody lives, and the roof over it as its household chose it (roofs.js roofLines): what it is, why,
// and how it is wearing.
function homeOf(sim, p) {
  const b = p.home && sim.S.buildings.find((x) => x.id === p.home); if (!b) return null;
  const v = village(sim, b.v), o = b.owner ? anyone(sim, b.owner) : null, roof = roofLines(b, sim.S.t);
  return { id: b.id, text: `${b.kind === 'tent' ? 'A tent' : 'A hut'}${o ? `, ${o.id === p.id ? `${p.name}'s own` : `${o.name}'s`}` : ''}${v ? `, in ${v.name}` : ''}.`, roof, at: [b.x + b.w / 2, b.z + b.d / 2] };
}
// "Taught by": whom somebody had their tales from, as their own memory of each tale has it (p.lore: who told it them).
export function taughtBy(sim, p) {
  const n = new Map(); let all = 0;
  for (const k in p.lore || {}) { const from = p.lore[k][3]; if (!from || !sim.S.tales.some((t) => t.id === +k && !t.lost)) continue; all++; n.set(from, (n.get(from) || 0) + 1); }
  const top = [...n].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]; if (!top) return null;
  const q = anyone(sim, top[0]); if (!q) return null;
  return { id: q.id, name: q.name, n: top[1], all, text: `${p.name} had ${top[1] === 1 ? 'one tale' : `${top[1]} tales`} from ${q.name}${all > top[1] ? `, of the ${all} ${p.sex === 'f' ? 'she' : p.sex === 'm' ? 'he' : 'they'} had from others` : ''}.` };
}

// --- villages ----------------------------------------------------------------------------------------------------------
// (build 64) a settlement's standing, its room and its lean, as the sim says them (standing.js): read only
const standingOf = (sim, v) => (sim.standing ? sim.standing(v) : null);
export function villages(sim) {
  return sim.S.villages.filter((v) => v.pop > 0).map((v) => { const head = alive(sim, v.head); return { id: v.id, name: v.name, pop: v.pop, x: v.x, z: v.z, color: v.color, line: `${many(v.pop, 'person', 'people')}${head ? ` · looks to ${head.name}` : ''}`, st: standingOf(sim, v) }; });
}
// (build 65.1) settlements past the rim: what the valley knows of each, and how it knows it. Nothing past the rim is shown
// in the picture; a settlement there is known by the party that went (its founding line), by what it was founded for, and
// by the word a visitor brought back, never by more than that.
const rimOf = (sim, id) => (sim.S.rim || []).find((R) => R.id === id && R.lit) || null;
const himHer = (p) => (p && p.sex === 'f' ? 'she' : 'he');
export function rims(sim) {
  return (sim.S.rim || []).filter((R) => R.lit).map((R) => {
    const from = village(sim, R.parent), n = R.known ? R.known.n : R.folk.length;
    return { id: R.id, name: R.name, side: R.side, x: R.x, z: R.z, from: from ? from.name : '', n, gone: !!R.gone,
      line: `${many(n, 'person', 'people')} ${R.known ? 'at the last word' : 'went'} · past the rim to the ${R.side}` };
  });
}
export const rimCount = (sim) => rims(sim).reduce((a, r) => a + r.n, 0);
export function rimPage(sim, id) {
  const S = sim.S, R = rimOf(sim, id); if (!R) return null;
  const from = village(sim, R.parent), lit = S.events.find((e) => e.id === R.ev), went = S.events.find((e) => e.id === R.went), K = R.known, by = K ? anyone(sim, K.by) : null, news = K ? S.events.find((e) => e.id === K.ev) : null;
  const folk = R.folk.map(([pid]) => anyone(sim, pid)).filter(Boolean).map((p) => row(sim, p));
  return { id, name: R.name, side: R.side, from: from ? { id: from.id, name: from.name } : null, founded: sim.calendar(R.lit).label, lit: lit ? sim.said(lit) : '', went: went ? sim.said(went) : '',
    why: R.spec ? `${R.name} was founded ${R.spec.to}.` : '', named: R.named && R.named.line ? R.named.line : '', folk, n: K ? K.n : R.folk.length,
    how: K ? `As ${by ? by.name : 'a visitor'} told it on coming back to ${from ? from.name : 'the valley'}, ${sim.calendar(K.t).label}. Nobody in the valley can see past the rim: this is the last word that came.`
      : `${many(R.folk.length, 'person', 'people')} came out to it with the party, ${sim.calendar(R.lit).label}. No word has come back since: once a year, in the warm months, one of ${from ? from.name : 'the valley'} with kin or a friend there walks out to visit.`,
    news: news ? sim.said(news) : '' };
}
// one who went over the rim: where to, and what the last word said of them
export function rimFate(sim, p) {
  const R = p && p.rim ? rimOf(sim, p.rim) : null; if (!R) return null;
  const K = R.known, died = K && K.died.some((d) => d[0] === p.id), y = (t) => `Year ${Math.floor(t / YEAR) + 1}`;
  return { id: R.id, name: R.name, text: `${p.name} went over the rim to the ${R.side} with the party that founded ${R.name}, in ${y(p.died)}.${died ? ` Word came back in ${y(K.t)} that ${himHer(p)} had died there.` : K ? ` At the last word, in ${y(K.t)}, ${himHer(p)} was living there.` : ' No word has come back since.'}` };
}
export function villagePage(sim, id) {
  const S = sim.S, v = village(sim, id); if (!v) return null;
  const hist = sim.story.village(id), days = v.pop ? sim.foodDays(v) : 0, sick = S.people.filter((p) => p.village === id && p.sick && !p.gone), head = alive(sim, v.head);
  const fam = v.cond && v.cond.famine ? S.events.find((e) => e.id === v.cond.famine) : null;
  const facts = !v.pop ? [] : [
    { icon: 'flame', head: v.fuel > 0 ? 'The fire is lit' : 'The hearth is cold', text: `${Math.floor(v.stock.wood || 0)} wood in the pile.` },
    { icon: 'bounty', head: `Food for ${days < 1 ? 'less than a day' : many(Math.floor(days), 'day')}`, text: fam ? sim.said(fam) : '' },
    { icon: 'heal', head: sick.length ? `${many(sick.length, 'person', 'people')} sick` : 'Nobody is sick', text: sick.slice(0, 6).map((p) => p.name).join(', ') },
  ];
  return { id, name: v.name, pop: v.pop, x: v.x, z: v.z, head: head ? row(sim, head) : null, facts, hist, named: v.named && v.named.line ? v.named.line : '', st: standingOf(sim, v),
    founded: hist && hist.founded ? hist.founded : null, people: S.people.filter((p) => p.village === id && !p.gone).map((p) => row(sim, p)).sort((a, b) => (a.name < b.name ? -1 : 1)),
    ways: sim.story.customs().filter((c) => c.keep.some((k) => k.v === id)), blessing: sim.story.blessing(id) };
}

// --- what a tap on the picture finds (the refs hub.pick gives) -----------------------------------------------------------
const KIND = { hearth: 'The fire', hut: 'Home', tent: 'Tent', field: 'Field', store: 'Storehouse', pen: 'Sheep pen', well: 'Well', oven: 'Bread oven', smithy: 'Smithy', loom: 'Weaving shed', shrine: 'Shrine', tower: 'Watchtower', monument: 'Standing stone', ruin: 'Ruin' };
const g1 = (sim, id) => { const e = id && sim.S.events.find((x) => x.id === id); return e ? sim.said(e) : ''; };
export function thing(sim, ref) {
  const S = sim.S, m = /^([a-z]+)(\d+)$/.exec(ref || ''); if (!m) return null;
  const id = +m[2];
  if (m[1] === 'b') {
    const b = S.buildings.find((x) => x.id === id); if (!b) return null;
    const owner = b.owner ? anyone(sim, b.owner) : null, full = describe(b), v = village(sim, b.v);
    const mark = owner ? ` ${owner.name} chose the spot${b.why ? `: ${b.why}` : ''}.` : '';
    // (build 58) a site given up says so, and why, as its village gave it up (work.js giveUp); a bridge has its own icon
    const gave = b.gave ? { label: 'Why was it given up?', text: `${cap(g1(sim, b.gave.e) || `${v ? v.name : 'Its settlement'} gave it up: ${b.gave.why}.`)}` } : null;
    return { kind: 'building', icon: b.kind === 'hearth' ? 'flame' : b.kind === 'bridge' ? 'bridge' : b.gave || b.kind === 'ruin' ? 'ruin' : 'house', gave, title: `${KIND[b.kind] || cap((NAME[b.kind] || b.kind).replace(/^an? /, ''))}${v ? ` in ${v.name}` : ''}`, line: mark ? full.replace(mark, '') : full,
      why: owner ? { label: 'Why here?', text: b.why ? `${owner.name} chose the spot: ${b.why}.` : `${owner.name} chose the spot. No reason was recorded.`, who: owner.id } : null, roof: roofLines(b, S.t),
      home: S.people.filter((p) => p.home === b.id && !p.gone).map((p) => row(sim, p)), village: v ? { id: v.id, name: v.name } : null, at: { x: b.x + b.w / 2, z: b.z + b.d / 2 } };
  }
  if (m[1] === 'g') { const g = S.graves.find((x) => x.id === id); return g ? { kind: 'grave', who: g.who, at: { x: g.x, z: g.z } } : null; }
  if (m[1] === 'an') { const a = S.animals.find((x) => x.id === id && !x.gone); return a ? { kind: 'animal', icon: a.type === 'wolf' ? 'wolves' : 'bounty', title: cap(a.type), line: animalLine(a) } : null; }
  if (m[1] === 'lp') { const l = (S.lamps || []).find((x) => x.id === id); return l ? { kind: 'lamp', icon: 'flame', title: l.kind ? 'Lantern' : 'Torch', line: lampLine(l), who: l.by || 0 } : null; }
  if (m[1] === 'tr') { const t = S.trees.find((x) => x.id === id), n = t ? null : S.nodes.find((x) => x.id === id && x.type === 'bush'); return t ? { kind: 'tree', icon: 'bounty', title: t.stump ? 'Stump' : t.kind ? 'Oak' : 'Pine', line: treeLine(t) } : n ? { kind: 'tree', icon: 'bounty', title: 'Bush', line: bushLine(n) } : null; }
  if (m[1] === 'v') return { kind: 'village', id };
  if (m[1] === 'p') return { kind: 'person', id };
  return null;
}

// --- stories -------------------------------------------------------------------------------------------------------------
const BADGE = { moot: 'The moot', fallen: 'A standing lost', rebuild: 'Raised again', restored: 'Mended', market: 'Market day', prowl: 'Wolves at the gate', roofbolt: 'Lightning', talk: 'Talk at the fire', ruin: 'A ruin', ruinfound: 'Old walls found', birth: 'Birth', death: 'Death', wedding: 'Wedding', founding: 'A new settlement', outbreak: 'Sickness', quarrel: 'Quarrel', mend: 'Making peace', raid: 'Raid', hunger: 'Hunger', famine: 'Hunger', building: 'Built', tale: 'A tale', legend: 'Legend', wolves: 'Wolves', storm: 'Storm', starfall: 'Falling star', power: 'A power', festival: 'Festival', custom: 'A new way', adoption: 'Taken in', stranger: 'Newcomers', exodus: 'Leaving', blame: 'Blame', harvest: 'Harvest', fire: 'Fire', accident: 'Accident', courtship: 'Walking out', giveup: 'Given up', scouting: 'Scout', camp: 'Logging camp', raising: 'A common work', debate: 'At the fire', rimnews: 'Word from past the rim', specgift: 'A gift home' };
export const BIG = (st) => st.w >= 3 || st.worth >= 18 || st.deaths > 0;
// A story as a card shows it: the record's own sentence, when and where, who, its cause, the tale it became.
export function storyCard(sim, st) {
  const S = sim.S, w = when(sim, st.t1 ?? st.t0), where = sim.story.where(st), tale = st.lead ? sim.story.became(st.lead) : null;
  return { key: st.key, kind: st.kind, badge: BADGE[st.kind] || '', text: st.text, rel: w.rel, time: w.time, date: w.full, where: where && where.text ? cap(where.text) : '', t0: st.t0, t1: st.t1, at: st.at || null, lead: st.lead, ids: st.ids || [], n: st.n || 1, open: !!st.open, big: BIG(st),
    who: (st.who || []).map((id) => anyone(sim, id)).filter(Boolean).slice(0, 4).map((p) => row(sim, p)), villages: (st.villages || []).map((id) => village(sim, id)).filter(Boolean).map((v) => ({ id: v.id, name: v.name })),
    tale, why: st.why || null, refs: st.refs || [], deaths: st.deaths || 0, power: st.kind === 'power' || /^(rain|lightning|wolves|stranger|bounty|star|calm|warn|heal)$/.test(st.kind) && S.events.some((e) => e.id === st.lead && e.god), st };
}
// The feed: the stories of a stretch of time, newest first, in groups by the day (or the stretch) they belong to.
export function feed(sim, { reach = 0, big = false, v = 0 } = {}) {
  const S = sim.S, spanOf = reach === 0 ? { from: Math.max(0, S.t - 30 * 24), to: S.t + 1, words: 'in the last thirty days' } : reach === 1 ? 'year' : 'all';
  let list = sim.story.stories(spanOf).stories.slice();
  if (big) list = list.filter(BIG);
  if (v) list = list.filter((st) => (st.villages || []).includes(v));
  list.sort((a, b) => (b.t1 ?? b.t0) - (a.t1 ?? a.t0) || b.worth - a.worth);
  const groups = [];
  for (const st of list) { const c = storyCard(sim, st), g = groups[groups.length - 1]; if (g && g.label === c.rel) g.items.push(c); else groups.push({ label: c.rel, items: [c] }); }
  return { groups, n: list.length, reach };
}
// --- the years (build 48: the Annals) ---------------------------------------------------------------------------------
// One line a year, the newest first, each with what it was and why it is called so (sim.story.annals: a year two years
// gone is sealed, its record kept and its lines gone; the others are worked out the same way from their lines).
export function annals(sim) {
  return sim.story.annals().map((a) => ({ y: a.y, title: `Year ${a.y}`, name: a.name, line: `Year ${a.y}: ${a.name}`, says: a.says, why: a.why, also: a.also || [], now: !!a.now, sealed: !!a.sealed, n: a.top.length, k: a.k })).reverse();
}
// A year opened: its record and its stories. A year still on record line by line gives the Chronicle's own stories of it,
// the most worth first, as cards with their "Why?"; a sealed year gives the stories kept with it, in words.
export function annalYear(sim, y) {
  const a = sim.story.annals().find((x) => x.y === y); if (!a) return null;
  const head = { y, title: `Year ${y}`, name: a.name, says: a.says, why: a.why, also: a.also || [], now: !!a.now, sealed: !!a.sealed };
  if (!a.sealed) {
    const list = sim.story.rank(sim.story.stories({ year: y }).stories);
    return { ...head, cards: list.map((st) => storyCard(sim, st)), kept: [] };
  }
  const kept = a.top.map((st, i) => {
    const w = when(sim, st.t1 ?? st.t0);
    return { key: `y${y}:${i}`, kind: st.kind, badge: BADGE[st.kind] || '', text: st.text, rel: w.rel, time: w.time, date: w.full, where: st.v.join(', '), why: st.why || '',
      who: st.who.map(([id, name]) => { const p = anyone(sim, id); return p ? row(sim, p) : { id: 0, name, colors: null }; }) };
  });
  return { ...head, cards: [], kept };
}
// How a story came about, as a little story (build 49, sim.story.cause): a few short sentences, the nearest cause first
// and the oldest last, each with its date where it is known, made only from what the sim kept as it happened; what the
// settlement says of a sickness, and whether that is so; and the lines the story folds, oldest first. With no cause on record:
// none, 'The way of nature.' for the weather, the seasons and the land, and 'No one knows why.' for the rest.
export function storyWhy(sim, c) {
  const lines = sim.story.lines(c.st).map((e) => ({ id: e.id, text: sim.said(e), date: sim.calendar(e.t).label, time: time12(e.t % 24), t: e.t }));
  const k = sim.story.cause(c.st), vs = (c.st && c.st.villages) || [], said = c.why && c.why.said ? { text: c.why.said, right: c.why.right, v: vs.length === 1 ? village(sim, vs[0])?.name || '' : '' } : null;
  return { causes: k.lines.map((l) => ({ text: l.text, date: l.date || '' })), cause: k.lines[0] || null, none: k.none, nature: k.nature, said, lines };
}
// whether a story touches something followed ({kind, ref}: a person, a family name, a village, a legend)
export function touches(sim, st, f) {
  if (f.kind === 'person') return (st.who || []).includes(+f.ref) || (st.refs || []).includes(`p${f.ref}`);
  if (f.kind === 'village') return (st.villages || []).includes(+f.ref);
  if (f.kind === 'legend') return (st.refs || []).includes(`t${f.ref}`);
  if (f.kind === 'family') return (st.who || []).some((id) => { const p = anyone(sim, id); return p && p.family === f.ref; });
  return false;
}
export const followName = (sim, f) => (f.kind === 'person' ? anyone(sim, +f.ref)?.name : f.kind === 'village' ? village(sim, +f.ref)?.name : f.kind === 'family' ? `The ${f.ref} family` : f.kind === 'legend' ? (() => { const t = sim.S.tales.find((x) => x.id === +f.ref); return t ? sim.title(t) : null; })() : null) || null;

// --- happening now ----------------------------------------------------------------------------------------------------------
// What is most worth watching (sim.story.watch), with the reason of whoever it is about, where the record has one.
// (owner: on the real clock an hour is an hour: "happening now" keeps a story only while it is fresh, ten minutes at
// real time, an hour of the valley at a quicker pace; a telling counts while it goes on)
const fresh = (sim, rate) => { const win = (rate || 0) <= 1 ? 1 / 6 : Math.max(1, Math.min(24, rate / 60)); return (c) => c.kind === 'telling' || !(sim.S.t - c.t > win); };
export function happening(sim, rate = 1) {
  const hours = Math.max(1, Math.min(24, (rate || 0) / 60)), list = sim.story.watch({ hours }).filter(fresh(sim, rate));
  const c = list.find((x) => x.who && alive(sim, x.who)) || list[0] || null;
  if (c) {
    const p = c.who ? alive(sim, c.who) : null, st = c.kind === 'telling' ? null : c;
    return { key: c.key, badge: c.kind === 'telling' ? '' : BADGE[c.kind] || '', text: `${c.text.replace(/\.$/, '')}.`, who: p ? row(sim, p) : null, why: p && (c.kind === 'telling' || c.kind === 'debate' || /^(farnow|campnow):/.test(c.key)) && p.why[0] && p.why[0][2] ? cap(p.why[0][2]) : '', at: c.at || (p ? { x: sim.pos(p)[0], z: sim.pos(p)[1] } : null), lead: st ? st.lead : null, v: c.v };
  }
  // nothing on record this hour: somebody who is up and about, in their own words
  const up = sim.S.people.filter((p) => !p.gone && !p.asleep && !p.in && p.age >= ADULT && p.say && p.why[0]);
  if (!up.length) return null;
  const p = up[Math.floor(sim.S.t / 0.25) % up.length], at = sim.pos(p);
  return { key: `p${p.id}`, text: p.say, quote: p.name, who: row(sim, p), why: p.why[0][2] ? cap(p.why[0][2]) : '', at: { x: at[0], z: at[1] }, lead: null, v: p.village };
}

// --- tales -------------------------------------------------------------------------------------------------------------------
export function tales(sim) {
  const t = sim.story.tales(), groups = new Map(t.groups.map((g) => [g.key, g]));
  const rows = t.tales.filter((x) => !x.lost).map((x) => ({ id: x.id, title: x.title, stage: cap(x.stageWords || x.stage || ''), carriers: x.carriers, ways: x.ways, date: x.date, far: x.far, group: x.group ? groups.get(x.group)?.title || '' : '' }));
  rows.sort((a, b) => b.carriers - a.carriers || b.id - a.id);
  return { rows, lost: t.tales.filter((x) => x.lost).length, ways: sim.story.customs() };
}
export const legend = (sim, id) => sim.story.legend(id);
export const custom = (sim, key) => sim.story.customs().find((c) => c.key === key) || null;

// --- the family tree's people ---------------------------------------------------------------------------------------------
// Everyone on record, living and dead, with who their mother, father and spouse are (their own records), when they were
// born, came, died or left, and whether a tale is told of them. The tree (tree.js) lays out those tied to one person.
export function kin(sim) {
  const S = sim.S, all = new Map(), heroes = new Set(S.tales.filter((t) => t.truth && t.truth.hero && !t.lost).map((t) => t.truth.hero));
  const add = (p, dead) => all.set(p.id, { id: p.id, name: p.name, family: p.family, sex: p.sex, mother: p.mother || 0, father: p.father || 0, spouse: p.spouse || 0, guardian: p.guardian || 0, born: p.born, joined: p.joined ?? null, died: dead ? p.died : null, left: !!p.left, dead, village: p.village, colors: colorsOf(p), hero: heroes.has(p.id), kids: [] });
  for (const p of S.people) if (!p.gone) add(p, false);
  for (const id in S.dead) add(S.dead[id], true);
  for (const n of all.values()) { for (const par of [n.mother, n.father]) { const q = all.get(par); if (q) q.kids.push(n.id); } if (n.spouse && !all.has(n.spouse)) n.spouse = 0; }
  for (const n of all.values()) n.kids.sort((a, b) => all.get(a).born - all.get(b).born);
  return all;
}
export const yearOf = (t) => Math.floor(Math.max(0, t) / YEAR) + 1;
export { ADULT, ELDER, YEAR, MS };

// --- part 2: the dead, what is happening where, the land ------------------------------------------------------------
// those who died in the valley (not those who walked out of it), as rows
export const gone = (sim) => Object.values(sim.S.dead).filter((p) => !p.left).map((p) => row(sim, p)).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id - b.id));
// What is happening now, and where (sim.story.watch, the record's own sentences): those with a place, the most worth
// watching first; each with the reason of whoever it is about where the record has one.
export function happenings(sim, rate = 1, most = 4) {
  const hours = Math.max(1, Math.min(24, (rate || 0) / 60)), out = [];
  for (const c of sim.story.watch({ hours }).filter(fresh(sim, rate))) {
    const p = c.who ? alive(sim, c.who) : null, at = c.at || (p ? { x: sim.pos(p)[0], z: sim.pos(p)[1] } : null); if (!at) continue;
    const v = village(sim, c.v);
    out.push({ key: c.key, text: `${c.text.replace(/\.$/, '')}.`, at, who: p ? row(sim, p) : null, why: p && (c.kind === 'telling' || /^(farnow|campnow):/.test(c.key)) && p.why[0] && p.why[0][2] ? cap(p.why[0][2]) : '', where: v ? v.name : '' });
    if (out.length >= most) break;
  }
  return out;
}
// The land as colours, a tile a pixel (W by H, RGBA, over the land's box [X0, Z0, W, H]: the valley's N by N until the
// land grows, world.js boxOf): water, shallows, sand, rock, grass by how rich the soil is, woods,
// roads and trodden paths, fields and what is built. Snow in winter. `key` says when it is worth making again.
const VCOL = ['#c9453d', '#4b80c2', '#e2a232', '#4f7d44', '#8b60b2', '#c9762e'];
export const villageColor = (v) => VCOL[(v.color ?? 0) % VCOL.length];
export function land(sim) {
  const S = sim.S, [X0, Z0, W, H] = boxOf(S), L = S.land, d = new Uint8ClampedArray(W * H * 4), winter = Math.floor((S.t % YEAR) / (YEAR / 4)) === 3, wood = new Uint8Array(W * H), yards = new Set(S.buildings.filter((b) => b.kind === 'store' || b.kind === 'hearth').map((b) => b.id));
  for (const t of S.trees) if (!t.stump && t.age >= 10) { const x = Math.floor(t.x) - X0, z = Math.floor(t.z) - Z0; if (x >= 0 && z >= 0 && x < W && z < H) wood[z * W + x] = 1; }
  for (let i = 0; i < W * H; i++) {
    const k = L.kind[i]; let c;
    if (k === 0) c = [34, 78, 110]; else if (k === 1) c = [62, 122, 140]; else if (k === 2) c = [176, 152, 106]; else if (k === 4) c = [112, 110, 116];
    else {
      const f = L.fert[i] / 255; c = winter ? [150 + f * 30, 160 + f * 30, 165 + f * 20] : [70 - f * 20, 112 + f * 30, 60];
      if (wood[i]) c = winter ? [70, 92, 84] : [34, 74, 44];
      if (L.burnt[i] > 40) c = [40, 36, 34];
      if (L.road && L.road[i]) c = [172, 160, 138];
      if (L.occ[i] < -1 && !yards.has(-L.occ[i])) c = [150, 126, 64];
      if (L.occ[i] > 0) c = [200, 180, 150];
    }
    d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255;
  }
  return { N: S.N, X0, Z0, W, H, rgba: d };
}
export const landKey = (sim) => `${sim.S.seed}|${boxOf(sim.S).join()}|${Math.floor(sim.S.t / 12)}`;
// where everybody who walks is, with their village's colour: [x, z, colour, followed-or-not is the page's to say]
export function dots(sim) {
  const S = sim.S, out = [];
  for (const p of S.people) { if (p.gone || p.age < WALKS) continue; const at = sim.pos(p), v = village(sim, p.village); out.push({ id: p.id, x: at[0], z: at[1], color: v ? villageColor(v) : '#ffffff' }); }
  return out;
}
