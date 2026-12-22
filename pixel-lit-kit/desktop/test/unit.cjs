// The desktop app's own rules, held to their word in plain Node (no Electron, no network): which files the app's
// scheme serves (lib/kit.cjs) and how a newer kit is fetched, checked and switched to (lib/update.cjs).
// Run: node test/unit.cjs        (from desktop/; `npm test`)
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const kit = require('../lib/kit.cjs'), up = require('../lib/update.cjs');

let passes = 0, failures = 0;
const check = (ok, what, detail = '') => { if (ok) { passes++; console.log(`ok   ${what}`); } else { failures++; console.log(`FAIL ${what}${detail ? `: ${detail}` : ''}`); } return ok; };
const KIT = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'emberwick-desk-'));
const put = (root, rel, text) => { const f = path.join(root, ...rel.split('/')); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
// a small kit of a given build in a new folder, with its list
function smallKit(name, build, extra = {}) {
  const root = path.join(tmp, name);
  put(root, 'valley.html', `<script type="module" src="./demo/valley/app.js?b=${build}"></script>`);
  put(root, 'demo/valley/app.js', `export const build = ${build};\n`);
  put(root, 'vendor/fonts/a.woff2', 'font');
  for (const [rel, text] of Object.entries(extra)) put(root, rel, text);
  const list = kit.scanKit(root); fs.writeFileSync(path.join(root, kit.LIST_NAME), kit.listText(list));
  return { root, list: kit.parseList(kit.listText(list)) };
}
// a made-up site: answers from a folder as the site would, and counts what it was asked
function fakeSite(root, { spoil = null, missing = [], redirect = null } = {}) {
  const asked = [];
  const fetch = async (url, init) => {
    asked.push(url);
    if (init.redirect !== 'error' || init.credentials !== 'omit') throw new Error('asked the wrong way');
    const u = new URL(url); let rel = decodeURIComponent(u.pathname.slice('/pixel-lit-kit/'.length));
    if (/\.html$/.test(rel)) return { ok: false, status: 301, url, redirected: false, headers: { get: () => null } };      // (as the site: a page is at its name without .html)
    if (rel === '' || rel.endsWith('/')) rel += 'index.html'; else if (!/\.[a-z0-9]+$/i.test(rel) && fs.existsSync(path.join(root, rel + '.html'))) rel += '.html';
    const res = (status, body, extra = {}) => ({ ok: status >= 200 && status < 300, status, url, redirected: false, headers: { get: (k) => (k === 'content-length' && body ? String(body.length) : null) }, arrayBuffer: async () => body.buffer.slice(body.byteOffset, body.byteOffset + body.length), ...extra });
    if (redirect && rel === redirect) return res(200, Buffer.from('x'), { redirected: true, url: 'https://evil.example/x' });
    if (missing.includes(rel) || !fs.existsSync(path.join(root, rel))) return res(404, Buffer.from('no'));
    let body = fs.readFileSync(path.join(root, rel));
    if (spoil && rel === spoil) body = Buffer.concat([body, Buffer.from('\n// changed on the way')]);
    return res(200, body);
  };
  return { fetch, asked };
}

(async () => {
  // --- the names a kit may hold ---------------------------------------------------------------------------------------
  const good = ['valley.html', 'saga.html', 'demo/valley/app.js', 'demo/saga/page/shared.js', 'vendor/three.module.min.js', 'vendor/fonts/dm-sans.woff2', 'prev/demo/saga.css', 'demo/preview.png', 'src/index.js'];
  const bad = ['', '/', '.', '..', '../valley.html', 'demo/../server/src/worker.js', 'demo/./a.js', 'demo//a.js', '/valley.html', 'demo\\valley\\app.js', 'demo/valley/..\\..\\server\\x.js',
    'server/src/worker.js', 'server/.dev.vars', 'test/saga.cjs', 'tools/stamp.cjs', 'desktop/main.cjs', 'desktop/node_modules/electron/index.js', 'node_modules/x/index.js', 'sv/owner-key.txt', 'SERVER/src/worker.js', 'Desktop/main.cjs',
    'README.md', 'vendor/THREE-LICENSE', 'kit-files.json', 'package.json', 'valley.js', '.git/config', 'demo/.hidden.js', 'demo/.env', 'demo/a.exe', 'demo/a.cjs', 'demo/a.mjs', 'demo/a.js.', 'demo/a', 'demo/%2e%2e/server/x.js', 'demo/a.js%00.html', 'demo/a b.js', 'demo/a.js?b=1', 'demo/a.js#x', 'C:/Windows/win.ini', 'demo/C:/x.js', 'demo/con:x.js', 'other/a.js', 'a/b/c/d/e/f/g/h/i.js', 'demo/' + 'a'.repeat(90) + '.js', 'x'.repeat(300)];
  check(good.every(kit.safeRel), 'K1 the kit\'s own files are names a kit may hold', good.filter((g) => !kit.safeRel(g)).join(' '));
  check(bad.every((b) => !kit.safeRel(b)), 'K1 nothing outside a kit is: no "..", no server, test, tools or desktop folder, nothing hidden, no other kind of file', bad.filter(kit.safeRel).join(' '));

  // --- the repository's own kit and its list ---------------------------------------------------------------------------
  const scanned = kit.scanKit(KIT), names = scanned.files.map((f) => f[0]);
  check(names.includes('valley.html') && names.includes('demo/valley/app.js') && names.includes('demo/saga/runahead.js') && names.every(kit.safeRel) && !names.some((n) => /^(server|test|tools|desktop)\//.test(n) || /hitbox|node_modules/.test(n)), `K2 the kit as scanned: ${names.length} files, none of the server, the tests, the tools or this app`);
  let onDisk = null; try { onDisk = fs.readFileSync(path.join(KIT, kit.LIST_NAME), 'utf8'); } catch { /* none */ }
  check(onDisk === kit.listText(scanned), 'K2 kit-files.json is the list of the files as they are (else: node tools/kit-files.cjs)');
  check(kit.parseList(kit.listText(scanned)) && scanned.build === kit.buildOf(fs.readFileSync(path.join(KIT, 'valley.html'), 'utf8')), `K2 the list is one the app takes, and names the page's own build (${scanned.build})`);

  // --- a list is taken only whole ---------------------------------------------------------------------------------------
  const A = smallKit('a', 70);
  const raw = () => JSON.parse(kit.listText(A.list));
  const redo = (o) => { o.digest = kit.digestOf(o.build, o.files); return o; };
  const spoiled = [
    ['an added file outside the kit', (o) => { o.files.push(['../evil.js', 1, 'a'.repeat(64)]); return redo(o); }],
    ['a server file', (o) => { o.files.push(['server/src/worker.js', 1, 'a'.repeat(64)]); return redo(o); }],
    ['an absolute path', (o) => { o.files.push(['/etc/passwd', 1, 'a'.repeat(64)]); return redo(o); }],
    ['a program', (o) => { o.files.push(['demo/run.exe', 1, 'a'.repeat(64)]); return redo(o); }],
    ['a changed hash without a new digest', (o) => { o.files[0][2] = 'b'.repeat(64); return o; }],
    ['a changed build without a new digest', (o) => { o.build = 99; return o; }],
    ['no start page', (o) => { o.files = o.files.filter((f) => f[0] !== 'valley.html'); return redo(o); }],
    ['two names that differ only by case', (o) => { o.files.push(['demo/valley/APP.js', 1, 'a'.repeat(64)]); return redo(o); }],
    ['a file too big', (o) => { o.files[0][1] = kit.LIMITS.fileBytes + 1; return redo(o); }],
    ['another version', (o) => { o.v = 2; return o; }],
    ['not a list', () => [1, 2, 3]],
  ].filter(([, f]) => kit.checkList(f(raw())) !== null).map(([n]) => n);
  check(kit.checkList(raw()) && spoiled.length === 0 && kit.parseList('{') === null, 'K3 a list is taken only if every part of it is what a list can be', spoiled.join('; '));

  // --- what the scheme serves -------------------------------------------------------------------------------------------
  const strict = kit.openKit(A.root, { strict: true });
  put(A.root, 'demo/extra.js', 'not listed'); put(A.root, 'server/secret.js', 'no'); put(A.root, 'desktop/main.cjs', 'no'); put(path.join(tmp), 'outside.js', 'outside');
  const got = async (k, p) => { const r = await kit.readFor(k, p); return r ? `${r.type.split(';')[0]}:${r.body.length}` : null; };
  check(await got(strict, '/valley.html') && (await got(strict, '/')) === (await got(strict, '/valley.html')) && (await got(strict, '/demo/valley/app.js')).startsWith('text/javascript:') && (await got(strict, '/vendor/fonts/a.woff2')) === 'font/woff2:4', 'K4 the kit\'s files are served, each as its own kind; "/" is the valley page');
  const refused = ['/demo/extra.js', '/server/secret.js', '/desktop/main.cjs', '/kit-files.json', '/../outside.js', '/demo/../../outside.js', '/demo/%2e%2e/%2e%2e/outside.js', '/demo/valley/..%2f..%2f..%2foutside.js', '//outside.js', '/demo\\..\\..\\outside.js', 'valley.html', '', '/demo/valley', '/demo/valley/', '/nothing.html'];
  const leaked = []; for (const p of refused) if (await got(strict, p)) leaked.push(p);
  check(leaked.length === 0, 'K4 nothing else is: a file the list does not name, the server\'s or this app\'s, a path that climbs out, a folder', leaked.join(' '));
  const loose = kit.openKit(A.root, { strict: false });
  const leaked2 = []; for (const p of refused.filter((p) => p !== '/demo/extra.js')) if (await got(loose, p)) leaked2.push(p);
  check((await got(loose, '/demo/extra.js')) && leaked2.length === 0, 'K4 while developing (no list asked for) the same rules of name and folder hold', leaked2.join(' '));
  let linked = 'no links here';
  try { fs.symlinkSync(path.join(tmp, 'outside.js'), path.join(A.root, 'demo', 'link.js')); linked = await got(loose, '/demo/link.js'); } catch { linked = null; }
  check(linked === null, 'K4 a link out of the kit\'s folder is not followed');
  try { fs.rmSync(path.join(A.root, 'demo', 'link.js'), { force: true }); } catch { /* none */ }
  fs.rmSync(path.join(A.root, 'demo/extra.js')); fs.rmSync(path.join(A.root, 'server'), { recursive: true }); fs.rmSync(path.join(A.root, 'desktop'), { recursive: true });
  check(kit.verifyKit(strict) && (() => { fs.appendFileSync(path.join(A.root, 'demo/valley/app.js'), '//x'); const v = kit.verifyKit(strict); put(A.root, 'demo/valley/app.js', 'export const build = 70;\n'); return !v; })() && kit.verifyKit(strict), 'K5 a kit is whole only if every file is the size and hash its list names');

  // --- the site's addresses ---------------------------------------------------------------------------------------------
  check(up.siteUrl('valley.html', 'x') === up.SITE + 'valley?d=x' && up.siteUrl('index.html') === up.SITE && up.siteUrl('prev/saga.html') === up.SITE + 'prev/saga' && up.siteUrl('prev/index.html') === up.SITE + 'prev/', 'U1 a page is asked for where the site keeps it (its name without .html; index.html at its folder)');
  check(up.siteUrl('demo/valley/app.js', 'abc') === 'https://ptxero.neocities.org/pixel-lit-kit/demo/valley/app.js?d=abc' && up.siteUrl('kit-files.json').startsWith(up.SITE), 'U1 a file\'s address is under the site\'s kit folder');
  let wrong = 0; for (const u of ['https://evil.example/pixel-lit-kit/a.js', 'https://ptxero.neocities.org/other/a.js', 'http://ptxero.neocities.org/pixel-lit-kit/a.js', 'https://ptxero.neocities.org.evil.example/pixel-lit-kit/a.js']) { try { await up.fetchBytes(async () => { throw new Error('was asked'); }, u, 10, 100); } catch (e) { if (/not the site/.test(e.message)) wrong++; } }
  check(wrong === 4, 'U1 nothing is asked of any address that is not the site\'s kit folder');

  // --- which list is wanted ----------------------------------------------------------------------------------------------
  const B = smallKit('b', 71, { 'demo/new.js': 'new\n' }), A2 = smallKit('a2', 70, { 'demo/fix.js': 'fix\n' });
  const kitA = kit.openKit(A.root, { strict: true });
  check(up.wants(kitA, B.list) && !up.wants(kit.openKit(B.root), A.list) && !up.wants(kitA, A.list) && up.wants(kitA, A2.list) && !up.wants(kitA, null), 'U2 wanted: a newer build, or the same build with other files; never an older build, never the same kit');

  // --- a fetch, whole ----------------------------------------------------------------------------------------------------
  const kits = path.join(tmp, 'kits'); fs.mkdirSync(kits);
  check(up.pick(kits, kitA) === kitA, 'U3 with nothing fetched, the copy that came with the app is used');
  const site = fakeSite(B.root);
  const list = await up.siteList(site.fetch);
  const steps = [];
  const newKit = await up.fetchKit({ fetch: site.fetch, list, kitsDir: kits, have: [kitA], onStep: (a, b) => steps.push(`${a}/${b}`) });
  const askedFiles = site.asked.filter((u) => !u.includes('kit-files.json'));
  check(list && list.build === 71 && newKit.build === 71 && newKit.strict && kit.verifyKit(newKit) && path.dirname(newKit.root) === kits && steps.length === list.files.length, 'U3 a newer kit is fetched whole into the kits folder and checked');
  check(askedFiles.length === 3 && newKit.fetched === 3 && site.asked.every((u) => u.startsWith(up.SITE)), 'U3 only files that differ are fetched (the font is copied from the kit already here), all from the site', `${askedFiles.length} asked`);
  const picked = up.pick(kits, kitA);
  check(picked.build === 71 && picked.from === 'fetched' && (await got(picked, '/demo/new.js')) && !(await got(picked, '/kit-files.json')), 'U3 ... and is the kit used from then on');
  check(up.pick(kits, { ...kitA, build: 72 }).build === 72, 'U3 a fetched kit older than the copy that came with a newer app is not used');

  // --- a fetch that is not whole leaves things as they were -------------------------------------------------------------
  const C = smallKit('c', 72, { 'demo/more.js': 'more\n' });
  const before = fs.readFileSync(path.join(kits, up.CURRENT), 'utf8');
  const fails = [];
  for (const [what, opts] of [['a file changed on the way', { spoil: 'demo/more.js' }], ['a file missing', { missing: ['demo/more.js'] }], ['an answer by way of another address', { redirect: 'demo/more.js' }]]) {
    const s = fakeSite(C.root, opts); let threw = false;
    try { await up.fetchKit({ fetch: s.fetch, list: C.list, kitsDir: kits, have: [picked], ms: 2000 }); } catch { threw = true; }
    const left = fs.readdirSync(kits).filter((n) => n.startsWith('tmp-') || n.startsWith('b72-'));
    if (!threw || left.length || fs.readFileSync(path.join(kits, up.CURRENT), 'utf8') !== before || up.pick(kits, kitA).build !== 71) fails.push(what);
  }
  check(fails.length === 0, 'U4 a fetch with a changed file, a missing file, or an answer from elsewhere is thrown away whole: the kit in use stays', fails.join('; '));
  let down = false; try { await up.siteList(async () => { throw new Error('offline'); }); } catch { down = true; }
  check(down && (await up.siteList(fakeSite(path.join(tmp, 'nowhere')).fetch)) === null && (await up.siteList(fakeSite(smallKit('junk', 73).root, { spoil: 'kit-files.json' }).fetch)) === null, 'U4 no network throws; a site with no list, or a list that cannot be read, is no list');
  const evil = JSON.parse(kit.listText(C.list)); evil.files.push(['../../evil.js', 4, kit.sha256(Buffer.from('evil'))]); evil.digest = kit.digestOf(evil.build, evil.files);
  put(path.join(tmp, 'evilsite'), 'kit-files.json', JSON.stringify(evil));
  check((await up.siteList(fakeSite(path.join(tmp, 'evilsite')).fetch)) === null && !fs.existsSync(path.join(tmp, 'evil.js')), 'U4 a list naming a file outside the kit is not taken at all');

  // --- a kit spoiled after it was fetched --------------------------------------------------------------------------------
  fs.appendFileSync(path.join(picked.root, 'demo', 'new.js'), '// spoiled');
  check(up.pick(kits, kitA) === kitA, 'U5 a fetched kit that is no longer whole is not used: the copy that came with the app is');
  put(kits, 'tmp-0123456789abcdef/x.js', 'left over'); put(kits, 'b60-0123456789ab/valley.html', 'old'); put(kits, 'mine.txt', 'not the app\'s');
  up.sweep(kits, []);
  const leftNow = fs.readdirSync(kits).sort().join(' ');
  check(leftNow === `${path.basename(picked.root)} ${up.CURRENT} mine.txt`, 'U5 at start, folders left over are removed; the one named as current and anything the app did not make stay', leftNow);

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`desktop unit: ${passes} passed, ${failures} failed`);
  process.exitCode = failures ? 1 : 0;
})().catch((e) => { console.error(e); process.exitCode = 1; });
