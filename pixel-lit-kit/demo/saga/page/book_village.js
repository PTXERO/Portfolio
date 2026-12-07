// Emberwick Saga, the page: the Village book (UI-1), how are we doing? One page for each village (‹ › and a swipe step
// between them), and each page is that village's own card: its head ('17 souls · founded ... · looks to ...'), the now
// (food in days, the fire), the gauge, and its sections, the stores, what is on their minds, what they need, who leads,
// what is being built and why, what stands, the people over the years, why everything stands where it does, customs and
// neighbours (build 25's History tab, village by village). The sections this file adds are registered as book sections
// with also: 'village', so the village's card (a tap on its green) shows them too: one registration, two places.
// Since build 31 a village's page tells its history from the record (sim.story.village): how it began and why, whom it has
// looked to in turn, how its numbers went year by year, and its stories by year, the newest year first and in each what
// mattered most (the Chronicle's own rows: 'Show all N lines', 'Why?', 'Go there'). These ask sim.story only when opened.
// A reader: it keeps no state of the world's, writes nothing to it, and is drawn only while it is open.
import { UI, sim, S, VCOL, village } from './hub.js?b=29';
import { A, pA, esc, many, thoughtWord } from './cards.js?b=29';
import { storyRow, rowAct, rowWhy, told, timeHtml, headHtml, beforeOf } from './book_chronicle.js?b=29';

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

// --- how it began: the leaving and the founding as the record wrote them, the cause on record, and what was founded from here ---
const day = (date) => ({ rel: date, full: date });
function beganBody(v) {
  const H = sim.story.village(v.id), f = H && H.founded; if (!f || f.id == null) return '<p class="muted">No record of how it began.</p>';
  const e = UI.resolve(`e${f.id}`)?.rec || null, led = f.led && UI.resolve(`e${f.led.id}`)?.rec, seen = new Set(), w = f.why, from = f.from != null ? village(f.from) : null;
  let out = '<ol class="chron">';
  if (led) out += `<li class="ev w2 cl" data-ref="e${led.id}">${headHtml(day(sim.story.ago(led.t).full), null, null)}<span class="cl-t">${told(f.led.text, f.refs, led.t, led, seen)}</span></li>`;
  out += `<li class="ev w3 cl"${e ? ` data-ref="e${f.id}"` : ''}>${headHtml(led && sim.calendar(led.t).day === sim.calendar(f.t).day ? { rel: 'the same day', full: f.date } : day(f.date), null, e && e.x != null && e.z != null ? [`<button type="button" class="there" data-go="${e.x},${e.z}">Go there</button>`] : null)}<span class="cl-t">${told(f.text, f.refs, f.t, e, seen)}</span></li>`;
  if (w) out += `<li class="cl-why"><ol class="chron"><li class="ev cause"${w.id != null && UI.linkable(`e${w.id}`) ? ` data-ref="e${w.id}"` : ''} style="--d:1">${timeHtml(beforeOf(w.t, f.t))}<span>${esc(w.text)}</span></li></ol></li>`;
  out += '</ol>';
  if (!w && from) out += '<p class="muted">The record gives no cause for their leaving.</p>';
  if (H.daughters.length) out += `<p class="fam">Founded from here: ${H.daughters.map((d) => `${A(`v${d.id}`, d.name)} (${esc(d.date)})`).join(', ')}.</p>`;
  return out;
}
// --- who leads: whom it has looked to, in turn (the founding, and each time the village turned to somebody new) ---
function leadsBody(v) {
  const H = sim.story.village(v.id), heads = H ? H.heads : [];
  return heads.length ? `<ol class="chron">${heads.map((h) => `<li class="ev w2"${h.ev != null && UI.linkable(`e${h.ev}`) ? ` data-ref="e${h.ev}"` : ''}><span>${told(h.text, [`p${h.id}`], h.from, null, null)}</span></li>`).join('')}</ol>` : '<p class="muted">No record of whom it has looked to.</p>';
}
// --- its stories, year by year: the newest year first; in each the three that mattered most, and a button for the rest ---
const TOP = 3, opened = new Map();
const histOf = (id) => { let vw = opened.get(id); if (!vw) opened.set(id, vw = { open: new Set(), unfold: new Map(), rows: [], whole: new Set(), here: id }); return vw; };
function storiesBody(v) {
  const H = sim.story.village(v.id), vw = histOf(v.id), seen = new Set(); vw.rows = [];
  if (!H || !H.years.length) return '<p class="muted">Nothing on record yet.</p>';
  let out = '';
  for (const y of H.years) {
    const all = y.stories.length, whole = vw.whole.has(y.year);
    out += `<h3 class="yr-h">Year ${y.year} <small>${many(y.lines, 'line')} in ${many(all, 'story', 'stories')}</small></h3><ol class="chron">${y.stories.slice(0, whole ? all : TOP).map((st) => storyRow(st, vw.rows.push(st) - 1, seen, true, vw)).join('')}</ol>`;
    if (all > TOP) out += `<button type="button" class="more yr" data-act="year" data-year="${y.year}" aria-expanded="${whole}">${whole ? `Only what mattered most in Year ${y.year}` : `Show all ${all} of Year ${y.year}`}</button>`;
  }
  return out;
}
function storiesAct(c, name, el) {
  const vw = histOf(c.rec.id);
  if (name === 'why') return rowWhy(vw, el.dataset.why);
  if (name === 'year') { const y = +el.dataset.year; if (vw.whole.has(y)) vw.whole.delete(y); else vw.whole.add(y); return true; }
  return rowAct(vw, name, el);
}
// --- what stands (build 25's 'Built: ...') ---
const built = (v) => Object.entries(v.has).filter((x) => x[1] > 0 && x[0] !== 'hearth').map(([k, n]) => (n > 1 ? `${n} ${k}s` : k)).join(', ');
// --- the people over the years: build 25's graph, one line for each village and a pale one for everyone (this village's
// line twice as thick); under it, since build 31, this village's own head counts year by year, each with its day, its
// births, deaths and arrivals, and what the record keeps of the counts ---
function graph(v) {
  const box = document.createElement('div'), g = document.createElement('canvas'), W = 340, H = 60;
  g.className = 'graph'; g.width = W; g.height = H; box.append(g);
  const c = g.getContext('2d'), vs = S.villages, hist = S.hist.length ? S.hist : [[0, S.people.length, ...vs.map((v) => v.pop)]], n = hist.length;
  const max = Math.max(10, ...hist.map((r) => r[1])), yOf = (v) => H - 2 - Math.round((v || 0) / max * (H - 5));
  const line = (get, color) => { c.fillStyle = color; let was = null; for (let x = 0; x < W; x++) { const y = yOf(get(hist[Math.round(x / (W - 1) * (n - 1))])); if (was == null) was = y; c.fillRect(x, Math.min(y, was), 1, Math.abs(y - was) + 1); was = y; } };
  vs.forEach((u, i) => line((r) => r[2 + i], VCOL[u.color] || VCOL[0])); line((r) => r[1], '#efe3c8');
  const own = vs.indexOf(v); if (own >= 0) { c.fillStyle = VCOL[v.color] || VCOL[0]; let was = null; for (let x = 0; x < W; x++) { const y = yOf(hist[Math.round(x / (W - 1) * (n - 1))][2 + own]); if (was == null) was = y; c.fillRect(x, Math.min(y, was) - 1, 1, Math.abs(y - was) + 2); was = y; } }
  const key = document.createElement('p'); key.className = 'gkey';
  key.innerHTML = `People alive, by village: ${vs.map((u) => `<i class="dot" style="background:${VCOL[u.color] || VCOL[0]}"></i>${esc(u.name)}`).join(' ')}. The pale line is everyone.${own >= 0 ? ` The thick line is ${esc(v.name)}.` : ''} Most at once: ${max > 10 || hist.some((r) => r[1] === max) ? Math.max(...hist.map((r) => r[1])) : max}.`;
  box.append(key);
  const told2 = v ? sim.story.village(v.id) : null;
  if (told2 && told2.numbers.years.length) {
    const own2 = document.createElement('div'); own2.className = 'vnum';
    own2.innerHTML = `<h4 class="hh">${esc(v.name)}, year by year</h4><ul class="tally">${told2.numbers.years.map((yr) => `<li>${esc(yr.text)}</li>`).join('')}</ul><p class="muted">${esc(told2.numbers.gives)}</p>`;
    box.append(own2);
  }
  return box;
}
const peak = () => Math.max(S.people.length, ...S.hist.map((r) => r[1]));

const order = () => [...S.villages.filter((v) => v.pop), ...S.villages.filter((v) => !v.pop)];
export function installPage() {
  UI.book(10, 'village', {
    label: 'Village', key: 'v', question: 'How are we doing?', swipe: true,
    help: 'One page for each village: what they have in store, what is on their minds, what they need, how the village began and whom it has looked to, what is being built and why, how its numbers went, and its stories year by year. ‹ and › (or a swipe) go from one village to the next.',
    pages: () => order().map((v) => ({ id: String(v.id), label: v.name })), first: () => String(order()[0]?.id ?? ''),
    card: (page) => `v${page || order()[0]?.id}`, stamp: (page) => `${page}|${S.villages.length}`,
  });
  UI.bookSection('village', 'minds', 12, { label: 'What is on their minds', also: 'village', live: true, when: (c) => c.rec.pop > 0, sum: (c) => mindsSum(c.rec), body: (c) => mindsBody(c.rec) });
  const stamp = () => sim.story.stamp();
  UI.bookSection('village', 'began', 16, {
    label: 'How it began', also: 'village', stamp,
    sum: (c) => { const from = c.rec.parent ? village(c.rec.parent) : null; return from ? ['founded by people who left ', UI.L(`v${from.id}`, from.name)] : 'founded by those who came over the hills'; },
    body: (c) => beganBody(c.rec),
  });
  UI.bookSection('village', 'leads', 18, {
    label: 'Who leads', also: 'village', when: (c) => c.rec.pop > 0, stamp,
    sum: (c) => { const h = sim.person(c.rec.head); return h && UI.kindOf(`p${h.id}`) === 'person' ? ['they look to ', UI.L(`p${h.id}`, `${h.name} ${h.family}`)] : 'nobody they all look to'; },
    body: (c) => leadsBody(c.rec),
  });
  UI.bookSection('village', 'built', 22, { label: 'What stands', also: 'village', row: true, when: (c) => c.rec.pop > 0 && !!built(c.rec), sum: (c) => `Built: ${built(c.rec)}.` });
  UI.bookSection('village', 'years', 32, { label: 'Over the years', also: 'village', when: () => S.hist.length > 1, sum: () => `${many(S.people.length, 'soul')} in the valley now · at most ${peak()}`, body: (c) => graph(c.rec) });
  UI.bookSection('village', 'stories', 34, { label: 'Its stories', also: 'village', stamp, act: storiesAct, sum: () => 'year by year, the newest first; in each what mattered most', body: (c) => storiesBody(c.rec) });
}
