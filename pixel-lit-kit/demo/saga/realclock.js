// Emberwick Saga: the shared valley's real clock and its Turning (build 55). Plain arithmetic, no simulation: the server
// (server/src/valley.js) keeps the shared valley by it, the page (demo/valley/hourglass.js) shows it, and the tests
// (server/test/turning.mjs, test/honest.mjs) hold both to it.
//
// The clock. The shared valley runs one to one with the date and the hour in New York (America/New_York): its hour of the
// day is the hour there, and its day of the year is the real date's, counted from the spring equinox (20 March), which
// is the valley's own first day of the year (clock.js). US Eastern time is UTC-5, and UTC-4 from 2:00 local on the second
// Sunday of March to 2:00 local on the first Sunday of November (the rule since 2007): worked out here rather than asked
// of Intl, so that it is the same in every runtime (server/test/turning.mjs holds it to Intl over several years). When the
// clocks go forward in March the valley lives the hour that was skipped in a moment; when they go back in November it
// waits an hour, so that it never goes back in time. A 29 February is lived as a day like any other: the valley is then a
// day ahead of the date until the next Turning puts it back on it.
//
// The Turning. Every Sunday at 7:00 pm in New York the valley lives one valley year off-screen and comes back on the
// same date and hour, a year older. An hourglass of 1,000 grains runs down by itself between one Turning and the next;
// the sand that watchers add (a grain for a point of Influence) falls at once, so each grain brings the Turning sooner by
// a thousandth of the time between the two. It never comes sooner than three days after the last.
import { MS, YEAR } from './clock.js?b=66';

export const HOUR = 3600000, DAY = 24 * HOUR, YEARMS = YEAR * MS;
export const GRAINS = 1000, HOLD = 3 * DAY, TURN_DOW = 0, TURN_HOUR = 19;      // a thousand grains; three days at least; Sunday, 7 pm

// --- New York's wall clock ---------------------------------------------------------------------------------------------
const sunday = (y, m, nth) => { const dow = new Date(Date.UTC(y, m, 1)).getUTCDay(); return 1 + ((7 - dow) % 7) + 7 * (nth - 1); };
export function etOffset(ms) {
  const y = new Date(ms).getUTCFullYear();
  const on = Date.UTC(y, 2, sunday(y, 2, 2), 7), off = Date.UTC(y, 10, sunday(y, 10, 1), 6);     // 2:00 EST = 7:00 UTC; 2:00 EDT = 6:00 UTC
  return ms >= on && ms < off ? -4 * HOUR : -5 * HOUR;
}
// The wall clock in New York at a moment, as milliseconds on a plain scale (read it with getUTC*: a wall date and time).
export const wall = (ms) => ms + etOffset(ms);
// The moment a wall time in New York names (the later one for a time that comes twice in November; for one that never
// comes, in the hour skipped in March, the moment an hour on).
export function fromWall(w) {
  for (const off of [-5 * HOUR, -4 * HOUR]) { const u = w - off; if (wall(u) === w) return u; }
  return w + 4 * HOUR;
}

// --- the valley's year from the real date -------------------------------------------------------------------------------
// The first moment (on the wall clock) of the valley year a wall time falls in: 20 March at midnight.
export function yearStart(w) { const y = new Date(w).getUTCFullYear(), s = Date.UTC(y, 2, 20); return w >= s ? s : Date.UTC(y - 1, 2, 20); }
// How far into its valley year a wall time is (never past the year's last moment: the 366th day of a span with a 29
// February in it is held on the 365th's last moment).
export const intoYear = (w) => Math.min(YEARMS - 1, w - yearStart(w));
// The valley's moment (sim ms) for a real moment, in valley year `year` (1 the first).
export const aligned = (now, year) => (year - 1) * YEARMS + intoYear(wall(now));
// The aligned moment for `now` nearest the valley moment `near` (the year it falls in chosen to make it so).
export function nearest(now, near) { const into = intoYear(wall(now)), y = Math.round((near - into) / YEARMS); return y * YEARMS + into; }

// --- the valley's goal on the clock -------------------------------------------------------------------------------------
// The clock is kept as an anchor: the valley's moment `ms` stood for the wall time `w`. The valley's goal at a real moment
// is the anchor's moment on by the wall time gone by since (so it jumps an hour in March and stands still for an hour in
// November): never before the anchor.
export const goalOf = (anchor, now) => anchor.ms + Math.max(0, wall(now) - anchor.w);

// --- the Turning ------------------------------------------------------------------------------------------------------
// The first Sunday at 7 pm in New York at least three days after `last` (a real moment).
export function nextSunday(last) {
  const w = wall(last + HOLD), d = new Date(w);
  let day = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) + ((7 + TURN_DOW - d.getUTCDay()) % 7) * DAY;
  for (;;) { const t = fromWall(day + TURN_HOUR * HOUR); if (t >= last + HOLD) return t; day += 7 * DAY; }
}
// A Turning's glass: { last (the real moment of the last Turning, or of the valley's opening), due (the Sunday it turns on by
// itself), sand (grains added since the last), n (Turnings so far) }.
export const freshGlass = (last, n = 0) => ({ last, due: nextSunday(last), sand: 0, n });
// The grains fallen by `now`: those that ran down by themselves, and the sand added. At most 1,000.
export function fallen(g, now) {
  const run = Math.floor(GRAINS * Math.max(0, Math.min(1, (now - g.last) / Math.max(1, g.due - g.last))));
  return Math.min(GRAINS, run + g.sand);
}
// When the glass turns, as it stands: when what runs down by itself and the sand added come to 1,000, and never sooner than
// three days after the last Turning. (With no sand: on its Sunday.)
export function turnAt(g) {
  const left = Math.max(0, GRAINS - g.sand), at = g.last + Math.ceil((g.due - g.last) * left / GRAINS);
  return Math.min(g.due, Math.max(g.last + HOLD, at));
}
// How much sand the glass can still take now (none once it is full, or once it would turn anyway at the three days).
export const room = (g, now) => Math.max(0, GRAINS - fallen(g, now));
// How much sooner `grains` more would bring it, in ms (0 if the three days hold it, or it is full).
export const sooner = (g, grains) => turnAt(g) - turnAt({ ...g, sand: g.sand + grains });

// --- words -----------------------------------------------------------------------------------------------------------
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const h12 = (h, m) => `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
// "Sunday 20 December", "7:00 pm" for a real moment, as in New York
export function etWords(ms) { const d = new Date(wall(ms)); return { day: DAYS[d.getUTCDay()], date: `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`, short: `${DAYS[d.getUTCDay()].slice(0, 3)} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].slice(0, 3)}`, time: h12(d.getUTCHours(), d.getUTCMinutes()), month: d.getUTCMonth(), year: d.getUTCFullYear() }; }
// a span of real time said plainly: "2 days 4 h", "3 h 05 min", "12 min"
export function spanWords(ms) {
  const t = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(t / 86400), h = Math.floor((t % 86400) / 3600), m = Math.floor((t % 3600) / 60);
  return d ? `${d} day${d > 1 ? 's' : ''} ${h} h` : h ? `${h} h ${String(m).padStart(2, '0')} min` : `${Math.max(1, m)} min`;
}

// --- the Turning's year, told (the recap, demo/valley/hourglass.js; held to it by test/honest.mjs turning-*) ----------
// Where a Turning that begins at the real moment `now`, with the valley at `from`, takes it: one valley year on, to the
// same date and hour as `now` in New York.
export function turnTarget(now, from) { let to = nearest(now, from + YEARMS); while (to <= from) to += YEARMS; return to; }
// What the year between the valley's hours t0 and t1 held, counted from what the world keeps for good: the people born in
// it (everyone, living or dead, whose birth falls in it), those who died in it (and apart, those who left), the weddings
// (their lines, which the chronicle keeps), the buildings finished in it that stand now, the villages founded in it.
export function yearCounts(S, t0, t1) {
  const inside = (t) => t >= t0 && t < t1, c = { born: 0, died: 0, left: 0, weddings: 0, built: 0, founded: 0 };
  for (const p of S.people) if (!S.dead[p.id] && inside(p.born)) c.born++;
  for (const d of Object.values(S.dead)) { if (inside(d.born)) c.born++; if (inside(d.died)) { if (d.left) c.left++; else c.died++; } }
  for (const e of S.events) if (inside(e.t) && e.type === 'wedding') c.weddings++;          // (a wedding's line is kept for good: w 2 or 3)
  // (a lesser 'built' line is let go of after twenty days, and a building can be pulled down: the buildings counted are
  // those finished in the year that stand now, tents and the ring round a fire not counted; villages by their founding)
  for (const b of S.buildings) if (b.prog >= 1 && b.kind !== 'tent' && b.kind !== 'hearth' && b.kind !== 'field' && inside(b.t)) c.built++;
  for (const v of S.villages) if (inside(v.founded)) c.founded++;
  return c;
}
const nWords = (n, one, more) => `${n} ${n === 1 ? one : more}`;
export function yearWords(c) {
  const parts = [`${c.born} born`, `${c.died} died`];
  if (c.left) parts.push(`${c.left} left`);
  parts.push(nWords(c.weddings, 'wedding', 'weddings'), `${nWords(c.built, 'building', 'buildings')} put up and still standing`);
  if (c.founded) parts.push(nWords(c.founded, 'settlement founded', 'settlements founded'));
  return parts.join(' · ');
}
// Why a Turning came when it did, as the server kept it (its `why`, the sand and how many added it)
export function turnWhy(r) {
  if (r.why === 'owner') return 'The keeper of the server turned it.';
  if (r.sand > 0) return `The glass ran down, ${r.sand.toLocaleString('en-US')} of its grains added by ${nWords(r.people || 0, 'person', 'people')}${r.sand >= GRAINS ? '' : ' and the rest falling by themselves'}.`;
  return 'The glass ran down by itself, on its Sunday.';
}
