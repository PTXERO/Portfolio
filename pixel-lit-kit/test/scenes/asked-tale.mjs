// Children at the fire ask a grown-up they like for a tale: only those who were there and asked say they asked.
export default {
  name: 'asked-tale',
  about: 'asked-tale (thin in the full run): when a teller makes up their mind because "the children asked", the children who say "Asked X for a tale." are the ones settled at the fire within 7 m and fond of the teller; a child just as fond of them, standing about further off, does not say it.',
  base: 's1_w912',
  setup(api) {
    api.clock(19.2); api.weather('clear', { hold: true });
    const v = api.village(2341), teller = api.person('Mivin'), kids = ['Pibin', 'Jogar'].map(api.person), off = api.person('Ador');
    // a quiet evening at Foxholt's fire: no tale there for days, two children who have had none lately and like Mivin, and
    // a child from Emberwick who likes her as well and has had none either, standing about 13 m off; the rest indoors
    // (a child who had not heard one of her tales would be the reason for it instead: "Ador has not heard it")
    api.fire(v, true, 4); api.needs(v, { tales: 0 });
    for (const q of api.find('any', { village: v, not: [...kids, teller] })) if (!q.asleep) api.place(q, 'indoors', { secs: 3600 });
    for (const q of kids) { api.needs(q, { tales: 0 }); api.like(q, teller, 0.5); api.place(q, 'fire', { secs: 3600 }); }
    api.needs(off, { tales: 0 }); api.like(off, teller, 0.5); api.place(off, [v.x + 12, v.z + 6], { secs: 3600 });
    api.place(teller, [v.x + 3.5, v.z + 2], { secs: 600 }); api.needs(teller, { rest: 0.95, food: 0.9, thirst: 0.9, tales: 0 });
    const could = api.people((q) => q.age < 13 && !q.asleep && api.dist(q, teller) < 7 && (q.rel[teller.id]?.a ?? 0) > 0.1).map((q) => q.name);
    const told = api.choose(teller, /^tell /);
    Object.assign(api.my, { v, teller, kids, off, told, could, why: teller.task?.steps.find((s) => s[1] === 'telling')?.[4] });
  },
  minutes: 3,
  check(api) {
    const { teller, kids, off, told, could, why } = api.my, r = api.rule('asked-tale'), asked = `Asked ${teller.name} for a tale.`;
    const said = [...kids, off].filter((q) => api.thought(q, asked, 0));
    return [
      [`${teller.name} made up her mind to tell one because the children asked`, told && why === 'the children asked for one', `${why}`],
      ['the children who say they asked could have, and both did', said.length === 2 && said.every((q) => could.includes(q.name)), `said: ${said.map((q) => q.name).join(', ')}; could: ${could.join(', ')}`],
      [`${off.name}, as fond of her but 13 m off, did not`, !said.includes(off), ''],
      ['the tale was told', !!api.thought(teller, /^Telling .+ at the fire\.$/), api.mind(teller).map((m) => m.text).join(' / ')],
      ['asked-tale was read', r.looks >= 2 && r.bad === 0, JSON.stringify(r)],
    ];
  },
};
