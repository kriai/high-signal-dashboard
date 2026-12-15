// The new design's components as HTML builders: one per dashboard.js
// renderer, saying exactly what that renderer says. Used by /lab's component
// sheet and the /lab-screens prototype; phase 5 moves them into the app.
//
// Stories carry three optional flags the app would compute from the reader's
// state: $read, $selected and $new.

import { mountGraphic } from '../gfx/mount.js';
import { drawIn, onFirstView } from '../gfx/motion.js';
import { seedFrom } from '../gfx/core.js';

export const SPRITE = document.body.dataset.sprite;
export const design = window.HSDesign;
export const $ = (selector, scope = document) => scope.querySelector(selector);
export const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

export const esc = (value) => String(value ?? '').replace(/[&<>"]/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const sym = (id, cls = '') =>
  `<svg class="hs-symbol ${cls}" aria-hidden="true"><use href="${SPRITE}#${id}"/></svg>`;
export const plural = (n, noun, many) => `${n} ${n === 1 ? noun : (many || noun + 's')}`;
export const styleOf = (article) => design.categoryStyle(article.category || 'Other');
export const ink = (article) => `hs-ink-${styleOf(article).ink}`;

/* == The app's own wording =============================================== */
export const UNCATEGORIZED = 'Other';
export const FEED_PAGE = 30;
export const TOPIC_PREVIEW = 4;
export const SOURCE_PREVIEW = 3;
export const GENERATED_SUMMARY_PREFIX = 'Headline picked up from ';
export const JUNK_SUMMARY = /not a robot|click the box|^welcome to|subscribe now|^curated weekly/i;
export const decoder = document.createElement('textarea');

export const categoryOf = (article) => article.category || UNCATEGORIZED;
export const slug = (name) => String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const parseDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

export function shortAge(ms) {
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

export function relativePast(date) {
  if (!date) return 'never synced';
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return 'updated just now';
  if (minutes < 60) return 'updated ' + plural(minutes, 'min') + ' ago';
  return 'updated ' + plural(Math.round(minutes / 60), 'hr') + ' ago';
}

export function ageOf(article) {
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

export function dayBucket(date) {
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

export function usableSummary(article) {
  const raw = String(article.summary || '').trim();
  if (!raw || !article.summary_source) return '';
  if (raw.startsWith(GENERATED_SUMMARY_PREFIX)) return '';
  if (raw === article.source + ': ' + article.title) return '';
  decoder.innerHTML = raw;
  const text = decoder.value.replace(/\s+/g, ' ').trim();
  return text && !JUNK_SUMMARY.test(text) ? text : '';
}

export function dateline() {
  const now = new Date();
  return now.toLocaleDateString('en-GB', { weekday: 'long' }) + ', ' +
    now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

export const healthLabel = (s) => ({
  ok: 'Working', empty: 'Fetched, but nothing matched the selector',
  error: 'Fetch failed', disabled: 'Disabled', pending: 'Not scraped yet',
}[s] || s);

/* == Shared parts ======================================================== */
export const STALE_TITLE = 'The latest source fetch failed; this is the last successful copy';

export const metaLine = (parts) => parts.filter(Boolean).join('<span class="hs-meta__dot" aria-hidden="true">·</span>');
export const metaFilter = (kind, value, cls = '') =>
  `<button type="button" tabindex="-1" class="hs-textbtn ${cls}" data-act="filter-${kind}" data-value="${esc(value)}" title="Show only ${esc(value)}">${esc(value)}</button>`;
export const metaSource = (a) => metaFilter('source', a.source);
export const metaTopic = (a) => metaFilter('category', categoryOf(a));

export function metaAge(a, ago = false) {
  const age = ageOf(a);
  if (!age.text) return '';
  const text = ago && /^\d+(m|h|d|w|mo)$/.test(age.text) ? age.text + ' ago' : age.text;
  return `<span class="${age.estimated ? 'hs-meta__est' : ''}" title="${esc(age.title)}">${esc(text)}</span>`;
}

export function metaAlso(a) {
  const also = a.also_in || [];
  return also.length ? `<span title="Also carried by ${esc(also.join(', '))}">+${also.length}</span>` : '';
}

export const staleNote = (a) => a.is_stale
  ? `<span class="hs-stale" title="${STALE_TITLE}">${sym('st-stale')}stale copy</span>` : '';

// In the lab a story is new when the fixture says so; the app compares
// first_seen with the reader's last visit.
export const newTag = (a) => a.$new ? '<span class="hs-newtag" title="First seen since your last visit">NEW</span>' : '';

export const storyAttrs = (a, cls) =>
  ` class="${cls}" data-item data-id="${esc(a.id)}" data-read="${a.$read ? 'true' : 'false'}"` +
  (a.$selected ? ' data-selected="true"' : '');

export const storyLink = (a, cls = '') =>
  `<a class="hs-story__link ${cls}" href="${esc(a.link)}" target="_blank" rel="noopener noreferrer" data-act="open">${esc(a.title)}</a>`;

export const scoreButton = (a, cls) =>
  `<button type="button" tabindex="-1" class="hs-textbtn ${cls}" data-act="expand" aria-expanded="${a.$open ? 'true' : 'false'}"` +
  ` title="Why ${a.signal_score}? Open the score breakdown" aria-label="Signal score ${a.signal_score}. Open the breakdown">${a.signal_score}</button>`;

export const rowButton = (act, icon, label, key, extra = '') =>
  `<button type="button" tabindex="-1" class="hs-rowbtn" data-act="${act}" aria-label="${esc(label)}" data-tip="${esc(key ? `${label} · ${key}` : label)}"${extra}>${sym(icon)}</button>`;

export const bandHead = (label, range) =>
  `<header class="hs-seclabel hs-bandhead">${sym('ui-marker')}<h2>${esc(label)}</h2><span class="hs-seclabel__leader"></span><span>${esc(range)}</span></header>`;

/* == Builders, one per dashboard.js renderer ============================== */

// scorePieces(): the source, then boosts from where it ends, then
// penalties eating back from the top.
function scorePieces(a) {
  const reasons = a.score_reasons || [];
  const pieces = [];
  let at = 0;
  reasons.filter((r) => r.kind === 'source').forEach((r) => {
    const [label, sub = ''] = String(r.label).split(' -- ');
    pieces.push({ kind: 'source', from: 0, to: r.delta, delta: r.delta, label, sub });
    at = r.delta;
  });
  reasons.filter((r) => r.kind !== 'source' && r.delta > 0).forEach((r) => {
    pieces.push({ kind: 'boost', from: at, to: at + r.delta, delta: r.delta, label: r.label });
    at += r.delta;
  });
  reasons.filter((r) => r.kind !== 'source' && r.delta < 0).forEach((r) => {
    pieces.push({ kind: 'penalty', from: at + r.delta, to: at, delta: r.delta, label: r.label });
    at += r.delta;
  });
  return pieces;
}

const HIGH_SIGNAL = 75;
const pct = (v) => Math.max(0, Math.min(100, v));
const signed = (p) => p.kind === 'source' ? String(p.delta) : (p.delta > 0 ? '+' : '−') + Math.abs(p.delta);
const shortTier = (t) => String(t).split(',')[0].replace(/ or aggregator$/, '').replace(/^general tech press$/, 'general press');
const pieceLabel = (p) => `<span class="hs-why__what">${esc(p.label)}${p.sub ? ` <span class="hs-why__sub">· ${esc(shortTier(p.sub))}</span>` : ''}</span>`;

// renderScoreBreakdown()
export function breakdown(a) {
  const pieces = scorePieces(a);
  if (!pieces.length) {
    return '<p class="hs-detail__empty">This headline was cached before scores became itemised. It will pick up a breakdown on the next scrape.</p>';
  }
  const score = a.signal_score;
  const penalties = pieces.some((p) => p.kind === 'penalty');
  const order = [...pieces].sort((x, y) => (y.from + y.to) - (x.from + x.to));
  const row = (p) => `<li class="hs-why__item hs-why__item--${p.kind}"><span class="hs-why__swatch"></span><b class="hs-why__num">${signed(p)}</b>${pieceLabel(p)}</li>`;
  return `<section class="hs-why" aria-label="Why this score">
    <div class="hs-why__head"><span class="hs-why__score">${score}<small>/100</small></span><span class="hs-why__verdict${score >= HIGH_SIGNAL ? '' : ' hs-why__verdict--low'}">${score >= HIGH_SIGNAL ? 'HIGH SIGNAL' : 'below high signal'}</span></div>
    <div class="hs-why__chart" style="--rows:${order.length}">
      <div class="hs-why__track"><div class="hs-why__bar${penalties ? ' hs-why__bar--penalties' : ''}">${pieces.map((p) =>
        `<i class="hs-why__piece hs-why__piece--${p.kind}" style="left:${pct(p.from)}%;width:${pct(p.to) - pct(p.from)}%"></i>`).join('')}<i class="hs-why__at" style="left:${pct(score)}%"></i><i class="hs-why__line" style="left:${HIGH_SIGNAL}%"><span>high signal · ${HIGH_SIGNAL}</span></i></div></div>
      <div class="hs-why__hanging">${order.map((p, i) =>
        `<span class="hs-why__hang${p.kind === 'penalty' ? ' hs-why__hang--penalty' : ''}" style="--x:${pct((p.from + p.to) / 2).toFixed(2)};--row:${i}"><b class="hs-why__num">${signed(p)}</b>${pieceLabel(p)}</span>`).join('')}</div>
      <div class="hs-why__ends"><span>0</span><span>100</span></div>
    </div>
    <div class="hs-why__legend"><p class="hs-why__group">Starts from the source</p><ul class="hs-why__list">${pieces.filter((p) => p.kind === 'source').map(row).join('')}</ul>${pieces.length > 1 ? `<p class="hs-why__group">The headline</p><ul class="hs-why__list">${pieces.filter((p) => p.kind !== 'source').map(row).join('')}</ul>` : ''}</div>
  </section>`;
}

// renderDetail()
export function detail(a) {
  const age = ageOf(a);
  const also = a.also_in || [];
  const summary = a.summary || (a.summary_error
    ? 'Summary unavailable. Open the original for the full story.'
    : 'Fetching publisher summary...');
  const fetched = parseDate(a.last_fetched_at);
  const when = (d) => d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const facts = [
    age.date ? (age.estimated ? 'First seen ' : 'Published ') + when(age.date) : null,
    also.length ? 'Also in ' + also.join(', ') : 'No other sources yet',
    a.is_stale ? 'Source fetch failed; this copy is from ' + (fetched ? when(fetched) : 'an earlier run') : null,
  ].filter(Boolean);
  return `<div class="hs-detail"><div class="hs-detail__body">
    <div class="hs-detail__main"><p class="hs-detail__summary">${esc(summary)}</p>${breakdown(a)}</div>
    <div class="hs-detail__rail">
      <a class="hs-railbtn hs-railbtn--solid" href="${esc(a.link)}" target="_blank" rel="noopener noreferrer" data-act="open">${sym('ui-arrow-out')}<span>Open original<small>${esc(a.source)}</small></span></a>
      <button type="button" class="hs-railbtn" data-act="toggle-read" aria-pressed="${a.$read ? 'true' : 'false'}">${sym('ui-read')}<span>${a.$read ? 'Mark unread' : 'Mark read'}<small>or press m</small></span></button>
      <button type="button" class="hs-railbtn" data-act="filter-source" data-value="${esc(a.source)}">${sym('ui-chevrons')}<span>More from ${esc(a.source)}<small>only this source</small></span></button>
      <p class="hs-detail__facts">${facts.map((f) => `<span>${esc(f)}</span>`).join('')}</p>
    </div>
  </div></div>`;
}

// renderLead()
export function lead(a) {
  const stale = staleNote(a);
  return `<article${storyAttrs(a, `hs-lead ${ink(a)}`)}>
    <div class="hs-lead__plate hs-cut hs-inked" data-gen="${styleOf(a).generator}" data-seed="${esc(a.id)}"><div class="hs-lead__art"></div></div>
    <div class="hs-lead__body">
      <div class="hs-lead__kicker"><span class="hs-lead__badge">${a.signal_score} SIGNAL</span>${metaFilter('category', categoryOf(a), 'hs-lead__topic')}</div>
      <h3 class="hs-lead__title">${storyLink(a)}</h3>
      <p class="hs-meta">${metaLine([metaSource(a), metaAge(a, true), metaAlso(a), stale])}</p>
      <div class="hs-lead__actions">
        <a class="hs-btn hs-btn--solid hs-cut-sm" href="${esc(a.link)}" target="_blank" rel="noopener noreferrer" data-act="open">Read story ↗</a>
        <button type="button" class="hs-btn hs-cut-sm" data-act="expand" aria-expanded="${a.$open ? 'true' : 'false'}">Why ${a.signal_score}?</button>
      </div>
    </div>
    ${a.$open ? detail(a) : ''}
  </article>`;
}

// renderSide()
export const side = (a) => `<article${storyAttrs(a, `hs-side hs-cut hs-inked ${ink(a)}`)}>
    <div>
      <div class="hs-side__kicker">${scoreButton(a, 'hs-mono')}<span aria-hidden="true">·</span>${metaFilter('category', categoryOf(a))}</div>
      <h3 class="hs-side__title">${storyLink(a)}</h3>
      <p class="hs-meta">${metaLine([metaSource(a), metaAge(a)])}</p>
    </div>
    <div class="hs-frame hs-side__plate"><span class="hs-frame__ticks"></span><div class="hs-side__art" data-gen="${styleOf(a).generator}" data-seed="${esc(a.id)}"></div></div>
    ${a.$open ? detail(a) : ''}
  </article>`;

// renderPick()
export function pick(a) {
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
// The app's rows carry no number: only a story at 75+ gets the flag, and only
// in Latest (flagged), the one list ordered by time rather than by score.
const flag = (a) => a.signal_score >= 75
  ? `<button type="button" tabindex="-1" class="hs-flag" data-act="expand" title="Signal score ${a.signal_score}" aria-label="High signal, score ${a.signal_score}. Open the breakdown"><i aria-hidden="true"></i>High signal</button>`
  : '';

export function item(a, meta, { swatch = true, open = false, flagged = false } = {}) {
  return `<li${storyAttrs(a, `hs-item${swatch ? '' : ' hs-item--plain'} ${ink(a)}`)}>
    ${swatch ? '<span class="hs-swatch" aria-hidden="true"></span>' : ''}
    <div>
      <h3 class="hs-item__title">${storyLink(a)}</h3>
      <p class="hs-meta">${metaLine([...meta, staleNote(a)])}${newTag(a)}</p>
    </div>
    <div class="hs-item__end"><div class="hs-item__tools">${rowButton('expand', 'ui-chevron', a.$open ? 'Close details' : 'Details and score', 'Space', ` aria-expanded="${a.$open ? 'true' : 'false'}"`)}${rowButton('toggle-read', 'ui-read', a.$read ? 'Mark unread' : 'Mark read', 'm')}${rowButton('hide', 'ui-hide', 'Hide this headline', 'x')}</div>${flagged ? flag(a) : ''}</div>
    ${open || a.$open ? detail(a) : ''}
  </li>`;
}

export const worth = (a, withTopic) => item(a, withTopic
  ? [metaSource(a), metaTopic(a), metaAge(a), metaAlso(a)]
  : [metaSource(a), metaAge(a)], { flagged: withTopic });

// renderRest()
export function rest(items) {
  const base = Math.floor(items.length / 2);
  const extra = items.length % 2;
  let cursor = 0;
  const columns = [0, 1].map((c) => {
    const size = base + (c < extra ? 1 : 0);
    const column = items.slice(cursor, cursor + size);
    cursor += size;
    return column;
  });
  return `<div class="hs-rest">${columns.map((column) => `<ol class="hs-rest__col">${column.map((a) =>
    `<li${storyAttrs(a, `hs-restitem ${ink(a)}`)}>${scoreButton(a, 'hs-restitem__score')}<span class="hs-swatch" aria-hidden="true"></span>` +
    `<h3 class="hs-restitem__title">${storyLink(a)}${newTag(a)}</h3></li>`).join('')}</ol>`).join('')}</div>`;
}

export const loadMore = (shown, total) => shown >= total ? '' :
  `<div class="hs-loadmore"><button type="button" class="hs-btn hs-cut-sm" data-act="load-more">Load more · ${shown} of ${total}</button></div>`;

// renderTopic()
export function topic(group, { open = false, pinned = false } = {}) {
  const style = design.categoryStyle(group.name);
  const rows = open ? group.articles : group.articles.slice(0, TOPIC_PREVIEW);
  const pinLabel = (pinned ? 'Unpin ' : 'Pin ') + group.name;
  const more = group.articles.length > TOPIC_PREVIEW
    ? `<button type="button" class="hs-more" data-act="expand-topic" data-value="${esc(group.name)}" aria-expanded="${open}">${open ? 'Show fewer ↑' : `Show all ${group.articles.length} articles →`}</button>`
    : '';
  return `<section class="hs-topic hs-ink-${style.ink}" id="topic-${slug(group.name)}" data-name="${esc(group.name)}">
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
export function catIndex(groups, pinned) {
  const isPinned = (name) => (pinned instanceof Set ? pinned.has(name) : name === pinned);
  return `<nav class="hs-catindex" aria-label="Categories">
    <a class="hs-catindex__link hs-catindex__all hs-seclabel" href="#top">${sym('ui-marker')}<span>All categories</span><span class="hs-seclabel__leader" aria-hidden="true"></span></a>
    <div class="hs-catindex__list hs-cut-sm">${groups.map((g) => {
      const on = isPinned(g.name);
      const label = (on ? 'Unpin ' : 'Pin ') + g.name;
      const cat = design.categoryStyle(g.name);
      return `<span class="hs-catindex__row hs-ink-${cat.ink}"><span class="hs-catindex__mark" aria-hidden="true">${sym(cat.symbol)}</span>
        <a class="hs-catindex__link" href="#topic-${slug(g.name)}"><span>${esc(g.name)}</span></a><span class="hs-catindex__count">${g.articles.length}</span>
        <button type="button" class="hs-pin" data-act="toggle-pin" data-value="${esc(g.name)}" aria-pressed="${on}" title="${esc(label)}" aria-label="${esc(label)}">${sym('ui-pin')}</button></span>`;
    }).join('')}</div>
  </nav>`;
}

// renderSourceCard()
export function sourceCard(group, health, { open = false } = {}) {
  const rows = open ? group.articles : group.articles.slice(0, SOURCE_PREVIEW);
  const foot = group.articles.length > SOURCE_PREVIEW
    ? `<button type="button" class="hs-more" data-act="expand-source" data-value="${esc(group.name)}" aria-expanded="${open}">${open ? 'Show fewer ↑' : `View all ${group.articles.length} articles →`}</button>`
    : '<span>All articles shown</span>';
  const trouble = health && health !== 'ok'
    ? `<p class="hs-srccard__kicker" title="${esc(healthLabel(health))}">${sym('st-broken')}<span>${health === 'empty' ? 'no match' : 'error'}</span></p>` : '';
  return `<section class="hs-srccard hs-cut" id="source-${slug(group.name)}">
    <header class="hs-srccard__head"><h2 class="hs-srccard__title">${esc(group.name)}</h2>${trouble}</header>
    <ol class="hs-list">${rows.map((a) => item(a, [metaTopic(a), metaAge(a)], { swatch: false })).join('')}</ol>
    <footer class="hs-srccard__foot">${foot}</footer>
  </section>`;
}

// renderBrokenCard()
export function brokenCard(row) {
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
export function sourceRow(row) {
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
export const toast = (kind, message, undo) => `<div class="hs-toast hs-toast--${kind} hs-cut-sm" role="status">
    ${sym(kind === 'success' ? 'ui-read' : 'ui-alert')}<span>${esc(message)}</span>
    ${undo ? '<button type="button" class="hs-btn hs-btn--sm">Undo</button>' : ''}
  </div>`;

// renderState()
export const emptyState = (title, body, action) => `<div class="hs-state">
    <div class="hs-state__field" data-field></div>
    <p class="hs-state__title">${esc(title)}</p>
    <p class="hs-state__body">${esc(body)}</p>
    <button type="button" class="hs-btn hs-btn--sm hs-cut-sm">${esc(action)}</button>
  </div>`;


export function groupBy(articles, key) {
  const map = new Map();
  articles.forEach((a) => {
    const name = key(a);
    if (!map.has(name)) map.set(name, { name, articles: [] });
    map.get(name).articles.push(a);
  });
  return [...map.values()];
}

/* == Mounting the pictures ================================================ */
export function mountPictures(scope) {
  const arts = [];
  $$('[data-gen]', scope).forEach((host) => {
    const target = host.querySelector('.hs-lead__art') || host;
    const isLead = host.classList.contains('hs-lead__plate');
    const isTopic = host.classList.contains('hs-topic__art');
    const art = mountGraphic(target, host.dataset.gen, {
      seed: seedFrom(host.dataset.seed),
      stroke: isLead ? 1.1 : 1.2,
      density: isLead || isTopic ? 0.5 : 0.2,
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
