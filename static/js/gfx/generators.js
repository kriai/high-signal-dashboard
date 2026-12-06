// The thirteen generated graphics.
//
// Every generator reads the same parameters, so one set of controls drives
// them all:
//
//   seed        which variation; a story's id hashed with seedFrom()
//   color       any CSS colour; defaults to the text colour around it
//   scale       0.5–1.5, size inside its frame
//   density     0–1, how many rings, rays, lines or dots
//   speed       0–2, multiplies time when running
//   distortion  0–1, how far shapes bend away from the pure figure
//   rotation    -180–180 degrees
//   stroke      line width in screen pixels, whatever size it is drawn at
//   state       'static' | 'running' | 'paused'
//
// Two families. Line generators draw SVG on a 200-unit square: they are the
// story pictures, because the chosen style is thin line drawing. Dot
// generators draw on a canvas at any aspect: the masthead's language, used
// for loading and empty states. None of them ever draws numbers, axes or
// scales -- they are pictures, not data.

import { fmt } from './core.js';

export const DEFAULTS = {
  seed: 1,
  color: 'currentColor',
  scale: 1,
  density: 0.5,
  speed: 1,
  distortion: 0.3,
  rotation: 0,
  stroke: 1,
  state: 'static',
};

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const dot = (x, y, r) => `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="currentColor" stroke="none"/>`;
const pathFrom = (points, close) =>
  'M' + points.map(([x, y]) => fmt(x) + ' ' + fmt(y)).join('L') + (close ? 'Z' : '');

let spriteUrl = '/static/symbols.svg';
/** Where the symbol compositor finds the mark sprite. */
export function setSprite(url) { spriteUrl = url; }

const SYMBOL_POOL = [
  'cat-models', 'cat-research', 'cat-crypto', 'cat-security', 'cat-bigtech', 'cat-chips',
  'cat-business', 'cat-data', 'cat-science', 'ui-crosshair', 'ui-registration', 'ui-marker',
  'ui-chevrons', 'orn-lattice', 'orn-orbit', 'st-fresh',
];

export const GENERATORS = {
  /* ---------------------------------------------------------------- lines */
  orbital: {
    label: 'Orbital geometry',
    family: 'line',
    note: 'Tilted orbits around a core, each turning at its own slow rate.',
    frame({ p, t, rng }) {
      const n = 3 + Math.round(p.density * 7);
      let out = '';
      let outer = null;
      for (let i = 0; i < n; i++) {
        const rx = 28 + i * (58 / n);
        const ry = rx * (0.25 + rng() * 0.3) * (1 + p.distortion * 0.35 * Math.sin(t * 0.5 + i));
        const dir = rng() < 0.5 ? -1 : 1;
        const rate = 3 + rng() * 7;
        const angle = rng() * 180 + i * (180 / n) + dir * rate * t;
        out += `<ellipse cx="100" cy="100" rx="${fmt(rx)}" ry="${fmt(ry)}" transform="rotate(${fmt(angle)} 100 100)"/>`;
        outer = { rx, ry, angle };
      }
      out += dot(100, 100, 6 + rng() * 6);
      // One satellite riding the outermost orbit.
      const theta = rng() * TAU + t * 0.35;
      const a = (outer.angle * Math.PI) / 180;
      const x = outer.rx * Math.cos(theta), y = outer.ry * Math.sin(theta);
      out += dot(100 + x * Math.cos(a) - y * Math.sin(a), 100 + x * Math.sin(a) + y * Math.cos(a), 3.2);
      return out;
    },
  },

  radial: {
    label: 'Radial interference',
    family: 'line',
    note: 'Rays from a centre crossed by rings; the rays breathe in a slow wave.',
    frame({ p, t, rng }) {
      const n = 24 + Math.round(p.density * 72);
      const lobes = 2 + Math.floor(rng() * 4);
      let out = '';
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const base = 46 + rng() * 38 * (0.25 + p.distortion);
        const len = base + 7 * Math.sin(a * lobes + t * 0.8);
        out += `<line x1="${fmt(100 + 14 * Math.cos(a))}" y1="${fmt(100 + 14 * Math.sin(a))}" x2="${fmt(100 + len * Math.cos(a))}" y2="${fmt(100 + len * Math.sin(a))}"/>`;
      }
      for (let j = 0; j < 3; j++) {
        const r = 28 + j * 22 + 3 * Math.sin(t * 0.6 + j * 2);
        out += `<circle cx="100" cy="100" r="${fmt(r)}"/>`;
      }
      return out;
    },
  },

  globe: {
    label: 'Wireframe globe',
    family: 'line',
    note: 'Meridians turn about a tilted axis; latitudes hold still.',
    frame({ p, t, rng }) {
      const R = 80;
      const m = 6 + Math.round(p.density * 10);
      const k = 3 + Math.round(p.density * 4);
      const spin = rng() * Math.PI + t * 0.22;
      const persp = 0.1 + p.distortion * 0.25;
      let out = `<g transform="rotate(${fmt(-23.4 + rng() * 10)} 100 100)"><circle cx="100" cy="100" r="${R}"/>`;
      for (let i = 0; i < m; i++) {
        const rx = Math.abs(R * Math.sin((i / m) * Math.PI + spin));
        if (rx > 0.6) out += `<ellipse cx="100" cy="100" rx="${fmt(rx)}" ry="${R}"/>`;
      }
      for (let j = 1; j < k; j++) {
        const lat = -Math.PI / 2 + (j / k) * Math.PI;
        const y = 100 + R * Math.sin(lat);
        const w = R * Math.cos(lat);
        out += `<ellipse cx="100" cy="${fmt(y)}" rx="${fmt(w)}" ry="${fmt(w * persp)}"/>`;
      }
      return out + '</g>';
    },
  },

  contour: {
    label: 'Topographic contours',
    family: 'line',
    note: 'Nested elevation lines from seeded noise; the terrain shifts slowly.',
    frame({ p, t, rng, noise }) {
      const levels = 5 + Math.round(p.density * 9);
      const cx = 90 + rng() * 20, cy = 90 + rng() * 20;
      const amp = 0.08 + p.distortion * 0.45;
      const ox = rng() * 50, oy = rng() * 50;
      let out = '';
      for (let j = 1; j <= levels; j++) {
        const r0 = j * (84 / levels);
        const points = [];
        for (let s = 0; s < 72; s++) {
          const th = (s / 72) * TAU;
          const n = noise(ox + Math.cos(th) * 1.3, oy + Math.sin(th) * 1.3, j * 0.07 + t * 0.06);
          const r = r0 * (1 + amp * n);
          points.push([cx + r * Math.cos(th), cy + r * Math.sin(th) * 0.92]);
        }
        out += `<path d="${pathFrom(points, true)}"/>`;
      }
      return out;
    },
  },

  flow: {
    label: 'Flow field',
    family: 'line',
    note: 'Short streamlines following a seeded vector field that drifts.',
    frame({ p, t, rng, noise }) {
      const count = 30 + Math.round(p.density * 90);
      const turn = TAU * (0.4 + p.distortion);
      let out = '';
      for (let i = 0; i < count; i++) {
        let x = 14 + rng() * 172, y = 14 + rng() * 172;
        const points = [[x, y]];
        for (let s = 0; s < 20; s++) {
          const a = noise(x * 0.012, y * 0.012, t * 0.05) * turn;
          x += Math.cos(a) * 3.2;
          y += Math.sin(a) * 3.2;
          if (x < 8 || x > 192 || y < 8 || y > 192) break;
          points.push([x, y]);
        }
        if (points.length > 8) out += `<path d="${pathFrom(points)}"/>`;  // stubs read as noise
      }
      return out;
    },
  },

  circuit: {
    label: 'Circuit',
    family: 'line',
    note: 'A die with pins; traces leave it on a grid with 45° bends and end in vias. A few signals travel along them.',
    frame({ p, t, rng }) {
      const STEP = 8;
      const half = 22 + p.scale * 4;
      const pins = 3 + Math.round(p.density * 4);
      const taken = new Set();
      const cell = (x, y) => Math.round(x / 4) + ',' + Math.round(y / 4);
      // The die: a square, an inner square and a pin-one mark.
      let out = `<rect x="${fmt(100 - half)}" y="${fmt(100 - half)}" width="${fmt(half * 2)}" height="${fmt(half * 2)}"/>` +
        `<rect x="${fmt(100 - half + 7)}" y="${fmt(100 - half + 7)}" width="${fmt(half * 2 - 14)}" height="${fmt(half * 2 - 14)}"/>` +
        dot(100 - half + 12, 100 - half + 12, 1.8);
      const traces = [];
      const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      sides.forEach(([nx, ny]) => {
        // A side's traces move as a bus: they all lean the same way, and the
        // one nearest the lean bends first, so parallel traces never cross.
        const lean = rng() < 0.5 ? -1 : 1;
        const diagonal = 1 + Math.floor(rng() * (1 + p.distortion * 4));
        for (let i = 0; i < pins; i++) {
          const along = -half + (half * 2) * (i + 1) / (pins + 1);
          const x0 = 100 + nx * half + (ny ? along : 0);
          const y0 = 100 + ny * half + (nx ? along : 0);
          const x1 = x0 + nx * 6, y1 = y0 + ny * 6;
          out += `<line x1="${fmt(x0)}" y1="${fmt(y0)}" x2="${fmt(x1)}" y2="${fmt(y1)}"/>`;
          const routed = rng() >= 0.25; // not every pin is routed
          const reach = 4 + Math.floor(rng() * 10);
          if (!routed) continue;
          const legs = [
            [nx, ny, 1 + (lean > 0 ? pins - 1 - i : i)],
            [nx || lean, ny || lean, diagonal],
            [nx, ny, reach],
          ];
          let x = x1, y = y1;
          const points = [[x, y]];
          for (const [dx, dy, steps] of legs) {
            const len = dx && dy ? STEP * 0.75 : STEP;
            let s = 0;
            for (; s < steps; s++) {
              const nxp = x + dx * len, nyp = y + dy * len;
              if (nxp < 10 || nxp > 190 || nyp < 10 || nyp > 190 || taken.has(cell(nxp, nyp))) break;
              taken.add(cell(nxp, nyp));
              x = nxp; y = nyp;
            }
            points.push([x, y]);
            if (s < steps) break;
          }
          const path = points.filter((pt, k) => k === 0 || pt[0] !== points[k - 1][0] || pt[1] !== points[k - 1][1]);
          if (path.length < 2 || Math.hypot(x - x1, y - y1) < STEP * 2) continue;
          traces.push(path);
          out += `<path d="${pathFrom(path)}"/><circle cx="${fmt(x)}" cy="${fmt(y)}" r="2.4"/>`;
        }
      });
      // Signals: a third of the traces carry one dot, each at its own pace.
      traces.forEach((points) => {
        if (rng() > 0.34) return;
        const phase = rng();
        const f = ((t * 0.18 + phase) % 1 + 1) % 1;
        const lengths = points.slice(1).map((pt, k) => Math.hypot(pt[0] - points[k][0], pt[1] - points[k][1]));
        let left = f * lengths.reduce((a, b) => a + b, 0);
        let i = 0;
        while (i < lengths.length - 1 && left > lengths[i]) { left -= lengths[i]; i++; }
        const u = lengths[i] ? Math.min(1, left / lengths[i]) : 0;
        out += dot(lerp(points[i][0], points[i + 1][0], u), lerp(points[i][1], points[i + 1][1], u), 1.9);
      });
      return out;
    },
  },

  interference: {
    label: 'Optical interference',
    family: 'line',
    note: 'Two sets of rings slightly apart; the second circles the first, so the moiré moves.',
    frame({ p, t, rng }) {
      const n = 10 + Math.round(p.density * 20);
      const gap = 86 / n;
      const off = 10 + rng() * 16 + p.distortion * 20;
      const phi = rng() * TAU + t * 0.15;
      const ax = 100 - (off / 2) * Math.cos(phi), ay = 100 - (off / 2) * Math.sin(phi);
      const bx = 100 + (off / 2) * Math.cos(phi), by = 100 + (off / 2) * Math.sin(phi);
      let out = '';
      for (let i = 1; i <= n; i++) {
        const r = i * gap;
        out += `<circle cx="${fmt(ax)}" cy="${fmt(ay)}" r="${fmt(r)}"/><circle cx="${fmt(bx)}" cy="${fmt(by)}" r="${fmt(r)}"/>`;
      }
      return out;
    },
  },

  spiral: {
    label: 'Parametric spiral',
    family: 'line',
    note: 'An Archimedean spiral with a seeded wobble, turning slowly about its axis.',
    frame({ p, t, rng }) {
      const turns = 2 + p.density * 6;
      const lobes = 3 + Math.floor(rng() * 5);
      const wobble = p.distortion * 0.16;
      const start = rng() * TAU + t * 0.2;
      const steps = Math.round(turns * 90);
      const points = [];
      for (let s = 0; s <= steps; s++) {
        const th = (s / steps) * turns * TAU;
        const r = (2 + th * (84 / (turns * TAU))) * (1 + wobble * Math.sin(lobes * th + t * 0.7));
        points.push([100 + r * Math.cos(th + start), 100 + r * Math.sin(th + start)]);
      }
      return `<path d="${pathFrom(points)}"/><line x1="100" y1="10" x2="100" y2="190"/>`;
    },
  },

  network: {
    label: 'Network diagram',
    family: 'line',
    note: 'Seeded nodes joined to their near neighbours; the nodes drift a little.',
    frame({ p, t, rng }) {
      const n = 8 + Math.round(p.density * 22);
      const reach = 40 + p.density * 24;
      const sway = 2 + p.distortion * 10;
      const nodes = Array.from({ length: n }, () => {
        const phase = rng() * TAU;
        const x = 18 + rng() * 164 + sway * Math.sin(t * 0.4 + phase);
        const y = 18 + rng() * 164 + sway * Math.cos(t * 0.33 + phase);
        return { x, y, hub: rng() < 0.18 };
      });
      let out = '';
      nodes.forEach((a, i) => nodes.slice(i + 1).forEach((b) => {
        if (Math.hypot(a.x - b.x, a.y - b.y) < reach) {
          out += `<line x1="${fmt(a.x)}" y1="${fmt(a.y)}" x2="${fmt(b.x)}" y2="${fmt(b.y)}"/>`;
        }
      }));
      nodes.forEach((node) => {
        out += node.hub ? `<circle cx="${fmt(node.x)}" cy="${fmt(node.y)}" r="5.5"/>` + dot(node.x, node.y, 2) : dot(node.x, node.y, 2.6);
      });
      return out;
    },
  },

  symbols: {
    label: 'Geometric symbols',
    family: 'line',
    note: 'Marks from the symbol set placed on a grid; a few turn in place.',
    frame({ p, t, rng, k }) {
      const g = 3 + Math.round(p.density * 3);
      const cell = 180 / g;
      const size = cell * (0.5 + 0.25 * (1 - p.distortion));
      // Keep the marks' own stroke at the chosen screen width.
      const symStroke = fmt((p.stroke * k * 24) / size / p.scale);
      let out = `<g style="--hs-sym-stroke:${symStroke}">`;
      for (let i = 0; i < g; i++) {
        for (let j = 0; j < g; j++) {
          const id = SYMBOL_POOL[Math.floor(rng() * SYMBOL_POOL.length)];
          const turning = rng() < 0.25;
          const base = Math.floor(rng() * 4) * 90;
          const angle = base + (turning ? t * 12 * (rng() < 0.5 ? -1 : 1) : 0);
          const cx = 10 + cell * (i + 0.5), cy = 10 + cell * (j + 0.5);
          out += `<use href="${spriteUrl}#${id}" x="${fmt(cx - size / 2)}" y="${fmt(cy - size / 2)}" width="${fmt(size)}" height="${fmt(size)}" transform="rotate(${fmt(angle)} ${fmt(cx)} ${fmt(cy)})"/>`;
        }
      }
      return out + '</g>';
    },
  },

  /* ----------------------------------------------------------------- dots */
  dots: {
    label: 'Dot matrix',
    family: 'dot',
    note: 'A grid of dots whose size follows a travelling wave.',
    draw(c, w, h, { p, t, noise }) {
      const step = lerp(15, 6, p.density) * p.scale;
      for (let y = step / 2; y < h; y += step) {
        for (let x = step / 2; x < w; x += step) {
          const wave = 0.5 + 0.5 * Math.sin(x * 0.018 + t * 1.1) * Math.cos(y * 0.03 - t * 0.6);
          const n = 0.5 + 0.5 * noise(x * 0.01, y * 0.01, t * 0.1);
          const v = lerp(wave, n, p.distortion);
          c.beginPath();
          c.arc(x, y, Math.max(0.3, step * 0.45 * v), 0, TAU);
          c.fill();
        }
      }
    },
  },

  halftone: {
    label: 'Halftone sphere',
    family: 'dot',
    note: 'A lit sphere in halftone dots; the light circles it slowly.',
    draw(c, w, h, { p, t, noise }) {
      const R = Math.min(w, h) * 0.42 * p.scale;
      const step = lerp(11, 4.5, p.density);
      const la = t * 0.35;
      const light = [Math.cos(la) * 0.6, -0.5, Math.sin(la) * 0.6 + 0.62];
      const ll = Math.hypot(...light);
      for (let y = -R; y <= R; y += step) {
        for (let x = -R; x <= R; x += step) {
          const d2 = x * x + y * y;
          if (d2 > R * R) continue;
          const z = Math.sqrt(R * R - d2);
          let lit = (x * light[0] + y * light[1] + z * light[2]) / (R * ll);
          lit += p.distortion * 0.4 * noise(x * 0.04, y * 0.04, 3);
          const r = step * 0.55 * (1 - Math.max(0, Math.min(1, lit)));
          if (r < 0.25) continue;
          c.beginPath();
          c.arc(w / 2 + x, h / 2 + y, r, 0, TAU);
          c.fill();
        }
      }
    },
  },

  landscape: {
    label: 'Particle landscape',
    family: 'dot',
    note: 'Rows of particles over a noise terrain, nearer rows larger; the terrain rolls past.',
    draw(c, w, h, { p, t, noise }) {
      const rows = Math.round(18 + p.density * 42);
      const amp = h * (0.12 + p.distortion * 0.22) * p.scale;
      const horizon = h * 0.28;
      for (let j = 0; j < rows; j++) {
        const depth = j / (rows - 1);            // 0 far, 1 near
        const persp = 0.35 + depth * 0.65;
        const yBase = horizon + depth * depth * (h * 0.66);
        const gap = lerp(7, 3.2, p.density) / persp;
        const size = 0.35 + depth * 1.25;
        c.globalAlpha = 0.35 + depth * 0.65;
        for (let x = -w * 0.1; x < w * 1.1; x += gap) {
          const wx = (x - w / 2) / (w * persp);
          const height = noise(wx * 3 + 10, depth * 3 + t * 0.12, 1.7);
          const y = yBase - height * amp * persp;
          if (y < 0 || y > h) continue;
          c.beginPath();
          c.arc(x, y, size, 0, TAU);
          c.fill();
        }
      }
      c.globalAlpha = 1;
    },
  },
};

export const GENERATOR_NAMES = Object.keys(GENERATORS);
