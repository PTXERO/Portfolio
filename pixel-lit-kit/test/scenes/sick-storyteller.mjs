// The storyteller paces trouble, but sickness comes only by a real source it sends: a stranger out of the wild who carries
// it (already coughing, or not yet), or a trader whose cart brings the cough; never a fever thrown at a village.
export default {
  name: 'sick-storyteller',
  about: "sickness, the storyteller: its 'sickness' trouble (C.inc.sickness) sends a stranger whose case (or hidden case) has src ['x', e, 'afar'] with e that stranger's own coming in the Chronicle, or a trader whose cart carries a cough strain with ev the trader's coming; nobody else in the valley starts carrying anything, and an open outbreak keeps the storyteller from sending another.",
  base: 's1_w912',
  setup(api) {
    const { S, C } = api, v = api.village();
    const carriers = () => S.people.filter((p) => !p.gone && (p.inc || p.sick?.s)).map((p) => p.id);
    const before = carriers(), e = api.incident(() => C.inc.sickness(v)), ev = C.eventById(e);
    Object.assign(api.my, { v, before, e, ev, after: carriers(), cart: S.cart ? { ...S.cart } : null });
  },
  minutes: 0,
  check(api) {
    const { S, C } = api, { v, before, ev, after, cart } = api.my;
    // (what it sends, read the same way whichever it was: a stranger with their source, or a cart with its strain)
    const sent = (CC, SS, e, aft, ct, was = before) => {
      if (!e) return { ok: false, what: 'nothing sent' };
      if (e.type === 'stranger') { const a = CC.living(e.who[0]), c = a && (a.sick?.s ? a.sick : a.inc); return { what: 'stranger', ok: !!c && c.src[0] === 'x' && c.src[1] === e.id && !!SS.ills.find((s) => s.id === c.s), new: aft.filter((id) => !was.includes(id)), who: a?.id, d: JSON.stringify(c) }; }
      if (e.type === 'trader') return { what: 'trader', ok: !!ct?.ill && ct.ill.ev === e.id && SS.ills.find((s) => s.id === ct.ill.s)?.k === 'cough', new: aft.filter((id) => !was.includes(id)), d: JSON.stringify(ct?.ill) };
      return { what: e.type, ok: false, d: e.text };
    };
    const here = sent(C, S, ev, after, cart);
    // (the other way it can fall: on a copy of the world, the dice let fall until the storyteller sends the other one)
    const want = here.what === 'stranger' ? 'trader' : 'stranger', c = api.copy(), carriers = (SS) => SS.people.filter((p) => !p.gone && (p.inc || p.sick?.s)).map((p) => p.id), was = carriers(c.S);
    let got = null; const k = c.luck((a) => { a.my.e = a.C.inc.sickness(a.village(v.id)); }, (a) => a.C.eventById(a.my.e)?.type === want, 60);
    if (k >= 0) { const e2 = c.C.eventById(c.my.e); got = sent(c.C, c.S, e2, carriers(c.S), c.S.cart ? { ...c.S.cart } : null, was); }
    // (and with an outbreak open the storyteller does not offer sickness: lore.js weighs it 0)
    const d = api.copy(); d.C.sickForce(d.village(v.id), 'cough', { now: 1 }); const blocked = !!d.C.sickOpen(d.village(v.id));
    return [
      [`it sent a ${here.what} carrying a real source`, here.ok, here.d],
      ['nobody else began to carry anything', here.what === 'trader' ? here.new.length === 0 : here.new.length === 1 && here.new[0] === here.who, JSON.stringify(here.new)],
      [`the other way it falls, a ${want}, also with a real source`, !!got && got.ok && (want === 'trader' ? got.new.length === 0 : got.new.length === 1), got ? got.d : `no way in 60 made it a ${want}`],
      ['an open outbreak is seen (C.sickOpen), so no second sickness is sent', blocked, ''],
    ];
  },
};
