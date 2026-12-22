// Emberwick Saga: sickness with real causes and real spread.
// Every case has a cause on record: another sick person and how they met, a body, a water source and what fouled it,
// food, cold and wet, a wound, or someone who came from outside already carrying it. Spread is measured from what
// people actually did (who slept under the same roof, sat by the fire, worked side by side, tended, talked, carried the
// dead, drank where), never dice thrown over a village. Whether an exposure takes is decided by a threshold hashed
// from the person and their count of past infections, so a world with nobody sick draws exactly what it would have
// drawn without any of this; rnd(S) decides only what follows a real cause: a sick person's course (a chill going to the chest, death), a wound festering, and what the storyteller sends.
import { rnd, best, dist, clamp, SHALLOW } from './world.js?b=71';
import { DAY, YEAR, WALKS, HELPS, ADULT, ELDER } from './clock.js?b=71';

// The kinds, in the villagers' own words. air/touch: dose per weighted hour together; body: weighted hours a body
// gives whoever carries and buries it; water: dose per drink per unit of fouling. inc/pre/post/dur in days.
export const ILL = {
  chill: { name: 'a chill', ing: 'shivering with a chill', catch: 0, dur: [2, 4], pk: [0.12, 0.32], K: 0, chest: 0.012 },
  chest: { name: 'the lung fever', ing: 'burning with the lung fever', catch: 0, dur: [5, 9], pk: [0.45, 0.85], K: 0.32, dth: 0.6 },
  cough: { name: 'the cough', ing: 'coughing', catch: 1, air: 0.007, touch: 0, inc: [2, 4], pre: 1, post: 6, dur: [6, 11], pk: [0.12, 0.4], K: 0, chest: 0.008, imm: 4, body: 0 },
  flux: { name: 'the flux', ing: 'sick with the flux', catch: 1, air: 0, touch: 0.003, inc: [1, 3], pre: 0, post: 8, dur: [3, 7], pk: [0.25, 0.75], K: 0.3, dth: 0.6, imm: 1, body: 30, water: 1.5e-4 },
  pox: { name: 'the spotted fever', ing: 'burning with the spotted fever', catch: 1, air: 0.009, touch: 0.009, inc: [8, 12], pre: 2, post: 9, dur: [10, 16], pk: [0.45, 0.95], K: 0.12, dth: 0.5, ease: 0.3, imm: 999, body: 20 },
  rot: { name: 'wound-rot', ing: 'feverish from a festering wound', catch: 0, dur: [5, 10], pk: [0.4, 0.9], K: 0.25 },
};
// How close and how long counts, per setting (weight per hour together). Outdoors the air carries it off.
export const W = { bed: 2.5, house: 1.5, indoors: 1.0, fire: 1.0, feast: 0.8, telling: 0.8, work: 0.8, play: 1.2, near: 0.4, trade: 1.0 };
export const OUT = 1.0, R = 3;                                                      // outdoor share; metres
// The air of a shared bed or a sleeping house, against an hour indoors awake: W.bed and W.house are already weights per
// hour of a night asleep together, the sleeper's slower breath in them. A sleeper draws some 5 litres a minute against
// 7 or 8 awake (about 0.7), but the hut at night is shut (door closed, the smoke hole damped, nobody coming and going), so
// what the sick one breathes out stays in its air: with half the draught it holds about twice as much of it, and 0.7 x 2
// is the 1.5 of W.house over W.indoors' 1.0, more again in the one bed (2.5). Build 24 took the 0.7 a second time on top
// of the weights, which counted the sleeper's breath twice and put a night under one roof (1.5 x 0.7 = 1.05) level
// with an hour awake indoors (1.0); it is 1.0 again, as in build 23. (With it the forced cough, where it takes hold,
// reaches a median of 49% of a lived village of 31 and 25% of a young one of 15; counted as the gate counts it, the
// stranger one of the cases, 48% and 22%: tools/sickbands.mjs. At 0.7 the gate's year read 19%.) Touch is not breath
// and never had the factor.
export const ASLEEP = 1.0;
const HOME = { tent: 1, hut: 1 };
const FIRE = { social: 'fire', warm: 'fire', eat: 'fire', feast: 'feast', tell: 'telling', listen: 'telling', idle: 'near' };
const NIGHT = { bed: 1, house: 1 };                                          // settings counted by nights (noon to noon), not days
const ABED = /^Lying abed: /;
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const dayWord = (n) => (n === 1 ? 'a day' : `${n} days`);

export function installSick(C) {
  const { S, emit, nm, note, think, calendar, village } = C, L = S.land, N = S.N;
  const { X0: BX0, Z0: BZ0, W: BW, H: BH, X1: BX1, Z1: BZ1 } = C.T, IX = (x, z) => (z - BZ0) * BW + x - BX0;      // (build 67: the land's box, world.js boxOf)
  S.ills ??= []; S.outbreaks ??= [];
  const expNeg = (x) => { let y = 1 + x / 16; y *= y; y *= y; y *= y; y *= y; return 1 / y; };      // (1 + x/16)^-16 ~ e^-x, + - * / only
  const r3 = (x) => Math.round(x * 1000) / 1000 + 0;
  const r6 = (x) => Math.round(x * 1e6) / 1e6 + 0;                                                 // doses: a drink gives ~1e-4, which r3 rounds to nothing
  const h01 = (a, b, c = 0) => { let x = (Math.imul(a | 0, 0x9E3779B1) ^ Math.imul(b | 0, 0x85EBCA77) ^ Math.imul(c | 0, 0xC2B2AE3D) ^ Math.imul(S.seed | 0, 0x27D4EB2F)) | 0; x ^= x >>> 15; x = Math.imul(x, 0x2C1B3C6D); x ^= x >>> 12; x = Math.imul(x, 0x297A2D39); x ^= x >>> 15; return (x >>> 0) / 4294967296; };
  const lerp = (r, u) => r[0] + (r[1] - r[0]) * u;
  const epoch = () => Math.floor(S.t / (YEAR / 4));
  const where = (o) => { const g = o.leg; if (!g) return [o.x, o.z]; const f = clamp((S.ms - g[2]) / (g[5] - g[2])); return [g[0] + (g[3] - g[0]) * f, g[1] + (g[4] - g[1]) * f]; };
  const strain = (id) => { for (let i = S.ills.length - 1; i >= 0; i--) if (S.ills[i].id === id) return S.ills[i]; return null; };
  function newStrain(k, from, o = {}) { const s = { id: S.next++, k, name: o.name || ILL[k].name, t: S.t, from, n: 0, last: S.t }; S.ills.push(s); return s; }
  let flux = null;                                                          // (the valley's one flux, once it has been named: S.ills is only added to)
  const fluxStrain = () => flux || (flux = S.ills.find((s) => s.k === 'flux') || newStrain('flux', 'valley'));
  C.fluxStrain = fluxStrain;
  const obById = (id) => { if (!id) return null; for (let i = S.outbreaks.length - 1; i >= 0; i--) if (S.outbreaks[i].id === id) return S.outbreaks[i]; return null; };
  // (tests listen here: every credit, take and first fever, as it happens; nothing is stored and nothing is drawn)
  const recs = C.sickRecs = [];
  const tell = (k, o) => { for (const f of recs) f(k, o); };

  // --- a world kept by build 21 or before: the old fever becomes a case with what is known of its cause -----------
  const ver = S.ver || (S.ver = {});
  if (!(ver.sick >= 22)) {
    const evOf = (id) => (id ? S.events.find((e) => e.id === id) : null);
    for (const p of S.people) {
      const o = p.sick; if (!o || o.k) continue;
      // (a wound's fever only for one who took that wound: the old fever passed to a housemate kept the first one's event)
      const ev = o.ev || 0, e = evOf(ev), wound = (!!e && e.type !== 'fever' && (e.who || []).includes(p.id)) || (!!ev && p.wounds.some((w) => w.ev === ev)), d = Math.max(0, o.d | 0), t0 = Math.round(S.t - d * DAY);
      p.sick = { s: 0, k: wound ? 'rot' : 'chest', st: 1, t0, on: t0, sev: r3(clamp(o.sev || 0.1, 0.05, 1)), pk: r3(clamp(Math.max(o.sev || 0, 0.3), 0.05, 1)), dur: d + 4, d,
        src: wound ? ['r', ev, '?'] : ['?', ev], how: '?', hours: 0, days: 0, ob: 0, ev, gen: 0 };
      if (o.tended) p.sick.tended = true;
    }
    for (const v of S.villages) if (v.cond && 'fever' in v.cond) { if (v.cond.fever) v.cond.sick = v.cond.fever; delete v.cond.fever; }
    ver.sick = 22;
  }

  // --- who can catch what, and how badly ------------------------------------------------
  const immune = (p, s) => { const u = p.imm && p.imm[s.id]; return u && u > S.t; };
  function susc(p, k, s) {
    const K = ILL[k], n = p.need;
    let f = 1;
    if (s && immune(p, s)) f *= p.imm[s.id] - S.t > (K.imm || 0) * YEAR / 2 ? 0 : k === 'flux' ? 0.3 : k === 'pox' ? 0 : 0.05;
    if (f > 0 && p.age < 0.5 && s) { const m = C.living(p.mother); if (m && immune(m, s)) f *= 0.3; }   // a mother's protection
    f *= (1 + 0.8 * clamp((p.hungry || 0) / 200)) * (1 + 0.6 * clamp((0.4 - n.warm) / 0.4)) * (1 + 0.4 * clamp((0.3 - n.rest) / 0.3));
    for (const t of p.th) if (t[0] === 'grief') { f *= 1 + 0.3 * clamp(-t[1] / 0.32); break; }
    if (K.air && (p.sick?.k === 'chill' || (p.chilled || 0) > S.t)) f *= 2;                             // a chill opens the door to the cough
    return f;
  }
  const frail = (p) => (p.age < 1 ? 1.35 : p.age < 3 ? 1.25 : p.age < 7 ? 1.1 : p.age > ELDER + 10 ? 1.45 : p.age > ELDER ? 1.25 : 1) * (1 + 0.3 * clamp((p.hungry || 0) / 200));

  // How strongly a case gives it to others at time t: before the first cough (hidden), at its worst, then fading.
  function inf(c, t) {
    if (!c || !c.s) return 0; const st = strain(c.s); if (!st) return 0; const K = ILL[st.k]; if (!K.catch) return 0;
    if (t < c.on - K.pre * DAY) return 0; if (t < c.on) return 0.6;
    const a = (t - c.on) / (K.post * DAY); if (a >= 1) return 0;
    return (a < 0.6 ? 1 : 1 - (a - 0.6) / 0.4) * (c.sev != null ? 0.7 + 0.6 * clamp(c.sev) : 1);
  }
  const caseOf = (p) => (p.sick && p.sick.s ? p.sick : p.inc || null);

  // --- exposure: a dose builds up from what people did; it takes when it passes the person's hashed threshold ----
  // src: ['p', id, how] a person, ['b', id, 'body'] a body, ['w', x, z, kind, id] water, ['f', id, 'meat'|'pot', ...] food,
  // ['t', ev, 'trade'] a trader, ['x', ev, 'afar'] came from outside already carrying it.
  const keyOf = (src, how) => (src[0] === 'w' ? `w:${src[3]}:${src[4]}:${how}` : `${src[0]}:${src[1]}:${how}`);
  function expose(q, s, dose, src, how) {
    if (q.gone || dose <= 0) return; const k = s.k;
    if (q.inc) return;                                                                             // one hidden illness at a time (this one or another)
    const sk = q.sick; if (sk && (sk.s || sk.cs)) return;                                          // nor a second catching one while sick with one (cs: the cough a lung fever came from)
    const f = susc(q, k, s); if (f <= 0) return;
    const ex = q.ex || (q.ex = {}), e = ex[s.id] || (ex[s.id] = { d: 0, c: [], ep: epoch() }), day = Math.floor((S.t - (NIGHT[how] ? 12 : 0)) / DAY), add = r6(dose * f);
    e.d = r6(e.d + add);
    // (the contributor with this one's key, matched by the parts the key is made of: the key is written once, for a new one)
    const cs = e.c, w = src[0] === 'w', a1 = w ? src[3] : src[1], a2 = src[4];
    let c = null, i = 0; for (; i < cs.length; i++) { const x = cs[i], y = x[6]; if (x[2] === how && y[0] === src[0] && (w ? y[3] === a1 && y[4] === a2 : y[1] === a1)) { c = x; break; } }
    if (!c) { c = [keyOf(src, how), 0, how, 0, 0, -1, src]; cs.push(c); }
    c[1] = r6(c[1] + add); c[3] = r3(c[3] + (how === 'tend' || how === 'tendedby' ? 0.33 : how === 'talk' ? 0.08 : 1)); if (c[5] !== day) { c[4]++; c[5] = day; } c[6] = src;
    // (largest dose first, then by key; only this one changed, and only upward, so it moves up to its place)
    if (cs.length > 1) { while (i > 0) { const b = cs[i - 1]; if (b[1] > c[1] || (b[1] === c[1] && b[0] < c[0])) break; cs[i] = b; cs[i - 1] = c; i--; } if (cs.length > 3) cs.length = 3; }
    if (recs.length) tell('credit', { q, s, dose: add, src, how, total: e.d });
    if (1 - expNeg(e.d) > h01(q.id, s.id, (q.exn || 0) * 97 + e.ep)) infect(q, s, c);
  }
  function infect(q, s, pick) {
    // Which contact it was: the one whose dose carried the total past the person's threshold, at that moment.
    const K = ILL[s.k], days = lerp(K.inc, h01(q.id, s.id, 5 + (q.exn || 0)));
    q.inc = { s: s.id, t0: Math.round(S.t * 1000) / 1000, on: Math.round(S.t + days * DAY), src: pick[6], how: pick[2], hours: r3(pick[3]), days: pick[4] };
    const fw = foulWhy(pick[6], pick[2]); if (fw) q.inc.fwWhy = fw;
    q.exn = (q.exn || 0) + 1; delete q.ex[s.id]; if (!Object.keys(q.ex).length) q.ex = undefined;
    if (recs.length) tell('take', { q, s, src: pick[6], how: pick[2], inc: q.inc });
  }
  C.expose = expose; C.susc = susc; C.inf = inf; C.caseOf = caseOf;

  // --- the hour: only the infectious are sources, so the cost is sources x people near them ------------------------
  // One pass over people: a chill is looked at only for one cold, wet, chilled or building a chill (sickChill's own way
  // out, asked first), and whoever carries something catching is a source. With no source that is all the hour costs.
  // Where each person is this hour ([x, z, in, asleep], a babe in arms where its carer is) is worked out only for those
  // a source could reach, the first time it is asked; nothing here is kept.
  let EX = new Float64Array(64), EZ = new Float64Array(64), EI = new Float64Array(64), EA = new Uint8Array(64), EH = new Int32Array(64); let pass = 0;
  const effOf = (i, q) => {
    if (EH[i] === pass) return;
    const b = q.age < WALKS ? C.carer(q) || q : q, g = b.leg;
    if (!g) { EX[i] = b.x; EZ[i] = b.z; } else { const f = clamp((S.ms - g[2]) / (g[5] - g[2])); EX[i] = g[0] + (g[3] - g[0]) * f; EZ[i] = g[1] + (g[4] - g[1]) * f; }
    EI[i] = b.in || 0; EA[i] = q.age < WALKS || b.asleep ? 1 : 0; EH[i] = pass;
  };
  // --- (build 45) who knows that somebody is sick with something catching, and how they came to know it ---------------
  // A case's `kn` lists [id, how, t, by] for each who knows of it: 'saw' (saw them sick: awake under the same roof, or out of
  // doors within SEEN metres of them, both awake, in the hour's look), 'told' (in a talk with `by`, who knew). Only a case
  // of something catching that has shown (p.sick with a strain: from its first fever until it ends) is known this way:
  // what is hidden before it shows nobody can know. Nothing here is drawn on the dice.
  const SEEN = 10;
  const catching = (c) => !!c && !!c.s && !!ILL[c.k] && !!ILL[c.k].catch;
  const knowOf = (c, id) => { const k = c.kn; if (k) for (let i = 0; i < k.length; i++) if (k[i][0] === id) return k[i]; return null; };
  C.sickKnow = (q, p, how, by = 0) => { const c = q.sick; if (!catching(c) || p === q || knowOf(c, p.id)) return; (c.kn || (c.kn = [])).push([p.id, how, r3(S.t), by]); };
  // (what p knows of q's sickness: the record [id, how, t, by], or null)
  C.knowsSick = (p, q) => { const c = q.sick; return catching(c) && !q.gone ? knowOf(c, p.id) : null; };
  // (the hour's look: whoever is awake and sees one who shows it comes to know)
  function seenSick(P, shown) {
    for (const p of shown) {
      const pi = p.in || 0, pa = C.pos(p);
      for (const q of P) {
        if (q === p || q.gone || q.asleep || q.age < WALKS || knowOf(p.sick, q.id)) continue;
        if (pi) { if (q.in === pi && !q.io) C.sickKnow(p, q, 'saw'); continue; }
        if (q.in || q.io || p.asleep || p.io) continue;
        const a = C.pos(q); if (Math.abs(a[0] - pa[0]) < SEEN && Math.abs(a[1] - pa[1]) < SEEN && (a[0] - pa[0]) ** 2 + (a[1] - pa[1]) ** 2 < SEEN * SEEN) C.sickKnow(p, q, 'saw');
      }
    }
  }
  // (a talk: each tells the other of whoever they know to be sick, of those the other does not know of yet)
  C.sickNews = (p, q) => {
    for (const ob of S.outbreaks) {
      if (ob.t1 || !ob.cases) continue;
      for (const r of ob.cases) { const x = C.living(r[0]); if (!x || x === p || x === q || !catching(x.sick)) continue; const a = knowOf(x.sick, p.id), b = knowOf(x.sick, q.id); if (a && !b) C.sickKnow(x, q, 'told', p.id); else if (b && !a) C.sickKnow(x, p, 'told', q.id); }
    }
  };
  // The words for it, from what p knows: "she has been coughing since yesterday", from when p first knew of it (it was
  // showing then, and has been since).
  C.sickSince = (p, q) => { const k = C.knowsSick(p, q); return k ? `${q.sex === 'f' ? 'she' : 'he'} has been ${ILL[q.sick.k].ing} ${C.sinceWhen(k[2])}` : ''; };
  C.sickHour = () => {
    const P = S.people, t = S.t; let src = null, shown = null;
    let dry = null;
    for (let i = 0; i < P.length; i++) {
      const p = P[i]; if (p.gone) continue;
      if (p.inc || p.sick) {
        if (p.sick && catching(p.sick)) (shown || (shown = [])).push(p);
        if (p.inc || p.sick.s) { const c = caseOf(p), x = inf(c, t); if (x > 0) (src || (src = [])).push([p, c, x, i]); }
        if (p.sick && p.asleep && p.task && p.task.abed && p.need.thirst < THIRSTY) (dry || (dry = [])).push(p);      // (lying sick and thirsty: see the water below)
        continue;
      }
      if (p.chl || p.need.warm < 0.45 || (p.soak || 0) > t) C.sickChill(p);
    }
    for (const v of S.villages) { let ids; if (dry) for (const q of dry) if (q.village === v.id) (ids || (ids = [])).push(q.id); if (ids || v.thirsty) v.thirsty = ids; }
    if (S.cart?.ill && S.t < S.cart.ill.until) cartHour();
    if (shown) seenSick(P, shown);
    if (!src) return;
    if (EX.length < P.length) { const n = P.length * 2; EX = new Float64Array(n); EZ = new Float64Array(n); EI = new Float64Array(n); EA = new Uint8Array(n); EH = new Int32Array(n); }
    pass = (pass + 1) | 0 || 1;                                              // (this pass's mark: a place worked out in an earlier one is not used)
    // (who is under which roof, and who is out of doors, in the order of S.people: a source indoors looks only at those under
    // its roof, one out of doors only at those out of doors)
    const under = new Map(), outside = [];
    for (let j = 0; j < P.length; j++) { const q = P[j]; if (q.gone) continue; effOf(j, q); const b = EI[j]; if (!b) outside.push(j); else { const l = under.get(b); if (l) l.push(j); else under.set(b, [j]); } }
    for (const [p, c, i, pi] of src) {
      const s = strain(c.s), K = ILL[s.k], beta = K.air + 0.25 * K.touch, bIn = K.air + K.touch, bBed = K.air * ASLEEP + K.touch; if (bIn <= 0) continue;
      const px = EX[pi], pz = EZ[pi], pin = EI[pi], pa = EA[pi], pv = !pin && village(p.village), ps = pv && C.seatedHere(p, pv, pv.x + 0.5, pv.z + 0.5);   // (seated at the fire, as its own lines count it)
      const near = (pin ? under.get(pin) : outside) || outside;
      for (let n = 0; n < near.length; n++) {
        const j = near[n], q = P[j]; if (q === p || q.inc || (q.sick && (q.sick.s || q.sick.cs))) continue;     // (expose would let these go: catching one thing already)
        let w = 0, how = '', b = beta;
        if (pin) {
          const bed = q.spouse === p.id || (q.age < 5 && q.mother === p.id) || (p.age < 5 && p.mother === q.id);
          if (pa && EA[j]) { w = bed ? W.bed : W.house; how = bed ? 'bed' : 'house'; b = bBed; } else { w = W.indoors; how = 'indoors'; b = bIn; }      // (both asleep: see ASLEEP)
        } else {
          const qx = EX[j], qz = EZ[j]; if (Math.abs(qx - px) + Math.abs(qz - pz) > R * 1.4) continue;
          const dd = dist(qx, qz, px, pz); if (dd >= R) continue;
          const pk = p.task?.k, qk = q.task?.k, gp = FIRE[pk], gq = FIRE[qk];
          if (pk && pk === qk && p.task.j !== undefined && p.task.j === q.task.j) { w = W.work; how = 'work'; }      // (the same job: a plan made for one has its job's key)
          else if (pk === 'play' && qk === 'play') { w = W.play; how = 'play'; }
          else if (gp && gp === gq && gp !== 'near') { how = gp; w = W[how]; }
          else if (ps && C.seatedHere(q, pv, pv.x + 0.5, pv.z + 0.5)) { how = 'fire'; w = W.fire; }        // (both seated at the fire, whatever brought them there)
          else { w = W.near; how = 'near'; }
          w *= OUT * (1 - 0.5 * dd / R);
        }
        if (w > 0) expose(q, s, b * w * i, ['p', p.id, how], how);
      }
    }
  };
  function cartHour() {
    const c = S.cart, s = strain(c.ill.s); if (!s) return; const K = ILL[s.k];
    for (const q of S.people) { if (q.gone || q.in || q.age < WALKS) continue; const [qx, qz] = where(q), d = dist(qx, qz, c.x, c.z); if (d < 4) expose(q, s, K.air * W.trade * OUT * (1 - d / 4), ['t', c.ill.ev, 'trade'], 'trade'); }
  }
  // Moments that the hour's look cannot see: tending, a talk, carrying the dead.
  const tendOne = (a, b, how) => { const c = caseOf(a); if (!c) return; const i = inf(c, S.t); if (i <= 0) return; const s = strain(c.s), K = ILL[s.k]; expose(b, s, (K.air * 4 + K.touch * 3) * 0.33 * i, ['p', a.id, how], how); };
  C.sickTend = (p, q) => { tendOne(p, q, 'tendedby'); tendOne(q, p, 'tend'); };     // p tends q
  const talkOne = (a, b) => { const c = caseOf(a); if (!c) return; const i = inf(c, S.t); if (i <= 0) return; const s = strain(c.s); expose(b, s, ILL[s.k].air * 1.5 * (5 / 60) * i, ['p', a.id, 'talk'], 'talk'); };
  C.sickTalk = (p, q) => {
    if (!(p.inc || p.sick?.s || q.inc || q.sick?.s) || p.asleep || q.asleep) return;
    talkOne(p, q); talkOne(q, p);
  };
  // Tending eases a fever and saves lives (death x0.7), but once a day: it lowers the peak and the present severity a little.
  C.sickHeal = (q, s) => { const c = q.sick; if (!c) return; const day = calendar().day; if (c.tn !== day) { const e = (ILL[c.k]?.ease ?? 1) * s / 3; c.pk = r3(Math.max(Math.min(c.pk, 0.12), c.pk - e)); c.sev = r3(Math.max(Math.min(c.sev, 0.05), c.sev - e)); } c.tended = true; c.tn = day; };      // (tending eases down to a floor, never up to it: one nearly well, tended each day, was held at 0.05 and never got up)
  // (build 42) Help the sick: a blessing eases a case at once: its peak is halved, and how bad it is now is halved, or
  // brought down by 0.15 if that is less (never under 0.05, never up). Kept with the case: [when, the blessing's event, how
  // bad before, after]; the card says when it eased. It does not end the case: it runs its course from there, lighter.
  C.sickEase = (p, ev) => { const c = p.sick; if (!c) return null; const sev0 = c.sev; c.pk = r3(Math.max(0.05, Math.min(c.pk, c.pk * 0.5))); c.sev = r3(Math.min(sev0, Math.max(0.05, Math.min(sev0 * 0.5, sev0 - 0.15)))); c.eased = [S.t, ev, sev0, c.sev]; return c; };
  C.illWord = (k) => ILL[k].name.replace(/^(?:a|the) /, '');
  C.sickBody = (p, b) => { if (!b || !b.ill || S.t > b.ill.until) return; const s = strain(b.ill.s); if (!s) return; const K = ILL[s.k]; expose(p, s, K.touch * K.body, ['b', b.id, 'body'], 'body'); };

  // --- the sick are given water --------------------------------------------------------------------------------
  // One who lies sick and grows thirsty (THIRSTY) is brought water: by a housemate who is awake, well and not in the middle
  // of something that cannot wait (running from wolves, facing one, fighting a fire), else by kin or a friend in the village,
  // else by its healer. Each hour the village knows who lies sick and thirsty (v.thirsty, kept with the world), and whoever
  // should bring them water weighs it the next time they choose; the water comes from the village jar, or from the water
  // when the jar is dry, carried to the bedside and given kneeling. The drink takes whatever fouled it, by the jar's route
  // or the water's, and the one who brings it is close by the sick for a while, by the tending route. With nobody to bring
  // it, one parched (PARCHED, see sim.js rouse and decide) gets up once to drink and goes back to bed.
  // THIRSTY: water is brought once thirst is under 0.35, some three hours awake (0.133 an hour) past where one well
  // would go to drink for themselves (0.55, sim.js decide) and short of where thirst begins to tell on their mood (0.2,
  // sim.js moodOf); one asleep (0.06 an hour) comes to it from 0.95 in ten hours, about a night.
  const THIRSTY = 0.35;
  const URGENT = new Set(['flee', 'fight', 'raid', 'douse']), AWAY = new Set(['trade', 'found', 'settle']);
  const abedSick = (q) => !q.gone && !!q.sick && q.asleep && !!q.task && !!q.task.abed;
  // (one who could bring it: awake, well, big enough, in the village, empty-handed, not away, not at something urgent, not
  // already bringing water to someone)
  const canBring = (c, q) => c !== q && !c.gone && !c.asleep && !c.sick && c.age >= HELPS && c.village === q.village && !c.carry && !(c.task && (URGENT.has(c.task.k) || AWAY.has(c.task.k) || c.task.k === 'bringwater'));
  const housemates = (q) => (q.home ? S.people.filter((c) => c !== q && !c.gone && c.home === q.home) : []);
  const far = (c, q) => { const a = C.pos(c), b = C.pos(q); return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  // Who should bring q water now: the nearest housemate who can; else of kin and friends (liking 0.3 or more) who can, the
  // one who cares most; else the village's healer (the grown villager best at healing), if they can.
  function carerFor(q) {
    let best = null, bs = 0;
    for (const c of housemates(q)) { if (!canBring(c, q)) continue; const d = far(c, q); if (!best || d < bs || (d === bs && c.id < best.id)) { best = c; bs = d; } }
    if (best) return best;
    for (const c of S.people) {
      if (!canBring(c, q)) continue; const k = C.kin(c, q) || c.spouse === q.id, a = c.rel[q.id]?.a ?? 0; if (!k && a < 0.3) continue;
      const sc = (k ? 1 : 0) + a; if (!best || sc > bs || (sc === bs && c.id < best.id)) { best = c; bs = sc; }
    }
    if (best) return best;
    let h = null; for (const c of S.people) if (c !== q && !c.gone && c.village === q.village && c.age >= ADULT && (!h || c.skill.heal > h.skill.heal || (c.skill.heal === h.skill.heal && c.id < h.id))) h = c;
    return h && canBring(h, q) ? h : null;
  }
  C.waterComing = (q) => S.people.some((c) => !c.gone && c.task && c.task.k === 'bringwater' && c.task.water === q.id);
  C.waterCarer = carerFor;
  // The reason, from what the one bringing it knows: a housemate who saw their last drink (awake under the same roof, or
  // close by out of doors: sim.js drankNow) knows when it was, and one who did not knows only that they lie there thirsty;
  // anyone knows who lies sick and who is at home to see to them. (One with no roof of their own is not said to have nobody
  // "at home"; where all of their house are asleep, as before dawn, that is what is said; otherwise nobody at home is free
  // to: none is there, or those who are are busy, sick, too small, or asleep.)
  function waterWhy(p, q) {
    const ill = ILL[q.sick.k].name, her = q.sex === 'f' ? 'her' : 'him';
    if (p.home && p.home === q.home) return q.drank != null && q.drankBy && q.drankBy.includes(p.id) ? `${q.name} lies sick with ${ill} and has had nothing to drink ${C.sinceWhen(q.drank)}` : `${q.name} lies sick with ${ill} and is thirsty`;
    if (!q.home) return `${q.name} lies sick with ${ill}, with no roof of ${q.sex === 'f' ? 'her' : 'his'} own and nobody to bring ${her} water`;
    const mates = housemates(q);
    if (mates.length && mates.every((c) => c.asleep)) return `${q.name} lies sick with ${ill}, and everyone at home is asleep`;
    return `${q.name} lies sick with ${ill}, with nobody at home free to bring ${her} water`;      // (away, busy, sick, too small, or asleep with a little one awake)
  }
  // The one lying sick and thirsty whom p should bring water to now, if any (the first on the village's list p is the carer for)
  function waterTo(p, v) {
    if (p.sick || p.carry || p.asleep || !v.thirsty) return null;
    for (const id of v.thirsty) {
      const q = C.living(id); if (!q || q === p || q.village !== v.id || !abedSick(q)) continue;
      C.settle(q); if (q.need.thirst >= THIRSTY || C.waterComing(q) || carerFor(q) !== p) continue;
      return q;
    }
    return null;
  }
  C.waterOption = (p, v, add) => { const q = waterTo(p, v); if (q) add(1.3, 'bring water', () => bring(p, v, q), waterWhy(p, q)); };
  C.waterDue = (p, v) => !!waterTo(p, v);
  // To the jar (or the water, when the jar is believed dry), then to the bedside: in at the door, or beside them where they lie.
  const drawSteps = (p, v, id) => { const w = C.waterFor(p, v); return w ? [['go', w.x, w.z], ['face', w.fx, w.fz], ['do', 20, 'lift'], ['fx', 'drawFor', id]] : null; };
  function bring(p, v, q) {
    const seen = C.look(p, v), fetch = seen.water > 0 ? [['go', ...C.yardAt(v, -0.9, 0.5)], ['face', ...C.yardAt(v, -0.9, -1)], ['do', 8, 'lift'], ['fx', 'dipFor', q.id]] : drawSteps(p, v, q.id);
    if (!fetch) return false;
    const hb = q.in ? C.building(q.in) : null, at = C.pos(q), to = hb ? [['go', ...C.door(hb)], ['in', hb.id]] : [['go', at[0] - 0.6, at[1] - 0.3], ['face', at[0], at[1]]];      // (out of doors, kneeling on the far side of them from the view, which looks from +x +z, so the cup shows)
    C.plan(p, 'bringwater', [['fx', 'bucket'], ...fetch, ...to, ['fx', 'giveWater', q.id], ['do', 30, 'tend']], `Fetching water for ${q.name}.`);
    if (p.task && p.task.k === 'bringwater') p.task.water = q.id;
  }
  const FX = C.FX;
  // (at the jar: a cupful dipped, carrying what fouls the jar; a dry jar sends them on to the water)
  FX.dipFor = (p, id) => {
    const v = village(p.village); C.settle(p);
    if (!v || v.stock.water < 1) { if (v) C.look(p, v, true); note(p, 'The jar is dry.'); const s = v && drawSteps(p, v, id); if (!s) return false; p.task.steps.splice(p.task.i + 1, 0, ...s); return; }
    v.stock.water--; const j = v.jarFoul; p.carry = ['water', 1, j ? j[0] : 0, j && j[1] ? (j[1].length > 5 ? j[1].slice(0, 5) : j[1]) : null, 'jar']; C.look(p, v, true);
  };
  // (at the water: a cupful drawn, carrying what fouls the water there)
  FX.drawFor = (p) => { C.settle(p); p.carry = ['water', 1, 0, null, 'water']; C.sickFill(p); };
  const beside = (p, q) => (p.in || q.in ? !!p.in && p.in === q.in : far(p, q) <= 2.5);
  FX.giveWater = (p, id) => {
    const q = C.living(id), name = q ? q.name : C.anyone(id)?.name ?? 'them';
    if (!q) { note(p, `${name} is dead.`); p.carry = null; return false; }
    // (not where they lay: the cup goes back to the jar and is poured in, as any carried water is, rather than kept in hand)
    if (!beside(p, q)) {
      note(p, `Could not find ${name}.`); const v = village(p.village), t = p.task; if (!v || !p.carry || !t) { p.carry = null; return false; }
      t.steps.splice(t.i + 1, t.steps.length, ...(p.in ? [['out']] : []), ['go', ...C.yardAt(v, -0.9, 0.5)], ['face', ...C.yardAt(v, -0.9, -1)], ['do', 6, 'lift'], ['fx', 'pour']);
      p.say = `Could not find ${name}. Taking the water back to the jar.`; return;
    }
    C.settle(q); const c = p.carry; p.carry = null;
    q.need.thirst = Math.min(1, q.need.thirst + 0.6); C.drankNow(q); q.brought = [p.id, S.t];
    if (c && c[2] > 0 && c[3]) expose(q, fluxStrain(), ILL.flux.water * c[2], c[3], c[4] === 'jar' ? 'jar' : 'water');      // (the drink takes what fouled it, as any drink does)
    C.sickTend(p, q);                                                         // (and the two are close a while: whatever either carries)
    if (C.courtable(q, p)) C.courtNote(q, p, 'k');                          // (a kindness, for a courtship's reasons: build 34)
    const said = `${p.name} brought me water.`; note(q, said); note(p, `Brought ${q.name} water.`); p.say = `Giving ${q.name} water.`;
    // (woken to drink it, sitting up a moment, and lying down again)
    const t = q.task, st = t && t.steps[t.i];
    if (q.asleep && st && st[0] === 'sleep') { q.asleep = false; q.say = said; t.steps.splice(t.i, 0, ['do', 30, 'drink']); t.t0 = t.t1 = 0; C.wake(q, S.ms); }
  };

  // --- water: what fouls a drinking place, worked out from what is there, never stored ---------------------------
  // The river runs toward larger z; a lake or the well takes only what is close.
  function upstream(sx, sz, x, z, near) { const d = dist(sx, sz, x, z); if (d < near) return 1 - d / (near * 1.5); if (sz > z + 3 || z - sz > 45 || Math.abs(sx - x) > 20) return 0; return 0.6 * (1 - (z - sz) / 60); }
  const wet = new Map();                                                    // (whether water lies within 6 m of a cell: the land's kinds never change)
  const byWater = (x, z) => {
    const cx = Math.floor(x), cz = Math.floor(z), key = IX(cx, cz); let r = wet.get(key);
    if (r === undefined) { r = false; for (let dz = -6; dz <= 6 && !r; dz++) for (let dx = -6; dx <= 6; dx++) { const tx = cx + dx, tz = cz + dz; if (C.T.inside(tx, tz) && L.kind[IX(tx, tz)] <= SHALLOW) { r = true; break; } } wet.set(key, r); }
    return r;
  };
  const wellAt = (x, z, r) => S.buildings.find((b) => b.kind === 'well' && b.prog >= 1 && dist(b.x + 0.5, b.z + 0.5, x, z) < r);
  // How much of what lies at (sx, sz) reaches water drawn at (x, z): a well only what seeps from close by.
  const reach = (well, sx, sz, x, z, near) => { if (well) { const d = dist(sx, sz, x, z); return d < 12 ? 0.3 * (1 - d / 12) : 0; } const u = upstream(sx, sz, x, z, near); return u > 0 && byWater(sx, sz) ? u : 0; };
  // A drinking place's fixed facts, kept while the buildings stand as they are (C.buildRev: one raised, finished or razed):
  // whether it is a well, its homes within 30 m by village, and the graves whose seepage reaches it with how much of it
  // does (the land never changes and graves are only ever added, so each grave is looked at once). Nothing here is stored
  // in S; whatever changes from one drink to the next (fresh graves, bodies, carcasses, weather, the sick) is read each time.
  let spots = new Map(), nSpots = 0;
  function spotOf(x, z) {
    let m = spots.get(x); if (!m) { if (nSpots > 600) { spots = new Map(); nSpots = 0; } spots.set(x, (m = new Map())); }
    let sp = m.get(z);
    if (!sp || sp.rev !== C.buildRev || sp.nb !== S.buildings.length) {
      const well = !!wellAt(x, z, 2.5); let homes = null;
      for (const b of S.buildings) if (HOME[b.kind] && b.prog >= 1 && Math.abs(b.x + 1 - x) < 30 && Math.abs(b.z + 1 - z) < 30 && dist(b.x + 1, b.z + 1, x, z) < 30) { homes ??= new Map(); homes.set(b.v, (homes.get(b.v) || 0) + 1); }
      if (!sp) nSpots++;
      sp = { rev: C.buildRev, nb: S.buildings.length, well, homes, gs: null, gn: 0, g: [] }; m.set(z, sp);
    }
    const G = S.graves; if (sp.gs !== G || sp.gn > G.length) { sp.gs = G; sp.gn = 0; sp.g = []; }
    for (; sp.gn < G.length; sp.gn++) { const g = G[sp.gn], r = reach(sp.well, g.x + 0.5, g.z + 0.5, x, z, 10); if (r > 0) sp.g.push(g, r); }
    return sp;
  }
  // (what the last read found, so that a drink makes nothing it does not keep: the total, rounded as foulAt gives it, and
  // the source that fouls it most with how much)
  let FT = 0, FK = '', FI = 0, FV = 0;
  function foulRead(x, z) {
    const sp = spotOf(x, z), well = sp.well; let tot = 0, any = false; FK = ''; FI = 0; FV = 0;
    const add = (f, kind, id) => { if (f <= 0) return; tot += f; if (!any || f > FV) { any = true; FK = kind; FI = id; FV = f; } };
    for (let i = 0, g = sp.g; i < g.length; i += 2) { const gr = g[i], fresh = S.t - gr.t < 90 * DAY, f0 = fresh ? 2 + (/flux/.test(S.dead[gr.who]?.cause || '') ? 10 : 0) : 0.3; add(f0 * g[i + 1], 'grave', gr.who); }   // only the belly sickness fouls water from the grave
    for (const b of S.bodies) if (!b.held) add((15 + (b.ill && strain(b.ill.s)?.k === 'flux' ? 20 : 0)) * reach(well, b.x, b.z, x, z, 8), 'body', b.id);   // any body rots into the water; a flux body far worse
    for (const it of S.items) if (it.type === 'carcass') add(10 * reach(well, it.x, it.z, x, z, 8), 'carcass', it.id);
    // the village's own waste: homes within 30 m of where the water is drawn (rain washes it in); a well takes a third.
    // What grows in it grows faster in the warm, doubling for each ten degrees above 12 (the Q10 of 2 that most growth
    // keeps: x2.3 at 24 degrees, x3 at 28). (Build 24; before it the rise was 1 + (T - 12)/4, five-fold by 28 degrees,
    // half again as steep as growth goes.)
    const homes = sp.homes;
    if (homes) for (const v of S.villages) { const n = homes.get(v.id); if (n && v.pop) add(0.08 * n * (S.weather.wet ? 1.5 : 1) * 2 ** (Math.max(0, S.weather.temp - 12) / 10) * (well ? 0.3 : 1), 'village', v.id); }
    if (S.outbreaks.some((o) => !o.t1 && o.k === 'flux')) for (const p of S.people) { if (p.gone || !p.sick?.s || p.sick.k !== 'flux' || p.sick.st !== 1) continue; const h = C.home(p), hx = h ? h.x + 1 : p.x, hz = h ? h.z + 1 : p.z; add(25 * reach(well, hx, hz, x, z, 12), 'sick', p.id); }
    FT = r3(tot); if (!any) FK = '';
    return sp;
  }
  // (the source as a drink or a bucket records it, ['w', x, z, kind, id]: one kept per drinking place while it is the same
  // source, so that a hundred drinks there share it; nothing ever changes a source once made)
  const ref5 = (sp, x, z) => { let m = sp.m5; if (!m || m[3] !== FK || m[4] !== FI) sp.m5 = m = ['w', Math.round(x), Math.round(z), FK, FI]; return m; };
  function foulAt(x, z) { foulRead(x, z); return [FT, FK ? ['w', Math.round(x), Math.round(z), FK, FI, FV] : null]; }
  C.foulAt = foulAt;
  // (build 49) why the water carried it, kept as it took (q.inc.fwWhy, then the case's line, d.fw), for water fouled by the
  // village's own houses: [homes, wet, warm]: how many homes of that village stand within 30 m of where it was drawn (what
  // they throw out soaks or washes into it), and for a drink at the water itself (not from the jar, filled earlier) whether
  // the ground was wet with rain (1, else 0) and the warmth in whole degrees as it was drunk (-1 and null from the jar).
  // The other kinds need nothing kept: a grave, a body, a carcass and a sick neighbour's house are on record.
  // (the homes of village vid within 30 m of (x, z), as spotOf counts them, worked out afresh: nothing kept)
  const homesBy = (x, z, vid) => { let n = 0; for (const b of S.buildings) if (HOME[b.kind] && b.prog >= 1 && b.v === vid && Math.abs(b.x + 1 - x) < 30 && Math.abs(b.z + 1 - z) < 30 && dist(b.x + 1, b.z + 1, x, z) < 30) n++; return n; };
  C.homesBy = homesBy;
  function foulWhy(src, how) {
    if (!src || src[0] !== 'w' || src[3] !== 'village') return null;
    const n = homesBy(src[1], src[2], src[4]);
    return how === 'water' ? [n, S.weather.wet ? 1 : 0, Math.round(S.weather.temp)] : [n, -1, null];
  }
  C.foulWhy = foulWhy;
  C.sickDrink = (p, jar) => {
    const v = village(p.village); let f = 0, src = null;
    if (jar) { const j = v && v.jarFoul; if (!j) return; f = j[0]; src = j[1]; if (src && src.length > 5) src = src.slice(0, 5); }
    else { const sp = foulRead(p.x, p.z); f = FT; if (f > 0 && FK) src = ref5(sp, p.x, p.z); }
    if (f > 0 && src) expose(p, fluxStrain(), ILL.flux.water * f, src, jar ? 'jar' : 'water');
  };
  C.sickFill = (p) => { if (!p.carry) return; const sp = foulRead(p.x, p.z); if (FT > 0) { p.carry[2] = FT; p.carry[3] = ref5(sp, p.x, p.z); } };
  C.sickPour = (p, n, before) => {
    const v = village(p.village); if (!v) return; const f = p.carry?.[2] || 0, src = p.carry?.[3] || null, j = v.jarFoul || [0, null], tot = before + n;
    if (!f && !j[0]) return; const mix = r3((j[0] * before + f * n) / Math.max(1, tot));
    if (mix > 0.001) v.jarFoul = [mix, f * n >= j[0] * before ? src : j[1]]; else v.jarFoul = undefined;
  };
  // Food: meat from a carcass that lay too long, or a pot cooked by someone with the flux.
  C.sickMeat = (p, it) => { if (!it || !p.carry) return; const h = S.t - it.t; if (h > 36 || it.wild) { const v = village(p.village); if (!v) return; v.badMeat = Math.min(60, (v.badMeat || 0) + (p.carry[1] || 1)); v.badSrc = ['f', it.id, 'meat', Math.round(h / DAY), it.wild ? 1 : 0]; } };
  // A pot cooked by one sick with the flux carries it to whoever eats from it for 30 hours; one cooked by someone well
  // after them is brought to the boil again, which kills what the sick cook's hands left in it. (Build 24; before it the
  // fouling stayed the full 30 hours whoever cooked in between.)
  C.sickCooked = (p) => { const c = p.sick, v = village(p.village); if (!v) return; if (c && c.s && c.k === 'flux' && c.st === 1) v.potFoul = [p.id, Math.round(S.t)]; else if (v.potFoul) v.potFoul = undefined; };
  C.sickAte = (p, f) => {
    const v = village(p.village); if (!v) return;
    if (f === 'meat' && v.badMeat > 0) { const src = v.badSrc || ['f', 0, 'meat', 2, 0]; v.badMeat--; if (v.badMeat <= 0) { v.badMeat = undefined; v.badSrc = undefined; } expose(p, fluxStrain(), 0.04, src, 'meat'); }
    if (f === 'stew' && v.potFoul && S.t - v.potFoul[1] < 30 && v.potFoul[0] !== p.id) expose(p, fluxStrain(), 0.02, ['f', v.potFoul[0], 'pot'], 'pot');
  };

  // --- cold and wet: a chill builds while someone is wet and cold, and passes when they are warm again ----------
  C.sickChill = (p) => {
    if (p.gone || p.age < WALKS || p.sick || p.inc) return;
    const n = p.need, soaked = (p.soak || 0) > S.t;
    if (!p.chl && n.warm >= 0.45 && !soaked) return;                         // (the quickest way out first: warm, dry and no chill building)
    const out = !p.in, wetNow = (out && S.weather.kind !== 'clear') || soaked, temp = S.weather.temp;
    let load = 0, how = '';
    if (out && wetNow && n.warm < 0.45) { load = (0.45 - n.warm) * 1.5 * (p.coat > 0 ? 0.6 : 1); how = soaked ? p.soakHow || 'river' : S.weather.kind; }
    if (out && p.asleep && temp < 6) { const l = 0.12 * (6 - temp) / 6 * (p.coat > 0 ? 0.6 : 1); if (l > load) how = 'sleptout'; load += l; }
    if (!load && n.warm < 0.15) { load = 0.3 * (0.15 - n.warm) / 0.15; how = 'cold'; }
    if (!load && p.in && p.asleep && n.warm < 0.3) { load = 0.12 * (0.3 - n.warm) / 0.3; how = 'coldhouse'; }
    const c = p.chl || [0, '', 0];
    if (load > 0) { const step = r3(load * 0.4); c[0] = r3(c[0] + load * 0.4 * (1 + 0.6 * clamp((p.hungry || 0) / 200)) * (p.age > ELDER || p.age < 5 ? 1.3 : 1)); if (step > (c[2] || 0) || !c[1]) { c[1] = how; c[2] = step; } p.chl = c; }
    else if (p.chl) { c[0] = r3(c[0] * (n.warm > 0.6 ? 0.85 : 0.97)); if (c[0] < 0.01) p.chl = undefined; }
    if (p.chl && 1 - expNeg(p.chl[0]) > h01(p.id, 11, p.chn || 0)) {
      p.chn = (p.chn || 0) + 1; const how2 = p.chl[1]; p.chl = undefined;
      let e = 0; for (let i = S.events.length - 1; i >= 0; i--) { const x = S.events[i]; if (S.t - x.t >= 3 * DAY) break; if (x.type === 'frost' || x.type === 'storm') { e = x.id; break; } }
      onset(p, { k: 'chill', src: ['c', how2, e], how: how2 });
    }
  };
  C.sickSoak = (p, how) => { if (S.weather.temp < 8 && p.age >= WALKS) { p.soak = r3(S.t + 4); p.soakHow = how; } };

  // --- a case begins: the first fever, the event, the outbreak -------------------------------------------------
  // The event of the case a source had: from the outbreaks' rows (a person, the body of one, a pot, a house by the water),
  // or the earlier case itself (a cough gone to the chest), or the root's own event (a stranger's coming, a storm).
  // (the row of id's case of strain sid that had begun, unseen or not, by t: the outbreak itself may open later, when that
  // case's first fever comes, after it has already been passed on)
  function rowOf(id, sid, t) {
    for (let i = S.outbreaks.length - 1; i >= 0; i--) { const ob = S.outbreaks[i]; if (ob.s !== sid || !ob.cases) continue; for (const r of ob.cases) if (r[0] === id && r[3] <= t) return r; }
    return null;
  }
  const srcId = (src) => (!src ? 0 : src[0] === 'p' || src[0] === 'b' || (src[0] === 'f' && src[2] === 'pot') ? src[1] : src[0] === 'w' && src[3] === 'sick' ? src[4] : 0);
  function srcEvent(src, sid, t = S.t) {
    if (!src) return 0;
    const id = srcId(src); if (id) { const r = sid && rowOf(id, sid, t); if (r) return r[8] || 0; return 0; }
    if (src[0] === 'x' || src[0] === 't' || src[0] === 'r' || src[0] === '?') return src[1] || 0;
    if (src[0] === 'c' || src[0] === 'k') return src[2] || 0;
    if (src[0] === 'w' && src[3] === 'grave') return S.dead[src[4]]?.ev || 0;
    if (src[0] === 'w' && src[3] === 'body') return S.dead[src[4]]?.ev || 0;
    return 0;
  }
  // The generation of a case: one more than the case it came from (a person, alive or dead, or the body of one).
  function genOf(src, sid, t) { const id = srcId(src); if (!id || !sid) return 0; const r = rowOf(id, sid, t); return r ? (r[6] || 0) + 1 : 0; }
  const caseText = (k) => (k === 'chill' ? 'Chilled to the bone and shaking.' : k === 'cough' ? 'A cough I cannot shake.' : k === 'flux' ? 'My belly is turned to water.' : 'I am burning up.');
  function onset(p, o) {
    const k = o.s ? strain(o.s).k : o.k, K = ILL[k], u = h01(p.id, o.s || k.length, 9 + (p.exn || 0) + (p.chn || 0));
    const c = { s: o.s || 0, k, st: 1, t0: o.t0 ?? r3(S.t), on: Math.round(S.t), sev: 0.1, pk: r3(clamp(lerp(K.pk, u) * frail(p), 0.05, 1)), dur: Math.max(2, Math.round(lerp(K.dur, h01(p.id, 3, p.exn || 0)))), d: 0, src: o.src, how: o.how, hours: o.hours || 0, days: o.days || 0, ob: 0, ev: 0, gen: 0 };
    if (p.sick && p.sick.k === 'chill' && k !== 'chill') p.chilled = Math.round(S.t + 5 * DAY);
    if (o.from) { c.ob = o.from.ob; c.cs = o.from.s || o.from.cs || 0; c.gen = o.from.gen; }
    p.sick = c; p.inc = undefined;
    const v = village(p.village);
    if (!o.from) c.gen = genOf(o.src, c.s, c.t0);
    const be = o.from ? o.from.ev : srcEvent(o.src, c.s, c.t0), why = whyText(p, c);
    let ob = null;
    if (c.s && v) {
      const s = strain(c.s); s.n++; s.last = S.t;
      ob = S.outbreaks.find((x) => x.v === v.id && x.s === c.s && !x.t1);
      if (!ob) { ob = { id: S.next++, v: v.id, s: c.s, k, t0: S.t, t1: 0, first: p.id, src: o.src, why, n: 0, dead: 0, other: 0, pop0: v.pop, cases: [], ev: 0, last: S.t, say: null }; S.outbreaks.push(ob); }
      ob.n++; ob.last = S.t; c.ob = ob.id;
    }
    const d = { src: o.src, why, ob: c.ob || 0, k, s: c.s || c.cs || 0, ...(o.fw ? { fw: o.fw } : {}) };
    if (!v) c.ev = 0;
    else if (ob && ob.n === 1 && k !== 'flux') {
      ob.say = guess(v, p, ob);
      c.ev = ob.ev = emit('sick', `${cap(K.name)} has come to ${v.name}: ${p.name} has it. ${ob.say.text}`, { who: [p.id], v: v.id, x: p.x, z: p.z, because: [be], w: 2, d });
      v.cond.sick = ob.ev;
    } else if (ob && k === 'flux' && ob.n === 2) {
      ob.say = guess(v, C.anyone(ob.first) || p, ob);
      c.ev = ob.ev = emit('sick', `The flux is going round ${v.name}. ${p.name} has it now. ${ob.say.text}`, { who: [p.id, ob.first], v: v.id, because: [be], w: 2, d });
      v.cond.sick = ob.ev;
    } else {
      c.ev = emit('ill', `${p.name} fell ill with ${K.name}.`, { who: [p.id], v: v.id, because: [be], w: 1, d });
    }
    if (ob && ob.cases && ob.cases.length < 64) ob.cases.push([p.id, o.src, o.how, c.t0, c.on, 0, c.gen, c.days, c.ev]);
    note(p, caseText(k));
    think(p, 'sick', -0.12, c.dur * DAY, c.ev);
    abedSay(p);
    if (recs.length) tell('onset', { p, c, ev: c.ev });
  }
  C.onset = onset;

  // What the village makes of it when it starts: what they could see, not what happened. Right by accident, or wrong.
  function guess(v, p, ob) {
    const opts = [], t = S.t;
    let came = null; for (let i = S.events.length - 1; i >= 0; i--) { const e = S.events[i]; if (t - e.t >= 21 * DAY) break; if (e.v === v.id && (e.type === 'stranger' || e.type === 'trader')) { came = e; break; } }
    if (came) { const who = came.type === 'stranger' ? C.anyone(came.who[0]) : null, ill = who && C.living(who.id)?.sick; opts.push([1.0 + (ill ? 0.6 : 0), 'stranger', who ? who.id : 0, who ? `They say ${who.name} brought it over the hills.` : 'They say the trader brought it.', came.id, !!ill && (ill.s === ob.s || ill.cs === ob.s)]); }
    let buried = null; for (let i = S.events.length - 1; i >= 0; i--) { const e = S.events[i]; if (t - e.t >= 14 * DAY) break; if (e.type === 'burial' && e.who[0] === p.id) { buried = e; break; } }
    if (buried) opts.push([0.8, 'dead', buried.who[1], `They say it came off ${C.anyone(buried.who[1])?.name ?? 'the dead'} when ${p.name} buried them.`]);
    if (!v.has.well && S.graves.some((g) => g.v === v.id && byWater(g.x + 0.5, g.z + 0.5))) opts.push([0.5, 'river', 0, 'They say the river is bad below the graves.']);
    if (ob.k === 'flux' && v.badMeat) opts.push([0.5, 'meat', 0, 'They say it was the meat.']);
    if (!opts.length) {
      const folk = C.adults(v).filter((q) => q.id !== p.id);
      const odd = best(folk, (q) => -folk.reduce((a, r) => a + (r.rel[q.id]?.a ?? 0), 0) + (S.t - (q.joined || 0) < YEAR ? 0.5 : 0) + h01(q.id, 21, v.id) * 0.3);
      if (odd && h01(p.id, 23, ob.id) < 0.35) opts.push([0.3, 'curse', odd.id, `They say ${odd.name} has the evil eye.`]); else opts.push([0.2, 'none', 0, 'They say nobody knows where it came from.']);
    }
    let tot = 0; for (const o of opts) tot += o[0]; let x = h01(p.id, 29, ob.id) * tot, o = opts[0]; for (const y of opts) { x -= y[0]; if (x <= 0) { o = y; break; } }
    const right = rightOf(o, ob.src);
    return { k: o[1], ref: o[2], text: o[3], right, ...(right && o[5] ? { seen: 1 } : {}) };      // (seen: right because the one named was plainly sick with it, not by luck)
  }
  // (right only when the guess names the very source: the coming that brought it, the body it came off; a stranger who
  // came and is not the one, or the pot taken for the meat, is wrong whatever its kind)
  const rightOf = (o, src) => { const k = trueKind(src); return o[1] === k && (k === 'stranger' ? o[4] === src[1] : k === 'dead' ? o[2] === src[1] : true); };
  const trueKind = (src) => (!src ? 'none' : src[0] === 'x' || src[0] === 't' ? 'stranger' : src[0] === 'b' ? 'dead' : src[0] === 'w' ? (src[3] === 'grave' ? 'river' : 'water') : src[0] === 'f' ? (src[2] === 'pot' ? 'pot' : 'meat') : src[0] === 'p' ? 'person' : src[0] === 'c' ? 'cold' : 'none');
  C.sickSay = (v, ob) => (ob && ob.say) || null;
  C.sickGuess = guess;

  // --- lying abed: the line says how long, and stays true while they lie there ------------------------------------
  C.abedLine = (p) => { const c = p.sick; return c ? `Lying abed: ${ILL[c.k].ing}, day ${c.d + 1}.` : 'Asleep.'; };
  function abedSay(p) { if (p.asleep && ABED.test(p.say || '')) { const t = p.sick ? C.abedLine(p) : 'Asleep.'; if (t !== p.say) p.say = t; } }

  // --- the day: each case runs its course ----------------------------------------------------------------------
  C.sickDaily = (p) => {
    if (p.gone) return;
    if (p.ex) { const ep = epoch(); for (const k of Object.keys(p.ex)) { const e = p.ex[k]; if (e.ep !== ep && !S.outbreaks.some((o) => !o.t1 && o.s === +k && o.v === p.village)) delete p.ex[k]; } if (!Object.keys(p.ex).length) p.ex = undefined; }
    if (p.inc && S.t >= p.inc.on) { const i = p.inc; onset(p, { s: i.s, src: i.src, how: i.how, t0: i.t0, hours: i.hours, days: i.days, fw: i.fwWhy }); }
    // wounds can fester: untended, deep and dirty
    if (!p.sick && p.wounds.length) { let day = -1; for (const w of p.wounds) { if (w.sev <= 0.5 || p.sick) continue; if (day < 0) day = calendar().day; if (p.tended !== day && rnd(S) < 0.025) onset(p, { k: 'rot', src: ['r', w.ev || 0, w.part], how: 'wound' }); } }
    const c = p.sick; if (!c) return;
    const K = ILL[c.k]; c.d++;
    // rise to the peak over the first 35% of the course in whole days, then fall
    const up = Math.max(1, Math.round(0.35 * c.dur)), rise = c.d <= up, tendedToday = c.tn === calendar().day || c.tended;
    c.sev = r3(rise ? c.sev + (c.pk - 0.1) / up : c.sev - c.pk / Math.max(1, c.dur - up));
    c.tended = false;
    if (K.chest && c.k !== 'chest') {
      const age = p.age >= ELDER + 10 ? 5 : p.age >= ELDER ? 3 : p.age < 2 ? 3 : p.age < 5 ? 1.8 : 1, ch = K.chest * age * ((p.hungry || 0) > 60 ? 2 : 1) * (p.need.warm < 0.3 ? 2 : 1) * (tendedToday ? 0.7 : 1.2);
      if (rnd(S) < ch) { const old = c; p.lastCase = { s: old.s, k: old.k, gen: old.gen, ev: old.ev, on: old.on }; onset(p, { k: 'chest', src: ['k', old.k, old.ev], how: 'chest', from: old }); return; }
    }
    if (c.sev <= 0 && !rise) return recover(p, c);
    abedSay(p);
    const dth = K.dth || 0.7;
    if (K.K && c.sev > dth) { const age = p.age < 3 || p.age > ELDER + 10 ? 1.5 : p.age > ELDER || p.age < 7 ? 1.2 : 1; if (rnd(S) < K.K * (c.sev - dth + 0.1) / 0.4 * age * (tendedToday ? 0.7 : 1.4) * (p.need.thirst < 0.2 ? 1.5 : 1)) return C.die(p, `of ${K.name}`, c.ev); }
  };
  function recover(p, c) {
    const sid = c.s || c.cs || 0, s = sid && strain(sid), K = ILL[c.k], KI = s ? ILL[s.k] : K;        // a lung fever ends its cough too: immunity to that strain
    if (p.imm) { for (const k of Object.keys(p.imm)) if (p.imm[k] <= S.t) delete p.imm[k]; if (!Object.keys(p.imm).length) p.imm = undefined; }
    if (s && KI.imm) (p.imm || (p.imm = {}))[s.id] = Math.round(S.t + (KI.imm >= 999 ? 200 * YEAR : KI.imm * YEAR * (0.75 + 0.5 * h01(p.id, s.id, 31))));
    const ob = obById(c.ob); if (ob && ob.cases) { const row = ob.cases.find((r) => r[0] === p.id && r[5] === 0); if (row) row[5] = 1; }
    if (sid) p.lastCase = { s: sid, k: c.k, gen: c.gen, ev: c.ev, on: c.on }; p.lastIll = c.ev;
    p.sick = null; think(p, 'recovered', 0.1, 6 * DAY); note(p, c.k === 'chill' ? 'Warm through at last.' : `${cap(K.name)} has left me.`);
    abedSay(p);
  }
  // A death while it is still catching leaves a body that can give it to whoever carries and buries it.
  C.sickDeath = (p, e, cause = '') => {
    const c = p.sick; if (!c) return;
    const ob = obById(c.ob), of = cause === `of ${ILL[c.k].name}`;
    if (ob) { if (of) ob.dead++; else ob.other = (ob.other || 0) + 1; const row = ob.cases && ob.cases.find((r) => r[0] === p.id && r[5] === 0); if (row) row[5] = of ? 2 : 3; }
    if (c.s && ILL[c.k].body) { const b = S.bodies.find((x) => x.id === p.id); if (b) b.ill = { s: c.s, until: Math.round(S.t + 5 * DAY) }; }
  };
  // Outbreaks end when nobody has it or is carrying it unseen, a week after the last first fever.
  C.sickVillage = (v) => {
    for (const ob of S.outbreaks) {
      if (ob.t1 || ob.v !== v.id) continue;
      const live = S.people.some((p) => !p.gone && ((p.sick && (p.sick.s === ob.s || p.sick.cs === ob.s || p.sick.ob === ob.id)) || (p.inc && p.inc.s === ob.s && p.village === v.id)));
      if (live || S.t - ob.last < 7 * DAY) continue;
      ob.t1 = S.t; const K = ILL[ob.k], big = ob.dead >= 3 || (ob.n >= 8 && ob.n >= 0.4 * ob.pop0);
      for (const p of S.people) if (p.ex && p.ex[ob.s] && p.village === v.id) { delete p.ex[ob.s]; if (!Object.keys(p.ex).length) p.ex = undefined; }
      if (v.cond.sick && !S.outbreaks.some((o) => !o.t1 && o.v === v.id)) delete v.cond.sick;
      if (ob.n < 2 && !ob.dead) continue;
      const name = big ? nameOf(ob, v) : '';
      if (name) ob.name = name;
      const how = ob.dead ? ` and ${ob.dead} died` : ob.other ? ', and none died of it' : ', and all lived';
      ob.end = emit('outbreak', `${cap(K.name)} has left ${v.name}. ${ob.n} fell ill${how}.${name ? ` They call it ${name}.` : ''}`, { v: v.id, because: [ob.ev], w: big ? 3 : 2, d: { src: ob.src, why: ob.why, ob: ob.id, k: ob.k, s: ob.s },
        tale: big && ob.dead ? { kind: 'pest', tone: 'sorrow', name: '', n: ob.dead, x: name, y: v.name } : null });
    }
    if (v.cond.sick && !S.outbreaks.some((o) => !o.t1 && o.v === v.id)) delete v.cond.sick;
    // (kept: the last 30 outbreaks with their cases; older ones as counts only, and only the named ones once there are many)
    let n = 0; for (const o of S.outbreaks) if (o.cases) n++;
    for (const o of S.outbreaks) { if (n <= 30) break; if (o.t1 && o.cases) { delete o.cases; n--; } }
    if (S.outbreaks.length > 60) S.outbreaks = S.outbreaks.filter((o, i) => !o.t1 || o.cases || o.name || i >= S.outbreaks.length - 60);
  };
  function nameOf(ob, v) {
    const cal = calendar(ob.t0), season = ['Spring', 'Summer', 'Autumn', 'Winter'][cal.season], word = ob.k === 'cough' ? 'Cough' : ob.k === 'flux' ? 'Flux' : 'Fever';
    const who = ob.say?.k === 'stranger' && ob.say.ref ? C.anyone(ob.say.ref) : null;
    if (who) return `${who.name}'s ${word}`;
    if (ob.say?.k === 'river') return `the River ${word}`;
    if (ob.say?.k === 'dead') return `the Grave ${word}`;
    return `the ${season} ${word} of Year ${cal.year}`;
  }

  // --- the true chain, in words. The villagers do not know it; the Chronicle shows it as what really happened. ----
  const SETTING = {
    bed: (a, b) => `${a} shared a bed with ${b}`, house: (a, b, n) => `${a} slept ${n > 1 ? `${n} nights` : 'a night'} under the same roof as ${b}`,
    indoors: (a, b, n) => `${a} was indoors with ${b}${n > 1 ? ` on ${n} days` : ''}`, fire: (a, b, n) => `${a} sat by the fire with ${b}${n > 1 ? ` on ${n} days` : ''}`,
    feast: (a, b) => `${a} sat close to ${b} at the feast`, telling: (a, b) => `${a} sat beside ${b} at a telling`, work: (a, b, n) => `${a} worked side by side with ${b}${n > 1 ? ` on ${n} days` : ''}`,
    play: (a, b, n) => `${a} played with ${b}${n > 1 ? ` on ${n} days` : ''}`, tend: (a, b, n) => `${a} tended ${b}${n > 1 ? ` ${n} times` : ''}`, tendedby: (a, b, n) => `${a} was tended by ${b}${n > 1 ? ` ${n} times` : ''}`,
    talk: (a, b) => `${a} stopped to talk with ${b}`, near: (a, b, n) => (n > 1 ? `${a} was near ${b} on ${n} days` : `${a} passed close by ${b}`),
  };
  const CHILL = { rain: 'was out in the rain, soaked and cold', storm: 'was caught out in the storm, soaked through', snow: 'was out in the snow, wet and frozen', river: 'waded the cold river and did not get dry',
    sleptout: 'slept out of doors on a freezing night', cold: 'was cold to the bone for hours', coldhouse: 'slept cold indoors night after night' };
  function whyText(p, c) {
    const src = c.src, a = p.name; if (!src) return `${a} fell ill.`;
    const ill = ILL[c.s ? strain(c.s)?.k || c.k : c.k].name;
    switch (src[0]) {
      case 'p': {
        const q = C.anyone(src[1]), r = q && c.s ? rowOf(q.id, c.s, c.t0) : null, on = r ? r[4] : q?.sick?.s === c.s ? q.sick.on : null;
        const hidden = on != null && c.t0 < on ? `, before anyone knew ${q.name} was sick` : '', f = SETTING[c.how] || SETTING.near, n = c.how === 'tend' || c.how === 'tendedby' ? Math.max(1, Math.round((c.hours || 0) / 0.33)) : c.days;
        // (who had it comes straight after their name: "sat by the fire with Asa, who had the cough, on 3 days.")
        const who = `${q ? q.name : 'someone'}, who had ${ill}${hidden}`, t = f(a, '\u0000', n);      // (plain names on both sides: no epithet for one and not the other)
        return t.endsWith('\u0000') ? `${t.replace('\u0000', who)}.` : `${t.replace('\u0000', `${who},`)}.`;
      }
      case 'b': {     // ("died of" it only if that is what they died of; "buried" only if this one laid them in the ground)
        const dead = S.dead[src[1]], who = dead?.name ?? 'the dead', of = !!dead && dead.cause === `of ${ill}`;
        let buried = false; for (let i = S.events.length - 1; i >= 0; i--) { const e = S.events[i]; if (dead && e.t < dead.died) break; if (e.type === 'burial' && e.who[0] === p.id && e.who[1] === src[1]) { buried = true; break; } }
        const they = !dead ? 'they' : dead.sex === p.sex ? dead.name : dead.sex === 'f' ? 'she' : 'he';      // (the name again where "he" or "she" could be either of them)
        return `${a} ${buried ? 'carried and buried' : 'carried the body of'} ${who}, who ${of ? `died of ${ill}` : `had ${ill} when ${they} died`}.`;
      }
      case 'w': {
        const what = src[3] === 'grave' ? `the graves, where ${C.anyone(src[4])?.name ?? 'someone'} lies` : src[3] === 'body' ? (C.anyone(src[4]) ? `where ${C.anyone(src[4]).name}'s body lay` : 'where a body lay') : src[3] === 'carcass' ? 'a rotting carcass' : src[3] === 'village' ? `the houses of ${village(src[4])?.name ?? 'a settlement'}` : `${C.anyone(src[4])?.name ?? 'a sick neighbour'}'s house, where the flux was`;
        // (a well: "the well by the graves", "the well among the houses", "the well, close to ..."; the river: "the water below ...")
        const fromWell = !!wellAt(src[1], src[2], 3), well = `the well ${src[3] === 'grave' ? 'by' : src[3] === 'village' ? 'among' : 'close to'} ${what}`;
        if (c.how === 'jar') return fromWell ? `${a} drank from the jar, filled at ${well}.` : `${a} drank from the jar, filled from the water below ${what}.`;
        return fromWell ? `${a} drank from ${well}.` : `${a} drank from the water below ${what}.`;
      }
      case 'f': { if (src[2] !== 'pot') return src[4] ? `${a} ate meat from a beast found dead.` : `${a} ate meat from a carcass that had lain ${dayWord(Math.max(1, src[3] || 1))}.`;
        const cook = C.anyone(src[1]); return `${a} ate from the pot that ${cook ? `${cook.name} cooked while ${cook.sex === p.sex ? cook.name : cook.sex === 'f' ? 'she' : 'he'}` : 'someone cooked while they'} had the flux.`; }
      case 't': return `A trader came to the store coughing, and ${a} stood by the cart.`;
      case 'x': return `${a} came over the hills already carrying ${ill}.`;
      case 'c': return `${a} ${CHILL[src[1]] || 'took a chill'}.`;
      case 'k': return `The ${src[1] === 'chill' ? 'chill' : 'cough'} went to ${a}'s chest.`;
      case 'r': return `The wound ${a} took festered.`;
      default: return `${a} fell ill before anyone kept count.`;
    }
  }
  C.sickWhy = whyText;
  // (build 49) why a drinking place was foul, in words, from the case's own source and what was kept as it took (fw); each
  // { text, ev: null, ids, t (the hour it began, where known), foul: kind }
  function foulLines(src, fw) {
    const well = !!wellAt(src[1], src[2], 3), k = src[3], who = k === 'village' || k === 'carcass' ? null : C.anyone(src[4]);
    if (k === 'village') {
      const v = village(src[4]), V = v ? v.name : 'a settlement', n = fw && fw[0] > 0 ? fw[0] : 0, H = `${n === 1 ? 'a house' : `${n} houses`} of ${V}`;
      let s = n ? (well ? `The well stands among ${H}, and what they throw out seeps down into it` : `The water there runs below ${H}, and what they throw out washes into it`)
        : well ? `What ${V} throws out seeps down into the well` : `What ${V} throws out washes into the water there`;
      if (fw && fw[1] === 1) s += ', and the rain was washing it in';
      if (fw && fw[2] != null && fw[2] >= 18) s += `${fw[1] === 1 ? '; ' : ', and '}the warm days made it worse`;
      return [{ text: `${s}.`, ev: null, ids: [], foul: k }];
    }
    if (k === 'grave') { const g = S.graves.find((x) => x.who === src[4]), dead = S.dead[src[4]], flux = /flux/.test(dead?.cause || ''); return [{ text: `${who ? who.name : 'Someone'} lies buried ${well ? 'close by the well' : 'above the water there'}${flux ? `, dead of the flux` : ''}, and the grave seeps into it.`, ev: null, ids: who ? [who.id] : [], t: g ? g.t : null, foul: k }]; }
    if (k === 'body') { const dead = S.dead[src[4]]; return [{ text: `${who ? who.name : 'Someone'} died${dead && /flux/.test(dead.cause || '') ? ' of the flux' : ''}, and the body lay unburied ${well ? 'by the well' : 'by the water'}.`, ev: null, ids: who ? [who.id] : [], t: dead ? dead.died : null, foul: k }]; }
    if (k === 'carcass') return [{ text: `A dead beast lay rotting ${well ? 'close by the well' : 'in the water above'}.`, ev: null, ids: [], foul: k }];
    return [];
  }
  C.foulLines = foulLines;
  // The Chronicle's 'because' for a sick, ill or outbreak event: up to three links of the true chain, what the village
  // says, and whether that is right. Only from what the events themselves recorded when they happened.
  C.sickBecause = (e) => {
    const d = e && e.d; if (!d || !d.why) return null;
    const ids = (ev, src) => [...(ev?.who || []).slice(0, 1), srcId(src) || (src && src[0] === 'w' && src[3] !== 'village' ? src[4] : 0)].filter(Boolean);
    const lines = [{ text: d.why, ev: e.id, ids: ids(e.type === 'outbreak' ? { who: [obById(d.ob)?.first] } : e, d.src) }]; let x = d, seen = new Set([e.id]);
    while (lines.length < 3) {
      const ev = srcEvent(x.src, x.s, C.eventById(lines[lines.length - 1].ev)?.t ?? S.t), n = ev && C.eventById(ev);
      if (!n || seen.has(n.id)) break; seen.add(n.id);
      if (n.d?.why) { lines.push({ text: n.d.why, ev: n.id, ids: ids(n, n.d.src) }); x = n.d; } else break;
    }
    const ob = obById(d.ob), v = village(e.v ?? ob?.v);
    // (build 49: why the water carried it, after the line that names the water, and that nobody knew, unless the village
    // says the river is bad)
    for (let i = 0; i < lines.length; i++) {
      const ev = C.eventById(lines[i].ev), src = ev?.d?.src; if (!src || src[0] !== 'w') continue;
      const f = foulLines(src, ev.d.fw), o2 = obById(ev.d.ob), vv = village(ev.v ?? o2?.v);
      lines.splice(i + 1, 0, ...f);
      // (that nobody knew goes last, the end of the little story)
      if (!(o2?.say?.k === 'river')) lines.push({ text: `No one in ${vv ? vv.name : 'the village'} knew the ${wellAt(src[1], src[2], 3) ? 'well' : 'water'} had gone bad.`, ev: null, ids: [], knew: true, t: ev.t });
      break;
    }
    const say = ob?.say ? { text: cap(ob.say.text.replace(/^They say /, '')), right: ob.say.right, seen: !!ob.say.seen, k: ob.say.k, ids: ob.say.ref ? [ob.say.ref] : [] } : null;
    return { lines, say, village: v ? v.name : 'The settlement' };
  };

  // --- the storyteller may pace trouble, but only by sending a real source ----------------------------------------
  C.inc.sickness = (v) => {
    const pop = v.pop, recentPox = S.ills.some((s) => s.k === 'pox' && S.t - s.t < 20 * YEAR);
    const opts = [['stranger', 1.0], ['trader', pop > 7 ? 1.0 : 0], ['pox', !recentPox && pop >= 10 ? 0.05 : 0]];
    let tot = 0; for (const o of opts) tot += o[1]; let u = rnd(S) * tot, k = opts[0][0]; for (const o of opts) { u -= o[1]; if (u <= 0) { k = o[0]; break; } }
    const cough = () => { const old = S.ills.filter((s) => s.k === 'cough' && S.t - s.last < 6 * YEAR).pop(); return old && rnd(S) < 0.6 ? old : newStrain('cough', 'afar'); };
    if (k === 'trader') { const e = C.inc.trader(v); if (!e || !S.cart) return e; const s = cough(); S.cart.ill = { s: s.id, until: Math.round(S.t + 8), ev: e }; return e; }
    const s = k === 'pox' ? newStrain('pox', 'afar') : cough();
    const e = C.arrive(v, ...C.edge(v), k === 'pox' ? 1 : 1 + Math.floor(rnd(S) * 2)), ev = C.eventById(e);
    if (!ev || ev.type !== 'stranger') return e;
    const a = C.living(ev.who[0]); if (!a) return e;
    if (rnd(S) < 0.4) onset(a, { s: s.id, src: ['x', e, 'afar'], how: 'afar' });                          // came over the hills already coughing
    else a.inc = { s: s.id, t0: Math.round(S.t - DAY), on: Math.round(S.t + (6 + rnd(S) * 36)), src: ['x', e, 'afar'], how: 'afar', hours: 0, days: 0 };
    return e;
  };

  C.sickOpen = (v) => S.outbreaks.find((o) => !o.t1 && o.v === v.id && ILL[o.k].catch) || null;
  // A provoked source, for tests and benches: a real stranger who comes out of the wild carrying it, a day from the first
  // cough (o.now: already coughing as they come).
  C.sickForce = (v, k = 'cough', o = {}) => {
    const s = newStrain(k === 'pox' ? 'pox' : 'cough', 'afar'), e = C.arrive(v, ...C.edge(v), 1), ev = C.eventById(e), a = ev && ev.type === 'stranger' && C.living(ev.who[0]);
    if (!a) return 0;
    if (o.now) onset(a, { s: s.id, src: ['x', e, 'afar'], how: 'afar', t0: Math.round(S.t - DAY) });
    else a.inc = { s: s.id, t0: Math.round(S.t - DAY), on: Math.round(S.t + 24), src: ['x', e, 'afar'], how: 'afar', hours: 0, days: 0 };
    return e;
  };

  // --- counts for benches and tests (never stored in S) ------------------------------------------------------------
  C.sickReport = () => {
    const obs = S.outbreaks.map((o) => { const hows = {}; for (const r of o.cases || []) hows[r[2] || '?'] = (hows[r[2] || '?'] || 0) + 1; return { id: o.id, v: o.v, k: o.k, t0: o.t0, t1: o.t1, n: o.n, dead: o.dead, pop0: o.pop0, ar: o.pop0 ? +(o.n / o.pop0).toFixed(2) : 0, gens: Math.max(0, ...(o.cases || []).map((r) => r[6] || 0)), first: o.src ? trueKind(o.src) : '?', say: o.say ? o.say.k : '', right: o.say ? o.say.right : null, name: o.name || '', hows }; });
    const evs = S.events.filter((e) => e.type === 'sick' || e.type === 'ill' || e.type === 'outbreak').map((e) => ({ t: e.t, type: e.type, text: e.text, why: e.d?.why || '', k: e.d?.k || '' }));
    const kinds = {}; for (const e of evs) if (e.type !== 'outbreak') kinds[e.k] = (kinds[e.k] || 0) + 1;
    return { outbreaks: obs, events: evs, kinds, strains: S.ills.map((s) => ({ id: s.id, k: s.k, t: s.t, n: s.n })), sick: S.people.filter((p) => p.sick).length, incubating: S.people.filter((p) => p.inc).length };
  };
}
