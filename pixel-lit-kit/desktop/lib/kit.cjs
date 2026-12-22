// Emberwick on the desktop: what a kit is, and which of its files may be served.
//
// A kit is a folder holding the pages as the site serves them (valley.html, demo/, src/, vendor/, prev/). Its list,
// kit-files.json, names every file with its size and SHA-256, the build stamp, and one digest over all of it
// (tools/kit-files.cjs writes it; the site carries it too, and the app's updater reads it from there).
//
// Plain Node, no Electron: desktop/test/unit.cjs holds these rules to their word, and tools/kit-files.cjs uses them.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const LIST_NAME = 'kit-files.json';
const START_PAGE = 'valley.html';
// What a kit is made of: the pages at its top, and these folders. Nothing else in the repository's folder is part of
// it: not the server, the tests, the tools, this app, or anything installed.
const KIT_DIRS = ['demo', 'src', 'vendor', 'prev'];
const NEVER_DIRS = ['server', 'test', 'tools', 'desktop', 'node_modules', 'sv'];
const TYPES = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8', png: 'image/png', svg: 'image/svg+xml', ico: 'image/x-icon',
  jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8',
};
const LIMITS = { files: 1500, fileBytes: 16 * 1024 * 1024, totalBytes: 96 * 1024 * 1024, listBytes: 1024 * 1024 };

const SEGMENT = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,79}$/;
// The type a path is served as, or null if its name is not a kind of file a kit holds.
function typeOf(rel) {
  const name = rel.slice(rel.lastIndexOf('/') + 1), dot = name.lastIndexOf('.');
  if (dot < 0) return null;                                              // (the site holds no file without a kind: vendor/THREE-LICENSE is not on it)
  return TYPES[name.slice(dot + 1).toLowerCase()] || null;
}
// safeRel(rel) -> true if `rel` is a path a kit may hold: forward slashes, plain names (no "..", no ".", nothing
// hidden, no backslash, colon or percent sign), a page at the top or a file in one of the kit's folders, of a known type.
function safeRel(rel) {
  if (typeof rel !== 'string' || rel.length === 0 || rel.length > 200) return false;
  const parts = rel.split('/');
  if (parts.length > 8 || !parts.every((s) => SEGMENT.test(s) && !s.endsWith('.'))) return false;
  if (NEVER_DIRS.includes(parts[0].toLowerCase())) return false;
  if (parts.length === 1 ? !/\.html$/.test(rel) : !KIT_DIRS.includes(parts[0])) return false;
  return typeOf(rel) !== null;
}

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
// One digest over the whole list: the build, then every file's path, size and hash, in order of path.
function digestOf(build, files) {
  const h = crypto.createHash('sha256'); h.update(`emberwick kit ${build}\n`);
  for (const [rel, size, sum] of [...files].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))) h.update(`${rel}\t${size}\t${sum}\n`);
  return h.digest('hex');
}
// The build stamp a kit's start page asks for its script with (tools/stamp.cjs writes it).
function buildOf(html) { const m = /demo\/valley\/app\.js\?b=(\d{1,5})"/.exec(String(html)); return m ? +m[1] : null; }

// checkList(obj) -> { build, digest, files: [[rel, size, sha256]], map } or null: a list is taken only if every part
// of it is what a list can be (so nothing a downloaded list says can name a file outside a kit).
function checkList(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj) || obj.v !== 1) return null;
  if (!Number.isInteger(obj.build) || obj.build < 1 || obj.build > 99999) return null;
  if (typeof obj.digest !== 'string' || !/^[0-9a-f]{64}$/.test(obj.digest)) return null;
  if (!Array.isArray(obj.files) || obj.files.length < 1 || obj.files.length > LIMITS.files) return null;
  const map = new Map(); let total = 0;
  for (const f of obj.files) {
    if (!Array.isArray(f) || f.length !== 3) return null;
    const [rel, size, sum] = f;
    if (!safeRel(rel) || map.has(rel.toLowerCase())) return null;          // (no two names that differ only by case: Windows)
    if (!Number.isInteger(size) || size < 0 || size > LIMITS.fileBytes) return null;
    if (typeof sum !== 'string' || !/^[0-9a-f]{64}$/.test(sum)) return null;
    total += size; if (total > LIMITS.totalBytes) return null;
    map.set(rel.toLowerCase(), f);
  }
  if (!map.has(START_PAGE)) return null;
  if (digestOf(obj.build, obj.files) !== obj.digest) return null;
  return { build: obj.build, digest: obj.digest, files: obj.files.map((f) => [f[0], f[1], f[2]]), map: new Map(obj.files.map((f) => [f[0], f])) };
}
function parseList(text) { try { return checkList(JSON.parse(String(text))); } catch { return null; } }

// scanKit(root) -> the list of the kit in a folder, made from the files themselves (tools/kit-files.cjs; packaging).
function scanKit(root) {
  const out = [];
  const walk = (dir, rel) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) { if (rel ? SEGMENT.test(e.name) : KIT_DIRS.includes(e.name)) walk(path.join(dir, e.name), r); continue; }
      if (!e.isFile() || /hitbox/i.test(r) || !safeRel(r)) continue;
      const buf = fs.readFileSync(path.join(dir, e.name));
      out.push([r, buf.length, sha256(buf)]);
    }
  };
  walk(root, '');
  out.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const build = buildOf(fs.readFileSync(path.join(root, START_PAGE), 'utf8'));
  if (build == null) throw new Error(`${START_PAGE} names no build stamp`);
  return { v: 1, build, digest: digestOf(build, out), files: out };
}
const listText = (list) => `{"v":1,"build":${list.build},"digest":"${list.digest}","files":[\n${list.files.map((f) => JSON.stringify(f)).join(',\n')}\n]}\n`;

// openKit(root, { strict, from }) -> a kit to serve from, or null if the folder holds none.
//   strict: only the files its list names are served, and the folder must hold a good list (a downloaded kit, and
//           the copy packed with the app). Not strict: the repository's own folder while developing; the rules of
//           safeRel alone decide, and the list is read only for the build and the digest.
function openKit(root, { strict = true, from = 'bundled' } = {}) {
  let list = null;
  try { list = parseList(fs.readFileSync(path.join(root, LIST_NAME), 'utf8')); } catch { list = null; }
  if (strict && !list) return null;
  let build = list ? list.build : null;
  if (!list) { try { build = buildOf(fs.readFileSync(path.join(root, START_PAGE), 'utf8')); } catch { return null; } }
  if (build == null) return null;
  return { root: path.resolve(root), strict, from, build, digest: list ? list.digest : null, list };
}
// verifyKit(kit) -> true if every file its list names is there, whole and unchanged.
function verifyKit(kit) {
  if (!kit || !kit.list) return false;
  try {
    for (const [rel, size, sum] of kit.list.files) {
      const buf = fs.readFileSync(path.join(kit.root, ...rel.split('/')));
      if (buf.length !== size || sha256(buf) !== sum) return false;
    }
    return true;
  } catch { return false; }
}

// fileFor(kit, pathname) -> { file, type, rel } for the address's path (as the URL has it, "/demo/valley/app.js"),
// or null if it is not one of the kit's files. The query (?b=70) is the caller's to drop. "/" is the start page.
function fileFor(kit, pathname) {
  if (typeof pathname !== 'string' || pathname[0] !== '/') return null;
  const rel = pathname === '/' ? START_PAGE : pathname.slice(1);
  if (!safeRel(rel)) return null;                                           // (a percent sign is not a name: nothing is decoded)
  if (kit.strict && !(kit.list && kit.list.map.has(rel))) return null;
  const file = path.join(kit.root, ...rel.split('/'));
  const back = path.relative(kit.root, file);
  if (!back || back.startsWith('..') || path.isAbsolute(back)) return null;
  return { file, type: typeOf(rel), rel };
}
// readFor(kit, pathname) -> { body, type } or null. The file must be a plain file inside the kit's folder once every
// link in its path is followed (a link out of the folder is not served).
async function readFor(kit, pathname) {
  const hit = fileFor(kit, pathname); if (!hit) return null;
  try {
    const [real, base] = await Promise.all([fs.promises.realpath(hit.file), fs.promises.realpath(kit.root)]);
    const back = path.relative(base, real);
    if (!back || back.startsWith('..') || path.isAbsolute(back)) return null;
    const st = await fs.promises.stat(real);
    if (!st.isFile() || st.size > LIMITS.fileBytes) return null;
    return { body: await fs.promises.readFile(real), type: hit.type, rel: hit.rel };
  } catch { return null; }
}

module.exports = { LIST_NAME, START_PAGE, KIT_DIRS, NEVER_DIRS, LIMITS, typeOf, safeRel, sha256, digestOf, buildOf, checkList, parseList, scanKit, listText, openKit, verifyKit, fileFor, readFor };
