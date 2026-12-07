// Emberwick Saga, the page: the Village book (UI-1), how are we doing? One page for each village (‹ › and a swipe step
// between them), and each page is that village's own card: its head ('17 souls · founded ... · looks to ...'), the now
// (food in days, the fire), the gauge, and its sections, the stores, what is on their minds, what they need, who leads,
// what is being built and why, what stands, the people over the years, why everything stands where it does, customs and
// neighbours (build 25's History tab, village by village). The sections this file adds are registered as book sections
// with also: 'village', so the village's card (a tap on its green) shows them too: one registration, two places.
// A reader: it keeps no state of the world's, writes nothing to it, and is drawn only while it is open.
import { UI, sim, S, VCOL } from './hub.js?b=26';
import { pA, esc, many, evText, thoughtWord } from './cards.js?b=26';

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

// --- who leads: whom they look to, and how it came to be (the founding, and each time the village turned to somebody new) ---
const leadEvents = (v) => S.events.filter((e) => e.v === v.id && (e.type === 'head' || e.type === 'founding')).slice(-6).reverse();
// --- what stands (build 25's 'Built: ...') ---
const built = (v) => Object.entries(v.has).filter((x) => x[1] > 0 && x[0] !== 'hearth').map(([k, n]) => (n > 1 ? `${n} ${k}s` : k)).join(', ');
// --- the people over the years: build 25's graph, one line for each village and a pale one for everyone ---
function graph() {
  const box = document.createElement('div'), g = document.createElement('canvas'), W = 340, H = 60;
  g.className = 'graph'; g.width = W; g.height = H; box.append(g);
  const c = g.getContext('2d'), vs = S.villages, hist = S.hist.length ? S.hist : [[0, S.people.length, ...vs.map((v) => v.pop)]], n = hist.length;
  const max = Math.max(10, ...hist.map((r) => r[1])), yOf = (v) => H - 2 - Math.round((v || 0) / max * (H - 5));
  const line = (get, color) => { c.fillStyle = color; let was = null; for (let x = 0; x < W; x++) { const y = yOf(get(hist[Math.round(x / (W - 1) * (n - 1))])); if (was == null) was = y; c.fillRect(x, Math.min(y, was), 1, Math.abs(y - was) + 1); was = y; } };
  vs.forEach((v, i) => line((r) => r[2 + i], VCOL[v.color] || VCOL[0])); line((r) => r[1], '#efe3c8');
  const key = document.createElement('p'); key.className = 'gkey';
  key.innerHTML = `People alive, by village: ${vs.map((v) => `<i class="dot" style="background:${VCOL[v.color] || VCOL[0]}"></i>${esc(v.name)}`).join(' ')}. The pale line is everyone. Most at once: ${max > 10 || hist.some((r) => r[1] === max) ? Math.max(...hist.map((r) => r[1])) : max}.`;
  box.append(key);
  return box;
}
const peak = () => Math.max(S.people.length, ...S.hist.map((r) => r[1]));

const order = () => [...S.villages.filter((v) => v.pop), ...S.villages.filter((v) => !v.pop)];
export function installPage() {
  UI.book(10, 'village', {
    label: 'Village', key: 'v', question: 'How are we doing?', swipe: true,
    help: 'One page for each village: what they have in store, what is on their minds, what they need, whom they look to, what is being built and why, and why everything stands where it does. ‹ and › (or a swipe) go from one village to the next.',
    pages: () => order().map((v) => ({ id: String(v.id), label: v.name })), first: () => String(order()[0]?.id ?? ''),
    card: (page) => `v${page || order()[0]?.id}`, stamp: (page) => `${page}|${S.villages.length}`,
  });
  UI.bookSection('village', 'minds', 12, { label: 'What is on their minds', also: 'village', live: true, when: (c) => c.rec.pop > 0, sum: (c) => mindsSum(c.rec), body: (c) => mindsBody(c.rec) });
  UI.bookSection('village', 'leads', 18, {
    label: 'Who leads', also: 'village', when: (c) => c.rec.pop > 0,
    sum: (c) => { const h = sim.person(c.rec.head); return h && !S.dead[h.id] ? ['they look to ', UI.L(`p${h.id}`, `${h.name} ${h.family}`)] : 'nobody they all look to'; },
    body: (c) => { const l = leadEvents(c.rec); return l.length ? `<ol class="chron">${l.map((e) => `<li class="ev" data-ref="e${e.id}"><time>${esc(sim.calendar(e.t).label)}</time><span>${evText(e)}</span></li>`).join('')}</ol>` : '<p class="muted">No record of how it came to be.</p>'; },
  });
  UI.bookSection('village', 'built', 22, { label: 'What stands', also: 'village', row: true, when: (c) => c.rec.pop > 0 && !!built(c.rec), sum: (c) => `Built: ${built(c.rec)}.` });
  UI.bookSection('village', 'years', 32, { label: 'Over the years', also: 'village', when: () => S.hist.length > 1, sum: () => `${many(S.people.length, 'soul')} in the valley now · at most ${peak()}`, body: () => graph() });
}
