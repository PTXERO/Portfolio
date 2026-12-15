// Emberwick Saga: the shared valley's tally (build: the shared valley). The server lives the shared world, and every
// page that watches it lives its own copy of the same world beside it, from the server's kept snapshot, in step with the
// server's clock. A world is the same on the same engine from the same moment (the simulation is deterministic, and a
// stride only bounds how much is done in one go), so the copies agree; but a different engine may differ in the last bit
// of an angle (decision 10). So at each turn of the hour both the server and the page take the world's tally, a short
// fingerprint of what the world has drawn on its dice and who is in it; the server sends its own, and a page whose tally
// differs asks for the valley again. Used by the server (server/src/valley.js) and by the page (page/shared.js) alike.
// It reads the world and changes nothing.
import { hashText } from './stats.js?b=65';
import { MS } from './clock.js?b=65';

export const HOUR = MS;
// tally(S) -> 8 hex digits: the moment, the dice drawn, the ids given out, who lives, what is remembered, the weather,
// and where everyone stands (to a millimetre). (Given the simulation instead of its state, as the page gives it, the same.)
export function tally(w) {
  const S = w.S || w;
  let x = 0, z = 0;
  for (const p of S.people) { x += p.x; z += p.z; }
  for (const a of S.animals) { x += a.x; z += a.z; }
  return hashText(`${S.ms}|${S.rng}|${S.next}|${S.seq}|${S.people.length}|${S.animals.length}|${S.events.length}|${S.weather.kind}|${x.toFixed(3)}|${z.toFixed(3)}`);
}
// The next turn of the hour after ms (never ms itself).
export const nextHour = (ms) => (Math.floor(ms / HOUR) + 1) * HOUR;
