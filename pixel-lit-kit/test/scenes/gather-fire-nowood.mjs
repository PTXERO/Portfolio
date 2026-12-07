// A festival due at dusk, the fire out and no wood in the store: nobody sets out to feed it, nobody weighs it, nobody goes
// to the store for wood that is not there, and those at the fire say "at the hearth".
export default {
  name: 'gather-fire-nowood',
  about: 'why-gather-fire, by-the-fire (build 27): a festival due at half past five with the fire out and the store empty of wood (and no dead wood lying to gather): while there is no wood in the store nobody weighs feeding the fire for it, nobody sets out with a plan to feed it, and nobody goes to the store for wood; those sitting at the fire say "at the hearth", never "by the fire".',
  base: 's1_w912',
  at: 16.5,
  setup(api) {
    api.weather('clear', { temp: 15, hold: true });
    const v = api.village(2341), day = Math.floor(api.S.t / 24) * 24;
    // (no dead wood lying under the trees to be gathered, and no felled trunk or cut logs of theirs lying in the wood: what
    // wood there is stands, and a tree takes the best part of an hour to fell, dress and carry in)
    v.deadwood = 0; api.S.items = api.S.items.filter((it) => !(it.type === 'trunk' && it.v === v.id)); api.C.treeRev++;
    api.fire(v, false); api.store(v, { wood: 0 });
    const g = api.festival(v, { at: day + 17 });                         // (from five, half an hour after staging, to half past nine)
    const sit = api.find('adult', { village: v, awake: true, out: true, f: (q) => !q.sick }).slice(0, 3);
    for (const q of sit) { api.needs(q, { food: 1, thirst: 1, rest: 1, warm: 1, social: 0.6 }); api.place(q, 'fire', { secs: 1500 }); }
    const seen = { empty: 0, weighed: [], stokers: [], hearth: 0, byFire: [], wasEmpty: true, last: api.S.t, litEmpty: false, arrived: null };
    // (what was weighed since the last look, with the store empty at both looks: weighed while there was no wood)
    api.each((a) => {
      const empty = v.stock.wood < 1, both = empty && seen.wasEmpty; if (empty) seen.empty++; else if (seen.arrived == null) seen.arrived = a.clockText();
      for (const q of a.people((x) => x.village === v.id)) {
        if (both && q.whyT > seen.last && a.why(q).some((r) => /^feed the fire/.test(r[0])) && seen.weighed.length < 4) seen.weighed.push(`${a.clockText()} ${q.name}: ${a.why(q).map((r) => r[0]).join(' / ')}`);
        if (both && q.task && q.task.k === 'stoke' && seen.stokers.length < 4 && !seen.stokers.some((x) => x.startsWith(q.name))) seen.stokers.push(`${q.name} ${a.clockText()}: "${q.say}"`);
        const l = q.say || ''; if (/at the hearth/.test(l)) seen.hearth++; if (v.fuel <= 0 && /by the fire/.test(l) && seen.byFire.length < 4) seen.byFire.push(`${q.name}: "${l}"`);
      }
      if (both && v.fuel > 0) seen.litEmpty = true;
      seen.wasEmpty = empty; seen.last = a.S.t;
    });
    Object.assign(api.my, { v, g, seen, sit });
  },
  minutes: 60,                                                            // (to half past five: half an hour into the festival)
  check(api) {
    const { v, seen } = api.my, notes = api.people((q) => q.village === v.id && api.thought(q, /^There is no wood at the store\.$/));
    return [
      ['the store stayed empty of wood for most of the scene, into the festival (so it could be read)', seen.empty >= 240, `${seen.empty} looks of 360 with no wood; wood first came in at ${seen.arrived || 'no time'}`],
      ['while there was no wood, nobody weighed feeding the fire', !seen.weighed.length, seen.weighed.join(' | ')],
      ['while there was no wood, nobody set out to feed it', !seen.stokers.length, seen.stokers.join(' | ')],
      ['nobody went to the store for wood that was not there', !notes.length, notes.map((q) => q.name).join(', ')],
      ['those at the fire said "at the hearth", never "by the fire", while it was out', seen.hearth > 20 && !seen.byFire.length, `${seen.hearth} hearth lines; ${seen.byFire.join(' | ')}`],
      ['the fire was not lit while there was no wood', !seen.litEmpty, `fuel ${v.fuel}`],
    ];
  },
};
