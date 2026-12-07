// Emberwick Saga: build 25's five tabs, hosted by the furniture (furniture.js) until UI-1b turns them into the four books
// and retires this file. What it still makes: the speed of time, letting time pass and your clock (the clock pane), the
// chronicle, the people, the legends, history and the powers (the books pane), the tools over the picture (the rail)
// and the map. The clock, the facts and the cards are the furniture's and the cards' (cards.js). Every write it makes is
// made only when what it shows has changed.
import { DAY, SEASON, YEAR, ADULT, WALKS, SPEEDS, MS } from '../sim.js?b=25';
import { BUILD } from '../build.js?b=25';
import { NAME } from '../town.js?b=25';
import { SEASONS, WATER, SHALLOW, SAND, ROCK, trodden } from '../world.js?b=25';
import { MOTIVE, STAGE } from '../legends.js?b=25';

const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); for (const k of kids) e.append(k); return e; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const VCOL = ['#c9453d', '#4b80c2', '#e2a232', '#4f7d44', '#8b60b2', '#c9762e'];
// How long something takes, said the way a person would say it.
const span = (secs) => (secs < 90 ? `${Math.max(1, Math.round(secs))} s` : secs < 5400 ? `${Math.round(secs / 60)} min` : secs < 129600 ? `${(secs / 3600).toFixed(secs < 36000 ? 1 : 0)} h` : `${(secs / 86400).toFixed(secs < 864000 ? 1 : 0)} days`);
const hhmm = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
const TOOLS = [['rain', 'Rain', 'Breaks a drought, puts out fires, swells the crops.'], ['lightning', 'Lightning', 'Strikes where you point. Trees and roofs burn.'], ['wolves', 'Wolves', 'A hungry pack appears.'], ['stranger', 'Stranger', 'Someone walks out of the wild.'], ['bounty', 'Bounty', 'Rich soil, heavy bushes, tall grain.'], ['star', 'Falling star', 'Sky-iron lands where you point.']];

// Pixel icons, drawn the way the speech bubbles over people's heads are: rows of dots, one colour. Nine by nine.
const ICON = {
  chronicle: ['.#######.', '#.......#', '#.#####.#', '#.......#', '#.###...#', '#.......#', '#.#####.#', '#.......#', '.#######.'],
  people: ['...###...', '...###...', '...###...', '....#....', '.#######.', '.#.###.#.', '...###...', '...#.#...', '..##.##..'],
  legends: ['....#....', '....##...', '...###...', '..####.#.', '..#####..', '.###.###.', '.##...##.', '.###.###.', '..#####..'],
  history: ['#########', '.#.....#.', '.##...##.', '..##.##..', '...###...', '..#.#.#..', '.#..#..#.', '.#.###.#.', '#########'],
  powers: ['.....###.', '....###..', '...###...', '..######.', '....###..', '...###...', '..###....', '..##.....', '.#.......'],
  play: ['.........', '.##......', '.####....', '.######..', '.########', '.######..', '.####....', '.##......', '.........'],
  pause: ['.........', '.###.###.', '.###.###.', '.###.###.', '.###.###.', '.###.###.', '.###.###.', '.###.###.', '.........'],
  plus: ['.........', '...###...', '...###...', '.#######.', '.#######.', '.#######.', '...###...', '...###...', '.........'],
  minus: ['.........', '.........', '.........', '.#######.', '.#######.', '.#######.', '.........', '.........', '.........'],
  full: ['###...###', '#.......#', '#.......#', '.........', '.........', '.........', '#.......#', '#.......#', '###...###'],
  close: ['##.....##', '###...###', '.###.###.', '..#####..', '...###...', '..#####..', '.###.###.', '###...###', '##.....##'],
  back: ['....#....', '...##....', '..###....', '.########', '#########', '.########', '..###....', '...##....', '....#....'],
  star: ['....#....', '....#....', '...###...', '#########', '.#######.', '..#####..', '..#####..', '.###.###.', '.#.....#.'],
};
// One icon as markup: each run of dots in a row becomes one rectangle. `px` is how many page pixels a dot takes.
const icon = (name, px = 2) => { const rows = ICON[name]; let d = ''; rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] === '#') { let w = 1; while (row[x + w] === '#') w++; d += `M${x} ${y}h${w}v1h-${w}z`; x += w - 1; } }); return `<svg class="ico" viewBox="0 0 9 9" width="${9 * px}" height="${9 * px}" aria-hidden="true" focusable="false" shape-rendering="crispEdges"><path fill="currentColor" d="${d}"/></svg>`; };
const ico = (name, px) => { const t = document.createElement('template'); t.innerHTML = icon(name, px); return t.content.firstChild; };
const TABS = [['chronicle', 'Chronicle'], ['people', 'People'], ['legends', 'Legends'], ['history', 'History'], ['powers', 'Powers']];
const FONT = '18.6667px "Jersey 10", ui-monospace, Menlo, Consolas, monospace';            // the size at which its dots are whole pixels

export function createPanel(ctx) {
  const { state, focusOn, setTool, canvas } = ctx;
  const S = () => ctx.sim.S, sim = () => ctx.sim;
  const ui = { tab: 'chronicle', sheet: 1, fresh: false, open: 0, tale: 0, jump: false, major: false, key: '', html: '', held: false, village: 0, vision: null, lastVision: null, big: false, note: '' };
  const when = (t) => sim().calendar(t).label, vOf = (id) => S().villages.find((v) => v.id === id);
  const pLink = (id, text) => { const p = sim().person(id); return p ? `<button class="link${p.dead ? ' dead' : ''}" data-p="${id}">${esc(text ?? p.name)}</button>` : esc(text ?? '?'); };
  const set = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  const attr = (e, k, v) => { const val = v == null || v === false ? null : String(v); if (e.getAttribute(k) !== val) { if (val === null) e.removeAttribute(k); else e.setAttribute(k, val); } };
  const linkNames = (e) => { let t = esc(e.text); for (const id of e.who) { const p = sim().person(id); if (p && t.includes(p.name)) t = t.replace(p.name, `<button class="link${p.dead ? ' dead' : ''}" data-p="${id}">${esc(p.name)}</button>`); } return t; };

  // --- what the furniture hosts ------------------------------------------------------------------------------------
  // The furniture (furniture.js) lays these out: the title page's capital in the strip, the speeds, the skips and your
  // clock in the clock pane, a skip's progress in the strip, the five tabs and their page in the board, the tools on the
  // rail and the map over the picture. ctx.free() is the furniture's free rect; ctx.visible() says whether the tabs' page
  // is showing (it is drawn only then); ctx.showTab(tab) brings the board up on a tab.
  const phone = { get matches() { return !document.body.classList.contains('lay-board'); } }, root = document.documentElement;   // (the furniture's layout)
  // The title page. On a phone it is a card over the middle of the picture when the page opens, and folds away behind
  // the illuminated capital at the first touch of anything else: the land, a tab, a tool, or its own Begin.
  const sigil = h('button', { type: 'button', className: 'sigil', textContent: 'E', title: 'About Emberwick Saga, and the other pages' });
  const about = (show) => { document.body.classList.toggle('mast-off', !show); sigil.setAttribute('aria-expanded', String(show)); };
  sigil.onclick = () => about(document.body.classList.contains('mast-off')); about(true);
  // Folds the card away if it is showing, and says whether it was: a touch that only put the title away should do nothing else.
  const fold = () => { const was = phone.matches && !document.body.classList.contains('mast-off'); about(false); return was; };
  document.querySelector('.mast .begin')?.addEventListener('click', fold);
  // The speed of time: a slider with a stop for each speed, and the speeds named under it.
  const slider = h('input', { type: 'range', id: 'saga-speed', min: 0, max: SPEEDS.length - 1, step: 1, ariaLabel: 'Speed of time' }); slider.setAttribute('list', 'saga-speeds');
  slider.oninput = () => ctx.setRate(SPEEDS[+slider.value]);
  const stops = h('datalist', { id: 'saga-speeds' }, ...SPEEDS.map((_, i) => h('option', { value: i })));
  const ticks = h('div', { className: 'ticks', ariaHidden: 'true' }, ...SPEEDS.map((r) => { const b = h('button', { type: 'button', textContent: r, tabIndex: -1 }); b.onclick = () => ctx.setRate(r); return b; }));
  const rateText = h('output', { className: 'rate' });
  const speeds = h('div', { className: 'speed' }, h('div', { className: 'slide' }, slider, stops, ticks), rateText);
  // Letting time pass: an hour, to dawn, a day, a week, a season, a year. While it runs, how far it has got, and Stop.
  const skipBtn = (label, hours, title) => { const b = h('button', { type: 'button', textContent: label, title }); b.onclick = () => ctx.pass(typeof hours === 'function' ? hours() : hours); return b; };
  const toDawn = () => { const c = sim().sun(); return ((c.up - c.h + 24) % 24) || 24; };
  const skipStop = h('button', { type: 'button', textContent: 'Stop' }); skipStop.onclick = () => ctx.pass(0);
  const skipBar = h('b', {}), skipText = h('span', {});
  const skipping = h('div', { className: 'skipping', hidden: true }, skipText, h('div', { className: 'meter' }, skipBar), skipStop);
  const skips = h('div', { className: 'skip' }, h('span', { textContent: 'Let time pass' }), skipBtn('1 h', 1, 'One hour'), skipBtn('To dawn', toDawn, 'Until the sun next comes up'), skipBtn('1 day', 24, 'A day and a night'), skipBtn('1 week', 168, 'Seven days'), skipBtn('Season', 24 * 365 / 4, 'A quarter of a year'), skipBtn('Year', 24 * 365, 'A whole year. This takes a while.'));
  // Your clock: let time pass until the valley's clock reads what yours does, then keep in step with it.
  const syncBtn = (label, date, title) => { const b = h('button', { type: 'button', textContent: label, title }); b.onclick = () => ctx.syncClock(date); return b; };
  const syncTime = syncBtn('Time', false, 'Let time pass until the valley\'s clock reads what yours does (less than a day), then run in real time'), syncDate = syncBtn('Time + date', true, 'Let time pass until the valley\'s clock and its day of the year are yours (up to a year: the 20th of March is the first day of spring), then run in real time');
  const syncNote = h('span', { className: 'note' }), syncs = h('div', { className: 'skip sync' }, h('span', { textContent: 'Your clock' }), syncTime, syncDate, syncNote);
  const time = h('div', { className: 'time' }, speeds, skips, syncs);

  const tabs = h('div', { className: 'tabs', role: 'tablist' }, ...TABS.map(([k, label]) => { const b = h('button', { type: 'button', role: 'tab' }, ico(k), h('span', { textContent: label })); b.dataset.tab = k; b.onclick = () => show(k); return b; }));
  const body = h('div', { className: 'body', role: 'tabpanel' });
  const free = () => ctx.free();

  // map and tools sit over the picture
  const map = h('canvas', { className: 'map', width: 176, height: 176, title: 'The whole land. Pick a place to go there.' });
  const tool = (name, label, fn) => { const b = h('button', { type: 'button', title: label }, ICON[name] ? ico(name) : name); b.setAttribute('aria-label', label); b.onclick = fn; return b; };
  const full = tool('full', 'Fullscreen', () => { (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen())?.catch?.(() => ctx.say('Fullscreen is not allowed here.')); });
  document.addEventListener('fullscreenchange', () => { const on = !!document.fullscreenElement; full.title = on ? 'Leave fullscreen' : 'Fullscreen'; full.setAttribute('aria-label', full.title); full.setAttribute('aria-pressed', String(on)); });
  const bigBtn = h('button', { type: 'button', textContent: 'Map', title: 'Show the whole land' }); bigBtn.onclick = () => showMap(!ui.big);
  // A power has been picked and waits for a place: this takes it back. (On a keyboard, Esc does too.)
  const cancel = h('button', { type: 'button', className: 'cancel', hidden: true }); cancel.onclick = () => setTool(null);
  function showMap(big) {
    ui.big = big; map.classList.toggle('big', big); bigBtn.setAttribute('aria-pressed', String(big));
    const f = free(), room = f.y + f.h - f.under, n = big ? Math.max(120, Math.floor(Math.min(720, f.w - 24, room - 24) / 2) * 2) : 176; if (map.width !== n) map.width = map.height = n;
    map.style.left = big ? `${Math.round(f.x + (f.w - n) / 2) - 2}px` : ''; map.style.top = big ? `${Math.round(f.under + (room - n) / 2) - 2}px` : ''; if (big) map.style.bottom = 'auto'; else map.style.bottom = '';
    drawMap();
  }
  canvas.parentElement.append(map); ctx.rail.append(cancel, tool('plus', 'Zoom in', () => ctx.zoomBy(1)), tool('minus', 'Zoom out', () => ctx.zoomBy(-1)), bigBtn, ...(document.fullscreenEnabled ? [full] : []));
  map.addEventListener('click', (e) => { const r = map.getBoundingClientRect(), N = S().N; focusOn((e.clientX - r.left - map.clientLeft) / map.clientWidth * N, (e.clientY - r.top - map.clientTop) / map.clientHeight * N); if (phone.matches) showMap(false); });
  addEventListener('resize', () => { if (ui.big) showMap(true); });

  // --- map --------------------------------------------------------------------------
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

  // --- tabs -----------------------------------------------------------------------
  function eventLi(e, depth = 0, cls = '') { const v = vOf(e.v); return `<li class="ev w${Math.min(5, e.w)} ${cls}" data-e="${e.id}" style="--d:${depth}"><time>${when(e.t)}</time>${v ? `<i style="background:${VCOL[v.color]}"></i>` : ''}<span>${linkNames(e)}</span>${e.because.length && !depth ? '<b class="why">why?</b>' : ''}</li>`; }
  function chronicle() {
    const st = S(), min = ui.major ? 3 : 2, list = []; for (let i = st.events.length - 1; i >= 0 && list.length < 70; i--) if (st.events[i].w >= min) list.push(st.events[i]);
    let out = `<div class="row"><label class="check"><input type="checkbox" data-act="major" ${ui.major ? 'checked' : ''}>Only the great events</label><span class="hint">Pick an event to see why it happened.</span></div><ol class="chron">`;
    for (const e of list) out += eventLi(e);
    return out + '</ol>';
  }
  const cap = (t) => t[0].toUpperCase() + t.slice(1);
  function people() {
    const st = S();
    let out = '';
    for (const v of st.villages) {
      if (!v.pop) continue; const folk = st.people.filter((p) => p.village === v.id), fams = {}; for (const p of folk) (fams[p.family] || (fams[p.family] = [])).push(p);
      out += `<h3><i class="dot" style="background:${VCOL[v.color]}"></i><button class="link" data-v="${v.id}">${esc(v.name)}</button> · ${v.pop}</h3>`;
      for (const f of Object.keys(fams).sort((a, b) => fams[b].length - fams[a].length || (a < b ? -1 : 1))) out += `<div class="fam-row"><span>${esc(f)}</span>${fams[f].sort((a, b) => b.age - a.age).map((p) => `<button data-p="${p.id}" class="${p.age < ADULT ? 'kid' : ''}${p.asleep ? ' asleep' : ''}">${esc(p.name)}${p.epithet ? ` ${icon('star', 1)}` : ''}</button>`).join('')}</div>`;
    }
    const dead = Object.values(st.dead).sort((a, b) => b.died - a.died).slice(0, 24);
    if (dead.length) out += `<h3>The dead and gone · ${Object.keys(st.dead).length}</h3><div class="fam-row">${dead.map((p) => `<button data-p="${p.id}" class="dead">${esc(p.name)}</button>`).join('')}</div>`;
    return out;
  }
  // --- legends: the tales people carry, how each village tells them, and how they changed in the telling ---
  const tLink = (t, text) => `<button class="link" data-tale="${t.id}">${esc(text ?? sim().title(t))}</button>`;
  const quote = (text) => `“${esc(text)}”`, many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;
  // What is being told at a village's fire this minute, or what was told there last: who, which tale, why, and what they changed.
  function fireside(v) {
    const st = S(), lt = v.lastTold, live = v.telling && v.telling.until > st.t ? v.telling : null, cur = live || lt, by = cur && sim().person(cur.by), tale = cur && st.tales.find((t) => t.id === cur.tale);
    let out = `<div class="fire${live ? ' live' : ''}"><span><i class="dot" style="background:${VCOL[v.color]}"></i><button class="link" data-v="${v.id}">${esc(v.name)}</button>${live ? ' · a tale is being told now' : lt ? ` · last told ${when(lt.t)}` : ''}</span>`;
    if (!by || !tale) return out + '<p class="hint">No tale has been told at this fire yet.</p></div>';
    out += `<p>${pLink(by.id)} ${live ? 'is telling' : 'told'} ${tLink(tale)}${live ? '' : ` to ${many(cur.sat ?? cur.n, 'listener')}${cur.n > (cur.sat ?? cur.n) ? ` (${cur.n} heard it in all)` : ''}`}. <small>${quote(cap(cur.why) + '.')}</small></p>`;
    if (live) out += `<blockquote>${esc(sim().taleText(tale, cur.ver))}</blockquote>`;
    if (cur.note) out += `<p class="drift">${esc(by.name)} ${esc(cur.note)} <small>· ${esc(MOTIVE[cur.how] || cur.how)}</small></p>`;
    if (!live && cur.obj) out += `<p class="warn">${pLink(cur.obj)} would not let that pass, and said so.</p>`;
    return out + '</div>';
  }
  function taleCard(t, carr, open) {
    const st = S(), who = carr.get(t.id) || [], ways = new Map(); for (const p of who) { const ver = p.lore[t.id][0]; ways.set(ver, (ways.get(ver) || 0) + 1); }
    const sub = t.lost ? `lost ${when(t.lost)}` : `${t.far ? 'older than anyone living' : when(t.t)} · ${who.length ? `${many(who.length, 'person carries', 'people carry')} it` : 'nobody carries it'}${ways.size > 1 ? `, ${ways.size} ways` : ''}`;
    let out = `<article class="tale${open ? ' open' : ''}"><button class="head" data-tale="${t.id}" aria-expanded="${open}"><strong>${esc(sim().title(t))}</strong><span class="chip st-${t.stage}">${STAGE[t.stage] || t.stage}</span><small>${sub}</small></button>`;
    if (!open) return out + '</article>';
    const truth = sim().taleText(t, 0, true), last = t.last ? sim().person(t.last) : null;
    out += t.far ? `<h4>The oldest way of it</h4><p class="truth">${esc(truth)}</p><p class="hint">It came over the hills already old. Nobody can say what really happened.</p>`
      : `<h4>What happened</h4><p class="truth">${esc(truth)}</p>${t.lost ? `<p class="hint">Nobody alive knows this any more.${last ? ` ${esc(last.name)} was the last who did.` : ''}</p>` : ''}`;
    let told = '';
    for (const v of st.villages) {
      const hd = sim().held(t, v); if (hd.ver == null) continue;
      // every way it is told there, the commonest first; what is cut in the stone comes before any of them
      const plain = t.far ? 'the oldest way' : 'as it happened', way = (ver) => (ver ? quote(sim().taleText(t, ver)) : plain);
      told += `<div class="ver"><span><i class="dot" style="background:${VCOL[v.color]}"></i>${esc(v.name)} · ${hd.n} of ${hd.of} know it · told ${t.told[v.id] || 0}× by the fire</span>`
        + (hd.stone != null ? `<p class="${hd.stone ? 'drift' : ''}"><b>Cut in stone:</b> ${way(hd.stone)}</p>` : '')
        + hd.ways.slice(0, 4).map(([ver, c], i) => `<${i || hd.stone != null ? 'small' : `p class="${ver ? 'drift' : ''}"`}>${hd.ways.length > 1 || hd.stone != null ? `${c} ${c === 1 ? 'tells' : 'tell'} it ${ver ? '' : plain}${ver ? way(ver) : ''}` : way(ver)}</${i || hd.stone != null ? 'small' : 'p'}>`).join('')
        + (hd.ways.length > 4 ? `<small>and ${many(hd.ways.length - 4, 'more way')}</small>` : '') + '</div>';
    }
    if (told) out += `<h4>As it is told</h4>${told}`;
    if (t.vers.length > 1) {
      const depth = (i) => { let d = 0; while (i > 0 && d < 5) { i = t.vers[i].from; d++; } return d; };
      out += '<h4>How it changed in the telling</h4><ol class="line">' + t.vers.slice(1).map((ver) => {
        const by = ver.by ? sim().person(ver.by) : null, c = ways.get(ver.i) || 0, no = ver.no ? sim().person(ver.no[1]) : null, why = MOTIVE[ver.why] ?? ver.why;
        const text = by ? `${pLink(by.id)} ${esc(ver.note)}` : esc(ver.note.startsWith('had it') ? `Some ${ver.note}` : cap(ver.note));
        return `<li style="--d:${depth(ver.i) - 1}" class="${c ? '' : 'dropped'}"><time>${ver.why === 'old' ? 'before anyone can remember' : when(ver.t)}</time><span>${text}${why ? ` <small>· ${esc(why)}</small>` : ''}</span><small>${no ? `${pLink(no.id)} said in front of everyone that it was not so · ` : ''}${c ? `${many(c, 'person tells', 'people tell')} it so now` : 'nobody tells it so now'}</small></li>`;
      }).join('') + '</ol>';
    }
    if (!t.far) {
      const alive = t.seen.filter((id) => { const q = sim().person(id); return q && !q.dead; }), gone = t.seen.length - alive.length;
      out += `<h4>Who saw it</h4><p class="fam">${alive.length ? `${alive.slice(0, 10).map((id) => pLink(id)).join(', ')}${alive.length > 10 ? ` and ${alive.length - 10} more` : ''}.${gone ? ` ${many(gone, 'other')} who saw it ${gone === 1 ? 'is' : 'are'} dead or gone.` : ''} While they live, a teller can be set right.` : t.seen.length ? 'Nobody is left alive who saw it. Nobody can set a teller right now.' : 'Nobody saw it happen. All that is told of it is hearsay.'}</p>`;
    }
    const after = st.events.filter((e) => e.d && e.d.tale === t.id), named = st.people.filter((p) => p.named === t.id);
    const came = Object.keys(t.stone).map((vid) => { const v = vOf(+vid); return v ? `<p class="fam">Cut into the standing stone at ${esc(v.name)}: ${quote(sim().taleText(t, t.stone[vid], true))} There it can no longer change.</p>` : ''; }).join('') + (named.length ? `<p class="fam">Named after it: ${named.map((p) => pLink(p.id)).join(', ')}.</p>` : '');
    if (after.length || came) out += `<h4>What came of it</h4>${came}${after.length ? `<ol class="chron">${after.slice(-8).map((e) => eventLi(e)).join('')}</ol>` : ''}`;
    if (t.ev && st.events.some((e) => e.id === t.ev)) out += `<p class="fam"><button class="link" data-e="${t.ev}">Why it happened</button></p>`;
    return out + '</article>';
  }
  function legends() {
    const st = S(), carr = new Map(); for (const p of st.people) if (!p.gone) for (const k in p.lore) { const c = carr.get(+k); if (c) c.push(p); else carr.set(+k, [p]); }
    const live = st.tales.filter((t) => !t.lost).sort((a, b) => b.t - a.t || b.id - a.id), lost = st.tales.filter((t) => t.lost).sort((a, b) => b.lost - a.lost), count = {}; for (const t of st.tales) count[t.stage] = (count[t.stage] || 0) + 1;
    let out = '<p class="hint">A tale lives in the heads of those who carry it. Every telling is one person choosing what to tell, to whom and why, and it can change in the telling. While somebody lives who saw it happen, a teller can be set right. After that, nobody can.</p>';
    out += '<h3>By the fire</h3>'; for (const v of st.villages) if (v.pop) out += fireside(v);
    out += `<h3>The tales</h3><p class="stages">${Object.keys(STAGE).filter((k) => count[k]).map((k) => `<span class="chip st-${k}">${count[k]} ${STAGE[k]}</span>`).join('') || '<span class="hint">Nothing has happened yet that anyone would tell.</span>'}</p>`;
    out += live.map((t) => taleCard(t, carr, ui.tale === t.id)).join('');
    if (lost.length) out += `<h3>Lost · ${lost.length}</h3><p class="hint">Nobody alive can tell these. Only this page remembers them.</p>${lost.map((t) => taleCard(t, carr, ui.tale === t.id)).join('')}`;
    const sagas = st.villages.filter((v) => v.pop).map((v) => [v, sim().saga(v)]).filter((x) => x[1] && x[1].parts.length);
    if (sagas.length) out += '<h3>The sagas</h3><p class="hint">Everything a village remembers, in order, in the words of whoever there carries the most of it.</p>' + sagas.map(([v, sg]) => `<details class="sagatext"><summary>The saga of ${esc(v.name)}, as ${esc(sg.teller.name)} tells it · ${many(sg.parts.length, 'tale')}</summary>${sg.parts.map((x) => `<p>${esc(x.text)}</p>`).join('')}</details>`).join('');
    out += '<h3>Customs, sayings and beliefs</h3>'; let any = false;
    for (const v of st.villages) if (v.pop && v.customs.length) { any = true; out += `<div class="ver"><span><i class="dot" style="background:${VCOL[v.color]}"></i>${esc(v.name)}</span>${v.customs.map((c) => { const t = c.tale ? st.tales.find((x) => x.id === c.tale) : null; return `<p>${esc(c.text)}${t ? ` <small class="from">from ${tLink(t)}</small>` : ''}</p>`; }).join('')}</div>`; }
    if (!any) out += '<p class="hint">None yet. They grow out of the tales that are told most.</p>';
    const rum = st.rumours.slice(-6).reverse(); if (rum.length) out += '<h3>Rumours</h3>' + rum.map((r) => `<p class="${r.about === r.truth ? '' : 'warn'}">${esc(vOf(r.v)?.name)} ${r.open ? 'believes' : 'believed'} ${pLink(r.about)} a thief. ${r.about === r.truth ? 'True.' : `False: it was ${pLink(r.truth)}.${r.open ? '' : ' The truth came out.'}`}</p>`).join('');
    if (st.places.length) out += '<h3>Named places</h3><div class="fam-row">' + st.places.map((p) => `<button data-go="${p.x},${p.z}">${esc(p.name)}</button>`).join('') + '</div>';
    return out;
  }
  function history() {
    const st = S(), byYear = {}; for (const e of st.events) if (e.w >= 4) (byYear[sim().calendar(e.t).year] || (byYear[sim().calendar(e.t).year] = [])).push(e);
    let out = `<canvas class="graph" width="170" height="45"></canvas><p class="hint">People alive, by village. The pale line is everyone.</p>`;
    for (const v of st.villages) { const head = sim().person(v.head); out += `<div class="ver"><span><i class="dot" style="background:${VCOL[v.color]}"></i><button class="link" data-v="${v.id}">${esc(v.name)}</button> · ${v.pop ? v.pop + ' souls' : 'abandoned'} · founded ${when(v.founded)}</span><p>${v.pop && head ? `Looks to ${pLink(head.id)}. ` : ''}${v.pop ? `Food for ${sim().foodDays(v).toFixed(0)} days. ${Object.entries(v.has).filter((x) => x[1] > 0 && x[0] !== 'hearth').map(([k, n]) => (n > 1 ? `${n} ${k}s` : k)).join(', ').replace(/^(?=.)/, 'Built: ').replace(/.$/, '$&.')}` : ''}</p>${v.pop ? `<p class="stock">${Object.entries(v.stock).filter((x) => x[1] >= 1).map(([k, n]) => `${k} ${Math.floor(n)}`).join(' · ')}</p><details><summary>Why everything stands where it does</summary>${st.buildings.filter((b) => b.v === v.id && b.owner).map((b) => { const o = sim().person(b.owner), n = BUILD[b.kind].steps.length; return `<p><button class="link" data-go="${b.x + b.w / 2},${b.z + b.d / 2}">${esc(cap(NAME[b.kind] || b.kind))}</button>${b.prog < 1 ? ` (step ${b.step + 1} of ${n})` : ''}: ${o ? pLink(o.id) : 'someone'} chose the spot${b.why ? `, ${esc(b.why)}` : ''}.</p>`; }).join('')}</details>` : ''}${st.villages.filter((u) => u.id !== v.id && u.pop && v.pop).map((u) => { const r = v.rel[u.id] ?? 0; return `<small>${esc(u.name)}: ${r > 0.4 ? 'close friends' : r > 0.1 ? 'on good terms' : r > -0.2 ? 'wary' : r > -0.5 ? 'bitter' : 'feuding'}</small>`; }).join('')}</div>`; }
    out += '<h3>The years</h3>'; for (const y of Object.keys(byYear).sort((a, b) => b - a)) out += `<h4>Year ${y}</h4><ol class="chron">${byYear[y].map((e) => eventLi(e)).join('')}</ol>`;
    return out;
  }
  function drawGraph() {
    const g = body.querySelector('.graph'); if (!g) return; const W = Math.max(60, Math.floor(g.clientWidth / 2)), H = 45; if (g.width !== W || g.height !== H) { g.width = W; g.height = H; }
    const c = g.getContext('2d'), vs = S().villages, hist = S().hist.length ? S().hist : [[0, S().people.length, ...vs.map((v) => v.pop)]], n = hist.length; c.clearRect(0, 0, W, H);
    const max = Math.max(10, ...hist.map((r) => r[1])), yOf = (v) => H - 2 - Math.round((v || 0) / max * (H - 5));
    // a line as a run of dots: one column at a time, filling the step between one reading and the next
    const line = (get, color) => { c.fillStyle = color; let was = null; for (let x = 0; x < W; x++) { const y = yOf(get(hist[Math.round(x / (W - 1) * (n - 1))])); if (was == null) was = y; c.fillRect(x, Math.min(y, was), 1, Math.abs(y - was) + 1); was = y; } };
    vs.forEach((v, i) => line((r) => r[2 + i], VCOL[v.color])); line((r) => r[1], '#efe3c8');
  }
  function powers() {
    const st = S(), v = ui.vision; let out = '<p class="hint">You are not their ruler. You are weather. Pick a power, then a place on the land. Watch what they decide it meant.</p><div class="tools-grid">';
    for (const [k, label, tip] of TOOLS) out += `<button data-tool="${k}" aria-pressed="${state.tool === k}" title="${tip}">${label}</button>`;
    out += `</div>${ui.note ? `<p class="note">${esc(ui.note)}</p>` : ''}<h3>The loom</h3><p class="hint">Run a copy of the world ahead in secret. Nothing here is chance: unless you interfere, this is exactly what will happen.</p><div class="row">${v?.running ? `<button disabled>Weaving… ${Math.round(v.progress * 100)}%</button>` : [['day', 'A day'], ['week', 'A week'], ['season', 'A season'], ['year', 'A year']].map(([k, label]) => `<button data-act="foresee" data-span="${k}">${label} ahead</button>`).join('')}</div>`;
    if (v && !v.running) {
      out += `<div class="vision"><p>From ${when(v.from)}: <b>${v.pop0}</b> people become <b>${v.pop1}</b>. ${v.births} born, ${v.deaths} dead.</p><ol class="chron">${v.events.map((e) => `<li class="ev w${e.w} ${v.changed?.fresh.has(e.text) ? 'fresh' : ''}"><time>${when(e.t)}</time><span>${esc(e.text)}</span></li>`).join('') || `<li class="ev"><span>A quiet ${v.word}.</span></li>`}</ol>`;
      if (v.changed) out += `<p class="note">Since your last vision you changed the future: ${v.changed.fresh.size} new thing${v.changed.fresh.size === 1 ? '' : 's'} will happen (marked), and ${v.changed.gone.length} will no longer happen.</p>${v.changed.gone.length ? `<ol class="chron">${v.changed.gone.map((t) => `<li class="ev gone"><span>${esc(t)}</span></li>`).join('')}</ol>` : ''}`;
      out += '</div>';
    }
    out += `<h3>Turn back time</h3><p class="hint">Return to an earlier moment and let it run again. It will go the same way unless you act. A marker is kept from when you arrived, before each thing you do, and at each midnight and new year.</p><div class="fam-row">${state.snaps.map((s, i) => `<button data-snap="${i}">${esc(s.label)} · ${s.pop}</button>`).join('') || '<span class="hint">No markers yet.</span>'}</div>`;
    out += `<h3>Worlds</h3><div class="row"><button data-act="save">Save</button><button data-act="load">Load</button><button data-act="export">Download</button></div><div class="row"><label>Seed <input type="number" class="seed" value="${st.seed}" min="1" max="99999"></label><button data-act="new">New world</button></div><p class="hint">World ${st.seed} · ${st.events.length} events remembered · ${st.gods} acts of god.</p>`;
    const keeps = ctx.keeps !== 'none';
    out += `<div class="row"><label class="check"><input type="checkbox" data-act="away" ${state.away ? 'checked' : ''}${keeps ? '' : ' disabled'}>Time passes while you are away</label></div><p class="hint">${!keeps ? 'This browser will not let the page keep anything, so this world lasts only as long as the page stays open.' : state.away ? 'The world keeps itself in this browser: nobody has to save it. Hide the page or close it and the valley goes on at the speed you left it, for up to a year of its own time. Leave it paused and it waits for you.' : 'The world keeps itself in this browser: nobody has to save it. While you are away it waits for you.'}</p>`;
    return out;
  }
  const RENDER = { chronicle, people, legends, history, powers };

  // --- the loom: run a copy of the world ahead ------------------------------------------
  const SPANS = { day: [DAY, 2, 'day'], week: [7 * DAY, 2, 'week'], season: [SEASON, 3, 'season'], year: [YEAR, 3, 'year'] };
  function foresee(which = 'year') {
    const [hours, weight, word] = SPANS[which] || SPANS.year, f = sim().fork(), from = f.S.t, until = f.S.ms + Math.round(hours * MS), lastId = f.S.next, pop0 = f.S.people.length, dead0 = Object.keys(f.S.dead).length, v = ui.vision = { running: true, progress: 0, from, word, hours };
    const slice = () => {
      if (ui.vision !== v) return;                                            // another world was loaded meanwhile
      const t0 = performance.now(); while (f.S.ms < until && performance.now() - t0 < 12) f.stepMs(Math.min(until - f.S.ms, 600000));
      v.progress = 1 - (until - f.S.ms) / (hours * MS);
      if (f.S.ms < until) { update(true); return requestAnimationFrame(slice); }
      const evs = f.S.events.filter((e) => e.id >= lastId && e.w >= weight).map((e) => ({ t: e.t, text: e.text, w: e.w }));
      Object.assign(v, { running: false, events: evs, pop0, pop1: f.S.people.length, births: f.S.events.filter((e) => e.id >= lastId && e.type === 'birth').length, deaths: Object.keys(f.S.dead).length - dead0 });
      const prev = ui.lastVision; if (prev && prev.acted && from < prev.from + prev.hours) { const upTo = Math.min(prev.from + prev.hours, from + hours), mine = new Set(evs.filter((e) => e.t < upTo).map((e) => e.text)), theirs = new Set(prev.events.filter((e) => e.t >= from && e.t < upTo).map((e) => e.text)); v.changed = { fresh: new Set([...mine].filter((t) => !theirs.has(t))), gone: [...theirs].filter((t) => !mine.has(t)) }; }
      ui.lastVision = v; update(true);
    };
    slice();
  }

  // --- wiring -----------------------------------------------------------------------
  function show(tab) { if (tab !== ui.tab) ui.fresh = true; ui.tab = tab; ctx.showTab(tab); update(true); }
  function update(force = false) {
    const st = S();
    const rate = state.rate, shown = rate || state.was || 1, at = SPEEDS.indexOf(shown);
    if (document.activeElement !== slider && slider.value !== String(at < 0 ? 0 : at)) slider.value = String(at < 0 ? 0 : at);
    [...ticks.children].forEach((b, i) => b.classList.toggle('on', i === at));
    set(rateText, !rate ? `Paused (was ${shown}×)` : rate === 1 ? '1× · real time: a day takes a day' : `${rate}× · a day takes ${span(86400 / rate)}, a year ${span(86400 * 365 / rate)}`);
    const k = state.skip; attr(skipping, 'hidden', !k); attr(skips, 'hidden', !!k); attr(syncs, 'hidden', !!k);
    if (k) { const f = Math.max(0, Math.min(1, (st.ms - k.from) / (k.until - k.from))), w = `${(f * 100).toFixed(1)}%`; if (skipBar.style.width !== w) skipBar.style.width = w; set(skipText, `${k.away ? 'While you were away: ' : 'Letting '}${span((k.until - k.from) / 1000)}${k.away ? '' : k.sync ? ` pass, to your ${k.sync === 'date' ? 'time and date' : 'time'}` : ' pass'}… ${Math.round(f * 100)}%`); }
    else {
      const w = ctx.stepWith(), y = ctx.yours(), se = Math.min(3, Math.floor(y.doy / (365 / 4)));
      syncTime.classList.toggle('on', !!w); syncDate.classList.toggle('on', w === 'date');
      set(syncNote, w === 'date' ? 'in step with your time and date' : w === 'time' ? 'in step with your time' : `yours: ${hhmm(y.ms / 3600000)}, ${SEASONS[se]} ${y.doy - Math.floor(se * 365 / 4) + 1}`);
    }
    const open = ctx.visible();
    for (const b of tabs.children) attr(b, 'aria-selected', String(b.dataset.tab === ui.tab && open));
    attr(cancel, 'hidden', !state.tool); if (state.tool) set(cancel, `Cancel ${(TOOLS.find((t) => t[0] === state.tool) || [0, 'power'])[1].toLowerCase()}`);
    const key = [ui.tab, st.events.length, st.loreRev, ui.tale, ui.major, state.tool, ui.vision?.running ? ui.vision.progress : ui.vision?.from, state.snaps.length, ui.note, ui.tab === 'people' ? Math.floor(performance.now() / 3000) : ui.tab === 'history' ? Math.floor(st.t / 6) : 0, state.away, ctx.keeps].join('|');
    // Redraw only when what would be shown has changed, and never under a finger that is half way through a tap.
    if (open && (force || key !== ui.key) && !ui.held) { ui.key = key; const html = RENDER[ui.tab](); if (html !== ui.html) { ui.html = html; const scrolled = body.scrollTop, opened = [...body.querySelectorAll('details')].map((d) => d.open); body.innerHTML = html; body.querySelectorAll('details').forEach((d, i) => { d.open = !!opened[i]; }); if (ui.tab === 'history') drawGraph(); body.scrollTop = ui.fresh ? 0 : scrolled; ui.fresh = false; if (ui.jump) body.querySelector('.tale.open')?.scrollIntoView({ block: 'nearest' }); } ui.jump = false; }
    if (!open) ui.key = '';
    if (ui.big || !phone.matches) drawMap();
  }
  body.addEventListener('pointerdown', () => { ui.held = true; }); addEventListener('pointerup', () => { ui.held = false; }); addEventListener('pointercancel', () => { ui.held = false; });
  body.addEventListener('click', (e) => {
    const t = e.target.closest('[data-p],[data-e],[data-v],[data-go],[data-act],[data-tool],[data-snap],[data-tale]'); if (!t) return; const d = t.dataset;
    if (d.p) return ctx.openRef(`p${d.p}`);
    if (d.tale) { const there = ui.tab === 'legends'; ui.tale = there && ui.tale === +d.tale ? 0 : +d.tale; ui.tab = 'legends'; ui.jump = !there; return update(true); }
    if (d.v) return ctx.openRef(`v${d.v}`);
    if (d.go) { const [x, z] = d.go.split(',').map(Number); return focusOn(x, z); }
    if (d.tool) { const on = state.tool === d.tool ? null : d.tool; if (on && phone.matches) ctx.closeAll(); return setTool(on); }
    if (d.snap) { const s = state.snaps[+d.snap]; state.snaps.length = +d.snap + 1; ctx.bind(ctx.createSim({ state: s.data }), s.snowLay); ui.vision = ui.lastVision = null; ui.note = `Returned to ${s.label}.`; return update(true); }
    if (d.e) return ctx.openRef(`e${d.e}`);
    if (d.act === 'major') ui.major = t.checked;
    else if (d.act === 'foresee') foresee(d.span);
    else if (d.act === 'away') ctx.setAway(t.checked);
    else if (d.act === 'save') { try { localStorage.setItem('emberwick-saga', sim().save()); ui.note = `Saved at ${when(S().t)}.`; } catch { ui.note = 'This browser would not store the save. Use Download instead.'; } }
    else if (d.act === 'load') { let data = null; try { data = localStorage.getItem('emberwick-saga'); } catch { /* blocked */ } if (data) { ctx.bind(ctx.createSim({ state: data })); state.snaps.length = 0; ui.vision = ui.lastVision = null; ui.note = `Loaded: ${when(S().t)}.`; } else ui.note = 'No saved world found in this browser.'; }
    else if (d.act === 'export') { const a = h('a', { href: URL.createObjectURL(new Blob([sim().save()], { type: 'application/json' })), download: `emberwick-saga-${S().seed}-year${sim().calendar().year}.json` }); a.click(); URL.revokeObjectURL(a.href); }
    else if (d.act === 'new') { const seed = Math.max(1, +body.querySelector('.seed').value || 1); ctx.bind(ctx.createSim({ seed })); state.snaps.length = 0; state.sel = 0; ui.vision = ui.lastVision = null; const v = S().villages[0]; focusOn(v.x, v.z); ui.note = `A new world: seed ${seed}.`; }
    update(true);
  });
  // A power was used: note it, and remember that any earlier vision is now out of date.
  function acted(tool, ev) { const e = S().events.find((x) => x.id === ev); ui.note = e ? e.text : 'Nothing happened there.'; if (ui.lastVision) ui.lastVision.acted = true; if (!ctx.visible()) ctx.say(ui.note); update(true); }
  update(true);
  return { update, show, acted, ui, foresee, free, showMap, fold, parts: { sigil, time, skipping, tabs, body, map } };
}
