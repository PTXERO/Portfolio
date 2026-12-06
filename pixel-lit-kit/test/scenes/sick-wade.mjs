// Wading the shallows when it is cold leaves one wet for four hours after, and a chill starts to build while they stay
// out cold and wet; on a mild morning the same wade leaves nothing.
export default {
  name: 'sick-wade',
  about: "sickness, the cold river: one who wades into the shallows below Emberwick at 12 C is not soaked; the same wade at 5 C sets p.soak to 4 h on (soakHow 'river'), and staying out on the bank cold, a chill load builds with the river as its cause (p.chl, or a chill begun from it).",
  base: 's1_w912',
  setup(api) {
    const { S, C } = api, v = api.village(), L = C.landing(v);
    // (open bank with shallows beside it, near the landing)
    let bank = null, ford = null;
    for (let r = 1; r <= 6 && !bank; r++) for (let dz = -r; dz <= r && !bank; dz++) { const x = L[0], z = L[1] + dz; for (let dx = -r; dx <= r && !bank; dx++) if (api.open(x + dx, z) && S.land.kind[z * S.N + x + dx - 1] === api.SHALLOW) { bank = [x + dx + 0.5, z + 0.5]; ford = [x + dx - 0.5, z + 0.5]; } }
    const p = api.find('adult', { village: v.id, awake: true })[0], st = { calls: [] }, soak = C.sickSoak;
    C.sickSoak = (q, how) => { const r = soak(q, how); if (q === p) st.calls.push({ t: S.t, temp: S.weather.temp, how, soak: q.soak ?? null, soakHow: q.soakHow ?? null }); return r; };
    api.place(p, bank, { secs: 60 }); api.needs(p, { warm: 0.3, rest: 1, food: 1, thirst: 1 }); p.soak = undefined; p.chl = undefined;
    const wade = () => api.plan(p, 'idle', [['go', ...ford], ['do', 20, 'idle'], ['go', ...bank], ['do', 3 * 3600, 'idle']], 'Going down into the water.');
    api.weather('clear', { temp: 12, hold: true }); wade();
    api.at(4, () => { st.mild = { soak: p.soak ?? null, calls: st.calls.length }; api.weather('clear', { temp: 5, hold: true }); api.needs(p, { warm: 0.3 }); wade(); });
    Object.assign(api.my, { p, st, bank, ford });
  },
  minutes: 75,
  check(api) {
    const { p, st, bank, ford } = api.my, cold = st.calls.slice(st.mild?.calls ?? 0), c = cold.find((x) => x.temp < 8);
    const load = p.chl ? p.chl : p.sick?.k === 'chill' ? ['(a chill)', p.sick.how] : null;
    return [
      ['the shallows beside the bank', !!bank && !!ford, `${JSON.stringify(bank)} -> ${JSON.stringify(ford)}`],
      ['the mild wade was seen as a wade, and left them dry', !!st.mild && st.mild.calls > 0 && st.mild.soak == null, JSON.stringify(st.mild)],
      ['the cold wade soaked them for 4 h', !!c && c.soak === Math.round((c.t + 4) * 1000) / 1000 && c.soakHow === 'river', JSON.stringify(c)],
      ['a chill load built, with the river as its cause', !!load && (load[1] === 'river'), JSON.stringify(load)],
    ];
  },
};
