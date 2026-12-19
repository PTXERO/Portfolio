// Emberwick, the new page: small things every view uses. Words from the world are always escaped (esc, or the html
// tag, which escapes whatever is put into it unless it was made by html itself or by raw); the icons are the redesign's.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Safe(String(s ?? ''));
const put = (v) => (v == null || v === false ? '' : v instanceof Safe ? v.s : Array.isArray(v) ? v.map(put).join('') : esc(v));
export function html(strings, ...vals) { let out = strings[0]; for (let i = 0; i < vals.length; i++) out += put(vals[i]) + strings[i + 1]; return new Safe(out); }
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
export const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;
// write a node's text or markup only when it changed (the page writes words a few times a second at most)
export function setText(el, t) { if (el && el.textContent !== t) el.textContent = t; }
export function setHtml(el, s) { const t = String(s); if (el && el.__h !== t) { el.__h = t; el.innerHTML = t; } }

const I = (d) => raw(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`);
export const IC = {
  valley: I('<path d="M3 20h18"/><path d="M5 20v-7l7-6 7 6v7"/><path d="M10 20v-5h4v5"/><path d="M12 3v1"/>'),
  stories: I('<rect x="4" y="5" width="16" height="6" rx="2"/><rect x="4" y="14" width="16" height="6" rx="2"/>'),
  people: I('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14.5c2.6.2 4.2 1.8 4.6 4.5"/>'),
  tales: I('<path d="M12 6c-2-1.5-4.7-2-8-2v14c3.3 0 6 .5 8 2 2-1.5 4.7-2 8-2V4c-3.3 0-6 .5-8 2z"/><path d="M12 6v14"/>'),
  you: I('<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4.2 4-6.5 8-6.5s7.200 2.300 8 6.500"/>'),
  back: I('<path d="M15 5l-7 7 7 7"/>'), x: I('<path d="M6 6l12 12M18 6L6 18"/>'), chev: I('<path d="M9 5l7 7-7 7"/>'), down: I('<path d="M5 9l7 7 7-7"/>'),
  search: I('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'),
  eye: I('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  pin: I('<path d="M12 21s7-6.2 7-11.5A7 7 0 005 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  sun: I('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>'),
  moon: I('<path d="M20 14.5A8.5 8.5 0 119.5 4a7 7 0 0010.5 10.5z"/>'),
  clock: I('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  check: I('<path d="M5 12.5l4.5 4.5L19 7.5"/>'), plus: I('<path d="M12 5v14M5 12h14"/>'), minus: I('<path d="M5 12h14"/>'),
  book: I('<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3V4z"/><path d="M5 17a3 3 0 013-3h11"/>'),
  shield: I('<path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6l8-3z"/>'),
  undo: I('<path d="M4 9h10a6 6 0 010 12H8"/><path d="M8 5L4 9l4 4"/>'),
  tree: I('<circle cx="12" cy="5" r="2.5"/><circle cx="5.5" cy="18.500" r="2.500"/><circle cx="18.500" cy="18.500" r="2.500"/><path d="M12 7.500V12M5.500 16v-2.500a1.500 1.500 0 011.500-1.500h10a1.500 1.500 0 011.500 1.500V16"/>'),
  target: I('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'),
  fit: I('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  play: I('<path d="M7 5l12 7-12 7z" fill="currentColor"/>'), pause: I('<path d="M8 5v14M16 5v14"/>'),
  list: I('<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>'),
  spark: I('<path d="M13 3L5 14h6l-1 7 8-11h-6l1-7z"/>'),
  heart: I('<path d="M12 20s-7-4.5-7-10a4 4 0 017-2.500A4 4 0 0119 10c0 5.500-7 10-7 10z"/>'),
  gear: I('<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100"/>'),
  map: I('<path d="M9 4L3 6.5v13.500L9 17.500l6 2.500 6-2.500V4L15 6.500 9 4z"/><path d="M9 4v13.500M15 6.500V20"/>'),
  share: I('<circle cx="6" cy="12" r="2.500"/><circle cx="17.500" cy="5.500" r="2.500"/><circle cx="17.500" cy="18.500" r="2.500"/><path d="M8.200 10.800l7-4M8.200 13.200l7 4"/>'),
  copy: I('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>'),
  star: I('<path d="M12 3l2.700 5.600 6.100.8-4.500 4.200 1.200 6-5.500-3-5.500 3 1.200-6L3.200 9.400l6.100-.8z"/>'),
};
// pixel icons (the powers, the fire, sleep): two colours each
const PX = {
  lightning: ['......##....', '.....##.....', '....##......', '...###......', '..#######...', '....###.....', '....##......', '...##.......', '...#........'],
  rain: ['....####....', '..########..', '.##########.', '############', '.##########.', '............', '.o...o...o..', '..o...o...o.', '............', '.o...o...o..'],
  stranger: ['....##......', '....##....o.', '...####...o.', '..######..o.', '..#.##.#.#o.', '....##....o.', '....##....o.', '...#..#...o.', '..#....#..o.', '..#....#..o.'],
  bounty: ['.....#......', '..o..#..o...', '..oo.#.oo...', '...oo#oo....', '..o..#..o...', '..oo.#.oo...', '...oo#oo....', '.....#......', '.....#......', '....###.....'],
  star: ['.....#......', '.....#......', '....###.....', '.#########..', '..#######...', '...#####....', '...##.##....', '..##...##...', '..#.....#...'],
  wolves: ['.#.......#..', '.##.....##..', '.###...###..', '.#########..', '.#o#####o#..', '.#########..', '..#######...', '...##o##....', '....###.....'],
  calm: ['....o.o.o...', '.....ooo....', '...ooooooo..', '.....ooo....', '..####o.o...', '.########...', '##########..', '.########...'],
  warn: ['........##..', '.......###o.', '.......##...', '......##....', '..########..', '.#########..', '...######...', '.....#.#....', '.....#.#....', '....##.##...'],
  heal: ['..##...##...', '.####.####..', '.#########..', '.####o####..', '.###ooo###..', '..###o###...', '...#####....', '....###.....', '.....#......'],
  flame: ['.....#......', '....##......', '....###.....', '...####.#...', '..#####.##..', '..###o####..', '.###ooo###..', '.###ooo###..', '..##ooo##...', '...#####....'],
  zzz: ['............', '.#####......', '....#.......', '...#....###.', '..#......#..', '.#####..###.', '............'],
  grave: ['....####....', '...######...', '..###oo###..', '..##oooo##..', '..###oo###..', '..###oo###..', '..########..', '..########..', '.##########.'],
  hasten: ['............', 'o...#####...', '...#######..', 'oo.#######..', '......##....', 'o.....##....', '......##....', 'oo....##....', '......##....'],
  blessing: ['.o...o...o..', '..o..o..o...', '....ooo.....', '.....#......', '....###.....', '...#####....', '..#######...', '...#o#o#....', '...#####....'],
  bridge: ['............', '............', '..########..', '.##########.', '.#o#.##.#o#.', '.#o#....#o#.', 'oooooooooooo', '.oo.oo.oo.oo', '............'],
  ruin: ['............', '..#.....#...', '..#..#..#...', '..##.#..#...', '..#..#.##...', '..#..#..#...', '.ooo.oo.ooo.', 'oooooooooooo', '............'],
  house: ['.....##.....', '....####....', '...######...', '..########..', '.##########.', '..#oooooo#..', '..#oo##oo#..', '..#oo##oo#..', '..########..'],
};
const PCOL = { lightning: ['#F2B705', '#fff'], rain: ['#7C97B8', '#3D8BD9'], stranger: ['#B9794A', '#7A5A3A'], bounty: ['#3E9A52', '#E0B93B'], star: ['#F2B705', '#fff'], wolves: ['#77706C', '#F2B705'], calm: ['#9AA7B8', '#F2B705'], warn: ['#B8B2A6', '#E0932B'], heal: ['#D9534F', '#FFF3E3'], flame: ['#E2570F', '#FFD76A'], zzz: ['#6FA9D6', '#6FA9D6'], grave: ['#8C8378', '#5F574E'], house: ['#B9794A', '#F3E2C7'], hasten: ['#8C8378', '#F2B705'], bridge: ['#8A6A47', '#3D8BD9'], ruin: ['#8C8378', '#A08C6E'], blessing: ['#B9794A', '#F2B705'] };
export function px(name, cls = 'pxi') {
  const g = PX[name] || PX.flame, c = PCOL[name] || PCOL.flame; let r = '';
  g.forEach((row, y) => { [...row].forEach((ch, x) => { if (ch !== '.') r += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${ch === '#' ? c[0] : c[1]}"/>`; }); });
  return raw(`<svg class="px ${cls}" viewBox="0 ${-(12 - g.length) / 2} 12 12" aria-hidden="true">${r}</svg>`);
}
// (build 64) the standings' glyphs, 11 by 11, as the plan's mockups draw them: a camp's tent and fire, a hamlet's
// thatched store on its stones, a village's hall, a town's ring and gate
const GLY = {
  camp: { k: { a: '#e8dcc0', b: '#b9ad94', f: '#ff8a2a', y: '#ffd060', s: '#6c7079' }, r: ['.....a.....', '....aab....', '...aaabb...', '..aaaabbb..', '.aaaaabbbb.', 'aaaaa.bbbbb', '...........', '....y......', '...yfy.....', '..sffsf....', '..sssss....'] },
  hamlet: { k: { t: '#bd9a60', d: '#8a6a3c', w: '#6b4a30', s: '#a4a8b0', g: '#d9b44a' }, r: ['.....t.....', '....ttt....', '...ttdtt...', '..tttdttt..', '.ttttdtttt.', '.wwwwwwwww.', '.wwgwwwgww.', '.wwwwwwwww.', '..s..s..s..', '.sss.s.sss.', '...........'] },
  village: { k: { t: '#bd9a60', d: '#8a6a3c', w: '#9b8b72', o: '#7a5232', f: '#ffb15e', s: '#6c7079' }, r: ['....ttt....', '...ttttt...', '..ttdtdtt..', '.ttttttttt.', 'ttdttttdttt', '.owwwwwwwo.', '.owwwffwwo.', '.owwwffwwo.', 'sssssffssss', '...........', '...........'] },
  // (build 69) a Village's own second work, in place of the plain hall: a hall, a net loft (shingled, its nets on a frame
  // beside it), a shearing barn (dry stone, great doors)
  hall: { k: { t: '#bd9a60', d: '#8a6a3c', w: '#9b8b72', o: '#7a5232', f: '#ffb15e', s: '#6c7079' }, r: ['....ttt....', '...ttttt...', '..ttdtdtt..', '.ttttttttt.', 'ttdttttdttt', '.owwwwwwwo.', '.owwwffwwo.', '.owwwffwwo.', 'sssssffssss', '...........', '...........'] },
  loft: { k: { g: '#8a7a66', d: '#5f5346', w: '#b08a58', p: '#8a6a3c', o: '#7a5232', f: '#ffb15e', s: '#6c7079', n: '#d8c9a0' }, r: ['...ggg.....', '..ggggg....', '.ggdgdgg...', 'ggggggggg..', '.owpwpwo.o.', '.owpwpwonon', '.owwffwo.n.', '.owwffwonon', 'ssssffss.o.', '...........', '...........'] },
  barn: { k: { t: '#bd9a60', d: '#8a6a3c', s: '#a4a8b0', S: '#7d828c', o: '#7a5232', b: '#5c3d24' }, r: ['...........', '...ttttt...', '..ttttttt..', '.ttdtttdtt.', 'ttttttttttt', '.sSsSsSsSs.', '.SsooboosS.', '.sSoobooSs.', '.SsooboosS.', '...........', '...........'] },
  town: { k: { o: '#7a5232', l: '#a07a4e', d: '#4a3222', m: '#5a4a36' }, r: ['l.l.l.l.l.l', 'o.o.o.o.o.o', 'ooooooooooo', 'ooooooooooo', 'oo.......oo', 'oo.......oo', 'oo.......oo', 'ooo.....ooo', 'ooooo.ooooo', 'mmmmm.mmmmm', '...........'] },
};
export function glyph(key, cls = 'glyph') {
  const g = GLY[key] || GLY.camp; let r = '';
  g.r.forEach((row, y) => [...row].forEach((ch, x) => { if (g.k[ch]) r += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${g.k[ch]}"/>`; }));
  return raw(`<svg class="px ${cls}" data-k="${GLY[key] ? key : 'camp'}" viewBox="0 0 11 11" aria-hidden="true">${r}</svg>`);
}
// (build 69) a settlement's glyph: its standing's, or its own second work's once it has raised one
export const stGlyph = (st, cls) => glyph(st && st.works && st.works.raised2 && GLY[st.works.raised2.k] ? st.works.raised2.k : st ? st.key : 'camp', cls);
// a pixel portrait from somebody's own colours (tell/lines.js colorsOf: the colours the sprite is drawn in)
export function face(c) {
  const m = c.kid ? ['........', '..hhhh..', '.hhhhhh.', '.hssssh.', '.sesses.', '.ssssss.', '..tttt..', '.tttttt.'] : ['..hhhh..', '.hhhhhh.', '.hsssshh', '.sesses.', '.ssssss.', '..ssss..', '.tttttt.', 'tttttttt'];
  const col = { h: c.hair, s: c.skin, e: '#2A1D14', t: c.cloth }; let r = '<rect width="8" height="8" fill="#F3E2C7"/>';
  m.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') r += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${col[ch]}"/>`; }));
  return raw(`<svg class="px" viewBox="0 0 8 8" aria-hidden="true">${r}</svg>`);
}
export const avatar = (c, cls = '') => html`<span class="avatar ${cls}">${face(c)}</span>`;
// the "Why?" block: the one pattern for every reason on the page
export const because = (label, text, more = '') => html`<div class="because"><b>${label}</b>${text}${more ? html`<small class="when">${more}</small>` : ''}</div>`;
