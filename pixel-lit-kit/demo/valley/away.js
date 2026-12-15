// Emberwick, the new page: "While you were away". What the record wrote while the page was closed (or while time was
// skipped), with whom and what the viewer follows first: a death among them as a memorial card that offers somebody to
// follow next, then every story that touches them, then a line for those nothing happened to, then the rest of the
// valley's big things. It is offered as a banner and opened by a tap; it never moves on by itself.
import { $, $$, html, raw, IC, px, avatar, setHtml, cap, many } from './dom.js?b=65';
import { followBtn } from './people.js?b=65';
import { remember } from './stories.js?b=65';

// digest(A, {ms, from}): what happened since the line numbered `from` (or over the last ms), as slides. null: nothing to tell.
export function digest(A, a) {
  const sim = A.sim, S = sim.S, R = A.read, mark = a.from != null ? a.from : { t: S.t - a.ms / R.MS };
  const d = sim.story.digest(mark, { max: 5 }), all = sim.story.stories(a.from != null ? { since: a.from } : { from: S.t - a.ms / R.MS }).stories;
  const fol = A.follows.list, why = (st) => { for (const f of fol) if (R.touches(sim, st, f)) return f; return null; };
  const mine = all.map((st) => ({ st, f: why(st) })).filter((x) => x.f).sort((p, q) => (q.st.deaths || 0) - (p.st.deaths || 0) || q.st.worth - p.st.worth).slice(0, 6);
  const used = new Set(mine.map((x) => x.st.key)), slides = [];
  const died = new Set();
  for (const { st, f } of mine) {
    const c = remember(R.storyCard(sim, st)), tag = `You follow ${R.followName(sim, f) || 'them'}`;
    // a death among those followed: whoever of the story's people is dead now and is followed (or of a followed family)
    const gone = (st.who || []).find((id) => S.dead[id] && !S.dead[id].left && !died.has(id) && (st.kind === 'death' || st.deaths) && fol.some((x) => (x.kind === 'person' && +x.ref === id) || (x.kind === 'family' && x.ref === S.dead[id].family)));
    if (gone) { died.add(gone); slides.push({ type: 'mem', id: gone, c, tag }); } else slides.push({ type: 'story', c, tag });
  }
  const touched = new Set(mine.flatMap((x) => x.st.who || [])), quiet = fol.filter((f) => f.kind === 'person' && !touched.has(+f.ref) && R.alive(sim, +f.ref)).map((f) => +f.ref).slice(0, 5);
  if (fol.length && (quiet.length || !mine.length)) slides.push({ type: mine.length ? 'quiet' : 'none', quiet });
  const rest = d.heads.filter((st) => !used.has(st.key));
  for (const st of rest) slides.push({ type: 'story', c: remember(R.storyCard(sim, st)), tag: '' });
  const big = rest.length + mine.length, smaller = d.rest + d.faint;
  if (!big && !fol.length && !smaller) return null;
  const sp = R.span(a.ms);
  return { from: a.from, ms: a.ms, slides, span: sp, smaller, mine: mine.length,
    banner: mine.length ? `${mine.length} about who you follow · ${many(big, 'thing')} in ${sp}` : big ? `${many(big, 'big thing')} happened in ${sp}` : `A quiet ${sp}. ${many(smaller, 'small thing')} happened.` };
}

let R0 = null;                                                                  // the catch-up that is open: { d, i }
const pron = (p) => (p.sex === 'f' ? ['She', 'her', 'Her'] : p.sex === 'm' ? ['He', 'his', 'His'] : ['They', 'their', 'Their']);
function slide(A, d, i) {
  const sim = A.sim, R = A.read, n = d.slides.length, end = i >= n, s = d.slides[Math.min(i, n - 1)], type = end ? 'end' : s.type;
  const tag = (t) => (t ? html`<span class="tagf">${IC.check}${t}</span>` : html`<span class="tagf else">Elsewhere in the valley</span>`);
  const next = html`<button class="btn light" data-act="recapNext">${i === n - 1 ? 'Finish' : 'Next'}</button>`;
  let txt;
  if (type === 'end') { const c = R.clock(sim), now = R.happening(sim, 1);
    txt = html`<div class="end">${px('flame')}<h2>You're all caught up.</h2><p>${d.smaller ? `${many(d.smaller, 'smaller thing')} happened too. ` : ''}It's ${c.part.toLowerCase()} now${now && now.who ? html`. ${now.quote ? html`${now.quote}: “${now.text}”` : now.text}` : '.'}</p>${A.follows.list.length ? '' : html`<p>Follow someone and their news will come first next time.</p>`}
      <div class="btnrow wide">${A.follows.list.length ? html`<button class="btn glassy" data-act="recapGo" data-to="stories">All stories</button>` : html`<button class="btn glassy" data-act="recapGo" data-to="people">Find someone to follow</button>`}<button class="btn light" data-act="recapClose">Watch the valley</button></div></div>`; }
  else if (type === 'mem') { const p = R.person(sim, s.id), pr = pron(p), dth = p.death, f = p.fam || {};
    const kin = [...(f.spouses || []), ...(f.children || []), ...(f.siblings || []), f.mother, f.father].filter((k) => k && !k.dead && !k.left && R.alive(sim, k.id));
    txt = html`${tag(s.tag)}<div class="memrow">${avatar(p.colors, 'gone')}<div><h2>${p.name} has died.</h2><p>${p.sub}.</p></div></div>
      <div class="whybox"><b>How, and why</b>${dth ? dth.text : s.c.text}${dth && dth.why && dth.why.text ? html` ${dth.why.text}` : ''}</div>
      ${kin.length ? html`<div><div class="when">${pr[2]} family</div><p class="kinline">${kin.slice(0, 5).map((k, j) => html`${j ? '; ' : ''}<b>${k.name}</b>, ${pr[1]} ${k.rel}`)}.</p></div>` : ''}
      <div class="whybox soft"><b>${pr[2]} story goes on</b>${kin.length ? `Follow someone close to ${p.sex === 'f' ? 'her' : p.sex === 'm' ? 'him' : 'them'} next?` : 'The family can still be followed.'}<div class="btnrow nowrap">${kin.slice(0, 2).map((k) => html`<button class="btn glassy fbtn" data-act="follow" data-kind="person" data-ref="${k.id}" aria-pressed="${A.follows.has('person', k.id)}">${A.follows.has('person', k.id) ? IC.check : IC.plus}<span>${A.follows.has('person', k.id) ? 'Following' : 'Follow'}</span> ${k.name}</button>`)}</div><button class="btn glassy full" data-act="recapGo" data-to="tree" data-id="${p.id}">${IC.tree}See the family tree</button></div>
      <div class="btnrow"><button class="btn glassy" data-act="recapGo" data-to="person" data-id="${p.id}">${pr[2]} life</button>${next}</div>`; }
  // (build 55) a Turning: the year lived in a moment, counted from the record (realclock.js yearCounts), and why it turned then
  else if (type === 'turn') {
    txt = html`<span class="tagf">${IC.check}The Turning</span><p class="when">Year ${s.from} → Year ${s.to}</p><h2>A whole year went by.</h2><p>${s.still}</p>
      ${s.counts.length ? html`<ul class="tcounts">${s.counts.map((c) => html`<li>${c}</li>`)}</ul>` : html`<p>A quiet year: nobody was born, died, married or built.</p>`}
      <div class="whybox"><b>Why now?</b>${s.why}</div>
      <div class="btnrow">${next}</div>`; }
  else if (type === 'quiet' || type === 'none') {
    const rows = s.quiet.map((id) => R.person(sim, id)).filter((p) => p && !p.dead);
    txt = html`<span class="tagf">${IC.check}People you follow</span><h2>${type === 'none' ? 'Nothing on record about who you follow.' : 'Nothing on record about the others.'}</h2>${rows.length ? html`<p>Right now:</p><ul class="qlist">${rows.map((p) => html`<li>${avatar(p.colors, 'sm')}<span><b>${p.name}:</b> ${p.now}</span></li>`)}</ul>` : ''}
      <div class="btnrow"><button class="btn glassy" data-act="recapGo" data-to="people">Who I follow</button>${next}</div>`; }
  else { const w = R.storyWhy(sim, s.c);
    txt = html`${tag(s.tag)}<p class="when">${s.c.rel} · ${s.c.time}${s.c.where ? ` · ${s.c.where}` : ''}</p><h2>${s.c.text}</h2>${w.cause ? html`<div class="whybox"><b>Why?</b>${w.cause.text}</div>` : w.nature ? html`<div class="whybox"><b>Why?</b>${w.none}</div>` : ''}
      <div class="btnrow"><button class="btn glassy" data-act="recapGo" data-to="story" data-key="${s.c.key}">Open this story</button>${next}</div>`; }
  const pic = type === 'story' || type === 'mem';
  return html`<div class="frame ${type}"><div class="bg" id="rc-bg"></div>
    <div class="bars" aria-hidden="true">${Array.from({ length: n }, (_, k) => raw(`<i class="${k < i ? 'done' : k === i ? 'cur' : ''}"><b></b></i>`))}</div>
    <div class="rhead"><span class="avatar sm">${px('flame', 'px')}</span><div class="t"><b>${d.title || 'While you were away'}</b><span>${end ? 'All caught up' : `${i + 1} of ${n} · ${d.title ? 'one valley year' : `the last ${d.span}`}`}</span></div><button class="x" data-act="recapClose" aria-label="Close the catch-up">${IC.x}</button></div>
    ${pic ? html`<div class="shot" id="rc-shot"></div>` : ''}
    <button class="tap l" data-act="recapPrev" aria-label="Previous" ${i ? '' : raw('disabled')}></button><button class="tap r" data-act="recapNext" aria-label="Next"></button>
    <div class="txt" aria-live="polite">${txt}</div></div>`;
}
async function draw(A) {
  if (!R0) return; const el = $('#recap'), { d, i } = R0, me = R0;
  el.classList.toggle('mem', i < d.slides.length && d.slides[i].type === 'mem');
  el.innerHTML = String(slide(A, d, i));
  const s = d.slides[i]; if (!s || !s.c) return;
  const pic = await A.moments.pictureFor(s.c); if (R0 !== me || R0.i !== i) return;
  const shot = $('#rc-shot'); if (!shot) return;
  if (pic.still) { shot.innerHTML = '<div class="still flat" role="img" aria-label="A picture of the moment"></div>'; shot.firstChild.style.backgroundImage = `url(${pic.still})`; $('#rc-bg').style.backgroundImage = `url(${pic.still})`; }
  // (build 50) a moment that can be played again: the whole box opens the story, whose Replay plays it
  else if (pic.replay) shot.innerHTML = String(html`<button class="nostill flat go" data-act="recapGo" data-to="story" data-key="${s.c.key}"><b>${pic.behind ? 'No picture was taken, but what lay behind it was kept' : 'No picture was taken, but the moment was kept'}</b><span>${pic.behind ? html`${pic.behind} ` : ''}Tap to open the story and play it again.</span></button>`);
  else shot.innerHTML = String(html`<div class="nostill flat"><b>No picture of this moment was kept</b><span>${pic.why}</span></div>`);
}
export function open(A, d) {
  if (R0) return; R0 = { d, i: 0, back: document.activeElement };
  const el = $('#recap'); el.classList.add('on');
  A.openLayer('recap', () => { el.classList.remove('on', 'mem'); el.innerHTML = ''; const b = R0 && R0.back; R0 = null; A.awayDone(); try { b?.focus?.({ preventScroll: true }); } catch { /* gone */ } });
  A.show(); draw(A); el.focus({ preventScroll: true });
}
const close = (A) => A.closeLayer('recap');

export function install(A) {
  const el = $('#recap');
  A.acts.recapNext = () => { if (!R0) return; if (R0.i >= R0.d.slides.length) return close(A); R0.i++; draw(A); };
  A.acts.recapPrev = () => { if (!R0 || !R0.i) return; R0.i--; draw(A); };
  A.acts.recapClose = () => close(A);
  A.acts.recapGo = (e) => {
    const to = e.dataset.to, id = +e.dataset.id, key = e.dataset.key; close(A);
    if (to === 'stories' || to === 'people') A.go(to);
    else if (to === 'person') A.acts.person({ dataset: { id } });
    else if (to === 'tree') A.acts.tree({ dataset: { id } });
    else if (to === 'story') A.acts.story({ dataset: { key } });
  };
  el.addEventListener('keydown', (e) => { A.trap(el, e); if (e.key === 'ArrowRight') A.acts.recapNext(); else if (e.key === 'ArrowLeft') A.acts.recapPrev(); });
}
