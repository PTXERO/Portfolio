// Emberwick on the desktop: keeping the kit in step with the site (and so with the shared valley's server, which
// runs the same build as the site's pages).
//
// The site carries a list of its files (kit-files.json: lib/kit.cjs). When the list names a newer build than the kit
// in use, every file it names is fetched into a new folder in the app's own data folder, each one checked against the
// list's size and SHA-256 as it arrives and all of them again from disk at the end, and only then is that folder made
// the one in use. A kit half fetched is never used; with no network the kit already here is used.
//
// Nothing is fetched from anywhere but SITE, and nothing is written outside the kits folder.
// Plain Node, no Electron: `fetch` is handed in (Electron's own in the app; a made-up one in desktop/test/unit.cjs).
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { LIST_NAME, LIMITS, parseList, listText, openKit, verifyKit, sha256 } = require('./kit.cjs');

const SITE = 'https://ptxero.neocities.org/pixel-lit-kit/';
const DIR_RE = /^b\d{1,5}-[0-9a-f]{12}$/;
const CURRENT = 'current.json';
const dirName = (list) => `b${list.build}-${list.digest.slice(0, 12)}`;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// The site's address of one of the kit's files. `tag` only keeps a cache between here and the site from answering
// with an older copy. Anything that is not under SITE is a mistake in this file, and throws.
// (The site answers for a page at its name without ".html", and for index.html at its folder; asked for the name with
// ".html" it only points there, and an answer that points elsewhere is never followed here: so a page is asked for
// where it is.)
function siteUrl(rel, tag = '') {
  const at = rel.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '');
  const u = new URL(at.split('/').map(encodeURIComponent).join('/') + (tag ? `?d=${encodeURIComponent(tag)}` : ''), SITE);
  if (u.origin !== new URL(SITE).origin || !u.pathname.startsWith(new URL(SITE).pathname) || u.pathname.includes('..')) throw new Error('not the site');
  return u.href;
}
// The bytes at one of the site's addresses: no more than `max`, within `ms`, never by way of another address.
async function fetchBytes(fetch, url, max, ms) {
  if (!url.startsWith(SITE)) throw new Error('not the site');
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
  try {
    const res = await fetch(url, { method: 'GET', redirect: 'error', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: stop.signal });
    if (!res.ok) throw new Error(`the site answered ${res.status}`);
    if (res.redirected || (res.url && !res.url.startsWith(SITE))) throw new Error('sent elsewhere');
    const said = +(res.headers.get('content-length') || 0); if (said > max) throw new Error('too big');
    const parts = []; let n = 0;
    if (res.body && res.body.getReader) {
      const reader = res.body.getReader();
      for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.byteLength; if (n > max) { try { await reader.cancel(); } catch { /* gone */ } throw new Error('too big'); } parts.push(Buffer.from(value)); }
    } else { const b = Buffer.from(await res.arrayBuffer()); if (b.length > max) throw new Error('too big'); parts.push(b); }
    return Buffer.concat(parts);
  } finally { clearTimeout(timer); }
}

// siteList(fetch) -> the site's list (checked: lib/kit.cjs checkList), or null if the site has none that can be read.
// Throws if the site cannot be reached.
async function siteList(fetch, { ms = 8000, now = Date.now() } = {}) {
  let buf;
  try { buf = await fetchBytes(fetch, siteUrl(LIST_NAME, now.toString(36)), LIMITS.listBytes, ms); } catch (e) { if (/answered 4\d\d/.test(String(e && e.message))) return null; throw e; }
  return parseList(buf.toString('utf8'));
}
// Is the site's list one to fetch, given the kit in use? A newer build always; the same build if its files differ (the
// site is what the server runs with); an older one never.
function wants(kit, list) {
  if (!list || !kit) return false;
  if (list.build !== kit.build) return list.build > kit.build;
  return kit.digest !== list.digest;
}

// pick(kitsDir, bundled) -> the kit to use now: the fetched one the kits folder names, if it is whole and no older
// than the copy that came with the app; else the copy that came with the app.
function pick(kitsDir, bundled) {
  try {
    const cur = JSON.parse(fs.readFileSync(path.join(kitsDir, CURRENT), 'utf8'));
    if (cur && cur.v === 1 && typeof cur.dir === 'string' && DIR_RE.test(cur.dir)) {
      const kit = openKit(path.join(kitsDir, cur.dir), { strict: true, from: 'fetched' });
      if (kit && dirName(kit.list) === cur.dir && kit.build >= bundled.build && verifyKit(kit)) return kit;
    }
  } catch { /* none, or not readable: the copy that came with the app */ }
  return bundled;
}
// Folders in the kits folder that are neither in use nor named as the one to use next are removed (at start only:
// nothing is being served from them or fetched into them then).
function sweep(kitsDir, keep = []) {
  let names = []; try { names = fs.readdirSync(kitsDir); } catch { return; }
  let cur = null; try { cur = JSON.parse(fs.readFileSync(path.join(kitsDir, CURRENT), 'utf8')).dir; } catch { cur = null; }
  for (const name of names) {
    if (name === CURRENT || name === cur || keep.includes(name)) continue;
    if (!(DIR_RE.test(name) || /^tmp-[0-9a-f]{16}$/.test(name) || /^current\.json\.[0-9a-f]{8}$/.test(name))) continue;      // (only what this file made)
    try { fs.rmSync(path.join(kitsDir, name), { recursive: true, force: true, maxRetries: 3 }); } catch { /* next time */ }
  }
}
async function renameSoon(from, to) {
  for (let i = 0; ; i++) { try { fs.renameSync(from, to); return; } catch (e) { if (i >= 8) throw e; await pause(150 * (i + 1)); } }      // (Windows: a scanner may hold a new file a moment)
}

// fetchKit({ fetch, list, kitsDir, have, onStep }) -> the new kit, fetched whole, checked and made the one to use.
// `have`: kits already here; a file of theirs with the hash the list asks for is copied instead of fetched.
// Throws (and leaves the kit in use as it was) if any file cannot be had exactly as listed.
async function fetchKit({ fetch, list, kitsDir, have = [], onStep = null, lanes = 6, ms = 30000 }) {
  const name = dirName(list), tmp = path.join(kitsDir, `tmp-${crypto.randomBytes(8).toString('hex')}`), final = path.join(kitsDir, name);
  const local = new Map();
  for (const k of have) if (k && k.list) for (const [rel, , sum] of k.list.files) if (!local.has(sum)) local.set(sum, path.join(k.root, ...rel.split('/')));
  fs.mkdirSync(tmp, { recursive: true });
  let done = 0, fetched = 0;
  const one = async ([rel, size, sum]) => {
    let buf = null;
    if (local.has(sum)) { try { const b = fs.readFileSync(local.get(sum)); if (b.length === size && sha256(b) === sum) buf = b; } catch { buf = null; } }
    for (let i = 0; !buf; i++) {
      try {
        const b = await fetchBytes(fetch, siteUrl(rel, sum.slice(0, 12) + (i ? `-${i}` : '')), Math.min(LIMITS.fileBytes, size), ms);
        if (b.length !== size || sha256(b) !== sum) throw new Error(`${rel} is not the file the list names`);
        buf = b; fetched++;
      } catch (e) { if (i >= 2) throw e; await pause(600 * (i + 1)); }
    }
    const to = path.join(tmp, ...rel.split('/'));
    if (path.relative(tmp, to).startsWith('..')) throw new Error('outside the kit');
    fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, buf);
    done++; if (onStep) onStep(done, list.files.length);
  };
  try {
    const queue = [...list.files]; let failed = null;
    await Promise.all(Array.from({ length: lanes }, async () => { while (queue.length && !failed) { try { await one(queue.shift()); } catch (e) { failed = e; } } }));
    if (failed) throw failed;
    fs.writeFileSync(path.join(tmp, LIST_NAME), listText(list));
    const made = openKit(tmp, { strict: true, from: 'fetched' });
    if (!made || made.digest !== list.digest || !verifyKit(made)) throw new Error('the kit fetched is not whole');
    fs.rmSync(final, { recursive: true, force: true, maxRetries: 3 });
    await renameSoon(tmp, final);
    const kit = openKit(final, { strict: true, from: 'fetched' });
    if (!kit || !verifyKit(kit)) throw new Error('the kit fetched could not be kept');
    const cur = path.join(kitsDir, CURRENT), curTmp = `${cur}.${crypto.randomBytes(4).toString('hex')}`;
    fs.writeFileSync(curTmp, JSON.stringify({ v: 1, dir: name, build: list.build }) + '\n');
    await renameSoon(curTmp, cur);
    kit.fetched = fetched;
    return kit;
  } catch (e) {
    try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3 }); } catch { /* swept at the next start */ }
    throw e;
  }
}

module.exports = { SITE, CURRENT, DIR_RE, dirName, siteUrl, fetchBytes, siteList, wants, pick, sweep, fetchKit };
