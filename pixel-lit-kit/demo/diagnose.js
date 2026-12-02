// Says what went wrong, on the page, instead of leaving a blank picture.
// Loaded as a plain script before the demo so it also catches import errors.
(function () {
  var shown = false, started = Date.now();
  function show(text) {
    if (shown) return; shown = true;
    var box = document.createElement('pre');
    box.setAttribute('role', 'alert');
    box.style.cssText = 'white-space:pre-wrap;word-break:break-word;margin:10px 0;padding:10px 12px;border:1px solid #e5484d;border-radius:6px;background:#1c1012;color:#ffb4b4;font:12px/1.5 ui-monospace,Menlo,Consolas,monospace;max-width:70ch';
    box.textContent = 'This demo hit a problem:\n' + text + '\n\n' + navigator.userAgent;
    var stage = document.getElementById('stage');
    (stage && stage.parentElement ? stage.parentElement : document.body).appendChild(box);
  }
  window.addEventListener('error', function (e) { show((e.message || 'Script error') + (e.filename ? '\n' + e.filename.split('/').slice(-2).join('/') + ':' + e.lineno : '')); });
  window.addEventListener('unhandledrejection', function (e) { show(String(e.reason && (e.reason.stack || e.reason.message) || e.reason)); });
  // three.js reports shader failures through console.error.
  var error = console.error;
  console.error = function () { error.apply(console, arguments); var text = Array.prototype.join.call(arguments, ' '); if (/THREE|WebGL|shader|program/i.test(text)) show(text.slice(0, 900)); };
  var probe = document.createElement('canvas').getContext('webgl2');
  if (!probe) show('This browser or device does not offer WebGL 2, which the kit needs.');
  else if (!probe.getExtension('EXT_color_buffer_half_float') && !probe.getExtension('EXT_color_buffer_float')) show('This GPU cannot render to half-float textures, which the kit needs.');
  // Still nothing after a while: say so rather than sit silent.
  setTimeout(function () {
    if (shown || window.demo || window.workshop || window.life) return;
    var hint = document.getElementById('status');
    if (hint) hint.textContent = 'Still starting after ' + Math.round((Date.now() - started) / 1000) + ' s. The first run compiles shaders and bakes sprites, which is slow on some GPUs.';
  }, 12000);
})();
