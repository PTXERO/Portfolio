// The app's icon, made from the game's own flame (the twelve-by-ten pixel drawing the valley page shows while it
// loads: demo/valley/dom.js PX.flame and its two colours, on the page's own dark ground). Nothing is fetched.
// Run: node tools/make-icon.cjs      -> icon.png (256 x 256) and icon.ico (16 to 256) beside package.json
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const dom = fs.readFileSync(path.join(__dirname, '..', '..', 'demo', 'valley', 'dom.js'), 'utf8');
const rows = /\bflame: \[([^\]]+)\]/.exec(dom)[1].match(/'[^']+'/g).map((s) => s.slice(1, -1));
const cols = /\bflame: \['(#[0-9A-Fa-f]{6})', '(#[0-9A-Fa-f]{6})'\]/.exec(dom).slice(1, 3);
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const INK = { '#': rgb(cols[0]), o: rgb(cols[1]) }, GROUND = rgb('#1b1310');

// The picture at one size: RGBA, the ground a square with its corners cut, the flame in whole pixels at its middle.
function draw(size) {
  const px = Buffer.alloc(size * size * 4), w = rows[0].length, h = rows.length;
  const s = Math.max(1, Math.floor((size * 0.84) / w)), x0 = Math.floor((size - w * s) / 2), y0 = Math.floor((size - h * s) / 2);
  const cut = Math.max(1, Math.round(size / 16));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const ex = Math.min(x, size - 1 - x), ey = Math.min(y, size - 1 - y);
    if (ex + ey < cut) continue;                                         // (a cut corner: left clear)
    const gx = Math.floor((x - x0) / s), gy = Math.floor((y - y0) / s);
    const ch = gx >= 0 && gx < w && gy >= 0 && gy < h && x >= x0 && y >= y0 ? rows[gy][gx] : '.';
    const c = INK[ch] || GROUND, i = (y * size + x) * 4;
    px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
  }
  return px;
}
function png(size, px) {
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const body = Buffer.concat([Buffer.from(type), data]), crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(body) >>> 0); return Buffer.concat([len, body, crc]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; head[9] = 6;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
// One picture of an .ico as Windows has always read them: a 32-bit bitmap, bottom row first, and its mask.
function bmp(size, px) {
  const head = Buffer.alloc(40); head.writeUInt32LE(40, 0); head.writeInt32LE(size, 4); head.writeInt32LE(size * 2, 8); head.writeUInt16LE(1, 12); head.writeUInt16LE(32, 14);
  const body = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = (y * size + x) * 4, o = ((size - 1 - y) * size + x) * 4; body[o] = px[i + 2]; body[o + 1] = px[i + 1]; body[o + 2] = px[i]; body[o + 3] = px[i + 3]; }
  const maskRow = Math.ceil(size / 32) * 4, mask = Buffer.alloc(maskRow * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (px[(y * size + x) * 4 + 3] === 0) mask[(size - 1 - y) * maskRow + (x >> 3)] |= 0x80 >> (x & 7);
  return Buffer.concat([head, body, mask]);
}
function ico(sizes) {
  const pics = sizes.map((n) => (n >= 256 ? png(n, draw(n)) : bmp(n, draw(n))));
  const dir = Buffer.alloc(6 + 16 * sizes.length); dir.writeUInt16LE(1, 2); dir.writeUInt16LE(sizes.length, 4);
  let at = dir.length;
  sizes.forEach((n, i) => { const o = 6 + 16 * i; dir[o] = n >= 256 ? 0 : n; dir[o + 1] = n >= 256 ? 0 : n; dir.writeUInt16LE(1, o + 4); dir.writeUInt16LE(32, o + 6); dir.writeUInt32LE(pics[i].length, o + 8); dir.writeUInt32LE(at, o + 12); at += pics[i].length; });
  return Buffer.concat([dir, ...pics]);
}
const out = path.join(__dirname, '..');
fs.writeFileSync(path.join(out, 'icon.png'), png(256, draw(256)));
fs.writeFileSync(path.join(out, 'icon.ico'), ico([16, 24, 32, 48, 64, 256]));
console.log('icon.png and icon.ico made');
