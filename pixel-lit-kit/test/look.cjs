// The Saga's picture governor (demo/saga/page/look.js), in node: synthetic frame times drive it down and up its steps.
// Run: node test/look.cjs
const path = require('path');
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`); if (!ok) failed++; };

(async () => {
  const { createLook, knobsOf, RUNGS, TOP } = await import(path.resolve(__dirname, '../demo/saga/page/look.js'));
  // feed n frames, `every` ms apart, each with `work` ms of the page's own work; returns the clock after
  const feed = (look, t, n, every, work, noisy = false) => { for (let i = 0; i < n; i++) { t += every; look.frame(work, every, noisy, t); } return t; };

  // 1. where it starts
  check('a desktop starts on Full', createLook().state.rung === 0);
  check('a phone starts on Steady (30 fps, the same picture)', createLook({ coarse: true }).state.rung === 1);
  check('a small phone starts on Steady too, with nothing in the picture changed', createLook({ coarse: true, memory: 2 }).state.rung === 1 && createLook({ coarse: true, cores: 4 }).state.rung === 1 && JSON.stringify(Object.entries(knobsOf(1)).filter(([k]) => /^(sun|cube|taps|moon|caster|grass|zoom|people|acts|lean|trim)/.test(k))) === JSON.stringify(Object.entries(knobsOf(0)).filter(([k]) => /^(sun|cube|taps|moon|caster|grass|zoom|people|acts|lean|trim)/.test(k))));
  check('rung 0 asks for exactly build 19', JSON.stringify(knobsOf(0)) === JSON.stringify({ rung: 0, cap: 0, panelEvery: 0, bakes: 2, bakeShare: Infinity, sunSize: 2048, cubeSize: 256, taps: 8, cubesPerFrame: 6, shadowLamps: 6, moonShadows: true, casterSway: true, sunBits: 24, sunHold: 0, people: 0, acts: 0, lean: false, trim: false, grassRows: 6, grassCols: 2, zoomUp: 0 }));
  check('seven rungs, each a name and what it does', RUNGS.length === 7 && TOP === 6 && RUNGS.every((r) => r.name && r.what && r.helps));

  // 2. down: slow frames, held back by the page's own work (cpu): two steps at once when far too slow
  {
    const look = createLook(); let t = 0;
    t = feed(look, t, 11, 60, 50);
    check('no step before a dozen frames', look.state.rung === 0);
    t = feed(look, t, 1, 60, 50);
    check('far too slow: two steps down at once', look.state.rung === 2, `rung ${look.state.rung}, bound ${look.state.bound}`);
    // now judged against 30 fps (rung 2 caps there): still too slow, and cpu-bound, so Short grass is passed over
    t = feed(look, t, 40, 50, 45);
    check('a step that cannot help (grass, for the cpu) is passed over', look.state.rung === 4, `rung ${look.state.rung}`);
  }
  // 3. gpu-bound: the frames wait on the graphics card, not the page
  {
    const look = createLook({ coarse: true, stored: { rung: 2 } }); let t = 0;   // on 2 (as it was left)
    t = feed(look, t, 14, 48, 12);
    check('gpu-bound: Short grass is the next step', look.state.rung === 3 && look.state.bound === 'gpu', `rung ${look.state.rung}, bound ${look.state.bound}`);
  }
  // 4. noisy frames and the quiet after a change do not count
  {
    const look = createLook(); let t = 0;
    t = feed(look, t, 30, 200, 190, true);
    check('noisy frames (bakes, skips) are left out', look.state.rung === 0);
    t = feed(look, t, 12, 60, 50);                                              // steps to 2
    const at = look.state.rung; t = feed(look, t, 8, 100, 95);                  // within a second of the change: 800 ms
    check('the second after a change is not judged', look.state.rung === at, `rung ${look.state.rung}`);
  }
  // 4b. frames four times too slow and more (a slow phone at the start) are judged after a second and a half, not a dozen
  // frames or four seconds; frames three times too slow still wait
  {
    const look = createLook({ coarse: true }); let t = 0;                       // Steady, 33 ms aimed at
    t = feed(look, t, 4, 400, 100);                                             // 1.2 s from the first judged frame
    check('far too slow: not before a second and a half', look.state.rung === 1, `rung ${look.state.rung}`);
    t = feed(look, t, 1, 400, 100);
    check('far too slow: two steps down after a second and a half', look.state.rung === 3, `rung ${look.state.rung}`);
    const slow = createLook({ coarse: true }); let u = 0;
    u = feed(slow, u, 11, 100, 90);
    check('three times too slow: still a dozen frames', slow.state.rung === 1, `rung ${slow.state.rung}`);
  }
  // 5. steady: frames on time change nothing
  {
    const look = createLook({ coarse: true }); let t = 0;                       // Steady, 30 fps
    t = feed(look, t, 300, 33.4, 20);
    check('frames on time: it stays', look.state.rung === 1);
  }
  // 6. up: ten seconds with time to spare climbs a step (five, with time to spare four times over); a phone never above Steady
  {
    const look = createLook(); let t = 0;
    look.set(2, t); look.set('auto', t);
    t = feed(look, t, 9 * 30, 33.4, 15);                                        // 9 s: not yet
    check('not up before ten seconds', look.state.rung === 2);
    t = feed(look, t, 3 * 30, 33.4, 15);
    check('ten easy seconds: one step up', look.state.rung === 1, `rung ${look.state.rung}`);
    const roomy = createLook(); let v = 0;
    roomy.set(4, v); roomy.set('auto', v);
    v = feed(roomy, v, 4 * 30, 33.4, 5);
    check('time to spare four times over: not up before five seconds', roomy.state.rung === 4, `rung ${roomy.state.rung}`);
    v = feed(roomy, v, 2 * 30, 33.4, 5);
    check('time to spare four times over: up after five seconds', roomy.state.rung < 4, `rung ${roomy.state.rung}`);
    const phone = createLook({ coarse: true, memory: 2 }); let u = 0;
    u = feed(phone, u, 60 * 30, 33.4, 5);
    check('a phone climbs to Steady and no further', phone.state.rung === 1, `rung ${phone.state.rung}`);
  }
  // 7. a failed climb: back down, and a longer wait before the next try; a climb that holds brings the wait back down;
  // and once the machine is quicker than when the climb failed (whatever slowed it has stopped), the wait is forgotten
  {
    const look = createLook(); let t = 0;
    look.set(3, t); look.set('auto', t);
    t = feed(look, t, 12 * 30, 33.4, 15);                                       // up to 2
    const up = look.state.rung;
    t = feed(look, t, 40, 70, 30);                                              // could not hold it: down again within 6 s
    const down = look.state.rung;
    t = feed(look, t, 15 * 30, 33.4, 15);                                       // 15 s easy: the wait is now 20 s, so no climb yet
    const held = look.state.rung;
    t = feed(look, t, 10 * 30, 33.4, 15);                                       // 25 s: climbs
    check('a failed climb goes back down and waits twice as long', up === 2 && down >= 3 && held === down && look.state.rung < down, `up ${up} down ${down} held ${held} then ${look.state.rung}`);
    // (the climb after the failed one waited 20 s; once it has held, the next waits ten again)
    const ups = []; let clock = t; look.on('change', (st) => { if (st.why === 'time to spare') ups.push(clock); });
    for (let i = 0; i < 30 * 30 && ups.length < 2; i++) { clock += 33.4; look.frame(15, 33.4, false, clock); }
    check('a climb that holds halves the wait again', ups.length === 2 && ups[1] - ups[0] < 12000, `next climb after ${ups.length === 2 ? Math.round(ups[1] - ups[0]) : '-'} ms`);
    const freed = createLook(); let u = 0;
    freed.set(5, u); freed.set('auto', u);
    u = feed(freed, u, 12 * 30, 33.4, 15);                                      // up to 4 ...
    u = feed(freed, u, 40, 70, 30);                                             // ... and back down: the wait is 20 s
    const low = freed.state.rung; u = feed(freed, u, 7 * 30, 33.4, 6);          // then the page's work falls from 15 to 6 ms a frame
    check('a machine freed of what slowed it climbs within seconds, whatever the wait had grown to', low >= 5 && freed.state.rung === low - 1, `low ${low} then ${freed.state.rung}`);
    const same = createLook(); let w = 0;
    same.set(5, w); same.set('auto', w);
    w = feed(same, w, 12 * 30, 33.4, 15); w = feed(same, w, 40, 70, 30);
    const low2 = same.state.rung; w = feed(same, w, 15 * 30, 33.4, 15);
    check('but one as slow as when the climb failed waits it out', same.state.rung === low2, `low ${low2} then ${same.state.rung}`);
  }
  // 7b. a machine at the edge: a climb that takes the view back out and cannot hold is not tried again on the clock (the
  // view would go out and back in every minute or two), only once the page's work has halved, or after five minutes with
  // no change (ten after a second failure), or at once if the view is no longer held closer (the watcher zoomed in)
  {
    // feed easy frames until it climbs (or `most` ms go by), then frames it cannot keep up with until it is back down
    const tryOut = (look, t, most, work = 6) => { const from = look.state.rung, end = t + most; while (t < end && look.state.rung === from) { t += 33.4; look.frame(work, 33.4, false, t); } const out = look.state.rung; if (out !== from) for (let i = 0; i < 40 && look.state.rung === out; i++) { t += 70; look.frame(60, 70, false, t); } return [t, out, look.state.rung]; };
    let isHeld = true; const edge = createLook({ held: () => isHeld }); let t = 0, out, back;
    edge.set(4, t); edge.set('auto', t);
    [t, out, back] = tryOut(edge, t, 30000);
    const first = [out, back];
    [t, out, back] = tryOut(edge, t, 290000);
    check('a failed climb that took the view out is not tried again on the clock', first[0] < 4 && first[1] === 4 && out === 4, `first ${first}, then ${out} within 290 s`);
    [t, out, back] = tryOut(edge, t, 20000);
    check('after five quiet minutes it tries once more', out < 4 && back === 4, `out ${out} back ${back}`);
    [t, out, back] = tryOut(edge, t, 590000);
    const ten = out; [t, out, back] = tryOut(edge, t, 20000);
    check('and after a second failure waits ten', ten === 4 && out < 4, `within 590 s ${ten}, then ${out}`);
    [t, out] = tryOut(edge, t, 30000, 2);                                       // the page's work halves (what slowed it has stopped)
    check('once the page is quicker by half, it climbs within seconds', out < 4, `out ${out}`);
    const hand = createLook({ held: () => isHeld }); let u = 0;
    hand.set(4, u); hand.set('auto', u);
    [u, out, back] = tryOut(hand, u, 30000);
    isHeld = false;                                                             // the watcher zooms in by hand: a climb moves nothing now
    const low = back; [u, out] = tryOut(hand, u, 30000);
    check('with the view the watcher\'s own, the climb is tried on the clock as before', low === 4 && out < 4, `low ${low} then ${out}`);
  }
  // 7c. a machine at the edge that holds a step for a few seconds and then falls back (a phone whose frames slow once it
  // warms to a step): the climbs must not change the shadows and grass every ten seconds for as long as it runs
  {
    // frames as such a machine draws them: Slow holds; Short grass to Closest look easy for 8 s after arriving, then fall
    // behind; Light shadows and above are too slow at once
    const edge = createLook({ coarse: true }); let t = 0, changes = 0, since = 0; edge.on('change', () => { if (t > 60000) changes++; since = t; });
    edge.set(6, t); edge.set('auto', t);
    for (let end = 520000; t < end;) {
      const r = edge.state.rung, warm = t - since;
      const [iv, work] = r === 6 ? [50, 10] : r >= 3 ? (warm < 8000 ? [33.4, 6] : [60, 20]) : [70, 30];
      t += iv; edge.frame(work, iv, false, t);
    }
    check('a machine that falls back after a few seconds is not stepped up and down all the while', changes <= 8, `${changes} changes from the first minute to 520 s (rung ${edge.state.rung}); build 19's governor-free page has none, the first cut had about 50`);
  }
  // 8. remembered, and the address overrides
  {
    let kept = null; const look = createLook({ save: (o) => { kept = o; }, build: 19 }); let t = 0;
    t = feed(look, t, 12, 60, 50);
    check('the step is remembered', kept && kept.auto === true && kept.rung === look.state.rung && kept.b === 19, JSON.stringify(kept));
    const again = createLook({ stored: kept });
    check('and is where it starts next time', again.state.rung === kept.rung && again.state.auto);
    let saved = 0; const pin = createLook({ stored: kept, ask: '0', save: () => saved++ }); feed(pin, 0, 40, 200, 150);
    check('?look=0 pins Full, judges nothing and remembers nothing', pin.state.rung === 0 && !pin.state.auto && saved === 0);
    const asked = createLook({ stored: { auto: false, rung: 5 }, ask: 'auto' });
    check('?look=auto lets it choose, from where it was', asked.state.auto && asked.state.rung === 5);
    check('?look=debug is auto with a readout', createLook({ ask: 'debug' }).state.debug === true);
  }
  // 9. the watcher's own choice holds until Auto
  {
    let kept = null; const look = createLook({ save: (o) => { kept = o; } }); let t = 0, changes = 0; look.on('change', () => changes++);
    look.set(4, t); t = feed(look, t, 60, 200, 190);
    check('a chosen step holds whatever the frames', look.state.rung === 4 && !look.state.auto && kept.auto === false && kept.rung === 4);
    look.set('auto', t); t = feed(look, t, 40, 200, 190);
    check('Auto takes over again', look.state.auto && look.state.rung === 6 && changes >= 2, `rung ${look.state.rung}`);
    look.freeze(true); look.set(0, t); look.set('auto', t); t = feed(look, t, 40, 200, 190);
    check('frozen (a skip, frames by hand): nothing is judged', look.state.rung === 0);
    check('the first lightening is told once', look.tell() === true && look.tell() === false && kept.told === true);
  }
  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
})();
