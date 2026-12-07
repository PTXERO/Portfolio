// Late in a festival, past the hour work stops, the fire has a little left but not enough to see the festival out: one
// feeds it, though it is late and it is not yet "burning low" by the everyday measure.
export default {
  name: 'gather-fire-late',
  about: 'why-gather-fire, gather-fire-said (build 27): a festival under way from six to half past ten; at half past eight (past the late hour, when nobody weighs work) its fire is left 1.3 hours of fuel (more than the 1.2 under which the everyday feeding is posted, less than the two hours left of the festival): one villager leaves the dancing to feed it, saying so truly, and the fire burns to the festival\'s end.',
  base: 's1_w912',
  at: 19,
  setup(api) {
    api.weather('clear', { temp: 15, hold: true });
    const v = api.village(2341), day = Math.floor(api.S.t / 24) * 24;
    api.store(v, { wood: 8 }); api.fire(v, true, 9);
    const g = api.festival(v, { at: day + 18 });                         // (begun at six; ends at half past ten)
    const seen = { fed: [], stokers: new Map(), out: [], cut: null };
    const stoke = api.C.FX.stoke; api.C.FX.stoke = (p, ...rest) => { const f0 = v.fuel, r = stoke(p, ...rest); if (p.village === v.id) seen.fed.push({ name: p.name, at: api.clockText(), f0, f1: v.fuel, t: api.S.t }); return r; };
    api.at(90, (a) => { a.fire(v, true, 1.3); seen.cut = a.S.t; });
    api.each((a) => {
      if (v.fuel <= 0 && a.S.t < g.until) seen.out.push(a.clockText());
      if (seen.cut == null) return;
      for (const q of a.people((x) => x.village === v.id)) if (q.task && q.task.k === 'stoke' && !seen.stokers.has(q.id)) seen.stokers.set(q.id, `${q.name} at ${a.clockText()}: "${q.say}"`);
    });
    Object.assign(api.my, { v, g, seen });
  },
  minutes: 215,                                                           // (to twenty-five to eleven)
  check(api) {
    const { v, g, seen } = api.my, st = [...seen.stokers.values()], c = api.now(), late = c.h >= Math.max(c.down + 1.5, 20.5);
    const after = seen.fed.filter((f) => f.t >= seen.cut);
    return [
      ['the fire was cut back at half past eight, past the late hour', seen.cut != null && api.clockText(seen.cut) === '20:30', seen.cut != null ? api.clockText(seen.cut) : 'never'],
      ['one villager fed it after that, before it went out', after.length === 1 && after[0].f0 > 0, after.map((f) => `${f.name} ${f.at} ${f.f0}->${f.f1}`).join(' | ')],
      ['one set out, not a crowd, and said why truly', st.length === 1 && /^The festival is on, and the fire will not last it\. Seeing to it\.$/.test(st[0].split(': ').slice(1).join(': ').replace(/^"|"$/g, '')), st.join(' | ')],
      ['the fire never went out before the festival ended', !seen.out.length, seen.out.slice(0, 3).join(', ')],
      ['the festival is over and the scene ran past the late hour', api.S.t >= g.until && late, `${api.clockText()}`],
      ['why-gather-fire and gather-fire-said were read and found nothing false', api.rule('why-gather-fire').looks >= 1 && api.rule('gather-fire-said').looks >= 1 && api.rule('why-gather-fire').bad === 0 && api.rule('gather-fire-said').bad === 0, `${JSON.stringify(api.rule('why-gather-fire'))} ${JSON.stringify(api.rule('gather-fire-said'))}`],
    ];
  },
};
