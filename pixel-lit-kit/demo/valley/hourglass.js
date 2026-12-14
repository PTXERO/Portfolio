// Emberwick, the new page: the hourglass, the Turning and the ages before (build 55).
//
// The shared valley keeps real time (demo/saga/realclock.js): its hour and its day of the year are New York's, one to one.
// Every Sunday at 7 pm there the Turning lives one valley year in a moment, and the valley comes back on the same date and
// hour, a year older. An hourglass of 1,000 grains runs down by itself between one Turning and the next; anybody can add
// sand, a grain for a point of Influence, which falls at once and brings the Turning sooner (never sooner than three days
// after the last). The server keeps the glass and says when it turns; this page draws it and asks for sand.
//
//   the pill      over the picture: a small glass and how long until it turns (My valley: "Your year")
//   the sheet     the date and hour in New York, the year, when it turns and why then, the glass drawn running down,
//                 the grains down and how many people added sand (never who), sand to add, how it works, the Turnings
//                 so far with their reasons, and the age before
//   the Turning   a veil over the picture: the glass turned over, the year's seasons going by as the server lives it,
//                 then the year after, and the year told: the Turning's own catch-up (away.js), those you follow first
//   ages before   the shared valley's (the server keeps each one's last snapshot, read-only) and My valley's (put aside
//                 in this browser when a new age began there), opened as they were kept: nothing in them moves
// My valley has a glass of its own: its year turns when you say (time let pass, a year), and a new age begins there only
// when you ask, the valley you had put aside first.
import { $, html, raw, setHtml, many, IC, px } from './dom.js?b=55';
import * as RC from '../saga/realclock.js?b=55';
import * as away from './away.js?b=55';

const SAND = ['#7d5a2c', '#b08040', '#d9a955', '#f3d68a'], WOOD = ['#4a2b16', '#7a4a26', '#a06a38'], BRASS = ['#7a531a', '#c8922e', '#e9bd55', '#fbe59a'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
const YEARH = 24 * 365;
// the glass: 28 x 44 cells; the half-width of the glass at each row (the neck at rows 21-22)
const GW = 28, GH = 44, TOP0 = 4, NECK = 21, BOT1 = 39;
const half = (y) => { if (y < TOP0 || y > BOT1) return 0; const u = y <= NECK ? (NECK - y) / (NECK - TOP0) : (y - NECK - 1) / (BOT1 - NECK - 1); return 1 + Math.round(9 * Math.pow(Math.sin(Math.min(1, u) * Math.PI / 2), 0.7)); };
const cellsTop = (() => { let n = 0; for (let y = TOP0; y <= NECK; y++) n += 2 * half(y) - 1; return n; })();
const cellsBot = (() => { let n = 0; for (let y = NECK + 1; y <= BOT1; y++) n += 2 * half(y) - 1; return n; })();
const hash = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// The glass drawn into `ctx` at (ox, oy), one cell a pixel: o.top, o.bot the sand in each bulb (0..1), o.flow a stream
// through the neck, o.t the time (the stream's flicker).
function paintGlass(ctx, ox, oy, o) {
  const P = (x, y, c) => { ctx.fillStyle = c; ctx.fillRect(ox + x, oy + y, 1, 1); };
  for (let x = 0; x < GW; x++) for (const y of [0, 1, 2, GH - 3, GH - 2, GH - 1]) P(x, y, y === 0 || y === GH - 1 ? WOOD[0] : y === 1 || y === GH - 2 ? WOOD[x % 7 === 3 ? 2 : 1] : BRASS[x % 5 === 0 ? 3 : 1]);
  for (let y = 3; y < GH - 3; y++) for (const x of [2, GW - 3]) { P(x, y, WOOD[1]); P(x + (x < 9 ? -1 : 1), y, WOOD[0]); if (x < 9) P(x + 1, y, WOOD[2]); }
  const sandCell = (x, y) => SAND[Math.min(3, 1 + Math.floor(hash(x, y) * 3) - (y % 3 === 0 ? 1 : 0))];
  // which cells hold sand: the top bulb fills up from the neck, the bottom one from its floor
  let topLeft = Math.round(o.top * cellsTop), botLeft = Math.round(o.bot * cellsBot);
  const topSand = new Set(), botSand = new Set();
  for (let y = NECK; y >= TOP0 && topLeft > 0; y--) { const w = 2 * half(y) - 1, n = Math.min(w, topLeft); topLeft -= n; const x0 = 14 - Math.ceil(n / 2); for (let k = 0; k < n; k++) topSand.add(`${x0 + k},${y}`); }
  for (let y = BOT1; y > NECK && botLeft > 0; y--) { const w = 2 * half(y) - 1, n = Math.min(w, botLeft); botLeft -= n; const x0 = 14 - Math.ceil(n / 2); for (let k = 0; k < n; k++) botSand.add(`${x0 + k},${y}`); }
  for (let y = TOP0; y <= BOT1; y++) {
    const h = half(y);
    for (let x = 14 - h; x < 14 + h - 1; x++) {
      const k = `${x},${y}`;
      if (topSand.has(k) || botSand.has(k)) P(x, y, sandCell(x, y));
      else P(x, y, 'rgba(205,228,255,0.16)');
    }
    P(14 - h - 1, y, 'rgba(232,244,255,0.75)'); P(14 + h - 1, y, 'rgba(160,190,220,0.55)');
    if (y > TOP0 + 2 && y < NECK - 2 && h > 4) P(14 - h + 1, y, 'rgba(255,255,255,0.35)');
  }
  if (o.flow) {
    let floor = BOT1; while (floor > NECK && botSand.has(`13,${floor}`)) floor--;
    for (let y = NECK; y <= floor; y++) if (((y + Math.floor((o.t || 0) * 18)) % 3) !== 0) P(13, y, SAND[3 - (y & 1)]);
  }
}
// the small glass on the pill: 10 x 16 cells
function paintMini(ctx, top, bot) {
  ctx.clearRect(0, 0, 10, 16);
  const P = (x, y, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1); };
  for (let x = 0; x < 10; x++) { P(x, 0, BRASS[2]); P(x, 15, BRASS[2]); }
  const hw = [0, 4, 4, 3, 3, 2, 1, 1, 1, 1, 2, 3, 3, 4, 4, 0];
  const ft = Math.round(top * 14), fb = Math.round(bot * 14);
  let tl = ft, bl = fb;
  for (let y = 1; y < 15; y++) {
    const h = hw[y];
    P(5 - h - 1, y, 'rgba(232,244,255,.8)'); P(5 + h, y, 'rgba(200,220,240,.6)');
    for (let x = 5 - h; x < 5 + h; x++) P(x, y, 'rgba(205,228,255,.18)');
  }
  for (let y = 7; y >= 1 && tl > 0; y--) { const h = hw[y]; for (let x = 5 - h; x < 5 + h && tl > 0; x++, tl -= 0.5) P(x, y, SAND[2]); }
  for (let y = 14; y >= 8 && bl > 0; y--) { const h = hw[y]; for (let x = 5 - h; x < 5 + h && bl > 0; x++, bl -= 0.5) P(x, y, SAND[(x + y) % 2 ? 2 : 1]); }
}

export function install(A) {
  const W = A.W, btn = $('#hgbtn'), veil = $('#turnveil'), agebar = $('#agebar');
  let n = 5, busy = false, sheetLine = '', confirmAge = false, howOpen = false;
  const mineSeq = new Set(), drops = [];                      // the sand this page added (its numbers); grains in the air
  let shownBot = null, raf = 0, turnView = null, ageShown = null;
  const calm = () => A.calm();
  const S = () => W.sharedNow;
  const real = () => W.shared && S().clock === 'et' && !!S().glass;
  const nowReal = () => (S().now ? S().now + (Date.now() - S().at) : Date.now());
  const glassNow = () => { const g = S().glass, now = nowReal(); return { g, now, at: RC.turnAt(g), fallen: RC.fallen(g, now), room: RC.room(g, now) }; };

  // --- the clock's words (app.js drawTime asks) ------------------------------------------------------------------------------
  A.hg = {
    clockWords() { if (!W.shared || S().clock !== 'et') return null; const e = RC.etWords(nowReal()); return { date: `${e.short} · Year ${W.sim.calendar().year}`, long: `${e.date}, ${e.time} in New York, year ${W.sim.calendar().year} of the shared valley` }; },
    get ageOpen() { return !!ageShown; },
  };

  // --- the pill ----------------------------------------------------------------------------------------------------------------
  const mini = document.createElement('canvas'); mini.width = 10; mini.height = 16; mini.className = 'px hgmini'; mini.setAttribute('aria-hidden', 'true');
  const pillText = document.createElement('span');
  btn.append(mini, pillText);
  function drawPill() {
    const on = !ageShown && !W.replaying && ((W.shared && real()) || (!W.shared && !!W.keeper));
    if (btn.hidden === on) btn.hidden = !on;
    if (!on) return;
    const c = mini.getContext('2d');
    if (W.shared) {
      const { g, now, at, fallen } = glassNow(), turning = S().st === 'turning';
      paintMini(c, turning ? 0.5 : 1 - fallen / RC.GRAINS, turning ? 0.5 : fallen / RC.GRAINS);
      const t = turning ? 'Turning' : now >= at ? 'Now' : RC.spanWords(at - now).replace(/ days? /, 'd ').replace(/ h /, 'h ').replace(/ min/, 'm').replace(/ h$/, 'h');
      if (pillText.textContent !== t) pillText.textContent = t;
      btn.setAttribute('aria-label', turning ? 'The Turning is under way. Open the hourglass.' : `The hourglass: it turns ${RC.etWords(at).date} at ${RC.etWords(at).time} in New York, in ${RC.spanWords(at - now)}. ${fallen} of 1,000 grains down. Open it.`);
      void g;
    } else {
      paintMini(c, 0.6, 0.4);
      if (pillText.textContent !== 'Your year') pillText.textContent = 'Your year';
      btn.setAttribute('aria-label', 'Your hourglass: turn the year of My valley, or begin a new age. Open it.');
    }
  }

  // --- the sheet --------------------------------------------------------------------------------------------------------------
  function turnsList() {
    const t = (S().turns || []).slice().reverse();
    if (!t.length) return '';
    return html`<h3 class="sub3">Turnings so far</h3><ul class="hgturns">${t.map((r) => html`<li><b>Year ${r.year - 1} → ${r.year}</b><span>${RC.etWords(r.at).date}, ${RC.etWords(r.at).time} in New York</span><small>${RC.turnWhy(r)}</small></li>`)}</ul>`;
  }
  function agesRow() {
    const ages = W.shared ? S().ages || [] : W.agesKept();
    if (!ages.length) return '';
    return W.shared
      ? html`<h3 class="sub3">The age before</h3><p class="muted small">When a new age began, the valley before it was kept as it last stood, read-only. Anyone can open it.</p><div class="btnrow">${ages.slice(-2).reverse().map((e) => html`<button class="btn ghost" data-act="hgAge" data-e="${e}">${IC.chev}Open the age before (valley ${e})</button>`)}</div>`
      : html`<h3 class="sub3">Ages before</h3><p class="muted small">Your valleys put aside in this browser when a new age began. They are kept as they were.</p><div class="btnrow">${ages.slice(0, 3).map((m) => html`<button class="btn ghost" data-act="hgAge" data-k="${m.key}">${IC.chev}Put aside ${new Date(m.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}${Number.isFinite(m.t) ? ` · year ${Math.floor(m.t / YEARH) + 1}` : ''}</button>`)}</div>`;
  }
  function sharedBody() {
    if (!real()) return html`${S().clock ? '' : html`<p>This shared valley began before the hourglass: it keeps its old pace (twelve times) until its new age begins. The new age keeps real time, with a Turning every Sunday.</p>`}${agesRow()}`;
    const { g, now, at, fallen, room } = glassNow(), e = RC.etWords(now), te = RC.etWords(at), cal = W.sim.calendar();
    const held = at === g.last + RC.HOLD && at < g.due, sooner = g.sand > 0 && at < g.due, turning = S().st === 'turning';
    const pts = A.infl && A.infl.pool ? A.infl.pool.points : null, max = Math.max(0, Math.min(pts ?? 0, room, 30));
    n = Math.max(1, Math.min(n, Math.max(1, max)));
    const each = Math.round((g.due - g.last) / RC.GRAINS / 60000);
    return html`<p class="hgwhen"><b>${e.date} · ${e.time}</b><span class="muted">${SEASONS[cal.season]}, by the real calendar</span><span class="kicker">Year ${cal.year} of the shared valley</span></p>
      <div class="hgturn"><span class="kicker">The Turning</span><h3>${turning ? 'Under way now' : `${te.date}, ${te.time}`}</h3>${turning ? '' : html`<p class="in" role="timer">in ${RC.spanWords(at - now)}</p>`}
        <p class="small">${turning ? 'The valley is living its year. It comes back on this same date and hour.' : held ? `Held until then: never sooner than three days after the last Turning (${RC.etWords(g.last).date}).` : sooner ? `Sooner than its Sunday (${RC.etWords(g.due).date}, ${RC.etWords(g.due).time}), because of the sand added.` : 'Every Sunday at 7:00 pm in New York. The sand runs by itself; nobody has to do anything.'}</p></div>
      <div class="hgpic"><canvas id="hgcv" class="px" width="96" height="60" role="img" aria-label="An hourglass. ${fallen} of its 1,000 grains have fallen."></canvas><span class="cap l">Year ${cal.year}</span><span class="cap r">${many(fallen, 'grain')} down</span></div>
      <div class="hgprog"><p class="n">${fallen.toLocaleString('en-US')} <small>of 1,000 grains down</small></p><div class="meter" aria-hidden="true"><i style="width:${fallen / 10}%"></i></div>
        <p class="small muted">${g.sand ? html`${g.sand.toLocaleString('en-US')} of them added by ${many(S().glass.people || 0, 'person', 'people')} since the last Turning. No names are shown.` : 'No sand has been added since the last Turning.'}</p></div>
      ${sheetLine ? html`<p class="hgsaid" role="status">${sheetLine}</p>` : ''}
      ${turning ? '' : room <= 0 || held ? html`<p class="note">${room <= 0 ? 'The glass is full: it turns at the time above.' : 'Sand cannot bring it sooner than the three days.'}</p>` : html`<div class="hgadd"><div class="step"><button data-act="hgStep" data-d="-1" aria-label="One grain fewer" ${n <= 1 ? raw('disabled') : ''}>−</button><span><b>${n}</b> ${n === 1 ? 'grain' : 'grains'}</span><button data-act="hgStep" data-d="1" aria-label="One grain more" ${n >= max ? raw('disabled') : ''}>+</button></div>
        <button class="btn primary" data-act="hgSand" ${busy || pts == null || pts < 1 ? raw('disabled') : ''}>${px('flame', 'px')}Add ${many(n, 'grain')} · ${n} influence</button></div>
        <p class="small muted">A grain costs 1 influence${pts != null ? ` (you have ${pts})` : ''} and falls at once: each brings the Turning about ${each} minutes sooner.</p>`}
      <details class="hghow" ${howOpen ? raw('open') : ''}><summary>How it works${IC.chev}</summary><ul>
        <li><b>The valley keeps real time.</b> All week it runs one to one with the date, the hour and the season in New York.</li>
        <li><b>The Turning.</b> Every Sunday at 7:00 pm (New York) the valley lives one full year in a moment, then is back on the same date and hour, a year older.</li>
        <li><b>The sand runs by itself.</b> A thousand grains fall between one Turning and the next; nobody has to do anything.</li>
        <li><b>Sand brings it sooner.</b> A grain costs 1 influence and falls at once. Never sooner than three days after the last Turning.</li>
        <li><b>Fair for everyone.</b> We show how many people added sand, never who.</li>
        <li><b>My valley is yours.</b> Its year turns whenever you say, and nothing it does touches the shared valley.</li></ul></details>
      ${turnsList()}${agesRow()}`;
  }
  function mineBody() {
    const c = W.sim.calendar(), skip = W.state.skip;
    return html`<p class="hgwhen"><b>Year ${c.year} of your valley</b><span class="muted">${SEASONS[c.season]}</span></p>
      <div class="hgturn"><span class="kicker">Your Turning</span><h3>Whenever you like</h3><p class="small">Turn it and your valley lives one whole year in a moment, then is back on this same day and hour, a year older. It is lived properly: you just don't have to watch.</p></div>
      <div class="hgpic"><canvas id="hgcv" class="px" width="96" height="60" role="img" aria-label="Your hourglass."></canvas><span class="cap l">Year ${c.year}</span></div>
      ${sheetLine ? html`<p class="hgsaid" role="status">${sheetLine}</p>` : ''}
      <div class="btnrow"><button class="btn primary" data-act="hgTurnMine" ${skip ? raw('disabled') : ''}>Turn the year now</button></div>
      <h3 class="sub3">A new age</h3>
      <p class="small">A new valley of the second land, with rivers, lakes and the bridges people build where they keep wading. The valley you have is put aside first and kept in this browser: you can open it again below. Nothing is replaced without asking.</p>
      <div class="btnrow">${confirmAge ? html`<button class="btn ghost" data-act="hgNewAge" data-v="no">Keep this valley</button><button class="btn primary" data-act="hgNewAge" data-v="yes">Yes, begin a new age</button>` : html`<button class="btn ghost" data-act="hgNewAge" data-v="ask">Begin a new age…</button>`}</div>
      ${agesRow()}`;
  }
  const body = () => (W.shared ? sharedBody() : mineBody());
  function open() {
    sheetLine = ''; confirmAge = false;
    A.openSheet({ title: W.shared ? 'The hourglass' : 'Your hourglass', kind: 'hourglass', body: body(), after: () => startPic(), tick: (root) => { setHtml(root, body()); startPic(); }, closed: () => stopPic() });
  }
  const redraw = () => { if (A.sheetKind() === 'hourglass') { A.sheetBody(body()); startPic(); } };

  // --- the sheet's picture: the glass, and the grains added falling into it ---------------------------------------------------
  function startPic() { if (!raf) raf = requestAnimationFrame(frame); }
  function stopPic() { cancelAnimationFrame(raf); raf = 0; drops.length = 0; shownBot = null; }
  function frame(ms) {
    raf = 0; const cv = $('#hgcv'); if (!cv) return;
    const ctx = cv.getContext('2d'), t = calm() ? 0 : ms / 1000;
    ctx.clearRect(0, 0, 96, 60);
    const grd = ctx.createLinearGradient(0, 0, 0, 60); grd.addColorStop(0, '#2b211b'); grd.addColorStop(1, '#16100c'); ctx.fillStyle = grd; ctx.fillRect(0, 0, 96, 60);
    for (let i = 0; i < 18; i++) { ctx.fillStyle = 'rgba(255,240,210,.35)'; ctx.fillRect(Math.floor(hash(i, 1) * 96), Math.floor(hash(i, 2) * 30), 1, 1); }
    ctx.fillStyle = '#3a2b20'; ctx.fillRect(0, 56, 96, 4);
    let top = 0.6, bot = 0.4, flow = true;
    if (W.shared && real()) { const { fallen } = glassNow(); const f = fallen / RC.GRAINS; if (shownBot == null || !drops.length) shownBot = f; top = 1 - f; bot = Math.min(1, shownBot); flow = S().st !== 'turning' && f < 1; }
    paintGlass(ctx, 34, 13, { top, bot, flow, t });
    // grains added: they fall from above the glass and land on its sand below; the sand grows as they land
    for (const d of drops) {
      const age = t - d.t0; if (age < 0) continue;
      const y = 2 + 30 * age + 60 * age * age, land = 13 + BOT1 - Math.round(bot * 10);
      if (y >= land) { d.done = true; shownBot = Math.min(1, (shownBot ?? 0) + d.g / RC.GRAINS); continue; }
      ctx.fillStyle = SAND[3]; ctx.fillRect(48 + d.dx, Math.floor(y), 1, 1); ctx.fillStyle = SAND[1]; ctx.fillRect(48 + d.dx, Math.floor(y) - 1, 1, 1);
    }
    for (let i = drops.length - 1; i >= 0; i--) if (drops[i].done) drops.splice(i, 1);
    raf = requestAnimationFrame(frame);
  }
  function pour(g) {
    if (calm()) return;
    const t = performance.now() / 1000, k = Math.min(24, g);
    for (let i = 0; i < k; i++) drops.push({ t0: t + i * 0.09, dx: Math.round((hash(i, g) - 0.5) * 6), g: g / k });
    if (drops.length) shownBot = Math.max(0, (shownBot ?? 0) - g / RC.GRAINS);
    btn.classList.remove('pour'); void btn.offsetWidth; btn.classList.add('pour');
  }

  // --- sand ---------------------------------------------------------------------------------------------------------------------
  async function addSand() {
    if (busy || !real()) return;
    busy = true; const g = n; sheetLine = 'Adding the sand…'; redraw();
    const j = await A.infl.sand(g);
    busy = false;
    if (j.ok) {
      mineSeq.add(j.seq); const at = j.glass.at, te = RC.etWords(at);
      sheetLine = `You added ${many(g, 'grain')} to the glass (${g} influence). It now turns ${te.date} at ${te.time} in New York: ${RC.spanWords(j.sooner)} sooner.`;
      Object.assign(S(), { glass: j.glass }); pour(g); A.say(sheetLine);
    } else sheetLine = j.why || 'The sand could not be added just now. Nothing was spent.';
    redraw(); drawPill();
  }
  W.on('sand', (m) => {
    if (mineSeq.has(m.seq)) return;
    const te = RC.etWords(m.glass.at);
    pour(m.g); A.say(`Someone added ${many(m.g, 'grain')} to the glass. It now turns ${te.day} at ${te.time} in New York.`);
    redraw(); drawPill();
  });

  // --- the Turning: the veil over the picture ----------------------------------------------------------------------------------
  const vcv = document.createElement('canvas'); vcv.width = 44; vcv.height = 48; vcv.className = 'px'; vcv.setAttribute('aria-hidden', 'true');
  const off = document.createElement('canvas'); off.width = GW; off.height = GH;
  setHtml(veil, html`<p class="kicker">The Turning</p><div class="tvglass"></div><p class="yr" id="tv-yr"></p><p class="mo" id="tv-mo"></p><div class="tvbar" aria-hidden="true"><i id="tv-bar"></i></div><p class="small" id="tv-line"></p><button class="btn glassy" data-act="hgStopMine" id="tv-stop" hidden>Stop here</button>`);
  $('.tvglass', veil).append(vcv);
  function veilDraw(p, rot, flipping) {
    const o = off.getContext('2d'); o.clearRect(0, 0, GW, GH);
    paintGlass(o, 0, 0, flipping ? { top: 0, bot: 1, flow: false } : { top: 1 - p, bot: p, flow: p < 1, t: calm() ? 0 : performance.now() / 1000 });
    const c = vcv.getContext('2d'); c.clearRect(0, 0, 44, 48); c.imageSmoothingEnabled = false;
    c.save(); c.translate(22, 24); c.rotate(rot); c.drawImage(off, -GW / 2, -GH / 2); c.restore();
  }
  // where the year being lived has got to: the month of the year (the real date's, from the valley's day of the year)
  const monthOf = (ms) => { const doy = Math.floor((ms % RC.YEARMS) / RC.DAY); return new Date(Date.UTC(2001, 2, 20) + doy * RC.DAY).getUTCMonth(); };
  function veilOn(v) {
    turnView = { ...v, rot: 0, t0: performance.now(), p: 0 };
    veil.hidden = false; document.body.classList.add('turning');
    $('#tv-yr').textContent = `Year ${v.year - 1}`; $('#tv-yr').classList.remove('pop');
    $('#tv-stop').hidden = !v.mine;
    $('#tv-line').textContent = v.mine ? 'Your valley is living its year.' : 'The shared valley is living a year in a moment. Everyone watching sees it come back together.';
    A.closeSheet(); veilLoop();
  }
  function veilLoop() {
    if (!turnView) return;
    const v = turnView, el = performance.now() - v.t0;
    if (v.done) { veilDraw(1, 0, false); return; }
    // the glass turns over first (three quarters of a second), then runs with the year
    const flip = calm() ? 1 : Math.min(1, el / 750);
    let p = v.mine ? Math.max(0, Math.min(1, (W.skipAt() - v.from) / Math.max(1, v.to - v.from))) : (() => { const t = S().turning; return t && t.ms != null ? Math.max(0, Math.min(1, (t.ms - t.from) / Math.max(1, t.to - t.from))) : v.p; })();
    if (!v.mine) { v.shownP = v.shownP == null ? p : v.shownP + (p - v.shownP) * 0.04; p = v.shownP; }
    v.p = p;
    veilDraw(flip < 1 ? 0 : p, flip < 1 ? flip * Math.PI : 0, flip < 1);
    const at = v.from + p * (v.to - v.from), m = monthOf(at);
    const mo = `${SEASONS[Math.min(3, Math.floor(((at % RC.YEARMS) / RC.YEARMS) * 4))]} · ${MONTHS[m]}`;      // (the valley's seasons: spring from the equinox)
    if ($('#tv-mo').textContent !== mo) $('#tv-mo').textContent = mo;
    $('#tv-bar').style.width = `${Math.round(p * 100)}%`;
    requestAnimationFrame(veilLoop);
  }
  async function veilDone(year, line) {
    if (!turnView) return; turnView.done = true;
    const y = $('#tv-yr'); y.textContent = `Year ${year}`; y.classList.remove('pop'); void y.offsetWidth; y.classList.add('pop');
    $('#tv-mo').textContent = line; $('#tv-bar').style.width = '100%'; $('#tv-stop').hidden = true;
    await new Promise((r) => setTimeout(r, calm() ? 600 : 1800));
    veil.hidden = true; document.body.classList.remove('turning'); turnView = null;
  }
  W.on('turning', ({ on, m }) => {
    if (on) veilOn({ from: m.from, to: m.to, year: m.year, mine: false });
    else if (turnView) $('#tv-line').textContent = 'Done. The valley a year on is on its way.';
    drawPill();
  });
  // the valley a year on is here: the year told, those you follow first (away.js), opened at once
  W.on('turned', async (t) => {
    const e = RC.etWords(t.at);
    await veilDone(t.year, `Still ${e.date} · ${e.time}`);
    recap({ from: t.from, ms: t.ms, title: 'A year passed in a moment', yearFrom: t.year - 1, yearTo: t.year, still: `It is still ${e.date}, ${e.time} in New York.`, why: RC.turnWhy(t), span: [(t.to - t.ms) / RC.HOUR, t.to / RC.HOUR] });
    drawPill();
  });
  function recap(o) {
    let d = away.digest(A, { from: o.from, ms: o.ms });
    if (!d) d = { from: o.from, ms: o.ms, slides: [], span: A.read.span(o.ms), smaller: 0, mine: 0, banner: '' };
    const counts = RC.yearCounts(W.sim.S, o.span[0], o.span[1]);
    d.title = o.title; d.slides.unshift({ type: 'turn', from: o.yearFrom, to: o.yearTo, still: o.still, counts: RC.yearWords(counts).split(' · '), why: o.why });
    A.awayDone(); away.open(A, d);
  }
  A.hg.recap = recap;

  // --- My valley: its year turned when you say, a new age when you ask -----------------------------------------------------------
  let mineTurn = null;
  function turnMine() {
    if (W.shared || W.state.skip) return;
    const c = W.sim.calendar(); mineTurn = { from: W.S.ms, ev: W.lastEv(), year: c.year };
    if (W.state.rate === 0) W.setRate(W.state.was || 1);
    W.pass(YEARH, { label: 'A year', turn: true });
    veilOn({ from: W.S.ms, to: W.S.ms + YEARH * RC.HOUR, year: c.year + 1, mine: true });
    A.go('valley'); A.drawTime();
  }
  W.on('skip', async (s) => {
    if (s.on || !s.k || !s.k.turn || !mineTurn) return;
    const m = mineTurn; mineTurn = null;
    if (s.stopped) { const days = Math.floor((W.S.ms - m.from) / RC.DAY); if (turnView) { turnView.done = true; veil.hidden = true; document.body.classList.remove('turning'); turnView = null; } A.say(`Stopped after ${many(days, 'day')} of the year. Your valley is on day ${W.sim.calendar().doy + 1} of its year now.`); return; }
    const c = W.sim.calendar();
    await veilDone(c.year, `Still day ${c.dos} of ${SEASONS[c.season].toLowerCase()}`);
    recap({ from: m.ev, ms: W.S.ms - m.from, title: 'A year passed in a moment', yearFrom: m.year, yearTo: c.year, still: `It is the same day of the year and the same hour, a year on.`, why: 'You turned it, from your hourglass.', span: [m.from / RC.HOUR, W.S.ms / RC.HOUR] });
  });
  async function newAge(v) {
    if (v === 'ask') { confirmAge = true; return redraw(); }
    if (v === 'no') { confirmAge = false; return redraw(); }
    A.closeSheet();
    document.body.classList.add('loading', 'switching'); $('#loadmsg').textContent = 'Putting your valley aside, and raising a new land…'; setHtml($('#loadacts'), '');
    await new Promise((r) => setTimeout(r, 60));
    const r = await W.newAge();
    if (r.ok) await A.enterValley?.();
    document.body.classList.remove('loading', 'switching');
    const pic = $('#picture'); pic.classList.remove('arrive'); void pic.offsetWidth; pic.classList.add('arrive');
    A.say(r.ok ? `A new age begins: a valley of the second land (seed ${r.seed}). The valley you had is kept in this browser; open it from Your hourglass, under Ages before.` : r.why);
    A.drawTime(); drawPill();
  }

  // --- the ages before: opened as they were kept, nothing in them moving ---------------------------------------------------------
  async function openAge(el) {
    if (ageShown) return;
    let world = null, words = '';
    A.closeSheet(); document.body.classList.add('loading'); $('#loadmsg').textContent = 'Opening the age before…'; setHtml($('#loadacts'), '');
    try {
      if (el.dataset.e != null) {
        const e = +el.dataset.e, m = await import(`../saga/page/shared.js${new URL(import.meta.url).search}`), base = m.httpOf(m.serverUrl(A.query));
        const { hashText } = await import(`../saga/stats.js${new URL(import.meta.url).search}`);
        const list = await (await fetch(`${base}/v/shared/ages`, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' })).json();
        const a = (list.ages || []).find((x) => x.epoch === e); if (!a) throw new Error('not kept');
        const bytes = new Uint8Array(await (await fetch(`${base}/v/shared/age?e=${e}`, { credentials: 'omit', referrerPolicy: 'no-referrer' })).arrayBuffer());
        const text = await m.openSnap([bytes], { parts: 1, size: a.size, hash: a.hash }, hashText);
        if (!text) throw new Error('could not be read');
        world = (await import(`../saga/sim.js${new URL(import.meta.url).search}`)).createSim({ state: text });
        words = `The age before: valley ${e}, year ${a.year}, as it stood when its new age began (${new Date(a.ended).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}). Kept read-only: nothing here moves.`;
      } else {
        world = await W.peekAge(el.dataset.k); if (!world) throw new Error('not kept');
        words = `An age before: your valley as it was put aside, year ${world.calendar().year}. Kept in this browser as it was: nothing here moves.`;
      }
    } catch (error) { console.warn(error); document.body.classList.remove('loading'); A.toast('The age before could not be opened just now.'); return; }
    world.listen?.(false);
    W.show(world, { still: true }); ageShown = { words };
    document.body.classList.remove('loading'); document.body.dataset.age = '1';
    setHtml(agebar, html`<span class="tx"><b>The age before</b><small>${words}</small></span><button class="btn light" data-act="hgAgeBack">Back to the valley</button>`); agebar.hidden = false;
    const pic = $('#picture'); pic.classList.remove('arrive'); void pic.offsetWidth; pic.classList.add('arrive');
    A.say('The age before is open. Its stories and its people can be read; nothing in it moves.'); A.drawTime(); drawPill();
  }
  function ageBack() {
    if (!ageShown) return; ageShown = null; W.back(); agebar.hidden = true; delete document.body.dataset.age;
    const pic = $('#picture'); pic.classList.remove('arrive'); void pic.offsetWidth; pic.classList.add('arrive');
    A.say(W.shared ? 'Back in the shared valley, now.' : 'Back in your valley.'); A.drawTime(); drawPill();
  }

  // (the sheet is drawn again as the glass runs: How it works stays open if it was opened)
  document.addEventListener('toggle', (e) => { if (e.target.classList?.contains('hghow')) howOpen = e.target.open; }, true);
  A.acts.hourglass = () => open();
  A.acts.hgStep = (el) => { n += +el.dataset.d; redraw(); };
  A.acts.hgSand = () => addSand();
  A.acts.hgTurnMine = () => turnMine();
  A.acts.hgStopMine = () => { W.pass(0); };
  A.acts.hgNewAge = (el) => newAge(el.dataset.v);
  A.acts.hgAge = (el) => openAge(el);
  A.acts.hgAgeBack = () => ageBack();
  W.on('second', drawPill); W.on('glass', () => { drawPill(); }); W.on('valley', () => { if (ageShown) ageBack(); drawPill(); });
  if (W.shared && S().st === 'turning' && S().turning) veilOn({ ...S().turning, mine: false });
  drawPill();
}
