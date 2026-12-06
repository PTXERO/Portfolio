// One carrying a sickness unseen gives it to nobody until the last days before their first fever (ILL[k].pre): a stranger
// with the spotted fever five days from showing stands two hours beside two villagers and doses neither; in a copy, the
// same stranger thirty hours from showing (inside the spotted fever's two days), put beside them again, doses them.
export default {
  name: 'sick-hidden',
  about: "sickness, the hidden time (inf before onset): a stranger carrying the spotted fever unseen, their first fever five days off, stands two hours by the Emberwick fire 1.2 m from two villagers and doses neither (catching only in the last pre = 2 days of the hidden time); in a copy where it is thirty hours off, put beside them again for two hours, the stranger doses them both.",
  base: 's1_w912',
  setup(api) {
    const { S } = api, v = api.village(), [hx, hz] = api.hearth(v), a = api.sick(v, 'pox');
    api.expect('a stranger came carrying the spotted fever unseen', !!a && !!a.inc && !a.sick, a ? JSON.stringify(a.inc) : 'sent on');
    a.inc.on = Math.round(S.t + 5 * 24);                         // (their first fever five days off: three days before it is catching)
    const [q, r] = api.find('adult', { village: v.id, awake: true, f: (x) => !x.sick && !x.inc });
    const log = api.sickLog(), stay = 2.2 * 3600, at = [[hx + 10, hz + 6], [hx + 11.2, hz + 6], [hx + 8.8, hz + 6]];
    api.place(a, at[0], { secs: stay }); api.place(q, at[1], { secs: stay }); api.place(r, at[2], { secs: stay });
    for (const p of [q, r]) api.needs(p, { food: 1, thirst: 1, rest: 1, warm: 1 });
    Object.assign(api.my, { a, q, r, sid: a.inc.s, log, at, stay });
  },
  minutes: 125,
  check(api) {
    const { a, q, r, sid, log, at, stay } = api.my;
    const from = (L, id) => L.filter((x) => x.k === 'credit' && x.s === sid && x.src[0] === 'p' && x.src[1] === id);
    const hidden = from(log, a.id);
    // (a copy, now: the stranger's first fever thirty hours off, the three of them together again for two hours)
    const c = api.copy(), b = c.person(a.id), cq = c.person(q.id), cr = c.person(r.id);
    b.inc.on = Math.round(c.S.t + 30);
    const clog = c.sickLog();
    c.place(b, at[0], { secs: stay }); c.place(cq, at[1], { secs: stay }); c.place(cr, at[2], { secs: stay });
    for (const p of [cq, cr]) c.needs(p, { food: 1, thirst: 1, rest: 1, warm: 1 });
    c.unwatched(125);
    const late = from(clog, a.id);
    return [
      ['all three stayed together', api.dist(a, q) < 3 && api.dist(a, r) < 3, `${api.dist(a, q).toFixed(1)} m, ${api.dist(a, r).toFixed(1)} m`],
      ['five days from their first fever, the stranger doses nobody', hidden.length === 0 && !(q.ex && q.ex[sid]) && !(r.ex && r.ex[sid]), `${hidden.length} credits from them: ${JSON.stringify(hidden.slice(0, 2))}`],
      ['thirty hours from it, put beside them again, the stranger doses both', late.some((x) => x.q === q.id) && late.some((x) => x.q === r.id), `${late.length} credits from them, to ${[...new Set(late.map((x) => x.q))].join(', ')} (the two: ${q.id}, ${r.id}); ${c.dist(b, cq).toFixed(1)} m, ${c.dist(b, cr).toFixed(1)} m`],
    ];
  },
};
