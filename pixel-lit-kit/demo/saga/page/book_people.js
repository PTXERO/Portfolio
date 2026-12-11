// Emberwick Saga, the page: People (UI-1), who's who. Build 25's People tab, by household: everyone, a page for each
// village, the dead, and Find by name. A household is a heading (its home, which opens the home's card), its people under
// it oldest first, each a row with their face (made from their own colours, as their card's is), their name, what they do
// and their age; a tap opens their card on the stack. The marks, said once in a key line: children in flame, sleepers
// dimmed, a star for an epithet, a house for indoors, a dot for somebody off the picture. The dead: each with how and when,
// and their grave. The marks change as people sleep, wake and go in: they are written each second, and only where one
// changed (the rows themselves are drawn again only when somebody comes, goes or moves house).
import { UI, sim, S, VCOL } from './hub.js?b=32';
import { ADULT } from '../sim.js?b=32';
import { esc, cap, when, faceSvg } from './cards.js?b=32';

const view = { find: '', inView: () => true };
const KEY = '<p class="key"><span class="kid">children in flame</span> · <span class="asleep">asleep dimmed</span> · ★ an epithet · ⌂ indoors · · off the picture</p>';
const dot = (v) => `<i class="dot" style="background:${VCOL[v.color] || VCOL[0]}"></i>`;
const age = (p) => (p.age < 1 / 12 ? 'newborn' : p.age < 1 ? `${Math.floor(p.age * 12)} month${Math.floor(p.age * 12) === 1 ? '' : 's'}` : sim.years(p));      // (the sim's own says '1 months' of a newborn)
function row(p) {
  return `<li class="who${p.age < ADULT ? ' kid' : ''}${p.asleep ? ' asleep' : ''}" data-ref="p${p.id}" data-who="${p.id}"><span class="fc">${faceSvg(p)}</span><span class="nm"><b>${esc(p.name)}${p.epithet ? ' <span class="ep" title="an epithet">★</span>' : ''}</b><small>${esc(cap(p.role || (p.age < ADULT ? 'child' : 'villager')))} · ${esc(age(p))}</small></span><i class="mk" aria-label="${p.in ? 'indoors' : ''}">${p.in ? '⌂' : ''}</i></li>`;
}
function households(v) {
  const folk = S.people.filter((p) => !p.gone && p.village === v.id), homes = new Map();
  for (const p of folk) { const k = p.home && S.buildings.some((b) => b.id === p.home) ? p.home : 0; (homes.get(k) || homes.set(k, []).get(k)).push(p); }
  return [...homes].sort((a, b) => (a[0] === 0) - (b[0] === 0) || b[1].length - a[1].length || a[0] - b[0]).map(([home, list]) => {
    list.sort((a, b) => b.age - a.age || a.id - b.id);
    const head = home ? `<a class="ln" href="#card-b${home}" data-ref="b${home}">${esc(cap(UI.nameOf(`b${home}`)))}</a>` : 'No roof of their own';
    return `<h4 class="hh">${head} <small>· ${esc(v.name)}</small></h4><ul class="rows">${list.map(row).join('')}</ul>`;
  }).join('');
}
function village(v) { return `<h3>${dot(v)}<a class="ln" href="#card-v${v.id}" data-ref="v${v.id}">${esc(v.name)}</a> · ${v.pop}</h3>${households(v)}`; }
function deadRow(d) {
  const v = S.villages.find((u) => u.id === d.village), g = d.grave && S.graves.find((x) => x.id === d.grave);
  return `<li class="who dead" data-ref="p${d.id}"><span class="fc dim">${faceSvg(d)}</span><span class="nm"><b>${esc(d.name)} ${esc(d.family)}${d.epithet ? ' <span class="ep">★</span>' : ''}</b><small>${d.left ? 'left' : `died ${esc(d.cause)}`}, ${esc(when(d.died))}${v ? ` · ${esc(v.name)}` : ''}</small></span>${g ? `<a class="chip" href="#card-g${g.id}" data-ref="g${g.id}">grave</a>` : ''}</li>`;
}
function dead() {
  const all = Object.values(S.dead).sort((a, b) => b.died - a.died || b.id - a.id);
  if (!all.length) return '<p class="muted">Nobody has died yet.</p>';
  const buried = all.filter((d) => d.grave).length;
  return `<p class="lead">${all.length} in all · ${buried} in the ground${all.length - buried ? ` · ${all.length - buried} with no grave` : ''}</p><ul class="rows">${all.map(deadRow).join('')}</ul>`;
}
function found() {
  const q = view.find.trim().toLowerCase(); if (!q) return '<p class="muted">Type a name.</p>';
  const has = (p) => `${p.name} ${p.family}`.toLowerCase().includes(q);
  const live = S.people.filter((p) => !p.gone && has(p)), gone = Object.values(S.dead).filter(has);
  return live.length || gone.length ? `<ul class="rows">${live.map(row).join('')}${gone.map(deadRow).join('')}</ul>` : '<p class="muted">Nobody of that name.</p>';
}
function draw(page) {
  if (page === 'dead') return dead();
  if (page === 'find') return `<label class="find"><span>Find</span><input type="search" data-find="1" value="${esc(view.find)}" placeholder="a name" autocomplete="off" spellcheck="false"></label><div class="found">${found()}</div>`;
  const vs = S.villages.filter((v) => v.pop), one = page && page[0] === 'v' ? vs.find((v) => `v${v.id}` === page) : null;
  return KEY + (one ? village(one) : vs.map(village).join(''));
}
function pages() {
  const vs = S.villages.filter((v) => v.pop), alive = S.people.filter((p) => !p.gone).length;
  return [{ id: 'all', label: `All ${alive}` }, ...(vs.length > 1 ? vs.map((v) => ({ id: `v${v.id}`, label: `${v.name} ${v.pop}` })) : []), { id: 'dead', label: `The dead ${Object.keys(S.dead).length}` }, { id: 'find', label: 'Find' }];
}
// drawn again when somebody comes or goes, moves house, grows up or gets a name; the marks are patched each second
const stamp = (page) => [page, S.people.length, Object.keys(S.dead).length, page === 'find' ? view.find : '', S.people.map((p) => `${p.id}.${p.home}.${p.village}.${p.age < ADULT ? 1 : 0}.${p.epithet ? 1 : 0}.${p.role}`).join(',')].join('|');
function patch(body) {
  for (const li of body.querySelectorAll('li.who[data-who]')) {
    const p = sim.person(+li.dataset.who); if (!p || p.gone) continue;
    UI.setAttr(li, 'class', `who${p.age < ADULT ? ' kid' : ''}${p.asleep ? ' asleep' : ''}`);
    const mk = li.querySelector('.mk'), shown = p.in ? '⌂' : view.inView(`p${p.id}`) ? '' : '·';
    UI.setText(mk, shown); UI.setAttr(mk, 'aria-label', p.in ? 'indoors' : shown ? 'off the picture' : null);
  }
}
function input(el) { if (el.dataset.find) { view.find = el.value; const box = el.closest('.bkbody')?.querySelector('.found'); if (box) box.innerHTML = found(); } }

export function installPage() {
  UI.book(20, 'people', {
    label: 'People', key: 'p', question: "Who's who?",
    help: 'Everyone in the valley, by the roof they sleep under, oldest first. Tap anyone for their card: what they are doing and why, what they carry in their heads, who they hold dear. Under the name on the card, \'Her life\' or \'His life\' tells what mattered in it and counts the rest, and \'Her family\' or \'His family\' shows three generations and the page of the family\'s name. The dead are kept on a page of their own, with their graves; a tap on a grave in the picture opens who lies there.',
    pages, first: 'all', draw, stamp, patch, input, set: (o) => Object.assign(view, o),
  });
}
