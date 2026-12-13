// Stamp a build number on every file the pages load, so a browser can never run new code against an old cached module.
// Run: node tools/stamp.cjs 13      (then upload everything: every importing file changes)
// Each relative import becomes './file.js?b=13', the pages ask for their script and style with the same stamp,
// and the line the page shows while loading says 'kit build 13'.
const fs = require('fs'), path = require('path');
const build = process.argv[2];
if (build === '--csp') { const f = path.resolve(process.argv[3]); fs.writeFileSync(f, cspHashes(fs.readFileSync(f, 'utf8'))); console.log(`${f}: script hashes made`); process.exit(0); }
if (!/^\d+$/.test(build || '')) { console.error('usage: node tools/stamp.cjs <build number>   (or --csp <page.html>: its inline scripts\' hashes made again)'); process.exit(1); }
const root = path.resolve(__dirname, '..'), changed = [];
// A page whose Content-Security-Policy allows its inline scripts by their hashes ('sha256-...' in script-src: saga.html's and valley.html's
// import map and the few lines that load the page) has them made again from the scripts as they are after the stamp.
function cspHashes(html) {
  if (!/http-equiv="Content-Security-Policy"[^>]*'sha256-/.test(html)) return html;
  const hashes = [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${require('crypto').createHash('sha256').update(m[1], 'utf8').digest('base64')}'`);
  return html.replace(/(http-equiv="Content-Security-Policy"[^>]*?script-src 'self')((?: 'sha256-[A-Za-z0-9+/=]+')*)/, `$1 ${hashes.join(' ')}`);
}
const edit = (file, fn) => { const was = fs.readFileSync(file, 'utf8'), now = fn(was); if (now !== was) { fs.writeFileSync(file, now); changed.push(path.relative(root, file)); } };
const scripts = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? scripts(path.join(dir, e.name)) : e.name.endsWith('.js') ? [path.join(dir, e.name)] : []));
for (const file of [...scripts(path.join(root, 'src')), ...scripts(path.join(root, 'demo'))]) {
  edit(file, (s) => s.replace(/(\bfrom\s+')(\.{1,2}\/[^'?]+\.js)(\?b=\d+)?'/g, `$1$2?b=${build}'`).replace(/kit build \d+/g, `kit build ${build}`));
}
for (const name of fs.readdirSync(root)) if (name.endsWith('.html')) edit(path.join(root, name), (s) => cspHashes(s.replace(/(\.\/(?:demo|src)\/[^"'?]+\.(?:js|css))(\?b=\d+)?/g, `$1?b=${build}`)));
console.log(`build ${build}: ${changed.length} files stamped`);
