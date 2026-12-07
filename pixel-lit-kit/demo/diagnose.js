// Says what is happening, on the page, instead of leaving a blank picture.
// Loaded as a plain script before the demo so it also catches loading errors.
(function () {
  var VERSION = 'kit build 26', shown = false, started = Date.now();
  var FILES = ['vendor/three.module.min.js', 'src/index.js', 'src/glsl.js', 'src/stage.js', 'src/bake.js', 'src/sprite.js', 'src/sky.js', 'src/grass.js', 'src/character.js', 'src/collide.js', 'demo/models.js', 'demo/main.js', 'demo/characters.js', 'demo/life.js', 'demo/life/sim.js', 'demo/life/props.js', 'demo/saga.js', 'demo/saga/sim.js', 'demo/saga/clock.js', 'demo/saga/world.js', 'demo/saga/wild.js', 'demo/saga/work.js', 'demo/saga/build.js', 'demo/saga/town.js', 'demo/saga/lore.js', 'demo/saga/page/props.js', 'demo/saga/page/acts.js', 'demo/saga/page/stages.js', 'demo/saga/page/shell.js', 'demo/saga/page/refs.js', 'demo/saga/page/links.js', 'demo/saga/page/stack.js', 'demo/saga/page/settings.js', 'demo/saga/page/cards.js', 'demo/saga/page/furniture.js', 'demo/saga/page/book_village.js', 'demo/saga/page/book_people.js', 'demo/saga/page/book_chronicle.js', 'demo/saga/page/book_lore.js', 'demo/saga/page/clockpane.js', 'demo/saga/page/map.js', 'demo/saga/page/coach.js', 'demo/saga/page/inview.js', 'demo/saga/page/look.js', 'demo/saga/page/chip.js', 'demo/saga/page/hub.js', 'demo/saga/page/manifest.js', 'demo/saga/page/camera.js', 'demo/saga/page/sheets.js', 'demo/saga/page/groundview.js', 'demo/saga/page/statics.js', 'demo/saga/page/houseview.js', 'demo/saga/page/folk.js', 'demo/saga/page/beasts.js', 'demo/saga/page/fx.js', 'demo/saga/page/weatherview.js', 'demo/saga/sick.js', 'demo/saga/shape.js', 'demo/saga/keep.js', 'demo/saga/legends.js', 'demo/saga/stats.js'];
  var running = function () { return window.demo || window.workshop || window.life || window.saga || window.kitBusy; };
  function line(text) { var el = document.getElementById('status'); if (el) { el.style.color = '#c8cdd8'; el.textContent = text; } }
  function show(text) {
    if (shown) return; shown = true;
    var box = document.createElement('pre');
    box.setAttribute('role', 'alert');
    box.style.cssText = 'white-space:pre-wrap;word-break:break-word;margin:10px 0;padding:10px 12px;border:1px solid #e5484d;border-radius:6px;background:#1c1012;color:#ffb4b4;font:12px/1.5 ui-monospace,Menlo,Consolas,monospace;max-width:80ch;text-align:left';
    box.textContent = VERSION + ' hit a problem:\n' + text + '\n\n' + navigator.userAgent;
    var stage = document.getElementById('stage');
    (stage && stage.parentElement ? stage.parentElement : document.body).appendChild(box);
  }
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
  if (!gl) show('This browser or device does not offer WebGL 2, which the kit needs. Check that graphics (hardware) acceleration is switched on in the browser settings.');
  else if (!gl.getExtension('EXT_color_buffer_half_float') && !gl.getExtension('EXT_color_buffer_float')) show('This GPU cannot render to half-float textures, which the kit needs.');
  var maps = typeof HTMLScriptElement !== 'undefined' && HTMLScriptElement.supports && HTMLScriptElement.supports('importmap');
  if (!maps) show('This browser does not support import maps, which the pages use to load three.js. Update the browser.');
  document.addEventListener('DOMContentLoaded', function () { if (!running()) line(VERSION + ' · ' + gpu + ' · loading scripts…'); });

  // Ask for every file directly and name the ones that do not arrive.
  var checked = false;
  function check() {
    if (checked) return; checked = true;
    var base = new URL('.', document.baseURI).href, bad = [], left = FILES.length;
    FILES.forEach(function (f) {
      fetch(base + f, { cache: 'no-store' }).then(function (r) { return r.ok ? r.text().then(function (t) { if (/^\s*</.test(t)) bad.push(f + ' (got a web page, not a script)'); }) : bad.push(f + ' (HTTP ' + r.status + ')'); })
        .catch(function (e) { bad.push(f + ' (blocked or unreachable: ' + e.message + ')'); })
        .then(function () { if (--left) return; var text = bad.length ? 'These files did not load:\n  ' + bad.join('\n  ') : 'Every file is reachable, but the script has not started.'; shown = false; show(text); line(VERSION + ' · ' + gpu + ' · not started'); });
    });
  }
  setTimeout(function () { if (!running() && !shown) check(); }, 6000);
  var poll = setInterval(function () { if (running()) { clearInterval(poll); var el = document.getElementById('status'); if (el && el.textContent.indexOf(VERSION) === 0) el.textContent = ''; } }, 500);
})();
