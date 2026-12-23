// Emberwick Saga: the record read as stories. The Chronicle holds one raw line for every thing that happened; this
// reads those lines, and the records beside them (outbreaks, rumours, buildings, tales, villages, people), and answers
// what a history page asks. It only reads: it draws no dice, writes nothing into S, changes no save, and does nothing
// until it is asked (so a page with its books closed pays nothing for it). It has no page in it and runs in node, so
// a server can answer the same questions from the same code.
//
//   sim.story.stories(span)     the stories in a span of time. span: 'day', 'season', 'year' (the calendar day, season
//                               or year now), 'all' (every year, a year at a time), { year: n }, { from, to } in hours,
//                               or { since: id } (every line after event id); { words: 'while you were away' } gives
//                               the words a sentence uses for the span. -> { span, stories, lines }
//   sim.story.digest(mark, o)   since a mark (an event id, { t: hours } or { from, to }): the listing tidied (fold, lesser),
//                               its o.max (5) stories of most worth, and how many more there are. -> { span, heads, more
//                               (the rest, by worth), rest, restLines, stories, faint, faintLines (small talk below
//                               o.min), lines }. A headline whose why is a line of another headline has whyAt, its number.
//   sim.story.fold(list, o)     a listing with what tells of one thing put under one story: a tale's spread under the very
//                               thing it tells, a death under the outbreak it came of, one person's fights with three or
//                               more others as one story (and, o.digest, every hungry village in one). A story with
//                               others under it carries them in `under`; `all` is every line it stands for.
//   sim.story.lesser(list, o)   one stretch of a listing with its lesser quarrels, and its lesser tales that only
//                               travelled, as one closing story each ("11 other pairs came to blows ..."), which unfolds
//   sim.story.gloss(id, t, e)   who a person was at a time, as far as the record can truly say
//   sim.story.ago(t, now)       a date in words beside the full date: { rel: '12 days ago', full: 'Year 10, Autumn 37' }
//   sim.story.lines(story)      the lines a story folds, oldest first (what a tap unfolds)
//   sim.story.where(story)      the place a row names beside its date: { v, text: 'Hartrest' | 'the valley' | '' }
//   sim.story.rank(list)        any part of a listing (one year of the all-years span) ranked among themselves by the
//                               listing's own rule: copies, most worth first, each with its worth and rank there
//   sim.story.became(id)        the tale the line with that id became ({ id, title }), or null
//   sim.story.stamp()           a short key that changes when the record does (a line written, a tale begun, a new day):
//                               a page draws again only when it changes. It reads four lengths and builds nothing.
//   sim.story.life(id)          one person's life, alive or dead: the milestones in time order, each a true sentence with
//                               its date, its lines and its why, and the everyday folded into counted rows ("Fought 139
//                               times with 9 people, most often with Rutha (72 times).")
//   sim.story.family(id)        three generations round one person, the dead with the year they died
//   sim.story.familyName(name)  everyone who bore a family name, and how each is tied to the others
//   sim.story.village(id)       a village's history: its founding and why, whom it looked to in turn, its head counts, its
//                               stories year by year, its dead
//   sim.story.pins(span, o)     the places where something happened in a span, gathered by story and ranked for a map
//   sim.story.years()           the years on record and how many lines each holds
//   sim.story.legend(id)        one tale (build 32): what really happened, every way it has been told and who first told
//                               it so, the way most tell it today, and how it came to each village
//   sim.story.tales()           every tale, with how many carry it, and near-identical tales gathered ("The gifts to
//                               Sunby": 67 tales)
//   sim.story.customs()         one row for each custom, saying, taboo or belief: what it is, where and when it began
//                               and the line that tells it, why, and the villages that keep it now
//   sim.story.watch(o)          what is most worth watching now: tellings going on, and the stories of the last hour
//                               (these ten are set out in full where they are written, below)
//
// A story: { key, kind, ids (the lines it folds, oldest first), n, w (its weightiest line's weight), lead (the line to
// open), who, villages, at ({x, z} to go to, or null), open (still going on), t0, t1, text (one true sentence), quoted
// (the sentence is a line of the record, word for word), counts, marks, why, worth, refs }.
//   counts  every count the sentence states: { n, as (the words that state it), what (the kind of line), ids (the lines
//           it stands for; all: true where they reach back before the span, as in "their 15th fight"; per: 'pair' or
//           'tale' where it counts pairs or tales, one line standing for each) }: n is always ids.length, so a sentence
//           can be checked against the record (test/saga/ST0.cjs does)
//   marks   every other number in it: { n, what: 'days', from, to } is the whole days between two lines
//   names   names the record gives that a made sentence uses (a tale's title, a sickness's name: 'the Winter Flux of Year 9')
//   why     the nearest cause on record that is of ANOTHER kind (a fight's why is never another fight): { id, text,
//           t, date, old (more than a year before the story began: long-standing), n (how many of the story's lines
//           hang on it), back (0: one of the story's own lines names it; more: it lies that many of the story's lines
//           back, as a quarrel that goes back to a raid) }; for sickness, text is the true cause in words (id a line
//           that says those words, or null), and said is what the village says, with right (whether that is so) and
//           says (the kind of thing said; 'none': they say nobody knows). null where the record gives none.
//   worth   importance, not raw weight: the kind, how rare it is (the first of its kind in a year counts for more
//           than the fortieth), deaths, people and villages touched; then, within one listing, each further story of
//           a kind counts for less than the one before it.
//
// How lines become stories. Each line belongs to exactly one story. A village's hunger (the famine line, food carried
// to it, thefts it drove, 'has passed'), a quarrel (one pair's fights), raids between two villages, blame in a village
// (thefts, who was named, the truth coming out), a tale's spread, and the everyday repeats (wolves, traders, frosts; the
// valley's storms; a festival, in every village that keeps it) are gathered over the span, or a year at a time where the
// span is longer than a year. An outbreak (the sickness record), a building from plan to built, a death with the
// accident it came of and its burial, a founding and the leaving before it, and a power and what it set off are one
// story each, however long they ran. Everything else stands alone, and lines that say the same sentence are told once,
// with a count.
import { DAY, YEAR, YEARDAYS, WALKS, ADULT, calendarOf } from './clock.js?b=73';
import { SEASONS } from './world.js?b=73';
import { NAME } from './town.js?b=73';
import { stepsOf } from './build.js?b=73';

import { ILL } from './sick.js?b=73';
import { MOTIVE, STAGE, num } from './legends.js?b=73';
import { warmWords } from './ties.js?b=73';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const ordinal = (n) => { const a = n % 100, b = n % 10; return `${n}${a > 10 && a < 14 ? 'th' : b === 1 ? 'st' : b === 2 ? 'nd' : b === 3 ? 'rd' : 'th'}`; };
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const label = (t) => { const c = calendarOf(t); return `Year ${c.year}, ${SEASONS[c.season]} ${c.dos}`; };
const SICK = new Set(['sick', 'ill', 'outbreak']);
// the festival a 'keeps ... tonight' line names (the record's own word for it), or ''
const festivalOf = (e) => (/^.+ keeps (.+) tonight\.$/.exec(e.text) || [])[1] || '';
const sameDay = (L) => L.every((e) => calendarOf(e.t).day === calendarOf(L[0].t).day);
// Kinds gathered over a span (the rest are one story per happening). What a kind is worth before anything else is known.
const GATHERED = new Set(['hunger', 'blame', 'quarrel', 'raids', 'tale', 'wolves', 'drought', 'storm', 'festival', 'trader', 'blight', 'scarcity', 'frost', 'bounty']);
const BASE = {
  founding: 100, abandoned: 100, war: 80, feud: 75, peace: 75, winter: 70, starfall: 65, power: 60, fire: 55, death: 55, raids: 55, wolfkill: 50, healing: 50,
  raising: 60, rimnews: 34, specgift: 16, hunger: 45, wedding: 45, courtship: 45, head: 40, exodus: 40, scouting: 30, outbreak: 35, belief: 35, drought: 32, birth: 30, adoption: 30, carving: 30, leaving: 28, stranger: 28,
  custom: 26, lost: 26, camp: 22, farwood: 20, blame: 24, legend: 22, epithet: 22, harvest: 18, wolves: 18, place: 18, road: 16, building: 14, refused: 14, quarrel: 12, lamp: 12,
  scarcity: 12, blight: 12, frost: 10, trade: 10, accident: 10, tale: 8, festival: 8, storm: 6, bounty: 6, trader: 6,
};
// Roles a gloss may name, as the sim keeps them (sim.js ROLE): the words for one of them.
const ROLE_WORD = (r) => (r === 'Elder' ? 'an elder' : r === 'Infant' ? 'a baby' : `a ${r.toLowerCase()}`);

export function storyOf(S, o = {}) {
  const told = o.said || ((e) => e.text);                                    // (build 39: an event's line as told at this hour, lore.js said)
  const title = o.title || (() => 'a tale');
  let IX = null; const memo = new Map(), kept = new Map();   // (memo: listings by span; kept: lives, families, villages, pins)
  const vil = (id) => { for (const v of S.villages) if (v.id === id) return v; return null; };
  const V = (id) => vil(id)?.name ?? 'a settlement';

  // ---- one pass over the whole record: which story each line belongs to, and the cause of another kind behind it ------
  function index() {
    const E = S.events, n = E.length, stamp = `${n}|${n ? E[0].id : 0}|${n ? E[n - 1].id : 0}|${S.rumours.length}|${(S.outbreaks || []).length}|${S.villages.length}`;
    if (IX && IX.stamp === stamp) return IX;
    memo.clear(); kept.clear();
    const at = (id) => { let lo = 0, hi = n - 1; while (lo <= hi) { const m = (lo + hi) >> 1, x = E[m].id; if (x === id) return m; if (x < id) lo = m + 1; else hi = m - 1; } return -1; };
    const rumourOn = new Map(), rumourSaid = new Map(); for (const r of S.rumours) { rumourOn.set(r.ev, r); rumourSaid.set(r.say, r); }
    const obs = new Map(); for (const ob of S.outbreaks || []) obs.set(ob.id, ob);
    const folk = new Map(); for (const p of S.people) folk.set(p.id, p);
    const subj = new Array(n), kind = new Array(n), flag = new Uint8Array(n), oc = new Int32Array(n).fill(-1), oh = new Uint16Array(n), dth = new Uint16Array(n);
    const leads = new Map(), heads = new Map(), builtOf = new Map(), obDead = new Map();   // (obDead: the death lines that hang on an outbreak's lines)
    const tripV = new Map(); for (const u of S.villages) if (u.came) tripV.set(u.came, u.id);      // (build 43: the trip out to new ground each village came of)
    for (const R of S.rim || []) if (R.trip && R.lit) tripV.set(R.trip, `r${R.id}`);      // (build 65.1: and each settlement past the rim)
    for (let i = 0; i < n; i++) {
      const e = E[i], b0 = e.because.length ? at(e.because[0]) : -1, c0 = b0 >= 0 ? E[b0] : null, join = () => { k = kind[b0]; s = subj[b0]; };
      let k = e.type, s = '', f = 0;                                         // f: 1 a line that begins or counts as one of its story, 2 gathered over the span
      switch (e.type) {
        case 'famine': k = 'hunger'; s = `hunger:${e.v}`; f = 3; break;
        case 'relief': case 'seedcorn': case 'slaughter': if (e.v != null) { k = 'hunger'; s = `hunger:${e.v}`; f = 2; } break;
        case 'gift': if (c0 && c0.type === 'famine') { k = 'hunger'; s = `hunger:${c0.v}`; f = 2; } break;
        case 'theft': if (rumourOn.has(e.id)) { k = 'blame'; s = `blame:${e.v}`; f = 2; } else if (c0 && c0.type === 'famine' && c0.v === e.v) { k = 'hunger'; s = `hunger:${e.v}`; f = 2; } break;
        case 'rumour': k = 'blame'; s = `blame:${e.v}`; f = 3; break;
        case 'truth': k = 'blame'; s = `blame:${e.v}`; f = 2; break;
        case 'sick': case 'ill': case 'outbreak': if (e.d && obs.has(e.d.ob)) { k = 'outbreak'; s = `outbreak:${e.d.ob}`; f = e.type === 'outbreak' ? 0 : 1; } break;
        case 'healing': if (c0 && kind[b0] === 'outbreak') join(); break;
        // (a war, build 33: its line, every raid and every blow between their people while it lasted, and the line that
        // ended it, by the war's own mark on them, d.war: one story however long it ran)
        case 'war': case 'warend': case 'peace': if (e.d && e.d.war) { k = 'war'; s = `war:${e.d.war}`; f = e.type === 'war' ? 1 : 0; } break;
        case 'brawl': if (e.d && e.d.war) { k = 'war'; s = `war:${e.d.war}`; break; } if (e.who.length > 1) { k = 'quarrel'; s = `quarrel:${Math.min(e.who[0], e.who[1])}-${Math.max(e.who[0], e.who[1])}`; f = 3; } break;
        case 'raid': if (e.d && e.d.war) { k = 'war'; s = `war:${e.d.war}`; break; } { const from = c0 && c0.type === 'famine' && c0.v !== e.v ? c0.v : 0; k = 'raids'; s = `raids:${Math.min(from, e.v)}-${Math.max(from, e.v)}`; f = 3; break; }
        case 'plan': k = 'building'; s = `building:${e.id}`; f = 1; break;
        case 'built': k = 'building'; if (c0 && c0.type === 'plan') { s = subj[b0]; builtOf.set(c0.id, i); } else { s = `building:${e.id}`; f = 1; } break;
        case 'tale': case 'dispute': if (e.d && e.d.tale) { k = 'tale'; s = `tale:${e.d.tale}`; f = e.type === 'tale' ? 3 : 2; } break;
        // (a courtship, build 34: its line, the line that ended it and the wedding that came of it, by the courtship's own
        // mark on them, d.court: one story)
        case 'court': case 'courtend': if (e.d && e.d.court) { k = 'courtship'; s = `court:${e.d.court}`; f = e.type === 'court' ? 1 : 0; } break;
        case 'death': case 'birth': case 'wedding': case 'wolfkill': if (e.type === 'wedding' && e.d && e.d.court) { k = 'courtship'; s = `court:${e.d.court}`; break; } s = `${e.type}:${e.id}`; f = 1;
          // (the accident somebody died of is part of their death: 'A falling tree caught Hebel.' is not told beside it)
          if (e.type === 'death') for (const b of e.because) { const j = at(b); if (j >= 0 && E[j].type === 'accident' && E[j].who[0] === e.who[0] && subj[j].startsWith('same:')) { subj[j] = s; kind[j] = 'death'; flag[j] = 0; } }
          if (e.type === 'death' && b0 >= 0 && kind[b0] === 'outbreak') { let a = obDead.get(subj[b0]); if (!a) obDead.set(subj[b0], a = []); a.push(i); }
          break;
        case 'burial': if (c0 && c0.type === 'death') join(); break;
        case 'founding': s = `founding:${e.v}`; f = 1; break;
        case 'rimfound': if (e.d && e.d.rim) { k = 'founding'; s = `founding:r${e.d.rim}`; f = 1; } break;      // (build 65.1: a first fire past the rim)
        case 'rimnews': s = `rimnews:${e.id}`; f = 1; break;
        case 'specgift': s = `specgift:${e.id}`; f = 1; break;
        case 'mend': s = `mend:${e.id}`; f = 1; break;                       // (build 51: peace made, a sorry said, bad blood eased: each its own story)
        // (build 58: a task hastened, each its own story; a blessing and the line of its passing, one)
        case 'hastened': s = `hastened:${e.id}`; f = 1; break;
        case 'blessed': s = `blessing:${e.id}`; f = 1; break;
        case 'blessend': if (c0 && c0.type === 'blessed') join(); break;
        // (build 58: a building site given up, and its falling in step by step: one story)
        case 'giveup': s = `giveup:${e.id}`; f = 1; break;
        // (build 65: a work put at the fire, the shares and kin gifts that went into it and the standing it gave: one story)
        case 'debate': k = 'raising'; s = `raising:${e.id}`; f = 1; break;
        case 'share': case 'kingift': case 'standing': case 'heave': if (c0 && c0.type === 'debate') join(); else if (e.type === 'standing') { k = 'raising'; s = `raising:${e.id}`; f = 1; } break;
        case 'decay': if (c0 && c0.type === 'giveup') join(); break;
        // (build 71: a moot, each its own story; a standing lost and what came of it, one; a market day)
        case 'moot': s = `moot:${e.id}`; f = 1; break;
        case 'fallen': k = 'fallen'; s = `fallen:${e.id}`; f = 1; break;
        case 'rebuild': case 'restored': if (c0 && kind[b0] === 'fallen') join(); else { s = `${e.type}:${e.id}`; f = 1; } break;
        case 'pledge': if (c0 && c0.type === 'giveup') join(); break;
        case 'market': case 'prowl': case 'roofbolt': case 'ruin': case 'ruinfound': s = `${e.type}:${e.id}`; f = 1; break;      // (build 72: lightning on a great roof)
        // (build 43: a trip out to new ground, its telling at the fire and the party's leaving are the founding's story, where
        // a village was founded on that ground; else one story of their own)
        case 'scout': case 'scouted': case 'stayed': if (e.d && e.d.trip) { const u = tripV.get(e.d.trip); if (u != null) { k = 'founding'; s = `founding:${u}`; } else { k = 'scouting'; s = `scout:${e.d.trip}`; f = e.type === 'scout' ? 1 : 0; } } break;
        // (build 60: a trip out past the rim, the waiting for it and its telling: one story)
        case 'farscout': case 'fartold': case 'farwait': if (e.d && e.d.trip) { k = 'scouting'; s = `far:${e.d.trip}`; f = e.type === 'farscout' ? 1 : 0; } break;
        case 'exodus': if (e.d && e.d.trip && tripV.has(e.d.trip)) { k = 'founding'; s = `founding:${tripV.get(e.d.trip)}`; break; } { const v = S.villages.find((u) => u.parent === e.v && u.founded >= e.t - 1 && u.founded - e.t < 3 * DAY); if (v) { k = 'founding'; s = `founding:${v.id}`; } break; }
        case 'omen': if (!e.because.length && e.x != null) { k = 'power'; s = `power:${e.id}`; f = 1; } else if (c0 && (kind[b0] === 'power' || kind[b0] === 'death' || kind[b0] === 'starfall')) join(); break;
        case 'belief': case 'fire': case 'stranger': case 'refused': case 'plenty': if (c0 && kind[b0] === 'power') join(); break;
        case 'starfall': case 'skyiron': if (c0 && (kind[b0] === 'starfall' || kind[b0] === 'power')) join(); else { s = `starfall:${e.id}`; f = 1; } break;
        case 'drought': s = 'drought'; f = 3; break;
        case 'rain': if (c0 && c0.type === 'drought') { k = 'drought'; s = 'drought'; f = 2; } break;
        case 'wolves': if (e.v != null) { s = `wolves:${e.v}`; f = 3; } break;
        case 'attack': if (e.v != null) { k = 'wolves'; s = `wolves:${e.v}`; f = 2; } break;
        // (a festival is kept by every village that has it on the same night, and a storm is the valley's weather: one story
        // each, not one for each village)
        case 'festival': if (e.v != null) { s = `festival:${festivalOf(e) || 'a festival'}`; f = 3; } break;
        case 'storm': if (e.v != null) { s = 'storm'; f = 3; } break;
        case 'trader': case 'blight': case 'scarcity': if (e.v != null) { s = `${e.type}:${e.v}`; f = 3; } break;
        case 'frost': case 'bounty': s = e.type; f = 3; break;
        case 'place': if (c0 && !(flag[b0] & 2)) join(); break;                  // a place named for one happening is part of it
        default:
      }
      if (!s) { k = e.type; s = `same:${e.type}:${told(e)}`; f = 3; }          // (the same sentence again is told once, with a count)
      subj[i] = s; kind[i] = k; flag[i] = f;
      // how often this has happened before: the lines that begin or count as one, under the story's subject (a village's
      // hungers, a pair's fights) or, where each happening is its own story, under its kind and village
      if (f & 1) { const rk = GATHERED.has(k) ? s : `${k}:${e.v ?? ''}`; let a = leads.get(rk); if (!a) leads.set(rk, a = []); a.push(i); }
      // the nearest cause of another kind: the first cause on the line (the sim lists the most direct first) that is
      // neither part of this story nor the same kind of line (a fight's why is never another fight), or, through a cause
      // that is part of this story, that line's own
      // (oh: how many lines of its own story lie between a line and that cause; 0: the line itself names it)
      let far = -1;
      for (const b of e.because) { const j = at(b); if (j < 0) continue; if (e.type === 'death' && subj[j] !== s) dth[j]++; if (far >= 0) continue; const c = subj[j] === s ? oc[j] : E[j].type !== e.type ? j : -1; if (c >= 0 && subj[c] !== s) { far = c; oh[i] = subj[j] === s ? Math.min(60000, oh[j] + 1) : 0; } }
      oc[i] = far;
      if ((e.type === 'founding' || e.type === 'head') && e.v != null && e.who.length) { let a = heads.get(e.v); if (!a) heads.set(e.v, a = []); a.push([e.t, e.who[0], e.id]); }
    }
    const plans = new Map(); for (const b of S.buildings) { if (b.ev) plans.set(b.ev, b); if (b.re && b.re.ev) plans.set(b.re.ev, b); }      // (build 57: a roof being done again, by its own plan line)
    const tales = new Map(); for (const t of S.tales) tales.set(t.id, t);
    const wars = new Map(); for (const w of S.wars || []) wars.set(w.id, w);
    const courts = new Map(); for (const c of S.courts || []) courts.set(c.id, c);
    return (IX = { stamp, E, n, at, subj, kind, flag, oc, oh, dth, leads, heads, builtOf, obDead, rumourOn, rumourSaid, obs, folk, plans, tales, wars, courts });
  }
  const person = (id) => index().folk.get(id) || S.dead[id] || null;
  const P = (id) => person(id)?.name ?? null;                               // (null: nobody of that id is on record; a sentence then says 'they')

  // ---- spans --------------------------------------------------------------------------------------------------------------
  function spanOf(x, now = S.t) {
    const c = calendarOf(now), y0 = (c.year - 1) * YEAR;
    if (x === 'day') return { key: `day${c.day}`, from: c.day * DAY, to: Infinity, words: 'today' };
    if (x === 'season') return { key: `season${c.year}.${c.season}`, from: y0 + Math.floor(c.season * YEARDAYS / 4) * DAY, to: Infinity, words: 'this season' };
    if (x === 'year') return { key: `year${c.year}`, from: y0, to: Infinity, words: 'this year' };
    if (x === 'all' || x == null) return { key: `all${c.year}`, from: -Infinity, to: Infinity, years: true, words: (y) => (y === c.year ? 'this year' : 'that year') };
    if (typeof x === 'object' && x.year) return { key: `y${x.year}`, from: (x.year - 1) * YEAR, to: x.year * YEAR, words: x.words || (x.year === c.year ? 'this year' : 'that year') };
    if (typeof x === 'object' && x.since != null) return { key: `since${x.since}|${x.words || ''}`, since: x.since, from: -Infinity, to: Infinity, words: x.words || 'since then' };
    if (typeof x === 'object') { const from = x.from ?? -Infinity, to = x.to ?? Infinity; return { key: `t${from}_${to}|${x.words || ''}`, from, to, years: to - from > YEAR + DAY, words: x.words || 'in that time' }; }
    throw new Error(`story: no such span '${x}'`);
  }

  // ---- telling one story ---------------------------------------------------------------------------------------------------
  // The numbers a sentence states, each kept with the lines it stands for.
  function teller() {
    const counts = [], marks = [];
    const reg = (L, what, as, all) => { const c = { n: L.length, as, what, ids: L.map((e) => e.id) }; if (all) c.all = true; counts.push(c); return as; };
    return {
      counts, marks,
      times: (L, what) => reg(L, what, L.length === 1 ? 'once' : L.length === 2 ? 'twice' : `${L.length} times`),
      num: (L, what, one = 'one') => reg(L, what, L.length === 1 ? one : String(L.length)),
      ord: (L, what, all) => reg(L, what, ordinal(L.length), all),
      // (a count of pairs or of tales, not of lines: one line stands for each, and per says of what)
      per: (L, what, per) => { reg(L, what, String(L.length)); counts[counts.length - 1].per = per; return String(L.length); },
      days: (a, b) => { const n = Math.round((b.t - a.t) / DAY); marks.push({ n, what: 'days', from: a.id, to: b.id }); return n; },
    };
  }
  const own = (e) => ({ text: told(e), quoted: true, lead: e.id });
  // a line written several times over is told once, with the count after it: "Mika killed another wolf, 3 times that
  // year" (a line of more than one sentence keeps its own full stops: "... That happened twice that year")
  const ONE = /^[^.!?]+\.$/;
  const again = (text, times, W) => (ONE.test(text) ? `${text.slice(0, -1)}, ${times} ${W}` : `${text} That happened ${times} ${W}`);
  const of = (L, ...types) => L.filter((e) => types.includes(e.type));
  // tell(kind, key, L, W, cur): the sentence for the lines L (oldest first) of one story; W the span in words; cur
  // whether the span reaches now (only then is anything said in the present tense). -> { text, lead, quoted, counts, marks, open }
  function tell(kind, key, L, W, cur) {
    const ix = IX, m = /^[a-z]+:(\d+)(?:-(\d+))?/.exec(key), a = m ? +m[1] : 0, b = m && m[2] ? +m[2] : 0, t = teller();
    const names = [], named = (x) => { if (x) names.push(x); return x; };          // (names the record gives that the sentence uses: a tale's title, a sickness's name)
    const done = (text, open = false, lead = 0, more = null) => ({ text: `${text}.`, quoted: false, lead: lead || L[L.length - 1].id, counts: t.counts, marks: t.marks, names, open, ...more });
    switch (kind) {
      case 'hunger': {
        const v = vil(a), F = of(L, 'famine'), R = of(L, 'relief'), G = of(L, 'gift'), T = of(L, 'theft'), K = of(L, 'slaughter'), seed = of(L, 'seedcorn');
        const openNow = !!v && !!v.cond && F.some((f) => f.id === v.cond.famine);
        if (L.length === 1) return { ...own(L[0]), open: openNow };
        const reliefOf = new Map(); for (const r of R) reliefOf.set(r.because[0], r);
        let short = F.length > 0, longest = null;
        for (const f of F) { const r = reliefOf.get(f.id); if (!r) { short = false; continue; } const d = (r.t - f.t) / DAY; if (d > 1.5) { short = false; if (!longest || d > longest[2]) longest = [f, r, d]; } }
        let s;
        if (F.length && openNow && cur) s = `${V(a)} is going hungry${F.length > 1 ? `, for the ${t.ord(F, 'famine')} time ${W}` : ''}`;
        else if (F.length) { s = `${V(a)} went hungry ${t.times(F, 'famine')} ${W}`; if (short) s += F.length > 1 ? ', a day at a time' : ', for a day'; else if (longest) s += `${F.length > 1 ? ', the longest time' : ','} for ${t.days(longest[0], longest[1])} days`; }
        else if (G.length) s = `Neighbours carried food to hungry ${V(a)} ${t.times(G, 'gift')} ${W}`;
        else if (R.length) s = `The hunger in ${V(a)} passed ${W}`;
        else s = `${V(a)} was short of food ${W}`;
        if (F.length && G.length) s += `; neighbours ${openNow && cur ? 'have carried' : 'carried'} food ${t.times(G, 'gift')}`;
        if (T.length) s += `; food was taken from the store ${t.times(T, 'theft')}`;
        if (seed.length) s += `; ${V(a)} ate its seed corn`;
        if (K.length) s += `; stock was killed for the pot ${t.times(K, 'slaughter')}`;
        return done(s, openNow, (F[F.length - 1] || L[L.length - 1]).id);
      }
      case 'quarrel': {
        const all = ix.leads.get(key) || [], last = L[L.length - 1], upto = []; for (const i of all) { upto.push(ix.E[i]); if (ix.E[i].id === last.id) break; }
        // (with the fights of years since sealed, as many as were kept for the two: S.past.fought, build 48; the count
        // then says how many it adds to the lines it stands for, in sealed)
        const pk = /^quarrel:(\d+-\d+)/.exec(key), sealed = (pk && S.past && S.past.fought[pk[1]]) || 0;
        if (L.length === 1 && upto.length <= 1 && !sealed) return own(last);
        const x = P(last.who[0]), y = P(last.who[1]);
        let s = `${x && y ? `${x} and ${y}` : 'They'} came to blows ${t.times(L, 'brawl')} ${W}`;
        if (L.length > 2 && sameDay(L)) s += ', all on one day';
        if (upto.length > L.length || sealed) { s += `${L.length === 1 ? ':' : '; the last was'} their ${t.ord(upto, 'brawl', true)} fight`; if (sealed) { const c = t.counts[t.counts.length - 1], as = ordinal(upto.length + sealed); s = s.slice(0, -` fight`.length - c.as.length) + `${as} fight`; c.as = as; c.n += sealed; c.sealed = sealed; } }
        return done(s);
      }
      case 'raids': {
        if (L.length === 1) return own(L[0]);
        const by = new Map(); for (const e of L) { const c = e.because.length ? ix.at(e.because[0]) : -1, from = c >= 0 && ix.E[c].type === 'famine' && ix.E[c].v !== e.v ? ix.E[c].v : 0, k = `${from}>${e.v}`; if (!by.has(k)) by.set(k, []); by.get(k).push(e); }
        const dirs = [...by].sort((x, y) => y[1].length - x[1].length).map(([k, lines]) => { const [from, to] = k.split('>').map(Number); return { from, to, lines }; });
        const one = (d) => (d.from ? `${V(d.from)}'s people took food from ${V(d.to)}'s store by night ${t.times(d.lines, 'raid')}` : `Food was taken from ${V(d.to)}'s store by night ${t.times(d.lines, 'raid')}`);
        let s = `${one(dirs[0])} ${W}`;
        for (const d of dirs.slice(1)) s += `, and ${d.from ? `${V(d.from)}'s people from ${V(d.to)}'s` : `food was taken from ${V(d.to)}'s store`} ${t.times(d.lines, 'raid')}`;
        if (L.length > 2 && L[L.length - 1].t - L[0].t < 12) s += ', all in one night';
        return done(s);
      }
      case 'war': {
        // A war (build 33), told from its own lines and the record of it (S.wars): how it began, its raids each way and the
        // blows between their people, who died of wounds taken in it, and how it ended. A listing that cuts a war (this
        // season) tells the part of it that lies in the span.
        const w = ix.wars.get(a), Wl = of(L, 'war')[0] || null, end = of(L, 'peace', 'warend').pop() || null;
        if (!w || L.length === 1) return { ...own(L[0]), open: !!w && !w.t1 };
        const A = V(w.a), B = V(w.b), open = !w.t1, now = open && cur, R = of(L, 'raid'), F = of(L, 'brawl');
        const raidOf = (e) => (e.d && e.d.from != null ? e.d.from : (ix.E[ix.at(e.because[0])] || {}).v), Ra = R.filter((e) => raidOf(e) === w.a), Rb = R.filter((e) => raidOf(e) === w.b);
        const first = ix.E[ix.at(w.cause)] || null, hungry = !!first && first.because.length > 0 && (ix.E[ix.at(first.because[0])] || {}).type === 'famine';
        let s;
        if (Wl) {
          s = `${A} and ${B} ${now ? 'are' : 'were'} at war`;
          if (end) s += ` for ${t.days(Wl, end)} days`;
          s += `: it began when ${A}'s people${hungry ? ', going hungry,' : ''} took food from ${B}'s store by night`;
        } else s = `The war between ${A} and ${B} ${now ? 'goes' : 'went'} on ${W}`;
        const parts = [];
        if (Ra.length) parts.push(`${A}'s people raided ${B}'s store ${t.times(Ra, 'raid')}`);
        if (Rb.length) parts.push(`${B}'s people raided ${A}'s ${t.times(Rb, 'raid')}`);
        if (F.length) parts.push(`their people came to blows ${t.times(F, 'brawl')}`);
        if (parts.length) s += `; ${list(parts)}`;
        // (the dead: those whose death line hangs on one of its lines, by name)
        const mine = new Set(L.map((e) => e.id)), D = [], j0 = ix.at(L[0].id);
        for (let j = j0; j < ix.n; j++) { const e = ix.E[j]; if (e.type === 'death' && e.because.some((b) => mine.has(b))) D.push(e); }
        if (D.length && D.every((e) => P(e.who[0]))) s += `; ${list(D.map((e) => P(e.who[0])))} died of wounds taken in it`;
        if (end) {
          const k = end.d && end.d.end, by = end.who.length ? end.who[0] : 0, from = end.v === w.a ? B : A;
          if (k === 'peace' && by) s += `. It ended when ${P(by) || 'one of them'} carried food from ${from} to ${V(end.v)}'s store as an offer of peace, and it was taken`;
          else if (k === 'peace') s += '. It ended when they made their peace';
          else if (k === 'gone') s += `. It ended when nobody was left in ${V(end.v)}`;
          else if (k === 'weak') s += `. It ended when ${V(end.v)} had too few grown people left to raid or to keep watch`;
          else if (k === 'quiet') {
            const harm = [...R, ...F].pop(); if (harm) t.marks.push({ n: end.d.days, what: 'days', from: harm.id, to: end.id, whole: true });
            s += `. It ended when the grudge was let go, ${end.d.days} days after the last raid or blow between them`;
          }
        }
        return done(s, open, (Wl || end || L[L.length - 1]).id, D.length ? { dead: D.map((e) => e.who[0]) } : null);
      }
      case 'courtship': {
        // A courtship (build 34), told from its own lines and the record of it (S.courts): what the two came to like each
        // other over (the words of its line), how many days they walked out, and how it ended: the wedding, or the reason
        // its line gives. A listing that cuts it tells the part that lies in the span.
        const c = ix.courts.get(a), B0 = of(L, 'court')[0] || null, Wd = of(L, 'wedding')[0] || null, End = of(L, 'courtend')[0] || null;
        if (!c || L.length === 1) return { ...own(L[0]), open: !!c && !c.t1 };
        const A = P(c.a) || 'one of them', B = P(c.b) || 'another', open = !c.t1, close = Wd || End;
        const after = (e) => e.text.slice(e.text.indexOf(': ') + 2, -1);           // (the reason a line gives, after its colon)
        // (the reason in the past; forty days without a walk is told as their stopping, its days left to the line itself)
        const PAST = [[/ has cooled toward /, ' cooled toward '], [/ has died$/, ' died'], [/ has left the valley$/, ' left the valley'], [/ has gone to live in /, ' went to live in '], [/^\d+ days have gone by without their walking out$/, 'they stopped walking out']];
        const past = (x) => PAST.reduce((y, [re, to]) => y.replace(re, to), x);
        let s;
        if (B0 && close) s = `${A} and ${B} walked out together for ${t.days(B0, close)} days`;
        else if (B0) s = `${A} and ${B} began walking out together`;
        else s = `${A} and ${B}, who had been walking out together,`;
        if (Wd) s += B0 ? ' and were wed' : ' were wed';
        else if (End) {
          const why = past(after(End));
          s += B0 ? `, until ${why}` : ` stopped walking out: ${why}`;
        }
        if (B0) s += `: ${after(B0).replace(/^they came to /, 'they had come to ')}`;
        return done(s, open, (Wd || B0 || End).id);
      }
      case 'blame': {
        if (L.length === 1) return own(L[0]);
        const M = of(L, 'rumour'), K = of(L, 'truth'), T = of(L, 'theft'), wrong = M.filter((e) => e.d && e.d.false);
        const still = M.filter((e) => { const r = ix.rumourSaid.get(e.id); return r && r.open && r.about !== r.truth; });
        let s;
        if (M.length) {
          const by = new Map(); for (const e of M) { if (!by.has(e.who[0])) by.set(e.who[0], []); by.get(e.who[0]).push(e); }
          const named = [...by].sort((x, y) => y[1].length - x[1].length).map(([id, lines], i) => `${P(id) || 'they'} ${i ? '' : P(id) ? 'was named ' : 'were named '}${t.times(lines, 'rumour')}`);
          s = `In ${V(a)}, word went round ${t.times(M, 'rumour')} ${W} about who took food from the store: ${list(named)}`;
          if (wrong.length === M.length) s += M.length > 1 ? ', every time wrongly' : ', wrongly'; else if (wrong.length) s += `, wrongly ${t.times(wrong, 'rumour')}`; else s += M.length > 1 ? ', every time rightly' : ', rightly';
          if (K.length) s += `. The truth came out ${t.times(K, 'truth')}`;
          // (more truths than namings: some settle a naming made before this span began)
          const mine = new Set(M.map((e) => e.id)), early = K.filter((e) => !e.because.some((b) => mine.has(b)));
          if (early.length && early.length < K.length) s += `, ${t.times(early, 'truth')} about an earlier naming`;
        } else if (K.length) s = `The truth came out in ${V(a)} ${t.times(K, 'truth')} ${W} about who took food from the store`;
        else s = `Food went missing from the store in ${V(a)} ${t.times(T, 'theft')} ${W}`;
        return done(s, still.length > 0, (M[M.length - 1] || K[K.length - 1] || L[L.length - 1]).id);
      }
      case 'outbreak': {
        const ob = ix.obs.get(a), open = !!ob && !ob.t1, cases = of(L, 'sick', 'ill'), end = of(L, 'outbreak')[0], first = cases[0] || L[0];
        if (!ob || L.length === 1) return { ...own(L[0]), open };
        // (its dead, by name: from the outbreak's own cases, or from the death lines on record that hang on its lines; named
        // only where they are as many as the outbreak counts)
        const recs = (ob.cases || []).filter((r) => r[5] === 2).map((r) => r[0]), hung = (ix.obDead.get(`outbreak:${a}`) || []).map((i) => ix.E[i].who[0]), full = (ids) => ids.length === ob.dead && ids.every(P);
        const ill = ILL[ob.k]?.name ?? 'a sickness', deadIds = full(recs) ? recs : full(hung) ? hung : [], dead = deadIds.map(P), all = !!ob.dead && deadIds.length > 0;
        if (cases.length !== ob.n) {                                          // (some of its lines lie outside the span, or the record let them go)
          if (end) return { ...own(end), open };
          return done(`${cap(ill)} ${open && cur ? 'is going' : 'went'} round ${V(ob.v)}: ${t.num(cases, 'case')} more fell ill ${W}`, open, first.id);
        }
        let s = `${cap(ill)} ${open && cur ? 'is going' : 'went'} round ${V(ob.v)}: ${t.num(cases, 'case')} ${open && cur ? (cases.length === 1 ? 'has fallen ill so far' : 'have fallen ill so far') : 'fell ill'}`;
        if (ob.dead) s += all ? `, and ${list(dead)} died of it` : ', and some died of it'; else if (!open) s += ob.other ? ', and none died of it' : ', and all lived';
        if (ob.name) s += `. They call it ${named(ob.name)}`;
        return done(s, open, (end || first).id, all ? { dead: deadIds } : null);                 // (dead: whom the sentence names as dead of it)
      }
      case 'building': {
        const plan = of(L, 'plan')[0], built = of(L, 'built')[0], rec = plan && ix.plans.get(plan.id), open = !!plan && !built && !ix.builtOf.has(plan.id) && !!rec && rec.prog < 1;
        // (build 57) a hut's roof done again: thatch laid anew, or shingles; open while the work on it goes on
        if (plan && plan.d && plan.d.roof) {
          const how = plan.d.roof === 'shingle' ? 'shingle' : 're-thatch';
          if (!built) return { ...own(L[0]), open: !!rec && !!rec.re && rec.re.ev === plan.id };
          const d = Math.round((built.t - plan.t) / DAY);
          return done(`${P(plan.who[0]) || 'They'} set out to ${how} a hut in ${V(plan.v)}, and it was done ${d < 1 ? 'the same day' : d === 1 ? 'the next day' : `${t.days(plan, built)} days later`}`, false, built.id);
        }
        if (!plan || !built) return { ...own(L[0]), open };
        const what = rec ? NAME[rec.kind] : (/marked out ground for ([^:.]+)[:.]/.exec(plan.text) || [])[1] || 'a building', d = Math.round((built.t - plan.t) / DAY);
        return done(`${P(plan.who[0]) || 'They'} marked out ground for ${what} in ${V(plan.v)}, and it was finished ${d < 1 ? 'the same day' : d === 1 ? 'the next day' : `${t.days(plan, built)} days later`}`, false, built.id);
      }
      case 'tale': {
        // (clause: the same said of 'the tale of it', for a listing that tells it under the story of what the tale tells)
        const R = of(L, 'tale'), D = of(L, 'dispute');
        if (L.length === 1) return { ...own(L[0]), clause: R.length && L[0].v != null ? `The tale of it ${cur ? 'has reached' : 'reached'} ${V(L[0].v)}.` : D.length ? 'A telling of the tale was challenged at the fire.' : '' };
        const tale = ix.tales.get(a), name = tale ? named(title(tale)) : 'A tale';
        // (a 'tale' line is written when a tale comes to a village where nobody carries it: nearly always a village's first hearing)
        const fresh = new Set(R.map((e) => e.v)).size === R.length;
        let s = !R.length ? ` was told ${W}` : fresh ? ` came new to ${t.num(R, 'tale', 'a')} ${R.length === 1 ? 'settlement' : 'settlements'} ${W}` : ` came to a settlement where nobody was telling it ${t.times(R, 'tale')} ${W}`;
        if (D.length) s += `${R.length ? ', and' : ' and'} a telling of it was challenged at the fire ${t.times(D, 'dispute')}`;
        return done(name + s, false, (R[R.length - 1] || D[D.length - 1]).id, { clause: `The tale of it${s}.` });
      }
      case 'wolves': {
        if (L.length === 1) return own(L[0]);
        const C = of(L, 'wolves'), A = of(L, 'attack');
        let s = C.length ? `Hunger drove the wolf pack down toward ${V(a)} ${t.times(C, 'wolves')} ${W}` : `Wolves attacked at ${V(a)} ${t.times(A, 'attack')} ${W}`;
        if (C.length && A.length) s += `, and the wolves attacked ${t.times(A, 'attack')}`;
        return done(s, false, (A[A.length - 1] || C[C.length - 1]).id);
      }
      case 'drought': {
        const D = of(L, 'drought'), R = of(L, 'rain'), open = !!(S.cond && S.cond.drought) && D.some((e) => e.id === S.cond.drought);
        if (L.length === 1) return { ...own(L[0]), open };
        if (!D.length) return done(`Rain broke a drought ${t.times(R, 'rain')} ${W}`);
        let s = `The valley had ${t.num(D, 'drought', 'a')} ${D.length === 1 ? 'drought' : 'droughts'} ${W}`;
        if (R.length) s += R.length === D.length ? `, and rain broke ${D.length === 1 ? 'it' : 'each of them'}` : `, and rain broke ${t.num(R, 'rain')} of them`;
        return done(s, open, D[D.length - 1].id);
      }
      case 'storm': {
        if (L.length === 1) return own(L[0]);
        const by = new Map(); for (const e of L) { if (!by.has(e.v)) by.set(e.v, []); by.get(e.v).push(e); }
        if (by.size === 1) return done(`Lightning struck the trees near ${V(L[0].v)} ${t.times(L, 'storm')} ${W}`);
        return done(`Lightning struck the trees ${t.times(L, 'storm')} ${W}: ${list([...by].sort((x, y) => y[1].length - x[1].length).map(([v, lines]) => `${t.times(lines, 'storm')} near ${V(v)}`))}`);
      }
      case 'trader': return L.length === 1 ? own(L[0]) : done(`A trader stopped at ${V(a)} ${t.times(L, 'trader')} ${W}`);
      case 'blight': return L.length === 1 ? own(L[0]) : done(`Blight got into the fields at ${V(a)} ${t.times(L, 'blight')} ${W}`);
      case 'scarcity': return L.length === 1 ? own(L[0]) : done(`${V(a)} found every tree within easy reach cut down ${t.times(L, 'scarcity')} ${W}`);
      case 'frost': return L.length === 1 ? own(L[0]) : done(`A killing frost came down out of the north ${t.times(L, 'frost')} ${W}`);
      case 'bounty': return L.length === 1 ? own(L[0]) : done(`There was a mild spell ${t.times(L, 'bounty')} ${W}, when the bushes were heavy and the deer came back`);
      case 'festival': {
        // (the villages that kept it, in the record's order; its name as the 'keeps ... tonight' lines give it. Only a
        // festival kept today is told as tonight's)
        const name = festivalOf(L[0]), what = name ? named(name) : 'a festival', vs = []; for (const e of L) if (!vs.includes(e.v)) vs.push(e.v);
        const tonight = cur && L.every((e) => calendarOf(e.t).day === calendarOf(S.t).day);
        if (L.length === 1 && tonight) return own(L[0]);
        if (vs.length === L.length) return done(`${list(vs.map(V))} ${tonight ? (vs.length > 1 ? 'keep' : 'keeps') : 'kept'} ${what} ${tonight ? 'tonight' : W}`);
        return done(`${cap(what)} was kept ${t.times(L, 'festival')} ${W}, at ${list(vs.map(V))}`);
      }
      case 'founding': {
        // (build 43: a founding on ground somebody walked out to see and told of at the fire: the founding line, then that)
        const fl = of(L, 'founding')[0], sc = of(L, 'scout')[0], tl = of(L, 'scouted')[0], ft = fl ? told(fl) : '';
        if (!fl || !sc || !ONE.test(ft)) return own(L.find((e) => IX.flag[IX.at(e.id)] & 1) || L[0]);
        const who = P(sc.who[0]) || 'one of them', d = t.days(sc, fl), when = d < 1 ? 'the same day' : d === 1 ? 'the day after' : `${d} days after`;
        return done(`${ft.slice(0, -1)}, ${when} ${who} walked out to look at that ground${sc.d && sc.d.brief ? ` because ${sc.d.brief}` : ''}${tl ? ' and came back to tell of it at the fire' : ''}`, false, fl.id);
      }
      default: {
        // one happening and what hangs on it (a death and its burial, a founding and the leaving before it, a power and
        // what it set off): its own line says it. Or the same sentence several times over: told once, with the count.
        if (key.startsWith('same:') && L.length > 1) return done(again(L[0].text, t.times(L, L[0].type), W));
        const first = L.find((e) => IX.flag[IX.at(e.id)] & 1) || L[0];
        return own(first);
      }
    }
  }

  // ---- folding a span into stories ------------------------------------------------------------------------------------------
  // The cause of another kind behind a story: the one most of its lines hang on (the nearest, where they are level).
  function whyOf(kind, key, idx, t0) {
    const ix = IX, E = ix.E;
    const said = (ob) => (ob && ob.say ? { said: ob.say.text, right: !!ob.say.right, says: ob.say.k } : {});
    // (a sickness: the outbreak's own recorded cause. id is a line that says those very words, the outbreak's first case as
    // a rule, or null where no line on record does: a link must open what it quotes)
    if (kind === 'outbreak') {
      const ob = ix.obs.get(+key.split(':')[1]);
      if (ob && ob.why) { const says = (e) => !!e && !!e.d && e.d.why === ob.why, j = ob.ev ? ix.at(ob.ev) : -1, e = j >= 0 && says(E[j]) ? E[j] : idx.map((i) => E[i]).find(says) || null; return { id: e ? e.id : null, text: ob.why, t: ob.t0, date: label(ob.t0), old: false, n: idx.length, back: 0, ...said(ob) }; }
    }
    // (causes are counted by the story they belong to, so forty fights each set off by a different raid point at the
    // raids; the line given is the earliest of them: where it began)
    // back: how far back it lies: 0 where one of the story's own lines names that very line as its cause, else how many
    // lines of the story lie between (a fight set off by a fight set off by a raid: 1)
    const votes = new Map(); for (const i of idx) { const j = ix.oc[i]; if (j < 0) continue; const v = votes.get(ix.subj[j]); if (!v) votes.set(ix.subj[j], [1, j, ix.oh[i]]); else { v[0]++; if (j < v[1]) { v[1] = j; v[2] = ix.oh[i]; } else if (j === v[1] && ix.oh[i] < v[2]) v[2] = ix.oh[i]; } }
    let top = -1, n = 0, back = 0; for (const [, [c, j, h]] of votes) if (c > n || (c === n && j > top)) { top = j; n = c; back = h; }
    if (top < 0) return null;
    // (a festival kept by several villages has a why only where most of them keep it for the same reason)
    if (kind === 'festival' && n * 2 <= idx.length) return null;
    const c = E[top], sick = SICK.has(c.type) && c.d && c.d.why;
    return { id: c.id, kind: c.type, text: sick ? c.d.why : c.text, t: c.t, date: label(c.t), old: t0 - c.t > YEAR, n, back, ...(sick ? said(ix.obs.get(c.d.ob)) : {}) };
  }
  function build(kind, key, idx, W, cur) {
    const ix = IX, E = ix.E, L = idx.map((i) => E[i]), told = tell(kind, key, L, W, cur), t0 = L[0].t, t1 = L[L.length - 1].t;
    const who = [], villages = []; let w = 0, deaths = 0, spot = null;
    for (let k = 0; k < L.length; k++) {
      const e = L[k]; if (e.w > w) w = e.w; deaths += e.type === 'death' ? 1 : ix.dth[idx[k]];
      for (const id of e.who) if (who.length < 40 && !who.includes(id)) who.push(id);
      if (e.v != null && !villages.includes(e.v)) villages.push(e.v);
      if (e.x != null && (!spot || e.id === told.lead)) spot = { x: e.x, z: e.z };
    }
    const m = /^(hunger|blame|outbreak|wolves|trader|blight|scarcity|founding):(\d+)/.exec(key);
    let home = m ? +m[2] : 0; if (kind === 'outbreak') home = ix.obs.get(home)?.v ?? 0;
    if (home) { const k = villages.indexOf(home); if (k > 0) villages.splice(k, 1); if (k) villages.unshift(home); }      // (its own village first: a founding is the new village's, not the one they left)
    if (!spot) { const v = vil(home || villages[0]); if (v) spot = { x: v.x, z: v.z, v: v.id }; }
    if (kind === 'outbreak') { const ob = ix.obs.get(+key.split(':')[1]); if (ob) deaths = Math.max(deaths, ob.dead || 0); }
    // how often before: the lines of this kind of thing in the year before this story's first
    const lead = L.find((e) => ix.flag[ix.at(e.id)] & 1) || L[0], rk = GATHERED.has(kind) ? key.replace(/\|\d+$/, '') : `${kind}:${lead.v ?? ''}`, a = ix.leads.get(rk) || [];
    let prior = 0; if (GATHERED.has(kind)) for (let i = a.length - 1; i >= 0; i--) { const t = E[a[i]].t; if (t >= t0) continue; if (t < t0 - YEAR) break; prior++; }
    // worth: the kind, a little for a weightier line, for how much it holds and for whom it touched; less the more often
    // the same thing happened in the year before (a village's twentieth hunger, a pair's ninetieth fight); and every death
    const base = (BASE[kind] ?? 2 + 4 * w) + 3 * Math.max(0, w - 2) + 4 * Math.log2(L.length) + 0.5 * Math.min(12, who.length) + 3 * Math.min(3, Math.max(0, villages.length - 1));
    const worth0 = base / (1 + Math.log2(1 + prior) / 2) + 22 * Math.min(4, deaths);
    const refs = [...villages.map((id) => `v${id}`), ...who.slice(0, 12).map((id) => `p${id}`)]; if (kind === 'tale') refs.unshift(`t${key.split(':')[1].replace(/\|.*/, '')}`);
    return { key, kind, ids: L.map((e) => e.id), n: L.length, all: L.length, w, lead: told.lead, who, villages, at: spot, open: !!told.open, t0, t1, text: told.text, quoted: !!told.quoted,
      counts: told.counts || [], marks: told.marks || [], names: told.names || [], why: whyOf(kind, key, idx, t0), deaths, prior, worth: worth0, worth0, refs, dead: told.dead || null, clause: told.clause || '' };
  }
  function stories(x, now = S.t) {
    const ix = index(), E = ix.E, sp = spanOf(x, now), mk = `${sp.key}|${Math.floor(S.t)}`;
    if (memo.has(mk)) return memo.get(mk);
    let lo = 0, hi = ix.n;
    if (sp.since != null) { let a = 0, b = ix.n; while (a < b) { const m = (a + b) >> 1; if (E[m].id <= sp.since) a = m + 1; else b = m; } lo = a; }
    else {
      let a = 0, b = ix.n; while (a < b) { const m = (a + b) >> 1; if (E[m].t < sp.from) a = m + 1; else b = m; } lo = a;
      a = lo; b = ix.n; while (a < b) { const m = (a + b) >> 1; if (E[m].t < sp.to) a = m + 1; else b = m; } hi = a;
    }
    const groups = new Map(), yearNow = calendarOf(now).year;
    for (let i = lo; i < hi; i++) { const k = sp.years && ix.flag[i] & 2 ? `${ix.subj[i]}|${calendarOf(E[i].t).year}` : ix.subj[i]; let g = groups.get(k); if (!g) groups.set(k, g = []); g.push(i); }
    let out = [];
    for (const [key, idx] of groups) {
      const y = sp.years ? calendarOf(E[idx[0]].t).year : 0, W = typeof sp.words === 'function' ? sp.words(y) : sp.words, cur = sp.years ? y === yearNow : sp.to === Infinity;
      const st = build(ix.kind[idx[0]], key, idx, W, cur); st.words = W; st.cur = cur; st.year = y; out.push(st);
    }
    // the same sentence from two stories (a plan marked out twice in the same words) is told once, with the count
    const same = (st) => `${st.kind}|${st.year}|${st.text}`, seen = new Map(), twice = new Set(); for (const st of out) { const k = same(st); if (seen.has(k)) twice.add(k); else seen.set(k, st); }
    if (twice.size) {
      const merged = new Map(), rest = [];
      for (const st of out) { const k = same(st); if (!twice.has(k)) { rest.push(st); continue; } if (!merged.has(k)) merged.set(k, []); merged.get(k).push(st); }
      for (const [, sts] of merged) {
        const idx = sts.flatMap((st) => st.ids.map((id) => ix.at(id))).sort((p, q) => p - q), heads = sts.map((st) => E[ix.at(st.lead)]).sort((p, q) => p.id - q.id), t = teller(), first = sts[0];
        const st = build(first.kind, first.key, idx, first.words, first.cur);
        st.text = `${again(first.text, t.times(heads, heads[0].type), first.words)}.`; st.quoted = false; st.counts = t.counts; st.marks = []; st.lead = heads[heads.length - 1].id; st.open = sts.some((s) => s.open); st.words = first.words; st.cur = first.cur; st.year = first.year; st.dead = null; st.clause = '';
        st.key = `${first.key}+${sts.length - 1}`; rest.push(st);
      }
      out = rest;
    }
    // within one listing each further story of a kind counts for less than the one before it
    lessEach(out);
    out.sort((p, q) => p.t1 - q.t1 || p.ids[p.ids.length - 1] - q.ids[q.ids.length - 1]);
    const res = { span: { key: sp.key, from: sp.since != null ? (lo < ix.n ? E[lo].t : S.t) : sp.from, to: sp.to, since: sp.since ?? null }, stories: out, lines: hi - lo };
    if (memo.size > 12) memo.clear();
    memo.set(mk, res); return res;
  }
  const byWorth = (p, q) => q.worth - p.worth || q.t1 - p.t1 || (p.key < q.key ? -1 : 1);
  // (the listing's rule: among the stories given, each further story of a kind counts for less than the one before it)
  function lessEach(sts) {
    const byKind = new Map(); for (const st of sts) { if (!byKind.has(st.kind)) byKind.set(st.kind, []); byKind.get(st.kind).push(st); }
    for (const [, a] of byKind) { a.sort((p, q) => q.worth0 - p.worth0 || q.t1 - p.t1); a.forEach((st, r) => { st.rank = r + 1; st.worth = Math.round(st.worth0 / (1 + r / 2) * 10) / 10; }); }
  }
  // rank(list): a part of a listing ranked among themselves (a year of the all-years span, where worth counts every
  // year together): copies, most worth first; the listing they came from is left as it was.
  function rank(list) { const out = list.map((st) => ({ ...st })); lessEach(out); return out.sort(byWorth); }
  // ---- a listing tidied: stories that tell of one thing put under one of them --------------------------------------------------
  // The same thing told in several rows is told in one. fold() and lesser() leave the stories given as they were: a story
  // with others under it is a copy that carries them in `under` (and the story it was in `base`), and `all` is every line
  // it stands for, its own and theirs. A story made only of others (bundle: true) holds their lines as its own.
  const pairOf = (st) => st.key.replace(/[|+].*$/, '').split(':')[1].split('-').map(Number);
  const holds = (st, id) => st.ids.includes(id) || (st.under || []).some((c) => holds(c, id));
  // (one story made of several: their lines together, the sentence and its counts as given)
  function gather(key, kind, parts, told, o = {}) {
    const ix = IX, E = ix.E, idx = [...new Set(parts.flatMap((st) => st.ids.map((id) => ix.at(id))))].sort((a, b) => a - b), L = idx.map((i) => E[i]);
    const who = (o.who || []).slice(), villages = []; let w = 0, deaths = 0;
    for (const st of parts) { if (st.w > w) w = st.w; deaths += st.deaths; }
    for (const e of L) { for (const id of e.who) if (who.length < 40 && !who.includes(id)) who.push(id); if (e.v != null && !villages.includes(e.v)) villages.push(e.v); }
    const top = parts.slice().sort(byWorth)[0], first = parts[0], up = o.up || 0;
    return { key, kind, ids: L.map((e) => e.id), n: L.length, all: L.length, w, lead: L[L.length - 1].id, who, villages, at: top.at, open: false, t0: L[0].t, t1: L[L.length - 1].t, text: `${told.text}.`, quoted: false,
      counts: told.counts, marks: [], names: [], why: o.why ? whyOf(kind, key, idx, L[0].t) : null, deaths, prior: 0, worth: Math.round((o.least ? Math.min(...parts.map((st) => st.worth)) : top.worth + up) * 10) / 10,
      worth0: o.least ? Math.min(...parts.map((st) => st.worth0)) : Math.max(...parts.map((st) => st.worth0)) + up, rank: top.rank, refs: [...villages.map((id) => `v${id}`), ...who.slice(0, 12).map((id) => `p${id}`)],
      dead: null, clause: '', words: first.words, cur: first.cur, year: first.year, under: parts, bundle: true, last: !!o.least };
  }
  // fold(list, o): the listing with
  //   a tale's spread under the story of the very thing the tale tells, whose sentence then says so ("... The tale of it
  //     came new to 3 villages this year.");
  //   a death under the outbreak it came of: the outbreak's sentence names the dead, or the death's own sentence follows it;
  //   one person's fights with three or more others as one story ("Gweren came to blows with 4 others 25 times that week:
  //     Maeric 9 times, Eiran 9 times, Oabin 6 times and Hebel once.");
  //   and, for a digest (o.digest), every other hungry village under the first, its sentence after the first's.
  function fold(sts, o = {}) {
    const ix = index(), E = ix.E, owner = new Map(), kids = new Map(), tails = new Map(), gone = new Set();
    for (const st of sts) if (!st.under) for (const id of st.ids) owner.set(id, st);
    // (tail: what the story above then says of the one under it: nothing, a clause, or (true) that story's own sentence)
    const put = (child, parent, tail) => { gone.add(child); if (!kids.has(parent)) kids.set(parent, []); kids.get(parent).push(child); tails.set(child, tail || ''); };
    for (const st of sts) {
      if (st.under) continue;
      if (st.kind === 'tale' && st.clause) { const t = ix.tales.get(parseInt(st.key.split(':')[1], 10)), p = t && t.ev != null ? owner.get(t.ev) : null; if (p && p !== st && p.kind !== 'tale' && p.lead === t.ev) put(st, p, st.clause); }
      else if (st.kind === 'death') { const d = E[ix.at(st.lead)], j = d && d.type === 'death' && d.because.length ? ix.at(d.because[0]) : -1, p = j >= 0 && ix.kind[j] === 'outbreak' ? owner.get(E[j].id) : null; if (p && p.kind === 'outbreak') put(st, p, !(p.dead && p.dead.includes(d.who[0]))); }
    }
    if (o.digest) { const H = sts.filter((st) => st.kind === 'hunger' && !st.under && !gone.has(st)).sort(byWorth); for (const st of H.slice(1)) put(st, H[0], true); }
    // one person against three or more others (in one year of a listing of years): the one with the most first
    const hubs = [], years = new Map();
    for (const st of sts) if (st.kind === 'quarrel' && !st.under && !st.bundle && !gone.has(st) && !kids.has(st) && /^quarrel:\d+-\d+(\|\d+)?$/.test(st.key) && pairOf(st).every(P)) { if (!years.has(st.year)) years.set(st.year, []); years.get(st.year).push(st); }
    for (let [, Q] of years) for (;;) {
      const deg = new Map(); for (const st of Q) for (const id of pairOf(st)) { if (!deg.has(id)) deg.set(id, []); deg.get(id).push(st); }
      let best = null; for (const [id, a] of deg) { if (a.length < 3) continue; const n = a.reduce((k, st) => k + st.n, 0); if (!best || a.length > best.a.length || (a.length === best.a.length && (n > best.n || (n === best.n && id < best.id)))) best = { id, a, n }; }
      if (!best) break;
      const t = teller(), id = best.id, per = best.a.map((st) => { const [a, b] = pairOf(st), L = lines(st); return { st, name: P(a === id ? b : a), L, last: L[L.length - 1] }; }).sort((x, y) => y.L.length - x.L.length || y.last.id - x.last.id);
      const all = per.flatMap((x) => x.L).sort((x, y) => x.id - y.id), k = t.per(per.map((x) => x.last), 'brawl', 'pair');
      let text = `${P(id)} came to blows with ${k} others ${t.times(all, 'brawl')} ${best.a[0].words}`;
      if (all.length > 2 && sameDay(all)) text += ', all on one day';
      // (four others or fewer are each named with their count; of more, the three fought most often, if any was fought twice)
      const often = per.slice(0, 3).filter((x) => x.L.length > 1);
      text += per.length <= 4 ? `: ${list(per.map((x) => `${x.name} ${t.times(x.L, 'brawl')}`))}` : often.length ? `, most often with ${list(often.map((x) => `${x.name} ${t.times(x.L, 'brawl')}`))}` : ', once with each';
      hubs.push(gather(`quarrels:${id}${best.a[0].year ? `|${best.a[0].year}` : ''}`, 'quarrel', per.map((x) => x.st), { text, counts: t.counts }, { who: [id], why: true, up: Math.min(8, 2 * (per.length - 1)) }));
      const set = new Set(best.a); Q = Q.filter((st) => !set.has(st)); for (const st of best.a) gone.add(st);
    }
    const make = (st) => {
      const u = kids.get(st); if (!u) return st;
      const under = u.map(make), said = under.filter((c, i) => tails.get(u[i])), tail = u.map((c, i) => (tails.get(c) === true ? under[i].text : tails.get(c))).filter(Boolean);
      return { ...st, base: st, under, text: [st.text, ...tail].join(' '), quoted: st.quoted && !tail.length, counts: [...st.counts, ...said.flatMap((c) => c.counts)], marks: [...st.marks, ...said.flatMap((c) => c.marks)], names: [...st.names, ...said.flatMap((c) => c.names)],
        refs: [...new Set([...st.refs, ...said.flatMap((c) => c.refs.filter((r) => r[0] === 'v' || tails.get(c.base || c) === true))])], all: st.n + under.reduce((n, c) => n + c.all, 0), worth: Math.max(st.worth, ...under.map((c) => c.worth)), worth0: Math.max(st.worth0, ...under.map((c) => c.worth0)) };
    };
    return [...sts.filter((st) => !gone.has(st)).map(make), ...hubs];
  }
  // lesser(list, o): one stretch of a listing with its lesser quarrels, and its lesser tales that only travelled, gathered
  // into one story each, to stand at its end (last: true): the o.keep (2) of most worth of each stay as they are; two or
  // more beyond those become "11 other pairs came to blows this season, 14 times in all." and "6 other tales travelled to
  // another village this season.", which unfold into them.
  function lesser(sts, o = {}) {
    index(); const keep = o.keep ?? 2; let out = sts.slice();
    for (const kind of ['quarrel', 'tale']) {
      const a = out.filter((st) => st.kind === kind && !st.last && !(st.under && !st.bundle)).sort(byWorth), rest = a.slice(keep).filter((st) => kind === 'quarrel' || lines(st).every((e) => e.type === 'tale'));
      if (rest.length < 2 || rest.some((st) => st.words !== rest[0].words || st.year !== rest[0].year)) continue;
      const t = teller(), W = rest[0].words, all = rest.flatMap((st) => lines(st)).sort((x, y) => x.id - y.id), one = (st) => { const L = lines(st); return L[L.length - 1]; };
      const text = kind === 'quarrel'
        ? `${t.per(rest.flatMap((st) => (st.bundle ? st.under : [st])).map(one), 'brawl', 'pair')} other pairs came to blows ${W}, ${t.times(all, 'brawl')} in all`
        : `${t.per(rest.map(one), 'tale', 'tale')} other tales travelled to another settlement ${W}`;
      const set = new Set(rest); out = out.filter((st) => !set.has(st)); out.push(gather(`${kind === 'quarrel' ? 'quarrels' : 'tales'}:others:${rest[0].key}`, kind, rest, { text, counts: t.counts }, { least: true }));
    }
    return out;
  }
  // digest(mark, { max, min, words }): since a mark (an event id: every line after it; { t }: from that hour; or any
  // span stories() takes, as { from, to }), the stories of most worth and how many more there are. A story counts only
  // if one of its lines weighs at least min (2: what the Chronicle shows by default). The listing is tidied first (fold
  // with every hungry village in one story, then lesser), so one thing takes one place among the headlines; a headline
  // whose why is a line of another headline carries whyAt, that headline's number (1 for the first), so a card can point
  // at it and not say it twice.
  function digest(mark, o = {}) {
    const max = o.max ?? 5, min = o.min ?? 2, words = o.words || 'since then';
    const res = stories(mark != null && typeof mark === 'object' ? (mark.t != null ? { from: mark.t, words } : { words, ...mark }) : { since: mark ?? 0, words });
    const told = lesser(fold(res.stories.filter((st) => st.w >= min), { digest: true })).sort((p, q) => (p.last ? 1 : 0) - (q.last ? 1 : 0) || byWorth(p, q));
    const top = told.slice(0, max), rest = told.slice(max);
    const heads = top.map((h, i) => { const k = h.why && h.why.id != null ? top.findIndex((x, j) => j !== i && holds(x, h.why.id)) : -1; return k < 0 ? h : { ...h, whyAt: k + 1 }; });
    const sum = (L) => L.reduce((n, st) => n + st.all, 0), faint = res.stories.filter((st) => st.w < min);
    // heads, then more (the rest, by worth: what a tap on 'and N smaller things' opens), then faint (small talk below min).
    // Every line of the span is in exactly one of the three: lines === sum of heads + restLines + faintLines.
    return { span: res.span, heads, more: rest, rest: rest.length, restLines: sum(rest), stories: told.length, faint: faint.length, faintLines: sum(faint), lines: res.lines };
  }
  const lines = (st) => { const ix = index(); return st.ids.map((id) => ix.E[ix.at(id)]).filter(Boolean); };
  // where(st): the place a row names beside its date, { v: a village id or null, text }: the story's own village (a
  // hunger's, an outbreak's), or the one village all its lines are under; 'the valley' where they are under several, or
  // under none and it is the valley's weather; '' where the record names no place.
  const HOME = /^(hunger|blame|outbreak|wolves|trader|blight|scarcity|founding):/, VALLEY = new Set(['storm', 'drought', 'frost', 'bounty', 'festival']);
  function where(st) {
    const vs = st.villages || [], valley = { v: null, text: 'the valley' };
    if (st.kind === 'hunger' && (st.under || []).some((c) => c.kind === 'hunger')) return valley;
    if (vs.length && (vs.length === 1 || (HOME.test(st.key) && !st.bundle)) && vil(vs[0])) return { v: vs[0], text: V(vs[0]) };
    // (one happening and what hangs on it, a star that fell near Millwick and the omen read of it in Emberwick, is of the
    // village its own line is under)
    if (vs.length > 1 && !GATHERED.has(st.kind) && !st.bundle && st.lead != null) { const ix = index(), j = ix.at(st.lead), v = j >= 0 ? ix.E[j].v : null; if (v != null && vil(v)) return { v, text: V(v) }; }
    return vs.length > 1 || VALLEY.has(st.kind) ? valley : { v: null, text: '' };
  }
  // became(id): the tale the line became, as the valley names it (null: it became none). Kept until a tale is begun.
  let taleOf = null, taleN = -1;
  function became(id) {
    if (taleN !== S.tales.length) { taleN = S.tales.length; taleOf = new Map(); for (const t of S.tales) if (t.ev != null && !taleOf.has(t.ev)) taleOf.set(t.ev, t); }
    const t = taleOf.get(id); return t ? { id: t.id, title: title(t) } : null;
  }
  // stamp(): changes when a line is written or let go, a tale begun, a rumour or an outbreak recorded, or the day turns
  // (dates in words are counted from today).
  const stamp = () => { const E = S.events, n = E.length; return `${n}|${n ? E[0].id : 0}|${n ? E[n - 1].id : 0}|${S.tales.length}|${S.rumours.length}|${(S.outbreaks || []).length}|${Math.floor(S.t / DAY)}`; };

  // ---- who someone was at a time ---------------------------------------------------------------------------------------------
  // Only what the record can truly give for then. Age, and with it 'a baby' or 'a child', follows from the birth on
  // record. Who a village looked to follows from its founding and 'now looks to' lines. The village is known from when
  // the person joined the one they are in now (or, for the dead, at their death), or from the line itself where the line
  // was written under the village of its first person. The trade (woodcutter, farmer) is kept only as it stands today,
  // refreshed each morning at five, so it is given for a line since this morning's five o'clock, or for the dead at
  // their death, and for an older line it is left out (now: says what they are today, as today's).
  const OWN_V = new Set(['brawl', 'death', 'age', 'healing']);               // lines written under their first person's own village
  function gloss(id, t = S.t, e = null) {
    const ix = index(), p = ix.folk.get(id) || null, d = p ? null : S.dead[id] || null, r = p || d;
    if (!r) return null;
    if (t < r.born) return { id, name: r.name, text: null, then: null, now: null };
    const age = (t - r.born) / YEAR, then = { age: Math.floor(age), role: null, village: null, leads: null };
    if (age < WALKS) then.role = 'Infant'; else if (age < ADULT) then.role = 'Child';
    else if (p && t >= Math.floor((S.t - 5) / DAY) * DAY + 5 && p.role) then.role = p.role;
    else if (d && !d.left && t >= d.died - DAY && d.role) then.role = d.role;
    if (e && OWN_V.has(e.type) && e.who[0] === id && e.v != null) then.village = e.v;
    else if (p && t >= p.joined) then.village = p.village;
    else if (d && t >= d.died - DAY) then.village = d.village;
    // (who a village looked to: its founding and 'now looks to' lines say from when; it is given where the person is known
    // to have been of that village then, or the line is that very line)
    for (const [v, a] of ix.heads) {
      let who = 0, ev = 0; for (const h of a) { if (h[0] > t) break; who = h[1]; ev = h[2]; }
      if (who !== id || (d && t > d.died)) continue;
      if (then.village === v || (e && e.id === ev)) { then.leads = v; then.village = v; break; }
    }
    const vn = then.village != null ? V(then.village) : '', yrs = Math.floor(age);
    let words = null;
    // (whom a village looked to then: 'looks to' where it looks to them today as it did then, so the past does not read as over)
    if (then.leads != null) { const still = !!p && vil(then.leads)?.head === id; words = still ? `whom ${V(then.leads)} looks to` : `whom ${V(then.leads)} looked to then`; }
    else if (then.role === 'Infant') words = vn ? `a baby of ${vn}` : 'a baby';
    else if (then.role === 'Child') words = vn ? `a child of ${vn}, aged ${yrs}` : `a child, aged ${yrs}`;
    else if (then.role && then.role !== 'Villager') words = vn ? `${ROLE_WORD(then.role)} of ${vn}` : ROLE_WORD(then.role);
    else if (vn) words = `of ${vn}`;
    const now = p ? { role: p.role || null, as: p.role && p.role !== 'Villager' ? ROLE_WORD(p.role) : null, village: p.village, text: `${p.role && p.role !== 'Villager' ? `${ROLE_WORD(p.role)} of` : 'of'} ${V(p.village)} today` } : { dead: true, left: !!d.left, died: d.died, text: d.left ? `left the valley ${ago(d.died).rel}` : `died ${ago(d.died).rel}` };
    return { id, name: r.name, text: words ? `${r.name}, ${words}` : null, words, then, now };
  }

  // ---- dates in words --------------------------------------------------------------------------------------------------------
  // ago(t, now): { rel, full }: 'today', 'yesterday', '12 days ago', 'earlier this season', 'last autumn', 'last year',
  // '3 years ago', by the valley's own calendar; full is the date as the Chronicle writes it. (Hotfix 59: years are whole
  // years gone by, as ages are counted, not the turns of the calendar between: born late in Year 2, it is 'last year'
  // early in Year 4, beside 'age 1'.)
  function ago(t, now = S.t) {
    const a = calendarOf(t), b = calendarOf(now), d = b.day - a.day, s = (b.year * 4 + b.season) - (a.year * 4 + a.season), full = label(t), y = Math.floor((now - t) / YEAR);
    let rel;
    if (d < 0) rel = 'not yet';
    else if (d === 0) rel = 'today'; else if (d === 1) rel = 'yesterday';
    else if (d <= 30 || s === 0) rel = `${d} days ago`;
    else if (s <= 4) rel = `last ${SEASONS[a.season].toLowerCase()}`;
    else if (y < 2) rel = 'last year';
    else rel = `${y} years ago`;
    return { rel, full };
  }

  // ==== lives, families, villages and places (build 31) ========================================================================
  // Four more questions, answered as the others are: by reading only, nothing until asked, the answer kept until a line
  // is written or the hour turns. The shapes are set out at each function.
  //
  // Who is on record: the living, and the dead and gone as the world keeps them. (Somebody who has just died stands in
  // both lists until the world sweeps: the dead record is the one read.)
  const rec = (id) => (id ? S.dead[id] || index().folk.get(id) || null : null);
  const HIM = (r) => (r.sex === 'f' ? 'her' : r.sex === 'm' ? 'him' : 'them'), HIS = (r) => (r.sex === 'f' ? 'her' : r.sex === 'm' ? 'his' : 'their');
  const KIN = (r, f, m, x) => (r.sex === 'f' ? f : r.sex === 'm' ? m : x);
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  // An answer is kept until a line is written (index() then empties the store) or the hour turns (an age, a village's
  // head count or who is ill can change with no line written); the 64 asked for most lately are kept, apart from the
  // listings by span.
  let keptHour = -1;
  const keep = (key, make) => { index(); const hour = Math.floor(S.t); if (hour !== keptHour) { kept.clear(); keptHour = hour; } if (kept.has(key)) { const was = kept.get(key); kept.delete(key); kept.set(key, was); return was; } const out = make(); if (kept.size >= 64) kept.delete(kept.keys().next().value); kept.set(key, out); return out; };
  // One pass over the record and the people: the lines that name each person, each person's children (by the child's own
  // record of its mother and father), wards, the dead who were wed to someone when they died, and who bore each family name.
  let WX = null;
  function whoIndex() {
    const ix = index(), key = `${ix.stamp}|${S.people.length}`; if (WX && WX.key === key) return WX;
    const E = ix.E, by = new Map(), kids = new Map(), wards = new Map(), late = new Map(), names = new Map(), all = [];
    const push = (m, k, x) => { const a = m.get(k); if (a) a.push(x); else m.set(k, [x]); };
    for (let i = 0; i < ix.n; i++) for (const id of E[i].who) { const a = by.get(id); if (!a) by.set(id, [i]); else if (a[a.length - 1] !== i) a.push(i); }
    for (const k in S.dead) all.push(S.dead[k]); for (const p of S.people) if (!S.dead[p.id]) all.push(p);
    all.sort((a, b) => a.born - b.born || a.id - b.id);
    for (const r of all) {
      if (r.mother) push(kids, r.mother, r.id); if (r.father && r.father !== r.mother) push(kids, r.father, r.id);
      if (r.guardian) push(wards, r.guardian, r.id); if (r.dead && r.spouse) push(late, r.spouse, r.id); push(names, r.family, r.id);
    }
    return (WX = { key, by, kids, wards, late, names, all });
  }
  // The founding line of a village, and the first village of all (the one with no parent).
  const foundingOf = (vid) => { const h = IX.heads.get(vid), j = h ? IX.at(h[0][2]) : -1; return j >= 0 && IX.E[j].type === 'founding' ? IX.E[j] : null; };
  // Whom a village looked to, in turn: the founding line and each 'now looks to' line. to: the hour the next was looked to
  // (null: nobody after); still: the village looks to them today.
  function headsOf(vid) {
    const v = vil(vid), h = index().heads.get(vid) || [];
    return h.map(([t, who, ev], k) => { const next = h[k + 1] || null, r = rec(who), last = !next; return { id: who, name: r ? r.name : null, v: vid, from: t, fromDate: label(t), to: next ? next[0] : r && r.dead && last ? r.died : null, toDate: next ? label(next[0]) : r && r.dead && last ? label(r.died) : null, still: last && !!v && v.head === who && !!r && !r.dead, died: !!r && !!r.dead && (next ? Math.abs(next[0] - r.died) < DAY : true), ev, next: next ? next[1] : null }; });
  }
  const lookedTo = (h, r) => (h.still ? `${V(h.v)} has looked to ${HIM(r)} ever since.` : h.died ? `${V(h.v)} looked to ${HIM(r)} until ${HIS(r)} death.` : h.to != null ? `${V(h.v)} looked to ${HIM(r)} until it turned to ${P(h.next) || 'another'}.` : '');

  // life(id): one person's life, alive or dead (null: nobody of that id is on record).
  //   { id, name, family, sex, epithet, dead, left (walked out of the valley: not known dead), born, bornDate (null for those
  //     born before the first fire: the record has their age, not a day), died, diedDate, age (whole years, now or at death),
  //     village (now or at death), lines (how many lines name them), milestones, routine, death, tales }
  //   milestones  in time order, one row each: { key, kind, type (its line's kind), t, t1, date (the full date), text (one
  //               sentence about the person: it is said of them, so it does not begin with their name), quoted, quotes,
  //               ids (the lines it stands for that name the person, oldest first), n, lead (the line to open), also (lines
  //               that bear it out without naming the person), v (village), at ({x, z} or null), why, tale (the tale that
  //               line became: { id, title }, or null), counts, marks, open (still going on), refs }
  //     kind      came, born, child, wed, founded, head, moved, sick, hurt, buried, deed, death, war (build 33: the lines of
  //               one war that name them, together: { war: its id }), other
  //     quoted    true: the text is a line of the record, word for word. 'tail': it is that line from after the person's
  //               name to its end ("Stood against the pack and killed a wolf."). false: a made sentence; then quotes lists
  //               every run of words taken from a line ({ id, words }), and counts and marks every other number in it.
  //     why       the cause on record: { id, kind, text, t, date }; for a sickness the true cause in the record's words,
  //               and, for the first to fall ill, apart from it what the village says: said, right, says.
  //   routine     the everyday, folded by kind, most lines first: { key, kind (the line's kind), n, ids, text, counts, marks,
  //               with ({ id, name, n }: the commonest other party, or null), where ({ v, name, n }: the commonest village,
  //               or null), t0, t1, first, last (full dates), refs }
  //   death       for the dead: { t, date, cause (the record's words: 'of the flux'), age, v, ev, by (who laid them in the
  //               ground, or null), buried (that line's id), grave ({ id, x, z, v } or null), first (the village's first
  //               grave), text, why }; null for the living and for those who walked out
  //   tales       the tales told of them: { id, title, ev, lost }
  // What is a milestone and what is routine. A kind of line is routine when, in a valley of ten years, one person can
  // have more than four of them (fights, raids, food carried to the hungry, tales carried, blame and the truth of it,
  // tellings challenged, thefts, ground marked out, buildings finished; and walking off alone sick at heart, of which a
  // young valley keeps five in three weeks for one person); every other line is a milestone. A routine line that became
  // a tale is lifted out as a deed, and so is a 'built' line that is no building finished (a first fire ringed with
  // stones, a tent pitched). Each line that names the person is in exactly one milestone or one routine row.
  const ROUTINE = { brawl: ['fought', 'fought'], raid: ['raided', 'sawraid'], gift: ['carried', 'carried'], tale: ['brought', 'passed'], dispute: ['corrected', 'challenged'], theft: ['stole', 'caught'], rumour: ['blamed', 'blamed'], truth: ['cleared', 'shown'], plan: ['planned', 'planned'], built: ['built', 'built'], sulk: ['sulked', 'sulked'] };
  const WARLINE = new Set(['raid', 'brawl', 'war', 'peace', 'warend']);      // (the kinds of line a war is made of, build 33)
  const DEED = new Set(['wolfkill', 'starfall', 'carving', 'road', 'lamp', 'trade', 'belief', 'healing', 'epithet', 'adoption']);
  function life(id) {
    const r = rec(id); if (!r) return null;
    return keep(`life:${id}`, () => {
      const wx = whoIndex(), ix = IX, E = ix.E, mine = (wx.by.get(id) || []).map((i) => E[i]), dead = !!r.dead, him = HIM(r), his = HIS(r), used = new Set(), ms = [];
      const nameRe = new RegExp(`^${esc(r.name)}(?: ${esc(r.family)})?(?: the [A-Z][A-Za-z'-]*| [A-Z][A-Za-z'-]*)? (?=[a-z])`);
      // a line as it is said of the person: from after their name where the line begins with it, else the line whole
      const said = (e) => { const m = nameRe.exec(e.text), rest = m ? e.text.slice(m[0].length) : ''; return m && !/^(and|or|with) /.test(rest) ? { text: cap(rest), quoted: 'tail' } : { text: e.text, quoted: true }; };
      const refsOf = (L, more = []) => { const vs = [], ps = []; for (const e of L) { if (e.v != null && !vs.includes(e.v)) vs.push(e.v); for (const x of e.who) if (x !== id && !ps.includes(x)) ps.push(x); } return [...vs.map((v) => `v${v}`), ...ps.slice(0, 12).map((p) => `p${p}`), ...more]; };
      const causeOf = (e, own) => { for (const b of e.because) { if (own.has(b)) continue; const j = ix.at(b); if (j < 0) continue; const c = E[j], sick = SICK.has(c.type) && c.d && c.d.why; return { id: c.id, kind: c.type, text: sick ? c.d.why : c.text, t: c.t, date: label(c.t) }; } return null; };
      const add = (kind, L, text, o = {}) => {
        const lead = o.lead || L[0] || null, own = new Set(L.map((e) => e.id)), t0 = o.t ?? (lead ? lead.t : 0), tale = lead ? became(lead.id) : null, also = o.also || [];
        for (const e of L) used.add(e.id);
        const m = { key: `${kind}:${lead ? lead.id : also[0] || 0}`, kind, type: lead ? lead.type : '', t: t0, t1: L.length ? L[L.length - 1].t : t0, date: label(t0), text, quoted: o.quoted || false, quotes: o.quotes || [], ids: L.map((e) => e.id), n: L.length,
          lead: lead ? lead.id : also[0] || null, also, v: o.v ?? (lead ? lead.v : null), at: lead && lead.x != null ? { x: lead.x, z: lead.z } : null, why: o.why !== undefined ? o.why : lead ? causeOf(lead, own) : null, tale, counts: o.counts || [], marks: o.marks || [], open: !!o.open,
          refs: [...refsOf(L, tale ? [`t${tale.id}`] : []), ...(o.refs || [])], ...o.more };
        ms.push(m); return m;
      };
      const quote = (kind, e, o) => add(kind, [e], said(e).text, { quoted: said(e).quoted, ...o });

      // ---- sickness: the lines of one bout together (the person's own, and those that name them as the first to have it)
      const bouts = [], boutOf = new Map();
      for (const e of mine) {
        if (!SICK.has(e.type) || !e.d) continue;
        const own = e.who[0] === id, ob = e.d.ob || 0;
        let g = null;
        if (ob) { for (let k = bouts.length - 1; k >= 0 && !g; k--) if (bouts[k].ob === ob) g = bouts[k]; if (g && own && g.own.some((x) => x.d.k === e.d.k)) g = null; }
        else for (const b of e.because) if (boutOf.has(b)) { g = boutOf.get(b); break; }
        if (!g) bouts.push(g = { ob, L: [], own: [] });
        g.L.push(e); if (own) g.own.push(e); boutOf.set(e.id, g);
      }
      const whyOfBout = (g) => {
        const on = g.own[0]; if (!on || !on.d.why) return null;
        const ob = g.ob ? ix.obs.get(g.ob) : null, w = { id: on.id, kind: on.type, text: on.d.why, t: on.t, date: label(on.t) };
        if (ob && ob.first === id && ob.say) Object.assign(w, { said: ob.say.text, right: !!ob.say.right, says: ob.say.k });
        return w;
      };

      // ---- death, and what led to it: the sickness or the accident it came of, the death, the burial
      const D = mine.find((e) => e.type === 'death' && e.who[0] === id) || null;
      let death = null;
      if (D) {
        const t = teller(), B = mine.find((e) => e.type === 'burial' && e.who[1] === id) || null, A = mine.filter((e) => e.type === 'accident' && e.who[0] === id && D.because.includes(e.id));
        const F = bouts.find((g) => g.L.some((e) => D.because.includes(e.id))) || null, lost = mine.filter((e) => e.type === 'lost' && e.who[0] === id && e.because.includes(D.id));
        const L = [...(F ? F.L : []), ...A, D, ...(B ? [B] : []), ...lost].sort((a, b) => a.id - b.id), base = said(D), quotes = [];
        let text = base.text, made = false;
        if (F && F.own.length && base.quoted === 'tail') { const n = t.days(F.own[0], D); text = `${text.slice(0, -1)}, ${n < 1 ? 'within a day of' : n === 1 ? 'a day after' : `${n} days after`} falling ill.`; made = true; }
        if (B) { const first = /: the first grave in /.test(B.text); text += ` ${P(B.who[0]) || 'They'} laid ${him} in the ground${first ? `: the first grave in ${V(B.v)}` : ''}.`; made = true; }
        for (const e of lost) { text += ` ${e.text}`; quotes.push({ id: e.id, words: e.text }); made = true; }
        if (made) quotes.unshift({ id: D.id, words: base.quoted === 'tail' ? base.text.charAt(0).toLowerCase() + base.text.slice(1, -1) : base.text });
        const own = new Set(L.map((e) => e.id)), why = F ? whyOfBout(F) : causeOf(D, own), gr = S.graves.find((x) => x.who === id) || null;
        if (F) bouts.splice(bouts.indexOf(F), 1);
        death = { t: D.t, date: label(D.t), cause: r.cause, age: r.age, v: D.v, ev: D.id, by: B ? B.who[0] : null, buried: B ? B.id : null, grave: gr ? { id: gr.id, x: gr.x, z: gr.z, v: gr.v } : null, first: !!B && /: the first grave in /.test(B.text), text, why };
        add('death', L, text, { lead: D, t: D.t, quoted: made ? false : base.quoted, quotes: made ? quotes : [], why, marks: t.marks, more: { cause: r.cause, by: death.by, grave: death.grave } });
      }
      for (const g of bouts) {
        const on = g.own[0] || null, e0 = on || g.L[0], ob = g.ob ? ix.obs.get(g.ob) : null, ill = ILL[e0.d.k]?.name ?? 'a sickness', vn = V(e0.v), turned = on ? g.own.find((e) => e.d.k !== on.d.k) : null;
        const first = g.L.some((e) => e.who[0] !== id) || (!!ob && ob.first === id && ob.n > 1);
        let s, open = false;
        if (!on) s = `Was the first to have ${ill} when it went round ${vn}`;
        else {
          s = first ? `Was the first in ${vn} to fall ill when ${ill} went round` : `Fell ill with ${ill}`;
          if (turned) s += `, which turned to ${ILL[turned.d.k]?.name ?? 'something worse'}`;
          // how it ended, where the record can say: still ill; over it (the living who no longer have it, the outbreak's own
          // note of the case, or an outbreak that ended while they lived); for the dead with none of these, nothing
          const ownIds = new Set(g.own.map((e) => e.id)), row = ob && ob.cases ? ob.cases.filter((c) => c[0] === id && ownIds.has(c[8])).pop() : null, cur = !dead && !!r.sick && ownIds.has(r.sick.ev);
          if (cur) { s += ', and is ill with it still'; open = true; }
          else if (!dead || (row && row[5] === 1) || (!row && ob && ob.t1 && r.died > ob.t1)) s += ', and got over it';       // (or it had left the village before they died)
          else if (row && row[5] === 3) s += `, and was still ill at ${his} death`;
        }
        add('sick', g.L, `${s}.`, { lead: e0, why: whyOfBout(g), open });
      }

      // ---- a war (build 33): the lines of one war that name them, together, as one milestone: raids made, raiders seen at
      // the store, blows, the offer of peace that ended it
      const inWar = new Map();
      for (const e of mine) { const wid = e.d && e.d.war; if (used.has(e.id) || !wid || !ix.wars.has(wid) || !WARLINE.has(e.type)) continue; if (!inWar.has(wid)) inWar.set(wid, []); inWar.get(wid).push(e); }
      for (const [wid, L] of inWar) {
        const w = ix.wars.get(wid), t = teller(), parts = [], to = new Set();
        const raided = L.filter((e) => e.type === 'raid' && e.who[0] === id), saw = L.filter((e) => e.type === 'raid' && e.who[0] !== id), fought = L.filter((e) => e.type === 'brawl'), offered = L.filter((e) => e.type === 'peace' && e.who[0] === id);
        for (const e of raided) to.add(e.v);
        if (raided.length) parts.push(`took food from ${to.size === 1 ? `${V([...to][0])}'s store` : 'their stores'} by night ${t.times(raided, 'raid')}`);
        if (saw.length) parts.push(`saw raiders at the store ${t.times(saw, 'raid')}`);
        if (fought.length) parts.push(`came to blows ${t.times(fought, 'brawl')}`);
        if (offered.length) parts.push(`carried the offer of peace that ended it`);
        if (!parts.length) parts.push('was named in it');
        add('war', L, `${cap(list(parts))}, in the war between ${V(w.a)} and ${V(w.b)}.`, { counts: t.counts, open: !w.t1, refs: [`v${w.a}`, `v${w.b}`], more: { war: wid } });
      }

      // ---- every other line, in the record's order
      const rows = new Map();
      for (const e of mine) {
        if (used.has(e.id)) continue;
        const i = e.who.indexOf(id), rk = ROUTINE[e.type];
        // (a first fire ringed with stones, a tent pitched: the record's own sentence, not one more building finished)
        if (e.type === 'built' && !/ finished /.test(e.text)) { quote(/ ringed the first fire of /.test(e.text) ? 'deed' : 'other', e); continue; }
        if (rk && !became(e.id)) { const k = rk[i ? 1 : 0]; if (!rows.has(k)) rows.set(k, { kind: e.type, L: [] }); rows.get(k).L.push(e); used.add(e.id); continue; }
        if (rk) { quote('deed', e); continue; }
        switch (e.type) {
          case 'stranger': { const o = e.who.filter((x) => x !== id); add('came', [e], `Came out of the wild${o.length ? ` with ${list(o.map((x) => P(x) || 'another'))}` : ', a stranger,'} and asked ${V(e.v)} for a place at the fire.`); break; }
          case 'birth': {
            const born = e.who.filter((x) => { const c = rec(x); return !!c && c.mother === e.who[0] && Math.abs(c.born - e.t) < DAY; }), first = /: the first child born in /.test(e.text) ? `: the first child born in ${V(e.v)}` : '';
            if (born.includes(id)) {
              const twin = born.filter((x) => x !== id), nm = /, named after (the .+? of .+?)(?=: the first child born in |\.$)/.exec(e.text), M = P(r.mother), F = r.father && e.who.includes(r.father) ? P(r.father) : null;
              add('born', [e], `Born in ${V(e.v)} to ${list([M || 'a mother not on record', ...(F ? [F] : [])])}${twin.length ? `, a twin with ${list(twin.map((x) => P(x) || 'another'))}` : ''}${nm ? `, named after ${nm[1]}` : ''}${first}.${r.namedFor && o.namedFor && o.namedFor(r) ? ` ${o.namedFor(r)}` : ''}`, { quotes: nm ? [{ id: e.id, words: nm[1] }] : [] });      // (build 64: named for a dead relative, in the person card's own words)
            } else {
              const other = e.who.find((x) => x !== id && !born.includes(x)), kid = (x) => { const c = rec(x); return `${KIN(c, 'a daughter', 'a son', 'a child')}, ${c.name},`; };
              const what = born.length > 1 ? `twins, ${list(born.map((x) => P(x) || 'another'))},` : born.length ? kid(born[0]) : 'a child';
              // (a child born after its father's death is told as that)
              const text = dead && r.died < e.t ? `After ${his} death ${other ? P(other) || 'another' : 'another'} bore ${what.replace(/^a /, `${his} `).replace(/^twins/, `${his} twins`)}${first}.` : `Had ${what}${other ? ` with ${P(other) || 'another'}` : ''}${first}.`;
              add('child', [e], text.replace(/,(?=[:.])/, ''), { more: { children: born } });
            }
            break;
          }
          case 'wedding': {
            const q = e.who.find((x) => x !== id), qr = rec(q), cross = /, joining /.test(e.text), first = /: the first wedding at the fire of /.test(e.text) ? `: the first wedding at the fire of ${V(e.v)}` : '';
            // (where the two were of different villages one of them moved: the one whose joining of their village is of that hour)
            const moved = (x) => !!x && !x.dead && x.joined != null && Math.abs(x.joined - e.t) < 1;
            const go = !cross ? '' : moved(r) ? `, and went to live in ${V(r.village)}` : moved(qr) ? `, who came to live in ${V(qr.village)}` : '';
            add('wed', [e], `Wed ${P(q) || 'another'}${go}${first}.`, { more: { spouse: q || null, moved: cross && moved(r) ? r.village : null }, refs: cross && moved(r) ? [`v${r.village}`] : [] });
            break;
          }
          case 'court': case 'courtend': {
            // (a courtship, build 34: begun, or over, with the other named and the reason its line gives)
            const q = e.who.find((x) => x !== id), why = e.text.slice(e.text.indexOf(': ') + 2, -1);
            add('court', [e], `${e.type === 'court' ? 'Began walking out with' : 'Stopped walking out with'} ${P(q) || 'another'}: ${why}.`, { quotes: [{ id: e.id, words: why }], more: { court: e.d ? e.d.court : null, with: q || null } });
            break;
          }
          case 'founding': case 'head': {
            // (with it, how long the village looked to them: until the next it looked to, their death, or today)
            const h = headsOf(e.v).find((x) => x.ev === e.id) || null, tail = h ? lookedTo(h, r) : '';
            if (e.type === 'founding') { const b = said(e); add('founded', [e], tail ? `${b.text} ${tail}` : b.text, tail ? { quotes: [{ id: e.id, words: b.quoted === 'tail' ? b.text.charAt(0).toLowerCase() + b.text.slice(1) : b.text }], more: { looked: h } } : { quoted: b.quoted, more: { looked: h } }); }
            else add('head', [e], h && h.still ? `${V(e.v)} came to look to ${him}, and does still.` : `${V(e.v)} came to look to ${him}.${tail ? ` ${tail}` : ''}`, { more: { looked: h } });
            break;
          }
          case 'exodus': {
            const u = S.villages.find((x) => x.parent === e.v && x.founded >= e.t - 1 && x.founded - e.t < 3 * DAY) || null, m = / and (one other|[a-z-]+ others) packed /.exec(e.text);
            if (m) add('moved', [e], `Left ${V(e.v)} with ${m[1]} to found ${u ? `a new settlement, ${u.name}` : 'a new settlement'}.`, { quotes: [{ id: e.id, words: m[1] }], more: { to: u ? u.id : null }, refs: u ? [`v${u.id}`] : [] });
            else quote('moved', e);
            break;
          }
          case 'burial': quote(i === 0 ? 'buried' : 'other', e); break;
          case 'attack': case 'accident': quote('hurt', e); break;
          case 'leaving': quote('moved', e); break;
          default: quote(DEED.has(e.type) ? 'deed' : 'other', e);
        }
      }

      // ---- what no line says of them by name, but the record bears out
      // The first party: whoever was born before the first fire, and neither came out of the wild nor was born here.
      const v0 = S.villages.find((v) => !v.parent) || null, f0 = v0 ? foundingOf(v0.id) : null;
      if (f0 && r.born < f0.t && !ms.some((m) => m.kind === 'came' || m.kind === 'born' || m.lead === f0.id)) add('came', [], `Came over the hills with the first party, to the place they called ${v0.name}.`, { also: [f0.id], t: f0.t, v: v0.id, why: null, refs: [`v${v0.id}`] });
      // A founding party: the living who joined the village they are in at the very hour of its first fire.
      const home = vil(r.village), fh = home && home.parent ? foundingOf(home.id) : null;
      if (fh && !dead && r.joined != null && Math.abs(r.joined - fh.t) < 1 && r.born < fh.t - 1 && fh.who[0] !== id && !ms.some((m) => m.kind === 'moved' && m.to === home.id)) {
        add('moved', [], `Left ${V(home.parent)} with the party that founded ${home.name}.`, { also: [fh.id], t: fh.t, v: home.id, why: null, more: { to: home.id }, refs: [`v${home.parent}`, `v${home.id}`] });
      }
      // the same line twice in one day (a wolf savaged them twice that night) is told once, with the count
      for (let k = 0; k < ms.length; k++) {
        const m = ms[k]; if (!m.quoted || m.n !== 1) continue;
        const same = ms.filter((x, j) => j > k && x.quoted && x.n === 1 && x.kind === m.kind && x.text === m.text && calendarOf(x.t).day === calendarOf(m.t).day); if (!same.length) continue;
        const t = teller(), whole = m.quoted === 'tail' ? m.text.charAt(0).toLowerCase() + m.text.slice(1) : m.text, words = ONE.test(m.text) ? whole.slice(0, -1) : whole, all = [m, ...same].sort((a, b) => a.lead - b.lead);
        for (const x of same) ms.splice(ms.indexOf(x), 1);
        Object.assign(m, { ids: all.map((x) => x.ids[0]), n: all.length, t1: all[all.length - 1].t, text: `${again(m.text, t.times(all.map((x) => E[ix.at(x.ids[0])]), m.type), 'that day')}.`, quoted: false, quotes: [{ id: m.ids[0], words }], counts: t.counts });
      }
      // ---- what mattered in years since sealed (build 48): kept for the living as the seal found them, in words, with no
      // line of the record behind them any more (S.past.life: [hour, kind, sentence, its why in words or 0])
      const kept = (S.past && S.past.life && S.past.life[id]) || [];
      kept.forEach(([t0, kind, text, why], i) => ms.push({ key: `kept:${i}`, kind, type: '', t: t0, t1: t0, date: label(t0), text, quoted: false, quotes: [], ids: [], n: 0, lead: null, also: [], v: null, at: null,
        why: why ? { id: null, kind: '', text: why, t: t0, date: label(t0) } : null, tale: null, refs: [], kept: true }));
      ms.sort((a, b) => a.t - b.t || (a.lead || 0) - (b.lead || 0));

      // ---- the everyday, counted (from the years still on record: "Since Year 9, ..." where the life began before them)
      const sealedY = sealedTo(), since = sealedY && Math.min(r.born, r.joined ?? r.born) < sealedY * YEAR ? sealedY + 1 : 0;
      const routine = [];
      for (const [key, { kind, L }] of rows) {
        const t = teller(), n = L.length, more = ms.some((m) => m.kind === 'deed' && m.type === kind);
        // the commonest other party of a row, or the commonest village: [key, its lines], the latest where two are level
        const most = (of) => { const by = new Map(); for (const e of L) { const k = of(e); if (k == null) continue; if (!by.has(k)) by.set(k, []); by.get(k).push(e); } let top = null; for (const [k, a] of by) if (!top || a.length > top[1].length || (a.length === top[1].length && a[a.length - 1].id > top[1][top[1].length - 1].id)) top = [k, a]; return top ? { k: top[0], L: top[1], n: by.size, one: [...by.values()].map((a) => a[a.length - 1]) } : null; };
        const other = (e) => e.who.find((x) => x !== id) ?? null, T = (a = L, what = kind) => t.times(a, what);
        // (the commonest other party is named where there are several and one of them stands out: more than one line)
        const mostly = (m, lead = 'most often') => (m && P(m.k) && m.n > 1 && m.L.length > 1 ? `, ${lead} ${P(m.k)} (${T(m.L)})` : '');
        const one = (m) => !!(m && m.n === 1 && P(m.k));   // there was only ever the one other, and the record knows them
        let s, w = null, at = null;
        switch (key) {
          case 'fought': w = most(other); s = w && P(w.k) && w.n === 1 ? `Fought ${P(w.k)} ${T()}` : `Fought ${T()}${w && w.n > 1 ? ` with ${t.per(w.one, kind, 'person')} people` : ''}${mostly(w, 'most often with')}`; break;
          case 'raided': { at = most((e) => e.v); const seen = L.filter((e) => e.who.length > 1); s = at && at.n === 1 ? `Took food from ${V(at.k)}'s store by night ${T()}` : `Took food from other settlements' stores by night ${T()}${at ? `, most often from ${V(at.k)}'s (${T(at.L)})` : ''}`; s += seen.length === n ? (n > 1 ? ', and was seen every time' : ', and was seen') : seen.length ? `, and was seen ${T(seen)}` : ', and was never seen'; break; }
          case 'sawraid': w = most((e) => e.who[0]); at = most((e) => e.v); s = `Saw ${w && w.n === 1 && P(w.k) ? P(w.k) : 'people of other villages'} taking food from ${at && at.n === 1 ? `${V(at.k)}'s store` : 'the store'} by night ${T()}${mostly(w)}`; break;
          case 'carried': { const to = (e) => { const j = e.because.length ? ix.at(e.because[0]) : -1; return j >= 0 && E[j].type === 'famine' ? E[j].v : null; }; at = most(to); s = `Carried food to ${at && at.n === 1 && at.L.length === n ? `hungry ${V(at.k)}` : 'a hungry settlement'} ${T()}${more ? ' besides' : ''}${at && at.n > 1 ? `, most often to ${V(at.k)} (${T(at.L)})` : ''}`; break; }
          case 'brought': s = `Brought a tale ${T()} to a settlement where nobody was telling it`; break;
          case 'passed': w = most(other); s = `Passed a tale on to another settlement${one(w) ? ` through ${P(w.k)}` : ''} ${T()}${mostly(w, 'most often through')}`; break;
          case 'corrected': { w = most(other); const gave = L.filter((e) => / let it stand corrected\.$/.test(e.text)); s = `Was challenged${one(w) ? ` by ${P(w.k)}` : ''} over a telling at the fire ${T()}${mostly(w, 'most often by')}${gave.length === n ? (n > 1 ? ', and gave way every time' : ', and gave way') : gave.length ? `, and gave way ${T(gave)}` : ''}`; break; }
          case 'challenged': w = most(other); s = `Challenged ${one(w) ? `${P(w.k)} over a telling` : 'a telling'} at the fire ${T()}${mostly(w, 'most often that of')}`; break;
          case 'stole': w = most(other); s = `Was caught${one(w) ? ` by ${P(w.k)}` : ''} taking food from the store ${T()}${mostly(w, 'most often by')}`; break;
          case 'caught': w = most(other); s = `Caught ${one(w) ? P(w.k) : 'people'} taking food from the store ${T()}${mostly(w)}`; break;
          case 'blamed': { const wrong = L.filter((e) => e.d && e.d.false); at = most((e) => e.v); s = `Was named for food missing from the store ${T()}`; s += wrong.length === n ? (n > 1 ? ', every time wrongly' : ', wrongly') : wrong.length ? `, wrongly ${T(wrong)}` : n > 1 ? ', every time rightly' : ', rightly'; break; }
          case 'cleared': s = `Was cleared ${T()} when the truth came out about who had stolen`; break;
          case 'shown': s = `Was shown ${T()} to be the one who had stolen, when the truth came out`; break;
          case 'planned': s = `Marked out ground ${T()} to build on`; break;
          // (what was finished is said as the lines say it: "a field", "a hut". A field is not a building.)
          case 'built': {
            const by = new Map(); for (const e of L) { const m = / finished ((?:an?|the) [a-z ]+?) in /.exec(e.text), k = m ? m[1] : 'a building'; if (!by.has(k)) by.set(k, []); by.get(k).push(e); }
            const plural = (k) => k.replace(/^an? /, '').replace(/y$/, 'ie') + 's', withO = L.every((e) => / and (?:\d+|one) others? finished /.test(e.text)) ? ' with others' : '';
            const things = [...by].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1));
            if (things.length === 1) s = `Finished ${n === 1 || /^the /.test(things[0][0]) ? things[0][0] : plural(things[0][0])}${withO} ${T()}`;
            else s = `Finished building${withO} ${T()}: ${list(things.map(([k, a]) => (a.length === 1 || /^the /.test(k) ? k : `${t.num(a, kind)} ${plural(k)}`)))}`;
            break;
          }
          case 'sulked': s = L.every((e) => / walked off alone, sick at heart\.$/.test(e.text)) ? `Walked off alone, sick at heart, ${T()}` : `Went off alone ${T()}`; break;
          default: s = `${L[0].text} That happened ${T()}`;
        }
        if (since) s = !/^(Fought|Took|Saw|Carried|Brought|Passed|Was|Challenged|Caught|Marked|Finished|Walked|Went) /.test(s) ? `Since Year ${since}: ${s}` : `Since Year ${since}, ${s.charAt(0).toLowerCase()}${s.slice(1)}`;
        const wr = w && rec(w.k) ? { id: w.k, name: rec(w.k).name, n: w.L.length } : null, wh = at && vil(at.k) ? { v: at.k, name: V(at.k), n: at.L.length } : null;
        routine.push({ key, kind, n, ids: L.map((e) => e.id), text: `${s}.`, counts: t.counts, marks: t.marks, with: wr, where: wh, t0: L[0].t, t1: L[n - 1].t, first: label(L[0].t), last: label(L[n - 1].t), refs: refsOf(L) });
      }
      routine.sort((a, b) => b.n - a.n || (a.key < b.key ? -1 : 1));
      const tales = S.tales.filter((x) => x.truth && x.truth.hero === id).map((x) => ({ id: x.id, title: title(x), ev: x.ev || null, lost: !!x.lost }));
      return { id, since, name: r.name, family: r.family, sex: r.sex, epithet: r.epithet || '', dead: dead && !r.left, left: !!r.left, born: r.born, bornDate: r.born >= 0 ? label(r.born) : null, died: dead ? r.died : null, diedDate: dead ? label(r.died) : null, age: Math.floor(r.age), village: r.village, lines: mine.length, milestones: ms, routine, death, tales };
    });
  }

  // family(id): three generations round one person, from the people's own records of mother, father, spouse and children.
  //   { id, person, mother, father (a node or null: not on record), grandparents ([node + { through: 'mother' | 'father' }]),
  //     spouses ([node + { now (wed to them today, or at the person's own death), wed (the wedding line's id, or null) }]),
  //     siblings ([node + { half }]), children ([node + { other (the other parent's id), children: [node] }]),
  //     guardian (who took the person in), wards, people (how many others the tree holds) }
  //   a node: { id, name, family, sex, born, bornDate (null for those born before the first fire: the valley's calendar
  //             has no date for them, only their age), dead, left, died, year (the year they died, or left), age, village,
  //             place (its name), rel ('mother', 'wife', 'half-brother', 'grandson', ...) }
  // Children are everyone whose own record names the person as mother or father (so a child born after its father's
  // death is there, though his record of children stopped at his death).
  function node(id, rel, more) {
    const r = rec(id); if (!r) return null;
    const gone = !!r.dead;
    return { id, name: r.name, family: r.family, sex: r.sex, born: r.born, bornDate: r.born >= 0 ? label(r.born) : null, dead: gone && !r.left, left: !!r.left, died: gone ? r.died : null, year: gone ? calendarOf(r.died).year : null, age: Math.floor(r.age), village: r.village, place: V(r.village), rel, ...more };
  }
  const kidsOf = (wx, x) => { const r = rec(x), a = (wx.kids.get(x) || []).slice(); if (r) for (const k of r.kids || []) if (!a.includes(k) && rec(k)) a.push(k); return a.sort((p, q) => rec(p).born - rec(q).born || p - q); };
  const spousesOf = (wx, x) => {
    const r = rec(x), out = [], put = (q, wed) => { if (!q || q === x || !rec(q)) return; const o = out.find((s) => s.id === q); if (o) { if (wed) o.wed = wed; } else out.push({ id: q, wed: wed || null }); };
    for (const q of wx.late.get(x) || []) put(q);
    for (const i of wx.by.get(x) || []) { const e = IX.E[i]; if (e.type === 'wedding') put(e.who.find((q) => q !== x), e.id); }
    put(r.spouse);
    return out.map((s) => ({ ...s, now: r.spouse === s.id }));
  };
  function family(id) {
    const r = rec(id); if (!r) return null;
    return keep(`family:${id}`, () => {
      const wx = whoIndex(), seen = new Set(), N = (x, rel, more) => { const n = node(x, rel, more); if (n && x !== id) seen.add(x); return n; };
      const rel = (x, f, m, o) => { const q = rec(x); return q ? KIN(q, f, m, o) : o; };
      const mother = N(r.mother, 'mother'), father = N(r.father, 'father'), grandparents = [];
      for (const [p, through] of [[r.mother, 'mother'], [r.father, 'father']]) { const q = rec(p); if (!q) continue; for (const [g, w] of [[q.mother, 'grandmother'], [q.father, 'grandfather']]) { const n = N(g, w, { through }); if (n) grandparents.push(n); } }
      const spouses = spousesOf(wx, id).map((s) => N(s.id, rel(s.id, 'wife', 'husband', 'spouse'), { now: s.now, wed: s.wed }));
      const sibs = []; for (const p of [r.mother, r.father]) if (p) for (const k of kidsOf(wx, p)) if (k !== id && !sibs.includes(k)) sibs.push(k);
      const siblings = sibs.sort((p, q) => rec(p).born - rec(q).born || p - q).map((k) => { const q = rec(k), half = !(q.mother === r.mother && q.father === r.father); return N(k, `${half ? 'half-' : ''}${rel(k, 'sister', 'brother', 'sibling')}`, { half }); });
      const children = kidsOf(wx, id).map((k) => { const q = rec(k); return N(k, rel(k, 'daughter', 'son', 'child'), { other: (q.mother === id ? q.father : q.mother) || null, children: kidsOf(wx, k).map((g) => N(g, rel(g, 'granddaughter', 'grandson', 'grandchild'))) }); });
      const guardian = !r.dead && r.guardian ? N(r.guardian, 'guardian') : null, wards = (wx.wards.get(id) || []).map((k) => N(k, 'ward'));
      return { id, person: node(id, 'self'), mother, father, grandparents, spouses, siblings, children, guardian, wards, people: seen.size };
    });
  }
  // familyName(name): everyone who bore a family name, the eldest first, with how each is tied to the others.
  //   { name, n, living, dead, people: [node + { how (words), by ('birth' | 'arrival'), mother, father, spouse (ids, where they
  //     are on record) }], villages: [{ v, name, n }] (where the living are) }; null where nobody bore it
  // how: a child of whom ("daughter of Halin and Lowyn"), else whose wife or husband among the name's bearers, else that
  // they came to the valley with the name. A name can be a father's byname (a child of Uston Wolfsbane is a Wolfsbane).
  function familyName(name) {
    const wx = whoIndex(), ids = wx.names.get(name); if (!ids) return null;
    return keep(`name:${name}`, () => {
      const people = ids.map((x) => {
        const r = rec(x), m = rec(r.mother), f = rec(r.father), sp = spousesOf(wx, x).map((s) => s.id), mate = sp.map(rec).find((q) => q.family === name) || null;
        let how, by = 'arrival';
        if (m || f) { by = 'birth'; how = `${KIN(r, 'daughter', 'son', 'child')} of ${list([m, f].filter(Boolean).map((q) => q.name))}`; if (f && f.family !== name && f.epithet === name) how += `; the name is ${f.name}'s byname`; }
        else if (mate) how = `${KIN(r, 'wife', 'husband', 'spouse')} of ${mate.name}; came to the valley with the name`;
        else how = 'came to the valley with the name';
        return node(x, 'self', { how, by, mother: m ? m.id : null, father: f ? f.id : null, spouse: sp });
      });
      const at = new Map(); for (const p of people) if (!p.dead && !p.left) at.set(p.village, (at.get(p.village) || 0) + 1);
      return { name, n: people.length, living: people.filter((p) => !p.dead && !p.left).length, dead: people.filter((p) => p.dead).length, people, villages: [...at].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([v, n]) => ({ v, name: V(v), n })) };
    });
  }

  // village(id): a village's history (null: no such village).
  //   { id, name, parent, founded, heads, numbers, years, lines, dead, gone, daughters }
  //   founded   { t, date, by (the person the founding line names), from (the village they left, or null), id (the founding
  //               line), text (that line, word for word), led ({ id, text }: the line of the leaving before it, or null),
  //               why (the cause on record, as a story's why, or null), story (the founding as one story: the leaving and
  //               the first fire, its sentence the founding line; null where no line tells it), refs }
  //   heads     whom it looked to, in turn: { id, name, from, fromDate, to, toDate, still, died, ev (the line), text }
  //   numbers   { now, gives (what the record keeps, in words), rows ([day, heads]: every count on record, as kept),
  //               years: [{ year, first, last, low, high (head counts on record that year), births, deaths, arrivals (the
  //               lines' ids), left ([{ to, n, id }]: those who left to found another village, as that village's founding
  //               line counts them), text (one sentence; counts and marks account for its numbers) }] }
  //   years     its stories year by year, the newest year first: { year, lines (the village's lines written that year),
  //               stories }: the stories of the all-years listing that hold a line of this village, tidied a year at a
  //               time as the Chronicle tidies one (fold: a death under the outbreak it came of, a tale's spread under the
  //               thing it tells; lesser: the lesser quarrels in one closing story), each a copy with `here`, how many of
  //               the lines it stands for are this village's, and `own`, whether it is this village's story (its own
  //               village, or half its lines or more). Its own stories first, in each group the most worth first, a
  //               closing story last. A story stands under the year it began, though it run over the new year. Every
  //               line of the village is in exactly one.
  //   dead      who died of it: { id, name, family, t, date, cause, age, ev, grave ({ id, x, z } or null) }, oldest first
  //   gone      who walked out and did not come back; daughters: the villages founded from it: { id, name, t, date }
  const idsOf = (st) => (st.under && !st.bundle ? [...st.ids, ...st.under.flatMap(idsOf)] : st.ids);
  function village(vid) {
    const v = vil(vid); if (!v) return null;
    return keep(`village:${vid}`, () => {
      const all = stories('all'), ix = IX, E = ix.E, f = foundingOf(vid), fst = all.stories.find((st) => st.key === `founding:${vid}`) || null;
      const led = fst ? lines(fst).find((e) => e.type === 'exodus') || null : null;
      const founded = { t: f ? f.t : v.founded, date: label(f ? f.t : v.founded), by: f ? f.who[0] || null : null, from: v.parent || null, id: f ? f.id : null, text: f ? f.text : '', led: led ? { id: led.id, text: led.text } : null, why: fst ? fst.why : null, story: fst, refs: fst ? fst.refs : [`v${vid}`] };
      const heads = headsOf(vid).map((h) => { const r = rec(h.id), nm = h.name || 'They'; return { ...h, text: h.still ? `${v.name} has looked to ${nm} since ${h.fromDate}.` : h.to != null ? `${v.name} looked to ${nm} from ${h.fromDate} until ${h.died && r ? `${HIS(r)} death, ` : ''}${h.toDate}.` : `${v.name} looked to ${nm} from ${h.fromDate}.` }; });
      // its numbers: the head counts the world keeps (it counts once a day, and thins the older counts as the record grows,
      // so a year long past keeps a handful: a year's sentence says on which days its first and last kept counts were made),
      // the births, deaths and arrivals its lines tell of, and those who left it to found another village (that village's
      // founding line says how many: "Briris led 10 people out of Emberwick ...")
      const col = 2 + S.villages.indexOf(v), rows = []; for (const h of S.hist) if (h[col] != null) rows.push([h[0], h[col]]);
      const byYear = new Map(), yr = (y) => { if (!byYear.has(y)) byYear.set(y, { year: y, first: null, last: null, low: null, high: null, kept: 0, births: [], deaths: [], arrivals: [], left: [] }); return byYear.get(y); };
      // (the day a village is founded the world counts its heads before the founders have walked in: that count of none,
      // on or before the founding day, is no count of the village, and a year's sentence does not begin with it)
      const day0 = Math.floor(founded.t / DAY);
      for (const [d, n] of rows) { if (n === 0 && d <= day0) continue; const y = yr(Math.floor(d / YEARDAYS) + 1); y.kept++; if (y.first == null) { y.first = n; y.firstDay = d; } y.last = n; y.lastDay = d; y.low = y.low == null ? n : Math.min(y.low, n); y.high = y.high == null ? n : Math.max(y.high, n); }
      let mine = 0; const wrote = new Map();
      for (let i = 0; i < ix.n; i++) { const e = E[i]; if (e.v !== vid) continue; mine++; const y = calendarOf(e.t).year; wrote.set(y, (wrote.get(y) || 0) + 1); const k = e.type === 'birth' ? 'births' : e.type === 'death' ? 'deaths' : e.type === 'stranger' ? 'arrivals' : ''; if (k) yr(y)[k].push(e.id); }
      for (const u of S.villages) { if (u.parent !== vid) continue; const fu = foundingOf(u.id), m = fu ? / led (\d+) people out of /.exec(fu.text) : null; if (m) yr(calendarOf(fu.t).year).left.push({ to: u.id, n: +m[1], id: fu.id }); }
      for (const R of S.rim || []) { if (R.parent !== vid || !R.lit) continue; const ex = E[ix.at(R.went)]; if (ex) yr(calendarOf(R.lit).year).left.push({ to: null, rim: R.id, name: R.name, n: ex.who.length, id: R.ev }); }      // (build 65.1: and over the rim)
      const years = [...byYear.values()].sort((a, b) => a.year - b.year).map((y) => {
        const t = teller(), L = (ids) => ids.map((id) => E[ix.at(id)]), parts = [];
        if (y.first != null) { const on = (d) => label(d * DAY).replace(/^Year -?\d+, /, ''), a = on(y.firstDay), b = on(y.lastDay); t.marks.push({ n: y.first, what: 'heads', day: y.firstDay, on: a }, { n: y.last, what: 'heads', day: y.lastDay, on: b }); parts.push(y.firstDay === y.lastDay ? `${y.first} people at the one count kept, on ${a}` : `${y.first} people on ${a} and ${y.last} on ${b}`); }
        const b = y.births.length ? `${t.num(L(y.births), 'birth', '1')} ${y.births.length === 1 ? 'birth' : 'births'}` : '', d = y.deaths.length ? `${t.num(L(y.deaths), 'death', '1')} ${y.deaths.length === 1 ? 'death' : 'deaths'}` : '';
        if (b || d) parts.push([b, d].filter(Boolean).join(' and '));
        if (y.arrivals.length) parts.push(`strangers were taken in ${t.times(L(y.arrivals), 'stranger')}`);
        for (const x of y.left) { t.marks.push({ n: x.n, what: 'left', id: x.id, to: x.to }); parts.push(x.rim ? `${x.n} left over the rim to found ${x.name}` : `${x.n} left to found ${V(x.to)}`); }
        return { year: y.year, first: y.first, last: y.last, low: y.low, high: y.high, kept: y.kept, firstDay: y.firstDay ?? null, lastDay: y.lastDay ?? null, births: y.births, deaths: y.deaths, arrivals: y.arrivals, left: y.left, text: `Year ${y.year}: ${parts.join('; ') || 'nothing counted'}.`, counts: t.counts, marks: t.marks };
      });
      const numbers = { now: v.pop, gives: 'The older a year, the fewer of its head counts are still on record.', rows, years };
      const per = new Map(); for (const st of all.stories) { if (!st.villages.includes(vid)) continue; if (!per.has(st.year)) per.set(st.year, []); per.get(st.year).push(st); }
      const told = [...new Set([...per.keys(), ...wrote.keys()])].sort((a, b) => b - a).map((year) => {
        const tidy = lesser(rank(fold(per.get(year) || []))).map((st) => {
          let here = 0; for (const id of idsOf(st)) if (E[ix.at(id)].v === vid) here++;
          return { ...st, here, own: where(st).v === vid || here * 2 >= (st.all || st.n) };
        });
        tidy.sort((p, q) => (p.last ? 1 : 0) - (q.last ? 1 : 0) || (p.own ? 0 : 1) - (q.own ? 0 : 1) || byWorth(p, q));
        return { year, lines: wrote.get(year) || 0, stories: tidy };
      });
      const gr = new Map(); for (const g of S.graves) gr.set(g.who, g);
      const dead = [], gone = [];
      for (const k in S.dead) { const d = S.dead[k]; if (d.village !== vid) continue; const g = gr.get(d.id); (d.left ? gone : dead).push({ id: d.id, name: d.name, family: d.family, t: d.died, date: label(d.died), cause: d.left ? null : d.cause, age: Math.floor(d.age), ev: d.ev || null, grave: g ? { id: g.id, x: g.x, z: g.z } : null }); }
      dead.sort((a, b) => a.t - b.t || a.id - b.id); gone.sort((a, b) => a.t - b.t || a.id - b.id);
      const daughters = S.villages.filter((u) => u.parent === vid).map((u) => ({ id: u.id, name: u.name, t: u.founded, date: label(u.founded) }));
      // (its wars, build 33: each with the other village, when it began and ended and why, its raids each way, and its story)
      const wars = (S.wars || []).filter((w) => w.a === vid || w.b === vid).map((w) => { const st = all.stories.find((x) => x.key === `war:${w.id}`) || null, other = w.a === vid ? w.b : w.a, endE = w.endEv ? E[ix.at(w.endEv)] : null;
        return { id: w.id, with: other, withName: V(other), began: w.t, beganDate: label(w.t), ended: w.t1 || null, endedDate: w.t1 ? label(w.t1) : null, end: w.end || null, endText: endE ? endE.text : null, raided: w.raids[w.a === vid ? 0 : 1], raidedBy: w.raids[w.a === vid ? 1 : 0], key: `war:${w.id}`, text: st ? st.text : null }; });
      return { id: vid, name: v.name, parent: v.parent || null, founded, heads, numbers, years: told, lines: mine, dead, gone, daughters, wars };
    });
  }

  // pins(span, o): the places on the map where something happened in a span (any span stories() takes), gathered by story.
  //   { span, pins, clear, unplaced, stories, lines }
  //   a pin: { key, story (the story it stands for), kind, text (the story's sentence), ids (the story's lines at this
  //            place, oldest first), n, of (how many lines the story has in all), x, z, exact (the record gives this very
  //            spot; false: the record gives the story no spot, it is one village's, and the pin stands at that village's
  //            fire), v (the village its lines are of, or null; of a pin that is not exact, the village at whose fire it
  //            stands), place ({ id, name, named }: the named place it lies in, or null; named: the place had its name
  //            by the pin's last line, else it is "where Wolf Hollow now is"), t0, t1, date (of its last line), worth,
  //            rank (1 for the first), near (the key of the pin of more worth that it would crowd, or null), more (how
  //            many pins of less worth it stands in front of) }
  //   unplaced  the stories with no place to stand at: the record gives them no spot and they are of several villages, or
  //            of none (a tale that came new to three villages, a mild spell): { key, story, kind, text, ids, n, t0, t1,
  //            date, worth }, the most worth first. A map lists them; it does not pin them.
  // A story's lines within o.near (6) metres of each other are one pin; a story with lines at several places has a pin
  // at each, the place with the most lines first and each further place counting for less. Only stories with a line of
  // weight o.min (2) or more are pinned. The pins come most worth first, in two runs: first those that stand at least
  // o.gap (6) metres from every pin before them (`clear` of them: a map that shows the first twenty shows no two on top
  // of each other while clear is twenty or more), then the ones they crowd out, each naming the pin it is near.
  function pins(x, o = {}) {
    const gap = o.gap ?? 6, min = o.min ?? 2, R = o.near ?? 6, sp = spanOf(x);
    return keep(`pins:${sp.key}|${gap}|${min}|${R}`, () => {
      const res = stories(x), ix = IX, E = ix.E, out = [], unplaced = [];
      for (const st of res.stories) {
        if (st.w < min) continue;
        const cl = [];
        for (const id of st.ids) { const e = E[ix.at(id)]; if (e.x == null || e.z == null) continue; let c = cl.find((q) => apart(q, e) <= R); if (!c) cl.push(c = { x: e.x, z: e.z, L: [], exact: true }); c.L.push(e); }
        if (!cl.length) {
          const u = vil(where(st).v), L = lines(st), last = L[L.length - 1];
          if (!u) { unplaced.push({ key: st.key, story: st, kind: st.kind, text: st.text, ids: st.ids, n: st.n, t0: L[0].t, t1: last.t, date: label(last.t), worth: st.worth }); continue; }
          cl.push({ x: u.x, z: u.z, L, exact: false, v: u.id });
        }
        cl.sort((p, q) => q.L.length - p.L.length || q.L[q.L.length - 1].id - p.L[p.L.length - 1].id);
        cl.forEach((c, i) => {
          let v = c.v ?? null;
          if (v == null) { const vs = new Map(); for (const e of c.L) if (e.v != null) vs.set(e.v, (vs.get(e.v) || 0) + 1); let vn = 0; for (const [k, n] of vs) if (n > vn) { v = k; vn = n; } if (v == null) v = where(st).v; }
          const last = c.L[c.L.length - 1];
          let place = null, pd = Infinity; for (const p of S.places) { const d = apart(p, c); if (d < p.r && d < pd) { place = { id: p.id, name: p.name, named: p.t == null || last.t >= p.t }; pd = d; } }
          out.push({ key: `${st.key}@${i}`, story: st, kind: st.kind, text: st.text, ids: c.L.map((e) => e.id), n: c.L.length, of: st.n, x: c.x, z: c.z, exact: c.exact, v, place, t0: c.L[0].t, t1: last.t, date: label(last.t), worth: Math.round(st.worth / (1 + i) * 10) / 10, rank: 0, near: null, more: 0 });
        });
      }
      out.sort((p, q) => q.worth - p.worth || q.n - p.n || q.t1 - p.t1 || (p.key < q.key ? -1 : 1));
      unplaced.sort((p, q) => q.worth - p.worth || q.t1 - p.t1 || (p.key < q.key ? -1 : 1));
      const clear = [], crowded = [];
      for (const p of out) { const q = clear.find((c) => apart(c, p) < gap); if (q) { p.near = q.key; q.more++; crowded.push(p); } else clear.push(p); }
      const ranked = [...clear, ...crowded]; ranked.forEach((p, i) => { p.rank = i + 1; });
      return { span: res.span, pins: ranked, clear: clear.length, unplaced, stories: res.stories.length, lines: res.lines };
    });
  }
  // years(): the years on record, the oldest first: { year, from, to (hours), lines, now (the year it is) }.
  function years() {
    const ix = index(), E = ix.E, y1 = calendarOf(S.t).year, out = [];
    for (let y = 1; y <= y1; y++) out.push({ year: y, from: (y - 1) * YEAR, to: y * YEAR, lines: 0, now: y === y1 });
    for (let i = 0; i < ix.n; i++) { const y = calendarOf(E[i].t).year; if (y >= 1 && y <= y1) out[y - 1].lines++; }
    return out;
  }


  // ==== legends, tales, customs, and what to watch (build 32) ===================================================================
  // Four more questions, answered as the others are: by reading only, nothing until asked, each answer kept until a line
  // is written or the hour turns. A tale's words are the sim's own (o.taleText: how one way of telling it reads).
  const sayTale = (tale, ver, plain) => (o.taleText ? o.taleText(tale, ver, plain) : '');
  // the living who carry tales: one pass over the people, { tale id -> [[person, entry]] }
  const carried = () => { const m = new Map(); for (const p of S.people) { if (p.gone || S.dead[p.id] || !p.lore) continue; for (const k in p.lore) { const a = m.get(+k); if (a) a.push(p); else m.set(+k, [p]); } } return m; };
  const who2 = (id) => { const r = rec(id); return r ? { id, name: r.name } : null; };
  // the named place a spot lies in, and whether it had its name by hour t
  const placeOf = (x, z, t) => { let pl = null, pd = Infinity; for (const p of S.places) { const d = Math.hypot(p.x - x, p.z - z); if (d < p.r && d < pd) { pl = { id: p.id, name: p.name, named: p.t == null || t >= p.t }; pd = d; } } return pl; };
  const lineOf = (id) => { const ix = index(), j = id ? ix.at(id) : -1; return j >= 0 ? ix.E[j] : null; };
  const brief = (e) => (e ? { id: e.id, text: told(e), t: e.t, date: label(e.t), v: e.v, village: e.v != null && vil(e.v) ? V(e.v) : null } : null);

  // legend(id): one tale (null: no tale of that id).
  //   { id, title, kind, stage, stageWords, far, lost, lostDate, last (the last who knew a lost tale), hero ({ id, name } or
  //     null), named (who were named after it), t, date (when it began; null
  //     for a tale older than anyone living), came, cameDate (when an old tale came into the valley),
  //     truth   { text (what happened, in plain words), line (the line it began from: { id, text, t, date, v, village },
  //             or null), at ({ x, z } or null), place ({ id, name, named } or null), seen (how many saw it), alive (the
  //             ids of those of them who live) }
  //     ways    every way it has been told, in the order they were first told: { i, from (the way it was changed from;
  //             -1 for the first), depth, by ({ id, name } or null: nobody can say who), t, date (null where it is older
  //             than anyone can remember), why, motive (the reason in words), note (what was changed: "made it two, not
  //             one"), text (that way, in plain words), held (how many living tell it so), kids (the ways changed from
  //             it), no ({ by, t, date }: somebody who was there said it was not so) }
  //     told    { carriers, ways (how many ways are told today), top ({ i, n, text }: the way most tell it today, as it is
  //             told), villages ([{ v, name, n (who there carry it), of (who there are four or older), top, topN (the
  //             way most there tell it, and how many), stone (the way cut in stone there, or null), fire (how often it
  //             has been told at that fire) }]) }
  //     reached how it came to each village, the oldest first: { v, name, how ('here': it began there, its line is of
  //             that village; 'line': a line tells how it came; 'unknown': the Chronicle does not say), t, date, line
  //             ({ id, text, ... } or null), to, from ({ id, name }: who had it from whom, where the line says), n (who
  //             there carry it now) }
  //     lines   every line of the Chronicle that names the tale, oldest first: [{ id, type, text, t, date, v }] }
  function legend(id) {
    const tale = index().tales.get(+id); if (!tale) return null;
    return keep(`legend:${tale.id}`, () => {
      const ix = IX, E = ix.E, carriers = carried().get(tale.id) || [], held = new Map();
      for (const p of carriers) { const v = p.lore[tale.id][0]; held.set(v, (held.get(v) || 0) + 1); }
      const line = tale.far ? null : lineOf(tale.ev), at = line && line.x != null ? { x: line.x, z: line.z } : null;
      const alive = tale.seen.filter((x) => { const r = rec(x); return !!r && !r.dead; });
      const truth = { text: sayTale(tale, 0, true), line: brief(line), at, place: at ? placeOf(at.x, at.z, line.t) : null, seen: tale.seen.length, alive };
      const ways = tale.vers.map((w, i) => ({ i, from: i ? w.from : -1, depth: 0, by: w.by ? who2(w.by) : null, t: w.t, date: (i === 0 && tale.far) || w.why === 'old' ? null : label(w.t), why: w.why || '', motive: MOTIVE[w.why] || '', note: w.note || '', text: sayTale(tale, i, true), held: held.get(i) || 0, kids: [], no: w.no ? { by: who2(w.no[1]), t: w.no[0], date: label(w.no[0]) } : null }));
      for (const w of ways) if (w.from >= 0 && ways[w.from]) { ways[w.from].kids.push(w.i); w.depth = ways[w.from].depth + 1; }
      let top = null; for (const [i, n] of held) if (!top || n > top.n || (n === top.n && i < top.i)) top = { i, n };
      if (top) top.text = sayTale(tale, top.i, false);
      const byV = new Map(); for (const p of carriers) { if (!byV.has(p.village)) byV.set(p.village, new Map()); const m = byV.get(p.village), x = p.lore[tale.id][0]; m.set(x, (m.get(x) || 0) + 1); }
      const of = new Map(); for (const p of S.people) if (!p.gone && !S.dead[p.id] && p.age >= 4) of.set(p.village, (of.get(p.village) || 0) + 1);
      const villages = S.villages.filter((v) => byV.has(v.id)).map((v) => { const m = byV.get(v.id); let t0 = null; for (const [i, n] of m) if (!t0 || n > t0[1] || (n === t0[1] && i < t0[0])) t0 = [i, n]; const stone = tale.stone && tale.stone[v.id] != null ? tale.stone[v.id] : null; return { v: v.id, name: v.name, n: [...m.values()].reduce((a, b) => a + b, 0), of: of.get(v.id) || 0, top: t0[0], topN: t0[1], stone, fire: (tale.told && tale.told[v.id]) || 0 }; });
      // the lines that name it; how it came to each village: where it happened, then the first line that tells it reached a
      // village ("... has reached Sunby: Ama had it from Dalen.", "Rutha told ... in Emberwick. Nobody there had heard it before.")
      const lines = []; for (let i = 0; i < ix.n; i++) { const e = E[i]; if (e.d && e.d.tale === tale.id) lines.push({ id: e.id, type: e.type, text: e.text, t: e.t, date: label(e.t), v: e.v }); }
      const reached = [], has = new Set();
      if (line && line.v != null && vil(line.v)) { reached.push({ v: line.v, name: V(line.v), how: 'here', t: line.t, date: label(line.t), line: brief(line), to: null, from: null }); has.add(line.v); }
      for (const l of lines) {
        if (l.type !== 'tale' || l.v == null || has.has(l.v) || !vil(l.v)) continue; has.add(l.v);
        const e = lineOf(l.id), from = / had it from /.test(e.text) && e.who.length > 1 ? who2(e.who[1]) : who2(e.who[0]), to = / had it from /.test(e.text) ? who2(e.who[0]) : null;
        reached.push({ v: l.v, name: V(l.v), how: 'line', t: l.t, date: l.date, line: brief(e), to, from });
      }
      for (const v of villages) if (!has.has(v.v)) reached.push({ v: v.v, name: v.name, how: 'unknown', t: null, date: null, line: null, to: null, from: null });
      for (const r of reached) r.n = (villages.find((x) => x.v === r.v) || { n: 0 }).n;
      const hero = tale.truth.hero ? who2(tale.truth.hero) : null, named = [];
      for (const p of S.people) if (p.named === tale.id && !S.dead[p.id]) named.push(p.id); for (const k in S.dead) if (S.dead[k].named === tale.id) named.push(+k);
      return { id: tale.id, title: title(tale), kind: tale.kind, stage: tale.stage, stageWords: STAGE[tale.stage] || tale.stage, far: !!tale.far, lost: !!tale.lost, lostDate: tale.lost ? label(tale.lost) : null, last: tale.last ? who2(tale.last) : null, hero, named,
        t: tale.t, date: tale.far ? null : label(tale.t), came: tale.far ? tale.came ?? null : null, cameDate: tale.far && tale.came != null ? label(tale.came) : null,
        truth, ways, told: { carriers: carriers.length, ways: held.size, top, villages }, reached, lines };
    });
  }

  // tales(): every tale, the newest first, and the tales that tell nearly the same thing gathered.
  //   { tales: [{ id, title, kind, stage, stageWords, t, date, far, lost, lostDate, carriers, ways, group (its key, or null) }],
  //     groups: [{ key, title (the words for them all: "The gifts to Sunby"), n, ids (the newest first), t (the newest's) }] }
  // Near-identical: the same kind of deed about the same thing (food carried to the same village, the same kind of death,
  // thefts blamed on others that one person did), two or more of them. A tale from over the hills stands alone.
  const GROUP = {
    gift: (x) => `The gifts to ${x}`, death: (x) => `Those who ${x.replace(/^was /, 'were ')}`, wolfkill: () => 'Those who stood against the wolves', starfall: () => 'The fallen stars',
    wronged: (x) => (x && x !== 'another' ? `Blamed for what ${x} took` : 'Blamed for what others took'), rescue: () => 'Those carried out of the flames', healing: () => 'The nights sat with the sick',
    winter: (x) => `The hungry winters of ${x}`, fire: () => 'The great fires', pest: (x) => cap(x), carving: () => 'The carvings',
  };
  function tales() {
    return keep('tales', () => {
      const car = carried(), rows = [], by = new Map();
      for (const t of S.tales) {
        const c = car.get(t.id) || [], ways = new Set(c.map((p) => p.lore[t.id][0])).size;
        const key = !t.far && GROUP[t.kind] ? `${t.kind}|${t.kind === 'wolfkill' || t.kind === 'starfall' || t.kind === 'rescue' || t.kind === 'healing' || t.kind === 'fire' || t.kind === 'carving' ? '' : t.truth.x}` : null;
        const row = { id: t.id, title: title(t), kind: t.kind, stage: t.stage, stageWords: STAGE[t.stage] || t.stage, t: t.t, date: t.far ? null : label(t.t), far: !!t.far, lost: !!t.lost, lostDate: t.lost ? label(t.lost) : null, carriers: c.length, ways, group: key };
        rows.push(row); if (key) { if (!by.has(key)) by.set(key, []); by.get(key).push(row); }
      }
      rows.sort((a, b) => b.t - a.t || b.id - a.id);
      const groups = [];
      for (const [key, a] of by) {
        if (a.length < 2) { for (const r of a) r.group = null; continue; }
        a.sort((p, q) => q.t - p.t || q.id - p.id); const [kind, x] = key.split('|');
        groups.push({ key, kind, title: GROUP[kind](x), n: a.length, ids: a.map((r) => r.id), t: a[0].t });
      }
      groups.sort((a, b) => b.t - a.t || (a.key < b.key ? -1 : 1));
      return { tales: rows, groups };
    });
  }

  // customs(): one row for each custom, saying, taboo or belief, however many villages keep it, the oldest first.
  //   { key, k, what ('a festival', 'a saying', ...), name, text (what it is, as the village keeps it), began ({ v, name,
  //     t, date, line ({ id, text, ... }: the line written as it began there) }), why ({ id, text, t, date }: what that
  //     line was written for, or null), tale ({ id, title }: the tale it grew out of, or null), keep ([{ v, name, t, date,
  //     how ('began': it began there; 'founders': the village had it from those who founded it, who brought it from the
  //     village they left; 'own': it began there on its own later; 'unknown': the Chronicle does not say), line }]: the
  //     villages that keep it now, where it began first), gone (villages that kept it and are empty now) }
  // The same custom: a festival of one name for one tale, a saying of one lesson, a belief of one kind, a taboo on one
  // thing at one place, or one of the village's other ways (the night watch, a sapling for every child).
  const WHAT = { festival: 'a festival', saying: 'a saying', belief: 'a belief', taboo: 'a taboo', watch: 'a custom', plant: 'a custom' };
  function customs() {
    return keep('customs', () => {
      const ix = index(), E = ix.E, at = new Map();
      for (let i = 0; i < ix.n; i++) { const e = E[i]; if ((e.type === 'custom' || e.type === 'belief') && e.v != null) { const k = `${e.v}@${e.t}`; if (!at.has(k)) at.set(k, e); } }
      const ident = (c) => (c.k === 'festival' ? `festival:${c.name}:${c.tale}` : c.k === 'saying' ? `saying:${c.m}` : c.k === 'belief' ? `belief:${c.b}` : c.k === 'taboo' ? `taboo:${c.what}:${Math.round(c.x)}:${Math.round(c.z)}` : c.k);
      const rows = new Map();
      for (const v of S.villages) for (const c of v.customs) {
        const key = ident(c); let r = rows.get(key); if (!r) rows.set(key, r = { key, k: c.k, what: WHAT[c.k] || 'a custom', name: c.name || '', text: o.customSaid ? o.customSaid(c) : c.text, tale: c.tale ? (ix.tales.get(c.tale) ? { id: c.tale, title: title(ix.tales.get(c.tale)) } : null) : null, all: [] });
        r.all.push({ v: v.id, name: v.name, pop: v.pop, founded: v.founded, t: c.since, date: label(c.since), line: brief(at.get(`${v.id}@${c.since}`) || null) });
      }
      const out = [];
      for (const r of rows.values()) {
        r.all.sort((a, b) => a.t - b.t || a.v - b.v);
        const first = r.all.find((x) => x.line) || r.all[0], src = first.line ? lineOf(first.line.id) : null, c0 = src && src.because.length ? lineOf(src.because[0]) : null;
        for (const x of r.all) x.how = x === first ? 'began' : x.line ? 'own' : x.t < x.founded ? 'founders' : 'unknown';
        out.push({ key: r.key, k: r.k, what: r.what, name: r.name, text: r.text, tale: r.tale, began: { v: first.v, name: first.name, t: first.t, date: first.date, line: first.line }, why: c0 ? { id: c0.id, text: SICK.has(c0.type) && c0.d && c0.d.why ? c0.d.why : c0.text, t: c0.t, date: label(c0.t) } : null,
          keep: r.all.filter((x) => x.pop > 0).map(({ v, name, t, date, how, line }) => ({ v, name, t, date, how, line })), gone: r.all.filter((x) => !(x.pop > 0)).map(({ v, name }) => ({ v, name })) });
      }
      return out.sort((a, b) => a.began.t - b.began.t || (a.key < b.key ? -1 : 1));
    });
  }

  // watch(o): what is most worth watching now, the most first. o.from: the hour from which the stories count, or o.hours:
  // how many hours back (1, unless said); taken back to its whole hour. Two kinds of thing: a tale being told at a fire
  // this minute, and each story of the lines written since then (a fight, a birth, a raid, a fire), ranked by its worth
  // as the Chronicle ranks it, and the less the older it is: worth / (1 + hours since its last line). A telling counts as a story worth 40, and 2 more for each
  // who sat down to it.
  //   [{ key, kind ('telling' or the story's kind), text (one sentence: "Haris is telling The First-Born of Millwick",
  //      or the story's own), who (the person it is about: the teller, or the first the story names), at ({ x, z }: where,
  //      or null for a teller, who is where they sit), v (the village), worth, score, t, until (a telling: the hour it
  //      ends), lead (a story: the line to open) }]
  function watch(w = {}) {
    const from = Math.floor(w.from ?? S.t - (w.hours ?? 1)), out = [], ix = index();      // (from the hour: a listing kept for an hour)
    for (const v of S.villages) {
      const tg = v.telling; if (!tg || !(tg.until > S.t)) continue;
      const p = ix.folk.get(tg.by), tale = ix.tales.get(tg.tale); if (!p || p.gone || !tale) continue;
      let n = 0; for (const q of S.people) if (!q.gone && q.task && q.task.k === 'listen' && q.task.held === p.id) n++;
      const worth = 40 + 2 * n;
      // (build 69) told under the settlement's great roof: said so, and the weather it is out of while that weather holds
      const rb = tg.in && p.in === tg.in ? S.buildings.find((x) => x.id === tg.in) : null, ind = rb && o.indoors ? o.indoors(v) : null, RW = { hall: 'hall', loft: 'net loft', barn: 'shearing barn' };
      if (rb && RW[rb.kind]) out.push({ key: `telling:${v.id}:${tg.t}`, kind: 'telling', text: `${p.name} is telling ${title(tale)} in the ${RW[rb.kind]}${ind ? `, ${ind.out}` : ''}`, who: p.id, tale: tale.id, at: { x: rb.x + rb.w / 2, z: rb.z + rb.d / 2 }, v: v.id, worth, score: worth, t: tg.t, until: tg.until, lead: null });
      else
      out.push({ key: `telling:${v.id}:${tg.t}`, kind: 'telling', text: `${p.name} is telling ${title(tale)}`, who: p.id, tale: tale.id, at: null, v: v.id, worth, score: worth, t: tg.t, until: tg.until, lead: null });
    }
    // (build 65) a work being put at the fire this minute, and a work being dedicated at dusk
    for (const v of S.villages) {
      const tg = v.telling;
      if (tg && tg.debate && tg.until > S.t) { const p = ix.folk.get(tg.by); if (p && !p.gone) { let n = 0; for (const q of S.people) if (!q.gone && q.task && q.task.k === 'listen' && q.task.held === p.id) n++; const worth = 45 + 2 * n, W0 = { granary: 'a granary', smokehouse: 'a smokehouse', fold: 'a hay barn and fold', hall: 'a hall', loft: 'a net loft', barn: 'a shearing barn' }[tg.debate];
        out.push({ key: `debatenow:${v.id}:${tg.t}`, kind: 'debate', text: `${p.name} is putting ${W0} to ${v.name} at the fire`, who: p.id, at: null, v: v.id, worth, score: worth, t: tg.t, until: tg.until, lead: null }); } }
      // (build 69) a team on the ropes this minute, at a second work: how many, and at what
      { const b = v.wk ? S.buildings.find((x) => x.id === v.wk) : null, st = b && b.prog < 1 && !b.gave && b.common && b.common.team ? stepsOf(b)[b.step] : null;
        if (st && (st[3] === 'haul' || st[3] === 'heave')) { const on = S.people.filter((q) => !q.gone && q.task && q.task.k === 'build' && q.task.j === b.id && q.task.steps[q.task.i] && q.task.steps[q.task.i][0] === 'do' && q.task.steps[q.task.i][2] === st[3]);
          if (on.length) out.push({ key: `ropesnow:${b.id}:${b.step}`, kind: 'raising', text: `${on.length === 1 ? `${on[0].name} is` : `${cap(num(on.length))} are`} ${st[3] === 'haul' ? (b.kind === 'mootring' ? 'dragging great stones on ropes for' : 'dragging great timbers on ropes for') : (b.kind === 'mootring' ? 'heaving the great stones upright at' : 'heaving the great timbers up on ropes at')} the ${{ hall: 'hall', loft: 'net loft', barn: 'shearing barn', palisade: 'palisade', mootring: 'moot ring' }[b.kind] || 'work'} at ${v.name}`, who: on[0].id, at: { x: b.x + b.w / 2, z: b.z + b.d + 1.5 }, v: v.id, worth: 48 + on.length, score: 48 + on.length, t: S.t, until: S.t + 0.1, lead: null }); } }
      const g = v.gather; if (g && g.kind === 'raising' && g.at <= S.t + 0.5 && g.until > S.t) { const b = S.buildings.find((x) => x.id === g.work); if (b) { const worth = 50, W0 = { granary: 'granary', smokehouse: 'smokehouse', fold: 'hay barn', hall: 'hall', loft: 'net loft', barn: 'shearing barn', cellar: 'stone cellar', mootring: 'moot ring' }[b.kind];
        out.push({ key: `raisingnow:${v.id}:${g.at}`, kind: 'raising', text: `${v.name} is gathered to dedicate its ${W0}`, who: b.common && b.common.rite ? b.common.rite : 0, at: { x: b.x + b.w / 2, z: b.z + b.d / 2 }, v: v.id, worth, score: worth, t: g.at, until: g.until, lead: null }); } }
    }
    if (o.watchMore) o.watchMore(out);                                     // (build 71: a moot, a market, the gate: moot.js)
    // (build 60) out past the rim now: a scouting trip on the land, and a logging camp with its cutters
    if (S.far) {
      for (const t of S.trips || []) {
        if (t.kind !== 'far' || t.st !== 'fout') continue;
        const by = t.by.map((id) => ix.folk.get(id)).filter((q) => q && !q.gone && !q.lost && q.far), v = S.villages.find((u) => u.id === t.v); if (!by.length || !v) continue;
        const asleep = by.every((q) => q.asleep), tented = asleep && by.every((q) => (S.far.tents || []).some((tn) => tn.by === q.id && !tn.fell)), worth = 30;
        out.push({ key: `farnow:${t.id}`, kind: 'scouting', text: `${list(by.map((q) => q.name))} ${by.length > 1 ? 'are' : 'is'} scouting past the rim to the ${t.side} of ${v.name}${asleep ? (tented ? ', asleep in a tent' : ', asleep by a fire') : ', looking at the land'}`, who: by[0].id, at: { x: by[0].x, z: by[0].z }, v: v.id, worth, score: worth, t: S.t, until: null, lead: null });
      }
      for (const cm of S.far.camps || []) {
        if (cm.shut) continue; const v = S.villages.find((u) => u.id === cm.v); if (!v) continue;
        const on = S.people.filter((q) => !q.gone && q.camp === cm.id && q.far), worth = 24; if (!on.length) continue;
        out.push({ key: `campnow:${cm.id}`, kind: 'camp', text: `${list(on.map((q) => q.name))} ${on.length > 1 ? 'are' : 'is'} at the logging camp of ${v.name} past the rim, with ${Math.floor(cm.logs)} ${Math.floor(cm.logs) === 1 ? 'log' : 'logs'} stacked`, who: on[0].id, at: { x: cm.x, z: cm.z }, v: v.id, worth, score: worth, t: S.t, until: null, lead: null });
      }
    }
    if (from < S.t) for (const st of stories({ from, words: 'just now' }).stories) {
      const living = st.who.find((x) => { const q = ix.folk.get(x); return !!q && !q.gone && !S.dead[x]; }) ?? null;
      if (!st.at && living == null) continue;
      const score = Math.round(st.worth / (1 + Math.max(0, S.t - st.t1)) * 10) / 10;
      out.push({ key: st.key, kind: st.kind, text: st.text.replace(/\.$/, ''), who: living, at: st.at ? { x: st.at.x, z: st.at.z } : null, v: st.villages[0] ?? null, worth: st.worth, score, t: st.t1, until: null, lead: st.lead });
    }
    return out.sort((a, b) => b.score - a.score || b.t - a.t || (a.key < b.key ? -1 : 1));
  }

  // ==== the Annals (build 48) =================================================================================================
  // One line a year, each opening into that year's stories. A year's line is named for what stood out in it, from the
  // year's own lines counted (and the dead's own records, for what they died of): never from anything else. Once a year
  // is two years gone the sim seals it (lore.js seal): its record (annal(y), below) is kept in S.annals, and its lines
  // leave the living world. A sealed year is read from its record; a year still on record is worked out the same way.
  //   annal(y, before)  one year's record: { y, name, n (the how-manyeth year of that name), k (what it is named for),
  //                     says (one sentence of what it was), why (the reason for the name, in words), also (other marks the
  //                     year passed), f (the counts behind them: lines, born, died, wed, raids, famines, fights, built,
  //                     hunger, cold, ill {kind: deaths}, wars [[a, b]], founded [names], star), top (its stories of most
  //                     worth, at most eight, each in words: { key, kind, text, t0, t1, n, v [names], who [[id, name]],
  //                     why (its cause in words, or ''), worth }) }. before: the records of the years before it (for n).
  //   annals()          every year from the first: the sealed ones as kept, the rest worked out now ({ ...record, sealed,
  //                     now (the year it is: so far) }), the oldest first
  // The marks a year must pass to be named for a thing (test/honest.mjs holds every name to them):
  //   founded: a village founded that year; star: a star fell; raiding: 12 raids or more (or a war begun: "the year A and B
  //   went to war"); ill: 2 or more died of one sickness; hungry: 2 or more died of hunger, or a village went hungry 3
  //   times or more; cold: 2 or more died of the cold; mourning: 6 deaths or more; weddings: 3 or more; births: 6 or more;
  //   quarrels: 40 fights or more (not in a war); building: 6 buildings finished or more. With none passed: "a quiet year"
  //   if no more than 2 died and there was no raid and no hunger, else "an ordinary year".
  const ORDW = ['', '', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
  const nth = (n) => ORDW[n] || ordinal(n);
  const AGAIN = new Set(['raiding', 'ill', 'hungry', 'cold', 'mourning', 'weddings', 'births', 'quarrels', 'building']);
  const deathKind = (cause) => { if (cause === 'of hunger') return 'hunger'; if (cause === 'of the cold') return 'cold'; for (const k in ILL) if (cause === `of ${ILL[k].name}`) return `ill:${k}`; return 'other'; };
  function yearLines(y) {
    const ix = index(), E = ix.E, from = (y - 1) * YEAR, to = y * YEAR;
    let a = 0, b = ix.n; while (a < b) { const m = (a + b) >> 1; if (E[m].t < from) a = m + 1; else b = m; } const lo = a;
    b = ix.n; while (a < b) { const m = (a + b) >> 1; if (E[m].t < to) a = m + 1; else b = m; }
    return E.slice(lo, a);
  }
  // the counts of a year, from its lines (exported for the tests: honest.mjs counts them again from the raw lines)
  function yearFacts(L) {
    const f = { lines: L.length, born: 0, died: 0, wed: 0, raids: 0, famines: 0, fights: 0, built: 0, hunger: 0, cold: 0, ill: {}, wars: [], founded: [], star: 0 };
    for (const e of L) {
      switch (e.type) {
        case 'birth': f.born++; break;
        case 'death': { f.died++; const k = deathKind(rec(e.who[0])?.cause || ''); if (k === 'hunger') f.hunger++; else if (k === 'cold') f.cold++; else if (k.startsWith('ill:')) f.ill[k.slice(4)] = (f.ill[k.slice(4)] || 0) + 1; break; }
        case 'wedding': f.wed++; break;
        case 'raid': f.raids++; break;
        case 'famine': f.famines++; break;
        case 'brawl': if (!(e.d && e.d.war)) f.fights++; break;
        case 'built': f.built++; break;
        case 'war': if (e.d && e.d.b != null) f.wars.push([V(e.v), V(e.d.b)]); break;
        case 'founding': if (e.v != null) f.founded.push(V(e.v)); break;
        case 'starfall': f.star++; break;
        case 'standing': if (e.d && e.d.work && e.v != null) (f.raised || (f.raised = [])).push([V(e.v), e.d.work]); break;      // (build 65: a first work raised)
      }
    }
    return f;
  }
  // what a year passed, each with its worth for choosing the name, its name, what it says and why
  function yearMarks(f) {
    const out = [], add = (k, worth, name, says) => out.push({ k, worth, name, says });
    if (f.founded.length) add('founded', 100 + f.founded.length, `the year ${list(f.founded)} ${f.founded.length > 1 ? 'were' : 'was'} founded`, `${list(f.founded)} ${f.founded.length > 1 ? 'were' : 'was'} founded`);
    // (build 65) a settlement's first work raised: "the year Emberwick raised its granary"
    if (f.raised && f.raised.length) { const [v, w] = f.raised[0], word = { granary: 'granary', smokehouse: 'smokehouse', fold: 'hay barn', hall: 'hall', loft: 'net loft', barn: 'shearing barn', cellar: 'stone cellar', mootring: 'moot ring' }[w] || 'first work'; add('raised', 95, `the year ${v} raised its ${word}`, f.raised.length > 1 ? `${list(f.raised.map(([u, x]) => `${u} its ${{ granary: 'granary', smokehouse: 'smokehouse', fold: 'hay barn', hall: 'hall', loft: 'net loft', barn: 'shearing barn', cellar: 'stone cellar', mootring: 'moot ring' }[x] || 'first work'}`))} were raised` : `${v} raised its ${word}`); }
    if (f.star) add('star', 90, f.star > 1 ? 'the year the stars fell' : 'the year the star fell', f.star > 1 ? `${f.star} stars fell` : 'a star fell');
    if (f.raids >= 12 || f.wars.length) add(f.raids >= 12 ? 'raiding' : 'war', 70 + Math.min(30, f.raids / 10), f.raids >= 12 ? 'the raiding year' : `the year ${f.wars[0][0]} and ${f.wars[0][1]} went to war`,
      `${f.raids === 1 ? 'one raid' : `${f.raids} raids`} on a neighbour's store${f.wars.length ? `; ${list(f.wars.map(([a, b]) => `${a} and ${b}`))} went to war` : ''}`);
    let ik = null; for (const k in f.ill) if (f.ill[k] >= 2 && (!ik || f.ill[k] > f.ill[ik])) ik = k;
    if (ik) add('ill', 50 + 10 * f.ill[ik], `the year of ${ILL[ik]?.name ?? 'the sickness'}`, `${f.ill[ik]} died of ${ILL[ik]?.name ?? 'a sickness'}`);
    if (f.hunger >= 2 || f.famines >= 3) add('hungry', f.hunger >= 2 ? 50 + 10 * f.hunger : 30 + 2 * f.famines, 'the hungry year',
      [f.famines ? `a settlement went hungry ${f.famines === 1 ? 'once' : f.famines === 2 ? 'twice' : `${f.famines} times`}` : '', f.hunger ? `${f.hunger} died of hunger` : ''].filter(Boolean).join(', and '));
    if (f.cold >= 2) add('cold', 45 + 10 * f.cold, 'the cold year', `${f.cold} died of the cold`);
    if (f.died >= 6) add('mourning', 25 + 3 * f.died, 'the year of mourning', `${f.died} died`);
    if (f.wed >= 3) add('weddings', 20 + 4 * f.wed, 'the year of weddings', `${f.wed} couples were wed`);
    if (f.born >= 6) add('births', 15 + 2 * f.born, 'the year of many births', `${f.born} children were born`);
    if (f.fights >= 40) add('quarrels', 10 + f.fights / 10, 'the year of quarrels', `${f.fights} fights`);
    if (f.built >= 6) add('building', 12 + f.built, 'the building year', `${f.built} buildings were finished`);
    return out.sort((a, b) => b.worth - a.worth);
  }
  // (a story as a sealed year keeps it: in words, with the names of those it was about)
  const keptStory = (st) => ({ key: st.key, kind: st.kind, text: st.text, t0: st.t0, t1: st.t1, n: st.n, v: (st.villages || []).map(V), who: (st.who || []).slice(0, 4).map((id) => [id, P(id) || 'someone']), why: st.why && st.why.text ? st.why.text : '', worth: st.worth });
  function annal(y, before = S.annals || []) {
    const L = yearLines(y), f = yearFacts(L), M = yearMarks(f), top = M[0] || null, quiet = f.died <= 2 && !f.raids && !f.famines;
    const base = top ? top.name : quiet ? 'a quiet year' : 'an ordinary year', k = top ? top.k : quiet ? 'quiet' : 'ordinary';
    // (a name the valley has had before is counted: "the second hungry year"; a founding, a war, a star, a quiet or an
    // ordinary year are not)
    let n = 1; if (AGAIN.has(k)) for (const a of before) if (a.y < y && a.base === base) n++;
    const name = n > 1 ? `the ${nth(n)} ${base.slice(4)}` : base;
    const life = `${f.born === 1 ? 'One child was born' : `${f.born || 'No'} children were born`} and ${f.died === 1 ? 'one died' : `${f.died || 'none'} died`}`;
    const says = `${top ? `${cap(top.says)}. ` : ''}${life}.`;
    const why = top ? `Named for what stood out most that year: ${top.says}.` : quiet ? `Nothing passed the marks a year is named for, and no more than two died, with no raid and no hunger.` : `Nothing passed the marks a year is named for.`;
    const sts = L.length ? rank(stories({ year: y }).stories).slice(0, 8).map(keptStory) : [];
    return { y, name, base, n, k, says, why, also: M.slice(1, 3).map((m) => m.says), f, top: sts };
  }
  function annals() {
    return keep('annals', () => {
      const A = S.annals || [], y1 = calendarOf(S.t).year, out = A.map((a) => ({ ...a, sealed: true, now: false }));
      for (let y = A.length ? A[A.length - 1].y + 1 : 1; y <= y1; y++) out.push({ ...annal(y, out), sealed: false, now: y === y1 });
      return out;
    });
  }
  // the year sealed records reach to (0: none sealed), and the first hour still on record in the living world
  const sealedTo = () => { const A = S.annals; return A && A.length ? A[A.length - 1].y : 0; };

  // ==== courtship (build 34) ==================================================================================================
  // courting(id): the courtship somebody is in today, read from the record (S.courts) and its line, or null:
  //   { id, with (the other's id), name, since (the hour it began), date, why (what they came to like each other over: its
  //     line's words, after the colon), walks (how often they have walked out together), last (the hour of the last walk,
  //     or null), promised (the two are to be wed), ev (its line) }
  function courting(id) {
    const ix = index(), p = ix.folk.get(id); if (!p || p.gone || !p.court) return null;
    const c = ix.courts.get(p.court); if (!c || c.t1 || (c.a !== id && c.b !== id)) return null;
    const q = c.a === id ? c.b : c.a, j = ix.at(c.ev), e = j >= 0 ? ix.E[j] : null;
    return { id: c.id, with: q, name: P(q), since: c.t, date: label(c.t), why: e ? e.text.slice(e.text.indexOf(': ') + 2, -1) : '', walks: c.walks, last: c.walks ? c.last : null, promised: !!p.betrothed && p.betrothed === q, ev: c.ev };
  }

  // ---- what brought a story about, told as a little story (build 49) -----------------------------------------------------
  // cause(story) -> { lines: [{ text, t, date, id, from }], nature, none }: a few short sentences, the nearest first and
  // the oldest last, each made only from what the sim kept as it happened (from: what each rests on, for the checker:
  // 'set' and 'bad' a fight's d.set and d.bad, 'first' the pair's first fight on record, 'sick' a line of a sickness's
  // true chain (C.sickBecause), 'foul' why the water was foul, 'knew' that nobody knew, 'wed' the parents' wedding, 'court' the two walking out, 'plan'
  // a building's plan, whose own line says why it was marked out, 'why'
  // the story's cause of another kind and 'back' that line's own). nature: nothing caused it but the world's own turning
  // (the weather, the seasons, the land bearing, beasts coming and going, a birth, a death of old age); none: the line for a
  // story with no cause on record ('No one knows why.', or a plain line of a few kinds: traders, strangers, the wood cut).
  const NATURE = new Set(['bounty', 'frost', 'storm', 'drought', 'rain', 'season', 'ripe', 'lamb', 'blight', 'harvest', 'age', 'cull', 'starfall', 'wolves', 'plenty', 'birth']);
  const DARKW = {
    grief: (n, e) => { const d = e && e.type === 'death' ? P(e.who[0]) : null; return `${n} was grieving${d ? ` for ${d}` : ''}`; },
    accused: (n) => `${n} had been blamed for food taken from the store`, hurt: (n) => `${n} was hurting from a wound`, sick: (n) => `${n} was ill`,
    shamed: (n, e) => (e && e.type === 'theft' ? `${n} had been shamed, caught taking food from the store` : `${n} had been shamed`), slighted: (n) => `${n} had been made little of at a telling`,
    unburied: (n) => `${n} was troubled: the dead lay unburied`, hungry: (n, e) => (e && e.type === 'famine' ? `the store was empty and ${n} was hungry` : `${n} was hungry`),
    cold: (n) => `${n} was cold to the bone`, thirsty: (n) => `${n} was parched`, tired: (n) => `${n} was worn out`, lonely: (n) => `${n} had had nobody to talk to`,
  };
  const AT = { f: ' at the fire', w: ' at their work', t: ' at a telling' };
  const NONE = { trader: 'Traders come over the hills when they will.', stranger: 'No one knows what brought them out of the wild.', scarcity: 'Every fire and every roof takes wood.',
    hastened: 'A hand from outside the valley sped it: a power, called by one of those watching.', blessed: 'A hand from outside the valley laid it on them: a power, called by one of those watching.' };      // (build 58)
  const lineAt = (id) => { if (!id) return null; const ix = index(), j = ix.at(id); return j >= 0 ? ix.E[j] : null; };
  const taleName = (id) => { const t = id ? index().tales.get(id) : null; return t ? title(t) : 'a tale'; };
  // where bad blood began, as a clause ("they had words at the fire"), from a record kept as like() kept it: [whose, hour,
  // how, line, more], between a and b
  function badSince(bad, a, b) {
    const [w, , how, line, more] = bad, X = P(w) || 'one', Y = P(w === a ? b : a) || 'the other', l = lineAt(line);
    return how === 'words' ? `they had words${AT[more] || ''}` : how === 'blows' ? 'they first came to blows' : how === 'tale' ? `they argued over how ${taleName(more)} goes`
      : how === 'boast' ? `${Y} told ${taleName(more)} to look the better for it` : how === 'grudge' ? `${Y} told ${taleName(more)} out of a grudge`
        : how === 'slight' ? `${Y} made little of ${X} in a telling of ${taleName(more)}` : how === 'blame' ? `word went round that ${Y} had taken food from the store`
          : how === 'thief' ? (l && l.type === 'truth' ? `the truth came out that ${Y} had stolen from the store` : `${Y} was caught taking food from the store`)
            : how === 'side' ? `${X} took ${P(more) || 'another'}'s side in a fight with ${Y}` : how === 'badmouth' ? `${P(more) || 'someone'} spoke ill of ${Y} to ${X}`
              : how === 'heard' ? `${X} heard ${Y} speak ill of ${person(w)?.sex === 'f' ? 'her' : 'him'}` : how === 'caught' ? `${Y} heard ${X} speak ill of ${person(w === a ? b : a)?.sex === 'f' ? 'her' : 'him'}` : '';
  }
  // (build 51) grudges(id): the grudges somebody holds now (their regard for another under -0.3), the worst first:
  //   { with, name, a (the regard), since (the hour the bad blood began, as like() kept it, or null), date, began (a clause:
  //     "they had words at the fire"), trend ('cooling', 'worse' or 'holds'), how (what last moved it, a clause), at (its
  //     hour), text (the sentences: "Tynna has held a grudge against Faya since Year 3, Spring 12, when they had words at the
  //     fire." and "It is cooling: Ery made peace between them at the fire, Year 4, Summer 2.") }
  // What moved it last is the last of the regard's own record (rel.gWhy, kept as it happened), within thirty days; with
  // nothing since and ten days and more gone by without trouble (rel.tr) it is cooling with time; else it holds.
  const GR = -0.3, QUIET = 10 * DAY, RECENT = 30 * DAY;
  function moved(g, p, q) {
    const [, how, line, sign, more] = g, P0 = p.name, Q0 = q.name, M = P(more) || 'someone', he = (x) => (x.sex === 'f' ? 'she' : 'he'), him = (x) => (x.sex === 'f' ? 'her' : 'him');
    switch (how) {
      case 'peace': return `${M} made peace between them at the fire`;
      case 'sorry': return `${Q0} said sorry for their fight, and ${P0} took it`;
      case 'forgiven': return `${P0} said sorry for their fight, and ${Q0} took it`;
      case 'moot': return `${Q0} said sorry before the moot, and ${P0} took it`;
      case 'mooted': return `${P0} said sorry before the moot, and ${Q0} took it`;
      // (build 72: a gift to mend it, or a word of sorry for how it began: fireside.js)
      case 'gift': return `${Q0} brought ${P0} a gift of berries to mend it, and ${P0} took them`;
      case 'gifted': return `${P0} brought ${Q0} a gift of berries to mend it, and ${Q0} took them`;
      case 'pardon': return `${Q0} said sorry for how it began, and ${P0} took it`;
      case 'pardoned': return `${P0} said sorry for how it began, and ${Q0} took it`;
      case 'tended': return `${Q0} saw to ${P0} when ${he(p)} was ill or hurt`;
      case 'tend': return `${P0} saw to ${Q0} when ${he(q)} was ill or hurt`;
      case 'work': return 'they got on, working side by side';
      case 'wolf': return 'they stood together against the wolves';
      case 'time': return null;
      case 'words': return sign > 0 ? `they had a good word${AT[more] || ''}` : `they had words${AT[more] || ''}`;
      case 'blows': return 'they came to blows';
      case 'side': return `${Q0} came to blows with ${M}, and ${P0} took ${M}'s side`;
      case 'badmouth': return `${M} spoke ill of ${Q0} to ${P0}`;
      case 'heard': return `${P0} heard ${Q0} speak ill of ${him(p)} to ${M}`;
      case 'caught': return `${Q0} heard ${P0} speak ill of ${him(q)} to ${M}`;
      case 'slight': return `${Q0} made little of ${P0} at a telling`;
      default: { const s = badSince([p.id, 0, how, line, more], p.id, q.id); return s || (sign > 0 ? 'things went better between them' : 'there was more bad blood between them'); }
    }
  }
  function grudges(id) {
    const p = index().folk.get(id); if (!p || p.gone) return [];
    const out = [];
    for (const k in p.rel) {
      const r = p.rel[k]; if (!(r.a < GR)) continue; const q = index().folk.get(+k); if (!q || q.gone) continue;
      const b = r.badWhy, began = b ? badSince([p.id, ...b], p.id, q.id) : '', g = r.gWhy, last = g && g[g.length - 1];
      let trend = 'holds', how = null, at = null;
      if (last && last[1] !== 'time' && S.t - last[0] < RECENT) { trend = last[3] > 0 ? 'cooling' : 'worse'; how = moved(last, p, q); at = last[0]; }
      else if (S.t - (r.tr ?? -1e9) >= QUIET) { trend = 'cooling'; at = r.tr ?? null; }
      const head = b ? `${p.name} has held a grudge against ${q.name} since ${label(b[0])}${began ? `, when ${began}` : ''}.` : `${p.name} holds a grudge against ${q.name}. How it began is not on record.`;
      const tail = trend === 'worse' ? `It is getting worse: ${how}, ${label(at)}.` : trend === 'holds' ? 'It holds.' : how ? `It is cooling: ${how}, ${label(at)}.` : at != null ? `It is cooling slowly: nothing worse than words between them since ${label(at)}.` : 'It is cooling slowly with time.';
      out.push({ with: q.id, name: q.name, a: r.a, since: b ? b[0] : null, date: b ? label(b[0]) : '', began, trend, how, at, text: [head, tail] });
    }
    return out.sort((x, y) => x.a - y.a || x.with - y.with);
  }
  // (build 59) friends(id): the friendships somebody holds now (their regard for another over 0.3), the warmest first:
  //   { with, name, a, kin (the two are family: they began fond), since (the hour it became a friendship, as like() kept
  //     it, or null), date, began (a clause: "they had a good talk at the fire"), old (made before records were kept),
  //     recent: [{ how (a clause), at, n }] (what has warmed it since, the latest last), text (the sentences) }
  const warmed = (how, more, p, q, n = 1) => warmWords(how, more, p.name, q.name, n, P);
  function friends(id) {
    const p = index().folk.get(id); if (!p || p.gone) return [];
    const out = [];
    for (const k in p.rel) {
      const r = p.rel[k]; if (!(r.a > 0.3)) continue; const q = index().folk.get(+k); if (!q || q.gone) continue;
      const b = r.goodWhy, old = !!b && b[1] === 'old', began = b && !old ? warmed(b[1], b[3], p, q) : null;
      const recent = (r.fWhy || []).map((f) => ({ how: warmed(f[1], f[2], p, q, f[3]), at: f[0], n: f[3] })).filter((f) => f.how);
      const fam = !!o.kin && o.kin(p, q);
      const head = began ? `${p.name} and ${q.name} have been friends since ${label(b[0])}, when ${began}.` : old ? `${p.name} and ${q.name} were friends before records were kept.` : fam ? `${p.name} is fond of ${q.name}: they are family.` : `${p.name} is fond of ${q.name}. How it began is not on record.`;
      const last = recent[recent.length - 1], tail = last ? `Lately ${last.how}, ${last.n > 1 ? 'the last ' : ''}${label(last.at)}.` : '';
      out.push({ with: q.id, name: q.name, a: r.a, kin: fam, since: b && !old ? b[0] : null, date: b && !old ? label(b[0]) : '', began, old, recent, text: tail ? [head, tail] : [head] });
    }
    return out.sort((x, y) => y.a - x.a || x.with - y.with);
  }
  // (build 51) bad blood eased (a 'mend' line): where the bad blood between the two began, as the line kept it (d.bad); and
  // for a sorry, the fight it was said for, and what set that fight off
  function mendCause(e, out) {
    const d = e.d || {}, m = d.mend || [], pair = m[0] === 'sorry' || m[0] === 'tend' || m[0] === 'wolf' || m[0] === 'gift' || m[0] === 'pardon' ? [e.who[0], e.who[1]] : [e.who[1], e.who[2]];
    if (m[0] === 'sorry') { const f = lineAt(e.because[0]); if (f && f.type === 'brawl') { out.push({ text: `${P(f.who[0]) || 'One'} and ${P(f.who[1]) || 'the other'} had come to blows.`, t: f.t, date: label(f.t), id: f.id, from: 'fight' }); const more = []; fightCause(f, more); out.push(...more.slice(0, 2)); return; } }
    if (d.bad) { const s = badSince(d.bad, pair[0], pair[1]), l = lineAt(d.bad[3]); if (s) out.push({ text: `The bad blood between ${P(pair[0]) || 'them'} and ${P(pair[1]) || 'the other'} began when ${s}.`, t: d.bad[1], date: label(d.bad[1]), id: l ? l.id : null, from: 'bad' }); }
  }
  // a fight: what set it off (d.set), then where the bad blood between them began (d.bad), else their first fight on record
  function fightCause(e, out) {
    const d = e.d || {}, [a, b] = e.who, A = P(a) || 'One of them', B = P(b) || 'the other';
    if (d.set) {
      const [how, mood, mid] = d.set, at = AT[d.set[3]] || '', dk = mood && DARKW[mood] ? DARKW[mood](A, lineAt(mid)) : '';
      const text = how === 'raid' ? `${A} caught ${B} taking food from ${V(e.v)}'s store by night.`
        : how === 'low' ? `${dk ? `${cap(dk)}. ` : ''}${A} was sick at heart, and went for ${B}.`
          : `${dk ? `${cap(dk)}. ` : ''}${A} and ${B} had words${at}, and it came to blows.`;
      out.push({ text, t: e.t, date: label(e.t), id: e.id, from: 'set' });
    }
    // (build 51: where a grudge was held as the blow fell, d.grudge, the bad blood is told as the grudge that fed it:
    // "Tynna had held a grudge against Faya since they had words at the fire.", dated where it began)
    const gr = d.grudge || [];
    if (d.bad) {
      const [w] = d.bad, s = badSince(d.bad, a, b), X = P(w) || 'One of them', Y = P(w === a ? b : a) || 'the other', l = lineAt(d.bad[3]);
      const text = !s ? '' : gr.includes(w) ? (gr.length > 1 ? `They had held a grudge against each other since ${s}.` : `${X} had held a grudge against ${Y} since ${s}.`) : `The bad blood between them began when ${s}.`;
      if (text) out.push({ text, t: d.bad[1], date: label(d.bad[1]), id: l ? l.id : null, from: 'bad' });
    }
    if (gr.length && !(d.bad && gr.includes(d.bad[0]))) {
      const h = gr.length > 1 ? null : gr[0], text = h ? `${P(h) || 'One of them'} already held a grudge against ${P(h === a ? b : a) || 'the other'}.` : 'They already held a grudge against each other.';
      out.push({ text, t: e.t, date: label(e.t), id: e.id, from: 'grudge' });
    }
    if (!d.bad) {
      const ix = index(), key = `quarrel:${Math.min(a, b)}-${Math.max(a, b)}`, all = ix.leads.get(key) || [], f = all.length ? ix.E[all[0]] : null;
      if (f && f.id !== e.id && f.t < e.t) out.push({ text: `Their quarrel goes back to their first fight, ${f.t < e.t - YEAR ? 'long before' : 'not long before'}.`, t: f.t, date: label(f.t), id: f.id, from: 'first' });
    }
  }
  // a sickness's true chain as the sim kept it (o.sickBecause), each line with the date of the line that says it
  function sickCause(e, out) {
    const b = o.sickBecause ? o.sickBecause(e) : null; if (!b) return false;
    // (a line of why the water was foul with no hour of its own goes under the hour of the case it follows; that nobody
    // knew stays the last, kept within the four lines told)
    let prev = null; const told4 = [];
    for (const l of b.lines) { const x = lineAt(l.ev), t = x ? x.t : l.knew ? prev : l.t ?? prev; prev = t; told4.push({ text: l.text, t, date: t != null ? label(t) : '', id: x ? x.id : null, from: l.knew ? 'knew' : l.foul ? 'foul' : 'sick', ids: l.ids }); }
    if (told4.length > 4 && told4[told4.length - 1].from === 'knew') told4.splice(3, told4.length - 4);
    out.push(...told4);
    return true;
  }
  function cause(st) {
    const ix = index(), out = [], lead = lineAt(st.lead);
    if (lead && lead.type === 'brawl' && !(lead.d && lead.d.war)) fightCause(lead, out);
    if (lead && lead.type === 'mend') mendCause(lead, out);
    const sickLine = lead && SICK.has(lead.type) && lead.d && lead.d.why ? lead : st.why && st.why.id ? (() => { const x = lineAt(st.why.id); return x && SICK.has(x.type) && x.d && x.d.why ? x : null; })() : null;
    if (!out.length && st.kind === 'death' && lead && lead.type === 'death') { const c = lineAt(lead.because[0]); if (c && SICK.has(c.type) && c.d && c.d.why) sickCause(c, out); }
    if (!out.length && sickLine) sickCause(sickLine, out);
    if (!out.length && st.kind === 'birth' && lead) {
      const par = lead.who.slice(0, 2).filter((id) => person(id) && !lead.who.slice(2).includes(id)), ps = person(lead.who[0]);
      const wed = par.length === 2 ? S.events.find((x) => x.type === 'wedding' && x.t < lead.t && x.who.includes(par[0]) && x.who.includes(par[1])) : null;
      if (wed && ps) out.push({ text: told(wed), t: wed.t, date: label(wed.t), id: wed.id, from: 'wed' });
    }
    // (a wedding: the day the two began walking out together, which says why)
    if (!out.length && st.kind === 'wedding' && lead && lead.type === 'wedding') {
      const [a, b] = lead.who, ct = S.events.filter((x) => x.type === 'court' && x.t < lead.t && x.who.includes(a) && x.who.includes(b)).pop();
      if (ct) out.push({ text: told(ct), t: ct.t, date: label(ct.t), id: ct.id, from: 'court' });
    }
    if (!out.length && st.why && st.why.id != null) {
      const w = lineAt(st.why.id);
      out.push({ text: st.why.text, t: st.why.t, date: st.why.date, id: st.why.id, from: 'why' });
      if (w && w.type === 'brawl' && !(w.d && w.d.war)) { const more = []; fightCause(w, more); out.push(...more.slice(0, 2)); }
      else if (w) { const j = ix.at(w.id), c = j >= 0 && ix.oc[j] >= 0 ? ix.E[ix.oc[j]] : null; if (c && c.id !== w.id && !st.ids.includes(c.id)) out.push({ text: SICK.has(c.type) && c.d && c.d.why ? c.d.why : told(c), t: c.t, date: label(c.t), id: c.id, from: 'back' }); }
    }
    // (a building: the plan's own line, which says why it was marked out)
    if (!out.length && st.kind === 'building') { const pl = st.ids.map(lineAt).find((x) => x && x.type === 'plan' && /, marked out ground for /.test(x.text) && /^[^,]+, [^,]/.test(x.text)); if (pl) out.push({ text: told(pl), t: pl.t, date: label(pl.t), id: pl.id, from: 'plan' }); }
    const old = lead && lead.type === 'death' && /full of years/.test(lead.text);
    const nature = !out.length && (NATURE.has(st.kind) || old);
    return { lines: out.slice(0, 4), nature, none: out.length ? '' : nature ? 'The way of nature.' : NONE[st.kind] || 'No one knows why.' };
  }

  // (build 58) what a person's card and a village's page say of a god's hand on the work, while it holds: a task hastened
  // (the task's own mark, t.hx, and its line) -> { text, e, t, date } or null; a blessing on a village (v.bless) -> { text,
  // e, from, until } or null. Said only from the mark and the line: the share and the work taken off as they were kept.
  const hm = (ms) => { const m = Math.floor((((ms / 3600000) % 24) + 24) % 24 * 60 + 1e-6); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  const minsW = (s) => { const m = Math.max(1, Math.round(s / 60)); return m >= 55 ? 'an hour' : m === 1 ? 'a minute' : `${m} minutes`; };
  function hastened(id) {
    const p = index().folk.get(id), hx = p && !p.gone && p.task && p.task.hx; if (!hx) return null;
    const e = lineAt(hx[0]); if (!e || e.type !== 'hastened' || e.who[0] !== id) return null;
    const share = hx[2] <= 0.5 + 1e-9 ? 'in half the time' : `in ${Math.round(hx[2] * 100)}% of the time`;
    return { text: `A watcher's hand sped this work at ${hm(e.t * 3600000)}: what was left of it is done ${share}, ${minsW(hx[1])} of work taken off. Nothing it is made of was changed.`, e: e.id, t: e.t, date: label(e.t), share, took: minsW(hx[1]) };
  }
  function blessing(vid) {
    const v = S.villages.find((u) => u.id === vid), b = v && v.bless; if (!b || S.ms >= b.until) return null;
    const e = lineAt(b.e);
    return { text: `Blessed by a watcher's hand from ${hm(b.from)} until ${hm(b.until)}: the work of ${v.name}'s people goes 15% faster.`, e: e ? e.id : null, from: b.from, until: b.until, name: v.name };
  }

  return { stories, digest, lines, gloss, ago, cause, hastened, blessing, span: spanOf, byWorth, rank, became, stamp, fold, lesser, where, life, family, familyName, village, pins, years, legend, tales, customs, watch, courting, grudges, friends, annal, annals, yearFacts, yearLines, sealedTo };
}
// The sim's own: sim.story (C.title names a tale as the valley does; C.taleText words a way of telling it).
export function installStory(C) { C.story = storyOf(C.S, { title: C.title, taleText: (...a) => C.taleText(...a), said: (e) => C.said(e), customSaid: (c) => C.customSaid(c), sickBecause: (e) => (C.sickBecause ? C.sickBecause(e) : null), kin: (a, b) => C.kin(a, b) || C.kin(b, a), namedFor: (p) => (C.namedForLine ? C.namedForLine(p) : ''), indoors: (v) => (C.indoors ? C.indoors(v) : null), watchMore: (out) => (C.watchMore ? C.watchMore(out) : null) }); }
