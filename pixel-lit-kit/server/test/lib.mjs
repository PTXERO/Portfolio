// The shared valley's server tests: a local server (wrangler dev: workerd and miniflare, as Cloudflare runs it) started
// and stopped by the tests, an owner's key made fresh for each run (in .dev.vars, which git ignores), and small helpers.
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

export const SERVER = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const KIT = path.join(SERVER, '..');
export const ORIGIN = 'http://localhost:8000';
const WRANGLER = path.join(SERVER, 'node_modules/wrangler/bin/wrangler.js');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failures = 0, passes = 0;
export function check(ok, what, detail = '') { if (ok) { passes++; console.log(`ok   ${what}`); } else { failures++; console.log(`FAIL ${what}${detail ? `: ${detail}` : ''}`); } return ok; }
export function done(name) { console.log(`${name}: ${passes} passed, ${failures} failed`); process.exitCode = failures ? 1 : 0; return failures === 0; }

// start({ port, persist, vars }) -> { url, ws, key, stop() }. `persist`: a folder that keeps the valley's storage
// between starts (the restore test stops and starts the same one); none: a fresh folder of its own.
export async function start({ port = 8790 + Math.floor(Math.random() * 100), persist = null, vars = {}, key = null } = {}) {
  key ||= crypto.randomBytes(32).toString('hex');
  persist ||= fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'valley-'));
  const v = { DEV: '1', OWNER_KEY: key, LEAD_DAYS: '2', TICK_MS: '2000', CLOCK: 'pace', ...vars };      // (build 55: the tests before it keep the pace clock; test/turning.mjs asks for the real one)
  fs.writeFileSync(path.join(SERVER, '.dev.vars'), Object.entries(v).map(([k, x]) => `${k}=${x}`).join('\n') + '\n', { mode: 0o600 });
  const child = spawn(process.execPath, [WRANGLER, 'dev', '--port', String(port), '--ip', '127.0.0.1', '--persist-to', persist, '--inspector-port', String(port + 1000), '--show-interactive-dev-session=false'],
    { cwd: SERVER, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', NO_COLOR: '1', CI: '1' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  const group = (sig) => { try { process.kill(-child.pid, sig); } catch { /* gone */ } };      // (wrangler and the workerd it runs, together)
  let log = ''; child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; ; i++) {
    try { const r = await fetch(`${url}/`); if (r.ok) break; } catch { /* not yet */ }
    if (i > 120 || child.exitCode != null) throw new Error(`wrangler dev did not start:\n${log.slice(-2000)}`);
    await sleep(500);
  }
  return {
    url, port, key, persist, get log() { return log; },
    ws: `ws://127.0.0.1:${port}/v/shared/ws`,
    day: async () => (await (await fetch(`${url}/owner/day`, { method: 'POST', headers: { 'x-owner-key': key }, body: '{}' })).json()).today,
    owner: async (op, args = {}) => { const r = await fetch(`${url}/owner/${op}`, { method: 'POST', headers: { 'x-owner-key': key, 'content-type': 'application/json' }, body: JSON.stringify(args) }); return r.json(); },
    status: async () => (await fetch(`${url}/v/shared/status`, { headers: { 'x-test-ip': 'status-' + Math.random() } })).json(),
    stop: () => new Promise((r) => { if (child.exitCode != null) { group('SIGKILL'); return r(); } child.once('exit', () => { group('SIGKILL'); r(); }); group('SIGINT'); setTimeout(() => group('SIGKILL'), 8000); }),
    kill: () => group('SIGKILL'),                                        // (no goodbye: as a machine that dies)
  };
}
// Wait until the valley is live (lived ahead to its lead).
export async function live(srv, ms = 120000) {
  const t0 = Date.now();
  for (;;) { const s = await srv.status(); if (s.state === 'live' && s.kept && s.kept.ms >= (s.goal - 1e9)) return s; if (Date.now() - t0 > ms) throw new Error(`not live: ${JSON.stringify(s).slice(0, 300)}`); await sleep(500); }
}

// A watcher: a WebSocket like the page's (its Origin, a join ticket for its address, an anonymous id). Collects what it
// is sent. `ticket`: false to join without one; a string to use that one.
export const anonId = () => crypto.randomBytes(16).toString('base64url');
export const httpOf = (wsUrl) => wsUrl.replace(/^ws/, 'http').replace(/\/ws$/, '');
export async function ticketFor(srv, { origin = ORIGIN, ip = '-' } = {}) {
  const headers = { 'x-test-ip': ip }; if (origin) headers.origin = origin;
  try { const r = await ufetch(`${httpOf(srv.ws)}/ticket`, { method: 'POST', headers, ...(srv.ws.startsWith('wss:') ? { dispatcher: proxied() } : {}) }); const j = await r.json(); return j.t || null; } catch { return null; }
}
export async function watcher(srv, { origin = ORIGIN, ip = 'w-' + Math.random(), hello = true, id = anonId(), ticket = true } = {}) {
  const t = ticket === true ? await ticketFor(srv, { origin, ip }) : ticket || null;
  // (node's WebSocket sends no Origin and takes no headers; undici's own does: see below)
  return new Promise((resolve) => {
    const ws = new UWebSocket(t ? `${srv.ws}?t=${t}` : srv.ws, { headers: { origin, 'x-test-ip': ip }, ...(srv.ws.startsWith('wss:') ? { dispatcher: proxied() } : {}) });
    const w = { ws, id, ip, msgs: [], bins: [], closed: null, opened: false, startAt: Date.now(), gotAt: 0 };      // (gotAt: when the whole valley had come)
    ws.binaryType = 'arraybuffer';
    ws.addEventListener('open', () => { w.opened = true; if (hello) ws.send(JSON.stringify({ t: 'hi', id })); resolve(w); });
    ws.addEventListener('message', (e) => { if (typeof e.data === 'string') { if (e.data !== 'pong') w.msgs.push(JSON.parse(e.data)); } else { w.bins.push(new Uint8Array(e.data)); const hi = w.msgs.find((m) => m.t === 'hi'); if (!w.gotAt && hi && hi.snap && w.bins.length >= hi.snap.parts) w.gotAt = Date.now(); } });
    ws.addEventListener('close', (e) => { w.closed = { code: e.code, reason: e.reason }; resolve(w); });
    ws.addEventListener('error', () => { /* the close follows */ });
  });
}
export async function until(fn, ms = 20000, every = 50) { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(every); } }

// undici (wrangler's own dependency) has a WebSocket that takes headers, so a test can send an Origin as a page would.
const { WebSocket: UWebSocket, EnvHttpProxyAgent, fetch: ufetch } = await import(path.join(SERVER, 'node_modules/undici/index.js'));
// (a deployed server is reached through this machine's HTTPS proxy, if it has one, as everything else is)
let agent = null; const proxied = () => (agent ||= new EnvHttpProxyAgent());

// The world a watcher was sent: the snapshot's parts joined and unzipped.
import zlib from 'zlib';
export const snapText = (bins) => zlib.gunzipSync(Buffer.concat(bins.map((b) => Buffer.from(b)))).toString('utf8');
