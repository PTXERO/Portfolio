// LP, lives and places (build 31), on the page at a phone's size (390 x 844, touch), in the world of ten years
// (test/fixtures/saga-b24-y10.json.gz, Year 10, Autumn 49), its clock held.
//   life     a person's card leads to their life ('Their life'): how much it holds said first, then what mattered, the
//            oldest first, a sentence each with its day whole and its village; then the everyday as counted rows. Every
//            row that stands for several lines unfolds into exactly that many ('Show all N lines'), for the living and
//            the dead; 'Why?' gives the cause in the record's words; 'Go there' flies the picture to the place.
//   tree     'Their family': three generations as rows, each generation a step further in, every name a row to pick; a
//            dead forebear greyed and said dead with the year; the page of the family's name, everybody who bore it.
//   village  a village's page in the Village book: how it began (who left where, who chose the ground, the cause on
//            record and how long before), whom it has looked to, its numbers year by year, its stories under a heading
//            for each year with the lines and stories of that year counted.
//   pins     the big map: the pins of a year (sim.story.pins), the twenty that mattered most and stand clear numbered;
//            'Earlier' and 'Later' move a year at a time and the pins with them; a tap on a pin gives its story's
//            sentence, its day and village, 'Go there' and its lines.
//   grave    a tap on a grave in the picture opens who lies there: name, age, when, of what, who laid them in the
//            ground, their kin, their life one tap away.
//   kept     a valley put away as build 29 did (no build on the record) and opened now leaves a copy as it was, to the
//            byte; the clock says so, with 'Go back'; going back puts today's valley aside and opens the copy, to the
//            byte; 'Undo going back' returns today's; a write that fails leaves the copies as they were; a record a
//            newer build wrote is neither opened nor written over, and the page says so.
//   phone    nothing scrolls sideways (the page, a card, the book, its tabs, the map's panel), every button and row is
//            44 px or more, dates and small print stand out from the page (4.5 to 1 or more).
//   rest     with everything closed the page asks sim.story nothing, at the start and after all of this; the world's
//            hash is as it was.
// Run: node test/page/LP.cjs        (under a minute)
// Screenshots: test/page/out/LP-{life,tree,village,pins,grave,kept}-phone.png (not committed); SHOTS=<dir> copies them there.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');

const root = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'out');
const WORLD = zlib.gunzipSync(fs.readFileSync(path.join(root, 'test/fixtures/saga-b24-y10.json.gz'))).toString('utf8');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/ch/world') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(WORLD); }
  if (url === '/lp/blank') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<!doctype html><title>blank</title>'); }
  fs.readFile(path.join(root, url.replace(/\/$/, '/index.html')), (err, data) => { if (err) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(url)] || 'application/octet-stream' }); res.end(data); });
});
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const GL = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
const results = [], check = (name, pass, detail = '') => { results.push(!!pass); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}  (${detail})`); };
const limits = [], limit = (text) => { limits.push(text); console.log(`LIMIT ${text}`); };
const T0 = Date.now(), secs = (t) => ((Date.now() - t) / 1000).toFixed(1), numbers = {};
let lapAt = T0; const laps = [], lap = (name) => { laps.push(`${name} ${secs(lapAt)}`); lapAt = Date.now(); };
const FULL = 'Year \\d+, (?:Spring|Summer|Autumn|Winter) \\d+', DAY = '(?:Spring|Summer|Autumn|Winter) \\d+';
const whole = new RegExp(`^${FULL}(?: to (?:${FULL}|${DAY}))?$`), bare = new RegExp(`^${DAY}(?: to ${DAY})?$`);
const many = (n, one, more) => `${n} ${n === 1 ? one : more || `${one}s`}`;

// In the page: helpers the steps share.
const HELPERS = () => {
  const sg = window.saga, UI = sg.UI, q = (s, el = document) => el.querySelector(s), qa = (s, el = document) => [...el.querySelectorAll(s)];
  const sentence = (el) => { const c = el.cloneNode(true); for (const x of c.querySelectorAll('.gl, .going')) x.remove(); return c.textContent.trim(); };
  const closeAll = async () => { if (sg.furniture.map.ui.big) sg.furniture.map.showMap(false); UI.closeAll(); for (let i = 0; i < 200 && (UI.state.stack.length || UI.state.book || UI.state.menu); i++) await new Promise((r) => setTimeout(r, 5)); };
  const settle = () => { sg.layout(true); window.__fr(2); sg.furniture.second(); UI.sheet('full'); sg.layout(true); sg.furniture.second(); };
  const card = async (ref) => { await closeAll(); sg.furniture.open(ref, { fresh: true }); settle(); };
  const sec = (key, scope = '.cardpane .card2') => q(`${scope} details.sec[data-key="${key}"]`);
  // nothing wider than its box: the page, the card, the book's body, the book's tabs, the panel under the map
  const over = (el) => (el && el.clientWidth ? el.scrollWidth - el.clientWidth : 0);
  const wide = () => ({ page: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth, card: over(q('.cardpane')), book: over(q('.bkbody')), tabs: over(q('.pg-tabs')), pins: over(q('.mappins')), clock: over(q('.clockpane')) });
  // every button, toggle, chip and row that takes a tap, where it is shown: its height (and a button's width)
  const taps = (scope) => qa(`${scope} button, ${scope} label.check, ${scope} li[data-ref], ${scope} li[data-act], ${scope} li[data-pin], ${scope} a.chip, ${scope} .row[data-key=go] a`).filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
  const small = (scope) => taps(scope).filter((el) => { const r = el.getBoundingClientRect(); return r.height < 43.5 || (el.tagName === 'BUTTON' && r.width < 43.5); }).map((el) => { const r = el.getBoundingClientRect(); return `${el.tagName.toLowerCase()}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${r.width.toFixed(0)}x${r.height.toFixed(0)}`; });
  // how far an element's text stands out from what lies behind it (the usual ratio: 4.5 to 1 is the floor for text)
  const contrast = (el) => { const cs = (x) => getComputedStyle(x), lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((x) => { x = +x / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    let bg = 'rgb(0, 0, 0)'; for (let x = el; x; x = x.parentElement) { const c = cs(x).backgroundColor; if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) { bg = c; break; } }
    const a = lum(cs(el).color), b = lum(bg); return +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(1); };
  // the dates and the small print of a view: the least contrast among them, and the size of the text
  const print = (scope) => { let min = Infinity, worst = '', n = 0, size = Infinity; for (const el of qa(`${scope} time, ${scope} small, ${scope} .muted, ${scope} .cl-v, ${scope} .cl-n, ${scope} .mp-n, ${scope} .mp-s, ${scope} .mp-w, ${scope} p.now, ${scope} p.sub, ${scope} h3 small`)) { const r = el.getBoundingClientRect(); if (!r.width || !r.height || !el.textContent.trim()) continue; const c = contrast(el); n++; size = Math.min(size, parseFloat(getComputedStyle(el).fontSize)); if (c < min) { min = c; worst = `${el.tagName.toLowerCase()}.${el.className} "${el.textContent.trim().slice(0, 24)}"`; } } return { min: n ? min : null, worst, n, size: n ? size : null }; };
  const phone = (scope) => ({ wide: wide(), small: small(scope), taps: taps(scope).length, print: print(scope) });
  // a row's lines, all of them: unfolded, and 'N more of its lines' taken until none is left; the lines they stand for
  const unfold = (find) => {
    let row = find(); const f = q('.fold', row); if (!f) return null; const label = f.textContent; f.click();
    const box = () => { let x = find().nextElementSibling; while (x && !x.classList.contains('cl-lines') && (x.classList.contains('cl-why'))) x = x.nextElementSibling; return x && x.classList.contains('cl-lines') ? x : null; };
    for (let i = 0; i < 40; i++) { const m = box() && q(':scope > button.more', box()); if (!m) break; m.click(); }
    const b = box(), rows = b ? qa(':scope > ol.chron > li.cl', b) : [], out = { label, rows: rows.length, lines: rows.reduce((n, x) => n + (+x.dataset.k || 1), 0), ids: rows.map((x) => +x.dataset.e), times: rows.map((x) => q('time', x).textContent), lead: b && q(':scope > p', b) ? q(':scope > p', b).textContent : '' };
    q('.fold', find()).click(); out.folded = !box(); return out;
  };
  // where a place on the land stands on the screen now
  const screen = (x, z) => { const cv = document.getElementById('stage'), r = cv.getBoundingClientRect(), half = sg.sim.S.N / 2, v = sg.stage.focus.clone().set(x - half, 0, z - half).project(sg.stage.camera); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; };
  window.__lp = { q, qa, sentence, closeAll, settle, card, sec, wide, small, taps, contrast, print, phone, unfold, screen };
};

(async () => {
  await new Promise((r) => server.listen(0, r));
  fs.mkdirSync(OUT, { recursive: true });
  const origin = `http://localhost:${server.address().port}`;
  const browser = await chromium.launch(GL), ctx = await browser.newContext(PHONE);
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${origin}/saga.html?manual=1&rate=0&look=6`);
  await page.waitForFunction(() => window.saga && window.saga.furniture, null, { timeout: 180000, polling: 100 });
  // the world of ten years bound with the page's own modules, held still; every question the page asks sim.story counted
  await page.evaluate(async () => {
    const sg = window.saga; await document.fonts.ready; sg.panel.fold();
    const b = ([...document.scripts].map((s) => s.src || s.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
    const { createSim } = await import(`./demo/saga/sim.js${b}`), text = await (await fetch('/ch/world')).text(); sg.setRate(0); sg.bind(createSim({ state: text }));
    sg.layout(true); window.__T = 5000; window.__fr = (n) => { for (let i = 0; i < n; i++) { window.__T += 100; sg.frame(window.__T); } }; window.__fr(3); sg.furniture.second();
    const st = sg.sim.story; window.__asked = {};
    for (const k of Object.keys(st)) { const f = st[k]; if (typeof f !== 'function') continue; window.__asked[k] = 0; st[k] = (...a) => { window.__asked[k]++; return f(...a); }; }
  });
  await page.evaluate(HELPERS);
  const shot = async (name, pg = page) => { await pg.screenshot({ path: path.join(OUT, `LP-${name}-phone.png`) }); if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); fs.copyFileSync(path.join(OUT, `LP-${name}-phone.png`), path.join(process.env.SHOTS, `LP-${name}-phone.png`)); } };
  const rest = (label) => page.evaluate(async () => {
    const sg = window.saga, sum = () => Object.values(window.__asked).reduce((a, b) => a + b, 0); await window.__lp.closeAll(); sg.furniture.second();
    const a = sum(), t = sg.sim.S.t;
    sg.setRate(1); for (let i = 0; i < 12; i++) { window.__fr(4); sg.furniture.second(); } await new Promise((r) => setTimeout(r, 300)); sg.furniture.second(); sg.setRate(0);
    return { asked: sum() - a, lived: (sg.sim.S.t - t) * 3600, book: sg.UI.state.book, stack: sg.UI.state.stack.length, map: sg.furniture.map.ui.big, questions: Object.keys(window.__asked).length };
  });
  const phones = {};                                                               // what each view measured at the phone's size
  const h0 = await page.evaluate(() => window.saga.sim.hash());
  console.log(`(the page ready, the world bound, in ${secs(T0)} s)`);

  // ---- rest: everything closed, the world living at 1x ----------------------------------------------------------------------
  {
    const r = await rest();
    check(`with everything closed the page asks sim.story nothing (${r.asked} of its ${r.questions} questions over twelve of the page's seconds, the world living at 1x: ${r.lived.toFixed(0)} s of it)`, r.asked === 0 && !r.book && !r.stack && !r.map && r.lived > 0, JSON.stringify(r));
  }
  const h1 = await page.evaluate(() => window.saga.sim.hash());      // (the world a little older: every check below is against this)
  lap('start and rest');

  // ---- life: a living person's, opened from their card ------------------------------------------------------------------------
  const who = await page.evaluate(() => {
    const sg = window.saga, st = sg.sim.story, S = sg.sim.S, lifeOf = (id) => st.life(id);
    const living = S.people.filter((p) => !p.gone).map((p) => lifeOf(p.id)).filter(Boolean).sort((a, b) => b.lines - a.lines)[0];
    const dead = Object.values(S.dead).map((d) => lifeOf(d.id)).filter((L) => L && L.death && L.death.grave && L.death.by != null && L.routine.some((r) => r.n > 1)).sort((a, b) => (b.death.why ? 1 : 0) - (a.death.why ? 1 : 0) || b.lines - a.lines)[0];
    return { living: living.id, dead: dead ? dead.id : null };
  });
  const lifeOn = async (id, kind) => {
    await page.evaluate((id) => window.__lp.card(`p${id}`), id);
    const go = await page.evaluate(() => { const { qa } = window.__lp, a = qa('.cardpane .card2 .row[data-key=go] a'), row = a[0] && a[0].closest('.row'), first = document.querySelector('.cardpane .card2 .c-secs [data-key]'); return { links: a.map((x) => x.textContent), refs: a.map((x) => x.dataset.ref), h: a.map((x) => Math.round(x.getBoundingClientRect().height)), first: first ? first.dataset.key : '', top: Math.round(row.getBoundingClientRect().top), screen: innerHeight }; });
    await page.tap(`.cardpane .card2 .row[data-key=go] a[data-ref="life${id}"]`);
    const r = await page.evaluate(async (id) => {
      const { q, qa, sentence, sec, unfold, phone, settle } = window.__lp, sg = window.saga, UI = sg.UI, st = sg.sim.story, S = sg.sim.S; settle();
      const L = st.life(id), cardEl = q('.cardpane .card2'), m = sec('mattered'), e = sec('everyday');
      const mrows = qa('li.cl.st[data-m]', m), rrows = e ? qa('li.cl.st[data-r]', e) : [];
      const rowOf = (li, x) => ({ text: sentence(q('.cl-t', li)), want: x.text, time: q('time', li).textContent, title: q('time', li).title, place: q('.cl-v', li) ? q('.cl-v', li).textContent : '', v: x.v != null ? (S.villages.find((v) => v.id === x.v) || {}).name || '' : '', n: +li.dataset.n, fold: q('.fold', li) ? q('.fold', li).textContent : '', why: !!q('.why2', li), there: q('.there', li) ? q('.there', li).dataset.go : null, sentW: q('.cl-t', li).getBoundingClientRect().width, rowW: li.getBoundingClientRect().width });
      const out = { top: UI.top(), stack: UI.state.stack.slice(), ref: cardEl.dataset.ref, name: q('.c-head h2', cardEl).textContent.trim(), now: q('p.now', cardEl).textContent, lines: L.lines, named: S.events.filter((ev) => ev.who.includes(id)).length, M: L.milestones.length, R: L.routine.length, Lname: L.name,
        order: !!m && (!e || !!(m.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING)), open: [m && m.open, e ? e.open : null], sums: [q('summary', m).textContent, e ? q('summary', e).textContent : ''],
        ms: mrows.map((li, i) => rowOf(li, L.milestones[i])), rs: rrows.map((li, i) => rowOf(li, L.routine[i])), oldest: L.milestones.every((x, i) => !i || x.t >= L.milestones[i - 1].t), kinds: [...new Set(L.milestones.map((x) => x.kind))], deedWord: /\bdeeds?\b/i.test(m.textContent),
        phone: phone('.cardpane'), cardH: q('.cardpane').scrollHeight, paneH: q('.cardpane').clientHeight, foot: (() => { const f = q('.c-links', cardEl); if (!f) return null; const r = f.getBoundingClientRect(), p = q('.cardpane').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), pane: Math.round(p.bottom), chips: qa('a.chip', f).map((a) => a.dataset.ref) }; })() };
      // every counted row and every milestone of several lines, unfolded: the lines its tap shows
      out.unfolded = [];
      for (const [i, x] of L.routine.entries()) if (x.n > 1) { const u = unfold(() => q(`li.cl.st[data-r="${i}"]`, sec('everyday'))); out.unfolded.push({ row: `r${i}`, text: x.text, n: x.n, ...u, count: x.ids.length, same: u.ids.every((id) => x.ids.includes(id)), ids: undefined }); }
      for (const [i, x] of L.milestones.entries()) if (x.n > 1) { const u = unfold(() => q(`li.cl.st[data-m="${i}"]`, sec('mattered'))); out.unfolded.push({ row: `m${i}`, text: x.text, n: x.n, ...u, count: x.ids.length, same: u.ids.every((id) => x.ids.includes(id)), ids: undefined }); }
      // a why: the first thing that mattered with a cause on record
      const wi = L.milestones.findIndex((x) => x.why);
      if (wi >= 0) { const li = () => q(`li.cl.st[data-m="${wi}"]`, sec('mattered')); q('.why2', li()).click(); const box = li().nextElementSibling, c = box && box.classList.contains('cl-why') ? q('li.ev.cause', box) : null, w = L.milestones[wi].why;
        out.why = { of: L.milestones[wi].text, isBox: !!c, text: c ? q('span', c).textContent : '', want: w.text, time: c && q('time', c) ? q('time', c).textContent : '', title: c && q('time', c) ? q('time', c).title : '', date: w.date, expanded: q('.why2', li()).getAttribute('aria-expanded'), link: c && q('a.ln', c) ? q('a.ln', c).dataset.ref : null, id: w.id, said: w.said !== undefined, unknown: c && q('small', c) ? q('small', c).textContent : '' };
        q('.why2', li()).click(); out.why.closed = !(li().nextElementSibling && li().nextElementSibling.classList.contains('cl-why')); }
      out.thereAt = L.milestones.findIndex((x) => x.at); out.at = out.thereAt >= 0 ? L.milestones[out.thereAt].at : null;
      return out;
    }, id);
    return { go, r };
  };
  {
    const { go, r } = await lifeOn(who.living, 'living');
    phones.life = r.phone; numbers.life = { id: who.living, name: r.name, lines: r.lines, mattered: r.M, counts: r.R, unfolded: r.unfolded.length, cardPx: r.cardH };
    check(`a person's card leads to their life and their family in its first row (${go.links.join(', ')}; ${go.h.join(' and ')} px tall, ${go.top} px down a screen of ${go.screen}), and a tap opens the life on the stack, Back returning to the card`,
      go.links.join('|') === 'Their life|Their family' && go.refs.join('|') === `life${who.living}|kin${who.living}` && go.h.every((h) => h >= 44) && go.first === 'go' && go.top < go.screen && r.top === `life${who.living}` && r.stack.join('|') === `p${who.living}|life${who.living}` && r.ref === `life${who.living}`, JSON.stringify({ go, stack: r.stack }));
    const holds = `${many(r.lines, 'line')} of the record name ${r.Lname}. Here: the ${many(r.M, 'thing')} that mattered, the oldest first${r.R ? `, then the everyday in ${many(r.R, 'count')}` : ''}.`;
    check(`the life says first how much it holds ("${r.now}"): ${r.named} lines of the record name them, and the card is ${r.cardH} px tall in a pane of ${r.paneH}`, r.now === holds && r.lines === r.named, `want "${holds}"; the record names them in ${r.named} lines`);
    const narrow = [...r.ms, ...r.rs].filter((x) => x.sentW < x.rowW - 1).length;
    check(`what mattered comes first (${r.sums[0]}), the oldest first, then the everyday (${r.sums[1]}): ${r.ms.length} sentences each with its day whole ("${r.ms[0].time}" to "${r.ms[r.ms.length - 1].time}") and its village in words, each sentence the whole row wide`,
      r.order && r.open[0] === true && r.open[1] !== false && r.ms.length === r.M && r.rs.length === r.R && r.oldest && r.ms.every((x) => x.text === x.want && whole.test(x.time) && x.place === x.v) && r.rs.every((x) => x.text === x.want && whole.test(x.time)) && !narrow && !r.deedWord,
      JSON.stringify({ order: r.order, open: r.open, narrow, kinds: r.kinds, deedWord: r.deedWord, bad: [...r.ms, ...r.rs].filter((x) => x.text !== x.want || !whole.test(x.time)).map((x) => [x.text.slice(0, 30), x.time]).slice(0, 3), places: r.ms.filter((x) => x.place !== x.v).map((x) => [x.place, x.v]).slice(0, 3) }));
    const u = r.unfolded, badU = u.filter((x) => x.lines !== x.n || x.count !== x.n || !x.same || x.label !== (x.n === 2 ? 'Show both lines' : `Show all ${x.n} lines`) || !x.folded);
    const forms = u.filter((x) => !(x.times.every((t) => whole.test(t)) || x.times.every((t) => bare.test(t))));
    check(`each count is the lines its tap shows: ${u.length} rows of this life unfolded (${u.slice(0, 4).map((x) => `"${x.text.slice(0, 34)}…" ${x.label.replace('Show ', '').replace(' lines', '')}: ${x.lines}`).join('; ')}), ${u.reduce((n, x) => n + x.lines, 0)} lines in all, each list in one form of date, and a second tap folds it away`, u.length >= 3 && !badU.length && !forms.length, JSON.stringify(badU.slice(0, 3).map((x) => [x.row, x.n, x.lines, x.label])) + JSON.stringify(forms.slice(0, 2).map((x) => x.times.slice(0, 3))));
    check(`'Why?' unfolds the cause on record in the record's words under "${r.why ? r.why.of.slice(0, 50) : ''}": "${r.why ? r.why.text : ''}" (${r.why ? r.why.time : ''}), a link to its line`, !!r.why && r.why.isBox && r.why.text === r.why.want && r.why.expanded === 'true' && r.why.link === `e${r.why.id}` && r.why.title === r.why.date && r.why.closed, JSON.stringify(r.why));
    await page.evaluate(() => { const m = window.__lp.sec('mattered'); document.querySelector('.cardpane').scrollTop = m.offsetTop - 4; });
    await shot('life');
    // 'Go there'
    if (r.thereAt >= 0) {
      await page.evaluate((i) => window.__lp.q(`li.cl.st[data-m="${i}"] .there`, window.__lp.sec('mattered')).scrollIntoView({ block: 'center' }), r.thereAt);
      await page.tap(`.cardpane .card2 details.sec[data-key=mattered] li.cl.st[data-m="${r.thereAt}"] .there`);
      const t = await page.evaluate(() => { const sg = window.saga; return { fly: sg.state.fly && { ...sg.state.fly }, half: sg.sim.S.N / 2, sheet: sg.UI.state.sheet, top: sg.UI.top() }; });
      check(`'Go there' on a thing that mattered flies the picture to the place (${r.at.x}, ${r.at.z}) and lets the sheet down, the life still on the stack`, !!t.fly && Math.abs(t.fly.x - (r.at.x - t.half)) < 1e-6 && Math.abs(t.fly.z - (r.at.z - t.half)) < 1e-6 && t.sheet !== 'full' && t.top === `life${who.living}`, JSON.stringify(t));
    } else check('a thing that mattered has a place to go to', false, 'none on this life');
    const back = await page.evaluate(async (want) => { const UI = window.saga.UI; UI.back(); for (let i = 0; i < 100 && UI.top() !== want; i++) await new Promise((r) => setTimeout(r, 5)); return UI.top(); }, `p${who.living}`);
    check('Back from the life returns to the person\'s card', back === `p${who.living}`, back);
    // a card read some way down and left for another is found again where it was left; the other began at its top
    const kept = await page.evaluate(async (id) => {
      const sg = window.saga, UI = sg.UI, { settle } = window.__lp, host = document.querySelector('.cardpane'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
      settle(); const room = host.scrollHeight - host.clientHeight; host.scrollTop = Math.min(160, room); await wait(80); const was = host.scrollTop;
      sg.furniture.open(`kin${id}`); settle(); await wait(40); const other = { top: UI.top(), at: host.scrollTop };
      UI.back(); for (let i = 0; i < 100 && UI.top() !== `p${id}`; i++) await wait(5); settle(); await wait(40);
      return { room, was, other, top: UI.top(), at: host.scrollTop };
    }, who.living);
    check(`a card left ${kept.was} px down for another (which begins at its top) is found again ${kept.at} px down on Back`, kept.was > 0 && kept.other.top === `kin${who.living}` && kept.other.at === 0 && kept.top === `p${who.living}` && kept.at === kept.was, JSON.stringify(kept));
  }
  lap('life');
  // ---- life: a dead person's --------------------------------------------------------------------------------------------------
  {
    const { go, r } = await lifeOn(who.dead, 'dead');
    const u = r.unfolded, badU = u.filter((x) => x.lines !== x.n || x.count !== x.n || !x.same || !x.folded), last = r.ms[r.ms.length - 1];
    numbers.deadLife = { id: who.dead, name: r.name, lines: r.lines, mattered: r.M, counts: r.R };
    check(`a dead person's card leads to their life the same way (${r.name}: "${r.now}"); its last thing that mattered is the death ("${last.text}"), and its ${u.length} counted rows unfold into their counts (${u.map((x) => `${x.n}: ${x.lines}`).join(', ')})`,
      go.links[0] === 'Their life' && r.ref === `life${who.dead}` && r.lines === r.named && r.ms.length === r.M && r.oldest && u.length >= 1 && !badU.length && r.foot && r.foot.chips.some((c) => /^g\d+$/.test(c)) && r.foot.bottom <= r.foot.pane + 1, JSON.stringify({ go: go.links, bad: badU.length, foot: r.foot }));
    phones.deadLife = r.phone;
  }

  lap('dead life');
  // ---- tree: three generations, a dead forebear, the family's name -------------------------------------------------------------
  {
    const pick = await page.evaluate(() => {
      const sg = window.saga, st = sg.sim.story, S = sg.sim.S, all = [...S.people.filter((p) => !p.gone).map((p) => p.id), ...Object.values(S.dead).map((d) => d.id)], three = [], deadUp = [], both = [];
      for (const id of all) { const F = st.family(id); if (!F) continue; const up = [...F.grandparents, F.mother, F.father].filter(Boolean), g3 = F.grandparents.length > 0 && !!(F.mother || F.father), d = up.some((n) => n.dead); if (g3) three.push(id); if (d) deadUp.push(id); if (g3 && d) both.push(id); }
      const living = new Set(S.people.filter((p) => !p.gone).map((p) => p.id));
      return { people: all.length, three, deadUp: deadUp.length, both, dead: deadUp.find((id) => living.has(id)) ?? deadUp[0] };
    });
    const treeOf = async (id) => {
      await page.evaluate((id) => window.__lp.card(`p${id}`), id);
      await page.tap(`.cardpane .card2 .row[data-key=go] a[data-ref="kin${id}"]`);
      return page.evaluate((id) => {
        const { q, qa, sec, phone, settle } = window.__lp, sg = window.saga, UI = sg.UI, st = sg.sim.story; settle();
        const F = st.family(id), c = q('.cardpane .card2'), t = sec('tree'), heads = qa('h4.hh', t).map((h) => h.textContent), rows = qa('li.who', t);
        const row = (li) => ({ ref: li.dataset.ref || '', name: q('.nm b', li).textContent, small: q('.nm small', li).textContent, dead: li.classList.contains('dead'), self: li.classList.contains('self'), g: +li.style.getPropertyValue('--g'), left: Math.round(q('.fc', li).getBoundingClientRect().left), right: Math.round(li.getBoundingClientRect().right), h: Math.round(li.getBoundingClientRect().height), links: !!li.dataset.ref && UI.linkable(li.dataset.ref), grey: getComputedStyle(q('.nm b', li)).color });
        const group = (title) => { const h = qa('h4.hh', t).find((x) => x.textContent === title), ul = h && h.nextElementSibling; return ul && ul.matches('ul.rows') ? qa('li.who', ul).map(row) : []; };
        return { top: UI.top(), ref: c.dataset.ref, name: q('.c-head h2', c).textContent.trim(), now: q('p.now', c).textContent, heads, rows: rows.map(row), people: F.people, me: F.person.name, gp: group('Grandparents'), par: group('Parents'), self: group(F.person.name), want: { gp: F.grandparents.map((n) => n.id), par: [F.mother, F.father].filter(Boolean).map((n) => n.id), deadUp: [...F.grandparents, F.mother, F.father].filter((n) => n && n.dead).map((n) => ({ id: n.id, name: n.name, year: n.year })) }, family: F.person.family, nameLink: q('a[data-ref^="name"]', c) ? q('a[data-ref^="name"]', c).dataset.ref : null, phone: phone('.cardpane'), screen: innerWidth };
      }, id);
    };
    const a = await treeOf(pick.three[0]);
    phones.tree = a.phone; numbers.tree = { id: pick.three[0], name: a.name, rows: a.rows.length, threeGenerations: pick.three.length, deadForebear: pick.deadUp, both: pick.both.length, people: pick.people };
    const steps = [a.gp[0], a.par[0], a.self[0]].map((x) => (x ? x.left : -1));
    check(`'Their family' shows three generations as rows (${a.name}: "${a.now}"): ${a.gp.length} grandparents, ${a.par.length} parents, then ${a.me}, each generation a step further in (${steps.join(', ')} px), nothing past the screen's ${a.screen} px`,
      a.top === `kin${pick.three[0]}` && a.heads.slice(0, 3).join('|') === `Grandparents|Parents|${a.me}` && a.gp.map((x) => x.ref).join() === a.want.gp.map((id) => `p${id}`).join() && a.gp.length >= 1 && a.par.map((x) => x.ref).join() === a.want.par.map((id) => `p${id}`).join() && a.par.length >= 1 && a.self[0] && a.self[0].self && steps[0] < steps[1] && steps[1] < steps[2] && a.rows.every((x) => x.right <= a.screen), JSON.stringify({ heads: a.heads, steps, want: a.want }));
    check(`every name on the tree is a row to pick, 44 px or more, and opens that person (${a.rows.length} rows: ${a.rows.slice(0, 5).map((x) => x.name).join(', ')}…)`, a.rows.length === a.people + 1 && a.rows.every((x) => x.links && x.h >= 44), JSON.stringify(a.rows.filter((x) => !x.links || x.h < 44).slice(0, 3)));
    await page.evaluate(() => { document.querySelector('.cardpane').scrollTop = 0; });
    await shot('tree');
    const b = await treeOf(pick.dead), dead = b.rows.filter((x) => b.want.deadUp.some((n) => `p${n.id}` === x.ref));
    check(`a dead forebear is shown as dead (${b.name}: ${dead.map((x) => `${x.name}, "${x.small}"`).join('; ')}): greyed, said dead with the year, and still a row to pick`,
      dead.length === b.want.deadUp.length && dead.length >= 1 && dead.every((x) => x.dead && x.links && b.want.deadUp.some((n) => `p${n.id}` === x.ref && x.small.includes(`died in Year ${n.year}`))) && b.rows.filter((x) => !x.dead).every((x) => x.grey !== dead[0].grey), JSON.stringify({ dead, want: b.want.deadUp }));
    if (!pick.both.length) limit(`no one tree on this record shows three generations AND a dead forebear: of ${pick.people} people ${pick.three.length} ${pick.three.length === 1 ? 'has' : 'have'} grandparents on record (${a.name.replace(/'s family$/, '')}, whose forebears all live), ${pick.deadUp} have a dead parent or grandparent, 0 have both; the two are shown on two trees`);
    else { const c = await treeOf(pick.both[0]); check(`one tree shows three generations and a dead forebear (${c.name})`, c.gp.length >= 1 && c.par.length >= 1 && c.rows.some((x) => x.dead), JSON.stringify(c.want)); }
    // the family's name
    await page.tap(`.cardpane .card2 a[data-ref="${b.nameLink}"]`);
    const n = await page.evaluate(() => {
      const { q, qa, sec, phone, settle } = window.__lp, sg = window.saga, UI = sg.UI, st = sg.sim.story; settle();
      const c = q('.cardpane .card2'), rec = UI.resolve(UI.top()).rec, N = st.familyName(rec.family), rows = qa('li.who', sec('people'));
      return { top: UI.top(), name: q('.c-head h2', c).textContent.trim(), sub: q('.c-head p.sub', c).textContent, now: q('p.now', c).textContent, rows: rows.length, n: N.n, living: N.living, dead: N.dead, refs: rows.map((li) => li.dataset.ref), want: N.people.map((p) => `p${p.id}`), born: N.people.every((p, i) => !i || p.born >= N.people[i - 1].born), how: rows.slice(0, 3).map((li) => q('.nm small', li).textContent), deadRows: rows.filter((li) => li.classList.contains('dead')).length, villages: N.villages.map((x) => `${x.n} in ${x.name}`), phone: phone('.cardpane') };
    });
    phones.name = n.phone; numbers.name = { name: n.name, people: n.n, living: n.living, dead: n.dead };
    check(`the family's name has a page of its own (${n.name}: ${n.sub}; "${n.now}"): ${n.rows} rows for its ${n.n} people in order of birth, the ${n.dead} dead greyed, each saying how they came by it ("${n.how[0]}")`,
      /^name\d+$/.test(n.top) && n.rows === n.n && n.refs.join() === n.want.join() && n.born && n.deadRows === n.dead && n.sub.startsWith(`${many(n.n, 'person', 'people')} on record: ${n.living} living, ${n.dead} dead`) && n.villages.every((v) => n.now.includes(v)), JSON.stringify({ rows: n.rows, n: n.n, villages: n.villages, now: n.now }));
  }

  lap('tree');
  // ---- village: how it began, whom it looked to, its numbers, its stories by year ------------------------------------------------
  {
    const r = await page.evaluate(async () => {
      const { q, qa, sentence, phone, closeAll, settle } = window.__lp, sg = window.saga, UI = sg.UI, st = sg.sim.story, S = sg.sim.S;
      const vid = (S.villages.map((v) => st.village(v.id)).filter((V) => V && V.parent != null && V.founded && V.founded.why).sort((a, b) => b.lines - a.lines)[0] || {}).id;
      await closeAll(); UI.openBook('village', String(vid)); settle();
      const sec = (k) => q(`.bkbody details.sec[data-key="${k}"]`), V = st.village(vid), body = q('.bkbody');
      for (const k of ['began', 'leads', 'years', 'stories']) { const d = sec(k); if (d && !d.open) q('summary', d).click(); }
      await new Promise((res) => setTimeout(res, 60));
      const began = sec('began'), leads = sec('leads'), years = sec('years'), stories = sec('stories'), day = (t) => sg.sim.calendar(t).day;
      const heads = qa('h3.yr-h', stories).map((h) => ({ text: h.childNodes[0].textContent.trim(), small: q('small', h).textContent, rows: (() => { let n = 0; for (let x = h.nextElementSibling; x && !x.matches('h3.yr-h'); x = x.nextElementSibling) n += qa(':scope > li.cl.st, :scope li.cl.st', x).filter((li) => li.parentElement === x).length; return n; })() }));
      const out = { id: vid, name: V.name, parent: (S.villages.find((v) => v.id === V.parent) || {}).name,         began: began ? began.textContent : '', said: began ? qa('li.cl > .cl-t', began).map(sentence) : [], founded: V.founded.text, led: V.founded.led ? V.founded.led.text : '', why: V.founded.why.text, gap: day(V.founded.t) - day(V.founded.why.t), there: began && q('.there', began) ? q('.there', began).dataset.go : null,
        leads: leads ? leads.textContent : '', heads: V.heads.map((h) => h.text), headNames: V.heads.map((h) => h.name),
        years: years ? years.textContent : '', graph: !!(years && q('canvas.graph', years)), yearTexts: V.numbers.years.map((y) => y.text), gives: V.numbers.gives || '',
        storyHeads: heads, want: V.years.map((y) => ({ year: y.year, lines: y.lines, stories: y.stories.length, here: y.stories.reduce((n, s) => n + s.here, 0) })), order: qa('.bkbody details.sec').map((d) => d.dataset.key) };
      // the newest year whole: every story of it a row
      const more = q('button.more.yr', stories); out.moreLabel = more ? more.textContent : ''; if (more) more.click();
      const first = q('h3.yr-h', stories); let n = 0, times = []; for (let x = first.nextElementSibling; x && !x.matches('h3.yr-h'); x = x.nextElementSibling) for (const li of qa('li.cl.st', x)) { n++; times.push(q('time', li).textContent); }
      out.whole = n; out.times = times; out.named = qa('li.cl.st .cl-v', stories).filter((v) => v.textContent.trim() === V.name).length;
      body.scrollTop = began.offsetTop - 4; out.phone = phone('.bookpane'); out.bodyH = body.scrollHeight;
      return out;
    });
    phones.village = r.phone; numbers.village = { id: r.id, name: r.name, years: r.want.length, newest: r.want[0] || null, heads: r.heads.length, pagePx: r.bodyH };
    const beforeText = r.gap === 0 ? 'the same day' : r.gap === 1 ? 'the day before' : `${r.gap} days before`;
    check(`${r.name}'s page tells how it began: "${r.founded}" with the cause on record ("${r.why}", ${beforeText}), and 'Go there' to the first fire`,
      r.said.includes(r.founded) && (!r.led || r.said.includes(r.led)) && r.began.includes(r.why) && r.began.includes(beforeText) && !!r.there && r.order.indexOf('began') >= 0 && r.order.indexOf('began') < r.order.indexOf('leads') && r.order.indexOf('leads') < r.order.indexOf('years') && r.order.indexOf('years') < r.order.indexOf('stories'), JSON.stringify({ began: r.began.slice(0, 260), order: r.order }));
    check(`and whom it has looked to: "${r.heads[0]}" (${r.heads.length} ${r.heads.length === 1 ? 'head' : 'heads'} on record)`, r.heads.length >= 1 && r.heads.every((h) => r.leads.includes(h)), r.leads.slice(0, 200));
    if (r.heads.length === 1) limit(`${r.name} has had one head only on this record, as has every village of it: 'who it looked to in turn' has one turn to show`);
    check(`its numbers stand under the graph year by year (${r.yearTexts.length} sentences: "${r.yearTexts[0]}"${r.gives ? `; "${r.gives}"` : ''})`, r.graph && r.yearTexts.length >= 1 && r.yearTexts.every((t) => r.years.includes(t)) && (!r.gives || r.years.includes(r.gives)), r.years.slice(0, 300));
    const newestFirst = r.want, sh = r.storyHeads, falling = r.want.every((y, i) => !i || y.year < r.want[i - 1].year);
    check(`its stories stand by year, the newest first, each heading counting its year (${sh.map((h) => `${h.text}: ${h.small}`).join('; ')}), three to a year until 'Show all' (${r.moreLabel}: ${r.whole} rows), one form of date under a heading ("${r.times[0]}"), the village not named again on its own page`,
      falling && sh.length === newestFirst.length && sh.every((h, i) => h.text === `Year ${newestFirst[i].year}` && h.small === `${many(newestFirst[i].lines, 'line')} in ${many(newestFirst[i].stories, 'story', 'stories')}` && newestFirst[i].here === newestFirst[i].lines && h.rows === Math.min(3, newestFirst[i].stories)) && r.whole === newestFirst[0].stories && r.times.every((t) => bare.test(t)) && r.named === 0,
      JSON.stringify({ heads: sh.slice(0, 3), want: newestFirst.slice(0, 3), whole: r.whole, named: r.named, times: r.times.filter((t) => !bare.test(t)).slice(0, 3) }));
    await shot('village');
  }

  lap('village');
  // ---- pins: the big map, a year at a time ------------------------------------------------------------------------------------------
  {
    const state = () => page.evaluate(() => {
      const { q, qa, phone } = window.__lp, sg = window.saga, st = sg.sim.story, M = sg.furniture.map, P = M.pins, panel = q('.mappins'), cv = q('canvas.map'), k = cv.width / sg.sim.S.N;
      const A = P.all ? st.pins('all', { gap: P.gap }) : st.pins({ year: P.year }, { gap: P.gap }), list = P.list;
      let apart = Infinity, overlap = 0; for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const dx = Math.abs(list[i].x - list[j].x) * k, dy = Math.abs(list[i].z - list[j].z) * k; apart = Math.min(apart, Math.hypot(dx, dy)); if (dx < 21 && dy < 17) overlap++; }
      const r = panel.getBoundingClientRect(), m = cv.getBoundingClientRect();
      return { big: M.ui.big, hidden: panel.hidden, year: P.year, all: P.all, gap: P.gap, span: q('.mp-years .mp-span', panel) ? q('.mp-years .mp-span', panel).textContent : '', says: q('.mp-n', panel) ? q('.mp-n', panel).textContent : '', pins: A.pins.length, clear: A.clear, same: A === P.ans, shown: list.length, keys: list.map((p) => p.key), stories: list.every((p) => !!p.story && !!p.text), inYear: list.every((p) => P.all || (st.ago(p.t0).full.startsWith(`Year ${P.year},`) && st.ago(p.t1).full.startsWith(`Year ${P.year},`))), byRank: list.every((p, i) => !i || p.worth <= list[i - 1].worth), apart: +apart.toFixed(1), overlap,
        earlier: q('[data-pin=earlier]', panel).disabled, later: q('[data-pin=later]', panel).disabled, years: st.years().map((y) => y.year), map: [Math.round(m.left), Math.round(m.top), Math.round(m.width), Math.round(m.height)], panel: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], screen: [innerWidth, innerHeight], phone: phone('.mappins') };
    });
    await page.evaluate(async () => { await window.__lp.closeAll(); window.saga.furniture.map.showMap(true); window.saga.furniture.second(); });
    const a = await state();
    numbers.pins = { year: a.year, pins: a.pins, clear: a.clear, shown: a.shown, gapMetres: a.gap, mapPx: a.map[2], leastApartPx: a.apart };
    const sayOf = (s) => `${s.pins.toLocaleString('en')} ${s.pins === 1 ? 'pin' : 'pins'} in Year ${s.year}, each a story at a place.${s.shown < s.pins ? ` The ${s.shown} that mattered most${s.shown < 20 ? ' and stand clear of each other' : ''} are numbered on the map.` : ' Each is numbered on the map, what mattered most first.'}`;
    check(`the big map shows the pins of this year (${a.span}: "${a.says}"): ${a.shown} numbered of the ${a.clear} that stand clear at ${a.gap} m (a pin's own size, corner to corner, on a map of ${a.map[2]} px), each a story at a place, what mattered most first, no two on top of each other (the nearest two ${a.apart} px apart)`,
      a.big && !a.hidden && a.span === `Year ${a.year}` && a.year === a.years[a.years.length - 1] && a.same && a.says === sayOf(a) && a.shown === Math.min(20, a.clear) && a.shown > 0 && a.stories && a.inYear && a.byRank && a.overlap === 0 && a.later === true && a.earlier === false, JSON.stringify({ ...a, keys: undefined, phone: undefined }));
    check(`the map and its panel fit the phone's screen together (the map ${a.map[2]} px wide at ${a.map[1]} px down, the panel from ${a.panel[1]} to ${a.panel[1] + a.panel[3]} px of ${a.screen[1]})`, a.map[0] >= 0 && a.map[0] + a.map[2] <= a.screen[0] && a.panel[1] >= a.map[1] + a.map[3] && a.panel[1] + a.panel[3] <= a.screen[1] && a.panel[0] + a.panel[2] <= a.screen[0], JSON.stringify({ map: a.map, panel: a.panel }));
    await page.tap('.mappins [data-pin=earlier]');
    const b = await state();
    await page.tap('.mappins [data-pin=earlier]');
    const c = await state();
    await page.tap('.mappins [data-pin=later]'); await page.tap('.mappins [data-pin=later]');
    const d = await state();
    const shared = b.keys.filter((k) => a.keys.includes(k)).length;
    check(`'Earlier' and 'Later' move a year at a time and the pins with them: Year ${a.year} (${a.pins} pins), Year ${b.year} (${b.pins}), Year ${c.year} (${c.pins}), and back to Year ${d.year} with the same ${d.shown} numbered (${shared} of Year ${b.year}'s numbered stories run on into Year ${a.year} and are pinned in both)`,
      b.year === a.year - 1 && c.year === a.year - 2 && b.span === `Year ${b.year}` && b.says === sayOf(b) && c.says === sayOf(c) && b.inYear && c.inYear && b.keys.join() !== a.keys.join() && c.keys.join() !== b.keys.join() && shared < b.shown && b.shown === Math.min(20, b.clear) && c.shown === Math.min(20, c.clear) && b.later === false && d.year === a.year && d.keys.join() === a.keys.join(), JSON.stringify({ b: [b.year, b.pins, b.shown], c: [c.year, c.pins, c.shown], shared }));
    // a tap on a pin: the third by worth
    const spot = await page.evaluate(() => { const sg = window.saga, cv = document.querySelector('canvas.map'), r = cv.getBoundingClientRect(), p = sg.furniture.map.pins.list[2], N = sg.sim.S.N; return { x: r.left + cv.clientLeft + p.x * cv.clientWidth / N, y: r.top + cv.clientTop + p.z * cv.clientHeight / N, key: p.key }; });
    await page.touchscreen.tap(spot.x + 2, spot.y - 2);
    const t = await page.evaluate(() => {
      const { q, qa, sentence, phone } = window.__lp, sg = window.saga, st = sg.sim.story, P = sg.furniture.map.pins, panel = q('.mappins'), p = P.ans.pins.find((x) => x.key === P.sel), v = p && p.v != null ? sg.sim.S.villages.find((x) => x.id === p.v) : null;
      const out = { sel: P.sel, no: q('.mp-pin .mp-span', panel) ? q('.mp-pin .mp-span', panel).childNodes[0].textContent : '', text: q('.mp-t', panel) ? sentence(q('.mp-t', panel)) : '', want: p ? p.text : '', place: q('.mp-w .cl-v', panel) ? q('.mp-w .cl-v', panel).textContent : '', v: v ? v.name : '', date: q('.mp-w a.ln, .mp-w time', panel) ? q('.mp-w a.ln, .mp-w time', panel).textContent : '', go: q('.mp-foot .there', panel) ? q('.mp-foot .there', panel).dataset.go : '', at: p ? `${p.x},${p.z}` : '', n: p ? p.n : 0, of: p ? p.of : 0, exact: p ? p.exact : null, spot: q('.mp-s', panel) ? q('.mp-s', panel).textContent : '', fold: q('[data-pin=lines]', panel) ? q('[data-pin=lines]', panel).textContent : '' };
      const foot = q('.mp-foot', panel).getBoundingClientRect(), box = panel.getBoundingClientRect(); out.foot = [Math.round(foot.top), Math.round(foot.bottom), Math.round(box.bottom)]; out.phone = phone('.mappins');
      if (q('[data-pin=lines]', panel)) { q('[data-pin=lines]', panel).click(); const rows = qa('.mp-lines > ol.chron > li.cl', q('.mappins')); out.lines = rows.reduce((k, x) => k + (+x.dataset.k || 1), 0); out.more = q('.mappins .mp-lines > button.more') ? q('.mappins .mp-lines > button.more').textContent : ''; q('.mappins [data-pin=lines]').click(); }
      return out;
    });
    phones.pins = t.phone;
    check(`a tap on a pin gives its story (${t.no}: "${t.text}"), its day (${t.date}) and its village in words (${t.place}), and 'Go there' stays in view at the panel's foot${t.fold ? `; '${t.fold}' shows ${t.lines}` : ''}`,
      t.sel === spot.key && /^Number 3 of \d+$/.test(t.no) && t.text === t.want && t.text.length > 0 && bare.test(t.date) && (!t.v || t.place.includes(t.v)) && t.go === t.at && t.foot[1] <= t.foot[2] + 1 && (t.n > 1 ? (t.fold === (t.n === 2 ? 'Show both lines' : `Show all ${t.n} lines`) && (t.lines === t.n || /more of its lines/.test(t.more))) : !t.fold) && (t.exact ? (t.n < t.of ? t.spot === `${t.n} of the story's ${t.of} lines ${t.n === 1 ? 'was' : 'were'} written here.` : true) : /^The record gives this story no spot: the pin stands at the fire/.test(t.spot)), JSON.stringify(t));
    await shot('pins');
    await page.tap('.mappins .mp-foot .there');
    const g = await page.evaluate(() => { const sg = window.saga; return { big: sg.furniture.map.ui.big, hidden: document.querySelector('.mappins').hidden, fly: sg.state.fly && { ...sg.state.fly }, focus: [sg.stage.focus.x, sg.stage.focus.z], half: sg.sim.S.N / 2 }; });
    const [gx, gz] = t.go.split(',').map(Number), to = g.fly ? [g.fly.x, g.fly.z] : g.focus;
    check(`'Go there' on a pin takes the picture to the place (${t.go}) and folds the map away`, !g.big && g.hidden && Math.abs(to[0] - (gx - g.half)) < 1e-6 && Math.abs(to[1] - (gz - g.half)) < 1e-6, JSON.stringify(g));
  }

  lap('pins');
  // ---- grave: a tap on a grave in the picture --------------------------------------------------------------------------------------
  {
    const want = await page.evaluate((id) => { const sg = window.saga, L = sg.sim.story.life(id), g = L.death.grave; return { id, grave: g.id, x: g.x, z: g.z }; }, who.dead);
    let tapped = null;
    for (const [dx, dz] of [[0.5, 0.5], [0.5, 0.3], [0.5, 0.7], [0.3, 0.5]]) {
      const at = await page.evaluate(async ({ want, dx, dz }) => { const sg = window.saga; await window.__lp.closeAll(); sg.focusOn(want.x + 0.5, want.z + 0.5); window.__fr(40); sg.layout(true); window.__fr(2); const [x, y] = window.__lp.screen(want.x + dx, want.z + dz), el = document.elementFromPoint(x, y); return { x, y, free: !!el && el.id === 'stage' }; }, { want, dx, dz });
      if (!at.free) continue;
      await page.touchscreen.tap(at.x, at.y);
      const top = await page.evaluate(() => { window.__fr(2); window.saga.furniture.second(); return window.saga.UI.top(); });
      tapped = { ...at, top }; if (top === `g${want.grave}`) break;
    }
    const r = await page.evaluate(async (want) => {
      const { q, qa, sec, phone, settle } = window.__lp, sg = window.saga, UI = sg.UI, st = sg.sim.story; if (UI.top() !== `g${want.grave}`) return null; settle();
      const L = st.life(want.id), D = L.death, F = st.family(want.id), c = q('.cardpane .card2'), laid = q('.row[data-key=laid]', c), kin = sec('kin'), cause = sec('cause'), by = D.by != null ? UI.resolve(`p${D.by}`).rec : null;
      const near = [F.mother, F.father, ...F.spouses, ...F.siblings, ...F.children].filter(Boolean);
      // (the card as it opens is measured first; then its 'Why' is unfolded and read)
      const foot = q('.c-links', c), fr = foot.getBoundingClientRect(), pr = q('.cardpane').getBoundingClientRect(), view = phone('.cardpane');
      if (cause && !cause.open) { q('summary', cause).click(); await new Promise((r) => setTimeout(r, 0)); settle(); }
      return { name: q('.c-head h2', c).textContent.trim(), now: q('p.now', c).textContent, wantNow: `${L.name} ${L.family}`.trim() + ` lies here: died ${D.cause}, ${D.date}, ${D.age < 1 ? 'not yet a year old' : `aged ${Math.floor(D.age)}`}.`, nowLink: q('p.now a', c) ? q('p.now a', c).dataset.ref : null, laid: laid ? laid.textContent : '', wantLaid: by ? `${by.name} laid ${L.sex === 'f' ? 'her' : L.sex === 'm' ? 'him' : 'them'} in the ground.` : '', first: D.first, laidLink: laid && q('a', laid) ? q('a', laid).dataset.ref : null, by: D.by,
        kin: kin ? qa('li.who', kin).map((li) => li.dataset.ref) : [], wantKin: near.map((n) => `p${n.id}`), kinOpen: kin ? kin.open : null, why: cause && q('li.ev.cause span', cause) ? q('li.ev.cause span', cause).textContent : '', wantWhy: D.why ? D.why.text : '', chips: qa('a.chip', foot).map((a) => a.dataset.ref), footIn: fr.bottom <= pr.bottom + 1 && fr.top >= pr.top, phone: view, age: Math.floor(D.age), cause: D.cause, date: D.date };
    }, want);
    phones.grave = r ? r.phone : null; numbers.grave = r ? { grave: want.grave, who: r.name, kin: r.kin.length } : null;
    check(`a tap on a grave in the picture opens who lies there ("${r ? r.now : ''}"): the name, of what, when and the age`, !!r && tapped.top === `g${want.grave}` && r.now === r.wantNow && r.nowLink === `p${want.id}`, JSON.stringify({ tapped, now: r && r.now, want: r && r.wantNow }));
    if (r) {
      check(`and who laid them in the ground ("${r.laid}"), the cause on record ("${r.why}"), their ${r.kin.length} nearest kin as rows to pick, and their life and family one tap away at the card's foot`,
        r.laid.startsWith(r.wantLaid) && r.wantLaid.length > 0 && r.laidLink === `p${r.by}` && (!r.wantWhy || r.why === r.wantWhy) && r.kin.join() === r.wantKin.join() && r.kin.length >= 1 && r.kinOpen === true && r.chips.includes(`life${want.id}`) && r.chips.includes(`kin${want.id}`) && r.footIn, JSON.stringify({ laid: r.laid, want: r.wantLaid, kin: r.kin, wantKin: r.wantKin, chips: r.chips, footIn: r.footIn }));
      await shot('grave');
      await page.tap(`.cardpane .card2 .c-links a.chip[data-ref="life${want.id}"]`);
      const top = await page.evaluate(() => window.saga.UI.top());
      check('the grave\'s link opens their life', top === `life${want.id}`, top);
    }
  }

  lap('grave');
  // ---- phone: every view above ---------------------------------------------------------------------------------------------------
  {
    const views = Object.entries(phones).filter(([, v]) => v), bad = views.filter(([, v]) => Object.values(v.wide).some((x) => x > 0) || v.small.length || !(v.print.min >= 4.5));
    const least = views.reduce((m, [k, v]) => (v.print.min < m[1] ? [k, v.print.min, v.print.worst] : m), ['', Infinity, '']), size = Math.min(...views.map(([, v]) => v.print.size));
    numbers.phone = { views: views.length, taps: views.reduce((n, [, v]) => n + v.taps, 0), leastContrast: least[1], smallestPrintPx: size };
    check(`at the phone's size nothing scrolls sideways and every button, chip and row is 44 px or more (${views.map(([k, v]) => `${k} ${v.taps}`).join(', ')} things to tap), and dates and small print stand out (${least[1]} to 1 at the least, on ${least[0]}: ${least[2]}; the smallest ${size} px)`,
      views.length >= 7 && !bad.length && size >= 16, bad.map(([k, v]) => `${k}: ${JSON.stringify(v.wide)} ${v.small.slice(0, 3).join('; ')} ${v.print.min} ${v.print.worst}`).join(' | ') || 'all views');
  }

  // ---- rest again, and the world as it was -----------------------------------------------------------------------------------------
  {
    const h2 = await page.evaluate(async () => { await window.__lp.closeAll(); return window.saga.sim.hash(); });
    check('reading lives, families, a village, the pins and a grave leaves sim.hash() as it was', h2 === h1 && h1 !== h0, `${h1} / ${h2} (${h0} before the twelve seconds lived at the start)`);
    const r = await rest();
    check(`with everything closed again the page asks sim.story nothing (${r.asked} questions over twelve more of the page's seconds, the world living at 1x)`, r.asked === 0 && !r.book && !r.stack && !r.map && r.lived > 0, JSON.stringify(r));
    const box = await page.evaluate(() => { const el = document.querySelector('pre[role=alert]'); return el ? el.textContent.split('\n').slice(0, 2).join(' ') : ''; });
    const e = [...errors.filter((x) => !/GL Driver/.test(x)), ...(box ? [box] : [])];
    check('no page errors', !e.length, e.join(' | ').slice(0, 300) || 'none');
  }
  await ctx.close(); lap('rest again');
  console.log(`(lives and places in ${secs(T0)} s: ${laps.join(', ')})`);

  // ---- kept: a copy before the update, Go back, undo, a failed write, a newer record -------------------------------------------------
  {
    const T1 = Date.now(), kctx = await browser.newContext(PHONE), kp = await kctx.newPage(), kerr = [];
    kp.on('pageerror', (e) => kerr.push(e.message)); kp.on('console', (m) => { if (m.type() === 'error') kerr.push(m.text()); });
    // in the page: the store as it lies in this browser, and the world's save text of a record
    const TOOLS = () => {
      window.__db = () => new Promise((ok, no) => { const o = indexedDB.open('emberwick', 1); o.onupgradeneeded = () => o.result.createObjectStore('kept'); o.onsuccess = () => ok(o.result); o.onerror = () => no(o.error); });
      window.__keys = async () => { const db = await window.__db(); const k = await new Promise((ok) => { const r = db.transaction('kept').objectStore('kept').getAllKeys(); r.onsuccess = () => ok(r.result); }); db.close(); return k; };
      window.__get = async (key) => { const db = await window.__db(); const v = await new Promise((ok) => { const r = db.transaction('kept').objectStore('kept').get(key); r.onsuccess = () => ok(r.result); }); db.close(); return v; };
      window.__put = async (key, v) => { const db = await window.__db(); await new Promise((ok, no) => { const tx = db.transaction('kept', 'readwrite'); tx.objectStore('kept').put(v, key); tx.oncomplete = ok; tx.onerror = () => no(tx.error); }); db.close(); };
      window.__sim = async () => { const html = await (await fetch('/saga.html')).text(), b = (html.match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1]; return import(`/demo/saga/sim.js${b}`); };
      // the save text of a record's world, and the record's own note (everything but the world)
      window.__text = async (rec) => { const { createSim } = await window.__sim(), s = createSim({ state: rec.state }); return { text: s.save(), hash: s.hash() }; };
      window.__note = (rec) => { const n = { ...rec }; delete n.state; return JSON.stringify(n, Object.keys(n).sort()); };
    };
    await kctx.addInitScript(TOOLS);
    const ready = async (held = false) => { await kp.waitForFunction((held) => window.saga && window.saga.furniture && window.saga.owes && window.saga.owes().started && (held || window.saga.keeper.last > 0), held, { timeout: 120000, polling: 100 }); };
    // a valley as build 29 put it away: the world of ten years, paused, three days ago; no build on the record
    await kp.goto(`${origin}/lp/blank`);
    const planted = await kp.evaluate(async () => {
      const { createSim } = await window.__sim(), text = await (await fetch('/ch/world')).text(), sim = createSim({ state: text });
      const rec = { v: 1, at: Date.now() - 3 * 86400000, rate: 0, was: 1, away: true, held: '', snowLay: false, view: { x: 0, z: 0, zoom: 3, sel: 0, follow: false }, state: sim.S };
      const save = sim.save(), hash = sim.hash(); await window.__put('saga', rec);
      return { at: rec.at, hash, bytes: new TextEncoder().encode(save).length, note: window.__note(rec), label: sim.calendar().label };
    });
    await kp.goto(`${origin}/saga.html?look=6`); await ready();
    const first = await kp.evaluate(async (planted) => {
      const sg = window.saga, keys = await window.__keys(), copies = sg.keeper.copies.map((m) => ({ ...m })), c = copies[0] ? await window.__get(copies[0].key) : null, live = await window.__get('saga');
      const t = c ? await window.__text(c.rec) : null, { createSim } = await window.__sim(), orig = createSim({ state: await (await fetch('/ch/world')).text() }).save();
      return { keys, copies, note: c ? window.__note(c.rec) : '', same: !!t && t.text === orig, bytes: t ? new TextEncoder().encode(t.text).length : 0, hash: t ? t.hash : '', mark: c ? c.kept : null, liveB: live ? live.b : null, build: sg.look.build, world: sg.sim.hash(), said: (document.querySelector('.status, #status') || {}).textContent || '', index: await window.__get('saga-copies') };
    }, planted);
    numbers.kept = { saveBytes: planted.bytes, build: first.build };
    check(`a valley put away as build 29 did (${planted.label}, no build on its record) and opened now leaves a copy of that record as it was: its note the same and its world the same save text to the byte (${first.bytes.toLocaleString('en')} bytes), marked with the day and as an earlier build's, before the page wrote its own (build ${first.liveB})`,
      first.copies.length === 1 && first.copies[0].why === 'update' && first.copies[0].b === null && first.keys.includes(first.copies[0].key) && first.note === planted.note && first.same && first.bytes === planted.bytes && first.hash === planted.hash && first.mark && first.mark.saved === planted.at && Math.abs(first.mark.at - Date.now()) < 120000 && first.liveB === first.build && first.world === planted.hash, JSON.stringify({ keys: first.keys, copies: first.copies, liveB: first.liveB, said: first.said }));
    // the clock says so
    await kp.evaluate(() => { const UI = window.saga.UI; if (!UI.state.menu) UI.toggleMenu('worlds'); });
    await kp.waitForSelector('.clockpane .keptc .keptl button', { timeout: 20000 });
    const pane = await kp.evaluate(() => {
      const q = (s, el = document) => el.querySelector(s), box = q('.clockpane .keptc'), b = q('.keptl button', box), r = b.getBoundingClientRect(), pane = q('.clockpane'), h3 = [...pane.querySelectorAll('h3')].find((h) => h.nextElementSibling === box);
      h3.scrollIntoView({ block: 'start' });
      const lum = (c) => { const [x, y, z] = c.match(/[\d.]+/g).slice(0, 3).map((v) => { v = +v / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * x + 0.7152 * y + 0.0722 * z; };
      const con = (el) => { let bg = 'rgb(0, 0, 0)'; for (let x = el; x; x = x.parentElement) { const c = getComputedStyle(x).backgroundColor; if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) { bg = c; break; } } const a = lum(getComputedStyle(el).color), d = lum(bg); return +((Math.max(a, d) + 0.05) / (Math.min(a, d) + 0.05)).toFixed(1); };
      return { head: h3 ? h3.textContent : '', text: box.textContent, item: q('.keptl li p', box).textContent, button: b.textContent, size: [Math.round(r.width), Math.round(r.height)], wide: pane.scrollWidth - pane.clientWidth, page: document.documentElement.scrollWidth - innerWidth, contrast: Math.min(...[...box.querySelectorAll('p')].map(con)), day: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) };
    });
    check(`the clock says in plain words that a copy from before the update is kept ("${pane.item}"), under '${pane.head}', with '${pane.button}' (${pane.size.join(' x ')} px), and that the last two copies are kept`,
      pane.item === `Your valley as an earlier build left it, at ${planted.label}. Kept on ${pane.day}, before the update first opened it.` && pane.button === 'Go back' && pane.size[1] >= 44 && /The last two copies are kept\./.test(pane.text) && /so going back can be undone\./.test(pane.text) && pane.wide <= 0 && pane.page <= 0 && pane.contrast >= 4.5, JSON.stringify(pane));
    await kp.waitForTimeout(150); await shot('kept', kp);
    // today's valley made another: an hour lived, and put away
    const today = await kp.evaluate(async () => { const sg = window.saga; sg.UI.closeAll(); sg.sim.stepMs(3600000); await sg.keep(); const live = await window.__get('saga'), t = await window.__text(live); return { hash: sg.sim.hash(), kept: t.hash, bytes: new TextEncoder().encode(t.text).length, label: sg.sim.calendar().label, note: window.__note(live) }; });
    // a write that fails: the world will not go into the database, and its text cannot be made
    const failed = await kp.evaluate(async () => {
      const sg = window.saga, before = await window.__keys(), c0 = await window.__get(sg.keeper.copies[0].key), n0 = window.__note(c0.rec), live0 = window.__note(await window.__get('saga'));
      const ok = await sg.keeper.write({ v: 1, b: sg.look.build, at: Date.now() }, { t: 1, no: () => {} }, () => { throw new Error('no text'); });
      const none = await sg.keeper.back('saga-kept:0', sg.look.build);
      const after = await window.__keys(), c1 = await window.__get(sg.keeper.copies[0].key), t1 = await window.__text(c1.rec);
      return { ok, none, keys: before.join() === after.join(), note: window.__note(c1.rec) === n0, hash: t1.hash, live: window.__note(await window.__get('saga')) === live0, copies: sg.keeper.copies.length };
    });
    check('a write that fails (a world the database will not take) keeps nothing new and leaves the record and its copy as they were, the copy still the same to the byte; going back to a copy that is not there changes nothing',
      failed.ok === false && failed.none === false && failed.keys && failed.note && failed.hash === planted.hash && failed.live && failed.copies === 1, JSON.stringify(failed));
    // Go back
    await kp.evaluate(() => { const UI = window.saga.UI; if (!UI.state.menu) UI.toggleMenu('worlds'); });
    await kp.waitForSelector('.clockpane .keptc .keptl button', { timeout: 20000 });
    await Promise.all([kp.waitForNavigation({ timeout: 120000 }), kp.evaluate(() => document.querySelector('.clockpane .keptc .keptl button').click())]);
    await ready();
    const back = await kp.evaluate(async () => {
      const sg = window.saga, copies = sg.keeper.copies.map((m) => ({ ...m })), recs = []; for (const m of copies) { const c = await window.__get(m.key), t = await window.__text(c.rec); recs.push({ why: m.why, b: m.b, hash: t.hash, bytes: new TextEncoder().encode(t.text).length, note: window.__note(c.rec) }); }
      const { createSim } = await window.__sim(), orig = createSim({ state: await (await fetch('/ch/world')).text() }).save();
      return { copies, recs, world: sg.sim.hash(), same: sg.sim.save() === orig, bytes: new TextEncoder().encode(sg.sim.save()).length, label: sg.sim.calendar().label, keys: (await window.__keys()).length, rate: sg.state.rate, owed: sg.owes().owed };
    });
    check(`'Go back' opens the copy: the valley on the screen is the one build 29 left, its save text the same to the byte (${back.bytes.toLocaleString('en')} bytes, ${back.label}), and today's valley is put aside as a copy in its turn (${today.label}, to the byte), the copy gone back to still kept: two copies`,
      back.world === planted.hash && back.same && back.bytes === planted.bytes && back.owed === 0 && back.copies.length === 2 && back.recs.some((x) => x.why === 'update' && x.hash === planted.hash && x.note === planted.note) && back.recs.some((x) => x.why === 'back' && x.hash === today.kept && x.b === first.build && x.bytes === today.bytes) && today.hash === today.kept && today.hash !== planted.hash, JSON.stringify({ world: back.world, planted: planted.hash, today: today.hash, recs: back.recs.map((x) => [x.why, x.b, x.hash]), owed: back.owed }));
    // undo
    await kp.evaluate(() => { const UI = window.saga.UI; if (!UI.state.menu) UI.toggleMenu('worlds'); });
    await kp.waitForSelector('.clockpane .keptc .keptl button', { timeout: 20000 });
    const undo = await kp.evaluate(() => [...document.querySelectorAll('.clockpane .keptc .keptl li')].map((li) => ({ text: li.querySelector('p').textContent, button: li.querySelector('button').textContent, h: Math.round(li.querySelector('button').getBoundingClientRect().height) })));
    await Promise.all([kp.waitForNavigation({ timeout: 120000 }), kp.evaluate(() => [...document.querySelectorAll('.clockpane .keptc .keptl button')].find((b) => b.textContent === 'Undo going back').click())]);
    await ready();
    const undone = await kp.evaluate(async () => {
      const sg = window.saga, copies = sg.keeper.copies.map((m) => ({ ...m })), recs = []; for (const m of copies) { const c = await window.__get(m.key), t = await window.__text(c.rec); recs.push({ why: m.why, b: m.b, hash: t.hash }); }
      return { world: sg.sim.hash(), bytes: new TextEncoder().encode(sg.sim.save()).length, copies, recs, label: sg.sim.calendar().label };
    });
    check(`going back can be undone: the clock then lists both copies ("${undo.map((u) => `${u.text} [${u.button}]`).join('" and "')}"), and 'Undo going back' opens today's valley again, to the byte (${undone.label}, ${undone.bytes.toLocaleString('en')} bytes); the copy from before the update is still kept, and two copies in all`,
      undo.length === 2 && undo.some((u) => u.button === 'Undo going back' && u.text.startsWith(`The valley you had when you went back, at ${today.label}. Put aside on `)) && undo.some((u) => u.button === 'Go back') && undo.every((u) => u.h >= 44) && undone.world === today.hash && undone.bytes === today.bytes && undone.copies.length === 2 && undone.recs.some((x) => x.why === 'update' && x.hash === planted.hash), JSON.stringify({ undo, world: undone.world, today: today.hash, recs: undone.recs }));
    // a record a newer build wrote
    await kp.goto(`${origin}/lp/blank`);
    const newer = await kp.evaluate(async (build) => { const rec = await window.__get('saga'); rec.b = build + 3; rec.at = 12345; await window.__put('saga', rec); return { b: rec.b }; }, first.build);
    await kp.goto(`${origin}/saga.html?look=6`); await ready(true); await kp.waitForTimeout(1600);
    const held = await kp.evaluate(async (today) => {
      const sg = window.saga; await sg.keep(); const live = await window.__get('saga'), t = await window.__text(live); if (!sg.UI.state.menu) sg.UI.toggleMenu('worlds'); await new Promise((r) => setTimeout(r, 300));
      const box = document.querySelector('.clockpane .keptc');
      return { held: sg.keeper.held, b: live.b, at: live.at, hash: t.hash, world: sg.sim.hash(), last: sg.keeper.last, text: box ? box.textContent : '', copies: sg.keeper.copies.length, build: sg.look.build, keys: (await window.__keys()).length };
    }, today);
    check(`a record a newer build wrote (build ${newer.b}) is neither opened nor written over: after 1.6 s (the page puts a world away within its first second) and a call to keep it lies as it was (${held.b}, the same world), the page shows another valley, and the clock says so plainly ("${held.text.slice(0, 96)}…")`,
      !!held.held && held.b === newer.b && held.at === 12345 && held.hash === today.hash && held.world !== today.hash && held.last === 0 && held.copies === 2 && held.text === `This browser holds a valley that a newer version of this page saved (build ${newer.b}). This page is build ${held.build}: it has not opened that valley and will not write over it, so nothing done here is kept. Load the page again to get the newer version.`, JSON.stringify(held));
    const e = kerr.filter((x) => !/GL Driver/.test(x));
    check('no page errors while keeping, going back and undoing', !e.length, e.join(' | ').slice(0, 300) || 'none');
    await kctx.close();
    console.log(`(the kept copy in ${secs(T1)} s)`);
  }

  await browser.close(); server.close();
  for (const l of limits) console.log(`LIMIT ${l}`);
  console.log(`numbers: ${JSON.stringify(numbers)}`);
  const ok = results.every(Boolean);
  console.log(`\n${results.filter(Boolean).length}/${results.length} checks passed in ${secs(T0)} s`);
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
