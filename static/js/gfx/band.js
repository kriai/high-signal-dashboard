// The masthead's halftone band: the one thing on the page that moves all the
// time. A fragment shader on Paper Shaders' renderer, which already pauses
// off screen and in hidden tabs. Without WebGL, or under reduced motion, it
// is the same field standing still.

import { ShaderMount } from '../../vendor/paper-shaders/shader-mount.js';
import { onMotionPreferenceChange, reducedMotion } from './core.js';

// Round dots on a fixed CSS-pixel grid. Each dot's radius follows two
// slow sine waves across the band, so the field reads as one printed tone
// drifting sideways. u_time is in seconds, scaled by the mount's speed.
const FRAGMENT = `#version 300 es
precision mediump float;

uniform float u_time;
uniform vec2 u_resolution;
uniform float u_pixelRatio;
uniform vec4 u_color;
uniform float u_cell;
uniform float u_wave;

out vec4 fragColor;

void main() {
  vec2 size = u_resolution / u_pixelRatio;
  vec2 px = vec2(gl_FragCoord.x, u_resolution.y - gl_FragCoord.y) / u_pixelRatio;
  vec2 cell = floor(px / u_cell);
  vec2 centre = (cell + 0.5) * u_cell;
  float u = centre.x / size.x;
  float t = u_time;
  float v = (sin(u * 11.0 * u_wave + t * 0.35) + sin(u * 27.0 * u_wave + centre.y / 20.0 - t * 0.55)) * 0.25 + 0.5;
  float radius = max(0.3, v * u_cell * 0.5);
  float d = length(px - centre);
  float edge = 0.75;
  float a = (1.0 - smoothstep(radius - edge, radius + edge, d)) * u_color.a;
  fragColor = vec4(u_color.rgb * a, a);
}
`;

function rgba(color) {
  const probe = document.createElement('span');
  probe.style.color = color;
  document.body.appendChild(probe);
  const [r, g, b, a = 1] = getComputedStyle(probe).color.match(/[\d.]+/g).map(Number);
  probe.remove();
  return [r / 255, g / 255, b / 255, a];
}

function stillBand(host, color, cell) {
  const width = Math.max(200, Math.round(host.clientWidth));
  const height = Math.max(20, Math.round(host.clientHeight));
  let dots = '';
  for (let y = cell / 2; y < height; y += cell) {
    for (let x = cell / 2; x < width; x += cell) {
      const u = x / width;
      const v = (Math.sin(u * 11) + Math.sin(u * 27 + y / 20)) * 0.25 + 0.5;
      dots += `<circle cx="${x}" cy="${y}" r="${Math.max(0.3, v * cell * 0.5).toFixed(2)}"/>`;
    }
  }
  host.innerHTML = `<svg viewBox="0 0 ${width} ${height}" width="100%" height="100%" fill="${color}" aria-hidden="true">${dots}</svg>`;
}

/**
 * Mount the band into `host`.
 * @param {object} options
 * @param {string} options.color  any CSS colour, e.g. 'var(--hs-anno)'
 * @param {number} [options.cell] dot spacing in CSS pixels
 * @param {number} [options.speed] 1 is the designed pace
 */
export function mountBand(host, { color = 'var(--hs-anno)', cell = 9, speed = 1 } = {}) {
  let mount = null;
  let currentSpeed = speed;
  try {
    mount = new ShaderMount(host, FRAGMENT, {
      u_color: rgba(color), u_cell: cell, u_wave: 1,
    }, { premultipliedAlpha: true, alpha: true }, reducedMotion() ? 0 : speed);
  } catch (error) {
    stillBand(host, color, cell);
    const resize = new ResizeObserver(() => stillBand(host, color, cell));
    resize.observe(host);
    return { webgl: false, setColor() { stillBand(host, color, cell); }, setSpeed() {}, destroy() { resize.disconnect(); host.innerHTML = ''; } };
  }

  const applyMotion = () => mount.setSpeed(reducedMotion() ? 0 : currentSpeed);
  const unmotion = onMotionPreferenceChange(applyMotion);

  return {
    webgl: true,
    /** Re-read the colour, e.g. after the theme changes. */
    setColor(next = color) { mount.setUniforms({ u_color: rgba(next) }); },
    setSpeed(next) { currentSpeed = next; applyMotion(); },
    destroy() { unmotion(); mount.dispose(); },
  };
}
