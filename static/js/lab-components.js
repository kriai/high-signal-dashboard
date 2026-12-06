// /lab section 08: every component the app draws, in the new design, set
// with today's feed. Each builder mirrors one dashboard.js renderer and says
// exactly what that renderer says; only the markup and classes are new, so
// phase 5 can move these into dashboard.js one for one.

import { feedPayload } from './lab.js';
import { mountGraphic } from './gfx/mount.js';
import { mountBand } from './gfx/band.js';
import { drawIn, onFirstView, revealInOrder, growBars } from './gfx/motion.js';
import { seedFrom } from './gfx/core.js';

const SPRITE = document.body.dataset.sprite;
const design = window.HSDesign;
const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

const esc = (value) => String(value ?? '').replace(/[&<>"]/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sym = (id, cls = '') =>
  `<svg class="hs-symbol ${cls}" aria-hidden="true"><use href="${SPRITE}#${id}"/></svg>`;
const plural = (n, noun, many) => `${n} ${n === 1 ? noun : (many || noun + 's')}`;
const styleOf = (article) => design.categoryStyle(article.category || 'Other');
const ink = (article) => `hs-ink-${styleOf(article).ink}`;

/* == The app's own wording =============================================== */
const UNCATEGORIZED = 'Other';
const FEED_PAGE = 30;
const TOPIC_PREVIEW = 4;
const SOURCE_PREVIEW = 3;
const GENERATED_SUMMARY_PREFIX = 'Headline picked up from ';
const JUNK_SUMMARY = /not a robot|click the box|^welcome to|subscribe now|^curated weekly/i;
const decoder = document.createElement('textarea');

const categoryOf = (article) => article.category || UNCATEGORIZED;
const parseDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

function shortAge(ms) {
  const minutes = Math.round(ms / 60000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return minutes + 'm';
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours + 'h';
  const days = Math.round(hours / 24);
  if (days < 8) return days + 'd';
  const weeks = Math.round(days / 7);
  if (weeks < 6) return weeks + 'w';
  return Math.round(days / 30) + 'mo';
}

function relativePast(date) {
  if (!date) return 'never synced';
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return 'updated just now';
  if (minutes < 60) return 'updated ' + plural(minutes, 'min') + ' ago';
  return 'updated ' + plural(Math.round(minutes / 60), 'hr') + ' ago';
}

function ageOf(article) {
  const published = parseDate(article.published);
  if (published) {
    const precise = article.published_precision === 'exact';
    return {
      date: published,
      text: precise ? shortAge(Date.now() - published) : published.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }),
      title: 'Published ' + published.toLocaleString(),
      estimated: false,
    };
  }
  const seen = parseDate(article.first_seen) || parseDate(article.timestamp);
  if (!seen) return { date: null, text: '', title: '', estimated: true };
  return {
    date: seen,
    text: shortAge(Date.now() - seen),
    title: 'This source publishes no date. First seen by High Signal ' + seen.toLocaleString(),
    estimated: true,
  };
}

function dayBucket(date) {
  if (!date) return 'Undated';
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.floor((today - new Date(date.getFullYear(), date.getMonth(), date.getDate())) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return 'Earlier this week';
  return date.toLocaleDateString(undefined, date.getFullYear() === now.getFullYear()
    ? { month: 'long' } : { month: 'long', year: 'numeric' });
}

function usableSummary(article) {
  const raw = String(article.summary || '').trim();
  if (!raw || !article.summary_source) return '';
  if (raw.startsWith(GENERATED_SUMMARY_PREFIX)) return '';
  if (raw === article.source + ': ' + article.title) return '';
  decoder.innerHTML = raw;
  const text = decoder.value.replace(/\s+/g, ' ').trim();
  return text && !JUNK_SUMMARY.test(text) ? text : '';
}

function dateline() {
  const now = new Date();
  return now.toLocaleDateString('en-GB', { weekday: 'long' }) + ', ' +
    now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

const healthLabel = (s) => ({
  ok: 'Working', empty: 'Fetched, but nothing matched the selector',
  error: 'Fetch failed', disabled: 'Disabled', pending: 'Not scraped yet',
}[s] || s);

/* == Shared parts ======================================================== */
const STALE_TITLE = 'The latest source fetch failed; this is the last successful copy';

const metaLine = (parts) => parts.filter(Boolean).join('<span class="hs-meta__dot" aria-hidden="true">·</span>');
const metaFilter = (kind, value, cls = '') =>
  `<button type="button" tabindex="-1" class="hs-textbtn ${cls}" data-act="filter-${kind}" data-value="${esc(value)}" title="Show only ${esc(value)}">${esc(value)}</button>`;
const metaSource = (a) => metaFilter('source', a.source);
const metaTopic = (a) => metaFilter('category', categoryOf(a));

function metaAge(a, ago = false) {
  const age = ageOf(a);
  if (!age.text) return '';
  const text = ago && /^\d+(m|h|d|w|mo)$/.test(age.text) ? age.text + ' ago' : age.text;
  return `<span class="${age.estimated ? 'hs-meta__est' : ''}" title="${esc(age.title)}">${esc(text)}</span>`;
}

function metaAlso(a) {
  const also = a.also_in || [];
  return also.length ? `<span title="Also carried by ${esc(also.join(', '))}">+${also.length}</span>` : '';
}

const staleNote = (a) => a.is_stale
  ? `<span class="hs-stale" title="${STALE_TITLE}">${sym('st-stale')}stale copy</span>` : '';

// In the lab a story is new when the fixture says so; the app compares
// first_seen with the reader's last visit.
const newTag = (a) => a.$new ? '<span class="hs-newtag" title="First seen since your last visit">NEW</span>' : '';

const storyAttrs = (a, cls) =>
  ` class="${cls}" data-item data-id="${esc(a.id)}" data-read="${a.$read ? 'true' : 'false'}"` +
  (a.$selected ? ' data-selected="true"' : '');

const storyLink = (a, cls = '') =>
  `<a class="hs-story__link ${cls}" href="${esc(a.link)}" target="_blank" rel="noopener noreferrer" data-act="open">${esc(a.title)}</a>`;

const scoreButton = (a, cls) =>
  `<button type="button" tabindex="-1" class="hs-textbtn ${cls}" data-act="expand" aria-expanded="false"` +
  ` title="Why ${a.signal_score}? Open the score breakdown" aria-label="Signal score ${a.signal_score}. Open the breakdown">${a.signal_score}</button>`;

const rowButton = (act, icon, label) =>
  `<button type="button" tabindex="-1" class="hs-rowbtn" data-act="${act}" title="${esc(label)}" aria-label="${esc(label)}">${sym(icon)}</button>`;

const bandHead = (label, range) =>
  `<header class="hs-seclabel hs-bandhead">${sym('ui-marker')}<h2>${esc(label)}</h2><span class="hs-seclabel__leader"></span><span>${esc(range)}</span></header>`;

/* == Builders, one per dashboard.js renderer ============================== */

// renderScoreBreakdown()
function breakdown(a) {
  const reasons = a.score_reasons || [];
  if (!reasons.length) {
    return '<p class="hs-detail__empty">This headline was cached before scores became itemised. It will pick up a breakdown on the next scrape.</p>';
  }
  const rows = reasons.map((r) => {
    const delta = r.delta || 0;
    const penalty = delta < 0 ? ' hs-bd__bar--penalty' : '';
    return `<div class="hs-bd__row"><span class="hs-bd__label">${esc(r.label)}</span>` +
      `<span class="hs-bd__track"><span class="hs-bd__bar${penalty}" style="width:${Math.min(100, Math.abs(delta) * 1.4)}%"></span></span>` +
      `<span class="hs-bd__delta${delta < 0 ? ' hs-bd__delta--penalty' : ''}">${delta > 0 ? '+' : ''}${delta}</span></div>`;
  }).join('');
  return `<div class="hs-bd">${rows}<div class="hs-bd__row hs-bd__total"><span class="hs-bd__label">Signal score</span><span class="hs-bd__spacer"></span><span class="hs-bd__delta">${a.signal_score}</span></div></div>`;
}

// renderDetail()
function detail(a) {
  const age = ageOf(a);
  const also = a.also_in || [];
  const summary = a.summary || (a.summary_error
    ? 'Summary unavailable. Open the original for the full story.'
    : 'Fetching publisher summary...');
  const fetched = parseDate(a.last_fetched_at);
  const facts = [
    age.text ? (age.estimated ? 'First seen ' : 'Published ') + (age.date ? age.date.toLocaleString() : '—') : null,
    'Source: ' + a.source,
    'Category: ' + categoryOf(a),
    a.summary_source ? 'Summary: ' + a.summary_source : null,
    a.is_stale ? 'Source fetch failed; showing the last successful copy from ' + (fetched ? fetched.toLocaleString() : 'an earlier run') : null,
    also.length ? 'Also carried by ' + also.join(', ') : null,
  ].filter(Boolean);
  return `<div class="hs-detail">
    <p class="hs-detail__summary">${esc(summary)}</p>
    <ul class="hs-detail__facts">${facts.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
    <div class="hs-seclabel hs-detail__heading">${sym('ui-marker', 'hs-symbol--sm')}<h3 class="hs-mono" style="margin:0;font:inherit">Why this score</h3><span class="hs-seclabel__leader"></span><span>${a.signal_score}</span></div>
    ${breakdown(a)}
    <div class="hs-detail__actions">
      <a class="hs-btn hs-btn--solid hs-btn--sm hs-cut-sm" href="${esc(a.link)}" target="_blank" rel="noopener noreferrer" data-act="open">${sym('ui-arrow-out')}Open original</a>
      <button type="button" class="hs-btn hs-btn--sm hs-cut-sm" data-act="toggle-read">${a.$read ? 'Mark unread' : 'Mark read'}</button>
      <button type="button" class="hs-btn hs-btn--ghost hs-btn--sm hs-cut-sm" data-act="filter-source" data-value="${esc(a.source)}">Only this source</button>
    </div>
  </div>`;
}

// renderLead()
function lead(a) {
  const stale = staleNote(a);
  return `<article${storyAttrs(a, `hs-lead ${ink(a)}`)}>
    <div class="hs-lead__plate hs-cut hs-inked" data-gen="${styleOf(a).generator}" data-seed="${esc(a.id)}"><div class="hs-lead__art"></div></div>
    <div class="hs-lead__body">
      <div class="hs-lead__kicker"><span class="hs-lead__badge">${a.signal_score} SIGNAL</span>${metaFilter('category', categoryOf(a), 'hs-lead__topic')}</div>
      <h3 class="hs-lead__title">${storyLink(a)}</h3>
      <p class="hs-meta">${metaLine([metaSource(a), metaAge(a, true), metaAlso(a), stale])}</p>
      <div class="hs-lead__actions">
        <a class="hs-btn hs-btn--solid hs-cut-sm" href="${esc(a.link)}" target="_blank" rel="noopener noreferrer" data-act="open">Read story ↗</a>
        <button type="button" class="hs-btn hs-cut-sm" data-act="expand" aria-expanded="false">Why ${a.signal_score}?</button>
      </div>
    </div>
  </article>`;
}

// renderSide()
const side = (a) => `<article${storyAttrs(a, `hs-side hs-cut hs-inked ${ink(a)}`)}>
    <div>
      <div class="hs-side__kicker">${scoreButton(a, 'hs-mono')}<span aria-hidden="true">·</span>${metaFilter('category', categoryOf(a))}</div>
      <h3 class="hs-side__title">${storyLink(a)}</h3>
      <p class="hs-meta">${metaLine([metaSource(a), metaAge(a)])}</p>
    </div>
    <div class="hs-frame hs-side__plate"><span class="hs-frame__ticks"></span><div class="hs-side__art" data-gen="${styleOf(a).generator}" data-seed="${esc(a.id)}"></div></div>
  </article>`;

// renderPick()
function pick(a) {
  const summary = usableSummary(a);
  return `<li${storyAttrs(a, `hs-poster hs-cut hs-inked ${ink(a)}`)}>
    <div class="hs-poster__glyph" data-gen="${styleOf(a).generator}" data-seed="${esc(a.id)}"></div>
    ${metaFilter('category', categoryOf(a), 'hs-poster__topic')}
    <h3 class="hs-poster__title">${storyLink(a)}</h3>
    ${summary ? `<p class="hs-poster__summary">${esc(summary)}</p>` : ''}
    <div class="hs-poster__foot">
      <p class="hs-meta">${metaLine([metaSource(a), metaAge(a), metaAlso(a), staleNote(a)])}${newTag(a)}</p>
      ${scoreButton(a, 'hs-poster__score')}
    </div>
  </li>`;
}

// renderWorth() in Today; with the topic in Latest. Also the row inside a
// topic or source card (renderRow), which names whatever its card does not.
function item(a, meta, { swatch = true, open = false } = {}) {
  return `<li${storyAttrs(a, `hs-item${swatch ? '' : ' hs-item--plain'} ${ink(a)}`)}>
    ${scoreButton(a, 'hs-item__score')}
    ${swatch ? '<span class="hs-swatch" aria-hidden="true"></span>' : ''}
    <div>
      <h3 class="hs-item__title">${storyLink(a)}</h3>
      <p class="hs-meta">${metaLine([...meta, staleNote(a)])}${newTag(a)}</p>
    </div>
    <div class="hs-item__tools">${rowButton('toggle-read', 'ui-read', a.$read ? 'Mark unread' : 'Mark read')}${rowButton('hide', 'ui-hide', 'Hide this headline')}</div>
    ${open ? detail(a) : ''}
  </li>`;
}

const worth = (a, withTopic) => item(a, withTopic
  ? [metaSource(a), metaTopic(a), metaAge(a), metaAlso(a)]
  : [metaSource(a), metaAge(a)]);

// renderRest()
function rest(items) {
  const base = Math.floor(items.length / 3);
  const extra = items.length % 3;
  let cursor = 0;
  const columns = [0, 1, 2].map((c) => {
    const size = base + (c < extra ? 1 : 0);
    const column = items.slice(cursor, cursor + size);
    cursor += size;
    return column;
  });
  return `<div class="hs-rest">${columns.map((column) => `<ol class="hs-rest__col">${column.map((a) =>
    `<li${storyAttrs(a, `hs-restitem ${ink(a)}`)}>${scoreButton(a, 'hs-restitem__score')}<span class="hs-swatch" aria-hidden="true"></span>` +
    `<h3 class="hs-restitem__title">${storyLink(a)}${newTag(a)}</h3></li>`).join('')}</ol>`).join('')}</div>`;
}

const loadMore = (shown, total) => shown >= total ? '' :
  `<div class="hs-loadmore"><button type="button" class="hs-btn hs-cut-sm" data-act="load-more">Load more · ${shown} of ${total}</button></div>`;

// renderTopic()
function topic(group, { open = false, pinned = false } = {}) {
  const style = design.categoryStyle(group.name);
  const rows = open ? group.articles : group.articles.slice(0, TOPIC_PREVIEW);
  const pinLabel = (pinned ? 'Unpin ' : 'Pin ') + group.name;
  const more = group.articles.length > TOPIC_PREVIEW
    ? `<button type="button" class="hs-more" data-act="expand-topic" data-value="${esc(group.name)}" aria-expanded="${open}">${open ? 'Show fewer ↑' : `Show all ${group.articles.length} articles →`}</button>`
    : '';
  return `<section class="hs-topic hs-ink-${style.ink}">
    <header class="hs-topic__head hs-cut hs-inked">
      ${sym(style.symbol, 'hs-topic__mark')}
      <h2 class="hs-topic__title">${esc(group.name)}</h2>
      <div class="hs-topic__art" data-gen="${style.generator}" data-seed="${esc(group.name)}"></div>
      <button type="button" class="hs-pin" data-act="toggle-pin" data-value="${esc(group.name)}" aria-pressed="${pinned}" title="${esc(pinLabel)}" aria-label="${esc(pinLabel)}">${sym('ui-pin')}</button>
      <span class="hs-topic__count">${plural(group.articles.length, 'article')}</span>
    </header>
    <ol class="hs-list">${rows.map((a) => item(a, [metaSource(a), metaAge(a), metaAlso(a)], { swatch: false })).join('')}</ol>
    ${more}
  </section>`;
}

// renderCategoryIndex()
function catIndex(groups, pinnedName) {
  return `<nav class="hs-catindex" aria-label="Categories">
    <span class="hs-catindex__row hs-catindex__row--all"><a class="hs-catindex__link" href="#top">All categories</a></span>
    ${groups.map((g) => {
      const pinned = g.name === pinnedName;
      const label = (pinned ? 'Unpin ' : 'Pin ') + g.name;
      return `<span class="hs-catindex__row hs-ink-${design.categoryStyle(g.name).ink}"><span class="hs-swatch" aria-hidden="true"></span>
        <a class="hs-catindex__link" href="#topic"><span>${esc(g.name)}</span></a><span class="hs-catindex__count">${g.articles.length}</span>
        <button type="button" class="hs-pin" data-act="toggle-pin" aria-pressed="${pinned}" title="${esc(label)}" aria-label="${esc(label)}">${sym('ui-pin')}</button></span>`;
    }).join('')}
  </nav>
  <p class="hs-catindex__note">Four stories per topic.<br>Expand any section to read more.</p>`;
}

// renderSourceCard()
function sourceCard(group, health) {
  const rows = group.articles.slice(0, SOURCE_PREVIEW);
  const foot = group.articles.length > SOURCE_PREVIEW
    ? `<button type="button" class="hs-more" data-act="expand-source" aria-expanded="false">View all ${group.articles.length} articles →</button>`
    : '<span>All articles shown</span>';
  const trouble = health && health !== 'ok'
    ? `<p class="hs-srccard__kicker" title="${esc(healthLabel(health))}">${sym('st-broken')}<span>${health === 'empty' ? 'no match' : 'error'}</span></p>` : '';
  return `<section class="hs-srccard hs-cut">
    <header class="hs-srccard__head"><h2 class="hs-srccard__title">${esc(group.name)}</h2>${trouble}</header>
    <ol class="hs-list">${rows.map((a) => item(a, [metaTopic(a), metaAge(a)], { swatch: false })).join('')}</ol>
    <footer class="hs-srccard__foot">${foot}</footer>
  </section>`;
}

// renderBrokenCard()
function brokenCard(row) {
  const detailText = row.state === 'empty'
    ? 'The page loaded but no headline matched the selector.'
    : (row.error || 'The fetch failed.');
  const since = row.last_success
    ? 'Last worked ' + relativePast(parseDate(row.last_success)).replace('updated ', '')
    : 'Never returned a headline';
  return `<section class="hs-srccard hs-srccard--broken hs-cut">
    <header class="hs-srccard__head"><h2 class="hs-srccard__title">${esc(row.name)}</h2>
      <p class="hs-srccard__kicker">${sym('st-broken')}<span>${row.state === 'empty' ? 'no match' : 'error'}</span></p></header>
    <div class="hs-srccard__broken"><p>${esc(detailText)}</p>
      <p class="hs-srccard__since">${esc(since)}${row.http_status ? ' · HTTP ' + row.http_status : ''}</p></div>
  </section>`;
}

// renderSourceList(): one row in the Sources dialog
function sourceRow(row) {
  const last = row.last_success
    ? relativePast(parseDate(row.last_success)).replace('updated ', 'ok ')
    : 'never returned a headline';
  const mark = { ok: 'st-fresh', error: 'st-broken', empty: 'st-broken' }[row.state] || 'st-stale';
  return `<div class="hs-srow" data-state="${esc(row.state)}">
    <span title="${esc(healthLabel(row.state))}">${sym(mark, 'hs-srow__state')}</span>
    <div><a class="hs-srow__name" href="${esc(row.url)}" target="_blank" rel="noopener noreferrer">${esc(row.name)}</a>
      <span class="hs-srow__meta">${esc(row.tier)} tier · ${row.count} cached · ${esc(last)}${row.error ? ' · ' + esc(String(row.error).slice(0, 90)) : ''}${row.retained_articles ? ' · showing ' + row.retained_articles + ' retained' : ''}${row.state === 'empty' ? ' · selector matched nothing' : ''}</span>
      ${row.selector ? `<code class="hs-srow__selector">${esc(row.selector)}</code>` : ''}</div>
    <div class="hs-srow__actions">
      <button type="button" class="hs-btn hs-btn--ghost hs-btn--sm hs-btn--icon hs-cut-sm" disabled title="Test now" aria-label="Test ${esc(row.name)}">${sym('ui-play')}</button>
      <button type="button" class="hs-btn hs-btn--ghost hs-btn--sm hs-cut-sm" disabled aria-pressed="${row.enabled}">${row.enabled ? 'On' : 'Off'}</button>
      <button type="button" class="hs-btn hs-btn--ghost hs-btn--sm hs-btn--icon hs-cut-sm" disabled title="Remove source" aria-label="Remove ${esc(row.name)}">${sym('ui-trash')}</button>
    </div>
  </div>`;
}

// toast()
const toast = (kind, message, undo) => `<div class="hs-toast hs-toast--${kind} hs-cut-sm" role="status">
    ${sym(kind === 'success' ? 'ui-read' : 'ui-alert')}<span>${esc(message)}</span>
    ${undo ? '<button type="button" class="hs-btn hs-btn--sm">Undo</button>' : ''}
  </div>`;

// renderState()
const emptyState = (title, body, action) => `<div class="hs-state">
    <div class="hs-state__field" data-field></div>
    <p class="hs-state__title">${esc(title)}</p>
    <p class="hs-state__body">${esc(body)}</p>
    <button type="button" class="hs-btn hs-btn--sm hs-cut-sm">${esc(action)}</button>
  </div>`;

/* == Specimen sheet ======================================================= */
function groupBy(articles, key) {
  const map = new Map();
  articles.forEach((a) => {
    const name = key(a);
    if (!map.has(name)) map.set(name, { name, articles: [] });
    map.get(name).articles.push(a);
  });
  return [...map.values()];
}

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

/* == Mounting the pictures ================================================ */
function mountPictures(scope) {
  const arts = [];
  $$('[data-gen]', scope).forEach((host) => {
    const target = host.querySelector('.hs-lead__art') || host;
    const isLead = host.classList.contains('hs-lead__plate');
    const isTopic = host.classList.contains('hs-topic__art');
    const art = mountGraphic(target, host.dataset.gen, {
      seed: seedFrom(host.dataset.seed),
      stroke: isLead ? 1.1 : 1.2,
      density: isLead || isTopic ? 0.5 : 0.35,
      speed: 0.6,
    });
    arts.push(art);
    onFirstView(host, () => drawIn(art.node).then(() => {
      if (isLead) art.update({ state: 'running' });
    }));
    const card = host.closest('.hs-poster, .hs-side');
    if (card) {
      card.addEventListener('pointerenter', () => art.update({ state: 'running', speed: 2 }));
      card.addEventListener('pointerleave', () => art.update({ state: 'paused' }));
    }
  });
  $$('[data-dots]', scope).forEach((host, i) => {
    arts.push(mountGraphic(host, 'dots', { seed: 5 + i, density: 0.85, distortion: 0.1, speed: 1.4, state: 'running', color: 'var(--hs-muted)' }));
  });
  $$('[data-field]', scope).forEach((host) => {
    arts.push(mountGraphic(host, 'landscape', { seed: 7, density: 0.6, speed: 0.5, state: 'running', color: 'var(--hs-muted)' }));
  });
  return arts;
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
      growBars($$('.hs-bd__bar', story));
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
  onFirstView($('#spec-detail') || host, () => growBars($$('#spec-detail .hs-bd__bar')));
  const posters = $$('.hs-poster', host);
  if (posters.length) onFirstView(posters[0].parentElement, () => revealInOrder(posters));
}

feedPayload().then(build, () => build(null));

document.addEventListener('hs:theme', () => {
  arts.forEach((art) => art.repaint());
  band?.setColor();
});
