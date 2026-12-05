// A clear dusk: those sitting out think again as it gets dark, and nobody goes in "out of the rain".
export default {
  name: 'dusk-dry',
  about: 'wet-said, wet-claim (the clear-weather "sit indoors" reason): in a clear dusk, people sitting out at the fire and at their doors who choose again as it gets dark never say "Going in out of the rain." and never weigh sitting indoors because "it is raining".',
  base: 's1_w912',
  setup(api) {
    api.clock(17.9); api.weather('clear', { temp: 15, hold: true });
    const v = api.village(1367), fire = ['Briwen', 'Udric', 'Pika', 'Tana', 'Gweve'].map(api.person), door = ['Roren', 'Veya', 'Kelen', 'Dary', 'Kana'].map(api.person);
    for (const q of fire) api.place(q, 'fire', { secs: 240 + 60 * (q.id % 5) });   // (short stays: each chooses again in the dusk)
    for (const q of door) api.place(q, 'door', { secs: 240 + 60 * (q.id % 5) });
    const wet = [];
    api.each((a) => { for (const q of a.people((x) => x.village === v.id)) for (const r of a.why(q)) if (typeof r[2] === 'string' && /raining|snowing|storm/.test(r[2])) wet.push(`${q.name}: ${r[0]} · ${r[2]}`); });
    Object.assign(api.my, { v, out: [...fire, ...door], wet });
  },
  minutes: 40,                                                            // (to twenty to seven, after sunset)
  check(api) {
    const { v, out, wet } = api.my, re = /out of the (rain|snow)\.$/, S = api.S;
    const said = api.people((q) => q.village === v.id && (api.said(q, re) || api.thought(q, re)));
    const chose = out.filter((q) => api.lines(q).length > 1);
    return [
      ['it is a clear dusk', S.weather.kind === 'clear' && api.now().h > api.now().down, `${S.weather.kind}, ${api.clockText()}, sunset ${api.clockText(Math.floor(S.t / 24) * 24 + api.now().down)}`],
      ['those sitting out chose again as it got dark', chose.length >= out.length - 2, `${chose.length} of ${out.length}`],
      ['nobody said they were going in out of the rain', !said.length, said.map((q) => `${q.name}: ${(api.said(q, re) || api.thought(q, re)).say ?? api.thought(q, re).text}`).join('; ')],
      ['nobody weighed anything because it was raining', !wet.length, wet.slice(0, 3).join('; ')],
      ['wet-claim and wet-said found nothing false', api.rule('wet-claim').bad === 0 && api.rule('wet-said').bad === 0, `${JSON.stringify(api.rule('wet-claim'))} ${JSON.stringify(api.rule('wet-said'))}`],
    ];
  },
};
