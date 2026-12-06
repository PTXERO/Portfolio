// The jar carries what fouled the water home: one who fills it below a fresh flux grave brings that fouling to the store,
// and one who never went near the water drinks it there, credited with the grave as the source and 'jar' as the way.
export default {
  name: 'sick-jar',
  about: "sickness, water carried home: a fresh flux grave on the bank 3 m above Emberwick's landing (seed 7) fouls the water there; the one who fetches water fills at the landing and carries that fouling and its source (C.sickFill), pours it into the jar (C.sickPour: v.jarFoul), and one at the camp who drinks from the jar is credited 1.5e-4 x the jar's fouling (x their susceptibility) with the grave as source and 'jar' as how; into a jar already fouled, a pour names whichever fouled the mix more.",
  base: 7,
  setup(api) {
    const { S, C } = api, v = api.village(), L = C.landing(v), [fetcher, drinker, ...rest] = api.find('adult', { village: v.id });
    const dead = rest[rest.length - 1];
    // (a grave on the bank above the landing: open ground by the water, 2 to 4 m upstream)
    let gs = null; for (let dz = 2; dz <= 4 && !gs; dz++) for (let dx = -2; dx <= 2 && !gs; dx++) { const x = L[0] + dx, z = L[1] - dz; if (api.open(x, z) && [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([a, b]) => api.water(x + a, z + b))) gs = [x, z]; }
    api.die(dead, 'of the flux'); C.FX.bury(rest[0], dead.id, gs[0], gs[1]); api.settle();
    const dp = [L[0] + 0.5 + (L[2] - L[0]) * 0.2, L[1] + 0.5 + (L[3] - L[1]) * 0.2], foul = C.foulAt(dp[0], dp[1]);
    api.expect('the grave fouls the landing', foul[0] > 1 && foul[1]?.[3] === 'grave' && foul[1][4] === dead.id, `${JSON.stringify(gs)}: ${JSON.stringify(foul)}`);
    // (what the fetcher carries away from the water, as the fill takes effect)
    const st = { fill: null, jar: null }, fill = C.sickFill;
    C.sickFill = (p, ...r) => { const out = fill(p, ...r); if (p === fetcher && !st.fill) st.fill = { carry: p.carry.slice(), at: C.foulAt(p.x, p.z) }; return out; };
    // (and how easily the drinker takes it, as they drink: C.susc then)
    const drink = C.sickDrink; C.sickDrink = (p, jar, ...r) => { if (p === drinker && jar && st.susc == null) { st.susc = C.susc(p, 'flux', S.ills.find((s) => s.k === 'flux')); st.drunk = api.village(p).jarFoul?.slice(); } return drink(p, jar, ...r); };
    api.store(v, { water: 0 }); api.place(drinker, [v.x + 3, v.z + 3], { secs: 3600 });
    api.expect(`${fetcher.name} goes to fetch water`, api.job(fetcher, 'fetch water'), api.brief(fetcher));
    const log = api.sickLog();
    api.each(() => {
      if (!st.jar && v.jarFoul) { st.jar = { foul: v.jarFoul.slice(), water: v.stock.water }; api.needs(drinker, { thirst: 0.1 }); st.chose = api.choose(drinker, 'drink from the jar'); }
    });
    Object.assign(api.my, { v, L, gs, dead, fetcher, drinker, st, log, foul });
  },
  minutes: 30,
  check(api) {
    const { dead, fetcher, drinker, st, log } = api.my, f = st.fill, j = st.jar;
    const drank = log.find((r) => r.k === 'credit' && r.q === drinker.id && r.how === 'jar');
    const same = (a, b) => !!a && !!b && JSON.stringify(a.slice(0, 5)) === JSON.stringify(b.slice(0, 5));
    // (a jar already holding water fouled by something else: a pour names whichever fouled the mix more, in a copy, by the
    // same C.sickPour the pour calls: the grave's carry into a jar faintly fouled before, then into one fouled far more)
    const mixes = [];
    if (f) { const c = api.copy(), cv = c.village(api.my.v.id), who = c.person(fetcher.id), other = ['w', cv.x, cv.z, 'body', 1];
      for (const old of [0.05, 50]) { cv.jarFoul = [old, other]; who.carry = ['water', 4, f.carry[2], f.carry[3].slice()]; c.C.sickPour(who, 4, 4); mixes.push([old, cv.jarFoul?.slice()]); } }
    return [
      ['the fetcher filled where the grave fouls the water', !!f && f.carry[2] > 0 && f.carry[2] === f.at[0] && f.carry[3]?.[3] === 'grave' && f.carry[3][4] === dead.id, f ? JSON.stringify(f) : api.brief(fetcher)],
      ['the jar took that fouling and its source', !!j && j.foul[0] > 0 && same(j.foul[1], f?.carry[3]), j ? JSON.stringify(j) : 'never poured'],
      [`${drinker.name} chose to drink from the jar`, !!st.chose, String(st.chose)],
      ['the drinker, who never went to the water, is credited from the grave by way of the jar', !!drank && same(drank.src, f?.carry[3]), drank ? JSON.stringify(drank) : JSON.stringify(log.filter((r) => r.q === drinker.id))],
      ['the dose is 1.5e-4 x the jar as they drank x their susceptibility', !!drank && !!st.drunk && Math.abs(drank.dose - 1.5e-4 * st.drunk[0] * st.susc) <= 1e-6, drank && st.drunk ? `${drank.dose} = 1.5e-4 x ${st.drunk[0]} x ${st.susc}` : ''],
      ['into a jar fouled before, the pour names whichever fouled the mix more (the grave over a faint fouling, the old over a far stronger one)', mixes.length === 2 && same(mixes[0][1]?.[1], f.carry[3]) && mixes[1][1]?.[1]?.[3] === 'body', JSON.stringify(mixes)],
      ['the drinker stayed at the camp', api.lines(drinker).every((l) => !/water\./.test(l.say)), api.lines(drinker).map((l) => l.say).join(' / ')],
    ];
  },
};
