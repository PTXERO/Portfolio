// Who sits at the fire, named in each sitter's line, as people sit down, get up, and the fire goes out.
const RE = /^(?:Sitting|Eating) (by the fire|at the hearth)(?: with (.+))?\.$/;
// "with Asa, Ivo and three others": the names, and how many more ([names, n]); "with Asa and Ivo": [names, 0]
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const company = (s) => { const m = s.match(/^(.*) and (\S+) others?$/); return m ? [m[1].split(', '), /^\d+$/.test(m[2]) ? +m[2] : NUM.indexOf(m[2])] : [s.split(/, | and /), 0]; };
// Who sits at the fire, worked out here from where people are and what they are at (not from the sim's own C.seatedAt,
// which the lines are made from): awake, out of doors, not walking, sitting, warming, eating, listening or talking, within
// 3.6 m of the hearth (the ring the fire's lines count), and holding a seat at this fire (or no place of another kind)
const SITS = new Set(['sit', 'warm', 'eat', 'listen', 'talk']);
const seatedAt = (api, v) => {
  const h = api.hearth(v), seat = `seat:${v.id}`, tend = `tend:${v.id}`;
  return api.people((q) => { const sp = q.task && q.task.spot; return q.village === v.id && q.age >= api.WALKS && !q.asleep && !q.in && !q.io && !q.leg && SITS.has(q.act) && api.dist(q, h) < 3.6 && (!sp || sp[0] === seat || sp[0] === tend); });
};
export default {
  name: 'fire-company',
  about: 'fire-names, fire-all, place-agree, by-the-fire: "Sitting by the fire with X" names exactly who sits at that fire (worked out from where each is and what they are at, not from the sim\'s own count), before and after one gets up, and says "at the hearth" once the fire is out; those asleep by it are not named.',
  base: 7,
  setup(api) {
    const v = api.village(), [a, b, c, d] = api.find('adult');
    api.fire(v, true, 6);
    for (const p of [a, b, c]) { api.needs(p, { food: 1, thirst: 1, rest: 1, warm: 1, social: 0.9 }); api.place(p, 'fire', { secs: 3600 }); }
    // (and one worn out, asleep by the fire, in among the seats: by it, but not sitting at it; the rest stand about the
    // bare hearth as a fresh village does at first light, some of them inside the ring too)
    api.needs(d, { rest: 0.1 }); api.place(d, 'asleep');
    const seen = { looks: 0, wrong: [], hearthLines: 0, fireLinesAfterOut: [], ring: 0, sleeper: [], n: 0 };
    api.each(() => {
      seen.n++; seen.ring = Math.max(seen.ring, api.people((q) => api.dist(q, api.hearth(v)) < 3.6 && !seatedAt(api, v).includes(q)).length);
      if (d.asleep && api.dist(d, api.hearth(v)) < 3.6) seen.sleeper.push(api.minute());
      for (const p of [a, b, c]) {
        const m = (p.say || '').match(RE); if (!m || p.leg) continue;
        const seated = seatedAt(api, v).filter((q) => q !== p), [named, more] = m[2] ? company(m[2]) : [[], 0];
        seen.looks++;
        // (each one named is seated there, and the names and the count together are all who are)
        const want = seated.map((q) => q.name).sort().join(', '), ok = named.every((x) => seated.some((q) => q.name === x)) && named.length + more === seated.length;
        if (!ok && seen.wrong.length < 4) seen.wrong.push(`${api.clockText()} ${p.name}: "${p.say}" while seated: ${want || 'nobody'}`);
        if (v.fuel <= 0) { if (m[1] === 'by the fire') seen.fireLinesAfterOut.push(`${p.name}: "${p.say}"`); else seen.hearthLines++; }
      }
    });
    api.at(3, () => api.send(c, [api.hearth(v)[0] + 14, api.hearth(v)[1] + 2], { secs: 900, say: 'Nothing pressing. Going for a walk.' }));
    api.at(6, () => api.fire(v, false));
    Object.assign(api.my, { v, a, b, c, d, seen });
  },
  minutes: 9,
  check(api) {
    const { a, b, c, d, seen } = api.my;
    return [
      [`${d.name} slept by the fire, inside the ring, throughout; others not sitting stood in it`, seen.sleeper.length === seen.n && seen.ring >= 2, `${seen.sleeper.length} of ${seen.n} looks with ${d.name} asleep within 3.6 m; at most ${seen.ring} in the ring not seated at once`],
      [`${d.name}, asleep by it, is never named`, ![a, b, c].some((p) => api.lines(p).some((l) => l.say.includes(d.name))), ''],
      ['the three sat down and named each other', !!api.said(a, /^Sitting by the fire with /) && !!api.said(b, /^Sitting by the fire with /), [a, b].map((p) => api.lines(p).map((l) => l.say).join(' / ')).join(' || ')],
      ['each company line names exactly those seated at that fire, at every look', seen.looks > 20 && !seen.wrong.length, `${seen.looks} looks; ${seen.wrong.join(' | ')}`],
      ['after one gets up, those still sitting name each other and not them', [a, b].every((p) => api.lines(p).some((l) => l.min >= 2.99 && l.min < 6 && l.say.includes((p === a ? b : a).name) && !l.say.includes(c.name))), [a, b].map((p) => api.lines(p).map((l) => `${l.min.toFixed(1)} ${l.say}`).join(' / ')).join(' || ')],
      ['the one who got up is not named once gone', ![a, b].some((p) => api.lines(p).some((l) => l.min > 3.6 && l.say.includes(c.name))), ''],
      ['once the fire is out it is "at the hearth", never "by the fire"', seen.hearthLines > 0 && !seen.fireLinesAfterOut.length, `${seen.hearthLines} hearth lines; ${seen.fireLinesAfterOut.slice(0, 3).join(' | ')}`],
      ['fire-names and place-agree were read', api.rule('fire-names').looks > 20 && api.rule('place-agree').looks > 20, `fire-names ${api.rule('fire-names').looks}, place-agree ${api.rule('place-agree').looks}`],
    ];
  },
};
