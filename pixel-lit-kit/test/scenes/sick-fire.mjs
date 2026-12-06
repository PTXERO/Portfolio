// A coughing stranger seated at the fire two evenings running gives the cough to someone sitting there with them: a case
// whose route is the fire, within ten days, in most copies of the world (each copy's thresholds hashed apart).
const COPIES = 20, DAYS = 10, EVENING = 4.5;      // hours seated, from 19:00
export default {
  name: 'sick-fire',
  about: 'sickness, the fire route: a stranger who comes already coughing and sits two evenings at the Emberwick fire gives at least one fire-route case within 10 days in at least 60% of 20 hash-varied copies (each with every threshold moved: exn).',
  base: 's1_w912',
  // (the design's claim (a) as given; the constants it set (cough air 0.007 a weighted hour, fire weight 1.0, R 3 m) are
  // kept, not moved to meet it (O28): seated with the circle two summer evenings, the stranger's dose to everyone round the
  // fire comes to about 0.02 a night, so most copies' fire-route cases come, when they do, from the stranger's own evenings later)
  known: 'SK0 open: claim (a) 60% of copies is beyond the design constants; seen about 20% (see the detail)',
  at: 19,
  setup(api) {
    const v = api.village(), a = api.sick(v, 'cough', { now: 1 });
    api.expect('a stranger came, already coughing', !!a && a.sick?.k === 'cough' && a.sick.src[0] === 'x', a ? `${a.name}: ${JSON.stringify(a.sick)}` : 'the village sent them on');
    // (the first evening: from this world on, in every copy; the second is staged in each copy at 19:00 next day)
    api.place(a, 'fire', { secs: EVENING * 3600 });
    // (in this world, the first evening's doses from the stranger, and whether each one dosed sat at the fire as it was given)
    const fx = v.x + 0.5, fz = v.z + 0.5, cred = [];
    api.C.sickRecs.push((k, o) => { if (k === 'credit' && o.src[1] === a.id) cred.push({ q: o.q.id, how: o.how, dose: o.dose, both: api.C.seatedHere(o.q, v, fx, fz) && api.C.seatedHere(a, v, fx, fz) }); });
    Object.assign(api.my, { v, a, t0: api.S.t, cred });
  },
  minutes: 65,
  check(api) {
    const { a, t0 } = api.my, rows = [];
    let hit = 0, fromA = 0, cases = 0;
    for (let k = 1; k <= COPIES; k++) {
      const c = api.copy(), S = c.S;
      for (const p of S.people) p.exn = (p.exn || 0) + k;      // (every threshold hashed afresh: h01(q, s, exn ...))
      const takes = []; c.C.sickRecs.push((kind, o) => { if (kind === 'take') takes.push({ q: o.q.id, how: o.how, src: o.src, t: S.t }); });
      const b = c.person(a.id), sid = a.sick.s;
      c.unwatched((t0 + 24 - S.t) * 60);                         // to 19:00 the next evening
      if (b && !b.gone) c.place(b, 'fire', { secs: EVENING * 3600 });
      // (on to day 10, an hour at a time; a copy is done once it has its fire-route case, or once nobody carries the
      // stranger's cough any more, seen or unseen: no case of it can come after that)
      const carrying = () => S.people.some((q) => !q.gone && (q.inc?.s === sid || q.sick?.s === sid));
      while (S.t < t0 + DAYS * 24 && !takes.some((x) => x.how === 'fire') && carrying()) c.unwatched(60);
      const fire = takes.filter((x) => x.how === 'fire');
      if (fire.length) hit++; if (fire.some((x) => x.src[1] === a.id)) fromA++; cases += takes.length;
      rows.push(`${k}:${takes.length}${fire.length ? 'F' : ''}`);
    }
    const { cred } = api.my, fire = cred.filter((x) => x.how === 'fire');
    return [
      ['the stranger seated at the fire doses those seated with them by the fire route', fire.length > 0 && fire.every((x) => x.both), `${fire.length} fire doses (${fire.reduce((n, x) => n + x.dose, 0).toFixed(4)} in all), ${cred.length - fire.length} other: ${cred.map((x) => x.how).join(', ')}`],
      ['nobody is dosed by the fire route unless both sat at the fire', cred.every((x) => x.how !== 'fire' || x.both), ''],
      ['a fire-route case within 10 days in at least 60% of copies', hit >= 0.6 * COPIES, `${hit}/${COPIES} copies (${fromA} from the stranger); ${cases} cases in all; ${rows.join(' ')}`, 'known'],
    ];
  },
};
