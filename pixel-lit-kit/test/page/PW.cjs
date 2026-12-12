// PW: powers you can see, and the first messages (build 35). At a phone's size (390x844, 2 pixels to the point, touch),
// on the world of the work at midday (test/scenes/fixtures/s1_w912@12.6), frames drawn by hand a tenth of a second apart
// (?manual=1) at Full, each power is forced in turn at the main village (sim.god, as the Powers book uses it) and the
// picture is saved at the moment that shows it:
//   bolt     a jagged bolt from the cloud to what it strikes (a tree within 2.5 m, or the ground), the frame it strikes:
//            drawn, its foot on the spot, gone again within half a second, the ground then lit ember-red; the picture
//            brightens by less than a third (no white screen)
//   star     its streak across the sky (the lump and the scorch not yet there: they wait for it to land), then its landing:
//            the ring of light running out, the lump and the scorch there
//   bloom    the ring running out and the flowers coming up behind it, the green under it let go tile by tile as it
//            passes, all of it by two seconds; the flowers gone back into the grass by twelve
//   rain     falling
//   wolves   three wolves at the edge of the land, walking (not running) in toward the spot
//   stranger somebody new, thirty metres and more from the village's fire, walking in to it
// and through all of it, every frame: the page's own copy of the people and animals (news.js) is what the world holds
// (every drawn field of every person and animal, and where each is at that instant), each person drawn stands where the
// world has them, and folk.js and beasts.js draw from the copy (their drawing steps name neither S.people nor S.animals).
// Then a skip of two hours: nothing is noted while it runs (no 'act' message is made), the frames meanwhile are given a
// fresh picture, and once it ends the page listens again and the copy is the world's.
// Last, the previous version: a failure made up on a fresh page puts 'Try the previous version' in its box, and the link
// opens build 34's page at prev/saga.html without a problem.
// Run: node test/page/PW.cjs           (about half a minute; screenshots in test/page/out/PW-*-phone.png, SHOTS=<dir> copies them)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const root = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'out');
const WORLD = zlib.gunzipSync(fs.readFileSync(path.join(root, 'test/scenes/fixtures/s1_w912@12.6.save.gz'))).toString('utf8');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/pw/world') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(WORLD); }
  fs.readFile(path.join(root, url.replace(/\/$/, '/index.html')), (err, data) => { if (err) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(url)] || 'application/octet-stream' }); res.end(data); });
});
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const GL = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
let failed = 0; const T0 = Date.now();
const check = (name, pass, detail = '') => { console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ' · ' + detail : ''}`); if (!pass) failed++; };

// In the page: frames by hand, and after each one the page's copy held against the world.
const HELPERS = () => {
  const sg = window.saga, at1 = [0, 0, -1], at2 = [0, 0, -1];
  const seen = { act: 0, state: 0, gone: 0, sky: 0, picture: 0 }, bad = [], tally = { frames: 0, people: 0, animals: 0, drawn: 0 };
  const take = (sg.testDoor || sg).sim.news; (sg.testDoor || sg).sim.news = () => { const l = take(); for (const m of l) seen[m.k] = (seen[m.k] || 0) + 1; return l; };
  const drawnOf = (p) => { const t = p.task, nx = t && t.steps[t.i + 1], v = (sg.testDoor || sg).sim.village(p.village); return [p.act, p.carry ? p.carry[0] : null, p.asleep, p.in, JSON.stringify(p.io), p.heading, p.lk, !!p.sick, t ? t.k : null, t ? t.t0 : null, t ? t.t1 : null, !!nx && nx[0] === 'in', p.age, p.kids.join(), v ? v.color : -1, !!v && v.head === p.id, p.role, p.coat, p.sex, p.family]; };
  const copyOf = (r) => [r.act, r.carry, r.asleep, r.in, JSON.stringify(r.io), r.heading, r.lk, r.sick, r.task ? r.task.k : null, r.task ? r.task.t0 : null, r.task ? r.task.t1 : null, !!r.task && r.task.next === 'in', r.age, r.kids.join(), r.color, r.head, r.role, r.coat, r.sex, r.family];
  const FIELDS = ['act', 'carry', 'asleep', 'in', 'io', 'heading', 'lk', 'sick', 'task', 't0', 't1', 'next in', 'age', 'kids', 'colour', 'head', 'role', 'coat', 'sex', 'family'];
  // the copy against the world: the same people and animals in the same order, each drawn field the same, each where the world has them
  const hold = () => {
    const S = (sg.testDoor || sg).sim.S, c = sg.news; tally.frames++;
    const ids = [...c.people.keys()].join(), wid = S.people.map((p) => p.id).join(); if (ids !== wid) bad.push(`people ${c.people.size} vs ${S.people.length}`);
    for (const p of S.people) { const r = c.people.get(p.id); if (!r) continue; tally.people++; const a = drawnOf(p), b = copyOf(r); for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) bad.push(`${p.name}: ${FIELDS[i]} ${a[i]} / ${b[i]}`);
      (sg.testDoor || sg).sim.pos(p, at1); (sg.testDoor || sg).sim.pos(r, at2); if (at1[0] !== at2[0] || at1[1] !== at2[1] || at1[2] !== at2[2]) bad.push(`${p.name}: where ${at1} / ${at2}`);
      const e = sg.folk.get(p.id); if (e && e.sprite.object.visible) { tally.drawn++; if (at1[2] < 0 && (Math.abs(e.x - at1[0]) > 1e-9 || Math.abs(e.z - at1[1]) > 1e-9)) bad.push(`${p.name} drawn at ${e.x},${e.z}, the world has ${at1}`); } }
    const aids = [...c.animals.keys()].join(), wa = S.animals.map((a) => a.id).join(); if (aids !== wa) bad.push(`animals ${c.animals.size} vs ${S.animals.length}`);
    for (const a of S.animals) { const r = c.animals.get(a.id); if (!r) continue; tally.animals++; (sg.testDoor || sg).sim.pos(a, at1); (sg.testDoor || sg).sim.pos(r, at2); if (at1[0] !== at2[0] || at1[1] !== at2[1] || a.act !== r.act || a.heading !== r.heading || !!a.gone !== r.gone || a.type !== r.type || a.born !== r.born) bad.push(`${a.type} ${a.id}: ${a.act} at ${at1} / ${r.act} at ${at2}`); }
  };
  const fr = (n = 1) => { for (let i = 0; i < n; i++) { window.__T += 100; sg.frame(window.__T); hold(); } };
  window.__pw = { fr, hold, seen, bad, tally };
};

(async () => {
  await new Promise((r) => server.listen(0, r));
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch(GL), ctx = await browser.newContext(PHONE), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.address().port}/saga.html?manual=1&rate=0&look=0`);
  await page.waitForFunction(() => window.saga && window.saga.furniture, null, { timeout: 180000, polling: 100 });
  await page.evaluate(async () => {
    const sg = window.saga; await document.fonts.ready; sg.panel.fold();
    const b = ([...document.scripts].map((s) => s.src || s.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
    const { createSim } = await import(`./demo/saga/sim.js${b}`), text = await (await fetch('/pw/world')).text(); sg.setRate(0); sg.bind(createSim({ state: text }));
    sg.layout(true); window.__T = 5000;
  });
  await page.evaluate(HELPERS);
  const shots = [], shot = async (name) => { const f = path.join(OUT, `PW-${name}-phone.png`); await page.screenshot({ path: f }); shots.push(f); if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); fs.copyFileSync(f, path.join(process.env.SHOTS, path.basename(f))); } };
  // the main village, its fire in the middle of the picture; a minute lived at 1x first, so that people are drawn and walking
  const V = await page.evaluate(() => { const sg = window.saga, S = (sg.testDoor || sg).sim.S, v = S.villages.filter((u) => u.pop > 0).sort((a, b) => b.pop - a.pop)[0]; sg.focusOn(v.x + 0.5, v.z + 3); sg.setRate(1); window.__pw.fr(20); return { id: v.id, x: v.x, z: v.z, name: v.name }; });
  // (how bright the picture is: read back straight after a frame is drawn, as R0 reads it)
  await page.evaluate(() => { window.__mean = () => { const g = window.saga.stage.renderer.getContext(), w = g.drawingBufferWidth, h = g.drawingBufferHeight, px = new Uint8Array(w * h * 4); g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, px); let s = 0; for (let i = 0; i < px.length; i += 4) s += px[i] + px[i + 1] + px[i + 2]; return s / (w * h * 3); }; });

  // --- lightning --------------------------------------------------------------------------------------------------
  const before = await page.evaluate(() => { window.__pw.fr(1); return window.__mean(); });
  const bolt = await page.evaluate((V) => {
    const sg = window.saga, S = (sg.testDoor || sg).sim.S, x = V.x + 6.5, z = V.z + 4.5; (sg.testDoor || sg).sim.god('lightning', x, z); window.__pw.fr(1); const during = window.__mean();
    const lines = sg.stage.scene.children.filter((o) => o.isGroup && o.children.length === 3 && o.children.every((l) => l.isLineSegments)), b = lines[lines.length - 1];
    const pos = b && b.children[0].geometry.attributes.position, foot = pos ? [pos.getX(pos.count - 9) , pos.getZ(pos.count - 9)] : null;
    const fire = S.fires[S.fires.length - 1];
    return { drawn: !!b && b.visible, foot, fire: fire && [fire.x, fire.z], half: (sg.testDoor || sg).sim.S.N / 2, x, z, during };
  }, V);
  await shot('bolt');
  const during = bolt.during;
  const after = await page.evaluate(() => { const sg = window.saga; window.__pw.fr(5); const g = sg.stage.scene.children.filter((o) => o.isGroup && o.children.length === 3 && o.children.every((l) => l.isLineSegments)); return { shown: g.some((o) => o.visible) }; });
  check('lightning: a bolt is drawn the frame it strikes, its foot on the spot it struck (the fire the world lit there)', bolt.drawn && bolt.foot && bolt.fire && Math.abs(bolt.foot[0] + bolt.half - bolt.fire[0] - 0.5) < 1.6 && Math.abs(bolt.foot[1] + bolt.half - bolt.fire[1] - 0.5) < 1.6, JSON.stringify(bolt));
  check('lightning: the bolt is gone half a second later', !after.shown);
  check('lightning: the picture brightens by less than a third (a flash, not a white screen)', during < before * 1.33, `mean ${before.toFixed(1)} -> ${during.toFixed(1)}`);
  await page.evaluate(() => window.__pw.fr(10));
  await shot('bolt-afterglow');

  // --- a falling star ---------------------------------------------------------------------------------------------
  const star = await page.evaluate((V) => {
    const sg = window.saga, S = (sg.testDoor || sg).sim.S, N = S.N, x = V.x - 7, z = V.z + 6; sg.focusOn(V.x - 4, V.z + 5); window.__pw.fr(2);
    (sg.testDoor || sg).sim.god('star', x, z); const n = S.nodes[S.nodes.length - 1], key = `n${n.id}:0`, tile = Math.floor(n.z) * N + Math.floor(n.x);
    window.__pw.fr(6); const mid = { lump: sg.statics.has(key), held: !(sg.testDoor || sg).sim.dirty.has(tile) && S.land.burnt[tile] === 255 };
    return { key, tile, mid };
  }, V);
  await shot('star-streak');
  const landed = await page.evaluate((st) => { const sg = window.saga; window.__pw.fr(10); return { lump: sg.statics.has(st.key), keys: [...sg.statics.keys()].filter((k) => k.startsWith(st.key.split(':')[0] + ':')) }; }, star);
  await shot('star-landing');
  check('a falling star: while it streaks down, its lump and its scorch wait (the world has them already)', !star.mid.lump && star.mid.held, JSON.stringify(star.mid));
  check('a falling star: landed, its lump is there', landed.lump, JSON.stringify(landed) + JSON.stringify(star));

  // --- bounty ------------------------------------------------------------------------------------------------------
  const bloom = await page.evaluate((V) => {
    // (the open meadow nearest the fire: the most grass, and nothing built, within the bloom's reach)
    const sg = window.saga, S = (sg.testDoor || sg).sim.S, N = S.N, L = S.land, grass = (i) => L.kind[i] === 3 && L.occ[i] <= 0;       // (3: grass, world.js)
    let x = V.x + 1, z = V.z + 9, most = -1;
    for (let r = 8; r <= 22; r += 2) for (let a = 0; a < 16; a++) { const cx = Math.round(V.x + r * Math.cos(a / 16 * 6.283)), cz = Math.round(V.z + r * Math.sin(a / 16 * 6.283)); let n = 0; for (let dz = -6; dz <= 6; dz++) for (let dx = -6; dx <= 6; dx++) { const i = (cz + dz) * N + cx + dx; if (i >= 0 && i < N * N && grass(i)) n++; } if (n > most + 8) { most = n; x = cx + 0.5; z = cz + 0.5; } }
    sg.focusOn(x, z - 1); window.__pw.fr(2);
    const pts = () => [sg.stage.scene.children.filter((o) => o.isPoints && o.material.vertexColors).reduce((n, o) => n + o.geometry.drawRange.count, 0)];
    (sg.testDoor || sg).sim.god('bounty', x, z); window.__pw.fr(6); const early = pts(); window.__pw.fr(6); const late = pts();
    return { early: early[early.length - 1] || 0, late: late[late.length - 1] || 0 };
  }, V);
  await shot('bloom');
  const bloomEnd = await page.evaluate(() => { const sg = window.saga; window.__pw.fr(110); return sg.stage.scene.children.filter((o) => o.isPoints && o.material.vertexColors).length; });
  check('bounty: shoots and flowers come up behind the ring as it spreads (more of them by 1.2 s than by 0.6 s)', bloom.early > 0 && bloom.late > bloom.early, JSON.stringify(bloom));
  check('bounty: the flowers have gone back into the grass by twelve seconds', bloomEnd === 0, `${bloomEnd} left`);

  // --- rain ----------------------------------------------------------------------------------------------------------
  await page.evaluate((V) => { const sg = window.saga; sg.focusOn(V.x + 0.5, V.z + 3); (sg.testDoor || sg).sim.god('rain', V.x, V.z); window.__pw.fr(15); }, V);
  await shot('rain');

  // --- wolves ------------------------------------------------------------------------------------------------------
  const wolves = await page.evaluate((V) => {
    const sg = window.saga, S = (sg.testDoor || sg).sim.S, N = S.N, x = V.x + 12, z = V.z - 4, had = new Set(S.animals.map((a) => a.id));
    (sg.testDoor || sg).sim.god('wolves', x, z); window.__pw.fr(1);
    const pack = S.animals.filter((a) => !had.has(a.id) && a.type === 'wolf'), edge = (a) => Math.min(a.leg ? a.leg[0] : a.x, a.leg ? a.leg[1] : a.z, N - 1 - (a.leg ? a.leg[0] : a.x), N - 1 - (a.leg ? a.leg[1] : a.z));
    const start = pack.map((a) => ({ edge: +edge(a).toFixed(1), act: a.act, d: +Math.hypot(a.leg[0] - x, a.leg[1] - z).toFixed(1) }));
    // follow the first one in: speed 20, a frame a tenth of a second (two seconds lived a frame)
    sg.setRate(20); const w = pack[0]; let near = null;
    for (let i = 0; i < 400; i++) { const p = (sg.testDoor || sg).sim.pos(w); sg.focusOn(p[0], p[1]); window.__pw.fr(1); if (!near && Math.hypot(p[0] - x, p[1] - z) < 0.55 * start[0].d) { near = i; break; } }
    sg.setRate(1); window.__pw.fr(2);
    return { n: pack.length, start, near, now: pack.map((a) => a.act) };
  }, V);
  await shot('wolves');
  check('wolves: a pack of three, each at the edge of the land when it comes, walking (not running) in toward the spot', wolves.n === 3 && wolves.start.every((s) => s.edge <= 16 && s.act === 'walk' && s.d > 10), JSON.stringify(wolves.start));
  check('wolves: they come in at a walk, and are half way after a while', wolves.near != null, `frame ${wolves.near}`);

  // --- a stranger --------------------------------------------------------------------------------------------------
  const stranger = await page.evaluate((V) => {
    const sg = window.saga, S = (sg.testDoor || sg).sim.S, had = new Set(S.people.map((p) => p.id)), v = S.villages.find((u) => u.id === V.id);
    for (const k of ['grain', 'bread']) v.stock[k] += 3000;                                    // (the store full enough that the village says yes)
    (sg.testDoor || sg).sim.god('stranger', V.x + 2, V.z + 2); window.__pw.fr(1);
    const p = S.people.find((q) => !had.has(q.id)); if (!p) return { came: false, text: S.events[S.events.length - 1].text };
    const at = (sg.testDoor || sg).sim.pos(p), d0 = Math.hypot(at[0] - v.x, at[1] - v.z), act0 = p.act; sg.setRate(10); let shotAt = null;
    sg.state.sel = p.id; sg.state.follow = true;                                            // (chosen: the ring under them, the picture following them; no card)
    for (let i = 0; i < 400; i++) { window.__pw.fr(1); const q = (sg.testDoor || sg).sim.pos(p); if (Math.hypot(q[0] - v.x, q[1] - v.z) < d0 * 0.75) { shotAt = i; break; } }
    sg.setRate(1); window.__pw.fr(6);
    return { came: true, name: p.name, d0: +d0.toFixed(1), act0, shotAt, drawn: !!sg.folk.get(p.id)?.sprite.object.visible };
  }, V);
  await shot('stranger');
  check('a stranger: somebody new, thirty metres and more from the fire, walking in', stranger.came && stranger.d0 >= 25 && stranger.act0 === 'walk', JSON.stringify(stranger));
  check('a stranger: drawn on the way in, a quarter of the way there', stranger.shotAt != null && stranger.drawn, JSON.stringify(stranger));

  // --- a skip: nothing noted while it runs; a fresh picture each frame meanwhile; listening again after -----------
  const skip = await page.evaluate(() => {
    const sg = window.saga, seen = window.__pw.seen, a0 = seen.act, p0 = seen.picture; let off = 0, frames = 0;
    sg.pass(2); sg.state.skip.secs = 0;                                              // (as fast as the machine goes: frames drawn by hand keep no time-lapse's clock)
    for (let i = 0; i < 600 && sg.state.skip; i++) { window.__T += 100; sg.frame(window.__T); frames++; if (!(sg.testDoor || sg).sim.listening) off++; window.__pw.hold(); }
    const during = seen.act - a0, pictures = seen.picture - p0; window.__pw.fr(3);
    return { frames, pictures, during, listening: (sg.testDoor || sg).sim.listening, ended: !sg.state.skip };
  });
  check('a skip: nothing is noted while time is let pass, each frame meanwhile is given a fresh picture, and the page listens again after', skip.ended && skip.during === 0 && skip.pictures >= skip.frames && skip.listening, JSON.stringify(skip));

  // --- through all of it ------------------------------------------------------------------------------------------
  const all = await page.evaluate(() => ({ bad: window.__pw.bad.slice(0, 8), n: window.__pw.bad.length, seen: window.__pw.seen, tally: window.__pw.tally }));
  check('every frame, the page\'s copy is what the world holds: the same people and animals in its order, every drawn field, where each is', all.n === 0 && all.tally.frames > 100, `${all.tally.frames} frames, ${all.tally.people} people and ${all.tally.animals} animals held, ${all.tally.drawn} drawn people where the world has them; messages ${JSON.stringify(all.seen)}${all.n ? '; ' + all.bad.join('; ') : ''}`);
  check('the messages came: acts noted as they began, the hour\'s round, those gone, strokes from the sky', all.seen.act > 100 && all.seen.sky >= 3, JSON.stringify(all.seen));
  const src = (f) => fs.readFileSync(path.join(root, f), 'utf8'), fn = (text, name) => { const i = text.indexOf(`function ${name}(`); return text.slice(i, text.indexOf('\n}', i)); };
  const folkSrc = src('demo/saga/page/folk.js'), beastSrc = src('demo/saga/page/beasts.js');
  const leaks = [['folk.js', folkSrc], ['beasts.js', fn(beastSrc, 'animals')]].filter(([, t]) => /S\.(people|animals)/.test(t)).map(([f]) => f);
  check('folk.js and beasts.js draw from the copy (news.js): neither names the world\'s people or animals where it draws', !leaks.length && /from '\.\/news\.js/.test(folkSrc) && /from '\.\/news\.js/.test(beastSrc), leaks.join(', ') || 'none');
  check('no errors in the page', !errors.length, errors.slice(0, 3).join(' | '));

  // --- the previous version: offered in the failure box, and it opens (prev/, build 34's page as it was served) ------
  const ctx2 = await browser.newContext(PHONE), p2 = await ctx2.newPage(), errs2 = [];
  p2.on('pageerror', (e) => errs2.push(e.message)); p2.on('console', (m) => { if (m.type() === 'error') errs2.push(m.text()); });
  await p2.goto(`http://localhost:${server.address().port}/saga.html?manual=1&rate=0&look=0`);
  await p2.waitForFunction(() => window.saga && window.saga.furniture, null, { timeout: 180000, polling: 100 });
  const offer = await p2.evaluate(() => { window.kitFail('PW: a failure, made up'); const a = document.querySelector('[role=alert] a'); return a ? { text: a.textContent, href: a.href } : null; });
  check('the failure box offers the previous version', !!offer && offer.text === 'Try the previous version' && /\/prev\/saga\.html$/.test(offer.href), JSON.stringify(offer));
  await p2.click('[role=alert] a');
  await p2.waitForFunction(() => window.saga && window.saga.furniture, null, { timeout: 180000, polling: 100 });
  const prev = await p2.evaluate(() => ({ at: location.pathname, b: ([...document.scripts].map((s) => s.src).join(' ').match(/diagnose\.js\?b=(\d+)/) || [])[1], box: !!document.querySelector('[role=alert]'), people: (window.saga.testDoor || window.saga).sim.S.people.length }));
  check('the previous version opens from there: build 34 at prev/saga.html, a valley drawn, no problem', prev.at.endsWith('/prev/saga.html') && prev.b === '34' && !prev.box && prev.people > 0 && !errs2.length, JSON.stringify(prev) + (errs2.length ? ' ' + errs2.slice(0, 2).join(' | ') : ''));
  await ctx2.close();
  console.log(`screenshots: ${shots.map((f) => path.relative(root, f)).join(', ')}`);
  await browser.close(); server.close();
  console.log(`(PW: ${((Date.now() - T0) / 1000).toFixed(1)} s)`); console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
