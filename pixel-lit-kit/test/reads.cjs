// The ratchet (plan r4, build 29): the places where the Saga's page looks inside the simulation may only become fewer.
// The page (demo/saga.js and demo/saga/page/*.js) is to end up shown only what messages bring (build 36: no page file
// looks inside the simulation), so from build 29 on every such place is counted, the count is kept in
// test/fixtures/page-reads.json, and this fails if it ever rises. New page code asks the simulation's own answers
// (sim.story, sim.why, sim.calendar ...) instead of reading its state.
// What is counted, in each file with its comments taken out:
//   S     the world's state as hub.js hands it on: every use of the name S in a file that imports it from hub.js (and
//         in hub.js, which holds it), but for the import itself. `const st = S` is one place; what is then read through
//         st is not seen, so an alias hides nothing that was not already one place.
//   L     the land (S.land), the same way, in a file that imports L from hub.js (and in hub.js)
//   sim.S, sim.C, hub.S, hub.L   the state, the sim's inner workings or the land, reached through the sim or the hub
// A call of the sim's own (sim.person(id), sim.why(id), sim.story.stories('year')) is not a place: that is the way in
// which stays. The count is a count of places in the source, not of reads while the page runs.
//   node test/reads.cjs            (well under a second)
//   node test/reads.cjs --write    writes today's count as the fixture: only ever to record a fall
const fs = require('fs'), path = require('path');
const root = process.env.ROOT || path.join(__dirname, '..'), FIX = path.join(__dirname, 'fixtures', 'page-reads.json');
const files = ['demo/saga.js', ...fs.readdirSync(path.join(root, 'demo/saga/page')).filter((f) => f.endsWith('.js')).sort().map((f) => `demo/saga/page/${f}`)];

// the source without its comments: a // comment begins a line or follows a space (never the // of a URL in a string,
// which follows a colon), and /* ... */
const bare = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((l) => l.replace(/(^|\s)\/\/.*$/, '$1')).join('\n');
function count(file) {
  const src = bare(fs.readFileSync(path.join(root, file), 'utf8')), isHub = file.endsWith('/hub.js');
  const imports = [...src.matchAll(/import\s*\{([^}]*)\}\s*from\s*'[^']*hub\.js[^']*';?/g)], names = new Set(imports.flatMap((m) => m[1].split(',').map((x) => x.trim())));
  let code = src; for (const m of imports) code = code.replace(m[0], '');
  const n = (re) => (code.match(re) || []).length, out = { S: 0, L: 0, through: n(/\b(?:sim|hub)\.(?:S|C|L)\b/g) };
  if (isHub || names.has('S')) out.S = n(/(?<![\w$.])S(?![\w$])/g);
  if (isHub || names.has('L')) out.L = n(/(?<![\w$.])L(?![\w$])/g);
  return out.S + out.L + out.through;
}
const now = {}; let total = 0; for (const f of files) { const c = count(f); if (c) now[f] = c; total += c; }

if (process.argv.includes('--write')) {
  fs.writeFileSync(FIX, JSON.stringify({ note: 'Places where the Saga page reads the world\'s state directly (test/reads.cjs). The total may only fall.', total, files: now }, null, 2) + '\n');
  console.log(`wrote ${path.relative(root, FIX)}: ${total} places in ${Object.keys(now).length} of ${files.length} files`); process.exit(0);
}
let failed = 0;
const check = (ok, label, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? ' - ' + detail : ''}`); if (!ok) failed++; };
if (!fs.existsSync(FIX)) { check(false, 'the count is on record', `no ${path.relative(root, FIX)}: node test/reads.cjs --write`); process.exit(1); }
const was = JSON.parse(fs.readFileSync(FIX, 'utf8'));
const moved = [...new Set([...Object.keys(now), ...Object.keys(was.files)])].map((f) => [f, (now[f] || 0) - (was.files[f] || 0)]).filter(([, d]) => d).sort((a, b) => b[1] - a[1]);
const say = moved.map(([f, d]) => `${path.basename(f)} ${d > 0 ? '+' : ''}${d}`).join(', ');
check(total <= was.total, `the page reads the world's state directly in ${total} places (on record: ${was.total}): no more than before`, total > was.total ? `${total - was.total} more: ${say}. Ask the simulation instead (sim.story, sim.why, a function of the sim's own), or take as many out elsewhere` : say || `${Object.keys(now).length} of ${files.length} files`);
if (total < was.total) console.log(`     (${was.total - total} fewer than on record: node test/reads.cjs --write records the fall)`);
check(files.every((f) => fs.existsSync(path.join(root, f))) && files.length >= 25, `every page file is counted (${files.length}: demo/saga.js and demo/saga/page/*.js)`);
const top = Object.entries(now).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([f, c]) => `${path.basename(f)} ${c}`).join(', ');
console.log(`     most: ${top}`);
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
