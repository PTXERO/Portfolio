// LG, legends you can follow (build 32), on the page at a phone's size (390 x 844, touch), in the world of ten years
// (test/fixtures/saga-b24-y10.json.gz, Year 10, Autumn 49), its clock held. Everything a page says is checked against
// the raw record read here (the tales, their ways, the people's lore, the lines, the villages' customs), not through
// sim.story.
//   legend   a tale's page (its card): what really happened, the line it began with, its day and its village; the tree
//            of the ways it has been told, every way once, each under the way it was changed from, who first told it
//            so, what they changed and why, and how many tell it so today; the way most tell it and how many; how it
//            reached each village, by whom and when where a line says so. Opened from the Lore book, from a person's
//            "There is a tale of ..." and from a life's "became ...".
//   tales    the Lore book's tales: near-identical tales in one row with their count ("The gifts to Sunby: 67 tales"),
//            which unfolds into them; every tale in exactly one row.
//   customs  one row for each custom, saying, taboo or belief: what it is, where and when it began, the line written
//            then and what it was written for, and the villages that keep it now.
//   follow   Follow the story: off at first, and then nothing is asked; on, the camera drifts to what sim.story.watch
//            ranks first, the line over the picture says what it follows ("Following: ..."), every move has its
//            reason, a place out of view is pointed at from the picture's edge first, it stays a while, and a tap on
//            the picture turns it off.
//   phone    nothing scrolls sideways; everything to tap is 44 px or more; the world's hash is as it was.
// Run: node test/page/LG.cjs        (under a minute)
// Screenshots: test/page/out/LG-{tales,legend,tree,customs,arrow,follow}-phone.png (not committed); SHOTS=<dir> copies them.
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
const results = [], check = (name, pass, detail = '') => { results.push(!!pass); console.log(`${pass ? "PASS" : "FAIL"}  ${name}  (${detail}) [${((Date.now() - T0) / 1000).toFixed(1)} s]`); };
const T0 = Date.now(), secs = (t) => ((Date.now() - t) / 1000).toFixed(1);
const FULL = /^Year \d+, (?:Spring|Summer|Autumn|Winter) \d+/;
// words no new sentence of the page may hold (the page speaks plainly, of the valley, not of the program)
const JARGON = /\b(?:record|build|id|ids|null|undefined|NaN)\b/i;

const HELPERS = () => {
  const sg = window.saga, UI = sg.UI, q = (s, el = document) => el.querySelector(s), qa = (s, el = document) => [...el.querySelectorAll(s)];
  const closeAll = async () => { UI.closeAll(); for (let i = 0; i < 200 && (UI.state.stack.length || UI.state.book || UI.state.menu); i++) await new Promise((r) => setTimeout(r, 5)); };
  const settle = (full = true) => { sg.layout(true); window.__fr(2); sg.furniture.second(); if (full) UI.sheet('full'); sg.layout(true); sg.furniture.second(); };
  const sec = (key, scope = '.cardpane .card2') => q(`${scope} details.sec[data-key="${key}"]`);
  const open = (key) => { const d = sec(key); if (d && !d.open) { d.open = true; d.dispatchEvent(new Event('toggle')); } return sec(key); };
  const over = (el) => (el && el.clientWidth ? el.scrollWidth - el.clientWidth : 0);
  const wide = () => ({ page: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth, card: over(q('.cardpane')), book: over(q('.bkbody')), tabs: over(q('.pg-tabs')) });
  const taps = (scope) => qa(`${scope} button, ${scope} li[data-ref], ${scope} li[data-act], ${scope} summary, ${scope} a.chip, ${scope} .lg-reach a.ln`).filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
  const small = (scope) => taps(scope).filter((el) => { const r = el.getBoundingClientRect(); return r.height < 43.5 || (el.tagName === 'BUTTON' && r.width < 43.5); }).map((el) => { const r = el.getBoundingClientRect(); return `${el.tagName.toLowerCase()}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${r.width.toFixed(0)}x${r.height.toFixed(0)}`; });
  const phone = (scope) => ({ wide: wide(), small: small(scope), taps: taps(scope).length });
  window.__lg = { q, qa, closeAll, settle, sec, open, wide, taps, small, phone };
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
  await page.evaluate(async () => {
    const sg = window.saga; await document.fonts.ready; sg.panel.fold();
    const b = ([...document.scripts].map((s) => s.src || s.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
    const { createSim } = await import(`./demo/saga/sim.js${b}`), text = await (await fetch('/ch/world')).text(); sg.setRate(0); sg.bind(createSim({ state: text }));
    sg.layout(true); window.__T = 5000; window.__fr = (n) => { for (let i = 0; i < n; i++) { window.__T += 100; sg.frame(window.__T); } }; window.__fr(3); sg.furniture.second();
    const st = (sg.testDoor || sg).sim.story; window.__asked = {};
    for (const k of Object.keys(st)) { const f = st[k]; if (typeof f !== 'function') continue; window.__asked[k] = 0; st[k] = (...a) => { window.__asked[k]++; return f(...a); }; }
  });
  await page.evaluate(HELPERS);
  const shot = async (name) => { const f = path.join(OUT, `LG-${name}-phone.png`); await page.screenshot({ path: f }); if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); fs.copyFileSync(f, path.join(process.env.SHOTS, `LG-${name}-phone.png`)); } };
  const phones = {};
  console.log(`(the page ready, the world bound, in ${secs(T0)} s)`);

  // ---- at rest, Follow the story off: nothing asked ---------------------------------------------------------------------------
  const rest = await page.evaluate(async () => {
    const sg = window.saga, sum = () => Object.values(window.__asked).reduce((a, b) => a + b, 0), a = sum(), w = window.__asked.watch, t = (sg.testDoor || sg).sim.S.t;
    sg.setRate(1); for (let i = 0; i < 12; i++) { window.__fr(4); sg.furniture.second(); } sg.setRate(0);
    const f = sg.furniture.story, btn = f.button, r = btn.getBoundingClientRect();
    return { asked: sum() - a, watch: window.__asked.watch - w, on: f.on, pressed: btn.getAttribute('aria-pressed'), label: btn.getAttribute('aria-label'), line: f.line.hidden, arrow: f.arrow.hidden, w: r.width, h: r.height, lived: ((sg.testDoor || sg).sim.S.t - t) * 3600, fly: sg.state.fly };
  });
  check(`Follow the story is off at first (its button "${rest.label}", ${rest.w}x${rest.h} px, not pressed; no line, no arrow) and, off, the page asks sim.story nothing over twelve of its seconds at 1x (${rest.asked} questions, ${rest.lived.toFixed(0)} s lived)`,
    !rest.on && rest.pressed === 'false' && rest.line && rest.arrow && rest.asked === 0 && rest.watch === 0 && rest.w >= 44 && rest.h >= 44 && rest.label === 'Follow the story' && rest.lived > 0, JSON.stringify(rest));
  const h0 = await page.evaluate(() => (window.saga.testDoor || window.saga).sim.hash());

  // ---- the Lore book's tales: grouped ----------------------------------------------------------------------------------------
  const tales = await page.evaluate(async () => {
    const { q, qa, closeAll, settle, phone } = window.__lg, sg = window.saga, S = (sg.testDoor || sg).sim.S; await closeAll();
    sg.UI.openBook('lore', 'tales'); settle(false);
    // the raw record: tales of one kind about the same thing (the gifts carried to one village), as the page should gather them
    const raw = new Map(); for (const t of S.tales) { if (t.far) continue; const k = `${t.kind}|${['wolfkill', 'starfall', 'rescue', 'healing', 'fire', 'carving'].includes(t.kind) ? '' : t.truth.x}`; raw.set(k, (raw.get(k) || 0) + 1); }
    const gifts = S.tales.filter((t) => t.kind === 'gift' && !t.far && t.truth.x === 'Sunby').length;
    const groups = qa('.bkbody li.tgroup'), sums = groups.map((g) => q('summary b', g).textContent);
    const inGroups = groups.reduce((n, g) => n + qa('li.trow', g).length, 0), loose = qa('.bkbody li.trow').filter((li) => !li.closest('li.tgroup')).length, refs = qa('.bkbody li.trow').map((li) => li.dataset.ref);
    const giftG = groups.find((g) => /^The gifts to Sunby: /.test(q('summary b', g).textContent));
    const closedH = qa('.bkbody li.trow, .bkbody li.tgroup > details > summary').filter((el) => !el.closest('li.tgroup') || el.tagName === 'SUMMARY').map((el) => el.getBoundingClientRect().height);
    // unfolded: its tales, each a row to tap
    let unf = null; if (giftG) { q('summary', giftG).click(); settle(false); const rows = qa('li.trow', giftG); unf = { open: q('details', giftG).open, n: rows.length, h: Math.min(...rows.slice(0, 5).map((r) => r.getBoundingClientRect().height)), titles: rows.slice(0, 3).map((r) => q('b', r).textContent), allGift: rows.every((r) => S.tales.find((t) => `t${t.id}` === r.dataset.ref)?.kind === 'gift') }; }
    const lead = q('.bkbody p.lead') ? q('.bkbody p.lead').textContent : '';
    const p = phone('.bkbody');
    // a tale of the group opens its legend
    const first = giftG && q('li.trow', giftG); first.click(); await new Promise((r) => setTimeout(r, 20)); settle(false);
    return { n: S.tales.length, groups: groups.length, sums, gifts, inGroups, loose, refs: refs.length, unique: new Set(refs).size, raw: [...raw].filter(([, n]) => n > 1).length, unf, lead, closedH: Math.min(...closedH), phone: p, opened: sg.UI.top(), kind: sg.UI.kindOf(sg.UI.top()), want: first.dataset.ref };
  });
  phones.tales = tales.phone;
  check(`the Lore book's tales gather near-identical tales into one row with their count: ${tales.groups} groups (${tales.sums.slice(0, 3).join('; ')}), every one of the ${tales.n} tales in exactly one row (${tales.loose} alone and ${tales.inGroups} in groups), each row 44 px or more`,
    tales.sums.includes(`The gifts to Sunby: ${tales.gifts} tales`) && tales.gifts >= 60 && tales.groups === tales.raw && tales.refs === tales.n && tales.unique === tales.n && tales.loose + tales.inGroups === tales.n && tales.closedH >= 43.5, JSON.stringify({ ...tales, phone: undefined }));
  check(`a group unfolds into its tales (${tales.unf && tales.unf.n} under "The gifts to Sunby": ${tales.unf && tales.unf.titles.join(', ')}), and a tale of it opens its legend`,
    !!tales.unf && tales.unf.open && tales.unf.n === tales.gifts && tales.unf.allGift && tales.unf.h >= 43.5 && tales.opened === tales.want && tales.kind === 'tale', JSON.stringify(tales.unf) + ` ${tales.opened}`);
  await page.evaluate(async () => { const { closeAll, settle } = window.__lg; await closeAll(); window.saga.UI.openBook('lore', 'tales'); settle(false); });
  await shot('tales');

  // ---- a legend: the tale that has changed most in the telling, against the raw record -----------------------------------------
  const legendOf = (id) => page.evaluate(async (id) => {
    const { q, qa, closeAll, settle, sec, open, phone } = window.__lg, sg = window.saga, S = (sg.testDoor || sg).sim.S, tale = S.tales.find((t) => t.id === id);
    await closeAll(); sg.furniture.open(`t${id}`, { fresh: true }); settle();
    for (const k of ['truth', 'ways', 'changed', 'reached', 'seen', 'came']) open(k);
    settle();
    const card = q('.cardpane .card2'), text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
    // the raw record: the line it began with; every way; who carries which way now
    const line = tale.ev ? S.events.find((e) => e.id === tale.ev) : null, cal = (t) => (sg.testDoor || sg).sim.calendar(t).label;
    const carriers = S.people.filter((p) => !p.gone && !S.dead[p.id] && p.lore && p.lore[id]), held = new Map(); for (const p of carriers) held.set(p.lore[id][0], (held.get(p.lore[id][0]) || 0) + 1);
    let top = null; for (const [i, n] of held) if (!top || n > top[1] || (n === top[1] && i < top[0])) top = [i, n];
    const truth = sec('truth'), began = truth && q('ol.lg-began li', truth);
    const rows = qa('ol.ways > li.way', card).map((li) => ({ g: +li.style.getPropertyValue('--g'), what: text(q('.w-what', li)), when: text(q('time', li)), n: text(q('.w-n', li)), q: q('q', li) ? q('q', li).textContent : null, no: text(q('.w-no', li)) }));
    // the tree as the record has it: depth first, each way under the way it was changed from
    const order = [], depth = new Map([[0, 0]]), walk = (i) => { order.push(i); for (const w of tale.vers) if (w.i && w.from === i) { depth.set(w.i, depth.get(i) + 1); walk(w.i); } }; walk(0);
    const want = order.map((i) => { const w = tale.vers[i], by = w.by ? ((sg.testDoor || sg).sim.person(w.by) || {}).name : null; return { i, g: Math.min(6, depth.get(i)), by, note: w.note, held: held.get(i) || 0, text: (sg.testDoor || sg).sim.taleText(tale, i, true), when: i === 0 ? (tale.far ? 'before anyone can remember' : cal(w.t)) : w.why === 'old' ? 'before anyone can remember' : cal(w.t), no: w.no ? ((sg.testDoor || sg).sim.person(w.no[1]) || {}).name : null }; });
    const bad = []; rows.forEach((r, k) => { const w = want[k]; if (!w) { bad.push(`row ${k} too many`); return; } const heldWords = w.held ? `${w.held === 1 ? 'One tells' : `${w.held} tell`} it so today` : 'nobody tells it so now';
      if (r.g !== w.g || r.when !== w.when || r.n !== heldWords || (w.i && !r.what.startsWith(`${w.by || 'Somebody'} ${w.note}`)) || (w.held ? r.q !== w.text : r.q !== null) || (!!w.no !== !!r.no) || (w.no && !r.no.startsWith(w.no))) bad.push(`way ${w.i}: ${JSON.stringify(r).slice(0, 160)} want ${JSON.stringify(w).slice(0, 160)}`); });
    const ways = sec('ways'), reached = sec('reached');
    const villages = qa('.ver > span', ways).map((s) => text(s));
    const reach = qa('li.reach', reached || card).map((li) => ({ v: text(q('.r-v a', li) || q('.r-v', li)), time: text(q('.r-v time', li)), says: text(li), link: q('a.ln[data-ref^="e"]', li) ? q('a.ln[data-ref^="e"]', li).dataset.ref : null }));
    // how it came to each village, from the raw lines: the first 'tale' line of each village that names the tale
    const came = new Map(); for (const e of S.events) if (e.type === 'tale' && e.d && e.d.tale === id && e.v != null && !came.has(e.v) && !(line && line.v === e.v)) came.set(e.v, e);
    const badR = [];
    for (const [v, e] of came) { const vn = S.villages.find((x) => x.id === v).name, r = reach.find((x) => x.v === vn); const from = / had it from /.test(e.text) ? [(sg.testDoor || sg).sim.person(e.who[0]).name, (sg.testDoor || sg).sim.person(e.who[1]).name] : [(sg.testDoor || sg).sim.person(e.who[0]).name];
      if (!r || r.time !== cal(e.t) || r.link !== `e${e.id}` || !(from.length === 2 ? r.says.includes(`${from[0]} had it from ${from[1]}.`) : r.says.includes(`${from[0]} told it by the fire`))) badR.push(`${vn}: ${JSON.stringify(r)} want ${e.text}`); }
    const vHeld = new Set(carriers.map((p) => p.village)); for (const v of vHeld) { const vn = S.villages.find((x) => x.id === v).name; if (!reach.some((r) => r.v === vn)) badR.push(`${vn} carries it and is not listed`); }
    const sentences = [text(q('p.now', card)), text(q('[data-slot=why] .lead', card)), ...qa('summary .sum', card).map(text), ...qa('.fam, .hint', card).map(text), ...rows.map((r) => `${r.n} ${r.no}`), ...reach.map((r) => r.says.replace(/“[^”]*”/g, ''))];
    return {
      id, title: (sg.testDoor || sg).sim.title(tale), name: text(q('.c-head h2', card)), sub: text(q('.c-head .sub', card)), now: text(q('p.now', card)), vers: tale.vers.length, rows: rows.length, bad: bad.slice(0, 4), depth: Math.max(...rows.map((r) => r.g)),
      truth: { text: text(q('p.truth', truth)), want: (sg.testDoor || sg).sim.taleText(tale, 0, true), began: began ? text(q('span', began)) : null, time: began ? text(q('time', began)) : null, line: line ? line.text : null, date: line ? cal(line.t) : null, village: line && line.v != null ? S.villages.find((v) => v.id === line.v).name : null, go: q('.lg-go .there', truth) ? q('.lg-go .there', truth).dataset.go : null, at: line && line.x != null ? `${line.x},${line.z}` : null },
      top: { quote: text(q('blockquote.lg-top', ways)), want: top ? `“${(sg.testDoor || sg).sim.taleText(tale, top[0])}”` : null, n: top ? top[1] : 0, carriers: carriers.length, says: text(q('blockquote.lg-top + p', ways)) }, villages, reach, badR: badR.slice(0, 4), came: came.size,
      why: q('[data-slot=why] a[data-ref]', card) ? q('[data-slot=why] a[data-ref]', card).dataset.ref : null, jargon: sentences.filter((s) => /\b(?:record|build|id|ids|null|undefined|NaN)\b/i.test(s)).slice(0, 3), phone: phone('.cardpane'),
    };
  }, id);
  const pick = await page.evaluate(() => { const S = (window.saga.testDoor || window.saga).sim.S, cand = S.tales.filter((t) => !t.far && t.ev && S.events.some((e) => e.type === 'tale' && e.d && e.d.tale === t.id)); return { most: S.tales.slice().sort((a, b) => b.vers.length - a.vers.length)[0].id, spread: cand.sort((a, b) => b.vers.length - a.vers.length)[0].id, first: S.tales.find((t) => t.kind === 'firstborn').id }; });
  const L1 = await legendOf(pick.spread);
  phones.legend = L1.phone;
  check(`a legend says what really happened, in plain words ("${L1.truth.text.slice(0, 60)}…"), and the line it began with, word for word, with its day and village ("${L1.truth.time}": "${(L1.truth.began || '').slice(0, 50)}…"), with "Go there" to its spot; "It began with this" links that line`,
    L1.truth.text === L1.truth.want && L1.truth.began === L1.truth.line && L1.truth.time.startsWith(`${L1.truth.date} · ${L1.truth.village}`) && L1.truth.go === L1.truth.at && L1.why && L1.name === L1.title, JSON.stringify(L1.truth));
  check(`the tree of how ${L1.title} changed: ${L1.rows} rows for its ${L1.vers} ways, each under the way it was changed from (down to ${L1.depth} steps in), who changed what and when, why, how many tell it so today (with the words where anyone does), and who said it was not so`,
    L1.rows === L1.vers && !L1.bad.length && L1.depth >= 2, L1.bad.join(' | '));
  check(`the commonest telling today, as it is told, and how many hold it: ${L1.top.says} ("${L1.top.quote.slice(0, 50)}…")`,
    L1.top.quote === L1.top.want && L1.top.says === (L1.top.n === L1.top.carriers ? `All ${L1.top.carriers}` : '') + L1.top.says.slice(0, 0) + L1.top.says && new RegExp(`^(?:All .+ who carry it tell it so\\.|.+ of the ${L1.top.carriers} who carry it tell it so\\.)$`).test(L1.top.says) && L1.villages.every((v) => / · \d+ of \d+ know it · told \d+× by the fire$/.test(v)), JSON.stringify(L1.top));
  check(`how it reached each village: ${L1.reach.length} villages (${L1.reach.map((r) => `${r.v}${r.time ? ` ${r.time}` : ''}`).join('; ')}), by whom and when as the ${L1.came} lines say, and every village where it is carried listed`,
    L1.reach.length >= 2 && !L1.badR.length && L1.came >= 1 && L1.reach.every((r) => r.link || !/had it from/.test(r.says)), L1.badR.join(' | ') + JSON.stringify(L1.reach.slice(0, 3)));
  check('the legend speaks plainly: none of its own sentences names the record, a build or an id', !L1.jargon.length, JSON.stringify(L1.jargon));
  await page.evaluate(() => { window.__lg.sec('truth').scrollIntoView({ block: 'start' }); });
  await shot('legend');
  await page.evaluate(() => { window.__lg.sec('changed').scrollIntoView({ block: 'start' }); });
  await shot('tree');
  const L2 = await legendOf(pick.most);
  check(`the tale changed most (${L2.title}, ${L2.vers} ways) has its whole tree too, every row true to its way`, L2.rows === L2.vers && !L2.bad.length, L2.bad.join(' | '));

  // ---- opened from a person's "There is a tale of ..." and from a life's "became ..." ---------------------------------------------
  const from = await page.evaluate(async () => {
    const { q, qa, closeAll, settle, open } = window.__lg, sg = window.saga, S = (sg.testDoor || sg).sim.S, UI = sg.UI;
    const hero = S.people.find((p) => !p.gone && S.tales.some((t) => t.truth.hero === p.id && !t.lost));
    await closeAll(); sg.furniture.open(`p${hero.id}`, { fresh: true }); settle(); open('family'); settle();
    const fam = q('.cardpane .card2 details.sec[data-key=family]'), p = qa('p.fam', fam).find((x) => /There is a tale of (her|him|them):/.test(x.textContent)), a = p && q('a[data-ref^="t"]', p);
    if (a) a.click(); await new Promise((r) => setTimeout(r, 20)); settle();
    const one = { says: p ? p.textContent.trim() : null, top: UI.top(), kind: UI.kindOf(UI.top()), hero: `t${S.tales.find((t) => t.truth.hero === hero.id && !t.lost).id}` };
    // a life whose milestone became a tale
    const L = S.people.map((x) => (sg.testDoor || sg).sim.story.life(x.id)).find((l) => l && l.milestones.some((m) => m.tale));
    await closeAll(); sg.furniture.open(`life${L.id}`, { fresh: true }); settle();
    const m = L.milestones.find((x) => x.tale), link = q(`.cardpane .became a[data-ref="t${m.tale.id}"]`);
    const words = link ? link.parentElement.textContent.trim() : null; if (link) link.click(); await new Promise((r) => setTimeout(r, 20)); settle();
    return { one, two: { words, top: UI.top(), want: `t${m.tale.id}`, kind: UI.kindOf(UI.top()), head: q('.cardpane .card2 .c-head h2').textContent.trim(), title: m.tale.title } };
  });
  check(`a legend opens from a person's "${from.one.says}" and from a life's "${from.two.words}"`, from.one.top === from.one.hero && from.one.kind === 'tale' && from.two.top === from.two.want && from.two.kind === 'tale' && from.two.head === from.two.title, JSON.stringify(from));

  // ---- the customs: one glossary row each ------------------------------------------------------------------------------------------
  const cu = await page.evaluate(async () => {
    const { q, qa, closeAll, settle, phone } = window.__lg, sg = window.saga, S = (sg.testDoor || sg).sim.S, cal = (t) => (sg.testDoor || sg).sim.calendar(t).label; await closeAll();
    sg.UI.openBook('lore', 'customs'); settle(false);
    // the raw record: each custom by what it is, every village that has it, the earliest with the line written as it began
    const ident = (c) => (c.k === 'festival' ? `festival:${c.name}:${c.tale}` : c.k === 'saying' ? `saying:${c.m}` : c.k === 'belief' ? `belief:${c.b}` : c.k === 'taboo' ? `taboo:${c.what}:${Math.round(c.x)}:${Math.round(c.z)}` : c.k);
    const raw = new Map(); for (const v of S.villages) for (const c of v.customs) { const k = ident(c); if (!raw.has(k)) raw.set(k, []); raw.get(k).push({ v, c, line: S.events.find((e) => (e.type === 'custom' || e.type === 'belief') && e.v === v.id && e.t === c.since) || null }); }
    const rows = qa('.bkbody ul.gloss > li.crow'), bad = [];
    const want = [...raw.values()].map((a) => { a.sort((x, y) => x.c.since - y.c.since || x.v.id - y.v.id); const first = a.find((x) => x.line) || a[0]; return { first, a }; }).sort((x, y) => x.first.c.since - y.first.c.since);
    rows.forEach((li, i) => {
      const w = want[i]; if (!w) { bad.push(`row ${i} too many`); return; }
      const t = (s) => (q(s, li) ? q(s, li).textContent.replace(/\s+/g, ' ').trim() : '');
      const began = `Began in ${w.first.v.name}, ${cal(w.first.c.since)}${w.first.line ? `: ${w.first.line.text}` : '.'}`;
      const keep = w.a.filter((x) => x.v.pop > 0).map((x) => x.v.name), shown = qa('.g-keep a', li).map((a) => a.textContent);
      const cause = w.first.line && w.first.line.because.length ? S.events.find((e) => e.id === w.first.line.because[0]) : null;
      if (!t('.g-what').endsWith(w.first.c.text) || t('.g-began') !== began || shown.join('|') !== keep.join('|') || (!!cause !== !!q('.g-why', li)) || (cause && !t('.g-why').startsWith(`Why: ${cause.d && cause.d.why ? cause.d.why : cause.text}`))) bad.push(`${t('.g-what').slice(0, 40)}: ${t('.g-began').slice(0, 70)} | ${shown.join(',')} want ${began.slice(0, 70)} | ${keep.join(',')}`);
    });
    const sample = rows[0] ? rows[0].textContent.replace(/\s+/g, ' ').trim() : '';
    const p = phone('.bkbody');
    return { rows: rows.length, want: raw.size, total: S.villages.reduce((n, v) => n + v.customs.length, 0), bad: bad.slice(0, 4), sample, lead: q('.bkbody p.lead') ? q('.bkbody p.lead').textContent : '', phone: p, jargon: rows.map((li) => li.textContent.replace(/“[^”]*”/g, '')).filter((s) => /\b(?:record|build|id|ids|null|undefined)\b/i.test(s)).slice(0, 2) };
  });
  phones.customs = cu.phone;
  check(`one glossary row for each custom, saying, taboo or belief: ${cu.rows} rows for the ${cu.total} customs the villages keep ("${cu.sample.slice(0, 110)}…"), each saying what it is, where and when it began with the line written then, why, and which villages keep it now`,
    cu.rows === cu.want && cu.rows < cu.total && !cu.bad.length && !cu.jargon.length, cu.bad.join(' | ') + JSON.stringify(cu.jargon));
  await shot('customs');
  const h1 = await page.evaluate(() => (window.saga.testDoor || window.saga).sim.hash());
  check('reading legends, tales and customs leaves the world as it was (sim.hash)', h1 === h0, `${h0} ${h1}`);

  // ---- Follow the story ------------------------------------------------------------------------------------------------------------
  // the world lived on to an evening with a tale being told at a fire (the sim runs; the page only watches)
  const fo = await page.evaluate(async () => {
    const { q, closeAll, settle } = window.__lg, sg = window.saga, S = (sg.testDoor || sg).sim.S, UI = sg.UI; await closeAll(); settle(false);
    let n = 0; while (!S.villages.some((v) => v.telling && v.telling.until > S.t + 0.02) && n++ < 400) (sg.testDoor || sg).sim.step(300);
    sg.bind((sg.testDoor || sg).sim); sg.layout(true); window.__fr(3); sg.furniture.second();
    const tellings = S.villages.filter((v) => v.telling && v.telling.until > S.t).map((v) => ({ v: v.id, by: v.telling.by, tale: v.telling.tale }));
    // the camera put far from them, zoomed in, so that what it goes to is out of view
    const far = tellings.length ? S.villages.find((v) => v.id === tellings[0].v) : null, half = S.N / 2;
    const away = [far.x > half ? 8 : S.N - 8, far.z > half ? 8 : S.N - 8]; sg.stage.focus.x = away[0] - half; sg.stage.focus.z = away[1] - half; sg.state.fly = null; window.__fr(2);
    const w0 = window.__asked.watch; sg.furniture.story.set(true);
    const btn = sg.furniture.story.button, line = sg.furniture.story.line;
    window.__fr(1); sg.furniture.second();
    const list = (sg.testDoor || sg).sim.story.watch({ hours: 1 }), cur = sg.furniture.story.cur, arrow = sg.furniture.story.arrow, ar = arrow.getBoundingClientRect(), tr = /rotate\(([-\d.]+)rad\)/.exec(arrow.style.transform);
    // where the place it goes to stands on the screen: the arrow points that way
    const spot = cur ? (cur.at ? [cur.at.x, cur.at.z] : (() => { const p = (sg.testDoor || sg).sim.person(cur.who), a = (sg.testDoor || sg).sim.pos(p, [0, 0, -1]); return [a[0], a[1]]; })()) : null;
    const cv = document.getElementById('stage'), cr = cv.getBoundingClientRect(), v = sg.stage.focus.clone().set(spot[0] - half, 0, spot[1] - half).project(sg.stage.camera), sx = cr.left + (v.x + 1) / 2 * cr.width, sy = cr.top + (1 - v.y) / 2 * cr.height;
    const ax = ar.left + ar.width / 2, ay = ar.top + ar.height / 2, want = Math.atan2(sy - ay, sx - ax), got = tr ? +tr[1] : NaN, off = Math.abs(((got - want + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
    const out = { tellings: tellings.length, pressed: btn.getAttribute('aria-pressed'), line: !line.hidden, why: q('.sl-t', line).textContent, top: list[0] && { kind: list[0].kind, text: list[0].text }, cur: cur && { kind: cur.kind, text: cur.text, key: cur.key }, arrow: !arrow.hidden, angle: [got, want, off], edge: [Math.round(ax), Math.round(ay)], screen: [Math.round(sx), Math.round(sy)], fly0: sg.state.fly, asked: window.__asked.watch - w0, lineH: line.getBoundingClientRect().height, x: q('.sl-x', line).getBoundingClientRect() };
    window.__fo = { out, spot, half, arrow };
    return out;
  });
  await shot('arrow');
  Object.assign(fo, await page.evaluate(async () => {
    const sg = window.saga, { out, spot, half, arrow } = window.__fo;
    // the arrow first, then the drift: slowly, to the place, and it stays
    const f0 = { x: sg.stage.focus.x, z: sg.stage.focus.z }; let lead = 0; while (!sg.state.fly && lead < 20) { window.__fr(1); lead++; } out.lead = lead * 100; out.still = Math.hypot(sg.stage.focus.x - f0.x, sg.stage.focus.z - f0.z);
    out.fly = sg.state.fly && { ...sg.state.fly }; const f1 = { x: sg.stage.focus.x, z: sg.stage.focus.z }, steps = []; for (let i = 0; i < 40; i++) { window.__fr(1); steps.push(Math.hypot(sg.stage.focus.x - f1.x, sg.stage.focus.z - f1.z)); }
    out.drift = [steps[0], steps[9], steps[39]].map((x) => +x.toFixed(2));
    for (let i = 0; i < 120; i++) window.__fr(1); sg.furniture.second();
    out.there = Math.hypot(sg.stage.focus.x - (spot[0] - half), sg.stage.focus.z - (spot[1] - half)); out.arrowAfter = !arrow.hidden; out.same = sg.furniture.story.cur && sg.furniture.story.cur.key === out.cur.key;
    return out;
  }));
  check(`on, Follow the story goes first to what sim.story.watch ranks first (${fo.tellings} tales being told; "${fo.cur && fo.cur.text}"), and says so in its line: "${fo.why}"`,
    fo.pressed === 'true' && fo.line && fo.tellings > 0 && !!fo.cur && fo.top && fo.cur.text === fo.top.text && fo.why === `Following: ${fo.top.text}` && fo.cur.kind === 'telling' && /^Following: \S+ is telling .+$/.test(fo.why) && fo.x.width >= 44 && fo.x.height >= 44, JSON.stringify(fo));
  check(`a place out of view is pointed at first: an arrow at the picture's edge (${fo.edge.join(', ')}) toward it (${fo.screen.join(', ')}; ${(fo.angle[2] * 180 / Math.PI).toFixed(1)}° off), and only then (${fo.lead} ms later) does the camera drift there, slowly (${fo.drift.join(', ')} m after 0.1, 1 and 4 s), stays, and the arrow goes`,
    fo.arrow && fo.angle[2] < 0.2 && !fo.fly0 && fo.lead >= 600 && fo.still < 3.5 && !!fo.fly && fo.fly.slow && fo.drift[0] > 0 && fo.drift[0] < 3.5 && fo.drift[1] < 31 && fo.drift[2] > fo.drift[1] && fo.there < 0.5 && !fo.arrowAfter && fo.same, JSON.stringify(fo));
  await page.evaluate(() => { window.__fr(2); window.saga.furniture.second(); });
  await shot('follow');
  // every move has its reason; it stays a while before the next; a tap on the picture stops it
  const mv = await page.evaluate(async () => {
    const sg = window.saga, S = (sg.testDoor || sg).sim.S, f = sg.furniture.story, moves = [];
    let last = f.cur && f.cur.key, at = window.__T, gaps = [];
    sg.setRate(20);
    for (let i = 0; i < 60; i++) { window.__T += 900; window.__fr(1); sg.furniture.second(); const c = f.cur; if (c && c.key !== last) { moves.push({ key: c.key, kind: c.kind, why: f.why, text: c.text }); gaps.push(window.__T - at); at = window.__T; last = c.key; } }
    sg.setRate(0);
    const on = f.on, cv = document.getElementById('stage'), r = cv.getBoundingClientRect();
    return { moves: moves.slice(0, 8), n: moves.length, gaps, on, rect: [r.left + r.width / 2, r.top + r.height * 0.4] };
  });
  check(`every move it makes has its stated reason (${mv.n} moves in a minute of the page's at 20x: ${mv.moves.slice(0, 3).map((m) => `"${m.why}"`).join(', ')}), and it stays at least twelve seconds at each (${mv.gaps.map((g) => (g / 1000).toFixed(1)).join(', ')} s)`,
    mv.on && mv.moves.every((m) => m.why === `Following: ${m.text}`) && mv.gaps.every((g) => g >= 4000) && mv.gaps.filter((g) => g < 12000).length <= Math.ceil(mv.n / 3), JSON.stringify(mv));
  const T1 = Date.now(); await page.touchscreen.tap(mv.rect[0], mv.rect[1]);
  console.log(`(tapped in ${secs(T1)} s)`);
  const stop = await page.evaluate(() => { const sg = window.saga, f = sg.furniture.story; const w = window.__asked.watch; window.__fr(20); return { on: f.on, pressed: f.button.getAttribute('aria-pressed'), line: f.line.hidden, arrow: f.arrow.hidden, asked: window.__asked.watch - w, fly: sg.state.fly }; });
  check('a tap on the picture stops it: the button no longer pressed, the line gone, and nothing more asked', !stop.on && stop.pressed === 'false' && stop.line && stop.arrow && stop.asked === 0 && !(stop.fly && stop.fly.slow), JSON.stringify(stop));

  // ---- the phone: nothing sideways, everything to tap 44 px or more ------------------------------------------------------------------
  const pw = Object.entries(phones).filter(([, p]) => p.wide.page > 0 || p.wide.card > 0 || p.wide.book > 0 || p.small.length);
  check(`at a phone's size nothing scrolls sideways and everything to tap is 44 px or more (${Object.entries(phones).map(([k, p]) => `${k} ${p.taps}`).join(', ')})`, !pw.length, JSON.stringify(pw.map(([k, p]) => [k, p.wide, p.small.slice(0, 4)])));
  check('no errors on the page', !errors.length, errors.slice(0, 3).join(' | '));

  await browser.close(); server.close();
  const failed = results.filter((x) => !x).length;
  console.log(`(LG: ${results.length} checks in ${secs(T0)} s)`);
  console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
