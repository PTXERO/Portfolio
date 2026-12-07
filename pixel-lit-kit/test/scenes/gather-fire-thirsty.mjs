// Half an hour before a festival, the fire out and wood in the store, and one villager near dying of thirst with water in
// the jar: they drink first, and the fire is fed before the festival all the same (by them once they have drunk, or another).
export default {
  name: 'gather-fire-thirsty',
  about: 'why-gather-fire (build 27, repair): a festival at five in Foxholt, the fire out, eight logs and a full jar in the store; at half past four an adult is parched (thirst 0.03): feeding the festival\'s fire is not weighed for them (one with a need that will not wait is left out of it), they drink from the jar first, and the fire is lit with one log before the festival begins, by another villager or by them once they have drunk.',
  base: 's1_w912',
  at: 16.5,
  setup(api) {
    api.weather('clear', { temp: 15, hold: true });
    const v = api.village(2341), day = Math.floor(api.S.t / 24) * 24;
    api.fire(v, false); api.store(v, { wood: 8, water: 14 });
    const g = api.festival(v, { at: day + 17 });
    const p = api.find('adult', { village: v, f: (q) => !q.sick && !q.asleep && !q.in && !q.carry })[0];
    api.needs(p, { thirst: 0.03, food: 0.9, warm: 0.9, rest: 0.9 });
    const why = api.decide(p).map((r) => r.slice(0, 2).join(' @ '));
    const seen = { firstTask: p.task ? p.task.k : '-', why, drankAt: null, fed: [], lit: null };
    const stoke = api.C.FX.stoke; api.C.FX.stoke = (q, ...rest) => { const f0 = v.fuel, r = stoke(q, ...rest); if (q.village === v.id) seen.fed.push({ who: q, at: api.clockText(), min: api.minute(), f0, f1: v.fuel }); return r; };
    const drink = api.C.FX.drink; api.C.FX.drink = (q, ...rest) => { if (q === p && seen.drankAt == null) seen.drankAt = api.minute(); return drink(q, ...rest); };
    api.each((a) => { if (seen.lit == null && v.fuel > 0) seen.lit = a.S.t; });
    Object.assign(api.my, { v, g, p, seen });
  },
  minutes: 40,
  check(api) {
    const { g, p, seen } = api.my;
    return [
      ['feeding the festival\'s fire was not weighed for the parched one', !seen.why.some((w) => /^feed the fire for/.test(w)), seen.why.join(' ; ')],
      ['the parched one drinks before anything else', seen.firstTask === 'drink', `${p.name}: first plan '${seen.firstTask}'`],
      ['and drinks within ten minutes', seen.drankAt != null && seen.drankAt < 10, `drank at min ${seen.drankAt}`],
      ['the fire was lit with one log before the festival began, and not by the parched one before they drank', seen.lit != null && seen.lit < g.at && seen.fed.length === 1 && (seen.fed[0].who !== p || (seen.drankAt != null && seen.fed[0].min > seen.drankAt)), `${seen.fed.map((f) => `${f.who.name}${f.who === p ? ' (the parched one)' : ''} ${f.at} (min ${f.min.toFixed(2)}) ${f.f0}->${f.f1}`).join(' | ') || 'nobody'}; drank at min ${seen.drankAt != null ? seen.drankAt.toFixed(2) : '-'}; lit ${seen.lit != null ? api.clockText(seen.lit) : 'never'}, the festival from ${api.clockText(g.at)}`],
    ];
  },
};
