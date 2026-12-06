// /lab: the design system's specimen page. Everything it shows is read from
// tokens.css, symbols.svg and categories.js, so the page cannot drift from
// the files the app will use.

const root = document.documentElement;
const SPRITE = document.body.dataset.sprite;
const design = window.HSDesign;
const $ = (selector) => document.querySelector(selector);

const esc = (value) => String(value).replace(/[&<>"]/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const token = (name) => getComputedStyle(root).getPropertyValue(name).trim();
const symbol = (id, extra = '') =>
  `<svg class="hs-symbol" aria-hidden="true" ${extra}><use href="${SPRITE}#${id}"/></svg>`;

function wireSymbols(scope = document) {
  scope.querySelectorAll('use[data-sym]').forEach((use) => {
    use.setAttribute('href', `${SPRITE}#${use.dataset.sym}`);
  });
}

/* == Masthead band ========================================================
   A still halftone field, drawn at the band's real width so the dots stay
   round. Phase 2 replaces it with the slow-moving version. */
function drawBand() {
  const band = $('#band');
  const width = Math.max(200, Math.round(band.clientWidth));
  const height = 70;
  const step = 9;
  let dots = '';
  for (let y = 4; y < height; y += step) {
    for (let x = 4; x < width; x += step) {
      const u = x / width;
      const v = (Math.sin(u * 11) + Math.sin(u * 27 + y / 20)) * 0.25 + 0.5;
      const r = Math.max(0.3, v * step * 0.5);
      dots += `<circle cx="${x}" cy="${y}" r="${r.toFixed(2)}"/>`;
    }
  }
  band.innerHTML = `<svg viewBox="0 0 ${width} ${height}" fill="currentColor">${dots}</svg>`;
}

/* == Theme ================================================================ */
function setTheme(theme) {
  root.dataset.theme = theme;
  try { localStorage.setItem('hs.theme', theme); } catch (error) { /* private mode */ }
  $('#themeLabel').textContent = theme === 'dark' ? 'Light' : 'Dark';
  renderColour();
}

$('#themeBtn').addEventListener('click', () => {
  setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
});

/* == Colour =============================================================== */
function luminance(hex) {
  const value = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const GROUNDS = [
  ['--hs-paper', 'Paper', 'Page'],
  ['--hs-sand', 'Sand', 'Quiet cards, fields, tab rail'],
  ['--hs-ink', 'Ink', 'Text, rules, open tab'],
  ['--hs-muted', 'Muted', 'Meta on paper and sand'],
];

const INKS = [
  ['orange', 'Signal Orange'],
  ['blue', 'Electric Blue'],
  ['olive', 'Muted Olive'],
  ['char', 'Charcoal'],
];

const PAIRS = [
  ['--hs-ink', '--hs-paper'], ['--hs-ink', '--hs-sand'],
  ['--hs-muted', '--hs-paper'], ['--hs-muted', '--hs-sand'],
  ['--hs-orange-text', '--hs-paper'], ['--hs-blue-text', '--hs-paper'],
  ['--hs-olive-text', '--hs-paper'], ['--hs-anno', '--hs-paper'],
  ['--hs-on-orange', '--hs-orange'], ['--hs-on-blue', '--hs-blue'],
  ['--hs-on-olive', '--hs-olive'], ['--hs-on-char', '--hs-char'],
  ['--hs-on-ink', '--hs-ink'],
];

function renderColour() {
  $('#grounds').innerHTML = GROUNDS.map(([name, label, role]) => {
    const value = token(name);
    const light = '#F0EADC';
    const dark = '#222222';
    const text = contrast(value, light) > contrast(value, dark) ? light : dark;
    return `<div class="lab-swatch" style="background:${value};color:${text}">
      <span class="lab-swatch__name">${label}</span>
      <span class="lab-swatch__meta">${name}<br>${value.toUpperCase()} · ${role}</span></div>`;
  }).join('');

  $('#inks').innerHTML = INKS.map(([ink, label]) => {
    const members = design.categories.filter((category) => category.ink === ink);
    return `<div class="lab-ink hs-cut hs-inked hs-ink-${ink}">
      <div class="lab-ink__head"><span>--hs-${ink}</span><span>${token('--hs-' + ink).toUpperCase()}</span></div>
      <span class="lab-ink__name">${label}</span>
      <ul>${members.map((m) => `<li>${symbol(m.symbol)}${esc(m.name)}</li>`).join('')}</ul></div>`;
  }).join('');

  $('#contrast tbody').innerHTML = PAIRS.map(([fg, bg]) => {
    const ratio = contrast(token(fg), token(bg));
    const pass = ratio >= 4.5;
    return `<tr><td><code>${fg}</code></td><td><code>${bg}</code></td>
      <td><span class="lab-sample" style="color:${token(fg)};background:${token(bg)}">Signal 89 · 4h ago</span></td>
      <td class="lab-ratio">${ratio.toFixed(2)}</td>
      <td>${pass
        ? `<span class="lab-pass">${symbol('ui-read')}Pass</span>`
        : `<span class="lab-fail">${symbol('st-broken')}Fail</span>`}</td></tr>`;
  }).join('');
}

/* == Type =================================================================
   Set with the live feed when there is one. The fallback is plainly not
   news: invented headlines would be fictional reporting. */
const JUNK_SUMMARY = /not a robot|click the box|^welcome to|subscribe now|^curated weekly/i;
const decoder = document.createElement('textarea');

function usableSummary(article) {
  const raw = String(article.summary || '').trim();
  if (!raw || !article.summary_source) return '';
  if (raw.startsWith('Headline picked up from ')) return '';
  decoder.innerHTML = raw;
  const text = decoder.value.replace(/\s+/g, ' ').trim();
  return text && !JUNK_SUMMARY.test(text) ? text : '';
}

const PLACEHOLDER = {
  lead: 'A lead headline at this size runs to three or four lines',
  side: 'The two stories beside the lead set a step smaller',
  poster: 'A top pick sits at the foot of its poster',
  row: 'A headline in the Worth a look list',
  rest: 'A headline in the three columns of the rest',
  reading: 'The publisher\'s summary, shown when a story is opened, set for reading at about sixty-six characters a line.',
  summary: 'A short publisher summary, clipped to three lines on a poster.',
  source: 'Source', age: '4h', also: '+1',
};

// The app's short age: a real publish time when there is one, else when
// High Signal first saw the story.
function shortAge(article) {
  const when = Date.parse(article.published || article.first_seen || article.timestamp || '');
  if (Number.isNaN(when)) return '';
  const minutes = Math.round((Date.now() - when) / 60000);
  if (minutes < 60) return Math.max(minutes, 1) + 'm';
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours + 'h';
  const days = Math.round(hours / 24);
  if (days < 8) return days + 'd';
  return days < 42 ? Math.round(days / 7) + 'w' : Math.round(days / 30) + 'mo';
}

function typeSamples(articles) {
  if (!articles.length) return PLACEHOLDER;
  const ranked = articles.slice().sort((a, b) =>
    (b.signal_score || 0) - (a.signal_score || 0) || a.source.localeCompare(b.source));
  const withSummary = ranked.filter((a) => usableSummary(a));
  const longSummary = withSummary.find((a) => usableSummary(a).length > 180) || withSummary[0];
  return {
    lead: ranked[0].title,
    side: ranked[1]?.title || PLACEHOLDER.side,
    poster: ranked[4]?.title || PLACEHOLDER.poster,
    row: ranked[9]?.title || PLACEHOLDER.row,
    rest: ranked[22]?.title || PLACEHOLDER.rest,
    reading: longSummary ? usableSummary(longSummary) : PLACEHOLDER.reading,
    summary: withSummary[2] ? usableSummary(withSummary[2]) : PLACEHOLDER.summary,
    source: ranked[0].source,
    age: shortAge(ranked[0]),
    also: (ranked[0].also_in || []).length ? '+' + ranked[0].also_in.length : '',
  };
}

function renderType(samples, live) {
  $('#typeSource').textContent = live ? "today's headlines" : 'placeholder text (the feed did not load)';
  const rows = [
    ['Masthead', 'Instrument Serif · clamp 44–82 / 0.9', '<p class="t-masthead">High Signal</p>'],
    ['Lead headline', 'Instrument Serif · clamp 30–50 / 1.04', `<p class="t-lead">${esc(samples.lead)}</p>`],
    ['Beside the lead', 'Instrument Serif · 23 / 1.1', `<p class="t-side">${esc(samples.side)}</p>`],
    ['Top pick poster', 'Instrument Serif · 19 / 1.12', `<p class="t-poster">${esc(samples.poster)}</p>`],
    ['Opened summary', 'Geist 400 · 16.5 / 1.55 · 66ch', `<p class="t-reading">${esc(samples.reading)}</p>`],
    ['Worth a look', 'Geist 500 · 15 / 1.3', `<p class="t-row">${esc(samples.row)}</p>`],
    ['The rest', 'Geist 400 · 14 / 1.35', `<p class="t-rest">${esc(samples.rest)}</p>`],
    ['Poster summary', 'Geist 400 · 12.5 / 1.45', `<p class="t-summary">${esc(samples.summary)}</p>`],
    ['Section label', 'Plex Mono 400 · 12', '<p class="t-label">◇ Top picks ··· #4–8</p>'],
    ['Meta', 'Plex Mono 400 · 11', `<p class="t-meta">${[samples.source, samples.age, samples.also].filter(Boolean).map((part) => `<span>${esc(part)}</span>`).join('')}</p>`],
  ];
  $('#scale').innerHTML = rows.map(([name, spec, html]) =>
    `<div><p class="lab-cap"><b>${name}</b>${spec}</p>${html}</div>`).join('');
}

async function loadType() {
  renderType(PLACEHOLDER, false);
  try {
    const response = await fetch('/api/dashboard', { headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error(String(response.status));
    const payload = await response.json();
    const articles = Array.isArray(payload.articles) ? payload.articles : [];
    if (articles.length) renderType(typeSamples(articles), true);
  } catch (error) {
    /* keep the placeholder */
  }
}

/* == Symbols ============================================================== */
const GROUP_NAMES = { cat: 'Categories', ui: 'Interface', st: 'Source status', orn: 'Ornaments' };

async function loadSymbols() {
  const text = await (await fetch(SPRITE)).text();
  const sprite = new DOMParser().parseFromString(text, 'image/svg+xml');
  const symbols = [...sprite.querySelectorAll('symbol')].map((node) => ({
    id: node.id, title: node.querySelector('title')?.textContent || '',
  }));
  const groups = {};
  symbols.forEach((s) => { (groups[s.id.split('-')[0]] ||= []).push(s); });

  $('#symbolGroups').innerHTML = Object.entries(groups).map(([prefix, items]) =>
    `<div class="lab-symgroup"><h3>${GROUP_NAMES[prefix] || prefix} · ${items.length}</h3>
      <div class="lab-symgrid">${items.map((s) => {
        const category = prefix === 'cat' ? design.categories.find((c) => c.symbol === s.id) : null;
        const cls = category ? `hs-cut hs-inked hs-ink-${category.ink}` : 'hs-cut';
        return `<div class="lab-sym ${cls}">${symbol(s.id)}
          <p class="lab-sym__id">${s.id}<span>${esc(s.title)}</span></p></div>`;
      }).join('')}</div></div>`).join('');
  $('#symbols .lab-controls .lab-cap').textContent =
    `${symbols.length} marks on one 24-unit grid with one stroke. Size and stroke change the whole set at once.`;
}

function segmented(id, apply) {
  const group = $(id);
  group.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    group.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b === button)));
    apply(button.dataset.v);
  });
}

segmented('#symSize', (v) => $('#symbolGroups').style.setProperty('--lab-sym-size', v + 'px'));
segmented('#symStroke', (v) => $('#symbolGroups').style.setProperty('--hs-sym-stroke', v));

/* == Tabs follow the section in view ===================================== */
const tabs = [...document.querySelectorAll('.lab-tab')];
const observer = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    tabs.forEach((tab) => tab.setAttribute('aria-current',
      String(tab.getAttribute('href') === '#' + entry.target.id)));
  });
}, { rootMargin: '-20% 0px -70% 0px' });
document.querySelectorAll('.lab-sec').forEach((section) => observer.observe(section));

/* == Start ================================================================ */
wireSymbols();
drawBand();
new ResizeObserver(drawBand).observe($('#band'));
setTheme(root.dataset.theme === 'dark' ? 'dark' : 'light');
loadType();
loadSymbols();
