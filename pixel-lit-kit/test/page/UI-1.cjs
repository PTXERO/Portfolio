// UI-1 (first half) on the page: the furniture round the picture and the cards, in headless Chromium.
//   sizes    the five sizes of ui.md 1.2 (ph 390x844 touch 3x, sd 844x390 touch 3x, tb 820x1180 touch 2x, pn 760x900 mouse
//            2x, dk 1400x860 mouse 1x): each takes its layout (phone, side, phone, phone, board) and its text step
//            (Larger on the two 3x phones, as their short side is under 400 px); nothing scrolls sideways with the picture
//            bare, a person's card, the village's card, a book or the clock pane; the bar's and the card bar's buttons are
//            44 px or more (and on a touch screen the card's chips too); the person whose card is open stands in the part of
//            the picture the furniture leaves free (the camera rule), and a thing out of that part is flown into it.
//   kinds    every kind the world holds opens its card in the grammar's one order (head, also, voice, now, gauge, why,
//            sections, links, actions); the voice, where there is one, names who speaks, is never empty and never starts
//            with an act label, and no card counts heads ("five of six think"); every link resolves; every section has a
//            one-line summary and a body; the card bar names the kind.
//   picks    the pickers' orders (12 gathering, 35 animal, 80 tree, 85 village among them); hub.pick returns {ref, order,
//            also} from lists of {ref, d}; a tap at the fire's centre opens the fire's card.
//   stack    a person, their house, a grave: history grows by exactly 3; Back twice is the person again; × is the bare
//            picture in one step; a fresh tap with a card open, an Also chip, a book and a second book grow no history;
//            the browser's back (the phone's gesture) steps back a card.
//   decide   a house holds who chose its spot and why: its card shows it as a Why section, with no card of its own.
//   acts     the acts table has talk, cheer, idle, walk and touch, each with real frames (two poses that differ).
//   idle     a live page at rest (the world's clock held, a card open): the shell asks for no animation frame and no timer
//            of its own, and the page writes at most one DOM mutation a second (MutationObserver); with the clock running,
//            the mutations a second are counted.
//   patch    an open person card: opening it (the card's model and DOM, median of 8, warm) within 4 ms at the desktop size
//            and 16 ms with the CPU 6x slower (the whole open, with the stack, the board and its layout, reported beside);
//            keeping it (a patch a second, the world living at 1x) within 2 ms a second on average.
//   trace    reading leaves no trace: sim.hash() the same after every card, section, pick and book above.
// Run: node test/page/UI-1.cjs            (about a minute)
// Screenshots of each size with a person's card open go to test/page/out/ (not committed).
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');

const root = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'out');
// two worlds: s1_w912 at 10:00 (a village awake, at work and talk: the sizes and the live page) and s13_b19 (lived since build
// 19, with graves and the dead: the cards of every kind, the stack)
const fixture = (f) => zlib.gunzipSync(fs.readFileSync(path.join(root, f))).toString('utf8');
const WORLDS = { day: fixture('test/scenes/fixtures/s1_w912@10.save.gz'), graves: fixture('test/saga/fixtures/s13_b19.save.gz') };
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
  const own = /page\/(furniture|cards|shell|refs|links|stack|settings)\.js/;
  window.__ui1 = { raf: 0, rafOwn: 0, timer: 0, timerOwn: 0 };
  const wrap = (name, key) => { const f = window[name].bind(window); window[name] = (...a) => { const c = window.__ui1; c[key]++; const st = (new Error().stack || '').split('\n').slice(2).join('\n'); if (own.test(st)) c[`${key}Own`]++; return f(...a); }; };
  wrap('requestAnimationFrame', 'raf'); wrap('setTimeout', 'timer'); wrap('setInterval', 'timer');
};

async function open(browser, size, query = 'manual=1&rate=0&look=6', { count = false, w = 'day' } = {}) {
  const ctx = await browser.newContext(SIZES[size].vp); if (count) await ctx.addInitScript(COUNT);
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.address().port}/saga.html?${query}`);
  await page.waitForFunction(() => window.saga && window.saga.furniture, null, { timeout: 180000, polling: 100 });
  // the world bound with the page's own modules, held still, the title folded away
  await page.evaluate(async (w) => {
    const sg = window.saga; await document.fonts.ready; sg.panel.fold();
    const b = ([...document.scripts].map((s) => s.src || s.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
    const { createSim } = await import(`./demo/saga/sim.js${b}`), text = await (await fetch(`/ui1/${w}`)).text(); window.__w = w;
    sg.setRate(0); sg.bind(createSim({ state: text })); sg.layout(true);
    window.__T = 5000; window.__fr = (n) => { for (let i = 0; i < n; i++) { window.__T += 100; sg.frame(window.__T); } };
    window.__fr(3); sg.furniture.second();
    // a step back in history is the browser's to make, later: waited for
    window.__closeAll = async () => { sg.UI.closeAll(); for (let i = 0; i < 200 && (sg.UI.state.stack.length || sg.UI.state.book || sg.UI.state.menu); i++) await new Promise((r) => setTimeout(r, 5)); };
    window.__back = async () => { const d = sg.UI.state.d; sg.UI.back(); for (let i = 0; i < 200 && sg.UI.state.d === d; i++) await new Promise((r) => setTimeout(r, 5)); };
    // the free rect, and where a ground point is on the page (the camera as it is)
    window.__scr = (x, z) => { const S = sg.sim.S, cv = document.getElementById('stage'), r = cv.getBoundingClientRect(), v = sg.stage.focus.clone().set(x - S.N / 2, 0, z - S.N / 2).project(sg.stage.camera); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; };
  }, w);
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
    const sg = window.saga, S = sg.sim.S, v = S.villages.slice().sort((a, b) => b.pop - a.pop)[0];
    const pos = [0, 0], p = S.people.filter((q) => !q.gone && !q.in && q.age > 16 && q.village === v.id).sort((a, b) => { sg.sim.pos(a, pos); const da = Math.hypot(pos[0] - v.x, pos[1] - v.z); sg.sim.pos(b, pos); return da - Math.hypot(pos[0] - v.x, pos[1] - v.z) || a.id - b.id; })[0];
    const out = { lay: sg.furniture.lay, k: +getComputedStyle(document.documentElement).getPropertyValue('--k'), wide: {}, small: [], W: innerWidth, H: innerHeight };
    const wide = (state) => { out.wide[state] = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth; };
    const targets = (state) => { for (const b of document.querySelectorAll('.saga .bar button, .saga .cbar button' + (matchMedia('(pointer:coarse)').matches ? ', .card2 a.chip, .card2 [data-slot=actions] button' : ''))) { const rr = b.getBoundingClientRect(); if (rr.width && rr.height < 44 - 0.5) out.small.push(`${state}: ${b.className || b.textContent.trim().slice(0, 12)} ${rr.height.toFixed(0)} px`); } };
    wide('bare'); targets('bare');
    sg.furniture.open(`p${p.id}`, { fresh: true }); sg.layout(true); window.__fr(30); sg.furniture.second();
    const f = sg.furniture.measure(); sg.sim.pos(p, pos); const at = window.__scr(pos[0], pos[1]);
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
    const sg = window.saga, UI = sg.UI, S = sg.sim.S, sim = sg.sim, out = {};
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
    const SLOTS = ['head', 'also', 'voice', 'now', 'gauge', 'why', 'sections', 'links', 'actions'];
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
    if (!e) { const p = living.find((q) => q.age > 16) || living[0]; sg.bakePerson(p); e = sg.folk.get(p.id); }        // (at dawn nobody may be out of doors yet)
    out.acts = ['talk', 'cheer', 'idle', 'walk', 'touch'].map((name) => {
      const row = sg.ACTS[name]; if (!row || !e) return { name, row: !!row };
      const f = e.kit.pose(name), snap = () => { const a = []; e.model.object.traverse((o) => { a.push(o.position.x.toFixed(4), o.position.y.toFixed(4), o.quaternion.x.toFixed(4), o.quaternion.y.toFixed(4), o.quaternion.z.toFixed(4)); }); return a.join(','); };
      f(e.model.object, 0.25 / row[0]); const a = snap(); f(e.model.object, (1.25) / row[0]); const b = snap();
      return { name, row: true, frames: row[0], differ: a !== b };
    });
    try { sg.bakeAct(e, 'touch'); out.baked = e.acts.has('touch'); } catch (err) { out.baked = String(err); }
    e.pose(e.model.object, 0);
    // -- opening a person's card, warm: the card alone (model and DOM) and the whole open (the stack, the board, its layout)
    await window.__closeAll();
    const a1 = living[1] || living[0], a2 = living[2] || living[0], ms = [], all = [];
    for (let i = 0; i < 10; i++) {
      const ref = `p${(i % 2 ? a1 : a2).id}`, t0 = performance.now();
      sg.furniture.open(ref, { fresh: true }); void document.querySelector('.board').offsetHeight;
      all.push(performance.now() - t0); ms.push(sg.furniture.cards.ms);
    }
    out.open = { card: ms.slice(2), all: all.slice(2) };
    // -- keeping it: a patch a second, the world living at 1x
    const patch = [], writes = [], w0 = () => UI.writes ?? 0;
    sg.setRate(1);
    for (let i = 0; i < 12; i++) { window.__fr(10); const w = w0(), t0 = performance.now(); sg.furniture.cards.patch(); patch.push(performance.now() - t0); writes.push(w0() - w); }
    sg.setRate(0);
    out.patch = { ms: patch.slice(2), writes: writes.slice(2) };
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
  const med = (l) => { const v = l.slice().sort((a, b) => a - b); return (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2; }, max = (l) => Math.max(...l);
  const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
  numbers.openCard = med(r.open.card); numbers.openAll = med(r.open.all); numbers.patch = med(r.patch.ms); numbers.patchMean = mean(r.patch.ms); numbers.patchMax = max(r.patch.ms); numbers.patchWrites = med(r.patch.writes);
  check(`a person's card opens in ${numbers.openCard.toFixed(2)} ms (the card: model and DOM; ${numbers.openAll.toFixed(2)} ms with the stack, the board and its layout), medians of 8 warm: within 4 ms`, numbers.openCard <= 4, `card ${r.open.card.map((x) => x.toFixed(1)).join(' ')}; all ${r.open.all.map((x) => x.toFixed(1)).join(' ')}`);
  check(`kept: a patch a second costs ${numbers.patchMean.toFixed(2)} ms a second on average (median ${numbers.patch.toFixed(2)}, at most ${numbers.patchMax.toFixed(2)}), writing ${numbers.patchWrites} DOM values: within 2 ms`, numbers.patchMean <= 2, r.patch.ms.map((x) => x.toFixed(2)).join(' '));
  // reads leave no trace: the same reads again on a fresh bind, the hash before and after
  const trace = await s.page.evaluate(async () => {
    const sg = window.saga, UI = sg.UI, b = ([...document.scripts].map((x) => x.src || x.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
    const { createSim } = await import(`./demo/saga/sim.js${b}`), text = await (await fetch(`/ui1/${window.__w}`)).text();
    await window.__closeAll(); sg.setRate(0); sg.bind(createSim({ state: text })); window.__fr(2);
    const S = sg.sim.S, h0 = sg.sim.hash(), save0 = sg.sim.save(); let n = 0;
    const refs = [...S.people.slice(0, 12).map((p) => `p${p.id}`), ...Object.keys(S.dead).slice(0, 4).map((id) => `p${id}`), ...S.villages.map((v) => `v${v.id}`), ...S.events.slice(-12).map((e) => `e${e.id}`), ...S.tales.slice(0, 6).map((t) => `t${t.id}`), ...S.buildings.slice(0, 30).map((x) => `b${x.id}`), ...S.graves.slice(0, 4).map((g) => `g${g.id}`), ...S.animals.slice(0, 6).map((a) => `an${a.id}`), ...S.trees.slice(0, 6).map((x) => `tr${x.id}`), 'wx0'];
    for (const v of S.villages) for (const c of v.customs || []) refs.push(UI.refOf('custom', c, v.id));
    for (const ref of refs) { if (!UI.resolve(ref)) continue; const m = UI.model(ref); if (!m) continue; n++; for (const sct of m.sections) UI.body(ref, sct.key); sg.furniture.open(ref, { fresh: true }); sg.furniture.second(); }
    for (let x = 0; x < S.N; x += 7) for (let z = 0; z < S.N; z += 7) UI.pickAt(x + 0.5, z + 0.5, 16);
    for (const bk of ['village', 'people', 'chronicle', 'lore', 'powers']) { UI.openBook(bk); sg.panel.update(true); }
    await window.__closeAll();
    return { same: sg.sim.hash() === h0 && sg.sim.save() === save0, h0, h1: sg.sim.hash(), n };
  });
  check(`reading leaves no trace: sim.hash() and the save the same after ${trace.n} cards with every section read, a pick every 7 tiles and every book`, trace.same, `${trace.h0} / ${trace.h1}`);
  // the same open and patch with the CPU 6x slower
  const cdp = await s.ctx.newCDPSession(s.page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  const slow = await s.page.evaluate(async () => {
    const sg = window.saga, S = sg.sim.S, v = S.villages.slice().sort((a, b) => b.pop - a.pop)[0], living = S.people.filter((q) => !q.gone && q.age > 16 && q.village === v.id), ms = [], all = [], patch = [];
    for (let i = 0; i < 10; i++) { const ref = `p${living[i % 2 + 1].id}`, t0 = performance.now(); sg.furniture.open(ref, { fresh: true }); void document.querySelector('.board').offsetHeight; all.push(performance.now() - t0); ms.push(sg.furniture.cards.ms); }
    sg.setRate(1); for (let i = 0; i < 8; i++) { window.__fr(10); const t0 = performance.now(); sg.furniture.cards.patch(); patch.push(performance.now() - t0); } sg.setRate(0);
    return { card: ms.slice(2), all: all.slice(2), patch: patch.slice(2) };
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  numbers.openCard6 = med(slow.card); numbers.openAll6 = med(slow.all); numbers.patch6 = med(slow.patch);
  check(`with the CPU 6x slower a person's card opens in ${numbers.openCard6.toFixed(2)} ms (${numbers.openAll6.toFixed(2)} ms with the board's layout): within 16 ms; a patch takes ${numbers.patch6.toFixed(2)} ms`, numbers.openCard6 <= 16, `card ${slow.card.map((x) => x.toFixed(1)).join(' ')}; all ${slow.all.map((x) => x.toFixed(1)).join(' ')}`);
  { const e = await problems(s); check('desktop: no page errors', !e.length, e.join(' | ').slice(0, 300) || 'none'); }
  await s.ctx.close();
  console.log(`(desktop in ${secs(t)} s)`);
}

// ---- idle: a live page at rest -------------------------------------------------------------------------------------------
async function idle(browser) {
  const t = Date.now(), s = await open(browser, 'dk', 'rate=0&look=0', { count: true });
  // a person's card open, then the counters and a MutationObserver over 5 s with the world's clock held
  await s.page.evaluate(() => {
    const sg = window.saga, S = sg.sim.S, v = S.villages.slice().sort((a, b) => b.pop - a.pop)[0], p = S.people.find((q) => !q.gone && !q.in && q.age > 16 && q.village === v.id);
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
  numbers.idle = { held, run };
  check(`at rest (the clock held, a card open, 5 s): the shell asked for ${held.rafOwn} animation frames and ${held.timerOwn} timers of its own, and the page made ${held.muts.toFixed(1)} DOM mutations a second (at most 1)`, held.rafOwn === 0 && held.timerOwn === 0 && held.muts <= 1, `the page's own frame loop asked for ${held.raf} frames and ${held.timer} timers meanwhile`);
  check(`with the clock running at 1x (5 s): ${run.muts.toFixed(1)} DOM mutations a second, still no frame or timer of the shell's own`, run.rafOwn === 0 && run.timerOwn === 0, `${run.rafOwn} frames, ${run.timerOwn} timers`);
  { const e = await problems(s); check('idle: no page errors', !e.length, e.join(' | ').slice(0, 300) || 'none'); }
  await s.ctx.close();
  console.log(`(idle in ${secs(t)} s)`);
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  const [b1, b2, b3] = await Promise.all([chromium.launch(GL), chromium.launch(GL), chromium.launch(GL)]);
  // three lanes: the sizes in one browser (one after another), the desktop page in a second, the live page in a third
  await Promise.all([
    (async () => { const t = Date.now(); for (const k of Object.keys(SIZES)) await sizes(b1, k); console.log(`(sizes in ${secs(t)} s)`); })(),
    desk(b2),
    idle(b3),
  ]);
  const failed = results.filter((x) => !x.pass).length;
  console.log(`numbers: ${JSON.stringify(numbers)}`);
  console.log(`\n${results.length - failed}/${results.length} checks passed in ${secs(T0)} s; screenshots in ${path.relative(root, OUT)}`);
  await Promise.all([b1.close(), b2.close(), b3.close()]); server.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
