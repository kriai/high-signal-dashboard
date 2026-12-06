// Puts one generator into an element and runs it.
//
//   const art = mountGraphic(el, 'orbital', { seed: seedFrom(story.id) });
//   art.update({ state: 'running' });
//
// A graphic always paints a correct still frame first. It only moves when
// its state is 'running', it is on screen, the tab is visible and the
// reader has not asked for reduced motion. Paused keeps its place; static
// goes back to the first frame.

import { createNoise, onMotionPreferenceChange, reducedMotion, resolveColor, seededRandom, watchVisibility, fmt } from './core.js';
import { DEFAULTS, GENERATORS } from './generators.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
// Line art re-renders its geometry; dots repaint a canvas. Neither needs
// display rate for motion this slow.
const FPS = { line: 24, dot: 30 };

export function mountGraphic(host, name, params = {}) {
  const generator = GENERATORS[name];
  if (!generator) throw new Error(`Unknown generator: ${name}`);

  let p = { ...DEFAULTS, ...params };
  let noise = createNoise(p.seed);
  let t = 0;
  let raf = 0;
  let last = null;
  let lastPaint = 0;
  let visible = false;

  const isLine = generator.family === 'line';
  const node = isLine
    ? document.createElementNS(SVG_NS, 'svg')
    : document.createElement('canvas');
  node.setAttribute('aria-hidden', 'true');
  node.classList.add('hs-gfx', `hs-gfx--${generator.family}`);
  if (isLine) node.setAttribute('viewBox', '0 0 200 200');
  host.appendChild(node);

  function paint() {
    const rng = seededRandom(p.seed);
    if (isLine) {
      const size = node.getBoundingClientRect().width || host.clientWidth || 200;
      const k = 200 / size;
      node.style.color = p.color === 'currentColor' ? '' : p.color;
      node.innerHTML =
        `<g transform="translate(100 100) rotate(${fmt(p.rotation)}) scale(${fmt(p.scale)}) translate(-100 -100)"` +
        ` fill="none" stroke="currentColor" stroke-width="${fmt((p.stroke * k) / p.scale)}"` +
        ` stroke-linecap="round" stroke-linejoin="round">` +
        generator.frame({ p, t, rng, noise, k }) + '</g>';
      return;
    }
    const box = host.getBoundingClientRect();
    const w = Math.max(1, Math.round(box.width));
    const h = Math.max(1, Math.round(box.height));
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    if (node.width !== w * ratio || node.height !== h * ratio) {
      node.width = w * ratio;
      node.height = h * ratio;
    }
    const c = node.getContext('2d');
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, w, h);
    c.fillStyle = resolveColor(host, p.color);
    c.translate(w / 2, h / 2);
    c.rotate((p.rotation * Math.PI) / 180);
    c.translate(-w / 2, -h / 2);
    generator.draw(c, w, h, { p, t, rng, noise });
  }

  const shouldRun = () => p.state === 'running' && visible && !document.hidden && !reducedMotion();

  function loop(now) {
    raf = 0;
    if (!shouldRun()) { last = null; return; }
    if (last !== null) t += ((now - last) / 1000) * p.speed;
    last = now;
    if (now - lastPaint >= 1000 / FPS[generator.family]) {
      paint();
      lastPaint = now;
    }
    raf = requestAnimationFrame(loop);
  }

  function sync() {
    if (shouldRun() && !raf) {
      last = null;
      raf = requestAnimationFrame(loop);
    }
  }

  const unwatch = watchVisibility(host, (isVisible) => { visible = isVisible; sync(); });
  const unmotion = onMotionPreferenceChange(sync);
  document.addEventListener('visibilitychange', sync);
  const resize = new ResizeObserver(() => paint());
  resize.observe(host);
  paint();

  return {
    node,
    generator,
    get params() { return { ...p }; },
    get time() { return t; },
    update(next) {
      const reseed = next.seed !== undefined && next.seed !== p.seed;
      p = { ...p, ...next };
      if (reseed) noise = createNoise(p.seed);
      if (p.state === 'static') t = 0;
      paint();
      sync();
    },
    /** Repaint, e.g. after a theme change alters currentColor on a canvas. */
    repaint: paint,
    destroy() {
      cancelAnimationFrame(raf);
      unwatch();
      unmotion();
      resize.disconnect();
      document.removeEventListener('visibilitychange', sync);
      node.remove();
    },
  };
}
