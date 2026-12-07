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
import { DAY, YEAR, YEARDAYS, WALKS, ADULT, calendarOf } from './clock.js?b=29';
import { SEASONS } from './world.js?b=29';
import { NAME } from './town.js?b=29';
import { ILL } from './sick.js?b=29';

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
  founding: 100, abandoned: 100, feud: 75, peace: 75, winter: 70, starfall: 65, power: 60, fire: 55, death: 55, raids: 55, wolfkill: 50, healing: 50,
  hunger: 45, wedding: 45, head: 40, exodus: 40, outbreak: 35, belief: 35, drought: 32, birth: 30, adoption: 30, carving: 30, leaving: 28, stranger: 28,
  custom: 26, lost: 26, blame: 24, legend: 22, epithet: 22, harvest: 18, wolves: 18, place: 18, road: 16, building: 14, refused: 14, quarrel: 12, lamp: 12,
  scarcity: 12, blight: 12, frost: 10, trade: 10, accident: 10, tale: 8, festival: 8, storm: 6, bounty: 6, trader: 6,
};
// Roles a gloss may name, as the sim keeps them (sim.js ROLE): the words for one of them.
const ROLE_WORD = (r) => (r === 'Elder' ? 'an elder' : r === 'Infant' ? 'a baby' : `a ${r.toLowerCase()}`);

export function storyOf(S, o = {}) {
  const title = o.title || (() => 'a tale');
  let IX = null; const memo = new Map();
  const vil = (id) => { for (const v of S.villages) if (v.id === id) return v; return null; };
  const V = (id) => vil(id)?.name ?? 'a village';

  // ---- one pass over the whole record: which story each line belongs to, and the cause of another kind behind it ------
  function index() {
    const E = S.events, n = E.length, stamp = `${n}|${n ? E[0].id : 0}|${n ? E[n - 1].id : 0}|${S.rumours.length}|${(S.outbreaks || []).length}|${S.villages.length}`;
    if (IX && IX.stamp === stamp) return IX;
    memo.clear();
    const at = (id) => { let lo = 0, hi = n - 1; while (lo <= hi) { const m = (lo + hi) >> 1, x = E[m].id; if (x === id) return m; if (x < id) lo = m + 1; else hi = m - 1; } return -1; };
    const rumourOn = new Map(), rumourSaid = new Map(); for (const r of S.rumours) { rumourOn.set(r.ev, r); rumourSaid.set(r.say, r); }
    const obs = new Map(); for (const ob of S.outbreaks || []) obs.set(ob.id, ob);
    const folk = new Map(); for (const p of S.people) folk.set(p.id, p);
    const subj = new Array(n), kind = new Array(n), flag = new Uint8Array(n), oc = new Int32Array(n).fill(-1), oh = new Uint16Array(n), dth = new Uint16Array(n);
    const leads = new Map(), heads = new Map(), builtOf = new Map(), obDead = new Map();   // (obDead: the death lines that hang on an outbreak's lines)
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
        case 'brawl': if (e.who.length > 1) { k = 'quarrel'; s = `quarrel:${Math.min(e.who[0], e.who[1])}-${Math.max(e.who[0], e.who[1])}`; f = 3; } break;
        case 'raid': { const from = c0 && c0.type === 'famine' && c0.v !== e.v ? c0.v : 0; k = 'raids'; s = `raids:${Math.min(from, e.v)}-${Math.max(from, e.v)}`; f = 3; break; }
        case 'plan': k = 'building'; s = `building:${e.id}`; f = 1; break;
        case 'built': k = 'building'; if (c0 && c0.type === 'plan') { s = subj[b0]; builtOf.set(c0.id, i); } else { s = `building:${e.id}`; f = 1; } break;
        case 'tale': case 'dispute': if (e.d && e.d.tale) { k = 'tale'; s = `tale:${e.d.tale}`; f = e.type === 'tale' ? 3 : 2; } break;
        case 'death': case 'birth': case 'wedding': case 'wolfkill': s = `${e.type}:${e.id}`; f = 1;
          // (the accident somebody died of is part of their death: 'A falling tree caught Hebel.' is not told beside it)
          if (e.type === 'death') for (const b of e.because) { const j = at(b); if (j >= 0 && E[j].type === 'accident' && E[j].who[0] === e.who[0] && subj[j].startsWith('same:')) { subj[j] = s; kind[j] = 'death'; flag[j] = 0; } }
          if (e.type === 'death' && b0 >= 0 && kind[b0] === 'outbreak') { let a = obDead.get(subj[b0]); if (!a) obDead.set(subj[b0], a = []); a.push(i); }
          break;
        case 'burial': if (c0 && c0.type === 'death') join(); break;
        case 'founding': s = `founding:${e.v}`; f = 1; break;
        case 'exodus': { const v = S.villages.find((u) => u.parent === e.v && u.founded >= e.t - 1 && u.founded - e.t < 3 * DAY); if (v) { k = 'founding'; s = `founding:${v.id}`; } break; }
        case 'omen': if (!e.because.length && e.x != null) { k = 'power'; s = `power:${e.id}`; f = 1; } else if (c0 && (kind[b0] === 'power' || kind[b0] === 'death' || kind[b0] === 'starfall')) join(); break;
        case 'belief': case 'fire': case 'stranger': case 'refused': if (c0 && kind[b0] === 'power') join(); break;
        case 'starfall': if (c0 && (kind[b0] === 'starfall' || kind[b0] === 'power')) join(); else { s = `starfall:${e.id}`; f = 1; } break;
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
      if (!s) { k = e.type; s = `same:${e.type}:${e.text}`; f = 3; }          // (the same sentence again is told once, with a count)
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
    const plans = new Map(); for (const b of S.buildings) if (b.ev) plans.set(b.ev, b);
    const tales = new Map(); for (const t of S.tales) tales.set(t.id, t);
    return (IX = { stamp, E, n, at, subj, kind, flag, oc, oh, dth, leads, heads, builtOf, obDead, rumourOn, rumourSaid, obs, folk, plans, tales });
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
  const own = (e) => ({ text: e.text, quoted: true, lead: e.id });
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
        if (seed.length) s += '; the village ate its seed corn';
        if (K.length) s += `; stock was killed for the pot ${t.times(K, 'slaughter')}`;
        return done(s, openNow, (F[F.length - 1] || L[L.length - 1]).id);
      }
      case 'quarrel': {
        const all = ix.leads.get(key) || [], last = L[L.length - 1], upto = []; for (const i of all) { upto.push(ix.E[i]); if (ix.E[i].id === last.id) break; }
        if (L.length === 1 && upto.length <= 1) return own(last);
        const x = P(last.who[0]), y = P(last.who[1]);
        let s = `${x && y ? `${x} and ${y}` : 'They'} came to blows ${t.times(L, 'brawl')} ${W}`;
        if (L.length > 2 && sameDay(L)) s += ', all on one day';
        if (upto.length > L.length) s += `${L.length === 1 ? ':' : '; the last was'} their ${t.ord(upto, 'brawl', true)} fight`;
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
        let s = !R.length ? ` was told ${W}` : fresh ? ` came new to ${t.num(R, 'tale', 'a')} ${R.length === 1 ? 'village' : 'villages'} ${W}` : ` came to a village where nobody was telling it ${t.times(R, 'tale')} ${W}`;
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
      default: {
        // one happening and what hangs on it (a death and its burial, a founding and the leaving before it, a power and
        // what it set off): its own line says it. Or the same sentence several times over: told once, with the count.
        if (key.startsWith('same:') && L.length > 1) return done(`${L[0].text} That happened ${t.times(L, L[0].type)} ${W}`);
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
    if (home && !villages.includes(home)) villages.unshift(home);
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
        st.text = `${first.text} That happened ${t.times(heads, heads[0].type)} ${first.words}.`; st.quoted = false; st.counts = t.counts; st.marks = []; st.lead = heads[heads.length - 1].id; st.open = sts.some((s) => s.open); st.words = first.words; st.cur = first.cur; st.year = first.year; st.dead = null; st.clause = '';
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
      text += per.length <= 4 ? `: ${list(per.map((x) => `${x.name} ${t.times(x.L, 'brawl')}`))}` : often.length ? `, most often with ${list(often.map((x) => `${x.name} (${t.times(x.L, 'brawl')})`))}` : ', once with each';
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
        : `${t.per(rest.map(one), 'tale', 'tale')} other tales travelled to another village ${W}`;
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
    // (whom a village looked to then; 'and still does' where it looks to them today, so the past does not read as over)
    if (then.leads != null) { const still = !!p && vil(then.leads)?.head === id; words = still && t >= S.t - DAY ? `whom ${V(then.leads)} looks to` : `whom ${V(then.leads)} looked to${still ? ', and still does' : ''}`; }
    else if (then.role === 'Infant') words = vn ? `a baby of ${vn}` : 'a baby';
    else if (then.role === 'Child') words = vn ? `a child of ${vn}, aged ${yrs}` : `a child, aged ${yrs}`;
    else if (then.role && then.role !== 'Villager') words = vn ? `${ROLE_WORD(then.role)} of ${vn}` : ROLE_WORD(then.role);
    else if (vn) words = `of ${vn}`;
    const now = p ? { role: p.role || null, as: p.role && p.role !== 'Villager' ? ROLE_WORD(p.role) : null, village: p.village, text: `${p.role && p.role !== 'Villager' ? `${ROLE_WORD(p.role)} of` : 'of'} ${V(p.village)} today` } : { dead: true, left: !!d.left, died: d.died, text: d.left ? `left the valley ${ago(d.died).rel}` : `died ${ago(d.died).rel}` };
    return { id, name: r.name, text: words ? `${r.name}, ${words}` : null, words, then, now };
  }

  // ---- dates in words --------------------------------------------------------------------------------------------------------
  // ago(t, now): { rel, full }: 'today', 'yesterday', '12 days ago', 'earlier this season', 'last autumn', 'last year',
  // '3 years ago', by the valley's own calendar; full is the date as the Chronicle writes it.
  function ago(t, now = S.t) {
    const a = calendarOf(t), b = calendarOf(now), d = b.day - a.day, s = (b.year * 4 + b.season) - (a.year * 4 + a.season), full = label(t);
    let rel;
    if (d < 0) rel = 'not yet';
    else if (d === 0) rel = 'today'; else if (d === 1) rel = 'yesterday';
    else if (d <= 30 || s === 0) rel = `${d} days ago`;
    else if (s <= 4) rel = `last ${SEASONS[a.season].toLowerCase()}`;
    else if (b.year - a.year <= 1) rel = 'last year';
    else rel = `${b.year - a.year} years ago`;
    return { rel, full };
  }

  return { stories, digest, lines, gloss, ago, span: spanOf, byWorth, rank, became, stamp, fold, lesser, where };
}
// The sim's own: sim.story (C.title names a tale as the valley does).
export function installStory(C) { C.story = storyOf(C.S, { title: C.title }); }
