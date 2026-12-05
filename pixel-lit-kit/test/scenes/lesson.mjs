// A lesson by the fire: the children who sat through it are taught; one called away before the end is not.
export default {
  name: 'lesson',
  about: 'taught-us: a lesson by the fire calls the children within call; those still sitting there when it ends are taught (a little lore, and a tale: "X taught us T."), and one who was called away halfway is not taught and does not say so.',
  base: 's1_w912',
  setup(api) {
    api.clock(9.01); api.weather('clear', { temp: 18, hold: true });             // (the day's lesson not yet given: after nine)
    const v = api.village(1367), teacher = api.person('Tana'), [stays, goes] = ['Ador', 'Lidor'].map(api.person);
    api.place(stays, [v.x + 8, v.z + 6], { secs: 900 }); api.place(goes, [v.x - 7, v.z + 9], { secs: 900 });
    api.place(teacher, [v.x + 5, v.z - 4], { secs: 60 });
    const lore = { stays: stays.skill.lore, goes: goes.skill.lore };
    const asked = api.job(teacher, 'teach the children');
    // halfway through, Lidor is called away (sent off on an errand 25 m off)
    api.at(25, (a) => a.send(goes, [v.x - 20, v.z + 14], { secs: 1800, say: 'Called away.' }));
    Object.assign(api.my, { v, teacher, stays, goes, lore, asked });
  },
  minutes: 55,
  check(api) {
    const { teacher, stays, goes, lore, asked } = api.my, r = api.rule('taught-us'), re = new RegExp(`^${api.C.callName(stays, teacher)} taught us .+\\.$`);
    const came = (q) => !!api.said(q, /is teaching .* Going to listen\.$/);
    return [
      [`${teacher.name} went to teach the children`, asked, api.lines(teacher).map((l) => l.say).filter(Boolean).slice(0, 2).join(' / ')],
      ['both came to listen', came(stays) && came(goes), `${stays.name} ${came(stays)}, ${goes.name} ${came(goes)}`],
      [`${stays.name}, who sat through it, was taught`, !!api.thought(stays, re) && stays.skill.lore > lore.stays, `${api.mind(stays).map((m) => m.text).join(' / ')} (lore ${lore.stays.toFixed(3)} -> ${stays.skill.lore.toFixed(3)})`],
      [`${goes.name}, called away halfway, was not, and does not say so`, !api.thought(goes, / taught us /) && goes.skill.lore === lore.goes, `${api.mind(goes).map((m) => m.text).join(' / ')}`],
      ['taught-us was read', r.looks >= 1 && r.bad === 0, JSON.stringify(r)],
    ];
  },
};
