// A hut waiting on timber, one log in the store at dusk and the fire out: the builders leave the fire its wood, somebody
// lights the fire with it, and a log carried in goes to the woodpile, not to the hut, while the store holds less than the
// fire's keep. (Since build 27's second repair a village holding no more than the keep lights its fire at dusk, not an
// hour and a half before sunset, and one with a log to spare beyond it from then: the scene lives on into the dark.)
export default {
  name: 'fire-keep',
  about: 'the fire\'s keep (build 27): at half past four, with sunset at six, a hut in Foxholt cannot go on without wood, the store holds one log (the fire\'s keep, what tonight\'s fire must have, is two) and the fire is out: nobody carries the store\'s wood to the hut (no such job is posted, and none is taken), a log carried in goes to the woodpile, not to the hut, somebody lights the fire by the dark (before dusk only once a log is spare beyond the keep: build 27 r2), and wood goes to the hut only while the store holds the keep.',
  base: 's1_w912',
  at: 16.5,
  setup(api) {
    api.weather('clear', { temp: 15, hold: true });
    const v = api.village(2341), C = api.C, owner = api.find('adult', { village: v, f: (q) => !q.sick })[0];
    const s = C.chooseSite(owner, v, 'hut'); if (!s) throw new Error('no site for a hut');
    const hut = C.raise(v, 'hut', s[0] ?? s.x, s[1] ?? s.z, false, { owner: owner.id }); hut.got.wood = 0;
    api.fire(v, false); api.store(v, { wood: 1 });
    const c = api.now(), day = Math.floor(api.S.t / 24) * 24;
    const seen = { supply: [], delivered: [], fed: [], jobs: 0, keep: C.fireKeep ? C.fireKeep(v) : 0, dusk: day + c.down + 0.3, dark: day + c.down + 0.5 };
    const stoke = C.FX.stoke; C.FX.stoke = (p, ...rest) => { const f0 = v.fuel, r = stoke(p, ...rest); if (p.village === v.id) seen.fed.push({ t: api.S.t, left: v.stock.wood, keep: C.fireKeep(v), s: `${p.name} ${api.clockText()} ${f0}->${v.fuel}, store left ${v.stock.wood}` }); return r; };
    const deliver = C.FX.deliver; C.FX.deliver = (p, id, ...rest) => { const w0 = hut.got.wood, st0 = v.stock.wood, r = deliver(p, id, ...rest); if (id === hut.id && hut.got.wood > w0) seen.delivered.push({ who: `${p.name} ${api.clockText()} (${p.task ? p.task.k : '-'})`, store: st0, keep: C.fireKeep ? C.fireKeep(v) : 0, supply: !!p.task && p.task.k === 'supply' }); return r; };
    // (a log carried in from the wood by one of them as the scene begins: brought home as any log is, FX.bring)
    const carrier = api.find('adult', { village: v, f: (q) => !q.sick, not: [owner] })[0]; carrier.carry = ['wood', 1]; api.plan(carrier, 'logs', [['fx', 'bring']], 'Carrying a log in.');
    seen.carrier = { name: carrier.name, toHut: carrier.task.steps.some((x) => x[0] === 'fx' && x[1] === 'deliver'), toStore: carrier.task.steps.some((x) => x[0] === 'fx' && x[1] === 'give') };
    api.each((a) => {
      if (v.jobs.some((j) => j.k === 'supply' && j.res === 'wood')) seen.jobs++;
      for (const q of a.people((x) => x.village === v.id)) if (q.task && q.task.k === 'supply' && q.task.steps.some((x) => x[0] === 'fx' && x[1] === 'take' && x[2] === 'wood') && seen.supply.length < 4) seen.supply.push(`${a.clockText()} ${q.name}`);
    });
    Object.assign(api.my, { v, hut, seen });
  },
  minutes: 125,                                                           // (to twenty-five to seven: into the dark)
  check(api) {
    const { v, hut, seen } = api.my;
    return [
      ['the store held less than the fire\'s keep, and the hut could not go on without wood', seen.keep === 2 && hut.prog < 1, `keep ${seen.keep}; hut step ${hut.step}, wood ${hut.got.wood}`],
      ['no job to carry the store\'s wood to the hut was posted', seen.jobs === 0, `${seen.jobs} looks with one posted`],
      ['nobody set out to carry the store\'s wood to the hut', !seen.supply.length, seen.supply.join(' | ')],
      ['the log carried in went to the woodpile, not the hut', seen.carrier.toStore && !seen.carrier.toHut, `${seen.carrier.name}: to the store ${seen.carrier.toStore}, to the hut ${seen.carrier.toHut}`],
      // (before dusk only with a log to spare beyond the keep: the store, once the log was taken, still holding the keep)
      ['the fire was lit with the store\'s wood before the dark or within a quarter of an hour of it, and before dusk only with a log to spare', seen.fed.length >= 1 && v.fuel > 0 && seen.fed[0].t < seen.dark + 0.25 && seen.fed.every((f) => f.t >= seen.dusk || f.left >= f.keep), `${seen.fed.map((f) => f.s).join(' | ')}; dusk ${api.clockText(seen.dusk)}, dark ${api.clockText(seen.dark)}`],
      ['wood went to the hut only while the store held the fire\'s keep, and none from the store', seen.delivered.every((d) => d.store >= d.keep && !d.supply), seen.delivered.map((d) => `${d.who}: store ${d.store}, keep ${d.keep}`).join(' | ') || 'none delivered'],
    ];
  },
};
