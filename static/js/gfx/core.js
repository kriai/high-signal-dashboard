// Shared pieces for the generated graphics: seeded randomness, noise, and the
// rules every moving thing follows (reduced motion, off-screen pause).

/** A fast 32-bit seeded generator. Same seed, same sequence, every load. */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a: turns a story id (or any string) into a seed. */
export function seedFrom(value) {
  let hash = 0x811c9dc5;
  const text = String(value);
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Seeded 3D value noise in [-1, 1]. Smooth enough for contours and flow,
    cheap enough to call a few thousand times a frame. */
export function createNoise(seed) {
  const random = seededRandom(seed ^ 0x9E3779B9);
  const size = 256;
  const values = new Float32Array(size);
  const perm = new Uint8Array(size * 2);
  for (let i = 0; i < size; i++) { values[i] = random() * 2 - 1; perm[i] = i; }
  for (let i = size - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  for (let i = 0; i < size; i++) perm[i + size] = perm[i];

  const fade = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;
  const at = (x, y, z) => values[perm[perm[perm[x & 255] + (y & 255)] + (z & 255)]];

  return function noise(x, y, z = 0) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = fade(x - xi), yf = fade(y - yi), zf = fade(z - zi);
    const x0 = lerp(at(xi, yi, zi), at(xi + 1, yi, zi), xf);
    const x1 = lerp(at(xi, yi + 1, zi), at(xi + 1, yi + 1, zi), xf);
    const x2 = lerp(at(xi, yi, zi + 1), at(xi + 1, yi, zi + 1), xf);
    const x3 = lerp(at(xi, yi + 1, zi + 1), at(xi + 1, yi + 1, zi + 1), xf);
    return lerp(lerp(x0, x1, yf), lerp(x2, x3, yf), zf);
  };
}

const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const motionListeners = new Set();
let forcedStill = false;

/** True when the reader asked for less motion. Read it each time: the
    setting can change while the page is open. */
export function reducedMotion() {
  return forcedStill || motionQuery.matches;
}

export function onMotionPreferenceChange(callback) {
  motionListeners.add(callback);
  return () => motionListeners.delete(callback);
}

/** /lab's "preview reduced motion" switch: behave as if the system asked. */
export function forceStill(still) {
  forcedStill = Boolean(still);
  motionListeners.forEach((callback) => callback(reducedMotion()));
}

motionQuery.addEventListener('change', () => {
  motionListeners.forEach((callback) => callback(reducedMotion()));
});

/** One shared observer: things that move register here and are told when
    they enter or leave the viewport. */
const watchers = new Map();
const viewport = new IntersectionObserver((entries) => {
  entries.forEach((entry) => watchers.get(entry.target)?.forEach((callback) => callback(entry.isIntersecting)));
}, { rootMargin: '64px' });

export function watchVisibility(element, callback) {
  if (!watchers.has(element)) {
    watchers.set(element, new Set());
    viewport.observe(element);
  }
  watchers.get(element).add(callback);
  return () => {
    const set = watchers.get(element);
    set?.delete(callback);
    if (set && !set.size) { watchers.delete(element); viewport.unobserve(element); }
  };
}

/** A colour the canvas can use. "currentColor" resolves against the element. */
export function resolveColor(element, color) {
  if (!color || color === 'currentColor') return getComputedStyle(element).color;
  if (color.startsWith('var(')) {
    const name = color.slice(4, -1).trim();
    return getComputedStyle(element).getPropertyValue(name).trim() || getComputedStyle(element).color;
  }
  return color;
}

export const fmt = (n) => (Math.round(n * 100) / 100).toString();
