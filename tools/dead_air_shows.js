// Can every special night be cleared, whoever you play and whatever you carry?
// A bot that plays each show the way a practised person would takes the same season state into the same episode
// twice: once as a plain CLASSIC night, once as the special. A special is "passable" when its clear rate holds up
// against the classic one for that contestant, charm, heat and kit.
//   node tools/dead_air_shows.js who   [samples]     every contestant x every special, at several points in a season
//   node tools/dead_air_shows.js charm [samples]     every lucky charm
//   node tools/dead_air_shows.js heat  [samples]     heat 0, 3, 6, 10
//   node tools/dead_air_shows.js kit   [samples]     every gimmick on its own, maxed, on every special
const D = require('../dead-air/game.js');
const MODE = process.argv[2] || 'who', SAMPLES = +process.argv[3] || 40, ERR = (+process.env.ERR || 45) / 1000, DT = 1 / 60;
const SHOWS = ['waterfall', 'auction', 'ring', 'match', 'claw', 'reels', 'stack', 'plinko'];
let R = 1; const rnd = () => { R = (R * 1103515245 + 12345) & 0x7fffffff; return R / 0x7fffffff; };
const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd() * 0.999999)) * Math.cos(6.283185 * rnd());
const tvAt = (g, j) => j >= 0 && j < g.n && g.strip[j].kind === 'dead' && g.strip[j].state === 'up';

// One round, played sensibly for whichever show is on.
function playRound(g) {
  let guard = 0, lastRow = -1, idle = 0;
  while ((g.phase === 'sweep' || g.phase === 'resolve') && guard++ < 200000) {
    if (g.phase === 'resolve') {
      if (g.ball && g.ball.row !== lastRow && g.ball.nudges > 0) {      // PLINKO: steer the main ball off a TV or an empty bin
        const at = g.plinkoPath()[6], q = g.strip[at]; lastRow = g.ball.row;
        if (tvAt(g, at) || !g.isUp(at)) g.buzz();
      }
      g.step(DT); continue;
    }
    lastRow = -1;
    const need = g.target(g.ep) - g.total, pot = g.score(), last = g.roundsLeft === 1;
    if (g.clock <= 0) { if (!g.bank()) g.endRound(g.score(), false); continue; }
    const reach = g.reach(), tvs = reach.filter(j => tvAt(g, j)).length;
    if (g.buzzes > 0 && pot >= need) { if (g.bank()) continue; }
    if (g.buzzes > 0 && !last && tvs >= Math.max(4, reach.length * 0.6)) { if (g.bank()) continue; }      // too dangerous to go on
    if (tvs >= 4) g.slowmo();
    let wait = 0.55 + rnd() * 0.8; while (wait > 0 && g.phase === 'sweep') { g.step(DT); wait -= DT; }
    if (g.phase !== 'sweep') continue;
    const rc = g.reach(), up = g.upList().filter(j => rc.indexOf(j) >= 0);
    let tgt = -1;
    if (g.show('stack')) tgt = g.stackA + Math.floor((g.stackW - 1) / 2);                        // square on the tower
    else if (g.show('match') && g.openAt >= 0) {                                                 // find the twin (memory is good, not perfect)
      const o = g.strip[g.openAt], twin = up.find(j => j !== g.openAt && g.strip[j].kind === o.kind && g.strip[j].val === o.val), others = up.filter(j => j !== g.openAt);
      tgt = twin != null && rnd() < 0.75 ? twin : others.length ? others[Math.floor(rnd() * others.length)] : g.openAt;
    } else if (g.show('reels') && g.line.length) {                                               // match what is already on the line if this reel has it
      const face = j => g.strip[j].kind + (g.strip[j].kind === 'cash' ? ':' + g.strip[j].val : ''), same = up.filter(j => g.line.indexOf(face(j)) >= 0);
      if (same.length) tgt = same[Math.floor(rnd() * same.length)];
    }
    if (tgt < 0) {
      if (!up.length) { if (++idle > 600) { if (!g.bank()) g.endRound(g.score(), false); } continue; }
      idle = 0;
      const safe = up.filter(j => !tvAt(g, g.nb(j, -1)) && !tvAt(g, g.nb(j, 1))), pool = safe.length ? safe : up;
      if (g.is('auction')) { const top = Math.max.apply(null, pool.map(j => g.bid(g.strip[j]))); const best = pool.filter(j => g.bid(g.strip[j]) >= top); tgt = best[Math.floor(rnd() * best.length)]; }
      else tgt = pool[Math.floor(rnd() * pool.length)];
    }
    g.setLight(Math.max(0.001, Math.min(g.n - 0.001, tgt + 0.5 + gauss() * ERR * g.speed())));
    g.buzz();
  }
  return guard < 200000;
}
// A whole episode from startEpisode to a result. Returns 'clear', 'over' or 'stall'.
function playEpisode(g, fmt) {
  g.startEpisode(fmt);
  if (fmt && g.format.id !== fmt) return 'nostart';
  for (let k = 0; k < 40; k++) {
    if (!playRound(g)) return 'stall';
    g.events.length = 0;
    for (let t = 0; t < 6 && (g.phase === 'tally' || g.phase === 'ask'); t++) { if (g.phase === 'tally') g.next(); else g.answer(rnd() < 0.5); }      // (taking the host's offer sits a round out, which is another tally)
    if (g.phase === 'cleared' || g.phase === 'won') return 'clear';
    if (g.phase === 'over') return 'over';
    if (g.phase !== 'sweep' && g.phase !== 'resolve') return 'phase:' + g.phase;
  }
  return 'stall';
}
function between(g) {
  g.openWheel(); g.takeOffer(Math.floor(rnd() * 3));
  while (g.spins > 0) g.spin();
  g.wheelDone();
  if (g.phase === 'pick') { const lanes = [0, 1, 2].filter(l => g.canReach(l)); g.pickFormat(lanes[Math.floor(rnd() * lanes.length)]); }
  if (g.phase === 'event') g.answerEvent(rnd() < 0.5);
  while (g.phase === 'wheel' && g.spins > 0) g.spin();
  g.wheelDone();
}
// A season played up to the wheel before episode `ep`, so the kit is one a player would really have by then.
function seasonTo(seed, who, ep, opts) {
  for (let tries = 0; tries < 60; tries++) {
    R = seed * 7919 + tries * 104729 + 17;
    const g = new D.Game(seed * 1000 + tries, who, {}, D.EPISODES, opts || {});
    let ok = true;
    while (g.ep < ep - 1) { const r = playEpisode(g); if (r !== 'clear' || g.phase === 'won') { ok = false; break; } between(g); }
    if (ok) return g;
  }
  return null;
}
// A copy of the state between episodes (startEpisode reseeds the dice, so both copies get the same night).
function clone(x, seen) {
  if (x === null || typeof x !== 'object') return x;
  seen = seen || new Map(); if (seen.has(x)) return seen.get(x);
  let y;
  if (Array.isArray(x)) { y = []; seen.set(x, y); x.forEach(v => y.push(clone(v, seen))); return y; }
  if (x instanceof Set) { y = new Set(); seen.set(x, y); x.forEach(v => y.add(clone(v, seen))); return y; }
  if (x instanceof Map) { y = new Map(); seen.set(x, y); x.forEach((v, k) => y.set(k, clone(v, seen))); return y; }
  y = Object.create(Object.getPrototypeOf(x)); seen.set(x, y);
  Object.keys(x).forEach(k => { y[k] = clone(x[k], seen); });
  return y;
}
// Clear rate of `fmt` and of CLASSIC from the same states.
function compare(states, fmt, prep) {
  const out = { n: 0, show: 0, classic: 0, odd: {} };
  states.forEach((g0, k) => {
    [['classic', 'classic'], [fmt, 'show']].forEach(([f, key]) => {
      const g = clone(g0); if (prep) prep(g); R = 31 * (k + 1) + f.length;
      let r; try { r = playEpisode(g, f); } catch (e) { r = 'ERROR ' + e.message; }
      if (r === 'clear') out[key]++; else if (r !== 'over') out.odd[f + ' ' + r] = (out.odd[f + ' ' + r] || 0) + 1;
    });
    out.n++;
  });
  return out;
}
const pct = (a, n) => n ? Math.round(100 * a / n) : 0;
const cell = c => (pct(c.show, c.n) + '').padStart(3) + '/' + (pct(c.classic, c.n) + '').padEnd(3);
// Flag a cell when the special is clearly worse than the same night played straight, or anything broke.
const flag = c => Object.keys(c.odd).length ? '!' : c.n >= 8 && c.classic >= 0.25 * c.n && c.show < 0.5 * c.classic ? '*' : ' ';
const flags = [];
function row(label, cells, tags) {
  console.log(label.padEnd(22) + cells.map((c, i) => { const f = flag(c); if (f !== ' ') flags.push(label.trim() + ' / ' + tags[i] + ': special ' + pct(c.show, c.n) + '% vs classic ' + pct(c.classic, c.n) + '%' + (Object.keys(c.odd).length ? ' ' + JSON.stringify(c.odd) : '')); return cell(c) + f; }).join(' '));
}
const head = t => console.log('\n' + t + '\n' + 'special % / classic %'.padEnd(22) + SHOWS.map(s => s.slice(0, 7).padEnd(8)).join(' '));

module.exports = { D, playRound, playEpisode, seasonTo, clone, compare, seed: v => { R = v; } };
if (require.main !== module) return;
if (MODE === 'who') {
  for (const ep of [2, 4, 5, 8, 10, 13, 15]) {
    head('EPISODE ' + ep + (ep % 5 === 0 ? ' (act finale, with its boss)' : '') + '  target ' + D.TARGETS[ep - 1]);
    for (const c of D.CONTESTANTS) {
      const states = []; for (let s = 1; states.length < SAMPLES && s < SAMPLES * 3; s++) { const g = seasonTo(s + ep * 100, c.id, ep); if (g) states.push(g); }
      row(c.id + ' (' + states.length + ')', SHOWS.map(f => compare(states, f)), SHOWS);
    }
  }
} else if (MODE === 'charm') {
  for (const ep of [3, 9]) {
    head('CHARMS, THE ROOKIE, EPISODE ' + ep);
    for (const ch of [null].concat(D.CHARMS.map(c => c.id))) {
      const states = []; for (let s = 1; states.length < SAMPLES && s < SAMPLES * 3; s++) { const g = seasonTo(s + ep * 100, 'rookie', ep, { charm: ch }); if (g) states.push(g); }
      row((ch || 'no charm') + ' (' + states.length + ')', SHOWS.map(f => compare(states, f)), SHOWS);
    }
  }
} else if (MODE === 'heat') {
  for (const ep of [3, 9]) {
    head('HEAT, THE ROOKIE, EPISODE ' + ep);
    for (const h of [0, 3, 6, 10]) {
      const states = []; for (let s = 1; states.length < SAMPLES && s < SAMPLES * 4; s++) { const g = seasonTo(s + ep * 100, 'rookie', ep, { heat: h }); if (g) states.push(g); }
      row('heat ' + h + ' (' + states.length + ')', SHOWS.map(f => compare(states, f)), SHOWS);
    }
  }
} else if (MODE === 'kit') {
  // every gimmick alone at its top level, on top of a season kit at episode 4: does adding it break a special?
  const ep = 4, base = []; for (let s = 1; base.length < SAMPLES && s < SAMPLES * 3; s++) { const g = seasonTo(s + 900, 'rookie', ep); if (g) base.push(g); }
  head('ONE GIMMICK AT ITS TOP LEVEL, ADDED TO AN EPISODE-4 KIT');
  row('(nothing added)', SHOWS.map(f => compare(base, f)), SHOWS);
  for (const x of D.GIMMICKS) row(x.id, SHOWS.map(f => compare(base, f, g => { g.levels[x.id] = x.max; if (g.checkEvo) g.checkEvo(); })), SHOWS);
}
console.log('\n' + (flags.length ? flags.length + ' flagged (* special clears under half as often as classic, ! something broke):\n  ' + flags.join('\n  ') : 'nothing flagged'));
