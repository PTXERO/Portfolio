// Emberwick Saga, the page: the map, a picture layer over the picture (UI-1). On a wide window the whole land stands
// small in the corner by the tools (176 px); the rail's Map button shows it big over the picture, up to 720 px, the rest
// dimmed, with the places' names on it. A click on the land flies the camera there (on a phone the big map then folds
// away); a click on a village's or a place's name opens that village's or place's card instead. drawMap is build 25's
// (panel.js), moved here word for word; the names it letters are found again by the same measure when clicked.
// It schedules nothing of its own: it is drawn when the furniture's second asks (the small one on a wide window, the big
// one while it shows) and when it is shown.
// Since build 31 the big map shows where the stories of a span of years happened (sim.story.pins): a pin for a story at a
// place, numbered by what mattered most, at most twenty and no two on top of each other (the pins are spaced by their own
// size, corner to corner, on the land at the map's size). The names give way to the pins: a name that a pin would lie on
// is lettered at the nearest clear spot. The map is today's land, so under a past year a name not yet given by that
// year's end is lettered in grey, and a pin there is "where Wolf Hollow now is". Under the map: the span, with 'Earlier'
// and 'Later' to step a year at a time and 'All years' (two buttons a thumb finds, rather than a slider whose ten stops
// would lie 30 px apart under it); then the pin chosen (a tap on it, or ‹ › through them in order): its day, its village
// in words, the story's sentence, its lines as they were written, and what else happened at that spot, with 'Go there'
// in a foot that stays in view; then the stories of the span that are of no one place (a tale that came new to three
// villages), listed without a pin. Asked only while the big map shows.
// Since build 37 the map asks for what it draws (page/route.js askNow, of the world the picture shows): the land's colours,
// what moves on it, the names, the pins of a span and the words for the pin chosen (demo/saga/tell/map.js); it draws them.
import * as hub from './hub.js?b=70';
import { VCOL } from './hub.js?b=70';
import { askNow } from './route.js?b=70';

const LINES = 60;                                                                // the lines of a pin's story unfolded at a time (the Chronicle's)
const told = (o) => askNow({ q: 'map', ...o });

const FONT = '18.6667px "Jersey 10", ui-monospace, Menlo, Consolas, monospace';            // the size at which its dots are whole pixels
const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); for (const k of kids) e.append(k); return e; };

// createMap(ctx) -> { map, bigBtn, showMap(big), drawMap(), update(), ui }   ctx: canvas, free() (the furniture's free rect),
// focusOn(x, z), open(ref) (a card on the stack)
export function createMap(ctx) {
  const { canvas, free } = ctx, state = hub.state;
  let named = null, lastN = 1, O = [0, 0];                                         // the names as last asked for, and the land's size; (build 67) the map's corner in tiles: it is a square about the land lived on, which grows
  const N = () => lastN;
  const ui = { big: false };
  const phone = { get matches() { return !document.body.classList.contains('lay-board'); } };
  const map = h('canvas', { className: 'map', width: 176, height: 176, title: 'The whole land. Pick a place to go there, or a name to read about it. Made big, it shows where the stories of a year happened.' });
  const bigBtn = h('button', { type: 'button', textContent: 'Map', title: 'Show the whole land, with a numbered pin where each story of a year happened' }); bigBtn.onclick = () => showMap(!ui.big);
  // (the big map leaves room for the span of years and the pin chosen: beside itself where the window is wide enough for
  // both, else BELOW px under itself, the map then standing at the top of the room rather than in its middle)
  const BELOW = 290, BESIDE = 340;
  function showMap(big) {
    // (on a phone the big map and a card do not share the screen: a pin's story closes the map to open its card, and the
    // map made big puts the cards away, or it would be squeezed into what the sheet leaves, too small to read)
    if (big && !ui.big && phone.matches) ctx.tuck?.();
    ui.big = big; map.classList.toggle('big', big); bigBtn.setAttribute('aria-pressed', String(big));
    const f = free(), room = f.y + f.h - f.under, side = big && f.w - 24 - BESIDE - 12 >= 440, even = (x) => Math.max(120, Math.floor(x / 2) * 2);
    const n = !big ? 176 : side ? even(Math.min(720, f.w - 24 - BESIDE - 12, room - 24)) : even(Math.min(720, f.w - 24, room - 24 - BELOW)); if (map.width !== n) map.width = map.height = n;
    const left = Math.round(f.x + (f.w - n - (side ? BESIDE + 12 : 0)) / 2) - 2, top = Math.round(f.under + (side ? Math.max(8, (room - n) / 2) : 8)) - 2;
    map.style.left = big ? `${left}px` : ''; map.style.top = big ? `${top}px` : ''; if (big) map.style.bottom = 'auto'; else map.style.bottom = '';
    Object.assign(panel.style, side ? { left: `${left + n + 4 + 12}px`, top: `${top}px`, width: `${BESIDE}px`, maxHeight: `${n + 4}px` } : { left: `${left}px`, top: `${top + n + 4 + 6}px`, width: `${n + 4}px`, maxHeight: `${Math.max(120, Math.round(f.under + room - (top + n + 4 + 6) - 6))}px` });
    if (!big) { pin.sel = null; pin.lines = 0; pin.more = false; pin.un = false; pin.open.clear(); }
    drawMap(); paint(true);
  }
  // --- pins: where the stories of a span of years happened (build 31) ----------------------------------------------------
  // pin: the span chosen (a year, or all of them), the pin chosen and what is unfolded in it, the answer and the pins shown
  const PIN_W = 21, PIN_H = 17, REACH = 22;
  // (un: the stories of no one place shown whole; top, show: where what scrolls is to stand after the next painting)
  const pin = { year: null, all: false, sel: null, lines: 0, more: false, un: false, open: new Set(), key: '', ans: null, list: [], years: [], gap: 6, top: false, show: '' };
  const panel = h('div', { className: 'mappins', hidden: true });
  // the pins of the span and the words for the pin chosen, asked again only when the stories or the pin state changed
  let asked = '';
  function ask() {
    pin.gap = Math.max(2, Math.ceil(Math.hypot(PIN_W, PIN_H) / (map.width / N())));          // (a pin's own corner to corner: no two boxes then touch)
    const req = { op: 'pins', all: pin.all, year: pin.year, gap: pin.gap, sel: pin.sel, lines: pin.lines, more: pin.more, un: pin.un, open: [...pin.open] }, k = `${told({ op: 'stamp' })}|${JSON.stringify(req)}`;
    if (k === asked && pin.ans) return; asked = k;
    pin.ans = told(req); pin.year = pin.ans.year; pin.years = pin.ans.years; pin.list = pin.ans.pins.slice(0, pin.ans.shown);
  }
  // the pin chosen: itself, the numbered pin it is or stands behind, and that one's number
  function chosen() {
    const p = pin.sel != null ? pin.ans.pins.find((q) => q.key === pin.sel) : null; if (!p) return null;
    const front = p.near != null ? pin.list.find((q) => q.key === p.near) : p, no = front ? pin.list.indexOf(front) + 1 : 0;
    return no ? { p, front, no } : null;
  }
  // a pin's box on the map: about its place, and whole inside the map where the place is at the land's edge
  const boxAt = (p, k) => [Math.max(1, Math.min(map.width - PIN_W - 1, Math.round((p.x - O[0]) * k) - (PIN_W - 1) / 2)), Math.max(1, Math.min(map.height - PIN_H - 1, Math.round((p.z - O[1]) * k) - (PIN_H - 1) / 2))];
  function drawPins(c, k) {
    const one = (p, no, on) => {
      const [x, y] = boxAt(p, k);
      c.fillStyle = '#17110c'; c.fillRect(x - 1, y - 1, PIN_W + 2, PIN_H + 2); c.fillStyle = on ? '#ffd27a' : '#3a2b1e'; c.fillRect(x, y, PIN_W, PIN_H);
      c.fillStyle = on ? '#17110c' : '#ff9a3c'; c.fillRect(x, y, PIN_W, 1); c.fillRect(x, y + PIN_H - 1, PIN_W, 1); c.fillRect(x, y, 1, PIN_H); c.fillRect(x + PIN_W - 1, y, 1, PIN_H);
      c.fillStyle = on ? '#17110c' : '#ffd27a'; c.fillText(String(no), x + (PIN_W + 1) / 2, y + PIN_H - 4);
    };
    c.font = FONT; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    const sel = chosen();
    for (let i = pin.list.length - 1; i >= 0; i--) if (!sel || pin.list[i] !== sel.front) one(pin.list[i], i + 1, false);
    if (sel) one(sel.front, sel.no, true);
  }
  // a name not yet given by the end of the one year whose pins are shown (a village founded later, a place named later):
  // the map is today's land, so such a name is lettered in grey (the teller says which: tell/map.js pins)
  const late = (which, id) => !!pin.ans && pin.ans.late[which].includes(id);
  // what stands by the map: the span and its two steps; then the pin chosen (its number, its day and village, its sentence,
  // its lines as they were written, what else has its pin at that spot); then how many pins the span has, the way to all
  // the years at once, and the stories of the span that are of no one place, listed without a pin. The pin's own buttons
  // ('Go there', 'Show all N lines') stand in a foot under what scrolls: in view whatever is read, and on no line of it.
  // Unfolding the lines brings the first of them into view.
  function paint(force) {
    if (!ui.big) { if (!panel.hidden) panel.hidden = true; return; }
    const key = [told({ op: 'stamp' }), pin.all ? 'all' : pin.year, pin.gap, pin.sel, pin.lines, pin.more, pin.un, [...pin.open].join(','), map.width].join('|');
    if (!force && key === pin.key && !panel.hidden) return;
    pin.key = key; ask();
    const out = pin.ans.html, foot = pin.ans.foot;
    const was = panel.firstElementChild, at = pin.top || !was ? 0 : was.scrollTop; pin.top = false;
    panel.innerHTML = `<div class="mp-scroll">${out}</div>${foot}`; panel.hidden = false;
    const sc = panel.firstElementChild; sc.scrollTop = at;
    if (pin.show) { const el = sc.querySelector(pin.show); pin.show = ''; if (el) sc.scrollTop += el.getBoundingClientRect().top - sc.getBoundingClientRect().top - 4; }
  }
  panel.addEventListener('click', (e) => {
    const t = e.target.closest('[data-pin],[data-go],[data-why],[data-act],[data-ref]'); if (!t || !panel.contains(t)) return;
    const d = t.dataset, Y = pin.years, i = Y.findIndex((y) => y.year === pin.year), sel = chosen(), n = pin.list.length;
    const pick = (p) => { pin.sel = p ? p.key : null; pin.lines = 0; pin.more = false; pin.open.clear(); pin.top = true; };
    if (d.pin) {
      if (d.pin === 'earlier' && i > 0) { pin.year = Y[i - 1].year; pick(null); }
      else if (d.pin === 'later' && i >= 0 && i < Y.length - 1) { pin.year = Y[i + 1].year; pick(null); }
      else if (d.pin === 'all') { pin.all = !pin.all; pick(null); }
      else if (d.pin === 'next' && n) pick(pin.list[sel ? sel.no % n : 0]);
      else if (d.pin === 'prev' && n) pick(pin.list[sel ? (sel.no - 2 + n) % n : n - 1]);
      else if (d.pin === 'front' && sel) pick(sel.front);
      else if (d.pin === 'lines') { pin.lines = pin.lines ? 0 : LINES; if (pin.lines) pin.show = '.mp-lines'; }
      else if (d.pin === 'more') pin.more = !pin.more;
      else if (d.pin === 'un') pin.un = !pin.un;
      else if (d.pin[0] === 'k') pick(pin.ans.pins[+d.pin.slice(1)]);
      paint(true); drawMap(); return;
    }
    if (d.go) { e.preventDefault(); const [x, z] = d.go.split(',').map(Number); ctx.focusOn(x, z); if (phone.matches) showMap(false); return; }
    if (d.why) { e.preventDefault(); const open = told({ op: 'why', x: d.why, open: [...pin.open] }); if (open) { pin.open = new Set(open); paint(true); } return; }
    if (d.act === 'lines') { pin.lines += LINES; paint(true); return; }
    if (d.ref) { e.preventDefault(); if (phone.matches) showMap(false); ctx.open(d.ref); }
  });
  canvas.parentElement.append(map, panel);
  addEventListener('resize', () => { if (ui.big) showMap(true); });

  // --- map (build 25's, word for word) ---------------------------------------------
  let base = null, baseAt = '';
  function drawMap() {
    const c = map.getContext('2d'), at = told({ op: 'key' });
    named = told({ op: 'names' }); const n = lastN = named.N, k = map.width / n, [ox, oz] = O = named.at || [0, 0];
    if (!base || baseAt !== at) {
      const got = told({ op: 'land' });
      base = base && base.width === n ? base : Object.assign(document.createElement('canvas'), { width: n, height: n }); baseAt = at;
      const img = base.getContext('2d').createImageData(n, n); img.data.set(got.rgba);
      base.getContext('2d').putImageData(img, 0, 0);
    }
    c.imageSmoothingEnabled = false; c.drawImage(base, 0, 0, map.width, map.height);
    const dots = told({ op: 'dots' });
    for (const [x, z] of dots.fires) { c.fillStyle = '#ff7a2a'; c.fillRect((x - ox) * k - 1, (z - oz) * k - 1, 3, 3); }
    for (const [x, z] of dots.wolves) { c.fillStyle = '#e5484d'; c.fillRect((x - ox) * k - 1, (z - oz) * k - 1, 2, 2); }
    for (const [x, z, col, id] of dots.people) { c.fillStyle = id === state.sel ? '#fff' : VCOL[col]; c.fillRect((x - ox) * k - 1, (z - oz) * k - 1, id === state.sel ? 3 : 2, id === state.sel ? 3 : 2); }
    const N = n;
    // what the picture is showing just now: as much of the land as lies in the part of the window the panel leaves free
    const stg = window.saga.stage, f = stg.focus, fr = free(), per = stg.texel * stg.width / (parseFloat(canvas.style.width) || 1), vw = fr.w * per, vd = fr.h * per / stg.back.y;
    const fx = Math.round((hub.sx(f.x) - ox - vw / 2) * k), fz = Math.round((hub.sx(f.z) - oz - vd / 2) * k), fw = Math.max(5, Math.round(vw * k)), fh = Math.max(5, Math.round(vd * k));
    c.fillStyle = '#17110c'; c.fillRect(fx - 1, fz - 1, fw + 2, 3); c.fillRect(fx - 1, fz + fh - 2, fw + 2, 3); c.fillRect(fx - 1, fz - 1, 3, fh + 2); c.fillRect(fx + fw - 2, fz - 1, 3, fh + 2);
    c.fillStyle = '#fff3d6'; c.fillRect(fx, fz, fw, 1); c.fillRect(fx, fz + fh - 1, fw, 1); c.fillRect(fx, fz, 1, fh); c.fillRect(fx + fw - 1, fz, 1, fh);
    // names in the page's own lettering, on whole pixels, with a one-pixel dark edge so they read over any ground; then
    // the pins of the chosen span of years (the big map only): a pin's number is what a thumb looks for, and the names
    // have given way to the pins (lettering)
    c.font = FONT; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    if (ui.big) ask();
    for (const [, x0, y0, , text, color] of lettering()) { c.fillStyle = '#17110c'; for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) c.fillText(text, x0 + dx, y0 + dy); c.fillStyle = color; c.fillText(text, x0, y0); }
    if (ui.big) drawPins(c, k);
  }

  // --- the names on the map, each where it is lettered: [ref, x0, y0 (the baseline), w, text, colour], in the order of
  // drawing (the places', then the villages' over them). On the small map a name stands where build 25 lettered it. On
  // the big map a name gives way to the pins: where it would lie on a pin shown, or on a name placed before it (the
  // villages' first, then the places'), it takes the nearest spot where it lies on neither. With no such spot within
  // reach, a village's name takes the spot where it covers the pins least, and a place's name is left out for that span
  // (a name cut by a pin's box reads as nothing: "Wolf Hollo[7] Rise"). A name not yet given by the end of the year
  // shown is grey (late). The answer is kept while the pins, the size and the names stay as they are. ------------------
  const SHIFTS = []; for (let dy = -64; dy <= 64; dy += 4) for (let dx = -104; dx <= 104; dx += 8) if (dx || dy) SHIFTS.push([dx, dy]);
  const far = ([dx, dy]) => Math.abs(dy) + Math.abs(dx) * 0.5 + (dy > 0 ? 1 : 0);
  SHIFTS.sort((a, b) => far(a) - far(b));
  let lettered = { key: '', list: [] };
  function lettering() {
    const st = named || (named = told({ op: 'names' })), c = map.getContext('2d'), k = map.width / st.N, big = ui.big; O = st.at || [0, 0];
    const key = [big, map.width, st.N, O.join(), pin.all ? 'all' : pin.year, big ? pin.list.map((p) => p.key).join(',') : '', st.villages.map((v) => `${v.id}${v.pop > 0 ? '' : 'x'}:${v.name}`).join(','), st.places.map((pl) => pl.name).join(','), big && pin.ans ? JSON.stringify(pin.ans.late) : ''].join('|');
    if (lettered.key === key) return lettered.list;
    c.font = FONT;
    const boxes = big ? pin.list.map((p) => { const [x, y] = boxAt(p, k); return [x - 2, y - 2, x + PIN_W + 2, y + PIN_H + 2]; }) : [], taken = [];
    const hits = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1], inside = (r) => r[0] >= -1 && r[2] <= map.width + 1 && r[1] >= -4 && r[3] <= map.height + 2;      // (a name may stand as near the edge as build 25 lettered it)
    const clear = (r) => inside(r) && !boxes.some((b) => hits(r, b)) && !taken.some((b) => hits(r, b));
    const over = (r, b) => Math.max(0, Math.min(r[2], b[2]) - Math.max(r[0], b[0])) * Math.max(0, Math.min(r[3], b[3]) - Math.max(r[1], b[1]));
    const one = (ref, text, x, z, color, must) => {
      const m = c.measureText(text), w = Math.round(m.width), up = Math.ceil(m.actualBoundingBoxAscent || 12) + 2, down = Math.ceil(m.actualBoundingBoxDescent || 1) + 2, rect = (X, Y) => [X - 3, Y - up, X + w + 3, Y + down];
      let x0 = Math.max(2, Math.min(map.width - w - 2, Math.round((x - O[0]) * k - w / 2))), y0 = Math.max(12, Math.round((z - O[1]) * k));
      if (big && !clear(rect(x0, y0))) {
        const spots = SHIFTS.map(([dx, dy]) => [x0 + dx, y0 + dy]); let to = spots.find(([X, Y]) => clear(rect(X, Y)));
        if (!to && !must) return null;
        if (!to) { let least = Infinity; for (const s of [[x0, y0], ...spots]) { const r = rect(s[0], s[1]); if (!inside(r)) continue; const a = boxes.reduce((n, b) => n + over(r, b), 0) * 4 + taken.reduce((n, b) => n + over(r, b), 0); if (a < least) { least = a; to = s; } } }
        if (to) [x0, y0] = to;
      }
      if (big) taken.push(rect(x0, y0));
      return [ref, x0, y0, w, text, color];
    };
    const vs = st.villages.filter((v) => v.pop > 0 || big).map((v) => one(`v${v.id}`, v.pop > 0 ? v.name : `${v.name} (abandoned)`, v.x, v.z - 3, big && late('villages', v.id) ? '#9a917f' : v.pop > 0 ? '#ffd27a' : '#a8977c', true));
    const ps = big ? st.places.map((pl) => one(`pl${pl.id}`, pl.name, pl.x, pl.z - 1, late('places', pl.id) ? '#9a917f' : '#d9ccb0', false)).filter(Boolean) : [];
    lettered = { key, list: [...ps, ...vs] };
    return lettered.list;
  }
  // the names drawMap letters, found again by the same measure: [ref, x0, y0 (the baseline), w, text, colour]
  function names() { return lettering().slice(); }                 // (a copy: the click below turns it round)
  map.addEventListener('click', (e) => {
    const r = map.getBoundingClientRect(), mx = (e.clientX - r.left - map.clientLeft) / map.clientWidth * map.width, my = (e.clientY - r.top - map.clientTop) / map.clientHeight * map.height;
    // a pin's own box first (it is drawn over the names); then a name (the village's last: drawn over the places'), with a
    // few pixels' grace about the letters; then the nearest pin within a thumb's reach; then the land
    const k = map.width / N(), pins = ui.big ? pin.list : [], take = (p) => { pin.sel = p.key; pin.lines = 0; pin.more = false; pin.open.clear(); pin.top = true; paint(true); drawMap(); };
    const on = pins.find((p) => { const [x, y] = boxAt(p, k); return mx >= x - 1 && mx <= x + PIN_W && my >= y - 1 && my <= y + PIN_H; }); if (on) return take(on);
    const hit = names().reverse().find(([, x0, y0, w]) => mx >= x0 - 3 && mx <= x0 + w + 3 && my >= y0 - 15 && my <= y0 + 4);
    if (hit) { if (phone.matches && ui.big) showMap(false); ctx.open(hit[0]); return; }
    let best = null, bd = REACH; for (const p of pins) { const dd = Math.hypot((p.x - O[0]) * k - mx, (p.z - O[1]) * k - my); if (dd <= bd) { best = p; bd = dd; } }
    if (best) return take(best);
    const n = N(); ctx.focusOn(mx / map.width * n + O[0], my / map.height * n + O[1]); if (phone.matches) showMap(false);
  });
  // each second (the small map on a wide window; the big one while it shows)
  function update() { if (ui.big || !phone.matches) drawMap(); if (ui.big) paint(); }
  return { map, bigBtn, showMap, drawMap, update, names, ui, pins: pin, panel };
}
