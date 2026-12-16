// A border beam: a short bright stroke with a fading tail that travels
// round an element's edge. After libraries.dev's Border beam (MIT), rebuilt
// for our cut corners: theirs follows border-radius, ours traces the same
// chamfered outline as .hs-cut / .hs-cut-sm, so it turns the corners.
//
//   const beam = mountBeam(pill, { laps: 3 });   // runs three laps, then fades
//   beam.play();                                  // run again
//
// Drawn as an SVG polygon inside the element, so the element's clip-path
// trims it with everything else. Same rules as every moving thing
// (gfx/core.js): pauses off screen and in background tabs, and under
// reduced motion it never travels: a finite run shows nothing, a
// continuous one becomes a still hairline.

import { onMotionPreferenceChange, reducedMotion, watchVisibility } from './core.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const DEFAULTS = {
  color: 'var(--hs-on-blue)',
  cut: '--hs-cut-sm',   // the custom property that sizes the element's corners
  lap: 2.6,             // seconds per lap
  laps: Infinity,       // Infinity runs until stopped
  width: 1.5,
  tail: 0.28,           // tail length, as a share of the perimeter
};

// Head, body and tail: one dash each, all ending at the same point, the
// longer ones fainter and wider so the beam reads as a glow without a filter.
const LAYERS = (p) => [
  { len: p.tail * 100, opacity: 0.18, width: p.width * 3 },
  { len: p.tail * 45, opacity: 0.45, width: p.width * 1.6 },
  { len: 3.5, opacity: 1, width: p.width },
];

export function mountBeam(host, params = {}) {
  let p = { ...DEFAULTS, ...params };
  let animations = [];
  let visible = false;
  let running = false;

  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'hs-beam');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible;opacity:0;transition:opacity var(--hs-dur) var(--hs-ease)';
  host.appendChild(svg);

  // The chamfered outline, inset by half a stroke, starting just after the
  // top-left corner and running clockwise.
  function outline() {
    const w = host.clientWidth;
    const h = host.clientHeight;
    const style = getComputedStyle(host);
    const c = parseFloat(style.getPropertyValue(p.cut)) || 0;
    const i = p.width / 2;
    const a = c + i * (Math.SQRT2 - 1); // where the inset line meets the inset cut
    const pts = [
      [a, i], [w - a, i], [w - i, a], [w - i, h - a],
      [w - a, h - i], [a, h - i], [i, h - a], [i, a],
    ];
    return pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  }

  function draw() {
    const points = outline();
    svg.setAttribute('viewBox', `0 0 ${host.clientWidth} ${host.clientHeight}`);
    svg.innerHTML = LAYERS(p).map((layer) =>
      `<polygon points="${points}" pathLength="100" fill="none" style="stroke:${p.color}"` +
      ` stroke-width="${layer.width}" stroke-opacity="${layer.opacity}" stroke-linecap="round"` +
      ` stroke-dasharray="${layer.len.toFixed(2)} ${(100 - layer.len).toFixed(2)}"` +
      ` stroke-dashoffset="${layer.len.toFixed(2)}"/>`).join('');
  }

  function still() {
    // Reduced motion: a continuous beam becomes a quiet hairline all round.
    svg.innerHTML = `<polygon points="${outline()}" fill="none" style="stroke:${p.color}" stroke-width="${p.width}" stroke-opacity="0.35"/>`;
    svg.style.opacity = p.laps === Infinity ? '1' : '0';
  }

  function stop() {
    animations.forEach((a) => a.cancel());
    animations = [];
    running = false;
    svg.style.opacity = '0';
  }

  function play() {
    stop();
    running = true;
    // Setting the host's textContent (as the app does to the pill) drops
    // the beam; put it back.
    if (svg.parentNode !== host) host.appendChild(svg);
    if (reducedMotion()) { still(); return; }
    draw();
    svg.style.opacity = '1';
    // Each dash ends at the head: its offset runs from len (head at the
    // start) to len - 100 (head back at the start, one lap on).
    animations = [...svg.querySelectorAll('polygon')].map((poly, n) => {
      const len = LAYERS(p)[n].len;
      return poly.animate(
        [{ strokeDashoffset: len }, { strokeDashoffset: len - 100 }],
        { duration: p.lap * 1000, iterations: p.laps, easing: 'linear' });
    });
    if (p.laps !== Infinity) {
      animations[animations.length - 1].finished.then(() => {
        running = false;
        svg.style.opacity = '0';
      }, () => {});
    }
    syncPause();
  }

  function syncPause() {
    const hold = !visible || document.hidden;
    animations.forEach((a) => (hold ? a.pause() : a.playState === 'paused' && a.play()));
  }

  const unwatch = watchVisibility(host, (isVisible) => { visible = isVisible; syncPause(); });
  const unmotion = onMotionPreferenceChange(() => { if (running) play(); });
  document.addEventListener('visibilitychange', syncPause);
  const resize = new ResizeObserver(() => {
    if (!running) return;
    // Re-trace the outline without restarting: keep each dash's progress.
    const times = animations.map((a) => a.currentTime);
    play();
    animations.forEach((a, n) => { if (times[n] != null) a.currentTime = times[n]; });
  });
  resize.observe(host);

  if (p.autoplay !== false) play();

  return {
    node: svg,
    play(next = {}) { p = { ...p, ...next }; play(); },
    stop,
    get running() { return running; },
    destroy() {
      stop();
      unwatch();
      unmotion();
      resize.disconnect();
      document.removeEventListener('visibilitychange', syncPause);
      svg.remove();
    },
  };
}
