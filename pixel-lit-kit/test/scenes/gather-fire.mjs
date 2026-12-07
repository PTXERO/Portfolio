// A festival due at dusk, the fire out and wood in the store: one person feeds the fire before the festival's first dark
// minute, not a crowd, and the rest join in when it begins.
export default {
  name: 'gather-fire',
  about: 'why-gather-fire, gather-fire-said (build 27): a festival due at half past five with the fire out and wood in the store: from an hour before, feeding the fire outranks joining in; one villager (Foxholt has 14: one at most) takes wood from the store and lights it before the festival\'s first dark minute (and, since build 27\'s second repair, feeds it until it will outlast the festival), with a true reason in their words, and is not a child, sick, or carrying the dead; nobody else carries wood to it; the others join the festival when it begins.',
  base: 's1_w912',
  at: 16.5,
  setup(api) {
    api.weather('clear', { temp: 15, hold: true });
    const v = api.village(2341), day = Math.floor(api.S.t / 24) * 24;
    api.fire(v, false); api.store(v, { wood: 8 });
    const g = api.festival(v, { at: day + 17.5 });                       // (from half past five to ten; sunset 18:01, dark from 18:31)
    const seen = { stokers: new Map(), lit: null, fed: [], feast: new Set() };
    // (who put wood on this fire, and what it had before: read as the sim's own stoking happens, then the real one called)
    // (and the hour it would be out before and after: build 27 r2 feeds a gathering's fire until it outlasts the gathering)
    const stoke = api.C.FX.stoke; api.C.FX.stoke = (p, ...rest) => { const f0 = v.fuel, to0 = api.outAt(v), r = stoke(p, ...rest); if (p.village === v.id) seen.fed.push({ s: `${p.name} ${api.clockText()} ${f0}->${v.fuel}, out at ${api.clockText(api.outAt(v))}`, name: p.name, f0, to0, to1: api.outAt(v) }); return r; };
    api.each((a) => {
      for (const q of a.people((x) => x.village === v.id)) {
        if (q.task && q.task.k === 'stoke' && !seen.stokers.has(q.id)) seen.stokers.set(q.id, { q, at: a.clockText(), say: q.say || '', age: q.age, sick: !!q.sick, carry: q.carry ? q.carry[0] : '' });
        if (q.task && q.task.k === 'feast') seen.feast.add(q.id);
      }
      if (seen.lit == null && v.fuel > 0) seen.lit = a.S.t;
    });
    Object.assign(api.my, { v, g, seen });
  },
  minutes: 125,                                                           // (to twenty-five to seven: into the dark)
  check(api) {
    const { v, g, seen } = api.my, S = api.S, now = api.now(), darkAt = Math.floor(S.t / 24) * 24 + now.down + 0.5, st = [...seen.stokers.values()];
    const said = /^The festival is about to begin, and the fire is out\. Seeing to it\.$/;
    const members = api.people((q) => q.village === v.id && q.age >= api.WALKS && !q.sick);
    return [
      ['the fire was lit before the festival\'s first dark minute', seen.lit != null && seen.lit < darkAt, `lit at ${seen.lit != null ? api.clockText(seen.lit) : 'never'}; dark from ${api.clockText(darkAt)}; the festival from ${api.clockText(g.at)}`],
      ['one person fed it, not a crowd (Foxholt has fewer than thirty)', st.length === 1, st.map((x) => `${x.q.name} at ${x.at}: "${x.say}"`).join(' | ')],
      ['they said why in their own words, truly', st.length >= 1 && said.test(st[0].say), st.map((x) => x.say).join(' | ')],
      ['the one who fed it was no child, not sick and not carrying the dead', st.length >= 1 && st.every((x) => x.age >= api.HELPS && !x.sick && x.carry !== 'body'), st.map((x) => `${x.q.name}, ${x.age.toFixed(1)}, sick ${x.sick}, carrying ${x.carry || 'nothing'}`).join(' | ')],
      // (a log lit at 16:3x is out at 22:00, as the festival ends: a second sees it out; build 27 r2)
      ['logs from the store went on the fire by that one only, the first lighting it, and only until it would outlast the festival', seen.fed.length >= 1 && st.length >= 1 && seen.fed.every((f) => f.name === st[0].q.name && f.to0 <= g.until) && seen.fed[0].f0 <= 0 && seen.fed[seen.fed.length - 1].to1 > g.until, `${seen.fed.map((f) => f.s).join(' | ')}; the festival ending ${api.clockText(g.until)}`],
      ['the fire still burns in the dark', v.fuel > 0 && now.dark, `fuel ${v.fuel}, ${api.clockText()}, dark ${now.dark}`],
      ['the others joined the festival when it began', seen.feast.size >= members.length - 4, `${seen.feast.size} of ${members.length} feasted`],
      ['why-gather-fire and gather-fire-said were read and found nothing false', api.rule('why-gather-fire').looks >= 1 && api.rule('gather-fire-said').looks >= 1 && api.rule('why-gather-fire').bad === 0 && api.rule('gather-fire-said').bad === 0, `${JSON.stringify(api.rule('why-gather-fire'))} ${JSON.stringify(api.rule('gather-fire-said'))}`],
    ];
  },
};
