// Emberwick, the new page: Stories. The chronicle read as a feed of stories (sim.story), each with the one "Why?" block;
// a story's own page with the snapshot of its moment: a real still where one was kept, the moment played again from a
// kept point where one reaches it, and otherwise the plain line that no picture of it was kept (moments.js).
import { $, $$, html, raw, IC, px, avatar, because, setHtml, cap, many } from './dom.js?b=70';

const whoChip = (r) => html`<button class="who-chip" data-act="person" data-id="${r.id}">${avatar(r.colors, r.dead ? 'sm gone' : 'sm')}${r.name}</button>`;
const meta = (c) => `${c.rel} · ${c.time}${c.where ? ` · ${c.where}` : ''}`;
// the one "Why?" block of a story (build 49): what brought it about, told as a little story of a few short sentences, the
// nearest cause first and the oldest last, each with its date; what the village says of a sickness; on the story's own page
// the lines it is made of, after. With no cause on record, one short line: the way of nature, or that no one knows why.
const lineList = (w) => (w.lines.length > 1 ? html`<p class="whyh">Line by line, as it was written</p><ol class="chain">${w.lines.slice(-12).map((l) => html`<li>${l.text}<small>${l.date} · ${l.time}</small></li>`)}</ol>${w.lines.length > 12 ? html`<p class="note">The last twelve of ${w.lines.length} lines on record.</p>` : ''}` : '');
// (what the village says of it, in one sentence: "The village says Cory brought it over the hills. That is not so.")
const saidLine = (s) => { const t = s.text.replace(/^They say /i, '').replace(/\.$/, ''); if (/^nobody knows/i.test(t)) return `${s.v || 'They'} did not know where it came from.`; return `${s.v ? `${s.v} says` : 'They say'} ${/^[A-Z][a-z]+ [a-z]/.test(t) && !/^[A-Z][a-z]+(?:'s)? (?:brought|has|had|was|is|came|took|stole|went)/.test(t) ? t[0].toLowerCase() + t.slice(1) : t}.${s.right === false ? ' That is not so.' : ''}`; };
// Who called a power's story (build 52). My valley: you. The shared valley: you, the account's generated name, or a visitor
// without an account, as the server told this page (influence.js calledBy); a press this page was not told of, "a viewer".
export function calledBy(A, c) {
  if (!A.shared) return { tag: 'You did this', why: 'You sent it, with one of your powers.' };
  let by = null; for (const id of [c.lead, ...(c.ids || [])]) { by = A.infl ? A.infl.calledBy(id) : null; if (by) break; }
  if (by === 'you') return { tag: 'You called this', why: 'You called it, with your Influence.' };
  return by ? { tag: `Called by ${by}`, why: `${by[0].toUpperCase()}${by.slice(1)} called it, with their Influence.` } : { tag: 'A viewer called this', why: 'A viewer called it, with their Influence.' };
}
export function whyBlock(A, c, open = false) {
  const w = A.read.storyWhy(A.sim, c);
  if (!w.causes.length && c.power) return html`<div class="why none"><span class="q" aria-hidden="true">?</span><span>Why? ${calledBy(A, c).why}</span></div>${open ? lineList(w) : ''}`;
  if (!w.causes.length) return html`<div class="why none${w.nature ? ' nature' : ''}"><span class="q" aria-hidden="true">?</span><span>Why? ${w.none}</span></div>${open ? html`<div class="whylines">${lineList(w)}</div>` : ''}`;
  return html`<details class="why" ${open ? raw('open') : ''}><summary><span class="q" aria-hidden="true">?</span>Why did this happen?${IC.down}</summary>
    <div class="whytale">${w.causes.map((l) => html`<p>${l.text}${l.date ? html`<small class="when">${l.date}</small>` : ''}</p>`)}${w.said ? html`<p class="said">${saidLine(w.said)}</p>` : ''}</div>
    ${open ? lineList(w) : ''}</details>`;
}
export function card(A, c) {
  return html`<article class="card story compact" data-key="${c.key}"><div class="thumbw" data-pic="${c.key}" hidden></div>
    <button class="body cardbtn" data-act="story" data-key="${c.key}"><span class="meta">${c.badge ? html`<span class="tagk">${c.badge}</span> ` : ''}${c.power ? html`<span class="tagk you">${calledBy(A, c).tag}</span> ` : ''}${meta(c)}</span><h2>${c.text}</h2></button>
    ${c.who.length || c.tale ? html`<div class="who inbody">${c.who.map(whoChip)}${c.tale ? html`<button class="who-chip place" data-act="legend" data-id="${c.tale.id}">${IC.book}It became a tale</button>` : ''}</div>` : ''}
    ${whyBlock(A, c)}</article>`;
}
const cards = new Map();                                                         // the cards last drawn, by key (what a tap opens)
export const remember = (c) => { cards.set(c.key, c); if (cards.size > 600) cards.delete(cards.keys().next().value); return c; };

// stills are found after the feed is drawn (they are read from this device's store), a few at a time
async function fillStills(A, root) {
  for (const box of $$('.thumbw[data-pic]', root).slice(0, 30)) {
    const c = cards.get(box.dataset.pic); if (!c) continue;
    const pic = await A.moments.pictureFor(c); if (!pic.still || !box.isConnected) continue;
    box.hidden = false; box.innerHTML = String(html`<button class="still mini" data-act="story" data-key="${c.key}" aria-label="Open this story. A picture of the moment."></button>`); box.firstChild.style.backgroundImage = `url(${pic.still})`;
  }
}

export function feedView(A) {
  let f = 'all', reach = 0, shownN = 30, stamp = '';
  const body = () => {
    const sim = A.sim, vs = A.read.villages(sim), v = /^v\d+$/.test(f) ? +f.slice(1) : 0, feed = A.read.feed(sim, { reach, big: f === 'big', v });
    stamp = sim.story.stamp();
    const chips = [['all', 'Everything'], ['big', 'Big moments'], ...vs.map((x) => [`v${x.id}`, x.name])];
    let n = 0; const groups = [];
    for (const g of feed.groups) { if (n >= shownN) break; const items = g.items.slice(0, shownN - n); n += items.length; groups.push({ label: g.label, items }); }
    const yrs = A.read.annals(sim), y0 = yrs[0];
    return html`${y0 ? html`<button class="card yearsbtn" data-act="annals"><span class="tx"><span class="kicker">The years</span><b>${y0.line}${y0.now ? ' (so far)' : ''}</b><span>${yrs.length > 1 ? `${yrs[1].line}${yrs.length > 2 ? ` · and ${many(yrs.length - 2, 'year')} before` : ''}` : 'Every year of the valley, one line each'}</span></span>${IC.chev}</button>` : ''}
      <div class="chips" role="group" aria-label="Filter stories">${chips.map(([k, l]) => html`<button class="chip" data-act="sfilter" data-v="${k}" aria-pressed="${f === k}">${l}</button>`)}</div>
      ${!feed.n ? html`<div class="card emptybox">${px('zzz')}<b>${f === 'all' ? 'Nothing much has happened yet' : 'Nothing like that in this stretch'}</b><span class="muted">${reach < 2 ? 'Real lives take real time. Look further back, or give them a while.' : 'Real lives take real time. Give them a while.'}</span></div>` : ''}
      ${groups.map((g) => html`<h2 class="daylabel">${g.label}</h2><div class="stack">${g.items.map((c) => card(A, remember(c)))}</div>`)}
      ${feed.n > n ? html`<div class="btnrow"><button class="btn ghost" data-act="smore">Show more (${feed.n - n} more)</button></div>` : ''}
      <div class="btnrow">${reach < 2 ? html`<button class="btn ghost" data-act="sreach" data-v="${reach + 1}">${reach === 0 ? 'Look back over this year' : 'Look back over every year'}</button>` : ''}${reach > 0 ? html`<button class="btn ghost" data-act="sreach" data-v="0">Only the last 30 days</button>` : ''}</div>
      <p class="note">${reach === 0 ? 'The last 30 days' : reach === 1 ? 'This year' : 'Every year told line by line'}: ${many(feed.n, 'story', 'stories')}.${reach === 2 && yrs.some((x) => x.sealed) ? ' Older years are kept in The years, by their names and their stories.' : ''}</p>`;
  };
  const redo = (root) => { setHtml($('#sf-body', root), body()); fillStills(A, root); };
  return {
    set: (o) => { if (o.f != null) { f = o.f; shownN = 30; } if (o.reach != null) { reach = o.reach; shownN = 30; } if (o.more) shownN += 30; redo($('#panel')); },
    render: () => html`<div class="view"><header class="vhead"><div class="ttl"><span class="kicker">${A.shared ? 'Shared valley' : 'My valley'}</span><h1 tabindex="-1">Stories</h1></div></header><div id="sf-body">${body()}</div></div>`,
    after: (root) => { fillStills(A, root); },
    // a new line was written: the feed is drawn again, unless a "Why?" is open or the reader has scrolled down
    tick: (root) => { if (A.sim.story.stamp() === stamp || $('details[open]', root) || root.scrollTop > 200 || A.W.state.skip) return; redo(root); },
    filter: (k) => { f = k; },
  };
}

// --- the years (build 48: the Annals) ----------------------------------------------------------------------------------------
// One line a year, the newest first ("Year 5: the raiding year"), each opening into that year's stories. A year two years
// gone keeps its name, what it was and its stories in words; its lines have left the living world.
export function annalsView(A) {
  return {
    render: () => {
      const yrs = A.read.annals(A.sim);
      return html`<div class="view"><header class="vhead"><button class="back" data-act="back" aria-label="Back">${IC.back}</button><div class="ttl"><span class="kicker">${A.shared ? 'Shared valley' : 'My valley'}</span><h1 tabindex="-1">The years</h1></div></header>
        <p class="sub lead">One line for every year of the valley, named for what stood out in it. Open a year for its stories.</p>
        <div class="card annals">${yrs.map((a) => html`<button class="rowlink" data-act="year" data-y="${a.y}"><span class="yr">${a.y}</span><span class="tx"><b>${a.line}${a.now ? ' (so far)' : ''}</b><span>${a.says}</span></span>${IC.chev}</button>`)}</div>
        <p class="note">${yrs.some((a) => a.sealed) ? 'A year two years gone is closed: its name, its counts and its stories are kept, and the line-by-line record of it is let go, so the valley can go on for ever.' : 'When a year is two years gone it is closed: its name, its counts and its stories are kept, and its line-by-line record is let go.'}</p></div>`;
    },
    // (a new year, or a year closed: drawn again)
    tick: (root) => { const k = A.read.annals(A.sim).map((a) => `${a.y}${a.name}${a.sealed}`).join(); if (root.__ak !== undefined && root.__ak !== k) A.redraw(); root.__ak = k; },
  };
}
const keptCard = (c) => html`<article class="card story compact kept"><div class="body"><span class="meta">${c.badge ? html`<span class="tagk">${c.badge}</span> ` : ''}${c.rel} · ${c.date}${c.where ? ` · ${c.where}` : ''}</span><h2>${c.text}</h2></div>
  ${c.who.length ? html`<div class="who inbody">${c.who.map((r) => (r.id ? whoChip(r) : html`<span class="who-chip">${r.name}</span>`))}</div>` : ''}
  ${c.why ? html`<div class="why none"><span class="q" aria-hidden="true">?</span><span><b>Why?</b> ${c.why}</span></div>` : ''}</article>`;
export function yearView(A, y) {
  return {
    render: () => {
      const Y = A.read.annalYear(A.sim, y); if (!Y) return html`<div class="view"><header class="vhead"><button class="back" data-act="back" aria-label="Back">${IC.back}</button><div class="ttl"><h1 tabindex="-1">Year ${y}</h1></div></header><p class="note">That year is not on record.</p></div>`;
      const n = Y.sealed ? Y.kept.length : Y.cards.length;
      return html`<div class="view"><header class="vhead"><button class="back" data-act="back" aria-label="Back">${IC.back}</button><div class="ttl"><span class="kicker">${Y.title}${Y.now ? ' · so far' : ''}</span><h1 tabindex="-1">${cap(Y.name)}</h1></div></header>
        <div class="card pad"><p class="quote">${Y.says}</p>${because('Why this name?', Y.why, Y.also.length ? `Also: ${Y.also.join('; ')}.` : '')}</div>
        <section class="sect"><h2>${Y.sealed ? 'Its stories' : Y.now ? 'Its stories so far' : 'Its stories'} <span class="muted small">${many(n, 'story', 'stories')}</span></h2>
        ${n ? html`<div class="stack">${Y.sealed ? Y.kept.map(keptCard) : Y.cards.slice(0, 40).map((c) => card(A, remember(c)))}</div>` : html`<div class="card emptybox">${px('zzz')}<b>Nothing worth telling</b></div>`}</section>
        <p class="note">${Y.sealed ? `Year ${y} is closed. What is kept of it is its name, its counts and the ${many(n, 'story', 'stories')} that mattered most, as they were told when it closed; its line-by-line record has been let go.` : Y.now ? 'This year is still going on: its name may change before it ends.' : `Year ${y} is still told line by line. When it is two years gone it will be closed and kept as it reads now.`}${!Y.sealed && Y.cards.length > 40 ? ` The forty that mattered most of ${Y.cards.length}.` : ''}</p></div>`;
    },
    after: (root) => { fillStills(A, root); },
  };
}

// --- one story ----------------------------------------------------------------------------------------------------------------
let detail = null;                                                               // the story page that is open: { c, draw }
function snapshot(c, pic, busy) {
  if (busy) return html`<div class="nostill" aria-busy="true"><b>Looking for the moment…</b><span>${busy}</span></div>`;
  if (!pic) return html`<div class="nostill sk" aria-busy="true"><b>&nbsp;</b><span>&nbsp;</span></div>`;
  const capn = `${c.where ? `${c.where}, ` : ''}${c.date}, ${c.time}`;
  if (pic.still) return html`<button class="still" id="sd-still" data-act="${pic.replay ? 'replay' : 'noop'}" data-key="${c.key}" aria-label="${pic.replay ? 'Replay this moment' : 'A picture of this moment'}. ${capn}.">${pic.replay ? html`<span class="playb" aria-hidden="true">${IC.play}Replay</span>` : ''}<span class="cap">${capn}</span></button>`;
  if (pic.replay && pic.behind) return html`<div class="nostill"><b>No picture was taken, but what lay behind it was kept</b><span>${pic.behind} It can be played again from a point saved before it happened. It comes out the same every time.</span><div class="btnrow"><button class="btn primary" data-act="replay" data-key="${c.key}">${IC.play}Replay what lay behind it</button></div></div>`;
  if (pic.replay) return html`<div class="nostill"><b>No picture was taken, but the moment was kept</b><span>It can be played again from a point saved before it happened. It comes out the same every time.</span><div class="btnrow"><button class="btn primary" data-act="replay" data-key="${c.key}">${IC.play}Replay this moment</button></div></div>`;
  return html`<div class="nostill"><b>No picture of this moment was kept</b><span>${pic.why}</span></div>`;
}
export function storyView(A, c) {
  let pic = null, busy = '';
  const drawPic = () => { const el = $('#sd-pic'); if (!el) return; setHtml(el, snapshot(c, pic, busy)); const s = $('#sd-still', el); if (s && pic && pic.still) s.style.backgroundImage = `url(${pic.still})`; };
  const find = async () => { pic = await A.moments.pictureFor(c); drawPic(); };
  const me = { c, find, busy: (t) => { busy = t; drawPic(); } };
  return {
    render: () => html`<div class="view"><header class="vhead"><button class="back" data-act="back" aria-label="Back">${IC.back}</button><div class="ttl"><span class="kicker">${c.badge || 'Story'}</span><h1 tabindex="-1" class="small-h">${meta(c)}</h1></div></header>
      <article class="card story"><div class="thumbw" id="sd-pic">${snapshot(c, pic, busy)}</div>
      <div class="body"><div class="meta">${c.date} · ${c.time}${c.where ? ` · ${c.where}` : ''}${c.power ? ` · ${calledBy(A, c).tag}` : ''}</div><h2 class="big">${c.text}</h2>
      ${c.who.length ? html`<div class="who">${c.who.map(whoChip)}</div>` : ''}</div>
      ${whyBlock(A, c, true)}</article>
      <div class="btnrow">${c.at ? html`<button class="btn ghost" data-act="showAt" data-x="${c.at.x}" data-z="${c.at.z}">${IC.pin}Show where</button>` : ''}${c.tale ? html`<button class="btn ghost" data-act="legend" data-id="${c.tale.id}">${IC.book}It became a tale</button>` : ''}<button class="btn ghost" data-act="share" data-kind="story" data-ref="${c.key}">${IC.share}Share</button></div>
      ${c.villages.length ? html`<section class="sect"><h2>Where</h2><div class="card">${c.villages.map((v) => html`<button class="rowlink" data-act="village" data-id="${v.id}"><span class="tx"><b>${v.name}</b></span>${IC.chev}</button>`)}</div></section>` : ''}
      <p class="note">A picture is kept when a moment happens in view while the valley is open on this device. Otherwise the moment can be played again from a kept point, for a few days after.</p></div>`,
    after: () => { detail = me; if (pic) drawPic(); else find(); },
    leave: () => { if (detail === me) detail = null; },
  };
}
export const openStory = (A, c) => A.push(`story:${c.key}`, storyView(A, remember(c)));
// a still was just taken: the open story's picture may be there now
export function stillTaken(A) { if (detail) detail.find(); }

// --- playing a moment again, on the picture ------------------------------------------------------------------------------------
async function replay(A, c) {
  const W = A.W, bar = $('#replaybar'), back = detail;
  if (W.state.skip) return A.toast('The valley is skipping ahead. Stop that first.');
  A.replayBusy = true; back?.busy('From the point kept before it.');
  const say = (t, pct = null) => { bar.hidden = false; setHtml(bar, html`<div class="tx"><b><i class="dot" aria-hidden="true"></i> Replay</b><span>${t}</span>${pct != null ? html`<i class="pbar" aria-hidden="true"><b style="width:${Math.round(pct * 100)}%"></b></i>` : ''}</div><button class="btn light" data-act="stopReplay">${pct != null ? 'Back to now' : 'Stop'}</button>`); };
  let went = false, line = c.text;
  const r = await A.moments.play(c, {
    said: (t) => { say(t); },
    began: (run) => { went = true; line = run.line || c.text; A.go('valley'); say(line, 0); A.drawTime(); },
    tick: (k) => { if (!went) { went = true; A.go('valley'); } say(line, Math.max(0, Math.min(1, k))); },
  });
  A.replayBusy = false; bar.hidden = true; A.drawTime();
  if (!r.ok) { back?.busy(''); A.toast(r.why || 'The moment could not be played again.'); if (back) back.find(); return; }
  A.toast('That was the real moment, played again from a point saved before it.', { label: 'Back to the story', go: () => openStory(A, c) });
}

export function install(A) {
  // (build 50: a card drawn before the valley came on again is found again by its key; one not found says so)
  const byKey = (key) => { try { return A.storyByKey(key); } catch { return null; } };
  const lost = () => A.toast('That story is no longer on record here. The valley has moved on since it was drawn.');
  A.acts.story = (el) => { const c = byKey(el.dataset.key); if (c) openStory(A, c); else lost(); };
  A.acts.sfilter = (el) => A.shownView()?.set?.({ f: el.dataset.v });
  A.acts.sreach = (el) => A.shownView()?.set?.({ reach: +el.dataset.v });
  A.acts.smore = () => A.shownView()?.set?.({ more: true });
  A.acts.replay = (el) => { const c = byKey(el.dataset.key); if (c) replay(A, c); else lost(); };
  A.acts.stopReplay = () => { A.moments.stop(); };
  A.acts.noop = () => {};
  A.acts.annals = () => A.push('annals', annalsView(A));
  A.acts.year = (el) => A.push(`year:${el.dataset.y}`, yearView(A, +el.dataset.y));
  A.acts.villageStories = (el) => { A.go('stories'); A.shownView()?.set?.({ f: `v${el.dataset.id}`, reach: 1 }); };
  A.openStory = (c) => openStory(A, c);
  // a story by its key: one drawn lately, or found in the whole record (a link to it: share.js)
  A.storyByKey = (key) => cards.get(key) || (() => { const st = A.sim.story.stories('all').stories.find((x) => x.key === key); return st ? remember(A.read.storyCard(A.sim, st)) : null; })();
  A.W.on('valley', () => { cards.clear(); detail = null; });
}
