// A wood-poor evening: one whole log in the store, the fire with two hours in it, a festival from seven. The lamps are lit
// from the fire at dusk; lighting them takes nothing from the store (until build 27's repair each took 0.02 of a log,
// below the fire's keep, and left the store with less than a whole log, which no take can lift: the festival's fire then
// went out with nine-tenths of a log in the store). The store's log is still whole when the fire wants it, and goes on it.
export default {
  name: 'lamp-strand',
  about: 'the fire\'s last log (build 27): Foxholt (five lamps) at half past four, the fire with two hours in it from twenty past five and one whole log in the store, a festival from seven, and no log coming in after twenty past five: the lamps are lit at dusk without touching the store, so the log is still whole when the fire wants it for the festival, one villager puts it on, and the fire never goes cold while the store holds any wood.',
  base: 's1_w912',
  at: 16.5,
  setup(api) {
    api.weather('clear', { temp: 15, hold: true });
    const v = api.village(2341), day = Math.floor(api.S.t / 24) * 24;
    api.store(v, { wood: 5 }); api.fire(v, true, 3);
    // (a wood-poor evening, as in Millden or Hartrest in the year-10 world: no log reaches the store from twenty past five,
    // a log brought home then being let fall by the way (FX.give); the store is set then to one whole log and the fire to
    // two hours, before the lamps are lit at dusk)
    const give = api.C.FX.give; let shut = false; api.C.FX.give = (p, ...r) => { if (shut && p.village === v.id && p.carry && p.carry[0] === 'wood') { p.carry = null; return; } return give(p, ...r); };
    api.at(50, (a) => { shut = true; a.store(v, { wood: 1 }); a.fire(v, true, 2); });
    const g = api.festival(v, { at: day + 19 });
    const seen = { lit: [], nibbled: [], woodAtGather: null, coldDuring: 0, coldWithLog: 0, looksDuring: 0, fed: [] };
    const lit = api.C.FX.lit; api.C.FX.lit = (p, ...r) => { const w0 = v.stock.wood, out = lit(p, ...r); if (p.village === v.id && out !== false) { seen.lit.push(`${api.clockText()} ${w0.toFixed(2)}->${v.stock.wood.toFixed(2)}`); if (v.stock.wood !== w0) seen.nibbled.push(seen.lit[seen.lit.length - 1]); } return out; };
    const stoke = api.C.FX.stoke; api.C.FX.stoke = (p, ...r) => { const f0 = v.fuel, out = stoke(p, ...r); if (p.village === v.id) seen.fed.push(`${p.name} [${p.task ? p.task.k : '-'}] ${api.clockText()} ${f0.toFixed(2)}->${v.fuel.toFixed(2)}`); return out; };
    api.each((a) => {
      if (a.S.t >= g.at - 1 && seen.woodAtGather == null) seen.woodAtGather = v.stock.wood;
      if (a.S.t >= g.at && a.S.t < g.until) { seen.looksDuring++; if (!(v.fuel > 0)) { seen.coldDuring++; if (v.stock.wood > 0) seen.coldWithLog++; } }
    });
    Object.assign(api.my, { v, g, seen });
  },
  minutes: 240,                                                           // (to half past eight: an hour and a half into the festival)
  check(api) {
    const { v, seen } = api.my;
    return [
      ['the lamps were lit from the fire at dusk', seen.lit.length > 0, seen.lit.join(' | ')],
      ['lighting them took nothing from the store', seen.lit.length > 0 && !seen.nibbled.length, seen.nibbled.join(' | ') || 'none took any'],
      ['the store\'s log was still whole an hour before the festival', seen.woodAtGather === 1, `store ${seen.woodAtGather}`],
      ['one villager put it on the fire', seen.fed.length === 1, seen.fed.join(' | ') || 'nobody'],
      ['the festival\'s fire never went cold while the store held any wood', seen.coldWithLog === 0, `${seen.coldWithLog} looks cold with wood in store, ${seen.coldDuring} cold in all, of ${seen.looksDuring} in the festival; fuel now ${v.fuel.toFixed(2)}, store ${v.stock.wood}, ${api.clockText()}`],
    ];
  },
};
