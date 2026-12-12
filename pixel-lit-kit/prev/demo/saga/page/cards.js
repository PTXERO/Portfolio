// Emberwick Saga, the page: the cards (UI-1). Every pickable kind's card in the shell's one grammar (head, where it leads, Also, voice,
// now, gauge, Why, sections, links, actions: shell.js SLOTS), the pickers that are the shell's own (the gathering slot,
// 12, and the village's green, 85), and the renderer that draws the card on top of the stack and keeps its live fields
// true once a second. Reading the world for a card never writes it.
//   person, dead     everything build 25's card showed, its sections folded to one line each
//   village          stores, needs, what is being built and why, who leads, the people (opened from its green)
//   event, act       what happened and why: the chronicle's causes, a sickness's true chain (build 24's 'because')
//   tale, custom     the tale as a living carrier tells it; a custom, saying or belief and where it came from
//   thing            every other kind (the fire, a house, a field, a building, an animal, a lamp, a tree or a
//                    stump, a named place, an outbreak, the weather): its line, and its decisions where it holds a Why
// (a life, a family, a family's name and a grave have their cards in lives.js, since build 31)
import { UI, sim, S, state, village } from './hub.js?b=34';
import { picker } from './hub.js?b=34';
import { ADULT, MS, WALKS } from '../sim.js?b=34';
import { BUILD } from '../build.js?b=34';
import { NAME } from '../town.js?b=34';
import { MOTIVE, STAGE, num } from '../legends.js?b=34';
import { ILL } from '../sick.js?b=34';
import { describe } from './houseview.js?b=34';
import { animalLine } from './beasts.js?b=34';
import { lampLine, treeLine, bushLine } from './statics.js?b=34';
import { colorsOf } from './folk.js?b=34';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;
const hhmm = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
const span = (secs) => (secs < 90 ? `${Math.max(1, Math.round(secs))} s` : secs < 5400 ? `${Math.round(secs / 60)} min` : secs < 129600 ? `${(secs / 3600).toFixed(secs < 36000 ? 1 : 0)} h` : `${(secs / 86400).toFixed(secs < 864000 ? 1 : 0)} days`);
const when = (t) => sim.calendar(t).label;
// (the same words build 25's card used)
const THOUGHT = { grief: 'Grieving', hungry: 'Went hungry', hurt: 'In pain', child: 'A new child', wed: 'Newly wed', court: 'Walking out', feast: 'Feasted with everyone', tale: 'Heard a good tale', honoured: 'Honoured in a tale', corrected: 'Set right in front of everyone', slighted: 'Made little of in a tale', accused: 'Accused of theft', shamed: 'Shamed', 'burnt out': 'Lost their home to fire', unburied: 'A body left unburied', gift: 'Fed by neighbours', victor: 'Killed a wolf', recovered: 'Got well again', sick: 'Sick', tended: 'Was cared for', expecting: 'Expecting a child', alone: 'Had time alone', bright: 'A bright day', hunt: 'A good hunt' };
const DOING = { go: 'on the way', face: 'turning to it', do: 'at it', in: 'going in', out: 'coming out', sleep: 'asleep', fx: 'finishing' };
const ACT_WORD = { chop: 'swinging the axe', limb: 'trimming branches', buck: 'sawing logs', mine: 'breaking stone', hammer: 'hammering', dig: 'digging', weave: 'weaving', daub: 'daubing clay', raise: 'heaving it upright', thatch: 'laying thatch', carve: 'carving', sow: 'sowing', reap: 'reaping', bind: 'binding sheaves', thresh: 'threshing', pick: 'gathering', fish: 'fishing', tend: 'tending', drink: 'drinking', eat: 'eating', cook: 'stirring the pot', throw: 'throwing water', guard: 'keeping watch', hunt: 'stalking', fight: 'fighting', warm: 'warming their hands', dance: 'dancing', pray: 'praying', lift: 'lifting', rock: 'rocking the baby', sit: 'sitting', sleep: 'lying down', talk: 'talking', tell: 'telling a tale', cheer: 'cheering', idle: 'standing', work: 'working' };
const KIND_WORD = { person: 'Person', dead: 'The dead', village: 'Village', event: 'Event', act: 'Your act', tale: 'Tale', custom: 'Custom', fire: 'The fire', house: 'Home', field: 'Field', building: 'Building', grave: 'Grave', life: 'A life', kin: 'Family', famname: 'Family name', animal: 'Animal', lamp: 'Lamp', tree: 'Tree', stump: 'Stump', place: 'Place', outbreak: 'Sickness', weather: 'Weather', ground: 'Ground' };
export const kindWord = (kind) => KIND_WORD[kind] || cap(kind);

// --- links in a card's own text ------------------------------------------------------------------------------------
// A link only to a ref the record holds, and only while it resolves (else plain words). A link is an <a class="ln">
// to #card-<ref> with data-ref: the board opens it on the stack.
const A = (ref, text) => { const t = text ?? UI.nameOf(ref) ?? ''; return ref && UI.linkable(ref) ? `<a class="ln" href="#card-${ref}" data-ref="${ref}">${esc(t)}</a>` : esc(t); };
const pA = (id, text) => { const p = id && sim.person(id); return p ? A(`p${id}`, text ?? p.name) : esc(text ?? '?'); };
const html = (x) => UI.txt ? partsHtml(x) : esc(x);
function partsHtml(x) { let s = ''; for (const p of [x].flat(Infinity)) { if (p == null || p === false) continue; s += typeof p === 'object' && p.ref ? A(p.ref, p.text) : esc(p); } return s; }
const who = (ids) => (ids || []).filter(Boolean).map((id) => `p${id}`);
const evText = (e) => partsHtml(UI.linkify(e.text, who(e.who)));
// one chronicle line (a tap opens the event's card)
const evLi = (e, depth = 0, cls = '') => `<li class="ev w${Math.min(5, e.w)} ${cls}" data-ref="e${e.id}" style="--d:${depth}"><time>${esc(when(e.t))}</time><span>${evText(e)}</span></li>`;

// --- pictures for the head: a face from the person's own colours, else a glyph of the kind ---------------------------
const GLYPH = {
  house: ['....#....', '...###...', '..#####..', '.#######.', '#########', '.#.....#.', '.#.###.#.', '.#.#.#.#.', '.#######.'],
  fire: ['....#....', '...##....', '...###...', '..####.#.', '..#####..', '.###.###.', '.##...##.', '.#######.', '#.#.#.#.#'],
  grave: ['...###...', '..#####..', '.##...##.', '.#######.', '.##.#.##.', '.#######.', '.#######.', '.#######.', '#########'],
  tree: ['...###...', '..#####..', '.#######.', '#########', '.#######.', '..#####..', '....#....', '....#....', '...###...'],
  animal: ['.........', '.......##', '.######.#', '########.', '#######..', '.######..', '.#....#..', '.#....#..', '.........'],
  tale: ['.#######.', '#.......#', '#.##.##.#', '#.......#', '#.##.##.#', '#.......#', '#.##.##.#', '#.......#', '.#######.'],
  event: ['.#######.', '#.......#', '#.#####.#', '#.......#', '#.###...#', '#.......#', '#.#####.#', '#.......#', '.#######.'],
  village: ['.#.......', '.####....', '.######..', '.####....', '.#.......', '.#..###..', '.#.#####.', '.#.#.#.#.', '#########'],
  lamp: ['...###...', '..#...#..', '..#.#.#..', '..#...#..', '...###...', '....#....', '....#....', '....#....', '...###...'],
  field: ['#.#.#.#.#', '#.#.#.#.#', '.........', '#.#.#.#.#', '#.#.#.#.#', '.........', '#.#.#.#.#', '#.#.#.#.#', '.........'],
  dead: ['...###...', '..#####..', '.##...##.', '.#######.', '.##.#.##.', '.#######.', '.#######.', '.#######.', '#########'],
  custom: ['....#....', '...###...', '..#.#.#..', '....#....', '....#....', '..#####..', '.#.....#.', '.#.....#.', '..#####..'],
  kin: ['...###...', '...###...', '....#....', '.#######.', '.#..#..#.', '###.#.###', '###.#.###', '...###...', '...###...'],
};
GLYPH.building = GLYPH.house; GLYPH.stump = GLYPH.tree; GLYPH.act = GLYPH.event; GLYPH.outbreak = GLYPH.event; GLYPH.place = GLYPH.village; GLYPH.weather = GLYPH.event; GLYPH.ground = GLYPH.field;
const pathOf = (rows) => { let d = ''; rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] === '#') { let w = 1; while (row[x + w] === '#') w++; d += `M${x} ${y}h${w}v1h-${w}z`; x += w - 1; } }); return d; };
const PATHS = Object.fromEntries(Object.entries(GLYPH).map(([k, rows]) => [k, pathOf(rows)]));
function faceSvg(p) {
  const c = colorsOf(p);
  return `<svg class="face" viewBox="0 0 9 9" width="36" height="36" aria-hidden="true" shape-rendering="crispEdges"><rect x="2" y="1" width="5" height="2" fill="${c.hair}"/><rect x="2" y="3" width="5" height="3" fill="${c.skin}"/><rect x="1" y="2" width="1" height="3" fill="${c.hair}"/><rect x="7" y="2" width="1" height="3" fill="${c.hair}"/><rect x="3" y="4" width="1" height="1" fill="#20222b"/><rect x="5" y="4" width="1" height="1" fill="#20222b"/><rect x="1" y="6" width="7" height="3" fill="${c.cloth}"/><rect x="4" y="6" width="1" height="1" fill="${c.skin}"/></svg>`;
}
const glyphSvg = (kind) => `<svg class="glyph" viewBox="0 0 9 9" width="36" height="36" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="${PATHS[kind] || PATHS.event}"/></svg>`;

// --- the person ----------------------------------------------------------------------------------------------------
const living = (p) => p && !S.dead[p.id] && !p.gone;
function doingLine(p) {
  const task = p.task, step = task && task.steps[task.i], left = task && task.t1 > S.ms ? (task.t1 - S.ms) / 1000 : 0, hands = p.carry ? `, carrying ${p.carry[0] === 'pot' ? 'food for the pot' : `${p.carry[1] > 1 ? Math.round(p.carry[1]) + ' ' : ''}${p.carry[0]}`}` : '';
  const now = p.asleep ? 'Asleep' : task && task.k === 'listen' && step && step[0] === 'do' ? (task.lesson && task.held ? 'At a lesson' : 'Listening to a tale') : task && step && step[0] === 'do' && task.k === 'teach' && p.act === 'tell' ? 'Teaching the children' : task && step && step[0] === 'do' && task.k === 'tended' && task.held ? 'Being seen to' : p.leg ? (p.act === 'run' ? 'Running' : p.act === 'sneak' ? 'Creeping up' : 'Walking') : step && step[0] === 'do' ? (task.k === 'play' ? 'Playing' : cap(ACT_WORD[p.act] || p.act)) : step ? cap(DOING[step[0]] || 'busy') : 'Deciding what to do';
  return `${now}${hands}${left > 20 ? ` · about ${span(left)} more` : ''}${task && task.steps.length > 1 ? ` · step ${Math.min(task.i + 1, task.steps.length)} of ${task.steps.length}` : ''}${p.in ? ' · indoors' : ''}`;
}
// (when they chose: the reasons are kept as they stood then, in the past tense, and the card says when that was)
const chose = (t) => { if (t == null) return ''; const d = Math.floor(S.t / 24) - Math.floor(t / 24); return ` ${d <= 0 ? 'at' : d === 1 ? 'yesterday at' : `on ${when(t)}, at`} ${hhmm(t % 24)}`; };
const bodyBits = (p) => [...p.wounds.map((w) => `wounded ${w.part}`), ...p.marks.map((m) => `scarred ${m}`), p.sick ? ILL[p.sick.k]?.ing ?? 'sick' : '', p.preg ? 'with child' : '', p.coat > 0 ? 'has a winter coat' : ''].filter(Boolean).join(', ');
const skillsOf = (p) => Object.entries(p.skill).sort((a, b) => b[1] - a[1]).slice(0, 4).filter((x) => x[1] >= 1).map(([k, x]) => `${k} ${x.toFixed(1)}`).join(' · ');
const thoughtWord = (t) => THOUGHT[t[0]] ?? (t[0] === 'meal' ? (t[1] > 0 ? 'Ate well' : 'Plain food') : t[0]);
const relWord = (a) => (a > 0.6 ? 'dear to them' : a > 0.3 ? 'friend' : a > 0.08 ? 'gets along' : a > -0.2 ? 'neutral' : a > -0.5 ? 'dislikes' : 'enemy');
const relsOf = (p) => Object.entries(p.rel).map(([id, r]) => [sim.person(+id), r.a]).filter((x) => x[0] && !x[0].dead && !S.dead[x[0].id]).sort((a, b) => b[1] - a[1]);
const loreOf = (p) => Object.keys(p.lore || {}).map((k) => [S.tales.find((t) => t.id === +k), p.lore[k]]).filter((x) => x[0] && !x[0].lost).sort((a, b) => (a[1][4] ? 1 : 0) - (b[1][4] ? 1 : 0) || b[1][5] - a[1][5] || b[1][2] - a[1][2]);
const lifeOf = (p) => S.events.filter((e) => e.who.includes(p.id));
// (a person's children are asked of the story module, as the family page asks: everyone whose own record names them as
// mother or father. A dead father's own list stopped at his death, and would leave out a child born after it.)
const kidsOf = (p) => { const f = sim.story.family(p.id); return f ? f.children.map((c) => c.id) : p.kids; };
// (an age in words: the sim's own, but for the first year, where it says '1 months' of a child an hour old; and what a
// child too young to walk is called, which the sim writes on its next pass over the roles, not at the birth)
const ageOf = (p) => (p.age < 1 / 12 ? 'newborn' : p.age < 1 ? many(Math.floor(p.age * 12), 'month') : sim.years(p));
const roleOf = (p) => (p.age < WALKS ? 'Infant' : cap(p.role || 'villager'));
const famRefs = (p) => [p.mother, p.father, p.spouse, ...kidsOf(p)].filter(Boolean).map((id) => `p${id}`);
function familyParts(p) {
  const mother = sim.person(p.mother), father = sim.person(p.father), spouse = sim.person(p.spouse), dead = !!S.dead[p.id];
  return [mother || father ? `Child of ${[mother, father].filter(Boolean).map((q) => pA(q.id)).join(' and ')}` : '', spouse ? `${dead ? 'Was wed' : 'Wed'} to ${pA(spouse.id)}` : '', kidsOf(p).length ? `Children: ${kidsOf(p).map((id) => pA(id)).join(', ')}` : ''].filter(Boolean);
}
function famSum(p) {
  const mother = sim.person(p.mother), father = sim.person(p.father), spouse = sim.person(p.spouse), bits = [];
  if (spouse) bits.push([S.dead[p.id] ? 'was wed to ' : 'wed to ', UI.L(`p${spouse.id}`, spouse.name)]);
  if (mother || father) bits.push(['child of ', ...[mother, father].filter(Boolean).flatMap((q, i) => [i ? ' and ' : '', UI.L(`p${q.id}`, q.name)])]);
  const kids = kidsOf(p).length; if (kids) bits.push(kids === 1 ? 'one child' : `${num(kids)} children`);
  return bits.length ? bits.flatMap((b, i) => [i ? ' · ' : '', b]) : ['No family on record.'];
}
function toldOf(p) {
  const about = S.tales.filter((t) => t.truth.hero === p.id), namedFor = p.named ? S.tales.find((t) => t.id === p.named) : null;
  return (about.length ? `<p class="fam">${S.dead[p.id] ? 'Remembered in' : `There is a tale of ${p.sex === 'f' ? 'her' : p.sex === 'm' ? 'him' : 'them'}:`} ${about.map((t) => A(`t${t.id}`) + (t.lost ? ' (lost)' : '')).join(', ')}.</p>` : '') + (namedFor ? `<p class="fam">Named after the ${esc(p.name)} of ${A(`t${namedFor.id}`)}.</p>` : '');
}
const lifeHtml = (p) => { const bio = lifeOf(p).slice(-14).reverse(); return bio.length ? `<ol class="chron">${bio.map((e) => evLi(e)).join('')}</ol>` : '<p class="muted">Nothing on record yet.</p>'; };
const loreLi = ([t, L]) => { const from = L[3] ? sim.person(L[3]) : null; return `<li><span>${A(`t${t.id}`)}<small>${L[4] === 0 ? 'was there' : from ? `had it from ${esc(from.name)}` : t.far ? 'brought it from over the hills' : 'heard it told'}${L[0] ? ` · tells it: “${esc(sim.taleText(t, L[0]))}”` : ''}</small></span><b>${L[5] ? `told ${L[5]}×` : `heard ${L[2]}×`}</b></li>`; };
const relLi = ([q, a]) => `<li>${pA(q.id)}<span>${relWord(a)}</span></li>`;

function registerPerson() {
  UI.card('person', {
    head: ({ rec: p }) => { const v = village(p.village); return { name: `${p.name} ${p.family}`, epithet: p.epithet || '', sub: [roleOf(p), ' of ', v ? UI.L(`v${v.id}`, v.name) : '?', ` · ${ageOf(p)}`, v && v.head === p.id ? ' · head of the village' : ''], pic: faceSvg(p) }; },
    voice: ({ rec: p }) => (p.say ? { who: [UI.L(`p${p.id}`, p.name), ' thinks'], text: p.say } : null),
    now: ({ rec: p }) => doingLine(p),
    gauge: ({ rec: p }) => { const n = p.need; return [['Mood', sim.moodOf(p), 0.3], ['Fed', n.food], ['Watered', n.thirst], ['Rested', n.rest], ['Warm', n.warm], ['Company', n.social], ['Joy', n.joy]].map(([label, v, bad = 0.25]) => ({ label, v, bad })); },
    why: ({ rec: p }) => {
      if (!p.why.length) return { lead: ['Nothing chosen yet.'], weigh: [], when: '' };
      const [first, ...rest] = p.why;
      return { lead: [first[0]], weigh: p.why.map(([l, s, why]) => ({ what: l, score: s, because: why || '' })), when: chose(p.whyT), alts: rest.map(([l, s, why]) => ({ what: l, score: s, because: why || '' })) };
    },
    links: ({ rec: p }) => [`v${p.village}`, ...famRefs(p), p.home ? `b${p.home}` : null].filter(Boolean),
    actions: ({ rec: p }) => [{ label: state.follow && state.sel === p.id ? 'Stop following' : 'Follow', follow: p.id }],
    go: (c) => goRow(c),
    open: [],
  });
  // the rumour about them: what the village believes, and whether it is true
  const rumourOf = (p) => S.rumours.find((r) => r.open && r.about === p.id);
  UI.section('person', 'said', 3, { label: (c) => `Said of ${c.rec.sex === 'f' ? 'her' : c.rec.sex === 'm' ? 'him' : 'them'}`, row: true, when: (c) => !!rumourOf(c.rec), sum: (c) => { const p = c.rec, r = rumourOf(p); return [`The village believes ${p.name} is a thief. `, r.truth === p.id ? 'They are right.' : ['They are wrong: it was ', UI.L(`p${r.truth}`), '.']]; } });
  // (build 34) a courtship: whom they are walking out with, since when, and what the two came to like each other over,
  // as the record has it (sim.story.courting), right under what they are doing
  UI.section('person', 'court', 4, { label: 'Walking out', row: true, when: (c) => !!sim.story.courting(c.rec.id), sum: (c) => {
    const k = sim.story.courting(c.rec.id), a = sim.story.ago(k.since), n = k.walks;
    return ['Walking out with ', UI.L(`p${k.with}`, k.name || 'another'), ` (begun ${a.rel}): ${k.why}. `, k.promised ? 'The two are to be wed.' : n ? `They have walked out together ${n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`}.` : 'They have not walked out together yet.'];
  } });
  UI.section('person', 'mind', 20, {
    label: 'Going through their mind', live: true,
    sum: (c) => { const m = c.rec.mind[c.rec.mind.length - 1]; return m ? m[1] : 'Nothing in particular.'; },
    body: (c) => { const s = c.rec.mind.slice().reverse().map(([ms, text]) => `<li><time>${hhmm((ms / MS) % 24)}</time><span>${esc(text)}</span></li>`).join(''); return `<ol class="stream">${s || '<li><span>Nothing in particular.</span></li>'}</ol>`; },
  });
  UI.section('person', 'weigh', 25, {
    label: 'Weighing on them', live: true,
    sum: (c) => { const th = c.rec.th.slice().sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])); return th.length ? `${thoughtWord(th[0])}${th.length > 1 ? ` and ${many(th.length - 1, 'thing')} more` : ''}` : 'Nothing in particular.'; },
    body: (c) => { const t = c.rec.th.slice().sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).map((t) => `<li class="${t[1] < 0 ? 'neg' : 'pos'}"${t[3] ? ` data-ref="e${t[3]}"` : ''}><span>${esc(thoughtWord(t))}</span><b>${t[1] > 0 ? '+' : ''}${Math.round(t[1] * 100)}</b></li>`).join(''); return `<ul class="thoughts">${t || '<li><span>Nothing in particular.</span></li>'}</ul>`; },
  });
  UI.section('person', 'tales', 30, {
    label: 'Tales they carry', when: (c) => loreOf(c.rec).length > 0,
    sum: (c) => { const l = loreOf(c.rec), told = l.reduce((n, x) => n + (x[1][5] || 0), 0); return `carries ${num(l.length)} · has told ${told ? `${told} time${told === 1 ? '' : 's'}` : 'none'}`; },
    body: (c) => `<ul class="lore">${loreOf(c.rec).map(loreLi).join('')}</ul>`,
  });
  UI.section('person', 'skills', 50, { label: 'Skills', row: true, when: (c) => !!skillsOf(c.rec), sum: (c) => `Skills: ${skillsOf(c.rec)}.` });
  UI.section('person', 'body', 48, { label: 'Body', row: true, when: (c) => !!bodyBits(c.rec), sum: (c) => `Body: ${bodyBits(c.rec)}.` });
  UI.section('person', 'family', 45, { label: 'Family', sum: (c) => famSum(c.rec), body: (c) => familyParts(c.rec).map((x) => `<p class="fam">${x}.</p>`).join('') + toldOf(c.rec) || '<p class="muted">No family on record.</p>' });
  UI.section('person', 'close', 60, {
    label: 'Closest and coolest', when: (c) => relsOf(c.rec).length > 0,
    sum: (c) => { const r = relsOf(c.rec).slice(0, 3); return ['closest: ', ...r.flatMap(([q], i) => [i ? ', ' : '', UI.L(`p${q.id}`, q.name)])]; },
    body: (c) => { const rel = relsOf(c.rec); return `<div class="cols"><div><h3>Closest</h3><ul>${rel.slice(0, 3).map(relLi).join('')}</ul></div><div><h3>Coolest</h3><ul>${rel.slice(-2).reverse().map(relLi).join('')}</ul></div></div>`; },
  });
  // their life and their family, each a page of its own (lives.js), one tap from here: the two stand right under the
  // name (the card's `go`), so that a tap on somebody in the picture shows them without a scroll. Below, the quick look
  // keeps the latest lines that name them
  const goRow = (c) => { const w = c.rec.sex === 'f' ? 'Her' : c.rec.sex === 'm' ? 'His' : 'Their'; return [UI.L(`life${c.rec.id}`, `${w} life`), ' ', UI.L(`kin${c.rec.id}`, `${w} family`)]; };
  const latest = (c, none) => { const n = lifeOf(c.rec).length; const them = c.rec.sex === 'f' ? 'her' : c.rec.sex === 'm' ? 'him' : 'them'; return n > 14 ? `the latest 14 of the ${n} lines that name ${them}` : n ? `the ${many(n, 'line')} that name${n === 1 ? 's' : ''} ${them}` : none; };
  UI.section('person', 'life', 90, { label: 'Lately', live: true, sum: (c) => latest(c, 'Nothing on record yet.'), body: (c) => lifeHtml(c.rec) });

  // the dead (and those who walked away)
  UI.card('dead', {
    head: ({ rec: p }) => ({ name: `${p.name} ${p.family}`, epithet: p.epithet || '', sub: [`${p.left ? 'Left' : 'Died'} ${when(p.died)} · ${ageOf(p)}${p.role ? ` · ${p.role}` : ''}`], pic: glyphSvg('dead') }),
    voice: ({ rec: p, via }) => { const t = S.tales.find((x) => x.truth.hero === p.id && !x.lost); return t ? UI.telling(t.id, via, p.id) : null; },
    now: ({ rec: p }) => { const v = village(p.village); return p.left ? 'Walked away and was not seen again.' : [`Died ${p.cause}.`, p.grave && v ? [' Buried in ', UI.L(`v${v.id}`, v.name), '.'] : '']; },
    links: ({ rec: p }) => [p.grave ? `g${p.grave}` : null, `v${p.village}`, ...famRefs(p)].filter(Boolean),
    go: (c) => goRow(c),
  });
  UI.section('dead', 'family', 20, { label: 'Family', sum: (c) => famSum(c.rec), body: (c) => familyParts(c.rec).map((x) => `<p class="fam">${x}.</p>`).join('') + toldOf(c.rec) || '<p class="muted">No family on record.</p>' });
  UI.section('dead', 'life', 90, { label: 'Last on record', sum: (c) => latest(c, 'Nothing on record.'), body: (c) => lifeHtml(c.rec) });
}

// --- the village ---------------------------------------------------------------------------------------------------
const STOCK_WORD = (k, n) => `${k} ${Math.floor(n)}`;
function registerVillage() {
  UI.card('village', {
    head: ({ rec: v }) => { const head = sim.person(v.head); return { name: v.name, sub: [v.pop ? `${many(v.pop, 'soul')}` : 'abandoned', ` · founded ${when(v.founded)}`, v.pop && head && living(head) ? [' · looks to ', UI.L(`p${head.id}`, `${head.name} ${head.family}`)] : ''], pic: glyphSvg('village') }; },
    now: ({ rec: v }) => {
      if (!v.pop) return 'Nobody lives here any more.';
      const days = sim.foodDays(v), fam = v.cond.famine && S.events.find((e) => e.id === v.cond.famine);
      return [fam ? [UI.L(`e${fam.id}`, 'Going hungry'), ': '] : '', `food for ${days < 1 ? 'less than a day' : `${Math.floor(days)} day${Math.floor(days) === 1 ? '' : 's'}`}`, v.fuel > 0 ? ' · the fire is lit' : ' · the hearth is cold'];
    },
    gauge: ({ rec: v }) => (v.pop ? [{ label: 'Food', v: Math.min(1, sim.foodDays(v) / 60), bad: 0.1 }, { label: 'Wood', v: Math.min(1, (v.stock.wood || 0) / (20 + v.pop * 4)), bad: 0.15 }] : null),
    links: ({ rec: v }) => [v.head ? `p${v.head}` : null, ...S.buildings.filter((b) => b.v === v.id && b.kind === 'hearth').map((b) => `b${b.id}`)].filter(Boolean),
    open: ['began', 'stories'],                                                     // (its history stands open: book_village.js)
  });
  UI.section('village', 'stores', 10, {
    label: 'Stores', when: (c) => c.rec.pop > 0, live: true,
    sum: (c) => { const st = Object.entries(c.rec.stock).filter((x) => x[1] >= 1).sort((a, b) => b[1] - a[1]); return st.length ? st.slice(0, 4).map(([k, n]) => STOCK_WORD(k, n)).join(' · ') + (st.length > 4 ? ' …' : '') : 'Nothing in store.'; },
    body: (c) => `<p class="stock">${Object.entries(c.rec.stock).filter((x) => x[1] >= 1).map(([k, n]) => esc(STOCK_WORD(k, n))).join(' · ') || 'Nothing in store.'}</p>`,
  });
  // what they need: the village's own conditions, each the event that began it
  const needsOf = (v) => { const out = []; const ev = (id) => id && S.events.find((e) => e.id === id); for (const k of ['famine', 'crowd', 'sick', 'blight', 'drought']) { const e = ev(v.cond[k]); if (e) out.push(e); } return out; };
  UI.section('village', 'needs', 15, {
    label: 'Needs', when: (c) => c.rec.pop > 0,
    sum: (c) => { const n = needsOf(c.rec); return n.length ? n.map((e) => e.text).join(' ') : 'Nothing pressing on record.'; },
    body: (c) => { const n = needsOf(c.rec); return n.length ? `<ol class="chron">${n.map((e) => evLi(e)).join('')}</ol>` : '<p class="muted">Nothing pressing on record.</p>'; },
  });
  const building = (v) => S.buildings.filter((b) => b.v === v.id && b.prog < 1);
  const standing = (v) => S.buildings.filter((b) => b.v === v.id && b.owner);
  const whyLine = (b) => { const o = sim.person(b.owner), n = BUILD[b.kind].steps.length; return `<p>${A(`b${b.id}`, cap(NAME[b.kind] || b.kind))}${b.prog < 1 ? ` (step ${b.step + 1} of ${n})` : ''}: ${o ? pA(o.id) : 'someone'} chose the spot${b.why ? `, ${esc(b.why)}` : ''}.</p>`; };
  UI.section('village', 'building', 20, {
    label: 'Being built', when: (c) => c.rec.pop > 0,
    sum: (c) => { const b = building(c.rec); return b.length ? b.map((x) => NAME[x.kind] || x.kind).join(', ') : 'Nothing being built.'; },
    body: (c) => { const b = building(c.rec); return b.length ? b.map(whyLine).join('') : '<p class="muted">Nothing being built.</p>'; },
  });
  UI.section('village', 'stands', 25, {
    label: 'Why everything stands where it does', when: (c) => standing(c.rec).length > 0,
    sum: (c) => `${many(standing(c.rec).length, 'building')}, each where somebody chose`,
    body: (c) => standing(c.rec).map(whyLine).join(''),
  });
  UI.section('village', 'people', 30, {
    label: 'The people', when: (c) => c.rec.pop > 0,
    sum: (c) => { const folk = S.people.filter((p) => p.village === c.rec.id && !p.gone), kids = folk.filter((p) => p.age < ADULT).length; return `${many(folk.length, 'soul')}${kids ? `, ${num(kids)} of them children` : ''}`; },
    body: (c) => {
      const folk = S.people.filter((p) => p.village === c.rec.id && !p.gone), fams = {}; for (const p of folk) (fams[p.family] || (fams[p.family] = [])).push(p);
      return Object.keys(fams).sort((a, b) => fams[b].length - fams[a].length || (a < b ? -1 : 1)).map((f) => `<p class="fam"><span class="muted">${esc(f)}:</span> ${fams[f].sort((a, b) => b.age - a.age).map((p) => pA(p.id)).join(', ')}</p>`).join('');
    },
  });
  UI.section('village', 'customs', 40, {
    label: 'Customs, sayings and beliefs', when: (c) => c.rec.customs.length > 0,
    sum: (c) => `keeps ${many(c.rec.customs.length, 'custom')}`,
    body: (c) => c.rec.customs.map((cu) => `<p>${A(UI.refOf('custom', cu, c.rec.id), cu.text)}</p>`).join(''),
  });
  UI.section('village', 'neighbours', 50, {
    label: 'Neighbours', when: (c) => c.rec.pop > 0 && S.villages.some((u) => u.id !== c.rec.id && u.pop),
    sum: (c) => S.villages.filter((u) => u.id !== c.rec.id && u.pop).map((u) => { const r = c.rec.rel[u.id] ?? 0; return `${u.name}: ${r > 0.4 ? 'close friends' : r > 0.1 ? 'on good terms' : r > -0.2 ? 'wary' : r > -0.5 ? 'bitter' : 'feuding'}`; }).join(' · '),
  });
}

// --- events, tales, customs ----------------------------------------------------------------------------------------
const SICK = new Set(['sick', 'ill', 'outbreak']);
// A sickness's true chain, as the events recorded it when each case began (up to three links), then what the village
// says of it, and whether that is right (build 24's 'because', word for word). The village does not know the chain.
function because(b) {
  const named = (text, ids) => partsHtml(UI.linkify(text, who(ids)));
  const lines = b.lines.map((l) => `<span>${named(l.text, l.ids)}</span>`).join('');
  const say = b.say ? `<li class="ev say" style="--d:1"><span>They say: ${named(b.say.text, b.say.ids)}</span>${b.say.k === 'none' ? '' : `<small>${b.say.right ? (b.say.seen ? 'They are right: they could see it.' : 'They are right, by accident.') : 'They are wrong.'}</small>`}</li>` : '';
  return `<li class="ev cause sick" style="--d:1">${lines}<small>(${esc(b.village)} does not know this.)</small></li>${say}`;
}
function causesHtml(e) {
  const b = SICK.has(e.type) && sim.C.sickBecause?.(e);
  if (b) return `<ol class="chron">${because(b)}</ol>`;
  const chain = sim.why(e.id).slice(1);
  return `<ol class="chron">${chain.length ? chain.map(([c, d]) => evLi(c, d, 'cause')).join('') : '<li class="ev cause none" style="--d:1"><span>No cause on record: it simply happened.</span></li>'}</ol>`;
}
// how many links a line's 'why' holds: a sickness's true chain (up to three) and what is said of it, else the causes on record
const whyCount = (e) => { const b = SICK.has(e.type) && sim.C.sickBecause?.(e); return b ? b.lines.length + (b.say ? 1 : 0) : sim.why(e.id).length - 1; };
function registerRecords() {
  const event = {
    head: ({ rec: e }) => { const v = village(e.v); return { name: when(e.t), sub: [cap(String(e.type || 'event').replace(/-/g, ' ')), v ? [' · ', UI.L(`v${v.id}`, v.name)] : '', e.by === 'you' ? ' · you sent it' : ''], pic: glyphSvg(e.by === 'you' ? 'act' : 'event') }; },
    now: ({ rec: e }) => UI.linkify(e.text, who(e.who)),
    why: ({ rec: e }) => ({ lead: [e.by === 'you' ? 'You sent it. What came before:' : 'Why it happened:'], html: causesHtml(e), memo: e.by === 'you' ? 'Nobody in the valley knows that. What they make of it is theirs.' : null }),
    links: ({ rec: e }) => [...who(e.who), e.v ? `v${e.v}` : null, e.d?.tale ? `t${e.d.tale}` : null, e.d?.ob ? `ob${e.d.ob}` : null].filter(Boolean),
  };
  UI.card('event', event); UI.card('act', { ...event });
  const came = (e) => S.events.filter((x) => x.because && x.because.includes(e.id));
  for (const k of ['event', 'act']) UI.section(k, 'came', 50, { label: 'What came of it', when: (c) => came(c.rec).length > 0, sum: (c) => `${many(came(c.rec).length, 'thing')} followed from it`, body: (c) => `<ol class="chron">${came(c.rec).slice(-12).map((x) => evLi(x)).join('')}</ol>` });

  // a tale: its legend (build 32). What really happened, from the line it began with; how it changed as it was retold, as a
  // tree of the ways it has been told, each with who first told it so, when, why and what they changed; the way most tell
  // it today; and how it came to each village. All of it asked of sim.story.legend, only while the card is open.
  const legendOf = (c) => sim.story.legend(c.rec.id);
  UI.card('tale', {
    head: (c) => { const L = legendOf(c); return { name: L.title, sub: [L.stageWords, ' · ', L.lost ? `lost ${L.lostDate}` : L.far ? 'older than anyone living' : L.date], pic: glyphSvg('tale') }; },
    voice: ({ rec: t, via }) => UI.telling(t.id, via),
    now: (c) => { const L = legendOf(c), n = L.told.carriers, last = L.lost && L.last ? L.last : null; return L.lost ? ['Nobody alive knows this any more.', last ? [' ', UI.L(`p${last.id}`, last.name), ' was the last who did.'] : ''] : n ? `${cap(num(n))} carr${n === 1 ? 'ies' : 'y'} it${L.told.ways > 1 ? `, told ${num(L.told.ways)} ways` : ''}.` : 'Nobody carries it.'; },
    why: (c) => { const e = legendOf(c).truth.line; return e ? { lead: ['It began with this: ', UI.L(`e${e.id}`, e.text)] } : null; },
    links: (c) => { const L = legendOf(c); return [L.truth.line ? `e${L.truth.line.id}` : null, L.hero ? `p${L.hero.id}` : null, ...L.told.villages.map((x) => `v${x.v}`)].filter(Boolean); },
    open: ['truth', 'ways'],
  });
  const stamp = () => sim.story.stamp();
  UI.section('tale', 'truth', 10, {
    label: 'What really happened', stamp,
    sum: (c) => { const L = legendOf(c), e = L.truth.line; return L.far ? (L.cameDate ? `it came over the hills already old, ${L.cameDate}` : 'it came over the hills already old') : e ? `${e.date}${e.village ? `, ${e.village}` : ''}` : 'only the page knows'; },
    body: (c) => {
      const L = legendOf(c), T = L.truth, e = T.line;
      let out = `<p class="truth">${esc(T.text)}</p>`;
      if (L.far) out += `<p class="hint">It came over the hills already old${L.cameDate ? `, on ${esc(L.cameDate)}` : ''}. Nobody can say what really happened.</p>`;
      if (e) {
        const pl = T.place ? (T.place.named ? ` · at ${esc(T.place.name)}` : ` · where ${esc(T.place.name)} now is`) : '';
        out += `<ol class="chron lg-began"><li class="ev w3" data-ref="e${e.id}"><time>${esc(e.date)}${e.village ? ` · ${esc(e.village)}` : ''}${pl}</time><span>${evText(sim.story.lines({ ids: [e.id] })[0] || e)}</span></li></ol>`;
        if (T.at) out += `<div class="row lg-go"><button type="button" class="there" data-go="${T.at.x},${T.at.z}">Go there</button></div>`;
      }
      if (!L.far) out += `<p class="fam">${T.seen ? `${many(T.seen, 'person', 'people')} saw it happen${T.alive.length ? `; ${T.alive.length === T.seen ? (T.seen === 1 ? 'they are alive' : 'all are alive') : `${num(T.alive.length)} of them ${T.alive.length === 1 ? 'is' : 'are'} alive`}` : '; none of them is alive'}.` : 'Nobody saw it happen.'}</p>`;
      return out;
    },
  });
  UI.section('tale', 'ways', 20, {
    label: 'Told today', when: (c) => legendOf(c).told.carriers > 0, stamp,
    sum: (c) => { const T = legendOf(c).told; return T.ways === 1 ? `all ${num(T.carriers)} who carry it tell it one way` : `most tell it one way: ${T.top.n} of the ${T.carriers} who carry it`; },
    body: (c) => {
      const L = legendOf(c), T = L.told, top = T.top, plain = (i) => (i ? `“${esc(L.ways[i].text)}”` : L.far ? 'the oldest way' : 'as it happened');
      let out = `<blockquote class="lg-top">“${esc(top.text)}”</blockquote><p class="fam">${T.ways === 1 ? (T.carriers === 1 ? 'The one who carries it tells it so.' : `All ${num(T.carriers)} who carry it tell it so.`) : `${cap(num(top.n))} of the ${T.carriers} who carry it tell it so.`}</p>`;
      for (const x of T.villages) out += `<div class="ver"><span>${A(`v${x.v}`, x.name)} · ${x.n} of ${x.of} know it · told ${x.fire}× by the fire</span>${x.stone != null ? `<p><b>Cut in stone:</b> ${plain(x.stone)}</p>` : ''}<p>${x.top === top.i ? (x.n === 1 ? 'Told the way most tell it.' : x.topN === x.n ? 'All here tell it the way most do.' : `${x.topN} of them tell it the way most do.`) : `${x.topN} of them tell it ${x.top ? 'so' : 'as it happened'}${x.top ? `: ${plain(x.top)}` : '.'}`}</p></div>`;
      return out;
    },
  });
  // the tree of its ways: each way under the one it was changed from, a step further in; who first told it so and when, what
  // they changed and why; how many tell it so today, the words where anyone does; who said it was not so
  const wayRow = (L, w) => {
    const g = Math.min(w.depth, 6), by = w.by && sim.person(w.by.id) ? pA(w.by.id, w.by.name) : w.by ? esc(w.by.name) : '';
    const what = w.i === 0 ? (L.far ? 'The oldest way it is told' : 'As it happened') : `${by ? `${by} ` : 'Somebody '}${esc(w.note)}`;
    const when = w.i === 0 ? (L.far ? 'before anyone can remember' : w.date) : w.date || 'before anyone can remember';
    const held = w.held ? `${w.held === 1 ? 'One tells' : `${w.held} tell`} it so today` : 'nobody tells it so now';
    return `<li class="way${w.held ? ' held' : ''}" style="--g:${g}"><time>${esc(when)}</time><span class="w-what">${what}${w.motive ? ` <small>· ${esc(w.motive)}</small>` : ''}</span>${w.held ? `<q>${esc(w.text)}</q>` : ''}<small class="w-n">${held}</small>${w.no ? `<small class="w-no">${w.no.by ? pA(w.no.by.id, w.no.by.name) : 'Somebody'}, who was there, said it was not so, ${esc(w.no.date)}.</small>` : ''}</li>`;
  };
  const treeOf = (L) => { const out = [], walk = (i) => { out.push(L.ways[i]); for (const k of L.ways[i].kids) walk(k); }; walk(0); return out; };
  UI.section('tale', 'changed', 30, {
    label: 'How it changed', when: (c) => c.rec.vers.length > 1, stamp,
    sum: (c) => { const L = legendOf(c), n = L.ways.length - 1, by = new Set(L.ways.filter((w) => w.i && w.by).map((w) => w.by.id)).size; return `changed ${many(n, 'time')}${by ? ` by ${many(by, 'teller')}` : ''}, each change under the way it was changed from`; },
    body: (c) => { const L = legendOf(c); return `<ol class="ways">${treeOf(L).map((w) => wayRow(L, w)).join('')}</ol>`; },
  });
  UI.section('tale', 'reached', 35, {
    label: 'How it reached each village', when: (c) => legendOf(c).reached.length > 0, stamp,
    sum: (c) => { const R = legendOf(c).reached, k = R.filter((r) => r.how !== 'unknown').length; return `${many(R.length, 'village')}${k < R.length ? `; the Chronicle tells how for ${num(k)}` : ''}`; },
    body: (c) => `<ul class="rows lg-reach">${legendOf(c).reached.map((r) => {
      const how = r.how === 'here' ? 'It began here.' : r.how === 'line' ? (r.to && r.from ? `${pA(r.to.id, r.to.name)} had it from ${pA(r.from.id, r.from.name)}.` : r.from ? `${pA(r.from.id, r.from.name)} told it by the fire; nobody there had heard it before.` : '') : 'The Chronicle does not say how it came here.';
      return `<li class="reach"><span class="r-v">${A(`v${r.v}`, r.name)}${r.date ? ` <time>${esc(r.date)}</time>` : ''}</span><span>${how} ${r.n ? `${r.n === 1 ? 'One carries' : `${r.n} carry`} it now.` : 'Nobody there carries it now.'}</span>${r.line && r.how === 'line' ? `<a class="ln" href="#card-e${r.line.id}" data-ref="e${r.line.id}">The line that says so</a>` : ''}</li>`;
    }).join('')}</ul>`,
  });
  UI.section('tale', 'seen', 40, {
    label: 'Who saw it', when: (c) => !c.rec.far,
    sum: (c) => { const T = legendOf(c).truth; return T.alive.length ? `${many(T.alive.length, 'living witness', 'living witnesses')}` : T.seen ? 'nobody left alive who saw it' : 'nobody saw it happen'; },
    body: (c) => { const al = legendOf(c).truth.alive; return `<p class="fam">${al.length ? `${al.slice(0, 10).map((id) => pA(id)).join(', ')}${al.length > 10 ? ` and ${al.length - 10} more` : ''}. While they live, a teller can be set right.` : 'Nobody alive can set a teller right.'}</p>`; },
  });

  // what came of it (build 25's): where it is cut into the standing stone, who is named after it, and what followed from it
  const cameOf = (c) => { const L = legendOf(c); return { stone: L.told.villages.filter((x) => x.stone != null), named: L.named, after: L.lines }; };
  UI.section('tale', 'came', 45, {
    label: 'What came of it', when: (c) => { const k = cameOf(c); return k.stone.length + k.named.length + k.after.length > 0; },
    sum: (c) => { const k = cameOf(c); return [k.stone.length ? `cut in stone at ${k.stone.map((x) => x.name).join(', ')}` : '', k.named.length ? `${many(k.named.length, 'person')} named after it` : '', k.after.length ? `${many(k.after.length, 'thing')} followed from it` : ''].filter(Boolean).join(' · '); },
    body: (c) => {
      const L = legendOf(c), k = cameOf(c);
      return k.stone.map((x) => `<p class="fam">Cut into the standing stone at ${A(`v${x.v}`, x.name)}: “${esc(L.ways[x.stone].text)}” There it can no longer change.</p>`).join('')
        + (k.named.length ? `<p class="fam">Named after it: ${k.named.map((id) => pA(id)).join(', ')}.</p>` : '')
        + (k.after.length ? `<ol class="chron">${sim.story.lines({ ids: k.after.slice(-8).map((x) => x.id) }).map((e) => evLi(e)).join('')}</ol>` : '');
    },
  });

  UI.card('custom', {
    head: ({ rec: cu }) => { const v = S.villages.find((u) => u.customs.includes(cu)); return { name: cu.name || cap(cu.k === 'saying' ? 'a saying' : cu.k === 'taboo' ? 'a taboo' : cu.k === 'watch' ? 'the night watch' : cu.k), sub: v ? ['kept in ', UI.L(`v${v.id}`, v.name), ` since ${when(cu.since)}`] : [`since ${when(cu.since)}`], pic: glyphSvg('custom') }; },
    voice: ({ rec: cu }) => { const v = S.villages.find((u) => u.customs.includes(cu)); const m = cu.k === 'saying' && /“(.+)”/.exec(cu.text); return m && v ? { who: ['as ', UI.L(`v${v.id}`, v.name), ' say it'], text: m[1] } : null; },
    now: ({ rec: cu }) => cu.text,
    why: ({ rec: cu }) => { const t = cu.tale && S.tales.find((x) => x.id === cu.tale); return t ? { lead: ['It grew out of ', UI.L(`t${t.id}`, sim.title(t)), '.'] } : null; },
    links: ({ rec: cu }) => [cu.tale ? `t${cu.tale}` : null, ...S.villages.filter((u) => u.customs.includes(cu)).map((u) => `v${u.id}`)].filter(Boolean),
  });
}

// --- everything else: one card for a thing (its line, and its decisions where it holds a reason) -------------------------
function byTheFire(v) {
  const fx = v.x + 0.5, fz = v.z + 0.5, at = [0, 0, -1], out = [];
  for (const p of S.people) { if (p.gone || p.in || p.asleep || p.leg) continue; sim.pos(p, at); if ((at[0] - fx) ** 2 + (at[1] - fz) ** 2 < 12.96) out.push(p); }
  return out;
}
function fireNow(b) {
  const v = village(b.v); if (!v) return 'A fire.';
  const by = byTheFire(v), lit = v.fuel > 0;
  const who = by.length ? [...by.slice(0, 5).flatMap((p, i) => [i ? (i === Math.min(5, by.length) - 1 ? ' and ' : ', ') : '', UI.L(`p${p.id}`, p.name)]), by.length > 5 ? ` and ${num(by.length - 5)} more` : '', by.length === 1 ? ' is ' : ' are ', lit ? 'by the fire.' : 'at the cold hearth.'] : [lit ? 'Nobody is by the fire.' : 'Nobody is at the cold hearth.'];
  return [lit ? '' : 'The fire is out. ', ...who];
}
function thingNow(c) {
  const r = c.rec;
  switch (c.kind) {
    case 'fire': return fireNow(r);
    case 'house': case 'field': case 'building': return describe(r);
    case 'animal': return r.type === 'carcass' ? 'A carcass, left where it fell.' : animalLine(r);
    case 'lamp': return lampLine(r);
    case 'tree': case 'stump': return r.type === 'bush' ? bushLine(r) : treeLine(r);
    case 'place': { const e = r.ev && S.events.find((x) => x.id === r.ev); return [`${r.name}, named ${when(r.t)}`, e ? [' for this: ', UI.L(`e${e.id}`, e.text)] : '.']; }
    case 'outbreak': { const v = village(r.v); return `${r.n} fell sick${r.dead ? `, ${r.dead} died` : ''}${v ? ` in ${v.name}` : ''}${r.t1 ? `; over by ${when(r.t1)}` : '; still going round'}.`; }
    case 'weather': { const W = r; return `${{ clear: 'Clear', rain: 'Rain', storm: 'A storm', snow: 'Snow' }[W.kind] || W.kind}, ${Math.round(W.temp)}°${W.dry >= 5 ? ', a drought' : ''}.`; }
    default: return UI.nameOf(c.ref) || 'Something.';
  }
}
function thingSub(c) {
  const r = c.rec, v = r.v != null ? village(r.v) : null;
  if (r.kind != null && BUILD[r.kind]) return [cap((NAME[r.kind] || r.kind).replace(/^(a|an|the) /, '')), v ? [' in ', UI.L(`v${v.id}`, v.name)] : ''];
  if (c.kind === 'animal' && v) return ['one of ', UI.L(`v${v.id}`, v.name), "'s flock"];
  return kindWord(c.kind);
}
function registerThing() {
  UI.card('thing', {
    head: (c) => ({ name: cap(UI.nameOf(c.ref) || kindWord(c.kind)), sub: thingSub(c), pic: glyphSvg(c.kind) }),
    now: thingNow,
    gauge: (c) => (c.rec.kind && BUILD[c.rec.kind] && c.rec.prog < 1 ? [{ label: 'Built', v: c.rec.prog, bad: 0 }] : null),
    links: (c) => {
      const r = c.rec, out = [];
      if (r.v != null) out.push(`v${r.v}`);
      if (r.owner) out.push(`p${r.owner}`);
      if (c.kind === 'house') for (const p of S.people) if (p.home === r.id && !p.gone) out.push(`p${p.id}`);
      if (c.kind === 'lamp' && r.by) out.push(`p${r.by}`);
      if (c.kind === 'place' && r.ev) out.push(`e${r.ev}`);
      if (c.kind === 'outbreak') { if (r.first) out.push(`p${r.first}`); if (r.ev) out.push(`e${r.ev}`); }
      if (c.kind === 'fire') { const v = village(r.v); if (v) for (const p of byTheFire(v).slice(0, 6)) out.push(`p${p.id}`); }
      return out;
    },
  });
  // decisions: a building holds who chose its spot and why (b.why); its card shows it without a card of its own
  const spot = (b) => { if (!b.owner) return null; const o = sim.person(b.owner); return { lead: [o ? UI.L(`p${o.id}`, o.name) : 'Someone', ' chose the spot', b.why ? `: ${b.why}.` : '.'] }; };
  for (const k of ['house', 'field', 'building']) UI.decisions(k, spot, 'Why it stands here');
  // the fire: what it is and who chose its place (the line a tap on it said before it had a card), what was told at it last
  UI.section('fire', 'what', 5, { label: 'The fire', row: true, sum: (c) => describe(c.rec) });
  const told = (b) => { const v = village(b.v); return v && (v.telling && v.telling.until > S.t ? v.telling : v.lastTold) || null; };
  UI.section('fire', 'told', 20, {
    label: 'Told at this fire', when: (c) => !!told(c.rec),
    sum: (c) => { const cur = told(c.rec), v = village(c.rec.v), by = sim.person(cur.by), t = S.tales.find((x) => x.id === cur.tale), live = v.telling && v.telling.until > S.t; return by && t ? [UI.L(`p${by.id}`, by.name), live ? ' is telling ' : ' told ', UI.L(`t${t.id}`, sim.title(t)), live ? ' now' : `, ${when(cur.t)}`] : 'A tale was told here.'; },
    body: (c) => { const cur = told(c.rec), by = sim.person(cur.by), t = S.tales.find((x) => x.id === cur.tale); return by && t ? `<p>${pA(by.id)} told ${A(`t${t.id}`)}${cur.why ? ` <small>“${esc(cap(cur.why))}.”</small>` : ''}</p>${cur.note ? `<p class="drift">${esc(by.name)} ${esc(cur.note)} <small>· ${esc(MOTIVE[cur.how] || cur.how)}</small></p>` : ''}` : ''; },
  });
}

// --- the shell's own pickers -----------------------------------------------------------------------------------------
// The gathering (12): CV3 makes conversations records; until then a tap at the fire's centre finds the fire itself.
function pickGathering(x, z) {
  let out = null; for (const b of S.buildings) if (b.kind === 'hearth') { const d = Math.hypot(b.x + 0.5 - x, b.z + 0.5 - z); if (d < 0.6) (out ||= []).push({ ref: `b${b.id}`, d, r: Infinity }); }
  return out;
}
// The village (85): a tap on its green, the ground about its fire that nothing else claims.
const GREEN = 9;
function pickVillage(x, z) {
  let out = null; for (const v of S.villages) { if (!v.pop) continue; const d = Math.hypot(v.x + 0.5 - x, v.z + 0.5 - z); if (d < GREEN) (out ||= []).push({ ref: `v${v.id}`, d, r: Infinity }); }
  return out;
}

export function installPage() {
  registerPerson(); registerVillage(); registerRecords(); registerThing();
  picker(12, 'gathering', pickGathering); picker(85, 'village', pickVillage);
}

// --- the renderer ----------------------------------------------------------------------------------------------------
// createCardView({doc, host, debug}) -> { show(ref, opts), patch(), clear(), el, ref, ms }: draws the top card's model in
// the grammar's order into host, and once a second (patch) writes only what changed (UI.setText, UI.setAttr): the now,
// the voice, the gauge, the sums of the sections, the open live sections, Why when it changed.
export function createCardView({ doc = document, host, debug = false }) {
  const h = (tag, attrs, ...kids) => { const el = doc.createElement(tag); if (attrs) for (const k in attrs) if (attrs[k] != null && attrs[k] !== false) el.setAttribute(k, attrs[k] === true ? '' : attrs[k]); for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : doc.createTextNode(String(c))); return el; };
  const fromHtml = (s) => { const t = doc.createElement('template'); t.innerHTML = s; return t.content; };
  let cur = null;
  const also = new Map();                                              // the Also chips a card was opened with, by ref
  const scrolls = new Map();                                           // how far down each card below the top was read: Back returns there
  // (where the pane stands is noted as it is scrolled, so that opening a card asks the browser for no layout: reading or
  // setting scrollTop there would lay the card out inside the open)
  let at = 0; host.addEventListener('scroll', () => { at = host.scrollTop; }, { passive: true });
  const keyOf = (x) => JSON.stringify(x, (k, v) => (v && v.nodeType ? undefined : v));
  function headNode(m) {
    const hd = m.head, el = h('header', { class: 'c-head', 'data-slot': 'head' });
    const pic = h('div', { class: 'pic' }); pic.append(fromHtml(hd.pic || glyphSvg(m.kind)));
    const name = h('h2', null); const sub = h('p', { class: 'sub' }); const nm = h('span', { class: 'nm' }); const ep = h('em', null);
    name.append(nm, ' ', ep); UI.setText(nm, hd.name); UI.setText(ep, hd.epithet || ''); UI.setText(sub, hd.sub || '');
    el.append(pic, h('div', { class: 'names' }, name, sub));
    return { el, nm, ep, sub, pic, picKey: hd.pic || '' };
  }
  function alsoNode(m) { if (!m.also.length) return null; return h('div', { class: 'c-also', 'data-slot': 'also' }, h('span', { class: 'muted' }, 'Also here:'), m.also.map((r) => h('a', { class: 'chip', href: `#card-${r}`, 'data-ref': r, 'data-also': '1' }, UI.nameOf(r)))); }
  function gaugeNode(g) {
    if (!g || !g.length) return null;
    const el = h('div', { class: 'needs c-gauge', 'data-slot': 'gauge' }), bars = [];
    for (const r of g) { const i = h('i', null), row = h('div', { class: 'need' }, h('span', null, r.label), h('b', null, i)); bars.push(i); el.append(row); }
    return { el, bars };
  }
  const pct = (v) => Math.round(Math.max(0, Math.min(1, v)) * 100);
  function patchGauge(g, m) { m.gauge.forEach((r, i) => { const i2 = g.bars[i]; if (!i2) return; UI.setAttr(i2, 'style', `width:${pct(r.v)}%`); UI.setAttr(i2, 'class', r.v < (r.bad ?? 0.25) ? 'low' : null); if (debug) UI.setAttr(i2.parentNode, 'title', r.v.toFixed(2)); }); }
  function whyNode(w) {
    if (!w) return null;
    if (w.weigh) {
      const el = h('div', { class: 'why c-why', 'data-slot': 'why' });
      el.append(h('h3', null, `What they chose${w.when || ''}`));
      if (!w.weigh.length) { el.append(h('p', { class: 'muted' }, 'Nothing chosen yet.')); return el; }
      const first = w.weigh[0];
      el.append(h('ul', { class: 'weigh' }, h('li', { class: 'pick' }, h('span', null, first.what, first.because ? h('small', null, first.because) : null))));
      if (w.alts.length || debug) {
        const det = h('details', { class: 'alts' }, h('summary', null, `Also weighed (${w.alts.length})`));
        det.append(h('ul', { class: 'weigh' }, w.weigh.map((r, i) => h('li', { class: i ? '' : 'pick' }, h('span', null, r.what, r.because ? h('small', null, r.because) : null), h('b', null, h('i', { style: `width:${pct(r.score / 1.6)}%` })), h('em', { class: 'score' }, r.score.toFixed(2))))));
        if (debug) det.open = true;
        el.append(det);
      }
      return el;
    }
    if (w.html != null) { const el = h('div', { class: 'why c-why', 'data-slot': 'why' }); const lead = h('div', { class: 'lead' }); UI.setText(lead, w.lead); el.append(lead, fromHtml(w.html)); if (w.memo) el.append(h('div', null, UI.memo(w.memo))); return el; }
    const el = UI.whyNode(w); el.classList.add('c-why'); return el;
  }
  const specOf = (kind, key) => UI.sectionsOf(kind).find((s) => s.key === key);
  function sectionNode(m, s) {
    const spec = specOf(m.kind, s.key) || {};
    if (spec.heading) return { el: h('h3', { class: 'sec-h', 'data-key': s.key }, s.label), sum: h('span', null), row: true };      // (a heading over the sections that follow: 'Its history')
    if (spec.row || !spec.body) { const p = h('p', { class: 'row', 'data-key': s.key }); UI.setText(p, s.sum); return { el: p, sum: p, row: true }; }
    const sum = h('span', { class: 'sum' }), body = h('div', { class: 'sbody' });
    UI.setText(sum, s.sum);
    const det = h('details', { class: 'sec', 'data-key': s.key }, h('summary', null, h('b', null, s.label), sum), body);
    const o = { el: det, sum, body, html: null, live: !!spec.live, built: false, spec, key: s.key, stamp: null };
    det.addEventListener('toggle', () => { if (det.open && !o.built) fill(o, m.ref, s.key); if (cur && cur.ref === m.ref) UI.fold(m.kind, s.key, det.open); });
    if (s.open) { det.open = true; fill(o, m.ref, s.key); }
    return o;
  }
  // (what a section's own functions are handed: the shell's context for the card on top)
  const ctxFor = (ref) => { const r = UI.resolve(ref); return r ? { ref, rec: r.rec, r, kind: r.kind, via: UI.via() } : null; };
  // A section's body, built on its first opening. A live section is built again each second; one that gives a key of what
  // it shows (stamp(ctx)) only when that key changes; one that takes taps (act(ctx, name, el)) after each tap it took.
  function fill(o, ref, key) {
    const b = UI.body(ref, key); o.built = true;
    if (o.spec && o.spec.stamp) o.stamp = o.spec.stamp(ctxFor(ref));
    if (typeof b === 'string') { if (b !== o.html) { o.html = b; o.body.innerHTML = b; } }
    else if (b) o.body.replaceChildren(b);
  }
  function linksNode(m) { if (!m.links.length) return null; return h('nav', { class: 'c-links', 'data-slot': 'links' }, m.links.map((r) => h('a', { class: 'chip', href: `#card-${r}`, 'data-ref': r }, cap(UI.nameOf(r))))); }
  function actionsNode(m) { if (!m.actions.length) return null; return h('div', { class: 'c-actions', 'data-slot': 'actions' }, m.actions.map((a, i) => h('button', { type: 'button', 'data-action': String(i) }, a.label))); }
  function build(ref, m) {
    const el = h('article', { class: 'card2', 'data-ref': ref, 'data-kind': m.kind });
    const head = headNode(m); el.append(head.el);
    if (m.go) { const go = h('p', { class: 'row c-go', 'data-key': 'go', 'data-slot': 'go' }); UI.setText(go, m.go); el.append(go); }      // (where the card leads, right under its name)
    const alsoEl = alsoNode(m); if (alsoEl) el.append(alsoEl);
    const voiceEl = m.voice ? UI.voiceNode(m.voice) : null; if (voiceEl) el.append(voiceEl);
    const now = h('p', { class: 'now', 'data-slot': 'now' }); if (m.now) UI.setText(now, m.now); else now.hidden = true; el.append(now);
    const gauge = gaugeNode(m.gauge); if (gauge) { el.append(gauge.el); patchGauge(gauge, m); }
    const whyEl = whyNode(m.why); if (whyEl) el.append(whyEl);
    const secs = h('div', { class: 'c-secs', 'data-slot': 'sections' }), so = m.sections.map((s) => sectionNode(m, s)); for (const s of so) secs.append(s.el); if (so.length) el.append(secs);
    const links = linksNode(m); if (links) el.append(links);
    const acts = actionsNode(m); if (acts) el.append(acts);
    return { ref, kind: m.kind, el, head, alsoEl, voiceEl, now, gauge, whyEl, secs, so, links, acts, m, keys: { also: keyOf(m.also), voice: keyOf(m.voice), why: keyOf(m.why), secs: m.sections.map((s) => s.key).join(','), links: keyOf(m.links), acts: keyOf(m.actions.map((a) => a.label)), gauge: m.gauge ? m.gauge.length : 0, pic: head.picKey } };
  }
  const swap = (oldEl, newEl, before) => { if (oldEl && newEl) oldEl.replaceWith(newEl); else if (oldEl) oldEl.remove(); else if (newEl) cur.el.insertBefore(newEl, before()); };
  // what follows a slot in the grammar's order (where a slot that was empty goes when it fills)
  const after = (slot) => () => { const order = ['head', 'go', 'also', 'voice', 'now', 'gauge', 'why', 'sections', 'links', 'actions'], i = order.indexOf(slot); for (const k of order.slice(i + 1)) { const n = cur.el.querySelector(`:scope > [data-slot="${k}"]`); if (n) return n; } return null; };
  const view = {
    el: null, ref: null, ms: 0,
    // show(ref, {also}) -> the card's element (built afresh for a new ref or kind, else patched)
    show(ref, opts = {}) {
      const t0 = performance.now();
      if (opts.also) also.set(ref, opts.also);
      const m = UI.model(ref, { also: also.get(ref) || [] });
      if (!m) { view.clear(); return null; }
      if (cur && cur.ref === ref && cur.kind === m.kind) { view.patch(m); view.ms = performance.now() - t0; return cur.el; }
      // (a new card starts at its top; one come back to, where it was left)
      if (cur) scrolls.set(cur.ref, at);
      cur = build(ref, m); host.replaceChildren(cur.el); view.el = cur.el; view.ref = ref;
      const stack = UI.state ? UI.state.stack : []; for (const k of [...scrolls.keys()]) if (!stack.includes(k)) scrolls.delete(k);
      const to = scrolls.get(ref) || 0; scrolls.delete(ref); if (at || to) { host.scrollTop = to; at = to; }
      view.ms = performance.now() - t0;
      return cur.el;
    },
    // patch(m?): the live fields of the card on top, each written only when it changed
    patch(m) {
      if (!cur) return;
      m = m || UI.model(cur.ref, { also: also.get(cur.ref) || [] });
      if (!m) { view.clear(); return; }
      if (m.kind !== cur.kind) { const ref = cur.ref; cur = null; view.show(ref); return; }
      const hd = cur.head; UI.setText(hd.nm, m.head.name); UI.setText(hd.ep, m.head.epithet || ''); UI.setText(hd.sub, m.head.sub || '');
      if ((m.head.pic || '') !== hd.picKey) { hd.picKey = m.head.pic || ''; hd.pic.replaceChildren(fromHtml(m.head.pic || glyphSvg(m.kind))); }
      const k = { also: keyOf(m.also), voice: keyOf(m.voice), why: keyOf(m.why), secs: m.sections.map((s) => s.key).join(','), links: keyOf(m.links), acts: keyOf(m.actions.map((a) => a.label)) };
      if (k.also !== cur.keys.also) { const n = alsoNode(m); swap(cur.alsoEl, n, after('also')); cur.alsoEl = n; }
      if (k.voice !== cur.keys.voice) {
        if (m.voice && cur.voiceEl) { UI.setText(cur.voiceEl.querySelector('figcaption'), m.voice.who); UI.setText(cur.voiceEl.querySelector('blockquote'), /^“[\s\S]*”$/.test(m.voice.text) ? m.voice.text : `“${m.voice.text}”`); }
        else { const n = m.voice ? UI.voiceNode(m.voice) : null; swap(cur.voiceEl, n, after('voice')); cur.voiceEl = n; }
      }
      if (m.now) { UI.setText(cur.now, m.now); UI.setAttr(cur.now, 'hidden', false); } else UI.setAttr(cur.now, 'hidden', true);
      if ((m.gauge ? m.gauge.length : 0) !== cur.keys.gauge) { const g = gaugeNode(m.gauge); swap(cur.gauge?.el, g?.el, after('gauge')); cur.gauge = g; cur.keys.gauge = m.gauge ? m.gauge.length : 0; }
      if (cur.gauge && m.gauge) patchGauge(cur.gauge, m);
      if (k.why !== cur.keys.why) { const open = cur.whyEl?.querySelector('details')?.open; const n = whyNode(m.why); if (n && open) { const d = n.querySelector('details'); if (d) d.open = true; } swap(cur.whyEl, n, after('why')); cur.whyEl = n; }
      if (k.secs !== cur.keys.secs) {
        const was = new Map(cur.so.map((o, i) => [cur.m.sections[i].key, o])); cur.so = m.sections.map((s) => { const o = was.get(s.key); return o || sectionNode(m, s); });
        if (m.sections.length) { cur.secs.replaceChildren(...cur.so.map((o) => o.el)); if (!cur.secs.parentNode) cur.el.insertBefore(cur.secs, after('sections')()); } else cur.secs.remove();
      }
      m.sections.forEach((s, i) => { const o = cur.so[i]; UI.setText(o.sum, s.sum); if (!o.row && o.el.open && o.built && (o.live || (o.spec.stamp && o.spec.stamp(ctxFor(cur.ref)) !== o.stamp))) fill(o, cur.ref, s.key); });
      if (k.links !== cur.keys.links) { const n = linksNode(m); swap(cur.links, n, after('links')); cur.links = n; }
      if (k.acts !== cur.keys.acts) { const n = actionsNode(m); swap(cur.acts, n, after('actions')); cur.acts = n; }
      Object.assign(cur.keys, k); cur.m = m;
    },
    clear() { cur = null; view.el = null; view.ref = null; scrolls.clear(); host.replaceChildren(); },
    action(i) { return cur ? cur.m.actions[+i] || null : null; },
    // act(el): a tap on something a section drew ('Why?', 'Show all N lines'): the section that drew it takes it and is
    // drawn again; false where no section of this card takes taps there
    act(el) {
      if (!cur) return false;
      const sec = el.closest('[data-key]'), o = sec && cur.so.find((x) => x.el === sec);
      if (!o || !o.spec || !o.spec.act) return false;
      if (!o.spec.act(ctxFor(cur.ref), el.dataset.act || (el.dataset.why != null ? 'why' : ''), el)) return false;
      fill(o, cur.ref, o.key); return true;
    },
    get model() { return cur ? cur.m : null; },
  };
  return view;
}

// (what the books share with the cards: links from a record's own refs, the words, a sickness's 'because', the pictures)
export { A, pA, esc, cap, many, when, evText, causesHtml, whyCount, faceSvg, glyphSvg, thoughtWord, SICK };
