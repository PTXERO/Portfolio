// Maps made of square cells, softened by plain arithmetic.
//
// A world kept on a grid (tiles of grass, sand and water; footprints) has to become a smooth picture before the
// ground reads it, or every cell shows as a square. A 2D canvas can blur a picture (`context.filter`), but not in
// every browser: iPhones have no such thing, and a page that leans on it draws squares there and nowhere else.
// So the sum is done here, the same in every browser.
//
// softener(cells, px, blur) -> soften(source, channels, ax, az, bx, bz, out?) -> out
//   cells   cells along one side of the grid
//   px      pixels of the picture to one cell
//   blur    how far a cell spreads: the standard deviation of a Gaussian, in cells
// soften() works out the pixels [ax, bx) x [az, bz) of the picture of `source` (cells * cells * channels numbers, row
// by row; any numbers, also below nought): each pixel is the mean of the cells around it, weighed by how much of
// the Gaussian placed on the pixel falls in each cell. Past the edge of the grid the edge goes on. The pixels come
// back row by row in `out` (a Float32Array is made if none is given).
// Any rectangle gives exactly the numbers the whole picture would, so a change to a few cells costs their
// surroundings and no more. A cell reaches `soften.reach` cells beyond itself.

const erf = (x) => { const a = Math.abs(x), t = 1 / (1 + 0.3275911 * a), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a); return x < 0 ? -y : y; };

export function softener(cells, px, blur) {
  // The share of each nearby cell in each of the `px` pixels across a cell. Shares too small to see are left out,
  // so every pixel reads the same few cells: `taps` of them, starting `first[f]` cells from its own.
  const wide = Math.ceil(blur * 4) + 1, all = 2 * wide + 1, full = new Float64Array(px * all), s = Math.max(1e-6, blur) * Math.SQRT2;
  let taps = 1;
  for (let f = 0; f < px; f++) {
    const u = (f + 0.5) / px; let lo = all, hi = -1;
    for (let k = -wide; k <= wide; k++) { const w = 0.5 * (erf((k + 1 - u) / s) - erf((k - u) / s)); full[f * all + k + wide] = w; if (w >= 0.004) { lo = Math.min(lo, k + wide); hi = Math.max(hi, k + wide); } }
    taps = Math.max(taps, hi - lo + 1);
  }
  const share = new Float32Array(px * taps), first = new Int32Array(px); let low = 0, high = 0;
  for (let f = 0; f < px; f++) {
    let at = 0, most = -1;                                                   // the run of `taps` cells that holds the most
    for (let a = 0; a + taps <= all; a++) { let sum = 0; for (let k = 0; k < taps; k++) sum += full[f * all + a + k]; if (sum > most + 1e-12) { most = sum; at = a; } }
    for (let k = 0; k < taps; k++) share[f * taps + k] = full[f * all + at + k] / most;
    first[f] = at - wide; low = Math.min(low, first[f]); high = Math.max(high, first[f] + taps - 1);
  }
  let rows = new Float32Array(0);
  function soften(source, channels, ax, az, bx, bz, out) {
    const w = bx - ax, h = bz - az, line = w * channels, c0 = Math.floor(az / px) + low, n = Math.floor((bz - 1) / px) + high - c0 + 1, last = cells - 1;
    if (rows.length < n * line) rows = new Float32Array(n * line);
    if (!out) out = new Float32Array(h * line);
    // across: every row of cells that matters, spread along the pixels
    for (let r = 0; r < n; r++) {
      const cz = c0 + r, base = (cz < 0 ? 0 : cz > last ? last : cz) * cells * channels;
      for (let x = ax, o = r * line; x < bx; x++) {
        const cx = Math.floor(x / px), f = x - cx * px, from = cx + first[f], t = f * taps;
        if (from >= 0 && from + taps <= cells) {                             // nearly always: no edge of the grid in reach
          const p = base + from * channels;
          if (channels === 1) { let v = 0; for (let k = 0; k < taps; k++) v += share[t + k] * source[p + k]; rows[o++] = v; }
          else for (let c = 0; c < channels; c++) { let v = 0; for (let k = 0, q = p + c; k < taps; k++, q += channels) v += share[t + k] * source[q]; rows[o++] = v; }
        } else for (let c = 0; c < channels; c++) {
          let v = 0;
          for (let k = 0; k < taps; k++) { const q = from + k; v += share[t + k] * source[base + (q < 0 ? 0 : q > last ? last : q) * channels + c]; }
          rows[o++] = v;
        }
      }
    }
    // down: every row of pixels from the rows of cells around it
    for (let z = az, o = 0; z < bz; z++) {
      const cz = Math.floor(z / px), f = z - cz * px, t = f * taps, from = (cz + first[f] - c0) * line;
      for (let k = 0; k < taps; k++) {
        const g = share[t + k], row = from + k * line;
        if (k === 0) for (let i = 0; i < line; i++) out[o + i] = g * rows[row + i]; else for (let i = 0; i < line; i++) out[o + i] += g * rows[row + i];
      }
      o += line;
    }
    return out;
  }
  soften.reach = Math.max(-low, high);
  soften.taps = taps;
  return soften;
}
