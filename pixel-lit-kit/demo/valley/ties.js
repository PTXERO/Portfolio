// Emberwick, the new page: the social web (build 59; called "Their ties" until its hotfix). Who a person is to whom, opened
// from their page ("<name>'s social web") and
// focused on them: their family, friends and grudges drawn round them, and the same as a list in a sheet that pulls up
// from the foot. "Whole valley" zooms out to everyone, each village its own region with its name over it and each family a
// knot inside it. The message is the one the shared valley's server sends (demo/saga/ties.js), made here from the world
// this page holds (the shared valley's or one's own), so what is shown is the world at the moment shown. Every reason is
// the one the simulation kept (p.rel: where bad blood began, what made a friendship and what has warmed it since); the
// words are its own (ties.js warmWords; the grudges' as sim.story says them). The picture is laid out here, on the phone:
// a few springs, stopped once it has settled.
import { $, $$, html, raw, IC, setHtml, cap } from './dom.js?b=73';
import { ties as tiesOf, WHY, PLACE, warmWords } from '../saga/ties.js?b=73';

const SKIN = ['#f0d2b4', '#e6c19c', '#d6a77e', '#c08c62', '#a06e4a', '#7a5238', '#5f3f2e'], HAIR = ['#231d22', '#3b2a20', '#5a3a24', '#7a4a2a', '#a8672e', '#c99a4a', '#dcc070', '#d9d6cc', '#c2502e'];
const CLOTH = ['#c9453d', '#e2a232', '#4b80c2', '#8b60b2', '#4f7d44', '#b8573f', '#2f5f9e', '#c9762e', '#35543b', '#7a2f8a', '#3f8b8a', '#a8804a'];
const KIND = ['partner', 'parent', 'sibling', 'friend', 'grudge'];
const FACE = ['..hhhh..', '.hhhhhh.', '.hssssh.', '.sesses.', '.ssssss.', '..ssss..', '.cccccc.', 'cccccccc'];
const FACE_F = ['..hhhh..', '.hhhhhh.', 'hhssssh.', 'hsesseh.', 'hssssssh', 'h.ssss.h', '.cccccc.', 'cccccccc'];
const FACE_K = ['........', '..hhhh..', '.hhhhhh.', '.hssssh.', '.sesses.', '.ssssss.', '..cccc..', '.cccccc.'];
const RING = 52, INSET_R = 60, INSET = 12;                           // (px between people on a ring; the zoom buttons' strip on the right)
let X = null;                                                          // the open web

// ---- the words ---------------------------------------------------------------------------------------------------------
// one direction of a regard (-100..100), as words: "Ana is fond of Bo"
const feel = (a) => (a > 60 ? 'close to' : a > 30 ? 'fond of' : a > 8 ? 'friendly with' : a > -8 ? 'distant from' : a > -30 ? 'cool toward' : a > -50 ? 'resentful of' : 'bitter toward');
// (hotfix 59) a baby or a small child (under SMALL, 5: the sim's own stage, still slow on their feet) is not given an
// adult's feelings: what is said is what they are, and how the other holds them. A mother or father fond of them or
// more (the sim keeps a small child's own mother and father raising them at 65 at least: sim.js dear) cares for them.
const SMALL = 5, small = (p) => p.age < SMALL, isSmall = (p) => (p.age < 2 ? 'a baby' : 'a small child');
const parentOf = (q, p) => p.mother === q.id || p.father === q.id;
const holds = (q, p, a) => (parentOf(q, p) && a > 30 ? `${q.name} cares for` : `${q.name} is ${feel(a)}`);
function feelings(me, o, mine, theirs) {
  if (mine == null && theirs == null) return '';
  if (small(me) && small(o)) return isSmall(me) === isSmall(o) ? `${me.name} and ${o.name} are both ${isSmall(me) === 'a baby' ? 'babies' : 'small children'}.` : `${me.name} is ${isSmall(me)}; ${o.name} is ${isSmall(o)}.`;
  // (a regard near nought toward a small child, of one not raising them, a brother or sister say, is left unsaid: only
  // what they are)
  const faint = (q, p, a) => !parentOf(q, p) && Math.abs(a ?? 0) <= 8;
  if (small(me)) return faint(o, me, theirs) ? `${me.name} is ${isSmall(me)}.` : `${me.name} is ${isSmall(me)}; ${holds(o, me, theirs ?? 0)} them.`;
  if (small(o)) return faint(me, o, mine) ? `${o.name} is ${isSmall(o)}.` : `${holds(me, o, mine ?? 0)} ${o.name}, ${isSmall(o)}.`;
  const a = feel(mine ?? 0), b = feel(theirs ?? 0);
  return a === b ? `${me.name} and ${o.name} are ${a} each other.` : `${me.name} is ${a} ${o.name}; ${o.name} is ${b} ${me.name}.`;
}
const AT = ['', ' at the fire', ' at their work', ' at a telling'];
const noThey = (s) => (s ? s.replace(/^they /, '') : s);
// how bad blood began, X holding it against Y (as sim.story says it: story.js badSince)
function badWords(how, more, X, Y, nameOf, taleOf) {
  switch (how) {
    case 'words': return `they had words${AT[more] || ''}`;
    case 'blows': return 'they first came to blows';
    case 'tale': return `they argued over how ${taleOf(more)} goes`;
    case 'boast': return `${Y} told ${taleOf(more)} to look the better for it`;
    case 'grudge': return `${Y} told ${taleOf(more)} out of a grudge`;
    case 'slight': return `${Y} made little of ${X} in a telling of ${taleOf(more)}`;
    case 'blame': return `word went round that ${Y} had taken food from the store`;
    case 'thief': return `${Y} was caught stealing from the store, or the truth came out that ${Y} had`;
    case 'side': return `${X} took ${nameOf(more) || 'another'}'s side in a fight with ${Y}`;
    case 'badmouth': return `${nameOf(more) || 'someone'} spoke ill of ${Y} to ${X}`;
    case 'heard': return `${X} heard ${Y} speak ill of them`;
    case 'caught': return `${Y} heard ${X} speak ill of them`;
    default: return null;
  }
}
// what last moved a grudge (story.js moved), P0 holding it against Q0
function movedWords(how, more, P0, Q0, cooling, nameOf) {
  const M = nameOf(more) || 'someone';
  switch (how) {
    case 'peace': return `${M} made peace between them at the fire`;
    case 'sorry': return `${Q0} said sorry for their fight, and ${P0} took it`;
    case 'forgiven': return `${P0} said sorry for their fight, and ${Q0} took it`;
    case 'moot': return `${Q0} said sorry before the moot, and ${P0} took it`;
    case 'mooted': return `${P0} said sorry before the moot, and ${Q0} took it`;
    case 'gift': return `${Q0} brought ${P0} a gift of berries to mend it, and ${P0} took them`;
    case 'gifted': return `${P0} brought ${Q0} a gift of berries to mend it, and ${Q0} took them`;
    case 'pardon': return `${Q0} said sorry for how it began, and ${P0} took it`;
    case 'pardoned': return `${P0} said sorry for how it began, and ${Q0} took it`;
    case 'tended': return `${Q0} saw to ${P0} when they were ill or hurt`;
    case 'tend': return `${P0} saw to ${Q0} when they were ill or hurt`;
    case 'work': return 'they got on, working side by side';
    case 'wolf': return 'they stood together against the wolves';
    case 'words': return cooling ? `they had a good word${AT[more] || ''}` : `they had words${AT[more] || ''}`;
    case 'blows': return 'they came to blows';
    case 'side': return `${Q0} came to blows with ${M}, and ${P0} took ${M}'s side`;
    case 'badmouth': return `${M} spoke ill of ${Q0} to ${P0}`;
    case 'heard': return `${P0} heard ${Q0} speak ill of them to ${M}`;
    case 'caught': return `${Q0} heard ${P0} speak ill of them to ${M}`;
    case 'slight': return `${Q0} made little of ${P0} at a telling`;
    default: return null;
  }
}
const TREND = ['Holding', 'Cooling', 'Getting worse'];

// ---- the model, from the message ---------------------------------------------------------------------------------------
function model(w) {
  const vil = w.villages.map(([id, name]) => ({ id, name, P: [] }));
  const P = w.nodes.map((n, i) => ({ i, id: n[0], name: n[1], fam: n[2], famName: w.fams[n[2]], v: vil[n[3]], age: n[4], f: n[5], kid: n[4] < 12, skin: SKIN[n[6]], hair: HAIR[n[7]], cloth: CLOTH[n[8]], gx: 0, gy: 0, x: 0, y: 0, tx: 0, ty: 0, sx: 0, sy: 0, ties: new Map() }));
  for (const p of P) p.v.P.push(p);
  const byId = new Map(P.map((p) => [p.id, p])), others = new Map(w.others), tales = new Map(w.tales);
  const tie = (p, q) => { let t = p.ties.get(q.id); if (!t) { t = { me: p, o: q, kin: null, kinRole: '', mine: null, theirs: null, fMine: null, fTheirs: null, gOut: null, gIn: null }; p.ties.set(q.id, t); } return t; };
  const kins = [];
  for (const e of w.edges) {
    const a = byId.get(e[0]), b = byId.get(e[1]); if (!a || !b) continue; const k = KIND[e[2]], at = (i) => e[i] ?? 0;
    if (e[2] <= 2) {
      const ka = { k, a, b, since: at(6) }; kins.push(ka);
      const ta = tie(a, b), tb = tie(b, a); ta.kin = tb.kin = ka; ta.mine = tb.theirs = at(3); ta.theirs = tb.mine = at(4);
      if (k === 'parent') { if (a.f) b.mother = a.id; else b.father = a.id; }
      ta.kinRole = k === 'partner' ? (b.f ? 'Wife' : 'Husband') : k === 'parent' ? (b.f ? 'Daughter' : 'Son') : (b.f ? 'Sister' : 'Brother');
      tb.kinRole = k === 'partner' ? (a.f ? 'Wife' : 'Husband') : k === 'parent' ? (a.f ? 'Mother' : 'Father') : (a.f ? 'Sister' : 'Brother');
    } else {
      const r = { why: WHY[at(5)], since: at(6), more: at(7), n: at(8), last: at(9) ? WHY[at(9)] : null, lastAt: at(10), lastMore: at(11), older: e[12] || [] };
      const ta = tie(a, b), tb = tie(b, a); ta.mine = tb.theirs = at(3); ta.theirs = tb.mine = at(4);
      if (k === 'friend') { ta.fMine = tb.fTheirs = r; } else { r.ab = at(3); ta.gOut = tb.gIn = r; }
    }
  }
  const nameOf = (id) => byId.get(id)?.name || others.get(id) || null, taleOf = (id) => (tales.get(id) ? `"${tales.get(id)}"` : 'a tale');
  return { w, t: w.t, vil, P, byId, kins, nameOf, taleOf };
}
// how a tie is drawn from the one in focus: 'family', 'friend', 'grudge', or '' (in the list only)
// (family always; a grudge only where it runs deep, under -50: a mild one is only listed; a friendship where either is
// close, over 50, or any friendship with "All ties")
const deep = (t) => (t.gOut && t.gOut.ab < -50) || (t.gIn && t.gIn.ab < -50);
function lineOf(t, lens) {
  if (t.kin) return 'family';
  if (deep(t)) return 'grudge';
  if (t.fMine || t.fTheirs) return Math.max(t.mine ?? 0, t.theirs ?? 0) > 50 || lens === 'all' ? 'friend' : '';
  return '';
}
const groupOf = (t) => (t.kin ? 'family' : deep(t) || !(t.fMine || t.fTheirs) ? 'grudge' : 'friend');

// ---- portraits (8 x 8, the mockup's: the sim's skin and hair, the family's cloth) ------------------------------------------
const sprites = new Map();
function sprite(p) {
  let c = sprites.get(p.id); if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d');
  (p.kid ? FACE_K : p.f ? FACE_F : FACE).forEach((row, y) => [...row].forEach((ch, i) => { const col = ch === 'h' ? p.hair : ch === 's' ? p.skin : ch === 'e' ? '#1a1210' : ch === 'c' ? p.cloth : null; if (col) { g.fillStyle = col; g.fillRect(i, y, 1, 1); } }));
  sprites.set(p.id, c); return c;
}
const mini = (p, cls = '') => raw(`<canvas class="xmini ${cls}" width="8" height="8" data-mini="${p.id}" aria-hidden="true"></canvas>`);
function paintMinis(root) { for (const c of $$('canvas[data-mini]', root)) { const p = X.M.byId.get(+c.dataset.mini); if (p) { const g = c.getContext('2d'); g.clearRect(0, 0, 8, 8); g.drawImage(sprite(p), 0, 0); } } }

// ---- the layout of the whole valley: villages apart, families knotted (springs, run a little each frame, then stopped) ----
function seedLayout(M) {
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const vs = M.vil.filter((v) => v.P.length).sort((a, b) => b.P.length - a.P.length), cols = vs.length <= 1 ? 1 : vs.length <= 4 ? 2 : 3;
  for (const v of vs) v.r = 44 + 16 * Math.sqrt(v.P.length);
  const cell = 2 * Math.max(...vs.map((v) => v.r)) + 70;
  vs.forEach((v, i) => {
    v.cx = (i % cols) * cell + (Math.floor(i / cols) % 2 && cols > 1 ? cell * 0.18 : 0); v.cy = Math.floor(i / cols) * cell;
    const fams = new Map(); for (const p of v.P) { if (!fams.has(p.fam)) fams.set(p.fam, []); fams.get(p.fam).push(p); }
    [...fams.values()].sort((a, b) => b.length - a.length).forEach((ms, j, all) => {
      const a = j * 2.39996, rr = v.r * 0.66 * Math.sqrt((j + 0.5) / all.length), fx = v.cx + Math.cos(a) * rr, fy = v.cy + Math.sin(a) * rr;
      for (const p of ms) { p.gx = fx + (rnd() - 0.5) * 14; p.gy = fy + (rnd() - 0.5) * 14; p.vx = 0; p.vy = 0; }
    });
  });
  M.vs = vs; M.iter = 0; M.settled = false;
}
function relax(M, steps) {
  const REST = { partner: 20, parent: 28, sibling: 30 }, K = { partner: 0.12, parent: 0.06, sibling: 0.05 };
  let moved = 0;
  for (let n = 0; n < steps && !M.settled; n++) {
    const cool = Math.max(0.05, 1 - M.iter / 320); M.iter++;
    for (const v of M.vs) { const Q = v.P; for (let i = 0; i < Q.length; i++) for (let j = i + 1; j < Q.length; j++) {
      const a = Q[i], b = Q[j]; let dx = b.gx - a.gx, dy = b.gy - a.gy; const d2 = dx * dx + dy * dy + 0.01; if (d2 > 6400) continue;
      const f = (a.fam === b.fam ? 260 : 700) / d2, d = Math.sqrt(d2); dx /= d; dy /= d; a.vx -= dx * f; a.vy -= dy * f; b.vx += dx * f; b.vy += dy * f; } }
    for (const e of M.kins) { const a = e.a, b = e.b; if (a.v !== b.v) continue; let dx = b.gx - a.gx, dy = b.gy - a.gy; const d = Math.hypot(dx, dy) || 1, f = (d - REST[e.k]) * K[e.k]; dx /= d; dy /= d; a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f; }
    for (const v of M.vs) {
      const fams = new Map(); for (const p of v.P) { const c = fams.get(p.fam) || [0, 0, 0]; c[0] += p.gx; c[1] += p.gy; c[2]++; fams.set(p.fam, c); }
      for (const p of v.P) { const c = fams.get(p.fam); if (c[2] > 1) { p.vx += (c[0] / c[2] - p.gx) * 0.05; p.vy += (c[1] / c[2] - p.gy) * 0.05; }
        const dx = p.gx - v.cx, dy = p.gy - v.cy, d = Math.hypot(dx, dy); if (d > v.r - 8) { p.vx -= dx / d * (d - v.r + 8) * 0.2; p.vy -= dy / d * (d - v.r + 8) * 0.2; } }
    }
    moved = 0;
    for (const p of M.P) { const m = Math.hypot(p.vx, p.vy) || 1, st = Math.min(6, m) * cool; p.gx += p.vx / m * st; p.gy += p.vy / m * st; moved = Math.max(moved, st); p.vx *= 0.5; p.vy *= 0.5; }
    if ((M.iter > 40 && moved < 0.08) || M.iter >= 320) M.settled = true;
  }
  return moved;
}

// ---- the view -----------------------------------------------------------------------------------------------------------
const calm = () => X.A.calm();
const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
function box() { const r = X.cv.getBoundingClientRect(), sh = X.sheetH(); return { w: r.width, h: r.height, top: INSET, left: INSET, right: r.width - INSET_R, bottom: Math.max(120, r.height - sh - INSET) }; }
function fitTo(pts, pad = 34, maxK = 1.2) {
  const b = box(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const k = Math.max(0.15, Math.min(maxK, (b.right - b.left - pad * 2) / Math.max(60, x1 - x0), (b.bottom - b.top - pad * 2) / Math.max(60, y1 - y0)));
  return { k, x: (b.left + b.right) / 2 - (x0 + x1) / 2 * k, y: (b.top + b.bottom) / 2 - (y0 + y1) / 2 * k };
}
// where everyone goes with one person in focus: them in the middle, those tied to them by a line on rings round them
// (52 px apart, so each is a thumb's width), everybody else pushed out past the rings, faded
function focusTargets() {
  const M = X.M, me = M.byId.get(X.focus), ts = [...me.ties.values()].filter((t) => shownTie(t) && lineOf(t, X.lens));
  const order = { family: 0, friend: 1, grudge: 2 }, fol = (t) => (X.A.follows.has('person', t.o.id) ? 0 : 1), str = (t) => -Math.abs(t.gOut ? t.gOut.ab : Math.max(t.mine ?? 0, t.theirs ?? 0));
  ts.sort((a, b) => order[lineOf(a, X.lens)] - order[lineOf(b, X.lens)] || fol(a) - fol(b) || str(a) - str(b) || a.o.id - b.o.id);
  X.ring = ts; const rings = []; let i = 0, R = 0;
  for (let r = 0; i < ts.length; r++) { const rad = Math.max(98, Math.min(ts.length - i, 16) * RING / (2 * Math.PI)) + r * 64, cap = Math.max(6, Math.floor(2 * Math.PI * rad / RING)), n = Math.min(cap, ts.length - i); rings.push([rad, ts.slice(i, i + n)]); i += n; R = rad; }
  const pos = new Map([[me.id, [0, 0]]]);
  rings.forEach(([rad, list], r) => list.forEach((t, j) => { const a = -Math.PI / 2 + (j + (r % 2) * 0.5) / list.length * 2 * Math.PI; pos.set(t.o.id, [Math.cos(a) * rad, Math.sin(a) * rad]); }));
  const out = R + 78;
  for (const p of M.P) if (!pos.has(p.id)) { const dx = p.gx - me.gx, dy = p.gy - me.gy, d = Math.hypot(dx, dy) || 1, nd = out + d * 0.55; pos.set(p.id, [dx / d * nd, dy / d * nd]); }
  X.ringR = R; return pos;
}
function aim(anim) {
  const M = X.M; let pos, view;
  if (X.focus) { pos = focusTargets(); const pts = [[0, 0], ...X.ring.map((t) => pos.get(t.o.id))]; if (pts.length === 1) pts.push([-90, -90], [90, 90]); view = fitTo(pts.map(([x, y]) => [x, y]).concat([[-40, -40], [40, 52]]), 38, 1.15); }
  else { pos = new Map(M.P.map((p) => [p.id, [p.gx, p.gy]])); const pts = M.P.map((p) => [p.gx, p.gy]); for (const v of M.vs) pts.push([v.cx, v.cy - v.r - 26]); view = fitTo(pts, 24, 1.4); }
  for (const p of M.P) { const q = pos.get(p.id); p.sx = p.x; p.sy = p.y; p.tx = q[0]; p.ty = q[1]; }
  X.v0 = { ...X.view }; X.v1 = view; X.t0 = performance.now(); X.dur = anim && !calm() ? 520 : 0; X.tweening = true; wake();
}
function wake() { if (!X.raf) X.raf = requestAnimationFrame(frame); }
function frame(now) {
  X.raf = 0; if (!X) return; let more = false;
  if (!X.M.settled && !X.focus) { relax(X.M, 12); for (const p of X.M.P) { p.tx = p.gx; p.ty = p.gy; } if (!X.tweening) { for (const p of X.M.P) { p.x = p.gx; p.y = p.gy; } } more = true; if (X.M.settled && !X.focus) aim(false); }
  if (X.tweening) {
    const u = X.dur ? Math.min(1, (now - X.t0) / X.dur) : 1, e = ease(u);
    for (const p of X.M.P) { p.x = p.sx + (p.tx - p.sx) * e; p.y = p.sy + (p.ty - p.sy) * e; }
    X.view = { k: X.v0.k + (X.v1.k - X.v0.k) * e, x: X.v0.x + (X.v1.x - X.v0.x) * e, y: X.v0.y + (X.v1.y - X.v0.y) * e };
    if (u >= 1) X.tweening = false; else more = true;
  }
  if (X.pulse && now - X.pulse.t0 < 700) more = true; else X.pulse = null;
  draw(now);
  if (more) wake();
}
const shownTie = (t) => X.kinds[groupOf(t)];
function draw(now = performance.now()) {
  const cv = X.cv, g = X.g, r = cv.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1);
  if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
  const st = getComputedStyle(X.root), C = (n) => st.getPropertyValue(n).trim();
  const col = { bg: C('--xbg'), ink: C('--ink'), ink2: C('--ink2'), fam: C('--xfam'), partner: C('--xpartner'), friend: C('--xfriend'), grudge: C('--xgrudge'), ring: C('--ember'), vil: C('--xvil') };
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = col.bg; g.fillRect(0, 0, r.width, r.height);
  const V = X.view, S = (p) => [p.x * V.k + V.x, p.y * V.k + V.y], M = X.M;
  g.imageSmoothingEnabled = false; g.textAlign = 'center';
  // villages: a region each, its name over it (the whole valley)
  if (!X.focus) for (const v of M.vs) {
    const cx = v.cx * V.k + V.x, cy = v.cy * V.k + V.y, rr = (v.r + 16) * V.k;
    g.globalAlpha = 1; g.fillStyle = col.vil; g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.fill();
  }
  // lines
  const me = X.focus ? M.byId.get(X.focus) : null, size = (p) => (me ? (p === me ? 52 : X.ring.some((t) => t.o === p) ? 36 : 18) : Math.max(14, Math.min(30, 20 * V.k)));
  const lines = [];
  if (me) for (const t of X.ring) lines.push([me, t.o, lineOf(t, X.lens), t]);
  else for (const p of M.P) for (const t of p.ties.values()) if (p.id < t.o.id && shownTie(t)) { const k = lineOf(t, X.lens); if (k) lines.push([p, t.o, k, t]); }
  for (const [a, b, k, t] of lines) {
    const [x0, y0] = S(a), [x1, y1] = S(b), picked = X.sel && X.sel === t, pulse = picked && X.pulse ? 1 + 2 * Math.sin(Math.min(1, (now - X.pulse.t0) / 700) * Math.PI) : 0;
    g.globalAlpha = me ? 0.92 : k === 'grudge' ? 0.7 : 0.35; g.setLineDash([]); g.lineCap = 'round';
    if (k === 'family') { const pt = t.kin.k === 'partner'; g.strokeStyle = pt ? col.partner : col.fam; g.lineWidth = pt ? 4 : 2; if (t.kin.k === 'sibling') g.setLineDash([3, 5]); }
    else if (k === 'friend') { g.strokeStyle = col.friend; g.lineWidth = 1.5 + 4 * Math.max(0, (Math.max(t.mine ?? 0, t.theirs ?? 0) - 30) / 70); }
    else { g.strokeStyle = col.grudge; g.lineWidth = 2.5; g.setLineDash([8, 6]); }
    if (!me) g.lineWidth = Math.max(1, g.lineWidth * 0.6);
    if (picked) { g.globalAlpha = 1; g.lineWidth += 3 + pulse; }
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]);
    if (k === 'grudge' && me) { const rr = size(b) / 2 + 6; if (t.gOut && t.gOut.ab < -50) arrow(g, x0, y0, x1, y1, rr, col.grudge); const rq = size(a) / 2 + 6; if (t.gIn && t.gIn.ab < -50) arrow(g, x1, y1, x0, y0, rq, col.grudge); }
  }
  g.globalAlpha = 1;
  // people
  const order = me ? [...M.P].sort((a, b) => size(a) - size(b)) : M.P;
  for (const p of order) {
    const [x, y] = S(p), s = Math.round(size(p) / 2) * 2, near = !me || s > 18;
    if (x < -40 || y < -40 || x > r.width + 40 || y > r.height + 40) continue;
    g.globalAlpha = near ? 1 : 0.28;
    if (p === me) { const k = X.pulse && !X.sel ? 1 + 0.15 * Math.sin(Math.min(1, (now - X.pulse.t0) / 700) * Math.PI) : 1; g.fillStyle = col.ring; g.beginPath(); g.arc(x, y, (s / 2 + 7) * k, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = col.bg; g.fillRect(Math.round(x - s / 2) - 2, Math.round(y - s / 2) - 2, s + 4, s + 4);
    g.drawImage(sprite(p), Math.round(x - s / 2), Math.round(y - s / 2), s, s);
    if (X.A.follows.has('person', p.id) && near) { g.fillStyle = col.ring; g.fillRect(Math.round(x + s / 2) - 3, Math.round(y - s / 2) - 3, 7, 7); }
    if (near && (me || V.k > 0.95)) { g.font = `${p === me ? 700 : 600} ${p === me ? 14 : 12}px "DM Sans", system-ui, sans-serif`; g.lineWidth = 3; g.strokeStyle = col.bg; const ly = p === me ? y + s / 2 + 7 + 18 : y + s / 2 + 14; if (p === me) X.lab = { ring: y + s / 2 + 7, top: ly - g.measureText(p.name).actualBoundingBoxAscent }; g.strokeText(p.name, x, ly); g.fillStyle = p === me ? col.ring : col.ink; g.fillText(p.name, x, ly); }      // (the one in focus: clear below the ring round them, s/2 + 7 out)
  }
  g.globalAlpha = 1;
  // the villages' names, over everything (the whole valley), each on a halo of the ground so no line hides it
  if (!X.focus) for (const v of M.vs) {
    const cx = v.cx * V.k + V.x, cy = v.cy * V.k + V.y, rr = (v.r + 16) * V.k;
    g.font = `600 ${Math.round(Math.max(13, Math.min(18, 15 * V.k)))}px "Pixelify Sans", monospace`; g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = col.bg; g.strokeText(v.name, cx, cy - rr - 8); g.fillStyle = col.ring; g.fillText(v.name, cx, cy - rr - 8);
  }
}
function arrow(g, x0, y0, x1, y1, r, col) { const a = Math.atan2(y1 - y0, x1 - x0), x = x1 - Math.cos(a) * r, y = y1 - Math.sin(a) * r; g.fillStyle = col; g.beginPath(); g.moveTo(x, y); g.lineTo(x - Math.cos(a - 0.45) * 10, y - Math.sin(a - 0.45) * 10); g.lineTo(x - Math.cos(a + 0.45) * 10, y - Math.sin(a + 0.45) * 10); g.fill(); }

// what is under a finger: a person (anyone drawn), else in focus a line from the one in focus
function pick(px, py) {
  const V = X.view, M = X.M, me = X.focus ? M.byId.get(X.focus) : null, ringSet = new Set(me ? [me.id, ...X.ring.map((t) => t.o.id)] : []);
  let best = null, bd = 1e9;
  for (const p of M.P) {
    const x = p.x * V.k + V.x, y = p.y * V.k + V.y, near = !me || ringSet.has(p.id), r = near ? (me ? (p === me ? 34 : 26) : Math.max(20, 11 * V.k)) : 14, d = Math.hypot(x - px, y - py) / r;
    if (d < 1 && (d + (near ? 0 : 0.6)) < bd) { bd = d + (near ? 0 : 0.6); best = p; }
  }
  if (best) return { p: best };
  if (!me) return null;
  let bt = null, be = 14;
  for (const t of X.ring) { const ax = me.x * V.k + V.x, ay = me.y * V.k + V.y, bx = t.o.x * V.k + V.x, by = t.o.y * V.k + V.y, dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)); if (u < 0.12 || u > 0.88) continue; const d = Math.hypot(ax + u * dx - px, ay + u * dy - py); if (d < be) { be = d; bt = t; } }
  return bt ? { t: bt } : null;
}

// ---- the sheet: the same ties as a list ------------------------------------------------------------------------------------
function when(t) { if (!t) return null; const w = X.A.read.when(X.A.sim, t); return { rel: w.rel.toLowerCase(), full: w.full }; }
const whenBtn = (t) => { const w = when(t); return w ? html`<button class="when" data-act="xWhen" data-full="${w.full}" data-rel="${w.rel}" aria-label="${w.rel}, ${w.full}" title="${w.full}">${w.rel}</button>` : ''; };
const ageOf = (p) => (p.age < 1 ? 'under a year old' : `age ${p.age}`);
function friendLine(holder, other, r) {
  if (r.why === 'old') return html` since before records were kept`;
  const b = warmWords(r.why, r.why === 'talk' ? PLACE[r.more] || '' : r.more, holder.name, other.name, 1, X.M.nameOf);
  return b ? html` since ${b}, ${whenBtn(r.since)}` : html`; how it began is not on record`;
}
function lately(holder, other, r) {
  if (!r.last) return '';
  const m = r.last === 'talk' ? PLACE[r.lastMore] || '' : r.lastMore, s = noThey(warmWords(r.last, m, holder.name, other.name, r.n || 1, X.M.nameOf));
  return s ? html`<span class="xlate">Lately: ${s}, ${(r.n || 1) > 1 ? 'the last ' : ''}${whenBtn(r.lastAt)}.</span>` : '';
}
function grudgeLine(holder, target, r) {
  const b = badWords(r.why, r.more, holder.name, target.name, X.M.nameOf, X.M.taleOf);
  return html`${b ? html`${cap(noThey(b))}, ${whenBtn(r.since)}.` : 'How it began is not on record.'}`;
}
function grudgeTail(holder, target, g) {
  const trend = g.n || 0, how = g.last && g.last !== 'time' ? movedWords(g.last, g.lastMore, holder.name, target.name, trend === 1, X.M.nameOf) : null;
  const word = TREND[trend];
  return html`<span class="xtrend t${trend}">${word}</span>${how ? html` <span class="xlate">${cap(how)}, ${whenBtn(g.lastAt)}.</span>` : trend === 1 && g.lastAt ? html` <span class="xlate">Nothing worse than words between them since ${whenBtn(g.lastAt)}.</span>` : ''}`;
}
function row(t, body, tag, cls) {
  const o = t.o, fol = X.A.follows.has('person', o.id);
  return html`<div class="xrow ${cls}"><button class="xwho" data-act="xFocus" data-id="${o.id}" aria-label="Show ${o.name}'s social web">${mini(o)}<span><b>${o.name}</b><small>${ageOf(o)}${o.v !== X.M.byId.get(X.focus).v ? ` · ${o.v.name}` : ''}${fol ? ' · you follow them' : ''}</small></span></button><span class="xtag ${cls}">${tag}</span><div class="xsay">${body}</div></div>`;
}
function personList() {
  const M = X.M, me = M.byId.get(X.focus), all = [...me.ties.values()], fol = (t) => (X.A.follows.has('person', t.o.id) ? 0 : 1);
  const fam = all.filter((t) => t.kin && X.kinds.family).sort((a, b) => fol(a) - fol(b) || ['partner', 'parent', 'sibling'].indexOf(a.kin.k) - ['partner', 'parent', 'sibling'].indexOf(b.kin.k) || b.o.age - a.o.age);
  const fr = all.filter((t) => !t.kin && (t.fMine || t.fTheirs) && X.kinds.friend).sort((a, b) => fol(a) - fol(b) || Math.max(b.mine ?? 0, b.theirs ?? 0) - Math.max(a.mine ?? 0, a.theirs ?? 0));
  const out = all.filter((t) => t.gOut && X.kinds.grudge).sort((a, b) => fol(a) - fol(b) || a.gOut.ab - b.gOut.ab), inn = all.filter((t) => t.gIn && X.kinds.grudge).sort((a, b) => fol(a) - fol(b) || a.gIn.ab - b.gIn.ab);
  const famRow = (t) => row(t, html`${feelings(me, t.o, t.mine, t.theirs)} ${t.kin.since ? html`${t.kin.k === 'partner' ? 'Wed' : 'Born'} ${whenBtn(t.kin.since)}.` : t.kin.k === 'partner' ? 'Their wedding is not on record.' : ''}`, t.kinRole, 'fam');
  const frRow = (t) => { const mine = t.fMine, theirs = t.fTheirs, r = mine || theirs, holder = mine ? me : t.o, other = mine ? t.o : me;
    return row(t, html`${feelings(me, t.o, t.mine, t.theirs)} <span class="xwhy">${mine && theirs ? 'Friends' : `${holder.name} has been fond of ${other.name}`}${friendLine(holder, other, r)}.</span> ${lately(holder, other, r)}`, 'Friend', 'fri'); };
  const gRow = (t, g, holder, target, tag) => row(t, html`<span class="xwhy">${grudgeLine(holder, target, g)}</span> ${grudgeTail(holder, target, g)}${g.ab > -50 ? html` <span class="xmild">A mild grudge: only listed, not drawn.</span>` : ''}`, tag, 'gru');
  const sec = (title, list, f) => (list.length ? html`<section class="xsec"><h3>${title}</h3>${list.map(f)}</section>` : '');
  const none = !fam.length && !fr.length && !out.length && !inn.length;
  return html`${sec('Family', fam, famRow)}${sec('Friends', fr, frRow)}${sec(`${me.name} holds against`, out, (t) => gRow(t, t.gOut, me, t.o, feel(t.gOut.ab)))}${sec(`Held against ${me.name} by`, inn, (t) => gRow(t, t.gIn, t.o, me, feel(t.gIn.ab)))}${none ? html`<p class="xnote">No ties of these kinds are on record for ${me.name}.</p>` : ''}`;
}
function tieView(t) {
  const me = t.me, o = t.o, parts = [];
  parts.push(html`<p>${feelings(me, o, t.mine, t.theirs)}</p>`);
  if (t.kin) parts.push(html`<p>${o.name} is ${me.name}'s ${t.kinRole.toLowerCase()}.${t.kin.since ? html` ${t.kin.k === 'partner' ? 'Wed' : 'Born'} ${whenBtn(t.kin.since)}.` : ''}</p>`);
  for (const [r, h, q] of [[t.fMine, me, o], [t.fTheirs, o, me]]) if (r) parts.push(html`<p><b>${h.name} has been fond of ${q.name}</b>${friendLine(h, q, r)}. ${lately(h, q, r)}</p>`);
  for (const [g, h, q] of [[t.gOut, me, o], [t.gIn, o, me]]) if (g) parts.push(html`<p><b>${h.name} holds a grudge against ${q.name}</b>: ${grudgeLine(h, q, g)} ${grudgeTail(h, q, g)}</p>`);
  return html`<div class="xhead"><div class="xpair">${mini(me, 'lg')}${mini(o, 'lg')}</div><div class="xtt"><b>${me.name} and ${o.name}</b><small>${t.kin ? t.kinRole : t.gOut || t.gIn ? 'Bad blood' : 'Friends'}</small></div></div>
    <div class="xtie">${parts}</div><div class="xbtns"><button class="btn ghost" data-act="xFocus" data-id="${me.id}">${IC.back}Back to ${me.name}</button><button class="btn ghost" data-act="xFocus" data-id="${o.id}">${o.name}'s social web</button></div>`;
}
function valleyList() {
  const fol = X.M.P.filter((p) => X.A.follows.has('person', p.id));
  return html`<p class="xnote">Every settlement is drawn apart, each family close together. Tap someone to see their social web.</p>
    <div class="xlegend"><span><i class="lg-partner"></i>Husband and wife</span><span><i class="lg-fam"></i>Parent and child</span><span><i class="lg-friend"></i>Close friends</span><span><i class="lg-grudge"></i>Bitter grudges</span></div>
    ${fol.length ? html`<section class="xsec"><h3>People you follow</h3><div class="xchipset">${fol.map((p) => html`<button class="chip" data-act="xFocus" data-id="${p.id}">${mini(p)}${p.name}</button>`)}</div></section>` : ''}
    <section class="xsec"><h3>Settlements</h3><div class="xchipset">${X.M.vs.map((v) => html`<button class="chip" data-act="xVillage" data-id="${v.id}">${v.name}</button>`)}</div></section>`;
}
function sheetHtml() {
  if (X.sel) return tieView(X.sel);
  if (!X.focus) return valleyList();
  const me = X.M.byId.get(X.focus);
  return html`<div class="xhead">${mini(me, 'lg')}<div class="xtt"><b>${me.name} ${me.famName}</b><small>${ageOf(me)} · ${me.v.name}</small></div><button class="btn ghost xopen" data-act="xPage" data-id="${me.id}">Their page</button></div>${personList()}`;
}
function render(anim = true) {
  const me = X.focus ? X.M.byId.get(X.focus) : null;
  $('#xname').textContent = me ? me.name : 'The valley\'s social web';
  $('#xkick').textContent = me ? 'Social web' : 'Everyone';
  $('#xvalley').setAttribute('aria-pressed', String(!me));
  for (const c of $$('#xchips .chip')) c.setAttribute('aria-pressed', String(X.kinds[c.dataset.v]));
  $('#xfaint').setAttribute('aria-checked', String(X.lens === 'all'));
  const body = $('#xbody'); setHtml(body, sheetHtml()); paintMinis(body); body.classList.remove('xin'); if (anim && !calm()) { void body.offsetWidth; body.classList.add('xin'); }
  X.cv.setAttribute('aria-label', me ? `${me.name} and the ${X.ring ? X.ring.length : 0} people tied to them by a line. The same ties are listed below.` : 'Everyone in the valley, settlement by settlement. Tap someone to see their social web.');
}
function focus(id, anim = true) {
  if (id && !X.M.byId.has(id)) return;
  X.focus = id || null; X.sel = null; X.pulse = { t0: performance.now() }; aim(anim); render(anim); $('#xbody').scrollTop = 0;
}

// ---- search ---------------------------------------------------------------------------------------------------------------
function found(q) {
  q = q.trim().toLowerCase(); if (!q) return [];
  const fol = (p) => (X.A.follows.has('person', p.id) ? 0 : 1);
  return X.M.P.filter((p) => `${p.name} ${p.famName}`.toLowerCase().includes(q)).sort((a, b) => fol(a) - fol(b) || (a.name.toLowerCase().startsWith(q) ? 0 : 1) - (b.name.toLowerCase().startsWith(q) ? 0 : 1) || a.name.localeCompare(b.name)).slice(0, 8);
}
function searchList() { const L = found($('#xq').value), el = $('#xfound'); setHtml(el, L.length ? html`${L.map((p) => html`<button class="xres" data-act="xFocus" data-id="${p.id}">${mini(p)}<span><b>${p.name} ${p.famName}</b><small>${ageOf(p)} · ${p.v.name}</small></span></button>`)}` : $('#xq').value.trim() ? html`<p class="xnote">Nobody by that name.</p>` : ''); paintMinis(el); el.hidden = !el.innerHTML; }

// ---- open and close ----------------------------------------------------------------------------------------------------------
export function open(A, id = 0) {
  const w = tiesOf(A.sim, {}); if (!w) return A.toast('The valley is not ready yet.');
  const was = !!X, el = $('#ties');
  if (!was) {
    el.innerHTML = String(html`<header class="xhd"><button class="back" data-act="xClose" id="xclose" aria-label="Close the social web">${IC.x}</button><div class="ttl"><span class="kicker" id="xkick">Social web</span><h1 id="xname" tabindex="-1"></h1></div>
        <button class="round" data-act="xSearch" id="xsb" aria-label="Find someone" aria-expanded="false">${IC.search}</button><button class="round" data-act="xValley" id="xvalley" aria-pressed="false" aria-label="The valley's social web">${IC.map}</button></header>
      <div class="xsearch" id="xsearch" hidden><label class="search">${IC.search}<input type="search" id="xq" placeholder="Find someone by name" aria-label="Find someone by name" autocomplete="off"></label><div class="xfound" id="xfound" hidden></div></div>
      <div class="chips xchips" id="xchips" role="group" aria-label="Show">${[['family', 'Family', 'sw-fam'], ['friend', 'Friends', 'sw-fri'], ['grudge', 'Grudges', 'sw-gru']].map(([k, l, s]) => html`<button class="chip" data-act="xKind" data-v="${k}" aria-pressed="true"><i class="sw ${s}" aria-hidden="true"></i>${l}</button>`)}</div>
      <button class="xfaint" id="xfaint" role="switch" aria-checked="false" data-act="xKind" data-v="all"><span class="xtog" aria-hidden="true"><i></i></span>Faint ties too</button>
      <div class="xview" id="xview"><canvas id="xcv" role="img"></canvas>
        <div class="xside"><button class="round" data-act="xIn" aria-label="Zoom in">${IC.plus}</button><button class="round" data-act="xOut" aria-label="Zoom out">${IC.minus}</button><button class="round" data-act="xFit" aria-label="Fit to the screen">${IC.fit}</button></div></div>
      <section class="xsheet" id="xsheet" data-h="half" aria-label="Ties as a list"><button class="xgrip" data-act="xGrip" id="xgrip" aria-label="Show more of the list" aria-expanded="false"><i></i></button><div class="xbody" id="xbody" aria-live="polite"></div></section>`);
    el.hidden = false; document.body.classList.add('ties'); el.classList.remove('xleave'); if (!A.calm()) { el.classList.remove('xenter'); void el.offsetWidth; el.classList.add('xenter'); }
    A.openLayer('ties', () => { if (X && X.raf) cancelAnimationFrame(X.raf); X = null; el.classList.remove('xenter'); el.hidden = true; el.innerHTML = ''; document.body.classList.remove('ties'); A.show(); });
  }
  const M = model(w); seedLayout(M); relax(M, 320);                  // (settled before it is first drawn: about 30 ms for a hundred people)
  for (const p of M.P) { p.x = p.gx; p.y = p.gy; }
  X = { A, M, root: el, cv: $('#xcv'), g: $('#xcv').getContext('2d'), focus: null, sel: null, lens: was && X ? X.lens : 'strong', kinds: was && X ? X.kinds : { family: true, friend: true, grudge: true }, view: { k: 1, x: 0, y: 0 }, ring: [], raf: 0,
    sheetH: () => { const s = $('#xsheet'); return s ? s.getBoundingClientRect().height : 0; } };
  if (!was) bind(A);
  X.view = fitTo(M.P.map((p) => [p.gx, p.gy]), 24, 1.4);
  A.show();
  requestAnimationFrame(() => { if (!X) return; X.view = fitTo(M.P.map((p) => [p.gx, p.gy]), 24, 1.4); if (id) focus(id, true); else { aim(false); render(false); } });
  if (!was) setTimeout(() => $('#xname')?.focus({ preventScroll: true }), 60);
}

function bind(A) {
  const v = $('#xview'), cv = $('#xcv'), pts = new Map(); let moved = 0, d0 = 0;
  cv.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) moved = 0; if (pts.size === 2) { const [a, b] = [...pts.values()]; d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  cv.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId); if (!p || !X) return; const dx = e.clientX - p[0], dy = e.clientY - p[1];
    if (pts.size === 1) { moved += Math.abs(dx) + Math.abs(dy); if (moved > 6) { if (!cv.hasPointerCapture(e.pointerId)) cv.setPointerCapture(e.pointerId); X.view.x += dx; X.view.y += dy; X.tweening = false; draw(); } pts.set(e.pointerId, [e.clientX, e.clientY]); }
    else if (pts.size === 2) { pts.set(e.pointerId, [e.clientX, e.clientY]); const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = cv.getBoundingClientRect(); if (d0 > 0) zoomAt(d / d0, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); d0 = d; moved = 99; }
  });
  const up = (e) => {
    if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId); if (!X || pts.size || moved > 6) return;
    const r = cv.getBoundingClientRect(), h = pick(e.clientX - r.left, e.clientY - r.top);
    if (h && h.p) { if (h.p.id === X.focus) { X.sel = null; X.pulse = { t0: performance.now() }; render(); wake(); } else focus(h.p.id); }
    else if (h && h.t) { X.sel = h.t; X.pulse = { t0: performance.now() }; render(); wake(); sheetTo('half'); }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', (e) => pts.delete(e.pointerId));
  cv.addEventListener('wheel', (e) => { if (!X) return; e.preventDefault(); const r = cv.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  $('#xq').addEventListener('input', searchList);
  $('#xq').addEventListener('keydown', (e) => { if (e.key === 'Enter') { const f = found($('#xq').value)[0]; if (f) { e.preventDefault(); closeSearch(); focus(f.id); } } });
  // the sheet pulls up and down by its grip
  const grip = $('#xgrip'); let gy = null, gh = 0;
  grip.addEventListener('pointerdown', (e) => { gy = e.clientY; gh = X.sheetH(); grip.setPointerCapture(e.pointerId); });
  grip.addEventListener('pointermove', (e) => { if (gy == null) return; const s = $('#xsheet'), h = Math.max(96, Math.min(innerHeight * 0.86, gh - (e.clientY - gy))); s.style.height = `${h}px`; s.classList.add('drag'); });
  grip.addEventListener('pointerup', (e) => { if (gy == null) return; const dy = e.clientY - gy; gy = null; const s = $('#xsheet'); s.classList.remove('drag'); s.style.height = ''; if (Math.abs(dy) < 6) return; sheetTo(dy < 0 ? (s.dataset.h === 'low' ? 'half' : 'full') : (s.dataset.h === 'full' ? 'half' : 'low')); grip.dataset.dragged = '1'; });
  new ResizeObserver(() => { if (X) { if (X.tweening) return; aim(false); } }).observe(v);
}
function sheetTo(h) { const s = $('#xsheet'); if (!s) return; s.dataset.h = h; $('#xgrip').setAttribute('aria-expanded', String(h === 'full')); $('#xgrip').setAttribute('aria-label', h === 'full' ? 'Show less of the list' : 'Show more of the list'); setTimeout(() => { if (X) aim(true); }, calm() ? 0 : 260); }
function zoomAt(f, cx, cy) { const k = Math.max(0.15, Math.min(4, X.view.k * f)); X.view.x = cx - (cx - X.view.x) * (k / X.view.k); X.view.y = cy - (cy - X.view.y) * (k / X.view.k); X.view.k = k; X.tweening = false; draw(); }
function zoomBtn(f) { const b = box(), cx = (b.left + b.right) / 2, cy = (b.top + b.bottom) / 2, k = Math.max(0.15, Math.min(4, X.view.k * f)); X.v0 = { ...X.view }; X.v1 = { k, x: cx - (cx - X.view.x) * (k / X.view.k), y: cy - (cy - X.view.y) * (k / X.view.k) }; for (const p of X.M.P) { p.sx = p.tx = p.x; p.sy = p.ty = p.y; } X.t0 = performance.now(); X.dur = calm() ? 0 : 260; X.tweening = true; wake(); }
function closeSearch() { $('#xsearch').hidden = true; $('#xsb').setAttribute('aria-expanded', 'false'); $('#xq').value = ''; $('#xfound').hidden = true; }

export function install(A) {
  A.acts.ties = (el) => { const id = +el.dataset.id; A.closeSheet(); open(A, id); };
  A.acts.xClose = () => { const el = $('#ties'); if (!A.calm() && el) { el.classList.add('xleave'); setTimeout(() => A.closeLayer('ties'), 180); } else A.closeLayer('ties'); };
  A.acts.xFocus = (el) => { if (!X) return; closeSearch(); focus(+el.dataset.id); };
  A.acts.xValley = () => { if (!X) return; closeSearch(); focus(0); };
  A.acts.xVillage = (el) => { if (!X) return; const v = X.M.vs.find((u) => u.id === +el.dataset.id); if (!v) return; X.v0 = { ...X.view }; X.v1 = fitTo(v.P.map((p) => [p.gx, p.gy]).concat([[v.cx, v.cy - v.r - 26]]), 30, 1.6); for (const p of X.M.P) { p.sx = p.tx = p.x; p.sy = p.ty = p.y; } X.t0 = performance.now(); X.dur = calm() ? 0 : 520; X.tweening = true; wake(); };
  A.acts.xPage = (el) => { const id = +el.dataset.id; A.closeLayer('ties'); A.acts.person({ dataset: { id } }); };
  A.acts.xKind = (el) => { if (!X) return; const k = el.dataset.v; if (k === 'all') X.lens = X.lens === 'all' ? 'strong' : 'all'; else X.kinds[k] = !X.kinds[k]; if (X.sel && !shownTie(X.sel)) X.sel = null; aim(true); render(); };
  A.acts.xSearch = () => { if (!X) return; const s = $('#xsearch'), on = s.hidden; s.hidden = !on; $('#xsb').setAttribute('aria-expanded', String(on)); if (on) { $('#xq').focus(); searchList(); } else closeSearch(); };
  A.acts.xIn = () => X && zoomBtn(1.3);
  A.acts.xOut = () => X && zoomBtn(1 / 1.3);
  A.acts.xFit = () => X && aim(true);
  A.acts.xGrip = (el) => { if (!X) return; if (el.dataset.dragged) { delete el.dataset.dragged; return; } const h = $('#xsheet').dataset.h; sheetTo(h === 'full' ? 'half' : 'full'); };
  A.acts.xWhen = (el) => { const full = el.textContent === el.dataset.full; el.textContent = full ? el.dataset.rel : el.dataset.full; el.classList.toggle('exact', !full); };
  A.onFollows(() => { if (X) { render(false); draw(); } });
  A.tiesNow = () => (X ? { focus: X.focus, ring: X.ring.map((t) => ({ id: t.o.id, line: lineOf(t, X.lens) })), lens: X.lens, kinds: { ...X.kinds }, sel: X.sel ? [X.sel.me.id, X.sel.o.id] : null, settled: X.M.settled, tweening: !!X.tweening, people: X.M.P.length, label: X.focus && X.lab ? { ...X.lab } : null,
    at: (id) => { const p = X.M.byId.get(id); return p ? [p.x * X.view.k + X.view.x, p.y * X.view.k + X.view.y] : null; }, box: box() } : null);
}
