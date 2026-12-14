// Build 57's dark timber look laid over build 24, as test/page/R0.cjs serves build 24 (R0_REF), beside the grass
// (R0-grass.cjs). Since build 57 the dark look is the only look (it was ?art=dark): the palette's timber, wattle, daub,
// thatch, clay and door are a step darker (demo/saga/page/props.js, Object.assign(PALETTE, ...)). So every post, rail,
// lamp, pole and fence of build 24's picture no longer matches this tree's to the pixel. R0 sets the rest of the page
// against build 24 with those colours made build 57's on both sides: build 24's demo/saga/props.js is served with each
// colour this tree lays over the palette put in place of its own. (The buildings whose look changed beyond these colours,
// the roofed ones, the tents and the ovens, are left out of both pictures: R0's ROOFED.)
// Nothing is written into build 24's copy: the file is changed as it is served. Each colour must be found once in build
// 24's palette, or this says it is stale.
const fs = require('fs'), path = require('path');

// {published path: Buffer} to serve in place of build 24's own files
function darkOver(root, ref) {
  const ours = fs.readFileSync(path.join(root, 'demo/saga/page/props.js'), 'utf8');
  const block = (ours.match(/^Object\.assign\(PALETTE, \{([\s\S]*?)^\}\);/m) || [])[1];
  if (!block) throw new Error('R0-dark: this tree\'s props.js lays no colours over the palette (Object.assign(PALETTE, ...)): the graft is stale');
  const now = [...block.matchAll(/(\w+): '(#[0-9a-f]{6})'/g)].map((m) => [m[1], m[2]]);
  let props = fs.readFileSync(path.join(ref, 'demo/saga/props.js'), 'utf8');
  const stale = [];
  for (const [k, c] of now) {
    const re = new RegExp(`(\\n\\s+(?:[^\\n]*, )?${k}: )'#[0-9a-f]{6}'`, 'g'), n = (props.match(re) || []).length;
    if (n !== 1) { stale.push(k); continue; }
    props = props.replace(re, (_, pre) => `${pre}'${c}'`);
  }
  if (!now.length || stale.length) throw new Error(`R0-dark: the graft of build 57's colours onto build 24 is stale (${stale.join(', ')} not found once in build 24's palette)`);
  return { 'demo/saga/props.js': Buffer.from(props) };
}
module.exports = { darkOver };
