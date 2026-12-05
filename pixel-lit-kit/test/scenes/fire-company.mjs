// Who sits at the fire, named in each sitter's line, as people sit down, get up, and the fire goes out.
const RE = /^(?:Sitting|Eating) (by the fire|at the hearth)(?: with (.+))?\.$/;
const names = (s) => s.split(/, | and /).filter((x) => !/ others?$/.test(x));
export default {
  name: 'fire-company',
  about: 'fire-names, fire-all, place-agree, by-the-fire: "Sitting by the fire with X" names exactly who sits at that fire, before and after one gets up, and says "at the hearth" once the fire is out.',
  base: 7,
  setup(api) {
    const v = api.village(), [a, b, c] = api.find('adult');
    api.fire(v, true, 6);
    for (const p of [a, b, c]) { api.needs(p, { food: 1, thirst: 1, rest: 1, warm: 1, social: 0.9 }); api.place(p, 'fire', { secs: 3600 }); }
    const seen = { looks: 0, wrong: [], hearthLines: 0, fireLinesAfterOut: [] };
    api.each(() => {
      for (const p of [a, b, c]) {
        const m = (p.say || '').match(RE); if (!m || p.leg) continue;
        const seated = api.seated(v).filter((q) => q !== p), named = m[2] ? names(m[2]) : [];
        seen.looks++;
        const want = seated.map((q) => q.name).sort().join(', '), got = named.slice().sort().join(', ');
        const counted = m[2] && / and (\S+) others?$/.test(m[2]);
        if (!counted && want !== got && seen.wrong.length < 4) seen.wrong.push(`${api.clockText()} ${p.name}: "${p.say}" while seated: ${want || 'nobody'}`);
        if (v.fuel <= 0) { if (m[1] === 'by the fire') seen.fireLinesAfterOut.push(`${p.name}: "${p.say}"`); else seen.hearthLines++; }
      }
    });
    api.at(3, () => api.send(c, [api.hearth(v)[0] + 14, api.hearth(v)[1] + 2], { secs: 900, say: 'Nothing pressing. Going for a walk.' }));
    api.at(6, () => api.fire(v, false));
    Object.assign(api.my, { v, a, b, c, seen });
  },
  minutes: 9,
  check(api) {
    const { a, b, c, seen } = api.my;
    return [
      ['the three sat down and named each other', !!api.said(a, /^Sitting by the fire with /) && !!api.said(b, /^Sitting by the fire with /), [a, b].map((p) => api.lines(p).map((l) => l.say).join(' / ')).join(' || ')],
      ['each company line names exactly those seated at that fire, at every look', seen.looks > 20 && !seen.wrong.length, `${seen.looks} looks; ${seen.wrong.join(' | ')}`],
      ['after one gets up, those still sitting name each other and not them', [a, b].every((p) => api.lines(p).some((l) => l.min >= 2.99 && l.min < 6 && l.say.includes((p === a ? b : a).name) && !l.say.includes(c.name))), [a, b].map((p) => api.lines(p).map((l) => `${l.min.toFixed(1)} ${l.say}`).join(' / ')).join(' || ')],
      ['the one who got up is not named once gone', ![a, b].some((p) => api.lines(p).some((l) => l.min > 3.6 && l.say.includes(c.name))), ''],
      ['once the fire is out it is "at the hearth", never "by the fire"', seen.hearthLines > 0 && !seen.fireLinesAfterOut.length, `${seen.hearthLines} hearth lines; ${seen.fireLinesAfterOut.slice(0, 3).join(' | ')}`],
      ['fire-names and place-agree were read', api.rule('fire-names').looks > 20 && api.rule('place-agree').looks > 20, `fire-names ${api.rule('fire-names').looks}, place-agree ${api.rule('place-agree').looks}`],
    ];
  },
};
