// Says what is happening, on the page, instead of leaving a blank picture.
// Loaded as a plain script before the demo so it also catches loading errors.
// Every problem goes into one box, in the order it happened: a later note (that every file arrived, say) is added under
// an earlier error, never laid over it.
(function () {
  var VERSION = 'kit build 72', started = Date.now(), said = [], box = null, bad = null, checkedAt = 0, received = '';
  var FILES = ['vendor/three.module.min.js', 'src/index.js', 'src/glsl.js', 'src/stage.js', 'src/bake.js', 'src/sprite.js', 'src/sky.js', 'src/grass.js', 'src/soft.js', 'src/character.js', 'src/collide.js', 'demo/models.js', 'demo/foliage.js', 'demo/main.js', 'demo/characters.js', 'demo/life.js', 'demo/life/sim.js', 'demo/life/props.js', 'demo/saga.js', 'demo/saga/sim.js', 'demo/saga/clock.js', 'demo/saga/world.js', 'demo/saga/wild.js', 'demo/saga/work.js', 'demo/saga/build.js', 'demo/saga/town.js', 'demo/saga/lore.js', 'demo/saga/page/news.js', 'demo/saga/page/ahead.js', 'demo/saga/runahead.js', 'demo/saga/page/props.js', 'demo/saga/page/acts.js', 'demo/saga/page/stages.js', 'demo/saga/page/shell.js', 'demo/saga/page/refs.js', 'demo/saga/page/links.js', 'demo/saga/page/stack.js', 'demo/saga/page/settings.js', 'demo/saga/page/cards.js', 'demo/saga/page/furniture.js', 'demo/saga/page/route.js', 'demo/saga/page/books.js', 'demo/saga/tell.js', 'demo/saga/tell/base.js', 'demo/saga/tell/refs.js', 'demo/saga/tell/lines.js', 'demo/saga/tell/cards.js', 'demo/saga/tell/book_village.js', 'demo/saga/tell/book_people.js', 'demo/saga/tell/book_chronicle.js', 'demo/saga/tell/book_lore.js', 'demo/saga/tell/lives.js', 'demo/saga/tell/map.js', 'demo/saga/page/clockpane.js', 'demo/saga/page/belt.js', 'demo/saga/page/map.js', 'demo/saga/page/coach.js', 'demo/saga/page/inview.js', 'demo/saga/page/look.js', 'demo/saga/page/chip.js', 'demo/saga/page/hub.js', 'demo/saga/page/manifest.js', 'demo/saga/page/camera.js', 'demo/saga/page/sheets.js', 'demo/saga/page/groundview.js', 'demo/saga/page/statics.js', 'demo/saga/page/houseview.js', 'demo/saga/page/folk.js', 'demo/saga/page/beasts.js', 'demo/saga/page/fx.js', 'demo/saga/page/weatherview.js', 'demo/saga/sick.js', 'demo/saga/shape.js', 'demo/saga/keep.js', 'demo/saga/legends.js', 'demo/saga/stats.js', 'demo/saga/story.js', 'demo/saga/ties.js'];
  var running = function () { return window.demo || window.workshop || window.life || window.saga || window.kitBusy; };
  function line(text) { var el = document.getElementById('status'); if (el) { el.style.color = '#c8cdd8'; el.textContent = text; } }
  // What the files said, once they have all been asked for (check, below), read against what the page is doing by now.
  function tail() {
    if (!bad || (running() && !said.length)) return '';                                    // (started, and nothing went wrong)
    if (bad.length) return 'These files did not load:\n  ' + bad.join('\n  ');
    if (said.length) return running() ? 'Every file is reachable. The script started, then stopped at the problem above.' : 'Every file is reachable. The script stopped at the problem above before it started.';
    return 'Every file is reachable, but the script has not started after ' + checkedAt + ' s. ' + received;
  }
  function render() {
    var t = tail();
    if (!said.length && !t) { if (box) { box.remove(); box = null; } return; }            // (slow, then started: nothing to say)
    if (!document.body) { document.addEventListener('DOMContentLoaded', render, { once: true }); return; }
    if (!box) {
      box = document.createElement('pre');
      box.setAttribute('role', 'alert');
      box.style.cssText = 'white-space:pre-wrap;word-break:break-word;margin:10px 0;padding:10px 12px;border:1px solid #e5484d;border-radius:6px;background:#1c1012;color:#ffb4b4;font:12px/1.5 ui-monospace,Menlo,Consolas,monospace;max-width:80ch;text-align:left';
      var stage = document.getElementById('stage'), host = stage && stage.parentElement ? stage.parentElement : document.body;
      // A picture laid fixed under the page's title (the Saga's) would put the box under the title's words: over everything instead.
      if (host !== document.body && getComputedStyle(host).position === 'fixed') { host = document.body; box.style.cssText += ';position:fixed;z-index:20;left:12px;right:12px;top:12px;margin:0;max-width:none;max-height:70vh;overflow:auto'; }
      host.appendChild(box);
    }
    box.textContent = VERSION + ' hit a problem:\n' + said.concat(t ? [t] : []).join('\n\n') + '\n\n' + navigator.userAgent;
    // The Saga's previous build is kept at prev/saga.html beside this one (build 35): a way on when this one fails. It
    // opens a kept valley only if no newer build saved it; otherwise it shows a new one and leaves the kept one alone.
    if (/\/saga\.html$/.test(location.pathname) && !/\/prev\//.test(location.pathname)) {
      var a = document.createElement('a'); a.href = 'prev/saga.html'; a.textContent = 'Try the previous version';
      a.style.cssText = 'display:inline-block;margin-top:10px;padding:6px 0;color:#ffd7d7;text-decoration:underline';
      box.appendChild(document.createTextNode('\n\n')); box.appendChild(a);
    }
  }
  function show(text) { text = String(text); if (said.indexOf(text) < 0 && said.length < 8) said.push(text); render(); }
  window.kitFail = function (e) { show(String(e && (e.stack || e.message) || e)); check(); };
  window.addEventListener('error', function (e) {
    var t = e.target;
    if (t && t !== window && (t.src || t.href)) { show('Could not load ' + (t.src || t.href)); check(); }      // a file failed to load
    else show((e.message || 'Script error') + (e.filename ? '\n' + e.filename.split('/').slice(-2).join('/') + ':' + e.lineno : ''));
  }, true);
  window.addEventListener('unhandledrejection', function (e) { show(String(e.reason && (e.reason.stack || e.reason.message) || e.reason)); });
  var error = console.error;      // three.js reports shader failures through console.error
  console.error = function () { error.apply(console, arguments); var text = Array.prototype.join.call(arguments, ' '); if (/THREE|WebGL|shader|program/i.test(text)) show(text.slice(0, 900)); };

  var gl = document.createElement('canvas').getContext('webgl2'), gpu = 'no WebGL 2';
  if (gl) { var info = gl.getExtension('WEBGL_debug_renderer_info'); gpu = 'WebGL 2 ok' + (info ? ' (' + String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)).slice(0, 60) + ')' : ''); }
  // (what to do about it, in the words of the browser being used)
  var ua = navigator.userAgent, how = /Firefox\//.test(ua) ? 'In Firefox: Settings > General > Performance, untick "Use recommended performance settings", tick "Use hardware acceleration when available", and restart Firefox. If it still fails, about:support shows the reason under Graphics (WebGL 2), and about:config should have webgl.disabled set to false.'
    : /Edg\//.test(ua) ? 'In Edge: Settings > System and performance, switch on "Use graphics acceleration when available", and restart Edge. edge://gpu shows the reason.'
    : /Chrome\//.test(ua) ? 'In Chrome: Settings > System, switch on "Use graphics acceleration when available", and relaunch. chrome://gpu shows the reason.'
    : 'Check that graphics (hardware) acceleration is switched on in the browser settings.';
  if (!gl) show('This browser could not start WebGL 2, which the kit needs to draw anything. ' + how + ' Updating the graphics driver, or another browser on this computer, usually settles it.');
  else if (!gl.getExtension('EXT_color_buffer_half_float') && !gl.getExtension('EXT_color_buffer_float')) show('This GPU cannot render to half-float textures, which the kit needs.');
  var maps = typeof HTMLScriptElement !== 'undefined' && HTMLScriptElement.supports && HTMLScriptElement.supports('importmap');
  if (!maps) show('This browser does not support import maps, which the pages use to load three.js. Update the browser.');
  document.addEventListener('DOMContentLoaded', function () { if (!running()) line(VERSION + ' · ' + gpu + ' · loading scripts…'); });

  // How long one file can keep a page waiting. Six seconds where files come quickly. On a slow connection the largest
  // file alone takes longer than that, and nothing else arrives while it is the last one coming (three.js at 150
  // kbit/s: the last 440 KB of it took 23 s with every other file in), so the wait is taken from the connection: the
  // time the largest file would need at the speed the largest file given so far came at, and half as long again.
  // Never under six seconds, and never over two minutes, so that a page that is stuck is still told. Files out of the
  // cache say nothing of the connection and are left out; where the browser gives no sizes, or only scraps have come,
  // three times the longest any file took.
  var BIG = 700e3;      // bytes: the largest file a page waits for, vendor/three.module.min.js (test/page/R0.cjs holds this to the tree)
  function patience() {
    var top = 0, took = 0, longest = 0;
    try {
      performance.getEntriesByType('resource').forEach(function (r) {
        var d = r.responseEnd - r.startTime; if (r.initiatorType === 'fetch' || !(d > 0)) return;      // (not this script's own asking)
        if (d > longest) longest = d;
        if (r.transferSize > 0 && r.decodedBodySize > top) { top = r.decodedBodySize; took = d; }
      });
    } catch (e) { /* no timings here: six seconds, as before */ }
    return Math.max(6000, Math.min(120000, top >= 4000 ? 1.5 * took * BIG / top : 3 * longest));
  }
  // Ask for every file directly and name the ones that do not arrive.
  var checked = false;
  function check() {
    if (checked) return; checked = true;
    var base = new URL('.', document.baseURI).href, found = [], missing = [];
    // (the scripts the page itself has been given so far: if it is stuck, the last of them says how far it got)
    try { performance.getEntriesByType('resource').forEach(function (r) { if (r.initiatorType !== 'fetch' && /\.js(\?|$)/.test(r.name)) found.push(r.name.replace(base, '').replace(/\?.*$/, '')); }); } catch (e) { /* no timings here */ }
    received = 'The page has been given ' + found.length + ' script' + (found.length === 1 ? '' : 's') + (found.length ? ', the last ' + found.slice(-3).join(', ') : '') + '.';
    // (A file that never answers is named too, rather than leaving the box waiting for it: once ten seconds have gone by
    // since the last answer came, or as long as this connection takes over a file where that is longer. Counted from
    // the last answer and not from the asking: on a slow connection sixty answers take longer than ten seconds to come
    // in, and the ones still on their way were named as not answering.)
    var waiting = FILES.slice(), done = false, timer = 0, silent = 10;
    function finish() { if (done) return; done = true; bad = missing.concat(waiting.map(function (f) { return f + ' (no answer after ' + silent + ' s)'; })); checkedAt = Math.round((Date.now() - started) / 1000); render(); line(VERSION + ' · ' + gpu + ' · ' + (running() ? 'stopped' : 'not started')); }
    function arm() { clearTimeout(timer); var ms = Math.max(10000, patience()); silent = Math.round(ms / 1000); timer = setTimeout(finish, ms); }
    arm();
    // (Only the beginning of each file is read, and the rest of it let go: that is enough to tell a script from a web
    // page, and it does not make a slow connection carry every file a second time.)
    FILES.forEach(function (f) {
      fetch(base + f, { cache: 'no-store' }).then(function (r) {
        if (!r.ok) return missing.push(f + ' (HTTP ' + r.status + ')');
        var web = function (t) { if (/^\s*</.test(t)) missing.push(f + ' (got a web page, not a script)'); };
        if (!r.body || !r.body.getReader || typeof TextDecoder === 'undefined') return r.text().then(web);
        var reader = r.body.getReader();
        return reader.read().then(function (c) { web(c.value ? new TextDecoder().decode(c.value) : ''); return reader.cancel().catch(function () { /* already ended */ }); });
      })
        .catch(function (e) { missing.push(f + ' (blocked or unreachable: ' + e.message + ')'); })
        .then(function () { waiting.splice(waiting.indexOf(f), 1); if (!waiting.length) finish(); else if (!done) arm(); });
    });
  }
  // No start yet: is the page stuck, or only slow? It is looked at every six seconds. While files are still arriving
  // (more of them than at the last look) it is slow: wait. When nothing new has come for as long as this connection
  // can keep a page waiting for one file (patience, above), every file is asked for. (Until build 30 every file was
  // asked for at six seconds whatever the reason. On a connection that needs longer than that for the page's files,
  // anything under about 3 Mbit/s, that fetched all of them a second time, past the cache, while the first fetch was
  // still under way: twice the bytes on exactly the connections that are slow, and at sixteen seconds a box saying
  // files had not loaded that were still on their way.)
  var arrived = 0, since = started;
  (function look() {
    setTimeout(function () {
      if (running() || said.length) return;
      var n = 0; try { n = performance.getEntriesByType('resource').length; } catch (e) { /* no timings here: ask, as before */ }
      if (n > arrived) { arrived = n; since = Date.now(); look(); } else if (Date.now() - since >= patience() - 100) check(); else look();
    }, 6000);
  })();
  var poll = setInterval(function () { if (running()) { clearInterval(poll); render(); var el = document.getElementById('status'); if (el && el.textContent.indexOf(VERSION) === 0) el.textContent = ''; } }, 500);
})();
