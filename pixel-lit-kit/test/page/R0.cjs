// R0, the page split: build 25 draws what build 24 draws, answers taps as it does, and changes no world.
// Build 24 (79edf51, unpacked once with git archive into R0_REF, by default <tmp>/r0-build24) and this tree are served
// side by side, each from its own address, and driven the same way frame by frame (?manual=1: frames drawn by hand,
// a tenth of a second apart), with the clock held (see FREEZE), so that two loads of one build draw the same.
//   pixels  bookmarks: a village at night (s1_w912 at 21:45) and somebody chosen with their card open (s1_w912 at 10:00);
//           with 'all' also the camp at noon (seed 7), winter with snow falling (seed 7 lived into its first winter) and
//           work at midday (s1_w912 at 12:36). At 390x844 (a phone, 2 pixels to the point), and with 'all' also at
//           1280x800; at ?look=0 (Full) and ?look=6 (the lightest step), and with 'all' at every step 0 to 6.
//           Since build 26 (UI-1) the furniture round the picture is new (a strip, a bar, a board where build 24 had its
//           panel), so the pictures are compared at equal stage size: every piece of furniture of both builds is put out
//           of the layout (BARE), each picture then fills the window, and the screenshots of the world picture are the
//           same to the pixel, with the same person chosen (test/page/UI-1.cjs looks at the furniture). With 'all' (or --noise=0), build 24 is first set against itself on Full at each size: what differs
//           between two of its own loads is its noise (always 0 so far), and the split may not exceed it; otherwise the
//           split is held to 0. (Since the house looks, HL, the buildings with roofs, a hut, the store, the smithy, the
//           loom, the well and the tower, and since build 57's dark look the tents and the ovens, are left out of both pictures, and their shadows with them: the rest is to the
//           pixel as build 24 draws it. test/page/HL.cjs looks at the houses.) Since build 28 the grass is drawn anew
//           (thicker, a gap under thick grass the grass's own shade, a softer tone field), so build 24 is served with
//           build 28's grass laid over it, on its side alone and for every part (this tree's src/grass.js, and build 24's
//           demo/saga.js with groundview.js's three changes to the mask and the ground made the same way:
//           test/page/R0-grass.cjs; nothing is written into R0_REF): the rest is to the pixel as build 24 draws it.
//           Since build 57 the dark timber look is the only look, so build 24 is served with build 57's colours laid
//           over its palette too (test/page/R0-dark.cjs), and the tents and the ovens are left out with the roofed buildings.
//           test/page/GR.cjs looks at the grass.
//   world   frames drawn of a world held still (240; 600 with 'all'), with somebody followed and their card open and then
//           the view panned, leave the packed save as it was; 150 frames lived at 240x (an hour, across the turn of one)
//           leave the world as the same steps leave it with no page (the save to the byte; up to build 50, as build 24
//           left it: since build 51's grudges this tree's people live that hour otherwise); and the chosen person's card
//           on the world both hold says what build 24's says: since build 26 the card is laid out anew, folded into
//           sections, so each line of build 24's card, its headings and its scores aside, is found in build 26's card
//           with every section open.
//   taps    a person, a grave, a building, an animal and a grid over the picture (over the village; with 'all' over the
//           graves too), by mouse and by touch, the furniture of both builds out of the layout (BARE): since build 26 a
//           tap opens a card, so where build 24 chose somebody build 26 opens their card (the same person chosen and
//           followed; a grave's card where build 24 chose the dead), and where build 24 said a line build 26 says the
//           same line or opens a card that says it (its now-line, or for the fire a row of its own); a tap on a village's green, which build 24 answered
//           with the place's line, opens the village's card, and a tap where something comes first in the pickers'
//           order (the fire before the field beside it) has build 24's thing among its Also chips (both counted apart).
//   stamps  every relative import under saga.html is there and carries the build's stamp; in a copy, node tools/stamp.cjs 99 stamps
//           all of them (the preloads too), and every other change it makes is a stamp; each module preloaded is one the
//           page imports, as it imports it, and each page module is preloaded; the size demo/diagnose.js takes for
//           the largest file a page waits for is that file's; the other pages, and all they load, are as build 24
//           has them.
//   frame   the guard on what a frame costs (build 30), in every default run: this tree's frame against build 24's as
//           build 24 was shipped (its own grass: nothing laid over it here, so that what the grass costs is in the
//           comparison), at a phone's size (390x844, 2 pixels to the point) with the furniture of both builds out of
//           the layout (BARE: pictures of equal size), on the busy world lived at 1x, at Full and at Short grass. Both
//           pages in one browser, taking turns one frame at a time, each frame timed to the end of its drawing; what
//           is compared is the quickest tenth of each side's frames (see `turns`: a mean, or frames timed in runs, moves
//           by a third on a shared machine; the quickest tenth by about 0.02). The ratio may not rise above the one on
//           record in test/fixtures/frame-cost.json by more than its margin: a rise is fixed, or explained and
//           recorded (node test/page/R0.cjs frame --write, only ever with the reason in the README).
//   speed   the files and the JS a load asks for (what the baselines, F0, and the house looks, HL, add on purpose,
//           demo/saga/stats.js and sim.hash, and props.js's roofs and windows, counted apart); frame ms against build
//           24 as shipped on the busy world at 1x at a laptop's size, timed as `frame` times them with more frames:
//           the whole frame, to the end of its drawing, each build with its own furniture, within 5%; the script
//           alone, pictures of equal size (the furniture out), within 5%; the first frame of a live page on Slow 4G
//           with the CPU 4x slower, from an empty cache, no slower (within 5%), and no file fetched a second time on
//           the way to it (build 30: demo/diagnose.js did, on any connection that needed more than six seconds), nor
//           on a connection of 200 kbit/s, an eighth of Slow 4G, where the largest file is the last one coming for a
//           quarter of a minute (there no box may say a file did not load, either).
//           (What this was until build 30, and why it is restated. The frames were timed with each build's own
//           furniture, 30 in a row a side, the whole frame and the script alone each within 5% by the middle of eight
//           rounds' ratios, and since build 28 with this tree's grass laid over build 24. Three things were wrong with
//           it. Frames timed in runs move by a third on a shared machine (its rounds gave 1.09 to 1.45 for one pair).
//           The grass laid over both sides hid whatever the grass cost. And build 26's furniture gives the picture the
//           whole width of a laptop's window when no card is open, 642x376 texels where build 24's panel left it
//           442x402: 1.36 times the pixels, which reads as a frame 1.2 to 1.25 times dearer whatever a pixel costs, and
//           as a script a sixth dearer, because the wider picture has more of the world in it to hand to the graphics.
//           So: build 24's own grass; frames taking turns; the whole frame still held to 5% with the furniture in,
//           which is what a watcher's laptop draws, and which build 30's grass meets; the script alone held to its 5%
//           where the pictures are equal, its number with the furniture in printed beside it, about 1.17, not hidden.
//           The limits are as they were, 5%. The script's own measure is good to about a twentieth either way (build
//           24's script alone took 9.2 to 10.2 ms over six pairs of pages), so when it reads over 5% the pages are
//           opened afresh and it is timed again, twice at most, and it fails if it is over every time. README, build 30.)
// Run: node test/page/R0.cjs                      stamps; pixels of two bookmarks at a phone's size at looks 0 and 6;
//                                                 world (240 frames held still); taps at both sizes; frame (O34: kept
//                                                 short, about two minutes; see the times below)
//      node test/page/R0.cjs all                  every part: five bookmarks at both sizes at all seven looks, build 24's
//                                                 noise first, 600 frames held still, every tap, speed (for a release,
//                                                 once, at a build's final gate)
//      node test/page/R0.cjs pixels --looks=3     one part, or a few: 'pixels', 'world', 'taps', 'stamps', 'frame', 'speed'
//   Times on four cores, alone (graphics by SwiftShader, where a frame at Full on a laptop's size costs about a third of
//   a second, and on the lightest step 50 to 150 ms): the default about two minutes (stamps 0.3 s, pixels 22 s, world 20 s,
//   taps 28 s, and since build 30 frame 44 s); 'all' about a quarter of an hour (pixels 6.5 minutes, speed 6 to 7: the load at 200 kbit/s alone is a minute and a half). Build 25's default took 313 s and 'all' 15.5
//   minutes, mostly because its two builds' pages shared one browser, where two pages at once each go about five times
//   slower than one alone: each side now has a browser of its own (a lane; speed's frame ms excepted, timed in one browser
//   as build 25 timed them), and a page's start is waited for by the clock, not by its frames (waitForFunction's rAF
//   polling waits about 10 s on a page that draws no frames of its own).
//   The first run also unpacks build 24, and a run that wants the winter bookmark lives its world (20 to 45 s; kept in
//   R0_CACHE, <tmp>/r0-cache, by the sim's sources).
//   Options: --marks=night,card (the bookmarks)  --vp=desktop,phone (the pixels' sizes)  --looks=0,3
//            --noise=0,5 (the looks build 24 is set against itself at; none by default, 0 with 'all')
//            --still=600 (frames held still)  --grid=card,graves (where the grid of taps falls)
//            --tapvp=desktop,phone (the taps' sizes)  --rounds=8 --frames=30 (speed)  R0_REF=<build 24's kit>  R0_CACHE=<dir>
// Screenshots of the bookmarks at look 0, and of any that differ (with the difference), go to test/page/out/ (not
// committed).
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const { execFileSync, execSync } = require('child_process'), { pathToFileURL } = require('url');
const { grassOver } = require('./R0-grass.cjs'), { darkOver } = require('./R0-dark.cjs');

const root = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'out');
const REV = process.env.R0_REV || '79edf51', REF = path.resolve(process.env.R0_REF || path.join(os.tmpdir(), 'r0-build24'));
const CACHE = path.resolve(process.env.R0_CACHE || path.join(os.tmpdir(), 'r0-cache'));
const args = process.argv.slice(2), opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) || `=${d}`).split('=')[1];
const FULL = args.includes('all'), PARTS = args.filter((a) => !a.startsWith('--') && a !== 'all'), ALL = ['pixels', 'world', 'taps', 'stamps', 'frame', 'speed'];
const want = (p) => (PARTS.length ? PARTS : FULL ? ALL : ALL.filter((q) => q !== 'speed')).includes(p);
const list = (k, d) => opt(k, d).split(',').filter((v) => v !== '');
const LOOKS = list('looks', FULL ? '0,1,2,3,4,5,6' : '0,6').map(Number), NOISE = list('noise', FULL ? '0' : '').map(Number), VPS = list('vp', FULL ? 'desktop,phone' : 'phone'), ROUNDS = +opt('rounds', 8);
const MARKS = list('marks', FULL ? 'camp,night,winter,work,card' : 'night,card'), STILL = +opt('still', FULL ? 600 : 240), GRID = list('grid', FULL ? 'card,graves' : 'card'), TAPVPS = list('tapvp', 'desktop,phone');
const VP = {
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  small: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
};
const results = [], check = (name, pass, detail = '') => { results.push({ name, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}  (${detail})`); };
const T0 = Date.now(), secs = (t) => ((Date.now() - t) / 1000).toFixed(1);

// ---- build 24, unpacked ----------------------------------------------------------------------------------------------
function unpack() {
  if (fs.existsSync(path.join(REF, 'saga.html'))) return;
  const top = execSync('git rev-parse --show-toplevel', { cwd: root }).toString().trim(), sub = path.relative(top, root).split(path.sep).join('/');
  fs.mkdirSync(REF, { recursive: true });
  execSync(`git archive --format=tar ${REV}:${sub} | tar -x -C "${REF}"`, { cwd: top, stdio: ['ignore', 'ignore', 'inherit'] });
  console.log(`(build 24 unpacked from ${REV} into ${REF})`);
}

// ---- the worlds, made in node with this tree's sim (R0 changes no file of it) ----------------------------------------
// (only those the parts asked for: the pixels' bookmarks; card and work for the world; card, camp and graves for the taps;
// work for speed)
const worlds = {};
async function makeWorlds(want) {
  const t = Date.now(), at = (f) => pathToFileURL(path.join(root, 'demo/saga', f)).href;
  const { createSim, MS, WALKS } = await import(at('sim.js'));
  const fixture = (f) => zlib.gunzipSync(fs.readFileSync(path.join(root, f))).toString('utf8');
  const big = (S) => S.villages.slice().sort((a, b) => b.pop - a.pop)[0];
  if (want.has('camp')) { const camp = createSim({ seed: 7 }); camp.stepMs(6 * MS); worlds.camp = camp.save(); }
  if (want.has('night')) worlds.night = fixture('test/scenes/fixtures/s1_w912@21.75.save.gz');
  if (want.has('work')) worlds.work = fixture('test/scenes/fixtures/s1_w912@12.6.save.gz');
  if (want.has('card')) worlds.card = fixture('test/scenes/fixtures/s1_w912@10.save.gz');
  if (want.has('graves')) worlds.graves = fixture('test/saga/fixtures/s13_b19.save.gz');
  // winter: seed 7 lived ten days a step to its first winter, then an hour a step until snow falls at midday; kept, by the
  // sim's sources, in R0_CACHE
  const key = crypto.createHash('sha1').update(fs.readdirSync(path.join(root, 'demo/saga')).filter((f) => f.endsWith('.js')).sort().map((f) => fs.readFileSync(path.join(root, 'demo/saga', f))).join('\n')).digest('hex').slice(0, 12);
  const kept = path.join(CACHE, `r0-winter-${key}.save`);
  if (!want.has('winter')) { /* not asked for */ } else if (fs.existsSync(kept)) worlds.winter = fs.readFileSync(kept, 'utf8');
  else {
    const w = createSim({ seed: 7 }); for (let d = 0; d < 290; d += 10) w.stepMs(10 * 24 * MS);
    for (let h = 0; h < 24 * 60 && !(w.S.weather.kind === 'snow' && w.S.t % 24 > 10 && w.S.t % 24 < 15); h++) w.stepMs(MS);
    worlds.winter = w.save(); fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(kept, worlds.winter);
  }
  const look = {};
  for (const name of Object.keys(worlds)) {
    const s = createSim({ state: worlds[name] }), v = big(s.S), c = s.calendar(), pos = [0, 0];
    const out = s.S.people.filter((p) => !p.gone && !p.in && p.age >= WALKS).map((p) => { s.pos(p, pos); return [p, Math.hypot(pos[0] - v.x, pos[1] - v.z)]; }).sort((a, b) => a[1] - b[1] || a[0].id - b[0].id);
    const g = s.S.graves[0], a = s.S.animals.slice().sort((p, q) => Math.hypot(p.x - v.x, p.z - v.z) - Math.hypot(q.x - v.x, q.z - v.z))[0];
    look[name] = { focus: [v.x, v.z + 2], label: `${c.label}, ${(s.S.t % 24).toFixed(2)} h, ${s.S.weather.kind}`, who: out[0]?.[0].id || 0, grave: g ? [g.x + 0.5, g.z + 0.5] : null, animal: a ? [a.x, a.z] : null };
  }
  console.log(`(worlds made in ${secs(t)} s: ${Object.entries(look).map(([k, v]) => `${k} ${v.label}`).join('; ')})`);
  return look;
}

// ---- serving --------------------------------------------------------------------------------------------------------
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json', '.png': 'image/png' };
function serve(dir, name, over = {}) {
  const tally = { n: 0, bytes: 0, js: 0, jsBytes: 0 };
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    if (url.startsWith('/r0/')) { const t = worlds[url.slice(4)]; res.writeHead(t == null ? 404 : 200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }); return res.end(t ?? ''); }
    const rel = url.replace(/\/$/, '/index.html'), file = path.join(dir, rel);
    (over[rel.slice(1)] ? (cb) => cb(null, over[rel.slice(1)]) : (cb) => fs.readFile(file, cb))((err, data) => {
      if (err) { res.writeHead(404); return res.end(); }
      tally.n++; tally.bytes += data.length; if (file.endsWith('.js')) { tally.js++; tally.jsBytes += data.length; }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(data);
    });
  });
  const b = { name, dir, server, tally, url: '' };
  return new Promise((r) => server.listen(0, () => { b.url = `http://localhost:${server.address().port}`; r(b); }));
}

// The clock held and the dice loaded: Math.random seeded (a person's looks, and three.js's ids, which draw on it), the
// date held, and performance.now standing still except as the frames move it (each frame is drawn at its own `now`, and
// takes no time at all): so no budget of the frame's runs out, whatever else the machine is doing, and two loads of one
// build draw the same. (The dice are loaded afresh as each world is bound: three.js draws on Math.random for every object
// it makes, and a resize or a timer between two bookmarks, which comes when it comes, can make one.) Three.js's ids are
// drawn from a stream of their own, told apart by who asks: so build 25's roofs, made of more pieces than build 24's,
// shift nothing the page draws for its people (a walker's stride).
const FREEZE = () => {
  const dice = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let page = dice(0x2545f491), ids = dice(0x51ed270b); window.__r0seed = (k) => { page = dice(k); ids = dice(k ^ 0x74b0dc51); };
  Math.random = () => { const L = Error.stackTraceLimit; Error.stackTraceLimit = 3; const s = new Error().stack; Error.stackTraceLimit = L; return (s.split('\n')[2] || '').includes('three.module') ? ids() : page(); };
  const D = 1767225600000, Real = Date;
  function Held(...v) { if (!new.target) return new Real(D).toString(); return v.length ? new Real(...v) : new Real(D); }
  Held.prototype = Real.prototype; Held.now = () => D; Held.UTC = Real.UTC; Held.parse = Real.parse; window.Date = Held;
  let at = 1000; performance.now = () => at; window.__r0at = (t) => { at = t; };
};
// Lanes: a browser for each side of a pair (this tree's page in lane 0, build 24's in lane 1, or build 24 twice), and a
// third for comparing pictures. Under SwiftShader two pages drawing at once in one browser each go about five times
// slower than one alone (they share its graphics process); in two browsers they go side by side about as fast as one.
let lanes = [];
// Every piece of furniture round the picture, build 24's (its panel, the map, the tools, the status line, the title) and
// build 26's (the strip, the bar, the board): out of the layout, so that each build's picture fills the window.
const BARE = '#panel,.mast,#status,.saga .map,.saga .tools,.saga .strip,.saga .bar,.saga .board,.saga .coach,.saga .catchup,.saga .inview{display:none!important}';
async function open(b, vp, query, { freeze = true, lane = 0, bare = false } = {}) {
  const ctx = await lanes[lane].newContext(VP[vp]); if (freeze) await ctx.addInitScript(FREEZE);
  if (bare) await ctx.addInitScript((css) => { addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = css; document.head.append(st); }); }, BARE);
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${b.url}/saga.html?${query}`);
  // (polled by the clock: polled by its frames, a page that draws none of its own, ?manual=1, is waited on for seconds)
  await page.waitForFunction(() => window.saga && window.saga.panel, null, { timeout: 180000, polling: 100 });
  // (the title folded away, and the picture's buffer cut to what shows now rather than 400 ms after the last change of
  // size, whenever that falls: as the page has it once it has settled)
  await page.evaluate(async () => { await document.fonts.ready; window.saga.panel.fold(); window.saga.layout(true); });
  return { ctx, page, errors, b };
}
// In the page: bind a world with the page's own sim (the stamp it loaded its modules with), held still, looking where
// asked or following whoever is chosen, and draw `frames` frames.
// (build 57: the dark timber look is the only look now, and it dyes the tents' canvas and an oven's wet clay too; they
// are left out with the roofed buildings: they no longer draw as build 24 drew them, on purpose)
const ROOFED = ['hut', 'store', 'smithy', 'loom', 'well', 'tower', 'tent', 'oven'];
async function show(page, { name, focus, who = 0, frames = 8, rate = 0, houses = true }) {
  return page.evaluate(async ({ name, focus, who, frames, rate, houses, ROOFED }) => {
    const sg = window.saga, b = ([...document.scripts].map((s) => s.src || s.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
    const { createSim } = await import(`./demo/saga/sim.js${b}`), text = await (await fetch(`/r0/${name}`)).text();
    window.__r0seed?.(0x2545f491);       // (the dice loaded afresh: whatever happened between, a resize, a timer, draws nothing here)
    sg.setRate(0); sg.bind(createSim({ state: text })); sg.state.sel = 0; sg.setRate(rate);
    if (who) sg.select(who); else sg.focusOn(focus[0], focus[1]);
    sg.layout(true);       // (a card opened on a phone changes the room the picture has: the buffer is cut to it now, not 400 ms on, mid-frames)
    let T = Math.max(window.__r0T || 0, performance.now()) + 1000;
    for (let i = 0; i < frames; i++) {
      // (the roofed buildings left out, as they come into view: build 25 roofs them anew, HL; their shadows go with them)
      if (houses === false) for (const [, e] of sg.statics) if (e.b && ROOFED.includes(e.b.kind)) e.sprites[0].off = true;
      T += 100; window.__r0at?.(T); sg.frame(T);
    }
    window.__r0T = T; sg.panel.update(true);
    return { sel: sg.state.sel, status: document.getElementById('status')?.textContent || '' };
  }, { name, focus, who, frames, rate, houses, ROOFED });
}
const frames = (page, n, step = null) => page.evaluate(({ n, step }) => {
  const sg = window.saga; let T = Math.max(window.__r0T || 0, performance.now()) + 1000;
  for (let i = 0; i < n; i++) { if (step) { const f = sg.stage.focus, HALF = (sg.testDoor || sg).sim.S.N / 2; sg.focusOn(f.x + HALF + step[0], f.z + HALF + step[1]); } T += 100; window.__r0at?.(T); sg.frame(T); if (i % 50 === 49) sg.panel.update(true); }
  window.__r0T = T;
}, { n, step });
const shot = (page) => page.screenshot({ animations: 'disabled', caret: 'hide' });
// Before a screenshot: two of the page's own frames gone by (whatever the panel's sizes did meanwhile has told the page,
// through its ResizeObservers), then the buffer cut to the room the picture has now, rather than when a timer falls.
const settle = (page) => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => { window.saga.layout(true); ok(); }))));

// Pixels compared in a page of their own: how many differ, by how much at most, and where.
let cmpPage;
async function compare(a, b) {
  return cmpPage.evaluate(async ([a, b]) => {
    const dec = async (s) => { const bm = await createImageBitmap(await (await fetch(`data:image/png;base64,${s}`)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); const c = new OffscreenCanvas(bm.width, bm.height), g = c.getContext('2d'); g.drawImage(bm, 0, 0); return g.getImageData(0, 0, bm.width, bm.height); };
    const A = await dec(a), B = await dec(b);
    if (A.width !== B.width || A.height !== B.height) return { n: -1, w: A.width, h: A.height, size: `${A.width}x${A.height} against ${B.width}x${B.height}` };
    let n = 0, max = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; const D = new Uint8ClampedArray(A.data.length);
    for (let i = 0; i < A.data.length; i += 4) {
      const d = Math.max(Math.abs(A.data[i] - B.data[i]), Math.abs(A.data[i + 1] - B.data[i + 1]), Math.abs(A.data[i + 2] - B.data[i + 2]), Math.abs(A.data[i + 3] - B.data[i + 3]));
      D[i + 3] = 255; if (!d) continue;
      n++; if (d > max) max = d; const p = i / 4, x = p % A.width, y = (p / A.width) | 0; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); D[i] = 255; D[i + 1] = Math.min(255, 4 * d);
    }
    let diff = null;
    if (n) { const c = new OffscreenCanvas(A.width, A.height); c.getContext('2d').putImageData(new ImageData(D, A.width, A.height), 0, 0); const r = new FileReader(); diff = await new Promise((ok) => { r.onload = () => ok(r.result.split(',')[1]); c.convertToBlob().then((bl) => r.readAsDataURL(bl)); }); }
    return { n, max, box: n ? [x0, y0, x1, y1] : null, w: A.width, h: A.height, diff };
  }, [a.toString('base64'), b.toString('base64')]);
}

// ---- pixels ---------------------------------------------------------------------------------------------------------
async function pixels(A, B, look) {
  const t = Date.now(); fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (/^R0-.*\.png$/.test(f)) fs.unlinkSync(path.join(OUT, f));          // (this test's own, from last time)
  const run = async (X, Y, vp, lk, keep) => {
    const q = `seed=7&manual=1&rate=0&look=${lk}`, [x, y] = await Promise.all([open(X, vp, q, { bare: true }), open(Y, vp, q, { lane: 1, bare: true })]), rows = [];
    for (const m of MARKS) {
      const spec = { name: m, focus: look[m].focus, who: m === 'card' ? look[m].who : 0, houses: false };
      const [ix, iy] = await Promise.all([show(x.page, spec), show(y.page, spec)]);
      await Promise.all([settle(x.page), settle(y.page)]);
      const [sx, sy] = await Promise.all([shot(x.page), shot(y.page)]), c = await compare(sx, sy);
      const tag = `R0-${m}-${vp}-look${lk}`;
      if (keep && lk === 0) fs.writeFileSync(path.join(OUT, `${tag}.png`), sx);
      if (c.n) { fs.writeFileSync(path.join(OUT, `${tag}-${X.name}.png`), sx); fs.writeFileSync(path.join(OUT, `${tag}-${Y.name}.png`), sy); if (c.diff) fs.writeFileSync(path.join(OUT, `${tag}-diff.png`), Buffer.from(c.diff, 'base64')); }
      rows.push({ m, n: c.n, max: c.max, box: c.box, size: `${c.w}x${c.h}`, text: ix.status === iy.status && ix.sel === iy.sel, sel: ix.sel });
    }
    const errors = [...x.errors, ...y.errors]; await Promise.all([x.ctx.close(), y.ctx.close()]);
    return { rows, errors };
  };
  // build 24 against itself: its noise (at the looks --noise names, Full with 'all'; any other look is held to the first
  // one's). Without it (the default run) the split is held to 0, which is what build 24's noise has always been.
  const noise = {};
  for (const vp of VPS) for (const lk of NOISE) {
    const r = await run(B, B, vp, lk, false); (noise[vp] ||= {})[lk] = Object.fromEntries(r.rows.map((x) => [x.m, Math.max(0, x.n)]));
    check(`build 24 against itself, ${vp}, ?look=${lk}: ${r.rows.map((x) => `${x.m} ${x.n}`).join(', ')} pixels differ`, r.rows.every((x) => x.n >= 0) && !r.errors.length, r.errors.join(' | ').slice(0, 200) || `${r.rows[0].size}`);
  }
  const none = Object.fromEntries(MARKS.map((m) => [m, 0]));
  for (const vp of VPS) for (const lk of LOOKS) {
    const r = await run(A, B, vp, lk, true), worst = r.rows.filter((x) => x.n !== 0 || !x.text), nz = noise[vp]?.[lk] || noise[vp]?.[NOISE[0]] || none;
    check(`${vp}, ?look=${lk}: the ${MARKS.length} bookmarks' world pictures, at equal stage size, draw as build 24 draws them (${r.rows.map((x) => `${x.m} ${x.n}`).join(', ')} pixels differ; ${noise[vp] ? `noise ${MARKS.map((m) => nz[m]).join('/')}` : 'held to 0'})`,
      r.rows.every((x) => x.n >= 0 && x.n <= nz[x.m] && x.text) && !r.errors.length,
      worst.length ? worst.map((x) => `${x.m}: ${x.n} px, at most ${x.max} apart, in ${x.box}${x.text ? '' : ', who is chosen or the status line differs'}`).join('; ') : `${r.rows[0].size}, the same person chosen, the status line the same${r.errors.length ? `; errors: ${r.errors.join(' | ').slice(0, 200)}` : ''}`);
  }
  console.log(`(pixels in ${secs(t)} s)`);
}

// ---- the world: drawing changes nothing, living is build 24's --------------------------------------------------------
// (At phone size, one pixel to the point, on the lightest step: the page's code all runs, and the graphics' share of a
// frame, the shadows above all, is the smallest.)
async function world(A, B, look) {
  const t = Date.now(), q = 'seed=7&manual=1&rate=0&look=6';
  const [x, y] = await Promise.all([open(A, 'small', q), open(B, 'small', q, { lane: 1 })]);
  // held still, on this tree: followed with the card open (half the frames), then the view panned over the Chronicle and
  // the People (a quarter each)
  await show(x.page, { name: 'card', focus: look.card.focus, who: look.card.who });
  const before = await x.page.evaluate(() => (window.saga.testDoor || window.saga).sim.save()), half = Math.round(STILL / 2), quarter = Math.round(STILL / 4);
  await frames(x.page, half);
  await x.page.evaluate(() => window.saga.panel.show('chronicle')); await frames(x.page, quarter, [0.06 * 150 / quarter, 0.02 * 150 / quarter]);
  await x.page.evaluate(() => window.saga.panel.show('people')); await frames(x.page, quarter, [-0.05 * 150 / quarter, 0.03 * 150 / quarter]);
  const after = await x.page.evaluate(() => (window.saga.testDoor || window.saga).sim.save());
  check(`${half + 2 * quarter} frames drawn of a world held still (followed, card open, then panned) leave its packed save as it was`, after === before, `${before.length} bytes`);
  // the chosen person's card, on both, with the world held still where the hour begins (build 51: the card was read after
  // the hour lived on both; since grudges, this tree's people do not live that hour as build 24's did, so the card is
  // read on the one world both hold)
  const card = async (s) => {
    await show(s.page, { name: 'work', focus: look.work.focus, who: look.work.who, rate: 0 });
    return s.page.evaluate(async () => {
      const sg = window.saga; sg.panel.update(true);
      // build 24: its card's lines; build 26: the card on top with every section open (each body built as it opens)
      let card = document.querySelector('#panel .card')?.innerText || '';
      const c2 = document.querySelector('.card2');
      if (c2) { sg.furniture.second(); for (const d of c2.querySelectorAll('details')) d.open = true; await new Promise((r) => setTimeout(r, 0)); card = c2.innerText; }
      return { card };
    });
  };
  const [cx, cy] = await Promise.all([card(x), card(y)]);
  // lived, on this tree: 150 frames at 240x (an hour, across the turn of one), followed with the card open, leave the world
  // as this tree's sim leaves it when the same steps are taken with no page at all (each step the page took, kept as it
  // was taken, taken again on a copy of the world as it was bound). Up to build 50 this was build 24's world after the
  // same hour, to the byte; from build 51 the people of this tree make peace, say sorry and bear grudges that build 24's
  // never did, and the hour is theirs.
  const lx = await (async () => {
    await show(x.page, { name: 'work', focus: look.work.focus, who: look.work.who, rate: 0 });
    await x.page.evaluate(() => {
      const sim = (window.saga.testDoor || window.saga).sim, own = sim.stepMs.bind(sim); window.__r0steps = []; window.__r0from = sim.save();
      sim.stepMs = (ms) => { window.__r0steps.push(ms); return own(ms); };
      window.saga.setRate(240);
    });
    await frames(x.page, 150);
    return x.page.evaluate(async () => {
      const sg = window.saga, sim = (sg.testDoor || sg).sim, b = ([...document.scripts].map((s) => s.src || s.textContent).join(' ').match(/demo\/saga\.js(\?b=\d+)/) || ['', ''])[1];
      const { createSim } = await import(`./demo/saga/sim.js${b}`), bare = createSim({ state: window.__r0from });
      for (const ms of window.__r0steps) bare.stepMs(ms);
      return { save: sim.save(), bare: bare.save(), steps: window.__r0steps.length, label: sim.calendar().label, h: sim.S.t % 24, events: sim.S.events.length };
    });
  })();
  check(`150 frames lived at 240x (12:36 to ${lx.h.toFixed(2)} h, ${lx.label}, ${lx.events} events) leave the world as the same ${lx.steps} steps leave it with no page`, lx.save === lx.bare && lx.h > 13, `${lx.save.length} bytes against ${lx.bare.length}`);
  // (what build 24's card says, line by line, its headings and its scores aside, and what build 26's card says)
  const HEADS = /^(What they chose.*|Going through their mind|Weighing on them|Tales they carry|Closest|Coolest|Their life so far|A life)$/;
  // (build 24 put a 'why?' chip after an entry with causes; build 26's entry opens its event's card, where the causes are)
  const norm = (t) => t.replace(/[“”]/g, '').replace(/why\?$/, '').replace(/\s+/g, ' ').trim(), said = norm(cx.card);
  const lines = cy.card.split(/[\n\t]+/).map(norm).filter((l) => l && !HEADS.test(l) && !/^[+-]?\d+$/.test(l) && l !== '…'), missing = lines.filter((l) => !said.includes(l));
  check(`the chosen person's card at 12:36 says what build 24's says (${lines.length - missing.length} of its ${lines.length} lines, headings and scores aside)`, lines.length > 10 && !missing.length, missing.length ? `missing: ${missing.slice(0, 6).map((l) => `"${l.slice(0, 60)}"`).join(', ')}` : `${cx.card.length} characters: ${cx.card.slice(0, 80).replace(/\s+/g, ' ')}…`);
  const errors = [...x.errors, ...y.errors]; if (errors.length) check('no page errors (world)', false, errors.join(' | ').slice(0, 300));
  await Promise.all([x.ctx.close(), y.ctx.close()]);
  console.log(`(world in ${secs(t)} s)`);
}

// ---- taps -----------------------------------------------------------------------------------------------------------
// Each tap starts from the same place (nobody chosen, the view on `focus`, the Chronicle showing), is a real click (or a
// touch, at phone size) on the picture, and is read a frame later: who is chosen, the line said, the panel.
// (On the lightest step, as the world's frames are: what a tap finds does not depend on the step, only on where it falls.)
// Each world is bound once and held still while all of its targets are tapped (both builds in the same order).
async function taps(A, B, look) {
  const t = Date.now(), q = 'seed=7&manual=1&rate=0&look=6';
  const each = async (b, vp, plan, lane) => {
    const s = await open(b, vp, q, { lane, bare: true }), out = [];
    // (build 24: nobody chosen, the Chronicle showing; build 26: every card put away, back to the bare picture, which a
    // step back in history does: waited for)
    const reset = (focus) => s.page.evaluate(async ({ focus }) => {
      const sg = window.saga, T = window.__r0T + 100;
      if (sg.UI) { sg.UI.closeAll(); for (let i = 0; i < 100 && (sg.UI.state.stack.length || sg.UI.state.book || sg.UI.state.menu); i++) await new Promise((r) => setTimeout(r, 5)); }
      sg.state.sel = 0; sg.state.follow = false; sg.focusOn(focus[0], focus[1]); if (!sg.UI) sg.panel.show('chronicle');
      window.__r0at?.(T); sg.frame(T); window.__r0T = T; const el = document.getElementById('status'); if (el) el.textContent = '';
    }, { focus });
    let bound = null;
    for (const { name, focus, target } of plan) {
      if (bound !== name) { await show(s.page, { name, focus }); bound = name; }
      await reset(focus);                                                         // (the spots found as each tap will find the page)
      const spots = await s.page.evaluate(({ focus, target }) => {
        const sg = window.saga, S = (sg.testDoor || sg).sim.S, HALF = S.N / 2, cv = document.getElementById('stage'), r = cv.getBoundingClientRect();
        const scr = (x, z) => { const v = sg.stage.focus.clone().set(x - HALF, 0, z - HALF).project(sg.stage.camera); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; };
        const free = ([x, y]) => x > 2 && y > 2 && x < innerWidth - 2 && y < innerHeight - 2 && document.elementFromPoint(x, y) === cv;
        const near = (list, at) => list.map((o) => [o, Math.hypot(at(o)[0] - focus[0], at(o)[1] - focus[1])]).sort((a, b) => a[1] - b[1]).map(([o]) => o);
        const pos = [0, 0], spots = [];
        const add = (kind, xz) => { const p = scr(xz[0], xz[1]); if (free(p)) { spots.push({ kind, x: Math.round(p[0]), y: Math.round(p[1]) }); return true; } return false; };
        if (target === 'person') near(S.people.filter((p) => !p.gone && !p.in && p.age >= 1.2), (p) => (sg.testDoor || sg).sim.pos(p, pos).slice()).find((p) => { (sg.testDoor || sg).sim.pos(p, pos); return add('person', [pos[0], pos[1] - 0.3]); });
        if (target === 'building') near(S.buildings.filter((b) => b.kind !== 'hearth'), (b) => [b.x + b.w / 2, b.z + b.d / 2]).slice(0, 6).forEach((b) => add(`building ${b.kind}`, [b.x + b.w / 2, b.z + b.d / 2 - 0.25]));
        if (target === 'grave') S.graves.forEach((g) => add('grave', [g.x + 0.5, g.z + 0.5]));
        if (target === 'animal') { let n = 0; for (const a of near(S.animals, (o) => [o.x, o.z])) if (n < 3 && add(`animal ${a.type}`, [a.x, a.z])) n++; }
        if (target === 'grid') for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const x = r.left + (i + 0.5) / 4 * Math.min(r.width, innerWidth), y = r.top + (j + 0.5) / 3 * Math.min(r.height, innerHeight); if (free([x, y])) spots.push({ kind: 'grid', x: Math.round(x), y: Math.round(y) }); }
        return spots;
      }, { focus, target });
      for (const sp of spots) {
        await reset(focus);
        if (vp === 'phone') await s.page.touchscreen.tap(sp.x, sp.y); else await s.page.mouse.click(sp.x, sp.y);
        out.push({ name, ...sp, ...(await s.page.evaluate(() => {
          const sg = window.saga, T = window.__r0T + 100; window.__r0at?.(T); sg.frame(T); window.__r0T = T; sg.panel.update(true);
          const top = sg.UI ? sg.UI.top() : null, rec = top && (sg.testDoor ? sg.testDoor.told : sg.UI).resolve(top)?.rec;
          // (what else was under the finger: the Also chips, each with the line its own card leads with)
          const also = top ? [...document.querySelectorAll('.card2 [data-slot=also] a[data-ref]')].map((a) => { const m = sg.UI.model(a.dataset.ref); return m && m.now ? sg.UI.plain(m.now) : ''; }) : [];
          return { sel: sg.state.sel, follow: sg.state.follow, said: document.getElementById('status')?.textContent || '', top, card: top ? sg.UI.kindOf(top) : null, who: rec && rec.who != null ? rec.who : null, now: document.querySelector('.card2 [data-slot=now]')?.textContent || '', text: (document.querySelector('.card2')?.textContent || '').replace(/\s+/g, ' '), also };
        })) });
      }
    }
    await s.ctx.close(); return { out, errors: s.errors };
  };
  const plan = [
    { name: 'card', focus: look.card.focus, target: 'person' }, { name: 'card', focus: look.card.focus, target: 'building' },
    ...(GRID.includes('card') ? [{ name: 'card', focus: look.card.focus, target: 'grid' }] : []),
    { name: 'camp', focus: look.camp.animal || look.camp.focus, target: 'animal' },
    { name: 'graves', focus: look.graves.grave || look.graves.focus, target: 'grave' },
    ...(GRID.includes('graves') ? [{ name: 'graves', focus: look.graves.focus, target: 'grid' }] : []),
  ];
  for (const vp of TAPVPS) {
    const [a, b] = await Promise.all([each(A, vp, plan, 0), each(B, vp, plan, 1)]);
    // (build 26 answers as build 24 did, restated for cards: see the header)
    const green = [], under = [], answers = (o, r) => {
      if (!r || r.x !== o.x || r.y !== o.y) return false;
      if (r.sel) return o.kind === 'grave' ? o.top?.[0] === 'g' && o.who === r.sel : o.top === `p${r.sel}` && o.sel === r.sel && o.follow === r.follow;
      if (r.said) {
        if (o.said === r.said || (o.top && (o.now === r.said || o.text.includes(r.said)))) return true;
        if (o.top && o.top[0] === 'v') { green.push(o); return true; }
        if (o.also.includes(r.said)) { under.push(o); return true; }           // (something before it in the record's order, the fire before a field beside it, opened first: what build 24 said is the Also chip's card)
        return false;
      }
      return !o.top || o.top[0] === 'v';
    };
    const kinds = [...new Set(a.out.map((o) => o.kind.split(' ')[0]))], bad = a.out.filter((o, i) => !answers(o, b.out[i]));
    const heard = (k) => a.out.filter((o) => o.kind.startsWith(k));
    check(`${vp}: ${a.out.length} taps (${kinds.map((k) => `${heard(k).length} ${k}`).join(', ')}) answer as build 24's do, a card opened for what build 24 chose or said${green.length ? ` (${green.length} on a village's green opened its card)` : ''}${under.length ? ` (${under.length} found it under Also)` : ''}`, a.out.length === b.out.length && !bad.length && !a.errors.length && !b.errors.length,
      bad.length ? bad.slice(0, 3).map((o) => { const r = b.out[a.out.indexOf(o)] || {}; return `${o.kind} at ${o.x},${o.y}: opened ${o.top} ("${o.now.slice(0, 40)}"), said "${o.said.slice(0, 40)}"; build 24 chose ${r.sel}, said "${(r.said || '').slice(0, 40)}"`; }).join('; ') : [
        `person: opened ${heard('person')[0]?.top || '-'}`, `grave: opened ${heard('grave')[0]?.top || '-'}`,
        `building: "${heard('building')[0]?.now.slice(0, 40) || '-'}…"`, `animal: "${heard('animal')[0]?.now.slice(0, 40) || '-'}…"`,
        `grid: ${new Set(heard('grid').map((o) => o.said.split(/[.,:]/)[0])).size} different lines`].join('; ') + (a.errors.length ? `; errors ${a.errors.join(' | ').slice(0, 200)}` : ''));
    const need = ['person', 'grave', 'building', 'animal'].filter((k) => !heard(k).some((o) => (k === 'person' ? o.sel > 0 : !!o.top)));
    check(`${vp}: a person, a grave, a building and an animal were each tapped and answered`, !need.length, need.length ? `missing: ${need.map((k) => `${k} (${heard(k).map((o) => `at ${o.x},${o.y} chose ${o.sel}, said "${o.said.slice(0, 50)}"`).join('; ') || 'none on screen'})`).join(', ')}` : 'all four');
  }
  console.log(`(taps in ${secs(t)} s)`);
}

// ---- stamps ---------------------------------------------------------------------------------------------------------
function graph(dir, page, b) {
  // every file saga.html asks for, and every relative import under it (static imports, import(), preloads), with its stamp
  const seen = new Map(), html = fs.readFileSync(path.join(dir, page), 'utf8'), preloads = [], missing = [];
  const visit = (from, spec) => {
    if (!/^\.{1,2}\//.test(spec)) return;
    const [file, query = ''] = spec.split('?'), abs = path.normalize(path.join(path.dirname(from), file)), rel = path.relative(dir, abs).split(path.sep).join('/');
    const list = seen.get(rel) || []; list.push(query); seen.set(rel, list);
    if (list.length === 1 && !fs.existsSync(abs)) missing.push(`${rel} (from ${path.relative(dir, from).split(path.sep).join('/')})`);      // (a stale path left by a move)
    if (list.length > 1 || !rel.endsWith('.js') || !fs.existsSync(abs)) return;
    const src = fs.readFileSync(abs, 'utf8');
    for (const m of src.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)'([^']+)'/g)) visit(abs, m[1]);
  };
  const at = path.join(dir, page);
  for (const m of html.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)="([^"]+)"[^>]*>/g)) { visit(at, m[1]); if (/rel="modulepreload"/.test(m[0])) preloads.push(m[1]); }
  for (const m of html.matchAll(/import\(\s*'([^']+)'\s*\)/g)) visit(at, m[1]);
  return { seen, preloads, missing, unstamped: [...seen].filter(([f, qs]) => /\.(js|css)$/.test(f) && !f.startsWith('vendor/') && qs.some((q) => q !== `b=${b}`)).map(([f, qs]) => `${f}?${qs.join('|')}`) };
}
function stamps() {
  const t = Date.now(), b = (fs.readFileSync(path.join(root, 'saga.html'), 'utf8').match(/demo\/saga\.js\?b=(\d+)/) || [])[1];
  const g = graph(root, 'saga.html', b);
  check(`every relative import under saga.html carries ?b=${b} (${g.seen.size} files, the preloads among them)`, b && !g.unstamped.length, g.unstamped.slice(0, 5).join(', ') || 'none without');
  check('every file saga.html loads or imports is there (no path left stale by a move)', !g.missing.length, g.missing.slice(0, 5).join(', ') || `${g.seen.size} files`);
  // a copy, stamped 99
  const copy = path.join(CACHE, 'r0-stamp'); if (fs.existsSync(copy)) fs.rmSync(copy, { recursive: true, force: true });
  fs.mkdirSync(CACHE, { recursive: true });
  fs.cpSync(root, copy, { recursive: true, filter: (f) => !/[\\/](\.git|node_modules|out)$/.test(f) && !/[\\/]test[\\/]page[\\/]out[\\/]/.test(f) });
  const files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : [path.join(d, e.name)]));
  const before = new Map(files(copy).filter((f) => /\.(js|html|css)$/.test(f)).map((f) => [f, fs.readFileSync(f, 'utf8')]));
  const said = execFileSync(process.execPath, [path.join(copy, 'tools/stamp.cjs'), '99'], { cwd: copy }).toString().trim();
  const g99 = graph(copy, 'saga.html', '99');
  check(`after node tools/stamp.cjs 99 every import under saga.html carries ?b=99 ("${said}")`, !g99.unstamped.length && g99.seen.size === g.seen.size, g99.unstamped.slice(0, 5).join(', ') || `${g99.seen.size} files`);
  // (saga.html's Content-Security-Policy allows its inline scripts by their hashes: the stamp makes them again, and they
  // must be the hashes of the scripts as they are, before and after)
  const cspOk = (dir, page = 'saga.html') => { const html = fs.readFileSync(path.join(dir, page), 'utf8'), meta = (html.match(/http-equiv="Content-Security-Policy" content="([^"]*)"/) || [])[1] || '';
    const want = [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${require('crypto').createHash('sha256').update(m[1], 'utf8').digest('base64')}'`);
    return want.length > 0 && want.every((h) => meta.includes(h)) && (meta.match(/'sha256-/g) || []).length === want.length; };
  check('saga.html\'s Content-Security-Policy allows exactly its inline scripts, by their hashes, before and after the stamp', cspOk(root) && cspOk(copy));
  const odd = [], unhash = (t) => t.replace(/'sha256-[A-Za-z0-9+/=]+'/g, "'sha256'");
  for (const [f, was] of before) { const now = fs.readFileSync(f, 'utf8'); if (now !== was && unhash(was.replace(/\?b=\d+/g, '?b=99').replace(/kit build \d+/g, 'kit build 99')) !== unhash(now)) odd.push(path.relative(copy, f)); }
  check('every other change the stamp makes is a stamp (the other pages differ only in their stamps)', !odd.length, odd.join(', ') || `${[...before].filter(([f, w]) => fs.readFileSync(f, 'utf8') !== w).length} files changed, by their stamps alone`);
  // the new page (valley.html, the redesign: its own shell over the same world): the same guards
  const gv = graph(root, 'valley.html', b), gv99 = graph(copy, 'valley.html', '99');
  check(`valley.html: every relative import carries ?b=${b}, every file is there, and after the stamp each carries ?b=99`, !gv.unstamped.length && !gv.missing.length && !gv99.unstamped.length && gv99.seen.size === gv.seen.size, [...gv.unstamped, ...gv.missing, ...gv99.unstamped].slice(0, 5).join(', ') || `${gv.seen.size} files`);
  check('valley.html\'s Content-Security-Policy allows exactly its inline scripts, by their hashes, before and after the stamp', cspOk(root, 'valley.html') && cspOk(copy, 'valley.html'));
  fs.rmSync(copy, { recursive: true, force: true });
  // preloads: each one a module the page imports (its URL exactly as imported), and every page module imported preloaded
  const imported = new Set([...g.seen].flatMap(([f, qs]) => qs.map((q) => `./${f}${q ? `?${q}` : ''}`))), mods = [...g.seen.keys()].filter((f) => f.startsWith('demo/saga/page/') || f === 'demo/saga.js');
  const stray = g.preloads.filter((p) => !imported.has(p)), missing = mods.filter((f) => !g.preloads.includes(`./${f}?b=${b}`));
  check(`each of the ${g.preloads.length} preloads is a module the page imports, as it imports it, and each page module is preloaded`, g.preloads.length && !stray.length && !missing.length, [stray.length ? `not imported: ${stray.join(', ')}` : '', missing.length ? `not preloaded: ${missing.join(', ')}` : ''].filter(Boolean).join('; ') || `${mods.length} page modules`);
  // demo/diagnose.js takes how long a slow connection can keep a page waiting for one file from the size of the largest
  // file a page waits for (its BIG): held to the files it lists as they are in the tree
  const dg = fs.readFileSync(path.join(root, 'demo/diagnose.js'), 'utf8'), big = +((dg.match(/var BIG = ([\d.e]+);/) || [])[1] || 0);
  const listed = (((dg.match(/var FILES = \[([^\]]*)\]/) || ['', ''])[1]).match(/'[^']+'/g) || []).map((f) => f.slice(1, -1));
  const largest = listed.reduce((m, f) => { const n = fs.existsSync(path.join(root, f)) ? fs.statSync(path.join(root, f)).size : 0; return n > m.n ? { n, f } : m; }, { n: 0, f: 'none' });
  check(`demo/diagnose.js takes the largest file a page waits for as ${big} bytes: no smaller than the largest it lists, no more than half as large again`, listed.length > 0 && big >= largest.n && big <= largest.n * 1.5, `${largest.f}, ${largest.n} bytes, the largest of the ${listed.length} it lists`);
  // the other pages, as build 24 has them but for their stamps: what differs from build 24 is the Saga's page and its
  // tests (acts, props, stages and panel moved from demo/saga/ into page/; hidden folders, such as the bench's
  // tools/.cache, are no one's), and the baselines' (F0: sim.hash in sim.js, stats.js, the bench and its fixtures) and
  // the README; and since build 27 the world (the fire's wood: work.js and sim.js; sick.js, for who is to bring water to
  // the sick, which the gathering's fire asks); and since build 28 the grass (src/grass.js: a gap under thick grass is
  // the grass's own shade, and createGround's soft; the Campfire, Emberwick and the workshop, which load it, are held to
  // build 26's pictures but for a few pixels by test/page/GR.cjs, and build 24's side of the pixels draws it too,
  // test/page/R0-grass.cjs); and since build 29 the stories (demo/saga/story.js, a reader of the record beside stats.js
  // that sim.js loads, and tools/story-digest.mjs, which prints a week of them); and since build 31 tools/lives-truth.mjs,
  // which prints what the raw record says of five people, three villages and a family for whoever checks their pages,
  // and the keeper (demo/saga/keep.js, which only the Saga's page loads: it keeps a copy of a valley before an update
  // first opens it, and goes back to one); and since build 33 the world again (wars: town.js keeps them, lore.js holds
  // blame until something new is seen, wild.js ends them at the morning round, work.js keeps watch and carries offers of
  // peace); and since build 34 courtship: town.js keeps it, sim.js has the fond talks and the walks out, work.js and
  // sick.js count a kindness, wild.js ends a faded one at the morning round, and shape.js lays out the one new field,
  // p.court; and since build 35 prev/, the Saga page of the build before, kept as it was served so that the failure box
  // can offer it; and since build 36 the worker that runs the world ahead, demo/saga/runahead.js, which only the Saga's
  // page makes; and since build 37 the teller, demo/saga/tell.js and demo/saga/tell/, which answers what the Saga's page
  // asks, in the page and in that worker; and with the shared valley, demo/saga/tally.js (the hour's tally that the page
  // and the server compare), privacy.html (its privacy note, which only the Saga's page links to), and server/ (the
  // shared valley's server, deployed to Cloudflare and never served from the site);
  // and since build 45 tools/crowd.mjs, what a villager costs at 15, 125 and a forced 400 people, and tools/catchup.cjs,
  // how long a return to the ten-year valley takes on a phone)
  const ours = (f) => f.startsWith('prev/') || f === 'saga.html' || f === 'src/grass.js' || f === 'demo/saga.js' || f === 'demo/saga.css' || f.startsWith('demo/saga/page/') || f === 'demo/saga/tell.js' || f.startsWith('demo/saga/tell/') || /^demo\/saga\/(acts|props|stages|panel)\.js$/.test(f) || f === 'demo/diagnose.js' || f.startsWith('test/') || f === 'demo/saga/tally.js' || f === 'privacy.html' || f === 'tools/stamp.cjs' || f.startsWith('server/')
    // (and the redesign's new page: valley.html, its code in demo/valley/, and its three fonts; and build 53's land in
    // pieces: world.js's rules from position alone and land.js, and the capacity probe; and build 54's bridges, build.js;
    // and build 55's real clock and the Turning, realclock.js, which the server, the new page and the tests share; and
    // build 57's roofs, roofs.js: thatch or shingles, chosen in a world of the second land; and build 59's web of
    // ties, ties.js, which the server and the new page both make their message with; and build 60's land past the rim, far.js;
    // and build 62's shrine, an altar stone on laid base stones with offerings on it, in place of a grey pillar with glowing
    // lines, which Emberwick's camp (demo/life.js) and the Saga's villages both stand: demo/life/props.js, where it is made;
    // and tools/valley-ahead.mjs, the shared valley's next world lived ahead and checked offline, never served;
    // and build 63's names, names.js: a village named for its ground, and each village's own way with names;
    // and build 64's standings, standing.js: a settlement's standing, its room and its lean, read only;
    // and build 65's first works, works.js: a granary, a smokehouse or a hay barn and fold, put at the fire and raised;
    // and build 65.1's settlements past the rim, rim.js: founded over the rim, and word of them coming back;
    // and build 67's growing land, grow.js: the land lived on grows to take in ground a party makes for;
    // and build 72's talk at the fire and ways out of a grudge, fireside.js, and its ruins, ruins.js)
    // (and what no page loads: the desktop wrapper, desktop/, and the list of served files with the tool that writes it)
    || f.startsWith('desktop/') || f === 'kit-files.json' || f === 'tools/kit-files.cjs'
    || f === 'demo/life/props.js' || f === 'valley.html' || f.startsWith('demo/valley/') || /^vendor\/fonts\/(dm-sans\.woff2|fraunces\.woff2|pixelify-sans\.woff2|VALLEY-FONTS-LICENSE)$/.test(f)
    || /^demo\/saga\/(sim|stats|work|sick|story|keep|town|lore|wild|shape|runahead|legends|world|land|build|realclock|roofs|ties|far|names|standing|works|rim|grow|moot|fireside|ruins)\.js$/.test(f) || /^tools\/(fixtures|saga-bench|story-digest|lives-truth|capacity|valley-ahead)\.mjs$/.test(f) || /^tools\/(crowd\.mjs|catchup\.cjs)$/.test(f) || f === 'README.md';
  const unstamp = (f) => { const d = fs.readFileSync(f); return /\.(js|mjs|cjs|html|css)$/.test(f) ? d.toString('utf8').replace(/\?b=\d+/g, '?b=N').replace(/kit build \d+/g, 'kit build N') : d; };
  const differ = [], list = (d) => files(d).map((f) => path.relative(d, f).split(path.sep).join('/')).filter((f) => !f.startsWith('test/page/out/') && !/(^|\/)\./.test(f));
  for (const f of new Set([...list(root), ...list(REF)])) {
    const a = path.join(root, f), r = path.join(REF, f);
    if (!fs.existsSync(a) || !fs.existsSync(r)) { differ.push(f); continue; }
    const x = unstamp(a), y = unstamp(r); if (typeof x === 'string' ? x !== y : !x.equals(y)) differ.push(f);
  }
  const outside = differ.filter((f) => !ours(f));
  check('the other pages and everything they load are as build 24 has them (but for their stamps)', !outside.length, outside.join(', ') || `${differ.length} files differ, all the Saga page's or its tests' (${differ.filter((f) => f.startsWith('demo/saga/page/')).length} in demo/saga/page/)`);
  console.log(`(stamps in ${secs(t)} s)`);
}

// ---- frame: what a frame costs --------------------------------------------------------------------------------------
// Two pages in one browser, taking turns one frame at a time (so neither draws while the other is timed, and whatever
// else the machine is doing falls on both alike): each frame timed to the end of its drawing (a pixel read back, which
// waits for the graphics), and the script alone. On a shared machine a frame of one still picture takes anything from
// 285 to 560 ms, the slow ones in runs of seconds, so neither a mean nor frames timed thirty in a row is steady (R0's
// rounds before build 30 gave 1.09 to 1.45 for one pair). The quickest tenth of each side's frames is: one build opened
// three times came out 0.98 to 1.02 against itself over 40 frames a side.
const tick = (s) => s.page.evaluate(() => {
  const sg = window.saga, gl = sg.stage.renderer.getContext(), px = new Uint8Array(4), T = (window.__r0T += 100), a = performance.now();
  sg.frame(T); const b = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return [performance.now() - a, b - a];
});
async function turns(x, y, n) {
  const fx = [], fy = [];
  for (const s of [x, y]) for (let i = 0; i < 3; i++) await tick(s);            // (not counted: the graphics finish what was asked before)
  for (let i = 0; i < n; i++) { if (i % 2) { fy.push(await tick(y)); fx.push(await tick(x)); } else { fx.push(await tick(x)); fy.push(await tick(y)); } }
  const sorted = (v, k) => v.map((f) => f[k]).sort((p, q) => p - q), low = (v, k) => sorted(v, k)[Math.floor(v.length / 10)], mid = (v, k) => sorted(v, k)[v.length >> 1];
  // (the script alone takes 6 to 12 ms and the page's clock ticks in tenths of a millisecond: the mean of the quicker
  // half of its times is steadier than any one of them)
  const half = (v, k) => { const h = sorted(v, k).slice(0, Math.ceil(v.length / 2)); return h.reduce((n, t) => n + t, 0) / h.length; };
  return { all: low(fx, 0) / low(fy, 0), js: half(fx, 1) / half(fy, 1), a: low(fx, 0), b: low(fy, 0), ja: half(fx, 1), jb: half(fy, 1), mid: mid(fx, 0) / mid(fy, 0) };
}
const texels = (s) => s.page.evaluate(() => { const gl = window.saga.stage.renderer.getContext(); return `${gl.drawingBufferWidth}x${gl.drawingBufferHeight}`; });
const FRAME_FIX = path.join(__dirname, '../fixtures/frame-cost.json');   // (this test's own record, whichever tree ROOT names)
async function frameCost(A, B0, look) {
  const t = Date.now(), q = 'seed=7&manual=1&rate=0&look=0', N = +opt('frames', 40), write = args.includes('--write');
  const rec = fs.existsSync(FRAME_FIX) ? JSON.parse(fs.readFileSync(FRAME_FIX, 'utf8')) : null;
  if (!rec && !write) { check('what a frame costs is on record', false, 'no test/fixtures/frame-cost.json: node test/page/R0.cjs frame --write'); return; }
  const x = await open(A, 'phone', q, { freeze: false, bare: true }), y = await open(B0, 'phone', q, { freeze: false, bare: true }), now = {};
  for (const s of [x, y]) await show(s.page, { name: 'work', focus: look.work.focus, rate: 1 });
  const size = [await texels(x), await texels(y)];
  for (const [key, name, lk] of [['full', 'Full', 0], ['short', 'Short grass', 3]]) {
    if (lk) for (const s of [x, y]) { await s.page.evaluate((lk) => window.saga.look.set(lk, performance.now()), lk); for (let i = 0; i < 4; i++) await tick(s); }
    if (write) {                                                                 // (the middle of three timings goes on record)
      const three = []; for (let i = 0; i < 3; i++) three.push((await turns(x, y, N)).all);
      now[key] = +three.slice().sort((p, q) => p - q)[1].toFixed(3); console.log(`(${name}: ${three.map((v) => v.toFixed(3)).join(', ')}; ${now[key]} to be recorded)`); continue;
    }
    // Over the limit, it is timed again, twice at most: the machine is shared, and one timing in eleven here came out
    // 0.05 above the rest. A frame that HAS become dearer is over every time.
    const lim = rec[key] + rec.margin, seen = []; let r;
    for (let i = 0; i < 3; i++) { const v = await turns(x, y, N); seen.push(v.all); if (!r || v.all < r.all) r = v; if (v.all <= lim) break; }
    check(`a frame at ${name}, a phone's size (${size[0]} texels, build 24's ${size[1]}): ${r.a.toFixed(0)} ms against build 24's ${r.b.toFixed(0)}, ${r.all.toFixed(3)} of it (the quickest tenth of ${N} frames a side, taking turns${seen.length > 1 ? `; timed ${seen.length} times: ${seen.map((v) => v.toFixed(3)).join(', ')}` : ''}); on record ${rec[key]}, and no more than ${lim.toFixed(3)}`,
      r.all <= lim && size[0] === size[1], `${r.all > lim ? `a frame has become dearer by ${((r.all / rec[key] - 1) * 100).toFixed(0)}%: fix it, or explain it in the README and record it (node test/page/R0.cjs frame --write); ` : ''}by the middle frame ${r.mid.toFixed(3)}; the script alone ${r.ja.toFixed(2)} ms against ${r.jb.toFixed(2)} (${r.js.toFixed(2)})${r.all < rec[key] - rec.margin ? '; cheaper than on record: node test/page/R0.cjs frame --write records the fall' : ''}`);
  }
  if (write) { fs.writeFileSync(FRAME_FIX, JSON.stringify({ note: "What a frame of the Saga costs against build 24's as shipped, at a phone's size with the furniture out, the quickest tenth of the frames (test/page/R0.cjs, 'frame'). A run fails above the ratio here plus the margin.", ...now, margin: rec ? rec.margin : 0.05 }, null, 2) + '\n'); console.log(`wrote test/fixtures/frame-cost.json: ${JSON.stringify(now)}`); }
  const errors = [...x.errors, ...y.errors]; if (errors.length) check('no page errors (frame)', false, errors.join(' | ').slice(0, 300));
  await Promise.all([x.ctx.close(), y.ctx.close()]);
  console.log(`(frame in ${secs(t)} s)`);
}

// ---- speed ----------------------------------------------------------------------------------------------------------
async function speed(A, B, look, B0) {
  const t = Date.now(), q = 'seed=7&manual=1&rate=0&look=0';
  // what a load asks for
  const load = async (b) => { b.tally.n = b.tally.bytes = b.tally.js = b.tally.jsBytes = 0; const s = await open(b, 'desktop', q, { freeze: false }); const r = { ...b.tally }; await s.ctx.close(); return r; };
  const la = await load(A), lb = await load(B);
  // (what F0 and HL add on purpose, counted apart: the sim's digest and sim.hash, and props.js's roofs and windows)
  const size = (d, f) => (fs.existsSync(path.join(d, f)) ? fs.statSync(path.join(d, f)).size : 0), propsJs = fs.readFileSync(path.join(A.dir, 'demo/saga/page/props.js'), 'utf8');
  // (and since build 29 the stories: story.js, which sim.js loads beside stats.js, is counted with the baselines' bytes)
  // (and since build 59 ties.js, whose words for a friendship story.js reads: counted with it)
  const f0 = size(A.dir, 'demo/saga/stats.js') + size(A.dir, 'demo/saga/story.js') + size(A.dir, 'demo/saga/ties.js') + size(A.dir, 'demo/saga/sim.js') - size(B.dir, 'demo/saga/sim.js'), hl = (propsJs.match(/\/\/ --- roofs and windows \(build 25\)[\s\S]*?(?=\/\/ --- homes and workshops)/) || [''])[0].length;
  // (and since build 26 the shell, UI-0 and UI-1, new files the page loads on purpose: its core, the cards and the furniture)
  // (UI-1's second half retired panel.js into the books, the clock pane and the map: its bytes leave the split's own)
  // (and since build 31 lives.js, the cards of a life, a family, a family's name and a grave: a new file, counted with the shell's)
  // (and since build 33 the wars: town.js's war section and lore.js's blame held, the world's own new code, counted apart)
  const warSec = (f, from, to) => { const t = fs.readFileSync(path.join(A.dir, f), 'utf8'), i = t.indexOf(from), j = t.indexOf(to, i); return i < 0 || j < 0 ? 0 : Buffer.byteLength(t.slice(i, j)); };
  const war = warSec('demo/saga/town.js', '  // --- war (build 33)', '  C.betroth') + warSec('demo/saga/lore.js', '  // Who a village holds to blame', '  function rumour(');
  // (and since build 34 courtship: town.js's courtship section and sim.js's walking out together, counted apart as the wars are)
  const court = warSec('demo/saga/town.js', '  // --- courtship (build 34)', '  C.breakdown') + warSec('demo/saga/sim.js', '  // --- walking out together (build 34)', '  // there: a word with them');
  // (and since build 35 the first messages and the powers you can see: news.js, the page's copy of the people and animals,
  // a new file; fx.js's strokes from the sky and weatherview.js's bolt, the drawing's own new code, counted apart likewise)
  const b35 = size(A.dir, 'demo/saga/page/news.js') + warSec('demo/saga/page/fx.js', '// --- strokes from the sky (build 35)', 'export function installPage')
    + warSec('demo/saga/page/weatherview.js', '// --- lightning (build 35)', 'function lightning()') + warSec('demo/saga/page/weatherview.js', '// its light: blue-white', 'function rain()');
  // (and since build 36 the world run ahead in a worker: ahead.js, the page's side of it, a new file, and what build 36
  // added to the files a load already asked for (demo/saga.js's part that shows what it hands back and its calls to it,
  // groundview.js's soft repaint, weatherview.js's setSnow, the clock's strip, the manifest, the keeper's commit at once,
  // the diagnostics' list), each file's bytes over build 35's (9e325d4), counted apart likewise; the worker's own file,
  // runahead.js, is not asked for by a load: only once time is let pass or caught up)
  const gtop = execSync('git rev-parse --show-toplevel', { cwd: root }).toString().trim(), gsub = path.relative(gtop, root).split(path.sep).join('/');
  const was35 = (f) => { try { return execSync(`git show 9e325d4:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return size(A.dir, f); } };
  // (as build 36 left them, 5781845: what build 37 then changed in the same files is counted with build 37's, below)
  const at36 = (f) => { try { return execSync(`git show 5781845:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return size(A.dir, f); } };
  const b36 = at36('demo/saga/page/ahead.js') + ['demo/saga.js', 'demo/saga/page/groundview.js', 'demo/saga/page/weatherview.js', 'demo/saga/page/clockpane.js', 'demo/saga/page/manifest.js', 'demo/saga/keep.js', 'demo/diagnose.js']
    .reduce((n, f) => n + Math.max(0, at36(f) - was35(f)), 0);
  // (and since build 37 the cards, the books and the pages of a life are the teller's, beside the simulation, and asked
  // for through one route: the shell's files are counted where they now live (tell/cards.js, tell/book_*.js and
  // tell/lives.js, moved from the page, with the page's card renderer), and build 37's own apart: its new files (the
  // route, the page's books, the teller and its base, refs, lines and map) and what it changed in the other files a load
  // asks for, each file's bytes against build 36's (5781845), a file that gave its lines to the teller counted less)
  const was36 = (f) => { try { return execSync(`git show 5781845:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return 0; } };
  const uiFiles = [...['shell', 'refs', 'links', 'stack', 'settings', 'cards', 'furniture', 'clockpane', 'map', 'coach', 'inview'].map((f) => `demo/saga/page/${f}.js`), ...['cards', 'book_village', 'book_people', 'book_chronicle', 'book_lore', 'lives'].map((f) => `demo/saga/tell/${f}.js`)];
  const ui = uiFiles.reduce((n, f) => n + size(A.dir, f), 0);
  const ui36 = ['shell', 'refs', 'links', 'stack', 'settings', 'cards', 'furniture', 'book_village', 'book_people', 'book_chronicle', 'book_lore', 'lives', 'clockpane', 'map', 'coach', 'inview'].reduce((n, f) => n + was36(`demo/saga/page/${f}.js`), 0);
  // (as build 37 left them, 54db9fb: what build 39 then changed in the same files is counted with build 39's, below)
  const at37 = (f) => { try { return execSync(`git show 54db9fb:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return size(A.dir, f); } };
  const b37new = ['demo/saga/page/route.js', 'demo/saga/page/books.js', 'demo/saga/tell.js', 'demo/saga/tell/base.js', 'demo/saga/tell/refs.js', 'demo/saga/tell/lines.js', 'demo/saga/tell/map.js'].reduce((n, f) => n + at37(f), 0);
  const b37 = b37new + ['demo/saga.js', 'demo/saga/page/hub.js', 'demo/saga/page/ahead.js', 'demo/saga/page/manifest.js', 'demo/saga/page/beasts.js', 'demo/saga/page/statics.js', 'demo/saga/page/houseview.js', 'demo/saga/page/groundview.js', 'demo/saga/page/folk.js', 'demo/diagnose.js']
    .reduce((n, f) => n + at37(f) - was36(f), 0);
  console.log(`     (build 37 apart: new files ${b37new} bytes, net ${b37} bytes; the shell's files ${ui} bytes, build 36's ${ui36})`);
  // (and since build 39 the hand: the belt, a new file (page/belt.js), and what build 39 changed in the other files a
  // load asks for (the world's allowance, wait, pooled measure and tallest strike in wild.js and sim.js's hand event; the
  // argued line told for its hour, lore.js; the teller's belt; fx.js's sign at the press; the page's press; the manifest
  // and the diagnostics' list), each file's bytes against build 37's (54db9fb), counted apart likewise. sim.js's,
  // stats.js's and story.js's are already F0's, and the shell's files (furniture.js, clockpane.js, tell/cards.js) are
  // counted where they live, with the shell's)
  // (as build 39 left them, cc72bc6: what build 40 then changed in the same files is counted with build 40's, below)
  const at39 = (f) => { try { return execSync(`git show cc72bc6:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return size(A.dir, f); } };
  const b39new = at39('demo/saga/page/belt.js');
  const b39 = b39new + ['demo/saga/wild.js', 'demo/saga/lore.js', 'demo/saga/tell.js', 'demo/saga/page/fx.js', 'demo/saga.js', 'demo/saga/page/manifest.js', 'demo/diagnose.js']
    .reduce((n, f) => n + at39(f) - at37(f), 0);
  console.log(`     (build 39 apart: new file ${b39new} bytes, net ${b39} bytes)`);
  // (and since build 40 the gifts that do not kill: no new file; what build 40 changed in the files a load asks for (wild.js's
  // households, the good year's food, the called packs' hunting and leaving; town.js's and work.js's sky-iron carried and
  // worked, and tools that keep their edge; legends.js's star blade; the teller's belt and the wolves' cards; fx.js's
  // sparks and the signs of the world's answers; folk.js's sky-iron carried), each file's bytes against build 39's
  // (cc72bc6), counted apart likewise. sim.js's and story.js's are F0's, as before)
  // (as build 40 left them, 82b3d62: what build 41 then changed in the same files is counted with build 41's, below)
  const at40 = (f) => { try { return execSync(`git show 82b3d62:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return size(A.dir, f); } };
  const b40 = ['demo/saga/wild.js', 'demo/saga/town.js', 'demo/saga/work.js', 'demo/saga/legends.js', 'demo/saga/tell.js', 'demo/saga/tell/lines.js', 'demo/saga/page/fx.js', 'demo/saga/page/folk.js', 'demo/saga.js', 'demo/saga/page/manifest.js', 'demo/diagnose.js']
    .reduce((n, f) => n + Math.max(0, at40(f) - at39(f)), 0);
  console.log(`     (build 40 apart: no new file, net ${b40} bytes)`);
  // (and since build 41 the sky answered: no new file; what build 41 changed in the files a load asks for (wild.js's bolt
  // that spares those under a roof and sends them in; lore.js's sayings left out of the telling; acts.js's look up at the
  // sky; fx.js's sign of a household leaving), each file's bytes against build 40's (82b3d62), counted apart likewise.
  // sim.js's, stats.js's and story.js's are F0's, and tell/cards.js the shell's, as before)
  // (as build 41 left them, b785f79: what build 42 then changed in the same files is counted with build 42's, below)
  const at41 = (f) => { try { return execSync(`git show b785f79:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return size(A.dir, f); } };
  const b41 = ['demo/saga/wild.js', 'demo/saga/lore.js', 'demo/saga/page/acts.js', 'demo/saga/page/fx.js', 'demo/saga.js', 'demo/saga/page/manifest.js', 'demo/diagnose.js']
    .reduce((n, f) => n + Math.max(0, at41(f) - at40(f)), 0);
  console.log(`     (build 41 apart: no new file, net ${b41} bytes)`);
  // (and since build 42 the blessings: no new file; what build 42 changed in the files a load asks for (wild.js's three
  // blessings on the hand and the calm that holds the sky; sick.js's case eased and kept; the teller's belt with them and
  // its reason when a blessing finds nothing; fx.js's cloud breaking up, the heron and the glow; the page's press), each
  // file's bytes against build 41's (b785f79), counted apart likewise. sim.js's (the blessings themselves, beside the
  // shelter) is F0's, as sim.js's growth has been since build 29; furniture.js and tell/cards.js the shell's, as before)
  // (as build 42 left them, 5f0f34f: what build 43 then changed in the same files is counted with build 43's, below)
  const at42 = (f) => { try { return execSync(`git show 5f0f34f:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return size(A.dir, f); } };
  const b42 = ['demo/saga/wild.js', 'demo/saga/sick.js', 'demo/saga/tell.js', 'demo/saga/page/fx.js', 'demo/saga.js', 'demo/saga/page/manifest.js', 'demo/diagnose.js']
    .reduce((n, f) => n + Math.max(0, at42(f) - at41(f)), 0);
  console.log(`     (build 42 apart: no new file, net ${b42} bytes)`);
  // (and since build 43 leaving has a reason: no new file; what build 43 changed in the files a load asks for (town.js's
  // trip to new ground, its telling at the fire, the party each with reasons of their own and those who stay, and one who
  // leaves alone with theirs; wild.js's hour that walks the trip; acts.js's look over the ground; shape.js's trip kept with
  // the village; the page's stamp), each file's bytes against build 42's (5f0f34f), counted apart likewise. sim.js's,
  // stats.js's and story.js's are F0's, and tell/cards.js the shell's, as before)
  // (as build 43 left them, c748ea8: what build 45 then changed in the same files is counted with build 45's, below)
  const at43 = (f) => { try { return execSync(`git show c748ea8:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return size(A.dir, f); } };
  const b43 = ['demo/saga/town.js', 'demo/saga/wild.js', 'demo/saga/page/acts.js', 'demo/saga/shape.js', 'demo/saga.js', 'demo/saga/page/manifest.js', 'demo/diagnose.js']
    .reduce((n, f) => n + Math.max(0, at43(f) - at42(f)), 0);
  console.log(`     (build 43 apart: no new file, net ${b43} bytes)`);
  // (and since build 45 keeping apart from the sick, and room for more people: no new file; what build 45 changed in the
  // files a load asks for (sick.js's who knows of a case and how; work.js's one who sees to the sick all the same; shape.js's
  // the task's `apart` kept; legends.js's and world.js's speed; town.js's test-only cap on villages; the page's stamp), each
  // file's bytes against build 44's (77c7fa9), counted apart likewise. sim.js's is F0's, as before)
  // (as build 44, the shared valley, left them, 77c7fa9: its own growth stays with this split's own, as it counted it)
  const at44 = (f) => { try { return execSync(`git show 77c7fa9:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return size(A.dir, f); } };
  // (and since build 44 the shared valley: its new files (page/shared.js, page/account.js, tally.js) are asked for only
  // when the shared valley is opened, not by a load of My valley; what it changed in the files a load asks for (demo/saga.js's
  // two valleys, the shared one followed and its moment kept; belt.js's powers held back there), each file's bytes against
  // build 43's (c748ea8), counted apart as every build's own has been since build 35. clockpane.js and the books are the
  // shell's, and sim.js's and story.js's F0's, as before)
  const b44 = ['demo/saga.js', 'demo/saga/page/belt.js', 'demo/saga/page/manifest.js', 'demo/diagnose.js']
    .reduce((n, f) => n + Math.max(0, at44(f) - at43(f)), 0);
  console.log(`     (build 44 apart: no new file a load asks for, net ${b44} bytes)`);
  // (as build 46 left them, 4746757: what build 48 then changed in the same files is counted with build 48's, below)
  const at46 = (f) => { try { return execSync(`git show 4746757:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return size(A.dir, f); } };
  const b45 = ['demo/saga/sick.js', 'demo/saga/work.js', 'demo/saga/shape.js', 'demo/saga/legends.js', 'demo/saga/world.js', 'demo/saga/town.js', 'demo/saga.js', 'demo/saga/page/manifest.js', 'demo/diagnose.js']
    .reduce((n, f) => n + Math.max(0, at46(f) - at44(f)), 0);
  console.log(`     (build 45 apart: no new file, net ${b45} bytes)`);
  // (as build 48 left them, 47d9d7e: what build 49 then changed in the same files is counted with build 49's, below)
  const at48 = (f) => { try { return execSync(`git show 47d9d7e:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return size(A.dir, f); } };
  // (as build 50 left them, 0f7b54a: what build 51 then changed in the same files is counted with build 51's, below;
  // build 50 itself, a fix to the valley page, changed these files only by its stamp and lore.js's taboo line, counted
  // with build 49's)
  const at50 = (f) => { try { return execSync(`git show 0f7b54a:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return size(A.dir, f); } };
  // (as build 52 left them, 62816fd: what build 53 then changed in the same files is counted with build 53's, below)
  const at53 = (f) => { try { return execSync(`git show 09148d2:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return size(A.dir, f); } };
  const at52 = (f) => { try { return execSync(`git show 62816fd:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return size(A.dir, f); } };
  // (and since build 48 the record that lasts: no new file; what build 48 changed in the files a load asks for (lore.js's
  // seal, a year two years gone kept in S.annals and its lines let go, and blame held from a sealed year; tell.js's founding
  // from Year 1's record; town.js's look back of a year and thin harvests kept; legends.js's taboo from a sealed year; the
  // page's stamp), each file's bytes against build 46's (4746757), counted apart likewise. sim.js's and story.js's (the
  // Annals) are F0's, and the books the shell's, as before)
  const b48 = ['demo/saga/lore.js', 'demo/saga/tell.js', 'demo/saga/town.js', 'demo/saga/legends.js', 'demo/saga.js', 'demo/saga/page/manifest.js', 'demo/diagnose.js']
    .reduce((n, f) => n + Math.max(0, at48(f) - at46(f)), 0);
  console.log(`     (build 48 apart: no new file, net ${b48} bytes)`);
  // (and since build 49 causes that tell a story: no new file; what it changed in the files a load asks for (sick.js's why
  // the water was foul, town.js's what set a fight off, legends.js's, lore.js's and work.js's reasons a regard went bad;
  // the page's stamp), each file's bytes against build 48's (47d9d7e), counted apart likewise. sim.js's and story.js's are
  // F0's, and the books' and cards' the shell's, as before)
  const b49 = ['demo/saga/sick.js', 'demo/saga/work.js', 'demo/saga/shape.js', 'demo/saga/legends.js', 'demo/saga/world.js', 'demo/saga/town.js', 'demo/saga/lore.js', 'demo/saga/tell.js', 'demo/saga.js', 'demo/saga/page/manifest.js', 'demo/diagnose.js']
    .reduce((n, f) => n + Math.max(0, at50(f) - at48(f)), 0);
  console.log(`     (builds 49 and 50 apart: no new file, net ${b49} bytes)`);
  // (and since build 51, grudges: no new file; what it changed in the files a load asks for (town.js's sides taken, a sorry
  // owed and ill spoken at the fire, and a fight's grudge kept; work.js's tending and wild.js's wolves that ease a grudge;
  // legends.js's slights that cut deeper; the page's stamp), each file's bytes against build 50's (0f7b54a), counted apart
  // likewise. sim.js's (grudges souring talk, the chance of blows, time cooling them, peace made at the fire, a sorry said)
  // and story.js's (Bad blood, a grudge in a fight's "Why?") are F0's, and the cards' the shell's, as before)
  const b51 = ['demo/saga/sick.js', 'demo/saga/work.js', 'demo/saga/shape.js', 'demo/saga/legends.js', 'demo/saga/world.js', 'demo/saga/town.js', 'demo/saga/wild.js', 'demo/saga/lore.js', 'demo/saga/tell.js', 'demo/saga.js', 'demo/saga/page/manifest.js', 'demo/diagnose.js']
    .reduce((n, f) => n + Math.max(0, at52(f) - at50(f)), 0);
  console.log(`     (build 51 apart: no new file, net ${b51} bytes)`);
  // (and since build 53, a world with no edge: two new files a load asks for, land.js (the land worked out from where it
  // lies, in pieces, and the land that sleeps) and the page's beyond.js (the ground past the valley's rim); and what it
  // changed in the files a load asked for already (statics.js's trees and stones found by piece, and those of the land
  // beyond; camera.js's wider bounds; world.js's land rules; wild.js's and town.js's waking of the land; the page's
  // stamp), each file's bytes against build 52's (62816fd), counted apart likewise. sim.js's is F0's, as before)
  const b53new = size(A.dir, 'demo/saga/land.js') + size(A.dir, 'demo/saga/page/beyond.js');
  const b53 = b53new + ['demo/saga/page/statics.js', 'demo/saga/page/camera.js', 'demo/saga/sick.js', 'demo/saga/work.js', 'demo/saga/shape.js', 'demo/saga/legends.js', 'demo/saga/world.js', 'demo/saga/town.js', 'demo/saga/wild.js', 'demo/saga/lore.js', 'demo/saga/tell.js', 'demo/saga.js', 'demo/saga/page/manifest.js', 'demo/diagnose.js']
    .reduce((n, f) => n + Math.max(0, size(A.dir, f) - at52(f)), 0);
  console.log(`     (build 53 apart: ${b53new} bytes of new files, net ${b53} bytes)`);
  // (and since build 54, the second land: one new file a load asks for, the page's clouds.js (clouds over the land nobody
  // living knows); and what it changed in the files a load asked for already (world.js's second land rules, land.js's
  // known land, town.js's, work.js's and build.js's bridges, shape.js's fields, stages.js's and statics.js's bridge
  // picture, weatherview.js's wind for the clouds): those build 53's count already takes at their size now, against
  // build 52's, and the rest (build.js, stages.js, weatherview.js) each against build 53's (09148d2), counted apart
  // likewise. sim.js's is F0's, as before)
  const b54new = size(A.dir, 'demo/saga/page/clouds.js');
  const b54 = b54new + ['demo/saga/build.js', 'demo/saga/page/stages.js', 'demo/saga/page/weatherview.js']
    .reduce((n, f) => n + Math.max(0, size(A.dir, f) - at53(f)), 0);
  console.log(`     (build 54 apart: ${b54new} bytes of new files, net ${b54} bytes)`);
  // (and since build 57, thatch or shingles: one new file a load asks for, roofs.js (the roof a household chooses, and
  // why, and its wear); and what it changed in the files a load asked for already that no count above takes at its size
  // now (props.js's and stages.js's thatch and shingles and the dark buildings, acts.js, build.js's shingled steps), each
  // against build 55's (b762ae3), counted apart likewise. Build 58 (a hand to the work, sites given up) adds to files
  // counted at their size already (work.js, wild.js and town.js with build 53's, sim.js and story.js with F0's, fx.js's
  // strokes from the sky with build 35's, lines.js with the shell's), so it has no count of its own)
  const at55 = (f) => { try { return execSync(`git show b762ae3:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return size(A.dir, f); } };
  const at57 = (f) => { try { return execSync(`git show 40bf1fa:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return size(A.dir, f); } };
  const b57new = size(A.dir, 'demo/saga/roofs.js');
  // (props.js but for its roofs and windows, which HL's count takes at their size now)
  const gitText = (c, f) => { try { return execSync(`git show ${c}:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8'); } catch { return ''; } };
  const noHL = (t) => Buffer.byteLength(t) - Buffer.byteLength((t.match(/\/\/ --- roofs and windows \(build 25\)[\s\S]*?(?=\/\/ --- homes and workshops)/) || [''])[0]);
  const b57 = b57new + Math.max(0, noHL(gitText('40bf1fa', 'demo/saga/page/props.js')) - noHL(gitText('b762ae3', 'demo/saga/page/props.js')))
    + ['demo/saga/page/stages.js', 'demo/saga/page/acts.js', 'demo/saga/build.js'].reduce((n, f) => n + Math.max(0, at57(f) - at55(f)), 0);
  console.log(`     (build 57 apart: ${b57new} bytes of new files, net ${b57} bytes)`);
  // (and since build 60, the land past the rim: one new file a load asks for, far.js (the scouts, the carts and the logging
  // camps), and what it added to the page files a load asked for already (the camps and carts drawn, the clouds parting
  // over land a scout has walked, the carts pulled), each against build 57's (40bf1fa), counted apart likewise)
  const b60new = size(A.dir, 'demo/saga/far.js');
  const b60 = b60new + ['demo/saga/page/beyond.js', 'demo/saga/page/clouds.js', 'demo/saga/page/props.js', 'demo/saga/page/statics.js', 'demo/saga/page/acts.js', 'demo/saga/page/folk.js'].reduce((n, f) => n + Math.max(0, size(A.dir, f) - at57(f)), 0);
  console.log(`     (build 60 apart: ${b60new} bytes of new files, net ${b60} bytes)`);
  // (and since build 63, names: one new file a load asks for, names.js, counted apart likewise)
  const b63 = fs.existsSync(path.join(A.dir, 'demo/saga/names.js')) ? size(A.dir, 'demo/saga/names.js') : 0;
  console.log(`     (build 63 apart: ${b63} bytes of new files)`);
  // (and since build 64, standings: one new file a load asks for, standing.js (a settlement's standing, room and lean,
  // read only), and what the word settlement and the standing added to the Saga's teller and books, each against build
  // 63's (ad2b093), counted apart likewise)
  const at63 = (f) => { try { return execSync(`git show ad2b093:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return size(A.dir, f); } };
  const b64new = fs.existsSync(path.join(A.dir, 'demo/saga/standing.js')) ? size(A.dir, 'demo/saga/standing.js') : 0;
  const b64 = b64new + ['demo/saga.js', 'demo/saga/tell/book_chronicle.js', 'demo/saga/tell/book_lore.js', 'demo/saga/tell/book_village.js', 'demo/saga/tell/cards.js', 'demo/saga/tell/lives.js', 'demo/saga/tell/map.js', 'demo/saga/tell/lines.js', 'demo/saga/page/inview.js', 'demo/saga/page/coach.js', 'demo/saga/page/cards.js']
    .reduce((n, f) => n + Math.max(0, size(A.dir, f) - at63(f)), 0);
  console.log(`     (build 64 apart: ${b64new} bytes of new files, net ${b64} bytes)`);
  // (and since build 65, the first works: one new file a load asks for, works.js (the debate at the fire, the raising, the
  // shares and gifts, the dedication and the Steward), and what the works' pictures and acts added to the page files a
  // load asked for already, each against build 64's (fd857eb), counted apart likewise)
  const at64 = (f) => { try { return execSync(`git show fd857eb:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return size(A.dir, f); } };
  const b65new = fs.existsSync(path.join(A.dir, 'demo/saga/works.js')) ? size(A.dir, 'demo/saga/works.js') : 0;
  const b65 = b65new + ['demo/saga/page/acts.js', 'demo/saga/page/stages.js', 'demo/saga/page/folk.js'].reduce((n, f) => n + Math.max(0, size(A.dir, f) - at64(f)), 0);
  console.log(`     (build 65 apart: ${b65new} bytes of new files, net ${b65} bytes)`);
  // (and since build 65.1, settlements past the rim: one new file a load asks for, rim.js (the founding over the rim, the
  // way of life as a reason, the visits home), and what it added to the Saga's cards, each against build 65's (f94667a),
  // counted apart likewise)
  const at65 = (f) => { try { return execSync(`git show f94667a:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return size(A.dir, f); } };
  const b651new = fs.existsSync(path.join(A.dir, 'demo/saga/rim.js')) ? size(A.dir, 'demo/saga/rim.js') : 0;
  const b651 = b651new + ['demo/saga/tell/cards.js', 'demo/saga/town.js'].reduce((n, f) => n + Math.max(0, size(A.dir, f) - at65(f)), 0);
  console.log(`     (build 65.1 apart: ${b651new} bytes of new files, net ${b651} bytes)`);
  // (and since build 69, the second works: no new file (works.js, stages.js, acts.js and folk.js are counted whole or
  // against build 64's in build 65's count above), and what the hall, the net loft and the shearing barn, the teams on
  // the ropes and the roof in bad weather added to the other files a load asked for already, each against build 67.1's
  // (10902e0), counted apart likewise)
  const at671 = (f) => { try { return execSync(`git show 10902e0:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return size(A.dir, f); } };
  const b69 = ['demo/saga/sim.js', 'demo/saga/work.js', 'demo/saga/legends.js', 'demo/saga/story.js', 'demo/saga/build.js', 'demo/saga/town.js', 'demo/saga/shape.js', 'demo/saga/standing.js', 'demo/saga/page/statics.js']
    .reduce((n, f) => n + Math.max(0, size(A.dir, f) - at671(f)), 0);
  console.log(`     (build 69 apart: net ${b69} bytes)`);
  // (and since build 71, what a settlement does with its standing: moot.js (the moot, the crafts, keeping a standing, the
  // ring and its gate, market day), new, and what it added to the other files a load asked for already, each against
  // build 69.1's (d2f7a09), counted apart likewise)
  const at691 = (f) => { try { return execSync(`git show d2f7a09:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return size(A.dir, f); } };
  const b71new = fs.existsSync(path.join(A.dir, 'demo/saga/moot.js')) ? size(A.dir, 'demo/saga/moot.js') : 0;
  const b71 = b71new + ['demo/saga/sim.js', 'demo/saga/work.js', 'demo/saga/works.js', 'demo/saga/wild.js', 'demo/saga/story.js', 'demo/saga/build.js', 'demo/saga/town.js', 'demo/saga/shape.js', 'demo/saga/standing.js', 'demo/saga/ties.js', 'demo/saga/page/stages.js']
    .reduce((n, f) => n + Math.max(0, size(A.dir, f) - at691(f)), 0);
  console.log(`     (build 71 apart: ${b71new} bytes of new files, net ${b71} bytes)`);
  // (and since build 72, talk at the fire and ways out of a grudge (fireside.js) and ruins (ruins.js), new, and what the
  // build added to the other files a load asked for already (a spring founding window, the wolves' way to a ring, the
  // seasons in the trees), each against build 71's (76981c3), counted apart likewise)
  const at71 = (f) => { try { return execSync(`git show 76981c3:${gsub}/${f}`, { cwd: gtop, stdio: ['ignore', 'pipe', 'ignore'] }).length; } catch { return size(A.dir, f); } };
  const b72new = ['demo/saga/fireside.js', 'demo/saga/ruins.js'].reduce((n, f) => n + (fs.existsSync(path.join(A.dir, f)) ? size(A.dir, f) : 0), 0);
  const b72 = b72new + ['demo/saga/sim.js', 'demo/saga/works.js', 'demo/saga/moot.js', 'demo/saga/wild.js', 'demo/saga/story.js', 'demo/saga/build.js', 'demo/saga/town.js', 'demo/saga/shape.js', 'demo/saga/ties.js', 'demo/saga/legends.js', 'demo/saga/tell/lines.js', 'demo/saga/page/statics.js', 'demo/saga/page/acts.js', 'demo/saga/page/folk.js', 'demo/saga/page/props.js', 'demo/saga/page/weatherview.js']
    .reduce((n, f) => n + Math.max(0, size(A.dir, f) - at71(f)), 0);
  console.log(`     (build 72 apart: ${b72new} bytes of new files, net ${b72} bytes)`);
  const own = la.jsBytes - f0 - hl - ui - war - court - b35 - b36 - b37 - b39 - b40 - b41 - b42 - b43 - b44 - b45 - b48 - b49 - b51 - b53 - b54 - b57 - b60 - b63 - b64 - b65 - b651 - b69 - b71 - b72;
  check(`a load asks for ${la.n} files (${la.js} scripts, ${(la.jsBytes / 1024).toFixed(1)} KB of JS); build 24 ${lb.n} (${lb.js}, ${(lb.jsBytes / 1024).toFixed(1)} KB): the split's own within 2%`, own <= lb.jsBytes * 1.02,
    `${(own / 1024).toFixed(1)} KB but for F0's and the stories' ${(f0 / 1024).toFixed(1)} KB (stats.js, story.js, sim.hash), HL's ${(hl / 1024).toFixed(1)} KB (props.js's roofs and windows) and the shell's ${(ui / 1024).toFixed(1)} KB (UI-0 and UI-1's fifteen files, and build 31's lives.js) and the wars' ${(war / 1024).toFixed(1)} KB (build 33: town.js's war, lore.js's blame held) and the courtship's ${(court / 1024).toFixed(1)} KB (build 34: town.js's courtship, sim.js's walking out), the messages' and powers' ${(b35 / 1024).toFixed(1)} KB (build 35: news.js, fx.js's strokes from the sky, weatherview.js's bolt), the worker's ${(b36 / 1024).toFixed(1)} KB (build 36: ahead.js, and what it added to the files a load asked for already), the route's and the teller's ${(b37 / 1024).toFixed(1)} KB (build 37: ${(b37new / 1024).toFixed(1)} KB of new files, the route, the page's books, the teller and its base, refs, lines and map, and ${((b37 - b37new) / 1024).toFixed(1)} KB in the files a load asked for already; the shell's files, where they now live, ${((ui - ui36) / 1024).toFixed(1)} KB against build 36's), the hand's ${(b39 / 1024).toFixed(1)} KB (build 39: the belt, ${(b39new / 1024).toFixed(1)} KB, a new file, and ${((b39 - b39new) / 1024).toFixed(1)} KB in the files a load asked for already: the world's allowance and tallest strike, the argued line's hour, the teller's belt, the sign at the press), the record's ${(b48 / 1024).toFixed(1)} KB (build 48: lore.js's seal, the rest's look back), the causes' ${(b49 / 1024).toFixed(1)} KB (build 49: what set a fight off, bad blood, foul water; build 50's taboo line), the grudges' ${(b51 / 1024).toFixed(1)} KB (build 51: sides, sorry, ill spoken, tending and wolves easing a grudge), the land's ${(b53 / 1024).toFixed(1)} KB (build 53: land.js and beyond.js, the land past the rim, pieces and sleep), ${((own / lb.jsBytes - 1) * 100).toFixed(2)}% over; all bytes ${la.bytes} against ${lb.bytes}`);
  // frame ms on the busy world lived at 1x, the people walking, at a laptop's size, against build 24 as it was shipped
  // (its own grass), timed as `frame` times them (both in one browser, taking turns a frame at a time). Twice: each
  // build with its own furniture, which is what a watcher's laptop draws (the whole frame within 5%, the limit as it
  // always was), and with the furniture out, pictures of equal size (the script alone within 5%). Why the script is
  // held to its limit at equal pictures: build 26's furniture gives the picture the whole width of the window when no
  // card is open, so it shows more of the world, and the script has about a fifth more things to hand to the graphics
  // (build 24 itself, given the wider picture, runs its script a fifth longer). The number with the furniture in is
  // printed beside it every time.
  const FR = ROUNDS * +opt('frames', 10);
  const timed = async (bare) => {
    const x = await open(A, 'desktop', q, { freeze: false, bare }), y = await open(B0, 'desktop', q, { freeze: false, bare });
    for (const s of [x, y]) await show(s.page, { name: 'work', focus: look.work.focus, rate: 1 });
    const tx = [await texels(x), await texels(y)], r = await turns(x, y, FR); await Promise.all([x.ctx.close(), y.ctx.close()]); return { r, tx };
  };
  const furn = await timed(false); let eq = await timed(true); const tried = [eq.r.js];
  // (The script alone takes about 10 ms, and build 24's own moves by a twentieth from one pair of pages to the next:
  // 9.2 to 10.2 ms over six pairs. So one timing cannot hold a 5% limit: over it, the two are opened afresh and timed
  // again, twice at most, and the check fails only if the script is over every time. That sees a script a tenth
  // dearer; a rise smaller than the measure's own spread it cannot see, and no single timing could.)
  while (eq.r.js > 1.05 && tried.length < 3) { const again = await timed(true); tried.push(again.r.js); if (again.r.js < eq.r.js) eq = again; }
  check(`a frame at a laptop's size, each build with its own furniture (pictures of ${furn.tx[0]} and ${furn.tx[1]} texels): ${furn.r.a.toFixed(1)} ms against build 24's ${furn.r.b.toFixed(1)} (the quickest tenth of ${FR} frames a side, taking turns): within 5%`,
    furn.r.all <= 1.05, `ratio ${furn.r.all.toFixed(3)}, by the middle frame ${furn.r.mid.toFixed(3)}; the script alone there ${furn.r.ja.toFixed(2)} ms against ${furn.r.jb.toFixed(2)}, ${furn.r.js.toFixed(3)} of it: the wider picture has more of the world in it`);
  check(`the script alone at a laptop's size, pictures of equal size (${eq.tx[0]} texels, the furniture out): ${eq.r.ja.toFixed(2)} ms against build 24's ${eq.r.jb.toFixed(2)} (the mean of the quicker half of ${FR} frames a side): within 5%`,
    eq.r.js <= 1.05 && eq.tx[0] === eq.tx[1], `ratio ${eq.r.js.toFixed(3)}${tried.length > 1 ? ` (timed ${tried.length} times, the pages opened afresh each time: ${tried.map((v) => v.toFixed(3)).join(', ')})` : ''}; the whole frame there ${eq.r.a.toFixed(1)} ms against ${eq.r.b.toFixed(1)}, ${eq.r.all.toFixed(3)} of it${eq.tx[0] === eq.tx[1] ? '' : `; the pictures are not of equal size: ${eq.tx[1]}`}`);
  // the first frame on a throttled connection: a live page (seed 7 at 1x), Slow 4G and a CPU 4x slower, from an empty cache
  const first = async (b) => {
    const ctx = await lanes[0].newContext(VP.desktop);
    await ctx.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => raf((ts) => { f(ts); if (!window.__first && window.saga?.owes?.().started) window.__first = performance.now(); }); });
    const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    b.tally.n = 0; await page.goto(`${b.url}/saga.html?seed=7&rate=1`);
    await page.waitForFunction(() => window.__first, null, { timeout: 240000, polling: 200 });
    const ms = await page.evaluate(() => window.__first); b.asked = b.tally.n; await ctx.close(); return ms;
  };
  const fa = [], fb = [];
  for (let r = 0; r < 3; r++) { if (r % 2) { fb.push(await first(B)); fa.push(await first(A)); } else { fa.push(await first(A)); fb.push(await first(B)); } }
  const median = (l) => l.slice().sort((p, q2) => p - q2)[1];
  // (until build 30 demo/diagnose.js asked for every file a second time, past the cache, when a page had not started
  // six seconds in, slow or stuck alike: on this connection twice the bytes, 129 requests where 65 were needed)
  check(`on Slow 4G the page asks for ${A.asked} files up to its first frame, no more than a load needs (${la.n}): none is fetched a second time`, A.asked <= la.n, `build 24 asks for ${B.asked}, where its load needs ${lb.n}`);
  check(`the first frame on Slow 4G with the CPU 4x slower comes at ${(median(fa) / 1000).toFixed(2)} s against build 24's ${(median(fb) / 1000).toFixed(2)} s (medians of 3, alternating): no slower`, median(fa) <= median(fb) * 1.05, `${fa.map((v) => (v / 1000).toFixed(2)).join(', ')} against ${fb.map((v) => (v / 1000).toFixed(2)).join(', ')} s`);
  // A connection slower still: 200 kbit/s and 400 ms a request, an eighth of Slow 4G (the processor not slowed). There the
  // largest file is the last one coming for about a quarter of a minute, with nothing else arriving. The diagnostics as
  // build 30 first had them ("six seconds with nothing new") took that for a page that was stuck: at 150 kbit/s every
  // file was asked for again at 110 s and a box named files as not loaded from 120 s until the page started at 134 s.
  // They now take how long to wait from how fast this connection's own files have come (demo/diagnose.js, patience).
  const slower = async (b) => {
    const ctx = await lanes[0].newContext(VP.desktop);
    await ctx.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => raf((ts) => { f(ts); if (!window.__first && window.saga?.owes?.().started) window.__first = performance.now(); }); });
    const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page), ends = [];
    await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: 200e3 / 8, uploadThroughput: 750e3 / 8 });
    cdp.on('Network.loadingFinished', () => ends.push(Date.now()));
    b.tally.n = 0; const t0 = Date.now(); let box = '', first = 0;
    page.goto(`${b.url}/saga.html?seed=7&rate=1`).catch(() => {});
    while (!first && Date.now() - t0 < 240000) {
      const now = await page.evaluate(() => ({ box: document.querySelector('pre[role=alert]')?.textContent || '', first: window.__first || 0 })).catch(() => null);
      if (now) { if (now.box) box = now.box; first = now.first; }
      if (!first) await new Promise((r) => setTimeout(r, 400));
    }
    let gap = 0; for (let i = 1; i < ends.length; i++) gap = Math.max(gap, ends[i] - ends[i - 1]);
    const asked = b.tally.n; await ctx.close(); return { first, asked, box, gap };
  };
  const sl = await slower(A);
  check(`on a connection of 200 kbit/s (an eighth of Slow 4G) the page asks for ${sl.asked} files up to its first frame, no more than a load needs (${la.n}), and no box says a file did not load`, sl.first > 0 && sl.asked <= la.n && !sl.box,
    `${sl.first ? `first frame at ${(sl.first / 1000).toFixed(1)} s` : 'no first frame within 240 s'}; the longest wait with nothing new arriving ${(sl.gap / 1000).toFixed(1)} s${sl.box ? `; the box: "${sl.box.replace(/\s+/g, ' ').slice(0, 200)}"` : ''}`);
  console.log(`(speed in ${secs(t)} s)`);
}

(async () => {
  unpack();
  const need = new Set([...(want('pixels') ? MARKS : []), ...(want('world') ? ['card', 'work'] : []), ...(want('taps') ? ['card', 'camp', 'graves'] : []), ...(want('speed') || want('frame') ? ['work'] : [])]);
  const look = await makeWorlds(need);
  const A = await serve(root, '25'), B = await serve(REF, '24', { ...grassOver(root, REF), ...darkOver(root, REF) }), B0 = await serve(REF, '24 as shipped'), GL = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
  lanes = await Promise.all([chromium.launch(GL), chromium.launch(GL), chromium.launch(GL)]);
  cmpPage = await (await lanes[2].newContext()).newPage();
  if (want('stamps')) stamps();
  if (want('pixels')) await pixels(A, B, look);
  if (want('world')) await world(A, B, look);
  if (want('taps')) await taps(A, B, look);
  if (want('frame')) await frameCost(A, B0, look);
  if (want('speed')) await speed(A, B, look, B0);
  const failed = results.filter((r) => !r.pass).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed in ${secs(T0)} s${want('pixels') ? `; screenshots in ${path.relative(root, OUT)}` : ''}`);
  await Promise.all(lanes.map((l) => l.close())); A.server.close(); B.server.close(); B0.server.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
