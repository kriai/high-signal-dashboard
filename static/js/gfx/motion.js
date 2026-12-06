// One-off motion: things that happen once, when something first appears.
// Built on the browser's own Web Animations API, so the live page carries no
// animation library (Anime.js alone was 45 KB gzipped, most of the graphics
// budget). Under reduced motion every function here jumps straight to its
// end state and resolves at once.

import { reducedMotion, watchVisibility } from './core.js';

const IN_OUT = 'cubic-bezier(0.455, 0.03, 0.515, 0.955)'; // inOutQuad
const OUT = 'cubic-bezier(0.25, 0.46, 0.45, 0.94)';        // outQuad
const STROKED = 'path, ellipse, circle:not([stroke="none"]), line, polyline, rect';
const FILLED = 'circle[stroke="none"]';

// Plays one keyframe set on each element, `each` ms apart, and resolves when
// the last one ends. `fill: backwards` holds the first frame through the
// delay, so nothing flashes at its final state before its turn.
function staggered(elements, keyframes, { duration, each, start = 0, easing, fill = 'backwards' }) {
  const runs = elements.map((element, i) => element.animate(keyframes, {
    duration,
    delay: start + i * each,
    easing,
    fill,
  }));
  return Promise.all(runs.map((run) => run.finished.catch(() => {}))).then(() => {});
}

/** Draw a line graphic's strokes in, one after another; its solid dots fade
    in as the lines arrive. */
export function drawIn(svgNode, { duration = 1600, each = 45, delay = 0 } = {}) {
  const strokes = [...svgNode.querySelectorAll(STROKED)];
  const dots = [...svgNode.querySelectorAll(FILLED)];
  if (reducedMotion() || (!strokes.length && !dots.length)) return Promise.resolve();
  const runs = [];
  if (strokes.length) {
    // pathLength="1" makes every shape's dash one unit long, whatever its
    // real length, so one keyframe set draws them all.
    strokes.forEach((stroke) => {
      stroke.setAttribute('pathLength', '1');
      stroke.style.strokeDasharray = '1 1';
    });
    runs.push(staggered(strokes, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }],
      { duration, each, start: delay, easing: IN_OUT }).then(() => {
      strokes.forEach((stroke) => {
        stroke.removeAttribute('pathLength');
        stroke.style.strokeDasharray = '';
      });
    }));
  }
  if (dots.length) {
    dots.forEach((dot) => { dot.style.transformBox = 'fill-box'; dot.style.transformOrigin = 'center'; });
    runs.push(staggered(dots, [{ opacity: 0, transform: 'scale(0.4)' }, { opacity: 1, transform: 'scale(1)' }],
      { duration: 500, each, start: delay + duration * 0.6, easing: IN_OUT }));
  }
  return Promise.all(runs).then(() => {});
}

/** Run `play` the first time `element` scrolls into view. */
export function onFirstView(element, play) {
  let done = false;
  const stop = watchVisibility(element, (visible) => {
    if (!visible || done) return;
    done = true;
    stop();
    play();
  });
  return stop;
}

/** Fade and lift a list of elements in, a beat apart. */
export function revealInOrder(elements, { each = 70, duration = 700 } = {}) {
  if (reducedMotion() || !elements.length) return Promise.resolve();
  return staggered([...elements],
    [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }],
    { duration, each, easing: OUT });
}

/** A dotted leader's dots rise and settle in a wave, left to right. */
export function ripple(dots, { each = 14 } = {}) {
  if (reducedMotion() || !dots.length) return Promise.resolve();
  return staggered([...dots], [
    { transform: 'translateY(0)', opacity: 0.25 },
    { transform: 'translateY(-3px)', opacity: 1 },
    { transform: 'translateY(0)', opacity: 0.55 },
  ], { duration: 600, each, easing: IN_OUT, fill: 'both' }); // settles at 0.55, as drawn
}

/** Bars grow from zero to their width, in order. Widths are CSS values. */
export function growBars(bars, { each = 90, duration = 700 } = {}) {
  if (reducedMotion() || !bars.length) return Promise.resolve();
  return staggered([...bars], [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
    { duration, each, easing: OUT });
}
