// The fire route, exactly: a coughing stranger seated at the Emberwick fire gives each one seated with them within R (3 m)
// the dose the hour's look works out for the time they sat there together, by the fire route, and nobody seated further
// off anything. And how often that comes to a case: over copies of the world (each with every threshold hashed apart),
// the share in which someone takes it by the fire within ten days, held to the range it is measured at.
const COPIES = 16, DAYS = 10, EVENING = 4.5;      // hours seated, from 19:00
// (the share of copies with a fire-route case within ten days, as measured: 3 of 16 under build 24's constants, 5 of 20
// under build 23's; the range is what sixteen copies of a chance of about a fifth show nineteen times in twenty, 1 to 7.
// None at all would mean the fire no longer carries it; half or more, that it carries it as far as a shared house)
const RANGE = [1, 7];
export default {
  name: 'sick-fire',
  about: "sickness, the fire route: a stranger who comes already coughing sits at the Emberwick fire from 19:00; at each hour's look while they sit there, everyone seated at the fire with them within R (3 m) is credited exactly (cough air + 0.25 x touch) x W.fire x OUT x (1 - 0.5 d/R) x how catching the stranger is then x how easily they take it, by the fire route, and nobody seated further off is credited anything; over 16 copies (every threshold hashed apart: exn), with a second evening seated at the fire, the copies with a fire-route case within 10 days number within the range measured.",
  base: 's1_w912',
  at: 19,
  setup(api) {
    const { S, C } = api, v = api.village(), a = api.sick(v, 'cough', { now: 1 });
    api.expect('a stranger came, already coughing', !!a && a.sick?.k === 'cough' && a.sick.src[0] === 'x', a ? `${a.name}: ${JSON.stringify(a.sick)}` : 'the village sent them on');
    // (the first evening: from this world on, in every copy; the second is staged in each copy at 19:00 next day)
    api.place(a, 'fire', { secs: EVENING * 3600 });
    // (each hour's look while the stranger sits at the fire: who else sat there and how far off, and what each was credited)
    const fx = v.x + 0.5, fz = v.z + 0.5, cred = [], hours = [];
    C.sickRecs.push((k, o) => { if (k === 'credit' && o.src[1] === a.id) cred.push({ q: o.q.id, how: o.how, dose: o.dose }); });
    const sh = C.sickHour;
    C.sickHour = (...r) => {
      const s = S.ills.find((x) => x.id === a.sick.s), at = api.pos(a), seated = !a.gone && C.seatedHere(a, v, fx, fz);
      const snap = seated ? api.people((q) => q !== a && C.seatedHere(q, v, fx, fz)).map((q) => ({ q: q.id, name: q.name, d: api.dist(at, q), susc: C.susc(q, 'cough', s), free: !q.inc && !(q.sick && (q.sick.s || q.sick.cs)) && !(q.task && a.task && q.task.k === a.task.k && q.task.j !== undefined && q.task.j === a.task.j) })) : [];
      const n0 = cred.length, i = C.inf(a.sick, S.t); const out = sh(...r);
      if (seated) hours.push({ t: S.t, i, snap, got: cred.slice(n0) });
      return out;
    };
    Object.assign(api.my, { v, a, t0: S.t, cred, hours });
  },
  minutes: 125,
  check(api) {
    const { a, t0, hours } = api.my, { W, OUT, R } = api.SICK, K = api.ILL.cough, beta = K.air + 0.25 * K.touch;
    // (the mechanism, hour by hour: within R, the dose worked out from the distance; beyond it, nothing)
    const within = [], beyond = [];
    for (const h of hours) for (const x of h.snap) {
      const got = h.got.filter((g) => g.q === x.q), want = beta * W.fire * OUT * (1 - 0.5 * x.d / R) * h.i * x.susc;
      if (x.d < R) { if (x.free && x.susc > 0) within.push({ name: x.name, d: +x.d.toFixed(2), want: +want.toFixed(6), got: got.map((g) => `${g.how} ${g.dose}`).join(',') || 'none', ok: got.length === 1 && got[0].how === 'fire' && Math.abs(got[0].dose - want) <= 1e-6 }); }
      else beyond.push({ name: x.name, d: +x.d.toFixed(2), got: got.map((g) => `${g.how} ${g.dose}`).join(',') || 'none', ok: !got.length });
    }
    // (the chance, over copies: a second evening at the fire, then on to day 10, an hour at a time; a copy is done once it
    // has its fire-route case, or once nobody carries the stranger's cough any more, seen or unseen)
    const rows = []; let hit = 0, fromA = 0, cases = 0;
    for (let k = 1; k <= COPIES; k++) {
      const c = api.copy(), S = c.S;
      for (const p of S.people) p.exn = (p.exn || 0) + k;      // (every threshold hashed afresh: h01(q, s, exn ...))
      const takes = []; c.C.sickRecs.push((kind, o) => { if (kind === 'take') takes.push({ q: o.q.id, how: o.how, src: o.src, t: S.t }); });
      const b = c.person(a.id), sid = a.sick.s;
      c.unwatched((t0 + 24 - S.t) * 60);                         // to 19:00 the next evening
      if (b && !b.gone) c.place(b, 'fire', { secs: EVENING * 3600 });
      const carrying = () => S.people.some((q) => !q.gone && (q.inc?.s === sid || q.sick?.s === sid));
      while (S.t < t0 + DAYS * 24 && !takes.some((x) => x.how === 'fire') && carrying()) c.unwatched(60);
      const fire = takes.filter((x) => x.how === 'fire');
      if (fire.length) hit++; if (fire.some((x) => x.src[1] === a.id)) fromA++; cases += takes.length;
      rows.push(`${k}:${takes.length}${fire.length ? 'F' : ''}`);
    }
    const bad = within.filter((x) => !x.ok), far = beyond.filter((x) => !x.ok);
    return [
      ['the stranger sat at the fire through at least two hourly looks, with others seated there within R', hours.length >= 2 && within.length >= 3, `${hours.length} looks; ${within.length} seated within ${R} m, ${beyond.length} beyond`],
      ['each one seated within R is credited exactly the dose worked out from the distance, by the fire route', within.length > 0 && !bad.length, JSON.stringify((bad.length ? bad : within).slice(0, 4))],
      ['nobody seated beyond R is credited anything from the stranger', !far.length, `${beyond.length} beyond R; ${JSON.stringify(far.slice(0, 3))}`],
      [`a fire-route case within ${DAYS} days in ${RANGE[0]}-${RANGE[1]} of ${COPIES} copies (as measured)`, hit >= RANGE[0] && hit <= RANGE[1], `${hit}/${COPIES} copies (${fromA} from the stranger); ${cases} cases in all; ${rows.join(' ')}`],
    ];
  },
};
