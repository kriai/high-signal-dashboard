// A thinking orb: a small dotted sphere that stands for "working on it".
//
//   const orb = mountOrb(el, { state: 'searching', size: 20 });
//   orb.update({ paused: true });
//
// The geometry is the thinking-orbs engine from libraries.dev (MIT, vendored
// in static/vendor/thinking-orbs). Only the painting is ours: the engine gives
// every dot an ink value from 0 (nearest, full ink) to 1 (farthest), and we mix
// that between an ink and the paper behind it, so an orb sits in the palette
// and follows the theme without a dark/light switch of its own.
//
// Same rules as every other moving thing (gfx/core.js): it paints a still
// frame first, stops off screen and in background tabs, and holds a still
// frame under reduced motion.

// The engine is the package's shared chunk, so its exports carry the
// bundler's short names: M is MODE_FRAMES, r is resolvePreset.
import { M as FRAMES, r as resolvePreset } from '../../vendor/thinking-orbs/engine.js';
import { onMotionPreferenceChange, reducedMotion, resolveColor, watchVisibility } from './core.js';

export const ORB_STATES = ['working', 'searching', 'solving', 'listening', 'connecting',
  'weaving', 'composing', 'breathing', 'shaping'];

// What each state is drawing, in the lab's words.
export const ORB_NOTES = {
  working: 'Particles on tilted orbits',
  searching: 'A meridian sweeps a dotted globe',
  solving: 'Bands scramble, then click back',
  listening: 'A wave rolls through the rings',
  connecting: 'A constellation wires itself',
  weaving: 'Three strands plait round the sphere',
  composing: 'An undulating sash',
  breathing: 'A ring slowly morphing',
  shaping: 'Circle to triangle to square',
};

// The engine's two hand-tuned designs and the one between them.
const PRESET_SIZES = [20, 32, 64];
const DEFAULTS = { state: 'searching', size: 64, speed: 0.5, ink: 'var(--hs-ink)', paper: 'var(--hs-paper)', fade: 0.7, paused: false };
// fade: how far the farthest dot goes toward the paper. The engine's own ramp
// runs all the way to the ground, which loses the back of a 20px orb.
// ink 'currentColor' takes the text colour around the orb; paper 'auto'
// takes the first solid background behind it.
// The still frame for reduced motion: the engine's own choice of instant.
const STILL_AT = 0.6;
const FPS = 30;

function rgb(color) {
  const hex = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].replace(/./g, (c) => c + c) : hex[1];
    const n = parseInt(h, 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  const fn = color.match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  return fn ? [+fn[1], +fn[2], +fn[3]] : [34, 34, 34];
}

function backgroundOf(element) {
  for (let node = element; node && node.nodeType === 1; node = node.parentElement) {
    const bg = getComputedStyle(node).backgroundColor;
    const alpha = bg.match(/rgba\([^)]*,\s*([\d.]+)\)/);
    if (bg !== 'transparent' && !(alpha && Number(alpha[1]) === 0)) return bg;
  }
  return getComputedStyle(document.body).backgroundColor;
}

const nearestPreset = (size) =>
  PRESET_SIZES.reduce((best, s) => (Math.abs(s - size) < Math.abs(best - size) ? s : best));

export function mountOrb(host, params = {}) {
  let p = { ...DEFAULTS, ...params };
  let resolved, frameFn, ink, paper;
  let raf = 0;
  let last = null;
  let lastPaint = 0;
  // Orbs of one design and speed share a clock: the app re-renders a
  // pending line on every poll, and a fresh orb picks up where the last
  // one was instead of jumping back to its first frame.
  let t = 0;
  let visible = false;

  const node = document.createElement('canvas');
  node.className = 'hs-orb';
  node.setAttribute('aria-hidden', 'true');
  host.appendChild(node);

  function configure() {
    resolved = resolvePreset(p.state, nearestPreset(p.size));
    frameFn = FRAMES[resolved.mode];
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    node.width = Math.round(p.size * ratio);
    node.height = Math.round(p.size * ratio);
    node.style.width = node.style.height = p.size + 'px';
    t = (performance.now() / 1000) * resolved.speed * p.speed;
    colours();
  }

  function colours() {
    ink = rgb(resolveColor(host, p.ink));
    paper = rgb(p.paper === 'auto' ? backgroundOf(host) : resolveColor(host, p.paper));
  }

  const mix = (w, a) => {
    const k = Math.min(1, Math.max(0, w)) * p.fade;
    return `rgba(${ink.map((c, i) => Math.round(c + (paper[i] - c) * k)).join(',')},${a ?? 1})`;
  };

  function paint() {
    const ratio = node.width / p.size;
    const c = node.getContext('2d');
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, p.size, p.size);
    const frame = frameFn(p.size, reducedMotion() ? STILL_AT : t, resolved.opts);
    for (const l of frame.lines) {
      c.strokeStyle = mix(l.white, l.a);
      c.lineWidth = l.w;
      c.beginPath(); c.moveTo(l.x1, l.y1); c.lineTo(l.x2, l.y2); c.stroke();
    }
    for (const d of frame.dots) {
      c.fillStyle = mix(d.white, d.a);
      c.beginPath(); c.arc(d.x, d.y, d.r, 0, Math.PI * 2); c.fill();
    }
  }

  const shouldRun = () => !p.paused && visible && !document.hidden && !reducedMotion();

  function loop(now) {
    raf = 0;
    if (!shouldRun()) { last = null; return; }
    if (last !== null) t += ((now - last) / 1000) * resolved.speed * p.speed;
    last = now;
    if (now - lastPaint >= 1000 / FPS) { paint(); lastPaint = now; }
    raf = requestAnimationFrame(loop);
  }

  function sync() {
    if (shouldRun() && !raf) { last = null; raf = requestAnimationFrame(loop); }
    if (!shouldRun()) paint(); // reduced motion snaps to the still frame
  }

  // The theme swaps the custom properties under the orb; repaint in the new ink.
  const theme = new MutationObserver(() => { colours(); paint(); });
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const unwatch = watchVisibility(node, (isVisible) => { visible = isVisible; sync(); });
  const unmotion = onMotionPreferenceChange(sync);
  document.addEventListener('visibilitychange', sync);

  configure();
  paint();

  return {
    node,
    get params() { return { ...p }; },
    update(next) {
      const reshape = ['state', 'size'].some((k) => next[k] !== undefined && next[k] !== p[k]);
      p = { ...p, ...next };
      if (reshape) configure(); else colours();
      paint();
      sync();
    },
    destroy() {
      cancelAnimationFrame(raf);
      theme.disconnect();
      unwatch();
      unmotion();
      document.removeEventListener('visibilitychange', sync);
      node.remove();
    },
  };
}
