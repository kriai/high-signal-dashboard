// /lab section 08: every component the app draws, in the new design, set
// with today's feed. Each builder mirrors one dashboard.js renderer and says
// exactly what that renderer says; only the markup and classes are new, so
// phase 5 can move these into dashboard.js one for one.

import { feedPayload } from './lab.js';
import {
  $, $$, FEED_PAGE, ageOf, bandHead, breakdown, brokenCard, catIndex,
  categoryOf, dateline, dayBucket, design, detail, emptyState,
  esc, groupBy, ink, item, lead, loadMore,
  metaAge, metaSource, mountPictures, pick, plural, rest,
  side, sourceCard, sourceRow, sym, toast, topic,
  worth,
} from './design/render.js';
import { mountBand } from './gfx/band.js';
import { onFirstView, revealInOrder, growBars } from './gfx/motion.js';

/* == Specimen sheet ======================================================= */
const spec = (id, title, note, body, wide = true) => `<article class="lab-spec${wide ? ' lab-spec--wide' : ''}" id="spec-${id}">
    <header class="lab-spec__head"><h3>${esc(title)}</h3><p class="lab-cap">${note}</p></header>
    <div class="lab-spec__stage">${body}</div>
  </article>`;

function renderChrome(stats) {
  const tabs = ['Today', 'Latest', 'Topics', 'Sources'];
  return spec('mast', 'Masthead, views and floor',
    'replaces <code>.masthead</code>, <code>.drawers</code>, <code>.floor</code>, <code>.filters</code>, <code>.newpill</code>, <code>.progress</code>. The info line is the dateline, as now.',
    `<div class="hs-mast">
      <div class="hs-mast__row"><a class="hs-mast__word" href="#comp">High Signal</a><div class="hs-mast__band" id="compBand" aria-hidden="true"></div></div>
      <div class="hs-mast__info"><span>${esc(dateline())}</span>
        <div class="hs-mast__tools">
          <label class="hs-search hs-cut-sm">${sym('ui-search')}<span class="hs-visually-hidden">Search headlines</span><input class="hs-search__input" type="search" placeholder="Search" autocomplete="off"><kbd class="hs-search__kbd hs-cut-sm" aria-hidden="true">/</kbd></label>
          <button class="hs-iconbtn hs-cut-sm" id="compToolsBtn" aria-expanded="false" aria-haspopup="menu" title="Reading tools" aria-label="Reading tools">${sym('ui-tools')}</button>
          <button class="hs-iconbtn hs-cut-sm" title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts" aria-haspopup="dialog">${sym('ui-help')}</button>
          <button class="hs-iconbtn hs-cut-sm" aria-label="Colour theme" data-lab-theme>${sym('ui-theme')}</button>
        </div>
      </div>
      <nav class="hs-tabs" aria-label="Views" id="compTabs">${tabs.map((t, i) =>
        `<a class="hs-tab hs-cut-sm" href="#comp" ${i === 0 ? 'aria-current="page"' : ''}><span>${t}</span><span class="hs-tab__num">0${i + 1}</span></a>`).join('')}
        <div class="hs-floor hs-cut-sm"><span class="hs-floor__label" id="compFloorLabel">Signal floor</span>
          <div class="hs-floor__track" role="radiogroup" aria-labelledby="compFloorLabel" id="compFloor">${['All', '80+', '90+'].map((v, i) =>
            `<button class="hs-floor__item hs-cut-sm" role="radio" aria-checked="${i === 0}">${v}</button>`).join('')}</div></div>
      </nav>
      <div class="hs-filters" aria-label="Active filters">
        <button type="button" class="hs-filter hs-cut-sm" title="Remove this filter">Hacker News${sym('ui-close')}</button>
        <button type="button" class="hs-filter hs-cut-sm" title="Remove this filter">AI Research${sym('ui-close')}</button>
        <button type="button" class="hs-filter hs-filter--clear">Clear all</button>
      </div>
      <div class="hs-progress"><span class="hs-progress__track"><span class="hs-progress__bar" style="width:${Math.round((12 / (stats?.run?.enabled || 23)) * 100)}%"></span></span><span class="hs-progress__label">12/${stats?.run?.enabled || 23} · Hacker News</span></div>
      <button class="hs-newpill hs-cut-sm">3 new headlines — show</button>
    </div>
    <div class="lab-spec__aside">
      <p class="lab-cap">Reading tools, open</p>
      <div class="hs-menu" role="menu" aria-label="Reading tools">
        <div class="hs-menu__group"><button class="hs-menu__item" role="menuitem">${sym('ui-read')}Mark everything shown as read</button></div>
        <div class="hs-menu__group">
          <button class="hs-menu__item" role="menuitem">${sym('ui-copy')}Copy visible links</button>
          <button class="hs-menu__item" role="menuitem">${sym('ui-copy')}Copy as Markdown</button>
          <a class="hs-menu__item" role="menuitem" href="/api/export.json">${sym('ui-download')}Download JSON</a>
          <a class="hs-menu__item" role="menuitem" href="/feed.xml" target="_blank" rel="noopener">${sym('ui-rss')}RSS feed</a>
        </div>
        <div class="hs-menu__group">
          <button class="hs-menu__item" role="menuitem">${sym('ui-download')}Save reading state to a file</button>
          <button class="hs-menu__item" role="menuitem">${sym('ui-upload')}Load reading state from a file</button>
        </div>
      </div>
      <p class="lab-cap">Narrow screens: the topic index becomes</p>
      <label class="hs-field hs-jump"><span class="hs-field__label">Jump to category</span><select class="hs-input hs-cut-sm"><option>All categories</option></select></label>
    </div>`);
}

function renderToday(articles) {
  const hero = articles.slice(0, 3);
  const picks = articles.slice(3, 8);
  const worthItems = articles.slice(8, 14);
  const restItems = articles.slice(20, 35);
  const shown = Math.min(FEED_PAGE, articles.length);
  return spec('today', 'Today',
    'replaces <code>renderLead()</code>, <code>renderSide()</code>, <code>renderPick()</code>, <code>renderWorth()</code>, <code>renderRest()</code>, <code>bandHead()</code>. Today’s real stories, in rank order; Worth a look and The rest are cut short here.',
    `<section class="hs-hero" aria-label="Top stories">${lead(hero[0])}
      <div class="hs-sides">${hero.slice(1).map(side).join('')}</div></section>
    <section>${bandHead('Top picks', '#4–8')}<ol class="hs-posters" style="list-style:none;margin:0;padding:0">${picks.map(pick).join('')}</ol></section>
    <section>${bandHead('Worth a look', '#9–20')}<ol class="hs-list hs-cut">${worthItems.map((a) => worth(a, false)).join('')}</ol></section>
    <section>${bandHead('The rest', `#21–${articles.length}`)}${rest(restItems)}</section>
    ${loadMore(shown, articles.length)}`);
}

function renderStates(articles) {
  const base = articles[9] || articles[0];
  const variants = [
    ['At rest', { ...base }],
    ['Selected with j / k: the bar, and its tools show', { ...articles[10] || base, $selected: true }],
    ['Read', { ...articles[11] || base, $read: true }],
    ['New since the last visit, from a source whose last fetch failed', { ...articles[12] || base, $new: true, is_stale: true }],
  ];
  return spec('states', 'A row and its states',
    'One row, four states. The app sets <code>data-selected</code> and <code>data-read</code>; the design only answers them. Stale and NEW here are switched on for the specimen.',
    `<ol class="hs-list hs-cut lab-states">${variants.map(([label, a]) =>
      `<li class="lab-states__label lab-cap">${esc(label)}</li>${worth(a, false)}`).join('')}</ol>`);
}

function renderDetailSpec(articles) {
  const a = articles[0];
  return spec('detail', 'The detail panel ("Why ' + a.signal_score + '?")',
    'replaces <code>renderDetail()</code> and <code>renderScoreBreakdown()</code>. Space on any story opens it in place. The summary is set for reading; the breakdown is the scorer’s own arithmetic. Bars grow once, when it opens.',
    `<ol class="hs-list hs-cut">${item(a, [metaSource(a), metaAge(a)], { open: true })}</ol>`);
}

function renderLatest(articles) {
  const sorted = articles.slice().sort((a, b) => (ageOf(b).date || 0) - (ageOf(a).date || 0));
  const groups = [];
  sorted.slice(0, 7).forEach((a) => {
    const day = dayBucket(ageOf(a).date);
    if (!groups.length || groups.at(-1).label !== day) groups.push({ label: day, articles: [] });
    groups.at(-1).articles.push(a);
  });
  return spec('latest', 'Latest',
    'replaces <code>renderLatest()</code>: the same rows newest first, under a day label, with the topic in the line because nothing else on the page says it.',
    groups.map((g) => `${bandHead(g.label, plural(g.articles.length, 'story', 'stories'))}<ol class="hs-list hs-cut">${g.articles.map((a) => worth(a, true)).join('')}</ol>`).join(''));
}

function renderTopics(articles) {
  const groups = groupBy(articles, categoryOf).sort((a, b) => b.articles.length - a.articles.length);
  return spec('topics', 'Topics',
    'replaces <code>renderTopic()</code> and <code>renderCategoryIndex()</code>. Each topic opens on its ink with its picture, drawn once and then still.',
    `<div class="lab-topics"><aside>${catIndex(groups, groups[1]?.name)}</aside>
      <div>${groups.slice(0, 2).map((g, i) => topic(g, { pinned: i === 1 })).join('')}</div></div>`);
}

function renderSources(articles, health) {
  const groups = groupBy(articles, (a) => a.source).sort((a, b) => b.articles.length - a.articles.length);
  const rows = health?.sources || [];
  const stateOf = (name) => rows.find((r) => r.name === name)?.state;
  const broken = rows.filter((r) => r.state === 'error' || r.state === 'empty');
  return spec('sources', 'Sources',
    'replaces <code>renderSourceCard()</code> and <code>renderBrokenCard()</code>. A working source says nothing about its health; one in trouble keeps its place and says what is wrong.',
    `<div class="hs-srcgrid">${groups.slice(0, 2).map((g) => sourceCard(g, stateOf(g.name))).join('')}${broken.slice(0, 1).map(brokenCard).join('')}</div>`);
}

function renderDialogs(health) {
  const rows = (health?.sources || []);
  const pickRows = [rows.find((r) => r.state === 'ok'), rows.find((r) => r.state === 'error' || r.state === 'empty'), rows.find((r) => r.state === 'disabled')].filter(Boolean);
  const keys = [
    [['j', 'k'], 'Next / previous headline'], [['o', 'Enter'], 'Open in a new tab'],
    [['Space'], 'Expand details and score breakdown'], [['m'], 'Toggle read / unread'],
    [['x'], 'Hide this headline'], [['1', '4'], 'Today, Latest, Topics, Sources'],
    [['/'], 'Search'], [['?'], 'This list'], [['Esc'], 'Clear search, close panels'],
  ];
  const kbd = (k) => `<kbd class="hs-kbd hs-cut-sm">${esc(k)}</kbd>`;
  return spec('dialogs', 'Dialogs',
    'replaces <code>#helpDialog</code> and <code>#sourcesDialog</code>. Menus and dialogs float over cut cards, so they are the one square thing, on paper with an ink rule and a hard shadow.',
    `<div class="lab-dialogs">
      <div class="hs-dialog" role="dialog" aria-labelledby="compHelpTitle">
        <header class="hs-dialog__header"><h2 class="hs-dialog__title" id="compHelpTitle">Keyboard shortcuts</h2>
          <button class="hs-btn hs-btn--ghost hs-btn--icon hs-btn--sm hs-cut-sm" aria-label="Close">${sym('ui-close')}</button></header>
        <div class="hs-dialog__body"><dl class="hs-keys">${keys.map(([ks, what]) =>
          `<div class="hs-keys__row"><dt>${ks.length === 2 && ks[0] === '1' ? kbd('1') + '–' + kbd('4') : ks.map(kbd).join(' ')}</dt><dd>${esc(what)}</dd></div>`).join('')}</dl>
          <p class="hs-dialog__note" style="margin-top:16px">Scores are rule-based and fully itemised — press ${kbd('Space')} on any headline to see exactly where its number came from.</p></div>
      </div>
      <div class="hs-dialog hs-dialog--wide" role="dialog" aria-labelledby="compSrcTitle">
        <header class="hs-dialog__header"><h2 class="hs-dialog__title" id="compSrcTitle">Sources</h2>
          <p class="hs-dialog__sub">${health ? `${health.ok} working · ${health.failing} failing · ${health.disabled} disabled · ${health.total} configured` : ''}</p>
          <button class="hs-btn hs-btn--ghost hs-btn--icon hs-btn--sm hs-cut-sm" aria-label="Close">${sym('ui-close')}</button></header>
        <div class="hs-dialog__body">
          <div class="lab-ownerbar"><label class="hs-field"><span class="hs-field__label">Owner token</span>
            <input class="hs-input" type="password" autocomplete="off" placeholder="Required to change or test sources"></label>
            <p class="hs-dialog__note">Public source health is visible. Owner actions require the token for this session.</p></div>
          <p class="lab-addsource">${sym('ui-plus')}Add a source</p>
          ${pickRows.map(sourceRow).join('')}
        </div>
        <footer class="hs-dialog__footer"><span class="hs-dialog__note">Cloudflare changes apply to the next scheduled publication.</span>
          <button class="hs-btn hs-btn--sm hs-cut-sm">Re-scrape now</button></footer>
      </div>
    </div>`);
}

function renderFeedback() {
  return spec('feedback', 'Toasts, empty and loading',
    'replaces <code>toast()</code>, <code>renderState()</code>, <code>renderSkeleton()</code>. The empty page gets the particle field; loading rows are a slow dot-matrix wave, still under reduced motion.',
    `<div class="lab-feedback">
      <div><p class="lab-cap">Toasts</p><div class="hs-toasts" id="compToasts">
        ${toast('success', 'Hidden — undo from the toast', true)}
        ${toast('success', 'Everything shown was already read')}
        ${toast('error', 'Enter the owner token first.')}
      </div></div>
      <div class="lab-feedback__empty hs-cut">${emptyState('No headlines yet', 'Sources are scraped on a schedule. Check back after the next run.', 'Check again')}</div>
      <div><p class="lab-cap">Loading</p><div class="hs-skel hs-cut">${[0, 1, 2, 3].map(() =>
        '<div class="hs-skel__row"><span class="hs-skel__score" data-dots></span><div><div class="hs-skel__line" data-dots></div><div class="hs-skel__line" data-dots></div></div></div>').join('')}</div></div>
    </div>`);
}

function renderControls() {
  return spec('controls', 'Buttons and fields',
    'replaces <code>.btn</code>, <code>.slant</code>, <code>.input</code>, <code>.field</code>. Solid for the one action that matters on a surface; sand for the rest; ghost where the surface is already sand.',
    `<div class="lab-controls-grid">
      <div class="lab-row"><button class="hs-btn hs-btn--solid hs-cut-sm">Read story ↗</button><button class="hs-btn hs-cut-sm">Why 90?</button><button class="hs-btn hs-btn--ghost hs-cut-sm">Only this source</button>
        <button class="hs-btn hs-btn--icon hs-cut-sm" aria-label="Add">${sym('ui-plus')}</button></div>
      <div class="lab-row"><button class="hs-btn hs-btn--solid hs-btn--sm hs-cut-sm">Add source</button><button class="hs-btn hs-btn--sm hs-cut-sm">${sym('ui-search')}Find options</button><button class="hs-btn hs-btn--sm hs-cut-sm">${sym('ui-play')}Test selected</button>
        <button class="hs-btn hs-btn--ghost hs-btn--sm hs-cut-sm" aria-pressed="true">On</button><button class="hs-btn hs-btn--ghost hs-btn--sm hs-cut-sm" disabled>Off</button></div>
      <div class="lab-row lab-row--fields">
        <label class="hs-field"><span class="hs-field__label">Name</span><input class="hs-input" placeholder="Simon Willison's Weblog"></label>
        <label class="hs-field"><span class="hs-field__label">Tier</span><select class="hs-input"><option>High — first-party</option><option selected>Medium — roundup</option><option>Low — general press</option></select></label>
      </div>
      <div class="lab-row lab-row--inked">${['orange', 'blue', 'olive', 'char'].map((name) =>
        `<div class="hs-cut hs-inked hs-ink-${name} lab-inkbtns"><button class="hs-btn hs-btn--solid hs-btn--sm hs-cut-sm">Read story ↗</button><button class="hs-btn hs-btn--ghost hs-btn--sm hs-cut-sm">Why 90?</button></div>`).join('')}</div>
    </div>`);
}

/* == Behaviour worth seeing on the sheet ================================= */
function wire(scope, articles) {
  const byId = new Map(articles.map((a) => [a.id, a]));

  scope.addEventListener('click', (event) => {
    const target = event.target.closest('[data-act], .hs-tab, .hs-floor__item, #compToolsBtn');
    if (!target) return;
    const story = target.closest('[data-item]');
    const act = target.dataset.act;

    if (target.matches('.hs-tab')) {
      event.preventDefault();
      $$('.hs-tab', target.parentElement).forEach((t) => {
        if (t === target) t.setAttribute('aria-current', 'page');
        else t.removeAttribute('aria-current');
      });
    } else if (target.matches('.hs-floor__item')) {
      $$('.hs-floor__item', target.parentElement).forEach((b) => b.setAttribute('aria-checked', String(b === target)));
    } else if (target.id === 'compToolsBtn') {
      target.setAttribute('aria-expanded', String(target.getAttribute('aria-expanded') !== 'true'));
    } else if (act === 'toggle-pin') {
      target.setAttribute('aria-pressed', String(target.getAttribute('aria-pressed') !== 'true'));
    } else if (act === 'expand' && story) {
      const open = story.querySelector(':scope > .hs-detail');
      if (open) { open.remove(); target.setAttribute('aria-expanded', 'false'); return; }
      $$('.hs-detail', scope).forEach((d) => d.closest('#spec-detail') || d.remove());
      story.insertAdjacentHTML('beforeend', detail(byId.get(story.dataset.id)));
      target.setAttribute('aria-expanded', 'true');
      growBars($$('.hs-why__piece', story));
    } else if (act === 'hide' && story) {
      story.hidden = true;
      $('#compToasts').insertAdjacentHTML('afterbegin', toast('success', 'Hidden — undo from the toast', true));
      $('#compToasts .hs-btn').addEventListener('click', (e) => {
        story.hidden = false;
        e.target.closest('.hs-toast').remove();
      }, { once: true });
    } else if (act === 'toggle-read' && story) {
      const read = story.dataset.read !== 'true';
      story.dataset.read = String(read);
      target.title = target.ariaLabel = read ? 'Mark unread' : 'Mark read';
    }
    if (act === 'open') return; // real links
    if (act?.startsWith('filter-')) event.preventDefault();
  });

  scope.addEventListener('keydown', (event) => {
    if (event.target.matches('input, select')) return;
    if (event.key !== 'j' && event.key !== 'k') return;
    const items = $$('#spec-today [data-item]', scope);
    const at = items.findIndex((el) => el.dataset.selected === 'true');
    const next = items[Math.max(0, Math.min(items.length - 1, at + (event.key === 'j' ? 1 : -1)))];
    items.forEach((el) => el.removeAttribute('data-selected'));
    next.dataset.selected = 'true';
    next.scrollIntoView({ block: 'nearest' });
  });
}

/* == Start ================================================================ */
const host = $('#compSheet');
let arts = [];
let band = null;

function build(payload) {
  arts.forEach((art) => art.destroy());
  band?.destroy();
  const articles = (payload?.articles || []).slice()
    .sort((a, b) => (b.signal_score || 0) - (a.signal_score || 0));
  const health = payload?.sources || null;
  wire(host, articles);

  if (!articles.length) {
    host.innerHTML = renderChrome(payload?.stats) + renderControls() + renderFeedback() +
      '<p class="lab-cap">The feed did not load, so the story components are not shown. They are only ever set with real stories.</p>';
  } else {
    host.innerHTML = renderChrome(payload.stats) + renderToday(articles) + renderStates(articles) +
      renderDetailSpec(articles) + renderLatest(articles) + renderTopics(articles) +
      renderSources(articles, health) + renderDialogs(health) + renderFeedback() + renderControls();
  }

  band = mountBand($('#compBand'));
  arts = mountPictures(host);
  $$('[data-lab-theme]', host).forEach((b) => b.addEventListener('click', () => $('#themeBtn').click()));
  onFirstView($('#spec-detail') || host, () => growBars($$('#spec-detail .hs-why__piece')));
  const posters = $$('.hs-poster', host);
  if (posters.length) onFirstView(posters[0].parentElement, () => revealInOrder(posters));
}

feedPayload().then(build, () => build(null));

document.addEventListener('hs:theme', () => {
  arts.forEach((art) => art.repaint());
  band?.setColor();
});
