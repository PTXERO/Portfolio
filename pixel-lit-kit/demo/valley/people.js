// Emberwick, the new page: People. Settlements on top, everyone below, a search; a person's page ("Right now", "Why?",
// "What else they thought about", "On their mind", "How they are doing", family, life so far); the short page a tap on
// the picture opens; a settlement's page; what a tap on a building, an animal, a lamp or a tree says. And Follow.
// Every line about a villager is the simulation's own (read.js): nothing is worded here but headings and buttons.
import { $, $$, html, raw, IC, px, avatar, because, setHtml, cap, many, glyph, stGlyph } from './dom.js?b=72';
import * as tree from './tree.js?b=72';

const kick = (A) => (A.shared ? 'Shared valley' : 'My valley');
// --- Follow: one button, the same everywhere ------------------------------------------------------------------------------
export const followBtn = (A, kind, ref, cls = 'btn primary') => { const on = A.follows.has(kind, ref); return html`<button class="${cls} fbtn" data-act="follow" data-kind="${kind}" data-ref="${ref}" aria-pressed="${on}">${on ? IC.check : IC.plus}<span>${on ? 'Following' : 'Follow'}</span></button>`; };
function syncFollowButtons(A) { for (const b of $$('.fbtn[data-act="follow"]')) { const on = A.follows.has(b.dataset.kind, b.dataset.ref); if (b.getAttribute('aria-pressed') !== String(on)) { b.setAttribute('aria-pressed', String(on)); b.innerHTML = String(html`${on ? IC.check : IC.plus}<span>${on ? 'Following' : 'Follow'}</span>`); if (on && !A.calm()) { b.classList.remove('pulse'); void b.offsetWidth; b.classList.add('pulse'); } } } }

const personRow = (r, extra = '') => html`<button class="rowlink" data-act="person" data-id="${r.id}">${avatar(r.colors, r.dead ? 'sm gone' : 'sm')}<span class="tx"><b>${r.full}</b><span>${extra || r.sub}</span></span>${r.state ? html`<span class="state ${r.state}">${r.state}</span>` : ''}${IC.chev}</button>`;
export { personRow };

// --- the People tab ------------------------------------------------------------------------------------------------------------
// Everyone, sorted and filtered: the living or the dead; those followed first, by village, or by name. What was chosen
// is remembered for the visit (and across the two valleys).
const SORTS = [['fol', 'Followed first'], ['village', 'By settlement'], ['name', 'A to Z']];
const pick = { show: 'living', sort: 'fol' };
export function listView(A) {
  let q = '';
  const followed = (r) => A.follows.has('person', r.id) || A.follows.has('family', r.family);
  const none = () => html`<div class="card emptybox">${px('zzz')}<b>${q.trim() ? 'Nobody by that name' : pick.show === 'dead' ? 'Nobody has died here yet' : 'Nobody lives here yet'}</b><span class="muted">${q.trim() ? `Try a shorter name, or look among ${pick.show === 'dead' ? 'the living' : 'the dead'}.` : 'Real lives take real time.'}</span></div>`;
  const rowsHtml = () => {
    const sim = A.sim, all = pick.show === 'dead' ? A.read.gone(sim) : A.read.everyone(sim), find = q.trim().toLowerCase(), list = find ? all.filter((r) => r.full.toLowerCase().includes(find)) : all;
    if (!list.length) return none();
    if (pick.sort === 'village') {
      const vs = sim.S.villages.map((v) => ({ v, rows: list.filter((r) => r.village === v.id) })).filter((g) => g.rows.length), rest = list.filter((r) => !sim.S.villages.some((v) => v.id === r.village));
      return html`${vs.map((g) => html`<h3 class="grouph">${g.v.name}<small>${many(g.rows.length, 'person', 'people')}</small></h3><div class="card">${g.rows.map((r) => personRow(r))}</div>`)}${rest.length ? html`<h3 class="grouph">No settlement<small>${many(rest.length, 'person', 'people')}</small></h3><div class="card">${rest.map((r) => personRow(r))}</div>` : ''}`;
    }
    if (pick.sort === 'fol') {
      const mine = list.filter(followed), others = list.filter((r) => !followed(r));
      return html`${mine.length ? html`<h3 class="grouph">You follow<small>${many(mine.length, 'person', 'people')}</small></h3><div class="card">${mine.map((r) => personRow(r))}</div>${others.length ? html`<h3 class="grouph">Everyone else</h3>` : ''}` : ''}${others.length ? html`<div class="card">${others.map((r) => personRow(r))}</div>` : ''}`;
    }
    return html`<div class="card">${list.map((r) => personRow(r))}</div>`;
  };
  const count = () => { const S = A.sim.S; return pick.show === 'dead' ? many(Object.values(S.dead).filter((p) => !p.left).length, 'person', 'people') : `${many(S.people.filter((p) => !p.gone).length, 'person', 'people')}${A.read.rims(A.sim).length ? `, and ${A.read.rimCount(A.sim)} past the rim at the last word` : ''}`; };
  const controls = () => html`<div class="seg3 flush" role="group" aria-label="The living or the dead">${[['living', 'Living'], ['dead', 'Dead']].map(([k, l]) => html`<button data-act="plshow" data-v="${k}" aria-pressed="${pick.show === k}">${l}</button>`)}</div>
    <div class="sortrow"><span class="lbl" id="pl-sortl">Sort</span><div class="chips" role="group" aria-labelledby="pl-sortl">${SORTS.map(([k, l]) => html`<button class="chip" data-act="plsort" data-v="${k}" aria-pressed="${pick.sort === k}">${l}</button>`)}</div></div>`;
  const following = () => { const f = A.follows.list; if (!f.length) return html`<p class="note">You follow nobody yet. Open someone's page and press Follow: their news comes first when you return.</p>`; return html`<div class="chips" role="list">${f.map((x) => { const name = A.read.followName(A.sim, x); return name ? html`<button class="chip" role="listitem" data-act="openFollow" data-kind="${x.kind}" data-ref="${x.ref}">${name}</button>` : ''; })}</div>`; };
  const redo = (root) => { setHtml($('#pl-ctl', root), controls()); setHtml($('#pl-rows', root), rowsHtml()); setHtml($('#pl-n', root), count()); };
  return {
    set: (o) => { if (o.show) pick.show = o.show; if (o.sort) pick.sort = o.sort; redo($('#panel')); },
    render: () => { const sim = A.sim, vs = A.read.villages(sim); return html`<div class="view"><header class="vhead"><div class="ttl"><span class="kicker">${kick(A)}</span><h1 tabindex="-1">People</h1></div></header>
      <section class="sect first" aria-label="Following"><h2>Following</h2><div id="pl-follow">${following()}</div></section>
      <section class="sect"><h2>Settlements</h2><div class="vscroll">${vs.map((v) => html`<button class="card vcard" data-act="village" data-id="${v.id}"><span class="in">${v.st ? html`<span class="lv">${stGlyph(v.st)}<span>${v.st.card}</span></span>` : ''}<b>${v.name}</b><span>${v.line}</span>${v.st && v.st.works && v.st.works.raising ? html`<span class="raising">Raising the ${v.st.works.raising.word} · ${v.st.works.raising.step} of ${v.st.works.raising.n}</span>` : ''}</span></button>`)}${A.read.rims(sim).map((r) => html`<button class="card vcard rimcard" data-act="rim" data-id="${r.id}"><span class="in"><span class="lv"><span>Past the rim</span></span><b>${r.name}</b><span>${r.line}</span><span class="raising">From ${r.from}</span></span></button>`)}</div></section>
      <section class="sect"><h2>Everyone <span class="muted small" id="pl-n">${count()}</span></h2>
      <label class="search">${IC.search}<input type="search" id="pl-q" placeholder="Find someone by name" aria-label="Find someone by name" autocomplete="off" value="${q}"></label>
      <div id="pl-ctl">${controls()}</div>
      <div id="pl-rows">${rowsHtml()}</div></section></div>`; },
    after: (root) => { $('#pl-q', root).addEventListener('input', (e) => { q = e.target.value; setHtml($('#pl-rows', root), rowsHtml()); }); },
    tick: (root) => { if (Math.floor(performance.now() / 1000) % 5 === 0 && document.activeElement !== $('#pl-q', root)) { setHtml($('#pl-rows', root), rowsHtml()); setHtml($('#pl-n', root), count()); } setHtml($('#pl-follow', root), following()); },
  };
}

// --- a person ------------------------------------------------------------------------------------------------------------------
const pron = (p) => (p.sex === 'f' ? ['she', 'her', 'her'] : p.sex === 'm' ? ['he', 'him', 'his'] : ['they', 'them', 'their']);
// "Right now" and "Why?": the card at the top of a person's page and of the short page
// (build 58) who called a power, as this page knows it: you, a name the server gave, a visitor; in My valley, you
const caller = (A, e) => { if (!A || !A.shared) return 'you'; const by = A.infl && e != null ? A.infl.calledBy(e) : null; return by || 'a viewer'; };
const east = (A) => (A && A.shared ? ' Eastern' : '');
// (build 58) a task sped by Hasten: said on the card, in the Why, with who called it (the record's own numbers)
function sped(A, p) {
  const h = p.hastened; if (!h || !A) return '';
  const by = caller(A, h.e), at = `${A.read.time12(h.t)}${east(A)}`;
  return because('Why so quick?', `${by === 'you' ? 'Your' : `A viewer's (${by})`} hand sped this work at ${at}: what was left of it is done ${h.share}, ${h.took} of work taken off. Only the time and labour changed; nothing it is made of did.`, `Hasten, called by ${by}.`);
}
function doing(p, open, A = null) {
  const w = p.why, h = A && p.hastened;
  return html`<div class="doing${h ? ' sped' : ''}"><span class="kicker"><i class="dot" aria-hidden="true"></i> Right now${p.act ? html` · <b>${p.act}</b>` : ''}${p.indoors ? ' · indoors' : ''}${h ? html` · <span class="spedtag">${px('hasten')}Hastened</span>` : ''}</span>
    <p class="line">${p.now}</p>
    ${w ? because('Why?', w.because ? html`“${cap(w.because)}.”` : html`${p.name} chose to ${w.what}. No reason was recorded.`, w.at ? `Chose to ${w.what} ${w.day === 'today' ? '' : `${w.day} `}at ${w.at}.` : '') : because('Why?', 'Nothing chosen yet.')}
    ${sped(A, p)}
    </div>
    ${p.also.length ? html`<details class="why" ${open ? raw('open') : ''}><summary><span class="q" aria-hidden="true">?</span>What else ${p.name} thought about${IC.down}</summary><ul class="also">${p.also.map((a) => html`<li><span><b>${cap(a.what)}</b>${a.because ? html`: ${a.because}` : ''}</span></li>`)}</ul></details>` : ''}`;
}
const needs = (p) => html`${p.needs.map((n) => html`<div class="card need"><div class="lbl">${n.label}<span>${n.word}</span></div><div class="bar ${n.v < 0.25 ? 'low' : ''}" role="img" aria-label="${n.label}: ${n.word}">${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => raw(`<i${i < Math.round(n.v * 8) ? ' class="on"' : ''}></i>`))}</div></div>`)}`;
const mind = (p) => (p.mind.length ? html`<ol class="mind">${p.mind.map((m) => html`<li><time>${m.at}</time><span>${m.text}</span></li>`)}</ol>` : html`<p class="pad muted">Nothing in particular.</p>`);
function family(A, p) {
  const f = p.fam; if (!f) return '';
  const rows = [], sim = A.sim, add = (n, rel) => { const q = A.read.anyone(sim, n.id); if (q) rows.push(personRow(A.read.row(sim, q), `${cap(rel)}${n.dead ? ` · died Year ${n.year}` : n.left ? ' · left the valley' : ''}`)); };
  if (f.mother) add(f.mother, 'mother'); if (f.father) add(f.father, 'father');
  for (const s of f.spouses) add(s, s.rel); for (const c of f.children) add(c, c.rel); for (const s of f.siblings) add(s, s.rel);
  if (f.guardian) add(f.guardian, 'guardian');
  return html`<section class="sect"><h2>Family</h2>${p.namedFor ? html`<p class="note">${p.namedFor.text}</p>` : ''}${rows.length ? html`<div class="card">${rows}</div>` : html`<p class="note">No family is on record for ${p.name}.</p>`}
    <div class="btnrow"><button class="btn ghost" data-act="tree" data-id="${p.id}">${IC.tree}Family tree</button>${followBtn(A, 'family', p.family, 'btn ghost')}</div></section>`;
}
function lifeSoFar(p) {
  const l = p.life; if (!l || !l.milestones.length) return '';
  const ms = l.milestones.slice(-10).reverse();
  return html`<section class="sect"><h2>${p.dead ? 'A life' : 'Life so far'}</h2><div class="card"><ol class="life">${ms.map((m) => html`<li><small>${m.date}</small>${m.text}${m.why && m.why.text ? html`<span class="lifewhy"><b>Why?</b> ${m.why.text}</span>` : ''}</li>`)}</ol></div>${l.milestones.length > 10 ? html`<p class="note">The ten latest of ${l.milestones.length} moments on record.</p>` : ''}${l.since ? html`<p class="note">Years before Year ${l.since} are closed: what mattered in them is kept here in words, and what is counted day to day is from Year ${l.since} on.</p>` : ''}</section>`;
}
export function personView(A, id) {
  let open = false;
  const get = () => A.read.person(A.sim, id);
  return {
    render: () => {
      const p = get(); if (!p) return html`<div class="view"><header class="vhead"><button class="back" data-act="back" aria-label="Back">${IC.back}</button><div class="ttl"><h1 tabindex="-1">Gone</h1></div></header><p class="note">Nobody of that name is on record in this valley.</p></div>`;
      const head = html`<header class="vhead"><button class="back" data-act="back" aria-label="Back">${IC.back}</button><div class="ttl"><span class="kicker">${p.village ? p.village.name : ''}</span><h1 tabindex="-1">${p.name}</h1></div></header>`;
      const hero = html`<div class="hero">${avatar(p.colors, p.dead ? 'lg gone' : 'lg')}<p class="sub">${p.epithet ? html`<b>${p.name} ${p.epithet}</b> · ` : ''}${p.sub}</p>${!p.dead && p.traits.length ? html`<div class="traits">${p.traits.map((t) => html`<span class="trait">${t}</span>`)}${p.body.map((t) => html`<span class="trait cool">${t}</span>`)}</div>` : ''}</div>`;
      if (p.dead) {
        const d = p.death;
        return html`<div class="view">${head}${hero}
          <div class="card doing"><span class="kicker">${p.rim ? 'Past the rim' : 'In memory'}</span><p class="line">${p.rim ? p.rim.text : d ? d.text : p.left ? `${p.name} walked out of the valley and was not seen again.` : `${p.name} died ${p.cause}.`}</p>${p.rim ? html`<div class="btnrow"><button class="btn ghost" data-act="rim" data-id="${p.rim.id}">${IC.pin}${p.rim.name}</button></div>` : ''}
          ${d && d.why && d.why.text ? because('Why?', d.why.text, d.why.date || '') : ''}</div>
          <div class="btnrow">${followBtn(A, 'family', p.family)}${p.grave ? html`<button class="btn ghost" data-act="showAt" data-x="${p.grave.x}" data-z="${p.grave.z}">${IC.pin}Show the grave</button>` : ''}<button class="btn ghost" data-act="share" data-kind="person" data-ref="${p.id}">${IC.share}Share</button></div>
          ${p.hero.length ? html`<section class="sect"><h2>Remembered in</h2><div class="card">${p.hero.map((t) => html`<button class="rowlink" data-act="legend" data-id="${t.id}"><span class="tx"><b>${t.title}</b><span>A tale told of ${pron(p)[1]}</span></span>${IC.chev}</button>`)}</div></section>` : ''}
          ${family(A, p)}${lifeSoFar(p)}</div>`;
      }
      return html`<div class="view">${head}${hero}
        <div class="btnrow pv-web"><button class="btn ghost" data-act="ties" data-id="${p.id}">${IC.people}${p.name}'s social web</button></div>
        <div class="card" id="pv-doing">${doing(p, open, A)}</div>
        <div class="btnrow">${followBtn(A, 'person', p.id)}<button class="btn ghost" data-act="watch" data-id="${p.id}">${IC.eye}Watch</button></div>
        <p class="muted small center">Follow ${p.name} and ${pron(p)[2]} news comes first when you return.</p>
        <div class="btnrow"><button class="btn ghost" data-act="share" data-kind="person" data-ref="${p.id}">${IC.share}Share ${p.name}</button></div>
        <section class="sect"><h2>How ${p.name} is doing</h2><div class="needs" id="pv-needs">${needs(p)}</div></section>
        <section class="sect"><h2>On ${p.name}'s mind</h2><div class="card" id="pv-mind">${mind(p)}</div></section>
        ${p.court ? html`<section class="sect"><h2>Walking out</h2><div class="card pad">${p.name} is walking out with <button class="inl" data-act="person" data-id="${p.court.with}">${p.court.name}</button>.${p.court.why ? because('Why?', html`${cap(p.court.why)}.`, `Since ${p.court.date}.`) : ''}</div></section>` : ''}
        ${p.grudges.length ? html`<section class="sect" id="pv-bad"><h2>Bad blood</h2><div class="card">${p.grudges.slice(0, 5).map((g) => html`<div class="grudge ${g.trend}"><button class="inl" data-act="person" data-id="${g.with}">${g.name}</button><span class="gtrend">${g.trend === 'worse' ? 'Getting worse' : g.trend === 'cooling' ? 'Cooling' : 'Holding'}</span><p>${g.text[0]}</p><p class="muted small">${g.text[1]}</p></div>`)}</div>${p.grudges.length > 5 ? html`<p class="note">The five worst of ${p.grudges.length}.</p>` : ''}</section>` : ''}
        ${p.home ? html`<section class="sect" id="pv-home"><h2>Home</h2><div class="card pad"><p>${p.home.text}</p>${p.home.roof ? because('The roof', p.home.roof.why, p.home.roof.state) : ''}</div><div class="btnrow"><button class="btn ghost" data-act="showAt" data-x="${p.home.at[0]}" data-z="${p.home.at[1]}">${IC.pin}Show the home</button></div></section>` : ''}
        ${p.taught ? html`<section class="sect"><h2>Taught by</h2><div class="card"><button class="rowlink" data-act="person" data-id="${p.taught.id}"><span class="tx"><b>${p.taught.name}</b><span>${p.taught.text}</span></span>${IC.chev}</button></div></section>` : ''}
        ${p.hero.length ? html`<section class="sect"><h2>In the tales</h2><div class="card">${p.hero.map((t) => html`<button class="rowlink" data-act="legend" data-id="${t.id}"><span class="tx"><b>${t.title}</b><span>A tale told of ${pron(p)[1]}</span></span>${IC.chev}</button>`)}</div></section>` : ''}
        ${family(A, p)}${lifeSoFar(p)}</div>`;
    },
    after: (root) => { root.addEventListener('toggle', (e) => { if (e.target.matches?.('#pv-doing details')) open = e.target.open; }, true); },
    tick: (root) => { const p = get(); if (!p) return; if (p.dead) { if ($('#pv-doing', root)) A.redraw(); return; } if (!$('#pv-doing', root)) return A.redraw(); setHtml($('#pv-doing', root), doing(p, open, A)); setHtml($('#pv-needs', root), needs(p)); setHtml($('#pv-mind', root), mind(p)); },
  };
}
// The short page: what a tap on somebody in the picture opens.
export function peek(A, id) {
  const p0 = A.read.person(A.sim, id); if (!p0) return;
  if (p0.dead) return A.push(`person:${id}`, personView(A, id));
  let open = false;
  const body = () => { const p = A.read.person(A.sim, id); if (!p || p.dead) return html`<p class="note">${p0.name} is gone.</p><div class="btnrow"><button class="btn primary" data-act="person" data-id="${id}">Open ${p0.name}'s page</button></div>`;
    return html`<div class="peekhead">${avatar(p.colors)}<p class="sub">${p.sub}</p></div><div class="card" id="pk-doing">${doing(p, open, A)}</div>
    <div class="btnrow">${followBtn(A, 'person', id)}<button class="btn ghost" data-act="watch" data-id="${id}">${IC.eye}Watch</button></div>
    <div class="btnrow"><button class="btn primary" data-act="person" data-id="${id}">Open ${p.name}'s page${IC.chev}</button></div>`; };
  A.openSheet({ title: p0.full, kind: 'peek', body: body(), tick: (root) => setHtml(root, body()), after: (root) => root.addEventListener('toggle', (e) => { if (e.target.matches?.('details')) open = e.target.open; }, true) });
}

// --- a settlement: its standing word over its name, and first what it is (build 64: read only) ------------------------------
const ladder = (lv) => html`<div class="ladder" aria-hidden="true">${[0, 1, 2, 3].map((k) => raw(`<i${k <= lv ? ' class="on"' : ''}></i>`))}</div><div class="ladder-l" aria-hidden="true"><span>Camp</span><span>Hamlet</span><span>Village</span><span>Town</span></div>`;
const whatItIs = (v) => { const st = v.st; if (!st || !v.pop) return ''; return html`<section class="sect" id="vv-what"><h2>What ${v.name} is</h2><div class="card pad what"><p class="lvhead">${stGlyph(st)}<span>${st.head}</span></p><p>${st.roomLine} ${st.lives}</p>${ladder(st.lv)}<p class="lean">${st.lean.line}${st.lean.landLine ? ` ${st.lean.landLine}` : ''}</p></div></section>`; };
// (build 65, the second land) a settlement's first common work: the raising under way, or the work raised; the shares and
// the kin gifts that went into it; and why this work, from the voices at the fire (works.js)
const SIDE = { f: 'For', a: 'Against', l: 'Sooner go', o: 'The other work', n: 'No say' };
function debateOf(A, v, id) {
  const e = id && A.sim.S.events.find((x) => x.id === id); if (!e || !e.d || !e.d.voices) return null;
  const d = e.d, rows = d.voices.filter((c) => c[1] !== 'n').map((c) => ({ id: c[0], name: A.read.anyone(A.sim, c[0])?.name ?? 'Someone', side: SIDE[c[1]], k: c[1], words: A.sim.voiceWords(c, v.name, d.work, d.other) }));
  return { text: A.sim.said(e), date: A.read.when(A.sim, e.t).full, rows, quiet: d.voices.filter((c) => c[1] === 'n').length, say: d.say };
}
function gave(A, w) {
  const sh = w.shares.filter((r) => r.given), not = w.shares.filter((r) => !r.given);
  return html`${sh.map((r) => html`<div class="gave"><span>${cap(r.name)}</span><span class="muted small">${r.by ? html`carried by <button class="inl" data-act="person" data-id="${r.by}">${A.read.anyone(A.sim, r.by)?.name ?? 'someone'}</button>${r.mine ? '' : ' for them'}` : ''}</span></div>`)}
    ${not.length ? html`<p class="muted small">Not yet given: ${not.map((r) => r.name).join(', ')}.</p>` : ''}
    ${w.gifts.map((g) => html`<div class="gave kin"><span>${g.n} ${g.res} from ${g.name}</span><span class="muted small">a kin gift, carried by <button class="inl" data-act="person" data-id="${g.by}">${A.read.anyone(A.sim, g.by)?.name ?? 'someone'}</button>${g.also.length ? ` and ${many(g.also.length, 'other', 'others')}` : ''}. Nothing is owed for it.</span></div>`)}`;
}
// (build 69: and its second, a hall, a net loft or a shearing barn: the same sections, with who was on the ropes; a
// settlement may show a raising, its second work raised and its first, each with its own "Why this work?")
const worksOf = (A, v) => {
  const w = v.st && v.st.works; if (!w || !v.pop || (!w.raising && !w.raised && !w.raised2)) return '';
  const r = w.raising, d = w.raised, d2 = w.raised2, out = [], id = () => (out.length ? `vv-work${out.length + 1}` : 'vv-work');
  const whyOf = (deb) => (deb ? html`<details class="why"><summary>Why this work?</summary><p>${deb.text}</p><p class="muted small">${deb.date}</p><div class="voices">${deb.rows.map((x) => html`<div class="voice ${x.k}"><b><button class="inl" data-act="person" data-id="${x.id}">${x.name}</button> · ${x.side}</b><span>“${x.words}”</span></div>`)}</div>${deb.quiet ? html`<p class="muted small">${many(deb.quiet, 'other', 'others')} listened and had no say.</p>` : ''}${deb.say ? html`<p>${deb.say}</p>` : ''}</details>` : '');
  const who = (pid) => html`<button class="inl" data-act="person" data-id="${pid}">${A.read.anyone(A.sim, pid)?.name ?? 'someone'}</button>`;
  if (r) out.push(html`<section class="sect" id="${id()}"><h2>Raising the ${r.word}</h2><div class="card pad work"><p><b>${r.step} of ${r.n} steps done.</b></p>
    <ol class="steps">${r.steps.map(([t, done], i) => html`<li class="${done ? 'done' : i === r.step ? 'here' : ''}">${cap(t)}</li>`)}</ol>
    ${r.wait.length ? html`<p>Waiting on ${r.wait.map(([res, d]) => `${res} (${many(d, 'day')})`).join(', ')}.</p>` : ''}${r.held ? html`<p>The households' shares wait: ${r.held}.</p>` : ''}
    ${r.shares.length || r.gifts.length ? html`<h3 class="sub3">Who gave</h3>${gave(A, r)}` : ''}${whyOf(debateOf(A, v, r.deb))}</div></section>`);
  if (d2) out.push(html`<section class="sect" id="${id()}"><h2>${d2.name}</h2><div class="card pad work"><p>${cap(d2.roomLine)}.</p><p>In rain, snow or deep cold, people sit here, tell their tales here and keep their feasts here, while there is a place.</p>
    ${d2.team.length ? html`<details class="why"><summary>Who was on the ropes</summary>${d2.team.map((t) => html`<p><b>${cap(t.step)}.</b> ${t.who.map((pid, i) => html`${i ? ', ' : ''}${who(pid)}`)}.</p>`)}</details>` : ''}
    ${d2.shares.length || d2.gifts.length ? html`<details class="why"><summary>Who gave</summary>${gave(A, d2)}</details>` : ''}${whyOf(debateOf(A, v, d2.deb))}</div></section>`);
  if (d) out.push(html`<section class="sect" id="${id()}"><h2>${d.name}</h2><div class="card pad work"><p>${cap(d.roomLine)}.</p><p>${d.tally}</p>
    ${d.shares.length || d.gifts.length ? html`<details class="why"><summary>Who gave</summary>${gave(A, d)}</details>` : ''}${whyOf(debateOf(A, v, d.deb))}</div></section>`);
  return html`${out}`;
};
// (build 71) what a settlement does with its standing: its ring and gate, its moot and the ways agreed at it, its market, and a work lost
const civicOf = (v) => {
  const c = v.st && v.st.civic; if (!c || !v.pop || (!c.moot && !c.lost && !c.ring && !c.market && !c.laws.length)) return '';
  return html`<section class="sect" id="vv-civic"><h2>How ${v.name} is kept</h2><div class="card pad work">
    ${c.lost ? html`<p><b>Its ${c.lost.word} ${c.lost.negl ? 'stands neglected' : c.lost.why === 'fire' ? 'burned down' : 'fell in'}.</b> Until it is ${c.lost.negl ? 'mended' : 'raised again'}, ${v.name} stands a level lower.</p>` : ''}
    ${c.ring ? html`<p><b>The gate of the ${c.ring.word} is ${c.ring.barred ? 'barred' : 'open'}.</b> It is barred at dusk and opened in the morning. Behind a barred gate the wolves cannot get at the flock.</p>` : ''}
    ${c.moot ? html`<p><b>The moot</b> meets at the fire every month or two, when there is a grudge to hear or a thing to settle.${c.moot.n ? ` It has met ${c.moot.n === 1 ? 'once' : `${c.moot.n} times`}.` : ' It has not met yet.'}</p>${c.moot.last ? html`<p>${c.moot.last.text}</p>` : ''}` : ''}
    ${c.laws.length ? html`<h3 class="sub3">Ways agreed at the moot</h3><ul>${c.laws.map((l) => html`<li>${l.text}</li>`)}</ul>` : ''}
    ${c.market ? html`<h3 class="sub3">The last market day</h3><p>${c.market.text}</p>` : ''}</div></section>`;
};
export function villageView(A, id) {
  return {
    render: () => {
      const v = A.read.villagePage(A.sim, id); if (!v) return html`<div class="view"><p class="note">No such settlement.</p></div>`;
      const f = v.founded;
      return html`<div class="view"><header class="vhead"><button class="back" data-act="back" aria-label="Back">${IC.back}</button><div class="ttl"><span class="kicker">${v.st ? v.st.word : 'Settlement'}</span><h1 tabindex="-1">${v.name}</h1></div></header>
        <p class="sub lead">${v.pop ? many(v.pop, 'person', 'people') : 'Nobody lives here any more'}${v.head ? html` · looks to <button class="inl" data-act="person" data-id="${v.head.id}">${v.head.name}</button>` : ''}</p>
        <div class="btnrow">${followBtn(A, 'village', id)}<button class="btn ghost" data-act="showAt" data-x="${v.x}" data-z="${v.z}">${IC.pin}Show on the valley</button></div>
        ${v.blessing ? html`<div class="card pad blessed"><p><b>${px('blessing')} ${v.name} is blessed</b></p><p>Until ${A.read.time12((v.blessing.until / 3600000) % 24)}${east(A)} the work of ${v.name}'s people goes 15% faster.</p>${because('Why?', `A blessing was laid on ${v.name} at ${A.read.time12((v.blessing.from / 3600000) % 24)}${east(A)} by ${caller(A, v.blessing.e) === 'you' ? 'your hand' : `a viewer's hand (${caller(A, v.blessing.e)})`}: a power. It lasts six hours and cannot be laid twice at once.`)}</div>` : ''}
        ${whatItIs(v)}${worksOf(A, v)}${civicOf(v)}
        ${v.facts.length ? html`<section class="sect"><h2>How ${v.name} is doing</h2><div class="card health" id="vv-facts">${v.facts.map((x) => html`<div>${px(x.icon)}<span><b>${x.head}</b><span>${x.text}</span></span></div>`)}</div></section>` : ''}
        ${f || v.named ? html`<section class="sect"><h2>How it began</h2><div class="card pad">${v.named ? html`<p>${v.named}</p>` : ''}${f ? html`<p>${f.text}</p><p class="muted small">${f.date}</p>${f.why && f.why.text ? because('Why?', f.why.text, f.why.date || '') : f.led ? because('Why?', f.led.text) : ''}` : ''}</div></section>` : ''}
        ${v.ways.length ? html`<section class="sect"><h2>Ways</h2><div class="card">${v.ways.map((c) => html`<button class="rowlink" data-act="custom" data-key="${c.key}"><span class="tx"><b>${c.name || cap(c.what)}</b><span>${c.text}</span></span>${IC.chev}</button>`)}</div></section>` : ''}
        <section class="sect"><h2>Who lives here</h2><div class="card">${v.people.map((r) => personRow(r))}</div></section>
        <div class="btnrow"><button class="btn ghost" data-act="villageStories" data-id="${id}">${IC.stories}Stories of ${v.name}</button></div></div>`;
    },
  };
}

// (build 65.1) a settlement past the rim: off the picture, known only by the party that went and the word that came back
export function rimView(A, id) {
  return {
    render: () => {
      const r = A.read.rimPage(A.sim, id); if (!r) return html`<div class="view"><p class="note">No such settlement.</p></div>`;
      return html`<div class="view"><header class="vhead"><button class="back" data-act="back" aria-label="Back">${IC.back}</button><div class="ttl"><span class="kicker">Past the rim to the ${r.side}</span><h1 tabindex="-1">${r.name}</h1></div></header>
        <p class="sub lead">${many(r.n, 'person', 'people')}${r.from ? html` · founded from <button class="inl" data-act="village" data-id="${r.from.id}">${r.from.name}</button>` : ''}</p>
        <div class="card pad"><p class="muted small">${r.how}</p></div>
        ${r.news ? html`<section class="sect"><h2>The last word</h2><div class="card pad"><p>${r.news}</p></div></section>` : ''}
        <section class="sect"><h2>How it began</h2><div class="card pad">${r.named ? html`<p>${r.named}</p>` : ''}<p>${r.lit}</p><p class="muted small">${r.founded}</p>${r.why ? because('Why there?', r.why) : ''}${r.went ? because('Why they went', r.went) : ''}</div></section>
        <section class="sect"><h2>Who went</h2><div class="card">${r.folk.map((x) => personRow(x))}</div></section></div>`;
    },
  };
}

// --- what a tap on the picture opens ----------------------------------------------------------------------------------------
export function openThing(A, th, tap) {
  if (th.kind === 'person') return peek(A, th.id);
  if (th.kind === 'village') return A.push(`village:${th.id}`, villageView(A, th.id));
  if (th.kind === 'grave') return A.push(`person:${th.who}`, personView(A, th.who));
  const who = th.who ? A.read.anyone(A.sim, th.who) : null;
  A.openSheet({ title: th.title, kind: 'thing', body: html`<div class="thing">${px(th.icon)}<p>${th.line}</p></div>
    ${th.gave ? because(th.gave.label, th.gave.text) : ''}
    ${th.why ? because(th.why.label, th.why.text) : ''}
    ${th.roof ? because('The roof', th.roof.why, th.roof.state) : ''}
    ${th.home && th.home.length ? html`<h3 class="sub3">Who lives here</h3><div class="card">${th.home.map((r) => personRow(r))}</div>` : ''}
    ${who && !th.why ? html`<div class="card">${personRow(A.read.row(A.sim, who))}</div>` : ''}
    ${th.why && th.why.who ? html`<div class="btnrow"><button class="btn ghost" data-act="person" data-id="${th.why.who}">Open ${A.read.anyone(A.sim, th.why.who)?.name}'s page</button></div>` : ''}
    ${th.village ? html`<div class="btnrow"><button class="btn ghost" data-act="village" data-id="${th.village.id}">About ${th.village.name}${IC.chev}</button></div>` : ''}` });
}

export function install(A) {
  A.acts.person = (el) => A.push(`person:${el.dataset.id}`, personView(A, +el.dataset.id));
  A.acts.village = (el) => A.push(`village:${el.dataset.id}`, villageView(A, +el.dataset.id));
  A.acts.rim = (el) => A.push(`rim:${el.dataset.id}`, rimView(A, +el.dataset.id));
  A.acts.tree = (el) => tree.open(A, +el.dataset.id);
  A.acts.watch = (el) => { const id = +el.dataset.id, p = A.read.alive(A.sim, id); if (!p) return; A.go('valley'); A.W.watch(id); A.toast(`Watching ${p.name}. Drag the picture to stop.`); };
  A.acts.showAt = (el) => { A.go('valley'); A.W.flyTo(+el.dataset.x, +el.dataset.z); };
  A.acts.plshow = (el) => A.shownView()?.set?.({ show: el.dataset.v });
  A.acts.plsort = (el) => A.shownView()?.set?.({ sort: el.dataset.v });
  A.acts.follow = (el) => {
    const kind = el.dataset.kind, ref = el.dataset.ref, on = A.follows.toggle(kind, ref), name = A.read.followName(A.sim, { kind, ref }) || 'them';
    syncFollowButtons(A);
    if (!on) return A.toast(`You no longer follow ${name}.`);
    if (A.shared && !A.follows.account.me && !A.follows.asked) { A.follows.setAsked(); A.toast(`Following ${name}. Their news comes first when you return.`, { label: 'Keep on other devices', go: () => A.acts.you() }); }
    else A.toast(`Following ${name}. Their news comes first when you return.`);
  };
  A.acts.openFollow = (el) => { const k = el.dataset.kind, r = el.dataset.ref; if (k === 'person') A.push(`person:${r}`, personView(A, +r)); else if (k === 'village') A.push(`village:${r}`, villageView(A, +r)); else if (k === 'legend') A.acts.legend({ dataset: { id: r } }); else if (k === 'family') { const p = A.sim.S.people.find((q) => q.family === r && !q.gone) || Object.values(A.sim.S.dead).find((q) => q.family === r); if (p) tree.open(A, p.id); } };
  A.onFollows(() => syncFollowButtons(A));
}
