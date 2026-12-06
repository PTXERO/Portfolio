// What fouls the water at the landing is worked out from what lies above it: fresh graves of the flux 20 m upstream foul
// it past 10; a well dug beside the landing draws a third or less of that. A fresh grave of the spotted fever adds the
// plain 2 of any fresh grave, never the flux's 10 on top.
export default {
  name: 'sick-graves',
  about: "sickness, water: three fresh flux graves 20 m upstream of Emberwick's landing give fouling >= 10 where the water is drawn; with a well within 2.5 m of that spot it is <= 30% of that. A fresh spotted-fever grave adds exactly 2 at its own foot where a flux grave adds 12, and at the landing a sixth of what the same grave would add were it the flux's (C.foulAt).",
  base: 's1_w912',
  setup(api) {
    const { S, C } = api, v = api.village(), L = C.landing(v);
    // (where water is drawn at the landing: a step from the bank toward the water, as a fetcher stands)
    const dp = [L[0] + 0.5 + (L[2] - L[0]) * 0.2, L[1] + 0.5 + (L[3] - L[1]) * 0.2], foul = () => C.foulAt(dp[0], dp[1]);
    // (ground by the water: open land with the river within a few metres)
    const byWater = (x, z) => { for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) if (api.water(x + dx, z + dz)) return true; return false; };
    const spots = (z, n) => { const out = []; for (let d = 0; d <= 20 && out.length < n; d++) for (const x of [L[0] - d, L[0] + d]) if (out.length < n && !out.some((o) => o[0] === x) && api.open(x, z) && byWater(x, z)) out.push([x, z]); return out; };
    const bearer = api.find('adult', { village: v.id })[0];
    // (a death, and the burial at the spot given: the sim's own C.die and FX.bury)
    const bury = (p, cause, [gx, gz]) => { api.die(p, cause); C.FX.bury(bearer, p.id, gx, gz); api.settle(); return S.graves[S.graves.length - 1]; };
    const dead = api.find('adult', { village: v.id, not: [bearer] }).slice(-4);
    const st = { L, dp, f0: foul() };
    // the spotted fever first, a few metres above the landing
    const [ps] = spots(L[1] - 4, 1), atPs = () => C.foulAt(ps[0] + 0.5, ps[1] + 0.5);
    st.footBefore = atPs()[0]; st.landBefore = foul()[0];
    st.pox = bury(dead[0], 'of the spotted fever', ps);
    st.footPox = atPs()[0]; st.landPox = foul()[0];
    // (the same grave, were it the flux's: a copy of the world in which they died of the flux)
    { const c = api.copy(); c.S.dead[dead[0].id].cause = 'of the flux'; st.footAsFlux = c.C.foulAt(ps[0] + 0.5, ps[1] + 0.5)[0]; st.landAsFlux = c.C.foulAt(dp[0], dp[1])[0]; }
    // then three of the flux, 20 m upstream
    st.up = spots(L[1] - 20, 3); st.before = foul()[0];
    st.flux = st.up.map((s, i) => bury(dead[i + 1], 'of the flux', s));
    st.after = foul();
    // and a well beside the landing (inside 2.5 m of where the water is drawn)
    let wspot = null; for (let r = 1; r <= 2 && !wspot; r++) for (let dz = -r; dz <= r && !wspot; dz++) for (let dx = -r; dx <= r && !wspot; dx++) { const x = L[0] + dx, z = L[1] + dz; if (api.open(x, z) && Math.hypot(x + 0.5 - dp[0], z + 0.5 - dp[1]) < 2.5) wspot = [x, z]; }
    st.wspot = wspot; if (wspot) C.raise(v, 'well', wspot[0], wspot[1], true, { owner: bearer.id });
    st.withWell = foul();
    Object.assign(api.my, { st });
  },
  minutes: 0,
  check(api) {
    const { st } = api.my, near = (a, b, e = 0.0011) => Math.abs(a - b) <= e, flux = st.after[0] - st.before;
    return [
      ['three flux graves 20 m upstream, by the water', st.flux.length === 3 && st.up.every((s) => s[1] === st.L[1] - 20), JSON.stringify(st.up)],
      ['they foul the landing past 10', flux >= 10 && st.after[0] >= 10, `${st.before} -> ${st.after[0]} (the graves: +${flux.toFixed(3)}); top source ${JSON.stringify(st.after[1])}`],
      ['the top source named is one of those graves', st.after[1]?.[3] === 'grave' && st.flux.some((g) => g.who === st.after[1][4]), JSON.stringify(st.after[1])],
      ['a well beside the landing (within 2.5 m)', !!st.wspot, JSON.stringify(st.wspot)],
      ['with the well, 30% of that or less', st.withWell[0] <= 0.3 * st.after[0], `${st.withWell[0]} vs ${st.after[0]} (${(100 * st.withWell[0] / st.after[0]).toFixed(1)}%)`],
      ['a fresh spotted-fever grave adds exactly 2 at its foot', near(st.footPox - st.footBefore, 2), `${st.footBefore} -> ${st.footPox}`],
      ['the same grave of the flux would add 12 there', near(st.footAsFlux - st.footBefore, 12), `${st.footBefore} -> ${st.footAsFlux}`],
      ['at the landing, the spotted fever adds a sixth of the flux', st.landPox > st.landBefore && near((st.landAsFlux - st.landBefore) / 6, st.landPox - st.landBefore, 0.002), `+${(st.landPox - st.landBefore).toFixed(3)} vs +${(st.landAsFlux - st.landBefore).toFixed(3)}`],
    ];
  },
};
