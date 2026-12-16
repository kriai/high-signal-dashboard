// The live app's pictures: the masthead's halftone band, and the line art
// dashboard.js asks for with data-gen (stories, topic headers), data-dots
// (loading rows) and data-field (empty states).
//
// dashboard.js stays a classic script that knows nothing about this module.
// It renders HTML strings into #grid; this watches #grid and mounts the
// pictures each time the contents are replaced. If this module fails to load
// (no module support, a blocked file), the app works the same without them.
//
// Motion follows the design's rules: every picture paints a still frame
// first; a story's picture draws itself in the first time it is seen, once
// a session; after that a re-render (a filter, a read mark) shows it still.
// What keeps moving is chosen so the page never has more than a few
// things in motion at once, all slow:
//   - the masthead band
//   - the lead's picture, and the two side cards beside it at half its pace
//   - the header of the topic being read (the one the index marks), alone
// Posters stay still until hovered. Anything off screen pauses, and reduced
// motion keeps everything still (gfx/core.js).
//
// Two things move only while something is happening:
//   - a thinking orb (gfx/orb.js) wherever dashboard.js marks a wait with
//     data-orb: the loading view, a summary on its way, a source being
//     tested. It goes when the wait does.
//   - a beam (gfx/beam.js) runs three laps round the new-headlines pill
//     when it appears or its count goes up, then fades.

import { mountGraphic } from './gfx/mount.js';
import { mountBand } from './gfx/band.js';
import { drawIn, growBars, onFirstView, revealInOrder } from './gfx/motion.js';
import { seedFrom } from './gfx/core.js';
import { mountOrb } from './gfx/orb.js';
import { mountBeam } from './gfx/beam.js';

const grid = document.getElementById('grid');
const index = document.getElementById('catIndexNav');
const DRIFT = { lead: 0.6, side: 0.3, topic: 0.35 };
let arts = [];
// Topic header pictures by section id, and which ones have finished drawing
// in: a header only drifts once it is drawn and is the one being read.
let topicArts = new Map();
const topicReady = new Set();
let activeTopic = null;
const drawn = new Set();
let revealed = false;
let openDetail = null;

function mountStories() {
  arts.forEach((art) => art.destroy());
  arts = [];
  topicArts = new Map();
  topicReady.clear();

  grid.querySelectorAll('[data-gen]').forEach((host) => {
    const target = host.querySelector('.hs-lead__art') || host;
    const isLead = host.classList.contains('hs-lead__plate');
    const isTopic = host.classList.contains('hs-topic__art');
    const isSide = host.classList.contains('hs-side__art');
    const topicId = isTopic ? host.closest('.hs-topic').id : null;
    const key = host.dataset.gen + '|' + host.dataset.seed;
    let art;
    try {
      art = mountGraphic(target, host.dataset.gen, {
        seed: seedFrom(host.dataset.seed),
        stroke: isLead ? 1.1 : 1.2,
        density: isLead || isTopic ? 0.5 : 0.2,
        speed: 0.6,
      });
    } catch (error) {
      return; // an unknown generator name leaves the plate plain
    }
    arts.push(art);
    if (topicId) topicArts.set(topicId, art);

    const settle = () => {
      if (isLead) art.update({ state: 'running', speed: DRIFT.lead });
      else if (isSide) art.update({ state: 'running', speed: DRIFT.side });
      else if (topicId) { topicReady.add(topicId); syncTopics(); }
    };
    if (drawn.has(key)) settle();
    else onFirstView(host, () => { drawn.add(key); drawIn(art.node).then(settle); });

    // Hovering a poster or side card quickens its picture; leaving returns a
    // side card to its drift and stops a poster.
    const card = host.closest('.hs-poster, .hs-side');
    if (card) {
      card.addEventListener('pointerenter', () => art.update({ state: 'running', speed: 2 }));
      card.addEventListener('pointerleave', () => art.update(isSide
        ? { state: 'running', speed: DRIFT.side } : { state: 'paused' }));
    }
  });

  grid.querySelectorAll('[data-dots]').forEach((host, i) => {
    arts.push(mountGraphic(host, 'dots', {
      seed: 5 + i, density: 0.85, distortion: 0.1, speed: 1.4,
      state: 'running', color: 'var(--hs-muted)',
    }));
  });

  grid.querySelectorAll('[data-field]').forEach((host) => {
    arts.push(mountGraphic(host, 'landscape', {
      seed: 7, density: 0.6, speed: 0.5, state: 'running', color: 'var(--hs-muted)',
    }));
  });

  // The top picks rise in, in order, the first time the front page shows.
  const posters = [...grid.querySelectorAll('.hs-poster')];
  if (!revealed && posters.length) {
    revealed = true;
    onFirstView(posters[0].parentElement, () => revealInOrder(posters));
  }

  // A score breakdown grows its bars when it opens, not on every re-render
  // while it stays open.
  const detail = grid.querySelector('.hs-detail');
  const owner = detail && (detail.closest('[data-item]') || detail.closest('[data-for]'));
  const id = owner ? owner.dataset.id || owner.dataset.for : null;
  if (id && id !== openDetail) growBars([...detail.querySelectorAll('.hs-why__piece')]);
  openDetail = id;
}

// dashboard.js marks the topic being read in the index (aria-current) as
// the page scrolls, on wide and narrow screens alike; that header drifts and
// the one before it stops.
function syncTopics() {
  const link = index && index.querySelector('.hs-catindex__link[aria-current]');
  const href = link ? link.getAttribute('href') : '';
  activeTopic = href.startsWith('#topic-') ? href.slice(1) : null;
  topicArts.forEach((art, id) => {
    const on = id === activeTopic && topicReady.has(id);
    if (on !== (art.params.state === 'running')) {
      art.update(on ? { state: 'running', speed: DRIFT.topic } : { state: 'paused' });
    }
  });
}

if (index) {
  new MutationObserver(syncTopics).observe(index,
    { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-current'] });
}

// One mount per paint, however many times the grid changed before it.
let queued = false;
function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; mountStories(); syncTopics(); syncOrbs(); });
}

// Orbs live in the grid and in the sources dialog, both of which dashboard.js
// rewrites wholesale; mount the new hosts and let go of the ones it removed.
const orbs = new Map();
function syncOrbs() {
  orbs.forEach((orb, host) => {
    if (!host.isConnected) { orb.destroy(); orbs.delete(host); }
  });
  document.querySelectorAll('[data-orb]').forEach((host) => {
    if (orbs.has(host)) return;
    orbs.set(host, mountOrb(host, {
      state: 'searching', size: Number(host.dataset.orb) || 20,
      // The small inline orb sits beside muted text; a shallower fade keeps
      // the back of it from washing out.
      ink: 'currentColor', paper: 'auto', fade: Number(host.dataset.orb) > 20 ? 0.7 : 0.5,
    }));
  });
}

const sources = document.getElementById('sourcesDialog');
// Only the orbs: the dialog changing must not remount the stories' pictures.
let orbsQueued = false;
if (sources) new MutationObserver(() => {
  if (orbsQueued) return;
  orbsQueued = true;
  requestAnimationFrame(() => { orbsQueued = false; syncOrbs(); });
}).observe(sources, { childList: true, subtree: true });

// The pill's words change on every poll that finds stories; the beam runs
// when it first shows and again only when the count changes.
const pill = document.getElementById('newPill');
if (pill) {
  const beam = mountBeam(pill, { color: 'var(--hs-on-blue)', laps: 3, autoplay: false });
  let said = '';
  new MutationObserver(() => {
    if (pill.hidden) { said = ''; beam.stop(); return; }
    const now = pill.textContent;
    if (now && now !== said) { said = now; beam.play(); }
  }).observe(pill, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
}

if (grid) {
  new MutationObserver(schedule).observe(grid, { childList: true });
  schedule();
}

const band = mountBand(document.getElementById('band'));

// Pictures read their colours from CSS once, when they paint, so a theme
// switch repaints them.
new MutationObserver(() => {
  arts.forEach((art) => art.repaint());
  if (band) band.setColor();
}).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
