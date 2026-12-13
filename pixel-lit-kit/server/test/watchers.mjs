// The 200-watcher trial (plan: limits on connections and request size, tried with 200 pretend watchers on this machine).
// A valley lived three game years ahead (as deployed), at the deployed pace and tick; 200 pretend watchers join within
// a few seconds, each from its own pretend address, each says hello and is sent the valley; they watch for two minutes;
// then all of them leave and join again together. Measured: how long each waited for the valley, whether every one had
// every tick and all saw the same moment, what an alarm took with 200 watching, what was sent, and the server's memory.
// usage: node test/watchers.mjs [--n=200] [--lead=1095] [--watch=120] [--url=wss://... (a deployed server: --n=20)]
import { start, live, watcher, until, check, done, sleep, anonId } from './lib.mjs';
import { execSync } from 'child_process';

const arg = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const N = +(arg.n || 200), LEAD = arg.lead || '1095', WATCH = +(arg.watch || 120) * 1000;
const remote = arg.url || null;
const srv = remote ? { ws: `${remote}/v/shared/ws`, status: async () => (await fetch(`${remote.replace(/^ws/, 'http')}/v/shared/status`, { headers: { origin: 'https://ptxero.neocities.org' } })).json(), stop: async () => {} }
  : await start({ vars: { LEAD_DAYS: LEAD, TICK_MS: '10000' } });
const origin = remote ? 'https://ptxero.neocities.org' : undefined;
const rss = () => { if (remote) return null; try { return execSync(`ps -o rss= -C workerd`).toString().trim().split(/\s+/).map(Number).reduce((a, b) => a + b, 0) / 1024; } catch { return null; } };
const report = {};
try {
  const t0 = Date.now(); const s0 = remote ? await srv.status() : await live(srv, 900000);
  report.lead = { tookS: Math.round((Date.now() - t0) / 1000), ms: s0.ms, people: s0.people, villages: s0.villages, snapshot: s0.kept };
  console.log('open:', JSON.stringify(report.lead));
  const mem0 = rss();
  async function crowd(tag) {
    const ws = [];
    for (let i = 0; i < N; i++) { ws.push(watcher(srv, { ip: `trial-${tag}-${i}`, origin, id: anonId() })); await sleep(remote ? 50 : 10); }
    const all = await Promise.all(ws);
    await until(() => all.every((w) => w.closed || w.gotAt), 120000, 20);
    const waits = all.filter((w) => w.gotAt).map((w) => w.gotAt - w.startAt).sort((a, b) => a - b);
    return { all, joined: waits.length, refused: all.filter((w) => w.closed).length, wait: { median: waits[waits.length >> 1], max: waits[waits.length - 1] }, sent: all.reduce((n, w) => n + w.bins.reduce((m, b) => m + b.length, 0), 0) };
  }
  const a = await crowd('a');
  check(a.joined === N && a.refused === 0, `${N} watchers joined and were each sent the valley`, `${a.joined} joined, ${a.refused} refused; waited ${a.wait.median} ms (median), ${a.wait.max} ms (most)`);
  report.join = { joined: a.joined, refused: a.refused, waitMedianMs: a.wait.median, waitMaxMs: a.wait.max, snapshotBytesSent: a.sent };
  const tick0 = new Map(a.all.map((w) => [w, w.msgs.filter((m) => m.t === 'tick').length]));
  await sleep(WATCH);
  const got = a.all.map((w) => w.msgs.filter((m) => m.t === 'tick').length - tick0.get(w));
  const expect = Math.floor(WATCH / 10000) - 1;
  check(Math.min(...got) >= expect, `every watcher had every tick for ${WATCH / 1000} s`, `ticks each: ${Math.min(...got)} to ${Math.max(...got)} (at least ${expect} due)`);
  const last = a.all.map((w) => w.msgs.filter((m) => m.t === 'tick').pop());
  const same = last.every((m) => m && m.ms === last[0].ms);
  check(same, 'all saw the same moment at the last tick', `${new Set(last.map((m) => m && m.ms)).size} different`);
  const s1 = await srv.status();
  report.watching = { ticksEach: [Math.min(...got), Math.max(...got)], sameMoment: same, watchersSeen: s1.watchers, alarms: s1.cost, rssMB: rss(), rssBeforeMB: mem0, today: srv.day ? await srv.day() : null };
  console.log('alarms with', s1.watchers, 'watching:', JSON.stringify(s1.cost && s1.cost.slice(-5)));
  for (const w of a.all) try { w.ws.close(); } catch { /* closed */ }
  await sleep(2000);
  const b = await crowd('b');
  check(b.joined === N && b.refused === 0, `all ${N} left and joined again together`, `${b.joined} joined; waited ${b.wait.median} ms (median), ${b.wait.max} ms (most)`);
  report.rejoin = { joined: b.joined, waitMedianMs: b.wait.median, waitMaxMs: b.wait.max };
  for (const w of b.all) try { w.ws.close(); } catch { /* closed */ }
  report.after = { today: srv.day ? await srv.day() : null, rssMB: rss() };
  console.log(JSON.stringify({ trial: report }));
} finally { await srv.stop(); }
done('watchers');
