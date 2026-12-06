// One-off motion: things that happen once, when something first appears.
// Built on Anime.js. Under reduced motion every function here jumps straight
// to its end state and resolves at once.

import { animate, stagger, svg } from '../../vendor/anime/anime.esm.min.js';
import { reducedMotion, watchVisibility } from './core.js';

const EASE = 'inOutQuad';
const STROKED = 'path, ellipse, circle:not([stroke="none"]), line, polyline, rect';
const FILLED = 'circle[stroke="none"]';

function finished(animation) {
  return new Promise((resolve) => {
    if (!animation) { resolve(); return; }
    animation.then ? animation.then(() => resolve()) : resolve();
  });
}

/** Draw a line graphic's strokes in, one after another; its solid dots fade
    in as the lines arrive. */
export function drawIn(svgNode, { duration = 1600, each = 45, delay = 0 } = {}) {
  const strokes = [...svgNode.querySelectorAll(STROKED)];
  const dots = [...svgNode.querySelectorAll(FILLED)];
  if (reducedMotion() || (!strokes.length && !dots.length)) return Promise.resolve();
  const runs = [];
  if (strokes.length) {
    runs.push(animate(svg.createDrawable(strokes), {
      draw: ['0 0', '0 1'],
      duration,
      delay: stagger(each, { start: delay }),
      ease: EASE,
    }));
  }
  if (dots.length) {
    runs.push(animate(dots, {
      opacity: [0, 1],
      scale: [0.4, 1],
      duration: 500,
      delay: stagger(each, { start: delay + duration * 0.6 }),
      ease: EASE,
    }));
  }
  return Promise.all(runs.map(finished));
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
  return finished(animate(elements, {
    opacity: [0, 1],
    translateY: [12, 0],
    duration,
    delay: stagger(each),
    ease: 'outQuad',
  }));
}

/** A dotted leader's dots rise and settle in a wave, left to right. */
export function ripple(dots, { each = 14 } = {}) {
  if (reducedMotion() || !dots.length) return Promise.resolve();
  return finished(animate(dots, {
    translateY: [0, -3, 0],
    opacity: [0.25, 1, 0.55],
    duration: 600,
    delay: stagger(each),
    ease: EASE,
  }));
}

/** Bars grow from zero to their width, in order. Widths are CSS values. */
export function growBars(bars, { each = 90, duration = 700 } = {}) {
  if (reducedMotion() || !bars.length) return Promise.resolve();
  return finished(animate(bars, {
    scaleX: [0, 1],
    duration,
    delay: stagger(each),
    ease: 'outQuad',
  }));
}
