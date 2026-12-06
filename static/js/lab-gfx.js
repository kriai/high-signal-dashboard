// /lab sections 06 and 07: the thirteen generators and the six motion demos,
// plus the masthead band. Real stories come from the same feed request as
// the type specimen; nothing here invents a headline or a number.

import { feedArticles } from './lab.js';
import { forceStill, reducedMotion, seedFrom } from './gfx/core.js';
import { DEFAULTS, GENERATORS, GENERATOR_NAMES, setSprite } from './gfx/generators.js';
import { mountGraphic } from './gfx/mount.js';
import { mountBand } from './gfx/band.js';
import { drawIn, growBars, onFirstView, revealInOrder, ripple } from './gfx/motion.js';

const $ = (selector) => document.querySelector(selector);
const esc = (value) => String(value).replace(/[&<>"]/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const design = window.HSDesign;
const SPRITE = document.body.dataset.sprite;
setSprite(SPRITE);

function topStories(articles) {
  return articles.slice().sort((a, b) =>
    (b.signal_score || 0) - (a.signal_score || 0) || a.source.localeCompare(b.source));
}

/* == Masthead band and the reduced-motion preview ========================= */
const bands = [mountBand($('#band'), { color: 'var(--hs-anno)' })];

$('#stillBtn').addEventListener('click', (event) => {
  const on = event.currentTarget.getAttribute('aria-pressed') !== 'true';
  event.currentTarget.setAttribute('aria-pressed', String(on));
  forceStill(on);
});

/* == 06 Bench ============================================================= */
const RANGES = [
  ['scale', 'Scale', 0.5, 1.5, 0.01],
  ['density', 'Density', 0, 1, 0.01],
  ['speed', 'Speed', 0, 2, 0.01],
  ['distortion', 'Distortion', 0, 1, 0.01],
  ['rotation', 'Rotation', -180, 180, 1],
  ['stroke', 'Stroke (px)', 0.5, 3, 0.1],
];

const bench = {
  name: 'orbital',
  params: { ...DEFAULTS, seed: 1 },
  art: null,
};

function benchMount() {
  bench.art?.destroy();
  bench.art = mountGraphic($('#benchArt'), bench.name, bench.params);
  const generator = GENERATORS[bench.name];
  $('#benchCaption').innerHTML = `<b>${esc(generator.label)}</b> ${esc(generator.note)} <span>${generator.family === 'line' ? 'Line · SVG · story pictures' : 'Dots · canvas · ambient'}</span>`;
  $('#benchDraw').disabled = generator.family !== 'line';
  document.querySelectorAll('#genPick button').forEach((b) =>
    b.setAttribute('aria-checked', String(b.dataset.v === bench.name)));
}

function benchSet(next) {
  Object.assign(bench.params, next);
  bench.art.update(next);
  if ('state' in next) {
    document.querySelectorAll('#benchState button').forEach((b) =>
      b.setAttribute('aria-checked', String(b.dataset.v === next.state)));
  }
}

$('#genPick').innerHTML = GENERATOR_NAMES.map((name) =>
  `<button type="button" role="radio" aria-checked="false" data-v="${name}">${esc(GENERATORS[name].label)}</button>`).join('');
$('#genPick').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  bench.name = button.dataset.v;
  benchMount();
});

$('#benchRanges').innerHTML = RANGES.map(([key, label, min, max, step]) =>
  `<label class="lab-range"><span>${label}</span>
    <input type="range" min="${min}" max="${max}" step="${step}" value="${DEFAULTS[key]}" data-k="${key}">
    <output>${DEFAULTS[key]}</output></label>`).join('');
$('#benchRanges').addEventListener('input', (event) => {
  const input = event.target;
  if (!input.dataset.k) return;
  input.nextElementSibling.textContent = input.value;
  benchSet({ [input.dataset.k]: Number(input.value) });
});

$('#benchSeed').addEventListener('input', (event) => benchSet({ seed: Number(event.target.value) || 0 }));
$('#benchReseed').addEventListener('click', () => {
  const seed = Math.floor(Math.random() * 1e6);
  $('#benchSeed').value = seed;
  benchSet({ seed });
});

$('#benchState').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (button) benchSet({ state: button.dataset.v });
});

$('#benchInk').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  document.querySelectorAll('#benchInk button').forEach((b) => b.setAttribute('aria-checked', String(b === button)));
  const stage = $('#benchStage');
  stage.className = 'lab-bench__stage hs-cut ' +
    (button.dataset.v === 'paper' ? 'lab-bench__stage--paper' : `hs-inked hs-ink-${button.dataset.v}`);
  bench.art.repaint();
});

$('#benchDraw').addEventListener('click', async () => {
  benchSet({ state: 'static' });
  await drawIn(bench.art.node);
});

$('#benchReset').addEventListener('click', () => {
  bench.params = { ...DEFAULTS, seed: 1 };
  $('#benchSeed').value = 1;
  document.querySelectorAll('#benchRanges input').forEach((input) => {
    input.value = DEFAULTS[input.dataset.k];
    input.nextElementSibling.textContent = input.value;
  });
  benchSet({ ...bench.params });
});

benchMount();

/* == 06 All thirteen ======================================================== */
const gridArts = [];
$('#genGrid').innerHTML = GENERATOR_NAMES.map((name, i) =>
  `<button type="button" class="lab-gen hs-cut" data-v="${name}">
    <span class="lab-gen__art"></span>
    <span class="lab-gen__name"><span>${String(i + 1).padStart(2, '0')}</span>${esc(GENERATORS[name].label)}</span>
  </button>`).join('');
document.querySelectorAll('.lab-gen').forEach((card) => {
  const art = mountGraphic(card.querySelector('.lab-gen__art'), card.dataset.v, { seed: 7 });
  gridArts.push(art);
  card.addEventListener('pointerenter', () => art.update({ state: 'running' }));
  card.addEventListener('pointerleave', () => art.update({ state: 'paused' }));
  card.addEventListener('click', () => {
    bench.name = card.dataset.v;
    benchMount();
    $('#generators').scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' });
  });
});

/* == 06 Same story, same picture ========================================== */
function renderPlates(stories) {
  $('#plates').innerHTML = stories.map((story) => {
    const style = design.categoryStyle(story.category || 'Other');
    return `<article class="lab-plate hs-cut hs-inked hs-ink-${style.ink}" data-id="${esc(story.id)}" data-gen="${style.generator}">
      <div class="lab-plate__art"></div>
      <p class="lab-plate__meta"><span>${esc(story.category || 'Other')}</span><span>${esc(style.generator)} · ${seedFrom(story.id)}</span></p>
      <h4>${esc(story.title)}</h4></article>`;
  }).join('');
  document.querySelectorAll('.lab-plate').forEach((plate) => {
    mountGraphic(plate.querySelector('.lab-plate__art'), plate.dataset.gen, { seed: seedFrom(plate.dataset.id) });
  });
}

/* == 07 Demos ============================================================= */
const demoBand = mountBand($('#demoBand'), { color: 'var(--hs-anno)', cell: 12 });
bands.push(demoBand);
let bandRunning = true;
$('#bandToggle').addEventListener('click', (event) => {
  bandRunning = !bandRunning;
  demoBand.setSpeed(bandRunning ? 1 : 0);
  event.currentTarget.textContent = bandRunning ? 'Pause' : 'Play';
});

// 02 Lead
let leadArt = null;
async function playLead() {
  leadArt.update({ state: 'static' });
  await drawIn(leadArt.node, { duration: 1800, each: 70 });
  leadArt.update({ state: 'running' });
}

// 03 Posters
let posterArts = [];
async function playPosters() {
  const posters = [...document.querySelectorAll('.lab-demo-poster')];
  posterArts.forEach((art) => art.update({ state: 'static' }));
  const lift = revealInOrder(posters, { each: 90 });
  await Promise.all([lift, ...posterArts.map((art, i) => drawIn(art.node, { duration: 1100, each: 30, delay: 150 + i * 90 }))]);
}

// 04 Leader
const leader = $('#demoLeader');
leader.innerHTML = Array.from({ length: 48 }, () => '<i></i>').join('');
const playRipple = () => ripple([...leader.children]);

// 05 Loading
let loadingArts = [];
function renderLoading(loaded, stories) {
  loadingArts.forEach((art) => art.destroy());
  loadingArts = [];
  const host = $('#demoLoading');
  if (loaded && stories.length) {
    host.innerHTML = `<ol class="lab-skel">${stories.slice(0, 3).map((s) =>
      `<li><span class="lab-skel__sc">${s.signal_score}</span><span class="lab-skel__lines"><b>${esc(s.title)}</b><i>${esc(s.source)}</i></span></li>`).join('')}</ol>`;
    revealInOrder([...host.querySelectorAll('li')]);
    return;
  }
  host.innerHTML = `<ol class="lab-skel">${[0, 1, 2].map(() =>
    '<li><span class="lab-skel__sc lab-skel__dots"></span><span class="lab-skel__lines"><span class="lab-skel__dots lab-skel__bar"></span><span class="lab-skel__dots lab-skel__bar lab-skel__bar--short"></span></span></li>').join('')}</ol>`;
  host.querySelectorAll('.lab-skel__dots').forEach((el, i) => {
    loadingArts.push(mountGraphic(el, 'dots', { seed: 3 + i, density: 0.85, distortion: 0.1, speed: 1.4, state: 'running', color: 'var(--hs-muted)' }));
  });
}

let showLoaded = false;
$('#loadingToggle').addEventListener('click', async (event) => {
  showLoaded = !showLoaded;
  event.currentTarget.textContent = showLoaded ? 'Show loading' : 'Show loaded';
  renderLoading(showLoaded, topStories(await feedArticles().catch(() => [])));
});
renderLoading(false, []);

// 06 Score
function renderScore(story) {
  const host = $('#demoScore');
  if (!story || !Array.isArray(story.score_reasons) || !story.score_reasons.length) {
    host.innerHTML = '<p class="lab-cap">The feed did not load, so there is no real breakdown to show. This demo never uses made-up scores.</p>';
    return;
  }
  const reasons = story.score_reasons;
  const max = Math.max(...reasons.map((r) => Math.abs(r.delta)));
  host.innerHTML = `<p class="lab-score__title">${esc(story.title)}</p>
    <div class="lab-score">${reasons.map((r) => `
      <span class="lab-score__label">${esc(r.label)}</span>
      <span class="lab-score__track"><span class="lab-score__bar${r.delta < 0 ? ' lab-score__bar--neg' : ''}" style="width:${(Math.abs(r.delta) / max) * 100}%"></span></span>
      <span class="lab-score__delta">${r.delta > 0 ? '+' : ''}${r.delta}</span>`).join('')}
      <span class="lab-score__label lab-score__total">Signal score</span><span></span><span class="lab-score__delta lab-score__total">${story.signal_score}</span>
    </div>`;
}
const playScore = () => growBars([...document.querySelectorAll('.lab-score__bar')]);

const REPLAY = { lead: () => playLead(), posters: () => playPosters(), ripple: playRipple, score: playScore };
document.querySelectorAll('[data-replay]').forEach((button) => {
  button.addEventListener('click', () => REPLAY[button.dataset.replay]());
});

/* == Stories ============================================================== */
function setupStoryDemos(stories) {
  const lead = stories[0];
  const leadStyle = design.categoryStyle(lead?.category || 'Models & Releases');
  $('#demoLead').classList.add(`hs-ink-${leadStyle.ink}`);
  $('#demoLeadTag').textContent = lead ? lead.category : 'Models & Releases';
  if (lead) {
    $('#demoLeadTitle').textContent = lead.title;
    $('#demoLeadMeta').textContent = `${lead.source} · ${lead.signal_score}`;
  }
  leadArt = mountGraphic($('#demoLeadArt'), leadStyle.generator, {
    seed: lead ? seedFrom(lead.id) : 11, speed: 0.6, stroke: 1.1,
  });
  onFirstView($('#demoLead'), playLead);

  const picks = stories.length ? stories.slice(3, 8) : [];
  const fallback = ['Models & Releases', 'Crypto & Fintech', 'Chips & Hardware', 'Funding & M&A', 'Big Tech']
    .map((category, i) => ({ id: 'sample-' + i, category, title: '' }));
  const items = picks.length ? picks : fallback;
  $('#demoPosters').innerHTML = items.map((story) => {
    const style = design.categoryStyle(story.category || 'Other');
    return `<article class="lab-demo-poster hs-cut hs-inked hs-ink-${style.ink}" data-id="${esc(story.id)}" data-gen="${style.generator}">
      <div class="lab-demo-poster__glyph"></div>
      <span class="lab-demo-poster__cat">${esc(story.category || 'Other')}</span>
      <h4>${story.title ? esc(story.title) : '<span class="lab-cap">Headline from the feed</span>'}</h4>
      ${story.source ? `<p class="lab-demo-poster__ft"><span>${esc(story.source)}</span><span>${story.signal_score}</span></p>` : ''}
    </article>`;
  }).join('');
  posterArts = [...document.querySelectorAll('.lab-demo-poster')].map((poster) => {
    const art = mountGraphic(poster.querySelector('.lab-demo-poster__glyph'), poster.dataset.gen, {
      seed: seedFrom(poster.dataset.id), stroke: 1.2, density: 0.35,
    });
    poster.addEventListener('pointerenter', () => art.update({ state: 'running', speed: 2 }));
    poster.addEventListener('pointerleave', () => art.update({ state: 'paused' }));
    return art;
  });
  onFirstView($('#demoPosters'), playPosters);
  onFirstView(leader, playRipple);

  renderScore(lead);
  onFirstView($('#demoScore'), playScore);

  if (stories.length) renderPlates(stories.slice(0, 8));
  else $('#platesNote').textContent = 'the feed did not load, so there are no real stories to picture';
}

feedArticles()
  .then((articles) => setupStoryDemos(topStories(articles)))
  .catch(() => setupStoryDemos([]));

/* == Theme ================================================================ */
document.addEventListener('hs:theme', () => {
  bands.forEach((band) => band.setColor());
  [bench.art, ...gridArts, ...loadingArts].forEach((art) => art?.repaint());
});
