// Emberwick, the new page: the family tree, drawn from the record's own kin (read.kin: who each person's mother, father
// and spouse are, when they were born and died). It starts at the first of the line on record, who carry a mark of where
// they came from; only the branch that leads to the person asked for is open, and every other branch opens in place at
// a tap. A slider takes the tree back through the years. "Taught by" draws who had their tales from whom.
import { $, $$, html, raw, IC, px, face, avatar, because, setHtml, cap, many } from './dom.js?b=45';

const TX = (c) => 80 + c * 104, TY = (r) => 76 + r * 172;
let T = null;                                                                   // the open tree

const yearOf = (A, t) => A.read.yearOf(t);
const partnerOf = (K, n) => { if (n.spouse && K.has(n.spouse)) return K.get(n.spouse); for (const k of n.kids) { const c = K.get(k), o = c.mother === n.id ? c.father : c.mother; if (o && K.has(o)) return K.get(o); } return null; };
// the first of the line: up through the parent of the same family name where there is one
function rootOf(K, n) { const seen = new Set(); while (!seen.has(n.id)) { seen.add(n.id); const f = K.get(n.father), m = K.get(n.mother), up = f && m ? (m.family === n.family && f.family !== n.family ? m : f) : f || m; if (!up) break; n = up; } return n; }
function pathTo(K, root, id) { const out = new Set(), walk = (n, trail) => { if (n.id === id || (partnerOf(K, n) || {}).id === id) { for (const x of trail) out.add(x); out.add(n.id); return true; } for (const k of n.kids) if (walk(K.get(k), [...trail, n.id])) return true; return false; }; walk(root, []); return out; }

// lay the tree out: each person with their partner beside them, their children under them where the branch is open
function layout() {
  const K = T.K, P = [], U = [], L = [], more = []; let gens = 0; const placed = new Set();
  const width = (n) => { const p = partnerOf(K, n), own = p && !placed.has(p.id) ? 2 : 1; if (!T.open.has(n.id)) return own; let w = 0; for (const k of n.kids) w += width(K.get(k)); return Math.max(own, w); };
  const put = (n, col, row) => {
    gens = Math.max(gens, row + 1);
    const p = partnerOf(K, n), two = !!p && !placed.has(p.id), w = width(n), mid = col + w / 2, a = two ? mid - 0.5 : mid;
    placed.add(n.id); P.push({ n, col: a, row, blood: true });
    if (two) { placed.add(p.id); P.push({ n: p, col: a + 1, row, blood: false }); U.push({ a: n, b: p, x1: a, x2: a + 1, row }); }
    const cx = two ? a + 0.5 : a;
    if (n.kids.length && !T.open.has(n.id)) more.push({ id: n.id, col: cx, row, n: n.kids.length });
    if (T.open.has(n.id)) { let c = col + (w - n.kids.reduce((s, k) => s + width(K.get(k)), 0)) / 2; for (const k of n.kids) { const kid = K.get(k), kw = width(kid); const at = put(kid, c, row + 1); L.push({ kid, from: cx, to: at, row, two }); c += kw; } if (n.kids.length) more.push({ id: n.id, col: cx, row, n: 0 }); }
    return a;
  };
  // width() is asked before anything is placed, so a partner counts; then it is placed for good
  const w = (placed.clear(), width(T.root)); placed.clear(); put(T.root, 0, 0);
  return { P, U, L, more, w, gens };
}

function build(A) {
  const K = T.K, Y = layout(); T.Y = Y;
  T.w = TX(Y.w) + 10; T.h = TY(Y.gens - 1) + 130;
  let svg = '', nodes = '';
  for (const u of Y.U) { const x1 = TX(u.x1) + 32, x2 = TX(u.x2) - 32, y = TY(u.row); svg += `<path class="lk union" data-a="${u.a.id}" data-b="${u.b.id}" d="M${x1} ${y}H${x2}"/>`; nodes += String(html`<button class="knot k-union" style="left:${(x1 + x2) / 2}px;top:${y}px" data-act="tLink" data-a="${u.a.id}" data-b="${u.b.id}" aria-label="How ${u.a.name} and ${u.b.name} came together"><i></i></button>`); }
  for (const l of Y.L) { const x0 = TX(l.from), y0 = TY(l.row) + (l.two ? 8 : 74), bus = TY(l.row) + 104, cx = TX(l.to), cy = TY(l.row + 1) - 36; svg += `<path class="lk child" data-c="${l.kid.id}" d="M${x0} ${y0}V${bus}H${cx}V${cy}"/>`; }
  for (const m of Y.more) nodes += String(html`<button class="tmore" style="left:${TX(m.col)}px;top:${TY(m.row) + 88}px" data-act="tBranch" data-id="${m.id}" aria-expanded="${m.n === 0}" aria-label="${m.n ? `Open this branch: ${many(m.n, 'child', 'children')}` : 'Close this branch'}">${m.n ? html`${IC.plus}<b>${m.n}</b>` : IC.minus}</button>`);
  // where the first of the line came from, and those who married in from another family on record
  const r = T.root, rp = Y.P.find((p) => p.n === r);
  nodes += String(html`<span class="tx-chip k-out came" style="left:${TX(rp.col)}px;top:${TY(0) - 62}px" data-c="${r.id}">${IC.pin}<b>${r.born < 0 ? 'Came to the valley' : 'First on record'}</b><small>${r.born < 0 ? 'born before the first fire' : 'no parents on record'}</small></span>`);
  for (const p of Y.P) if (!p.blood && (K.has(p.n.father) || K.has(p.n.mother))) nodes += String(html`<button class="tx-chip k-out" style="left:${TX(p.col)}px;top:${TY(p.row) - 62}px" data-act="tRoot" data-id="${p.n.id}" data-c="${p.n.id}"><b>Born a ${p.n.family}</b><small>open that family</small></button>`);
  for (const p of Y.P) nodes += String(html`<button class="tn" data-tn="${p.n.id}" data-act="tSel" data-id="${p.n.id}" style="left:${TX(p.col)}px;top:${TY(p.row)}px"><span class="pw"><span class="pt">${face(p.n.colors)}</span><i class="bd bf" aria-hidden="true">${IC.check}</i>${p.n.hero ? html`<i class="bd bt" aria-hidden="true">${px('star', 'px')}</i>` : ''}</span><b>${p.n.name}</b><small></small></button>`);
  // taught by: who had their tales from whom, among those drawn
  T.taught = [];
  const at = new Map(Y.P.map((p) => [p.n.id, p]));
  for (const p of Y.P) { if (p.n.dead) continue; const live = A.read.alive(A.sim, p.n.id), t = live ? A.read.taughtBy(A.sim, live) : null, q = t && at.get(t.id); if (!q) continue; const i = T.taught.length; T.taught.push({ t, from: q.n, to: p.n });
    const x1 = TX(q.col) - 36, y1 = TY(q.row) + 8, x2 = TX(p.col) + (q.col === p.col ? -36 : 36 * Math.sign(q.col - p.col)), y2 = TY(p.row) - 8, mx = q.col === p.col ? x1 - 46 : (x1 + x2) / 2 + 10, my = (y1 + y2) / 2;
    svg += `<path class="lk tradel" data-t="${i}" d="M${x1} ${y1}Q${mx} ${my} ${x2} ${y2}"/>`; nodes += String(html`<button class="knot k-trade" style="left:${(x1 + 2 * mx + x2) / 4}px;top:${(y1 + 2 * my + y2) / 4}px" data-act="tTaught" data-i="${i}" data-t="${i}" aria-label="What ${p.n.name} had from ${q.n.name}"><i></i></button>`); }
  const s = $('#tsvg'); s.setAttribute('viewBox', `0 0 ${T.w} ${T.h}`); s.style.width = `${T.w}px`; s.style.height = `${T.h}px`; s.innerHTML = svg;
  const c = $('#tcanvas'); c.style.width = `${T.w}px`; c.style.height = `${T.h}px`; $('#tnodes').innerHTML = nodes;
  $('#ttitle').textContent = `The ${T.root.family} family`;
  const few = Y.P.length <= 3;
  setHtml($('#tnote'), few ? html`<span><b>Only a few people so far.</b> Families grow slowly here.</span>` : T.taughtNote && T.lens === 'taught' && !T.taught.length ? html`<span>Nobody drawn here had their tales from somebody else drawn here.</span>` : ''); $('#tnote').hidden = !$('#tnote').textContent;
}
const fromYear = (A, n) => Math.max(1, yearOf(A, n.born));
const visAt = (A, n, y) => y >= fromYear(A, n);
const deadAt = (A, n, y) => n.dead && y >= yearOf(A, n.died);
function subAt(A, n, y) {
  if (deadAt(A, n, y)) return n.left ? `left, Year ${yearOf(A, n.died)}` : `died Year ${yearOf(A, n.died)}`;
  const now = y === T.now, age = now && !n.dead ? Math.floor((A.sim.S.t - n.born) / A.read.YEAR) : Math.max(0, y - yearOf(A, n.born));
  return age < 1 ? 'a baby' : `${age} ${now ? '' : 'or so'}`.trim();
}
const followed = (A, n) => A.follows.has('person', n.id) || A.follows.has('family', n.family);
function match(A, n, y) { const L = T.lens; return L === 'all' || (L === 'living' && !deadAt(A, n, y)) || (L === 'followed' && followed(A, n)) || (L === 'tales' && n.hero) || (L === 'taught' && T.taught.some((t) => t.from === n || t.to === n)); }
function apply(A) {
  const K = T.K, y = T.y; let live = 0, gone = 0;
  for (const el of $$('#tnodes .tn')) { const n = K.get(+el.dataset.tn), v = visAt(A, n, y), d = deadAt(A, n, y); if (v) { if (d) gone++; else live++; }
    el.classList.toggle('hid', !v); el.classList.toggle('dead', !!d && !n.left); el.classList.toggle('tleft', !!d && n.left); el.classList.toggle('fol', A.follows.has('person', n.id)); el.classList.toggle('sel', n.id === T.sel); el.classList.toggle('dim', v && !match(A, n, y));
    el.tabIndex = v ? 0 : -1; const sub = subAt(A, n, y); $('small', el).textContent = sub;
    el.setAttribute('aria-label', `${n.name} ${n.family}, ${sub}.${A.follows.has('person', n.id) ? ' You follow them.' : ''}${n.hero ? ' A tale is told of them.' : ''}${n.id === T.sel ? ' Selected. Press again for more.' : ''}`); }
  for (const e of $$('#tsvg .union')) { const a = K.get(+e.dataset.a), b = K.get(+e.dataset.b); e.classList.toggle('hid', !visAt(A, a, y) || !visAt(A, b, y)); e.classList.toggle('ended', !!(deadAt(A, a, y) || deadAt(A, b, y))); }
  for (const e of $$('#tnodes .k-union')) { const a = K.get(+e.dataset.a), b = K.get(+e.dataset.b); e.classList.toggle('hid', !visAt(A, a, y) || !visAt(A, b, y)); }
  for (const e of $$('#tsvg .child')) e.classList.toggle('hid', !visAt(A, K.get(+e.dataset.c), y));
  for (const e of $$('#tnodes .tx-chip')) e.classList.toggle('hid', !visAt(A, K.get(+e.dataset.c), y));
  for (const e of [...$$('#tsvg .tradel'), ...$$('#tnodes .k-trade')]) e.classList.toggle('hid', T.lens !== 'taught' || y !== T.now);
  setHtml($('#tylabel'), html`<b>Year ${y}</b>${y === T.now ? html`<span class="nowtag">now</span>` : ''}`); $('#tcount').textContent = `${live} living · ${gone} gone`;
  const sc = $('#tyear'); sc.value = y; sc.setAttribute('aria-valuetext', `Year ${y}, ${live} living, ${gone} gone`);
  $('#tsub').textContent = `${many(T.Y.gens, 'generation')} · ${many(T.Y.P.length, 'person', 'people')} shown`;
  setHtml($('#tplay'), T.play ? IC.pause : IC.play); $('#tplay').setAttribute('aria-label', T.play ? 'Pause' : 'Play through the years');
  for (const c of $$('#tchips .chip')) c.setAttribute('aria-pressed', String(c.dataset.v === T.lens));
  sel(A);
}
// the card of whoever is selected: who they are, Follow, and (offered, never done for you) their children to follow too
function sel(A) {
  const n = T.K.get(T.sel), y = T.y, el = $('#tsel');
  if (!n || !visAt(A, n, y)) return setHtml(el, html`<div class="tx"><span>Tap someone to centre on them. Tap again for more.</span></div>`);
  const on = A.follows.has('person', n.id), kids = on ? n.kids.map((k) => T.K.get(k)).filter((k) => !k.dead && !A.follows.has('person', k.id)).slice(0, 3) : [];
  setHtml(el, html`<div class="trow">${avatar(n.colors, deadAt(A, n, y) ? 'sm gone' : 'sm')}<div class="tx"><b>${n.name} ${n.family}</b><span>${subAt(A, n, y)}${n.hero ? ' · in a tale' : ''}</span></div>
    ${n.dead ? '' : html`<button class="btn light fbtn" data-act="follow" data-kind="person" data-ref="${n.id}" aria-pressed="${on}" aria-label="${on ? 'Following' : 'Follow'} ${n.name}">${on ? IC.check : IC.plus}<span>${on ? 'Following' : 'Follow'}</span></button>`}<button class="btn light" data-act="tPeek" data-id="${n.id}">More</button></div>
    ${kids.length ? html`<div class="toffer"><span>Follow ${n.name}'s children too?</span>${kids.map((k) => html`<button class="chip fbtn" data-act="follow" data-kind="person" data-ref="${k.id}" aria-pressed="false">${IC.plus}<span>Follow</span> ${k.name}</button>`)}</div>` : ''}`);
}
function xform(anim) { const c = $('#tcanvas'); c.classList.toggle('anim', !!anim); c.classList.toggle('far', T.s < 0.62); c.classList.toggle('vfar', T.s < 0.4); c.style.transform = `translate(${T.x}px,${T.yy}px) scale(${T.s})`; }
function centre(id, anim) { const p = T.Y.P.find((q) => q.n.id === id); if (!p) return fit(anim); const r = $('#tview').getBoundingClientRect(); if (T.s < 0.7) T.s = 1; T.x = r.width / 2 - TX(p.col) * T.s; T.yy = r.height * 0.32 - TY(p.row) * T.s; xform(anim); }
function fit(anim) { const r = $('#tview').getBoundingClientRect(), pad = 16, bot = 96; T.s = Math.max(0.24, Math.min(1.1, (r.width - pad * 2) / T.w, (r.height - pad - bot) / T.h)); T.x = (r.width - T.w * T.s) / 2; T.yy = Math.max(pad, (r.height - bot - T.h * T.s) / 2); xform(anim); }
function zoom(f, cx, cy) { const r = $('#tview').getBoundingClientRect(); cx = cx == null ? r.width / 2 : cx; cy = cy == null ? r.height / 2 : cy; const s = Math.max(0.24, Math.min(2.2, T.s * f)), k = s / T.s; T.x = cx - (cx - T.x) * k; T.yy = cy - (cy - T.yy) * k; T.s = s; }

// the tree as a list: the same people, a generation at a time (for a screen reader, or anyone who prefers it)
function listHtml(A) {
  const rows = new Map(); for (const p of T.Y.P) { if (!rows.has(p.row)) rows.set(p.row, []); rows.get(p.row).push(p.n); }
  return html`${[...rows].map(([r, ns]) => html`<h3 class="sub3">Generation ${r + 1}</h3><div class="card">${ns.map((n) => html`<button class="rowlink" data-act="tPeek" data-id="${n.id}">${avatar(n.colors, n.dead ? 'sm gone' : 'sm')}<span class="tx"><b>${n.name} ${n.family}</b><span>${subAt(A, n, T.now)}${n.mother || n.father ? ` · child of ${[T.K.get(n.mother), T.K.get(n.father)].filter(Boolean).map((q) => q.name).join(' and ')}` : ''}</span></span>${IC.chev}</button>`)}</div>`)}<p class="note">Only the open branches are listed. Open more in the tree.</p>`;
}

export function open(A, id, rootId = 0) {
  const K = A.read.kin(A.sim), me = K.get(id); if (!me) return A.toast('Nobody of that name is on record.');
  const was = !!T, root = rootId && K.get(rootId) ? K.get(rootId) : rootOf(K, me), now = A.read.yearOf(A.sim.S.t);
  const openSet = pathTo(K, root, id); if (root.kids.length <= 6) openSet.add(root.id);
  const el = $('#tree');
  if (!was) {
    el.innerHTML = String(html`<header class="thead"><button class="back" data-act="tBack" id="tback" aria-label="Close the family tree">${IC.back}</button><div class="ttl"><span class="kicker">Family tree</span><h1 id="ttitle"></h1><span class="muted small" id="tsub"></span></div><button class="pill tlist" id="tlistb" data-act="tList" aria-pressed="false">${IC.list}<span>List</span></button></header>
      <div class="chips" id="tchips" role="group" aria-label="Show">${[['all', 'All'], ['living', 'Living'], ['followed', 'Followed'], ['taught', 'Taught by'], ['tales', 'Tales']].map(([k, l]) => html`<button class="chip" data-act="tLens" data-v="${k}" aria-pressed="${k === 'all'}">${l}</button>`)}</div>
      <div class="tnote" id="tnote" hidden></div>
      <div class="tview" id="tview"><div class="tcanvas" id="tcanvas"><svg id="tsvg" aria-hidden="true"></svg><div id="tnodes"></div></div>
        <div class="tside"><button class="round" data-act="tCentre" aria-label="Centre on this person">${IC.target}</button><button class="round" data-act="tFit" aria-label="Show the whole tree">${IC.fit}</button><button class="round" data-act="tIn" aria-label="Zoom in">${IC.plus}</button><button class="round" data-act="tOut" aria-label="Zoom out">${IC.minus}</button></div>
        <div class="tsel" id="tsel" aria-live="polite"></div></div>
      <div class="tlistv" id="tlistv" hidden></div>
      <div class="tscrub"><button class="round" id="tplay" data-act="tPlay"></button><div class="ty"><div id="tylabel"></div><small id="tcount"></small></div><input type="range" id="tyear" aria-label="Year" step="1" min="1"></div>`);
    bind(A); el.hidden = false; document.body.classList.add('tree');
    A.openLayer('tree', () => { clearInterval(T && T.play); T = null; el.hidden = true; el.innerHTML = ''; document.body.classList.remove('tree'); });
  } else clearInterval(T.play);
  T = { K, root, sel: id, y: now, now, lens: was ? T.lens : 'all', play: null, s: 1, x: 0, yy: 0, open: openSet, list: false, taught: [], taughtNote: true };
  $('#tyear').max = now; build(A); apply(A); A.show();
  requestAnimationFrame(() => { if (!T) return; if (T.Y.P.length <= 6) fit(false); else centre(id, false); });
  if (!was) setTimeout(() => $('#tback')?.focus({ preventScroll: true }), 50);
}
function rebuild(A, keep) { build(A); apply(A); if (T.list) setHtml($('#tlistv'), listHtml(A)); if (keep != null) centre(keep, !A.calm()); }

function bind(A) {
  const v = $('#tview'), pts = new Map(); let moved = 0, d0 = 0;
  v.addEventListener('pointerdown', (e) => { if (e.target.closest('.tside,.tsel')) return; pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; if (pts.size === 2) { const [a, b] = [...pts.values()]; d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  v.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId); if (!p || !T) return; const dx = e.clientX - p[0], dy = e.clientY - p[1];
    if (pts.size === 1) { moved += Math.abs(dx) + Math.abs(dy); if (moved > 6) { if (!v.hasPointerCapture(e.pointerId)) v.setPointerCapture(e.pointerId); T.x += dx; T.yy += dy; xform(false); } pts.set(e.pointerId, [e.clientX, e.clientY]); }
    else if (pts.size === 2) { pts.set(e.pointerId, [e.clientX, e.clientY]); const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = v.getBoundingClientRect(); if (d0 > 0) { zoom(d / d0, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); xform(false); } d0 = d; moved = 99; }
  });
  const up = (e) => { pts.delete(e.pointerId); };
  v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up);
  v.addEventListener('click', (e) => { if (moved > 6) { e.stopPropagation(); e.preventDefault(); moved = 0; } }, true);
  v.addEventListener('wheel', (e) => { if (!T) return; e.preventDefault(); const r = v.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top); xform(false); }, { passive: false });
  $('#tyear').addEventListener('input', (e) => { if (!T) return; clearInterval(T.play); T.play = null; T.y = +e.target.value; apply(A); });
}

export function install(A) {
  A.acts.tBack = () => A.closeLayer('tree');
  A.acts.tSel = (el) => { const id = +el.dataset.id; if (T.sel === id) return A.acts.tPeek(el); T.sel = id; apply(A); centre(id, !A.calm()); };
  A.acts.tPeek = (el) => { const id = +el.dataset.id; A.closeSheet(); A.closeLayer('tree'); A.acts.person({ dataset: { id } }); };
  A.acts.tBranch = (el) => { const id = +el.dataset.id; if (T.open.has(id)) T.open.delete(id); else T.open.add(id); rebuild(A, null); const p = T.Y.P.find((q) => q.n.id === id); if (p) { T.sel = id; apply(A); centre(id, !A.calm()); } };
  A.acts.tRoot = (el) => open(A, +el.dataset.id);
  A.acts.tLens = (el) => { T.lens = el.dataset.v; apply(A); if (T.lens === 'taught') { const note = $('#tnote'); setHtml(note, T.taught.length ? html`<span>Dotted lines: who had their tales from whom. Tap a knot to read it.</span>` : html`<span>Nobody drawn here had most of their tales from somebody else drawn here. Open more branches to look further.</span>`); note.hidden = false; } else { $('#tnote').hidden = T.Y.P.length > 3; } };
  A.acts.tCentre = () => centre(T.sel, !A.calm());
  A.acts.tFit = () => fit(!A.calm());
  A.acts.tIn = () => { zoom(1.3); xform(!A.calm()); };
  A.acts.tOut = () => { zoom(1 / 1.3); xform(!A.calm()); };
  A.acts.tList = (el) => { T.list = !T.list; el.setAttribute('aria-pressed', String(T.list)); $('#tview').hidden = T.list; $('#tlistv').hidden = !T.list; if (T.list) setHtml($('#tlistv'), listHtml(A)); else requestAnimationFrame(() => centre(T.sel, false)); };
  A.acts.tPlay = () => { if (T.play) { clearInterval(T.play); T.play = null; return apply(A); } if (T.y >= T.now) T.y = 0; T.play = setInterval(() => { if (!T) return; T.y++; if (T.y >= T.now) { T.y = T.now; clearInterval(T.play); T.play = null; } apply(A); }, A.calm() ? 1200 : 800); apply(A); };
  // a knot between two people: how they came together, as their lives have it on record
  A.acts.tLink = (el) => {
    const a = +el.dataset.a, b = +el.dataset.b, la = A.sim.story.life(a), na = T.K.get(a), nb = T.K.get(b);
    const m = la ? la.milestones.find((x) => x.kind === 'wed' && (x.refs || []).includes(`p${b}`)) || la.milestones.find((x) => x.kind === 'wed') : null;
    A.openSheet({ title: `${na.name} and ${nb.name}`, kind: 'link', body: html`<div class="peekhead">${avatar(na.colors)}${avatar(nb.colors)}</div>
      ${m ? html`<p>${na.name}: ${m.text}</p><p class="muted small">${m.date}</p>${m.why && m.why.text ? because('Why?', m.why.text, m.why.date || '') : because('Why?', 'The record gives no cause for it.')}` : html`<p>${na.name} and ${nb.name} have children together.</p>${because('Why?', 'No wedding of theirs is on record.')}`}
      <div class="btnrow"><button class="btn ghost" data-act="tPeek" data-id="${a}">${na.name}</button><button class="btn ghost" data-act="tPeek" data-id="${b}">${nb.name}</button></div>` });
  };
  A.acts.tTaught = (el) => { const t = T.taught[+el.dataset.i]; if (!t) return; A.openSheet({ title: 'Taught by', kind: 'link', body: html`<div class="peekhead">${avatar(t.from.colors)}${avatar(t.to.colors)}</div><p>${t.t.text}</p>${because('How is this known?', `Each person remembers who told them each tale. This counts ${t.to.name}'s own memory.`)}<div class="btnrow"><button class="btn ghost" data-act="tPeek" data-id="${t.from.id}">${t.from.name}</button><button class="btn ghost" data-act="tPeek" data-id="${t.to.id}">${t.to.name}</button></div>` }); };
  A.follows.on(() => { if (T) apply(A); });
  addEventListener('resize', () => { if (T && !T.list) centre(T.sel, false); });
}
