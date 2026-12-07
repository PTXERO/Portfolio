// A village short of wood on an ordinary evening: the store holds the fire's keep and no more, so the fire waits for
// dusk, and burns on past the hour everybody goes to bed.
export default {
  name: 'fire-dusk',
  about: 'the evening fire in a village short of wood (build 27 r2): at half past four, with sunset at 18:01, Foxholt\'s fire is out, its store holds two logs (the fire\'s keep, and no more) and none comes in: nobody puts a log on before dusk (18:19; lit an hour and a half before sunset, as a village with wood to spare lights it, it is out at ten, with everybody abed), it is lit before the dark at 18:31 or within a quarter of an hour of it, one log does it, and the fire still burns at the late hour, when the day\'s work stops, and at ten, with a log left in the store for tomorrow evening.',
  base: 's1_w912',
  at: 16.5,
  setup(api) {
    api.weather('clear', { temp: 15, hold: true });
    const v = api.village(2341), C = api.C, day = Math.floor(api.S.t / 24) * 24, c = api.now();
    api.fire(v, false); api.store(v, { wood: 2 }); v.deadwood = 0;
    const shut = C.FX.give; C.FX.give = (p, ...r) => { if (p.village === v.id && p.carry && p.carry[0] === 'wood') { p.carry = null; return; } return shut(p, ...r); };      // (no wood comes in)
    const seen = { fed: [], keep: C.fireKeep(v), dusk: day + c.down + 0.3, dark: day + c.down + 0.5, late: day + Math.max(c.down + 1.5, 20.5), atLate: null, outs: [] };
    const stoke = C.FX.stoke; C.FX.stoke = (p, ...rest) => { const f0 = v.fuel, r = stoke(p, ...rest); if (p.village === v.id) seen.fed.push({ t: api.S.t, s: `${p.name}[${p.task ? p.task.k : '-'}] ${api.clockText()} ${f0}->${v.fuel}` }); return r; };
    api.each((a) => { if (seen.atLate == null && a.S.t >= seen.late) seen.atLate = v.fuel; if (seen.fed.length && !(v.fuel > 0) && seen.outs.length < 3) seen.outs.push(a.clockText()); });
    Object.assign(api.my, { v, seen });
  },
  minutes: 335,                                                           // (to five past ten)
  check(api) {
    const { v, seen } = api.my, T = (t) => api.clockText(t), first = seen.fed[0], list = seen.fed.map((f) => f.s).join(' | ');
    return [
      ['the store held the fire\'s keep and no more', seen.keep === 2, `keep ${seen.keep}`],
      ['nobody put a log on before dusk', !seen.fed.some((f) => f.t < seen.dusk), `dusk ${T(seen.dusk)}; ${list}`],
      ['it was lit at dusk, before the dark or within a quarter of an hour of it, with one log', !!first && first.t < seen.dark + 0.25 && seen.fed.length === 1, `${list || 'never lit'}; dark from ${T(seen.dark)}`],
      ['it burnt on, past the late hour and at ten, never going out', seen.atLate > 0 && v.fuel > 0 && !seen.outs.length, `fuel ${seen.atLate} at the late hour (${T(seen.late)}), ${v.fuel} at ${api.clockText()}; out at ${seen.outs.join(', ') || 'never'}`],
      ['a log was left in the store for tomorrow evening', v.stock.wood >= 1, `store ${v.stock.wood}`],
    ];
  },
};
