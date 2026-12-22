// Emberwick Saga, the teller (beside the simulation since build 37; page/books.js and page/cards.js show it): the Chronicle (UI-1; on stories since build 29), what happened, and why. The record keeps one
// line for every thing that happened; the Chronicle shows it as stories (demo/saga/story.js, sim.story): a village's
// hunger with the food carried to it, one pair's quarrel, an outbreak from its first case to its last, one line each.
// Four zooms: Today, This season, This year and Eras (and, once somebody has come back, While away: everything since
// they left). The order a reader can follow: stretches of time, the newest first (This season: today, yesterday, the
// last ten days, earlier; This year: its seasons; Eras: its years, a year a heading), and inside a stretch what
// mattered most first (the story's worth, not a line's weight). A story stands in the stretch of its latest line.
// One thing is told in one row (sim.story.fold, sim.story.lesser): a tale's spread under the thing it tells, a death
// under the outbreak it came of, one person's fights with several others as one story, and at the end of a stretch one
// row for its lesser quarrels and one for the tales that only travelled.
// Each row: on its first line the date in words ("12 days ago", or a story's first and last day; under a past season's
// or a year's heading the day itself; the full date in its title) and the village it is about, its colour beside its
// name; then the sentence across the whole row, with links from the record's own refs and, at somebody's first mention
// on the page, who they were then. Its buttons: 'Show all N lines', 'Why?' (the nearest cause of another kind on
// record, then what led to that, each dated by how long before its effect it was; a sickness's true chain word for
// word, apart from what the village says) and 'Go there' where it has a place; a story of several lines has them in one
// row under its sentence, a single line at the right of its date. A story of several lines
// unfolds into those lines as the record wrote them, oldest first, a sentence written many times shown once with its
// days; a story made of several stories unfolds into them. A story of one line opens that line's card, as every line
// does. 'Only the great events' keeps what mattered most; seventy stories at a time, and 'Earlier' for seventy more.
// A reader: it asks sim.story and keeps no state of the world's, writes nothing to it, and is drawn only while it is open.
import { UI, sim, village, VCOL, keepView } from './base.js?b=72';
import { A, esc, causesHtml, whyCount, SICK, fightLis, noneLi } from './cards.js?b=72';
import { SEASONS } from '../world.js?b=72';

const ZOOMS = [['today', 'Today', 'Today'], ['season', 'This season', 'Season'], ['year', 'This year', 'Year'], ['eras', 'Eras', 'Eras']];   // id, its name, its name on a phone's tab
const SPAN = { today: 'day', season: 'season', year: 'year', eras: 'all' };
const STEP = 70;
export const LINES = 60;                                               // stories at a time; rows of an unfolded story at a time
export const GREAT = 20, ERA = 20, ERA_GREAT = 40;                                // worth: what 'the great events' keeps; what a year of Eras keeps, and its great
export const AWAY = 'while you were away';                                 // how a sentence names the time somebody was gone
// the viewer's own: the toggle, the whys and the stories opened, the years of Eras shown whole, how far back, the stories
// drawn (a row's number is its place here), and the mark of the last return (the line before the time away)
const view = { great: false, open: new Set(), unfold: new Map(), years: new Set(), more: 0, page: '', rows: [], away: null };
const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const listOf = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const dayNo = (t) => sim.calendar(t).day;

// --- dates in words, names with who they were ----------------------------------------------------------------------------
// A date in words with the full date in its title; a story's first and last line where they are not the same day.
// form: '' counted from today ("12 days ago"); 'bare' the day of its year ("Summer 12"), for a row under a heading that
// says which year; 'full' the whole date.
export function dateOf(t0, t1 = t0, form = '') {
  const a = sim.story.ago(t0), b = sim.story.ago(t1), full = a.full === b.full ? b.full : `${a.full} to ${b.full}`;
  if (form === 'full') return { rel: full, full };
  if (form) { const y = (x) => x.full.split(', ')[0], day = (x) => x.full.slice(y(x).length + 2); return { rel: a.full === b.full ? day(b) : y(a) === y(b) ? `${day(a)} to ${day(b)}` : full, full }; }
  return { rel: a.rel === b.rel ? b.rel : `${a.rel} to ${b.rel}`, full };
}
export const timeHtml = (d) => `<time title="${esc(d.full)}">${esc(d.rel)}</time>`;
// How long before its effect a cause was written: "the same day", "the day before", "12 days before" (began: before a
// story of several days, counted from its first: "the day it began", "3 days before it began"). A cause from longer ago
// than a season, or written after that day, keeps its own date in words.
export function beforeOf(t, eff, began) {
  const d = dayNo(eff) - dayNo(t), tail = began ? ' it began' : '';
  if (d < 0 || d > 99) return dateOf(t);
  return { rel: d === 0 ? (began ? 'the day it began' : 'the same day') : d === 1 ? `the day before${tail}` : `${d} days before${tail}`, full: sim.story.ago(t).full };
}
// Who somebody was at the time of a line, for their first mention: what the record can truly say of then (a baby or a
// child with their age, their village, whom a village looked to; the trade only where the record still holds it), and,
// where it cannot say what they did then, what they are today, said as today's: { then, today }. '': nothing can be
// said; null: the line itself says it (a child in the line of their birth).
function glossOf(id, t, e) {
  const g = sim.story.gloss(id, t, e); if (!g || !g.then) return '';
  const th = g.then, now = g.now;
  if (e && e.type === 'birth' && th.role === 'Infant') return null;
  if (th.leads != null || (th.role && th.role !== 'Villager')) return { then: g.words || '', today: '' };
  const today = !now ? '' : now.dead ? now.text : th.village != null && now.village === th.village ? (now.as ? `${now.as} today` : '') : now.text;
  return g.words || today ? { then: g.words || '', today } : '';
}
// (a note's words: the age is left out where the sentence goes on to give it; on the card somebody coming back reads
// only what they were then, the card being short)
const noteOf = (g, card, next) => [/\baged \d/.test(next) ? g.then.replace(/, aged \d+$/, '') : g.then, card ? '' : g.today].filter(Boolean).join('; ');
// (two met together who are the same: "X and Y (both of Sunby; lorekeepers today)"; '' where they are not)
function bothOf(g, h, card) {
  if (!g.then || g.then !== h.then || !/^of /.test(g.then)) return '';
  if (card || (!g.today && !h.today)) return `both ${g.then}`;
  const R = /^(an?) ([a-z]+) today$/, a = R.exec(g.today), b = R.exec(h.today);
  return a && b ? `both ${g.then}; ${a[2] === b[2] ? `${a[2]}s` : `${a[1]} ${a[2]} and ${b[1]} ${b[2]}`} today` : '';
}
// told(text, refs, t, e, seen, o): a sentence with its links (only the record's own refs), and after the first mention of
// each person not yet in `seen` who they were at hour t (e: the line, if it is one). The note follows a byname ("Dusa
// the Wronged (...)"), and later mentions are bare. o.card: for the catch-up card.
export function told(text, refs, t, e, seen, o = {}) {
  if (e && e.text === text && sim.said) text = sim.said(e);                     // (build 41) the line as the teller tells it
  const parts = UI.linkify(text, refs).slice(), str = (i) => (typeof parts[i] === 'string' ? parts[i] : ''), person = (p) => !!p && typeof p === 'object' && /^p\d+$/.test(p.ref);
  const fresh = (i) => person(parts[i]) && !seen.has(+parts[i].ref.slice(1)) && !/^['’]s/.test(str(i + 1));      // ("Brawen's ...": their next plain mention says it)
  const ahead = new Map(); let out = '';
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (typeof p !== 'object') { out += esc(p); continue; }
    out += A(p.ref, p.text);
    if (!seen || !person(p)) continue;
    let words = ahead.get(i);
    if (words === undefined) {
      if (!fresh(i)) continue;
      const id = +p.ref.slice(1), g = glossOf(id, t, e); if (g === null) continue;
      seen.add(id); if (!g) continue;
      if (str(i + 1) === ' and ' && fresh(i + 2)) {
        const id2 = +parts[i + 2].ref.slice(1), h = glossOf(id2, t, e), both = h ? bothOf(g, h, o.card) : '';
        if (both) { seen.add(id2); ahead.set(i + 2, both); continue; }
      }
      words = noteOf(g, o.card, str(i + 1));
    }
    if (!words) continue;
    // (the note follows the whole of a name: a byname, "Dusa the Wronged (...)", and their own family name or byname
    // where the line gives it after the name it links, "Yrel Starfinder (...)")
    const nx = str(i + 1), rec = UI.resolve(p.ref)?.rec, own = rec ? [rec.epithet, rec.family].find((w) => w && nx.startsWith(` ${w}`) && !/^[\p{L}]/u.test(nx.slice(w.length + 1))) : '';
    const by = /^ the [A-Z][\p{L}'’-]+/u.exec(nx) || (own ? [` ${own}`] : null); if (by) { out += esc(by[0]); parts[i + 1] = nx.slice(by[0].length); }
    out += `<span class="gl"> (${esc(words)})</span>`;
  }
  return out;
}
const who = (ids) => (ids || []).filter(Boolean).map((id) => `p${id}`);

// --- why -----------------------------------------------------------------------------------------------------------------
const causeLi = (c, d, when, cls = '', note = '') => `<li class="ev w${Math.min(5, c.w)} cause ${cls}" data-ref="e${c.id}" style="--d:${d}">${timeHtml(when)}<span>${told(c.text, who(c.who), c.t, c, null)}</span>${note}</li>`;
// The rows of a chain of causes ([[line, depth], ...] as sim.why gives it, each cause after its effect). Each is dated
// by how long before its effect it was. o.head: the first is itself a cause (a story's why), dated against the story's
// first day (o.t; o.began: the story ran several days) or, where that cannot be said, by its own date.
function causeRows(chain, o = {}) {
  const at = []; let out = '';
  chain.forEach(([c, d], i) => {
    at[d] = c;
    if (i === 0) { if (o.head) out += causeLi(c, 1, o.t != null ? beforeOf(c.t, o.t, o.began) : dateOf(c.t), o.cls, o.note); return; }
    out += causeLi(c, d + (o.head ? 1 : 0), beforeOf(c.t, at[d - 1].t));
  });
  return out;
}
// a line's own causes, as build 26 showed them (a sickness's true chain word for word: cards.js)
function chainOf(e) {
  if (SICK.has(e.type)) return causesHtml(e);
  const chain = sim.why(e.id);
  return `<ol class="chron">${fightLis(e)}${chain.length > 1 ? causeRows(chain) : e.type === 'brawl' && fightLis(e) ? '' : noneLi(e)}</ol>`;
}
// (a story gathered over a span may have begun before it: then nothing is dated against "when it began")
const beganOf = (st) => (st.prior || (st.under || []).some((c) => c.prior) ? null : { t: st.t0, began: dayNo(st.t0) !== dayNo(st.t1) });
// What a story's 'Why?' holds: { n: how many rows, html: () => them }, or null where the record has nothing of another
// kind to tell (a fight whose only causes are earlier fights: the sentence counts those). A sickness: its true chain and,
// apart, what the village says. Else the nearest cause of another kind (story.why), marked where it is an old matter,
// and what led to that; a quarrel's is given as what came before it (or what it goes back to, where it lies several
// fights back), since the record does not say which of a fight's causes set it off. A single line with no such cause:
// its own chain, as before, if anything in it is of another kind.
export function whyOfStory(st, e) {
  if (st.kind === 'outbreak' || SICK.has(e.type)) return { n: Math.max(1, whyCount(e)), html: () => chainOf(e) };
  const w = st.why;
  if (w && w.id != null) {
    const chain = sim.why(w.id); if (!chain.length) return null;
    const c = chain[0][0], o = { head: true, ...beganOf(st), cls: st.kind === 'quarrel' ? (w.back > 0 ? 'soft far' : 'soft') : '', note: w.old ? `<small>An old matter, from ${esc(w.date)}.</small>` : '' };
    if (SICK.has(c.type)) return { n: 1 + Math.max(1, whyCount(c)), html: () => `<ol class="chron">${causeRows([chain[0]], o)}</ol>${causesHtml(c)}` };
    return { n: chain.length, html: () => `<ol class="chron">${causeRows(chain, o)}</ol>` };
  }
  if (st.all > 1 || !e.because.length) return null;
  const chain = sim.why(e.id).slice(1);
  return chain.some(([c]) => c.type !== e.type) ? { n: chain.length, html: () => chainOf(e) } : null;
}
// The same in one line, for the card somebody coming back reads: the cause in the record's words (a link to the line
// that says them, where there is one), how long before, and whether it is an old matter; a sickness's true cause, and
// apart from it what the village says.
export function whyLine(st) {
  const w = st.why; if (!w) return '';
  const link = w.id != null && UI.linkable(`e${w.id}`) ? `<a class="ln" href="#card-e${w.id}" data-ref="e${w.id}">${esc(w.text)}</a>` : esc(w.text);
  if (w.said !== undefined || st.kind === 'outbreak') {
    const say = w.said ? `<span class="cu-say">${esc(w.said)}${w.says === 'none' ? '' : ` <small>${w.right ? 'They are right.' : 'They are wrong.'}</small>`}</span>` : '';
    const vn = st.villages && st.villages.length === 1 ? village(st.villages[0])?.name : null;
    return `<span class="cu-w">Why: ${link} <small>(${vn ? `${esc(vn)} does` : 'They do'} not know this.)</small></span>${say}`;
  }
  const b = beganOf(st), d = b ? beforeOf(w.t, b.t, b.began) : dateOf(w.t);
  return `<span class="cu-w">${st.kind === 'quarrel' ? (w.back > 0 ? 'This goes back to' : 'Before it') : 'Why'}: ${link} <small title="${esc(d.full)}">(${esc(d.rel)}${w.old ? '; an old matter' : ''})</small></span>`;
}

// --- rows ----------------------------------------------------------------------------------------------------------------
// the village a row is about, beside its date: its colour and its name ('the valley' where it is about several)
export const placeHtml = (w) => { if (!w || !w.text) return ''; const v = w.v != null ? village(w.v) : null; return `<span class="cl-v">${v ? `<i class="vc" style="background:${VCOL[v.color] || VCOL[0]}"></i>` : ''}${esc(w.text)}</span>`; };
const placeOfLine = (e) => { const v = e.v != null ? village(e.v) : null; return v ? { v: e.v, text: v.name } : null; };
// a row's first line: its date and its place, and (a single line's) its buttons at the right
export const headHtml = (date, place, btn) => `<div class="cl-1"><span class="cl-w">${timeHtml(date)}${placeHtml(place)}</span>${btn && btn.length ? `<span class="cl-b">${btn.join('')}</span>` : ''}</div>`;
const becameHtml = (e) => { const t = sim.story.became(e.id); return t ? `<span class="became"><i class="flame" aria-hidden="true"></i>became ${A(`t${t.id}`, t.title)}</span>` : ''; };
// One line of the record, as build 26 showed it: a tap opens its card. o.date: its date as its list writes dates;
// o.k and o.note: it stands for k lines that say the same sentence, and the note says on which days they were written;
// o.view: the page that draws it, where that is not the Chronicle (a life, a village's history: which whys it has open).
function line(e, seen, o = {}) {
  const n = whyCount(e), open = (o.view || view).open.has(e.id), btn = [];
  if (n > 0 || SICK.has(e.type)) btn.push(`<button type="button" class="why2" data-why="${e.id}" aria-expanded="${open}">Why?</button>`);
  if (e.x != null && e.z != null) btn.push(`<button type="button" class="there" data-go="${e.x},${e.z}">Go there</button>`);
  const here = o.view && o.view.here != null && o.view.here === e.v;        // (on a village's own page its lines need not name it again)
  let out = `<li class="ev w${Math.min(5, e.w)} cl" data-ref="e${e.id}" data-e="${e.id}" data-k="${o.k || 1}">${headHtml(o.date || dateOf(e.t), here ? null : placeOfLine(e), btn)}`
    + `<span class="cl-t">${told(e.text, who(e.who), e.t, e, seen)}</span>${o.note ? `<small class="cl-n">${esc(o.note)}</small>` : ''}${becameHtml(e)}</li>`;
  if (open) out += `<li class="cl-why">${chainOf(e)}</li>`;
  return out;
}
// the line a story is opened by (its lead), among its lines
const leadOf = (st, L) => L.find((x) => x.id === st.lead) || L[L.length - 1];
// the lines a story stands for, oldest first: its own and, where other stories are told under it, theirs
function linesOf(st) {
  const L = sim.story.lines(st); if (!st.under || st.bundle) return L;
  const has = new Set(L.map((x) => x.id));
  for (const c of st.under) for (const x of linesOf(c)) if (!has.has(x.id)) { has.add(x.id); L.push(x); }
  return L.sort((a, b) => a.id - b.id);
}
// lines that say the same sentence are shown once: the groups, in the order of each one's first line
function sameOf(L) { const by = new Map(); for (const e of L) { const g = by.get(e.text); if (g) g.push(e); else by.set(e.text, [e]); } return [...by.values()]; }
// one form of date for one unfolded list: in days ago where it all lies within thirty days, else the day of the year
// where the year is plain (this year's, or the row stands under a year's heading), else the whole date
export function formOf(L, bare) { const now = sim.calendar(), a = sim.calendar(L[0].t), b = sim.calendar(L[L.length - 1].t); return now.day - a.day <= 30 ? '' : a.year === b.year && (bare || a.year === now.year) ? 'bare' : 'full'; }
// on which days a sentence written several times was written ("Written 3 times: Spring 10 and Spring 12 (twice).")
function writtenOf(G, form) {
  const days = []; for (const e of G) { const d = dateOf(e.t, e.t, form).rel, last = days[days.length - 1]; if (last && last[0] === d) last[1]++; else days.push([d, 1]); }
  if (days.length === 1) return `Written ${times(G.length)}, all ${form ? 'on ' : ''}${days[0][0]}.`;
  if (days.length <= 6) return `Written ${times(G.length)}: ${listOf(days.map(([d, k]) => (k > 1 ? `${d} (${times(k)})` : d)))}.`;
  return `Written ${times(G.length)} on ${days.length} days, from ${days[0][0]} to ${days[days.length - 1][0]}.`;
}
// Lines as the record wrote them, oldest first, `shown` of them at most, a sentence written several times once with its
// days; then a button for the rest (o.more: its attributes). For a story unfolded, and for a counted row of somebody's
// life (lives.js). o.bare: the list stands under a heading that says the year; o.form: the one form of date the page
// already uses over the list (the map's pin says "Autumn 31 to Autumn 45": its lines then say the day too, not "18 days
// ago"); o.view: the page that draws it.
export function written(L, shown, seen, o = {}) {
  const G = sameOf(L), form = o.form ?? formOf(L, o.bare), more = G.slice(shown).reduce((k, g) => k + g.length, 0);
  let out = `<p class="muted">As it was written, oldest first:</p><ol class="chron">${G.slice(0, shown).map((g) => line(g[g.length - 1], seen, g.length > 1 ? { k: g.length, date: dateOf(g[0].t, g[g.length - 1].t, form), note: writtenOf(g, form), view: o.view } : { date: dateOf(g[0].t, g[0].t, form), view: o.view })).join('')}</ol>`;
  if (more > 0) out += `<button type="button" class="more" data-act="lines"${o.more ? ` ${o.more}` : ''}>${more} more of its lines</button>`;
  return out;
}
// One story: its date and its place, its sentence, its buttons. Of one line, the row is that line's (a tap opens its
// card). Of several, 'Show all N lines' unfolds them (N: every line it stands for), a sentence written many times once;
// a story made of several stories unfolds into those, each a row like this one. vw: the page that draws it (the
// Chronicle, or a village's history: its open whys, its unfolded stories, its rows in order of drawing; vw.here: the
// village whose page it is, which a row about that village alone need not name again).
export function storyRow(st, i, seen, bare, vw = view) {
  const L = sim.story.lines(st), e = leadOf(st, L), all = st.all || st.n, single = all === 1, y = whyOfStory(st, e), wopen = !!y && vw.open.has(`s:${st.key}`), shown = single ? 0 : vw.unfold.get(st.key) || 0;
  const w = st.worth >= ERA_GREAT ? 4 : st.worth >= GREAT ? 3 : 2, btn = [];   // (the sentence's colour follows what the story is worth, not its weightiest line)
  if (!single) btn.push(`<button type="button" class="fold" data-act="fold" data-s="${i}" aria-expanded="${shown > 0}">${shown ? 'Fold away' : st.bundle ? 'Show them one by one' : all === 2 ? 'Show both lines' : `Show all ${all} lines`}</button>`);
  if (y) btn.push(`<button type="button" class="why2" data-why="s${i}" data-n="${y.n}" aria-expanded="${wopen}">Why?</button>`);
  if (st.at) btn.push(`<button type="button" class="there" data-go="${st.at.x},${st.at.z}">Go there</button>`);
  const place = sim.story.where(st);
  let out = `<li class="ev w${w} cl st" data-s="${i}" ${single ? `data-ref="e${e.id}" data-e="${e.id}"` : 'data-act="fold"'}>${headHtml(dateOf(st.t0, st.t1, bare ? 'bare' : ''), vw.here != null && place && place.v === vw.here ? null : place, single ? btn : null)}`
    + `<span class="cl-t">${told(st.text, st.refs, e.t, e, seen)}${st.open ? ' <em class="going">Still going on.</em>' : ''}</span>${st.n === 1 ? becameHtml(e) : ''}${!single && btn.length ? `<div class="cl-b">${btn.join('')}</div>` : ''}</li>`;
  if (wopen) out += `<li class="cl-why">${y.html()}</li>`;
  if (!shown) return out;
  out += '<li class="cl-lines">';
  if (st.bundle) {
    const more = st.under.length - shown;
    out += `<p class="muted">One by one:</p><ol class="chron">${st.under.slice(0, shown).map((c) => storyRow(c, vw.rows.push(c) - 1, seen, bare, vw)).join('')}</ol>`;
    if (more > 0) out += `<button type="button" class="more" data-act="lines" data-s="${i}">${more} more of them</button>`;
  } else out += written(linesOf(st), shown, seen, { bare, view: vw, more: `data-s="${i}"` });
  return out + '</li>';
}

// --- the page ------------------------------------------------------------------------------------------------------------
// The stretches of time on a page, the newest first, each with its stories, the most worth first. The listing is tidied
// before it is cut into stretches (fold: one thing in one row), and each stretch closes with its lesser quarrels and
// its travelling tales as one row each (lesser); 'Only the great events' then keeps what is worth it.
function sections(page) {
  const st = sim.story, now = sim.calendar(), worthy = (list) => list.filter((s) => s.w >= 2), great = (s) => !view.great || s.worth >= GREAT;
  const tidy = (list) => { const a = st.lesser(list); return [...a.filter((s) => !s.last).sort(st.byWorth), ...a.filter((s) => s.last)]; };
  if (page === 'away') { const dg = st.digest(view.away.from, { words: AWAY }); return [{ head: '', list: [...dg.heads, ...dg.more].filter(great) }]; }
  const all = st.stories(SPAN[page]).stories;
  if (page === 'eras') {
    // (build 48: each year under its name in the Annals; a year sealed, its lines gone, by the stories kept with it)
    const A = new Map(st.annals ? st.annals().map((a) => [a.y, a]) : []), named = (y) => (A.has(y) ? `Year ${y}: ${A.get(y).name}${A.get(y).now ? ' (so far)' : ''}` : `Year ${y}`);
    const years = new Map(); for (const s of worthy(all)) { if (!years.has(s.year)) years.set(s.year, []); years.get(s.year).push(s); }
    const sealed = [...A.values()].filter((a) => a.sealed).reverse().map((a) => ({ head: named(a.y), list: [], bare: true,
      foot: `<p class="muted">${esc(a.says)} ${esc(a.why)}</p>${a.top.length ? `<ol class="chron">${a.top.map((k) => `<li class="ev w3 cl st"><span class="cl-t">${esc(k.text)}</span></li>`).join('')}</ol>` : ''}` }));
    return [...[...years].sort((a, b) => b[0] - a[0]).map(([y, list]) => {
      // (a year's stories ranked among themselves: in the all-years listing worth counts every year together)
      const R = tidy(st.rank(st.fold(list))), some = R.filter((s) => s.worth >= (view.great ? ERA_GREAT : ERA)), whole = view.years.has(y);
      const foot = R.length > some.length ? `<button type="button" class="more yr" data-act="year" data-year="${y}" aria-expanded="${whole}">${whole ? `Only what mattered most in Year ${y}` : `Show all of Year ${y}`}</button>` : '';
      return { head: named(y), list: whole ? R : some, foot, bare: true };
    }), ...sealed];
  }
  const F = st.fold(worthy(all));
  if (page === 'today') return [{ head: '', list: tidy(F).filter(great) }];
  const by = new Map(), heads = page === 'year' ? SEASONS : ['Today', 'Yesterday', 'In the last ten days', 'Earlier this season'];
  for (const s of F) { const c = sim.calendar(s.t1), d = now.day - c.day, k = page === 'year' ? 3 - c.season : d < 1 ? 0 : d < 2 ? 1 : d <= 10 ? 2 : 3; if (!by.has(k)) by.set(k, []); by.get(k).push(s); }
  // (under a past season's heading a row gives the day itself: "last summer" on every row would only repeat the heading)
  return [...by].sort((a, b) => a[0] - b[0]).map(([k, list]) => ({ head: page === 'year' ? heads[3 - k] : heads[k], list: tidy(list).filter(great), bare: page === 'year' && 3 - k !== now.season }));
}
const EMPTY = { today: 'yet today', season: 'yet this season', year: 'yet this year', eras: 'enough for the years yet', away: 'while you were away' };
function draw(page) {
  if (page !== view.page) { view.page = page; view.more = 0; }
  const cap = STEP * (view.more + 1), secs = sections(page), seen = new Set(); view.rows = [];
  let out = `<div class="row zoomrow"><label class="check"><input type="checkbox" data-act="great" ${view.great ? 'checked' : ''}>Only the great events</label></div>`, shown = 0, older = 0, feet = 0;
  if (page === 'away') { const d = dateOf(sim.story.digest(view.away.from, { words: AWAY }).span.from); out += `<p class="muted" title="${esc(d.full)}">Since you were last here (${esc(d.rel)}), what mattered most first.</p>`; }
  for (const s of secs) {
    if (shown >= cap) { older += s.list.length; continue; }
    let rows = '';
    for (const x of s.list) { if (shown < cap) { rows += storyRow(x, view.rows.push(x) - 1, seen, !!s.bare); shown++; } else older++; }
    if (!rows && !s.foot) continue;
    if (s.foot) feet++;
    out += `${s.head ? `<h3>${esc(s.head)}</h3>` : ''}${rows ? `<ol class="chron">${rows}</ol>` : ''}${s.foot || ''}`;
  }
  if (!shown && !feet) return out + `<p class="muted">Nothing ${view.great ? 'great ' : page === 'away' ? 'worth telling happened ' : ''}${EMPTY[page]}.</p>`;
  if (older) out += `<button type="button" class="more" data-act="more">Earlier · ${older} more</button>`;
  return out;
}
// the key of what the page shows: drawn again only when it changes
const stamp = (page) => [page, sim.story.stamp(), view.great, view.more, [...view.open].join(','), [...view.unfold].join(','), [...view.years].join(','), view.away ? view.away.from : ''].join('|');
// A tap on a story row's own controls, for whichever page drew the rows (vw): 'Show all N lines' and 'Fold away', and the
// button for more of its lines. true: the page is to be drawn again.
export function rowAct(vw, name, el) {
  const r = el.closest('[data-s]'), st = r ? vw.rows[+r.dataset.s] : null; if (!st) return false;
  if (name === 'fold') { if (vw.unfold.has(st.key)) vw.unfold.delete(st.key); else vw.unfold.set(st.key, LINES); return true; }
  if (name === 'lines') { vw.unfold.set(st.key, (vw.unfold.get(st.key) || 0) + LINES); return true; }
  return false;
}
// a 'Why?' pressed: a line's by its id, a story's by its row ('s' and its number on the page)
export function rowWhy(vw, x) {
  let k = +x;
  if (String(x)[0] === 's') { const st = vw.rows[+String(x).slice(1)]; if (!st) return false; k = `s:${st.key}`; }
  if (vw.open.has(k)) vw.open.delete(k); else vw.open.add(k);
  return true;
}
function act(name, el) {
  if (name === 'great') { view.great = !!el.checked; view.more = 0; return true; }
  if (name === 'more') { view.more++; return true; }
  if (name === 'year') { const y = +el.dataset.year; if (view.years.has(y)) view.years.delete(y); else view.years.add(y); return true; }
  return rowAct(view, name, el);
}
const why = (x) => rowWhy(view, x);

// --- somebody coming back ------------------------------------------------------------------------------------------------
// away(from): what the catch-up card says of everything after line `from` (furniture.js catchUp): how many were born and
// died, and the five stories of most worth, numbered. Each: its date (a link to its line) and its village, its sentence
// (who somebody was then, briefly), and one row of buttons: 'Why?' unfolds its why in one line (where the why is another
// headline the card points at that number and does not say it twice) and 'Go there'. Then how many smaller things there
// are, a button that stays at the card's foot: the Chronicle opens on 'While away', which this also sets up.
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const wordOf = (n) => NUM[n] || String(n);
export function away(from) {
  const st = sim.story, all = st.stories({ since: from, words: AWAY }).stories, dg = st.digest(from, { words: AWAY }), seen = new Set(), n = dg.heads.length;
  const count = (type) => all.reduce((k, s) => k + (s.kind === type ? st.lines(s).filter((e) => e.type === type).length : 0), 0);
  view.away = { from };
  const heads = dg.heads.map((s, i) => {
    const L = st.lines(s), e = leadOf(s, L), d = dateOf(s.t0, s.t1), own = !!s.why && !s.whyAt;
    const btn = (s.whyAt ? `<span class="cu-see">Why: see number ${s.whyAt}, ${s.whyAt < i + 1 ? 'above' : 'below'}.</span>` : own ? '<button type="button" class="why2" data-cuwhy="1" aria-expanded="false">Why?</button>' : '')
      + (s.at ? `<button type="button" class="there" data-go="${s.at.x},${s.at.z}" data-open="e${e.id}">Go there</button>` : '');
    return `<li class="cu-h"><div class="cu-1"><b class="cu-k">${i + 1}.</b><a class="ln cu-d" href="#card-e${e.id}" data-ref="e${e.id}" title="${esc(d.full)}">${esc(d.rel)}</a>${placeHtml(st.where(s))}</div>`
      + `<span class="cu-s">${told(s.text, s.refs, e.t, e, seen, { card: true })}</span>${btn ? `<div class="cu-b2">${btn}</div>` : ''}${own ? `<div class="cu-y" hidden>${whyLine(s)}</div>` : ''}</li>`;
  });
  const lead = n === 1 ? 'One thing happened worth telling:' : dg.rest ? `The ${wordOf(n)} things that mattered most:` : `${wordOf(n).replace(/^./, (c) => c.toUpperCase())} things happened worth telling:`;
  const html = n
    ? `<p class="cu-n">${lead}</p><ol class="cu-list">${heads.join('')}</ol><div class="cu-foot"><button type="button" class="more cu-more" data-rest="1">${dg.rest ? `and ${dg.rest} smaller thing${dg.rest === 1 ? '' : 's'}` : 'Open the Chronicle'}</button></div>`
    : '<p class="cu-none">Nothing worth telling happened.</p>';
  return { born: count('birth'), died: count('death'), heads: n, rest: dg.rest, html };
}

export function install() {
  keepView('chronicle', () => ({ great: view.great, open: [...view.open], unfold: [...view.unfold], years: [...view.years], more: view.more, page: view.page, away: view.away && { ...view.away } }),      // (as lists: words a server could send)
    (o) => { Object.assign(view, { great: o.great, open: new Set(o.open), unfold: new Map(o.unfold), years: new Set(o.years), more: o.more, page: o.page, away: o.away }); view.rows = []; });
  UI.book(30, 'chronicle', {
    label: 'Chronicle', key: 'c', question: 'What happened, and why?',
    help: 'What happened that anyone would remember, told as stories: the newest stretch of time first, and in each what mattered most first. Pick an event to see why it happened: a line opens its card, "Why?" unfolds what led to it, "Go there" takes the picture to the place, and a story of several lines unfolds into them. "Only the great events" leaves out the everyday; Eras keeps only what shaped the years.',
    pages: () => [...ZOOMS.map(([id, label, short]) => ({ id, label, short })), ...(view.away ? [{ id: 'away', label: 'While away', short: 'Away' }] : [])], first: 'today', draw, stamp, act, why,
    rows: () => view.rows,                                                   // (the stories on the page, in order of drawing: a row's data-s is its place)
  });
}
