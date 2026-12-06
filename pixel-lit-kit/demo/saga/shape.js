// Emberwick Saga: one shape for each kind of object the sim reads all the time.
// The JavaScript engine gives an object a hidden class from the fields it has and the order they came in. A person's
// fields used to come in whatever order their life gave them (a save read back, a field added the first time it was
// wanted, one deleted when done with), so nearly every person had a class of their own, many fell back to a slow
// dictionary, and every function that reads people looked their fields up the slow way. Here every person is laid out
// once, in one order, with every field a person can ever have. A field they do not have is undefined, which reads
// exactly as a missing one does, and a save leaves it out just as it left out the missing one: nothing anybody does
// changes, only the order of the fields in a saved person.

// Every field a person can have, in one order: first those every person is born with (see newPerson in sim.js), then
// those that come and go, undefined while they are not had.
function lay(s) {
  return {
    id: s.id, name: s.name, family: s.family, sex: s.sex, born: s.born, age: s.age, mother: s.mother, father: s.father, spouse: s.spouse, kids: s.kids,
    home: s.home, village: s.village, joined: s.joined, g: s.g, skill: s.skill, need: s.need, nt: s.nt, th: s.th, mood: s.mood, rel: s.rel, mem: s.mem,
    mind: s.mind, lore: s.lore, gripe: s.gripe, seen: s.seen, x: s.x, z: s.z, heading: s.heading, act: s.act, leg: s.leg, task: s.task, carry: s.carry,
    in: s.in, io: s.io, asleep: s.asleep, wake: s.wake, wseq: s.wseq, wounds: s.wounds, marks: s.marks, sick: s.sick, preg: s.preg, coat: s.coat,
    renown: s.renown, epithet: s.epithet, why: s.why, say: s.say, work: s.work, role: s.role, hungry: s.hungry, dry: s.dry, last: s.last, lk: s.lk, proj: s.proj,
    // the day's choices and lines: when they chose, a plan that failed, the last meal, a call on a friend, a tale heard,
    // the day they told one, their household, a low spirit, what a gripe began with
    whyT: s.whyT, failed: s.failed, meal: s.meal, call: s.call, fill: s.fill, toldDay: s.toldDay, hh: s.hh, low: s.low, gev: s.gev,
    // company: who they saw asleep under the same roof, the last time they mourned, news to pass on
    slept: s.slept, lastMourn: s.lastMourn, news: s.news,
    // the body: soaked, a chill building, chills had, chilled lately, doses taken, catches had, a sickness not yet showing,
    // immunities, the last case and its event, the day last tended
    soak: s.soak, soakHow: s.soakHow, chl: s.chl, chn: s.chn, chilled: s.chilled, ex: s.ex, exn: s.exn, inc: s.inc, imm: s.imm, lastCase: s.lastCase, lastIll: s.lastIll, tended: s.tended,
    // family and village: promised, widowed, named for a tale, taken in, settling a new village
    betrothed: s.betrothed, widowed: s.widowed, named: s.named, guardian: s.guardian, settling: s.settling,
    // and the rest: blows struck, a thief found out, nights sat up with the sick, a healer's tale told, dead or gone
    blows: s.blows, thief: s.thief, sat: s.sat, healTale: s.healTale, gone: s.gone,
  };
}
const PERSON = new Set(Object.keys(lay({})));

// A person in the one shape, from a plain object with their fields (a new person's, or one read back from a save). A
// field this build does not know, from a save kept by another, is kept as it was, after the rest.
export function person(s) {
  const p = lay(s);
  for (const k in s) if (!PERSON.has(k)) p[k] = s[k];
  return p;
}

// A world read back from a save (or copied for a fork): everybody in the one shape, before anything else holds them.
export function shapeWorld(S) {
  const P = S.people; for (let i = 0; i < P.length; i++) P[i] = person(P[i]);
}
