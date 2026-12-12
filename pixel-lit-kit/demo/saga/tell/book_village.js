// Emberwick Saga, the teller (beside the simulation since build 37; page/books.js and page/cards.js show it): the Village book (UI-1), how are we doing? One page for each village (‹ › and a swipe step
// between them), and each page is that village's own card: its head ('17 souls · founded ... · looks to ...'), the now
// (food in days, the fire), the gauge, and its sections, the stores, what is on their minds, what they need, who leads,
// what is being built and why, what stands, the people over the years, why everything stands where it does, customs and
// neighbours (build 25's History tab, village by village). The sections this file adds are registered as book sections
// with also: 'village', so the village's card (a tap on its green) shows them too: one registration, two places.
// Since build 31 a village's page tells its history from the record (sim.story.village), in one block under the heading
// 'Its history', first on the page: how it began and why (one row: the founding, which unfolds into the leaving and the
// founding as the record wrote them), its stories by year (the newest year open, the older years each behind a button;
// in each what mattered most: the Chronicle's own rows, 'Show all N lines', 'Why?', 'Go there'), whom it has looked to
// in turn, and how its numbers went year by year. 'How it began' and 'Its stories' stand open. These ask sim.story only
// while they are open.
// A reader: it keeps no state of the world's, writes nothing to it, and is drawn only while it is open.
import { UI, sim, S, VCOL, village, keepView } from './base.js?b=40';
import { A, pA, esc, many, thoughtWord } from './cards.js?b=40';
import { storyRow, rowAct, rowWhy, told, headHtml } from './book_chronicle.js?b=40';

// --- what is on their minds: why each chose what they are doing, and the thoughts weighing on them, tallied with names ---
function tally(v) {
  const folk = S.people.filter((p) => !p.gone && p.village === v.id && p.age >= 4), chose = new Map(), weigh = new Map();
  const add = (m, k, p) => { const l = m.get(k); if (l) l.push(p); else m.set(k, [p]); };
  for (const p of folk) {
    const w = p.why && p.why[0]; if (w) add(chose, w[2] ? `${w[0]}: ${w[2]}` : w[0], p);
    for (const t of p.th) if (Math.abs(t[1]) >= 0.04) add(weigh, `${t[1] < 0 ? '-' : '+'}${thoughtWord(t)}`, p);
  }
  const rank = (m) => [...m].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1));
  return { of: folk.length, chose: rank(chose), weigh: rank(weigh) };
}
const names = (list) => `${list.slice(0, 6).map((p) => pA(p.id)).join(', ')}${list.length > 6 ? ` and ${list.length - 6} more` : ''}`;
function mindsSum(v) {
  const t = tally(v), w = t.weigh[0], c = t.chose[0];
  if (w) return `${w[1].length} of ${t.of} weigh: ${w[0].slice(1).toLowerCase()}`;
  if (c) return `${c[1].length} of ${t.of} chose: ${c[0]}`;
  return 'Nothing weighing on anyone.';
}
function mindsBody(v) {
  const t = tally(v); let out = '';
  if (t.weigh.length) out += `<h4>Weighing on them</h4><ul class="tally">${t.weigh.slice(0, 8).map(([k, l]) => `<li class="${k[0] === '-' ? 'neg' : 'pos'}"><b>${l.length} of ${t.of}</b> <span>${esc(k.slice(1))}</span> <small>(${names(l)})</small></li>`).join('')}</ul>`;
  if (t.chose.length) out += `<h4>What they chose, and why</h4><ul class="tally">${t.chose.slice(0, 8).map(([k, l]) => `<li><b>${l.length} of ${t.of}</b> <span>${esc(k)}</span> <small>(${names(l)})</small></li>`).join('')}${t.chose.length > 8 ? `<li><small>and ${many(t.chose.length - 8, 'other reason')}</small></li>` : ''}</ul>`;
  return out || '<p class="muted">Nothing weighing on anyone.</p>';
}

// --- how it began: the founding, told once (the founding story: its sentence is the founding line, and 'Show all 2 lines'
// unfolds the leaving and the founding as the record wrote them), the cause on record under it, and what was founded
// from here. The same story is not told again among the village's stories below. ---
const TOP = 3, opened = new Map();
// what a village's history has open on this page: whys, unfolded stories, years shown whole, years opened (the newest
// stands open until it is shut); the rows of 'How it began' and of 'Its stories' are numbered apart (began, rows)
const histOf = (id) => { let vw = opened.get(id); if (!vw) opened.set(id, vw = { open: new Set(), unfold: new Map(), rows: [], whole: new Set(), years: new Map(), here: id, began: null }); return vw; };
const beganView = (vw) => vw.began || (vw.began = { open: new Set([`s:founding:${vw.here}`]), unfold: new Map(), rows: [], here: vw.here });
function beganBody(v) {
  const H = sim.story.village(v.id), f = H && H.founded; if (!f || f.id == null) return '<p class="muted">No record of how it began.</p>';
  const bw = beganView(histOf(v.id)), st = f.story, from = f.from != null ? village(f.from) : null; bw.rows = [];
  let out = '';
  if (st) out += `<ol class="chron">${storyRow(st, bw.rows.push(st) - 1, new Set(), false, bw)}</ol>`;
  else { const e = UI.resolve(`e${f.id}`)?.rec || null; out += `<ol class="chron"><li class="ev w3 cl"${e ? ` data-ref="e${f.id}"` : ''}>${headHtml({ rel: f.date, full: f.date }, null, null)}<span class="cl-t">${told(f.text, f.refs, f.t, e, null)}</span></li></ol>`; }
  if (!f.why && from) out += '<p class="muted">The record gives no cause for their leaving.</p>';
  if (H.daughters.length) out += `<p class="fam">Founded from here: ${H.daughters.map((d) => `${A(`v${d.id}`, d.name)} (${esc(d.date)})`).join(', ')}.</p>`;
  return out;
}
function beganAct(c, name, el) {
  const bw = beganView(histOf(c.rec.id));
  return name === 'why' ? rowWhy(bw, el.dataset.why) : rowAct(bw, name, el);
}
// --- who leads: whom it has looked to, in turn (the founding, and each time the village turned to somebody new) ---
function leadsBody(v) {
  const H = sim.story.village(v.id), heads = H ? H.heads : [];
  return heads.length ? `<ol class="chron">${heads.map((h) => `<li class="ev w2"${h.ev != null && UI.linkable(`e${h.ev}`) ? ` data-ref="e${h.ev}"` : ''}><span>${told(h.text, [`p${h.id}`], h.from, null, null)}</span></li>`).join('')}</ol>` : '<p class="muted">No record of whom it has looked to.</p>';
}
// --- its stories, year by year: the newest year first and open, each older year behind a button that says how many
// stories it holds; in a year the three that mattered most, and a button for the rest. A heading counts stories only (a
// story that runs over the new year stands whole under the year it began). The founding stands under 'How it began'. ---
export function yearsOf(H) { const skip = H.founded.story ? H.founded.story.key : ''; return H.years.map((y) => ({ year: y.year, stories: y.stories.filter((st) => st.key !== skip) })).filter((y) => y.stories.length); }
function storiesBody(v) {
  const H = sim.story.village(v.id), vw = histOf(v.id), seen = new Set(); vw.rows = [];
  const years = H ? yearsOf(H) : [];
  if (!years.length) return '<p class="muted">Nothing on record yet.</p>';
  let out = '';
  years.forEach((y, k) => {
    const all = y.stories.length, whole = vw.whole.has(y.year), open = vw.years.has(y.year) ? vw.years.get(y.year) : k === 0;
    out += `<h3 class="yr-h"><button type="button" class="yr-t" data-act="open" data-year="${y.year}" aria-expanded="${open}">Year ${y.year} <small>${many(all, 'story', 'stories')}</small></button></h3>`;
    if (!open) return;
    out += `<ol class="chron">${y.stories.slice(0, whole ? all : TOP).map((st) => storyRow(st, vw.rows.push(st) - 1, seen, true, vw)).join('')}</ol>`;
    if (all > TOP) out += `<button type="button" class="more yr" data-act="year" data-year="${y.year}" aria-expanded="${whole}">${whole ? `Only what mattered most in Year ${y.year}` : `Show all ${all} of Year ${y.year}`}</button>`;
  });
  return out;
}
function storiesAct(c, name, el) {
  const vw = histOf(c.rec.id);
  if (name === 'why') return rowWhy(vw, el.dataset.why);
  if (name === 'year') { const y = +el.dataset.year; if (vw.whole.has(y)) vw.whole.delete(y); else vw.whole.add(y); return true; }
  if (name === 'open') { const y = +el.dataset.year; vw.years.set(y, el.getAttribute('aria-expanded') !== 'true'); return true; }
  return rowAct(vw, name, el);
}
// --- its wars (build 33): every war it has been in, one row each, the Chronicle's own (how it began, its raids each way
// and the blows, how it ended; 'Show all N lines' unfolds every line of it); the summary says whom it is at war with now,
// or how many wars it has been in and when the last one ended ---
const warView = (vw) => vw.wars || (vw.wars = { open: new Set(), unfold: new Map(), rows: [], here: vw.here });
function warsOf(H) { const by = new Map(); if (H) for (const y of H.years) for (const st of y.stories) by.set(st.key, st); return H ? H.wars.map((w) => [w, by.get(w.key) || null]) : []; }
function warsSum(c) {
  const H = sim.story.village(c.rec.id), W = H ? H.wars : [], now = W.filter((w) => !w.ended);
  if (now.length) return ['at war now with ', ...now.flatMap((w, k) => [k ? (k === now.length - 1 ? ' and ' : ', ') : '', UI.L(`v${w.with}`, w.withName)]).filter((x) => x !== '')];
  const last = W[W.length - 1]; return last ? `${many(W.length, 'war')}; the last, with ${last.withName}, ended ${last.endedDate}` : '';
}
function warsBody(v) {
  const vw = warView(histOf(v.id)), L = warsOf(sim.story.village(v.id)); vw.rows = [];
  if (!L.length) return '<p class="muted">No wars on record.</p>';
  return `<ol class="chron">${L.map(([w, st]) => (st ? storyRow(st, vw.rows.push(st) - 1, new Set(), true, vw) : `<li class="ev w3"><span>${esc(w.text || `A war with ${w.withName}, from ${w.beganDate}.`)}</span></li>`)).join('')}</ol>`;
}
function warsAct(c, name, el) { const vw = warView(histOf(c.rec.id)); return name === 'why' ? rowWhy(vw, el.dataset.why) : rowAct(vw, name, el); }
// --- what stands (build 25's 'Built: ...') ---
const built = (v) => Object.entries(v.has).filter((x) => x[1] > 0 && x[0] !== 'hearth').map(([k, n]) => (n > 1 ? `${n} ${k}s` : k)).join(', ');
// --- the people over the years: build 25's graph, one line for each village and a pale one for everyone (this village's
// line twice as thick); under it, since build 31, this village's own head counts year by year, each with its day, its
// births, deaths and arrivals, and what the record keeps of the counts ---
// (made here as the rects of a 340 x 60 canvas and the words under it; page/cards.js draws them: graphNode)
function graph(v) {
  const W = 340, H = 60, rects = [];
  const vs = S.villages, hist = S.hist.length ? S.hist : [[0, S.people.length, ...vs.map((v) => v.pop)]], n = hist.length;
  const max = Math.max(10, ...hist.map((r) => r[1])), yOf = (v) => H - 2 - Math.round((v || 0) / max * (H - 5));
  const line = (get, color) => { let was = null; for (let x = 0; x < W; x++) { const y = yOf(get(hist[Math.round(x / (W - 1) * (n - 1))])); if (was == null) was = y; rects.push([x, Math.min(y, was), 1, Math.abs(y - was) + 1, color]); was = y; } };
  vs.forEach((u, i) => line((r) => r[2 + i], VCOL[u.color] || VCOL[0])); line((r) => r[1], '#efe3c8');
  const own = vs.indexOf(v); if (own >= 0) { const color = VCOL[v.color] || VCOL[0]; let was = null; for (let x = 0; x < W; x++) { const y = yOf(hist[Math.round(x / (W - 1) * (n - 1))][2 + own]); if (was == null) was = y; rects.push([x, Math.min(y, was) - 1, 1, Math.abs(y - was) + 2, color]); was = y; } }
  const key = `<p class="gkey">People alive, by village: ${vs.map((u) => `<i class="dot" style="background:${VCOL[u.color] || VCOL[0]}"></i>${esc(u.name)}`).join(' ')}. The pale line is everyone.${own >= 0 ? ` The thick line is ${esc(v.name)}.` : ''} Most at once: ${max > 10 || hist.some((r) => r[1] === max) ? Math.max(...hist.map((r) => r[1])) : max}.</p>`;
  const told2 = v ? sim.story.village(v.id) : null;
  const own2 = told2 && told2.numbers.years.length ? `<div class="vnum"><h4 class="hh">${esc(v.name)}, year by year</h4><ul class="tally">${told2.numbers.years.slice().reverse().map((yr) => `<li>${esc(yr.text)}</li>`).join('')}</ul><p class="muted">${esc(told2.numbers.gives)}</p></div>` : '';
  return { graph: { w: W, h: H, rects }, html: key + own2 };
}
// (the most this village has held at once, by the head counts the world keeps)
const most = (v) => { const col = 2 + S.villages.indexOf(v); return Math.max(v.pop, ...S.hist.map((r) => r[col] || 0)); };

const order = () => [...S.villages.filter((v) => v.pop), ...S.villages.filter((v) => !v.pop)];
export function install() {
  // (handed over as lists, words a server could send; taken back as the sets and maps they were)
  const part = (p) => p && { open: [...p.open], unfold: [...p.unfold], here: p.here }, back = (p) => p && { open: new Set(p.open), unfold: new Map(p.unfold), here: p.here, rows: [] };
  keepView('village', () => [...opened].map(([id, vw]) => [id, { open: [...vw.open], unfold: [...vw.unfold], whole: [...vw.whole], years: [...vw.years], here: vw.here, began: part(vw.began), wars: part(vw.wars) }]),
    (o) => { opened.clear(); for (const [id, vw] of o) opened.set(id, { open: new Set(vw.open), unfold: new Map(vw.unfold), whole: new Set(vw.whole), years: new Map(vw.years), here: vw.here, rows: [], began: back(vw.began), wars: back(vw.wars) }); });
  UI.book(10, 'village', {
    label: 'Village', key: 'v', question: 'How are we doing?', swipe: true,
    help: 'One page for each village: what they have in store, what is on their minds, what they need, how the village began and whom it has looked to, what is being built and why, how its numbers went, and its stories year by year. ‹ and › (or a swipe) go from one village to the next.',
    pages: () => order().map((v) => ({ id: String(v.id), label: v.name })), first: () => String(order()[0]?.id ?? ''),
    card: (page) => `v${page || order()[0]?.id}`, stamp: (page) => `${page}|${S.villages.length}`,
  });
  // The history, in one block, first on the page; then how things stand now
  UI.bookSection('village', 'h-history', 2.1, { label: 'Its history', also: 'village', heading: true, sum: () => '' });
  UI.bookSection('village', 'h-now', 9, { label: 'How it stands now', also: 'village', heading: true, when: (c) => c.rec.pop > 0, sum: () => '' });
  UI.bookSection('village', 'minds', 12, { label: 'What is on their minds', also: 'village', live: true, when: (c) => c.rec.pop > 0, sum: (c) => mindsSum(c.rec), body: (c) => mindsBody(c.rec) });
  const stamp = () => sim.story.stamp();
  UI.bookSection('village', 'began', 3, {
    label: 'How it began', also: 'village', stamp, act: beganAct,
    sum: (c) => { const from = c.rec.parent ? village(c.rec.parent) : null; return from ? ['founded by people who left ', UI.L(`v${from.id}`, from.name)] : 'founded by those who came over the hills'; },
    body: (c) => beganBody(c.rec),
  });
  UI.bookSection('village', 'leads', 5, {
    label: 'Who leads', also: 'village', when: (c) => c.rec.pop > 0, stamp,
    sum: (c) => { const h = sim.person(c.rec.head); return h && UI.kindOf(`p${h.id}`) === 'person' ? ['they look to ', UI.L(`p${h.id}`, `${h.name} ${h.family}`)] : 'nobody they all look to'; },
    body: (c) => leadsBody(c.rec),
  });
  UI.bookSection('village', 'built', 22, { label: 'What stands', also: 'village', row: true, when: (c) => c.rec.pop > 0 && !!built(c.rec), sum: (c) => `Built: ${built(c.rec)}.` });
  UI.bookSection('village', 'stories', 4, { label: 'Its stories', also: 'village', stamp, act: storiesAct, sum: () => 'year by year, the newest first; in a year, what mattered most first', body: (c) => storiesBody(c.rec) });
  UI.bookSection('village', 'wars', 4.5, { label: 'Its wars', also: 'village', stamp, act: warsAct, when: (c) => !!sim.story.village(c.rec.id)?.wars.length, sum: (c) => warsSum(c), body: (c) => warsBody(c.rec) });
  UI.bookSection('village', 'years', 6, { label: 'Over the years', also: 'village', when: () => S.hist.length > 1, sum: (c) => `${many(c.rec.pop, 'soul')} here now · at most ${most(c.rec)}`, body: (c) => graph(c.rec) });
}
