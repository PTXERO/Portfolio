// One who has had the spotted fever does not take it again: beside a stranger burning with it, their dose stays 0, while
// the one beside them, who never had it, is credited.
export default {
  name: 'sick-immune',
  about: "sickness, immunity: a stranger with the spotted fever stands two hours by the Emberwick fire with two villagers 1.2 m off; the one immune to that strain (p.imm, as after having had it) is never credited a dose (C.susc 0, no p.ex), the other is, with the stranger as source.",
  base: 's1_w912',
  setup(api) {
    const { S, C } = api, v = api.village(), [hx, hz] = api.hearth(v), a = api.sick(v, 'pox', { now: 1 });
    const [q, r] = api.find('adult', { village: v.id, awake: true, f: (x) => !x.sick && !x.inc });
    const sid = a.sick.s; q.imm = { ...(q.imm || {}), [sid]: S.t + 999 * 365 * 24 };      // (had this very fever: for life)
    const log = api.sickLog(), stay = 2.2 * 3600;
    api.place(a, [hx + 10, hz + 6], { secs: stay }); api.place(q, [hx + 11.2, hz + 6], { secs: stay }); api.place(r, [hx + 8.8, hz + 6], { secs: stay });
    for (const p of [q, r]) api.needs(p, { food: 1, thirst: 1, rest: 1, warm: 1 });
    Object.assign(api.my, { a, q, r, sid, log, suscQ: C.susc(q, 'pox', S.ills.find((s) => s.id === sid)) });
  },
  minutes: 125,
  check(api) {
    const { a, q, r, sid, log, suscQ } = api.my, cq = log.filter((x) => x.k === 'credit' && x.q === q.id && x.s === sid), cr = log.filter((x) => x.k === 'credit' && x.q === r.id && x.s === sid);
    return [
      ['all three stayed together', api.dist(a, q) < 3 && api.dist(a, r) < 3, `${api.dist(a, q).toFixed(1)} m, ${api.dist(a, r).toFixed(1)} m`],
      ['the immune one cannot take it (C.susc 0)', suscQ === 0, String(suscQ)],
      ["the immune one's dose stays 0", cq.length === 0 && !(q.ex && q.ex[sid]) && !q.inc, `${cq.length} credits; ex ${JSON.stringify(q.ex || null)}`],
      ['the other is credited, from the stranger', cr.length > 0 && cr.every((x) => x.src[0] === 'p' && x.src[1] === a.id), `${cr.length} credits, total ${cr.length ? cr[cr.length - 1].total : 0}; ${JSON.stringify(cr[0] || null)}`],
    ];
  },
};
