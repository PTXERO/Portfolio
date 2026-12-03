// Emberwick Saga: the page around the picture. Chronicle with causes, people and
// their minds, legends as told versus as they happened, history, and the powers.
import { DAY, SEASON, YEAR, ADULT, WALKS } from './sim.js';
import { SEASONS, WATER, SHALLOW, SAND, ROCK } from './world.js';

const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); for (const k of kids) e.append(k); return e; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const VCOL = ['#c9453d', '#4b80c2', '#e2a232', '#4f7d44', '#8b60b2', '#c9762e'];
const THOUGHT = { grief: 'Grieving', hungry: 'Went hungry', hurt: 'In pain', child: 'A new child', wed: 'Newly wed', feast: 'Feasted with everyone', tale: 'Heard a good tale', honoured: 'Honoured in a tale', accused: 'Accused of theft', shamed: 'Shamed', 'burnt out': 'Lost their home to fire', unburied: 'A body left unburied', gift: 'Fed by neighbours', victor: 'Killed a wolf', recovered: 'Over the fever', tended: 'Was cared for', expecting: 'Expecting a child', alone: 'Had time alone', bright: 'A bright day', hunt: 'A good hunt' };
const TOOLS = [['rain', 'Rain', 'Breaks a drought, puts out fires, swells the crops.'], ['lightning', 'Lightning', 'Strikes where you point. Trees and roofs burn.'], ['wolves', 'Wolves', 'A hungry pack appears.'], ['stranger', 'Stranger', 'Someone walks out of the wild.'], ['bounty', 'Bounty', 'Rich soil, heavy bushes, tall grain.'], ['star', 'Falling star', 'Sky-iron lands where you point.']];

export function createPanel(ctx) {
  const { el, state, select, focusOn, setTool, canvas } = ctx;
  const S = () => ctx.sim.S, sim = () => ctx.sim;
  const ui = { tab: 'chronicle', open: 0, major: false, key: '', village: 0, vision: null, lastVision: null, big: false, note: '' };
  const when = (t) => sim().calendar(t).label, vOf = (id) => S().villages.find((v) => v.id === id);
  const pLink = (id, text) => { const p = sim().person(id); return p ? `<button class="link${p.dead ? ' dead' : ''}" data-p="${id}">${esc(text ?? p.name)}</button>` : esc(text ?? '?'); };
  const linkNames = (e) => { let t = esc(e.text); for (const id of e.who) { const p = sim().person(id); if (p && t.includes(p.name)) t = t.replace(p.name, `<button class="link${p.dead ? ' dead' : ''}" data-p="${id}">${esc(p.name)}</button>`); } return t; };

  // --- frame of the panel ---------------------------------------------------------
  const clock = h('output', { className: 'clock' }), date = h('span', { className: 'day' }), sky = h('span', { className: 'sky' }), pop = h('span', { className: 'pop' });
  const speeds = h('div', { className: 'segmented', role: 'group', ariaLabel: 'Speed' }, ...[[0, 'Pause'], [1, '1×'], [4, '4×'], [16, '16×'], [64, '64×'], [256, '256×']].map(([rate, label]) => { const b = h('button', { type: 'button', textContent: label }); b.dataset.rate = rate; b.onclick = () => { if (rate) state.was = rate; state.rate = rate; update(true); }; return b; }));
  const tabs = h('div', { className: 'tabs', role: 'tablist' }, ...[['chronicle', 'Chronicle'], ['people', 'People'], ['legends', 'Legends'], ['history', 'History'], ['powers', 'Powers']].map(([k, label]) => { const b = h('button', { type: 'button', textContent: label, role: 'tab' }); b.dataset.tab = k; b.onclick = () => show(k); return b; }));
  const body = h('div', { className: 'body' });
  el.append(h('section', { className: 'top' }, h('div', { className: 'when' }, clock, h('div', {}, date, sky), pop), speeds), tabs, body);
  // map and tools sit over the picture
  const map = h('canvas', { className: 'map', width: 176, height: 176, title: 'The whole land. Click to go there.' });
  const mk = (label, fn, title = '') => { const b = h('button', { type: 'button', textContent: label, title }); b.onclick = fn; return b; };
  const hide = mk('Hide panel', () => { hide.textContent = document.body.classList.toggle('saga-bare') ? 'Show panel' : 'Hide panel'; });
  const full = mk('Fullscreen', () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())?.catch?.(() => ctx.say('Fullscreen is not allowed here. Try F11.')); });
  document.addEventListener('fullscreenchange', () => { full.textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen'; });
  const bigBtn = mk('Map', () => { ui.big = !ui.big; map.classList.toggle('big', ui.big); const n = ui.big ? Math.min(720, innerWidth - 40, innerHeight - 120) : 176; map.width = map.height = n; drawMap(); }, 'Show the whole land');
  canvas.parentElement.append(map, h('div', { className: 'tools' }, mk('−', () => ctx.zoomBy(-1), 'Zoom out'), mk('+', () => ctx.zoomBy(1), 'Zoom in'), bigBtn, hide, full));
  map.addEventListener('click', (e) => { const r = map.getBoundingClientRect(), N = S().N; focusOn((e.clientX - r.left) / r.width * N, (e.clientY - r.top) / r.height * N); });

  // --- map --------------------------------------------------------------------------
  let base = null, baseAt = -1;
  function drawMap() {
    const st = S(), N = st.N, L = st.land, c = map.getContext('2d'), k = map.width / N;
    if (!base || baseAt !== Math.floor(st.t / 12) || base.owner !== st) {
      base = base && base.width === N ? base : Object.assign(document.createElement('canvas'), { width: N, height: N }); base.owner = st; baseAt = Math.floor(st.t / 12);
      const img = base.getContext('2d').createImageData(N, N), d = img.data, winter = Math.floor((st.t % YEAR) / SEASON) === 3, tree = new Uint8Array(N * N);
      for (const t of st.trees) if (t.age >= 10) tree[Math.floor(t.z) * N + Math.floor(t.x)] = 1;
      for (let i = 0; i < N * N; i++) {
        const kind = L.kind[i]; let r, g, b;
        if (kind === WATER) [r, g, b] = [34, 78, 110]; else if (kind === SHALLOW) [r, g, b] = [62, 122, 140]; else if (kind === SAND) [r, g, b] = [176, 152, 106]; else if (kind === ROCK) [r, g, b] = [112, 110, 116];
        else { const f = L.fert[i] / 255; [r, g, b] = winter ? [150 + f * 30, 160 + f * 30, 165 + f * 20] : [70 - f * 20, 112 + f * 30, 60]; if (tree[i]) [r, g, b] = winter ? [70, 92, 84] : [34, 74, 44]; if (L.burnt[i] > 40) [r, g, b] = [40, 36, 34]; if (L.wear[i] > 50) [r, g, b] = [134, 108, 76]; if (L.occ[i] < -1) [r, g, b] = [150, 126, 64]; if (L.occ[i] > 0) [r, g, b] = [200, 180, 150]; }
        d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = 255;
      }
      base.getContext('2d').putImageData(img, 0, 0);
    }
    c.imageSmoothingEnabled = false; c.drawImage(base, 0, 0, map.width, map.height);
    for (const f of st.fires) { c.fillStyle = '#ff7a2a'; c.fillRect(f.x * k - 1, f.z * k - 1, 3, 3); }
    for (const a of st.animals) if (a.type === 'wolf') { c.fillStyle = '#e5484d'; c.fillRect(a.x * k - 1, a.z * k - 1, 2, 2); }
    for (const p of st.people) { if (p.age < WALKS) continue; const v = vOf(p.village); c.fillStyle = p.id === state.sel ? '#fff' : VCOL[v ? v.color : 0]; c.fillRect(p.x * k - 1, p.z * k - 1, p.id === state.sel ? 3 : 2, p.id === state.sel ? 3 : 2); }
    c.font = `${ui.big ? 12 : 9}px ui-monospace,Menlo,Consolas,monospace`; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = 'rgba(8,10,14,.85)';
    const label = (text, x, z, color) => { c.strokeText(text, x * k, z * k); c.fillStyle = color; c.fillText(text, x * k, z * k); };
    if (ui.big) for (const pl of st.places) label(pl.name, pl.x, pl.z - 1, '#c8d0d4');
    for (const v of st.villages) if (v.pop > 0 || ui.big) label(v.pop > 0 ? v.name : `${v.name} (abandoned)`, v.x, v.z - 3, v.pop > 0 ? '#ffd9a0' : '#8a8f96');
    const f = window.saga.stage.focus; c.strokeStyle = '#fff'; c.lineWidth = 1; c.strokeRect((f.x + N / 2) * k - 9 * k, (f.z + N / 2) * k - 7 * k, 18 * k, 14 * k);
  }

  // --- tabs -----------------------------------------------------------------------
  function eventLi(e, depth = 0, cls = '') { const v = vOf(e.v); return `<li class="ev w${Math.min(5, e.w)} ${cls}" data-e="${e.id}" style="--d:${depth}"><time>${when(e.t)}</time>${v ? `<i style="background:${VCOL[v.color]}"></i>` : ''}<span>${linkNames(e)}</span>${e.because.length && !depth ? '<b class="why">why?</b>' : ''}</li>`; }
  function chronicle() {
    const st = S(), min = ui.major ? 3 : 2, list = []; for (let i = st.events.length - 1; i >= 0 && list.length < 70; i--) if (st.events[i].w >= min || st.events[i].id === ui.open) list.push(st.events[i]);
    let out = `<div class="row"><label class="check"><input type="checkbox" data-act="major" ${ui.major ? 'checked' : ''}>Only the great events</label><span class="hint">Click an event to see why it happened.</span></div><ol class="chron">`;
    for (const e of list) { out += eventLi(e, 0, e.id === ui.open ? 'open' : ''); if (e.id === ui.open) { const chain = sim().why(e.id).slice(1); out += chain.length ? chain.map(([c, d]) => eventLi(c, d, 'cause')).join('') : '<li class="ev cause" style="--d:1"><span>No cause on record: it simply happened.</span></li>'; } }
    return out + '</ol>';
  }
  const bar = (label, v, bad = 0.25) => `<div class="need"><span>${label}</span><b><i class="${v < bad ? 'low' : ''}" style="width:${Math.round(Math.max(0, Math.min(1, v)) * 100)}%"></i></b></div>`;
  function card(p) {
    const st = S(), v = vOf(p.village), mother = sim().person(p.mother), father = sim().person(p.father), spouse = sim().person(p.spouse), cal = (t) => when(t);
    const fam = [mother || father ? `Child of ${[mother, father].filter(Boolean).map((q) => pLink(q.id)).join(' and ')}` : '', spouse ? `${p.dead ? 'Was wed' : 'Wed'} to ${pLink(spouse.id)}` : '', p.kids.length ? `Children: ${p.kids.map((id) => pLink(id)).join(', ')}` : ''].filter(Boolean).map((x) => `<p class="fam">${x}.</p>`).join('');
    const bio = st.events.filter((e) => e.who.includes(p.id)).slice(-14).reverse().map((e) => eventLi(e)).join('');
    if (p.dead) return `<div class="card"><header><div><strong>${esc(p.name)} ${esc(p.family)}${p.epithet ? ` <em>${esc(p.epithet)}</em>` : ''}</strong><span>${p.left ? 'Left' : 'Died'} ${cal(p.died)} · ${Math.floor(p.age)} seasons · ${esc(p.role || '')}</span></div></header><p>${p.left ? 'Walked away and was not seen again.' : `Died ${esc(p.cause)}.`}${p.grave ? ' Buried in ' + esc(v?.name ?? '') + '.' : ''}</p>${fam}<h3>A life</h3><ol class="chron">${bio}</ol></div>`;
    const mood = sim().moodOf(p), thoughts = p.th.slice().sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).map((t) => `<li class="${t[1] < 0 ? 'neg' : 'pos'}"${t[3] ? ` data-e="${t[3]}"` : ''}><span>${THOUGHT[t[0]] ?? (t[0] === 'meal' ? (t[1] > 0 ? 'Ate well' : 'Plain food') : t[0])}</span><b>${t[1] > 0 ? '+' : ''}${Math.round(t[1] * 100)}</b></li>`).join('');
    const skills = Object.entries(p.skill).sort((a, b) => b[1] - a[1]).slice(0, 4).filter((x) => x[1] >= 1).map(([k, x]) => `${k} ${x.toFixed(1)}`).join(' · ');
    const bodyBits = [...p.wounds.map((w) => `wounded ${w.part}`), ...p.marks.map((m) => `scarred ${m}`), p.sick ? 'feverish' : '', p.preg ? 'with child' : '', p.coat > 0 ? 'has a winter coat' : ''].filter(Boolean).join(', ');
    const rel = Object.entries(p.rel).map(([id, r]) => [sim().person(+id), r.a]).filter((x) => x[0] && !x[0].dead).sort((a, b) => b[1] - a[1]);
    const relLi = ([q, a]) => `<li>${pLink(q.id)}<span>${a > 0.6 ? 'dear to them' : a > 0.3 ? 'friend' : a > 0.08 ? 'gets along' : a > -0.2 ? 'neutral' : a > -0.5 ? 'dislikes' : 'enemy'}</span></li>`;
    const rumour = st.rumours.find((r) => r.open && r.about === p.id);
    return `<div class="card"><header><div><strong>${esc(p.name)} ${esc(p.family)}${p.epithet ? ` <em>${esc(p.epithet)}</em>` : ''}</strong><span>${esc(p.role || 'Villager')} of <button class="link" data-v="${v?.id}">${esc(v?.name ?? '?')}</button> · ${Math.floor(p.age)} seasons${v && v.head === p.id ? ' · head of the village' : ''}</span></div><i style="background:${mood > 0.6 ? '#7fd15a' : mood > 0.35 ? '#e2b93b' : '#e5484d'}"></i></header>
      <blockquote>${esc(p.say || '…')}</blockquote>
      ${rumour ? `<p class="warn">The village believes ${esc(p.name)} is a thief. ${rumour.truth === p.id ? 'They are right.' : `They are wrong: it was ${pLink(rumour.truth)}.`}</p>` : ''}
      <div class="needs">${bar('Mood', mood, 0.3)}${bar('Fed', p.need.food)}${bar('Rested', p.need.rest)}${bar('Warm', p.need.warm)}${bar('Company', p.need.social)}${bar('Joy', p.need.joy)}</div>
      <h3>On their mind</h3><ul class="thoughts">${thoughts || '<li><span>Nothing in particular.</span></li>'}</ul>
      <h3>What they weighed</h3><ul class="weigh">${p.why.map(([l, s], i) => `<li class="${i ? '' : 'pick'}"><span>${esc(l)}</span><b><i style="width:${Math.round(Math.max(0, Math.min(1, s / 1.6)) * 100)}%"></i></b></li>`).join('')}</ul>
      ${skills ? `<p class="fam">Skills: ${skills}.</p>` : ''}${bodyBits ? `<p class="fam">Body: ${bodyBits}.</p>` : ''}${fam}
      <div class="cols"><div><h3>Closest</h3><ul>${rel.slice(0, 3).map(relLi).join('')}</ul></div><div><h3>Coolest</h3><ul>${rel.slice(-2).reverse().map(relLi).join('')}</ul></div></div>
      <h3>Their life so far</h3><ol class="chron">${bio}</ol></div>`;
  }
  function people() {
    const st = S(), sel = state.sel && sim().person(state.sel);
    if (sel) return `<div class="row"><button data-act="back">← Everyone</button><label class="check"><input type="checkbox" data-act="follow" ${state.follow ? 'checked' : ''}${sel.dead ? ' disabled' : ''}>Camera follows</label></div>${card(sel)}`;
    let out = '';
    for (const v of st.villages) {
      if (!v.pop) continue; const folk = st.people.filter((p) => p.village === v.id), fams = {}; for (const p of folk) (fams[p.family] || (fams[p.family] = [])).push(p);
      out += `<h3><i class="dot" style="background:${VCOL[v.color]}"></i><button class="link" data-v="${v.id}">${esc(v.name)}</button> · ${v.pop}</h3>`;
      for (const f of Object.keys(fams).sort((a, b) => fams[b].length - fams[a].length || (a < b ? -1 : 1))) out += `<div class="fam-row"><span>${esc(f)}</span>${fams[f].sort((a, b) => b.age - a.age).map((p) => `<button data-p="${p.id}" class="${p.age < ADULT ? 'kid' : ''}${p.asleep ? ' asleep' : ''}">${esc(p.name)}${p.epithet ? ' ★' : ''}</button>`).join('')}</div>`;
    }
    const dead = Object.values(st.dead).sort((a, b) => b.died - a.died).slice(0, 24);
    if (dead.length) out += `<h3>The dead and gone · ${Object.keys(st.dead).length}</h3><div class="fam-row">${dead.map((p) => `<button data-p="${p.id}" class="dead">${esc(p.name)}</button>`).join('')}</div>`;
    return out;
  }
  function legends() {
    const st = S(); let out = '<p class="hint">What happened is fixed. What each village says happened is not: every telling can change it, until someone carves it in stone.</p>';
    for (const t of st.tales.slice().reverse().slice(0, 30)) {
      const vers = Object.entries(t.by).map(([vid, ver]) => { const v = vOf(+vid); if (!v) return ''; const text = sim().taleText(t, ver), same = text === sim().taleText(t); return `<div class="ver"><span><i class="dot" style="background:${VCOL[v.color]}"></i>${esc(v.name)} · told ${ver.told}×${ver.fixed ? ' · <b>carved in stone</b>' : ''}</span><p class="${same ? '' : 'drift'}">${same ? 'tells it true' : '“' + esc(text) + '”'}</p>${ver.log.map((l) => `<small>${when(l[0])}: ${esc(l[1])} ${l[2].startsWith('heard') ? esc(l[2]) : 'changed it'}</small>`).join('')}</div>`; }).join('');
      out += `<article class="tale" data-e="${t.ev}"><time>${when(t.t)}</time><p class="truth">${esc(sim().taleText(t))}</p>${vers}</article>`;
    }
    out += '<h3>Customs and beliefs</h3>';
    for (const v of st.villages) if (v.pop && v.customs.length) out += `<div class="ver"><span><i class="dot" style="background:${VCOL[v.color]}"></i>${esc(v.name)}</span>${v.customs.map((c) => `<p>${esc(c.text)}</p>`).join('')}</div>`;
    const rum = st.rumours.slice(-6).reverse(); if (rum.length) out += '<h3>Rumours</h3>' + rum.map((r) => `<p class="${r.about === r.truth ? '' : 'warn'}">${esc(vOf(r.v)?.name)} ${r.open ? 'believes' : 'believed'} ${pLink(r.about)} a thief. ${r.about === r.truth ? 'True.' : `False: it was ${pLink(r.truth)}.${r.open ? '' : ' The truth came out.'}`}</p>`).join('');
    if (st.places.length) out += '<h3>Named places</h3><div class="fam-row">' + st.places.map((p) => `<button data-go="${p.x},${p.z}">${esc(p.name)}</button>`).join('') + '</div>';
    return out;
  }
  function history() {
    const st = S(), byYear = {}; for (const e of st.events) if (e.w >= 4) (byYear[sim().calendar(e.t).year] || (byYear[sim().calendar(e.t).year] = [])).push(e);
    let out = `<canvas class="graph" width="340" height="90"></canvas><p class="hint">People alive, by village.</p>`;
    for (const v of st.villages) { const head = sim().person(v.head); out += `<div class="ver"><span><i class="dot" style="background:${VCOL[v.color]}"></i><button class="link" data-v="${v.id}">${esc(v.name)}</button> · ${v.pop ? v.pop + ' souls' : 'abandoned'} · founded ${when(v.founded)}</span><p>${v.pop && head ? `Looks to ${pLink(head.id)}. ` : ''}${v.pop ? `Food for ${sim().foodDays(v).toFixed(0)} days. ${Object.entries(v.has).filter((x) => x[1] > 0 && x[0] !== 'hearth').map(([k, n]) => (n > 1 ? `${n} ${k}s` : k)).join(', ')}.` : ''}</p>${st.villages.filter((u) => u.id !== v.id && u.pop && v.pop).map((u) => { const r = v.rel[u.id] ?? 0; return `<small>${esc(u.name)}: ${r > 0.4 ? 'close friends' : r > 0.1 ? 'on good terms' : r > -0.2 ? 'wary' : r > -0.5 ? 'bitter' : 'feuding'}</small>`; }).join('')}</div>`; }
    out += '<h3>The years</h3>'; for (const y of Object.keys(byYear).sort((a, b) => b - a)) out += `<h4>Year ${y}</h4><ol class="chron">${byYear[y].map((e) => eventLi(e)).join('')}</ol>`;
    return out;
  }
  function drawGraph() {
    const g = body.querySelector('.graph'); if (!g) return; const c = g.getContext('2d'), hist = S().hist, n = hist.length; c.clearRect(0, 0, g.width, g.height); if (n < 2) return;
    const max = Math.max(10, ...hist.map((r) => r[1])), vs = S().villages; c.lineWidth = 1.5;
    const line = (get, color) => { c.strokeStyle = color; c.beginPath(); hist.forEach((r, i) => { const x = i / (n - 1) * g.width, y = g.height - 2 - (get(r) || 0) / max * (g.height - 6); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); };
    vs.forEach((v, i) => line((r) => r[2 + i], VCOL[v.color])); line((r) => r[1], '#d5dde0');
  }
  function powers() {
    const st = S(), v = ui.vision; let out = '<p class="hint">You are not their ruler. You are weather. Pick a power, then click on the land. Watch what they decide it meant.</p><div class="tools-grid">';
    for (const [k, label, tip] of TOOLS) out += `<button data-tool="${k}" aria-pressed="${state.tool === k}" title="${tip}">${label}</button>`;
    out += `</div>${ui.note ? `<p class="note">${esc(ui.note)}</p>` : ''}<h3>The loom</h3><p class="hint">Run the world a year ahead in secret. Nothing here is chance: unless you interfere, this is exactly what will happen.</p><div class="row"><button data-act="foresee" ${v?.running ? 'disabled' : ''}>${v?.running ? `Weaving… ${Math.round(v.progress * 100)}%` : 'Foresee the year ahead'}</button></div>`;
    if (v && !v.running) {
      out += `<div class="vision"><p>From ${when(v.from)}: <b>${v.pop0}</b> people become <b>${v.pop1}</b>. ${v.births} born, ${v.deaths} dead.</p><ol class="chron">${v.events.map((e) => `<li class="ev w${e.w} ${v.changed?.fresh.has(e.text) ? 'fresh' : ''}"><time>${when(e.t)}</time><span>${esc(e.text)}</span></li>`).join('') || '<li class="ev"><span>A quiet year.</span></li>'}</ol>`;
      if (v.changed) out += `<p class="note">Since your last vision you changed the future: ${v.changed.fresh.size} new thing${v.changed.fresh.size === 1 ? '' : 's'} will happen (marked), and ${v.changed.gone.length} will no longer happen.</p>${v.changed.gone.length ? `<ol class="chron">${v.changed.gone.map((t) => `<li class="ev gone"><span>${esc(t)}</span></li>`).join('')}</ol>` : ''}`;
      out += '</div>';
    }
    out += `<h3>Turn back the years</h3><p class="hint">Return to the start of an earlier year and let it run again. It will go the same way unless you act.</p><div class="fam-row">${state.snaps.map((s, i) => `<button data-snap="${i}">${esc(s.label)} · ${s.pop}</button>`).join('') || '<span class="hint">A marker is kept at each new year.</span>'}</div>`;
    out += `<h3>Worlds</h3><div class="row"><button data-act="save">Save</button><button data-act="load">Load</button><button data-act="export">Download</button></div><div class="row"><label>Seed <input type="number" class="seed" value="${st.seed}" min="1" max="99999"></label><button data-act="new">New world</button></div><p class="hint">World ${st.seed} · ${st.events.length} events remembered · ${st.gods} acts of god.</p>`;
    return out;
  }
  const RENDER = { chronicle, people, legends, history, powers };

  // --- the loom: run a copy of the world ahead ------------------------------------------
  function foresee() {
    const f = sim().fork(), from = f.S.t, lastId = f.S.next, pop0 = f.S.people.length, dead0 = Object.keys(f.S.dead).length, v = ui.vision = { running: true, progress: 0, from };
    const slice = () => {
      const t0 = performance.now(); while (f.S.t < from + YEAR && performance.now() - t0 < 12) f.step(2);
      v.progress = (f.S.t - from) / YEAR;
      if (f.S.t < from + YEAR) { update(true); return requestAnimationFrame(slice); }
      const evs = f.S.events.filter((e) => e.id >= lastId && e.w >= 3).map((e) => ({ t: e.t, text: e.text, w: e.w }));
      Object.assign(v, { running: false, events: evs, pop0, pop1: f.S.people.length, births: f.S.events.filter((e) => e.id >= lastId && e.type === 'birth').length, deaths: Object.keys(f.S.dead).length - dead0 });
      const prev = ui.lastVision; if (prev && prev.acted && from < prev.from + YEAR) { const until = prev.from + YEAR, mine = new Set(evs.filter((e) => e.t < until).map((e) => e.text)), theirs = new Set(prev.events.filter((e) => e.t >= from).map((e) => e.text)); v.changed = { fresh: new Set([...mine].filter((t) => !theirs.has(t))), gone: [...theirs].filter((t) => !mine.has(t)) }; }
      ui.lastVision = v; update(true);
    };
    slice();
  }

  // --- wiring -----------------------------------------------------------------------
  function show(tab) { ui.tab = tab; update(true); }
  function update(force = false) {
    const st = S(), cal = sim().calendar(), hh = Math.floor(cal.hour), mm = Math.floor((cal.hour % 1) * 6) * 10;
    clock.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`; date.textContent = `Year ${cal.year} · ${SEASONS[cal.season]} ${cal.dos}`;
    sky.textContent = ` · ${{ clear: 'clear', rain: 'rain', storm: 'storm', snow: 'snow' }[st.weather.kind]}, ${Math.round(st.weather.temp)}°${st.weather.dry >= 5 ? ' · drought' : ''}`; pop.textContent = `${st.people.length} alive`;
    for (const b of speeds.children) b.setAttribute('aria-pressed', String(+b.dataset.rate === state.rate));
    for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.tab === ui.tab));
    const sel = state.sel && sim().person(state.sel), key = [ui.tab, st.events.length, state.sel, ui.open, ui.major, state.tool, ui.vision?.running ? ui.vision.progress : ui.vision?.from, state.snaps.length, ui.note, ui.tab === 'people' ? (sel ? Math.floor(st.t * 4) + (sel.task?.k || '') : Math.floor(st.t / 6)) : ui.tab === 'history' ? Math.floor(st.t / 24) : 0, state.follow].join('|');
    if (force || key !== ui.key) { ui.key = key; const top = el.scrollTop; body.innerHTML = RENDER[ui.tab](); if (ui.tab === 'history') drawGraph(); el.scrollTop = top; }
    if (force || (window.saga.frames = (window.saga.frames || 0) + 1) % 4 === 0) drawMap();
  }
  body.addEventListener('click', (e) => {
    const t = e.target.closest('[data-p],[data-e],[data-v],[data-go],[data-act],[data-tool],[data-snap]'); if (!t) return; const d = t.dataset;
    if (d.p) return select(+d.p);
    if (d.v) { const v = vOf(+d.v); if (v) focusOn(v.x, v.z); return; }
    if (d.go) { const [x, z] = d.go.split(',').map(Number); return focusOn(x, z); }
    if (d.tool) return setTool(state.tool === d.tool ? null : d.tool);
    if (d.snap) { const s = state.snaps[+d.snap]; state.snaps.length = +d.snap + 1; ctx.bind(ctx.createSim({ state: s.data })); ui.vision = ui.lastVision = null; ui.note = `Returned to ${s.label}.`; return update(true); }
    if (d.e) { const ev = S().events.find((x) => x.id === +d.e); if (ui.tab !== 'chronicle') { ui.tab = 'chronicle'; ui.open = +d.e; } else ui.open = ui.open === +d.e ? 0 : +d.e; if (ev && ev.x != null) focusOn(ev.x, ev.z); return update(true); }
    if (d.act === 'major') ui.major = t.checked; else if (d.act === 'back') { state.sel = 0; state.follow = false; } else if (d.act === 'follow') state.follow = t.checked;
    else if (d.act === 'foresee') foresee();
    else if (d.act === 'save') { try { localStorage.setItem('emberwick-saga', sim().save()); ui.note = `Saved at ${when(S().t)}.`; } catch { ui.note = 'This browser would not store the save. Use Download instead.'; } }
    else if (d.act === 'load') { let data = null; try { data = localStorage.getItem('emberwick-saga'); } catch { /* blocked */ } if (data) { ctx.bind(ctx.createSim({ state: data })); state.snaps.length = 0; ui.vision = ui.lastVision = null; ui.note = `Loaded: ${when(S().t)}.`; } else ui.note = 'No saved world found in this browser.'; }
    else if (d.act === 'export') { const a = h('a', { href: URL.createObjectURL(new Blob([sim().save()], { type: 'application/json' })), download: `emberwick-saga-${S().seed}-year${sim().calendar().year}.json` }); a.click(); URL.revokeObjectURL(a.href); }
    else if (d.act === 'new') { const seed = Math.max(1, +body.querySelector('.seed').value || 1); ctx.bind(ctx.createSim({ seed })); state.snaps.length = 0; state.sel = 0; ui.vision = ui.lastVision = null; const v = S().villages[0]; focusOn(v.x, v.z); ui.note = `A new world: seed ${seed}.`; }
    update(true);
  });
  // A power was used: note it, and remember that any earlier vision is now out of date.
  function acted(tool, ev) { const e = S().events.find((x) => x.id === ev); ui.note = e ? e.text : 'Nothing happened there.'; if (ui.lastVision) ui.lastVision.acted = true; update(true); }
  update(true);
  return { update, show, acted, ui, foresee };
}
