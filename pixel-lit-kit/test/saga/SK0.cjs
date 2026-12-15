// SK0: sickness with real causes and real spread (build 22), checked from outside the page. Standalone:
//   node test/saga/SK0.cjs            (about two minutes)
// 1. Determinism: the same world however it is stepped; sim.save() then createSim({ state }), and sim.fork(), go on
//    byte-identical to the world itself mid-incubation, mid-outbreak and mid-chill; no draw on the sim's dice (S.rng)
//    in the hour's exposure, in drinking, filling, pouring, meals, talk, tending, carrying the dead or wading; and doses
//    that add up exactly (1e-5 credited 100 times is 1e-3, not 0.0009999999); tending eases a fever once a day.
// 2. Migration: a build-19 save (test/saga/fixtures/s13_b19.save.gz) loads with every old fever made a case, the
//    village's 'fever' condition become 'sick', and migrating twice gives the same world; an old wound fever of one who
//    took that wound becomes wound-rot with the wound as its cause, and the same fever in one who took no wound there
//    (a housemate it passed to) does not; build-21 saves (the scene fixtures, and any build-19 saves kept by the bench
//    in SAGA_OLD_SAVES) load and live on.
// 3. No case without a cause, and every chain true, on three worlds over weeks: each dose that took came from something
//    carrying it at that moment (a person infectious then, a body that carried it, water fouled by a thing that is there,
//    a stranger's or a trader's coming); each first fever's Chronicle entry carries d.src and a true d.why; generations
//    count up from the source; the Chronicle's 'because' walks only real entries, at most three.
// 4. WHY-1: whoever chooses to lie abed has, as their reason, the illness they have.
// 5. Budget: the sickness code's own time is under 2% of the step on quiet days and under 4% with an outbreak open (a
//    share, timed inside this run; the paired per-person-day comparison with build 21 is the CPU harness's, O31).
// Saves are compared as sim.save() text (O24.9), never JSON.stringify(S).
const path = require('path'), fs = require('fs'), zlib = require('zlib'), { pathToFileURL } = require('url');
(async () => {
  const T0 = Date.now(), ROOT = path.join(__dirname, '../..'), DIR = path.resolve(process.env.SAGA_DIR || path.join(ROOT, 'demo/saga'));
  const B = await import(pathToFileURL(path.join(ROOT, 'tools/saga-bench.mjs')).href);
  const M = await B.loadSim(DIR), { createSim, MS } = M, DAYMS = 24 * MS;
  const { ILL } = await import(pathToFileURL(path.join(DIR, 'sick.js')).href);
  const gz = (f) => zlib.gunzipSync(fs.readFileSync(f)).toString('utf8');
  const FIX = path.join(ROOT, 'test/scenes/fixtures'), OLD = path.join(__dirname, 'fixtures/s13_b19.save.gz');
  let fails = 0; const results = [];
  const check = (name, ok, extra = '') => { results.push([name, !!ok]); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' · ' + extra : ''}`); if (!ok) fails++; };
  const lap = (t) => `${((Date.now() - t) / 1000).toFixed(1)} s`;
  const to = (w, goal) => { if (goal > w.S.ms) w.stepMs(goal - w.S.ms); };
  const hours = (w, n) => { const end = w.S.ms + n * MS; while (w.S.ms < end) w.stepMs(Math.min(MS, end - w.S.ms)); };
  const same = (a, b) => { const x = B.stateHash(a), y = B.stateHash(b); return x.save === y.save && x.text === y.text; };
  const carrying = (S) => S.people.filter((p) => !p.gone && (p.inc || p.sick?.s));

  // ---- 1. determinism ------------------------------------------------------------------------------------------------
  {
    const t1 = Date.now(), base = createSim({ state: gz(path.join(FIX, 's1_w912.save.gz')) }), v = base.S.villages.find((u) => u.pop);
    const e = base.C.sickForce(v, 'cough'), stranger = e && base.C.living(base.C.eventById(e).who[0]);
    check('a stranger comes carrying the cough unseen (C.sickForce)', !!stranger?.inc, stranger ? JSON.stringify(stranger.inc) : 'refused');
    // however stepped: an hour at a time, or frame-sized strides for an hour then strides of every length, to the same moment
    {
      const a = base.fork(), b = base.fork(), goal = base.S.ms + 3 * DAYMS, next = B.frameStrides(22), lens = [37 * 60000, 5 * MS + 1234, 17, 11 * MS, 59999, 26 * MS];
      hours(a, 72); B.stepFrames(b, b.S.ms + MS, next); let i = 0; while (b.S.ms < goal) b.stepMs(Math.min(lens[i++ % lens.length], goal - b.S.ms));
      check('the same world however it is stepped (an hour at a time; frames, then strides of 17 ms to 26 h), the cough going round', same(a, b), `${carrying(a.S).length} carrying it at day 3`);
    }
    // saved and loaded, and forked, at three moments: each goes on as the world itself does
    const triple = (w, what, ok, detail) => {
      const text = w.save(), L = createSim({ state: text }), F = w.fork(), A = w.fork();
      const again = L.save() === text;
      for (const x of [A, L, F]) hours(x, 30);
      check(`${what}: saved and loaded it is the same save, and save/load and fork go on byte-identical for 30 h`, ok && again && same(A, L) && same(A, F), `${detail}${again ? '' : '; the loaded save differs'}`);
    };
    const w = base.fork(); hours(w, 10);
    { const inc = w.S.people.filter((p) => !p.gone && p.inc); triple(w, 'mid-incubation', inc.length > 0 && !w.S.outbreaks.length, `${inc.length} carrying it unseen, no case yet`); }
    // (on until the outbreak has three cases, or twenty days: in build 27's world the third case comes at 253 h, in build
    // 24's it came within ten days)
    for (let h = 0; h < 480 && !(w.S.outbreaks.find((o) => !o.t1)?.n >= 3); h++) hours(w, 1);
    { const ob = w.S.outbreaks.find((o) => !o.t1); triple(w, 'mid-outbreak', !!ob && ob.n >= 3, ob ? `${ob.n} cases, ${carrying(w.S).length} carrying it` : 'no open outbreak'); }
    {
      // (a chill building, and one not long over: one soaked wading the cold river with the cold in them (the sim's own
      // C.sickSoak, then the load it builds, p.chl), and one whose chill passed a day ago (p.chilled, the door it leaves open))
      const c = w.fork(), [p, q] = c.S.people.filter((x) => !x.gone && !x.sick && !x.inc && x.age > 16);
      c.S.weather.temp = 4; c.C.sickSoak(p, 'river'); p.chl = [0.21, 'river', 0.06]; q.chilled = Math.round(c.S.t + 4 * 24);
      triple(c, 'mid-chill', p.soak > c.S.t && !!p.chl, `${p.name}: soaked to ${p.soak}, load ${JSON.stringify(p.chl)}; ${q.name} chilled to ${q.chilled}`);
    }
    // no draw on the dice in the exposure paths: S.rng is the same after each call as before it
    {
      const c = w.fork(), C = c.C, S = c.S, calls = {}, drew = {};
      const watchFn = (name) => { const f = C[name]; C[name] = (...a) => { const r = S.rng; const out = f(...a); calls[name] = (calls[name] || 0) + 1; if (S.rng !== r) drew[name] = (drew[name] || 0) + 1; return out; }; };
      for (const n of ['sickHour', 'sickDrink', 'sickFill', 'sickPour', 'sickAte', 'sickMeat', 'sickCooked', 'sickTalk', 'sickTend', 'sickBody', 'sickSoak', 'expose']) watchFn(n);
      // (meals with something to catch in them: a pot cooked by one with the flux, meat from a carcass that lay too long)
      for (const u of S.villages) if (u.pop) { const cook = S.people.find((q) => !q.gone && q.village === u.id); u.potFoul = [cook.id, Math.round(S.t)]; u.badMeat = 30; u.badSrc = ['f', 0, 'meat', 3, 0]; }
      let takes = 0; C.sickRecs.push((k) => { if (k === 'take') takes++; });
      hours(c, 48);
      const n = Object.values(drew).reduce((x, y) => x + y, 0);
      check('no draw on the dice (S.rng) in C.sickHour, exposure, drink, fill, pour, meals, talk, tending, the dead, wading', n === 0 && calls.sickHour >= 48 && calls.sickDrink > 0 && calls.sickAte > 0, `${n} drawing calls ${JSON.stringify(drew)}; calls ${JSON.stringify(calls)}; ${takes} took`);
    }
    // doses add exactly
    {
      const c = w.fork(), C = c.C, S = c.S, s = S.ills.find((x) => x.k === 'cough');
      const fresh = S.people.filter((q) => !q.gone && !q.inc && !q.sick && !(q.ex && q.ex[s.id]) && q.age > 16);
      let got = null;
      for (const q of fresh) {
        Object.assign(q.need, { food: 1, thirst: 1, rest: 1, warm: 1 }); q.hungry = 0; q.th = q.th.filter((t) => t[0] !== 'grief'); q.chilled = undefined; q.imm = undefined;
        if (C.susc(q, 'cough', s) !== 1) continue;
        let n = 0; const rec = (k, o) => { if (k === 'credit' && o.q === q) n++; }; C.sickRecs.push(rec);
        for (let i = 0; i < 100; i++) C.expose(q, s, 1e-5, ['t', 0, 'trade'], 'trade');
        C.sickRecs.splice(C.sickRecs.indexOf(rec), 1);
        if (q.inc) continue;                                     // (this one's threshold was under 1e-3: it took; try the next)
        got = { q: q.name, d: q.ex[s.id].d, n }; break;
      }
      check('1e-5 credited 100 times is exactly 1e-3', !!got && got.d === 1e-3 && got.n === 100, JSON.stringify(got));
    }
    // tending eases a fever once a day (C.sickHeal): the first tend eases peak and severity, a second the same day neither,
    // and the next day's tend eases it again (the old heal at every tend erased the spotted fever: sickness.md section 4)
    {
      const c = w.fork(), C = c.C, S = c.S, q = S.people.find((x) => !x.gone && x.age > 16 && !x.sick && !x.inc);
      q.sick = { s: 0, k: 'cough', st: 1, t0: S.t, on: S.t, sev: 0.5, pk: 0.6, dur: 8, d: 2, src: ['x', 0, 'afar'], how: 'afar', ob: 0, ev: 0, gen: 0 };
      const at = () => [q.sick.pk, q.sick.sev];
      C.sickHeal(q, 0.1); const one = at(); C.sickHeal(q, 0.1); const two = at(); q.sick.tn -= 1; C.sickHeal(q, 0.1); const three = at();
      check('tending eases a fever once a day: the first tend eases it, a second that day does not, the next day\'s does', one[0] < 0.6 && one[1] < 0.5 && two[0] === one[0] && two[1] === one[1] && three[0] < two[0] && three[1] < two[1], JSON.stringify([one, two, three]));
    }
    console.log(`     (determinism: ${lap(t1)})`);
  }

  // ---- 2. migration ----------------------------------------------------------------------------------------------------
  {
    const t2 = Date.now(), text = gz(OLD), raw = JSON.parse(text);      // (reading the old save's own text, to know what it held)
    const oldSick = raw.people.filter((p) => p.sick && !p.gone), oldFever = raw.villages.filter((v) => v.cond && 'fever' in v.cond);
    const w = createSim({ state: text }), S = w.S;
    const mapped = oldSick.map((o) => { const p = S.people.find((q) => q.id === o.id), c = p?.sick; return { id: o.id, old: o.sick, c }; });
    const okCase = (m) => !!m.c && !!ILL[m.c.k] && m.c.st === 1 && m.c.d === Math.max(0, m.old.d | 0) && m.c.sev > 0 && m.c.sev <= 1 && Array.isArray(m.c.src) && m.c.ev === (m.old.ev || 0) && (m.c.k === 'rot' ? m.c.src[0] === 'r' : m.c.src[0] === '?' && m.c.k === 'chest');
    check('a build-19 save loads, every old fever made a case with what is known of its cause', oldSick.length > 0 && mapped.every(okCase) && S.ver?.sick === 22, mapped.map((m) => `${m.id}: ${JSON.stringify(m.old)} -> ${m.c ? `${m.c.k} src ${JSON.stringify(m.c.src)} d ${m.c.d} sev ${m.c.sev}` : 'none'}`).join('; '));
    check("the village's 'fever' condition is now 'sick', the same entry", oldFever.length > 0 && oldFever.every((o) => { const v = S.villages.find((u) => u.id === o.id); return v && !('fever' in v.cond) && (o.cond.fever ? v.cond.sick === o.cond.fever : !v.cond.sick); }), oldFever.map((o) => `${o.name}: fever ${o.cond.fever} -> sick ${S.villages.find((u) => u.id === o.id)?.cond.sick ?? '-'}`).join('; '));
    const once = w.save(), twice = createSim({ state: once }).save();
    check('migrating twice gives the same world', once === twice, `${once.length} bytes`);
    // an old fever from a wound (its event a hurt, not a fever) of one who took that wound: wound-rot, the wound its cause;
    // the same old fever passed to a housemate (it kept the first one's event): a case from before anyone kept count
    {
      const c = w.fork(), live = (id) => c.S.people.find((q) => q.id === id && !q.gone), hurt = c.S.events.find((e) => (e.type === 'attack' || e.type === 'brawl' || e.type === 'wolves') && e.who.some((id) => live(id) && !live(id).sick));
      const p = hurt && live(hurt.who.find((id) => live(id) && !live(id).sick)), o = hurt && c.S.people.find((q) => !q.gone && !q.sick && q.age > 16 && !hurt.who.includes(q.id));
      if (p) p.sick = { sev: 0.5, ev: hurt.id, d: 1, tended: true }; if (o) o.sick = { sev: 0.3, ev: hurt.id, d: 1 }; delete c.S.ver.sick;
      const back = createSim({ state: c.save() }), q = p && back.S.people.find((x) => x.id === p.id), r = o && back.S.people.find((x) => x.id === o.id);
      check('an old fever from a wound becomes wound-rot with the wound as its cause', !!q && q.sick?.k === 'rot' && q.sick.src[0] === 'r' && q.sick.src[1] === hurt.id && q.sick.tended === true && back.S.ver.sick === 22, `${hurt?.type} ${hurt?.id}: ${JSON.stringify(q?.sick)}`);
      check("the same old fever in one who took no wound there is not wound-rot ('fell ill before anyone kept count')", !!r && r.sick?.k === 'chest' && r.sick.src[0] === '?' && r.sick.src[1] === hurt.id && /before anyone kept count/.test(back.C.sickWhy(r, r.sick)), JSON.stringify(r?.sick));
    }
    // the migrated world lives on: the old fever runs its course
    {
      const c = w.fork(), ids = oldSick.map((o) => o.id); let err = null;
      try { hours(c, 30 * 24); } catch (e) { err = e; }
      const left = ids.map((id) => c.S.people.find((q) => q.id === id)).filter((q) => q && !q.gone && q.sick && q.sick.src[0] === '?');
      check('the migrated world lives 30 days, the old fever run its course', !err && left.length === 0, err ? String(err.stack).split('\n').slice(0, 3).join(' ') : `${ids.length} old fevers, ${left.length} still running`);
    }
    // build-21 saves (the scene fixtures) and any build-19 saves the bench kept (SAGA_OLD_SAVES: a folder of *_b19.save)
    {
      const files = fs.readdirSync(FIX).filter((f) => f.endsWith('.save.gz')).map((f) => path.join(FIX, f));
      const oldDir = process.env.SAGA_OLD_SAVES; if (oldDir && fs.existsSync(oldDir)) for (const f of fs.readdirSync(oldDir)) if (/_b19\.save$/.test(f)) files.push(path.join(oldDir, f));
      const bad = [];
      for (const f of files) {
        try {
          const t = f.endsWith('.gz') ? gz(f) : fs.readFileSync(f, 'utf8'), x = createSim({ state: t });
          const left = x.S.people.filter((p) => p.sick && !p.sick.k).length + x.S.villages.filter((v) => v.cond && 'fever' in v.cond).length;
          if (left || x.S.ver?.sick !== 22) bad.push(`${path.basename(f)}: ${left} unmapped`);
          else if (createSim({ state: x.save() }).save() !== x.save()) bad.push(`${path.basename(f)}: migrates differently twice`);
          else { hours(x, 48); }
        } catch (e) { bad.push(`${path.basename(f)}: ${e.message}`); }
      }
      check(`older saves load and live on (${files.length}: the scene fixtures${oldDir ? ' and SAGA_OLD_SAVES' : ''})`, !bad.length, bad.join('; '));
    }
    console.log(`     (migration: ${lap(t2)})`);
  }

  // ---- 3 and 4. causes, chains and lying abed, on three worlds ----------------------------------------------------------
  {
    const t3 = Date.now();
    const worlds = [
      ['s1_w912 + a coughing stranger, 30 days', () => { const w = createSim({ state: gz(path.join(FIX, 's1_w912.save.gz')) }); w.C.sickForce(w.S.villages.find((u) => u.pop), 'cough'); return w; }, 30],
      // (whether a fever is taken from one case in a village of thirteen, or one comes of itself within 45 days, is the
      // dice's to say and changes with every build that changes the world (in build 27's world one brought on day 20 is
      // taken by nobody, one brought on day 30 by three): so the spotted fever is brought again every
      // twenty days until somebody has taken it, and both worlds live on past their days, to at most twice as long, until
      // a first fever and a taking have both been seen. What is checked of each case, entry and choice is the same.
      // The fever comes with a stranger, and a village takes a stranger in only with food to spare (wild.js arrive: 45 days
      // with one more mouth): since build 34, in whose world the stranger of day 30 gave it to nobody and the store then
      // ran down, every stranger after him was sent on and the fever was never brought again. So before each bringing the
      // store is made up, where it is short, to what takes one more mouth in; build 33's world never needed it.)
      ['seed 7 from its founding, the spotted fever brought on day 30 (and each twenty days until it is taken), 60 days or until a taking', () => createSim({ seed: 7 }), 60, (w, day, seen) => { if (day >= 30 && (day - 30) % 20 === 0 && !seen.take) { const C = w.C, v = w.S.villages.find((u) => u.pop), short = 46 * 3.05 * (C.eaters(v) + 1) - C.foodOf(v); if (short > 0) v.stock.grain += short; C.sickForce(v, 'pox', { now: 1 }); } }],
      ['s13, a build-19 world, 45 days or until a first fever and a taking', () => createSim({ state: gz(OLD) }), 45],
    ];
    for (const [name, make, days, each] of worlds) {
      const w = make(), { S, C } = w, first = S.next, bad = [], seen = { take: 0, onset: 0, why: 0, abed: 0, entries: 0, because: 0 }, hows = {};
      const kinds = new Set(['p', 'b', 'w', 'f', 't', 'x', 'c', 'k', 'r', '?']);
      const ill = (s) => S.ills.find((x) => x.id === s);
      C.sickRecs.push((k, o) => {
        if (k === 'take') {
          seen.take++; const src = o.src, sid = o.s.id; hows[o.how] = (hows[o.how] || 0) + 1;
          let ok = true, why = '';
          if (src[0] === 'p') { const q = C.anyone(src[1]), c = q && C.caseOf(q); ok = !!q && !q.gone && !!c && (c.s === sid) && C.inf(c, S.t) > 0; why = `${q?.name} ${JSON.stringify(c)}`; }
          else if (src[0] === 'b') { const b = S.bodies.find((x) => x.id === src[1]); ok = !!b?.ill && b.ill.s === sid && S.t <= b.ill.until; why = JSON.stringify(b); }
          else if (src[0] === 'w') { const kd = src[3], id = src[4]; ok = ill(sid)?.k === 'flux' && (o.how === 'water' || o.how === 'jar') && (kd === 'grave' ? S.graves.some((g) => g.who === id) : kd === 'body' ? S.bodies.some((b) => b.id === id) : kd === 'carcass' ? S.items.some((it) => it.id === id) : kd === 'village' ? S.villages.some((v) => v.id === id) : kd === 'sick' ? !!C.anyone(id)?.sick : false); why = JSON.stringify(src); }
          else if (src[0] === 'f') ok = ill(sid)?.k === 'flux' && (src[2] === 'meat' || (src[2] === 'pot' && !!C.anyone(src[1])));
          else if (src[0] === 't') ok = C.eventById(src[1])?.type === 'trader' && S.cart?.ill?.s === sid;
          else ok = false;
          if (!ok) bad.push(`take ${o.q.name} ${o.how} from ${JSON.stringify(src)}: ${why}`);
        } else if (k === 'onset') {
          seen.onset++; const c = o.c, p = o.p;
          if (!c.src || !kinds.has(c.src[0])) bad.push(`case without a cause: ${p.name} ${JSON.stringify(c)}`);
          if (c.src && c.src[0] === 'p' && c.s) { const rows = S.outbreaks.flatMap((ob) => (ob.s === c.s ? ob.cases || [] : [])), r = rows.find((x) => x[0] === c.src[1] && x[3] <= c.t0); if (r && c.gen !== (r[6] || 0) + 1) bad.push(`${p.name} gen ${c.gen}, source gen ${r[6]}`); }
          const e = C.eventById(o.ev); if (p.village != null && C.village?.(p.village) && !e) bad.push(`${p.name}'s first fever has no entry`);
          if (e) { if (!e.d || JSON.stringify(e.d.src) !== JSON.stringify(c.src) || !e.d.why || e.d.why !== C.sickWhy(p, c)) bad.push(`entry ${e.id} "${e.text}" d ${JSON.stringify(e.d)}`); }
        }
      });
      // (WHY-1: a choice to lie abed, read when it is made, names the illness they have then)
      let last = S.t;
      let lived = 0;
      for (let d = 0; d < days || (d < days * 2 && !(seen.onset > 0 && seen.take > 0)); d++) {
        lived = d + 1; if (each) each(w, d, seen);
        for (let h = 0; h < 24; h++) {
          w.stepMs(MS);
          for (const p of S.people) {
            if (p.gone || !Array.isArray(p.why) || !(p.whyT > last)) continue;
            seen.why++; const top = p.why[0]; if (!top || top[0] !== 'lie abed') continue;
            seen.abed++; const c = p.sick, names = c ? [ILL[c.k].name, c.cs ? ILL[ill(c.cs)?.k]?.name : null] : [];
            if (!c || !names.some((n) => n && String(top[2]).includes(n))) bad.push(`WHY-1 ${p.name}: "${top[2]}" while ${c ? ILL[c.k].name : 'well'}`);
          }
          last = S.t;
        }
      }
      // every sick, ill and outbreak entry: a cause, a true why, a 'because' of real entries, at most three (since build 49 a
      // foul water's lines, why the water carried it and that nobody knew, are no entries: honest.mjs sick-foul holds them)
      for (const e of S.events) {
        if (e.id < first || !['sick', 'ill', 'outbreak'].includes(e.type)) continue;
        seen.entries++;
        if (!e.d?.src || !e.d.why) { bad.push(`entry without a cause: ${e.id} "${e.text}"`); continue; }
        const b = C.sickBecause(e); if (!b) { bad.push(`no because for ${e.id}`); continue; }
        seen.because++;
        if (b.lines.length < 1 || b.lines.length > 3 || b.lines[0].text !== e.d.why || b.lines.some((l) => !l.foul && !l.knew && (!C.eventById(l.ev)?.d?.why || C.eventById(l.ev).d.why !== l.text))) bad.push(`because of ${e.id}: ${JSON.stringify(b.lines)}`);
      }
      // nobody twice in one outbreak; a closed outbreak has no open row for one still sick with it
      for (const ob of S.outbreaks) { const ids = (ob.cases || []).map((r) => r[0]); if (new Set(ids).size !== ids.length) bad.push(`outbreak ${ob.id}: someone twice`); if (ob.t1) for (const r of ob.cases || []) if (r[5] === 0) { const q = C.living(r[0]); if (q?.sick && q.sick.ob === ob.id) bad.push(`outbreak ${ob.id} closed with ${q.name} still sick`); } }
      check(`${name}: no case without a cause, every chain true, WHY-1`, !bad.length && seen.onset > 0 && seen.take > 0, `${lived} days lived, ${seen.onset} first fevers, ${seen.take} took (${Object.entries(hows).map(([k, n]) => `${k} ${n}`).join(', ')}), ${seen.entries} entries with their 'because', ${seen.abed} chose to lie abed${bad.length ? `; ${bad.length} wrong: ${bad.slice(0, 4).join(' | ')}` : ''}`);
    }
    console.log(`     (causes and chains: ${lap(t3)})`);
  }

  // ---- 5. budget: the sickness code's own share of the step ------------------------------------------------------------
  // (every C.sick* hook the world calls, timed at its outermost call and the timer's own cost taken off, against the time
  // inside stepMs: on quiet days, nobody sick or carrying it unseen all day, and with an outbreak open. A share, not a
  // paired build-21 timing, so it holds on a busy machine; the paired per-person-day gate is the CPU harness's (O31).)
  {
    const t5 = Date.now(), NOT = new Set(['sickReport', 'sickBecause', 'sickWhy', 'sickSay', 'sickGuess', 'sickOpen', 'sickForce', 'sickRecs']);
    const timed = (w) => {
      const C = w.C, o = { ns: 0n, n: 0 }; let depth = 0;
      const wrap = (f) => function (...a) { if (depth) return f.apply(this, a); depth++; const t = process.hrtime.bigint(); try { return f.apply(this, a); } finally { o.ns += process.hrtime.bigint() - t; o.n++; depth--; } };
      for (const k of Object.keys(C)) if (/^sick[A-Z]/.test(k) && typeof C[k] === 'function' && !NOT.has(k)) C[k] = wrap(C[k]);
      const nop = wrap(() => 0); for (let i = 0; i < 1e6; i++) nop(); o.over = Number(o.ns) / 1e6; o.ns = 0n; o.n = 0;
      return o;
    };
    const run = (w, days, keep) => {
      const o = timed(w), S = w.S; let step = 0, sick = 0, pd = 0, d = 0, kept = 0;
      for (; d < days; d++) {
        const ns0 = o.ns, n0 = o.n; let st = 0n, any = false;
        for (let h = 0; h < 24; h++) { const t = process.hrtime.bigint(); w.stepMs(MS); st += process.hrtime.bigint() - t; if (!any && S.people.some((p) => !p.gone && (p.sick || p.inc))) any = true; }
        if (!d || !keep(any)) continue; // (the first day warms the timed hooks)
        kept++; step += Number(st) / 1e6; sick += (Number(o.ns - ns0) - (o.n - n0) * o.over) / 1e6; pd += S.people.filter((p) => !p.gone).length;
      }
      return { kept, step, sick, pd, share: (100 * sick) / Math.max(1e-9, step), usPd: (1000 * sick) / Math.max(1, pd) };
    };
    const quiet = run(createSim({ state: gz(path.join(FIX, 's1_w912.save.gz')) }), 16, (any) => !any);
    check('budget, quiet: on days nobody is sick, the sickness code takes under 2% of the step', quiet.kept >= 2 && quiet.share < 2, `${quiet.kept} quiet days, ${quiet.share.toFixed(2)}% of ${quiet.step.toFixed(0)} ms, ${quiet.usPd.toFixed(1)} us per person-day`);
    const w = createSim({ state: gz(path.join(FIX, 's1_w912.save.gz')) }); w.C.sickForce(w.S.villages.find((u) => u.pop), 'cough');
    const ob = run(w, 12, (any) => any);
    check('budget, outbreak: with the cough going round, the sickness code takes under 4% of the step', ob.kept >= 6 && ob.share < 4, `${ob.kept} days with someone carrying it, ${ob.share.toFixed(2)}% of ${ob.step.toFixed(0)} ms, ${ob.usPd.toFixed(1)} us per person-day, ${w.S.outbreaks.reduce((a, x) => a + (x.n || 0), 0)} cases`);
    console.log(`     (budget: ${lap(t5)})`);
  }

  console.log(`\n${results.length - fails}/${results.length} passed in ${lap(T0)}`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
