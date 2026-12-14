// Emberwick, the new page: the rewarded ad (build 52). In this build there is NO ad network: what plays is a pretend ad,
// a short animated card that says plainly it is a placeholder. Nothing is loaded from anywhere, nothing is tracked, and
// no request is made but the server's own ticket and its end (demo/valley/influence.js).
//
// This is the one place a real rewarded-ad network slots in later: load its script here (and let it into the page's
// Content-Security-Policy), show its ad in `box` instead of the card, and resolve true only on its "reward" event. The
// server then checks the network's own signed proof (server/src/influence.js adProof) instead of the time gone by. A
// real network brings its own tracking, so the privacy page, the CSP and a consent step change with it (decision O75).
import { html, setHtml } from './dom.js?b=54';

export const PRETEND = true;
// play(box, ms, calm) -> Promise<boolean>: true when the ad was watched to its end, false if it was closed before.
export function play(box, ms, calm = false) {
  return new Promise((done) => {
    const t0 = performance.now(); let timer = 0, closed = false;
    setHtml(box, html`<div class="adcard" role="group" aria-label="Pretend ad">
      <div class="adk">Pretend ad</div>
      <div class="adbig" aria-hidden="true"><span class="adfl"><i></i><i></i><i></i></span><b id="ad-n">${Math.ceil(ms / 1000)}</b></div>
      <div class="adbar"><i id="ad-bar"${calm ? ' class="calm"' : ''} style="animation-duration:${ms}ms"></i></div>
      <p>A placeholder, not a real ad. Nothing is loaded and nothing about you is tracked. Later, a sponsor's short video could play here.</p>
      <button class="btn ghost" data-ad="close">Stop, no point</button></div>`);
    const n = box.querySelector('#ad-n');
    const tick = () => {
      if (closed) return;
      const left = ms - (performance.now() - t0);
      if (left <= 0) { closed = true; done(true); return; }
      const s = String(Math.ceil(left / 1000)); if (n.textContent !== s) n.textContent = s;
      timer = setTimeout(tick, 100);
    };
    box.querySelector('[data-ad="close"]').onclick = () => { if (closed) return; closed = true; clearTimeout(timer); done(false); };
    tick();
  });
}
