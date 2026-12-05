// The dead are carried to the grave, never to the store; a carrier who must stop sets the body down where they stand.
export default {
  name: 'body-store',
  about: 'body-store (thin in the full run): one carrying the dead who is made to think again goes on to the grave ("Taking X to be buried."); made too thirsty to go on, sets the body down where they stand ("Setting X down for now."), never "Carrying this back to the store." as an armful of firewood is; the body lies there, and its burial is asked for again.',
  base: 7,
  setup(api) {
    const v = api.village(), [dead, b, c] = api.find('adult');
    api.place(dead, [v.x + 14, v.z - 6], { secs: 3600 }); api.die(dead, 'in a fall');
    api.place(b, [v.x + 10, v.z - 3], { secs: 60 }); api.needs(b, { thirst: 0.9, food: 0.9, warm: 0.9 });
    const st = { buryJob: api.job(b, `bury ${dead.name}`), lifted: null, again: null, setDown: null, wood: null, nearStore: [] };
    api.each(() => {
      const body = api.S.bodies.find((x) => x.id === dead.id);
      if (body && !body.held && Math.hypot(body.x - v.sx, body.z - v.sz) < 4) st.nearStore.push(api.minute().toFixed(2));
      if (st.lifted == null && b.carry && b.carry[0] === 'body') {
        st.lifted = api.minute(); api.decide(b); st.again = api.line(b); api.look();           // (made to think again on the way: goes on)
        api.at(0.3, () => { api.needs(b, { thirst: 0.1 }); api.decide(b); st.setDown = api.line(b); api.look(); });      // (then too thirsty to go on)
      }
    });
    // and one gathering firewood, made to think again with an armful: carries it back to the store
    api.place(c, [v.x - 6, v.z + 4], { secs: 60 }); api.job(c, 'gather firewood');
    api.each(() => { if (st.wood == null && c.carry && c.carry[0] === 'wood') { api.decide(c); st.wood = api.line(c); api.look(); } });
    Object.assign(api.my, { v, dead, b, c, st });
  },
  minutes: 10,                                                            // (the firewood takes eight)
  check(api) {
    { const { v, dead, st } = api.my, body = api.S.bodies.find((x) => x.id === dead.id); api.C.postJobs(v); st.left = { buried: !body, held: body ? body.held : null, asked: v.jobs.some((j) => j.k === 'bury' && j.id === dead.id) }; }
    const { dead, b, st } = api.my, store = 'Carrying this back to the store.';
    return [
      [`${b.name} took up ${dead.name} to bury`, st.buryJob && st.lifted != null, `${st.buryJob} ${st.lifted}`],
      ['made to think again with the body, goes on to the grave', st.again === `Taking ${dead.name} to be buried.`, st.again],
      ['made too thirsty to go on, sets the body down where they stand', st.setDown === `Setting ${dead.name} down for now.`, st.setDown],
      [`${b.name} never says "${store}"`, !api.said(b, store), api.lines(b).map((l) => l.say).join(' / ')],
      ['the body never lay at the store', !st.nearStore.length, st.nearStore.slice(0, 3).join(', ')],
      [`${dead.name} lies where set down, or is buried, and the burial is asked for again`, st.left && (st.left.buried || st.left.asked), JSON.stringify(st.left)],
      ['firewood made to think again over goes back to the store (the line read)', st.wood === store, st.wood],
      ['body-store was read', api.rule('body-store').looks >= 1 && api.rule('body-store').bad === 0, JSON.stringify(api.rule('body-store'))],
    ];
  },
};
