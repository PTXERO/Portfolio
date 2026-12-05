// Food carried to a starving neighbour: taken from the store only while it is still wanted there.
export default {
  name: 'gift-need',
  about: 'gift-need (no live looks in the full run): food is carried to a starving village only while it still wants it; the load given while wanted counts (renown, the chronicle), the job is no longer offered once loads on the way cover the want, and one sent before the hungry village got food of its own takes nothing.',
  base: 's1_w912',
  setup(api) {
    api.clock(8);
    const [em, fox] = [api.village(1367), api.village(2341)], label = `carry food to hungry ${fox.name}`, S = api.S, C = api.C;
    // Foxholt hungry: short by a load and a half of what it still wants (ten days' food at the next morning round)
    const want = () => (10 + (((29 - S.t % 24) % 24) || 24) / 24) * C.eaters(fox) * 3.05;
    api.famine(fox, Math.round(want() - 60));
    const [a, b] = api.find('adult', { village: em, awake: true, out: true, f: (q) => !q.sick && !q.wounds?.length });
    api.place(a, [em.sx + 3, em.sz + 3], { secs: 600 }); api.place(b, [em.sx - 18, em.sz - 14], { secs: 7200 });
    const r0 = a.renown;
    const asked = api.job(a, label);
    const st = { asked, r0, bAsked: null, closed: null, rB: b.renown, gotOwn: null };
    // once a's load is given: b is sent for the half load still wanted; then the job is no longer offered; then
    // Foxholt's own hunters bring food in before b gets to the store
    api.each(() => {
      if (st.bAsked != null || !api.events('gift').length) return;
      st.bAsked = api.job(b, label); st.rB = b.renown;
      C.postJobs(em); st.closed = !em.jobs.some((j) => j.k === 'gift');
      api.store(fox, { meat: (fox.stock.meat || 0) + Math.ceil(want()) }); st.gotOwn = api.minute();
    });
    Object.assign(api.my, { em, fox, a, b, st });
  },
  minutes: 8,
  check(api) {
    const { fox, a, b, st } = api.my, gifts = api.events('gift'), r = api.rule('gift-need');
    const no = `We are sending no more food to ${fox.name} just now.`;
    return [
      [`${a.name} was sent with food for hungry ${fox.name}`, st.asked, api.lines(a).map((l) => l.say).filter(Boolean).slice(0, 3).join(' / ')],
      ['the load came while wanted: one chronicle entry naming the carrier, and renown', gifts.length === 1 && gifts[0].who.includes(a.id) && Math.abs(a.renown - st.r0 - 1) < 1e-9, gifts.map((e) => e.text).join(' | ') + ` (renown ${st.r0} -> ${a.renown})`],
      [`${b.name} was sent for the half load still wanted`, st.bAsked === true, String(st.bAsked)],
      ['with that load on its way, nobody else is asked', st.closed === true, String(st.closed)],
      [`${fox.name}'s own food came in before ${b.name} took any: ${b.name} takes nothing`, !!api.thought(b, no) && !(b.carry && b.carry[0] === 'bread'), api.mind(b).map((x) => x.text).join(' / ')],
      [`no renown for ${b.name}, and no second entry`, b.renown === st.rB && gifts.length === 1, `${st.rB} -> ${b.renown}`],
      ['gift-need was read (food taken, food given)', r.looks >= 2 && r.bad === 0, JSON.stringify(r)],
    ];
  },
};
