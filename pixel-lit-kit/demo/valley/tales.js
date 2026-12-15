// Emberwick, the new page: Tales. The legends the valley tells (what truly happened, how it is told now, how the
// telling changed and who changed it) and the ways its villages keep (festivals, sayings, beliefs), from the record's
// own lore (sim.story.tales, legend, customs).
import { $, html, raw, IC, px, avatar, because, setHtml, cap, many } from './dom.js?b=65';
import { followBtn } from './people.js?b=65';

export function listView(A) {
  let q = 'all';
  const body = () => {
    const t = A.read.tales(A.sim), rows = q === 'far' ? t.rows.filter((r) => r.far) : q === 'own' ? t.rows.filter((r) => !r.far) : t.rows;
    return html`<section class="sect first"><h2>Legends <span class="muted small">${many(t.rows.length, 'tale')}</span></h2>
      <div class="chips" role="group" aria-label="Which tales">${[['all', 'All'], ['own', 'Happened here'], ['far', 'From over the hills']].map(([k, l]) => html`<button class="chip" data-act="tfilter" data-v="${k}" aria-pressed="${q === k}">${l}</button>`)}</div>
      ${rows.length ? html`<div class="card">${rows.slice(0, 80).map((r) => html`<button class="rowlink" data-act="legend" data-id="${r.id}"><span class="talei">${px(r.far ? 'stranger' : 'star')}</span><span class="tx"><b>${r.title}</b><span>${r.carriers ? `${many(r.carriers, 'person knows', 'people know')} it` : 'Nobody living knows it'}${r.ways > 1 ? ` · told ${r.ways} ways` : ''}${r.date ? ` · ${r.date}` : ''}</span></span>${IC.chev}</button>`)}</div>` : html`<div class="card emptybox">${px('zzz')}<b>No tales yet</b><span class="muted">A tale begins when something worth telling happens, and somebody tells it at the fire.</span></div>`}
      ${t.lost ? html`<p class="note">${many(t.lost, 'tale has', 'tales have')} been forgotten: nobody living carries ${t.lost === 1 ? 'it' : 'them'}.</p>` : ''}</section>
      <section class="sect"><h2>Settlement ways</h2>${t.ways.length ? html`<div class="card">${t.ways.map((c) => html`<button class="rowlink" data-act="custom" data-key="${c.key}"><span class="talei">${px('flame')}</span><span class="tx"><b>${c.name || cap(c.what)}</b><span>${cap(c.what)} · ${c.keep.map((k) => k.name).join(', ') || 'kept nowhere now'}</span></span>${IC.chev}</button>`)}</div>` : html`<p class="note">No settlement has a way of its own yet. They grow out of what happens: a festival for a tale, a saying after a hard winter.</p>`}</section>`;
  };
  return {
    set: (o) => { q = o.q; setHtml($('#tl-body'), body()); },
    render: () => html`<div class="view"><header class="vhead"><div class="ttl"><span class="kicker">${A.shared ? 'Shared valley' : 'My valley'}</span><h1 tabindex="-1">Tales</h1></div></header><p class="sub lead">What the valley tells about itself, and how the telling drifts from what happened.</p><div id="tl-body">${body()}</div></div>`,
  };
}

function legendView(A, id) {
  return {
    render: () => {
      const L = A.read.legend(A.sim, id); if (!L) return html`<div class="view"><header class="vhead"><button class="back" data-act="back" aria-label="Back">${IC.back}</button><div class="ttl"><h1 tabindex="-1">Tale</h1></div></header><p class="note">No such tale is on record.</p></div>`;
      const top = L.told.top, changed = L.ways.filter((w) => w.i > 0);
      return html`<div class="view"><header class="vhead"><button class="back" data-act="back" aria-label="Back">${IC.back}</button><div class="ttl"><span class="kicker">${L.far ? 'A tale from over the hills' : 'Legend'}</span><h1 tabindex="-1">${L.title}</h1></div></header>
        <p class="sub lead">${cap(L.stageWords)}${L.date ? ` · ${L.date}` : ''}${L.lost ? ` · forgotten ${L.lostDate}` : ''}</p>
        <div class="btnrow">${followBtn(A, 'legend', id)}${L.truth.at ? html`<button class="btn ghost" data-act="showAt" data-x="${L.truth.at.x}" data-z="${L.truth.at.z}">${IC.pin}Where it happened</button>` : ''}</div>
        <section class="sect"><h2>${L.far ? 'As it came here' : 'What truly happened'}</h2><div class="card pad"><p class="quote">${L.truth.text}</p>${L.truth.line ? html`<p class="muted small">The record: ${L.truth.line.text}</p>` : ''}${L.far ? '' : html`<p class="muted small">${L.truth.seen ? `${many(L.truth.seen, 'person')} saw it; ${L.truth.alive.length} of them ${L.truth.alive.length === 1 ? 'is' : 'are'} alive.` : 'Nobody is on record as having seen it.'}</p>`}</div></section>
        ${top ? html`<section class="sect"><h2>How most tell it now</h2><div class="card pad"><p class="quote">${top.text}</p><p class="muted small">${many(top.n, 'person tells', 'people tell')} it this way, of ${L.told.carriers} who know it.</p></div></section>` : html`<section class="sect"><h2>Who tells it</h2><p class="note">Nobody living carries this tale.</p></section>`}
        ${changed.length ? html`<section class="sect"><h2>How the telling changed</h2><div class="card"><ol class="life">${changed.map((w) => html`<li><small>${w.date || 'Long ago'}${w.by ? html` · ${w.by.name}` : ''}</small>${w.text}${w.motive ? html`<span class="lifewhy"><b>Why?</b> ${cap(w.motive)}${w.note ? ` (${w.note})` : ''}</span>` : ''}<small>${w.held ? `${many(w.held, 'person tells', 'people tell')} it this way` : 'Nobody tells it this way now'}</small></li>`)}</ol></div></section>` : ''}
        ${L.hero ? html`<section class="sect"><h2>Told of</h2><div class="card"><button class="rowlink" data-act="person" data-id="${L.hero.id}"><span class="tx"><b>${L.hero.name}</b><span>The tale is about them</span></span>${IC.chev}</button></div></section>` : ''}
        ${L.reached.length ? html`<section class="sect"><h2>Where it is told</h2><div class="card">${L.reached.map((r) => html`<button class="rowlink" data-act="village" data-id="${r.v}"><span class="tx"><b>${r.name}</b><span>${r.how === 'here' ? 'It happened here' : r.how === 'line' ? (r.line ? r.line.text : 'It was carried here') : 'The record does not say how it came here'}${r.n ? ` · ${r.n} know it` : ''}</span></span>${IC.chev}</button>`)}</div></section>` : ''}</div>`;
    },
  };
}
function customView(A, key) {
  return {
    render: () => {
      const c = A.read.custom(A.sim, key); if (!c) return html`<div class="view"><header class="vhead"><button class="back" data-act="back" aria-label="Back">${IC.back}</button><div class="ttl"><h1 tabindex="-1">A settlement's way</h1></div></header><p class="note">No settlement keeps this any more.</p></div>`;
      return html`<div class="view"><header class="vhead"><button class="back" data-act="back" aria-label="Back">${IC.back}</button><div class="ttl"><span class="kicker">${cap(c.what)}</span><h1 tabindex="-1">${c.name || cap(c.what)}</h1></div></header>
        <div class="card pad"><p class="quote">${c.text}</p><p class="muted small">It began in ${c.began.name}, ${c.began.date}.</p>
        ${c.why ? because('Why?', c.why.text, c.why.date) : c.began.line ? because('How it began', c.began.line.text) : because('Why?', 'The record does not say how it began.')}</div>
        ${c.tale ? html`<div class="btnrow"><button class="btn ghost wraps" data-act="legend" data-id="${c.tale.id}">${IC.book}<span>It grew out of a tale: ${c.tale.title}</span></button></div>` : ''}
        <section class="sect"><h2>Who keeps it</h2><div class="card">${c.keep.map((k) => html`<button class="rowlink" data-act="village" data-id="${k.v}"><span class="tx"><b>${k.name}</b><span>${k.how === 'began' ? 'It began here' : k.how === 'founders' ? 'Brought by those who founded it' : k.how === 'own' ? 'Began here on its own' : 'The record does not say how it came here'} · since ${k.date}</span></span>${IC.chev}</button>`)}</div>${c.gone.length ? html`<p class="note">Once kept in ${c.gone.map((g) => g.name).join(', ')}, where nobody lives now.</p>` : ''}</section></div>`;
    },
  };
}

export function install(A) {
  A.acts.legend = (el) => A.push(`legend:${el.dataset.id}`, legendView(A, +el.dataset.id));
  A.acts.custom = (el) => A.push(`custom:${el.dataset.key}`, customView(A, el.dataset.key));
  A.acts.tfilter = (el) => A.shownView()?.set?.({ q: el.dataset.v });
}
