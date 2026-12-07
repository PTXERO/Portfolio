// A big village keeps a festival with its fire out and only three logs in the store, none coming in: the fire is fed so
// that it outlasts the festival, and the evening after it is not left to die with kept logs in the store.
export default {
  name: 'gather-fire-outlast',
  about: 'a gathering\'s fire fed to outlast it (build 27 r2, after a verifier\'s scene): at half past four Emberwick (31 people: two may feed) has its fire out, three logs in the store (the fire\'s keep with a gathering coming) and none coming in, and a festival from half past five to ten: never more than two on their way to the fire at once, the festival\'s dark never cold, logs put on before the festival only as many as it takes for the fire to outlast it (a log lit at 16:31 is out at 22:00, as the festival ends: a second sees it out), a log left in the store, and the fire still burning at ten, when the festival ends (in build 27 before its second repair it went out then, two logs in the store "kept for tonight\'s fire" and nobody up to feed it past the late hour).',
  base: 's1_w912',
  at: 16.5,
  setup(api) {
    api.weather('clear', { temp: 15, hold: true });
    const v = api.village(1367), day = Math.floor(api.S.t / 24) * 24;
    api.fire(v, false); api.store(v, { wood: 3 });
    const shut = api.C.FX.give; api.C.FX.give = (p, ...r) => { if (p.village === v.id && p.carry && p.carry[0] === 'wood') { p.carry = null; return; } return shut(p, ...r); };      // (no wood comes in: a scarce evening)
    const g = api.festival(v, { at: day + 17.5 });
    const seen = { max: 0, maxAt: '', fed: [], coldDark: 0, darkLooks: 0, pop: v.pop, keep: api.C.fireKeep(v) };
    const stoke = api.C.FX.stoke; api.C.FX.stoke = (p, ...rest) => { const f0 = v.fuel, to0 = api.outAt(v), r = stoke(p, ...rest); if (p.village === v.id) seen.fed.push({ t: api.S.t, to0, to1: api.outAt(v), s: `${p.name}[${p.task ? p.task.k : '-'}] ${api.clockText()} ${f0}->${v.fuel}, out at ${api.clockText(api.outAt(v))}` }); return r; };
    api.each((a) => {
      const on = a.people((x) => x.village === v.id && x.task && x.task.k === 'stoke' && x.task.steps.some((s, i) => i >= x.task.i && s[0] === 'fx' && s[1] === 'stoke'));
      if (on.length > seen.max) { seen.max = on.length; seen.maxAt = `${a.clockText()}: ${on.map((q) => q.name).join(', ')}`; }
      if (a.now().dark && a.S.t >= g.at && a.S.t < g.until) { seen.darkLooks++; if (!(v.fuel > 0)) seen.coldDark++; }
    });
    Object.assign(api.my, { v, g, seen });
  },
  minutes: 330,                                                           // (to ten: the festival's end)
  check(api) {
    const { v, g, seen } = api.my, before = seen.fed.filter((f) => f.t < g.until), list = seen.fed.map((f) => f.s).join(' | ');
    return [
      ['a big village, keeping three logs with a gathering coming', seen.pop >= 30 && seen.keep === 3, `pop ${seen.pop}, keep ${seen.keep}`],
      ['never more than two on their way at once', seen.max <= 2, `max ${seen.max} at ${seen.maxAt}`],
      ['the festival\'s dark never cold', seen.darkLooks > 0 && seen.coldDark === 0, `${seen.coldDark} of ${seen.darkLooks} dark looks cold`],
      ['logs went on only until the fire would outlast the festival (each with it to be out by then before, the last leaving it to burn past it)', before.length >= 1 && before.every((f) => f.to0 <= g.until) && before[before.length - 1].to1 > g.until, `${list}; the festival ending ${api.clockText(g.until)}`],
      ['a log was left in the store', v.stock.wood >= 1, `store ${v.stock.wood}`],
      ['the fire still burning at ten, when the festival ended', api.S.t >= g.until && v.fuel > 0, `fuel ${v.fuel} at ${api.clockText()}, store ${v.stock.wood}`],
      ['why-gather-fire and gather-fire-said were read and found nothing false', api.rule('why-gather-fire').looks >= 1 && api.rule('gather-fire-said').looks >= 1 && api.rule('why-gather-fire').bad === 0 && api.rule('gather-fire-said').bad === 0, `${JSON.stringify(api.rule('why-gather-fire'))} ${JSON.stringify(api.rule('gather-fire-said'))}`],
    ];
  },
};
