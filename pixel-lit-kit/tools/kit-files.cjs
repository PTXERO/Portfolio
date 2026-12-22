// The list of the files that make up the kit as the site serves it: kit-files.json, at the kit's top.
// Run: node tools/kit-files.cjs            (after tools/stamp.cjs and every other change to a served file; then upload
//                                           kit-files.json LAST, after every file it names is on the site)
//      node tools/kit-files.cjs --check    (says whether the list on disk is the list of the files as they are; exit 1 if not)
// The desktop app (desktop/) reads this list from the site to learn that a newer build is there, fetches the files it
// names, and switches to them only when each one's size and SHA-256 are the list's. A build shipped without a fresh
// list leaves the desktop app on the build before.
// What is listed: the pages at the top (*.html) and everything under demo/, src/, vendor/ and prev/ of a kind the site
// serves (desktop/lib/kit.cjs holds the rules). Not listed: README.md, server/, test/, tools/, desktop/.
const fs = require('fs'), path = require('path');
const { scanKit, listText, parseList, LIST_NAME } = require('../desktop/lib/kit.cjs');
const root = path.resolve(__dirname, '..'), file = path.join(root, LIST_NAME);
const list = scanKit(root), text = listText(list);
if (!parseList(text)) { console.error('the list made is not one the app would take'); process.exit(1); }
if (process.argv[2] === '--check') {
  let was = null; try { was = fs.readFileSync(file, 'utf8'); } catch { /* none */ }
  if (was === text) { console.log(`${LIST_NAME}: up to date (build ${list.build}, ${list.files.length} files)`); process.exit(0); }
  console.error(`${LIST_NAME} is ${was == null ? 'missing' : 'out of date'}: run node tools/kit-files.cjs`); process.exit(1);
}
fs.writeFileSync(file, text);
console.log(`${LIST_NAME}: build ${list.build}, ${list.files.length} files, ${list.files.reduce((a, f) => a + f[1], 0)} bytes, digest ${list.digest.slice(0, 12)}`);
