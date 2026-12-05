// The same, the patient walking further off than the healer's line could name them from if it were a claim they are near.
import scene from './healer-follows.mjs';
export default {
  ...scene,
  name: 'healer-walks-far',
  about: 'heal-reach and named-near: as healer-follows, the patient walking 12 m off after the healer has set out; the healer follows and tends them there, and the healer\'s job line "Tend X: X is in a bad way." (true: it names the patient wherever they are) is read by named-near as what it says, not as a claim that X is near (found by this scene, fixed in the checker).',
  walk: [6, 10],
  setup(api) {
    scene.setup.call(this, api);
    // (the looks at which the healer's line names the patient while the patient is more than 10 m both from the healer and
    // from where the healer is walking to: where named-near, reading it as a claim of nearness, found it false)
    const { healer, q } = api.my, far = api.my.far = [];
    api.each((a) => {
      if (!/^Tend /.test(healer.say || '')) return;
      const t = healer.task, g = t && t.steps.slice(t.i).find((s) => s[0] === 'go'), d = a.dist(healer, q), gd = g ? a.dist([g[1], g[2]], q) : d;
      if (d > 10 && gd > 10) far.push(a.minute());
    });
  },
  check(api) {
    const { healer, q, far } = api.my, r = api.rule('named-near');
    return [
      ...scene.check(api),
      [`${healer.name}'s line named ${q.name} while ${q.name} was more than 10 m from her and from where she was going, and named-near found nothing false`, far.length > 0 && r.bad === 0, `${far.length} looks (from ${far.length ? far[0].toFixed(2) : '-'} min); named-near ${r.looks} looks, ${r.bad} bad`],
    ];
  },
};
