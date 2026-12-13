// UI-1 on the page: the furniture round the picture, the cards, the four books, the first visit, in headless Chromium.
//   sizes    the sizes of ui.md 1.2 (ph 390x844 touch 3x, sd 844x390 touch 3x, tb 820x1180 touch 2x, pn 760x900 mouse 2x,
//            dk 1400x860 mouse 1x; the default run takes ph, sd and dk, 'all' all five): each takes its layout (phone,
//            side, phone, phone, board) and its text step (Larger on the two 3x phones, as their short side is under
//            400 px); nothing scrolls sideways with the picture bare, a person's card, the village's card, a book or the
//            clock pane; the bar's and the card bar's buttons are 44 px or more (and on a touch screen the card's chips
//            too); the person whose card is open stands in the part of the picture the furniture leaves free (the camera
//            rule), and a thing out of that part is flown into it.
//   ids      the books carry every old id: each of build 18's 188 (ui.md 7.2) and the 4 that builds 19 to 25 added to the
//            panel (test/page/UI-1-ids.cjs) reached where it lives now, in a world of ten years, and its probe true; going
//            to all of them leaves sim.hash() as it was.
//   first    the first visit, on a phone that has never seen the page, in the page's own new world: three steps over
//            the picture, the box at the foot of it and the founders above it to tap; a script's tap on a person does not
//            move step 1 on, a real tap does; Next, Done; never shown again (a reload with a new world finds it put away).
//   books    on the phone: each of the four books opens on its content (no paragraph of explanation, its '?' folded
//            away, 44 px, opening and closing its help); every row that is a link, every button, fold and toggle on
//            every page of every book is 44 px or more; a swipe and › step between villages; there is no gallery (art
//            is never a menu entry: no book, page, clock item or button for it).
//   clock    the strip's clock is a button: it opens the clock pane (the speed stops 44 px each).
//   inview   the skip link is the first thing Tab reaches; Enter opens the list of what is in view, nearest the middle
//            first, each row 44 px and in view (saga.ui.visible); a row opens its card; I opens it again, Esc closes it.
//   hooks    saga.ui: open, screenOf, state, visible, and look (the card on top of the stack).
//   back     a kept world come back to after two days away (the keeper's note, time passing while away): the
//            catch-up card says how long went by and who was born and died (the world's own count of what was told
//            meanwhile), then (build 29) up to five headlines of what happened, each led by its date, a link to its line
//            (its card opens), and the smaller things; somebody coming back sees no first visit.
//   kinds    every kind the world holds opens its card in the grammar's one order (head, go, also, voice, now, gauge, why,
//            sections, links, actions); the voice, where there is one, names who speaks, is never empty and never starts
//            with an act label, and no card counts heads ("five of six think"); every link resolves; every section has a
//            one-line summary and a body; the card bar names the kind.
//   picks    the pickers' orders (12 gathering, 35 animal, 80 tree, 85 village among them); hub.pick returns {ref, order,
//            also} from lists of {ref, d}; a tap at the fire's centre opens the fire's card (the gathering rule: the
//            gathering slot is registered, and until conversations are records the fire's centre opens the fire).
//   stack    a person, their house, a grave: history grows by exactly 3; Back twice is the person again; × is the bare
//            picture in one step; a fresh tap with a card open, an Also chip, a book and a second book grow no history;
//            the browser's back (the phone's gesture) steps back a card.
//   decide   a house holds who chose its spot and why: its card shows it as a Why section, with no card of its own.
//   acts     the acts table has talk, cheer, idle, walk and touch, each with real frames (two poses that differ).
//   idle     a live page at rest (the world's clock held, a card open, then a book open): the shell asks for no
//            animation frame and no timer of its own, and the page writes at most one DOM mutation a second
//            (MutationObserver); with the clock running, the mutations a second are counted.
//   patch    an open person card: opening it (the card's model and DOM, median of 8, warm) within 4 ms at the desktop size
//            and 16 ms with the CPU 6x slower (the whole open, with the stack, the board and its layout, reported beside);
//            keeping it (a patch a second, the world living at 1x) within 2 ms a second on average. Timed at the end, with
//            the other lanes done, so that their pages drawing meanwhile are not counted against it.
//   trace    reading leaves no trace: sim.hash() the same after every card, section, pick, and every page of every book.
// Run: node test/page/UI-1.cjs            (about a minute: three sizes)
//      node test/page/UI-1.cjs all        (for a release: all five sizes)
//      ONLY=first,back node test/page/UI-1.cjs   (just those lanes: sizes, first, desk, ids, idle, phone, back)
// Screenshots go to test/page/out/ (not committed): each size with a person's card open, and UI-1-card-person-phone,
// UI-1-books-{village,people,chronicle,lore}-phone, UI-1-sideways-phone, UI-1-stack-desktop and UI-1-first-phone.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');

const root = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'out');
// two worlds: s1_w912 at 10:00 (a village awake, at work and talk: the sizes and the live page) and s13_b19 (lived since build
// 19, with graves and the dead: the cards of every kind, the stack)
const fixture = (f) => zlib.gunzipSync(fs.readFileSync(path.join(root, f))).toString('utf8');
// and saga-b24-y10 (ten years: five villages, the dead, rumours, named places, sickness and its causes: the ids, the books)
const WORLDS = { day: fixture('test/scenes/fixtures/s1_w912@10.save.gz'), graves: fixture('test/saga/fixtures/s13_b19.save.gz'), y10: fixture('test/fixtures/saga-b24-y10.json.gz') };
const MODE = process.argv[2] === 'all' ? 'all' : 'default';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url.startsWith('/ui1/')) { const t = WORLDS[url.slice(5)]; res.writeHead(t ? 200 : 404, { 'content-type': 'text/plain' }); return res.end(t || ''); }
  fs.readFile(path.join(root, url.replace(/\/$/, '/index.html')), (err, data) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(url)] || 'application/octet-stream' }); res.end(data);
  });
});
const SIZES = {
  ph: { vp: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, lay: 'phone', k: 4 / 3 },
  sd: { vp: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, lay: 'side', k: 4 / 3 },
  tb: { vp: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, lay: 'phone', k: 1 },
  pn: { vp: { viewport: { width: 760, height: 900 }, deviceScaleFactor: 2 }, lay: 'phone', k: 1 },
  dk: { vp: { viewport: { width: 1400, height: 860 }, deviceScaleFactor: 1 }, lay: 'board', k: 1 },
};
const GL = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
const results = [], check = (name, pass, detail = '') => { results.push({ name, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}  (${detail})`); };
const T0 = Date.now(), secs = (t) => ((Date.now() - t) / 1000).toFixed(1);
const numbers = {};

// The rAF and timer counter: every call, and those whose caller is one of the shell's files.
const COUNT = () => {
  const own = /page\/(furniture|cards|shell|refs|links|stack|settings|coach|inview|map|clockpane|book_\w+)\.js/;
  window.__ui1 = { raf: 0, rafOwn: 0, timer: 0, timerOwn: 0 };
  const wrap = (name, key) => { const f = window[name].bind(window); window[name] = (...a) => { const c = window.__ui1; c[key]++; const st = (new Error().stack || '').split('\n').slice(2).join('\n'); if (own.test(st)) c[`${key}Own`]++; return f(...a); }; };
  wrap('requestAnimationFrame', 'raf'); wrap('setTimeout', 'timer'); wrap('setInterval', 'timer');
};

async function open(browser, size, query = 'manual=1&rate=0&look=6', { count = false, w = 'day', fold = true, ctx: given = null } = {}) {
  const ctx = given || await browser.newContext(SIZES[size].vp); if (count) await ctx.addInitScript(COUNT);
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.address().port}/saga.html?${query}`);
  await page.waitForFunction(() => window.saga && window.saga.furniture, null, { timeout: 180000, polling: 100 });
  // the world bound with the page's own modules, held still, the first visit put away (unless it is what is tested)
  await page.evaluate(async ([w, fold]) => {
    const sg = window.saga; await document.fonts.ready; if (fold) sg.panel.fold();
    const b = ([...document.scripts].map((s) => s.src || s.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
    // (w null: the page's own new world, as somebody new finds it)
    if (w) { const { createSim } = await import(`./demo/saga/sim.js${b}`), text = await (await fetch(`/ui1/${w}`)).text(); window.__w = w; sg.setRate(0); sg.bind(createSim({ state: text })); }
    sg.layout(true);
    window.__T = 5000; window.__fr = (n) => { for (let i = 0; i < n; i++) { window.__T += 100; sg.frame(window.__T); } };
    window.__fr(3); sg.furniture.second();
    // a step back in history is the browser's to make, later: waited for
    window.__closeAll = async () => { sg.UI.closeAll(); for (let i = 0; i < 200 && (sg.UI.state.stack.length || sg.UI.state.book || sg.UI.state.menu); i++) await new Promise((r) => setTimeout(r, 5)); };
    window.__back = async () => { const d = sg.UI.state.d; sg.UI.back(); for (let i = 0; i < 200 && sg.UI.state.d === d; i++) await new Promise((r) => setTimeout(r, 5)); };
    // the free rect, and where a ground point is on the page (the camera as it is)
    window.__scr = (x, z) => { const S = (sg.testDoor || sg).sim.S, cv = document.getElementById('stage'), r = cv.getBoundingClientRect(), v = sg.stage.focus.clone().set(x - S.N / 2, 0, z - S.N / 2).project(sg.stage.camera); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; };
  }, [w, fold]);
  return { ctx, page, errors };
}
// the page's errors, and the problem box diagnose.js shows (window errors such as a ResizeObserver loop never reach 'pageerror')
async function problems(s) {
  const box = await s.page.evaluate(() => { const el = document.querySelector('pre[role=alert]'); return el ? el.textContent.split('\n').slice(0, 2).join(' ') : ''; });
  return box ? [...s.errors, box] : s.errors;
}

// ---- sizes -----------------------------------------------------------------------------------------------------------
async function sizes(browser, size) {
  const s = await open(browser, size), want = SIZES[size];
  const r = await s.page.evaluate(async () => {
    const sg = window.saga, S = (sg.testDoor || sg).sim.S, v = S.villages.slice().sort((a, b) => b.pop - a.pop)[0];
    const pos = [0, 0], p = S.people.filter((q) => !q.gone && !q.in && q.age > 16 && q.village === v.id).sort((a, b) => { (sg.testDoor || sg).sim.pos(a, pos); const da = Math.hypot(pos[0] - v.x, pos[1] - v.z); (sg.testDoor || sg).sim.pos(b, pos); return da - Math.hypot(pos[0] - v.x, pos[1] - v.z) || a.id - b.id; })[0];
    const out = { lay: sg.furniture.lay, k: +getComputedStyle(document.documentElement).getPropertyValue('--k'), wide: {}, small: [], W: innerWidth, H: innerHeight };
    const wide = (state) => { out.wide[state] = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth; };
    const targets = (state) => { for (const b of document.querySelectorAll('.saga .bar button, .saga .cbar button' + (matchMedia('(pointer:coarse)').matches ? ', .card2 a.chip, .card2 [data-slot=actions] button' : ''))) { const rr = b.getBoundingClientRect(); if (rr.width && rr.height < 44 - 0.5) out.small.push(`${state}: ${b.className || b.textContent.trim().slice(0, 12)} ${rr.height.toFixed(0)} px`); } };
    wide('bare'); targets('bare');
    sg.furniture.open(`p${p.id}`, { fresh: true }); sg.layout(true); window.__fr(30); sg.furniture.second();
    const f = sg.furniture.measure(); (sg.testDoor || sg).sim.pos(p, pos); const at = window.__scr(pos[0], pos[1]);
    out.person = { id: p.id, free: f, at, inside: at[0] >= f.x && at[0] <= f.x + f.w && at[1] >= f.y && at[1] <= f.y + f.h, follow: sg.state.follow, sel: sg.state.sel };
    wide('person'); targets('person');
    await window.__closeAll();
    // the village's card, the camera first turned away from it: its fire flown into the free part
    sg.focusOn(v.x + 40, v.z + 40); window.__fr(2);
    sg.furniture.open(`v${v.id}`, { fresh: true }); sg.layout(true); window.__fr(40);
    const hv = sg.UI.posOf(`v${v.id}`), f2 = sg.furniture.measure(), at2 = window.__scr(hv[0], hv[1]);
    out.village = { inside: at2[0] >= f2.x && at2[0] <= f2.x + f2.w && at2[1] >= f2.y && at2[1] <= f2.y + f2.h, at: at2, free: f2 };
    wide('village'); targets('village');
    await window.__closeAll(); sg.UI.openBook('people'); sg.layout(true); wide('book'); targets('book');
    await window.__closeAll(); sg.UI.toggleMenu('speed'); sg.layout(true); wide('clock'); targets('clock');
    await window.__closeAll();
    sg.furniture.open(`p${p.id}`, { fresh: true }); sg.layout(true); window.__fr(6);
    return out;
  });
  fs.mkdirSync(OUT, { recursive: true }); await s.page.screenshot({ path: path.join(OUT, `UI-1-${size}-person.png`) });
  if (size === 'ph') fs.copyFileSync(path.join(OUT, 'UI-1-ph-person.png'), path.join(OUT, 'UI-1-card-person-phone.png'));
  if (size === 'sd') fs.copyFileSync(path.join(OUT, 'UI-1-sd-person.png'), path.join(OUT, 'UI-1-sideways-phone.png'));
  const wide = Object.entries(r.wide).filter(([, d]) => d > 0);
  check(`${size} ${want.vp.viewport.width}x${want.vp.viewport.height}: layout ${want.lay}, text step ${want.k === 1 ? 'Standard' : 'Larger'}`, r.lay === want.lay && Math.abs(r.k - want.k) < 1e-6, `${r.lay}, --k ${r.k.toFixed(3)}`);
  check(`${size}: nothing scrolls sideways (bare, person, village, book, clock)`, !wide.length, wide.map(([k, d]) => `${k} ${d} px over`).join(', ') || 'none over');
  check(`${size}: the bar's and the card bar's buttons${want.vp.hasTouch ? ', and the card\'s chips,' : ''} are 44 px or more`, !r.small.length, r.small.slice(0, 4).join('; ') || 'all');
  check(`${size}: the person whose card is open stands in the free part of the picture (${Math.round(r.person.free.w)}x${Math.round(r.person.free.h)} at ${Math.round(r.person.free.x)},${Math.round(r.person.free.y)}), chosen and followed`, r.person.inside && r.person.sel === r.person.id && r.person.follow, `at ${r.person.at.map(Math.round).join(',')}`);
  check(`${size}: the village's fire, turned away from, is flown into the free part when its card opens`, r.village.inside, `at ${r.village.at.map(Math.round).join(',')} in ${Math.round(r.village.free.w)}x${Math.round(r.village.free.h)}`);
  { const e = await problems(s); check(`${size}: no page errors`, !e.length, e.join(' | ').slice(0, 300) || 'none'); }
  await s.ctx.close();
}

// ---- kinds, picks, stack, decisions, acts, patch, trace (one desktop page) ------------------------------------------------
async function desk(browser) {
  const s = await open(browser, 'dk', undefined, { w: 'graves' }), t = Date.now();
  const r = await s.page.evaluate(async () => {
    const sg = window.saga, UI = sg.UI, S = (sg.testDoor || sg).sim.S, sim = (sg.testDoor || sg).sim, out = {};
    const v = S.villages.slice().sort((a, b) => b.pop - a.pop)[0], pos = [0, 0];
    const living = S.people.filter((q) => !q.gone && q.age > 16 && q.village === v.id);
    const B = (k) => S.buildings.find((b) => b.kind === k && b.v === v.id) || S.buildings.find((b) => b.kind === k);
    const house = S.buildings.find((b) => b.kind === 'hut' && b.owner && b.why) || B('hut'), field = B('field'), store = S.buildings.find((b) => !['hut', 'field', 'hearth'].includes(b.kind)), hearth = B('hearth');
    const tree = S.trees.find((x) => !x.stump), stump = S.trees.find((x) => x.stump), dead = Object.values(S.dead).find((d) => d.grave) || Object.values(S.dead)[0];
    const custom = v.customs?.[0], cref = custom ? UI.refOf('custom', custom, v.id) : null;
    const refs = {
      person: `p${living[0].id}`, dead: dead && `p${dead.id}`, village: `v${v.id}`, event: `e${S.events[S.events.length - 1].id}`, tale: S.tales[0] && `t${S.tales[0].id}`, custom: cref,
      fire: hearth && `b${hearth.id}`, house: house && `b${house.id}`, field: field && `b${field.id}`, building: store && `b${store.id}`, grave: S.graves[0] && `g${S.graves[0].id}`,
      animal: S.animals[0] && `an${S.animals[0].id}`, lamp: S.lamps?.[0] && `lp${S.lamps[0].id}`, tree: tree && `tr${tree.id}`, stump: stump && `tr${stump.id}`, place: S.places?.[0] && `pl${S.places[0].id}`,
      outbreak: S.outbreaks?.[0] && `ob${S.outbreaks[0].id}`, weather: 'wx0',
    };
    // -- every kind's card, in one order
    const SLOTS = ['head', 'go', 'also', 'voice', 'now', 'gauge', 'why', 'sections', 'links', 'actions'];
    const LABEL = /^“?\s*[A-Z][a-z]+(?: [a-z]+){0,2}: /, COUNTED = /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+) of (?:the )?(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+|them|us) (?:think|say|agree)/i;
    out.kinds = [];
    for (const [want, ref] of Object.entries(refs)) {
      if (!ref || !UI.resolve(ref)) { out.kinds.push({ want, ref, none: true }); continue; }
      sg.furniture.open(ref, { fresh: true }); sg.furniture.second();
      const c = document.querySelector('.card2'), slots = [...c.children].map((e) => e.dataset.slot);
      const fig = c.querySelector(':scope > figure.voice'), cap = fig?.querySelector('figcaption')?.textContent.trim() || '', q = fig?.querySelector('blockquote')?.textContent.trim() || '';
      const secs = [...c.querySelectorAll('[data-slot=sections] details.sec')];
      for (const d of secs) d.open = true; await new Promise((ok) => setTimeout(ok, 0));
      const bodies = secs.map((d) => [d.dataset.key, d.querySelector('.sum')?.textContent.trim() || '', d.querySelector('.sbody')?.textContent.trim() || '']);
      for (const d of secs) d.open = false; await new Promise((ok) => setTimeout(ok, 0));
      const links = [...c.querySelectorAll('a[data-ref]')].map((a) => a.dataset.ref), dead = links.filter((x) => !UI.resolve(x));
      out.kinds.push({
        want, ref, kind: UI.kindOf(ref), word: document.querySelector('.cbar .ckind').textContent, slots, ordered: slots.every((x, i) => SLOTS.indexOf(x) >= 0 && (i === 0 || SLOTS.indexOf(x) > SLOTS.indexOf(slots[i - 1]))) && slots[0] === 'head',
        voice: fig ? { cap, q, ok: !!cap && q.replace(/[“”\s]/g, '').length > 0 && !LABEL.test(q) } : null, counted: COUNTED.test(c.textContent), now: c.querySelector('[data-slot=now]')?.textContent.trim() || '',
        empty: bodies.filter(([, sum, body]) => !sum || !body).map(([k]) => k), nsec: bodies.length, links: links.length, dead,
      });
    }
    // -- picks
    out.pickers = UI.pickers();
    const hub = await import(`./demo/saga/page/hub.js${([...document.scripts].map((x) => x.src || x.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1]}`);
    const an = S.animals.find((a) => a.type !== 'carcass') || S.animals[0], hit = an ? hub.pick(an.x, an.z, 16) : null;
    out.pick = hit ? { ref: hit.ref, order: hit.order, also: hit.also, keys: Object.keys(hit), all: Array.isArray(hit.all) && hit.all[0] === hit.ref && hit.all.every((x) => typeof x === 'string') && typeof hit.d === 'number', want: `an${an.id}` } : null;
    await window.__closeAll();
    const tapped = hearth ? (sg.furniture.tap(hearth.x + 0.5, hearth.z + 0.5, 16), UI.top()) : null;
    out.fireTap = { ref: tapped, kind: tapped && UI.kindOf(tapped), text: document.querySelector('.card2')?.textContent || '' };
    // -- the stack and the history rule
    await window.__closeAll();
    const L0 = history.length, st = {};
    const who = S.people.find((q) => !q.gone && q.village === v.id && q.age > 16 && q.home && S.buildings.some((b) => b.id === q.home)), home = S.buildings.find((b) => b.id === who.home);
    // (how far history grew: the entries above the bare picture, d, which history.state carries too; history.length
    // alone also counts entries left ahead of the bare picture by an earlier ×, which a push replaces)
    sg.furniture.open(`p${who.id}`, { fresh: true }); const Lp = history.length; UI.open(`b${home.id}`); UI.open(`g${S.graves[0].id}`);
    st.grew = UI.state.d; st.entry = history.state?.ui?.d; st.pushed = history.length - Lp + 1; st.stack = UI.state.stack.slice();
    await window.__back(); await window.__back(); st.afterBack = UI.top(); st.wantBack = `p${who.id}`;
    UI.open(`b${home.id}`); UI.open(`g${S.graves[0].id}`);
    await window.__closeAll(); st.closed = { stack: UI.state.stack.length, d: UI.state.d, book: UI.state.book, menu: UI.state.menu };
    sg.furniture.open(`p${who.id}`, { fresh: true }); const L1 = history.length;
    const other = living.find((p) => p.id !== who.id && p.id !== living[0].id) || living.find((p) => p.id !== who.id);
    sg.furniture.open(`p${other.id}`, { fresh: true, also: [`p${who.id}`] }); st.fresh = history.length - L1;
    const chip = document.querySelector('.card2 [data-slot=also] a[data-ref]'); if (chip) chip.click(); st.alsoTop = UI.top(); st.also = history.length - L1; st.chip = !!chip;
    UI.openBook('chronicle'); st.book = history.length - L1; UI.openBook('lore'); st.book2 = history.length - L1; st.bookNow = UI.state.book?.id;
    sg.furniture.open(`p${who.id}`); UI.open(`b${home.id}`);
    const d0 = UI.state.d; history.back(); for (let i = 0; i < 200 && UI.state.d === d0; i++) await new Promise((ok) => setTimeout(ok, 5));
    st.gesture = UI.top(); st.gestureWant = `p${who.id}`;
    await window.__closeAll();
    out.stack = st;
    // -- decisions: a house shows who chose its spot, as a Why section
    if (house) {
      sg.furniture.open(`b${house.id}`, { fresh: true });
      const sec = [...document.querySelectorAll('.card2 [data-slot=sections] [data-key^="why-"]')].map((e) => ({ key: e.dataset.key, label: e.querySelector('summary b')?.textContent || '', sum: e.querySelector('.sum')?.textContent || '' }));
      out.decide = { sec, owner: house.owner ? sim.person(house.owner)?.name : null, why: house.why || '' };
    }
    // -- acts: the rows, and real frames (two poses of each that differ)
    let e = sg.folk.values().next().value;
    if (!e) { const p = living.find((q) => q.age > 16) || living[0]; sg.bakePerson(sg.news.people.get(p.id)); e = sg.folk.get(p.id); }        // (drawn from the page's copy of them: news.js)        // (at dawn nobody may be out of doors yet)
    out.acts = ['talk', 'cheer', 'idle', 'walk', 'touch'].map((name) => {
      const row = sg.ACTS[name]; if (!row || !e) return { name, row: !!row };
      const f = e.kit.pose(name), snap = () => { const a = []; e.model.object.traverse((o) => { a.push(o.position.x.toFixed(4), o.position.y.toFixed(4), o.quaternion.x.toFixed(4), o.quaternion.y.toFixed(4), o.quaternion.z.toFixed(4)); }); return a.join(','); };
      f(e.model.object, 0.25 / row[0]); const a = snap(); f(e.model.object, (1.25) / row[0]); const b = snap();
      return { name, row: true, frames: row[0], differ: a !== b };
    });
    try { sg.bakeAct(e, 'touch'); out.baked = e.acts.has('touch'); } catch (err) { out.baked = String(err); }
    e.pose(e.model.object, 0);
    await window.__closeAll();
    return out;
  });
  const kinds = r.kinds.filter((k) => !k.none), none = r.kinds.filter((k) => k.none).map((k) => k.want);
  const bad = kinds.filter((k) => !k.ordered || (k.voice && !k.voice.ok) || k.counted || !k.now || k.empty.length || k.dead.length || !k.word);
  check(`every kind the world holds opens its card in the grammar's one order (${kinds.length} kinds: ${kinds.map((k) => k.kind).join(', ')})`, kinds.length >= 14 && !bad.length,
    bad.length ? bad.slice(0, 3).map((k) => `${k.want} ${k.ref}: ${k.slots.join(' ')}${k.voice && !k.voice.ok ? `; voice "${k.voice.cap}" "${k.voice.q.slice(0, 40)}"` : ''}${k.counted ? '; counts heads' : ''}${!k.now ? '; no now-line' : ''}${k.empty.length ? `; empty ${k.empty.join(',')}` : ''}${k.dead.length ? `; dead links ${k.dead.join(',')}` : ''}`).join(' // ') : `none in this world: ${none.join(', ') || 'none'}; ${kinds.reduce((n, k) => n + k.nsec, 0)} sections, ${kinds.reduce((n, k) => n + k.links, 0)} links`);
  const voiced = kinds.filter((k) => k.voice);
  check(`the voice names who speaks, is never empty and never starts with an act label (${voiced.length} cards with a voice: ${voiced.map((k) => k.kind).join(', ')})`, voiced.length >= 2 && voiced.every((k) => k.voice.ok), voiced.map((k) => `${k.voice.cap}: ${k.voice.q.slice(0, 40)}`).join(' // '));
  const ord = Object.fromEntries(r.pickers.map((p) => [p.kind, p.order]));
  check(`the pickers in the record's orders (${r.pickers.map((p) => `${p.order} ${p.kind}`).join(', ')})`, ord.gathering === 12 && ord.animal === 35 && ord.tree === 80 && ord.village === 85 && ord.person < ord.gathering && ord.fire < ord.building, '');
  check('hub.pick returns {ref, order, also} (and all it found, nearest first in the order), gathered from the pickers\' lists of {ref, d}', r.pick && r.pick.ref === r.pick.want && r.pick.order === 35 && Array.isArray(r.pick.also) && r.pick.all, r.pick ? `${r.pick.ref} order ${r.pick.order}, also [${r.pick.also.join(', ')}], keys ${r.pick.keys.join(',')}` : 'no animal');
  check("a tap at the fire's centre opens the fire's card (the gathering slot, until conversations are records), with no head counted", r.fireTap.kind === 'fire' && !/ of \w+ think/.test(r.fireTap.text), `${r.fireTap.ref} (${r.fireTap.kind})`);
  const st = r.stack;
  check('person, house, grave: history grows by exactly 3', st.grew === 3 && st.entry === 3 && st.pushed === 3 && st.stack.length === 3, `${st.grew} entries above the bare picture (history.state's ${st.entry}, ${st.pushed} pushed): ${st.stack.join(' > ')}`);
  check('Back twice is the person again', st.afterBack === st.wantBack, st.afterBack);
  check('× is the bare picture in one step', !st.closed.stack && !st.closed.d && !st.closed.book && !st.closed.menu, JSON.stringify(st.closed));
  check('a fresh tap with a card open, an Also chip, a book and a second book grow no history', st.fresh === 0 && st.chip && st.also === 0 && st.book === 0 && st.book2 === 0 && st.bookNow === 'lore', `${st.fresh}, ${st.also} (chip opened ${st.alsoTop}), ${st.book}, ${st.book2}`);
  check("the browser's back (the phone's gesture) steps back a card", st.gesture === st.gestureWant, st.gesture);
  check('a house shows who chose its spot and why as a Why section of its card', r.decide && r.decide.sec.length === 1 && r.decide.sec[0].label === 'Why it stands here' && r.decide.owner && r.decide.sec[0].sum.includes(r.decide.owner), r.decide ? `${r.decide.sec.map((x) => `${x.key}: ${x.label}: ${x.sum.slice(0, 80)}`).join('; ')}` : 'no house');
  check(`the acts table has talk, cheer, idle, walk and touch, each with real frames (${r.acts.map((a) => `${a.name} ${a.frames}`).join(', ')}); touch bakes`, r.acts.every((a) => a.row && a.frames >= 2 && a.differ) && r.baked === true, r.acts.filter((a) => !a.row || !a.differ).map((a) => a.name).join(', ') || `baked: ${r.baked}`);
  // the stack, as it stands on a desktop: a person, their house, a grave
  await s.page.evaluate(async () => {
    const sg = window.saga, S = (sg.testDoor || sg).sim.S, v = S.villages.slice().sort((a, b) => b.pop - a.pop)[0];
    const who = S.people.find((q) => !q.gone && q.village === v.id && q.age > 16 && q.home && S.buildings.some((b) => b.id === q.home));
    await window.__closeAll(); sg.furniture.open(`p${who.id}`, { fresh: true }); sg.UI.open(`b${who.home}`); sg.UI.open(`g${S.graves[0].id}`); sg.layout(true); window.__fr(20); sg.furniture.second();
  });
  await s.page.screenshot({ path: path.join(OUT, 'UI-1-stack-desktop.png') });
  // reads leave no trace: the same reads again on a fresh bind, the hash before and after
  const trace = await s.page.evaluate(async () => {
    const sg = window.saga, UI = sg.UI, b = ([...document.scripts].map((x) => x.src || x.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
    const { createSim } = await import(`./demo/saga/sim.js${b}`), text = await (await fetch(`/ui1/${window.__w}`)).text();
    await window.__closeAll(); sg.setRate(0); sg.bind(createSim({ state: text })); window.__fr(2);
    const S = (sg.testDoor || sg).sim.S, h0 = (sg.testDoor || sg).sim.hash(), save0 = (sg.testDoor || sg).sim.save(); let n = 0;
    const refs = [...S.people.slice(0, 12).map((p) => `p${p.id}`), ...Object.keys(S.dead).slice(0, 4).map((id) => `p${id}`), ...S.villages.map((v) => `v${v.id}`), ...S.events.slice(-12).map((e) => `e${e.id}`), ...S.tales.slice(0, 6).map((t) => `t${t.id}`), ...S.buildings.slice(0, 30).map((x) => `b${x.id}`), ...S.graves.slice(0, 4).map((g) => `g${g.id}`), ...S.animals.slice(0, 6).map((a) => `an${a.id}`), ...S.trees.slice(0, 6).map((x) => `tr${x.id}`), 'wx0'];
    for (const v of S.villages) for (const c of v.customs || []) refs.push(UI.refOf('custom', c, v.id));
    for (const ref of refs) { if (!UI.resolve(ref)) continue; const m = UI.model(ref); if (!m) continue; n++; for (const sct of m.sections) UI.body(ref, sct.key); sg.furniture.open(ref, { fresh: true }); sg.furniture.second(); }
    for (let x = 0; x < S.N; x += 7) for (let z = 0; z < S.N; z += 7) UI.pickAt(x + 0.5, z + 0.5, 16);
    // every page of every book, drawn and patched, and the list of what is in view
    let pages = 0;
    for (const bk of UI.books()) for (const pg of bk.pages ? bk.pages() : [{ id: null }]) { UI.openBook(bk.id, pg.id ?? undefined); sg.panel.update(true); sg.furniture.second(); pages++; }
    await window.__closeAll(); sg.furniture.inview.show(); sg.furniture.inview.hide();
    return { same: (sg.testDoor || sg).sim.hash() === h0 && (sg.testDoor || sg).sim.save() === save0, h0, h1: (sg.testDoor || sg).sim.hash(), n, pages };
  });
  check(`reading leaves no trace: sim.hash() and the save the same after ${trace.n} cards with every section read, a pick every 7 tiles, all ${trace.pages} pages of the books and the list of what is in view`, trace.same, `${trace.h0} / ${trace.h1}`);
  { const e = await problems(s); check('desktop: no page errors', !e.length, e.join(' | ').slice(0, 300) || 'none'); }
  console.log(`(desktop in ${secs(t)} s)`);
  return s;                                                  // (kept open for the timings, at the end)
}

// ---- patch: opening a person's card and keeping it, timed with the other lanes done -------------------------------------
async function timing(s) {
  const t = Date.now();
  const r = await s.page.evaluate(async () => {
    const sg = window.saga, UI = sg.UI, S = (sg.testDoor || sg).sim.S, v = S.villages.slice().sort((a, b) => b.pop - a.pop)[0], living = S.people.filter((q) => !q.gone && q.age > 16 && q.village === v.id);
    await window.__closeAll();
    // opening a person's card, warm: the card alone (model and DOM) and the whole open (the stack, the board, its layout)
    const a1 = living[1] || living[0], a2 = living[2] || living[0], ms = [], all = [];
    for (let i = 0; i < 10; i++) {
      const ref = `p${(i % 2 ? a1 : a2).id}`, t0 = performance.now();
      sg.furniture.open(ref, { fresh: true }); void document.querySelector('.board').offsetHeight;
      all.push(performance.now() - t0); ms.push(sg.furniture.cards.ms);
    }
    // keeping it: a patch a second, the world living at 1x
    const patch = [], writes = [], w0 = () => UI.writes ?? 0;
    sg.setRate(1);
    for (let i = 0; i < 12; i++) { window.__fr(10); const w = w0(), t0 = performance.now(); sg.furniture.cards.patch(); patch.push(performance.now() - t0); writes.push(w0() - w); }
    sg.setRate(0);
    return { open: { card: ms.slice(2), all: all.slice(2) }, patch: { ms: patch.slice(2), writes: writes.slice(2) } };
  });
  const med = (l) => { const v = l.slice().sort((a, b) => a - b); return (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2; }, max = (l) => Math.max(...l);
  const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
  numbers.openCard = med(r.open.card); numbers.openAll = med(r.open.all); numbers.patch = med(r.patch.ms); numbers.patchMean = mean(r.patch.ms); numbers.patchMax = max(r.patch.ms); numbers.patchWrites = med(r.patch.writes);
  check(`a person's card opens in ${numbers.openCard.toFixed(2)} ms (the card: model and DOM; ${numbers.openAll.toFixed(2)} ms with the stack, the board and its layout), medians of 8 warm: within 4 ms`, numbers.openCard <= 4, `card ${r.open.card.map((x) => x.toFixed(1)).join(' ')}; all ${r.open.all.map((x) => x.toFixed(1)).join(' ')}`);
  check(`kept: a patch a second costs ${numbers.patchMean.toFixed(2)} ms a second on average (median ${numbers.patch.toFixed(2)}, at most ${numbers.patchMax.toFixed(2)}), writing ${numbers.patchWrites} DOM values: within 2 ms`, numbers.patchMean <= 2, r.patch.ms.map((x) => x.toFixed(2)).join(' '));
  // the same open and patch with the CPU 6x slower
  const cdp = await s.ctx.newCDPSession(s.page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  const slow = await s.page.evaluate(async () => {
    const sg = window.saga, S = (sg.testDoor || sg).sim.S, v = S.villages.slice().sort((a, b) => b.pop - a.pop)[0], living = S.people.filter((q) => !q.gone && q.age > 16 && q.village === v.id), ms = [], all = [], patch = [];
    for (let i = 0; i < 10; i++) { const ref = `p${living[i % 2 + 1].id}`, t0 = performance.now(); sg.furniture.open(ref, { fresh: true }); void document.querySelector('.board').offsetHeight; all.push(performance.now() - t0); ms.push(sg.furniture.cards.ms); }
    sg.setRate(1); for (let i = 0; i < 8; i++) { window.__fr(10); const t0 = performance.now(); sg.furniture.cards.patch(); patch.push(performance.now() - t0); } sg.setRate(0);
    return { card: ms.slice(2), all: all.slice(2), patch: patch.slice(2) };
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  numbers.openCard6 = med(slow.card); numbers.openAll6 = med(slow.all); numbers.patch6 = med(slow.patch);
  check(`with the CPU 6x slower a person's card opens in ${numbers.openCard6.toFixed(2)} ms (${numbers.openAll6.toFixed(2)} ms with the board's layout): within 16 ms; a patch takes ${numbers.patch6.toFixed(2)} ms`, numbers.openCard6 <= 16, `card ${slow.card.map((x) => x.toFixed(1)).join(' ')}; all ${slow.all.map((x) => x.toFixed(1)).join(' ')}`);
  { const e = await problems(s); check('timings: no page errors', !e.length, e.join(' | ').slice(0, 300) || 'none'); }
  await s.ctx.close();
  console.log(`(timings in ${secs(t)} s)`);
}

// ---- idle: a live page at rest -------------------------------------------------------------------------------------------
async function idle(browser) {
  const t = Date.now(), s = await open(browser, 'dk', 'rate=0&look=0', { count: true });
  // a person's card open, then the counters and a MutationObserver over 5 s with the world's clock held
  await s.page.evaluate(() => {
    const sg = window.saga, S = (sg.testDoor || sg).sim.S, v = S.villages.slice().sort((a, b) => b.pop - a.pop)[0], p = S.people.find((q) => !q.gone && !q.in && q.age > 16 && q.village === v.id);
    sg.setRate(0); sg.furniture.open(`p${p.id}`, { fresh: true });
    window.__muts = 0; new MutationObserver((l) => { window.__muts += l.length; }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
  });
  await s.page.waitForTimeout(2500);                         // (the open's own writes, and the camera's flight, done)
  const read = () => s.page.evaluate(() => ({ ...window.__ui1, muts: window.__muts, writes: window.saga.UI.writes ?? 0 }));
  const a = await read(); await s.page.waitForTimeout(5000); const b = await read();
  await s.page.evaluate(() => window.saga.setRate(1)); await s.page.waitForTimeout(1500);
  const c = await read(); await s.page.waitForTimeout(5000); const d = await read();
  const held = { raf: b.raf - a.raf, rafOwn: b.rafOwn - a.rafOwn, timer: b.timer - a.timer, timerOwn: b.timerOwn - a.timerOwn, muts: (b.muts - a.muts) / 5 };
  const run = { rafOwn: d.rafOwn - c.rafOwn, timerOwn: d.timerOwn - c.timerOwn, muts: (d.muts - c.muts) / 5 };
  // a book open (the People book: its households, faces and marks), the clock held again
  await s.page.evaluate(async () => { const sg = window.saga; sg.setRate(0); await window.__closeAll(); sg.UI.openBook('people', 'all'); });
  await s.page.waitForTimeout(1500);
  const e = await read(); await s.page.waitForTimeout(5000); const g = await read();
  const book = { rafOwn: g.rafOwn - e.rafOwn, timerOwn: g.timerOwn - e.timerOwn, muts: (g.muts - e.muts) / 5 };
  numbers.idle = { held, run, book };
  check(`at rest (the clock held, a card open, 5 s): the shell asked for ${held.rafOwn} animation frames and ${held.timerOwn} timers of its own, and the page made ${held.muts.toFixed(1)} DOM mutations a second (at most 1)`, held.rafOwn === 0 && held.timerOwn === 0 && held.muts <= 1, `the page's own frame loop asked for ${held.raf} frames and ${held.timer} timers meanwhile`);
  check(`with the clock running at 1x (5 s): ${run.muts.toFixed(1)} DOM mutations a second, still no frame or timer of the shell's own`, run.rafOwn === 0 && run.timerOwn === 0, `${run.rafOwn} frames, ${run.timerOwn} timers`);
  check(`a book open (People), the clock held (5 s): ${book.rafOwn} frames and ${book.timerOwn} timers of the shell's own, ${book.muts.toFixed(1)} DOM mutations a second (at most 1)`, book.rafOwn === 0 && book.timerOwn === 0 && book.muts <= 1, JSON.stringify(book));
  { const e = await problems(s); check('idle: no page errors', !e.length, e.join(' | ').slice(0, 300) || 'none'); }
  await s.ctx.close();
  console.log(`(idle in ${secs(t)} s)`);
}

// ---- ids: every id the old panel and page exposed, reached where it lives now ---------------------------------------------
async function ids(browser) {
  const t = Date.now(), IDS = require('./UI-1-ids.cjs'), ctx = await browser.newContext({ ...SIZES.dk.vp, bypassCSP: true }), s = await open(browser, 'dk', undefined, { w: 'y10', ctx });
  await s.page.evaluate(() => {
    const sg = window.saga, UI = sg.UI, S = (sg.testDoor || sg).sim.S, sim = (sg.testDoor || sg).sim, alive = (p) => p && !p.gone && !S.dead[p.id];
    const living = S.people.filter((p) => alive(p) && p.age > 16), first = (l, ...tests) => { for (const f of tests) { const x = l.find(f); if (x) return x; } return l[0]; };
    const fam = (p) => p.mother || p.father || p.spouse || p.kids.length, skilled = (p) => Object.values(p.skill).some((x) => x >= 1);
    const person = first(living, (p) => p.say && p.mind.length && Object.keys(p.lore || {}).length && p.why.length && p.whyT != null && Object.keys(p.rel).length && fam(p) && skilled(p), (p) => p.say && p.why.length);
    const rumour = S.rumours.find((r) => r.open && alive(sim.person(r.about)));
    const tale = S.tales.find((x) => !x.far && !x.lost && x.ev && S.events.some((e) => e.id === x.ev) && S.villages.some((v) => sim.held(x, v).ver != null));
    const came = S.tales.find((x) => Object.keys(x.stone || {}).length || S.people.some((p) => p.named === x.id) || S.events.some((e) => e.d && e.d.tale === x.id));
    const sick = S.events.slice().reverse().find((e) => ['sick', 'ill', 'outbreak'].includes(e.type) && sim.C.sickBecause?.(e));
    const dead = Object.values(S.dead).find((d) => d.grave && !d.left && S.graves.some((g) => g.id === d.grave));
    const R = (pre, x) => (x ? `${pre}${x.id}` : null), bush = S.nodes.find((n) => n.type === 'bush');
    window.__CARD = {
      person: R('p', person), epithet: R('p', living.find((p) => p.epithet)), rumoured: rumour ? `p${rumour.about}` : null,
      bodied: R('p', living.find((p) => p.wounds.length || p.marks.length || p.sick || p.preg || p.coat > 0)), hero: R('p', living.find((p) => S.tales.some((x) => x.truth.hero === p.id) || p.named)),
      dead: R('p', dead), grave: R('g', S.graves[0]), tale: R('t', tale), changed: R('t', S.tales.find((x) => x.vers.length > 1)), came: R('t', came), sickevent: R('e', sick),
      village: R('v', S.villages.slice().sort((a, b) => b.pop - a.pop)[0]), building: R('b', S.buildings.find((b) => b.prog < 1) || S.buildings.find((b) => !['hut', 'field', 'hearth'].includes(b.kind))),
      animal: R('an', S.animals.find((a) => a.type !== 'carcass')), lamp: R('lp', (S.lamps || [])[0]), tree: R('tr', S.trees.find((x) => !x.stump && x.age >= 10)), bush: R('tr', bush), place: R('pl', S.places[0]),
    };
    // the helpers each probe has at hand
    const q = (x) => document.querySelector(x), qa = (x) => [...document.querySelectorAll(x)], txt = (e) => (e ? e.textContent : '');
    const card = () => qa('.board .card2').find((c) => c.offsetParent !== null) || null;
    const sec = (k) => card()?.querySelector(`[data-key="${k}"]`) || null, slot = (k) => card()?.querySelector(`:scope > [data-slot="${k}"]`) || null;
    const body = (k) => { const ref = card()?.dataset.ref, b = ref ? UI.body(ref, k) : null; if (b == null) return ''; if (typeof b !== 'string') return b.textContent; const d = document.createElement('div'); d.innerHTML = b; return d.textContent; };
    const until = async (f, ms = 3000) => { const end = performance.now() + ms; while (!f()) { if (performance.now() > end) return false; await new Promise((r) => setTimeout(r, 10)); } return true; };
    // (the probes are the test's own code compiled in the page: its context bypasses saga.html's CSP, which allows no eval)
    const AF = Object.getPrototypeOf(async function () {}).constructor;
    window.__probe = (src) => new AF('q', 'qa', 'txt', 'top', 'sec', 'body', 'slot', 'bk', 'until', 'UI', 'sg', 'S', 'sim', src)(q, qa, txt, () => UI.top(), sec, body, slot, () => txt(q('.bkbody')), until, UI, sg, S, sim);
    window.__go = async (where) => {
      const f = sg.furniture; f.inview.hide(); if (f.coach.on) f.coach.skip(); if (sg.state.tool) f.escape(); if (f.map.ui.big) f.map.showMap(false);
      UI.setAttr(q('.catchup'), 'hidden', true);
      await window.__closeAll();
      const [k, a, b] = where.split(':');
      if (k === 'coach') f.coach.start();
      else if (k === 'book') UI.openBook(a, b);
      else if (k === 'menu') UI.toggleMenu(a);
      else if (k === 'card') { const ref = window.__CARD[a]; if (!ref || !UI.resolve(ref)) throw new Error(`no ${a} in this world`); f.open(ref, { fresh: true }); }
      f.second();
    };
    window.__h0 = sim.hash();
  });
  const out = [];
  for (const [id, where, probe, note] of IDS) {
    if (where === 'src') {
      const [file, re] = probe; let ok = false, why = '';
      try { ok = new RegExp(re).test(fs.readFileSync(path.join(root, file), 'utf8')); } catch (e) { why = e.message; }
      out.push({ id, where, note, ok, why: ok ? '' : why || `${file} does not say so` }); continue;
    }
    const r = await s.page.evaluate(async ([where, probe]) => { try { await window.__go(where); return { ok: !!(await window.__probe(probe)) }; } catch (e) { return { ok: false, why: e.message }; } }, [where, probe]);
    out.push({ id, where, note, ...r });
  }
  const trace = await s.page.evaluate(async () => { await window.__go('bare'); return { same: (window.saga.testDoor || window.saga).sim.hash() === window.__h0, h1: (window.saga.testDoor || window.saga).sim.hash(), h0: window.__h0 }; });
  const failed = out.filter((x) => !x.ok), b18 = out.filter((x) => !x.id.startsWith('X')), kinds = {};
  for (const x of out) { const k = x.where.split(':')[0]; kinds[k] = (kinds[k] || 0) + 1; }
  numbers.ids = { all: out.length, reached: out.length - failed.length, b18: b18.length, b18reached: b18.filter((x) => x.ok).length, added: out.length - b18.length, live: out.filter((x) => x.where !== 'src').length, src: kinds.src || 0, replaced: out.filter((x) => x.note && !x.id.startsWith('X')).length };
  check(`the books carry every old id: ${out.length - failed.length} of ${out.length} reached where they live now (build 18's ${b18.filter((x) => x.ok).length} of ${b18.length}, ui.md 7.2; and ${out.length - b18.length - failed.filter((x) => x.id.startsWith('X')).length} of ${out.length - b18.length} that builds 19 to 25 added to the panel)`, !failed.length,
    failed.length ? failed.map((x) => `${x.id} (${x.where}): ${x.why || 'its probe is false'}`).join('; ').slice(0, 900) : `${numbers.ids.live} on the live page (${Object.entries(kinds).filter(([k]) => k !== 'src').map(([k, n]) => `${n} ${k}`).join(', ')}), ${numbers.ids.src} in the page's code (gestures, keeper, renderer); ${numbers.ids.replaced} whose build-18 form is gone by design, reached in what stands in its place`);
  check('going to every one of them leaves sim.hash() as it was', trace.same, `${trace.h0} / ${trace.h1}`);
  { const e = await problems(s); check('ids: no page errors', !e.length, e.join(' | ').slice(0, 300) || 'none'); }
  await s.ctx.close();
  console.log(`(ids in ${secs(t)} s)`);
}

// ---- first: the first visit, on a phone that has never seen the page ----------------------------------------------------------
async function first(browser) {
  const t = Date.now(), ctx = await browser.newContext(SIZES.ph.vp), s = await open(browser, 'ph', 'seed=3&rate=0&look=6', { fold: false, ctx, w: null });         // (not ?manual: as the page is opened, its camera on the village)
  const a = await s.page.evaluate(() => {
    const sg = window.saga, UI = sg.UI, S = (sg.testDoor || sg).sim.S, c = sg.furniture.coach, f = S.events.find((e) => e.type === 'founding');
    sg.furniture.second();
    const el = document.querySelector('.coach'), fr = sg.furniture.measure(), top = el.getBoundingClientRect().top, cv = document.getElementById('stage');
    // on a phone the box stands low, and the camera has the village above it: folk to tap, clear of the box
    const above = S.people.filter((p) => !p.gone && !p.in).map((p) => sg.ui.screenOf(`p${p.id}`)).filter((xy) => xy && xy[0] > fr.x + 8 && xy[0] < fr.x + fr.w - 8 && xy[1] > fr.y + 8 && xy[1] < top - 8 && document.elementFromPoint(xy[0], xy[1]) === cv).length;
    return { above, on: c.on, step: c.step, shown: !el.hidden, n: el.querySelector('.ck-n').textContent, title: el.querySelector('.ck-t').textContent, next: el.querySelector('.ck-next').hidden, wait: !el.querySelector('.ck-wait').hidden, founding: !!f && el.querySelector('.ck-x').textContent.includes(f.text.slice(0, 30)), coached: UI.get('coached') };
  });
  await s.page.screenshot({ path: path.join(OUT, 'UI-1-first-phone.png') });
  // a script's tap on a person: their card opens, the step stays
  a.scripted = await s.page.evaluate(() => {
    const sg = window.saga, UI = sg.UI, S = (sg.testDoor || sg).sim.S, c = sg.furniture.coach, p = S.people.find((q) => !q.gone && !q.in && q.age > 16), at = (sg.testDoor || sg).sim.pos(p, [0, 0, -1]);
    sg.furniture.tap(at[0], at[1], 16, false); return { top: UI.top(), kind: UI.kindOf(UI.top()), step: c.step };
  });
  check(`first visit: three steps over the picture, step 1 shown on a fresh phone ("${a.n}: ${a.title}", from the founding as the chronicle has it; 'waiting for your tap' where Next will be)`, a.on && a.step === 1 && a.shown && a.n === '1 of 3' && a.title === 'Tap anyone' && a.next && a.wait && a.founding && a.coached === false, JSON.stringify({ on: a.on, step: a.step, founding: a.founding }));
  check(`on the phone the box stands at the foot of the picture and the village above it: ${a.above} people to tap, clear of it`, a.above > 0, `${a.above}`);
  check("a script's tap on a person opens their card and leaves the first visit at step 1", a.scripted.kind === 'person' && a.scripted.step === 1, JSON.stringify(a.scripted));
  // a real tap on a person in the free part of the picture, clear of the first visit's card
  const at = await s.page.evaluate(async () => {
    const sg = window.saga, S = (sg.testDoor || sg).sim.S; await window.__closeAll(); window.__fr(4); sg.furniture.second();
    const f = sg.furniture.measure(), cv = document.getElementById('stage'), pos = [0, 0, -1];
    const clear = (p) => { const xy = sg.ui.screenOf(`p${p.id}`); return xy && xy[0] > f.x + 20 && xy[0] < f.x + f.w - 20 && xy[1] > f.y + 20 && xy[1] < f.y + f.h - 20 && document.elementFromPoint(xy[0], xy[1]) === cv ? xy : null; };
    const folk = S.people.filter((q) => !q.gone && !q.in && q.age > 6);
    for (const p of folk) { const xy = clear(p); if (xy) return { id: p.id, xy }; }
    // nobody clear: the camera put near somebody, so that they stand in the part of the picture the box leaves free
    for (const p of folk.slice(0, 8)) for (const [dx, dz] of [[5, 5], [3, 3], [8, 8], [0, 6], [6, 0], [-5, -5]]) { (sg.testDoor || sg).sim.pos(p, pos); sg.focusOn(pos[0] + dx, pos[1] + dz); window.__fr(2); const xy = clear(p); if (xy) return { id: p.id, xy }; }
    return null;
  });
  if (at) await s.page.touchscreen.tap(at.xy[0], at.xy[1]);
  await s.page.waitForTimeout(150);
  const b = await s.page.evaluate(() => { const sg = window.saga, c = sg.furniture.coach; return { step: c.step, top: sg.UI.top(), kind: sg.UI.kindOf(sg.UI.top()), marked: document.querySelector('.strip .sclock').classList.contains('coach-mark') }; });
  check('a real tap on a person moves the first visit to step 2 (this is time: the strip\'s clock marked), their card open', !!at && b.step === 2 && b.kind === 'person' && b.marked, at ? `tapped p${at.id} at ${at.xy.map(Math.round).join(',')}: ${JSON.stringify(b)}` : 'nobody could be tapped clear of the card');
  if (b.step === 2) {
  await s.page.click('.coach .ck-next');
  const c3 = await s.page.evaluate(() => ({ step: window.saga.furniture.coach.step, title: document.querySelector('.coach .ck-t').textContent, marked: document.querySelector('.rail .powers').classList.contains('coach-mark'), done: document.querySelector('.coach .ck-next').textContent }));
  await s.page.click('.coach .ck-next');
  const end = await s.page.evaluate(() => ({ on: window.saga.furniture.coach.on, hidden: document.querySelector('.coach').hidden, coached: window.saga.UI.get('coached'), marks: document.querySelectorAll('.coach-mark').length }));
  check(`Next: step 3 (${c3.title}: the rail's Powers marked); ${c3.done}: put away, and remembered`, c3.step === 3 && c3.marked && c3.done === 'Done' && !end.on && end.hidden && end.coached === true && !end.marks, JSON.stringify({ c3, end }));
  } else check('Next: step 3, then Done', false, 'step 2 never came');
  // never again: the page opened anew, on a new world (so that no kept world explains it)
  await s.page.goto(`http://localhost:${server.address().port}/saga.html?seed=7&manual=1&rate=0&look=6`);
  await s.page.waitForFunction(() => window.saga && window.saga.furniture, null, { timeout: 180000, polling: 100 });
  const again = await s.page.evaluate(() => ({ on: window.saga.furniture.coach.on, state: window.saga.ui.state().coach, hidden: document.querySelector('.coach').hidden, found: !!window.saga.found }));
  check('never shown again: the page opened anew on a new world finds the first visit put away', !again.on && again.state === 0 && again.hidden && !again.found, JSON.stringify(again));
  { const e = await problems(s); check('first visit: no page errors', !e.length, e.join(' | ').slice(0, 300) || 'none'); }
  await ctx.close();
  console.log(`(first visit in ${secs(t)} s)`);
}

// ---- books, clock, in view, hooks: on the phone, in the world of ten years ------------------------------------------------------
async function phone(browser) {
  const t = Date.now(), s = await open(browser, 'ph', undefined, { w: 'y10' });
  const h0 = await s.page.evaluate(() => (window.saga.testDoor || window.saga).sim.hash());
  // each book opens on its content, its '?' folded away
  const opened = [];
  for (const [id, pg] of [['village'], ['people', 'all'], ['chronicle', 'year'], ['lore', 'fire']]) {
    const r = await s.page.evaluate(async ([id, pg]) => {
      const sg = window.saga, UI = sg.UI; await window.__closeAll(); UI.openBook(id, pg); sg.layout(true); window.__fr(2); sg.furniture.second();
      const body = document.querySelector('.bkbody'), help = document.querySelector('#bkhelp'), q = document.querySelector('.chelp');
      // what comes first on the page, before any row, card or heading: no paragraph of explanation (more than 120 letters)
      const lead = []; for (const el of body.children) { if (el.matches('article, ol, ul, h3, h4, .fire, .stages, .row, .tools-grid, .bkcard, details, label')) break; if (el.tagName === 'P') lead.push(el.textContent.length); }
      const r = { id, mode: sg.ui.state().mode, first: body.firstElementChild?.tagName + '.' + (body.firstElementChild?.className || ''), lead, helpHidden: help.hidden, q: !q.hidden && q.getBoundingClientRect().height >= 44 && q.getBoundingClientRect().width >= 44 };
      q.click(); r.helpOpens = !help.hidden && help.textContent.length > 20; q.click(); r.helpCloses = help.hidden;
      return r;
    }, [id, pg]);
    await s.page.screenshot({ path: path.join(OUT, `UI-1-books-${id}-phone.png`) });
    opened.push(r);
  }
  const badBook = opened.filter((r) => r.mode !== 'book' || r.lead.some((n) => n > 120) || !r.helpHidden || !r.q || !r.helpOpens || !r.helpCloses);
  check(`each of the four books opens on its content: no paragraph of explanation, its '?' folded away (44 px, opening and closing its help) (${opened.map((r) => `${r.id}: ${r.first}`).join(', ')})`, opened.length === 4 && !badBook.length, badBook.map((r) => JSON.stringify(r)).join(' ') || 'all four');
  // every row that is a link, every button, fold and toggle on every page of every book: 44 px or more
  const rows = await s.page.evaluate(async () => {
    const sg = window.saga, UI = sg.UI, small = [], seen = { pages: 0, targets: 0 };
    for (const bk of UI.books()) for (const pg of bk.pages ? bk.pages() : [{ id: null }]) {
      await window.__closeAll(); UI.openBook(bk.id, pg.id ?? undefined); sg.furniture.second(); seen.pages++;
      if (bk.id === 'chronicle') { const w = document.querySelector('.bkbody .why2'); if (w) w.click(); }      // (a why unfolded, its causes rows too)
      for (const el of document.querySelectorAll('.bkbody li[data-ref], .bkbody button, .bkbody summary, .bkbody label.check, .bkbody input[type=search], .bkbody a.chip, .pager button, .cbar .chelp')) {
        const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue; seen.targets++;
        if (r.height < 44 - 0.5) small.push(`${bk.id}:${pg.id ?? ''} ${el.tagName.toLowerCase()}.${el.className || ''} "${el.textContent.trim().slice(0, 24)}" ${r.height.toFixed(0)} px`);
      }
    }
    await window.__closeAll();
    return { small, ...seen };
  });
  check(`every row that is a link, every button, fold and toggle in the books is 44 px or more (${rows.targets} targets on ${rows.pages} pages)`, !rows.small.length, rows.small.slice(0, 5).join('; ') || 'all');
  // a swipe and › step between villages
  const sw = await s.page.evaluate(async () => {
    const sg = window.saga, UI = sg.UI; await window.__closeAll(); UI.openBook('village'); sg.furniture.second();
    const body = document.querySelector('.bkbody'), r = body.getBoundingClientRect(), y = r.top + 120, cur = () => document.querySelector('.pg-tabs [aria-current=page]')?.dataset.page;
    const a = cur(), ev = (type, x) => body.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true, pointerId: 7, clientX: x, clientY: y }));
    ev('pointerdown', r.left + r.width * 0.8); ev('pointerup', r.left + r.width * 0.2); const b = cur();
    document.querySelector('.pager .pg-step[data-step="1"]').click(); const c = cur();
    document.querySelector('.pager .pg-step[data-step="-1"]').click(); const d = cur();
    return { a, b, c, d, n: UI.books().find((x) => x.id === 'village').pages().length, card: document.querySelector('.bkbody .card2')?.dataset.ref };
  });
  check(`a swipe and › step from one village to the next (${sw.n} villages), and each page is that village's own card`, sw.n > 1 && sw.a !== sw.b && sw.c !== sw.b && sw.d === sw.b && sw.card === `v${sw.d}`, JSON.stringify(sw));
  // no gallery: art is never a menu entry
  const art = await s.page.evaluate(() => {
    const UI = window.saga.UI, words = /\b(gallery|art|artworks?|showcase)\b/i, hits = [];
    for (const b of UI.books()) { if (words.test(`${b.id} ${b.label}`)) hits.push(`book ${b.id}`); for (const p of b.pages ? b.pages() : []) if (words.test(p.label)) hits.push(`page ${b.id}:${p.label}`); }
    for (const it of UI.clockItems()) if (words.test(`${it.id} ${it.label}`)) hits.push(`clock item ${it.id}`);
    for (const el of document.querySelectorAll('.bar button, .rail button, .strip button, .cbar button, .clockpane h3')) if (words.test(el.textContent + ' ' + (el.title || '') + ' ' + (el.getAttribute('aria-label') || ''))) hits.push(`${el.tagName.toLowerCase()} "${el.textContent.trim()}"`);
    return { hits, books: UI.books().map((b) => b.id) };
  });
  check(`no gallery: art is never a menu entry (books: ${art.books.join(', ')}; no page, clock item or button for it)`, !art.hits.length, art.hits.join(', ') || 'none');
  // the strip's clock is a button: it opens the clock pane
  await s.page.evaluate(() => window.__closeAll());
  await s.page.click('.strip .sclock');
  const ck = await s.page.evaluate(() => { const b = document.querySelector('.strip .sclock'), st = window.saga.ui.state(); return { tag: b.tagName, label: b.getAttribute('aria-label') || '', mode: st.mode, menu: st.menu, expanded: b.getAttribute('aria-expanded'), stops: [...document.querySelectorAll('.clockpane .stops button')].map((x) => Math.round(x.getBoundingClientRect().height)) }; });
  check(`the strip's clock is a button: a tap opens the clock pane (${ck.stops.length} speed stops, each 44 px or more)`, ck.tag === 'BUTTON' && ck.label.length > 0 && ck.mode === 'clock' && ck.menu === 'speed' && ck.expanded === 'true' && ck.stops.length === 11 && ck.stops.every((x) => x >= 44), JSON.stringify(ck));
  // pick from what is in view: the skip link first, Enter, rows, a row opens its card, I again, Esc
  // (as on a page just opened: nothing has the keyboard's focus, so Tab starts from the top of the page)
  await s.page.evaluate(async () => { await window.__closeAll(); const b = document.body; b.tabIndex = -1; b.focus(); b.removeAttribute('tabindex'); });
  await s.page.keyboard.press('Tab');
  const skip = await s.page.evaluate(() => ({ first: document.activeElement === document.querySelector('.skiplink'), text: document.activeElement?.textContent || '', top: Math.round(document.activeElement?.getBoundingClientRect().top ?? -99) }));
  await s.page.keyboard.press('Enter');
  const iv = await s.page.evaluate(() => {
    const sg = window.saga, el = document.querySelector('.inview'), rows = [...el.querySelectorAll('.rows button[data-ref]')];
    return { open: !el.hidden && sg.ui.state().inview, n: rows.length, heights: rows.map((b) => b.getBoundingClientRect().height), inView: rows.every((b) => sg.ui.visible(b.dataset.ref)), kinds: [...el.querySelectorAll('h3')].map((h) => h.textContent), focus: document.activeElement?.dataset?.ref || '', first: rows[0]?.dataset.ref };
  });
  if (iv.first) await s.page.click(`.inview .rows button[data-ref="${iv.first}"]`);
  const ivOpen = await s.page.evaluate(() => ({ top: window.saga.ui.look, closed: document.querySelector('.inview').hidden }));
  await s.page.evaluate(() => window.__closeAll());
  await s.page.keyboard.press('i');
  const ivI = await s.page.evaluate(() => !document.querySelector('.inview').hidden);
  await s.page.keyboard.press('Escape');
  const ivEsc = await s.page.evaluate(() => document.querySelector('.inview').hidden);
  check(`'Pick from what is in view': the skip link is the first thing Tab reaches ("${skip.text}", shown when focused), Enter opens the list (${iv.n} rows: ${iv.kinds.join(', ')}), every row 44 px and in view`, skip.first && skip.top >= 0 && iv.open && iv.n > 0 && iv.heights.every((x) => x >= 44) && iv.inView && !!iv.focus, JSON.stringify({ skip, n: iv.n, small: iv.heights.filter((x) => x < 44), inView: iv.inView }));
  check('a row opens its card on the stack and the list closes; I opens it again, Esc closes it', ivOpen.top === iv.first && ivOpen.closed && ivI && ivEsc, JSON.stringify({ ivOpen, ivI, ivEsc }));
  // saga.ui: the hooks the tests reach
  const hk = await s.page.evaluate(async () => {
    const sg = window.saga, ui = sg.ui, S = (sg.testDoor || sg).sim.S; await window.__closeAll();
    const p = S.people.find((q) => !q.gone && !q.in && q.age >= 2), ref = `p${p.id}`;      // (the y10 world is at night: most are indoors)
    ui.open(ref); sg.layout(true); window.__fr(30); sg.furniture.second();
    const look = ui.look, st = ui.state(), xy = ui.screenOf(ref), f = sg.furniture.measure(), inside = xy[0] >= f.x && xy[0] <= f.x + f.w && xy[1] >= f.y && xy[1] <= f.y + f.h;
    const g = S.graves[0], gref = g && `g${g.id}`; if (gref) sg.UI.open(gref);
    return { look, ref, mode: st.mode, stack: st.stack, lay: st.lay, xy: xy.map(Math.round), visible: ui.visible(ref), inside, look2: ui.look, gref, far: ui.visible(`p${S.people.find((q) => !q.gone && !q.in && Math.hypot((q.x ?? 0) - (p.x ?? 0), (q.z ?? 0) - (p.z ?? 0)) > 60)?.id}`) };
  });
  check(`saga.ui: open, screenOf, state, visible, and look the card on top of the stack (${hk.ref} at ${hk.xy.join(',')}, then ${hk.gref} over it)`, hk.look === hk.ref && hk.mode === 'card' && hk.stack[0] === hk.ref && hk.visible === hk.inside && hk.visible && hk.look2 === (hk.gref || hk.ref), JSON.stringify(hk));
  const h1 = await s.page.evaluate(async () => { await window.__closeAll(); return (window.saga.testDoor || window.saga).sim.hash(); });
  check('the books, the clock pane, the list of what is in view and the hooks, all read on the phone, leave sim.hash() as it was', h0 === h1, `${h0} / ${h1}`);
  { const e = await problems(s); check('phone: no page errors', !e.length, e.join(' | ').slice(0, 300) || 'none'); }
  await s.ctx.close();
  console.log(`(books, clock, in view, hooks in ${secs(t)} s)`);
}

// ---- back: a kept world come back to after two days away ---------------------------------------------------------------------
// (more than the three hours repaid a little at a time: the page lets the two days pass as the clock's 'let time pass' does,
// then says what happened; the world of ten years, where something is told every day or so)
const AWAY = +(process.env.UI1_AWAY || 50);
async function back(browser) {
  const t = Date.now(), ctx = await browser.newContext(SIZES.ph.vp);
  // the keeper's note and world as the page would have put them away AWAY hours ago, time passing while away, at 1x
  await ctx.addInitScript(({ text, hours }) => { try { if (sessionStorage.getItem('ui1-kept')) return; sessionStorage.setItem('ui1-kept', '1'); localStorage.setItem('emberwick-kept-saga', JSON.stringify({ v: 1, at: Date.now() - hours * 3600e3, rate: 1, was: 1, away: true, held: null, snowLay: false })); localStorage.setItem('emberwick-kept-saga-world', text); localStorage.setItem('emberwick-away', '1'); } catch { /* nowhere to keep it */ } }, { text: WORLDS.y10, hours: AWAY });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.address().port}/saga.html?look=6`);
  await page.waitForFunction(() => window.saga && window.saga.furniture, null, { timeout: 180000, polling: 100 });
  const t1 = Date.now(), shown = await page.waitForFunction(() => !document.querySelector('.catchup').hidden, null, { timeout: 120000, polling: 250 }).then(() => true, () => false), took = secs(t1);
  const lastKept = JSON.parse(WORLDS.y10).events.reduce((m, e) => Math.max(m, e.id), 0);
  const r = await page.evaluate((lastKept) => {
    // (since build 29 the card is the return digest: up to five headlines, each led by its date, a link to its line; then the smaller things)
    const sg = window.saga, el = document.querySelector('.catchup'), a = el.querySelector('a[data-ref]'), news = (sg.testDoor || sg).sim.S.events.filter((e) => e.id > lastKept), more = el.querySelector('.cu-more');
    return { found: !!sg.found, text: el.querySelector('.cu-t').textContent, link: a ? a.dataset.ref : null, linkText: a ? a.textContent : '', coach: sg.furniture.coach.on, coached: sg.UI.get('coached'), news: news.length, born: news.filter((e) => e.type === 'birth').length, died: news.filter((e) => e.type === 'death').length, newest: news.length ? `e${news[news.length - 1].id}` : null,
      heads: [...el.querySelectorAll('.cu-h')].map((li) => li.querySelector('.cu-s').textContent.slice(0, 60)), dates: [...el.querySelectorAll('.cu-h a.cu-d')].length === el.querySelectorAll('.cu-h').length && [...el.querySelectorAll('.cu-h a.cu-d')].every((d) => /^e\d+$/.test(d.dataset.ref) && news.some((e) => `e${e.id}` === d.dataset.ref)), more: more ? more.textContent : '', none: !!el.querySelector('.cu-none'), worthy: news.some((e) => e.w >= 2) };
  }, lastKept);
  if (r.link) await page.click('.catchup a[data-ref]');
  const after = await page.evaluate(() => ({ top: window.saga.ui.look, hidden: document.querySelector('.catchup').hidden, kind: window.saga.UI.kindOf(window.saga.ui.look || '') }));
  // (its counts are the world's: the births and deaths told since the world was put away)
  // (said in a sentence since build 29's repair: "Three children were born; nobody died.", numbers to twelve in words)
  const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], word = (n) => NUM[n] || String(n), Cap = (t) => t[0].toUpperCase() + t.slice(1);
  const want = !r.born && !r.died ? '' : ` ${r.born === 0 ? 'Nobody was born' : r.born === 1 ? 'One child was born' : `${Cap(word(r.born))} children were born`}; ${r.died === 0 ? 'nobody died' : r.died === 1 ? 'one person died' : `${word(r.died)} people died`}.`, born = r.text.replace(/^While you were away, .+? went by\./, '') === want;
  check(`coming back after ${AWAY} hours away: the catch-up card ("${r.text}", ${took} s after the page was ready), its counts the world's (${r.news} things told meanwhile, ${r.born} born, ${r.died} died), then ${r.heads.length} headline${r.heads.length === 1 ? '' : 's'} of what happened meanwhile, each led by its date, a link to its line ("${r.linkText}": "${(r.heads[0] || '').slice(0, 50)}"), and "${r.more}"`,
    shown && r.found && /^While you were away, (\d+ (minutes?|hours|days)|a year|[\d.]+ years) went by\./.test(r.text) && born && r.worthy && !!r.link && r.heads.length >= 1 && r.heads.length <= 5 && r.dates && !r.none && /^(and \d+ smaller things?|Open the Chronicle)$/.test(r.more), JSON.stringify(r).slice(0, 400));
  check("a headline's line opens its card from its date, the card put away; somebody coming back sees no first visit", after.top === r.link && after.kind === 'event' && after.hidden && !r.coach && r.coached === false, JSON.stringify(after));
  const e = errors.filter((x) => !/GL Driver/.test(x)); check('coming back: no page errors', !e.length, e.join(' | ').slice(0, 300) || 'none');
  await ctx.close();
  console.log(`(coming back in ${secs(t)} s)`);
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  fs.mkdirSync(OUT, { recursive: true });
  const sizesNow = MODE === 'all' ? Object.keys(SIZES) : ['ph', 'sd', 'dk'];
  const [b1, b2, b3] = await Promise.all([chromium.launch(GL), chromium.launch(GL), chromium.launch(GL)]);
  // three lanes: the sizes and the first visit; the desktop page and the ids; the live page at rest, the books on the phone
  // and coming back. Then the timings, alone.
  // (ONLY=first,back runs just those lanes, while one is being worked on)
  const only = (process.env.ONLY || '').split(',').filter(Boolean), want = (n) => !only.length || only.includes(n);
  let deskPage = null;
  await Promise.all([
    (async () => { const t = Date.now(); if (want('sizes')) { for (const k of sizesNow) await sizes(b1, k); console.log(`(sizes in ${secs(t)} s)`); } if (want('first')) await first(b1); })(),
    (async () => { if (want('desk')) deskPage = await desk(b2); if (want('ids')) await ids(b2); })(),
    (async () => { if (want('idle')) await idle(b3); if (want('phone')) await phone(b3); if (want('back')) await back(b3); })(),
  ]);
  if (deskPage) await timing(deskPage);
  const failed = results.filter((x) => !x.pass).length;
  console.log(`numbers: ${JSON.stringify(numbers)}`);
  console.log(`\n${results.length - failed}/${results.length} checks passed in ${secs(T0)} s (${MODE}); screenshots in ${path.relative(root, OUT)}`);
  await Promise.all([b1.close(), b2.close(), b3.close()]); server.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
