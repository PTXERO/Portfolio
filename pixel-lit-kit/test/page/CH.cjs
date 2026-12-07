// CH, the Chronicle on stories and the return digest (build 29), on the page at a phone's size (390 x 844, touch), in
// the world of ten years (test/fixtures/saga-b24-y10.json.gz, Year 10, Autumn 49), its clock held.
//   stories  This year shows one row a story: every story of the default view (sim.story.stories('year'), weight 2 or
//            more), each sentence once, in stretches of time, the newest first, and inside a stretch the most worth first;
//            seventy at a time and 'Earlier' for the rest.
//   unfold   a tap on 'Its N lines' unfolds a story into the lines the record has, oldest first: as many as it says, each
//            number in its sentence equal to the lines of that kind shown; a tap on the row folds it away again.
//   why      a story's 'why' unfolds the nearest cause of another kind in the record's own words, flagged where it is
//            long-standing; an outbreak's holds the true chain apart from what the village says. 'There' flies the
//            picture to the place and lets the sheet down.
//   words    every date reads in words ("12 days ago", "last spring to 14 days ago") with the full date in its title, and
//            under a past year's heading in Eras the day of that year; somebody's first mention on a page says who they
//            were then, as sim.story.gloss gives it for the hour of that line (the trade only for a line since this
//            morning or for the dead at their death; what they are today is said as today's), later mentions are bare.
//   digest   the catch-up card: how long went by, five headlines by worth with their dates (links to their lines), whys
//            (a sickness's true cause apart from what is said) and There, then "and N smaller things", N the stories that
//            are left; they open the Chronicle on While away, the five first. Nothing worth telling: it says so.
//   phone    nothing scrolls sideways (the page, the book, the card), every button and row is 44 px or more, the text is
//            the page's own size.
//   rest     with the books closed the page asks sim.story nothing, the world living at 1x; with the Chronicle open and
//            nothing new written it asks only the stamp; the world's hash is as it was after all of this.
//   time     how long This year takes to draw on this page (first, again, and with the CPU six times slower).
// Run: node test/page/CH.cjs        (about 30 s)
// Screenshots: test/page/out/CH-{year,unfolded,why,eras,digest,away}-phone.png (not committed); SHOTS=<dir> copies them there.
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
const REL = '(?:today|yesterday|\\d+ days ago|last (?:spring|summer|autumn|winter)|last year|\\d+ years ago)', FULL = 'Year \\d+, (?:Spring|Summer|Autumn|Winter) \\d+';

// In the page: helpers the steps share. __ch.sentence(el): a row's sentence without the glosses and marks the page adds.
const HELPERS = () => {
  const sg = window.saga, UI = sg.UI, q = (s, el = document) => el.querySelector(s), qa = (s, el = document) => [...el.querySelectorAll(s)];
  const book = () => UI.books().find((b) => b.id === 'chronicle');
  const sentence = (el) => { const c = el.cloneNode(true); for (const x of c.querySelectorAll('.gl, .going')) x.remove(); return c.textContent.trim(); };
  const closeAll = async () => { UI.closeAll(); for (let i = 0; i < 200 && (UI.state.stack.length || UI.state.book || UI.state.menu); i++) await new Promise((r) => setTimeout(r, 5)); };
  const open = async (page) => { await closeAll(); UI.openBook('chronicle', page); sg.layout(true); window.__fr(2); sg.furniture.second(); UI.sheet('full'); sg.layout(true); sg.furniture.second(); };
  const rowsOf = () => qa('.bkbody li.cl.st').map((li) => ({ i: +li.dataset.s, text: sentence(q('.cl-t', li)), time: q('time', li).textContent, title: q('time', li).title, n: q('.fold', li) ? +(q('.fold', li).textContent.match(/(\d+) lines/) || [0, 0])[1] : 1, why: !!q('.why2', li), there: !!q('.there', li), single: !!li.dataset.e }));
  // nothing wider than its box: the page, the book's body, the catch-up card
  const wide = () => ({ page: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth, book: q('.bkbody') ? q('.bkbody').scrollWidth - q('.bkbody').clientWidth : 0, card: q('.catchup').scrollWidth - q('.catchup').clientWidth });
  // every button, toggle and row that takes a tap, where it is shown: its height (and a button's width)
  const small = (scope) => { const out = []; for (const el of qa(`${scope} button, ${scope} label.check, ${scope} li[data-ref], ${scope} li[data-act]`)) { const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue; if (r.height < 43.5 || (el.tagName === 'BUTTON' && r.width < 43.5)) out.push(`${el.tagName.toLowerCase()}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${r.width.toFixed(0)}x${r.height.toFixed(0)}`); } return out; };
  const targets = (scope) => qa(`${scope} button, ${scope} label.check, ${scope} li[data-ref], ${scope} li[data-act]`).filter((el) => el.getBoundingClientRect().height > 0).length;
  window.__ch = { q, qa, book, sentence, closeAll, open, rowsOf, wide, small, targets };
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
    const st = sg.sim.story; window.__asked = {};
    for (const k of ['stories', 'digest', 'lines', 'gloss', 'ago', 'rank', 'became', 'stamp']) { const f = st[k]; window.__asked[k] = 0; st[k] = (...a) => { window.__asked[k]++; return f(...a); }; }
  });
  await page.evaluate(HELPERS);
  const shot = async (name) => { await page.screenshot({ path: path.join(OUT, `CH-${name}-phone.png`) }); if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); fs.copyFileSync(path.join(OUT, `CH-${name}-phone.png`), path.join(process.env.SHOTS, `CH-${name}-phone.png`)); } };
  const h0 = await page.evaluate(() => window.saga.sim.hash());
  console.log(`(the page ready, the world bound, in ${secs(T0)} s)`);

  // ---- rest: the books closed, the world living at 1x -----------------------------------------------------------------------
  {
    const r = await page.evaluate(async () => {
      const sg = window.saga, sum = () => Object.values(window.__asked).reduce((a, b) => a + b, 0), a = sum(), t = sg.sim.S.t;
      sg.setRate(1); for (let i = 0; i < 12; i++) { window.__fr(10); sg.furniture.second(); } await new Promise((r) => setTimeout(r, 1200)); sg.furniture.second(); sg.setRate(0);
      return { asked: sum() - a, lived: (sg.sim.S.t - t) * 3600, book: sg.UI.state.book, catchup: sg.ui.state().catchup };
    });
    check(`with the books closed the page asks sim.story nothing (${r.asked} questions over twelve of the page's seconds and 1.2 s of real time, the world living at 1x: ${r.lived.toFixed(0)} s of it)`, r.asked === 0 && !r.book && !r.catchup && r.lived > 0, JSON.stringify(r));
  }
  const h1 = await page.evaluate(() => window.saga.sim.hash());      // (the world a little older: every check below is against this)

  // ---- stories: This year -------------------------------------------------------------------------------------------------
  {
    const r = await page.evaluate(async () => {
      const { q, qa, open, rowsOf, book } = window.__ch, sg = window.saga, st = sg.sim.story;
      const t0 = performance.now(); await open('year'); const first = performance.now() - t0;
      const view = st.stories('year'), want = view.stories.filter((s) => s.w >= 2), page1 = rowsOf(), heads = qa('.bkbody h3').map((h) => h.textContent), more = q('.bkbody button.more[data-act=more]');
      const moreText = more ? more.textContent : '';
      if (more) more.click();
      const all = rowsOf(), drawn = book().rows(), cal = (t) => sg.sim.calendar(t);
      // the order: stretches (the season of a story's latest line) the newest first, and in a stretch the most worth first
      const order = drawn.every((s, i) => !i || cal(s.t1).season < cal(drawn[i - 1].t1).season || (cal(s.t1).season === cal(drawn[i - 1].t1).season && s.worth <= drawn[i - 1].worth));
      const texts = all.map((x) => x.text), twice = texts.filter((t, i) => texts.indexOf(t) !== i);
      const missing = want.filter((s) => !texts.includes(s.text)).map((s) => s.text), extra = texts.filter((t) => !want.some((s) => s.text === t));
      return { first, lines: view.lines, stories: view.stories.length, want: want.length, wantLines: want.reduce((n, s) => n + s.n, 0), page1: page1.length, all: all.length, heads, moreText, order, twice, missing, extra,
        folded: all.filter((x) => x.n > 1).length, foldedLines: all.filter((x) => x.n > 1).reduce((n, x) => n + x.n, 0), nSum: all.reduce((n, x) => n + x.n, 0), sameN: all.every((x) => drawn[x.i].n === x.n), top: all.slice(0, 3).map((x) => x.text.slice(0, 60)),
        raw: qa('.bkbody li.cl').length - all.length };
    });
    numbers.year = { lines: r.lines, stories: r.stories, shown: r.want, shownLines: r.wantLines, folded: r.folded, foldedLines: r.foldedLines, firstOpenMs: +r.first.toFixed(1) };
    check(`This year shows stories, not lines: ${r.all} rows for the ${r.wantLines} lines of the default view (${r.lines} lines on record this year in ${r.stories} stories), ${r.folded} of them folding ${r.foldedLines} lines; ${r.page1} at first and "${r.moreText}"`,
      r.all === r.want && r.nSum === r.wantLines && r.sameN && r.page1 === Math.min(70, r.want) && (r.want <= 70 || r.moreText === `Earlier · ${r.want - 70} more`) && !r.missing.length && !r.extra.length && r.raw === 0 && r.want < r.wantLines, JSON.stringify({ missing: r.missing.slice(0, 2), extra: r.extra.slice(0, 2), raw: r.raw }));
    check(`no sentence appears twice (${r.all} sentences)`, !r.twice.length, r.twice.slice(0, 3).join(' | ') || 'each once');
    check(`a reader can follow the order: stretches of time, the newest first (${r.heads.join(', ')}), and in each what mattered most first ("${r.top[0]}", ...)`, r.order && r.heads.length >= 2 && r.heads.every((h) => ['Spring', 'Summer', 'Autumn', 'Winter'].includes(h)), JSON.stringify(r.heads));
  }

  // ---- words: dates and first mentions (This year, every row) -----------------------------------------------------------------
  {
    const r = await page.evaluate(([REL, FULL]) => {
      const { q, qa, book, sentence } = window.__ch, sg = window.saga, S = sg.sim.S, st = sg.sim.story, rel = new RegExp(`^${REL}(?: to ${REL})?$`), full = new RegExp(`^${FULL}(?: to ${FULL})?$`);
      const times = qa('.bkbody li.cl time').map((t) => [t.textContent, t.title]), badDate = times.filter(([a, b]) => !rel.test(a) || !full.test(b));
      // the first mention of each person on the page, and any later one
      const drawn = book().rows(), seen = new Set(), bad = [], five = Math.floor((S.t - 5) / 24) * 24 + 5; let glossed = 0, first = 0, later = 0, trades = 0, todays = 0; const sample = [];
      for (const li of qa('.bkbody li.cl.st')) {
        const s = drawn[+li.dataset.s], e = st.lines(s).find((x) => x.id === s.lead) || st.lines(s).pop();
        for (const a of qa('.cl-t a[data-ref^="p"]', li)) {
          const id = +a.dataset.ref.slice(1), next = a.nextElementSibling && a.nextSibling === a.nextElementSibling && a.nextElementSibling.classList.contains('gl') ? a.nextElementSibling.textContent.trim().slice(1, -1) : null;
          if (seen.has(id)) { later++; if (next !== null) bad.push(`${a.textContent} glossed again`); continue; }
          if (next === null) { if (!/^['’]s/.test(a.nextSibling?.textContent || '') && !(e.type === 'birth' && st.gloss(id, e.t, e)?.then?.role === 'Infant')) { seen.add(id); first++; const g = st.gloss(id, e.t, e); if (g && (g.words || g.now)) bad.push(`${a.textContent}: no gloss, though the record says "${g.words || g.now.text}"`); } continue; }
          seen.add(id); first++; glossed++;
          const g = st.gloss(id, e.t, e), th = g.then, known = th.leads != null || (th.role && th.role !== 'Villager');
          if (sample.length < 4) sample.push(`${a.textContent} (${next})`);
          // then: the record's words for the hour of the line; a trade only for a line since this morning's five or the dead at death
          if (known) { if (next !== g.words) bad.push(`${a.textContent}: "${next}" for "${g.words}"`); if (!['Infant', 'Child'].includes(th.role) && th.leads == null) { trades++; if (!(e.t >= five || (g.now && g.now.dead))) bad.push(`${a.textContent}: a trade for a line of ${st.ago(e.t).rel}`); } }
          else { const parts = next.split('; '); if (g.words && parts[0] !== g.words) bad.push(`${a.textContent}: "${next}" for "${g.words}"`); const now = parts[g.words ? 1 : 0]; if (now) { todays++; if (!(g.now.dead ? now === g.now.text : / today$/.test(now) && (now === g.now.text || now === `${g.now.as} today`))) bad.push(`${a.textContent}: "${now}" is not said as today's`); } }
        }
      }
      return { times: times.length, badDate: badDate.slice(0, 3), days: times.filter(([a]) => /\d+ days ago/.test(a)).length, spans: times.filter(([a]) => / to /.test(a)).length, glossed, first, later, trades, todays, bad: bad.slice(0, 4), sample, size: parseFloat(getComputedStyle(q('.bkbody li.cl .cl-t')).fontSize), base: parseFloat(getComputedStyle(q('.bkbody')).fontSize) };
    }, [REL, FULL]);
    numbers.words = { dates: r.times, glossed: r.glossed, firstMentions: r.first, laterMentions: r.later };
    check(`every date reads in words with the full date in its title (${r.times} dates: ${r.days} in days, ${r.spans} from a story's first day to its last)`, r.times > 50 && !r.badDate.length && r.days > 5 && r.spans > 5, JSON.stringify(r.badDate));
    check(`a first mention says who somebody was then (${r.glossed} of ${r.first} first mentions glossed, as sim.story.gloss has it for the hour of the line: ${r.sample.join('; ')}; ${r.todays} with what they are today said as today's, ${r.trades} with a trade); the ${r.later} later mentions are bare`, r.glossed >= 20 && r.later >= 20 && !r.bad.length, r.bad.join(' | ') || 'all true');
    await page.evaluate(() => { document.querySelector('.bkbody').scrollTop = 0; });
    await shot('year');
  }

  // ---- unfold -------------------------------------------------------------------------------------------------------------
  {
    // (the story with the most lines that unfolds in one step: sixty at a time)
    const pick = await page.evaluate(() => { const rows = window.__ch.rowsOf().filter((x) => x.n > 1 && x.n <= 60).sort((a, b) => b.n - a.n); return rows[0]; });
    await page.tap(`.bkbody li.cl.st[data-s="${pick.i}"] .fold`);
    const r = await page.evaluate((i) => {
      const { q, qa, book, sentence } = window.__ch, sg = window.saga, st = sg.sim.story, s = book().rows()[i], li = q(`.bkbody li.cl.st[data-s="${i}"]`), box = li.nextElementSibling.classList.contains('cl-why') ? li.nextElementSibling.nextElementSibling : li.nextElementSibling;
      const lines = qa(':scope > ol > li.cl', box), ids = lines.map((x) => +x.dataset.e), rec = st.lines(s);
      // each number the sentence states: the lines of that kind among those shown
      const counts = s.counts.map((c) => ({ as: c.as, n: c.n, what: c.what, all: !!c.all, shown: c.ids.filter((id) => ids.includes(id)).length, said: s.text.includes(c.as), number: /^\d+/.test(c.as) ? parseInt(c.as, 10) : c.as === 'once' || c.as === 'one' || c.as === 'a' ? 1 : c.as === 'twice' ? 2 : null }));
      return { text: s.text, n: s.n, button: q('.fold', li).textContent, expanded: q('.fold', li).getAttribute('aria-expanded'), isBox: box.classList.contains('cl-lines'), lead: q(':scope > p', box)?.textContent, shown: lines.length, order: ids.join() === s.ids.join() && ids.every((id, k) => !k || rec[k].t >= rec[k - 1].t),
        words: lines.every((x, k) => sentence(q('.cl-t', x)) === rec[k].text), counts, times: lines.map((x) => q('time', x).textContent).slice(0, 2) };
    }, pick.i);
    const cOk = r.counts.length > 0 && r.counts.every((c) => c.said && (c.all || (c.shown === c.n && (c.number === null || c.number === c.n))));
    numbers.unfold = { story: r.text, lines: r.shown };
    check(`a tap unfolds a story into its lines: "${r.text}" into ${r.shown} lines, oldest first, word for word as the record has them ("${r.button}"; "${r.lead}")`, r.isBox && r.shown === r.n && r.n === pick.n && r.order && r.words && r.expanded === 'true' && new RegExp(`^Its ${r.n} lines`).test(r.lead || ''), JSON.stringify({ shown: r.shown, n: r.n, order: r.order, words: r.words }));
    check(`each number in the sentence is the count of the lines shown (${r.counts.map((c) => `"${c.as}": ${c.shown} ${c.what} lines`).join(', ')})`, cOk, JSON.stringify(r.counts));
    await page.evaluate((i) => { const li = document.querySelector(`.bkbody li.cl.st[data-s="${i}"]`); document.querySelector('.bkbody').scrollTop += li.getBoundingClientRect().top - document.querySelector('.bkbody').getBoundingClientRect().top - 4; }, pick.i);
    await shot('unfolded');
    const lay = await page.evaluate(() => ({ wide: window.__ch.wide(), small: window.__ch.small('.bkbody'), targets: window.__ch.targets('.bkbody') }));
    // a tap on the row itself (its date, clear of the names and the buttons) folds it away
    await page.tap(`.bkbody li.cl.st[data-s="${pick.i}"] time`);
    const back = await page.evaluate((i) => ({ box: !!document.querySelector('.bkbody li.cl-lines'), expanded: document.querySelector(`.bkbody li.cl.st[data-s="${i}"] .fold`).getAttribute('aria-expanded'), book: window.saga.UI.state.book?.id, stack: window.saga.UI.state.stack.length }), pick.i);
    check('a tap on the row folds it away again (and opens no card)', !back.box && back.expanded === 'false' && back.book === 'chronicle' && back.stack === 0, JSON.stringify(back));
    numbers.unfoldedLayout = lay;
  }

  // ---- why and There --------------------------------------------------------------------------------------------------------
  {
    const picks = await page.evaluate(() => {
      const { book, rowsOf } = window.__ch, drawn = book().rows(), rows = rowsOf();
      const of = (f) => { const x = rows.find((r) => r.why && f(drawn[r.i])); return x ? x.i : -1; };
      return { old: of((s) => s.why && s.why.old && s.kind !== 'quarrel' && s.kind !== 'outbreak' && s.why.said === undefined), sick: of((s) => s.kind === 'outbreak'), quarrel: of((s) => s.kind === 'quarrel' && s.why), noWhy: rows.filter((r) => !r.why && drawn[r.i].why).length, whys: rows.filter((r) => r.why).length, withWhy: rows.filter((r) => drawn[r.i].why).length };
    });
    for (const i of [picks.old, picks.sick, picks.quarrel]) if (i >= 0) await page.tap(`.bkbody li.cl.st[data-s="${i}"] .why2`);
    const r = await page.evaluate((picks) => {
      const { q, qa, book, sentence } = window.__ch, drawn = book().rows(), out = {};
      for (const k of ['old', 'sick', 'quarrel']) {
        const i = picks[k]; if (i < 0) { out[k] = null; continue; }
        const s = drawn[i], li = q(`.bkbody li.cl.st[data-s="${i}"]`), box = li.nextElementSibling, rows = box && box.classList.contains('cl-why') ? qa('ol.chron > li.ev', box) : [], c = rows[0];
        out[k] = { story: s.text, isBox: !!c, expanded: q('.why2', li).getAttribute('aria-expanded'), n: +(q('.why2', li).textContent.match(/\((\d+)\)/) || [0, 0])[1], rows: rows.length, ref: c?.dataset.ref || null, want: `e${s.why?.id}`, text: c ? sentence(c.querySelector('span')) : '', wantText: s.why?.text, time: c?.querySelector('time')?.textContent, note: c?.querySelector('small')?.textContent || '', soft: !!c && c.classList.contains('soft'),
          sickRow: !!q('li.ev.cause.sick', box || li), unknown: q('li.ev.cause.sick > small', box || li)?.textContent || '', say: q('li.ev.say', box || li)?.textContent || '', sayApart: !!q('li.ev.say', box || li) && !q('li.ev.cause.sick', box || li).contains(q('li.ev.say', box || li)), said: s.why?.said, date: s.why?.date };
      }
      return out;
    }, picks);
    const o = r.old, k = r.sick, f = r.quarrel;
    numbers.why = { rowsWithWhy: picks.whys, storiesWithACauseOfAnotherKind: picks.withWhy };
    check(`'why' unfolds the nearest cause of another kind in the record's words, and flags a long-standing one ("${o?.story.slice(0, 50)}": because "${o?.text}", ${o?.time}; "${o?.note}"; ${o?.rows} row${o?.rows === 1 ? '' : 's'} for "why (${o?.n})")`,
      !!o && o.isBox && o.expanded === 'true' && o.ref === o.want && o.text === o.wantText && o.rows === o.n && o.note === `Long-standing: on record since ${o.date}.` && picks.noWhy === 0 && picks.whys >= picks.withWhy, JSON.stringify(o));
    check(`an outbreak's why holds its true chain apart from what the village says ("${k?.unknown}" / "${k?.say.slice(0, 60)}")`, !!k && k.sickRow && / does not know this\.\)$/.test(k.unknown) && k.sayApart && /^They say: /.test(k.say), JSON.stringify(k));
    check(`a quarrel's is given as on record before it, not as its cause ("${f?.story.slice(0, 46)}": "${f?.text.slice(0, 50)}")`, !f || (f.isBox && f.soft && f.ref === f.want && f.text === f.wantText), f ? JSON.stringify(f).slice(0, 200) : 'no quarrel with a cause of another kind this year');
    await page.evaluate((i) => { const li = document.querySelector(`.bkbody li.cl.st[data-s="${i}"]`); document.querySelector('.bkbody').scrollTop += li.getBoundingClientRect().top - document.querySelector('.bkbody').getBoundingClientRect().top - 4; }, picks.old);
    await shot('why');
    const lay = await page.evaluate(() => ({ wide: window.__ch.wide(), small: window.__ch.small('.bkbody'), targets: window.__ch.targets('.bkbody') }));
    numbers.whyLayout = lay;
    // There: the picture flies to the story's place, the sheet let down so that it can be seen
    const at = await page.evaluate((i) => { const s = window.__ch.book().rows()[i]; return { i, at: s.at, half: window.saga.sim.S.N / 2 }; }, picks.old);
    await page.tap(`.bkbody li.cl.st[data-s="${at.i}"] .there`);
    const t = await page.evaluate(({ at, half }) => { const sg = window.saga, fly = sg.state.fly && { ...sg.state.fly }; window.__fr(40); const f = sg.stage.focus; return { fly, want: { x: at.x - half, z: at.z - half }, focus: { x: f.x, z: f.z }, sheet: sg.UI.state.sheet, book: sg.UI.state.book?.id }; }, at);
    check(`'There' flies the picture to the place and lets the sheet down (to ${t.want.x.toFixed(1)}, ${t.want.z.toFixed(1)}; the sheet: ${t.sheet})`, !!t.fly && Math.abs(t.fly.x - t.want.x) < 1e-6 && Math.abs(t.fly.z - t.want.z) < 1e-6 && Math.hypot(t.focus.x - t.want.x, t.focus.z - t.want.z) < 0.5 && t.sheet === 'peek' && t.book === 'chronicle', JSON.stringify(t));
  }

  // ---- Eras, Today, This season: the same rows ----------------------------------------------------------------------------------
  {
    const r = await page.evaluate(async (FULL) => {
      const { q, qa, open, rowsOf, book, wide, small, targets } = window.__ch, sg = window.saga, out = {};
      for (const pg of ['today', 'season', 'eras']) {
        await open(pg); const rows = rowsOf(), texts = rows.map((x) => x.text);
        out[pg] = { rows: rows.length, heads: qa('.bkbody h3').map((h) => h.textContent), twice: texts.filter((t, i) => texts.indexOf(t) !== i).length, wide: wide(), small: small('.bkbody'), targets: targets('.bkbody'), times: rows.map((x) => x.time) };
      }
      out.eras.past = out.eras.times.filter((t) => new RegExp('^(Spring|Summer|Autumn|Winter) \\d+').test(t)).length;
      return out;
    }, FULL);
    await shot('eras');
    // Eras: a year shown whole from the button at its foot (seventy rows at a time, so 'Earlier' until they are all there), and back
    r.eras.whole = await page.evaluate(() => {
      const { q, rowsOf, book } = window.__ch, st = window.saga.sim.story, yr = q('.bkbody button.yr'), y = +yr.dataset.year, before = rowsOf().length, kept = book().rows().filter((s) => s.year === y).length; yr.click();
      for (let k = 0, m; k < 20 && (m = q('.bkbody button.more[data-act=more]')); k++) m.click();
      const whole = book().rows().filter((s) => s.year === y).length, said = +(yr.textContent.match(/All (\d+) stories/) || [0, 0])[1], label = q(`.bkbody button.yr[data-year="${y}"]`).textContent;
      q(`.bkbody button.yr[data-year="${y}"]`).click();
      return { y, said, whole, kept, record: st.stories('all').stories.filter((s) => s.year === y && s.w >= 2).length, label, again: book().rows().filter((s) => s.year === y).length, back: q(`.bkbody button.yr[data-year="${y}"]`).textContent };
    });
    numbers.zooms = { today: r.today.rows, season: r.season.rows, eras: r.eras.rows };
    check(`Today, This season and Eras are told the same way (${r.today.rows}, ${r.season.rows} and ${r.eras.rows} rows; This season in ${r.season.heads.join(', ')}; Eras in ${r.eras.heads.length} years, ${r.eras.past} dates under past years as the day of that year)`,
      r.today.rows >= 1 && r.season.rows > 5 && r.eras.rows > 20 && !r.today.twice && !r.season.twice && !r.eras.twice && r.eras.heads.length >= 3 && r.eras.heads.every((h) => /^Year \d+$/.test(h)) && r.eras.past > 10, JSON.stringify({ today: r.today.heads, season: r.season.heads, eras: r.eras.heads }));
    const w = r.eras.whole;
    check(`in Eras a year keeps what mattered most (${w.kept} stories of Year ${w.y}) and unfolds whole from its foot: "All ${w.said} stories of Year ${w.y}" shows ${w.whole}, as many as the record's default view of that year; "${w.label}" puts them away again`,
      w.said === w.whole && w.said === w.record && w.kept < w.whole && w.again === w.kept && /^Only what mattered most in Year \d+$/.test(w.label) && w.back === `All ${w.said} stories of Year ${w.y}`, JSON.stringify(w));
    numbers.zoomLayout = { today: { wide: r.today.wide, small: r.today.small, targets: r.today.targets }, season: { wide: r.season.wide, small: r.season.small, targets: r.season.targets }, eras: { wide: r.eras.wide, small: r.eras.small, targets: r.eras.targets } };
  }

  // ---- digest: the catch-up card ------------------------------------------------------------------------------------------------
  {
    // (the mark: the last line before the last forty days, so that there is more to tell than five things)
    const r = await page.evaluate(async () => {
      const { q, qa, closeAll, sentence, wide, small, targets } = window.__ch, sg = window.saga, S = sg.sim.S, st = sg.sim.story;
      await closeAll();
      const from = S.events.filter((e) => e.t < S.t - 40 * 24).pop().id, news = S.events.filter((e) => e.id > from);
      const line = sg.furniture.catchUp({ ms: 40 * 86400000, from }), card = q('.catchup'), dg = st.digest(from, { words: 'while you were away' });
      const heads = qa('.cu-h', card).map((li, i) => { const h = dg.heads[i], d = q('a.cu-d', li), w = q('.cu-w', li), wl = w && q('a', w), say = q('.cu-say', li), there = q('.there', li);
        return { text: sentence(q('.cu-s', li)), want: h.text, worth: h.worth, date: d.textContent, title: d.title, ref: d.dataset.ref, lead: `e${h.lead}`, why: wl ? wl.textContent : w ? w.textContent : null, whyRef: wl ? wl.dataset.ref : null, wantWhy: h.why ? h.why.text : null, wantWhyRef: h.why ? `e${h.why.id}` : null, sick: !!h.why && (h.why.said !== undefined || h.kind === 'outbreak'), unknown: w ? /\(The village does not know this\.\)/.test(w.textContent) : false, say: say ? say.textContent : null, said: h.why ? h.why.said : null, sayApart: !!say && !w.contains(say), there: there ? there.dataset.go : null, at: h.at ? `${h.at.x},${h.at.z}` : null, glosses: qa('.gl', li).length }; });
      const more = q('.cu-more', card), all = st.stories({ since: from, words: 'while you were away' }).stories;
      return { line, shown: !card.hidden, from, news: news.length, born: news.filter((e) => e.type === 'birth').length, died: news.filter((e) => e.type === 'death').length, heads, more: more ? more.textContent : '', rest: dg.rest, worthy: all.filter((s) => s.w >= 2).length, faint: all.filter((s) => s.w < 2).length,
        lines: [dg.heads.reduce((n, s) => n + s.n, 0), dg.restLines, dg.faintLines], wide: wide(), small: small('.catchup'), targets: targets('.catchup'), box: card.getBoundingClientRect().toJSON(), H: innerHeight };
    });
    const hs = r.heads, said = (w) => +((r.line.match(new RegExp(`(\\d+) ${w}`)) || [0, 0])[1]);
    numbers.digest = { lines: r.news, stories: r.worthy, headlines: hs.length, smaller: r.rest, smallTalk: r.faint, withWhy: hs.filter((h) => h.why).length, withThere: hs.filter((h) => h.there).length };
    check(`coming back, the card says how long went by ("${r.line}") and shows ${hs.length} headlines by worth (${hs.map((h) => h.worth).join(', ')}), each sentence the story's, each led by its date in words, a link to its line`,
      r.shown && /^While you were away, 40 days went by/.test(r.line) && said('born') === r.born && said('died') === r.died && hs.length === 5 && hs.every((h, i) => h.text === h.want && h.ref === h.lead && (!i || h.worth <= hs[i - 1].worth) && new RegExp(`^${REL}(?: to ${REL})?$`).test(h.date) && new RegExp(`^${FULL}`).test(h.title)), JSON.stringify(hs.map((h) => [h.text.slice(0, 30), h.date])));
    check(`each headline has its why where the record gives one (${hs.filter((h) => h.why).length} of 5: "${(hs.find((h) => h.why && !h.sick) || hs.find((h) => h.why) || {}).why}"), a sickness's true cause apart from what is said, and There where it has a place (${hs.filter((h) => h.there).length} of 5)`,
      hs.every((h) => (h.wantWhy === null ? h.why === null : h.why === h.wantWhy && h.whyRef === h.wantWhyRef) && (!h.sick || (h.unknown && (h.said ? h.sayApart && h.say.startsWith(h.said) : true))) && h.there === h.at) && hs.some((h) => h.why) && hs.some((h) => h.there), JSON.stringify(hs.map((h) => [h.why, h.say, h.there])));
    check(`then "${r.more}": the ${r.worthy} stories told meanwhile less the five (${r.news} lines: ${r.lines[0]} in the headlines, ${r.lines[1]} in the smaller things, ${r.lines[2]} of small talk left out)`, r.more === `and ${r.rest} smaller things` && r.rest === r.worthy - 5 && r.rest > 1 && r.lines[0] + r.lines[1] + r.lines[2] === r.news, JSON.stringify({ rest: r.rest, worthy: r.worthy, lines: r.lines }));
    check(`the card fits the phone: inside the window (${r.box.width.toFixed(0)} px wide, ${r.box.height.toFixed(0)} of ${r.H} high), nothing sideways, every button 44 px or more (${r.targets} targets)`, r.box.left >= 0 && r.box.right <= 390 && r.box.top >= 0 && r.box.bottom <= r.H && r.wide.page <= 0 && r.wide.card <= 0 && !r.small.length, JSON.stringify({ wide: r.wide, small: r.small.slice(0, 3) }));
    await shot('digest');
    // There on a headline: its line's card, the picture flown to the place, the card put away
    const hi = hs.findIndex((h) => h.there);
    await page.tap(`.catchup .cu-h:nth-child(${hi + 1}) .there`);
    const t = await page.evaluate(async () => { const sg = window.saga; for (let i = 0; i < 100 && !sg.UI.state.stack.length; i++) await new Promise((r) => setTimeout(r, 5)); return { hidden: document.querySelector('.catchup').hidden, top: sg.ui.look, fly: sg.state.fly && { ...sg.state.fly }, half: sg.sim.S.N / 2 }; });
    const [gx, gz] = hs[hi].there.split(',').map(Number);
    check(`'There' on a headline opens its line's card and flies to the place, the card put away`, t.hidden && t.top === hs[hi].lead && !!t.fly && Math.abs(t.fly.x - (gx - t.half)) < 1e-6 && Math.abs(t.fly.z - (gz - t.half)) < 1e-6, JSON.stringify(t));
    // the smaller things: the Chronicle on While away, the five first
    await page.evaluate(async (from) => { await window.__ch.closeAll(); window.saga.furniture.catchUp({ ms: 40 * 86400000, from }); }, r.from);
    await page.tap('.catchup .cu-more');
    const a = await page.evaluate(async () => {
      const { q, qa, rowsOf, wide, small, targets } = window.__ch, sg = window.saga; for (let i = 0; i < 100 && !sg.UI.state.book; i++) await new Promise((r) => setTimeout(r, 5)); sg.layout(true); sg.furniture.second(); sg.UI.sheet('full'); sg.layout(true); sg.furniture.second();
      const rows = rowsOf();
      return { hidden: q('.catchup').hidden, book: sg.UI.state.book, tabs: qa('.pg-tabs [data-page]').map((b) => b.textContent), current: q('.pg-tabs [aria-current=page]')?.textContent, rows: rows.length, texts: rows.slice(0, 5).map((x) => x.text), lead: q('.bkbody > p.muted')?.textContent, wide: wide(), small: small('.bkbody'), targets: targets('.bkbody') };
    });
    check(`the smaller things open the Chronicle on While away: ${a.rows} stories, the five headlines first ("${a.lead}")`, a.hidden && a.book?.id === 'chronicle' && a.book.page === 'away' && a.current === 'While away' && a.tabs.join('|') === 'Today|This season|This year|Eras|While away' && a.rows === r.worthy && a.texts.join('|') === hs.map((h) => h.text).join('|') && /^Since you were last here \(.+\), what mattered most first\.$/.test(a.lead || ''), JSON.stringify({ book: a.book, rows: a.rows, tabs: a.tabs }));
    await shot('away');
    numbers.awayLayout = { wide: a.wide, small: a.small, targets: a.targets };
    // nothing worth telling: said plainly
    const none = await page.evaluate(async () => { const sg = window.saga, S = sg.sim.S; await window.__ch.closeAll(); const line = sg.furniture.catchUp({ ms: 20 * 60000, from: S.events[S.events.length - 1].id }), card = document.querySelector('.catchup'); const out = { line, heads: card.querySelectorAll('.cu-h').length, more: !!card.querySelector('.cu-more'), text: card.querySelector('.cu-none')?.textContent, small: window.__ch.small('.catchup') }; card.querySelector('.cu-x').click(); out.hidden = card.hidden; return out; });
    check(`with nothing worth telling the card says so ("${none.line} ${none.text}")`, none.line === 'While you were away, 20 minutes went by.' && none.text === 'Nothing worth telling happened.' && none.heads === 0 && !none.more && !none.small.length && none.hidden, JSON.stringify(none));
  }

  // ---- phone: sideways, targets, text -------------------------------------------------------------------------------------------
  {
    const L = { 'This year unfolded': numbers.unfoldedLayout, 'a why open': numbers.whyLayout, Today: numbers.zoomLayout.today, 'This season': numbers.zoomLayout.season, Eras: numbers.zoomLayout.eras, 'While away': numbers.awayLayout };
    const bad = Object.entries(L).filter(([, v]) => v.wide.page > 0 || v.wide.book > 0 || v.small.length), targets = Object.values(L).reduce((n, v) => n + v.targets, 0);
    const size = await page.evaluate(async () => { await window.__ch.open('year'); const f = (s) => parseFloat(getComputedStyle(document.querySelector(s)).fontSize); return { row: f('.bkbody li.cl .cl-t'), gloss: f('.bkbody .gl'), time: f('.bkbody li.cl time'), body: f('.bkbody') }; });
    check(`at 390 px nothing scrolls sideways and every button, toggle and row is 44 px or more (${targets} targets over ${Object.keys(L).join(', ')}); a sentence, its date and a gloss are the page's own ${size.body} px`, !bad.length && size.row === size.body && size.gloss === size.body && size.time === size.body && size.body >= 16, bad.map(([k, v]) => `${k}: ${JSON.stringify(v.wide)} ${v.small.slice(0, 3).join('; ')}`).join(' | ') || JSON.stringify(size));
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
    check(`This year is drawn in ${numbers.draw.againMs} ms on this page (its seventy rows and their layout, median of 5): within 50 ms; ${numbers.draw.firstOpenMs} ms the first time (the book opened and the record read with it), ${numbers.draw.again6xMs} ms with the CPU six times slower`, numbers.draw.againMs <= 50, `${fast.map((x) => x.toFixed(1)).join(' ')}; 6x ${slow.map((x) => x.toFixed(1)).join(' ')}`);
  }

  // ---- the world as it was ------------------------------------------------------------------------------------------------------
  {
    const h2 = await page.evaluate(async () => { await window.__ch.closeAll(); return window.saga.sim.hash(); });
    check('reading, unfolding and coming back leave sim.hash() as it was', h2 === h1 && h1 !== h0, `${h1} / ${h2} (${h0} before the twelve seconds lived at the start)`);
    const box = await page.evaluate(() => { const el = document.querySelector('pre[role=alert]'); return el ? el.textContent.split('\n').slice(0, 2).join(' ') : ''; });
    const e = [...errors.filter((x) => !/GL Driver/.test(x)), ...(box ? [box] : [])];
    check('no page errors', !e.length, e.join(' | ').slice(0, 300) || 'none');
  }

  const failed = results.filter((x) => !x).length;
  console.log(`numbers: ${JSON.stringify(numbers)}`);
  console.log(`\n${results.length - failed}/${results.length} checks passed in ${secs(T0)} s; screenshots in ${path.relative(root, OUT)}${process.env.SHOTS ? ` and ${process.env.SHOTS}` : ''}`);
  await browser.close(); server.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
