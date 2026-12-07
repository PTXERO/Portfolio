// A big village (two may feed a gathering's fire), its fire burning but not to the festival's end, two logs in the store:
// one log sees the festival out, and only one goes on. (As the year-10 world's Millwick, 59 people, fed its festival's
// fire twice in build 27 before its second repair, emptying the store.)
export default {
  name: 'gather-fire-once',
  about: 'a gathering\'s fire fed once when once is enough (build 27 r2, after a verifier\'s scene): at half past four Emberwick (31 people: two may set out to feed a gathering\'s fire) has its fire burning out at eight, two logs in the store and none coming in, and a festival from five to half past nine; two free adults think again at the same moment: one sets out to feed it, the other does not (one log, out at two in the morning, sees the festival out), one log goes on, the other stays in the store, and the fire outlasts the festival.',
  base: 's1_w912',
  at: 16.5,
  setup(api) {
    api.weather('clear', { temp: 15, hold: true });
    const v = api.village(1367), day = Math.floor(api.S.t / 24) * 24;
    api.store(v, { wood: 2 }); api.fire(v, true, 4);
    const shut = api.C.FX.give; api.C.FX.give = (p, ...r) => { if (p.village === v.id && p.carry && p.carry[0] === 'wood') { p.carry = null; return; } return shut(p, ...r); };      // (no wood comes in)
    const g = api.festival(v, { at: day + 17 });
    const seen = { fed: [], max: 0, chose: [], pop: v.pop, out: 0 };
    // (two free adults think again at the same moment, as two finishing what they were at in the same few minutes do)
    const two = api.find('adult', { village: v, f: (q) => !q.sick && !q.asleep && !q.carry && q.need.thirst > 0.5 && q.need.food > 0.5 && q.need.warm > 0.5 }).slice(0, 2);
    for (const q of two) { api.decide(q); seen.chose.push(`${q.name}: ${q.task ? q.task.k : '-'} "${q.say}"`); }
    seen.two = two.length;
    const stoke = api.C.FX.stoke; api.C.FX.stoke = (p, ...rest) => { const f0 = v.fuel, r = stoke(p, ...rest); if (p.village === v.id) seen.fed.push(`${p.name}[${p.task ? p.task.k : '-'}] ${api.clockText()} fuel ${f0}->${v.fuel}, store ${v.stock.wood}`); return r; };
    api.each((a) => { const on = a.people((x) => x.village === v.id && x.task && x.task.k === 'stoke' && x.task.steps.some((s, i) => i >= x.task.i && s[0] === 'fx' && s[1] === 'stoke')); seen.max = Math.max(seen.max, on.length); if (a.S.t < g.until && !(v.fuel > 0)) seen.out++; });
    Object.assign(api.my, { v, g, seen });
  },
  minutes: 60,
  check(api) {
    const { v, g, seen } = api.my;
    return [
      ['a big village, and two free adults thought again at once', seen.pop >= 30 && seen.two === 2, `pop ${seen.pop}; ${seen.chose.join(' | ')}`],
      ['one of them set out to feed the fire, the other did not', seen.chose.filter((c) => / stoke "/.test(c)).length === 1, seen.chose.join(' | ')],
      ['one log went on, the other was kept, never two on their way at once', seen.fed.length === 1 && v.stock.wood === 1 && seen.max === 1, `${seen.fed.join(' | ')}; most on their way at once ${seen.max}; store now ${v.stock.wood}`],
      ['the fire will outlast the festival, and never went out', api.outAt(v) > g.until && seen.out === 0, `fuel ${v.fuel} at ${api.clockText()}, out at ${api.clockText(api.outAt(v))}, the festival ending at ${api.clockText(g.until)}`],
    ];
  },
};
