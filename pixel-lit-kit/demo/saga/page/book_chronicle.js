// Emberwick Saga, the page: the Chronicle (UI-1), what happened, and why. One timeline, newest first, at four zooms: Today,
// This season, This year and Eras (build 25's 'The years' of the History tab merged in: a year a heading, its weightiest
// events under it), with 'Only the great events' on the zoom row. Each line: its date and the village's colour, the
// sentence with links from the record's own refs (a tap on the line opens the event's card), a folded 'why (n)' holding
// the cause chain (for a sickness, build 24's 'because' word for word), 'There' (44 px) where the event has a place, and
// the tale it became. Seventy lines at a time, and 'Earlier' for seventy more, back to the first day.
// A reader: it keeps no state of the world's, writes nothing to it, and is drawn only while it is open.
import { UI, sim, S, village, VCOL } from './hub.js?b=26';
import { A, esc, when, evText, causesHtml, SICK } from './cards.js?b=26';

const ZOOMS = [['today', 'Today'], ['season', 'This season'], ['year', 'This year'], ['eras', 'Eras']];
const STEP = 70;
const view = { great: false, open: new Set(), more: 0, page: '' };          // the viewer's own: the toggle, the folds opened, how far back

// how many links the 'why' holds: a sickness's true chain (up to three) and what is said of it, else the causes on record
function whyCount(e) {
  const b = SICK.has(e.type) && sim.C.sickBecause?.(e);
  if (b) return b.lines.length + (b.say ? 1 : 0);
  return sim.why(e.id).length - 1;
}
const taleOf = (e) => S.tales.find((t) => t.ev === e.id);
function line(e) {
  const v = village(e.v), n = whyCount(e), open = view.open.has(e.id), t = taleOf(e);
  let out = `<li class="ev w${Math.min(5, e.w)} cl" data-ref="e${e.id}" data-e="${e.id}"><div class="cl-1"><time>${esc(when(e.t))}</time>${v ? `<i class="vc" style="background:${VCOL[v.color] || VCOL[0]}" title="${esc(v.name)}"></i>` : ''}<span class="cl-b">`;
  if (n > 0 || SICK.has(e.type)) out += `<button type="button" class="why2" data-why="${e.id}" aria-expanded="${open}">why (${Math.max(n, 1)})</button>`;
  if (e.x != null && e.z != null) out += `<button type="button" class="there" data-go="${e.x},${e.z}" title="Go to where it happened">There</button>`;
  out += `</span></div><span class="cl-t">${evText(e)}</span>`;
  if (t) out += `<span class="became"><i class="flame" aria-hidden="true"></i>became ${A(`t${t.id}`, sim.title(t))}</span>`;
  out += '</li>';
  if (open) out += `<li class="cl-why">${causesHtml(e)}</li>`;
  return out;
}
function inSpan(page, now) {
  if (page === 'today') return (c) => c.day === now.day;
  if (page === 'season') return (c) => c.year === now.year && c.season === now.season;
  if (page === 'year') return (c) => c.year === now.year;
  return () => true;
}
function draw(page) {
  if (page !== view.page) { view.page = page; view.more = 0; }
  const now = sim.calendar(), min = page === 'eras' ? (view.great ? 5 : 4) : view.great ? 3 : 2, fits = inSpan(page, now), cap = STEP * (view.more + 1);
  let out = `<div class="row zoomrow"><label class="check"><input type="checkbox" data-act="great" ${view.great ? 'checked' : ''}>Only the great events</label></div>`;
  const list = []; let older = 0;
  for (let i = S.events.length - 1; i >= 0; i--) {
    const e = S.events[i]; if (e.w < min) continue;
    if (!fits(sim.calendar(e.t))) { if (page !== 'eras') break; continue; }
    if (list.length < cap) list.push(e); else older++;
  }
  if (!list.length) return out + `<p class="muted">${page === 'today' ? 'Nothing yet today.' : page === 'season' ? 'Nothing yet this season.' : page === 'year' ? 'Nothing yet this year.' : 'Nothing great enough for the years yet.'}</p>`;
  if (page === 'eras') {
    let year = null;
    for (const e of list) { const y = sim.calendar(e.t).year; if (y !== year) { if (year !== null) out += '</ol>'; year = y; out += `<h3>Year ${y}</h3><ol class="chron">`; } out += line(e); }
    out += '</ol>';
  } else out += `<ol class="chron">${list.map(line).join('')}</ol>`;
  if (older) out += `<button type="button" class="more" data-act="more">Earlier · ${older} more</button>`;
  return out;
}
// the key of what the page shows: drawn again only when it changes
const stamp = (page) => [page, S.events.length, S.events[S.events.length - 1]?.id, S.tales.length, view.great, view.more, [...view.open].join(','), sim.calendar().day].join('|');
function act(name, el) {
  if (name === 'great') { view.great = !!el.checked; view.more = 0; return true; }
  if (name === 'more') { view.more++; return true; }
  return false;
}
function why(id) { if (view.open.has(id)) view.open.delete(id); else view.open.add(id); return true; }

export function installPage() {
  UI.book(30, 'chronicle', {
    label: 'Chronicle', key: 'c', question: 'What happened, and why?',
    help: 'Everything that happened that anyone would remember, newest first. Pick an event to see why it happened: a line opens its card, "why" unfolds what led to it, "There" takes the picture to the place. "Only the great events" leaves out the everyday; Eras keeps only what shaped the years.',
    pages: () => ZOOMS.map(([id, label]) => ({ id, label })), first: 'today', draw, stamp, act, why,
  });
}
