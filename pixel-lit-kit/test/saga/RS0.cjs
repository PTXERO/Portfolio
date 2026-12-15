// RS0: a world saved and opened again lives on exactly as the world that never stopped (the shared valley's server keeps
// its world as the save text and, brought back after a stop, opens it and lives on: server/src/valley.js keep() and
// bringBack()). Standalone:
//   node test/saga/RS0.cjs           (about three minutes on four cores; SAGA_DIR=<sim folder> to test another copy)
//   RS0_LONG=1 node test/saga/RS0.cjs   (adds seed 5 of the second land opened at the hour its server was brought back,
//                                    day 809, 23:00, lived 120 days on: several minutes more)
// For each world (seeds of the first land and the second), at several moments (on the hour, as the server keeps, and one
// in the middle of an hour, as a fork is made), the world is saved and a new world opened from the save text; the opened
// one has the saved world's hash, and then both are lived on side by side an hour at a time, as the server lives, for at
// least 120 days after each opening, their hashes compared every six hours and at the end. One world opened from a world
// that was itself opened is lived on too. A difference names the moment the two parted and the parts of the world that
// differ there.
const H = require('./harness.cjs');
const path = require('path');

const DAYS = 120;
// [seed, gen, the moments opened (days, fractions for an hour and minutes), how long after the last]
const CASES = [
  [5, 2, [300, 420 + 23 / 24]],
  [7, 2, [90 + 13 / 24, 250 + (13 + 17 / 60) / 24]],
  [11, 2, [150 + 6 / 24, 260]],
  [3, 1, [60 + 21 / 24, 200]],
  [4, 1, [100 + (9 + 41 / 60) / 24]],
];
const LONG = [[5, 2, [69980400000 / 86400000]]];

// one world, in a process of its own: prints one JSON line
async function one(seed, gen, at) {
  const M = await H.sim(), HOUR = M.MS, D = 24 * HOUR;
  const step = (w, to) => { const S = w.S; while (S.ms < to) w.stepMs(Math.min(to, (Math.floor(S.ms / HOUR) + 1) * HOUR) - S.ms); };
  const a = M.createSim({ seed, gen }); a.listen(false);
  const marks = at.map((d) => Math.round(d * D)), copies = [], out = { seed, gen, opened: [], parted: [], people: 0 };
  // (the parts of two worlds that differ: top-level keys, and for people the first few fields)
  const diff = (x, y) => {
    const A = JSON.parse(x.save()), B = JSON.parse(y.save()), keys = new Set([...Object.keys(A), ...Object.keys(B)]), d = [];
    for (const k of keys) if (JSON.stringify(A[k]) !== JSON.stringify(B[k])) d.push(k);
    if (d.includes('people')) { const P = new Map(B.people.map((p) => [p.id, p])); for (const p of A.people) { const q = P.get(p.id); if (!q) { d.push(`person ${p.id} only straight`); continue; } for (const f of Object.keys(p)) if (JSON.stringify(p[f]) !== JSON.stringify(q[f])) d.push(`person ${p.id}.${f}`); if (d.length > 12) break; } }
    return d.slice(0, 14);
  };
  const open = (from, ms, label) => { const text = from.save(), b = M.createSim({ state: text }); b.listen(false); out.opened.push([label, ms, b.hash() === from.hash()]); copies.push({ b, label, until: ms + DAYS * D }); return b; };
  const end = marks[marks.length - 1] + DAYS * D;
  let k = 0, again = null;
  for (let t = 6 * HOUR; t <= end; t += 6 * HOUR) {
    while (k < marks.length && marks[k] < t) { step(a, marks[k]); const b = open(a, marks[k], `day ${(marks[k] / D).toFixed(3)}`); if (k === 0) again = { b, at: marks[k] + 7 * HOUR + 1234, of: marks[k] }; k++; }
    if (again && again.at < t) { step(again.b, again.at); open(again.b, again.at, `again, 7 hours on, from the one opened at day ${(again.of / D).toFixed(3)}`); again = null; }
    step(a, t);
    const live = copies.filter((c) => !c.done); if (!live.length) continue;
    const h = a.hash();
    for (const c of live) { step(c.b, t); if (c.b.hash() !== h) { out.parted.push([c.label, t, diff(a, c.b)]); c.done = true; } else if (t >= c.until) c.done = true; }
  }
  out.people = a.S.people.length; out.end = end; out.lived = copies.map((c) => [c.label, c.until]);
  console.log(JSON.stringify(out));
}

if (process.argv[2] === '--one') one(+process.argv[3], +process.argv[4], process.argv[5].split(',').map(Number)).catch((e) => { console.error(e); process.exit(1); });
else (async () => {
  const T = H.tests('RS0'), jobs = Math.max(1, Math.min(4, require('os').cpus().length));
  const cases = [...CASES, ...(process.env.RS0_LONG ? LONG : [])];
  await H.pool(cases.slice().reverse(), jobs, async ([seed, gen, at]) => {
    const r = await H.run([path.join('test/saga/RS0.cjs'), '--one', seed, gen, at.join(',')]);
    const line = r.out.trim().split('\n').reverse().find((l) => l.startsWith('{')), o = line ? JSON.parse(line) : null;
    const name = `seed ${seed}, land ${gen}`;
    if (!o) { T.check(`${name}: lived`, false, r.out.slice(-600)); return; }
    const ok = o.opened.every((x) => x[2]);
    T.check(`${name}: every world opened from a save has the saved world's hash (${o.opened.map((x) => x[0]).join('; ')})`, ok, ok ? '' : JSON.stringify(o.opened));
    T.check(`${name}: each opened world lives on as the one that never stopped, ${DAYS} days and more after it was opened (${o.people} people at the end, in ${r.secs.toFixed(0)} s)`,
      !o.parted.length, o.parted.map(([l, t, d]) => `opened ${l}, parted by ${(t / 86400000).toFixed(2)}: ${d.join(', ')}`).join(' | '));
  });
  T.done();
})();
