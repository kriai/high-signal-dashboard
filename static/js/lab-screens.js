// /lab-screens: the four views in the new design, working, on today's feed.
// A prototype of phase 5, not a second app: it reads the same published feed
// and says the same things, but keeps reading state in memory so trying it
// never touches the real page's read, hidden or pinned lists.

import {
  $, $$, FEED_PAGE, ageOf, bandHead, brokenCard, catIndex, categoryOf, dateline,
  dayBucket, detail, emptyState, esc, groupBy, lead, loadMore, pick, plural,
  rest, side, slug, sourceCard, sym, toast, topic, worth,
} from './design/render.js';
import { mountGraphic } from './gfx/mount.js';
import { mountBand } from './gfx/band.js';
import { drawIn, onFirstView, growBars, revealInOrder } from './gfx/motion.js';
import { seedFrom } from './gfx/core.js';

const VIEWS = ['today', 'latest', 'topics', 'sources'];
const VIEW_TITLES = { today: 'Today', latest: 'Latest', topics: 'Topics', sources: 'Sources' };
const HERO_SIZE = 3;
const BANDS = [
  { key: 'top', label: 'Top picks', from: 4, to: 8 },
  { key: 'worth', label: 'Worth a look', from: 9, to: 20 },
  { key: 'rest', label: 'The rest', from: 21, to: Infinity },
];
const CATEGORY_ORDER = [
  'Chips & Hardware', 'Funding & M&A', 'Big Tech', 'Models & Releases',
  'Policy & Regulation', 'Crypto & Fintech', 'Security', 'AI Research',
  'Enterprise AI', 'Data & Infrastructure', 'AI Tools & Agents',
  'Engineering & Open Source', 'Science & Space', 'Business & Markets', 'Other',
];

const root = document.documentElement;
const params = new URLSearchParams(location.search);
const state = {
  status: 'loading',
  articles: [],
  health: null,
  view: VIEWS.includes(params.get('view')) ? params.get('view') : 'today',
  minScore: [0, 80, 90].includes(Number(params.get('score'))) ? Number(params.get('score')) : 0,
  query: '',
  source: null,
  category: null,
  limit: FEED_PAGE,
  expandedId: null,
  selectedId: null,
  read: new Set(),
  hidden: new Set(),
  pinned: new Set(),
  openTopics: new Set(),
  openSources: new Set(),
};

const el = {
  grid: $('#grid'),
  reading: $('#reading'),
  index: $('#catIndex'),
  jump: $('#jump'),
  jumpBar: $('#jumpBar'),
  filters: $('#filters'),
  search: $('#search'),
  toasts: $('#toasts'),
  menu: $('#moreMenu'),
  moreBtn: $('#moreBtn'),
  help: $('#helpDialog'),
};

/* == Filtering ============================================================= */
const scoreOf = (a) => a.signal_score || 0;
const sortTime = (a) => (ageOf(a).date || new Date(0)).getTime();

function visibleArticles() {
  const query = state.query.trim().toLowerCase();
  const list = state.articles.filter((a) => {
    if (state.hidden.has(a.id)) return false;
    if (scoreOf(a) < state.minScore) return false;
    if (state.source && a.source !== state.source) return false;
    if (state.category && categoryOf(a) !== state.category) return false;
    if (!query) return true;
    return a.title.toLowerCase().includes(query) || a.source.toLowerCase().includes(query);
  });
  return state.view === 'latest'
    ? list.slice().sort((a, b) => sortTime(b) - sortTime(a) || scoreOf(b) - scoreOf(a))
    : list;
}

const isFiltered = () => Boolean(state.query.trim() || state.minScore || state.source || state.category);

// The flags the builders read: the reader's state, for this render.
const dress = (a) => ({
  ...a,
  $read: state.read.has(a.id),
  $selected: state.selectedId === a.id,
  $open: state.expandedId === a.id,
});

function groups(articles, key) {
  const out = groupBy(articles, key);
  out.forEach((g) => g.articles.sort((a, b) => scoreOf(b) - scoreOf(a)));
  return out;
}

/* == Views ================================================================= */
function renderToday(page, total) {
  const hero = page.slice(0, HERO_SIZE).map(dress);
  let out = `<section class="hs-hero" aria-label="Top stories">${lead(hero[0])}
    ${hero.length > 1 ? `<div class="hs-sides">${hero.slice(1).map(side).join('')}</div>` : ''}</section>`;

  BANDS.forEach((band) => {
    const items = page.slice(band.from - 1, band.to === Infinity ? undefined : band.to).map(dress);
    if (!items.length) return;
    const last = band.from + items.length - 1;
    const range = '#' + band.from + (last > band.from ? '–' + last : '');
    let body;
    if (band.key === 'top') {
      // A poster is too narrow to hold its own breakdown, so it opens under
      // the row, full width.
      const open = items.find((a) => a.$open);
      body = `<ol class="hs-posters hs-bare">${items.map(pick).join('')}</ol>` +
        (open ? `<div class="hs-poster-detail" data-for="${esc(open.id)}">${detail(open)}</div>` : '');
    } else if (band.key === 'worth') {
      body = `<ol class="hs-list hs-cut">${items.map((a) => worth(a, false)).join('')}</ol>`;
    } else {
      body = rest(items);
    }
    out += `<section class="hs-band hs-band--${band.key}">${bandHead(band.label, range)}${body}</section>`;
  });
  return out + loadMore(page.length, total);
}

function renderLatest(page, total) {
  const days = [];
  page.forEach((a) => {
    const label = dayBucket(ageOf(a).date);
    if (!days.length || days.at(-1).label !== label) days.push({ label, articles: [] });
    days.at(-1).articles.push(dress(a));
  });
  return days.map((d) => `<section class="hs-band">${bandHead(d.label, plural(d.articles.length, 'story', 'stories'))}
    <ol class="hs-list hs-cut">${d.articles.map((a) => worth(a, true)).join('')}</ol></section>`).join('') +
    loadMore(page.length, total);
}

function topicGroups(articles) {
  const list = groups(articles, categoryOf);
  const order = (name) => { const i = CATEGORY_ORDER.indexOf(name); return i < 0 ? CATEGORY_ORDER.length : i; };
  list.sort((a, b) => order(a.name) - order(b.name) || a.name.localeCompare(b.name));
  return [...list.filter((g) => state.pinned.has(g.name)), ...list.filter((g) => !state.pinned.has(g.name))];
}

function renderTopics(list) {
  const query = state.query.trim();
  return list.map((g) => topic({ ...g, articles: g.articles.map(dress) }, {
    open: state.openTopics.has(g.name) || Boolean(query),
    pinned: state.pinned.has(g.name),
  })).join('');
}

function renderSources(articles) {
  const list = groups(articles, (a) => a.source).sort((a, b) => a.name.localeCompare(b.name));
  const rows = state.health?.sources || [];
  const stateOf = (name) => rows.find((r) => r.name === name)?.state;
  let board = list.map((g) => sourceCard({ ...g, articles: g.articles.map(dress) }, stateOf(g.name), {
    open: state.openSources.has(g.name) || Boolean(state.query.trim()),
  })).join('');
  if (!isFiltered()) board += rows.filter((r) => r.state === 'error' || r.state === 'empty').map(brokenCard).join('');
  return `<div class="hs-srcgrid">${board}</div>`;
}

function renderSkeleton() {
  const row = '<div class="hs-skel__row"><span class="hs-skel__score" data-dots></span><div><div class="hs-skel__line" data-dots></div><div class="hs-skel__line" data-dots></div></div></div>';
  return `<section class="hs-band">${bandHead('Loading', '')}<div class="hs-skel hs-cut">${row.repeat(8)}</div></section>`;
}

/* == Render ================================================================ */
let arts = [];
const drawn = new Set();

function mount() {
  arts.forEach((art) => art.destroy());
  arts = [];
  $$('[data-gen]', el.grid).forEach((host) => {
    const target = host.querySelector('.hs-lead__art') || host;
    const isLead = host.classList.contains('hs-lead__plate');
    const isTopic = host.classList.contains('hs-topic__art');
    const key = host.dataset.gen + host.dataset.seed;
    const art = mountGraphic(target, host.dataset.gen, {
      seed: seedFrom(host.dataset.seed), stroke: isLead ? 1.1 : 1.2,
      density: isLead || isTopic ? 0.5 : 0.2, speed: 0.6,
    });
    arts.push(art);
    // A picture draws itself the first time it is seen, once a session; a
    // re-render (a filter, a read mark) shows it still.
    const settle = () => { if (isLead) art.update({ state: 'running' }); };
    if (drawn.has(key)) settle();
    else onFirstView(host, () => { drawn.add(key); drawIn(art.node).then(settle); });
    const card = host.closest('.hs-poster, .hs-side');
    if (card) {
      card.addEventListener('pointerenter', () => art.update({ state: 'running', speed: 2 }));
      card.addEventListener('pointerleave', () => art.update({ state: 'paused' }));
    }
  });
  $$('[data-dots]', el.grid).forEach((host, i) => {
    arts.push(mountGraphic(host, 'dots', { seed: 5 + i, density: 0.85, distortion: 0.1, speed: 1.4, state: 'running', color: 'var(--hs-muted)' }));
  });
  $$('[data-field]', el.grid).forEach((host) => {
    arts.push(mountGraphic(host, 'landscape', { seed: 7, density: 0.6, speed: 0.5, state: 'running', color: 'var(--hs-muted)' }));
  });
}

function renderChrome() {
  $$('#viewSwitch .hs-tab').forEach((tab) => {
    if (tab.dataset.view === state.view) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });
  $$('#scoreSwitch .hs-floor__item').forEach((b) => b.setAttribute('aria-checked', String(Number(b.dataset.score) === state.minScore)));
  const pills = [];
  if (state.source) pills.push({ kind: 'source', label: state.source });
  if (state.category) pills.push({ kind: 'category', label: state.category });
  el.filters.hidden = !pills.length;
  el.filters.innerHTML = pills.map((p) =>
    `<button type="button" class="hs-filter hs-cut-sm" data-act="drop-filter" data-value="${p.kind}" title="Remove this filter">${esc(p.label)}${sym('ui-close')}</button>`).join('') +
    (pills.length ? '<button type="button" class="hs-filter hs-filter--clear" data-act="drop-filter" data-value="all">Clear all</button>' : '');
  document.title = VIEW_TITLES[state.view] + ' · High Signal';
  $('#viewTitle').textContent = VIEW_TITLES[state.view];
}

function render({ keepScroll = true } = {}) {
  const y = window.scrollY;
  renderChrome();
  el.grid.dataset.view = state.view;
  let showIndex = false;

  if (state.status === 'loading') {
    el.grid.innerHTML = renderSkeleton();
  } else if (state.status === 'error') {
    el.grid.innerHTML = `<div class="hs-cut hs-sanded">${emptyState('Could not reach the server',
      'The dashboard could not load its published snapshot. Check the server and try again.', 'Try again')}</div>`;
  } else {
    const articles = visibleArticles();
    if (!articles.length) {
      el.grid.innerHTML = `<div class="hs-cut hs-sanded">${isFiltered()
        ? emptyState('Nothing matches', 'No headlines clear these filters.', 'Clear filters')
        : emptyState('No headlines yet', 'Sources are scraped on a schedule. Check back after the next run.', 'Check again')}</div>`;
    } else if (state.view === 'today' || state.view === 'latest') {
      const page = articles.slice(0, state.limit);
      el.grid.innerHTML = state.view === 'today' ? renderToday(page, articles.length) : renderLatest(page, articles.length);
    } else if (state.view === 'topics') {
      const list = topicGroups(articles);
      showIndex = true;
      el.index.innerHTML = catIndex(list, state.pinned);
      el.jump.innerHTML = '<option value="top">All categories</option>' +
        list.map((g) => `<option value="topic-${slug(g.name)}">${esc(g.name)}</option>`).join('');
      el.grid.innerHTML = renderTopics(list);
    } else {
      el.grid.innerHTML = renderSources(articles);
    }
  }

  el.reading.dataset.index = showIndex ? 'on' : 'off';
  el.index.hidden = !showIndex;
  el.jumpBar.hidden = !showIndex;
  mount();
  if (keepScroll) window.scrollTo(0, y);
}

/* == Selection and actions ================================================= */
const items = () => $$('[data-item]', el.grid);
const byId = (id) => state.articles.find((a) => a.id === id);

function select(id, scroll) {
  state.selectedId = id;
  items().forEach((node) => {
    if (node.dataset.id === id) node.dataset.selected = 'true';
    else node.removeAttribute('data-selected');
  });
  if (scroll) $(`[data-item][data-id="${CSS.escape(id)}"]`, el.grid)?.scrollIntoView({ block: 'nearest' });
}

function move(step) {
  const list = items();
  if (!list.length) return;
  const at = list.findIndex((n) => n.dataset.id === state.selectedId);
  const next = list[at < 0 ? 0 : Math.max(0, Math.min(list.length - 1, at + step))];
  select(next.dataset.id, true);
}

function toggleExpanded(id) {
  state.expandedId = state.expandedId === id ? null : id;
  state.selectedId = id;
  render();
  if (state.expandedId) {
    const panel = $('.hs-detail', el.grid);
    growBars($$('.hs-bd__bar', panel));
    panel?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}

function showToast(kind, message, undo) {
  el.toasts.insertAdjacentHTML('beforeend', toast(kind, message, Boolean(undo)));
  const node = el.toasts.lastElementChild;
  revealInOrder([node], { duration: 320 });
  if (undo) node.querySelector('.hs-btn').addEventListener('click', () => { undo(); node.remove(); });
  setTimeout(() => node.remove(), undo ? 6000 : 3600);
}

function hide(id) {
  state.hidden.add(id);
  if (state.expandedId === id) state.expandedId = null;
  render();
  showToast('success', 'Hidden — undo from the toast', () => { state.hidden.delete(id); render(); });
}

function toggleRead(id) {
  if (state.read.has(id)) state.read.delete(id); else state.read.add(id);
  render();
}

function setView(view) {
  if (!VIEWS.includes(view) || view === state.view) return;
  state.view = view;
  state.limit = FEED_PAGE;
  state.expandedId = null;
  const url = new URL(location.href);
  url.searchParams.set('view', view);
  history.replaceState(null, '', url);
  render({ keepScroll: false });
  window.scrollTo(0, 0);
}

function setScore(score) {
  state.minScore = score;
  state.limit = FEED_PAGE;
  render();
}

function clearFilters() {
  state.source = null;
  state.category = null;
  state.minScore = 0;
  state.query = '';
  el.search.value = '';
  render();
}

document.addEventListener('click', (event) => {
  const tab = event.target.closest('#viewSwitch .hs-tab');
  if (tab && !event.metaKey && !event.ctrlKey) { event.preventDefault(); setView(tab.dataset.view); return; }
  const floor = event.target.closest('#scoreSwitch .hs-floor__item');
  if (floor) { setScore(Number(floor.dataset.score)); return; }
  if (event.target.closest('#moreBtn')) {
    const open = el.menu.hidden;
    el.menu.hidden = !open;
    el.moreBtn.setAttribute('aria-expanded', String(open));
    return;
  }
  if (!event.target.closest('#moreMenu')) { el.menu.hidden = true; el.moreBtn.setAttribute('aria-expanded', 'false'); }
  if (event.target.closest('#helpBtn')) { el.help.showModal(); return; }
  if (event.target.closest('[data-close]')) { event.target.closest('dialog').close(); return; }
  if (event.target.closest('#themeBtn')) {
    const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = theme;
    try { localStorage.setItem('hs.theme', theme); } catch (e) { /* private mode */ }
    arts.forEach((art) => art.repaint());
    band?.setColor();
    return;
  }
  if (event.target.closest('.hs-state .hs-btn')) {
    if (state.status === 'error') load(); else clearFilters();
    return;
  }

  const target = event.target.closest('[data-act]');
  if (!target) return;
  const act = target.dataset.act;
  const story = target.closest('[data-item]') || $(`[data-item][data-id="${CSS.escape(target.closest('.hs-poster-detail')?.dataset.for || '')}"]`, el.grid);
  const id = story?.dataset.id || target.closest('.hs-poster-detail')?.dataset.for;

  if (act === 'open') { if (id) state.read.add(id); return; }
  event.preventDefault();
  if (act === 'expand' && id) toggleExpanded(id);
  else if (act === 'hide' && id) hide(id);
  else if (act === 'toggle-read' && id) toggleRead(id);
  else if (act === 'filter-source') { state.source = target.dataset.value; state.limit = FEED_PAGE; render(); }
  else if (act === 'filter-category') { state.category = target.dataset.value; state.limit = FEED_PAGE; render(); }
  else if (act === 'drop-filter') {
    if (target.dataset.value === 'all') { state.source = null; state.category = null; } else state[target.dataset.value] = null;
    render();
  } else if (act === 'load-more') { state.limit += FEED_PAGE; render(); }
  else if (act === 'toggle-pin') {
    const name = target.dataset.value;
    if (state.pinned.has(name)) state.pinned.delete(name); else state.pinned.add(name);
    render();
  } else if (act === 'expand-topic' || act === 'expand-source') {
    const set = act === 'expand-topic' ? state.openTopics : state.openSources;
    const name = target.dataset.value;
    if (set.has(name)) set.delete(name); else set.add(name);
    render();
  }
});

el.grid.addEventListener('click', (event) => {
  const story = event.target.closest('[data-item]');
  if (story && !event.target.closest('a, button')) select(story.dataset.id);
});

el.search.addEventListener('input', () => {
  state.query = el.search.value;
  state.limit = FEED_PAGE;
  render();
});

el.jump.addEventListener('change', () => {
  const target = document.getElementById(el.jump.value);
  if (target) target.scrollIntoView({ behavior: 'smooth' }); else window.scrollTo({ top: 0, behavior: 'smooth' });
});

document.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.target === el.search) {
    if (event.key === 'Escape') { el.search.value = ''; state.query = ''; el.search.blur(); render(); }
    return;
  }
  if ((event.target instanceof Element && event.target.matches('input, select, textarea')) || el.help.open) return;
  const id = state.selectedId;
  const key = event.key;
  if (key === 'j' || key === 'k') { event.preventDefault(); move(key === 'j' ? 1 : -1); }
  else if ((key === 'o' || key === 'Enter') && id) { const a = byId(id); if (a) { state.read.add(id); window.open(a.link, '_blank', 'noopener'); render(); } }
  else if (key === ' ' && id) { event.preventDefault(); toggleExpanded(id); }
  else if (key === 'm' && id) toggleRead(id);
  else if (key === 'x' && id) { move(1); hide(id); }
  else if (/^[1-4]$/.test(key)) setView(VIEWS[Number(key) - 1]);
  else if (key === '/') { event.preventDefault(); el.search.focus(); }
  else if (key === '?') el.help.showModal();
  else if (key === 'Escape') { state.expandedId = null; el.menu.hidden = true; render(); }
});

/* == Load ================================================================== */
let band = null;

function load() {
  state.status = 'loading';
  render();
  fetch('/api/dashboard', { headers: { accept: 'application/json' } })
    .then((response) => { if (!response.ok) throw new Error(String(response.status)); return response.json(); })
    .then((payload) => {
      state.articles = (payload.articles || []).slice().sort((a, b) => scoreOf(b) - scoreOf(a) || a.source.localeCompare(b.source));
      state.health = payload.sources || null;
      state.status = 'ready';
      render({ keepScroll: false });
      const posters = $$('.hs-poster', el.grid);
      if (posters.length) onFirstView(posters[0].parentElement, () => revealInOrder(posters));
    })
    .catch(() => { state.status = 'error'; render(); });
}

$('#dateline').textContent = dateline();
band = mountBand($('#band'));
load();

// Inside /lab's preview frames the page is a picture: no focus stealing.
if (window.self !== window.top) document.body.dataset.framed = 'true';
// /lab's theme switch reaches its preview frames as a message.
window.addEventListener('message', (event) => {
  if (event.origin !== location.origin || !['light', 'dark'].includes(event.data?.hsTheme)) return;
  root.dataset.theme = event.data.hsTheme;
  arts.forEach((art) => art.repaint());
  band?.setColor();
});
