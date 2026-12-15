// LP, lives and places (build 31), on the page at a phone's size (390 x 844, touch), in the world of ten years
// (test/fixtures/saga-b24-y10.json.gz, Year 10, Autumn 49), its clock held.
//   life     a person's card leads to their life ('Her life', 'His life') right under the name, in view with the sheet as
//            a tap opens it: how much it holds said once, then what mattered, the oldest first, a sentence each with its
//            day whole and its village; then the everyday as counted rows. Every
//            row that stands for several lines unfolds into exactly that many ('Show all N lines'), for the living and
//            the dead; 'Why?' gives the cause in the record's words; 'Go there' flies the picture to the place.
//   tree     'Her family', 'His family': three generations as rows, each generation a step further in, every name a row to pick; a
//            dead forebear greyed and said dead with the year; the page of the family's name, everybody who bore it.
//   village  a village's page in the Village book opens on its history, one block that stands open: how it began, told
//            once (the founding as one story, the cause on record and how long before open under it), then its stories
//            year by year, each year a button that says how many stories it holds (the newest open, three to a year
//            until 'Show all'), then whom it has looked to and its numbers year by year (with who left to found another
//            village); no gloss between a name and its byname.
//   pins     the big map: the pins of a year (sim.story.pins), the twenty that mattered most and stand clear numbered;
//            'Earlier' and 'Later' move a year at a time and the pins with them; a tap on a pin gives its story's
//            sentence, its day and village, 'Go there' in a foot that stays in view, and its lines brought into view. A
//            pin the record gives no spot stands at the fire of the one village its story is of; a story of several
//            villages or of none is listed under the map without a pin; the names give way to the pins; under a past
//            year a name not yet given is grey and a pin says "where ... now is".
//   grave    a tap on a grave in the picture opens who lies there: name, age, when, of what, who laid them in the
//            ground, their kin, their life one tap away; a tale that has changed in the telling says the name in it is
//            no longer theirs.
//   card     the card of today agrees with the pages one tap away: it counts the children the family page shows, a child
//            under a month is a newborn and an infant, and the map made big over an open card puts the card away.
//   kept     in three browsers of its own, beside the rest (the third on a small valley: a seed in the address and 'Go
//            back', another world begun after going back, an hour lived after going back, a copy a newer version
//            saved, the database answering with an error, the valley kept as text and a write refused, the later of
//            two valleys, a text valley that is not the database's carried on, the first visit's card waiting); in the first two: a valley put away as build 29 did (no build on the record) and
//            opened now leaves a copy as it was, to the byte; a card that stays says so, and its button opens the clock
//            at 'Kept valleys', with 'Go back'; going back puts today's valley aside and opens the copy, to the byte; a
//            second press at once loses nothing; 'Undo going back' returns today's; a write that fails leaves the
//            copies as they were; when no copy can be kept, or a read gives no answer, or a newer version wrote the
//            record, the valley is not written over and the page says so on a card that stays, with no first-visit
//            coach over a valley that is not new.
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
  const settle = (full = true) => { sg.layout(true); window.__fr(2); sg.furniture.second(); if (full) UI.sheet('full'); sg.layout(true); sg.furniture.second(); };
  const card = async (ref, full = true) => { await closeAll(); sg.furniture.open(ref, { fresh: true }); settle(full); };      // (full false: the sheet as a tap opens it)
  const sec = (key, scope = '.cardpane .card2') => q(`${scope} details.sec[data-key="${key}"]`);
  // nothing wider than its box: the page, the card, the book's body, the book's tabs, the panel under the map
  const over = (el) => (el && el.clientWidth ? el.scrollWidth - el.clientWidth : 0);
  const wide = () => ({ page: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth, card: over(q('.cardpane')), book: over(q('.bkbody')), tabs: over(q('.pg-tabs')), pins: over(q('.mappins .mp-scroll')), clock: over(q('.clockpane')) });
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
  const screen = (x, z) => { const cv = document.getElementById('stage'), r = cv.getBoundingClientRect(), half = (sg.testDoor || sg).sim.S.N / 2, v = sg.stage.focus.clone().set(x - half, 0, z - half).project(sg.stage.camera); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; };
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
    const st = (sg.testDoor || sg).sim.story; window.__asked = {};
    for (const k of Object.keys(st)) { const f = st[k]; if (typeof f !== 'function') continue; window.__asked[k] = 0; st[k] = (...a) => { window.__asked[k]++; return f(...a); }; }
  });
  await page.evaluate(HELPERS);
  const shot = async (name, pg = page) => { await pg.screenshot({ path: path.join(OUT, `LP-${name}-phone.png`) }); if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); fs.copyFileSync(path.join(OUT, `LP-${name}-phone.png`), path.join(process.env.SHOTS, `LP-${name}-phone.png`)); } };
  // (the kept copy is checked in two browsers of its own beside all the rest: its waits are long, and it shares nothing)
  const keptRun = keptChecks().catch((e) => { check('the checks of the kept copy ran to their end', false, String(e && e.stack ? e.stack : e).slice(0, 500)); });
  const rest = (label) => page.evaluate(async () => {
    const sg = window.saga, sum = () => Object.values(window.__asked).reduce((a, b) => a + b, 0); await window.__lp.closeAll(); sg.furniture.second();
    const a = sum(), t = (sg.testDoor || sg).sim.S.t;
    sg.setRate(1); for (let i = 0; i < 12; i++) { window.__fr(4); sg.furniture.second(); } await new Promise((r) => setTimeout(r, 300)); sg.furniture.second(); sg.setRate(0);
    return { asked: sum() - a, lived: ((sg.testDoor || sg).sim.S.t - t) * 3600, book: sg.UI.state.book, stack: sg.UI.state.stack.length, map: sg.furniture.map.ui.big, questions: Object.keys(window.__asked).length };
  });
  const phones = {};                                                               // what each view measured at the phone's size
  const h0 = await page.evaluate(() => (window.saga.testDoor || window.saga).sim.hash());
  console.log(`(the page ready, the world bound, in ${secs(T0)} s)`);

  // ---- rest: everything closed, the world living at 1x ----------------------------------------------------------------------
  {
    const r = await rest();
    check(`with everything closed the page asks sim.story nothing (${r.asked} of its ${r.questions} questions over twelve of the page's seconds, the world living at 1x: ${r.lived.toFixed(0)} s of it)`, r.asked === 0 && !r.book && !r.stack && !r.map && r.lived > 0, JSON.stringify(r));
  }
  const h1 = await page.evaluate(() => (window.saga.testDoor || window.saga).sim.hash());      // (the world a little older: every check below is against this)
  lap('start and rest');

  // ---- life: a living person's, opened from their card ------------------------------------------------------------------------
  const who = await page.evaluate(() => {
    const sg = window.saga, st = (sg.testDoor || sg).sim.story, S = (sg.testDoor || sg).sim.S, lifeOf = (id) => st.life(id);
    const living = S.people.filter((p) => !p.gone).map((p) => lifeOf(p.id)).filter(Boolean).sort((a, b) => b.lines - a.lines)[0];
    const dead = Object.values(S.dead).map((d) => lifeOf(d.id)).filter((L) => L && L.death && L.death.grave && L.death.by != null && L.routine.some((r) => r.n > 1)).sort((a, b) => (b.death.why ? 1 : 0) - (a.death.why ? 1 : 0) || b.lines - a.lines)[0];
    return { living: living.id, dead: dead ? dead.id : null };
  });
  const lifeOn = async (id, kind) => {
    // the card as a tap opens it, the sheet not pulled up: where the row to the life and the family stands in it
    const tap = await page.evaluate(async (id) => { const { q, card } = window.__lp; await card(`p${id}`, false); const row = q('.cardpane .card2 .row[data-key=go]'), r = row.getBoundingClientRect(), pane = q('.cardpane').getBoundingClientRect(), under = row.previousElementSibling; return { sheet: window.saga.UI.state.sheet, top: Math.round(r.top), bottom: Math.round(r.bottom), paneTop: Math.round(pane.top), paneBottom: Math.round(Math.min(pane.bottom, innerHeight)), under: under ? under.className : '', sex: window.saga.testDoor.told.resolve(`p${id}`).rec.sex }; }, id);
    await page.evaluate(() => window.__lp.settle());
    const go = await page.evaluate(() => { const { qa } = window.__lp, a = qa('.cardpane .card2 .row[data-key=go] a'), row = a[0] && a[0].closest('.row'), first = document.querySelector('.cardpane .card2 .c-secs [data-key]'); return { links: a.map((x) => x.textContent), refs: a.map((x) => x.dataset.ref), h: a.map((x) => Math.round(x.getBoundingClientRect().height)), first: first ? first.dataset.key : '', top: Math.round(row.getBoundingClientRect().top), screen: innerHeight }; }); go.tap = tap;
    await page.tap(`.cardpane .card2 .row[data-key=go] a[data-ref="life${id}"]`);
    const r = await page.evaluate(async (id) => {
      const { q, qa, sentence, sec, unfold, phone, settle } = window.__lp, sg = window.saga, UI = sg.UI, st = (sg.testDoor || sg).sim.story, S = (sg.testDoor || sg).sim.S; settle();
      const L = st.life(id), cardEl = q('.cardpane .card2'), m = sec('mattered'), e = sec('everyday');
      const mrows = qa('li.cl.st[data-m]', m), rrows = e ? qa('li.cl.st[data-r]', e) : [];
      const rowOf = (li, x) => ({ text: sentence(q('.cl-t', li)), want: x.text, time: q('time', li).textContent, title: q('time', li).title, place: q('.cl-v', li) ? q('.cl-v', li).textContent : '', v: x.v != null ? (S.villages.find((v) => v.id === x.v) || {}).name || '' : '', n: +li.dataset.n, fold: q('.fold', li) ? q('.fold', li).textContent : '', why: !!q('.why2', li), there: q('.there', li) ? q('.there', li).dataset.go : null, sentW: q('.cl-t', li).getBoundingClientRect().width, rowW: li.getBoundingClientRect().width });
      const out = { top: UI.top(), stack: UI.state.stack.slice(), ref: cardEl.dataset.ref, name: q('.c-head h2', cardEl).textContent.trim(), now: q('p.now', cardEl).textContent, lines: L.lines, named: S.events.filter((ev) => ev.who.includes(id)).length, M: L.milestones.length, R: L.routine.length, RL: L.routine.reduce((n, x) => n + x.n, 0), Lname: L.name,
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
    const W = go.tap.sex === 'f' ? 'Her' : go.tap.sex === 'm' ? 'His' : 'Their';
    check(`a person's card leads to the life and the family right under the name (${go.links.join(', ')}; ${go.h.join(' and ')} px tall), in view with the sheet as a tap opens it (the row from ${go.tap.top} to ${go.tap.bottom} px, the sheet from ${go.tap.paneTop} to ${go.tap.paneBottom}), and a tap opens the life on the stack, Back returning to the card`,
      go.links.join('|') === `${W} life|${W} family` && go.refs.join('|') === `life${who.living}|kin${who.living}` && go.h.every((h) => h >= 44) && /\bc-head\b/.test(go.tap.under) && go.tap.top >= go.tap.paneTop && go.tap.bottom <= go.tap.paneBottom && r.top === `life${who.living}` && r.stack.join('|') === `p${who.living}|life${who.living}` && r.ref === `life${who.living}`, JSON.stringify({ go, stack: r.stack }));
    const holds = `The Chronicle holds ${many(r.lines, 'line')} that name${r.lines === 1 ? 's' : ''} ${r.Lname}.`;
    check(`the life says first how much it holds, once ("${r.now}"), and each heading what stands under it ("${r.sums[0]}", "${r.sums[1]}"): ${r.named} lines of the record name them, and the card is ${r.cardH} px tall in a pane of ${r.paneH}`, r.now === holds && r.lines === r.named && !/mattered|everyday|counts?\b/i.test(r.now) && r.sums[0] === `What mattered${many(r.M, 'thing')}, the oldest first` && (!r.R || r.sums[1] === `Day to daythe everyday, added up: ${many(r.RL, 'line')} in ${many(r.R, 'row')}`), `want "${holds}"; the record names them in ${r.named} lines; sums ${JSON.stringify(r.sums)}`);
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
      const t = await page.evaluate(() => { const sg = window.saga; return { fly: sg.state.fly && { ...sg.state.fly }, half: (sg.testDoor || sg).sim.S.N / 2, sheet: sg.UI.state.sheet, top: sg.UI.top() }; });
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
      go.links[0] === `${go.tap.sex === 'f' ? 'Her' : go.tap.sex === 'm' ? 'His' : 'Their'} life` && r.ref === `life${who.dead}` && r.lines === r.named && r.ms.length === r.M && r.oldest && u.length >= 1 && !badU.length && r.foot && r.foot.chips.some((c) => /^g\d+$/.test(c)) && r.foot.bottom <= r.foot.pane + 1, JSON.stringify({ go: go.links, bad: badU.length, foot: r.foot }));
    phones.deadLife = r.phone;
  }

  lap('dead life');
  // ---- tree: three generations, a dead forebear, the family's name -------------------------------------------------------------
  {
    const pick = await page.evaluate(() => {
      const sg = window.saga, st = (sg.testDoor || sg).sim.story, S = (sg.testDoor || sg).sim.S, all = [...S.people.filter((p) => !p.gone).map((p) => p.id), ...Object.values(S.dead).map((d) => d.id)], three = [], deadUp = [], both = [];
      for (const id of all) { const F = st.family(id); if (!F) continue; const up = [...F.grandparents, F.mother, F.father].filter(Boolean), g3 = F.grandparents.length > 0 && !!(F.mother || F.father), d = up.some((n) => n.dead); if (g3) three.push(id); if (d) deadUp.push(id); if (g3 && d) both.push(id); }
      const living = new Set(S.people.filter((p) => !p.gone).map((p) => p.id));
      return { people: all.length, three, deadUp: deadUp.length, both, dead: deadUp.find((id) => living.has(id)) ?? deadUp[0] };
    });
    const treeOf = async (id) => {
      await page.evaluate((id) => window.__lp.card(`p${id}`), id);
      await page.tap(`.cardpane .card2 .row[data-key=go] a[data-ref="kin${id}"]`);
      return page.evaluate((id) => {
        const { q, qa, sec, phone, settle } = window.__lp, sg = window.saga, UI = sg.UI, st = (sg.testDoor || sg).sim.story; settle();
        const F = st.family(id), c = q('.cardpane .card2'), t = sec('tree'), heads = qa('h4.hh', t).map((h) => h.textContent), rows = qa('li.who', t);
        const row = (li) => ({ ref: li.dataset.ref || '', name: q('.nm b', li).textContent, small: q('.nm small', li).textContent, dead: li.classList.contains('dead'), self: li.classList.contains('self'), g: +li.style.getPropertyValue('--g'), left: Math.round(q('.fc', li).getBoundingClientRect().left), right: Math.round(li.getBoundingClientRect().right), h: Math.round(li.getBoundingClientRect().height), links: !!li.dataset.ref && UI.linkable(li.dataset.ref), grey: getComputedStyle(q('.nm b', li)).color });
        const group = (title) => { const h = qa('h4.hh', t).find((x) => x.textContent === title), ul = h && h.nextElementSibling; return ul && ul.matches('ul.rows') ? qa('li.who', ul).map(row) : []; };
        return { top: UI.top(), ref: c.dataset.ref, name: q('.c-head h2', c).textContent.trim(), now: q('p.now', c).textContent, heads, rows: rows.map(row), people: F.people, me: F.person.name, gp: group('Grandparents'), par: group('Parents'), self: group(F.person.name), want: { gp: F.grandparents.map((n) => n.id), par: [F.mother, F.father].filter(Boolean).map((n) => n.id), deadUp: [...F.grandparents, F.mother, F.father].filter((n) => n && n.dead).map((n) => ({ id: n.id, name: n.name, year: n.year })) }, family: F.person.family, nameLink: q('a[data-ref^="name"]', c) ? q('a[data-ref^="name"]', c).dataset.ref : null, phone: phone('.cardpane'), screen: innerWidth };
      }, id);
    };
    const a = await treeOf(pick.three[0]);
    phones.tree = a.phone; numbers.tree = { id: pick.three[0], name: a.name, rows: a.rows.length, threeGenerations: pick.three.length, deadForebear: pick.deadUp, both: pick.both.length, people: pick.people };
    const steps = [a.gp[0], a.par[0], a.self[0]].map((x) => (x ? x.left : -1));
    check(`the family's page shows three generations as rows (${a.name}: "${a.now}"): ${a.gp.length} grandparents, ${a.par.length} parents, then ${a.me}, each generation a step further in (${steps.join(', ')} px), nothing past the screen's ${a.screen} px`,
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
      const { q, qa, sec, phone, settle } = window.__lp, sg = window.saga, UI = sg.UI, st = (sg.testDoor || sg).sim.story; settle();
      const c = q('.cardpane .card2'), rec = sg.testDoor.told.resolve(UI.top()).rec, N = st.familyName(rec.family), rows = qa('li.who', sec('people'));
      return { top: UI.top(), name: q('.c-head h2', c).textContent.trim(), sub: q('.c-head p.sub', c).textContent, now: q('p.now', c).textContent, rows: rows.length, n: N.n, living: N.living, dead: N.dead, refs: rows.map((li) => li.dataset.ref), want: N.people.map((p) => `p${p.id}`), born: N.people.every((p, i) => !i || p.born >= N.people[i - 1].born), how: rows.slice(0, 3).map((li) => q('.nm small', li).textContent), deadRows: rows.filter((li) => li.classList.contains('dead')).length, villages: N.villages.map((x) => `${x.n} in ${x.name}`), phone: phone('.cardpane') };
    });
    phones.name = n.phone; numbers.name = { name: n.name, people: n.n, living: n.living, dead: n.dead };
    check(`the family's name has a page of its own (${n.name}: ${n.sub}; "${n.now}"): ${n.rows} rows for its ${n.n} people in order of birth, the ${n.dead} dead greyed, each saying how they came by it ("${n.how[0]}")`,
      /^name\d+$/.test(n.top) && n.rows === n.n && n.refs.join() === n.want.join() && n.born && n.deadRows === n.dead && n.sub.startsWith(`${many(n.n, 'person', 'people')} on record: ${n.living} living, ${n.dead} dead`) && n.villages.every((v) => n.now.includes(v)), JSON.stringify({ rows: n.rows, n: n.n, villages: n.villages, now: n.now }));
  }

  lap('tree');
  // ---- village: its history first and open (how it began, its stories by year), then whom it looked to and its numbers ---------
  {
    const r = await page.evaluate(async () => {
      const { q, qa, sentence, phone, closeAll, settle } = window.__lp, sg = window.saga, UI = sg.UI, st = (sg.testDoor || sg).sim.story, S = (sg.testDoor || sg).sim.S;
      const vid = (S.villages.map((v) => st.village(v.id)).filter((V) => V && V.parent != null && V.founded && V.founded.why).sort((a, b) => b.lines - a.lines)[0] || {}).id;
      await closeAll(); UI.openBook('village', String(vid)); settle(); await new Promise((res) => setTimeout(res, 60));
      const sec = (k) => q(`.bkbody details.sec[data-key="${k}"]`), V = st.village(vid), body = q('.bkbody'), day = (t) => (sg.testDoor || sg).sim.calendar(t).day;
      // the page as it opens: what stands on it in order, and what is open without a tap
      const out = { id: vid, name: V.name, parent: (S.villages.find((v) => v.id === V.parent) || {}).name, order: qa('.bkbody h3.sec-h, .bkbody details.sec').map((x) => x.dataset.key), heads: qa('.bkbody h3.sec-h').map((x) => x.textContent), open: qa('.bkbody details.sec').filter((d) => d.open).map((d) => d.dataset.key), firstTop: Math.round(q('.bkbody h3.sec-h').getBoundingClientRect().top), bodyBottom: Math.round(body.getBoundingClientRect().bottom) };
      // how it began: one story, its why open under it; 'Show all N lines' unfolds the leaving and the founding as written
      const began = sec('began'), f = V.founded, fs = f.story, brow = () => q('li.cl.st', sec('began'));
      Object.assign(out, { began: began.textContent, beganRows: qa('li.cl.st', began).length, said: qa('li.cl.st > .cl-t', began).map(sentence), founded: fs ? fs.text : f.text, foundedN: fs ? fs.n : 1, why: f.why.text, gap: day(f.t) - day(f.why.t), whyOpen: !!q('.cl-why', began), there: q('.there', began) ? q('.there', began).dataset.go : null, fold: q('.fold', began) ? q('.fold', began).textContent : '' });
      if (q('.fold', brow())) { q('.fold', brow()).click(); const box = qa('.cl-lines', sec('began'))[0], rows = box ? qa(':scope > ol.chron > li.cl', box) : []; out.beganLines = rows.map((x) => +x.dataset.e); out.beganWant = st.lines(fs).map((e) => e.id); out.beganSaid = rows.map((x) => sentence(q('.cl-t', x))); q('.fold', brow()).click(); out.beganFolded = !q('.cl-lines', sec('began')); }
      // its stories: a button for each year saying how many stories it holds, the newest open; the founding is not told again
      const stories = sec('stories'), skip = fs ? fs.key : '', want = V.years.map((y) => ({ year: y.year, stories: y.stories.filter((s) => s.key !== skip).length, all: y.stories.length, texts: y.stories.filter((s) => s.key !== skip).map((s) => s.text) })).filter((y) => y.stories);
      const btns = () => qa('h3.yr-h > button.yr-t', sec('stories')), rowsUnder = (b) => { const rows = []; for (let x = b.parentElement.nextElementSibling; x && !x.matches('h3.yr-h'); x = x.nextElementSibling) if (x.matches('ol.chron')) rows.push(...qa(':scope > li.cl.st', x)); return rows; };
      out.want = want; out.storyHeads = btns().map((b) => ({ text: b.childNodes[0].textContent.trim(), small: q('small', b).textContent, open: b.getAttribute('aria-expanded') === 'true', h: Math.round(b.getBoundingClientRect().height), w: Math.round(b.getBoundingClientRect().width), rows: rowsUnder(b).length }));
      const more = q('button.more.yr', stories); out.moreLabel = more ? more.textContent : ''; if (more) more.click();
      out.whole = rowsUnder(btns()[0]).length; out.times = rowsUnder(btns()[0]).map((li) => q('time', li).textContent); out.named = qa('li.cl.st .cl-v', sec('stories')).filter((v) => v.textContent.trim() === V.name).length;
      // the year of the founding (an older year, shut), opened by its button and shown whole
      const fy = V.years.find((y) => y.stories.some((s) => s.key === skip)), fi = fy ? want.findIndex((y) => y.year === fy.year) : -1, last = fi > 0 ? fi : btns().length - 1; out.fYear = want[last].year; out.fAll = fy && fi > 0 ? fy.stories.length : -1; out.fShown = want[last].stories;
      btns()[last].click(); out.oldOpen = btns()[last].getAttribute('aria-expanded') === 'true'; out.oldRows = rowsUnder(btns()[last]).length;
      const m2 = [...qa('button.more.yr', sec('stories'))].find((b) => +b.dataset.year === want[last].year); if (m2) m2.click();
      out.oldWhole = rowsUnder(btns()[last]).map((li) => sentence(q('.cl-t', li))); out.again = out.oldWhole.filter((t) => t === out.founded).length;
      btns()[last].click(); out.oldShut = btns()[last].getAttribute('aria-expanded') === 'false' && rowsUnder(btns()[last]).length === 0;
      // whom it has looked to, and its numbers (each opened by a tap)
      for (const k of ['leads', 'years']) { const d = sec(k); if (d && !d.open) q('summary', d).click(); }
      await new Promise((res) => setTimeout(res, 60));
      const leads = sec('leads'), years = sec('years');
      Object.assign(out, { leads: leads ? leads.textContent : '', headTexts: V.heads.map((h) => h.text), years: years ? years.textContent : '', yearsSum: years ? q('summary', years).textContent : '', pop: (S.villages.find((v) => v.id === vid) || {}).pop, graph: !!(years && q('canvas.graph', years)), yearTexts: V.numbers.years.map((y) => y.text), gives: V.numbers.gives || '' });
      body.scrollTop = began.offsetTop - 4; out.phone = phone('.bookpane'); out.bodyH = body.scrollHeight;
      // every village's page: no gloss stands between a name and its byname ("Yrel (whom Hartrest looks to) Starfinder"); and
      // the mother village's numbers say who left to found another
      out.split = []; out.left = [];
      for (const v of S.villages) {
        await closeAll(); UI.openBook('village', String(v.id)); settle(); await new Promise((res) => setTimeout(res, 30));
        for (const g of qa('.bkbody details.sec[data-key=began] .cl-t .gl, .bkbody details.sec[data-key=stories] .cl-t .gl')) { const nx = g.nextSibling && g.nextSibling.nodeType === 3 ? g.nextSibling.textContent : ''; if (/^ (?:the )?[A-Z]/.test(nx)) out.split.push(`${v.name}: ${g.parentElement.textContent.slice(0, 90)}`); }
        const H = st.village(v.id), gone = H.numbers.years.flatMap((y) => (y.left || []).map((x) => ({ year: y.year, n: x.n, to: (S.villages.find((u) => u.id === x.to) || {}).name, text: y.text })));
        if (gone.length) { const d = q('.bkbody details.sec[data-key=years]'); if (d && !d.open) q('summary', d).click(); await new Promise((res) => setTimeout(res, 30)); const t = q('.bkbody details.sec[data-key=years]').textContent; for (const x of gone) out.left.push({ of: v.name, ...x, said: x.text.includes(`${x.n} left to found ${x.to}`) && t.includes(x.text) }); }
      }
      await closeAll(); UI.openBook('village', String(vid)); settle(); q('.bkbody').scrollTop = 0;
      return out;
    });
    phones.village = r.phone; numbers.village = { id: r.id, name: r.name, years: r.want.length, newest: r.want[0] || null, pagePx: r.bodyH };
    await shot('village');
    check(`${r.name}'s page opens on its history, in one block under '${r.heads[0]}' that stands open without a tap: how it began, then its stories by year, then who leads and the numbers; '${r.heads[1]}' follows (${r.order.join(', ')})`,
      r.order.slice(0, 6).join() === 'h-history,began,stories,leads,years,h-now' && r.heads[0] === 'Its history' && r.heads[1] === 'How it stands now' && r.open.includes('began') && r.open.includes('stories') && r.firstTop < r.bodyBottom, JSON.stringify({ order: r.order, open: r.open, top: r.firstTop }));
    const beforeText = r.gap === 0 ? 'the same day' : r.gap === 1 ? 'the day before' : `${r.gap} days before`;
    check(`it tells how it began once: one story ("${r.founded}") with the cause on record open under it ("${r.why}", ${beforeText}), '${r.fold}' unfolding the leaving and the founding as they were written, and 'Go there' to the first fire`,
      r.beganRows === 1 && r.said.length === 1 && r.said[0] === r.founded && r.whyOpen && r.began.includes(r.why) && r.began.includes(beforeText) && !!r.there && r.fold === (r.foundedN === 2 ? 'Show both lines' : `Show all ${r.foundedN} lines`) && r.beganLines.join() === r.beganWant.join() && r.beganLines.length === r.foundedN && r.beganFolded, JSON.stringify({ began: r.began.slice(0, 260), said: r.said, lines: r.beganSaid }));
    const sh = r.storyHeads, falling = r.want.every((y, i) => !i || y.year < r.want[i - 1].year);
    check(`its stories stand by year, the newest first, each year a button that says how many stories it holds (${sh.map((h) => `${h.text}: ${h.small}`).join('; ')}), the newest open with three until '${r.moreLabel}' (${r.whole} rows), the older shut until tapped (Year ${r.fYear}: ${r.oldRows} rows, ${r.oldWhole.length} shown whole), one form of date under a heading ("${r.times[0]}"), the village not named again on its own page`,
      falling && sh.length === r.want.length && sh.every((h, i) => h.text === `Year ${r.want[i].year}` && h.small === many(r.want[i].stories, 'story', 'stories') && h.open === (i === 0) && h.h >= 44 && h.rows === (i === 0 ? Math.min(3, r.want[i].stories) : 0)) && r.whole === r.want[0].stories && r.oldOpen && r.oldRows === Math.min(3, r.fShown) && r.oldWhole.length === r.fShown && r.oldShut && r.times.every((t) => bare.test(t)) && r.named === 0,
      JSON.stringify({ heads: sh.slice(0, 3), want: r.want.slice(0, 3).map((y) => [y.year, y.stories]), whole: r.whole, old: [r.oldOpen, r.oldRows, r.oldWhole.length, r.oldShut], named: r.named, times: r.times.filter((t) => !bare.test(t)).slice(0, 3) }));
    check(`the founding is told once on the page: under 'How it began', and not again among the ${r.oldWhole.length} stories of Year ${r.fYear}, its year (the story module lists ${r.fAll} for that year, the founding among them)`, r.again === 0 && r.fAll === r.fShown + 1, JSON.stringify({ again: r.again, all: r.fAll, shown: r.oldWhole.length }));
    check(`and whom it has looked to: "${r.headTexts[0]}" (${r.headTexts.length} ${r.headTexts.length === 1 ? 'head' : 'heads'} on record)`, r.headTexts.length >= 1 && r.headTexts.every((h) => r.leads.includes(h)), r.leads.slice(0, 200));
    if (r.headTexts.length === 1) limit(`${r.name} has had one head only on this record, as has every village of it: 'who it looked to in turn' has one turn to show`);
    check(`its numbers stand under the graph year by year (${r.yearTexts.length} sentences: "${r.yearTexts[r.yearTexts.length - 1]}"; "${r.gives}"), the heading counting this village's own people (${r.yearsSum.replace('Over the years', '').trim()}), and nothing of how the program keeps its counts`,
      r.graph && r.yearTexts.length >= 1 && r.yearTexts.every((t) => r.years.includes(t)) && r.gives === 'The older a year, the fewer of its head counts are still on record.' && r.years.includes(r.gives) && r.yearsSum.includes(`${many(r.pop, 'soul')} here now`) && !/in the valley now/.test(r.yearsSum) && !/thinned|1,500|750|counts are all kept|once a day/.test(r.years), r.years.slice(0, 300));
    check(`a year's numbers say who left to found another village (${r.left.map((x) => `${x.of}, Year ${x.year}: ${x.n} left to found ${x.to}`).join('; ')})`, r.left.length >= 1 && r.left.every((x) => x.said), JSON.stringify(r.left.filter((x) => !x.said).slice(0, 3)));
    check(`on no village's page does a gloss stand between a name and its byname (${r.split.length} such in the founding and the stories of the five villages)`, r.split.length === 0, r.split.slice(0, 3).join(' | ') || 'none');
  }

  lap('village');
  // ---- pins: the big map, a year at a time ------------------------------------------------------------------------------------------
  {
    const state = () => page.evaluate(() => {
      const { q, qa, phone } = window.__lp, sg = window.saga, st = (sg.testDoor || sg).sim.story, M = sg.furniture.map, P = M.pins, panel = q('.mappins'), cv = q('canvas.map'), k = cv.width / (sg.testDoor || sg).sim.S.N;
      const A = P.all ? st.pins('all', { gap: P.gap }) : st.pins({ year: P.year }, { gap: P.gap }), list = P.list;
      let apart = Infinity, overlap = 0; for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const dx = Math.abs(list[i].x - list[j].x) * k, dy = Math.abs(list[i].z - list[j].z) * k; apart = Math.min(apart, Math.hypot(dx, dy)); if (dx < 21 && dy < 17) overlap++; }
      const r = panel.getBoundingClientRect(), m = cv.getBoundingClientRect();
      return { big: M.ui.big, hidden: panel.hidden, year: P.year, all: P.all, gap: P.gap, span: q('.mp-years .mp-span', panel) ? q('.mp-years .mp-span', panel).textContent : '', says: q('.mp-n', panel) ? q('.mp-n', panel).textContent : '', pins: A.pins.length, clear: A.clear, same: A.clear === P.ans.clear && A.pins.map((p) => p.key).join() === P.ans.pins.map((p) => p.key).join(), shown: list.length, keys: list.map((p) => p.key), stories: list.every((p) => !!p.story && !!p.text), inYear: list.every((p) => P.all || (st.ago(p.t0).full.startsWith(`Year ${P.year},`) && st.ago(p.t1).full.startsWith(`Year ${P.year},`))), byRank: list.every((p, i) => !i || p.worth <= list[i - 1].worth), apart: +apart.toFixed(1), overlap,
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
    // a pin the record gives no spot: it stands at the fire of the one village its story is of, and says so
    const loose = await page.evaluate(() => {
      const { q, qa } = window.__lp, sg = window.saga, st = (sg.testDoor || sg).sim.story, S = (sg.testDoor || sg).sim.S, M = sg.furniture.map, P = M.pins, panel = q('.mappins'), vil = (id) => S.villages.find((v) => v.id === id);
      const out = { asked: 0, inexact: 0, bad: [], unplaced: 0, both: 0 };
      for (const sp of ['all', ...st.years().map((y) => ({ year: y.year }))]) {
        const A = st.pins(sp, { gap: P.gap }); out.asked++; out.unplaced += A.unplaced.length;
        const pinned = new Set(A.pins.map((p) => p.story.key)); out.both += A.unplaced.filter((u) => pinned.has(u.key)).length;
        for (const p of A.pins) if (!p.exact) { out.inexact++; const v = vil(p.v), w = st.where(p.story); if (!v || p.x !== v.x || p.z !== v.z || w.v !== p.v) out.bad.push([p.text.slice(0, 60), p.v, v && v.name]); }
      }
      // on the page: the first numbered pin of this year that the record gives no spot
      const p = P.list.find((x) => !x.exact); out.has = !!p;
      if (p) { P.sel = p.key; P.top = true; M.update(); M.drawMap(); const v = vil(p.v); out.village = v.name; out.spot = q('.mp-pin .mp-s', panel) ? q('.mp-pin .mp-s', panel).textContent : ''; out.place = q('.mp-w .cl-v', panel) ? q('.mp-w .cl-v', panel).textContent : ''; out.text = p.text; out.at = [p.x, p.z]; out.fire = [v.x, v.z]; P.sel = null; M.update(); M.drawMap(); }
      // the stories of this year that are of no one place: listed under the map, none of them pinned
      const A = P.ans, list = () => qa('.mp-unl > li', panel); out.unSays = q('.mp-un', panel) ? q('.mp-un', panel).textContent : ''; out.unFirst = list().length; out.unWant = A.unplaced.length;
      const all = q('[data-pin=un]', panel); out.unMore = all ? all.textContent : ''; if (all) all.click();
      out.unRows = list().map((li) => q('span', li).textContent); out.unTexts = A.unplaced.map((u) => u.text); out.unH = Math.min(...list().map((li) => li.getBoundingClientRect().height)); out.unRefs = list().every((li) => /^e\d+$/.test(li.dataset.ref || '') && sg.UI.linkable(li.dataset.ref));
      out.pinTexts = A.pins.map((x) => x.text); out.wedding = A.unplaced.find((u) => /^The Wedding of Dugar and Gwena came new to/.test(u.text)); out.wedding = out.wedding ? out.wedding.text : '';
      if (q('[data-pin=un]', panel)) q('[data-pin=un]', panel).click();
      return out;
    });
    check(`a pin the record gives no spot stands at the fire of the one village its story is of (${loose.inexact} such pins over ${loose.asked} askings: every year and all of them; ${loose.bad.length} elsewhere), and says so: "${loose.text}" at ${loose.place}, "${loose.spot}"`,
      loose.inexact > 0 && loose.bad.length === 0 && loose.has && loose.at.join() === loose.fire.join() && loose.place.includes(loose.village) && loose.spot === `The record gives this story no spot: the pin stands at the fire of ${loose.village}, whose story it is.`, JSON.stringify({ bad: loose.bad.slice(0, 3), spot: loose.spot, place: loose.place, village: loose.village }));
    check(`a story of several villages or of none takes no pin: it is listed under the map ("${loose.unSays}"), ${loose.unFirst} at first and all ${loose.unRows.length} on '${loose.unMore}', each a row to tap that opens its line; "${loose.wedding}" is among them and on no pin`,
      loose.unWant > 0 && loose.both === 0 && loose.unRows.length === loose.unWant && loose.unRows.join('|') === loose.unTexts.join('|') && loose.unFirst === Math.min(4, loose.unWant) && loose.unH >= 44 && loose.unRefs && loose.unSays === `${loose.unWant} stories of Year ${a.year} are of no one place (of several settlements, or of none) and have no pin, what mattered most first:` && !!loose.wedding && !loose.pinTexts.includes(loose.wedding), JSON.stringify({ want: loose.unWant, rows: loose.unRows.length, both: loose.both, says: loose.unSays, wedding: loose.wedding }));
    // the names give way to the pins; under a past year a name not yet given is grey, and a pin says "where ... now is"
    const lettered = () => page.evaluate(() => {
      const { q } = window.__lp, sg = window.saga, S = (sg.testDoor || sg).sim.S, M = sg.furniture.map, P = M.pins, cv = q('canvas.map'), k = cv.width / S.N, W = cv.width, H = cv.height;
      const box = (p) => { const x = Math.max(1, Math.min(W - 22, Math.round(p.x * k) - 10)), y = Math.max(1, Math.min(H - 18, Math.round(p.z * k) - 8)); return [x, y, x + 21, y + 17]; };
      const names = M.names(), boxes = P.list.map(box), hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1], rect = ([, x0, y0, w]) => [x0, y0 - 11, x0 + w, y0 + 1];
      const cut = names.filter((n) => boxes.some((b) => hit(rect(n), b))).map((n) => n[4]), crossed = []; for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) if (hit(rect(names[i]), rect(names[j]))) crossed.push(`${names[i][4]} / ${names[j][4]}`);
      const y = (sg.testDoor || sg).sim.story.years().find((x) => x.year === P.year), grey = names.filter((n) => n[5] === '#9a917f').map((n) => n[0]);
      const lateV = P.all || y.now ? [] : S.villages.filter((v) => v.founded >= y.to).map((v) => `v${v.id}`), latePl = P.all || y.now ? [] : S.places.filter((pl) => pl.t != null && pl.t >= y.to).map((pl) => `pl${pl.id}`), shown = new Set(names.map((n) => n[0]));
      return { span: P.all ? 'all years' : `Year ${P.year}`, names: names.length, villages: names.filter((n) => n[0][0] === 'v').length, wantVillages: S.villages.length, places: S.places.length, out: S.places.filter((pl) => !shown.has(`pl${pl.id}`)).map((pl) => pl.name), cut, crossed, grey, want: [...lateV, ...latePl.filter((r) => shown.has(r))], says: q('.mappins .mp-late') ? q('.mappins .mp-late').textContent : '' };
    });
    const n10 = await lettered();
    await page.evaluate(() => { const M = window.saga.furniture.map, P = M.pins; P.all = true; P.sel = null; M.update(); M.drawMap(); });
    const nAll = await lettered();
    const y1 = await page.evaluate(() => {
      const { q } = window.__lp, sg = window.saga, M = sg.furniture.map, P = M.pins, panel = q('.mappins'); P.all = false; P.year = (sg.testDoor || sg).sim.story.years()[0].year; P.sel = null; M.update(); M.drawMap();
      const p = P.list.find((x) => x.place && !x.place.named), n = P.list.find((x) => x.place && x.place.named), read = (x) => { if (!x) return ''; P.sel = x.key; P.top = true; M.update(); M.drawMap(); return q('.mp-w .cl-v', panel) ? q('.mp-w .cl-v', panel).textContent : ''; };
      const out = { late: p ? { name: p.place.name, says: read(p) } : null, named: n ? { name: n.place.name, says: read(n) } : null, notYet: P.ans.pins.filter((x) => x.place && !x.place.named).length, placed: P.ans.pins.filter((x) => x.place).length }; P.sel = null; M.update(); M.drawMap(); return out;
    });
    const n1 = await lettered();
    await page.evaluate((year) => { const M = window.saga.furniture.map, P = M.pins; P.year = year; P.sel = null; M.update(); M.drawMap(); }, a.year);
    const spans = [n10, nAll, n1];
    check(`the names on the map give way to the pins: no name lies under a pin's box or across another name (${spans.map((s) => `${s.span}: ${s.names} names, ${s.cut.length} cut, ${s.crossed.length} crossed${s.out.length ? `, ${s.out.join(' and ')} left out for want of room` : ''}`).join('; ')}), and every village is lettered`,
      spans.every((s) => s.cut.length === 0 && s.crossed.length === 0 && s.villages === s.wantVillages && s.out.length <= 3), JSON.stringify(spans.map((s) => ({ span: s.span, cut: s.cut, crossed: s.crossed.slice(0, 4), out: s.out }))));
    check(`under a past year the map says what was not yet there: in ${n1.span} the ${n1.grey.length} names given later are grey and the panel says so ("${n1.says}"); a pin at a place named later says "${y1.late ? y1.late.says : ''}" (${y1.notYet} of that year's ${y1.placed} pins at a named place); this year and all years have no grey name`,
      n1.grey.length > 0 && n1.grey.slice().sort().join() === n1.want.slice().sort().join() && /^The map shows the land as it is today: a name in grey had not yet been given at the end of Year \d+\.$/.test(n1.says) && n10.grey.length === 0 && nAll.grey.length === 0 && !n10.says && !nAll.says && !!y1.late && y1.late.says.startsWith(`where ${y1.late.name} now is`) && (!y1.named || y1.named.says.startsWith(y1.named.name)), JSON.stringify({ grey: n1.grey, want: n1.want, says: n1.says, y1 }));
    // a tap on a pin: the third by worth
    const spot = await page.evaluate(() => { const sg = window.saga, cv = document.querySelector('canvas.map'), r = cv.getBoundingClientRect(), p = sg.furniture.map.pins.list[2], N = (sg.testDoor || sg).sim.S.N; return { x: r.left + cv.clientLeft + p.x * cv.clientWidth / N, y: r.top + cv.clientTop + p.z * cv.clientHeight / N, key: p.key }; });
    await page.touchscreen.tap(spot.x + 2, spot.y - 2);
    const t = await page.evaluate(() => {
      const { q, qa, sentence, phone } = window.__lp, sg = window.saga, st = (sg.testDoor || sg).sim.story, P = sg.furniture.map.pins, panel = q('.mappins'), p = P.ans.pins.find((x) => x.key === P.sel), v = p && p.v != null ? (sg.testDoor || sg).sim.S.villages.find((x) => x.id === p.v) : null;
      const out = { sel: P.sel, no: q('.mp-pin .mp-span', panel) ? q('.mp-pin .mp-span', panel).childNodes[0].textContent : '', text: q('.mp-t', panel) ? sentence(q('.mp-t', panel)) : '', want: p ? p.text : '', place: q('.mp-w .cl-v', panel) ? q('.mp-w .cl-v', panel).textContent : '', v: v ? v.name : '', date: q('.mp-w a.ln, .mp-w time', panel) ? q('.mp-w a.ln, .mp-w time', panel).textContent : '', go: q('.mp-foot .there', panel) ? q('.mp-foot .there', panel).dataset.go : '', at: p ? `${p.x},${p.z}` : '', n: p ? p.n : 0, of: p ? p.of : 0, exact: p ? p.exact : null, spot: q('.mp-s', panel) ? q('.mp-s', panel).textContent : '', fold: q('[data-pin=lines]', panel) ? q('[data-pin=lines]', panel).textContent : '' };
      const foot = q('.mp-foot', panel).getBoundingClientRect(), box = panel.getBoundingClientRect(); out.foot = [Math.round(foot.top), Math.round(foot.bottom), Math.round(box.bottom)]; out.phone = phone('.mappins');
      if (q('[data-pin=lines]', panel)) { q('[data-pin=lines]', panel).click(); const rows = qa('.mp-lines > ol.chron > li.cl', q('.mappins')), sc = q('.mappins .mp-scroll').getBoundingClientRect(); out.linesAt = [Math.round(q('.mappins .mp-lines').getBoundingClientRect().top), Math.round(sc.top), Math.round(sc.bottom), Math.round(q('.mappins .mp-foot').getBoundingClientRect().top)]; out.lineTimes = qa('.mp-lines time', q('.mappins')).map((x) => x.textContent); out.lines = rows.reduce((k, x) => k + (+x.dataset.k || 1), 0); out.more = q('.mappins .mp-lines > button.more') ? q('.mappins .mp-lines > button.more').textContent : ''; q('.mappins [data-pin=lines]').click(); }
      return out;
    });
    phones.pins = t.phone;
    check(`a tap on a pin gives its story (${t.no}: "${t.text}"), its day (${t.date}) and its village in words (${t.place}), and 'Go there' stays in view in a foot under what scrolls${t.fold ? `; '${t.fold}' shows ${t.lines} and brings the first of them into view (${t.linesAt[0] - t.linesAt[1]} px under the top of what scrolls, the foot on none of it), their days in the pin's own form ("${t.lineTimes[0]}")` : ''}`,
      t.sel === spot.key && /^Number 3 of \d+$/.test(t.no) && t.text === t.want && t.text.length > 0 && bare.test(t.date) && (!t.v || t.place.includes(t.v)) && t.go === t.at && t.foot[1] <= t.foot[2] + 1 && (t.n > 1 ? t.linesAt[0] >= t.linesAt[1] - 1 && t.linesAt[0] < t.linesAt[2] - 40 && t.linesAt[2] <= t.linesAt[3] + 1 && t.lineTimes.length > 0 && t.lineTimes.every((x) => bare.test(x)) : true) && (t.n > 1 ? (t.fold === (t.n === 2 ? 'Show both lines' : `Show all ${t.n} lines`) && (t.lines === t.n || /more of its lines/.test(t.more))) : !t.fold) && (t.exact ? (t.n < t.of ? t.spot === `${t.n} of the story's ${t.of} lines ${t.n === 1 ? 'was' : 'were'} written here.` : true) : /^The record gives this story no spot: the pin stands at the fire/.test(t.spot)), JSON.stringify(t));
    await shot('pins');
    await page.tap('.mappins .mp-foot .there');
    const g = await page.evaluate(() => { const sg = window.saga; return { big: sg.furniture.map.ui.big, hidden: document.querySelector('.mappins').hidden, fly: sg.state.fly && { ...sg.state.fly }, focus: [sg.stage.focus.x, sg.stage.focus.z], half: (sg.testDoor || sg).sim.S.N / 2 }; });
    const [gx, gz] = t.go.split(',').map(Number), to = g.fly ? [g.fly.x, g.fly.z] : g.focus;
    check(`'Go there' on a pin takes the picture to the place (${t.go}) and folds the map away`, !g.big && g.hidden && Math.abs(to[0] - (gx - g.half)) < 1e-6 && Math.abs(to[1] - (gz - g.half)) < 1e-6, JSON.stringify(g));
  }

  lap('pins');
  // ---- grave: a tap on a grave in the picture --------------------------------------------------------------------------------------
  {
    const want = await page.evaluate((id) => { const sg = window.saga, L = (sg.testDoor || sg).sim.story.life(id), g = L.death.grave; return { id, grave: g.id, x: g.x, z: g.z }; }, who.dead);
    let tapped = null;
    for (const [dx, dz] of [[0.5, 0.5], [0.5, 0.3], [0.5, 0.7], [0.3, 0.5]]) {
      const at = await page.evaluate(async ({ want, dx, dz }) => { const sg = window.saga; await window.__lp.closeAll(); sg.focusOn(want.x + 0.5, want.z + 0.5); window.__fr(40); sg.layout(true); window.__fr(2); const [x, y] = window.__lp.screen(want.x + dx, want.z + dz), el = document.elementFromPoint(x, y); return { x, y, free: !!el && el.id === 'stage' }; }, { want, dx, dz });
      if (!at.free) continue;
      await page.touchscreen.tap(at.x, at.y);
      const top = await page.evaluate(() => { window.__fr(2); window.saga.furniture.second(); return window.saga.UI.top(); });
      tapped = { ...at, top }; if (top === `g${want.grave}`) break;
    }
    const r = await page.evaluate(async (want) => {
      const { q, qa, sec, phone, settle } = window.__lp, sg = window.saga, UI = sg.UI, st = (sg.testDoor || sg).sim.story; if (UI.top() !== `g${want.grave}`) return null; settle();
      const L = st.life(want.id), D = L.death, F = st.family(want.id), c = q('.cardpane .card2'), laid = q('.row[data-key=laid]', c), kin = sec('kin'), cause = sec('cause'), by = D.by != null ? sg.testDoor.told.resolve(`p${D.by}`).rec : null;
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

  // a grave under a tale that has changed in the telling: the card says the name in it is no longer theirs
  {
    const g = await page.evaluate(async () => {
      const { q, card } = window.__lp, sg = window.saga, UI = sg.UI, S = (sg.testDoor || sg).sim.S;
      for (const t of S.tales) {
        if (t.lost || !t.truth || t.truth.hero == null) continue;
        const gr = S.graves.find((x) => x.who === t.truth.hero), tell = gr ? sg.testDoor.told.telling(t.id, null, t.truth.hero) : null; if (!tell || !tell.other) continue;
        await card(`g${gr.id}`); const fig = q('.cardpane .card2 figure.voice');
        const said = { grave: q('.cardpane .card2 .c-head h2').textContent.trim(), name: t.truth.name, other: tell.other, caption: fig ? q('figcaption', fig).textContent : '', quote: fig ? q('blockquote', fig).textContent : '' };
        await card(`p${t.truth.hero}`); const f2 = q('.cardpane .card2 figure.voice'); said.card = f2 ? q('figcaption', f2).textContent : ''; return said;
      }
      return null;
    });
    if (!g) limit('no grave on this record lies under a tale whose telling has taken another name: the note such a grave bears is not shown');
    else check(`a grave under a tale that has changed in the telling says so in the page's own words, apart from the villagers' (${g.grave}: "${g.caption}" over ${g.quote.slice(0, 44)}…), and so does the dead person's card`,
      g.caption.endsWith(`As it is told now the name has become ${g.other}: it was ${g.name}.`) && g.quote.includes(g.other) && !g.quote.includes(g.name) && g.card === g.caption, JSON.stringify(g));
  }

  lap('grave');
  // ---- the card of today agrees with the pages one tap away: the children it counts are the family page's (a child born
  // after its father's death is on no list of his own), a child under a month is a newborn and an infant, and on a phone
  // the map made big over an open card takes the room, not what the card leaves ----
  {
    const r = await page.evaluate(async () => {
      const sg = window.saga, S = (sg.testDoor || sg).sim.S, st = (sg.testDoor || sg).sim.story, { q, card, closeAll } = window.__lp, words = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
      const late = [...S.people, ...Object.values(S.dead)].filter((p) => { const F = st.family(p.id); return F && F.children.length !== (p.kids || []).length; }), kin = [];
      for (const p of late) { await card(`p${p.id}`); const F = st.family(p.id), row = q('.cardpane .card2 details.sec[data-key="family"] summary').textContent; kin.push({ name: p.name, own: (p.kids || []).length, page: F.children.length, row, ok: row.includes(F.children.length === 1 ? 'one child' : `${words[F.children.length] || F.children.length} children`) }); }
      const young = S.people.filter((p) => p.age < 1 / 12), heads = [];
      for (const p of young) { await card(`p${p.id}`); heads.push({ name: p.name, days: Math.round(p.age * 365), role: p.role, head: q('.cardpane .card2 .c-head').textContent.replace(/\s+/g, ' ') }); }
      const who = S.people.find((p) => p.age > 20); await card(`p${who.id}`, false); sg.UI.sheet('peek'); sg.layout(true); window.__fr(2); sg.furniture.second();
      const before = sg.UI.state.stack.length; sg.furniture.map.showMap(true);
      for (let i = 0; i < 100 && sg.UI.state.stack.length; i++) await new Promise((r) => setTimeout(r, 10));
      window.__fr(2); sg.furniture.second();
      const m = q('canvas.map').getBoundingClientRect(), pn = q('.mappins').getBoundingClientRect(), map = { before, stack: sg.UI.state.stack.length, w: Math.round(m.width), panel: Math.round(pn.width), span: q('.mappins .mp-span').getBoundingClientRect().height < 40 };
      sg.furniture.map.showMap(false); await closeAll();
      return { kin, heads, map };
    });
    check(`a card counts the children the family page shows (${r.kin.map((k) => `${k.name}: ${k.own} on ${k.name}'s own list, ${k.page} on the family page, the card says "${k.row.replace(/^Family/, '').trim()}"`).join('; ')}); a child under a month is a newborn and an infant on its card (${r.heads.map((h) => `${h.name}, ${h.days} days: "${h.head.trim()}"`).join('; ')}); the map made big over an open card on a phone puts the card away and is ${r.map.w} px wide, its panel ${r.map.panel} px`,
      r.kin.length >= 1 && r.kin.every((k) => k.ok) && r.heads.length >= 1 && r.heads.every((h) => /Infant of /.test(h.head) && /· newborn/.test(h.head) && !/months/.test(h.head)) && r.map.before >= 1 && r.map.stack === 0 && r.map.w >= 300 && r.map.panel >= 300 && r.map.span, JSON.stringify(r));
  }
  lap('card');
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
    const h2 = await page.evaluate(async () => { await window.__lp.closeAll(); return (window.saga.testDoor || window.saga).sim.hash(); });
    check('reading lives, families, a village, the pins and a grave leaves sim.hash() as it was', h2 === h1 && h1 !== h0, `${h1} / ${h2} (${h0} before the twelve seconds lived at the start)`);
    const r = await rest();
    check(`with everything closed again the page asks sim.story nothing (${r.asked} questions over twelve more of the page's seconds, the world living at 1x)`, r.asked === 0 && !r.book && !r.stack && !r.map && r.lived > 0, JSON.stringify(r));
    const box = await page.evaluate(() => { const el = document.querySelector('pre[role=alert]'); return el ? el.textContent.split('\n').slice(0, 2).join(' ') : ''; });
    const e = [...errors.filter((x) => !/GL Driver/.test(x)), ...(box ? [box] : [])];
    check('no page errors', !e.length, e.join(' | ').slice(0, 300) || 'none');
  }
  await ctx.close(); lap('rest again');
  console.log(`(lives and places in ${secs(T0)} s: ${laps.join(', ')})`);

  // ---- kept: a copy before the update, the card that says so, Go back (and a second press), undo, a failed write, a copy
  // that cannot be kept, a read that gives no answer, a newer record. Two browsers of its own, beside the checks above. ----
  await keptRun;
  async function keptChecks() {
    const T1 = Date.now();
    // in the page: the store as it lies in this browser, the world's save text of a record, and the browser made to fail
    // (sessionStorage.__fail: 'copy' a copy will not go into the database; 'slow' a read is never answered)
    const TOOLS = () => {
      const P = IDBObjectStore.prototype, put0 = P.put, get0 = P.get, open0 = IDBFactory.prototype.open;
      const mode = () => { try { return sessionStorage.getItem('__fail') || ''; } catch { return ''; } };
      window.__fails = { put: 0, get: 0 };
      // ('openerr' the database answers its opening with an error; 'dead' the database's connection has died: every
      // change throws; 'full' localStorage takes no world's text: no room)
      IDBFactory.prototype.open = function (...a) { if (a[0] === 'emberwick' && mode().includes('openerr')) { const fake = {}; setTimeout(() => { if (fake.onerror) fake.onerror(); }, 20); return fake; } return open0.apply(this, a); };
      const tx0 = IDBDatabase.prototype.transaction; IDBDatabase.prototype.transaction = function () { if (this.name === 'emberwick' && mode().includes('dead') && !window.__mine) throw new DOMException('Connection to Indexed Database server lost.', 'InvalidStateError'); return tx0.apply(this, arguments); };
      const set0 = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (this === window.localStorage && mode().includes('full') && String(k).endsWith('-world')) throw new DOMException('Setting the value exceeded the quota.', 'QuotaExceededError'); return set0.apply(this, arguments); };
      P.put = function (v, k) {
        if (mode() === 'copy' && this.name === 'kept' && this.transaction.db.name === 'emberwick' && typeof k === 'string' && k.startsWith('saga-kept:')) { window.__fails.put++; const r = put0.apply(this, arguments); try { this.transaction.abort(); } catch { /* gone already */ } return r; }
        return put0.apply(this, arguments);
      };
      P.get = function () {
        if (mode() === 'slow' && this.name === 'kept' && this.transaction.db.name === 'emberwick' && window.__fails.get < 2) { window.__fails.get++; return {}; }
        return get0.apply(this, arguments);
      };
      const req = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
      window.__db = () => new Promise((ok, no) => { const o = open0.call(indexedDB, 'emberwick', 1); o.onupgradeneeded = () => o.result.createObjectStore('kept'); o.onsuccess = () => { const db = o.result, t = db.transaction; db.transaction = function () { window.__mine = true; try { return t.apply(db, arguments); } finally { window.__mine = false; } }; ok(db); }; o.onerror = () => no(o.error); });
      window.__keys = async () => { const db = await window.__db(), k = await req(db.transaction('kept').objectStore('kept').getAllKeys()); db.close(); return k; };
      window.__get = async (key) => { const db = await window.__db(), v = await req(get0.call(db.transaction('kept').objectStore('kept'), key)); db.close(); return v; };
      window.__put = async (key, v) => { const db = await window.__db(); await new Promise((ok, no) => { const tx = db.transaction('kept', 'readwrite'); put0.call(tx.objectStore('kept'), v, key); tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error); }); db.close(); };
      window.__sim = async () => { const html = await (await fetch('/saga.html')).text(), b = (html.match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1]; return import(`/demo/saga/sim.js${b}`); };
      // the save text of a record's world, and the record's own note (everything but the world)
      window.__text = async (rec) => { const { createSim } = await window.__sim(), s = createSim({ state: rec.state }); return { text: s.save(), hash: s.hash() }; };
      window.__note = (rec) => { const n = { ...rec }; delete n.state; return JSON.stringify(n, Object.keys(n).sort()); };
      // what the watcher is shown: the card that stays (its words and buttons), the first-visit coach
      window.__ui = () => { const n = document.querySelector('.keepnote'), c = document.querySelector('.coach'); return { notice: n && !n.hidden ? { id: n.dataset.id, text: n.querySelector('.cu-t').textContent, buttons: [...n.querySelectorAll('button')].map((b) => { const r = b.getBoundingClientRect(); return { label: b.textContent || b.getAttribute('aria-label') || '', w: Math.round(r.width), h: Math.round(r.height) }; }) } : null, coach: !!c && !c.hidden }; };
    };
    const open = async () => { const b = await chromium.launch(GL), kctx = await b.newContext(PHONE); await kctx.addInitScript(TOOLS); const kp = await kctx.newPage(), kerr = []; kp.on('pageerror', (e) => kerr.push(e.message)); kp.on('console', (m) => { if (m.type() === 'error') kerr.push(m.text()); }); return { b, kp, kerr }; };
    const ready = (kp, held = false) => kp.waitForFunction((held) => window.saga && window.saga.furniture && window.saga.owes && window.saga.owes().started && (held || window.saga.keeper.last > 0), held, { timeout: 180000, polling: 100 });
    // a valley as build 29 put it away: the world of ten years, paused, three days ago; no build on the record
    const plant = (kp) => kp.evaluate(async () => {
      const { createSim } = await window.__sim(), text = await (await fetch('/ch/world')).text(), sim = createSim({ state: text });
      const rec = { v: 1, at: Date.now() - 3 * 86400000, rate: 0, was: 1, away: true, held: '', snowLay: false, view: { x: 0, z: 0, zoom: 3, sel: 0, follow: false }, state: sim.S };
      const save = sim.save(), hash = sim.hash(); await window.__put('saga', rec);
      // (build 64) a world kept by an older build has its standings taken up once as it opens: the world on the screen is
      // the one put away with that done (upHash), while every record kept of it stays the one put away (hash)
      const up = createSim({ state: text }); up.takeUp(); const upSave = up.save();
      return { at: rec.at, hash, bytes: new TextEncoder().encode(save).length, upHash: up.hash(), upBytes: new TextEncoder().encode(upSave).length, note: window.__note(rec), label: sim.calendar().label };
    });
    const clock = async (kp) => { await kp.evaluate(() => { const UI = window.saga.UI; if (!UI.state.menu) UI.toggleMenu('worlds'); }); await kp.waitForSelector('.clockpane .keptc', { timeout: 20000 }); };
    const rows = (kp) => kp.evaluate(() => [...document.querySelectorAll('.clockpane .keptc .keptl li')].map((li) => { const b = li.querySelector('button'), r = b && b.getBoundingClientRect(); return { text: li.querySelector('p').textContent, button: b ? b.textContent : '', w: r ? Math.round(r.width) : 0, h: r ? Math.round(r.height) : 0 }; }));
    const press = (kp, label) => Promise.all([kp.waitForNavigation({ timeout: 180000 }), kp.evaluate((label) => [...document.querySelectorAll('.clockpane .keptc .keptl button')].find((b) => b.textContent === label).click(), label)]);
    const stored = (kp) => kp.evaluate(async () => { const sg = window.saga, recs = []; for (const m of sg.keeper.copies) { const c = await window.__get(m.key), t = await window.__text(c.rec); recs.push({ why: m.why, b: m.b, hash: t.hash, bytes: new TextEncoder().encode(t.text).length, note: window.__note(c.rec) }); } return recs; });

    // -- the first browser: the copy before the update, the card, Go back, a second press, undo --
    const chainA = async () => {
      const { b, kp, kerr } = await open();
      await kp.goto(`${origin}/lp/blank`);
      const planted = await plant(kp);
      await kp.goto(`${origin}/saga.html?look=6`); await ready(kp); const opened = Date.now();
      const first = await kp.evaluate(async () => {
        const sg = window.saga, keys = await window.__keys(), copies = sg.keeper.copies.map((m) => ({ ...m })), c = copies[0] ? await window.__get(copies[0].key) : null, live = await window.__get('saga');
        const t = c ? await window.__text(c.rec) : null, { createSim } = await window.__sim(), orig = createSim({ state: await (await fetch('/ch/world')).text() }).save();
        return { keys, copies, note: c ? window.__note(c.rec) : '', same: !!t && t.text === orig, bytes: t ? new TextEncoder().encode(t.text).length : 0, hash: t ? t.hash : '', mark: c ? c.kept : null, liveB: live ? live.b : null, build: sg.look.build, world: (sg.testDoor || sg).sim.hash(), ui: window.__ui() };
      });
      numbers.kept = { saveBytes: planted.bytes, build: first.build };
      check(`a valley put away as build 29 did (${planted.label}, no build on its record) and opened now leaves a copy of that record as it was: its note the same and its world the same save text to the byte (${first.bytes.toLocaleString('en')} bytes), marked with the day and as an earlier version's, before the page wrote its own (build ${first.liveB})`,
        first.copies.length === 1 && first.copies[0].why === 'update' && first.copies[0].b === null && first.keys.includes(first.copies[0].key) && first.note === planted.note && first.same && first.bytes === planted.bytes && first.hash === planted.hash && first.mark && first.mark.saved === planted.at && Math.abs(first.mark.at - Date.now()) < 120000 && first.liveB === first.build && first.world === planted.upHash, JSON.stringify({ keys: first.keys, copies: first.copies, liveB: first.liveB }));
      // today's valley made another: an hour lived, and put away
      const today = await kp.evaluate(async () => { const sg = window.saga; (sg.testDoor || sg).sim.stepMs(3600000); await sg.keep(); const live = await window.__get('saga'), t = await window.__text(live); return { hash: (sg.testDoor || sg).sim.hash(), kept: t.hash, bytes: new TextEncoder().encode(t.text).length, label: (sg.testDoor || sg).sim.calendar().label, note: window.__note(live) }; });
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
      // the card that says a copy was kept: still there ten seconds on, and its button leads to the copy
      await kp.waitForTimeout(Math.max(0, 10000 - (Date.now() - opened)));
      const stay = await kp.evaluate(() => window.__ui()), waited = ((Date.now() - opened) / 1000).toFixed(1);
      await kp.evaluate(() => [...document.querySelectorAll('.keepnote button')].find((x) => x.textContent === 'See what is kept').click());
      await kp.waitForSelector('.clockpane .keptc .keptl button', { timeout: 20000 }); await kp.waitForTimeout(250);
      const pane = await kp.evaluate(() => {
        const q = (s, el = document) => el.querySelector(s), box = q('.clockpane .keptc'), btn = q('.keptl button', box), r = btn.getBoundingClientRect(), pane = q('.clockpane'), h3 = [...pane.querySelectorAll('h3')].find((h) => h.nextElementSibling === box);
        const lum = (c) => { const [x, y, z] = c.match(/[\d.]+/g).slice(0, 3).map((v) => { v = +v / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * x + 0.7152 * y + 0.0722 * z; };
        const con = (el) => { let bg = 'rgb(0, 0, 0)'; for (let x = el; x; x = x.parentElement) { const c = getComputedStyle(x).backgroundColor; if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) { bg = c; break; } } const a = lum(getComputedStyle(el).color), d = lum(bg); return +((Math.max(a, d) + 0.05) / (Math.min(a, d) + 0.05)).toFixed(1); };
        return { menu: window.saga.UI.state.menu, head: h3 ? h3.textContent : '', headTop: h3 ? Math.round(h3.getBoundingClientRect().top) : -1, paneTop: Math.round(pane.getBoundingClientRect().top), paneBottom: Math.round(pane.getBoundingClientRect().bottom), text: box.textContent, item: q('.keptl li p', box).textContent, button: btn.textContent, size: [Math.round(r.width), Math.round(r.height)], wide: pane.scrollWidth - pane.clientWidth, page: document.documentElement.scrollWidth - innerWidth, contrast: Math.min(...[...box.querySelectorAll('p')].map(con)), day: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) };
      });
      const n0 = first.ui.notice, n1 = stay.notice, see = n1 ? n1.buttons.find((x) => x.label === 'See what is kept') : null;
      check(`the page says that a copy was kept on a card that stays ("${n0 ? n0.text : ''}"): still there ${waited} s after the page opened, and its 'See what is kept' (${see ? `${see.w} x ${see.h}` : 'none'} px) opens the clock at '${pane.head}' (the heading ${pane.headTop - pane.paneTop} px under the pane's top)`,
        !!n0 && n0.id === 'copied' && n0.text === 'This page has been updated. A copy of your valley as it was before is kept.' && !!n1 && n1.id === 'copied' && n1.text === n0.text && +waited >= 9.5 && !!see && see.h >= 44 && n1.buttons.every((x) => x.h >= 44 && x.w >= 44) && !!pane.menu && pane.head === 'Kept valleys' && pane.headTop >= pane.paneTop - 1 && pane.headTop < pane.paneTop + 120, JSON.stringify({ first: n0, later: n1, menu: pane.menu, headTop: pane.headTop, pane: [pane.paneTop, pane.paneBottom] }));
      check(`the clock says in plain words which valley is kept ("${pane.item}"), with '${pane.button}' (${pane.size.join(' x ')} px), what is kept and for how long, and no word of the program`,
        pane.item.startsWith(`Your valley as an earlier version of this page left it, at ${planted.label}. Kept on ${pane.day} at `) && /at \d\d:\d\d, before the update first opened it\.$/.test(pane.item) && pane.button === 'Go back' && pane.size[0] >= 120 && pane.size[1] >= 44 && /A valley is never written over without a copy of it being kept first in this browser/.test(pane.text) && /The last two copies from before updates are kept, and up to three valleys that you put aside yourself\./.test(pane.text) && /so going back can be undone\./.test(pane.text) && !/\bbuild\b/i.test(pane.text) && pane.wide <= 0 && pane.page <= 0 && pane.contrast >= 4.5, JSON.stringify(pane));
      await kp.waitForTimeout(150); await shot('kept', kp);
      // Go back
      await press(kp, 'Go back'); await ready(kp);
      const back = await kp.evaluate(async () => {
        const sg = window.saga, { createSim } = await window.__sim(), o = createSim({ state: await (await fetch('/ch/world')).text() }); o.takeUp(); const orig = o.save();
        return { world: (sg.testDoor || sg).sim.hash(), same: (sg.testDoor || sg).sim.save() === orig, bytes: new TextEncoder().encode((sg.testDoor || sg).sim.save()).length, label: (sg.testDoor || sg).sim.calendar().label, owed: sg.owes().owed, ui: window.__ui() };
      });
      back.recs = await stored(kp);
      check(`'Go back' opens the copy: the valley on the screen is the one build 29 left, its save text the same to the byte (${back.bytes.toLocaleString('en')} bytes, ${back.label}), and today's valley is put aside as a copy in its turn (${today.label}, to the byte), the copy gone back to still kept: two copies; the card says so ("${back.ui.notice ? back.ui.notice.text : ''}")`,
        back.world === planted.upHash && back.same && back.bytes === planted.upBytes && back.owed === 0 && back.recs.length === 2 && back.recs.some((x) => x.why === 'update' && x.hash === planted.hash && x.note === planted.note) && back.recs.some((x) => x.why === 'back' && x.hash === today.kept && x.b === first.build && x.bytes === today.bytes) && today.hash === today.kept && today.hash !== planted.hash && !!back.ui.notice && back.ui.notice.id === 'back' && back.ui.notice.text === 'You have gone back. The valley you left is kept too, so this can be undone.', JSON.stringify({ world: back.world, planted: planted.hash, today: today.hash, recs: back.recs.map((x) => [x.why, x.b, x.hash]), owed: back.owed, notice: back.ui.notice }));
      // a second press: the clock offers none for the valley on the screen, and the page's own way back changes nothing
      await clock(kp); await kp.waitForSelector('.clockpane .keptc .keptl li', { timeout: 20000 });
      const undo = await rows(kp);
      await Promise.all([kp.waitForNavigation({ timeout: 180000 }), kp.evaluate(() => { const sg = window.saga; sg.goBack(sg.keeper.copies.find((m) => m.why === 'update').key); })]);
      await ready(kp);
      const twice = { world: await kp.evaluate(() => (window.saga.testDoor || window.saga).sim.hash()), recs: await stored(kp) };
      const here = undo.find((u) => u.text.endsWith('This is the valley on the screen now.'));
      check(`'Go back' cannot be pressed twice: the copy on the screen has no button ("${here ? here.text : ''}"), and going back to it again at once, by the page's own function, leaves the valley you had still kept (${today.label}, the same to the byte: ${twice.recs.length} copies)`,
        !!here && here.button === '' && here.text.startsWith('Your valley as an earlier version of this page left it') && twice.world === planted.upHash && twice.recs.length === 2 && twice.recs.some((x) => x.why === 'back' && x.hash === today.kept && x.bytes === today.bytes) && twice.recs.some((x) => x.why === 'update' && x.hash === planted.hash), JSON.stringify({ undo, world: twice.world, recs: twice.recs.map((x) => [x.why, x.b, x.hash]) }));
      // undo
      await clock(kp); await kp.waitForSelector('.clockpane .keptc .keptl button', { timeout: 20000 });
      await press(kp, 'Undo going back'); await ready(kp);
      const undone = { ...(await kp.evaluate(() => { const sg = window.saga; return { world: (sg.testDoor || sg).sim.hash(), bytes: new TextEncoder().encode((sg.testDoor || sg).sim.save()).length, label: (sg.testDoor || sg).sim.calendar().label }; })), recs: await stored(kp) };
      check(`going back can be undone: the clock lists both valleys ("${undo.map((u) => `${u.text}${u.button ? ` [${u.button}]` : ''}`).join('" and "')}"), and 'Undo going back' opens today's valley again, to the byte (${undone.label}, ${undone.bytes.toLocaleString('en')} bytes); the copy from before the update is still kept`,
        undo.length === 2 && undo.some((u) => u.button === 'Undo going back' && u.h >= 44 && u.w >= 120 && u.text.startsWith(`The valley you had when you went back, at ${today.label}. Put aside on `)) && undone.world === today.hash && undone.bytes === today.bytes && undone.recs.some((x) => x.why === 'update' && x.hash === planted.hash), JSON.stringify({ undo, world: undone.world, today: today.hash, recs: undone.recs.map((x) => [x.why, x.b, x.hash]) }));
      const e = kerr.filter((x) => !/GL Driver/.test(x));
      check('no page errors while keeping, going back and undoing', !e.length, e.join(' | ').slice(0, 300) || 'none');
      await b.close();
    };

    // -- the second browser: a copy that cannot be kept, a read that gives no answer, a record a newer version wrote --
    const chainB = async () => {
      const { b, kp, kerr } = await open();
      await kp.goto(`${origin}/lp/blank`);
      const planted = await plant(kp);
      await kp.evaluate(() => sessionStorage.setItem('__fail', 'copy'));
      await kp.goto(`${origin}/saga.html?look=6`); await ready(kp, true); await kp.waitForTimeout(1600);
      const none = await kp.evaluate(async () => { const sg = window.saga; await sg.keep(); const live = await window.__get('saga'), t = await window.__text(live); return { held: sg.keeper.held, world: (sg.testDoor || sg).sim.hash(), note: window.__note(live), hash: t.hash, b: live.b === undefined ? null : live.b, copies: sg.keeper.copies.length, keys: await window.__keys(), last: sg.keeper.last, fails: window.__fails.put, ui: window.__ui(), build: sg.look.build }; });
      const nb = none.ui.notice ? none.ui.notice.buttons.map((x) => x.label) : [];
      check(`when no copy can be kept before an update (the browser refused it ${none.fails} ${none.fails === 1 ? 'time' : 'times'}), the valley is opened and nothing is written over it: after 1.6 s and a call to keep, the record lies as build 29 left it, and a card that stays says so ("${none.ui.notice ? none.ui.notice.text : ''}") with '${nb.join("' and '")}'`,
        !!none.held && none.held.why === 'nocopy' && none.world === planted.upHash && none.note === planted.note && none.hash === planted.hash && none.b === null && none.copies === 0 && none.last === 0 && none.fails >= 1 && !!none.ui.notice && none.ui.notice.id === 'nocopy' && none.ui.notice.text === 'This page has been updated, and no copy of your valley as it was could be kept first. So that your valley is not written over, nothing done now is kept.' && nb.includes('Try again') && nb.includes('Go on without a copy') && none.ui.notice.buttons.every((x) => x.h >= 44) && !none.ui.coach, JSON.stringify(none));
      await kp.evaluate(() => { sessionStorage.removeItem('__fail'); [...document.querySelectorAll('.keepnote button')].find((x) => x.textContent === 'Try again').click(); });
      await kp.waitForFunction(() => { const n = document.querySelector('.keepnote'); return n && !n.hidden && n.dataset.id === 'copied'; }, null, { timeout: 30000, polling: 100 });
      const tried = await kp.evaluate(async () => { const sg = window.saga; await sg.keep(); const live = await window.__get('saga'); return { held: sg.keeper.held, b: live.b, last: sg.keeper.last, world: (sg.testDoor || sg).sim.hash(), ui: window.__ui() }; });
      tried.recs = await stored(kp);
      check(`'Try again' keeps the copy once the browser takes it (the same to the byte), says so, and only then is the valley put away in this version's form (build ${tried.b})`,
        !tried.held && tried.recs.length === 1 && tried.recs[0].why === 'update' && tried.recs[0].hash === planted.hash && tried.recs[0].note === planted.note && tried.recs[0].bytes === planted.bytes && tried.b === none.build && tried.last > 0 && tried.ui.notice.text === 'This page has been updated. A copy of your valley as it was before is kept.', JSON.stringify({ held: tried.held, recs: tried.recs.map((x) => [x.why, x.b, x.hash]), b: tried.b, notice: tried.ui.notice }));
      // a read that gives no answer (the record read with the page away, so that nothing puts it away meanwhile)
      await kp.goto(`${origin}/lp/blank`);
      const was = await kp.evaluate(async () => { const live = await window.__get('saga'), t = await window.__text(live); sessionStorage.setItem('__fail', 'slow'); return { note: window.__note(live), hash: t.hash, keys: (await window.__keys()).join() }; });
      await kp.goto(`${origin}/saga.html?look=6`); await ready(kp, true); await kp.waitForTimeout(1600);
      const unread = await kp.evaluate(async () => { const sg = window.saga; await sg.keep(); const live = await window.__get('saga'), t = await window.__text(live); return { held: sg.keeper.held, world: (sg.testDoor || sg).sim.hash(), note: window.__note(live), hash: t.hash, keys: (await window.__keys()).join(), last: sg.keeper.last, unanswered: window.__fails.get, ui: window.__ui() }; });
      check(`a read that gives no answer (${unread.unanswered} left unanswered) ends with the valley untouched: the page shows a new valley and says so on a card that stays ("${unread.ui.notice ? unread.ui.notice.text : ''}"), with 'Try again' and no first-visit coach; after 1.6 s and a call to keep, the record and its copy lie as they were`,
        !!unread.held && unread.held.why === 'unread' && unread.unanswered >= 1 && unread.world !== was.hash && unread.note === was.note && unread.hash === was.hash && unread.keys === was.keys && unread.last === 0 && !!unread.ui.notice && unread.ui.notice.id === 'unread' && unread.ui.notice.text === 'The valley kept in this browser could not be read just now. It has not been touched. What you see is a new valley, and nothing done in it is kept.' && unread.ui.notice.buttons.some((x) => x.label === 'Try again' && x.h >= 44) && !unread.ui.coach, JSON.stringify(unread));
      // a record a newer version wrote
      await kp.goto(`${origin}/lp/blank`);
      const newer = await kp.evaluate(async () => { sessionStorage.removeItem('__fail'); const html = await (await fetch('/saga.html')).text(), build = +((html.match(/demo\/saga\.js\?b=(\d+)/) || [0, 0])[1]); const rec = await window.__get('saga'); rec.b = build + 3; rec.at = 12345; await window.__put('saga', rec); return { b: rec.b }; });
      await kp.goto(`${origin}/saga.html?look=6`); await ready(kp, true); await kp.waitForTimeout(1600);
      const held = await kp.evaluate(async () => {
        const sg = window.saga; await sg.keep(); const live = await window.__get('saga'), t = await window.__text(live), ui = window.__ui(); if (!sg.UI.state.menu) sg.UI.toggleMenu('worlds'); await new Promise((r) => setTimeout(r, 300));
        const box = document.querySelector('.clockpane .keptc');
        return { held: sg.keeper.held, b: live.b, at: live.at, hash: t.hash, world: (sg.testDoor || sg).sim.hash(), last: sg.keeper.last, text: box ? box.querySelector('p').textContent : '', button: box && box.querySelector('button') ? box.querySelector('button').textContent : '', copies: sg.keeper.copies.length, build: sg.look.build, ui };
      });
      check(`a record a newer version of the page wrote is neither opened nor written over: after 1.6 s (the page puts a world away within its first second) and a call to keep it lies as it was (the same world), the page shows another valley with no first-visit coach, and says the valley is safe ("${held.ui.notice ? held.ui.notice.text : ''}"); the clock says so too, with '${held.button}'`,
        !!held.held && held.held.why === 'newer' && held.b === newer.b && held.at === 12345 && held.hash === was.hash && held.world !== was.hash && held.last === 0 && !held.ui.coach && !!held.ui.notice && held.ui.notice.id === 'newer' && held.ui.notice.text === 'Your valley is safe. A newer version of this page saved it, and this older page has left it as it is. What you see is a new valley, and nothing done in it is kept. Load the page again to get the newer version.' && held.text === 'This browser holds a valley that a newer version of this page saved. This older page has not opened that valley and will not write over it, so nothing done here is kept. Load the page again to get the newer version.' && held.button === 'Load the page again' && !/\bbuild\b/i.test(held.text + held.ui.notice.text), JSON.stringify(held));
      const e = kerr.filter((x) => !/GL Driver/.test(x));
      check('no page errors while a copy could not be kept, a read was not answered and a newer record was held', !e.length, e.join(' | ').slice(0, 300) || 'none');
      await b.close();
    };
    // -- the third browser, a small valley (seed 7, forty hours old, put away as an older build did): what 'Go back' may
    // never lose (another world, an hour lived), a seed in the address, a copy a newer version wrote, the database
    // answering with an error, the valley kept as text (a write refused; the text later than the database's valley) --
    const chainC = async () => {
      const { b, kp, kerr } = await open();
      await kp.goto(`${origin}/lp/blank`);
      const planted = await kp.evaluate(async () => {
        const { createSim } = await window.__sim(), sim = createSim({ seed: 7 }); sim.stepMs(40 * 3600000);
        await window.__put('saga', { v: 1, at: Date.now() - 3 * 86400000, rate: 0, was: 1, away: true, held: '', snowLay: false, view: { x: 0, z: 0, zoom: 3, sel: 0, follow: false }, state: sim.S });
        const up = createSim({ state: sim.save() }); up.takeUp();             // (build 64: taken up as it opens; see plant)
        return { hash: sim.hash(), upHash: up.hash(), label: sim.calendar().label };
      });
      const see = (kp) => kp.evaluate(() => { const sg = window.saga; return { world: (sg.testDoor || sg).sim.hash(), seed: (sg.testDoor || sg).sim.S.seed, label: (sg.testDoor || sg).sim.calendar().label, url: location.search, ui: window.__ui(), held: sg.keeper.held, copies: sg.keeper.copies.map((m) => `${m.why}:${m.b}`) }; });
      const hashes = (kp) => stored(kp).then((r) => r.map((x) => `${x.why}:${x.hash}`));
      const pressRow = (kp, begins, label) => Promise.all([kp.waitForNavigation({ timeout: 180000 }), kp.evaluate(([begins, label]) => { const li = [...document.querySelectorAll('.clockpane .keptc .keptl li')].find((x) => x.querySelector('p').textContent.startsWith(begins)); [...li.querySelectorAll('button')].find((x) => x.textContent === label).click(); }, [begins, label])]);
      const UPD = 'Your valley as an earlier version of this page left it';
      // a seed in the address after an update, then 'Go back'
      await kp.goto(`${origin}/saga.html?look=6&seed=12&rate=0`); await ready(kp);
      const seeded = await see(kp);
      await clock(kp); await pressRow(kp, UPD, 'Go back'); await ready(kp);
      const home = await see(kp); await clock(kp); const homeRows = await rows(kp);
      check(`an address that names a seed (${seeded.url}) after an update shows the new valley (seed ${seeded.seed}) with the old one kept; 'Go back' then opens the kept valley (${home.label}, seed ${home.seed}) at an address without the seed (${home.url}), and the clock says of that copy, with nothing lived since, that it is the one on the screen, with no button`,
        seeded.seed === 12 && seeded.ui.notice && seeded.ui.notice.id === 'copied' && home.world === planted.upHash && !/seed=/.test(home.url) && /look=6/.test(home.url) && home.ui.notice && home.ui.notice.id === 'back' && homeRows.some((r) => r.text.startsWith(UPD) && r.text.endsWith('This is the valley on the screen now.') && !r.button), JSON.stringify({ seeded, home, homeRows }));
      // another world begun after going back, lived in, and 'Go back' pressed again: that world is kept
      await kp.evaluate(() => { document.querySelector('.clockpane .worlds input.seed').value = '12'; document.querySelector('.clockpane .worlds button[data-act="new"]').click(); });
      await kp.waitForFunction(() => (window.saga.testDoor || window.saga).sim.S.seed === 12, null, { timeout: 60000 });
      const other = await kp.evaluate(async () => { const sg = window.saga; (sg.testDoor || sg).sim.stepMs(40 * 3600000); await sg.keep(); return { world: (sg.testDoor || sg).sim.hash(), label: (sg.testDoor || sg).sim.calendar().label, ui: window.__ui() }; });
      await kp.evaluate(() => window.saga.panel.update(true)); const otherRows = await rows(kp);
      await pressRow(kp, UPD, 'Go back'); await ready(kp);
      const again = await see(kp), againH = await hashes(kp);
      check(`another world begun after going back (seed 12, ${other.label}) is not taken for the copy gone back to: the clock gives that copy its button and calls no copy the valley on the screen, the card says the valley before it is kept ("${other.ui.notice ? other.ui.notice.text : ''}"), and after 'Go back' the other world lies whole among the kept valleys`,
        other.ui.notice && other.ui.notice.id === 'aside' && other.ui.notice.text === 'You asked for a new valley. The valley you had is kept.' && otherRows.some((r) => r.text.startsWith(UPD) && r.button === 'Go back') && !otherRows.some((r) => /on the screen now/.test(r.text)) && again.world === planted.upHash && againH.includes(`back:${other.world}`), JSON.stringify({ other, otherRows, again, againH }));
      // an hour lived after going back, then 'Undo going back': that hour is kept, and the card says where the watcher is
      const hour = await kp.evaluate(async () => { const sg = window.saga; (sg.testDoor || sg).sim.stepMs(3600000); await sg.keep(); return { world: (sg.testDoor || sg).sim.hash() }; });
      await clock(kp); await kp.evaluate(() => window.saga.panel.update(true)); const hourRows = await rows(kp);
      await press(kp, 'Undo going back'); await ready(kp);
      const undone = await see(kp), undoneH = await hashes(kp);
      check(`an hour lived after going back is not dropped by 'Undo going back': the copy gone back to has its button again once anything is lived in it, the valley of that hour lies among the kept valleys, and the card says where the watcher now is ("${undone.ui.notice ? undone.ui.notice.text : ''}")`,
        hourRows.some((r) => r.text.startsWith(UPD) && r.button === 'Go back') && undone.world === other.world && undoneH.includes(`back:${hour.world}`) && undoneH.includes(`update:${planted.hash}`) && undone.ui.notice && undone.ui.notice.text === 'You are back in the valley you left. The valley you had gone back to is kept too.', JSON.stringify({ hourRows, undone, undoneH, hour }));
      // a copy a newer version of the page wrote: no button
      await kp.evaluate(async () => { const ix = await window.__get('saga-copies'), m = ix.list.find((x) => x.why === 'update'); m.b = 99; await window.__put('saga-copies', ix); });
      await kp.reload(); await ready(kp); await clock(kp);
      const newer = { rows: await rows(kp), res: await kp.evaluate(() => { const sg = window.saga; return sg.goBack(sg.keeper.copies.find((m) => m.why === 'update').key); }), world: await kp.evaluate(() => (window.saga.testDoor || window.saga).sim.hash()) };
      check('a kept valley that a newer version of the page saved has no button, the clock says why in plain words, and the page\'s own way back refuses it and changes nothing',
        newer.rows.some((r) => r.text.startsWith(UPD) && !r.button && /A newer version of this page saved it, so this older page cannot open it\./.test(r.text)) && newer.res === 'failed' && newer.world === other.world, JSON.stringify(newer));
      await kp.evaluate(async () => { const ix = await window.__get('saga-copies'), m = ix.list.find((x) => x.why === 'update'); m.b = null; await window.__put('saga-copies', ix); });
      // the database answers its opening with an error, over a kept valley (the page left first holds its keeper: since
      // build 36 the write made as a page is left lands, and these checks are of what the next page does with what lies there)
      const leave = (p) => p.evaluate(() => window.saga.keeper.hold({ why: 'test' }));
      await leave(kp);
      const keys0 = await kp.evaluate(async () => (await window.__keys()).join()), live0 = await kp.evaluate(async () => window.__note(await window.__get('saga')));
      await kp.evaluate(() => sessionStorage.setItem('__fail', 'openerr'));
      await kp.reload(); await ready(kp, true); await kp.waitForTimeout(1300);
      const err1 = await kp.evaluate(async () => { const sg = window.saga; await sg.keep(); return { held: sg.keeper.held, how: sg.keeper.how, last: sg.keeper.last, ui: window.__ui(), keys: (await window.__keys()).join(), live: window.__note(await window.__get('saga')), text: localStorage.getItem('emberwick-kept-saga') }; });
      check(`the database answering its opening with an error, over a kept valley, is not taken for nothing being kept: the page holds, says so on a card that stays ("${err1.ui.notice ? err1.ui.notice.text : ''}"), shows no first-visit coach, writes nothing anywhere, and the valley and its copies lie as they were`,
        !!err1.held && err1.held.why === 'unread' && err1.last === 0 && err1.ui.notice && err1.ui.notice.id === 'unread' && !err1.ui.coach && err1.keys === keys0 && err1.live === live0 && err1.text === null, JSON.stringify(err1));
      // the valley kept as text: the database's connection dies after the start, a write goes to localStorage; a write
      // that localStorage then refuses leaves that text whole; the next visit opens the later of the two valleys
      await kp.evaluate(() => sessionStorage.setItem('__fail', ''));
      await kp.reload(); await ready(kp);
      const text = await kp.evaluate(async () => {
        const sg = window.saga, got = () => [localStorage.getItem('emberwick-kept-saga'), localStorage.getItem('emberwick-kept-saga-world')];
        sessionStorage.setItem('__fail', 'dead'); (sg.testDoor || sg).sim.stepMs(5 * 3600000); const ok1 = await sg.keep(), t1 = got(), world = (sg.testDoor || sg).sim.hash();
        sessionStorage.setItem('__fail', 'dead,full'); (sg.testDoor || sg).sim.stepMs(5 * 3600000); const ok2 = await sg.keep(), t2 = got();
        return { ok1, ok2, world, kept: !!t1[1] && t1[0] !== null, whole: t1[0] === t2[0] && t1[1] === t2[1], chars: t1[1] ? t1[1].length : 0, at: t1[0] ? JSON.parse(t1[0]).at : 0, dbAt: (await window.__get('saga')).at };
      });
      await leave(kp); await kp.evaluate(() => sessionStorage.setItem('__fail', ''));
      await kp.reload(); await ready(kp, true);
      // (three valleys of the watcher's own are kept by now: no room for a copy of the older valley in the database)
      const full = await kp.evaluate(async () => { const sg = window.saga, world = (sg.testDoor || sg).sim.hash(), own = sg.keeper.copies.filter((m) => m.why !== 'update').length; (sg.testDoor || sg).sim.stepMs(3600000); const ok = await sg.keep(), live = await window.__get('saga'), t = await window.__text(live), note = JSON.parse(localStorage.getItem('emberwick-kept-saga')); return { world, own, ok, now: (sg.testDoor || sg).sim.hash(), live: t.hash, held: sg.keeper.held, textT: note.t, hour: (sg.testDoor || sg).sim.S.t }; });
      await leave(kp); await kp.evaluate(async () => { const ix = await window.__get('saga-copies'); ix.list = ix.list.filter((m) => m.why !== 'back'); await window.__put('saga-copies', ix); });
      await kp.reload(); await ready(kp); await kp.waitForFunction(() => window.__ui().notice, null, { timeout: 20000 });
      const later = await kp.evaluate(async () => { const sg = window.saga, live = await window.__get('saga'), t = await window.__text(live); return { world: (sg.testDoor || sg).sim.hash(), live: t.hash, ui: window.__ui(), held: sg.keeper.held }; });
      const laterH = await hashes(kp);
      check(`where the valley is kept as text: a write the database would not take goes to localStorage (${text.chars.toLocaleString('en')} characters); a write localStorage then refuses (no room) leaves the note and the text last put away as they were; the next visit opens the later of the two valleys; with ${full.own} valleys put aside already and no room for another, the older valley in the database is left as it is and the valley goes on being kept as text; with room, the older one is kept as a copy before the database's is written over ("${later.ui.notice ? later.ui.notice.text : ''}")`,
        text.ok1 === true && text.ok2 === false && text.kept && text.whole && text.at > text.dbAt && full.world === text.world && full.own === 3 && full.ok === true && !full.held && full.live === other.world && full.textT === full.hour
        && later.world === full.now && later.live === full.now && !later.held && laterH.includes(`found:${other.world}`) && later.ui.notice && later.ui.notice.id === 'found', JSON.stringify({ text, full, later, laterH }));
      // a text valley that does not say it carries on the database's valley is left where it lies, however late its date
      const plain = await kp.evaluate(async () => {
        const sg = window.saga; (sg.testDoor || sg).sim.stepMs(2 * 3600000); const ok = await sg.keep(), world = (sg.testDoor || sg).sim.hash(), note = JSON.parse(localStorage.getItem('emberwick-kept-saga')), marked = note.over != null;
        delete note.over; note.at = Date.now() + 86400000; localStorage.setItem('emberwick-kept-saga', JSON.stringify(note));
        return { ok, world, marked, text: localStorage.getItem('emberwick-kept-saga-world').length };
      });
      await leave(kp); await kp.reload(); await ready(kp);
      const plain2 = await kp.evaluate(() => ({ world: (window.saga.testDoor || window.saga).sim.hash(), text: localStorage.getItem('emberwick-kept-saga-world').length, how: window.saga.keeper.how, held: window.saga.keeper.held }));
      check('a valley as text that is not marked as carrying on the database\'s valley (an older build\'s, or one begun on a visit when the database was not there) does not open in its place, however late its date, and is left as it lies',
        plain.ok === true && plain.marked && plain2.world === plain.world && plain2.world !== later.world && plain2.text === plain.text && plain2.how === 'database' && !plain2.held, JSON.stringify({ plain, plain2 }));
      // the first visit's card waits while a card about the kept valley is up
      await kp.goto(`${origin}/saga.html?look=6&first=1&rate=0`); await ready(kp, true);
      const waits = await kp.evaluate(() => { const sg = window.saga, c = document.querySelector('.coach'), up = () => !c.hidden && getComputedStyle(c).display !== 'none'; sg.furniture.notice(null); const a = up(); sg.furniture.notice({ id: 'failing', text: 'This browser is not taking the valley just now.', acts: [] }); const b = up(); sg.furniture.notice(null); return { before: a, during: b, after: up(), on: sg.furniture.coach.on }; });
      check('the first visit\'s card waits while a card about the kept valley is up, and stands again once that card is put away', waits.before && !waits.during && waits.after && waits.on, JSON.stringify(waits));
      const e = kerr.filter((x) => !/GL Driver/.test(x));
      check('no page errors in the third browser', !e.length, e.join(' | ').slice(0, 300) || 'none');
      await b.close();
    };
    await Promise.all([chainA(), chainB(), chainC()]);
    console.log(`(the kept copy in ${secs(T1)} s, beside the rest)`);
  }

  await browser.close(); server.close();
  for (const l of limits) console.log(`LIMIT ${l}`);
  console.log(`numbers: ${JSON.stringify(numbers)}`);
  const ok = results.every(Boolean);
  console.log(`\n${results.filter(Boolean).length}/${results.length} checks passed in ${secs(T0)} s`);
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
