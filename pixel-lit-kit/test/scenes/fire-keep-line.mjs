// Two set out by day for the one log the store can spare beyond the fire's keep: a carrier for a hut, and a cook who
// would light the cold fire for the pot. The carrier gets there first; the cook finds only the fire's keep left, leaves
// it, and says so truly.
export default {
  name: 'fire-keep-line',
  about: 'fire-keep-said (build 27, repair): at ten in the morning in Foxholt the fire is out, the pot empty, a hut cannot go on without wood, and the store holds three logs, one beyond the fire\'s keep of two: a carrier at the store sets out to take the spare log to the hut, and a cook some way off sets out to light the fire for the pot with it; the carrier takes it, the cook finds only the keep, takes nothing, and thinks "The wood left at the store is kept for tonight\'s fire." while it is so, and no take by day ever brings the store below the keep.',
  base: 's1_w912',
  at: 10,
  setup(api) {
    api.weather('clear', { temp: 15, hold: true });
    const v = api.village(2341), C = api.C, owner = api.find('adult', { village: v, f: (q) => !q.sick })[0];
    const s = C.chooseSite(owner, v, 'hut'); if (!s) throw new Error('no site for a hut');
    const hut = C.raise(v, 'hut', s[0] ?? s.x, s[1] ?? s.z, false, { owner: owner.id }); hut.got.wood = 0;
    api.fire(v, false); api.store(v, { wood: 3, stew: 0 });
    const free = (q) => !q.sick && !q.asleep && !q.carry && q !== owner;
    const carrier = api.find('adult', { village: v, f: free }).sort((a, b) => api.dist(a, [v.sx, v.sz]) - api.dist(b, [v.sx, v.sz]) || a.id - b.id)[0];
    api.place(carrier, [v.sx + 0.4, v.sz + 0.6], { secs: 60 });
    const cook = api.find('adult', { village: v, f: (q) => free(q) && q !== carrier }).sort((a, b) => b.skill.cook - a.skill.cook || a.id - b.id)[0];
    api.place(cook, [v.x + 9, v.z + 7], { secs: 60 });
    const seen = { keep: C.fireKeep(v), cookPlan: null, carrierPlan: null, takes: [], refused: [], below: [] };
    if (!api.job(carrier, 'carry wood to')) throw new Error('no wood to carry to the hut');
    seen.carrierPlan = carrier.task.steps.filter((x) => x[0] === 'fx').map((x) => x.slice(1).join(' ')).join(', ');
    if (!api.job(cook, 'cook a pot')) throw new Error('no pot to cook');
    seen.cookPlan = cook.task.steps.filter((x) => x[0] === 'fx').map((x) => x.slice(1).join(' ')).join(', ');
    const take = C.FX.take; C.FX.take = (p, res, n, spare, ...rest) => {
      if (p.village !== v.id || res !== 'wood') return take(p, res, n, spare, ...rest);
      const w0 = v.stock.wood, keep = C.fireKeep(v), r = take(p, res, n, spare, ...rest), row = `${p.name} [${p.task ? p.task.k : '-'}] ${api.clockText()} store ${w0}->${v.stock.wood}, keep ${keep}${spare ? ', spare only' : ''}`;
      if (r === false) seen.refused.push({ p, w0, keep, row }); else { seen.takes.push({ p, row }); if (spare && v.stock.wood < keep) seen.below.push(row); }
      return r;
    };
    Object.assign(api.my, { v, hut, carrier, cook, seen });
  },
  minutes: 20,
  check(api) {
    const { v, hut, carrier, cook, seen } = api.my, LINE = 'The wood left at the store is kept for tonight\'s fire.', said = api.thought(cook, LINE), r = api.rule('fire-keep-said');
    const cookRef = seen.refused.find((x) => x.p === cook);
    return [
      ['the store held one log beyond the fire\'s keep of two; the cook set out to light the fire for the pot with it, from wood beyond the keep', seen.keep === 2 && /take wood 1 1/.test(seen.cookPlan), `keep ${seen.keep}; cook ${cook.name}: ${seen.cookPlan}`],
      ['the carrier took the spare log for the hut', seen.takes.length >= 1 && seen.takes[0].p === carrier && /take wood 1 1/.test(seen.carrierPlan), `${seen.takes.map((x) => x.row).join(' | ')}; carrier ${carrier.name}: ${seen.carrierPlan}; hut wood ${hut.got.wood}`],
      ['the cook found only the keep and took nothing', !!cookRef && cookRef.w0 - cookRef.keep < 1 && cookRef.w0 >= 1, seen.refused.map((x) => x.row).join(' | ') || 'not refused'],
      ['and thought so, in those words', !!said, said ? `${cook.name} at min ${said.min.toFixed(2)}: "${said.text}"` : api.mind(cook).map((e) => e.text).join(' | ')],
      ['fire-keep-said read it and found it true', r.looks >= 1 && r.bad === 0, JSON.stringify(r)],
      ['no take by day brought the store below the keep', !seen.below.length, seen.below.join(' | ') || `store now ${v.stock.wood}, fire ${v.fuel}`],
    ];
  },
};
