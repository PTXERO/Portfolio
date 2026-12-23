// Emberwick Saga, the teller (beside the simulation since build 37; page/books.js and page/cards.js show it): Lore (UI-1), what they believe. Build 25's Legends tab, by question:
//   By the fire       who is telling which tale at each village's fire now, or told last, to how many, why, and what they
//                     changed in the telling
//   Tales             every tale, newest first, filtered by how far it has gone (fresh news, in living memory, legend,
//                     myth, only in stone, lost); each row opens the tale's legend; the lost under the page's memo; tales
//                     that tell nearly the same thing gathered under one row with their count, which unfolds (build 32)
//   Told differently  a tale the villages tell their own ways: each village's commonest telling side by side, the words
//                     where they part marked, and the other ways told there folded under it (ways: the culture view's slot,
//                     MN7b)
//   Customs           one row for each custom, saying, taboo or belief: what it is, where and when it began and why (the
//                     line written as it began, and what that line was written for), the villages that keep it now (build 32)
//   Sagas             everything a village remembers, in order, as its best teller would tell it
//   More              rumours (the truth in the page's memo) and the places named after what happened there
// A reader: it keeps no state of the world's, writes nothing to it, and is drawn only while it is open.
import { UI, sim, S, VCOL, keepView } from './base.js?b=73';
import { A, pA, esc, cap, many, when } from './cards.js?b=73';
import { MOTIVE, STAGE } from '../legends.js?b=73';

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

// --- the tales: every tale, the newest first; tales that tell nearly the same thing gathered under one row that says how
// many ("The gifts to Sunby: 67 tales"), which unfolds into them (sim.story.tales) ---
function taleRow(t) {
  const sub = t.lost ? `lost ${t.lostDate}` : `${t.far ? 'older than anyone living' : t.date} · ${t.carriers ? `${many(t.carriers, 'person carries', 'people carry')} it` : 'nobody carries it'}${t.ways > 1 ? `, ${t.ways} ways` : ''}`;
  return `<li class="trow" data-ref="t${t.id}"><span class="tt"><b>${esc(t.title)}</b><span class="chip st-${t.stage}">${esc(t.stageWords)}</span></span><small>${esc(sub)}</small></li>`;
}
// a group: one row with its count, the stages of its tales, and how many carry the most carried of them; unfolded, its tales
function groupRow(g, rows) {
  const st = {}; for (const t of rows) st[t.stageWords] = (st[t.stageWords] || 0) + 1;
  const most = rows.reduce((m, t) => (t.carriers > m.carriers ? t : m), rows[0]);
  const sub = `the newest ${rows[0].date || 'older than anyone living'} · ${Object.entries(st).map(([k, n]) => `${n} ${k}`).join(', ')}`;
  return `<li class="tgroup"><details data-group="${esc(g.key)}"><summary><span class="tt"><b>${esc(g.title)}: ${many(g.n, 'tale')}</b></span><small>${esc(sub)}${most.carriers ? ` · the most carried, ${esc(most.title)}, by ${most.carriers}` : ''}</small></summary><ul class="rows">${rows.map(taleRow).join('')}</ul></details></li>`;
}
function tales() {
  const T = sim.story.tales(), all = T.tales, count = {}; for (const t of all) count[t.stage] = (count[t.stage] || 0) + 1;
  const keys = Object.keys(STAGE).filter((k) => count[k]);
  if (!keys.length) return '<p class="muted">Nothing has happened yet that anyone would tell.</p>';
  let out = `<div class="stages" role="group" aria-label="How far each tale has gone"><button type="button" class="chip" data-act="stage:" aria-pressed="${!view.stage}">all ${all.length}</button>${keys.map((k) => `<button type="button" class="chip st-${k}" data-act="stage:${k}" aria-pressed="${view.stage === k}">${count[k]} ${esc(STAGE[k])}</button>`).join('')}</div>`;
  const pick = (t) => !view.stage || t.stage === view.stage, byKey = new Map(T.groups.map((g) => [g.key, g]));
  // (a group stands where its newest tale would; a group of one, under a filter, is that tale's own row)
  const list = (L) => { const done = new Set(), rows = []; for (const t of L) { if (!t.group) { rows.push(taleRow(t)); continue; } if (done.has(t.group)) continue; done.add(t.group); const mine = L.filter((x) => x.group === t.group); rows.push(mine.length > 1 ? groupRow(byKey.get(t.group), mine) : taleRow(t)); } return rows.join(''); };
  const live = all.filter((t) => !t.lost && pick(t)), lost = all.filter((t) => t.lost && pick(t));
  if (T.groups.length && !view.stage) out += `<p class="lead">${many(all.length, 'tale')}. Those that tell nearly the same thing are gathered in one row (${T.groups.map((g) => `${esc(g.title)}, ${g.n}`).slice(0, 2).join('; ')}${T.groups.length > 2 ? `; and ${T.groups.length - 2} more` : ''}); tap one to unfold it.</p>`;
  if (live.length) out += `<ul class="rows">${list(live)}</ul>`;
  if (lost.length) out += `<h3>Lost · ${lost.length}</h3><p>${memo('Nobody alive can tell these. Only this page remembers them.')}</p><ul class="rows">${list(lost.sort((a, b) => b.lostDate.localeCompare(a.lostDate)))}</ul>`;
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
  if (!out.length) return vs.length < 2 ? '<p class="muted">Only one settlement tells the tales yet.</p>' : '<p class="muted">The settlements tell every tale they share the same way, for now.</p>';
  return `<p class="lead">${many(out.length, 'tale is', 'tales are')} told differently in the settlements.</p>${out.join('')}`;
}

// --- customs: one row for each custom, saying, taboo or belief, however many villages keep it: what it is, where and when it
// began and the line that tells it, why, and the villages that keep it now (sim.story.customs) ---
const HOW = { founders: 'had it from those who founded it', own: 'took it up on its own', unknown: '' };
function customs() {
  const C = sim.story.customs(); if (!C.length) return '<p class="muted">None yet. They grow out of the tales that are told most.</p>';
  return `<p class="lead">${many(C.length, 'custom, saying or belief', 'customs, sayings and beliefs')}, the oldest first.</p><ul class="rows gloss">${C.map((c) => {
    const vid = c.keep.length ? c.keep[0].v : c.began.v, b = c.began, line = b.line;
    const kept = c.keep.length ? c.keep.map((k) => `${A(`v${k.v}`, k.name)}${k.how !== 'began' && HOW[k.how] ? ` <small>(${HOW[k.how]}${k.how === 'own' ? `, ${esc(k.date)}` : ''})</small>` : ''}`).join(', ') : '';
    return `<li class="crow" data-ref="${esc(UI.refOf('custom', { k: c.k, since: (c.keep[0] || b).t }, vid))}"><span class="g-what"><b>${esc(cap(c.what))}</b> ${esc(c.text)}</span>`
      + `<span class="g-began">Began in ${A(`v${b.v}`, b.name)}, <time>${esc(b.date)}</time>${line ? `: ${A(`e${line.id}`, line.text)}` : '.'}</span>`
      + (c.why ? `<span class="g-why">Why: ${A(`e${c.why.id}`, c.why.text)} <time>${esc(c.why.date)}</time></span>` : '')
      + (c.tale ? `<small class="from">from ${A(`t${c.tale.id}`, c.tale.title)}</small>` : '')
      + `<span class="g-keep">${kept ? `Kept now in ${kept}` : 'No settlement keeps it now.'}</span></li>`;
  }).join('')}</ul>`;
}
function sagas() {
  const list = living().map((v) => [v, sim.saga(v)]).filter((x) => x[1] && x[1].parts.length);
  if (!list.length) return '<p class="muted">No settlement has a saga yet: nobody carries enough of what happened.</p>';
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

export function install() {
  keepView('lore', () => ({ stage: view.stage }), (o) => { view.stage = o.stage; });
  UI.book(40, 'lore', {
    label: 'Lore', key: 'l', question: 'What do they believe?',
    help: 'A tale lives in the heads of those who carry it. Every telling is one person choosing what to tell, to whom and why, and it can change in the telling. While somebody lives who saw it happen, a teller can be set right. After that, nobody can. Customs grow out of the tales told most; a saga is everything a settlement remembers, in order, in the words of whoever there carries the most of it.',
    pages: () => PAGES.map(([id, label]) => ({ id, label })), first: 'fire', draw, stamp, act,
  });
}
