// The sick are given water: one lying abed with a fever, thirsty, is brought water by a housemate who is awake and well.
// The choice names the sick one and what is so; the water is dipped from the jar, carried to the bed and given kneeling;
// the sick one drinks it there, taking whatever fouls the jar by the jar's way, and the one who brought it is close by
// them a while, by the tending way.
export default {
  name: 'sick-water',
  about: "sickness, water brought to the sick (water-why, water-said): an Emberwick villager lies abed at home with the lung fever at 19:00, thirsty (0.3), last drink at 13:00; at the next hour the village knows who lies sick and thirsty (v.thirsty) and a housemate, awake at home, who saw that drink, chooses 'bring water' with the reason 'X lay sick with the lung fever and had had nothing to drink since this afternoon'; they go out, lift a cupful from the jar (fouled: a grave's water poured in), carry it in (carry_bucket), give it kneeling (tend), and the sick one sits up and drinks (drink): thirst up 0.6, 'H brought me water.' in their mind and kept (p.brought), credited 1.5e-4 x the jar's fouling x their susceptibility by the jar's way from the grave; then lies down again, asleep. In a copy, with the flux (catching) in place of the fever, the one who brings it is credited by the tending way, (touch x 3) x 0.33 h x how catching they are.",
  base: 's1_w912',
  at: 19,
  setup(api) {
    const { S, C } = api, v = api.village();
    // (a household of two or more at home, one of them grown and well to fall sick, another big enough to help)
    let p = null, h = null;
    for (const q of api.find('adult', { village: v.id, home: true, f: (x) => !x.sick && !x.inc })) {
      const mates = api.household(q).filter((c) => c !== q && c.age >= api.HELPS && !c.sick && !c.inc && c.village === v.id);
      if (mates.length) { p = q; h = mates[0]; break; }
    }
    api.expect('a household with a grown one and a helper', !!p && !!h, p ? `${p.name} and ${h?.name}` : 'none');
    // (the jar has water in it, fouled by a grave's water poured in: as sick-jar shows a fetch doing)
    const g = S.graves[0], src = ['w', g ? g.x : v.x, g ? g.z : v.z, 'grave', g ? g.id || 1 : 1];
    api.store(v, { water: 12 }); v.jarFoul = [0.8, src];
    for (const c of api.household(p)) if (c !== p && c !== h) api.place(c, [v.x + 6, v.z - 4], { secs: 7200 });      // (anyone else of the house out at the fire's edge a while)
    const copy = api.copy();                                              // (for the flux, below: the world as it is now)
    const stage = (a, k) => {
      const pp = a.person(p.id), hh = a.person(h.id);
      a.place(pp, 'indoors');
      if (k === 'flux') { a.C.onset(pp, { s: a.C.fluxStrain().id, src: ['w', v.x, v.z, 'village', v.id], how: 'water' }); pp.sick.sev = 0.7; pp.sick.pk = 0.7; a.C.postJobs(a.village(v.id)); a.settle(); }
      else a.fever(pp, 0.7, k);
      a.decide(pp); a.until(() => pp.asleep, 5);
      a.needs(pp, { thirst: 0.3 }); pp.drank = a.S.t - 6; pp.drankBy = [hh.id];      // (their last drink, at one in the afternoon, the housemate there to see it)
      a.place(hh, 'indoors', { secs: 7200 }); a.needs(hh, { food: 0.9, thirst: 0.9, rest: 0.9, social: 0.9, warm: 0.9 });
      const st = { why: null, at: null, seq: [], said: [], give: null, keys: null };
      const gw = a.C.FX.giveWater;
      a.C.FX.giveWater = (x, id, ...r) => { const q = a.C.living(id); if (x === hh && q === pp && !st.give) { a.C.settle(pp); const before = pp.need.thirst, carry = x.carry && x.carry.slice(), susc = a.C.susc(pp, 'flux', a.C.fluxStrain()), hs = a.C.susc(hh, 'flux', a.C.fluxStrain()); const out = gw(x, id, ...r); st.give = { before, after: pp.need.thirst, carry, susc, brought: pp.brought && pp.brought.slice(), hs, t: a.S.t, minute: a.minute() }; return out; } return gw(x, id, ...r); };
      a.each(() => {
        const vv = a.village(v.id);
        if (!st.why && vv.thirsty && vv.thirsty.includes(pp.id)) { st.at = a.minute(); st.why = a.decide(hh).map((r) => r.slice()); }      // (the hour come round: the housemate thinks again)
        const t = hh.task, kk = t && t.k === 'bringwater' ? `${hh.act}${hh.carry ? `+${hh.carry[0]}` : ''}` : null;
        if (kk && !st.keys && pp.task) st.keys = [Object.keys(t).join(','), Object.keys(pp.task).join(',')];      // (the plan's fields, against a plan of the one shape: shape.js)
        if (kk && st.seq[st.seq.length - 1] !== kk) st.seq.push(kk);
        const s = `${pp.act}${pp.asleep ? '/asleep' : ''}`; if (st.said[st.said.length - 1] !== s) st.said.push(s);
      });
      return { pp, hh, st, log: a.sickLog() };
    };
    const main = stage(api, 'chest');
    Object.assign(api.my, { v, p, h, src, main, copy, stage });
  },
  minutes: 75,
  check(api) {
    const { p, h, src, main, copy, stage } = api.my, { st, log } = main, top = st.why?.[0] || [], g = st.give;
    const drank = log.find((r) => r.k === 'credit' && r.q === p.id && r.how === 'jar');
    const seq = st.seq, i1 = seq.indexOf('lift+water'), i2 = seq.indexOf('walk+water', i1), i3 = seq.indexOf('tend', i2);
    const sd = st.said, j = sd.indexOf('drink');
    // (the flux, catching, in a copy: the one who brings the water is credited by the tending way)
    const fx = stage(copy, 'flux'); copy.step(75);
    const tend = fx.log.find((r) => r.k === 'credit' && r.q === h.id && r.how === 'tend'), fs = fx.pp.sick, K = copy.ILL?.flux;
    const inf = fx.st.give ? copy.C.inf(fs, fx.st.give.t) : 0, hs = fx.st.give ? fx.st.give.hs : 0;
    return [
      [`'bring water' heads ${h.name}'s choices at the hour, naming ${p.name}, the illness and when they last drank`, top[0] === 'bring water' && top[2] === `${p.name} lay sick with the lung fever and had had nothing to drink since this afternoon`, `at ${st.at} min: ${(st.why || []).slice(0, 3).map((r) => `${r[0]} ${r[1]} (${r[2]})`).join('; ')}`],
      ['out to the jar with the vessel, a cupful lifted from it, carried back, given kneeling: in that order', i1 > 0 && seq[0].startsWith('walk') && i2 > i1 && i3 > i2, seq.join(' > ')],
      [`${p.name} sat up and drank, then lay down asleep again`, j > 0 && sd[j - 1] === 'sleep/asleep' && sd[sd.length - 1] === 'sleep/asleep' && sd.slice(j + 1).every((s) => s !== 'drink'), sd.join(' > ')],
      ['the cup came from the jar, and their thirst rose by 0.6 as they drank', !!g && g.carry?.[0] === 'water' && g.carry[4] === 'jar' && Math.abs(g.after - Math.min(1, g.before + 0.6)) < 1e-9, g ? `${g.before.toFixed(3)} -> ${g.after.toFixed(3)}, carried ${JSON.stringify(g.carry)}` : 'never given'],
      [`'${h.name} brought me water.' in their mind, and kept`, !!api.thought(p, `${h.name} brought me water.`) && g?.brought?.[0] === h.id, JSON.stringify(api.mind(p).map((e) => e.text))],
      ['credited 1.5e-4 x the jar\'s fouling x their susceptibility, from the grave, by the jar\'s way', !!drank && JSON.stringify(drank.src) === JSON.stringify(src) && Math.abs(drank.dose - 1.5e-4 * 0.8 * g.susc) <= 1e-6, drank ? `${drank.dose} = 1.5e-4 x 0.8 x ${g?.susc}` : JSON.stringify(log.filter((r) => r.q === p.id))],
      ['with the flux in a copy, the one who brings it is credited by the tending way', !!tend && !!K && Math.abs(tend.dose - (K.air * 4 + K.touch * 3) * 0.33 * inf * hs) <= 1e-6, tend ? `${tend.dose} = (${K.air} x 4 + ${K.touch} x 3) x 0.33 x ${inf.toFixed(3)} x ${hs}` : `${JSON.stringify(fx.st.why?.[0])}; ${fx.st.seq.join(' > ')}; ${JSON.stringify(fx.log.filter((r) => r.q === h.id))}`],
      ['the plan to bring water has the one shape of every plan (task.water listed in shape.js)', !!st.keys && st.keys[0] === st.keys[1], st.keys ? (st.keys[0] === st.keys[1] ? `${st.keys[0].split(',').length} fields` : `bringwater: ${st.keys[0]} | lie abed: ${st.keys[1]}`) : 'never seen'],
      ['water-why read the choice, water-said the lines, and found nothing false', api.rule('water-why').looks >= 1 && api.rule('water-why').bad === 0 && api.rule('water-said').looks >= 3 && api.rule('water-said').bad === 0, JSON.stringify([api.rule('water-why'), api.rule('water-said')])],
    ];
  },
};
