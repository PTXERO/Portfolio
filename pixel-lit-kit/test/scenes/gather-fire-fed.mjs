// A festival due at dusk with a fire that will burn past its end: nobody fetches wood for it.
export default {
  name: 'gather-fire-fed',
  about: 'why-gather-fire (build 27): a festival due at half past five with the fire burning, fuel to last past ten when it ends, and wood in the store: nobody weighs feeding the fire for the festival, nobody carries wood to it, and the fire burns through the dusk into the dark.',
  base: 's1_w912',
  at: 16.5,
  setup(api) {
    api.weather('clear', { temp: 15, hold: true });
    const v = api.village(2341), day = Math.floor(api.S.t / 24) * 24;
    api.store(v, { wood: 8 }); api.fire(v, true, 8);                      // (eight hours: out after half past midnight)
    const g = api.festival(v, { at: day + 17.5 });
    const seen = { weighed: [], fed: [], out: 0 };
    const stoke = api.C.FX.stoke; api.C.FX.stoke = (p, ...rest) => { const f0 = v.fuel, r = stoke(p, ...rest); if (p.village === v.id) seen.fed.push(`${p.name} ${api.clockText()} ${f0}->${v.fuel}`); return r; };
    api.each((a) => {
      if (v.fuel <= 0) seen.out++;
      for (const q of a.people((x) => x.village === v.id)) if (a.why(q).some((r) => /^feed the fire for/.test(r[0])) && seen.weighed.length < 4) seen.weighed.push(`${a.clockText()} ${q.name}`);
    });
    Object.assign(api.my, { v, g, seen });
  },
  minutes: 125,
  check(api) {
    const { v, g, seen } = api.my;
    return [
      ['the fire had fuel to outlast the festival all along', v.fuel >= g.until - api.S.t, `fuel ${v.fuel}, ${(g.until - api.S.t).toFixed(1)} h of the festival left`],
      ['nobody weighed feeding the fire for the festival', !seen.weighed.length, seen.weighed.join(' | ')],
      ['nobody put wood on it', !seen.fed.length, seen.fed.join(' | ')],
      ['it never went out', seen.out === 0 && api.now().dark, `${seen.out} looks with it out; dark ${api.now().dark}`],
    ];
  },
};
