// SW0: the word for a place (build 64). A place is a "settlement" wherever one is meant generically; "Village" is only a
// standing (Camp, Hamlet, Village, Town). About half a minute.
//   node test/saga/SW0.cjs           (SAGA_DIR=<sim folder> to test another copy)
// 1. Every string in the sim, the pages and the server (demo/saga, demo/saga.js, demo/valley, server/src, the .html
//    pages) is read for the words village and villages. Allowed: a code key ('village', data-act="village", village:<id>),
//    the standing word Village, and the old sayings and tales listed below, which are the villagers' own words.
// 2. A world of each land lived sixty days: no line it says (the chronicle, every mind, say and reason, the sagas and
//    the tales) uses the word but in those sayings and tales.
const H = require('./harness.cjs');
const T = H.tests('SW0');
const fs = require('fs'), path = require('path');

// the villagers' own words: sayings, tales and an old save's tale brought forward, kept as they were
const SAID = [
  'when the old village drowned', 'kept a whole village alive', 'salt enough for a whole village', 'A fire shared is a village.',
  'A village is counted in its children.', 'while the whole village slept', 'as the village had come to tell it',
];
const STANDING = ['Village', '<span>Village</span>'];
const CODE = [/data-act="village"/g, /\bvillages?:/g, /^villages?$/];

function literals(src) {
  const out = [];
  src.split('\n').forEach((ln, i) => {
    if (/^\s*(\/\/|\*)/.test(ln)) return;
    ln = ln.replace(/([;,{])\s+\/\/ .*$/, '$1');                              // a comment after the code
    const re = /'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g; let m;
    while ((m = re.exec(ln))) out.push([i + 1, (m[1] ?? m[2] ?? m[3]).replace(/\$\{[^}]*\}/g, ' ').replace(/\$\{.*$/, ' ')]);
  });
  return out;
}
function files() {
  const R = H.ROOT, list = [], js = (d) => fs.readdirSync(path.join(R, d)).filter((f) => f.endsWith('.js')).map((f) => path.join(d, f));
  list.push(...js('demo/saga'), ...js('demo/saga/tell'), ...js('demo/saga/page'), ...js('demo/valley'), ...js('server/src'), 'demo/saga.js');
  list.push(...fs.readdirSync(R).filter((f) => f.endsWith('.html')));
  return list.filter((f) => fs.existsSync(path.join(R, f)));
}
const generic = (s) => {
  let x = s; for (const re of CODE) x = x.replace(re, ' '); for (const p of SAID) x = x.split(p).join(' ');
  if (STANDING.includes(x.trim())) return false; for (const p of STANDING.slice(1)) x = x.split(p).join(' ');
  return /\bvillages?\b/i.test(x);
};

(async () => {
  // ---- 1. the strings
  { const bad = [], F = files();
    for (const f of F) {
      const src = fs.readFileSync(path.join(H.ROOT, f), 'utf8');
      if (f.endsWith('.html')) { src.split('\n').forEach((ln, i) => { if (/\bvillages?\b/i.test(ln.replace(/<script[\s\S]*$/, ''))) bad.push(`${f}:${i + 1}`); }); continue; }
      for (const [n, s] of literals(src)) if (generic(s)) bad.push(`${f}:${n}: ${s.slice(0, 120)}`);
    }
    T.check(`no string in ${F.length} files calls a place a village, but the standing and the old sayings`, F.length > 60 && !bad.length, bad.slice(0, 8).join('\n'));
    T.check('the standing word is there: Camp, Hamlet, Village, Town', /word: 'Village'/.test(fs.readFileSync(path.join(H.DIR, 'standing.js'), 'utf8')), '');
    T.check('the checker catches one: "the village went hungry" is generic, "Hamlet · 24 of 30" and data-act="village" are not', generic('the village went hungry') && !generic('Hamlet · 24 of 30') && !generic('<button data-act="village">') && !generic('Village'), '');
  }
  // ---- 2. what a lived world says
  const M = await H.sim(), { derivedText } = await import(require('url').pathToFileURL(path.join(H.ROOT, 'tools/saga-bench.mjs')).href);
  for (const [seed, gen] of [[7, 1], [7, 2]]) {
    const t0 = Date.now(), w = M.createSim({ seed, ...(gen > 1 ? { gen } : {}) });
    for (let d = 0; d < 60; d++) w.stepMs(24 * M.MS);
    const lines = derivedText(w).split('\n').filter((l) => generic(l));
    T.check(`a world of land ${gen} (seed ${seed}) lived sixty days says "settlement" for a place`, !lines.length, lines.slice(0, 5).join('\n'));
    console.log(`  (${T.lap(t0)})`);
  }
  T.done();
})().catch((e) => { console.error(e); process.exit(1); });
