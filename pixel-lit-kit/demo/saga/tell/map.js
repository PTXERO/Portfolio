// Emberwick Saga, the teller (build 37): the words and figures of the map (page/map.js draws them). The land as colours
// (land), what moves on it (dots), the names to letter (names), and the stories of a span of years with a pin each
// (pins: the panel's words for the pin chosen, of the pin state the page holds), as build 31's map read them off the
// world; the page asks for them through the route (tell.js map) and draws. Nothing here writes to the world.
import { sim, S } from './base.js?b=70';
import { esc } from './cards.js?b=70';
import { dateOf, timeHtml, placeHtml, told, written, rowWhy } from './book_chronicle.js?b=70';
import { YEAR, SEASON, WALKS } from '../sim.js?b=70';
import { WATER, SHALLOW, SAND, ROCK, trodden, boxOf } from '../world.js?b=70';

const SHOWN = 20, MORE = 4;
const count = (n) => n.toLocaleString('en');
const vOf = (id) => S.villages.find((v) => v.id === id);

// the land's colours, a byte each of red, green, blue and alpha per tile (build 25's, word for word); key: when it is to
// be asked for again (every twelve hours, and for another world)
export function land() {
  // (build 67: the land lived on is a box of tiles that grows (world.js boxOf); the map is a square about it, N tiles a
  // side from its corner at [ox, oz], the ground outside the box dark, as nobody lives there)
  const st = S, L = st.land, [X0, Z0, W, H] = boxOf(st), N = Math.max(W, H), ox = X0 - ((N - W) >> 1), oz = Z0 - ((N - H) >> 1);
  const d = new Uint8ClampedArray(N * N * 4), winter = Math.floor((st.t % YEAR) / SEASON) === 3, tree = new Uint8Array(W * H), yards = new Set(st.buildings.filter((b) => b.kind === 'store' || b.kind === 'hearth').map((b) => b.id));
  for (const t of st.trees) if (t.age >= 10) { const x = Math.floor(t.x) - X0, z = Math.floor(t.z) - Z0; if (x >= 0 && z >= 0 && x < W && z < H) tree[z * W + x] = 1; }
  for (let o = 0; o < N * N; o++) {
    const x = (o % N) + ox - X0, z = ((o / N) | 0) + oz - Z0;
    if (x < 0 || z < 0 || x >= W || z >= H) { d[o * 4] = 23; d[o * 4 + 1] = 17; d[o * 4 + 2] = 12; d[o * 4 + 3] = 255; continue; }
    const i = z * W + x, kind = L.kind[i]; let r, g, b;
    if (kind === WATER) [r, g, b] = [34, 78, 110]; else if (kind === SHALLOW) [r, g, b] = [62, 122, 140]; else if (kind === SAND) [r, g, b] = [176, 152, 106]; else if (kind === ROCK) [r, g, b] = [112, 110, 116];
    else { const f = L.fert[i] / 255; [r, g, b] = winter ? [150 + f * 30, 160 + f * 30, 165 + f * 20] : [70 - f * 20, 112 + f * 30, 60]; if (tree[i]) [r, g, b] = winter ? [70, 92, 84] : [34, 74, 44]; if (L.burnt[i] > 40) [r, g, b] = [40, 36, 34]; if (L.road?.[i]) [r, g, b] = L.road[i] > 1 ? [150, 150, 156] : [172, 160, 138]; else if (trodden(L, W, i) > 90) [r, g, b] = [134, 108, 76]; if (L.occ[i] < -1 && !yards.has(-L.occ[i])) [r, g, b] = [150, 126, 64]; if (L.occ[i] > 0) [r, g, b] = [200, 180, 150]; }
    d[o * 4] = r; d[o * 4 + 1] = g; d[o * 4 + 2] = b; d[o * 4 + 3] = 255;
  }
  return { N, at: [ox, oz], rgba: d };
}
// when the land is to be asked for again: [seed, every twelve hours]
export const landKey = () => `${S.seed}|${boxOf(S).join()}|${Math.floor(S.t / 12)}`;
// the map's square: N tiles a side from [ox, oz] (land(), above)
const frameOf = () => { const [X0, Z0, W, H] = boxOf(S), N = Math.max(W, H); return { N, at: [X0 - ((N - W) >> 1), Z0 - ((N - H) >> 1)] }; };
// what moves on it: fires, wolves, and the walking people with their village's colour: [x, z] / [x, z, colour, id]
export function dots() {
  const at = [0, 0, -1], people = [];
  for (const p of S.people) { if (p.age < WALKS) continue; const v = vOf(p.village); sim.pos(p, at); people.push([at[0], at[1], v ? v.color : 0, p.id]); }
  return { ...frameOf(), fires: S.fires.map((f) => [f.x, f.z]), wolves: S.animals.filter((a) => a.type === 'wolf').map((a) => [a.x, a.z]), people };
}
// the names to letter: the villages (with whether anybody lives there, and when it was founded) and the places
export function names() {
  return { ...frameOf(), villages: S.villages.map((v) => ({ id: v.id, name: v.name, x: v.x, z: v.z, pop: v.pop, founded: v.founded ?? null })), places: S.places.map((pl) => ({ id: pl.id, name: pl.name, x: pl.x, z: pl.z, t: pl.t ?? null })) };
}

// --- the pins (build 31): req holds the page's pin state: all, year, gap, sel (a pin's key), lines, more, un, open (the
// whys shown) ---------------------------------------------------------------------------------------------------------
export const pinStamp = () => sim.story.stamp();
function answerOf(req) {
  const st = sim.story, Y = st.years();
  let year = req.year;
  if (year == null || !Y.some((y) => y.year === year)) year = (Y.find((y) => y.now) || Y[Y.length - 1] || { year: 1 }).year;
  const ans = st.pins(req.all ? 'all' : { year }, { gap: req.gap }), list = ans.pins.slice(0, Math.min(SHOWN, ans.clear));
  return { st, Y, year, ans, list };
}
export function pins(req) {
  const { st, Y, year, ans: P, list } = answerOf(req), pin = { ...req, year, open: new Set(req.open || []) }, U = P.unplaced, n = list.length;
  const late = (t) => { const y = pin.all ? null : Y.find((q) => q.year === year); return !!y && !y.now && t != null && t >= y.to; };
  const placeName = (pl) => (pl.named ? pl.name : `where ${pl.name} now is`);
  const dayOf = (p) => { const bare = dateOf(p.t0, p.t1, 'bare'); if (!pin.all) return bare; const full = dateOf(p.t0, p.t1, 'full'); return bare.rel === full.rel ? full : { rel: `${full.full.split(', ')[0]}, ${bare.rel}`, full: full.full }; };
  const chosen = () => {
    const p = pin.sel != null ? P.pins.find((q) => q.key === pin.sel) : null; if (!p) return null;
    const front = p.near != null ? list.find((q) => q.key === p.near) : p, no = front ? list.indexOf(front) + 1 : 0;
    return no ? { p, front, no } : null;
  };
  const i = Y.findIndex((y) => y.year === year), span = pin.all ? (Y.length === 1 ? 'the one year so far' : `all ${Y.length} years`) : `Year ${year}`;
  let out = `<div class="mp-bar mp-years"><button type="button" data-pin="earlier"${pin.all || i <= 0 ? ' disabled' : ''}>‹ Earlier</button><b class="mp-span">${pin.all ? 'All years' : `Year ${year}`}</b><button type="button" data-pin="later"${pin.all || i < 0 || i >= Y.length - 1 ? ' disabled' : ''}>Later ›</button></div>`;
  let holds = `<p class="mp-n">${P.pins.length ? `${count(P.pins.length)} ${P.pins.length === 1 ? 'pin' : 'pins'} in ${span}, each a story at a place.${n < P.pins.length ? ` The ${n} that mattered most${n < SHOWN ? ' and stand clear of each other' : ''} are numbered on the map.` : ' Each is numbered on the map, what mattered most first.'}` : `No story of ${span} has a place on the map.`}</p>`;
  if (S.villages.some((v) => late(v.founded)) || S.places.some((pl) => late(pl.t))) holds += `<p class="mp-s mp-late">The map shows the land as it is today: a name in grey had not yet been given at the end of Year ${year}.</p>`;
  if (Y.length > 1 || pin.all) holds += `<div class="mp-bar"><button type="button" data-pin="all" aria-pressed="${pin.all}">${pin.all ? 'One year at a time' : `All ${Y.length} years at once`}</button></div>`;
  let loose = '';
  if (U.length) {
    const rows = pin.un ? U : U.slice(0, MORE);
    loose = `<p class="mp-s mp-un">${U.length === 1 ? `One story of ${span} is of no one place (of several settlements, or of none) and has no pin:` : `${count(U.length)} stories of ${span} are of no one place (of several settlements, or of none) and have no pin, what mattered most first:`}</p><ul class="rows mp-unl">${rows.map((u) => { const d = dayOf(u); return `<li data-ref="e${u.story.lead ?? u.ids[u.ids.length - 1]}"><time title="${esc(d.full)}">${esc(d.rel)}</time><span>${esc(u.text)}</span></li>`; }).join('')}</ul>`;
    if (U.length > MORE) loose += `<div class="mp-b"><button type="button" class="more" data-pin="un" aria-expanded="${pin.un}">${pin.un ? `Only the first ${MORE}` : `Show all ${count(U.length)} of them`}</button></div>`;
  }
  const sel = chosen(); let foot = '';
  if (sel) {
    const p = sel.p, v = p.v != null ? vOf(p.v) : null, L = st.lines(p), lead = L.find((e) => e.id === p.story.lead) || L[L.length - 1], d = dayOf(p), more = P.pins.map((q, j) => [q, j]).filter(([q]) => q.near === sel.front.key && q !== p);
    out += `<div class="mp-pin"><div class="mp-bar"><button type="button" data-pin="prev" aria-label="The pin before">‹</button><b class="mp-span">${p === sel.front ? `Number ${sel.no} of ${n}${more.length ? `<small>and ${more.length} more at this spot, below</small>` : ''}` : `Behind number ${sel.no}`}</b><button type="button" data-pin="next" aria-label="The next pin">›</button></div>`;
    out += `<p class="mp-w">${lead ? `<a class="ln" href="#card-e${lead.id}" data-ref="e${lead.id}" title="${esc(d.full)}">${esc(d.rel)}</a>` : timeHtml(d)}${placeHtml(v ? { v: v.id, text: p.place ? `${placeName(p.place)}, ${v.name}` : v.name } : p.place ? { text: placeName(p.place) } : null)}</p>`;
    out += `<p class="mp-t">${told(p.text, p.story.refs, p.t1, null, null)}</p>`;
    if (!p.exact) out += `<p class="mp-s">The record gives this story no spot: the pin stands at the fire${v ? ` of ${esc(v.name)}, whose story it is` : ''}.</p>`;
    else if (p.n < p.of) out += `<p class="mp-s">${p.n} of the story's ${p.of} lines ${p.n === 1 ? 'was' : 'were'} written here.</p>`;
    foot = `<div class="mp-b mp-foot"><button type="button" class="there" data-go="${p.x},${p.z}">Go there</button>${p.n > 1 ? `<button type="button" class="fold" data-pin="lines" aria-expanded="${pin.lines > 0}">${pin.lines ? 'Fold away' : p.n === 2 ? 'Show both lines' : `Show all ${count(p.n)} lines`}</button>` : ''}</div>`;
    if (p !== sel.front) out += `<div class="mp-b"><button type="button" data-pin="front">Back to number ${sel.no}</button></div>`;
    if (pin.lines && p.n > 1) out += `<div class="mp-lines">${written(L, pin.lines, null, { view: pin, form: pin.all ? 'full' : 'bare' })}</div>`;
    if (p === sel.front && more.length) {
      const rows = pin.more ? more : more.slice(0, MORE);
      out += `<p class="mp-s">${more.length === 1 ? 'One more story has its pin at this spot:' : `${more.length} more stories have their pins at this spot, what mattered most first:`}</p><ul class="rows">${rows.map(([q, j]) => `<li data-pin="k${j}"><time title="${esc(dayOf(q).full)}">${esc(dayOf(q).rel)}</time><span>${esc(q.text)}</span></li>`).join('')}</ul>`;
      if (more.length > MORE) out += `<div class="mp-b"><button type="button" class="more" data-pin="more" aria-expanded="${pin.more}">${pin.more ? `Only the first ${MORE}` : `Show all ${more.length} at this spot`}</button></div>`;
    }
    out += `</div><div class="mp-rest">${holds}${loose}</div>`;
  } else out += holds + (n ? '<p class="mp-s">Pick a number on the map, or step through them:</p><div class="mp-bar"><button type="button" data-pin="next">The first ›</button></div>' : '') + loose;
  // (each pin as words and figures: where it stands, its story's key and sentence, its days, its worth, its village and
  // place, how many of its lines were written at its spot)
  const slim = (p) => ({ key: p.key, x: p.x, z: p.z, near: p.near ?? null, text: p.text, t0: p.t0, t1: p.t1, worth: p.worth, v: p.v ?? null, exact: !!p.exact, n: p.n, of: p.of, place: p.place ? { name: p.place.name, named: !!p.place.named } : null, story: { key: p.story.key } });
  return {
    stamp: st.stamp(), years: Y.map((y) => ({ year: y.year, now: !!y.now })), year, pins: P.pins.map(slim), clear: P.clear, shown: n, html: out, foot,
    unplaced: U.map((u) => ({ key: u.key, text: u.text, t0: u.t0, t1: u.t1 })),
    late: { villages: S.villages.filter((v) => late(v.founded)).map((v) => v.id), places: S.places.filter((pl) => late(pl.t)).map((pl) => pl.id) },
  };
}
// a 'Why?' in the pin's lines: the whys shown after it (or null when it took nothing)
export function why(req) {
  const pin = { rows: [], open: new Set(req.open || []) };
  return rowWhy(pin, req.x) ? [...pin.open] : null;
}
