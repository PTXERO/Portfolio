// Emberwick Saga, the page: Lore (UI-1), what they believe. Build 25's Legends tab, by question:
//   By the fire       who is telling which tale at each village's fire now, or told last, to how many, why, and what they
//                     changed in the telling
//   Tales             every tale, newest first, filtered by how far it has gone (fresh news, in living memory, legend,
//                     myth, only in stone, lost); each row opens the tale's card; the lost under the page's memo
//   Told differently  a tale the villages tell their own ways: each village's commonest telling side by side, the words
//                     where they part marked, and the other ways told there folded under it (ways: the culture view's slot,
//                     MN7b)
//   Customs           each village's customs, sayings and beliefs, each from the tale it grew out of
//   Sagas             everything a village remembers, in order, as its best teller would tell it
//   More              rumours (the truth in the page's memo) and the places named after what happened there
// A reader: it keeps no state of the world's, writes nothing to it, and is drawn only while it is open.
import { UI, sim, S, VCOL } from './hub.js?b=30';
import { A, pA, esc, cap, many, when } from './cards.js?b=30';
import { MOTIVE, STAGE } from '../legends.js?b=30';

const PAGES = [['fire', 'By the fire'], ['tales', 'Tales'], ['differ', 'Told differently'], ['customs', 'Customs'], ['sagas', 'Sagas'], ['more', 'More']];
const view = { stage: '' };
const quote = (text) => `“${esc(text)}”`;
const dot = (v) => `<i class="dot" style="background:${VCOL[v.color] || VCOL[0]}"></i>`;
const memo = (text) => `<span class="memo" role="note"><span class="pm" aria-hidden="true" title="Only the page knows this"></span>${esc(text)}</span>`;
const living = () => S.villages.filter((v) => v.pop);

// --- by the fire (build 25's fireside, word for word) ---
function fireside(v) {
  const st = S, lt = v.lastTold, live = v.telling && v.telling.until > st.t ? v.telling : null, cur = live || lt, by = cur && sim.person(cur.by), tale = cur && st.tales.find((t) => t.id === cur.tale);
  let out = `<div class="fire${live ? ' live' : ''}"><span>${dot(v)}${A(`v${v.id}`, v.name)}${live ? ' · a tale is being told now' : lt ? ` · last told ${esc(when(lt.t))}` : ''}</span>`;
  if (!by || !tale) return out + '<p class="muted">No tale has been told at this fire yet.</p></div>';
  out += `<p>${pA(by.id)} ${live ? 'is telling' : 'told'} ${A(`t${tale.id}`, sim.title(tale))}${live ? '' : ` to ${many(cur.sat ?? cur.n, 'listener')}${cur.n > (cur.sat ?? cur.n) ? ` (${cur.n} heard it in all)` : ''}`}. <small>${quote(cap(cur.why) + '.')}</small></p>`;
  if (live) out += `<blockquote>${esc(sim.taleText(tale, cur.ver))}</blockquote>`;
  if (cur.note) out += `<p class="drift">${esc(by.name)} ${esc(cur.note)} <small>· ${esc(MOTIVE[cur.how] || cur.how)}</small></p>`;
  if (!live && cur.obj) out += `<p class="warn">${pA(cur.obj)} would not let that pass, and said so.</p>`;
  return out + '</div>';
}

// --- the tales ---
function carriers() { const c = new Map(); for (const p of S.people) if (!p.gone) for (const k in p.lore) { const l = c.get(+k); if (l) l.push(p); else c.set(+k, [p]); } return c; }
function taleRow(t, carr) {
  const who = carr.get(t.id) || [], ways = new Set(who.map((p) => p.lore[t.id][0]));
  const sub = t.lost ? `lost ${when(t.lost)}` : `${t.far ? 'older than anyone living' : when(t.t)} · ${who.length ? `${many(who.length, 'person carries', 'people carry')} it` : 'nobody carries it'}${ways.size > 1 ? `, ${ways.size} ways` : ''}`;
  return `<li class="trow" data-ref="t${t.id}"><span class="tt"><b>${esc(sim.title(t))}</b><span class="chip st-${t.stage}">${esc(STAGE[t.stage] || t.stage)}</span></span><small>${esc(sub)}</small></li>`;
}
function tales() {
  const carr = carriers(), count = {}; for (const t of S.tales) count[t.stage] = (count[t.stage] || 0) + 1;
  const keys = Object.keys(STAGE).filter((k) => count[k]);
  if (!keys.length) return '<p class="muted">Nothing has happened yet that anyone would tell.</p>';
  let out = `<div class="stages" role="group" aria-label="How far each tale has gone"><button type="button" class="chip" data-act="stage:" aria-pressed="${!view.stage}">all ${S.tales.length}</button>${keys.map((k) => `<button type="button" class="chip st-${k}" data-act="stage:${k}" aria-pressed="${view.stage === k}">${count[k]} ${esc(STAGE[k])}</button>`).join('')}</div>`;
  const pick = (t) => !view.stage || t.stage === view.stage;
  const live = S.tales.filter((t) => !t.lost && pick(t)).sort((a, b) => b.t - a.t || b.id - a.id), lost = S.tales.filter((t) => t.lost && pick(t)).sort((a, b) => b.lost - a.lost);
  if (live.length) out += `<ul class="rows">${live.map((t) => taleRow(t, carr)).join('')}</ul>`;
  if (lost.length) out += `<h3>Lost · ${lost.length}</h3><p>${memo('Nobody alive can tell these. Only this page remembers them.')}</p><ul class="rows">${lost.map((t) => taleRow(t, carr)).join('')}</ul>`;
  return out;
}

// --- told differently: each village's commonest telling, side by side, the words where they part marked ---
const words = (s) => s.split(/(\s+)/).filter((w) => w.length);
// the words of a that are not in the longest run the two tellings share, marked
function marked(a, b) {
  const x = words(a).filter((w) => !/^\s+$/.test(w)), y = words(b).filter((w) => !/^\s+$/.test(w)), n = x.length, m = y.length;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const keep = new Uint8Array(n); for (let i = 0, j = 0; i < n && j < m;) { if (x[i] === y[j]) { keep[i] = 1; i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  return x.map((w, i) => (keep[i] ? esc(w) : `<mark>${esc(w)}</mark>`)).join(' ');
}
function differ() {
  const vs = living(), out = [];
  for (const t of S.tales.filter((x) => !x.lost).sort((a, b) => b.t - a.t || b.id - a.id)) {
    const held = vs.map((v) => [v, sim.held(t, v)]).filter(([, hd]) => hd.ver != null);
    if (held.length < 2 || new Set(held.map(([, hd]) => hd.ver)).size < 2) continue;
    const texts = held.map(([, hd]) => sim.taleText(t, hd.ver));
    out.push(`<article class="differ"><h4>${A(`t${t.id}`, sim.title(t))}</h4><div class="side">${held.map(([v, hd], i) => {
      const other = texts[(i + 1) % texts.length], rest = hd.ways.filter(([ver]) => ver !== hd.ver);
      return `<div class="ver"><span>${dot(v)}${A(`v${v.id}`, v.name)} · ${hd.n} of ${hd.of} know it · told ${t.told[v.id] || 0}× by the fire${hd.stone != null ? ' · cut in stone' : ''}</span><p>“${marked(texts[i], other)}”</p>${rest.length ? `<details><summary>${many(rest.length, 'other way')} told here</summary>${rest.map(([ver, c]) => `<p><small>${c} ${c === 1 ? 'tells' : 'tell'} it</small> ${quote(sim.taleText(t, ver))}</p>`).join('')}</details>` : ''}</div>`;
    }).join('')}</div></article>`);
  }
  if (!out.length) return vs.length < 2 ? '<p class="muted">Only one village tells the tales yet.</p>' : '<p class="muted">The villages tell every tale they share the same way, for now.</p>';
  return `<p class="lead">${many(out.length, 'tale is', 'tales are')} told differently in the villages.</p>${out.join('')}`;
}

// --- customs, sagas, more ---
function customs() {
  let out = '';
  for (const v of living()) if (v.customs.length) out += `<h3>${dot(v)}${A(`v${v.id}`, v.name)}</h3><ul class="rows">${v.customs.map((c) => { const t = c.tale ? S.tales.find((x) => x.id === c.tale) : null; return `<li class="crow" data-ref="${UI.refOf('custom', c, v.id)}"><span>${esc(c.text)}</span>${t ? `<small class="from">from ${A(`t${t.id}`, sim.title(t))}</small>` : ''}</li>`; }).join('')}</ul>`;
  return out || '<p class="muted">None yet. They grow out of the tales that are told most.</p>';
}
function sagas() {
  const list = living().map((v) => [v, sim.saga(v)]).filter((x) => x[1] && x[1].parts.length);
  if (!list.length) return '<p class="muted">No village has a saga yet: nobody carries enough of what happened.</p>';
  return list.map(([v, sg]) => `<details class="sagatext"><summary>The saga of ${esc(v.name)}, as ${esc(sg.teller.name)} tells it · ${many(sg.parts.length, 'tale')}</summary>${sg.parts.map((x) => `<p>${esc(x.text)}</p>`).join('')}</details>`).join('');
}
function more() {
  let out = '';
  const rum = S.rumours.slice(-12).reverse();
  out += '<h3>Rumours</h3>' + (rum.length ? rum.map((r) => `<p class="${r.about === r.truth ? '' : 'warn'}">${esc(S.villages.find((v) => v.id === r.v)?.name)} ${r.open ? 'believes' : 'believed'} ${pA(r.about)} a thief. ${r.about === r.truth ? memo('True.') : `${memo('False: it was ')}${pA(r.truth)}.${r.open ? '' : ' The truth came out.'}`}</p>`).join('') : '<p class="muted">None.</p>');
  out += '<h3>Named places</h3>' + (S.places.length ? `<ul class="rows">${S.places.map((p) => `<li class="prow" data-ref="pl${p.id}"><span>${esc(p.name)}</span><button type="button" class="there" data-go="${p.x},${p.z}">Go there</button></li>`).join('')}</ul>` : '<p class="muted">No place has a name yet.</p>');
  return out;
}

const DRAW = { fire: () => living().map(fireside).join('') || '<p class="muted">Nobody lives in the valley.</p>', tales, differ, customs, sagas, more };
const draw = (page) => (DRAW[page] || DRAW.fire)();
const stamp = (page) => [page, S.tales.length, S.loreRev, S.events.length, view.stage, page === 'fire' ? S.villages.map((v) => `${v.telling && v.telling.until > S.t ? v.telling.tale : ''}:${v.lastTold?.t ?? ''}`).join(',') : '', page === 'more' ? `${S.rumours.length}:${S.places.length}` : ''].join('|');
function act(name) { if (name.startsWith('stage:')) { view.stage = name.slice(6) === view.stage ? '' : name.slice(6); return true; } return false; }

export function installPage() {
  UI.book(40, 'lore', {
    label: 'Lore', key: 'l', question: 'What do they believe?',
    help: 'A tale lives in the heads of those who carry it. Every telling is one person choosing what to tell, to whom and why, and it can change in the telling. While somebody lives who saw it happen, a teller can be set right. After that, nobody can. Customs grow out of the tales told most; a saga is everything a village remembers, in order, in the words of whoever there carries the most of it.',
    pages: () => PAGES.map(([id, label]) => ({ id, label })), first: 'fire', draw, stamp, act,
  });
}
