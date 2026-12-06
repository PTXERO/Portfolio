// Water brought to the sick, when it goes otherwise: the one it was for is not where they lay by the time it comes (the
// cup is carried back and poured into the jar, not kept in hand), and one with no roof lying by the fire is given it out of
// doors (the one who brings it kneels on the far side of them from the view, so the cup shows, and once they have drunk
// they lie down again with the line they lay down with, not a bare "Asleep.").
export default {
  name: 'sick-water-lost',
  about: "sickness, water brought to the sick when it goes otherwise (water-said): an Emberwick villager lies abed at home with the lung fever at 19:00, thirsty (0.3); a housemate fetches a cupful from the jar, but as they carry it back the sick one is up and standing 9 m off; at the bedside they find nobody ('Could not find X.'), say 'Could not find X. Taking the water back to the jar.', walk back to the jar and pour the cup in (carry_bucket, lift), and hold nothing at the end. In a copy the sick one has no roof and lies by the fire: whoever brings the water kneels on the side away from the view (the camera looks from +x +z), and after the drink they lie down again saying 'No roof of my own. Sleeping by the fire.' as they lay down.",
  base: 's1_w912',
  at: 19,
  setup(api) {
    const { C } = api, v = api.village();
    let p = null, h = null;
    for (const q of api.find('adult', { village: v.id, home: true, f: (x) => !x.sick && !x.inc })) {
      const mates = api.household(q).filter((c) => c !== q && c.age >= api.HELPS && !c.sick && !c.inc && c.village === v.id);
      if (mates.length) { p = q; h = mates[0]; break; }
    }
    api.expect('a household with a grown one and a helper', !!p && !!h, p ? `${p.name} and ${h?.name}` : 'none');
    api.store(v, { water: 12 });
    for (const c of api.household(p)) if (c !== p && c !== h) api.place(c, [v.x + 6, v.z - 4], { secs: 7200 });
    const copy = api.copy({ look: 1 / 6 });      // (looked at every ten seconds: the drink lasts thirty)
    // (the cup comes too late: the sick one is up and away as it is carried back)
    {
      const pp = api.person(p.id), hh = api.person(h.id);
      api.place(pp, 'indoors'); api.fever(pp, 0.7, 'chest'); api.decide(pp); api.until(() => pp.asleep, 5);
      api.needs(pp, { thirst: 0.3 }); api.place(hh, 'indoors', { secs: 7200 }); api.needs(hh, { food: 0.9, thirst: 0.9, rest: 0.9, social: 0.9, warm: 0.9 });
      const st = { moved: false, said: null, lost: null, poured: null, acts: [] };
      const pour = C.FX.pour; C.FX.pour = (x, ...r) => { if (x === hh && x.carry && x.carry[0] === 'water' && st.lost && !st.poured) st.poured = { carry: x.carry.slice(), minute: api.minute() }; return pour(x, ...r); };
      const gw = C.FX.giveWater; C.FX.giveWater = (x, id, ...r) => { const out = gw(x, id, ...r); if (x === hh && id === pp.id && !st.lost) st.lost = { out, say: x.say, carry: x.carry && x.carry.slice(), rest: x.task ? x.task.steps.slice(x.task.i + 1).map((s) => s[0] === 'fx' ? `fx:${s[1]}` : s[0]) : [] }; return out; };
      api.each(() => {
        const vv = api.village(v.id); if (!st.said && vv.thirsty && vv.thirsty.includes(pp.id)) st.said = api.decide(hh).map((r) => r.slice(0, 2));      // (the hour come round: the housemate thinks again)
        const t = hh.task;
        if (!st.moved && t && t.k === 'bringwater' && hh.carry && hh.carry[0] === 'water') { st.moved = true; api.place(pp, [v.x + 9, v.z + 9], { secs: 3600 }); }
        const a = `${hh.act}${hh.carry ? '+' + hh.carry[0] : ''}`; if (st.lost && st.acts[st.acts.length - 1] !== a) st.acts.push(a);
      });
      Object.assign(api.my, { p, h, pp, hh, st });
    }
    // (a copy: no roof, lying by the fire)
    {
      const a = copy, pp = a.person(p.id);
      pp.home = 0; a.place(pp, [v.x + 3, v.z + 3], { secs: 60 }); a.fever(pp, 0.7, 'chest'); a.decide(pp); a.until(() => pp.asleep, 10);
      a.needs(pp, { thirst: 0.3 });
      const ot = { carer: null, kneel: null, said: [], bed: pp.say, gave: null };
      const gw = a.C.FX.giveWater; a.C.FX.giveWater = (x, id, ...r) => { if (id === pp.id && !ot.gave) { const at = a.C.pos(pp); ot.gave = { name: x.name, dx: x.x - at[0], dz: x.z - at[1] }; } return gw(x, id, ...r); };
      a.each(() => { const s = pp.say || ''; if (ot.said[ot.said.length - 1] !== s) ot.said.push(s); });
      Object.assign(api.my, { copy: a, cp: pp, ot });
    }
  },
  minutes: 90,
  check(api) {
    const { p, h, pp, st, copy, cp, ot } = api.my;
    copy.step(90);
    const back = /^No roof of my own\. Sleeping by (?:the fire|the cold hearth)\.$/, i = ot.said.indexOf(`${ot.gave?.name} brought me water.`);
    return [
      [`${p.name} got up and stood away while ${h.name} carried the cup back`, st.moved, `moved: ${st.moved}`],
      [`at the bedside ${h.name} found nobody, said so and set off back to the jar with the cup, the giving and kneeling dropped`, !!st.lost && st.lost.out === undefined && st.lost.say === `Could not find ${p.name}. Taking the water back to the jar.` && !!api.thought(api.my.hh, `Could not find ${p.name}.`) && st.lost.rest.join(',') === 'out,go,face,do,fx:pour', st.lost ? JSON.stringify(st.lost) : 'never given'],
      ['the cup was poured into the jar it came from, after a lift there, and nothing was held at the end', !!st.poured && st.poured.carry[4] === 'jar' && st.acts.includes('lift+water') && !api.my.hh.carry, `${JSON.stringify(st.poured)} | ${st.acts.join(' > ')} | carry ${JSON.stringify(api.my.hh.carry)}`],
      [`with no roof, ${cp.name} lay down by the fire with the no-roof line`, back.test(ot.bed || ''), ot.bed],
      ['whoever brought the water knelt on the far side of them from the view (towards -x -z)', !!ot.gave && ot.gave.dx < -0.3 && ot.gave.dz < -0.1, ot.gave ? `${ot.gave.name}: ${ot.gave.dx.toFixed(2)}, ${ot.gave.dz.toFixed(2)} from them` : 'never given'],
      [`after the drink ${cp.name} lay down again with the line they lay down with, not "Asleep."`, i >= 0 && back.test(ot.said[ot.said.length - 1]) && !ot.said.slice(i).includes('Asleep.') && cp.asleep, ot.said.join(' > ')],
      ['water-said found nothing false', api.rule('water-said').bad === 0, JSON.stringify(api.rule('water-said'))],
    ];
  },
};
