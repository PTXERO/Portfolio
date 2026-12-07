// Emberwick Saga, the page: the Chronicle (UI-1; on stories since build 29), what happened, and why. The record keeps one
// line for every thing that happened; the Chronicle shows it as stories (demo/saga/story.js, sim.story): a village's
// hunger with the food carried to it, one pair's quarrel, an outbreak from its first case to its last, one line each.
// Four zooms: Today, This season, This year and Eras (and, once somebody has come back, While away: everything since
// they left). The order a reader can follow: stretches of time, the newest first (This season: today, yesterday, the
// last ten days, earlier; This year: its seasons; Eras: its years, a year a heading), and inside a stretch what
// mattered most first (the story's worth, not a line's weight). A story stands in the stretch of its latest line.
// Each row: the date in words ("12 days ago", or a story's first and last day; the full date in its title), the
// village's colour, the sentence with links from the record's own refs and, at somebody's first mention on the page, who
// they were then; 'why' (the nearest cause of another kind on record, then what led to that; a sickness's true chain
// word for word, apart from what the village says), 'There' where it has a place. A story of several lines unfolds into
// those lines as the record wrote them, oldest first (a tap on the row or on 'Its N lines'); a story of one line opens
// that line's card, as every line does. 'Only the great events' keeps what mattered most; seventy stories at a time,
// and 'Earlier' for seventy more, back to the first day.
// A reader: it asks sim.story and keeps no state of the world's, writes nothing to it, and is drawn only while it is open.
import { UI, sim, village, VCOL } from './hub.js?b=29';
import { A, esc, causesHtml, whyCount, SICK } from './cards.js?b=29';
import { SEASONS } from '../world.js?b=29';

const ZOOMS = [['today', 'Today'], ['season', 'This season'], ['year', 'This year'], ['eras', 'Eras']];
const SPAN = { today: 'day', season: 'season', year: 'year', eras: 'all' };
const STEP = 70, LINES = 60;                                               // stories at a time; lines of an unfolded story at a time
const GREAT = 20, ERA = 20, ERA_GREAT = 40;                                // worth: what 'the great events' keeps; what a year of Eras keeps, and its great
export const AWAY = 'while you were away';                                 // how a sentence names the time somebody was gone
// the viewer's own: the toggle, the whys and the stories opened, the years of Eras shown whole, how far back, the stories
// drawn (a row's number is its place here), and the mark of the last return (the line before the time away)
const view = { great: false, open: new Set(), unfold: new Map(), years: new Set(), more: 0, page: '', rows: [], away: null };

// --- dates in words, names with who they were ----------------------------------------------------------------------------
// A date in words with the full date in its title; a story's first and last line where they are not the same day. Under
// a past year's heading (bare) the day of that year stands instead of "5 years ago" on every row.
export function dateOf(t0, t1 = t0, bare = false) {
  const a = sim.story.ago(t0), b = sim.story.ago(t1), full = a.full === b.full ? b.full : `${a.full} to ${b.full}`;
  if (bare) { const y = (x) => x.full.split(', ')[0], day = (x) => x.full.slice(y(x).length + 2); return { rel: a.full === b.full ? day(b) : y(a) === y(b) ? `${day(a)} to ${day(b)}` : full, full }; }
  return { rel: a.rel === b.rel ? b.rel : `${a.rel} to ${b.rel}`, full };
}
const timeHtml = (d) => `<time title="${esc(d.full)}">${esc(d.rel)}</time>`;
// (a line of an unfolded story: the day itself once it is too long ago to count in days, so that their order still reads)
const dayOf = (t) => { const d = dateOf(t); return /day/.test(d.rel) ? d : { rel: dateOf(t, t, sim.calendar(t).year === sim.calendar().year).rel, full: d.full }; };
// Who somebody was at the time of a line, for their first mention: what the record can truly say of then (a baby or a
// child with their age, their village, whom a village looked to; the trade only where the record still holds it), and,
// where it cannot say what they did then, what they are today, said as today's. '' : nothing can be said; null: the
// line itself says it (a child in the line of their birth).
function glossOf(id, t, e) {
  const g = sim.story.gloss(id, t, e); if (!g || !g.then) return '';
  const th = g.then, now = g.now;
  if (e && e.type === 'birth' && th.role === 'Infant') return null;
  if (th.leads != null || (th.role && th.role !== 'Villager')) return g.words;
  const today = !now ? '' : now.dead ? now.text : th.village != null && now.village === th.village ? (now.as ? `${now.as} today` : '') : now.text;
  return [g.words, today].filter(Boolean).join('; ');
}
// told(text, refs, t, e, seen): a sentence with its links (only the record's own refs), and after the first mention of
// each person not yet in `seen` who they were at hour t (e: the line, if it is one). Later mentions are bare.
export function told(text, refs, t, e, seen) {
  const parts = UI.linkify(text, refs); let out = '';
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (typeof p !== 'object') { out += esc(p); continue; }
    out += A(p.ref, p.text);
    if (!seen || !/^p\d+$/.test(p.ref)) continue;
    const id = +p.ref.slice(1); if (seen.has(id)) continue;
    if (/^['’]s/.test(typeof parts[i + 1] === 'string' ? parts[i + 1] : '')) continue;      // "Brawen's ...": their next plain mention says it
    const g = glossOf(id, t, e); if (g === null) continue;
    seen.add(id); if (g) out += `<span class="gl"> (${esc(g)})</span>`;
  }
  return out;
}
const who = (ids) => (ids || []).filter(Boolean).map((id) => `p${id}`);

// --- why -----------------------------------------------------------------------------------------------------------------
const causeLi = (c, d, cls = '', note = '') => `<li class="ev w${Math.min(5, c.w)} cause ${cls}" data-ref="e${c.id}" style="--d:${d}">${timeHtml(dateOf(c.t))}<span>${told(c.text, who(c.who), c.t, c, null)}</span>${note}</li>`;
// a line's own causes, as build 26 showed them (a sickness's true chain word for word: cards.js), the dates in words
function chainOf(e) {
  if (SICK.has(e.type)) return causesHtml(e);
  const chain = sim.why(e.id).slice(1);
  return `<ol class="chron">${chain.length ? chain.map(([c, d]) => causeLi(c, d)).join('') : '<li class="ev cause" style="--d:1"><span>No cause on record: it simply happened.</span></li>'}</ol>`;
}
// What a story's 'why' holds: { n: how many rows, html: () => them }, or null where the record has nothing of another
// kind to tell (a fight whose only causes are earlier fights: the sentence counts those). A sickness: its true chain and,
// apart, what the village says. Else the nearest cause of another kind (story.why), flagged where it is long-standing,
// and what led to that; a quarrel's is given as 'on record before it', since the record does not say which of a fight's
// causes set it off. A single line with no such cause: its own chain, as before, if anything in it is of another kind.
function whyOfStory(st, e) {
  if (st.kind === 'outbreak' || SICK.has(e.type)) return { n: Math.max(1, whyCount(e)), html: () => chainOf(e) };
  const w = st.why;
  if (w) {
    const chain = sim.why(w.id); if (!chain.length) return null;
    const c = chain[0][0], soft = st.kind === 'quarrel' ? 'soft' : '', old = w.old ? `<small>Long-standing: on record since ${esc(w.date)}.</small>` : '';
    if (SICK.has(c.type)) return { n: 1 + Math.max(1, whyCount(c)), html: () => `<ol class="chron">${causeLi(c, 1, soft, old)}</ol>${causesHtml(c)}` };
    return { n: chain.length, html: () => `<ol class="chron">${causeLi(c, 1, soft, old)}${chain.slice(1).map(([x, d]) => causeLi(x, d + 1)).join('')}</ol>` };
  }
  if (st.n > 1 || !e.because.length) return null;
  const chain = sim.why(e.id).slice(1);
  return chain.some(([c]) => c.type !== e.type) ? { n: chain.length, html: () => chainOf(e) } : null;
}
// The same in one line, for the card somebody coming back reads: the cause in the record's words (a link to its line),
// when it was, and whether it is long-standing; a sickness's true cause, and apart from it what the village says.
export function whyLine(st) {
  const w = st.why; if (!w) return '';
  const link = UI.linkable(`e${w.id}`) ? `<a class="ln" href="#card-e${w.id}" data-ref="e${w.id}">${esc(w.text)}</a>` : esc(w.text);
  if (w.said !== undefined || st.kind === 'outbreak') {
    const say = w.said ? `<span class="cu-say">${esc(w.said)}${w.says === 'none' ? '' : ` <small>${w.right ? 'That is right.' : 'That is wrong.'}</small>`}</span>` : '';
    return `<span class="cu-w">Why: ${link} <small>(The village does not know this.)</small></span>${say}`;
  }
  const d = dateOf(w.t);
  return `<span class="cu-w">${st.kind === 'quarrel' ? 'On record before it' : 'Why'}: ${link} <small title="${esc(d.full)}">(${esc(d.rel)}${w.old ? '; long-standing' : ''})</small></span>`;
}

// --- rows ----------------------------------------------------------------------------------------------------------------
const vcHtml = (v) => (v ? `<i class="vc" style="background:${VCOL[v.color] || VCOL[0]}" title="${esc(v.name)}"></i>` : '');
const becameHtml = (e) => { const t = sim.story.became(e.id); return t ? `<span class="became"><i class="flame" aria-hidden="true"></i>became ${A(`t${t.id}`, t.title)}</span>` : ''; };
// one line of the record, as build 26 showed it (its date now in words): a tap opens its card
function line(e, seen) {
  const n = whyCount(e), open = view.open.has(e.id);
  let out = `<li class="ev w${Math.min(5, e.w)} cl" data-ref="e${e.id}" data-e="${e.id}"><div class="cl-1">${timeHtml(dayOf(e.t))}${vcHtml(village(e.v))}<span class="cl-b">`;
  if (n > 0 || SICK.has(e.type)) out += `<button type="button" class="why2" data-why="${e.id}" aria-expanded="${open}">why (${Math.max(n, 1)})</button>`;
  if (e.x != null && e.z != null) out += `<button type="button" class="there" data-go="${e.x},${e.z}" title="Go to where it happened">There</button>`;
  out += `</span></div><span class="cl-t">${told(e.text, who(e.who), e.t, e, seen)}</span>${becameHtml(e)}</li>`;
  if (open) out += `<li class="cl-why">${chainOf(e)}</li>`;
  return out;
}
// the line a story is opened by (its lead), among its lines
const leadOf = (st, L) => L.find((x) => x.id === st.lead) || L[L.length - 1];
// one story: its sentence; of several lines, 'Its N lines' unfolds them; of one line, the row is that line's
function storyRow(st, i, seen, bare) {
  const L = sim.story.lines(st), e = leadOf(st, L), single = st.n === 1, y = whyOfStory(st, e), wopen = !!y && view.open.has(`s:${st.key}`), shown = view.unfold.get(st.key) || 0;
  const w = st.worth >= ERA_GREAT ? 4 : st.worth >= GREAT ? 3 : 2;       // (the sentence's colour follows what the story is worth, not its weightiest line)
  let out = `<li class="ev w${w} cl st" data-s="${i}" ${single ? `data-ref="e${e.id}" data-e="${e.id}"` : 'data-act="fold"'}><div class="cl-1">${timeHtml(dateOf(st.t0, st.t1, bare))}${vcHtml(village(st.villages[0]))}<span class="cl-b">`;
  if (y) out += `<button type="button" class="why2" data-why="s${i}" aria-expanded="${wopen}">why (${y.n})</button>`;
  if (st.at) out += `<button type="button" class="there" data-go="${st.at.x},${st.at.z}" title="Go to where it happened">There</button>`;
  out += `</span></div><span class="cl-t">${told(st.text, st.refs, e.t, e, seen)}${st.open ? ' <em class="going">Still going on.</em>' : ''}</span>`;
  out += single ? becameHtml(e) : `<button type="button" class="fold" data-act="fold" data-s="${i}" aria-expanded="${shown > 0}">${shown ? 'Fold away its' : 'Its'} ${st.n} lines</button>`;
  out += '</li>';
  if (wopen) out += `<li class="cl-why">${y.html()}</li>`;
  if (shown && !single) {
    const d = dateOf(st.t0, st.t1), more = L.length - shown;
    out += `<li class="cl-lines"><p class="muted">Its ${L.length} lines as the record has them, oldest first: ${esc(d.full)}.</p><ol class="chron">${L.slice(0, shown).map((x) => line(x, seen)).join('')}</ol>`;
    if (more > 0) out += `<button type="button" class="more" data-act="lines" data-s="${i}">${more} more of its lines</button>`;
    out += '</li>';
  }
  return out;
}

// --- the page ------------------------------------------------------------------------------------------------------------
// The stretches of time on a page, the newest first, each with its stories, the most worth first.
function sections(page) {
  const st = sim.story, now = sim.calendar(), keep = (list) => list.filter((s) => s.w >= 2 && (!view.great || s.worth >= GREAT));
  if (page === 'away') { const dg = st.digest(view.away.from, { words: AWAY }); return [{ head: '', list: keep([...dg.heads, ...dg.more]) }]; }
  const all = st.stories(SPAN[page]).stories;
  if (page === 'today') return [{ head: '', list: keep(all).sort(st.byWorth) }];
  if (page === 'eras') {
    const years = new Map(); for (const s of all) if (s.w >= 2) { if (!years.has(s.year)) years.set(s.year, []); years.get(s.year).push(s); }
    return [...years].sort((a, b) => b[0] - a[0]).map(([y, list]) => {
      // (a year's stories ranked among themselves: in the all-years listing worth counts every year together)
      const R = st.rank(list), some = R.filter((s) => s.worth >= (view.great ? ERA_GREAT : ERA)), whole = view.years.has(y);
      const foot = R.length > some.length ? `<button type="button" class="more yr" data-act="year" data-year="${y}" aria-expanded="${whole}">${whole ? `Only what mattered most in Year ${y}` : `All ${R.length} stories of Year ${y}`}</button>` : '';
      return { head: `Year ${y}`, list: whole ? R : some, foot, bare: y !== now.year };
    });
  }
  const by = new Map(), heads = page === 'year' ? SEASONS : ['Today', 'Yesterday', 'In the last ten days', 'Earlier this season'];
  for (const s of keep(all)) { const c = sim.calendar(s.t1), d = now.day - c.day, k = page === 'year' ? 3 - c.season : d < 1 ? 0 : d < 2 ? 1 : d <= 10 ? 2 : 3; if (!by.has(k)) by.set(k, []); by.get(k).push(s); }
  return [...by].sort((a, b) => a[0] - b[0]).map(([k, list]) => ({ head: page === 'year' ? heads[3 - k] : heads[k], list: list.sort(st.byWorth) }));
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
const rowOf = (el) => { const r = el.closest('[data-s]'); return r ? view.rows[+r.dataset.s] : null; };
function act(name, el) {
  if (name === 'great') { view.great = !!el.checked; view.more = 0; return true; }
  if (name === 'more') { view.more++; return true; }
  if (name === 'year') { const y = +el.dataset.year; if (view.years.has(y)) view.years.delete(y); else view.years.add(y); return true; }
  const st = rowOf(el); if (!st) return false;
  if (name === 'fold') { if (view.unfold.has(st.key)) view.unfold.delete(st.key); else view.unfold.set(st.key, LINES); return true; }
  if (name === 'lines') { view.unfold.set(st.key, (view.unfold.get(st.key) || 0) + LINES); return true; }
  return false;
}
// a 'why' pressed: a line's by its id, a story's by its row ('s' and its number on the page)
function why(x) {
  let k = +x;
  if (String(x)[0] === 's') { const st = view.rows[+String(x).slice(1)]; if (!st) return false; k = `s:${st.key}`; }
  if (view.open.has(k)) view.open.delete(k); else view.open.add(k);
  return true;
}

// --- somebody coming back ------------------------------------------------------------------------------------------------
// away(from): what the catch-up card says of everything after line `from` (furniture.js catchUp): how many were born and
// died, and the five stories of most worth, each with its date (a link to its line), its sentence, its why and 'There',
// then how many smaller things there are (a button: the Chronicle opens on 'While away', which this also sets up).
export function away(from) {
  const st = sim.story, all = st.stories({ since: from, words: AWAY }).stories, dg = st.digest(from, { words: AWAY }), seen = new Set();
  const count = (type) => all.reduce((n, s) => n + (s.kind === type ? st.lines(s).filter((e) => e.type === type).length : 0), 0);
  view.away = { from };
  const heads = dg.heads.map((s) => {
    const L = st.lines(s), e = leadOf(s, L), d = dateOf(s.t0, s.t1);
    return `<li class="cu-h"><a class="ln cu-d" href="#card-e${e.id}" data-ref="e${e.id}" title="${esc(d.full)}">${esc(d.rel)}</a><span class="cu-s">${told(s.text, s.refs, e.t, e, seen)}</span>${whyLine(s)}`
      + `${s.at ? `<button type="button" class="there" data-go="${s.at.x},${s.at.z}" data-open="e${e.id}" title="Go to where it happened">There</button>` : ''}</li>`;
  });
  const html = heads.length
    ? `<ol class="cu-list">${heads.join('')}</ol><button type="button" class="more cu-more" data-rest="1">${dg.rest ? `and ${dg.rest} smaller thing${dg.rest === 1 ? '' : 's'}` : 'Open the Chronicle'}</button>`
    : '<p class="cu-none">Nothing worth telling happened.</p>';
  return { born: count('birth'), died: count('death'), heads: dg.heads.length, rest: dg.rest, html };
}

export function installPage() {
  UI.book(30, 'chronicle', {
    label: 'Chronicle', key: 'c', question: 'What happened, and why?',
    help: 'What happened that anyone would remember, told as stories: the newest stretch of time first, and in each what mattered most first. Pick an event to see why it happened: a line opens its card, "why" unfolds what led to it, "There" takes the picture to the place, and a story of several lines unfolds into them. "Only the great events" leaves out the everyday; Eras keeps only what shaped the years.',
    pages: () => [...ZOOMS.map(([id, label]) => ({ id, label })), ...(view.away ? [{ id: 'away', label: 'While away' }] : [])], first: 'today', draw, stamp, act, why,
    rows: () => view.rows,                                                   // (the stories on the page, in order: a row's data-s is its place)
  });
}
