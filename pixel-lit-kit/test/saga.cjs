// Headless checks of the Emberwick Saga core: no browser needed.
// Run: node test/saga.cjs
const path = require('path'), { pathToFileURL } = require('url');
(async () => {
  const { createSim, DAY, YEAR } = await import(pathToFileURL(path.join(__dirname, '../demo/saga/sim.js')));
  let fails = 0; const check = (name, ok, extra = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' · ' + extra : ''}`); if (!ok) fails++; };
  const a = createSim({ seed: 7 }), b = createSim({ seed: 7 });
  a.step(YEAR * 2); for (let i = 0; i < YEAR * 2 / 1.5; i++) b.step(1.5);
  check('same seed, different step sizes, same world', a.save() === b.save());
  const c = createSim({ state: a.save() }), f = a.fork(); a.step(YEAR); c.step(YEAR); f.step(YEAR);
  check('a saved world continues identically', a.save() === c.save());
  check('a forked world foresees the real future', a.save() === f.save());
  const g = a.fork(), before = g.S.events.length; g.god('lightning', g.S.villages[0].x + 3, g.S.villages[0].z + 3); g.step(YEAR); a.step(YEAR);
  check('an act of god changes the future', g.save() !== a.save() && g.S.events.length > before);
  a.step(YEAR * 6); const S = a.S;
  check('the people multiply', S.people.length > 11, `${S.people.length} alive after 10 years`);
  check('they build', S.buildings.filter((x) => x.kind === 'hut' && x.prog >= 1).length >= 4);
  check('people have died and are remembered', Object.keys(S.dead).length > 0);
  check('tales are told', S.tales.length > 0, `${S.tales.length} tales`);
  const caused = S.events.filter((e) => e.because.length);
  check('events have causes', caused.length > 10 && a.why(caused[caused.length - 1].id).length > 1);
  check('every person has a reason for what they do', S.people.filter((p) => p.age >= 16).every((p) => Array.isArray(p.why)));
  check('other seeds survive too', [3, 11].every((seed) => { const s = createSim({ seed }); s.step(YEAR * 5); return s.S.people.length >= 8; }));
  console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
})();
