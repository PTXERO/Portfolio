import { createHitboxes } from '../../src/collide.js?b=23';

// Emberwick: a small camp of individuals. This file is the whole simulation
// and draws nothing. Each person has needs, a temperament, opinions of the
// others, a job, a home and a memory; every few moments they weigh up what
// matters most and go and do it. Tasks are generator functions, so a task
// reads top to bottom like the thing the person is doing.
//
//   const sim = createSim({ seed: 7 });
//   sim.step(hours);                 // advance the world
//   sim.people, sim.sheep, sim.log   // everything the view needs

const TAU = Math.PI * 2;
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
// Math.hypot may round differently once a browser optimises the code; a seeded world must not.
const hyp = (x, z) => Math.sqrt(x * x + z * z);
const dist = (a, b) => hyp(a.x - b.x, a.z - b.z);

export const PLACES = {
  hearth: { x: 0, z: 0 }, woodpile: { x: 2.9, z: -1.9 }, pantry: { x: -3.0, z: -1.7 },
  shrine: { x: -4.5, z: 12.5 }, dummy: { x: 8.0, z: 3.0 }, pasture: { x: 13.5, z: -8.5 }, pen: { x: 8.0, z: -7.0 },
  meadow: { x: 11, z: 9 }, woods: { x: -12, z: 5 },
  trees: [[-10.5, 2.5], [-13.5, 3.5], [-12, 6], [-9.5, 7.5], [-14.5, 7], [-12.5, 9.5], [-15.5, 4.5], [-9, 4.8], [-16, 9.5], [-11, 12],
    [15.5, 2], [4, 15], [-6, -14.5], [17, -3], [1, -15.5], [-16.5, -6], [9.5, 14.5], [-1.5, 16.5]],
  bushes: [[9.5, 7.5], [11.5, 9.5], [12.8, 7.2], [10.2, 11], [13.5, 10.5], [8.2, 9.8]],
  stones: [[5.5, 9.5], [-7.5, -11], [15, 6], [-15, -1.5], [3.5, -13], [-8.5, 15]],
  tents: [[-8.2, -1.8], [-7.2, -6.0], [-4.2, -8.8], [-0.2, -10.0], [3.8, -9.0]],
};

// Who lives here. traits: social (seeks company), diligent (works), brave,
// owl (how late they keep: negative rises early, positive stays up).
export const CAST = [
  { name: 'Oren', role: 'shepherd', preset: 'Shepherd', tent: 0, traits: { social: 0.4, diligent: 0.8, brave: 0.6, owl: -0.3 }, about: 'Keeps the flock. Counts them twice.' },
  { name: 'Bram', role: 'guard', preset: 'Knight', tent: 4, traits: { social: 0.3, diligent: 0.9, brave: 1.0, owl: 2.1 }, about: 'Walks the edge of the dark so nobody else has to.' },
  { name: 'Maeve', role: 'witch', preset: 'Witch', tent: 3, traits: { social: 0.35, diligent: 0.6, brave: 0.7, owl: 1.3 }, about: 'Reads the standing stone by night. Sleeps till noon.' },
  { name: 'Sorrel', role: 'woodcutter', preset: 'Ranger', tent: 1, traits: { social: 0.5, diligent: 0.9, brave: 0.8, owl: 0 }, about: 'Keeps the woodpile high and says little.' },
  { name: 'Tobin', role: 'monk', preset: 'Monk', tent: 2, traits: { social: 0.6, diligent: 0.7, brave: 0.5, owl: -0.5 }, about: 'Tends the fire as if it were a guest.' },
  { name: 'Wren', role: 'forager', preset: 'Farmer', tent: 1, traits: { social: 0.8, diligent: 0.85, brave: 0.4, owl: -0.2 }, about: 'Knows every bush. Feeds everyone.' },
  { name: 'Aldric', role: 'noble', preset: 'Royal', tent: 3, traits: { social: 1.0, diligent: 0.2, brave: 0.3, owl: 0.4 }, about: 'Inspects things. Has opinions. Loves a chat.' },
  { name: 'Fen', role: 'rogue', preset: 'Rogue', tent: 4, traits: { social: 0.5, diligent: 0.25, brave: 0.7, owl: 1.5 }, about: 'Light fingers, lighter conscience, bad at mornings.' },
  { name: 'Pip', role: 'child', preset: 'Pip', tent: 0, traits: { social: 0.9, diligent: 0.2, brave: 0.9, owl: -0.8 }, about: 'Seven. Faster than the sheep, nearly.' },
  { name: 'Ysolt', role: 'elder', preset: 'Ysolt', tent: 2, traits: { social: 0.75, diligent: 0.4, brave: 0.5, owl: -0.6 }, about: 'Has a story for every star and tells them slowly.' },
];
const STORIES = ['the fox who stole the moon', 'the winter the river sang', 'the lantern that would not go out', 'the giant asleep under the hill', 'the first shepherd and the last wolf', 'the bride of the standing stone', 'how the pines learned to whisper'];
const ROLE_NAMES = { shepherd: 'Shepherd', guard: 'Guard', witch: 'Witch', woodcutter: 'Woodcutter', monk: 'Fire-keeper', forager: 'Forager', noble: 'Lord of not much', rogue: 'Ne\'er-do-well', child: 'Child', elder: 'Elder' };

export function createSim({ seed = 7, stage = null } = {}) {
  let s = seed >>> 0;
  const rng = () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (list) => list[Math.floor(rng() * list.length)];
  // Highest score wins. Scores are drawn once each, in order: never call rng inside a sort
  // comparison, because engines do not promise how many comparisons a sort makes.
  const best = (list, score) => { let top = null, max = -Infinity; for (const item of list) { const v = score(item); if (v > max) { max = v; top = item; } } return top; };
  const boxes = createHitboxes(stage);

  const sim = {
    time: 6.5, day: 1, hour: 6.5, wood: 6, food: 8, fuel: 0.7, feast: 0, lastFeast: -9,
    people: [], sheep: [], bushes: PLACES.bushes.map(([x, z]) => ({ x, z, berries: 3 })),
    flock: { mode: 'pen', leader: null }, log: [], flags: {}, boxes, places: PLACES, rng,
  };
  const stamp = () => ({ day: sim.day, hour: sim.hour });
  const tell = (text, who = []) => { sim.log.push({ ...stamp(), text, who: who.map((p) => p.id) }); if (sim.log.length > 200) sim.log.shift(); };
  const once = (key) => { if (sim.flags[key]) return false; sim.flags[key] = true; return true; };

  // --- people ---------------------------------------------------------------
  CAST.forEach((c, id) => {
    const [tx, tz] = PLACES.tents[c.tent], side = CAST.slice(0, id).some((o) => o.tent === c.tent) ? 1 : -1;
    const home = { x: tx + side * 1.25, z: tz + 1.3 };
    const p = {
      id, ...c, title: ROLE_NAMES[c.role], home, x: home.x, z: home.z, heading: 0, clip: 'idle', moved: 0, hop: 0,
      pace: c.role === 'elder' ? 9 : c.role === 'child' ? 19 : 15,          // world units per hour
      needs: { hunger: 0.6 + rng() * 0.3, energy: 0.92 + rng() * 0.08, warmth: 0.9, social: 0.4 + rng() * 0.4 },
      joy: 0, mood: 0.7, rel: {}, grudges: {}, memory: [], thought: 'Waking up.', doing: 'waking', busy: 0,
      carrying: null, asleep: false, chatting: null, emote: null, task: null, think: rng() * 0.2, greeted: {}, dt: 0,
    };
    p.box = boxes.add({ owner: p, kind: 'body', a: [0, 0.3, 0], b: [0, 1.4, 0], radius: 0.27, data: p });
    sim.people.push(p);
  });
  const P = Object.fromEntries(sim.people.map((p) => [p.name, p]));
  for (const p of sim.people) for (const q of sim.people) if (p !== q) p.rel[q.id] = (rng() - 0.4) * 0.3;
  // A little history, so day one already has texture.
  const bond = (a, b, v) => { P[a].rel[P[b].id] = v; P[b].rel[P[a].id] = v; };
  bond('Pip', 'Ysolt', 0.7); bond('Pip', 'Oren', 0.55); bond('Wren', 'Sorrel', 0.5); bond('Bram', 'Fen', -0.35); bond('Maeve', 'Tobin', -0.2); bond('Aldric', 'Sorrel', -0.15); bond('Tobin', 'Ysolt', 0.45);

  // Fixed things that block the way.
  const block = (x, z, radius, h = 1.5) => boxes.add({ owner: { position: { x, y: 0, z } }, kind: 'body', a: [0, radius, 0], b: [0, Math.max(radius, h), 0], radius, fixed: true });
  PLACES.trees.forEach(([x, z]) => block(x, z, 0.32, 2)); PLACES.stones.forEach(([x, z]) => block(x, z, 0.5));
  PLACES.tents.forEach(([x, z]) => block(x, z, 0.95)); PLACES.bushes.forEach(([x, z]) => block(x, z, 0.45, 0.6));
  block(0, 0, 0.6, 0.6); block(PLACES.woodpile.x, PLACES.woodpile.z, 0.55, 0.6); block(PLACES.pantry.x, PLACES.pantry.z, 0.5, 0.7);
  block(PLACES.shrine.x, PLACES.shrine.z, 0.5, 2); block(PLACES.dummy.x, PLACES.dummy.z, 0.25, 1.5);

  // --- sheep ----------------------------------------------------------------
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU, sh = { id: i, x: PLACES.pen.x + Math.cos(a) * 0.9, z: PLACES.pen.z + Math.sin(a) * 0.9, heading: a, clip: 'idle', moved: 0, slot: a, panic: 0, stray: null, follow: null, pause: rng() };
    sh.box = boxes.add({ owner: sh, kind: 'body', a: [0, 0.3, 0], b: [0, 0.3, 0], radius: 0.3, data: sh });
    sim.sheep.push(sh);
  }
  // Hitboxes read owner.position; people and sheep keep plain x/z.
  for (const e of [...sim.people, ...sim.sheep]) Object.defineProperty(e, 'position', { value: { get x() { return e.x; }, set x(v) { e.x = v; }, y: 0, get z() { return e.z; }, set z(v) { e.z = v; } } });

  // --- helpers --------------------------------------------------------------
  const night = () => sim.hour >= 20.5 || sim.hour < 5.5;
  const between = (h, from, to) => from <= to ? h >= from && h < to : h >= from || h < to;
  const bedtime = (p) => (21.5 + p.traits.owl * 2.2) % 24, waketime = (p) => Math.max(5.8, 6 + p.traits.owl * 2.4);
  const sleepy = (p) => between(sim.hour, bedtime(p), waketime(p));
  const awake = (p) => !p.asleep;
  const say = (p, icon, hours = 0.14) => { p.emote = { icon, left: hours }; };
  const remember = (p, text) => { p.memory.unshift({ ...stamp(), text }); if (p.memory.length > 7) p.memory.pop(); };
  const like = (p, q, by) => {
    const before = (p.rel[q.id] + q.rel[p.id]) / 2;
    p.rel[q.id] = clamp(p.rel[q.id] + by, -1, 1); q.rel[p.id] = clamp(q.rel[p.id] + by * 0.8, -1, 1);
    const after = (p.rel[q.id] + q.rel[p.id]) / 2;
    if (before < 0.62 && after >= 0.62) { tell(`${p.name} and ${q.name} have become fast friends.`, [p, q]); remember(p, `${q.name} is a true friend.`); remember(q, `${p.name} is a true friend.`); }
    if (before > -0.45 && after <= -0.45) { tell(`${p.name} and ${q.name} have fallen out.`, [p, q]); remember(p, `Not speaking to ${q.name}.`); remember(q, `Not speaking to ${p.name}.`); }
  };
  const seat = (p, r = 2.25) => { const a = p.id / sim.people.length * TAU + 0.4; return { x: Math.cos(a) * r, z: Math.sin(a) * r }; };
  const faceTo = (p, t) => { p.heading = Math.atan2(t.x - p.x, t.z - p.z); };
  const fireWarm = () => sim.fuel > 0.05;

  // --- building blocks every task is made from --------------------------------
  function* goTo(p, target, near = 0.6, speed = 1) {
    let stall = 0, detour = 0, side = 1, tries = 0;
    for (;;) {
      const t = typeof target === 'function' ? target() : target, dx = t.x - p.x, dz = t.z - p.z, far = hyp(dx, dz);
      if (far <= near) { p.clip = 'idle'; return true; }
      let a = Math.atan2(dx, dz);
      if (detour > 0) { a += side * 1.15; detour -= p.dt; }
      const step = Math.min(far, p.pace * speed * (0.75 + 0.25 * p.needs.energy) * p.dt);
      p.x += Math.sin(a) * step; p.z += Math.cos(a) * step; p.heading = a; p.clip = 'walk'; p.moved += step;
      yield;
      if (detour <= 0) {
        const made = far - hyp(t.x - p.x, t.z - p.z);
        if (made < step * 0.3) { stall += p.dt; if (stall > 0.03) { stall = 0; detour = 0.07 + rng() * 0.08; side = rng() < 0.5 ? -1 : 1; if (++tries > 14) { p.clip = 'idle'; return false; } } } else stall = 0;
      }
    }
  }
  function* act(p, clip, hours, toward = null) {
    for (let left = hours; left > 0; left -= p.dt) { p.clip = clip; if (toward) faceTo(p, toward); yield; }
  }
  const begin = (p, doing, thought, busy = 1) => { p.doing = doing; p.thought = thought; p.busy = busy; };

  // --- tasks ----------------------------------------------------------------
  const tasks = {
    *sleep(p) {
      begin(p, 'going to bed', pick(['Time to turn in.', 'Eyes are closing on their own.', 'Enough for one day.']), 2);
      // Whoever turns in bank the fire on the way, if it needs it.
      if (sim.fuel < 0.55 && sim.wood >= 1 && p.role !== 'child' && dist(p, PLACES.hearth) < 9) { yield* tasks.stoke(p); begin(p, 'going to bed', 'Fire is banked. Bed.', 2); }
      yield* goTo(p, p.home, 0.5);
      p.asleep = true; p.doing = 'sleeping'; p.thought = 'Zzz.'; p.heading = 2.2 + p.id;
      while ((p.needs.energy < 0.97 || sleepy(p)) && p.needs.hunger > 0.07) { p.clip = 'sleep'; yield; }
      p.asleep = false; say(p, 'note'); remember(p, p.needs.warmth < 0.4 ? 'Woke up cold.' : 'Slept well.');
    },
    *eat(p) {
      begin(p, 'getting food', pick(['Stomach is growling.', 'Something to eat first.', 'Is there anything in the pantry?']), 2);
      yield* goTo(p, PLACES.pantry, 1.15);
      if (sim.food >= 1) {
        sim.food -= 1; yield* act(p, 'work', 0.06, PLACES.pantry); p.carrying = 'food';
        p.doing = 'eating'; p.thought = 'A bowl by the fire. Good.';
        yield* goTo(p, seat(p), 0.4); yield* act(p, 'sit', 0.32, PLACES.hearth);
        p.carrying = null; p.needs.hunger = 1; p.joy += 0.08;
      } else {
        say(p, 'question', 0.25); p.joy -= 0.18; remember(p, 'The pantry was empty.');
        if (once('empty' + sim.day)) tell(`The pantry is empty. ${p.name} goes hungry to the bushes.`, [p]);
        p.thought = 'Nothing left. Berries it is.';
        const bush = best(sim.bushes.filter((b) => b.berries >= 1), (b) => -dist(p, b));
        if (bush) { yield* goTo(p, bush, 1.0); yield* act(p, 'work', 0.4, bush); bush.berries -= 1; p.needs.hunger = Math.min(1, p.needs.hunger + 0.6); }
        else { yield* act(p, 'idle', 0.3); p.needs.hunger = Math.max(p.needs.hunger, 0.25); }
      }
    },
    *stoke(p) {
      const dead = sim.fuel < 0.06;
      begin(p, 'feeding the fire', dead ? 'The fire is out!' : 'The fire is burning low.', 1);
      yield* goTo(p, PLACES.woodpile, 1.2);
      if (sim.wood < 1) { say(p, 'question'); p.thought = 'No wood. Somebody has to cut some.'; yield* act(p, 'idle', 0.1); return; }
      sim.wood -= 1; yield* act(p, 'work', 0.05, PLACES.woodpile); p.carrying = 'wood';
      yield* goTo(p, PLACES.hearth, 1.25); yield* act(p, 'work', 0.07, PLACES.hearth);
      p.carrying = null; sim.fuel = Math.min(1, sim.fuel + 0.42); p.joy += 0.05;
      if (dead) { tell(`${p.name} rekindled the fire.`, [p]); say(p, 'spark'); }
    },
    *chop(p) {
      begin(p, 'cutting wood', sim.wood <= 3 ? 'The woodpile is nearly gone. To the pines.' : 'Another load for the pile.', 1);
      const [x, z] = pick(PLACES.trees.slice(0, 10)), tree = { x, z };
      if (!(yield* goTo(p, tree, 1.15))) return;
      p.doing = 'chopping'; say(p, 'spark', 0.3); yield* act(p, 'work', 0.75, tree);
      p.carrying = 'wood'; p.doing = 'hauling wood'; p.thought = 'Heavy, but it burns well.';
      yield* goTo(p, PLACES.woodpile, 1.2); yield* act(p, 'work', 0.05, PLACES.woodpile);
      p.carrying = null; sim.wood = Math.min(14, sim.wood + 3); remember(p, 'Brought in firewood.');
    },
    *forage(p) {
      const bush = best(sim.bushes.filter((b) => b.berries >= 1), (b) => -dist(p, b) + rng() * 3);
      if (!bush) { begin(p, 'looking for berries', 'The bushes are bare. They need a day.', 0); yield* tasks.wander(p); return; }
      begin(p, 'picking berries', sim.food <= 3 ? 'The pantry is nearly bare. Quickly now.' : 'The bushes by the meadow are heavy.', 1);
      if (!(yield* goTo(p, bush, 1.05))) return;
      yield* act(p, 'work', 0.45, bush); bush.berries -= 1; p.carrying = 'food'; p.doing = 'carrying berries';
      yield* goTo(p, PLACES.pantry, 1.15); yield* act(p, 'work', 0.05, PLACES.pantry);
      p.carrying = null; sim.food = Math.min(18, sim.food + 5); remember(p, 'Filled a basket for the pantry.');
    },
    *warm(p) {
      begin(p, 'warming up', 'Cold to the bone. The fire.', 1);
      if (!fireWarm() || sim.fuel < 0.2) yield* tasks.stoke(p);
      p.doing = 'warming up'; yield* goTo(p, seat(p), 0.4);
      for (let t = 0; t < 1.2 && p.needs.warmth < 0.92 && fireWarm(); t += p.dt) { p.clip = 'sit'; faceTo(p, PLACES.hearth); yield; }
    },
    *hearth(p) {
      begin(p, 'sitting by the fire', pick(['Nothing better than a fire and faces round it.', 'A seat by the fire.', 'Watching the sparks go up.']), 0);
      yield* goTo(p, seat(p), 0.4);
      for (let t = 0, len = 0.5 + rng() * 0.6; t < len; t += p.dt) { p.clip = sim.telling === p ? 'talk' : 'sit'; faceTo(p, PLACES.hearth); yield; }
    },
    *feast(p) {
      begin(p, 'feasting', 'A full pantry! Tonight we feast.', 1);
      yield* goTo(p, seat(p, 2.6), 0.5);
      while (sim.feast > 0) { p.clip = 'cheer'; faceTo(p, PLACES.hearth); p.needs.hunger = 1; p.needs.social = Math.min(1, p.needs.social + p.dt); yield; }
      p.joy += 0.4; remember(p, 'We feasted. What a night.');
    },
    *wander(p) {
      begin(p, 'strolling', pick(['Just stretching the legs.', 'A turn round the camp.', 'Nowhere to be.', 'Seeing what there is to see.']), 0);
      const a = rng() * TAU, r = 3 + rng() * 6;
      yield* goTo(p, { x: Math.cos(a) * r, z: Math.sin(a) * r }, 0.6, 0.8);
      yield* act(p, 'idle', 0.08 + rng() * 0.2);
    },
    *chat(p, q) {
      begin(p, `finding ${q.name}`, p.rel[q.id] > 0.3 ? `Haven't talked to ${q.name} today.` : `A word with ${q.name}.`, 1);
      let chased = 0;
      const reached = yield* (function* () { for (const _ of goTo(p, () => q, 1.25)) { chased += p.dt; if (chased > 1 || q.asleep) return false; yield; } return true; })();
      if (!reached || dist(p, q) > 1.9 || q.busy > 1 || q.chatting || q.asleep) { p.thought = `${q.name} is busy. Later.`; return; }
      const len = 0.22 + rng() * 0.3;
      p.chatting = q; q.chatting = p; q.task?.return(); q.task = tasks.listen(q, p, len); q.think = len + 0.05;
      p.doing = `talking with ${q.name}`; q.doing = `talking with ${p.name}`; q.thought = `${p.name} wants a word.`; q.busy = 1;
      for (let t = 0; t < len; t += p.dt) { p.clip = 'talk'; faceTo(p, q); if (Math.floor(t * 12) % 2 === 0) say(p, 'talk', 0.05); else say(q, 'talk', 0.05); yield; }
      p.chatting = q.chatting = null;
      // How it went: liking, similar temperaments, mood, and luck.
      const chem = 0.2 + 0.5 * p.rel[q.id] + 0.3 * (1 - Math.abs(p.traits.social - q.traits.social)) + 0.3 * (p.mood + q.mood - 1) + (rng() - 0.5) * 0.9;
      for (const x of [p, q]) x.needs.social = Math.min(1, x.needs.social + 0.55);
      if (chem > 0) {
        like(p, q, 0.05 + 0.1 * rng()); const big = chem > 0.6;
        say(p, big ? 'heart' : 'note', 0.2); say(q, big ? 'heart' : 'note', 0.2); p.joy += 0.08; q.joy += 0.08;
        remember(p, `A good talk with ${q.name}.`); remember(q, `A good talk with ${p.name}.`);
        // Gossip travels: a grudge shared is a grudge halved, and doubled.
        const about = Object.keys(p.grudges).map(Number).find((id) => id !== q.id && !q.grudges[id]);
        if (about !== undefined && rng() < 0.5) { const who = sim.people[about]; q.grudges[about] = true; q.rel[about] = clamp(q.rel[about] - 0.12, -1, 1); remember(q, `${p.name} says ${who.name} raids the pantry.`); }
      } else {
        like(p, q, -0.07 - 0.06 * rng()); say(p, 'cross', 0.2); say(q, 'cross', 0.2); p.joy -= 0.06; q.joy -= 0.06;
        remember(p, `Bickered with ${q.name}.`); remember(q, `Bickered with ${p.name}.`);
      }
    },
    *listen(p, q, len) { for (let t = 0; t < len; t += p.dt) { p.clip = Math.floor(t * 12) % 2 ? 'talk' : 'idle'; faceTo(p, q); yield; } },

    // --- work, by calling ---
    *shepherd(p) {
      const flock = sim.flock, lost = sim.sheep.find((sh) => sh.stray);
      if (lost && flock.mode !== 'follow') {
        begin(p, 'searching for a lost sheep', 'She will be out by the far stones. She always is.', 2);
        yield* goTo(p, () => lost, 1.3); lost.stray = null; lost.follow = p; say(p, 'heart', 0.25);
        p.doing = 'bringing her home'; p.thought = 'There you are. Come on.';
        yield* goTo(p, flock.mode === 'pasture' ? PLACES.pasture : PLACES.pen, 1.6, 0.8); lost.follow = null;
        tell(`${p.name} found the lost sheep and walked her home${night() ? ' by lantern light' : ''}.`, [p]); remember(p, 'Found her. All six again.'); p.joy += 0.4;
      } else if (between(sim.hour, 7, 17.3)) {
        if (flock.mode !== 'pasture') {
          begin(p, 'leading the flock out', 'Out to the pasture, the lot of you.', 1);
          yield* goTo(p, PLACES.pen, 1.6); flock.mode = 'follow'; flock.leader = p; say(p, 'note');
          yield* goTo(p, PLACES.pasture, 1.2, 0.75); flock.mode = 'pasture'; flock.leader = null;
        }
        begin(p, 'watching the flock', pick(['Six. All six. Good.', 'Grass is sweet up here.', 'Keeping one eye on the tree line.']), 0);
        const a = rng() * TAU; yield* goTo(p, { x: PLACES.pasture.x + Math.cos(a) * 2.8, z: PLACES.pasture.z + Math.sin(a) * 2.8 }, 0.5, 0.6);
        yield* act(p, 'idle', 0.3 + rng() * 0.3, PLACES.pasture);
      } else if (flock.mode !== 'pen') {
        begin(p, 'bringing the flock home', 'Light is going. Home, all of you.', 2);
        yield* goTo(p, PLACES.pasture, 2.0); flock.mode = 'follow'; flock.leader = p;
        // Now and then one slips away at dusk.
        if (rng() < 0.4 && !lost) { const sh = pick(sim.sheep), a = rng() * TAU; sh.stray = { x: PLACES.pasture.x + Math.cos(a) * 7, z: PLACES.pasture.z + Math.sin(a) * 5 - 2 }; }
        yield* goTo(p, PLACES.pen, 1.4, 0.75); flock.mode = 'pen'; flock.leader = null;
        if (sim.sheep.some((sh) => sh.stray) && once('count' + sim.day)) { say(p, 'alert', 0.3); tell(`${p.name} counts five sheep at the pen. One is missing.`, [p]); remember(p, 'One of the flock is missing.'); p.joy -= 0.2; }
      } else yield* tasks.hearth(p);
    },
    *guard(p) {
      if (between(sim.hour, 11, 19)) {
        begin(p, 'training', pick(['A hundred cuts before supper.', 'The dummy never learns.', 'Keep the arm honest.']), 1);
        yield* goTo(p, PLACES.dummy, 1.15); yield* act(p, 'work', 0.5 + rng() * 0.3, PLACES.dummy);
      } else {
        begin(p, 'on patrol', pick(['Walking the edge of the light.', 'Quiet. Too quiet? No. Just quiet.', 'Someone has to be awake.']), 1);
        p.beat = ((p.beat ?? 0) + 1) % 8; const a = p.beat / 8 * TAU;
        yield* goTo(p, { x: Math.cos(a) * 7.5, z: Math.sin(a) * 7.5 }, 0.7, 0.8); yield* act(p, 'idle', 0.08);
      }
    },
    *chase(p, thief) {
      begin(p, `chasing ${thief.name}`, `Stop, ${thief.name}!`, 2); say(p, 'alert', 0.3);
      let t = 0; for (const _ of goTo(p, () => thief, 0.9, 1.25)) { t += p.dt; if (t > 0.45) break; yield; }
      if (dist(p, thief) < 1.2) { tell(`${p.name} caught ${thief.name} by the collar and gave a long lecture.`, [p, thief]); like(p, thief, -0.05); thief.joy -= 0.3; say(thief, 'cross', 0.3); yield* act(p, 'talk', 0.2, thief); }
      else { tell(`${thief.name} vanished into the pines. ${p.name} gave up the chase.`, [p, thief]); p.joy -= 0.1; }
    },
    *flee(p) {
      begin(p, 'running for it', 'Run!', 2); say(p, 'alert', 0.2);
      yield* goTo(p, { x: PLACES.woods.x + rng() * 3, z: PLACES.woods.z + 4 + rng() * 4 }, 0.8, 1.35);
      p.doing = 'hiding'; p.thought = 'Lie low. Breathe.'; yield* act(p, 'sit', 0.5);
    },
    *witch(p) {
      if (night()) {
        begin(p, 'reading the standing stone', pick(['The stone is talkative tonight.', 'Three stars out of place. Interesting.', 'Nobody else listens to it.']), 1);
        yield* goTo(p, PLACES.shrine, 1.3); say(p, 'spark', 0.3); yield* act(p, 'talk', 0.25, PLACES.shrine); yield* act(p, 'sit', 0.5 + rng() * 0.4, PLACES.shrine);
        if (rng() < 0.25 && once('omen' + sim.day)) { tell(`${p.name} read ${pick(['rain', 'a hard frost', 'a visitor', 'good berries', 'a restless flock', 'a long winter'])} in the stars.`, [p]); remember(p, 'The stone spoke plainly tonight.'); }
      } else {
        begin(p, 'gathering herbs', pick(['Yarrow, if the sheep left any.', 'The meadow keeps a pharmacy.', 'Roots are best after rain.']), 1);
        const a = rng() * TAU; yield* goTo(p, { x: PLACES.meadow.x + Math.cos(a) * 3.5, z: PLACES.meadow.z + Math.sin(a) * 3.5 }, 0.5);
        yield* act(p, 'work', 0.3 + rng() * 0.2);
      }
    },
    *monk(p) {
      begin(p, 'sitting in silence', pick(['Breath in. Breath out. The fire does the rest.', 'Stillness is also work.', 'Listening to the morning.']), 0);
      const at = rng() < 0.4 ? { x: PLACES.shrine.x + 1.4, z: PLACES.shrine.z - 0.8 } : seat(p, 2.6);
      yield* goTo(p, at, 0.5); yield* act(p, 'sit', 0.5 + rng() * 0.5, at.z > 6 ? PLACES.shrine : PLACES.hearth);
    },
    *noble(p) {
      const spot = pick([PLACES.woodpile, PLACES.pantry, PLACES.pen, PLACES.dummy, PLACES.pasture]);
      begin(p, 'inspecting the camp', pick(['Someone ought to count the stores. I shall supervise.', 'A lord must be seen.', 'Is the woodpile always that small?', 'Standards. That is what this camp needs.']), 0);
      yield* goTo(p, spot, 1.6, 0.85); yield* act(p, 'talk', 0.12, spot); yield* act(p, 'idle', 0.12, spot);
    },
    *rogue(p) {
      const quiet = sim.people.filter((q) => q !== p && awake(q) && dist(q, PLACES.pantry) < 9).length <= 1;
      if (between(sim.hour, 23.5, 4.5) && sim.food >= 3 && quiet && !sim.flags['raid' + sim.day]) { yield* tasks.steal(p); return; }
      if (rng() < 0.35) { yield* (rng() < 0.5 ? tasks.forage(p) : tasks.chop(p)); p.thought = 'There. Honest work. Happy?'; return; }
      begin(p, 'lazing about', pick(['Work is for people who cannot think of anything better.', 'A tree, some shade, no questions.', 'Counting clouds. Somebody has to.']), 0);
      const [x, z] = pick(PLACES.trees.slice(10)); yield* goTo(p, { x: x * 0.6, z: z * 0.6 }, 0.6, 0.8); yield* act(p, 'sit', 0.5 + rng() * 0.5);
    },
    *steal(p) {
      begin(p, 'creeping to the pantry', 'Everyone is asleep. Nobody will miss a little.', 2);
      sim.flags['raid' + sim.day] = true;
      yield* goTo(p, PLACES.pantry, 1.15, 0.6);
      const seen = sim.people.filter((q) => q !== p && awake(q) && dist(q, p) < 9).sort((a, b) => dist(a, p) - dist(b, p))[0];
      if (seen) {
        say(seen, 'alert', 0.3); seen.grudges[p.id] = true; like(seen, p, -0.3); remember(seen, `Caught ${p.name} at the pantry.`); remember(p, `${seen.name} saw me.`);
        tell(`${seen.name} caught ${p.name} with a hand in the pantry.`, [seen, p]);
        const guard = sim.people.find((q) => q.role === 'guard' && awake(q) && dist(q, p) < 14);
        if (guard) { guard.grudges[p.id] = true; guard.task?.return(); guard.task = tasks.chase(guard, p); }
        yield* tasks.flee(p);
      } else {
        yield* act(p, 'work', 0.12, PLACES.pantry); sim.food -= 2; p.needs.hunger = 1; p.joy += 0.2; say(p, 'heart', 0.2);
        tell(`${p.name} raided the pantry while the camp slept.`, [p]); remember(p, 'A midnight supper. Nobody saw.');
        p.doing = 'slipping away'; yield* goTo(p, p.home, 0.6, 0.7);
      }
    },
    *child(p) {
      const roll = rng(), best = pick(sim.people.filter((q) => q !== p && awake(q)).sort((a, b) => p.rel[b.id] - p.rel[a.id]).slice(0, 3));
      if (roll < 0.3 && sim.flock.mode === 'pasture') {
        begin(p, 'chasing the sheep', 'Bet I can catch one this time!', 0);
        yield* goTo(p, PLACES.pasture, 1.5, 1.15); for (const sh of sim.sheep) sh.panic = 0.12 + rng() * 0.08; say(p, 'note', 0.3);
        yield* act(p, 'cheer', 0.12); remember(p, 'Nearly caught a sheep.'); p.joy += 0.2; p.needs.energy -= 0.05;
        const oren = P.Oren; if (awake(oren) && dist(oren, p) < 8) { say(oren, 'cross', 0.2); remember(oren, 'Pip scattered the flock again.'); if (once('scatter' + sim.day)) tell('Pip scattered the flock. Oren pretended to be cross.', [p, oren]); }
      } else if (roll < 0.5 && best) {
        begin(p, 'picking flowers', `These are for ${best.name}.`, 0);
        const a = rng() * TAU; yield* goTo(p, { x: PLACES.meadow.x + Math.cos(a) * 3, z: PLACES.meadow.z + Math.sin(a) * 3 - 3 }, 0.5); yield* act(p, 'work', 0.2);
        p.doing = `running to ${best.name}`; let t = 0;
        for (const _ of goTo(p, () => best, 1.2, 1.1)) { t += p.dt; if (t > 1.2 || best.asleep) return; yield; }
        faceTo(p, best); say(p, 'heart', 0.25); say(best, 'heart', 0.25); like(p, best, 0.12); best.joy += 0.25; p.joy += 0.15;
        remember(best, 'Pip brought me flowers.'); if (once('flowers' + sim.day)) tell(`Pip gave ${best.name} a fistful of meadow flowers.`, [p, best]);
        yield* act(p, 'cheer', 0.08);
      } else if (best) {
        begin(p, `following ${best.name}`, `What is ${best.name} doing? Can I help?`, 0);
        let t = 0; for (const _ of goTo(p, () => ({ x: best.x - Math.sin(best.heading) * 1.1, z: best.z - Math.cos(best.heading) * 1.1 }), 0.3)) { t += p.dt; if (t > 0.5) break; yield; }
        yield* act(p, 'idle', 0.1, best);
      } else yield* tasks.wander(p);
    },
    *elder(p) {
      if (between(sim.hour, 7, 9.5) && rng() < 0.5) {
        begin(p, 'walking to the stone', 'A slow walk keeps the knees honest.', 0);
        yield* goTo(p, { x: PLACES.shrine.x + 1.3, z: PLACES.shrine.z - 1 }, 0.6); yield* act(p, 'idle', 0.25, PLACES.shrine);
      } else {
        begin(p, 'sitting by the fire', pick(['These hands remember when the pines were saplings.', 'Watching them all come and go.', 'Someone will want a story tonight.']), 0);
        yield* goTo(p, seat(p), 0.4); yield* act(p, sim.telling === p ? 'talk' : 'sit', 0.5 + rng() * 0.6, PLACES.hearth);
      }
    },
  };
  sim.tasks = tasks;

  // --- deciding what to do ------------------------------------------------------
  function decide(p) {
    const n = p.needs, t = p.traits, h = sim.hour, opts = [];
    const add = (score, make) => opts.push({ score: score + rng() * 0.12, make });
    if (sim.feast > 0) return tasks.feast(p);
    add((1 - n.energy) * (1 - n.energy) * 1.5 + (sleepy(p) ? 0.75 : -0.25), () => tasks.sleep(p));
    add((1 - n.hunger) * (1 - n.hunger) * 1.7, () => tasks.eat(p));
    if (n.warmth < 0.6) add((1 - n.warmth) * 1.3, () => tasks.warm(p));
    // The fire is everyone's business, the keeper's most of all.
    const fireNeed = (sim.fuel < 0.3 ? 0.55 : sim.fuel < 0.5 ? 0.2 : -1) + (night() ? 0.25 : 0) + (p.role === 'monk' ? 0.45 : p.role === 'guard' && night() ? 0.5 : 0);
    if (sim.wood >= 1) add(fireNeed * (0.5 + t.diligent * 0.5), () => tasks.stoke(p));
    // Company.
    const others = sim.people.filter((q) => q !== p && awake(q) && q.busy <= 1 && !q.chatting && dist(p, q) < 14 && p.rel[q.id] > -0.4);
    if (others.length) {
      const q = best(others, (o) => p.rel[o.id] - dist(p, o) * 0.04 + rng() * 0.5);
      add((1 - n.social) * (0.5 + t.social * 0.7) + (p.role === 'noble' ? 0.2 : 0), () => tasks.chat(p, q));
    }
    // Work, by day, with a pull toward whatever the camp is short of.
    const workday = between(h, 6.5 + t.owl * 2, 18.5 + t.owl * 2), keen = t.diligent * (workday ? 0.75 : 0.1);
    const job = { shepherd: tasks.shepherd, guard: tasks.guard, witch: tasks.witch, monk: tasks.monk, noble: tasks.noble, rogue: tasks.rogue, child: tasks.child, elder: tasks.elder }[p.role];
    if (job) add(p.role === 'shepherd' ? 0.8 : p.role === 'guard' && !workday ? 0.6 : p.role === 'witch' && night() ? 0.7 : p.role === 'rogue' && between(h, 23.5, 4.5) ? 0.65 : 0.35 + keen * 0.5, () => job(p));
    const able = p.role !== 'child' && p.role !== 'elder';
    if (able) add((p.role === 'woodcutter' ? 0.35 + keen * 0.6 : keen * 0.15) + (sim.wood <= 2 ? 0.5 : sim.wood <= 5 ? 0.2 : sim.wood >= 12 ? -0.5 : 0) * (workday ? 1 : 0.4), () => tasks.chop(p));
    if (able) add((p.role === 'forager' ? 0.35 + keen * 0.6 : keen * 0.15) + (sim.food <= 2 ? 0.55 : sim.food <= 6 ? 0.2 : sim.food >= 14 ? -0.5 : 0) * (workday ? 1 : 0.4), () => tasks.forage(p));
    // Evenings belong to the fire.
    if (between(h, 18.5, 24) && fireWarm()) add(0.45 + t.social * 0.3, () => tasks.hearth(p));
    add(0.18, () => tasks.wander(p));
    return best(opts, (o) => o.score).make();
  }

  // --- the flock ----------------------------------------------------------------
  function sheepStep(dt) {
    const flock = sim.flock;
    for (const sh of sim.sheep) {
      let tx, tz, hurry = 1;
      if (sh.follow) { tx = sh.follow.x - Math.sin(sh.follow.heading) * 1.2; tz = sh.follow.z - Math.cos(sh.follow.heading) * 1.2; }
      else if (sh.stray) { tx = sh.stray.x + Math.cos(sh.slot + sim.time) * 1.5; tz = sh.stray.z + Math.sin(sh.slot + sim.time * 0.7) * 1.5; hurry = 0.3; }
      else if (flock.mode === 'follow' && flock.leader) { const l = flock.leader, back = 1.4 + (sh.id % 3) * 0.9, sideways = ((sh.id % 2) * 2 - 1) * (0.5 + (sh.id >> 1) * 0.35); tx = l.x - Math.sin(l.heading) * back + Math.cos(l.heading) * sideways; tz = l.z - Math.cos(l.heading) * back - Math.sin(l.heading) * sideways; hurry = 1.15; }
      else { const c = flock.mode === 'pasture' ? PLACES.pasture : PLACES.pen, r = flock.mode === 'pasture' ? 2.6 : 1.0, drift = flock.mode === 'pasture' ? sim.time * 0.35 : 0; tx = c.x + Math.cos(sh.slot + drift + sh.id) * r * (0.5 + 0.5 * Math.sin(sh.id * 2.1 + drift)); tz = c.z + Math.sin(sh.slot + drift * 1.3) * r; hurry = 0.5; }
      if (sh.panic > 0) { sh.panic -= dt; const pip = P.Pip, a = Math.atan2(sh.x - pip.x, sh.z - pip.z) + Math.sin(sh.id * 3 + sim.time * 20) * 0.6; tx = sh.x + Math.sin(a) * 3; tz = sh.z + Math.cos(a) * 3; hurry = 2; }
      const dx = tx - sh.x, dz = tz - sh.z, far = hyp(dx, dz);
      if (far > 0.45 || sh.panic > 0) {
        const step = Math.min(far, 11 * hurry * (far > 3 ? 1.5 : 1) * dt);
        sh.x += dx / far * step; sh.z += dz / far * step; sh.heading = Math.atan2(dx, dz); sh.clip = 'walk'; sh.moved += step;
      } else sh.clip = flock.mode === 'pasture' && !night() && Math.sin(sim.time * 3 + sh.id * 1.7) > -0.3 ? 'graze' : 'idle';
    }
  }

  // --- things that happen to everyone -----------------------------------------------
  function worldStep(dt) {
    const wasNight = night();
    sim.time += dt; const day = Math.floor(sim.time / 24) + 1; sim.hour = sim.time % 24;
    if (day !== sim.day) { sim.day = day; }
    if (sim.hour >= 6 && once('dawn' + sim.day)) tell(`Day ${sim.day} dawns over Emberwick. ${sim.wood < 3 ? 'The woodpile is nearly bare.' : sim.food < 3 ? 'The pantry is nearly bare.' : pick(['Mist on the meadow.', 'Dew on the tents.', 'The pines are full of birds.', 'A clear, cold morning.'])}`);
    if (!wasNight && night() && once('dusk' + sim.day)) tell(pick(['Night comes down. The fire is the whole world now.', 'Dusk. Lanterns bob between the tents.', 'The first stars. The camp draws in round the fire.']));
    // The fire eats its fuel; a dead fire is news.
    const before = sim.fuel; sim.fuel = Math.max(0, sim.fuel - 0.085 * dt);
    if (before > 0.05 && sim.fuel <= 0.05 && once('out' + sim.day + (sim.hour > 12))) tell(night() ? 'The fire has gone out. The dark leans in.' : 'The fire has burned down to ash.');
    for (const b of sim.bushes) b.berries = Math.min(3, b.berries + dt * 0.19);
    // A story, when the elder has an audience.
    const elder = P.Ysolt, ring = sim.people.filter((q) => awake(q) && q.clip === 'sit' && dist(q, PLACES.hearth) < 3.6);
    if (sim.telling && (sim.tellLeft -= dt) <= 0) sim.telling = null;
    if (!sim.telling && between(sim.hour, 19, 23.5) && ring.includes(elder) && ring.length >= 4 && fireWarm() && once('story' + sim.day)) {
      sim.telling = elder; sim.tellLeft = 0.6; say(elder, 'talk', 0.6); const title = pick(STORIES);
      tell(`${elder.name} tells the story of ${title} to ${ring.length - 1} listeners.`, ring);
      for (const q of ring) if (q !== elder) { q.needs.social = Math.min(1, q.needs.social + 0.4); q.joy += 0.2; like(q, elder, 0.07); say(q, 'note', 0.3); remember(q, `Ysolt told ${title}.`); }
      remember(elder, `Told them ${title}.`);
    }
    // A feast, when the stores are full of an evening.
    if (sim.feast > 0) { sim.feast -= dt; if (sim.feast <= 0) tell('The feast winds down. Full bellies and slow songs.'); }
    else if (between(sim.hour, 18.5, 20.5) && sim.food >= 15 && sim.wood >= 6 && sim.day - sim.lastFeast >= 2) {
      sim.feast = 0.9; sim.lastFeast = sim.day; sim.food -= 4; sim.fuel = 1; sim.wood -= 1;
      tell('The pantry is overflowing. Emberwick feasts tonight!', sim.people.filter(awake));
      for (const q of sim.people) if (awake(q) && q.busy < 2) { q.task?.return(); q.task = null; q.think = 0; }
    }
  }

  function personStep(p, dt) {
    const n = p.needs, near = dist(p, PLACES.hearth), cold = night() || sim.hour < 6.5;
    n.hunger = clamp(n.hunger - 0.052 * dt * (p.role === 'noble' ? 1.3 : 1));
    n.energy = clamp(n.energy + (p.asleep ? 0.135 : p.clip === 'sit' ? -0.03 : p.clip === 'work' || p.clip === 'walk' ? -0.062 : -0.045) * dt);
    n.social = clamp(n.social - 0.032 * dt * (0.5 + p.traits.social) + (p.clip === 'sit' && near < 3.6 && !p.asleep ? 0.05 * dt * sim.people.filter((q) => q !== p && q.clip === 'sit' && dist(q, PLACES.hearth) < 3.6).length : 0));
    const byFire = near < 4.2 && fireWarm(), inBed = p.asleep && dist(p, p.home) < 1;
    n.warmth = clamp(n.warmth + (byFire ? 0.55 * (0.4 + sim.fuel) : cold ? (inBed ? (fireWarm() ? 0.05 : -0.06) : -0.16) : 0.3) * dt);
    p.joy = clamp(p.joy - Math.sign(p.joy) * 0.06 * dt, -1, 1);
    p.mood = clamp(0.15 + 0.3 * Math.min(n.hunger, n.energy, n.warmth) + 0.2 * n.social + 0.2 * (n.hunger + n.energy + n.warmth) / 3 + 0.35 * p.joy + 0.15);
    if (p.emote && (p.emote.left -= dt) <= 0) p.emote = null;
    p.box.solid = !p.asleep;

    // Passing a friend: a wave. Passing someone you can't stand: a look.
    if (p.clip === 'walk' && !p.asleep) for (const q of sim.people) {
      if (q === p || q.asleep || dist(p, q) > 1.7 || sim.time - (p.greeted[q.id] ?? -9) < 3) continue;
      p.greeted[q.id] = sim.time;
      if (p.rel[q.id] > 0.35) { say(p, 'wave', 0.12); p.needs.social = Math.min(1, n.social + 0.04); }
      else if (p.rel[q.id] < -0.4) say(p, 'cross', 0.12);
    }

    // Think again when the task ends, or now and then if something is pressing.
    p.think -= dt;
    const urgent = !p.asleep && p.busy < 2 && p.think <= 0 && (n.hunger < 0.16 || n.energy < 0.1 || (n.warmth < 0.2 && p.doing !== 'warming up') || (sim.feast > 0 && p.doing !== 'feasting'));
    if (urgent && p.task) { p.task.return(); p.task = null; p.chatting = null; }
    if (!p.task) { p.carrying = null; p.task = decide(p); p.think = 0.5; }
    p.dt = dt; p.hop = 0;
    if (p.task.next().done) { p.task = null; p.busy = 0; if (p.clip === 'walk') p.clip = 'idle'; }
    if (p.clip === 'cheer') p.hop = 1;
  }

  // Advance the world by `hours`, in steps small enough to walk without tunnelling.
  sim.step = (hours) => {
    for (let left = hours; left > 1e-9;) {
      const dt = Math.min(left, 0.012); left -= dt;
      worldStep(dt);
      for (const p of sim.people) personStep(p, dt);
      sheepStep(dt);
      boxes.update(); boxes.resolve(2);
    }
  };
  sim.night = night; sim.sleepy = sleepy;
  tell('Emberwick stirs. Ten souls, six sheep, one fire.');
  return sim;
}
