// Emberwick Saga, the page: the map, a picture layer over the picture (UI-1). On a wide window the whole land stands
// small in the corner by the tools (176 px); the rail's Map button shows it big over the picture, up to 720 px, the rest
// dimmed, with the places' names on it. A click on the land flies the camera there (on a phone the big map then folds
// away); a click on a village's or a place's name opens that village's or place's card instead. drawMap is build 25's
// (panel.js), moved here word for word; the names it letters are found again by the same measure when clicked.
// It schedules nothing of its own: it is drawn when the furniture's second asks (the small one on a wide window, the big
// one while it shows) and when it is shown.
import * as hub from './hub.js?b=26';
import { VCOL } from './hub.js?b=26';
import { YEAR, SEASON, WALKS } from '../sim.js?b=26';
import { WATER, SHALLOW, SAND, ROCK, trodden } from '../world.js?b=26';

const FONT = '18.6667px "Jersey 10", ui-monospace, Menlo, Consolas, monospace';            // the size at which its dots are whole pixels
const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); for (const k of kids) e.append(k); return e; };

// createMap(ctx) -> { map, bigBtn, showMap(big), drawMap(), update(), ui }   ctx: canvas, free() (the furniture's free rect),
// focusOn(x, z), open(ref) (a card on the stack)
export function createMap(ctx) {
  const { canvas, free } = ctx, state = hub.state;
  const S = () => hub.S, sim = () => hub.sim, vOf = (id) => S().villages.find((v) => v.id === id);
  const ui = { big: false };
  const phone = { get matches() { return !document.body.classList.contains('lay-board'); } };
  const map = h('canvas', { className: 'map', width: 176, height: 176, title: 'The whole land. Pick a place to go there, or a name to read about it.' });
  const bigBtn = h('button', { type: 'button', textContent: 'Map', title: 'Show the whole land' }); bigBtn.onclick = () => showMap(!ui.big);
  function showMap(big) {
    ui.big = big; map.classList.toggle('big', big); bigBtn.setAttribute('aria-pressed', String(big));
    const f = free(), room = f.y + f.h - f.under, n = big ? Math.max(120, Math.floor(Math.min(720, f.w - 24, room - 24) / 2) * 2) : 176; if (map.width !== n) map.width = map.height = n;
    map.style.left = big ? `${Math.round(f.x + (f.w - n) / 2) - 2}px` : ''; map.style.top = big ? `${Math.round(f.under + (room - n) / 2) - 2}px` : ''; if (big) map.style.bottom = 'auto'; else map.style.bottom = '';
    drawMap();
  }
  canvas.parentElement.append(map);
  addEventListener('resize', () => { if (ui.big) showMap(true); });

  // --- map (build 25's, word for word) ---------------------------------------------
  let base = null, baseAt = -1;
  function drawMap() {
    const st = S(), N = st.N, L = st.land, c = map.getContext('2d'), k = map.width / N;
    if (!base || baseAt !== Math.floor(st.t / 12) || base.owner !== st) {
      base = base && base.width === N ? base : Object.assign(document.createElement('canvas'), { width: N, height: N }); base.owner = st; baseAt = Math.floor(st.t / 12);
      const img = base.getContext('2d').createImageData(N, N), d = img.data, winter = Math.floor((st.t % YEAR) / SEASON) === 3, tree = new Uint8Array(N * N), yards = new Set(st.buildings.filter((b) => b.kind === 'store' || b.kind === 'hearth').map((b) => b.id));
      for (const t of st.trees) if (t.age >= 10) tree[Math.floor(t.z) * N + Math.floor(t.x)] = 1;
      for (let i = 0; i < N * N; i++) {
        const kind = L.kind[i]; let r, g, b;
        if (kind === WATER) [r, g, b] = [34, 78, 110]; else if (kind === SHALLOW) [r, g, b] = [62, 122, 140]; else if (kind === SAND) [r, g, b] = [176, 152, 106]; else if (kind === ROCK) [r, g, b] = [112, 110, 116];
        else { const f = L.fert[i] / 255; [r, g, b] = winter ? [150 + f * 30, 160 + f * 30, 165 + f * 20] : [70 - f * 20, 112 + f * 30, 60]; if (tree[i]) [r, g, b] = winter ? [70, 92, 84] : [34, 74, 44]; if (L.burnt[i] > 40) [r, g, b] = [40, 36, 34]; if (L.road?.[i]) [r, g, b] = L.road[i] > 1 ? [150, 150, 156] : [172, 160, 138]; else if (trodden(L, N, i) > 90) [r, g, b] = [134, 108, 76]; if (L.occ[i] < -1 && !yards.has(-L.occ[i])) [r, g, b] = [150, 126, 64]; if (L.occ[i] > 0) [r, g, b] = [200, 180, 150]; }
        d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = 255;
      }
      base.getContext('2d').putImageData(img, 0, 0);
    }
    c.imageSmoothingEnabled = false; c.drawImage(base, 0, 0, map.width, map.height);
    for (const f of st.fires) { c.fillStyle = '#ff7a2a'; c.fillRect(f.x * k - 1, f.z * k - 1, 3, 3); }
    for (const a of st.animals) if (a.type === 'wolf') { c.fillStyle = '#e5484d'; c.fillRect(a.x * k - 1, a.z * k - 1, 2, 2); }
    const at = [0, 0, -1];
    for (const p of st.people) { if (p.age < WALKS) continue; const v = vOf(p.village); sim().pos(p, at); c.fillStyle = p.id === state.sel ? '#fff' : VCOL[v ? v.color : 0]; c.fillRect(at[0] * k - 1, at[1] * k - 1, p.id === state.sel ? 3 : 2, p.id === state.sel ? 3 : 2); }
    // what the picture is showing just now: as much of the land as lies in the part of the window the panel leaves free
    const stg = window.saga.stage, f = stg.focus, fr = free(), per = stg.texel * stg.width / (parseFloat(canvas.style.width) || 1), vw = fr.w * per, vd = fr.h * per / stg.back.y;
    const fx = Math.round((f.x + N / 2 - vw / 2) * k), fz = Math.round((f.z + N / 2 - vd / 2) * k), fw = Math.max(5, Math.round(vw * k)), fh = Math.max(5, Math.round(vd * k));
    c.fillStyle = '#17110c'; c.fillRect(fx - 1, fz - 1, fw + 2, 3); c.fillRect(fx - 1, fz + fh - 2, fw + 2, 3); c.fillRect(fx - 1, fz - 1, 3, fh + 2); c.fillRect(fx + fw - 2, fz - 1, 3, fh + 2);
    c.fillStyle = '#fff3d6'; c.fillRect(fx, fz, fw, 1); c.fillRect(fx, fz + fh - 1, fw, 1); c.fillRect(fx, fz, 1, fh); c.fillRect(fx + fw - 1, fz, 1, fh);
    // names in the page's own lettering, on whole pixels, with a one-pixel dark edge so they read over any ground
    c.font = FONT; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    const label = (text, x, z, color) => { const w = Math.round(c.measureText(text).width), x0 = Math.max(2, Math.min(map.width - w - 2, Math.round(x * k - w / 2))), y0 = Math.max(12, Math.round(z * k)); c.fillStyle = '#17110c'; for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) c.fillText(text, x0 + dx, y0 + dy); c.fillStyle = color; c.fillText(text, x0, y0); };
    if (ui.big) for (const pl of st.places) label(pl.name, pl.x, pl.z - 1, '#d9ccb0');
    for (const v of st.villages) if (v.pop > 0 || ui.big) label(v.pop > 0 ? v.name : `${v.name} (abandoned)`, v.x, v.z - 3, v.pop > 0 ? '#ffd27a' : '#a8977c');
  }

  // --- the names drawMap letters, found again by the same measure: [ref, x0, y0 (the baseline), w] ------------------
  function names() {
    const st = S(), c = map.getContext('2d'), k = map.width / st.N, out = [];
    c.font = FONT;
    const at = (ref, text, x, z) => { const w = Math.round(c.measureText(text).width), x0 = Math.max(2, Math.min(map.width - w - 2, Math.round(x * k - w / 2))), y0 = Math.max(12, Math.round(z * k)); out.push([ref, x0, y0, w]); };
    if (ui.big) for (const pl of st.places) at(`pl${pl.id}`, pl.name, pl.x, pl.z - 1);
    for (const v of st.villages) if (v.pop > 0 || ui.big) at(`v${v.id}`, v.pop > 0 ? v.name : `${v.name} (abandoned)`, v.x, v.z - 3);
    return out;
  }
  map.addEventListener('click', (e) => {
    const r = map.getBoundingClientRect(), mx = (e.clientX - r.left - map.clientLeft) / map.clientWidth * map.width, my = (e.clientY - r.top - map.clientTop) / map.clientHeight * map.height;
    // a name (the village's last: drawn on top), with a few pixels' grace about the letters
    const hit = names().reverse().find(([, x0, y0, w]) => mx >= x0 - 3 && mx <= x0 + w + 3 && my >= y0 - 15 && my <= y0 + 4);
    if (hit) { if (phone.matches && ui.big) showMap(false); ctx.open(hit[0]); return; }
    const N = S().N; ctx.focusOn(mx / map.width * N, my / map.height * N); if (phone.matches) showMap(false);
  });
  // each second (the small map on a wide window; the big one while it shows)
  function update() { if (ui.big || !phone.matches) drawMap(); }
  return { map, bigBtn, showMap, drawMap, update, names, ui };
}
