// Build 27's grass laid over build 24, as test/page/R0.cjs and test/page/HL.cjs serve build 24 (R0_REF). Build 27 draws
// the grass anew (thicker on open ground; under thick grass a gap is the grass's own dark green shade, not a speck of
// soil; a softer tone field in the Saga: src/grass.js and demo/saga/page/groundview.js, test/page/GR.cjs), so build
// 24's picture of the Saga is no longer this tree's to the pixel. R0 and HL set the rest of the page against build 24 with
// the grass made build 27's on both sides:
//   src/grass.js   this tree's, served in build 24's place, its stamps made build 24's (so that build 24 loads one copy of
//                  each module)
//   demo/saga.js   build 24's, which painted the ground's mask before the page split moved that into groundview.js, with
//                  build 27's three changes to it made the same way (SAGA below)
// Nothing is written into build 24's copy: the two files are changed as they are served. Each change must be found once
// in build 24's demo/saga.js and once in this tree's groundview.js, or this says it is stale (the grass drawn anew again).
const fs = require('fs'), path = require('path');

// [build 24's text, build 27's] (the latter as this tree's demo/saga/page/groundview.js has it)
const SAGA = [
  ['r = Math.max(8, 140 + fert * 0.42);', 'r = Math.min(255, 205 + fert * 0.2);'],          // open grass grows thick
  ['const short = r * (1 - 0.45 * bent)', 'const short = r * (1 - 0.54 * bent)'],           // bent flat, as thin as before
  ["soil: '#3a2f2a' });", "soil: '#3a2f2a', soft: 1 });"],                                 // the softer tone field
];
const once = (text, s) => text.split(s).length === 2;

// {published path: Buffer} to serve in place of build 24's own files
function grassOver(root, ref) {
  const b = (fs.readFileSync(path.join(ref, 'saga.html'), 'utf8').match(/demo\/saga\.js\?b=(\d+)/) || [])[1];
  const ours = fs.readFileSync(path.join(root, 'demo/saga/page/groundview.js'), 'utf8');
  let saga = fs.readFileSync(path.join(ref, 'demo/saga.js'), 'utf8');
  const stale = SAGA.filter(([was, now]) => !once(saga, was) || !once(ours, now));
  if (!b || stale.length) throw new Error(`R0-grass: the graft of build 27's grass onto build 24 is stale (${stale.map(([was, now]) => `"${was}" in build 24's demo/saga.js or "${now}" in this tree's groundview.js not found once`).join('; ') || 'no stamp in build 24\'s saga.html'})`);
  for (const [was, now] of SAGA) saga = saga.replace(was, () => now);
  const grass = fs.readFileSync(path.join(root, 'src/grass.js'), 'utf8').replace(/\?b=\d+/g, `?b=${b}`);
  return { 'src/grass.js': Buffer.from(grass), 'demo/saga.js': Buffer.from(saga) };
}
module.exports = { grassOver, SAGA };
