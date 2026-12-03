// Stamp a build number on every file the pages load, so a browser can never run new code against an old cached module.
// Run: node tools/stamp.cjs 13      (then upload everything: every importing file changes)
// Each relative import becomes './file.js?b=13', the pages ask for their script and style with the same stamp,
// and the line the page shows while loading says 'kit build 13'.
const fs = require('fs'), path = require('path');
const build = process.argv[2];
if (!/^\d+$/.test(build || '')) { console.error('usage: node tools/stamp.cjs <build number>'); process.exit(1); }
const root = path.resolve(__dirname, '..'), changed = [];
const edit = (file, fn) => { const was = fs.readFileSync(file, 'utf8'), now = fn(was); if (now !== was) { fs.writeFileSync(file, now); changed.push(path.relative(root, file)); } };
const scripts = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? scripts(path.join(dir, e.name)) : e.name.endsWith('.js') ? [path.join(dir, e.name)] : []));
for (const file of [...scripts(path.join(root, 'src')), ...scripts(path.join(root, 'demo'))]) {
  edit(file, (s) => s.replace(/(\bfrom\s+')(\.{1,2}\/[^'?]+\.js)(\?b=\d+)?'/g, `$1$2?b=${build}'`).replace(/kit build \d+/g, `kit build ${build}`));
}
for (const name of fs.readdirSync(root)) if (name.endsWith('.html')) edit(path.join(root, name), (s) => s.replace(/(\.\/(?:demo|src)\/[^"'?]+\.(?:js|css))(\?b=\d+)?/g, `$1?b=${build}`));
console.log(`build ${build}: ${changed.length} files stamped`);
