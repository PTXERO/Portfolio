// Emberwick, the new page: the map of the whole valley, in a sheet. The land a tile a pixel (read.js land), turned the
// way the picture looks at it (so that up on the map is up in the picture), a dot for everybody who walks (their
// settlement's colour; white-edged if followed), each settlement by name with its standing (build 64), a pulsing mark where something is happening
// (sim.story.watch: the record's own sentences, listed under the map with the reason where one is on record), and a
// frame for what the picture shows now. A tap on a village, a mark, a line of the list or anywhere on the map flies the
// picture there and closes the sheet.
import { $, html, IC, setHtml, many, glyph, stGlyph } from './dom.js?b=69';
import { knownPieces, knownMask, farKnownSet, landOf, pieceBox, CH } from '../saga/land.js?b=69';
import { farTrees, grownOf } from '../saga/far.js?b=69';

// (build 53) The map is of the known world: the land the living know (land.js knownPieces: today the valley) with a
// piece of land round it that nobody knows, shaded plain with a few clouds (build 54), and widened to take
// in wherever the picture is, so that its frame is always on the map. The land nobody knows is not drawn: a map is what
// its people know, and they do not know it.
const UNKNOWN = '#3b332c';
// The square of land the map shows, in tiles: [x0, z0, side]
// (build 67: the land lived on grows without end, and the map with it: knownPieces is the land's whole box. On a phone
// the map is pinched to zoom and dragged to pan (view: how far in, and the middle it is moved to; 1 and none, the whole))
const view = { zoom: 1, cx: null, cz: null };
function extent(A) {
  const S = A.sim.S, [a, b, c, d] = farBox(S, knownPieces(S)), f = A.W.stage.focus, half = S.N / 2, fx = f.x + half, fz = f.z + half;
  let x0 = Math.min(a * CH - CH, fx - CH), z0 = Math.min(b * CH - CH, fz - CH), x1 = Math.max(c * CH + CH, fx + CH), z1 = Math.max(d * CH + CH, fz + CH);
  const side = Math.max(x1 - x0, z1 - z0); x0 = (x0 + x1 - side) / 2; z0 = (z0 + z1 - side) / 2;
  if (view.zoom <= 1) return [x0, z0, side];
  const e = side / view.zoom, mx = Math.max(x0 + e / 2, Math.min(x0 + side - e / 2, view.cx ?? x0 + side / 2)), mz = Math.max(z0 + e / 2, Math.min(z0 + side - e / 2, view.cz ?? z0 + side / 2));
  view.cx = mx; view.cz = mz;
  return [mx - e / 2, mz - e / 2, e];
}
// (build 60) and the land past the rim that scouts walked or told of: the map widens to take it in
function farBox(S, box) {
  let [a, b, c, d] = box; for (const k of farKnownSet(S)) { const [cx, cz] = k.split(',').map(Number); a = Math.min(a, cx); b = Math.min(b, cz); c = Math.max(c, cx + 1); d = Math.max(d, cz + 1); }
  return [a, b, c, d];
}
// a far piece, a tile a pixel, as read.js land draws the valley's (water, sand, rock, grass by its soil, woods where a grown
// tree stands now); kept until what stands there changes
const farPaint = new Map();
function farCanvas(S, cx, cz) {
  const k = `${cx},${cz}`, rec = S.far.pc[k], key = `${rec ? rec.cut.length : 0}:${Math.floor(S.t / 2190)}`; let e = farPaint.get(k);
  if (e && e.key === key && e.seed === S.seed) return e.c;
  const L = landOf(S.seed, S.N, S.gen || 1), p = L.piece(cx, cz), d = new Uint8ClampedArray(CH * CH * 4), wood = new Uint8Array(CH * CH);
  for (const t of grownOf(farTrees(S, p, rec))) wood[(Math.floor(t.z) - p.z0) * CH + Math.floor(t.x) - p.x0] = 1;
  for (let i = 0; i < CH * CH; i++) {
    const kd = p.kind[i], f = p.fert[i] / 255; let c = kd === 0 ? [34, 78, 110] : kd === 1 ? [62, 122, 140] : kd === 2 ? [176, 152, 106] : kd === 4 ? [112, 110, 116] : [70 - f * 20, 112 + f * 30, 60];
    if (wood[i] && kd === 3) c = [34, 74, 44];
    d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255;
  }
  const c = document.createElement('canvas'); c.width = c.height = CH; c.getContext('2d').putImageData(new ImageData(d, CH, CH), 0, 0);
  if (farPaint.size > 300) farPaint.clear(); farPaint.set(k, { key, seed: S.seed, c }); return c;
}
let base = null;                                                                 // the land drawn once: { key, canvas }
function landCanvas(A) {
  const key = A.read.landKey(A.sim);
  if (base && base.key === key) return base;
  const { X0, Z0, W, H, rgba } = A.read.land(A.sim), c = document.createElement('canvas'); c.width = W; c.height = H;
  c.getContext('2d').putImageData(new ImageData(rgba, W, H), 0, 0);
  base = { key, canvas: c, X0, Z0, W, H }; return base;
}
// The map's turn: the picture's right is the map's right. to(x, z) -> where a tile lies in the map's square, 0 to 1 each
// way; from(u, v) -> the tile under a spot of the square.
function turn(A) {
  const r = A.W.stage.right, [x0, z0, E] = extent(A), th = -Math.atan2(r.z, r.x), c = Math.cos(th), s = Math.sin(th), k = 1 / (Math.abs(c) + Math.abs(s));
  return {
    N: E, x0, z0, th, k, valley: A.sim.S.N,
    to: (x, z) => { const u = (x - x0) / E - 0.5, v = (z - z0) / E - 0.5; return [0.5 + k * (u * c - v * s), 0.5 + k * (u * s + v * c)]; },
    from: (a, b) => { const u = (a - 0.5) / k, v = (b - 0.5) / k; return [x0 + (u * c + v * s + 0.5) * E, z0 + (-u * s + v * c + 0.5) * E]; },
  };
}
function paint(A, cv) {
  // (pixels to a tile: whole ones up to four while the map is small, and under one once it is larger than the canvas's
  // 600: the canvas never grows past that, however far the land has grown)
  const T = turn(A), K = T.N > 600 ? 600 / T.N : Math.max(1, Math.min(4, Math.floor(600 / T.N))), M = Math.round(T.N * K), g = cv.getContext('2d');
  if (cv.width !== M) cv.width = cv.height = M;
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#1b1310'; g.fillRect(0, 0, M, M);
  g.imageSmoothingEnabled = false;
  g.translate(M / 2, M / 2); g.rotate(T.th); g.scale(T.k, T.k); g.translate(-M / 2, -M / 2);
  g.fillStyle = UNKNOWN; g.fillRect(0, 0, M, M);                                 // the land nobody knows
  const [a, b, c, d] = knownPieces(A.sim.S), V = T.valley, lc = landCanvas(A);    // the land they know: the land lived on (its box)
  g.drawImage(lc.canvas, 0, 0, lc.W, lc.H, (lc.X0 - T.x0) * K, (lc.Z0 - T.z0) * K, lc.W * K, lc.H * K);
  // (build 54) in a world of the second land, the valley's pieces nobody living remembers are as unknown as the land past
  // its rim (land.js knownMask: the picture's clouds read the same), and every unknown piece in the map's square wears a
  // cloud of its own
  const known = knownMask(A.sim.S), [pa, pb, pw, ph] = pieceBox(A.sim.S), puff = (cx, cz) => { for (let k = 0; k < 1; k++) { const h = Math.imul(cx * 73856093 ^ cz * 19349663 ^ (k + 1) * 83492791, 2654435761) >>> 0, x = (cx * CH + 4 + (h & 15) - T.x0) * K, z = (cz * CH + 4 + ((h >>> 4) & 15) - T.z0) * K, r = (4 + ((h >>> 8) & 3)) * K; g.fillStyle = 'rgba(216,212,207,.11)'; g.fillRect(Math.round(x - r), Math.round(z - r / 2), Math.round(2 * r), Math.round(r)); g.fillRect(Math.round(x - r / 2), Math.round(z - r), Math.round(r), Math.round(2 * r)); } };
  g.fillStyle = UNKNOWN;
  for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) if (!known[j * pw + i]) g.fillRect(((pa + i) * CH - T.x0) * K, ((pb + j) * CH - T.z0) * K, CH * K, CH * K);
  // (owner: the land nobody knows stays plain grey, with no specks of cloud on it)
  g.strokeStyle = 'rgba(240,226,200,.35)'; g.lineWidth = Math.max(1, K / 2); g.strokeRect((a * CH - T.x0) * K, (b * CH - T.z0) * K, (c - a) * CH * K, (d - b) * CH * K);
  // (build 60) past the rim: the pieces somebody living walked or heard told of, drawn as they are; the scouts' walks (a
  // dashed line, from where they went out over the rim to where they are or came back), the fires they slept by, and the
  // logging camps
  const S = A.sim.S;
  if (S.far) {
    for (const k of farKnownSet(S)) { const [cx, cz] = k.split(',').map(Number); g.drawImage(farCanvas(S, cx, cz), (cx * CH - T.x0) * K, (cz * CH - T.z0) * K, CH * K, CH * K); }
    g.setLineDash([2 * K, 2 * K]); g.lineWidth = Math.max(1.5, K * 0.75); g.strokeStyle = '#f1d58a';
    for (const t of S.trips || []) {
      if (t.kind !== 'far' || !t.walked.length || (t.end && S.t - t.end > 120 * 24)) continue;
      const pts = t.walked.slice(), lead = A.sim.person(t.by[0]); if (t.st === 'fout' && lead && lead.far) { const q = A.sim.pos(lead); pts.push([q[0], q[1]]); }
      g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo : g.moveTo).call(g, (x - T.x0) * K, (z - T.z0) * K)); g.stroke();
    }
    g.setLineDash([]);
    for (const t of S.trips || []) if (t.kind === 'far' && !(t.end && S.t - t.end > 120 * 24)) for (const [x, z] of t.camps) { g.fillStyle = '#20140c'; g.fillRect((x - T.x0) * K - 3, (z - T.z0) * K - 3, 6, 6); g.fillStyle = '#ff9a3a'; g.fillRect((x - T.x0) * K - 2, (z - T.z0) * K - 2, 4, 4); }
    for (const cm of S.far.camps) { g.fillStyle = '#20140c'; g.fillRect((cm.x - T.x0) * K - 4, (cm.z - T.z0) * K - 4, 8, 8); g.fillStyle = cm.shut ? '#9a8a70' : '#e0b84a'; g.fillRect((cm.x - T.x0) * K - 3, (cm.z - T.z0) * K - 3, 6, 6); }
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (const d of A.read.dots(A.sim)) {
    const fol = A.follows.has('person', d.id), r = fol ? 3 : 2, [a, b] = T.to(d.x, d.z), x = Math.round(a * M), y = Math.round(b * M);
    g.fillStyle = fol ? '#ffffff' : 'rgba(20,12,8,.85)'; g.fillRect(x - r - 1, y - r - 1, 2 * r + 2, 2 * r + 2);
    g.fillStyle = d.color; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
}
const pc = (v) => `${(100 * v).toFixed(2)}%`;
// (build 64) each settlement's label carries its standing's glyph and word, and the legend says what each glyph is
const STANDINGS = [['camp', 'Camp'], ['hamlet', 'Hamlet'], ['village', 'Village'], ['town', 'Town']];
// (build 69) and what each second work's glyph is, once a settlement has raised one
const SECOND = [['hall', 'A hall'], ['loft', 'A net loft'], ['barn', 'A shearing barn']];
function marks(A) {
  const sim = A.sim, T = turn(A), N = T.N, W = A.W, vs = A.read.villages(sim), hap = A.read.happenings(sim, W.state.rate);
  const f = W.stage.focus, [fa, fb] = T.to(f.x + T.valley / 2, f.z + T.valley / 2), w = T.k * W.stage.width * W.stage.texel / N, h = T.k * W.stage.height * W.stage.texel / Math.max(0.2, W.stage.back.y) / N;
  const at = (x, z) => { const [a, b] = T.to(x, z); return `left:${pc(a)};top:${pc(b)}`; };
  return html`<span class="here" style="left:${pc(fa - w / 2)};top:${pc(fb - h / 2)};width:${pc(w)};height:${pc(h)}"></span>
    ${vs.map((v) => html`<button class="mk v" data-act="mapfly" data-x="${v.x}" data-z="${v.z}" style="${at(v.x, v.z)}" aria-label="${v.name}${v.st ? `, a ${v.st.word.toLowerCase()}` : ''}, ${v.line}. Show it."><i style="background:${A.read.villageColor(v)}"></i><span>${v.st ? stGlyph(v.st) : ''}${v.name}</span></button>`)}
    ${A.read.rims(sim).map((r) => { const [a, b] = T.to(r.x, r.z), c = (u) => Math.max(0.03, Math.min(0.97, u)); return html`<button class="mk v rim" data-act="maprim" data-id="${r.id}" style="left:${pc(c(a))};top:${pc(c(b))}" aria-label="${r.name}, past the rim to the ${r.side}, ${r.line}. Nobody in the valley can see it: open what is known of it."><i></i><span>${r.name}</span></button>`; })}
    ${hap.map((c) => html`<button class="mk h" data-act="mapfly" data-x="${c.at.x}" data-z="${c.at.z}" style="${at(c.at.x, c.at.z)}" aria-label="Happening now${c.where ? ` in ${c.where}` : ''}: ${c.text} Show it."><i></i></button>`)}`;
}
function list(A) {
  const hap = A.read.happenings(A.sim, A.W.state.rate);
  if (!hap.length) return html`<p class="note">Nothing much is happening just now. Tap a settlement, or anywhere on the map, to go there.</p>`;
  return html`<h3 class="sub3">Happening now</h3><div class="card maphap">${hap.map((c) => html`<button class="rowlink" data-act="mapfly" data-x="${c.at.x}" data-z="${c.at.z}"><span class="tx"><b>${c.text}</b><span>${c.where}${c.why ? html`${c.where ? ' · ' : ''}Why? “${c.why}.”` : ''}</span></span>${IC.pin}</button>`)}</div>`;
}
export function open(A) {
  const sim = A.sim, n = sim.S.people.filter((p) => !p.gone).length, vs = A.read.villages(sim);
  A.openSheet({ title: 'The known world', kind: 'map',
    body: html`<div class="mapwrap" id="mapwrap"><canvas id="mapcv" role="img" aria-label="A map of the known world, the valley: ${many(vs.length, 'settlement')}, ${many(n, 'person', 'people')}${A.read.rims(sim).length ? `; past the rim, ${many(A.read.rims(sim).length, 'settlement')} known by word only` : ''}; round it, land nobody knows."></canvas><div id="mapmarks">${marks(A)}</div><div class="mapzoom"><button type="button" id="mapin" aria-label="Zoom the map in">+</button><button type="button" id="mapout" aria-label="Zoom the map out">−</button></div></div>
      <div class="maplegend">${STANDINGS.map(([k, w]) => html`<span>${glyph(k)}${w}</span>`)}${SECOND.filter(([k]) => vs.some((v) => v.st && v.st.works && v.st.works.raised2 && v.st.works.raised2.k === k)).map(([k, w]) => html`<span>${glyph(k)}${w}</span>`)}<span><i></i>A person</span><span><i class="h"></i>Something happening</span><span><i class="w"></i>View frame</span><span><i class="u"></i>Unknown land</span>${A.read.rims(sim).length ? html`<span><i class="r"></i>Past the rim, known by word</span>` : ''}${sim.S.far && Object.keys(sim.S.far.pc).length ? html`<span><i class="s"></i>A scout's walk</span><span><i class="c"></i>A camp</span>` : ''}</div>
      <div id="maplist">${list(A)}</div>`,
    after: (root) => {
      const cv = $('#mapcv', root), wrap = $('#mapwrap', root); paint(A, cv);
      // (build 67) the land grows without end: a finger drags the map, two pinch it, a wheel turns it in and out, and the
      // map's own + and - buttons do the same; a tap that did not drag flies the picture there
      const redraw = () => { paint(A, cv); setHtml($('#mapmarks', root), marks(A)); }, pts = new Map(); let dragged = false, g0 = null;
      const spot = (e) => { const r = cv.getBoundingClientRect(); return turn(A).from((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); };
      const zoomTo = (z, at) => { const before = at ? spot(at) : null; view.zoom = Math.max(1, Math.min(12, z)); if (view.zoom === 1) { view.cx = view.cz = null; } else if (before) { const T = turn(A); view.cx = (view.cx ?? T.x0 + T.N / 2); view.cz = (view.cz ?? T.z0 + T.N / 2); const after = spot(at); view.cx += before[0] - after[0]; view.cz += before[1] - after[1]; } redraw(); };
      cv.style.touchAction = 'none';
      cv.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); dragged = false; g0 = { zoom: view.zoom, d: pts.size === 2 ? Math.hypot(...(([p, q]) => [p.x - q.x, p.y - q.y])([...pts.values()])) : 0, at: spot(e) }; cv.setPointerCapture?.(e.pointerId); });
      cv.addEventListener('pointermove', (e) => {
        const p = pts.get(e.pointerId); if (!p || !g0) return;
        if (pts.size === 2) { const [u, w] = [...pts.values()]; p.x = e.clientX; p.y = e.clientY; const d = Math.hypot(u.x - w.x, u.y - w.y); if (g0.d > 10) { dragged = true; zoomTo(g0.zoom * d / g0.d, { clientX: (u.x + w.x) / 2, clientY: (u.y + w.y) / 2 }); } return; }
        if (!dragged && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6) return;
        dragged = true; if (view.zoom <= 1) return;
        const now = spot(e); view.cx += g0.at[0] - now[0]; view.cz += g0.at[1] - now[1]; redraw();
      });
      const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2 && g0) g0.d = 0; };
      cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
      cv.addEventListener('wheel', (e) => { e.preventDefault(); zoomTo(view.zoom * (e.deltaY < 0 ? 1.25 : 0.8), e); }, { passive: false });
      for (const [sel, f] of [['#mapin', 1.6], ['#mapout', 1 / 1.6]]) $(sel, root)?.addEventListener('click', (e) => { e.stopPropagation(); zoomTo(view.zoom * f); });
      // anywhere on the map: the picture flies to that spot
      wrap.addEventListener('click', (e) => {
        if (e.target.closest('[data-act]') || e.target.closest('.mapzoom')) return;
        if (dragged) { dragged = false; return; }
        const r = cv.getBoundingClientRect(), [x, z] = turn(A).from((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
        fly(A, x, z);
      });
    },
    tick: (root) => { const cv = $('#mapcv', root); if (!cv) return; paint(A, cv); setHtml($('#mapmarks', root), marks(A)); setHtml($('#maplist', root), list(A)); },
  });
}
// the picture flies there: a ring on the map where it goes, then the sheet closes on the valley
function fly(A, x, z) {
  const T = turn(A), wrap = $('#mapwrap'); x = Math.max(T.x0, Math.min(T.x0 + T.N, x)); z = Math.max(T.z0, Math.min(T.z0 + T.N, z));
  if (wrap) { const ring = document.createElement('span'), [a, b] = T.to(x, z); ring.className = 'fly'; ring.style.left = pc(a); ring.style.top = pc(b); wrap.append(ring); }
  A.W.flyTo(x, z); A.flewTo = { x, z };
  setTimeout(() => { A.closeSheet(); A.go('valley'); }, A.calm() ? 0 : 320);
}
export function install(A) {
  A.acts.map = () => open(A);
  A.mapAt = (x, z) => turn(A).to(x, z);                                         // (where a tile lies on the map, 0..1 each way: for the tests)
  A.acts.mapfly = (el) => fly(A, +el.dataset.x, +el.dataset.z);
  A.acts.maprim = (el) => { A.closeSheet(); A.acts.rim(el); };      // (build 65.1: a settlement past the rim: what is known of it)
}
