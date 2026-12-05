// The same, the patient walking further off than the healer's line can name them from (see the note).
import scene from './healer-follows.mjs';
export default {
  ...scene,
  name: 'healer-walks-far',
  about: 'heal-reach and named-near: as healer-follows, the patient walking 12 m off; the healer follows and tends them there, but named-near (HARD) reads the healer\'s true line "Tend X: X is in a bad way." as false while X is more than 10 m from the spot the healer is still walking to.',
  walk: [6, 10],
  knownRules: ['named-near'],
  known: 'new (found by this scene): named-near reads a job line naming its patient ("Tend X: X is in a bad way.") as a claim that X is near; the line is true, the rule over-reaches (checker, not sim)',
};
