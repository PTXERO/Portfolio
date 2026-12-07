// One log in the store on a festival day, and none coming in: it is kept for the festival, not burnt by the evening's
// feeding before it, and lights the festival's dark to its end. (As the year-10 world's Hartrest kept its festival in
// build 27 before its second repair: its one log went on at 14:40, an hour and a half before sunset, and the fire was out
// from 20:00, with the festival on until half past nine.)
export default {
  name: 'gather-fire-onelog',
  about: 'the evening fire in a village short of wood, with a gathering coming (build 27 r2, after a verifier\'s scene): at half past four, with sunset at 18:01, Foxholt\'s fire is out, its store holds one log and none comes in, and a festival is kept from seven to half past eleven: nobody burns the log before the hour before the festival (lit from an hour and a half before sunset, as a village with wood to spare lights it, the fire was out at ten), one villager (no child, not sick) lights the fire with it from then, saying why truly, and the festival\'s dark is lit to its end.',
  base: 's1_w912',
  at: 16.5,
  setup(api) {
    api.weather('clear', { temp: 15, hold: true });
    const v = api.village(2341), day = Math.floor(api.S.t / 24) * 24;
    api.fire(v, false); api.store(v, { wood: 1 }); v.deadwood = 0;
    const shut = api.C.FX.give; api.C.FX.give = (p, ...r) => { if (p.village === v.id && p.carry && p.carry[0] === 'wood') { p.carry = null; return; } return shut(p, ...r); };      // (no wood comes in)
    const g = api.festival(v, { at: day + 19 });
    const seen = { fed: [], darkLooks: 0, coldDark: 0, firstCold: null };
    const stoke = api.C.FX.stoke; api.C.FX.stoke = (p, ...rest) => { const f0 = v.fuel, r = stoke(p, ...rest); if (p.village === v.id) seen.fed.push({ name: p.name, t: api.S.t, at: api.clockText(), f0, f1: v.fuel, k: p.task ? p.task.k : '-', helps: p.age >= api.HELPS, sick: !!p.sick, say: p.say }); return r; };
    api.each((a) => { if (a.now().dark && a.S.t >= g.at && a.S.t < g.until) { seen.darkLooks++; if (!(v.fuel > 0)) { seen.coldDark++; if (!seen.firstCold) seen.firstCold = a.clockText(); } } });
    Object.assign(api.my, { v, g, seen });
  },
  minutes: 420,                                                           // (to half past eleven: the festival's end)
  check(api) {
    const { v, g, seen } = api.my, f = seen.fed, list = f.map((x) => `${x.name}[${x.k}] ${x.at} ${x.f0}->${x.f1}: "${x.say}"`).join(' | ');
    return [
      ['the log was not burnt before the hour before the festival', !f.some((x) => x.t < g.at - 1), `${list}; from ${api.clockText(g.at - 1)}`],
      ['one villager, no child and not sick, lit the fire with it, saying why truly', f.length === 1 && f[0].f0 <= 0 && f[0].helps && !f[0].sick && /^The festival is about to begin, and the fire is out\. Seeing to it\.$/.test(f[0].say), list],
      ['the festival\'s dark was lit to its end', seen.darkLooks > 0 && seen.coldDark === 0, `${seen.coldDark} of ${seen.darkLooks} dark festival looks cold, from ${seen.firstCold}; store now ${v.stock.wood}`],
      ['why-gather-fire and gather-fire-said were read and found nothing false', api.rule('why-gather-fire').looks >= 1 && api.rule('gather-fire-said').looks >= 1 && api.rule('why-gather-fire').bad === 0 && api.rule('gather-fire-said').bad === 0, `${JSON.stringify(api.rule('why-gather-fire'))} ${JSON.stringify(api.rule('gather-fire-said'))}`],
    ];
  },
};
