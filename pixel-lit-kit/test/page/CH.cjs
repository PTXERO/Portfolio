// CH, the Chronicle on stories and the return digest (build 29), on the page at a phone's size (390 x 844, touch), in
// the world of ten years (test/fixtures/saga-b24-y10.json.gz, Year 10, Autumn 49), its clock held.
//   stories  This year shows one row a story, one thing in one row: the default view (sim.story.stories('year'), weight
//            2 or more) tidied as sim.story.fold and sim.story.lesser give it, every line of it standing in exactly one
//            row, each sentence once, in stretches of time, the newest first, and inside a stretch the most worth first,
//            its lesser quarrels and travelling tales in one closing row each; seventy at a time and 'Earlier' for the rest.
//   rows     a row's first line is its date and the village it is about (its name, not only its colour), its sentence
//            spans the whole row, and its buttons stand in one row under it (a single line's beside its date).
//   unfold   'Show all N lines' ('Show both lines' of two) unfolds a story into the lines the record has, oldest first, a sentence written several
//            times shown once with how often and on which days: the lines add up to N, each number in its sentence equal
//            to the lines of that kind; one form of date in one list. A story made of stories unfolds into them. A tap on
//            the row folds it away again.
//   why      a story's 'Why?' unfolds the nearest cause of another kind in the record's own words, marked where it is an
//            old matter, each cause dated by how long before its effect it was; an outbreak's holds the true chain apart
//            from what the village says. 'Go there' flies the picture to the place and lets the sheet down.
//   words    every date reads in words ("12 days ago", "last spring to 14 days ago") with the full date in its title; under
//            a past season's heading in This year and under a year's in Eras the day itself; somebody's first mention on
//            a page says who they were then, as sim.story.gloss gives it for the hour of that line (the trade only for a
//            line since this morning or for the dead at their death; what they are today is said as today's), after a
//            byname and without an age the sentence gives; later mentions are bare.
//   digest   the catch-up card: how long went by and who was born and died, in a sentence; five numbered headlines by
//            worth, each with its date (a link to its line), its village, its sentence, 'Why?' (unfolding its why in
//            place; a why that is another headline is pointed at by number; a sickness's true cause apart from what is
//            said) and 'Go there'; then "and N smaller things" at the card's foot, in view while the card scrolls. They
//            open the Chronicle on While away, the five first. Nothing worth telling: it says so. Last, the record cut at
//            the end of the reader's week (tools/story-digest.mjs) and read as a return: there three whys are headlines.
//   phone    nothing scrolls sideways (the page, the book, its tabs, the card), every button and row is 44 px or more,
//            the text is the page's own size, and dates and notes stand out from the page (4.5 to 1 or more).
//   rest     with the books closed the page asks sim.story nothing, the world living at 1x; with the Chronicle open and
//            nothing new written it asks only the stamp; the world's hash is as it was after all of this.
//   time     how long This year takes to draw on this page (first, again, and with the CPU six times slower).
// Run: node test/page/CH.cjs        (about 30 s)
// Screenshots: test/page/out/CH-{year,unfolded,why,eras,digest,away,digest-week}-phone.png (not committed); SHOTS=<dir> copies them there.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');

const root = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'out');
const WORLD = zlib.gunzipSync(fs.readFileSync(path.join(root, 'test/fixtures/saga-b24-y10.json.gz'))).toString('utf8');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/ch/world') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(WORLD); }
  fs.readFile(path.join(root, url.replace(/\/$/, '/index.html')), (err, data) => { if (err) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(url)] || 'application/octet-stream' }); res.end(data); });
});
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const GL = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
const results = [], check = (name, pass, detail = '') => { results.push(!!pass); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}  (${detail})`); };
const T0 = Date.now(), secs = (t) => ((Date.now() - t) / 1000).toFixed(1), numbers = {};
const REL = '(?:today|yesterday|\\d+ days ago|last (?:spring|summer|autumn|winter)|last year|\\d+ years ago)', BARE = '(?:Spring|Summer|Autumn|Winter) \\d+', FULL = 'Year \\d+, (?:Spring|Summer|Autumn|Winter) \\d+';
const one = (x) => new RegExp(`^${x}(?: to ${x})?$`), anyDate = new RegExp(`^(?:${REL}(?: to ${REL})?|${BARE}(?: to ${BARE})?|${FULL}(?: to ${FULL})?)$`);
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], word = (n) => NUM[n] || String(n), Cap = (t) => t[0].toUpperCase() + t.slice(1);
// the card's first line, as the page words it, from the counts of the record
const wentBy = (lapse, born, died) => `While you were away, ${lapse} went by.${!born && !died ? '' : ` ${born === 0 ? 'Nobody was born' : born === 1 ? 'One child was born' : `${Cap(word(born))} children were born`}; ${died === 0 ? 'nobody died' : died === 1 ? 'one person died' : `${word(died)} people died`}.`}`;

// In the page: helpers the steps share. __ch.sentence(el): a row's sentence without the glosses and marks the page adds.
const HELPERS = () => {
  const sg = window.saga, UI = sg.UI, q = (s, el = document) => el.querySelector(s), qa = (s, el = document) => [...el.querySelectorAll(s)];
  const book = () => sg.testDoor.told.books().find((b) => b.id === 'chronicle');      // (the teller's book, which drew the page: its rows, through the tests' door)
  const sentence = (el) => { const c = el.cloneNode(true); for (const x of c.querySelectorAll('.gl, .going')) x.remove(); return c.textContent.trim(); };
  const closeAll = async () => { UI.closeAll(); for (let i = 0; i < 200 && (UI.state.stack.length || UI.state.book || UI.state.menu); i++) await new Promise((r) => setTimeout(r, 5)); };
  const open = async (page) => { await closeAll(); UI.openBook('chronicle', page); sg.layout(true); window.__fr(2); sg.furniture.second(); UI.sheet('full'); sg.layout(true); sg.furniture.second(); };
  // the rows of the page itself (a story unfolded into stories has rows of its own inside it, which these are not)
  const rowsOf = () => { const drawn = book().rows(); return qa('.bkbody > ol.chron > li.cl.st').map((li) => { const i = +li.dataset.s, f = q('.fold', li), m = f && f.textContent.match(/^Show (?:all (\d+)|both) lines$/), v = q('.cl-v', li);
    return { i, key: drawn[i].key, text: sentence(q('.cl-t', li)), time: q('time', li).textContent, title: q('time', li).title, place: v ? v.textContent : '', square: !!(v && q('.vc', v)), n: m ? +(m[1] || 2) : null, fold: f ? f.textContent : '', all: drawn[i].all, why: !!q('.why2', li), there: !!q('.there', li), single: !!li.dataset.e, sentW: q('.cl-t', li).getBoundingClientRect().width, rowW: li.getBoundingClientRect().width }; }); };
  // the row of the story with that key, wherever it now stands (rows unfolded inside another take numbers too)
  const rowOf = (key) => { const i = book().rows().findIndex((s) => s.key === key); return i < 0 ? null : q(`.bkbody li.cl.st[data-s="${i}"]`); };
  // the lines a story stands for: its own and those of the stories told under it, oldest first
  const linesOf = (s) => { const L = (sg.testDoor || sg).sim.story.lines(s); if (!s.under || s.bundle) return L; const has = new Set(L.map((e) => e.id)); for (const c of s.under) for (const e of linesOf(c)) if (!has.has(e.id)) { has.add(e.id); L.push(e); } return L.sort((a, b) => a.id - b.id); };
  // one stretch as the page orders it: the most worth first, then its closing rows (sim.story.lesser)
  const tidy = (list) => { const st = (sg.testDoor || sg).sim.story, a = st.lesser(list); return [...a.filter((x) => !x.last).sort(st.byWorth), ...a.filter((x) => x.last)]; };
  // nothing wider than its box: the page, the book's body, the book's tabs, the catch-up card
  const wide = () => ({ page: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth, book: q('.bkbody') ? q('.bkbody').scrollWidth - q('.bkbody').clientWidth : 0, tabs: q('.pg-tabs') && q('.pg-tabs').clientWidth ? q('.pg-tabs').scrollWidth - q('.pg-tabs').clientWidth : 0, card: q('.catchup').scrollWidth - q('.catchup').clientWidth });
  // every button, toggle and row that takes a tap, where it is shown: its height (and a button's width)
  const small = (scope) => { const out = []; for (const el of qa(`${scope} button, ${scope} label.check, ${scope} li[data-ref], ${scope} li[data-act]`)) { const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue; if (r.height < 43.5 || (el.tagName === 'BUTTON' && r.width < 43.5)) out.push(`${el.tagName.toLowerCase()}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${r.width.toFixed(0)}x${r.height.toFixed(0)}`); } return out; };
  const targets = (scope) => qa(`${scope} button, ${scope} label.check, ${scope} li[data-ref], ${scope} li[data-act]`).filter((el) => el.getBoundingClientRect().height > 0).length;
  // how far an element's text stands out from what lies behind it (the usual ratio: 4.5 to 1 is the floor for text)
  const contrast = (el) => { const cs = (x) => getComputedStyle(x), lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((x) => { x = +x / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    let bg = 'rgb(0, 0, 0)'; for (let x = el; x; x = x.parentElement) { const c = cs(x).backgroundColor; if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) { bg = c; break; } }
    const a = lum(cs(el).color), b = lum(bg); return +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(1); };
  // each cause row of a story's why: its date against its effect, from the record's own hours (s: the story)
  const dated = (box, s) => { const S = (sg.testDoor || sg).sim.S, st = (sg.testDoor || sg).sim.story, day = (t) => (sg.testDoor || sg).sim.calendar(t).day, at = [], bad = []; let n = 0;
    for (const [k, li] of qa(':scope > ol.chron > li.ev.cause[data-ref]', box).entries()) { const c = S.events.find((e) => `e${e.id}` === li.dataset.ref), d = +li.style.getPropertyValue('--d'), text = q('time', li).textContent; at[d] = c; n++;
      let eff = null, began = false;
      if (k === 0) { if (!(s.prior || (s.under || []).some((x) => x.prior))) { eff = s.t0; began = day(s.t0) !== day(s.t1); } } else eff = at[d - 1].t;
      const gap = eff == null ? null : day(eff) - day(c.t), tail = began ? ' it began' : '';
      const want = gap == null || gap < 0 || gap > 99 ? st.ago(c.t).rel : gap === 0 ? (began ? 'the day it began' : 'the same day') : gap === 1 ? `the day before${tail}` : `${gap} days before${tail}`;
      if (text !== want || q('time', li).title !== st.ago(c.t).full) bad.push(`"${text}" for "${want}"`); }
    return { n, bad }; };
  window.__ch = { q, qa, book, sentence, closeAll, open, rowsOf, rowOf, linesOf, tidy, wide, small, targets, contrast, dated };
};

(async () => {
  await new Promise((r) => server.listen(0, r));
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch(GL), ctx = await browser.newContext(PHONE);
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.address().port}/saga.html?manual=1&rate=0&look=6`);
  await page.waitForFunction(() => window.saga && window.saga.furniture, null, { timeout: 180000, polling: 100 });
  // the world of ten years bound with the page's own modules, held still; every question the page asks sim.story counted
  await page.evaluate(async () => {
    const sg = window.saga; await document.fonts.ready; sg.panel.fold();
    const b = ([...document.scripts].map((s) => s.src || s.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
    const { createSim } = await import(`./demo/saga/sim.js${b}`), text = await (await fetch('/ch/world')).text(); sg.setRate(0); sg.bind(createSim({ state: text }));
    sg.layout(true); window.__T = 5000; window.__fr = (n) => { for (let i = 0; i < n; i++) { window.__T += 100; sg.frame(window.__T); } }; window.__fr(3); sg.furniture.second();
    const st = (sg.testDoor || sg).sim.story; window.__asked = {};
    for (const k of ['stories', 'digest', 'fold', 'lesser', 'where', 'lines', 'gloss', 'ago', 'rank', 'became', 'stamp']) { const f = st[k]; window.__asked[k] = 0; st[k] = (...a) => { window.__asked[k]++; return f(...a); }; }
  });
  await page.evaluate(HELPERS);
  const shot = async (name) => { await page.screenshot({ path: path.join(OUT, `CH-${name}-phone.png`) }); if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); fs.copyFileSync(path.join(OUT, `CH-${name}-phone.png`), path.join(process.env.SHOTS, `CH-${name}-phone.png`)); } };
  // (a row by its story's key: its number on the page moves when a story above it unfolds into rows)
  const sel = async (key) => `.bkbody li.cl.st[data-s="${await page.evaluate((key) => window.__ch.book().rows().findIndex((s) => s.key === key), key)}"]`;
  const toTop = (key) => page.evaluate((key) => { const li = window.__ch.rowOf(key), body = document.querySelector('.bkbody'); body.scrollTop += li.getBoundingClientRect().top - body.getBoundingClientRect().top - 4; }, key);
  const h0 = await page.evaluate(() => (window.saga.testDoor || window.saga).sim.hash());
  console.log(`(the page ready, the world bound, in ${secs(T0)} s)`);

  // ---- rest: the books closed, the world living at 1x -----------------------------------------------------------------------
  {
    const r = await page.evaluate(async () => {
      const sg = window.saga, sum = () => Object.values(window.__asked).reduce((a, b) => a + b, 0), a = sum(), t = (sg.testDoor || sg).sim.S.t;
      sg.setRate(1); for (let i = 0; i < 12; i++) { window.__fr(10); sg.furniture.second(); } await new Promise((r) => setTimeout(r, 1200)); sg.furniture.second(); sg.setRate(0);
      return { asked: sum() - a, lived: ((sg.testDoor || sg).sim.S.t - t) * 3600, book: sg.UI.state.book, catchup: sg.ui.state().catchup };
    });
    check(`with the books closed the page asks sim.story nothing (${r.asked} questions over twelve of the page's seconds and 1.2 s of real time, the world living at 1x: ${r.lived.toFixed(0)} s of it)`, r.asked === 0 && !r.book && !r.catchup && r.lived > 0, JSON.stringify(r));
  }
  const h1 = await page.evaluate(() => (window.saga.testDoor || window.saga).sim.hash());      // (the world a little older: every check below is against this)

  // ---- stories: This year -------------------------------------------------------------------------------------------------
  {
    const r = await page.evaluate(async ([REL, BARE, FULL]) => {
      const { q, qa, open, rowsOf, book, tidy } = window.__ch, sg = window.saga, st = (sg.testDoor || sg).sim.story, cal = (t) => (sg.testDoor || sg).sim.calendar(t), now = cal();
      const t0 = performance.now(); await open('year'); const first = performance.now() - t0;
      // what the page should show, from the model: the default view folded, cut into seasons, each tidied
      const view = st.stories('year'), def = view.stories.filter((s) => s.w >= 2), by = new Map();
      for (const s of st.fold(def)) { const k = cal(s.t1).season; if (!by.has(k)) by.set(k, []); by.get(k).push(s); }
      const want = [...by].sort((a, b) => b[0] - a[0]).flatMap(([, list]) => tidy(list)).map((s) => s.text);
      const page1 = rowsOf(), heads = qa('.bkbody h3').map((h) => h.textContent), more = q('.bkbody button.more[data-act=more]'), moreText = more ? more.textContent : '';
      if (more) more.click();
      const all = rowsOf(), drawn = book().rows();
      // the order: stretches (the season of a story's latest line) the newest first; in a stretch the most worth first, its closing rows last
      const order = all.every((x, k) => { if (!k) return true; const s = drawn[x.i], p = drawn[all[k - 1].i], a = cal(s.t1).season, b = cal(p.t1).season; return a < b || (a === b && (p.last ? !!s.last : !!s.last || s.worth <= p.worth)); });
      const texts = all.map((x) => x.text), twice = texts.filter((t, i) => texts.indexOf(t) !== i), missing = want.filter((t) => !texts.includes(t)), extra = texts.filter((t) => !want.includes(t));
      // every line of the default view stands in exactly one row
      const ids = new Map(), walk = (s) => { for (const id of s.ids) ids.set(id, (ids.get(id) || 0) + 1); if (!s.bundle) for (const c of s.under || []) walk(c); }; for (const x of all) walk(drawn[x.i]);
      const lost = def.flatMap((s) => s.ids).filter((id) => ids.get(id) !== 1).length;
      // each row: its place beside its date (the record's, with the village's colour), its sentence the whole row wide
      const place = all.filter((x) => { const w = st.where(drawn[x.i]); return x.place !== w.text || x.square !== (w.v != null); }).map((x) => `${x.text.slice(0, 30)}: "${x.place}"`);
      // under a past season's heading a row gives the day itself, under this season's how long ago
      const rel = new RegExp(`^${REL}(?: to ${REL})?$`), bare = new RegExp(`^(?:${BARE}(?: to ${BARE})?|${FULL} to ${FULL})$`), dates = { past: 0, now: 0, bad: [] }; let head = '';
      for (const el of q('.bkbody').children) { if (el.tagName === 'H3') head = el.textContent; else if (el.tagName === 'OL') for (const t of qa(':scope > li.cl.st time', el)) { const cur = head === ['Spring', 'Summer', 'Autumn', 'Winter'][now.season]; if (cur) dates.now++; else dates.past++; if (!(cur ? rel : bare).test(t.textContent)) dates.bad.push(`${head}: ${t.textContent}`); } }
      const top = {}; for (const x of all.slice(0, 20)) { const k = drawn[x.i].kind; top[k] = (top[k] || 0) + 1; }
      return { first, lines: view.lines, stories: view.stories.length, def: def.length, defLines: def.reduce((n, s) => n + s.n, 0), want: want.length, page1: page1.length, all: all.length, heads, moreText, order, twice, missing, extra, lost, place, dates,
        sumAll: all.reduce((n, x) => n + x.all, 0), sameN: all.every((x) => x.n === null || x.n === x.all), folded: all.filter((x) => x.all > 1).length, foldedLines: all.filter((x) => x.all > 1).reduce((n, x) => n + x.all, 0), under: all.filter((x) => (drawn[x.i].under || []).length && !drawn[x.i].bundle).length, bundles: all.filter((x) => drawn[x.i].bundle).length,
        quarrels: all.filter((x) => drawn[x.i].kind === 'quarrel').length, topKind: Object.entries(top).sort((a, b) => b[1] - a[1])[0], narrow: all.filter((x) => x.sentW < x.rowW - 1).length, sentW: Math.round(all[0].sentW), rowW: Math.round(all[0].rowW),
        heights: all.slice(0, 30).map((x) => Math.round(q(`.bkbody li.cl.st[data-s="${x.i}"]`).getBoundingClientRect().height)), bodyH: q('.bkbody').clientHeight, top3: all.slice(0, 3).map((x) => x.text.slice(0, 60)), raw: qa('.bkbody li.cl').length - all.length };
    }, [REL, BARE, FULL]);
    const perScreen = +(r.bodyH / (r.heights.reduce((a, b) => a + b, 0) / r.heights.length)).toFixed(1);
    numbers.year = { lines: r.lines, stories: r.stories, shown: r.def, shownLines: r.defLines, rows: r.all, folded: r.folded, foldedLines: r.foldedLines, withOthersUnder: r.under, madeOfSeveral: r.bundles, quarrelRows: r.quarrels, sentencePx: r.sentW, rowPx: r.rowW, storiesAScreen: perScreen, firstOpenMs: +r.first.toFixed(1) };
    check(`This year shows stories, one thing in one row: ${r.all} rows for the ${r.defLines} lines of the default view (${r.def} stories before they are tidied; ${r.lines} lines on record this year in ${r.stories} stories), ${r.folded} of them folding ${r.foldedLines} lines, ${r.under} with others told under them, ${r.bundles} made of several; ${r.page1} at first and "${r.moreText}"`,
      r.all === r.want && !r.missing.length && !r.extra.length && r.lost === 0 && r.sumAll === r.defLines && r.sameN && r.page1 === Math.min(70, r.want) && (r.want <= 70 || r.moreText === `Earlier · ${r.want - 70} more`) && r.raw === 0 && r.all < r.def && r.def < r.defLines, JSON.stringify({ missing: r.missing.slice(0, 2), extra: r.extra.slice(0, 2), lost: r.lost, raw: r.raw, sumAll: r.sumAll }));
    check(`no sentence appears twice (${r.all} sentences), and no kind of story crowds the page (quarrels: ${r.quarrels} of ${r.all} rows; the most of one kind in the first twenty: ${r.topKind[1]} ${r.topKind[0]})`, !r.twice.length && r.quarrels * 3 <= r.all && r.topKind[1] <= 7, r.twice.slice(0, 3).join(' | ') || 'each once');
    check(`a reader can follow the order: stretches of time, the newest first (${r.heads.join(', ')}), and in each what mattered most first ("${r.top3[0]}", ...), its lesser quarrels and travelling tales in a closing row each`, r.order && r.heads.length >= 2 && r.heads.every((h) => ['Spring', 'Summer', 'Autumn', 'Winter'].includes(h)), JSON.stringify(r.heads));
    check(`a row is its date and its village, then its sentence across the whole row (${r.sentW} of ${r.rowW} px; ${perScreen} stories to a screen): every row names its place as the record has it, and under a past season's heading its date is the day itself (${r.dates.past} dates; ${r.dates.now} under this season's count back from today)`,
      !r.place.length && r.narrow === 0 && !r.dates.bad.length && r.dates.past > 10 && r.dates.now > 5, JSON.stringify({ place: r.place.slice(0, 3), narrow: r.narrow, dates: r.dates.bad.slice(0, 3) }));
  }

  // ---- words: dates and first mentions (This year, every row) -----------------------------------------------------------------
  {
    const r = await page.evaluate(() => {
      const { q, qa, book } = window.__ch, sg = window.saga, S = (sg.testDoor || sg).sim.S, st = (sg.testDoor || sg).sim.story;
      const times = qa('.bkbody li.cl time').map((t) => [t.textContent, t.title]);
      // the people each row names, in order, each with the note after them (after a byname) and the plain words that follow
      const drawn = book().rows(), seen = new Set(), bad = [], five = Math.floor((S.t - 5) / 24) * 24 + 5; let glossed = 0, first = 0, later = 0, trades = 0, todays = 0, boths = 0; const sample = [];
      for (const li of qa('.bkbody > ol.chron > li.cl.st')) {
        const s = drawn[+li.dataset.s], L = st.lines(s), e = L.find((x) => x.id === s.lead) || L[L.length - 1], P = []; let last = null, gap = '';
        for (const n of q('.cl-t', li).childNodes) {
          if (n.nodeType === 3) { gap += n.textContent; if (last) last.after += n.textContent; continue; }
          if (n.matches('a[data-ref^="p"]')) { const prev = last && gap === ' and ' ? last : null; last = { id: +n.dataset.ref.slice(1), name: n.textContent, note: null, after: '', prev, both: null, at: 0 }; P.push(last); gap = ''; continue; }
          if (n.classList.contains('gl')) { if (last) last.note = n.textContent.trim().slice(1, -1); gap = ''; continue; }
          if (n.tagName === 'A') last = null;
          gap = '';
        }
        for (const p of P) if (p.note && /^both /.test(p.note) && p.prev && p.prev.note === null) { p.both = p.prev.both = p.note; p.at = 1; }
        for (const p of P) {
          const id = p.id, note = p.both || p.note, g = st.gloss(id, e.t, e);
          if (seen.has(id)) { later++; if (note !== null) bad.push(`${p.name} glossed again`); continue; }
          if (note === null) {     // nothing said: their next plain mention says it ("X's ..."), or the line itself does (a birth), or the record has nothing
            if (/^['’]s/.test(p.after) || (e.type === 'birth' && g && g.then && g.then.role === 'Infant')) continue;
            seen.add(id); first++; if (g && g.then && (g.words || g.now)) bad.push(`${p.name}: no note, though the record says "${g.words || g.now.text}"`); continue;
          }
          seen.add(id); first++; glossed++;
          const th = g.then, known = th.leads != null || (th.role && th.role !== 'Villager'), then = /\baged \d/.test(p.after) ? (g.words || '').replace(/, aged \d+$/, '') : g.words || '';
          if (sample.length < 4 || (p.both && p.at && sample.length < 5)) sample.push(`${p.name} (${note})`);
          if (p.both) {      // two met together: what they both were then, and what each is today
            if (p.at) boths++;
            const m = /^both (of [^;]+)(?:; (.+) today)?$/.exec(p.both);
            if (!m || m[1] !== g.words) { bad.push(`${p.name}: "${p.both}" for "${g.words}"`); continue; }
            if (m[2]) { todays++; const two = m[2].split(' and '), as = g.now && !g.now.dead && g.now.village === th.village ? g.now.as : null; if (!as || !(two.length === 2 ? two[p.at] === as : `${as.replace(/^an? /, '')}s` === m[2])) bad.push(`${p.name}: "${m[2]} today" is not what they are today`); }
            continue;
          }
          // then: the record's words for the hour of the line; a trade only for a line since this morning's five or the dead at death
          if (known) { if (note !== then) bad.push(`${p.name}: "${note}" for "${then}"`); if (!['Infant', 'Child'].includes(th.role) && th.leads == null) { trades++; if (!(e.t >= five || (g.now && g.now.dead))) bad.push(`${p.name}: a trade for a line of ${st.ago(e.t).rel}`); } }
          else { const parts = note.split('; '); if (g.words && parts[0] !== then) bad.push(`${p.name}: "${note}" for "${then}"`); const now = parts[g.words ? 1 : 0]; if (now) { todays++; if (!(g.now.dead ? now === g.now.text : / today$/.test(now) && (now === g.now.text || now === `${g.now.as} today`))) bad.push(`${p.name}: "${now}" is not said as today's`); } }
        }
      }
      // (a note never stands between a name and its byname, and never repeats an age the sentence goes on to give)
      const split = qa('.bkbody .cl-t .gl').filter((x) => /^ the [A-Z]/.test(x.nextSibling ? x.nextSibling.textContent : '') || (/aged \d/.test(x.textContent) && /^[^(]*\baged \d/.test(x.nextSibling ? x.nextSibling.textContent : ''))).length;
      return { times, glossed, first, later, trades, todays, boths, split, bad: bad.slice(0, 4), sample };
    });
    const badDate = r.times.filter(([a, b]) => !anyDate.test(a) || !one(FULL).test(b)), days = r.times.filter(([a]) => /\d+ days ago/.test(a)).length, spans = r.times.filter(([a]) => / to /.test(a)).length;
    numbers.words = { dates: r.times.length, glossed: r.glossed, firstMentions: r.first, laterMentions: r.later, saidOfTwoTogether: r.boths };
    check(`every date reads in words with the full date in its title (${r.times.length} dates: ${days} in days, ${spans} from a story's first day to its last)`, r.times.length > 40 && !badDate.length && days > 5 && spans > 5, JSON.stringify(badDate.slice(0, 3)));
    check(`a first mention says who somebody was then (${r.glossed} of ${r.first} first mentions with a note, as sim.story.gloss has it for the hour of the line: ${r.sample.join('; ')}; ${r.todays} with what they are today said as today's, ${r.trades} with a trade, ${r.boths} said of two together); the ${r.later} later mentions are bare; no note splits a name from its byname or repeats an age the sentence gives`, r.glossed >= 20 && r.later >= 10 && !r.bad.length && r.split === 0, r.bad.join(' | ') || 'all true');
    await page.evaluate(() => { document.querySelector('.bkbody').scrollTop = 0; });
    await shot('year');
  }

  // ---- unfold -------------------------------------------------------------------------------------------------------------
  {
    // (the story with the most lines that unfolds in one step: sixty rows at a time)
    const pick = await page.evaluate(() => window.__ch.rowsOf().filter((x) => x.n > 1 && x.n <= 60).sort((a, b) => b.n - a.n)[0]);
    await page.tap(`${await sel(pick.key)} .fold`);
    const r = await page.evaluate((key) => {
      const { q, qa, book, sentence, rowOf, linesOf } = window.__ch, s = book().rows().find((x) => x.key === key), li = rowOf(key), box = li.nextElementSibling.classList.contains('cl-why') ? li.nextElementSibling.nextElementSibling : li.nextElementSibling;
      // the record's lines, oldest first; those that say the same sentence together, in the order of each one's first
      const rec = linesOf(s), G = [], by = new Map(); for (const e of rec) { const g = by.get(e.text); if (g) g.push(e); else { const a = [e]; by.set(e.text, a); G.push(a); } }
      const shown = qa(':scope > ol > li.cl', box).map((x) => ({ e: +x.dataset.e, k: +x.dataset.k, text: sentence(q('.cl-t', x)), time: q('time', x).textContent, note: q('.cl-n', x) ? q('.cl-n', x).textContent : '' }));
      const groups = shown.length === G.length && shown.every((x, k) => x.text === G[k][0].text && x.k === G[k].length && x.e === G[k][G[k].length - 1].id && (x.k === 1 ? !x.note : new RegExp(`^Written ${x.k === 2 ? 'twice' : `${x.k} times`}[,: ]`).test(x.note)));
      // each number the sentence states: the lines of that kind among those the rows stand for
      const ids = new Set(rec.map((e) => e.id)), counts = s.counts.map((c) => ({ as: c.as, n: c.n, what: c.what, all: !!c.all, shown: c.ids.filter((id) => ids.has(id)).length, said: s.text.includes(c.as), number: /^\d+/.test(c.as) ? parseInt(c.as, 10) : c.as === 'once' || c.as === 'one' || c.as === 'a' ? 1 : c.as === 'twice' ? 2 : null }));
      return { text: s.text, all: s.all, button: q('.fold', li).textContent, expanded: q('.fold', li).getAttribute('aria-expanded'), isBox: box.classList.contains('cl-lines'), lead: q(':scope > p', box) ? q(':scope > p', box).textContent : '', rows: shown.length, lines: shown.reduce((n, x) => n + x.k, 0), groups, order: rec.every((e, k) => !k || e.t >= rec[k - 1].t), counts, times: shown.map((x) => x.time), once: shown.filter((x) => x.k > 1).map((x) => `"${x.text}" ${x.note}`)[0] || '' };
    }, pick.key);
    const cOk = r.counts.length > 0 && r.counts.every((c) => c.said && (c.all || (c.shown === c.n && (c.number === null || c.number === c.n)))), oneForm = [REL, BARE, FULL].some((f) => r.times.every((t) => one(f).test(t)));
    numbers.unfold = { story: r.text, lines: r.lines, rows: r.rows };
    check(`a tap unfolds a story into its lines: "${r.text}" into its ${r.lines} lines, oldest first, word for word as the record has them, in ${r.rows} rows: a sentence written several times stands once with how often and when (${r.once}); "${pick.fold}" becomes "${r.button}"; "${r.lead}"`,
      r.isBox && r.lines === r.all && r.all === pick.n && r.groups && r.order && r.rows < r.lines && r.expanded === 'true' && pick.fold === (r.all === 2 ? 'Show both lines' : `Show all ${r.all} lines`) && r.button === 'Fold away' && r.lead === 'As it was written, oldest first:', JSON.stringify({ rows: r.rows, lines: r.lines, all: r.all, groups: r.groups, order: r.order }));
    check(`each number in the sentence is the count of the lines unfolded (${r.counts.map((c) => `"${c.as}": ${c.shown} ${c.what} lines`).join(', ')}), and the list keeps to one form of date ("${r.times[0]}" to "${r.times[r.times.length - 1]}")`, cOk && oneForm, JSON.stringify(r.counts));
    await toTop(pick.key);
    await shot('unfolded');
    const lay = await page.evaluate(() => ({ wide: window.__ch.wide(), small: window.__ch.small('.bkbody'), targets: window.__ch.targets('.bkbody') }));
    // a tap on the row itself (its date, clear of the names and the buttons) folds it away
    await page.tap(`${await sel(pick.key)} time`);
    const back = await page.evaluate((key) => ({ box: !!document.querySelector('.bkbody li.cl-lines'), expanded: window.__ch.rowOf(key).querySelector('.fold').getAttribute('aria-expanded'), book: window.saga.UI.state.book?.id, stack: window.saga.UI.state.stack.length }), pick.key);
    check('a tap on the row folds it away again (and opens no card)', !back.box && back.expanded === 'false' && back.book === 'chronicle' && back.stack === 0, JSON.stringify(back));
    numbers.unfoldedLayout = lay;
    // a story made of several stories (a stretch's lesser quarrels) unfolds into them, one row each
    const made = await page.evaluate(() => { const { rowsOf, book } = window.__ch, drawn = book().rows(), rows = rowsOf(), x = rows.find((x) => drawn[x.i].last && drawn[x.i].kind === 'quarrel') || rows.find((x) => drawn[x.i].bundle); return x || null; });
    if (made) {
      await page.tap(`${await sel(made.key)} .fold`);
      const b = await page.evaluate((key) => {
        const { q, qa, book, sentence, rowOf } = window.__ch, s = book().rows().find((x) => x.key === key), li = rowOf(key), box = li.nextElementSibling, rows = qa(':scope > ol > li.cl.st', box), parts = s.under.flatMap((c) => (c.bundle ? c.under : [c]));
        const pairs = s.counts.find((c) => c.per === 'pair'), fights = s.counts.find((c) => c.what === 'brawl' && !c.per);
        return { text: s.text, lead: q(':scope > p', box) ? q(':scope > p', box).textContent : '', rows: rows.length, under: s.under.length, same: rows.every((x, k) => sentence(q('.cl-t', x)) === s.under[k].text), lines: s.under.reduce((n, c) => n + c.all, 0), all: s.all, pairs: pairs ? [pairs.n, parts.length] : null, fights: fights ? [fights.n, s.all] : null, small: window.__ch.small('.bkbody'), wide: window.__ch.wide() };
      }, made.key);
      check(`a story made of several unfolds into them, one row each: "${b.text}" into ${b.rows} stories ("${made.fold}"; "${b.lead}"), their lines its ${b.all}`, made.fold === 'Show them one by one' && b.lead === 'One by one:' && b.rows === Math.min(60, b.under) && b.same && b.lines === b.all && (!b.pairs || b.pairs[0] === b.pairs[1]) && (!b.fights || b.fights[0] === b.fights[1]) && !b.small.length && b.wide.book <= 0, JSON.stringify(b).slice(0, 300));
      await page.tap(`${await sel(made.key)} .fold`);
    } else check('a story made of several unfolds into them', false, 'no such story on This year');
  }

  // ---- why and Go there -------------------------------------------------------------------------------------------------------
  {
    const picks = await page.evaluate(() => {
      const { book, rowsOf } = window.__ch, drawn = book().rows(), rows = rowsOf();
      const of = (f) => { const x = rows.find((r) => r.why && f(drawn[r.i])); return x ? x.key : null; };
      return { old: of((s) => s.why && s.why.old && s.kind !== 'quarrel' && s.kind !== 'outbreak' && s.why.said === undefined), sick: of((s) => s.kind === 'outbreak'), quarrel: of((s) => s.kind === 'quarrel' && s.why), there: (rows.find((r) => r.there) || {}).key || null,
        noWhy: rows.filter((r) => !r.why && drawn[r.i].why && drawn[r.i].why.id != null).length, whys: rows.filter((r) => r.why).length, withWhy: rows.filter((r) => drawn[r.i].why).length };
    });
    for (const k of [picks.old, picks.sick, picks.quarrel]) if (k) await page.tap(`${await sel(k)} .why2`);
    const r = await page.evaluate((picks) => {
      const { q, qa, book, sentence, rowOf, dated } = window.__ch, out = {};
      for (const k of ['old', 'sick', 'quarrel']) {
        const key = picks[k]; if (!key) { out[k] = null; continue; }
        const s = book().rows().find((x) => x.key === key), li = rowOf(key), box = li.nextElementSibling, rows = box && box.classList.contains('cl-why') ? qa('ol.chron > li.ev', box) : [], c = rows[0], y = q('.why2', li), say = q('li.ev.say', box || li);
        out[k] = { story: s.text, isBox: !!c, label: y.textContent, expanded: y.getAttribute('aria-expanded'), n: +y.dataset.n, rows: rows.length, ref: c ? c.dataset.ref || null : null, want: `e${s.why ? s.why.id : ''}`, text: c ? sentence(c.querySelector('span')) : '', wantText: s.why ? s.why.text : '', time: c && c.querySelector('time') ? c.querySelector('time').textContent : '', note: c && c.querySelector('small') ? c.querySelector('small').textContent : '', soft: !!c && c.classList.contains('soft'), far: !!c && c.classList.contains('far'), back: s.why ? s.why.back : 0,
          dated: k === 'sick' ? null : dated(box, s), sickRow: !!q('li.ev.cause.sick', box || li), unknown: q('li.ev.cause.sick > small', box || li) ? q('li.ev.cause.sick > small', box || li).textContent : '', say: say ? say.querySelector('span').textContent : '', verdict: say && say.querySelector('small') ? say.querySelector('small').textContent : '', sayApart: !!say && !q('li.ev.cause.sick', box || li).contains(say), date: s.why ? s.why.date : '' };
      }
      return out;
    }, picks);
    const o = r.old, k = r.sick, f = r.quarrel;
    numbers.why = { rowsWithWhy: picks.whys, storiesWithACauseOfAnotherKind: picks.withWhy };
    check(`'${o?.label}' unfolds the nearest cause of another kind in the record's words, and marks an old matter ("${o?.story.slice(0, 50)}": because "${o?.text}", ${o?.time}; "${o?.note}"; ${o?.rows} row${o?.rows === 1 ? '' : 's'})`,
      !!o && o.label === 'Why?' && o.isBox && o.expanded === 'true' && o.ref === o.want && o.text === o.wantText && o.rows === o.n && o.note === `An old matter, from ${o.date}.` && picks.noWhy === 0 && picks.whys >= picks.withWhy, JSON.stringify(o));
    check(`each cause is dated by how long before its effect it was, from the record's own days (${[o, f].filter(Boolean).reduce((n, x) => n + x.dated.n, 0)} causes: "${[o, f].filter(Boolean).map((x) => x.time).join('", "')}")`, [o, f].filter(Boolean).every((x) => x.dated.n >= 1 && !x.dated.bad.length), [o, f].filter(Boolean).flatMap((x) => x.dated.bad).join(' | ') || 'all as the record has them');
    check(`an outbreak's why holds its true chain apart from what the village says ("${k?.unknown}" / "${k?.say.slice(0, 60)}" / "${k?.verdict}")`, !!k && k.sickRow && / does not know this\.\)$/.test(k.unknown) && k.sayApart && /^They say: /.test(k.say) && (!k.verdict || /^They are (wrong|right)/.test(k.verdict)), JSON.stringify(k));
    check(`a quarrel's is given as what came before it, not as its cause ("${f?.story.slice(0, 46)}": "${f?.text.slice(0, 50)}"${f && f.far ? ', several fights back: what it goes back to' : ''})`, !f || (f.isBox && f.soft && f.far === f.back > 0 && f.ref === f.want && f.text === f.wantText), f ? JSON.stringify(f).slice(0, 200) : 'no quarrel with a cause of another kind this year');
    await toTop(picks.old);
    await shot('why');
    const lay = await page.evaluate(() => ({ wide: window.__ch.wide(), small: window.__ch.small('.bkbody'), targets: window.__ch.targets('.bkbody') }));
    numbers.whyLayout = lay;
    // Go there: the picture flies to the story's place, the sheet let down so that it can be seen
    const at = await page.evaluate((key) => { const s = window.__ch.book().rows().find((x) => x.key === key); return { at: s.at, half: (window.saga.testDoor || window.saga).sim.S.N / 2, label: window.__ch.rowOf(key).querySelector('.there').textContent }; }, picks.there);
    await toTop(picks.there);
    await page.tap(`${await sel(picks.there)} .there`);
    const t = await page.evaluate(({ at, half }) => { const sg = window.saga, fly = sg.state.fly && { ...sg.state.fly }; window.__fr(40); const f = sg.stage.focus; return { fly, want: { x: at.x - half, z: at.z - half }, focus: { x: f.x, z: f.z }, sheet: sg.UI.state.sheet, book: sg.UI.state.book?.id }; }, at);
    check(`'${at.label}' flies the picture to the place and lets the sheet down (to ${t.want.x.toFixed(1)}, ${t.want.z.toFixed(1)}; the sheet: ${t.sheet})`, at.label === 'Go there' && !!t.fly && Math.abs(t.fly.x - t.want.x) < 1e-6 && Math.abs(t.fly.z - t.want.z) < 1e-6 && Math.hypot(t.focus.x - t.want.x, t.focus.z - t.want.z) < 0.5 && t.sheet === 'peek' && t.book === 'chronicle', JSON.stringify(t));
  }

  // ---- Eras, Today, This season: the same rows ----------------------------------------------------------------------------------
  {
    const r = await page.evaluate(async () => {
      const { q, qa, open, rowsOf, book, wide, small, targets } = window.__ch, sg = window.saga, S = (sg.testDoor || sg).sim.S, out = {};
      for (const pg of ['today', 'season', 'eras']) {
        await open(pg); const rows = rowsOf(), texts = rows.map((x) => x.text);
        out[pg] = { rows: rows.length, heads: qa('.bkbody h3').map((h) => h.textContent), twice: texts.filter((t, i) => texts.indexOf(t) !== i).length, wide: wide(), small: small('.bkbody'), targets: targets('.bkbody'), times: rows.map((x) => x.time), narrow: rows.filter((x) => x.sentW < x.rowW - 1).length };
      }
      // Eras: a death is told once. No row is a death that came of an outbreak (it stands under the outbreak), and none is
      // the accident somebody died of (it is part of that death).
      const drawn = book().rows(), at = new Map(S.events.map((e) => [e.id, e])), killed = new Set(); for (const e of S.events) if (e.type === 'death') for (const b of e.because) { const c = at.get(b); if (c && c.type === 'accident' && c.who[0] === e.who[0]) killed.add(b); }
      const sick = new Set(['sick', 'ill', 'outbreak']);
      out.eras.deathsApart = drawn.filter((s) => { if (s.kind !== 'death') return false; const d = at.get(s.lead), c = d && d.because.length ? at.get(d.because[0]) : null; return !!c && sick.has(c.type) && drawn.some((p) => p.kind === 'outbreak' && p.ids.includes(c.id)); }).map((s) => s.text);
      out.eras.accidentsApart = drawn.filter((s) => s.kind !== 'death' && s.ids.some((id) => killed.has(id))).map((s) => s.text);
      out.eras.under = drawn.filter((s) => s.kind === 'outbreak' && (s.under || []).length).length;
      return out;
    });
    r.eras.past = r.eras.times.filter((t) => one(BARE).test(t) || new RegExp(`^${FULL} to ${FULL}$`).test(t)).length;
    await shot('eras');
    // Eras: a year shown whole from the button at its foot (seventy rows at a time, so 'Earlier' until they are all there), and back
    r.eras.whole = await page.evaluate(() => {
      const { q, rowsOf, book, tidy } = window.__ch, st = (window.saga.testDoor || window.saga).sim.story, yr = q('.bkbody button.yr'), y = +yr.dataset.year, first = yr.textContent, kept = rowsOf().filter((x) => book().rows()[x.i].year === y).length; yr.click();
      for (let k = 0, m; k < 20 && (m = q('.bkbody button.more[data-act=more]')); k++) m.click();
      const rows = rowsOf().filter((x) => book().rows()[x.i].year === y), label = q(`.bkbody button.yr[data-year="${y}"]`).textContent, rec = st.stories('all').stories.filter((s) => s.year === y && s.w >= 2);
      q(`.bkbody button.yr[data-year="${y}"]`).click();
      return { y, first, whole: rows.length, lines: rows.reduce((n, x) => n + x.all, 0), kept, want: tidy(st.rank(st.fold(rec))).length, record: rec.length, recordLines: rec.reduce((n, s) => n + s.n, 0), label, again: rowsOf().filter((x) => book().rows()[x.i].year === y).length, back: q(`.bkbody button.yr[data-year="${y}"]`).textContent };
    });
    numbers.zooms = { today: r.today.rows, season: r.season.rows, eras: r.eras.rows };
    check(`Today, This season and Eras are told the same way (${r.today.rows}, ${r.season.rows} and ${r.eras.rows} rows; This season in ${r.season.heads.join(', ')}; Eras in ${r.eras.heads.length} years, its ${r.eras.past} dates the day of that year)`,
      r.today.rows >= 1 && r.season.rows > 5 && r.eras.rows > 20 && !r.today.twice && !r.season.twice && !r.eras.twice && !r.today.narrow && !r.season.narrow && !r.eras.narrow && r.eras.heads.length >= 3 && r.eras.heads.every((h) => /^Year \d+$/.test(h)) && r.eras.past === r.eras.times.length, JSON.stringify({ today: r.today.heads, season: r.season.heads, eras: r.eras.heads }));
    check(`in Eras a death is told once: none that came of an outbreak stands beside it (${r.eras.under} outbreaks with their dead told under them), and no accident beside the death it caused`, !r.eras.deathsApart.length && !r.eras.accidentsApart.length && r.eras.under >= 1, [...r.eras.deathsApart, ...r.eras.accidentsApart].slice(0, 3).join(' | ') || 'none');
    const w = r.eras.whole;
    check(`in Eras a year keeps what mattered most (${w.kept} rows of Year ${w.y}) and unfolds whole from its foot: "${w.first}" shows ${w.whole} rows for the ${w.lines} lines of the record's default view of that year (${w.record} stories before they are tidied); "${w.label}" puts them away again`,
      w.first === `Show all of Year ${w.y}` && w.whole === w.want && w.lines === w.recordLines && w.kept < w.whole && w.again === w.kept && w.label === `Only what mattered most in Year ${w.y}` && w.back === w.first, JSON.stringify(w));
    numbers.zoomLayout = { today: { wide: r.today.wide, small: r.today.small, targets: r.today.targets }, season: { wide: r.season.wide, small: r.season.small, targets: r.season.targets }, eras: { wide: r.eras.wide, small: r.eras.small, targets: r.eras.targets } };
  }

  // ---- digest: the catch-up card ------------------------------------------------------------------------------------------------
  {
    // (the mark: the last line before the last forty days, so that there is more to tell than five things)
    const r = await page.evaluate(async () => {
      const { q, qa, closeAll, sentence, linesOf, wide, small, targets, contrast } = window.__ch, sg = window.saga, S = (sg.testDoor || sg).sim.S, st = (sg.testDoor || sg).sim.story;
      await closeAll();
      const from = S.events.filter((e) => e.t < S.t - 40 * 24).pop().id, news = S.events.filter((e) => e.id > from);
      const line = sg.furniture.catchUp({ ms: 40 * 86400000, from }), card = q('.catchup'), dg = st.digest(from, { words: 'while you were away' });
      const heads = qa('.cu-h', card).map((li, i) => { const h = dg.heads[i], d = q('a.cu-d', li), y = q('.cu-y', li), w = y && q('.cu-w', y), wl = w && q('a', w), say = y && q('.cu-say', y), there = q('.there', li), see = q('.cu-see', li), v = q('.cl-v', li), wh = st.where(h);
        return { k: q('.cu-k', li).textContent, text: sentence(q('.cu-s', li)), want: h.text, worth: h.worth, date: d.textContent, title: d.title, ref: d.dataset.ref, lead: `e${h.lead}`, place: v ? v.textContent : '', wantPlace: wh.text, button: !!q('[data-cuwhy]', li), folded: y ? y.hidden : null,
          why: wl ? wl.textContent : w ? w.textContent : null, whyRef: wl ? wl.dataset.ref : null, wantWhy: h.why && !h.whyAt ? h.why.text : null, wantWhyRef: h.why && !h.whyAt && h.why.id != null ? `e${h.why.id}` : null, see: see ? see.textContent : null, whyAt: h.whyAt || 0, holds: h.whyAt ? linesOf(dg.heads[h.whyAt - 1]).some((e) => e.id === h.why.id) || (dg.heads[h.whyAt - 1].under || []).some((c) => c.ids.includes(h.why.id)) : null,
          sick: !!h.why && !h.whyAt && (h.why.said !== undefined || h.kind === 'outbreak'), unknown: w ? /\((?:[A-Z][^()]*? does|They do) not know this\.\)/.test(w.textContent) : false, say: say ? say.textContent : null, said: h.why ? h.why.said : null, verdict: h.why && h.why.said && h.why.says !== 'none' ? (h.why.right ? 'They are right.' : 'They are wrong.') : '', sayApart: !!say && !w.contains(say), there: there ? there.dataset.go : null, thereLabel: there ? there.textContent : '', at: h.at ? `${h.at.x},${h.at.z}` : null, glosses: qa('.gl', li).map((g) => g.textContent), top: li.getBoundingClientRect().top, bottom: li.getBoundingClientRect().bottom }; });
      const more = q('.cu-more', card), foot = q('.cu-foot', card).getBoundingClientRect(), box = card.getBoundingClientRect(), all = st.stories({ since: from, words: 'while you were away' }).stories;
      return { line, shown: !card.hidden, from, news: news.length, born: news.filter((e) => e.type === 'birth').length, died: news.filter((e) => e.type === 'death').length, heads, intro: q('.cu-n', card) ? q('.cu-n', card).textContent : '', more: more ? more.textContent : '', rest: dg.rest, told: dg.stories, worthy: all.filter((s) => s.w >= 2).length, faint: all.filter((s) => s.w < 2).length,
        lines: [dg.heads.reduce((n, s) => n + s.all, 0), dg.restLines, dg.faintLines], wide: wide(), small: small('.catchup'), targets: targets('.catchup'), box: box.toJSON(), H: innerHeight, content: card.scrollHeight, room: card.clientHeight, footIn: foot.top >= box.top && foot.bottom <= box.bottom + 0.5, whole: heads.filter((h) => h.bottom <= foot.top + 0.5).length,
        contrast: { date: contrast(q('.cu-d', card)), place: q('.cl-v', card) ? contrast(q('.cl-v', card)) : null, gloss: q('.gl', card) ? contrast(q('.gl', card)) : null, intro: contrast(q('.cu-n', card)) } };
    });
    const hs = r.heads;
    numbers.digest = { lines: r.news, stories: r.worthy, rowsTidied: r.told, headlines: hs.length, smaller: r.rest, smallTalk: r.faint, withWhy: hs.filter((h) => h.button).length, whyIsAnotherHeadline: hs.filter((h) => h.whyAt).length, withThere: hs.filter((h) => h.there).length, cardContentPx: r.content, cardRoomPx: r.room, headlinesWholeOnArrival: r.whole };
    check(`coming back, the card says how long went by and who was born and died ("${r.line}"), then "${r.intro}" ${hs.length} numbered headlines by worth (${hs.map((h) => h.worth).join(', ')}), each sentence the story's, each led by its date in words, a link to its line, and its village (${hs.map((h) => h.place).join(', ')})`,
      r.shown && r.line === wentBy('40 days', r.born, r.died) && r.intro === 'The five things that mattered most:' && hs.length === 5 && hs.every((h, i) => h.k === `${i + 1}.` && h.text === h.want && h.ref === h.lead && h.place === h.wantPlace && (!i || h.worth <= hs[i - 1].worth) && one(REL).test(h.date) && new RegExp(`^${FULL}`).test(h.title)) && hs.every((h) => h.glosses.every((g) => !/ today\)$/.test(g))), JSON.stringify(hs.map((h) => [h.k, h.text.slice(0, 30), h.date, h.place])));
    check(`each headline has its why behind 'Why?' where the record gives one (${hs.filter((h) => h.button).length} of 5: "${(hs.find((h) => h.why && !h.sick) || hs.find((h) => h.why) || {}).why}"; ${hs.filter((h) => h.whyAt).length} whose why is another headline point at its number${hs.find((h) => h.see) ? `: "${hs.find((h) => h.see).see}"` : ''}), a sickness's true cause apart from what is said, and 'Go there' where it has a place (${hs.filter((h) => h.there).length} of 5)`,
      hs.every((h, i) => (h.whyAt ? h.see === `Why: see number ${h.whyAt}, ${h.whyAt < i + 1 ? 'above' : 'below'}.` && h.holds && !h.button && h.why === null : h.see === null && (h.wantWhy === null ? h.why === null && !h.button : h.button && h.folded === true && h.why === h.wantWhy && h.whyRef === h.wantWhyRef))
        && (!h.sick || (h.unknown && (h.said ? h.sayApart && h.say === `${h.said}${h.verdict ? ` ${h.verdict}` : ''}` : true))) && h.there === h.at && (!h.there || h.thereLabel === 'Go there')) && hs.some((h) => h.button) && hs.some((h) => h.there), JSON.stringify(hs.map((h) => [h.why, h.see, h.say, h.there])));
    check(`then "${r.more}": the ${r.told} rows the ${r.worthy} stories told meanwhile make, less the five (${r.news} lines: ${r.lines[0]} in the headlines, ${r.lines[1]} in the smaller things, ${r.lines[2]} of small talk left out)`, r.more === `and ${r.rest} smaller things` && r.rest === r.told - 5 && r.told <= r.worthy && r.rest > 1 && r.lines[0] + r.lines[1] + r.lines[2] === r.news, JSON.stringify({ rest: r.rest, told: r.told, worthy: r.worthy, lines: r.lines }));
    check(`the card fits the phone: inside the window (${r.box.width.toFixed(0)} px wide, ${r.box.height.toFixed(0)} of ${r.H} high), nothing sideways, every button 44 px or more (${r.targets} targets); it holds ${r.content} px in ${r.room} and scrolls within itself, ${r.whole} of the 5 headlines whole on arrival, and "${r.more}" stays in view at its foot; its dates, villages and notes stand out (${r.contrast.date}, ${r.contrast.place} and ${r.contrast.gloss} to 1)`,
      r.box.left >= 0 && r.box.right <= 390 && r.box.top >= 0 && r.box.bottom <= r.H && r.wide.page <= 0 && r.wide.card <= 0 && !r.small.length && r.footIn && r.whole >= 1 && r.contrast.date >= 4.5 && (r.contrast.place === null || r.contrast.place >= 4.5) && (r.contrast.gloss === null || r.contrast.gloss >= 4.5) && r.contrast.intro >= 4.5, JSON.stringify({ wide: r.wide, small: r.small.slice(0, 3), footIn: r.footIn, contrast: r.contrast }));
    await shot('digest');
    // Why? on a headline unfolds its why in place, the card staying; again folds it away
    const yi = hs.findIndex((h) => h.button);
    await page.tap(`.catchup .cu-h:nth-child(${yi + 1}) [data-cuwhy]`);
    const y1 = await page.evaluate((i) => { const li = document.querySelectorAll('.catchup .cu-h')[i]; return { hidden: document.querySelector('.catchup').hidden, open: !li.querySelector('.cu-y').hidden, expanded: li.querySelector('[data-cuwhy]').getAttribute('aria-expanded'), text: li.querySelector('.cu-y').textContent, small: window.__ch.small('.catchup'), wide: window.__ch.wide().card }; }, yi);
    await page.tap(`.catchup .cu-h:nth-child(${yi + 1}) [data-cuwhy]`);
    const y2 = await page.evaluate((i) => { const li = document.querySelectorAll('.catchup .cu-h')[i]; return { open: !li.querySelector('.cu-y').hidden, expanded: li.querySelector('[data-cuwhy]').getAttribute('aria-expanded') }; }, yi);
    check(`'Why?' on a headline unfolds its why in place ("${y1.text.slice(0, 70)}"), the card staying; a second tap folds it away`, !y1.hidden && y1.open && y1.expanded === 'true' && y1.text.includes(hs[yi].wantWhy) && !y1.small.length && y1.wide <= 0 && !y2.open && y2.expanded === 'false', JSON.stringify([y1, y2]).slice(0, 300));
    // Go there on a headline: its line's card, the picture flown to the place, the card put away
    const hi = hs.findIndex((h) => h.there);
    await page.evaluate((i) => document.querySelectorAll('.catchup .cu-h')[i].querySelector('.there').scrollIntoView({ block: 'center' }), hi);
    await page.tap(`.catchup .cu-h:nth-child(${hi + 1}) .there`);
    const t = await page.evaluate(async () => { const sg = window.saga; for (let i = 0; i < 100 && !sg.UI.state.stack.length; i++) await new Promise((r) => setTimeout(r, 5)); return { hidden: document.querySelector('.catchup').hidden, top: sg.ui.look, fly: sg.state.fly && { ...sg.state.fly }, half: (sg.testDoor || sg).sim.S.N / 2 }; });
    const [gx, gz] = hs[hi].there.split(',').map(Number);
    check(`'Go there' on a headline opens its line's card and flies to the place, the card put away`, t.hidden && t.top === hs[hi].lead && !!t.fly && Math.abs(t.fly.x - (gx - t.half)) < 1e-6 && Math.abs(t.fly.z - (gz - t.half)) < 1e-6, JSON.stringify(t));
    // the smaller things: the Chronicle on While away, the five first
    await page.evaluate(async (from) => { await window.__ch.closeAll(); window.saga.furniture.catchUp({ ms: 40 * 86400000, from }); }, r.from);
    await page.tap('.catchup .cu-more');
    const a = await page.evaluate(async () => {
      const { q, qa, rowsOf, wide, small, targets } = window.__ch, sg = window.saga; for (let i = 0; i < 100 && !sg.UI.state.book; i++) await new Promise((r) => setTimeout(r, 5)); sg.layout(true); sg.furniture.second(); sg.UI.sheet('full'); sg.layout(true); sg.furniture.second();
      const rows = rowsOf(), cur = q('.pg-tabs [aria-current=page]');
      return { hidden: q('.catchup').hidden, book: sg.UI.state.book, tabs: qa('.pg-tabs [data-page]').map((b) => b.textContent), names: qa('.pg-tabs [data-page]').map((b) => b.title || b.textContent), current: cur ? cur.textContent : '', rows: rows.length, texts: rows.slice(0, 5).map((x) => x.text), lead: q('.bkbody > p.muted') ? q('.bkbody > p.muted').textContent : '', wide: wide(), small: small('.bkbody'), targets: targets('.bkbody'), strip: [q('.pg-tabs').scrollWidth, q('.pg-tabs').clientWidth] };
    });
    check(`the smaller things open the Chronicle on While away: ${a.rows} rows, the five headlines first ("${a.lead}")`, a.hidden && a.book?.id === 'chronicle' && a.book.page === 'away' && a.current === 'Away' && a.rows === r.told && a.texts.join('|') === hs.map((h) => h.text).join('|') && /^Since you were last here \(.+\), what mattered most first\.$/.test(a.lead || ''), JSON.stringify({ book: a.book, rows: a.rows, tabs: a.tabs }));
    check(`with While away the tabs still fit the phone: ${a.tabs.join(', ')} (${a.strip[0]} px in ${a.strip[1]}), each with its whole name for a title (${a.names.join(', ')})`, a.tabs.join('|') === 'Today|Season|Year|Eras|Away' && a.names.join('|') === 'Today|This season|This year|Eras|While away' && a.wide.tabs <= 0, JSON.stringify(a.strip));
    numbers.tabs = { stripPx: a.strip[1], tabsPx: a.strip[0] };
    await shot('away');
    numbers.awayLayout = { wide: a.wide, small: a.small, targets: a.targets };
    // nothing worth telling: said plainly
    const none = await page.evaluate(async () => { const sg = window.saga, S = (sg.testDoor || sg).sim.S; await window.__ch.closeAll(); const line = sg.furniture.catchUp({ ms: 20 * 60000, from: S.events[S.events.length - 1].id }), card = document.querySelector('.catchup'); const out = { line, heads: card.querySelectorAll('.cu-h').length, more: !!card.querySelector('.cu-more'), text: card.querySelector('.cu-none')?.textContent, small: window.__ch.small('.catchup') }; card.querySelector('.cu-x').click(); out.hidden = card.hidden; return out; });
    check(`with nothing worth telling the card says so ("${none.line} ${none.text}")`, none.line === 'While you were away, 20 minutes went by.' && none.text === 'Nothing worth telling happened.' && none.heads === 0 && !none.more && !none.small.length && none.hidden, JSON.stringify(none));
  }

  // ---- phone: sideways, targets, text -------------------------------------------------------------------------------------------
  {
    const L = { 'This year unfolded': numbers.unfoldedLayout, 'a why open': numbers.whyLayout, Today: numbers.zoomLayout.today, 'This season': numbers.zoomLayout.season, Eras: numbers.zoomLayout.eras, 'While away': numbers.awayLayout };
    const bad = Object.entries(L).filter(([, v]) => v.wide.page > 0 || v.wide.book > 0 || v.wide.tabs > 0 || v.small.length), targets = Object.values(L).reduce((n, v) => n + v.targets, 0);
    const size = await page.evaluate(async () => { await window.__ch.open('year'); const q = (s) => document.querySelector(s), f = (s) => parseFloat(getComputedStyle(q(s)).fontSize), c = window.__ch.contrast; return { row: f('.bkbody li.cl .cl-t'), gloss: f('.bkbody .gl'), time: f('.bkbody li.cl time'), body: f('.bkbody'), contrast: { sentence: c(q('.bkbody li.cl .cl-t')), date: c(q('.bkbody li.cl time')), place: c(q('.bkbody li.cl .cl-v')), gloss: c(q('.bkbody .gl')) } }; });
    numbers.contrast = size.contrast;
    check(`at 390 px nothing scrolls sideways (the page, the book, its tabs) and every button, toggle and row is 44 px or more (${targets} targets over ${Object.keys(L).join(', ')}); a sentence, its date and a note are the page's own ${size.body} px, and the date, the village and the note stand out from the page (${size.contrast.date}, ${size.contrast.place} and ${size.contrast.gloss} to 1; the sentence ${size.contrast.sentence})`,
      !bad.length && size.row === size.body && size.gloss === size.body && size.time === size.body && size.body >= 16 && size.contrast.date >= 4.5 && size.contrast.place >= 4.5 && size.contrast.gloss >= 4.5, bad.map(([k, v]) => `${k}: ${JSON.stringify(v.wide)} ${v.small.slice(0, 3).join('; ')}`).join(' | ') || JSON.stringify(size));
    delete numbers.unfoldedLayout; delete numbers.whyLayout; delete numbers.zoomLayout; delete numbers.awayLayout;
  }

  // ---- rest: the Chronicle open, nothing new written ----------------------------------------------------------------------------
  {
    const r = await page.evaluate(async () => {
      const sg = window.saga; await window.__ch.open('year');
      const a = { ...window.__asked }; for (let i = 0; i < 5; i++) { window.__fr(10); sg.furniture.second(); }
      const d = {}; for (const k in a) d[k] = window.__asked[k] - a[k];
      return d;
    });
    const others = Object.entries(r).filter(([k, n]) => k !== 'stamp' && n).map(([k, n]) => `${k} ${n}`);
    check(`open and with nothing new written, the Chronicle asks only for the stamp (${r.stamp} times in five of the page's seconds; it is drawn again only when that changes)`, r.stamp >= 5 && !others.length, others.join(', ') || 'no other question');
  }

  // ---- time: This year drawn ----------------------------------------------------------------------------------------------------
  {
    const time = () => page.evaluate(async () => {
      const sg = window.saga, body = () => document.querySelector('.bkbody'), ms = [];
      await window.__ch.open('year');
      for (let i = 0; i < 7; i++) { const t0 = performance.now(); sg.furniture.drawBook(true); void body().offsetHeight; ms.push(performance.now() - t0); }
      return ms;
    });
    const med = (l) => { const v = l.slice().sort((a, b) => a - b); return (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2; };
    const fast = await time(), cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    const slow = await time(); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    numbers.draw = { firstOpenMs: numbers.year.firstOpenMs, againMs: +med(fast.slice(2)).toFixed(1), again6xMs: +med(slow.slice(2)).toFixed(1) };
    check(`This year is drawn in ${numbers.draw.againMs} ms on this page (its rows and their layout, median of 5): within 50 ms; ${numbers.draw.firstOpenMs} ms the first time (the book opened and the record read with it), ${numbers.draw.again6xMs} ms with the CPU six times slower`, numbers.draw.againMs <= 50, `${fast.map((x) => x.toFixed(1)).join(' ')}; 6x ${slow.map((x) => x.toFixed(1)).join(' ')}`);
  }

  // ---- the world as it was ------------------------------------------------------------------------------------------------------
  {
    const h2 = await page.evaluate(async () => { await window.__ch.closeAll(); return (window.saga.testDoor || window.saga).sim.hash(); });
    check('reading, unfolding and coming back leave sim.hash() as it was', h2 === h1 && h1 !== h0, `${h1} / ${h2} (${h0} before the twelve seconds lived at the start)`);
    const box = await page.evaluate(() => { const el = document.querySelector('pre[role=alert]'); return el ? el.textContent.split('\n').slice(0, 2).join(' ') : ''; });
    const e = [...errors.filter((x) => !/GL Driver/.test(x)), ...(box ? [box] : [])];
    check('no page errors', !e.length, e.join(' | ').slice(0, 300) || 'none');
  }

  // ---- a why that is another headline: the reader's week, read as a return --------------------------------------------------
  // (after the hash check: the record cut at the end of Year 7, Summer 43 and bound in the world's place, so that the
  // week of tools/story-digest.mjs is what somebody comes back to; in it three headlines' whys are other headlines)
  {
    const r = await page.evaluate(async () => {
      const { q, qa, linesOf, small, wide } = window.__ch, sg = window.saga, from = 2317 * 24, to = 2324 * 24;
      const b = ([...document.scripts].map((s) => s.src || s.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
      const { createSim } = await import(`./demo/saga/sim.js${b}`), w = JSON.parse(await (await fetch('/ch/world')).text());
      w.events = w.events.filter((e) => e.t < to); w.t = to - 1; sg.bind(createSim({ state: JSON.stringify(w) })); sg.layout(true); window.__fr(3); sg.furniture.second();
      const S = (sg.testDoor || sg).sim.S, st = (sg.testDoor || sg).sim.story, mark = S.events.filter((e) => e.t < from).pop().id, news = S.events.filter((e) => e.id > mark);
      const line = sg.furniture.catchUp({ ms: 7 * 86400000, from: mark }), card = q('.catchup'), dg = st.digest(mark, { words: 'while you were away' });
      const heads = qa('.cu-h', card).map((li, i) => { const h = dg.heads[i], see = q('.cu-see', li); return { whyAt: h.whyAt || 0, want: h.whyAt ? `Why: see number ${h.whyAt}, ${h.whyAt < i + 1 ? 'above' : 'below'}.` : null, see: see ? see.textContent : null, button: !!q('[data-cuwhy]', li), box: !!q('.cu-y', li), holds: h.whyAt ? linesOf(dg.heads[h.whyAt - 1]).some((e) => e.id === h.why.id) : null, why: !!h.why, text: h.text.slice(0, 44) }; });
      return { line, born: news.filter((e) => e.type === 'birth').length, died: news.filter((e) => e.type === 'death').length, heads, more: q('.cu-more', card) ? q('.cu-more', card).textContent : '', rest: dg.rest, small: small('.catchup'), wide: wide().card, content: card.scrollHeight, room: card.clientHeight };
    });
    const at = r.heads.filter((h) => h.whyAt);
    numbers.week = { headlines: r.heads.length, smaller: r.rest, whyIsAnotherHeadline: at.length, cardContentPx: r.content, cardRoomPx: r.room };
    check(`a headline whose why is another headline points at its number and does not say it twice (the week of Year 7, Summer 37 read as a return: "${r.line}"; ${at.map((h) => `"${h.text}...": "${h.see}"`).join('; ')}); "${r.more}"`,
      r.line === wentBy('7 days', r.born, r.died) && at.length >= 2 && r.heads.every((h) => (h.whyAt ? h.see === h.want && h.holds && !h.button && !h.box : h.see === null && h.button === h.why)) && r.more === `and ${r.rest} smaller things` && !r.small.length && r.wide <= 0, JSON.stringify(r.heads));
    await shot('digest-week');
    const e = errors.filter((x) => !/GL Driver/.test(x)); check('no page errors after it', !e.length, e.join(' | ').slice(0, 300) || 'none');
  }

  const failed = results.filter((x) => !x).length;
  console.log(`numbers: ${JSON.stringify(numbers)}`);
  console.log(`\n${results.length - failed}/${results.length} checks passed in ${secs(T0)} s; screenshots in ${path.relative(root, OUT)}${process.env.SHOTS ? ` and ${process.env.SHOTS}` : ''}`);
  await browser.close(); server.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
