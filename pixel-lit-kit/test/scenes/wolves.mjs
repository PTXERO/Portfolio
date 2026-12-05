// Wolves come in among the huts at night: those sitting up out of doors face them or run for shelter, and those who run get in.
export default {
  name: 'wolves',
  about: 'wolves: a hungry pack comes in at night (for the sheep) while people sit up out of doors near the fold; each one a wolf comes near either faces it ("A wolf. Somebody has to face it.") or runs for shelter ("Wolves! Running for shelter.") and gets in at home, and nobody stays sitting where they were with a wolf beside them.',
  base: 's1_w912',
  setup(api) {
    api.clock(21.75); api.weather('clear', { temp: 14, hold: true });
    const v = api.village(1367), S = api.S;
    // the timid and the young sitting up out of doors between the fire and the sheep (v.px, v.pz); the rest asleep at home
    const up = [...api.find('adult', { village: v, home: true }).sort((a, b) => a.g.nerve - b.g.nerve || a.id - b.id).slice(0, 5), ...['Ador', 'Lidor'].map(api.person)];
    for (const q of api.find('any', { village: v, not: up })) api.place(q, 'asleep');
    up.forEach((q, i) => { api.needs(q, { rest: 0.9, food: 0.9, thirst: 0.9, warm: 0.9 }); api.place(q, [v.px - 9 + (i % 4) * 2.2, v.pz - 7 + Math.floor(i / 4) * 2.5], { secs: 7200, act: 'sit' }); });
    api.wolves(v.x + 30, v.z + 6, { stalk: v });
    // (who was out of doors within 14 m of a wolf as it came in among the huts: the sim's alarm, watched)
    const alarms = [], al = api.C.alarm;
    // (and what each of them says the instant the alarm has turned them: a run home of a few strides is over before a look)
    api.C.alarm = (vv, wolf) => { if (vv !== v) return al(vv, wolf); const x = { at: api.minute(), x: wolf.x, z: wolf.z, near: up.filter((q) => !q.in && !q.asleep && api.dist(q, [wolf.x, wolf.z]) <= 14).map((q) => q.id) }; alarms.push(x); const r = al(vv, wolf); x.said = Object.fromEntries(x.near.map((id) => [id, api.C.living(id)?.say || ''])); return r; };
    Object.assign(api.my, { v, up, alarms });
  },
  minutes: 25,                                                            // (to ten past ten: the raid comes at ten)
  check(api) {
    const { up, alarms } = api.my, fight = 'A wolf. Somebody has to face it.', run = 'Wolves! Running for shelter.';
    const once = (q, line) => !!api.said(q, line) || alarms.some((x) => x.said && x.said[q.id] === line);
    const ran = up.filter((q) => once(q, run)), faced = up.filter((q) => once(q, fight)), close = up.filter((q) => alarms.some((x) => x.near.includes(q.id)));
    const sitting = close.filter((q) => !q.in && q.task && /^(idle|social)$/.test(q.task.k));
    return [
      ['the pack came in among the huts, with people near', alarms.length >= 1 && close.length > 0, `${api.events().filter((e) => /wolves|attack/.test(e.type)).map((e) => e.text).join(' | ')}; within 14 m: ${close.map((q) => q.name).join(', ')}`],
      ['each one a wolf came near faced it or ran', close.every((q) => ran.includes(q) || faced.includes(q)), close.filter((q) => !ran.includes(q) && !faced.includes(q)).map((q) => api.brief(q)).join('; ')],
      ['some ran for shelter', ran.length >= 1, ran.map((q) => q.name).join(', ')],
      ['those who ran got in', ran.every((q) => api.lines(q).some((l) => /indoors|Sitting in/.test(l.say)) || q.in), ran.map((q) => api.brief(q)).join('; ')],
      ['nobody near stayed sitting where they were', !sitting.length, sitting.map((q) => api.brief(q)).join('; ')],
    ];
  },
};
