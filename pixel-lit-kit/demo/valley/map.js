// Emberwick, the new page: the map of the whole valley, in a sheet. The land a tile a pixel (read.js land), turned the
// way the picture looks at it (so that up on the map is up in the picture), a dot for everybody who walks (their
// village's colour; white-edged if followed), each village by name, a pulsing mark where something is happening
// (sim.story.watch: the record's own sentences, listed under the map with the reason where one is on record), and a
// frame for what the picture shows now. A tap on a village, a mark, a line of the list or anywhere on the map flies the
// picture there and closes the sheet.
import { $, html, IC, setHtml, many } from './dom.js?b=46';

const K = 4;                                                                     // pixels of the map's canvas to a tile
let base = null;                                                                 // the land drawn once: { key, canvas }
function landCanvas(A) {
  const key = A.read.landKey(A.sim);
  if (base && base.key === key) return base.canvas;
  const { N, rgba } = A.read.land(A.sim), c = document.createElement('canvas'); c.width = c.height = N;
  c.getContext('2d').putImageData(new ImageData(rgba, N, N), 0, 0);
  base = { key, canvas: c }; return c;
}
// The map's turn: the picture's right is the map's right. to(x, z) -> where a tile lies in the map's square, 0 to 1 each
// way; from(u, v) -> the tile under a spot of the square.
function turn(A) {
  const r = A.W.stage.right, N = A.sim.S.N, th = -Math.atan2(r.z, r.x), c = Math.cos(th), s = Math.sin(th), k = 1 / (Math.abs(c) + Math.abs(s));
  return {
    N, th, k,
    to: (x, z) => { const u = x / N - 0.5, v = z / N - 0.5; return [0.5 + k * (u * c - v * s), 0.5 + k * (u * s + v * c)]; },
    from: (a, b) => { const u = (a - 0.5) / k, v = (b - 0.5) / k; return [(u * c + v * s + 0.5) * N, (-u * s + v * c + 0.5) * N]; },
  };
}
function paint(A, cv) {
  const T = turn(A), M = T.N * K, g = cv.getContext('2d');
  if (cv.width !== M) cv.width = cv.height = M;
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#1b1310'; g.fillRect(0, 0, M, M);
  g.imageSmoothingEnabled = false;
  g.translate(M / 2, M / 2); g.rotate(T.th); g.scale(T.k, T.k); g.translate(-M / 2, -M / 2); g.drawImage(landCanvas(A), 0, 0, M, M);
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (const d of A.read.dots(A.sim)) {
    const fol = A.follows.has('person', d.id), r = fol ? 3 : 2, [a, b] = T.to(d.x, d.z), x = Math.round(a * M), y = Math.round(b * M);
    g.fillStyle = fol ? '#ffffff' : 'rgba(20,12,8,.85)'; g.fillRect(x - r - 1, y - r - 1, 2 * r + 2, 2 * r + 2);
    g.fillStyle = d.color; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
}
const pc = (v) => `${(100 * v).toFixed(2)}%`;
function marks(A) {
  const sim = A.sim, T = turn(A), N = T.N, W = A.W, vs = A.read.villages(sim), hap = A.read.happenings(sim, W.state.rate);
  const f = W.stage.focus, [fa, fb] = T.to(f.x + N / 2, f.z + N / 2), w = T.k * W.stage.width * W.stage.texel / N, h = T.k * W.stage.height * W.stage.texel / Math.max(0.2, W.stage.back.y) / N;
  const at = (x, z) => { const [a, b] = T.to(x, z); return `left:${pc(a)};top:${pc(b)}`; };
  return html`<span class="here" style="left:${pc(fa - w / 2)};top:${pc(fb - h / 2)};width:${pc(w)};height:${pc(h)}"></span>
    ${vs.map((v) => html`<button class="mk v" data-act="mapfly" data-x="${v.x}" data-z="${v.z}" style="${at(v.x, v.z)}" aria-label="${v.name}, ${v.line}. Show it."><i style="background:${A.read.villageColor(v)}"></i><span>${v.name}</span></button>`)}
    ${hap.map((c) => html`<button class="mk h" data-act="mapfly" data-x="${c.at.x}" data-z="${c.at.z}" style="${at(c.at.x, c.at.z)}" aria-label="Happening now${c.where ? ` in ${c.where}` : ''}: ${c.text} Show it."><i></i></button>`)}`;
}
function list(A) {
  const hap = A.read.happenings(A.sim, A.W.state.rate);
  if (!hap.length) return html`<p class="note">Nothing much is happening just now. Tap a village, or anywhere on the map, to go there.</p>`;
  return html`<h3 class="sub3">Happening now</h3><div class="card maphap">${hap.map((c) => html`<button class="rowlink" data-act="mapfly" data-x="${c.at.x}" data-z="${c.at.z}"><span class="tx"><b>${c.text}</b><span>${c.where}${c.why ? html`${c.where ? ' · ' : ''}Why? “${c.why}.”` : ''}</span></span>${IC.pin}</button>`)}</div>`;
}
export function open(A) {
  const sim = A.sim, n = sim.S.people.filter((p) => !p.gone).length, vs = A.read.villages(sim);
  A.openSheet({ title: 'The whole valley', kind: 'map',
    body: html`<div class="mapwrap" id="mapwrap"><canvas id="mapcv" role="img" aria-label="A map of the valley: ${many(vs.length, 'village')}, ${many(n, 'person', 'people')}."></canvas><div id="mapmarks">${marks(A)}</div></div>
      <div class="maplegend"><span><i></i>A person</span><span><i class="h"></i>Something happening</span><span><i class="w"></i>What the picture shows</span></div>
      <div id="maplist">${list(A)}</div>`,
    after: (root) => {
      const cv = $('#mapcv', root), wrap = $('#mapwrap', root); paint(A, cv);
      // anywhere on the map: the picture flies to that spot
      wrap.addEventListener('click', (e) => {
        if (e.target.closest('[data-act]')) return;
        const r = cv.getBoundingClientRect(), [x, z] = turn(A).from((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
        fly(A, x, z);
      });
    },
    tick: (root) => { const cv = $('#mapcv', root); if (!cv) return; paint(A, cv); setHtml($('#mapmarks', root), marks(A)); setHtml($('#maplist', root), list(A)); },
  });
}
// the picture flies there: a ring on the map where it goes, then the sheet closes on the valley
function fly(A, x, z) {
  const T = turn(A), N = T.N, wrap = $('#mapwrap'); x = Math.max(1, Math.min(N - 1, x)); z = Math.max(1, Math.min(N - 1, z));
  if (wrap) { const ring = document.createElement('span'), [a, b] = T.to(x, z); ring.className = 'fly'; ring.style.left = pc(a); ring.style.top = pc(b); wrap.append(ring); }
  A.W.flyTo(x, z); A.flewTo = { x, z };
  setTimeout(() => { A.closeSheet(); A.go('valley'); }, A.calm() ? 0 : 320);
}
export function install(A) {
  A.acts.map = () => open(A);
  A.acts.mapfly = (el) => fly(A, +el.dataset.x, +el.dataset.z);
}
