// Everything the reader does, as functions over the store: loading and
// polling the feed, the refresh job, reading state, filters, views, the
// theme, toasts and the keyboard. The behaviour is the old dashboard.js's,
// rule for rule; the comments that explain a rule came with it.
import { fetchJson } from '@/lib/api';
import { FEED_PAGE, SCORE_FLOORS, scoreOf, sortArticles } from '@/lib/corpus';
import { parseDate, plural, safeUrl, shortAge, slug } from '@/lib/format';
import { lastSnapshot, saveSnapshot, validDashboard } from '@/lib/snapshot';
import { KEYS, isSandbox, readJson, readPref, writeJson, writePref } from '@/lib/storage';
import type { Article, Dashboard, Health, RefreshJob, Stats, View } from '@/lib/types';
import { renderedArticles } from './selectors';
import { commit, getState, setState, type AppState, type Theme } from './store';
import { drawSourceList, scheduleSourceToolPoll } from './sources';

const POLL_MS = 300000;
const JOB_POLL_MS = 1500;
const READ_CAP = 4000;
const HIDDEN_CAP = 1000;
export const VIEWS: View[] = ['today', 'latest', 'topics', 'sources'];
// Names the views had before the A5 front page. Old links still land
// somewhere sensible; Saved no longer exists.
const VIEW_ALIASES: Record<string, View> = { feed: 'today', categories: 'topics', saved: 'today' };

/* == Toasts ============================================================== */

let toastId = 0;

export function toast(kind: 'success' | 'error', message: string, undo?: () => void): void {
  const id = ++toastId;
  setState((s) => ({ toasts: [...s.toasts, { id, kind, message, undo }] }));
  setTimeout(() => {
    setState((s) => ({ toasts: s.toasts.map((t) => (t.id === id ? { ...t, leaving: true } : t)) }));
    setTimeout(() => removeToast(id), 200);
  }, undo ? 6000 : 3600);
}

export function removeToast(id: number): void {
  setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
}

/* == Reading state =======================================================
   Read and hidden are per-person and the server has no accounts, so they
   live in this browser. Ids are kept newest-first and truncated, which
   bounds the storage. */

function saveRead(read: string[]): Partial<AppState> {
  writeJson(KEYS.read, read);
  return { read, readSet: new Set(read) };
}

function saveHidden(hidden: string[]): Partial<AppState> {
  writeJson(KEYS.hidden, hidden);
  return { hidden, hiddenSet: new Set(hidden) };
}

function savePinned(pinned: string[]): Partial<AppState> {
  writeJson(KEYS.pinned, pinned);
  return { pinned, pinnedSet: new Set(pinned) };
}

export function markRead(id: string, read: boolean): boolean {
  const s = getState();
  if (read === s.readSet.has(id)) return false;
  const next = read ? [id, ...s.read].slice(0, READ_CAP) : s.read.filter((existing) => existing !== id);
  setState(saveRead(next));
  return true;
}

export function toggleRead(id: string): void {
  markRead(id, !getState().readSet.has(id));
}

export function toggleHidden(id: string): void {
  const s = getState();
  setState(saveHidden(s.hiddenSet.has(id)
    ? s.hidden.filter((existing) => existing !== id)
    : [id, ...s.hidden].slice(0, HIDDEN_CAP)));
}

// Pinning only moves a category to the front of the Topics page. Categories
// are a closed taxonomy of a dozen or so names, so this set needs no cap.
export function togglePinned(name: string): void {
  const s = getState();
  setState(savePinned(s.pinnedSet.has(name)
    ? s.pinned.filter((existing) => existing !== name)
    : [...s.pinned, name]));
}

/* -- Moving reading state between addresses -----------------------------
   localStorage is scoped to one origin, so a reader who follows the site to
   a new hostname arrives with nothing. This exports the lists as a file and
   merges one back in. Merging, not replacing: importing an old file should
   never throw away what has been read since. */

const STATE_FILE_KIND = 'high-signal-reading-state';

function readingStateDocument() {
  const s = getState();
  return {
    kind: STATE_FILE_KIND,
    version: 1,
    exported_at: new Date().toISOString(),
    origin: location.origin,
    read: s.read,
    hidden: s.hidden,
    pinned: s.pinned,
  };
}

function idList(value: unknown, cap: number): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  value.forEach((entry) => {
    if (typeof entry !== 'string' || !entry || seen.has(entry)) return;
    seen.add(entry);
    if (out.length < cap) out.push(entry);
  });
  return out;
}

function mergeReadingState(document: unknown): { read: number; hidden: number; pinned: number } {
  const doc = document as Record<string, unknown> | null;
  if (!doc || typeof doc !== 'object' || doc.kind !== STATE_FILE_KIND) {
    throw new Error('That file is not a High Signal reading state export.');
  }
  const s = getState();
  const added = { read: 0, hidden: 0, pinned: 0 };
  const read = s.read.slice();
  idList(doc.read, READ_CAP).forEach((id) => {
    if (s.readSet.has(id)) return;
    read.push(id);
    added.read += 1;
  });
  const hidden = s.hidden.slice();
  idList(doc.hidden, HIDDEN_CAP).forEach((id) => {
    if (s.hiddenSet.has(id)) return;
    hidden.push(id);
    added.hidden += 1;
  });
  const pinned = s.pinned.slice();
  idList(doc.pinned, 100).forEach((name) => {
    if (s.pinnedSet.has(name)) return;
    pinned.push(name);
    added.pinned += 1;
  });
  setState({
    ...saveRead(read.slice(0, READ_CAP)),
    ...saveHidden(hidden.slice(0, HIDDEN_CAP)),
    ...savePinned(pinned),
  });
  return added;
}

export function downloadReadingState(): void {
  const blob = new Blob([JSON.stringify(readingStateDocument(), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'high-signal-reading-state.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  const s = getState();
  toast('success', plural(s.read.length, 'read headline') + ' and ' +
    plural(s.hidden.length, 'hidden headline') + ' saved to a file');
}

export function importReadingState(file: File): void {
  if (file.size > 8 * 1024 * 1024) {
    toast('error', 'That file is too large to be a reading state export.');
    return;
  }
  file.text().then((text) => {
    const added = mergeReadingState(JSON.parse(text));
    const counts = [
      added.read ? plural(added.read, 'read headline') : '',
      added.hidden ? plural(added.hidden, 'hidden headline') : '',
      added.pinned ? plural(added.pinned, 'pinned category') : '',
    ].filter(Boolean);
    toast('success', counts.length
      ? 'Merged ' + counts.join(', ')
      : 'That file held nothing this browser did not already have');
  }).catch((error: Error) => {
    toast('error', error instanceof SyntaxError
      ? 'That file is not valid JSON.'
      : error.message || 'Could not read that file.');
  });
}

// Stamp the visit on the way out, not on the way in, so the NEW tags are
// there for as long as the reader is.
function stampVisit(): void {
  writePref(KEYS.lastVisit, new Date().toISOString());
}

/* == Selection and row actions =========================================== */

function rowNode(id: string): HTMLElement | null {
  const grid = document.getElementById('grid');
  if (!grid) return null;
  return grid.querySelector('[data-item][data-id="' + String(id).replace(/["\\]/g, '\\$&') + '"]');
}

export function visibleIds(): string[] {
  const grid = document.getElementById('grid');
  if (!grid) return [];
  return Array.from(grid.querySelectorAll<HTMLElement>('[data-item][data-id]'), (row) => row.dataset.id || '');
}

export function select(id: string | null, scrollIntoView = false): void {
  if (getState().selectedId !== id) commit({ selectedId: id });
  if (!id || !scrollIntoView) return;
  rowNode(id)?.scrollIntoView({ block: 'nearest' });
}

function moveSelection(step: number): void {
  const ids = visibleIds();
  if (!ids.length) return;
  const index = ids.indexOf(getState().selectedId || '');
  const next = index === -1 ? (step > 0 ? 0 : ids.length - 1)
    : Math.min(ids.length - 1, Math.max(0, index + step));
  select(ids[next], true);
}

export function articleById(id: string | null): Article | null {
  if (!id) return null;
  return getState().articles.find((article) => article.id === id) || null;
}

export function openArticle(article: Article | null, viaKeyboard: boolean): void {
  if (!article) return;
  markRead(article.id, true);
  if (viaKeyboard) window.open(safeUrl(article.link), '_blank', 'noopener');
}

export function toggleExpanded(id: string): void {
  const opening = getState().expandedId !== id;
  commit({ expandedId: opening ? id : null, selectedId: id });
  select(id, true);
  if (opening) loadSummary(articleById(id));
}

export function collapse(): void {
  setState({ expandedId: null });
}

export function handleHide(article: Article | null): void {
  if (!article) return;
  const ids = visibleIds();
  const next = ids[Math.min(ids.length - 1, ids.indexOf(article.id) + 1)];
  toggleHidden(article.id);
  commit((s) => ({
    expandedId: s.expandedId === article.id ? null : s.expandedId,
    selectedId: next === article.id ? null : next || null,
  }));
  toast('success', 'Hidden — undo from the toast', () => toggleHidden(article.id));
}

export function readFromRow(article: Article): void {
  toggleRead(article.id);
  select(article.id);
}

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

export function scrollToAnchor(id: string, instant = false): void {
  const behavior: ScrollBehavior = !instant && !reducedMotion.matches ? 'smooth' : 'auto';
  if (id === 'top') {
    window.scrollTo({ top: 0, behavior });
    return;
  }
  document.getElementById(id)?.scrollIntoView({ behavior, block: 'start' });
}

// Expanding a section is a reading decision, not a filter, so it survives a
// rescrape and is deliberately not written to storage or the URL.
export function toggleOpen(kind: 'topic' | 'source', name: string): void {
  const key = kind === 'topic' ? 'openTopics' : 'openSources';
  const set = { ...getState()[key] };
  const closing = set[name] === true;
  if (closing) delete set[name];
  else set[name] = true;
  const offset = window.scrollY;
  commit({ [key]: set });
  // Collapsing pulls the page up from under the reader, so put them back at
  // the head of the section they just closed. Expanding adds below the fold
  // and needs nothing but the scroll position they already had.
  if (closing) scrollToAnchor(kind + '-' + slug(name), true);
  else window.scrollTo(0, offset);
}

export function loadMore(): void {
  setState((s) => ({ limit: s.limit + FEED_PAGE }));
}

export function markEverythingShownRead(): void {
  let changed = 0;
  renderedArticles(getState()).forEach((article) => {
    if (markRead(article.id, true)) changed++;
  });
  toast('success', changed
    ? plural(changed, 'headline') + ' marked read'
    : 'Everything shown was already read');
}

export function copyVisible(format: 'copy' | 'markdown'): void {
  const articles = renderedArticles(getState());
  const text = format === 'markdown'
    ? articles.map((a) => '- [' + a.title + '](' + a.link + ') — ' + a.source + ' (' + scoreOf(a) + ')').join('\n')
    : articles.map((a) => a.link).join('\n');
  if (!navigator.clipboard) {
    toast('error', 'Clipboard is unavailable in this browser.');
    return;
  }
  navigator.clipboard.writeText(text).then(() => {
    toast('success', plural(articles.length, 'link') + ' copied');
  }).catch(() => {
    toast('error', 'Could not write to the clipboard.');
  });
}

/* == Summaries ============================================================
   Summaries are fetched when a story is opened, and kept in this browser
   for six hours (500 at most) so reopening one is instant. */

interface CachedSummary { summary: string; summary_source: string; checked_at: number }

const summaryRequests = new Set<string>();
const browserSummaries: Record<string, CachedSummary> = (() => {
  const stored = readJson<Record<string, CachedSummary>>(KEYS.summaries, {});
  const out: Record<string, CachedSummary> = {};
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return out;
  Object.keys(stored).forEach((id) => {
    const entry = stored[id];
    if (entry && typeof entry.summary === 'string' && typeof entry.checked_at === 'number') out[id] = entry;
  });
  return out;
})();

function restoreSummary(article: Article): Article {
  const cached = browserSummaries[article.id];
  if (!article.summary && cached && typeof cached.summary === 'string' &&
      Date.now() - cached.checked_at < 6 * 3600000) {
    return { ...article, summary: cached.summary, summary_source: cached.summary_source || '' };
  }
  return article;
}

function updateArticle(id: string, patch: Partial<Article>): void {
  const apply = (list: Article[] | null) => list && list.map((a) => (a.id === id ? { ...a, ...patch } : a));
  setState((s) => ({ articles: apply(s.articles) || [], pending: apply(s.pending) }));
}

function applySummary(article: Article, result: Partial<Article>): void {
  const patch = {
    summary: result.summary || '',
    summary_source: result.summary_source || '',
    summary_error: result.summary_error || '',
  };
  browserSummaries[article.id] = { summary: patch.summary, summary_source: patch.summary_source, checked_at: Date.now() };
  Object.keys(browserSummaries)
    .sort((a, b) => browserSummaries[b].checked_at - browserSummaries[a].checked_at)
    .slice(500)
    .forEach((key) => { delete browserSummaries[key]; });
  writeJson(KEYS.summaries, browserSummaries);
  updateArticle(article.id, patch);
}

function loadSummary(article: Article | null): void {
  if (!article || article.summary || summaryRequests.has(article.id)) return;
  summaryRequests.add(article.id);
  const reselect = () => {
    if (getState().expandedId === article.id) setState({ selectedId: article.id });
  };
  fetchJson<Partial<Article>>('/api/article/' + encodeURIComponent(article.id) + '/summary')
    .then((result) => { applySummary(article, result); reselect(); })
    .catch((error: Error) => {
      updateArticle(article.id, { summary_error: error.message || 'Could not load summary' });
      reselect();
    })
    .finally(() => { summaryRequests.delete(article.id); });
}

/* == Data ================================================================ */

function applyStats(stats: Stats | null): void {
  setState((s) => ({
    stats,
    thresholds: stats && stats.thresholds ? stats.thresholds : s.thresholds,
    lastSync: parseDate(stats && stats.last_update) || s.lastSync,
  }));
  if (stats && stats.refresh) followJob(stats.refresh);
}

export function applyHealth(health: Health | null): void {
  setState({ health });
}

export function load(options: { silent?: boolean } = {}): Promise<unknown> {
  const silent = Boolean(options.silent);
  if (!silent) setState({ status: 'loading' });

  return fetchJson<Dashboard>('/api/dashboard').then((dashboard) => {
    if (!validDashboard(dashboard)) throw new Error('The dashboard response is invalid.');
    saveSnapshot(dashboard).catch(() => {});
    setState({ offlineSnapshot: false });
    return applyDashboard(dashboard, silent);
  }).catch((error) => {
    if (silent || getState().articles.length) throw error;
    return lastSnapshot().then((dashboard) => {
      if (!dashboard) throw error;
      setState((s) => ({ pollFailures: s.pollFailures + 1, offlineSnapshot: true }));
      applyDashboard(dashboard, false);
    });
  }).catch((error) => {
    console.error(error);
    setState((s) => ({ pollFailures: s.pollFailures + 1 }));
    if (!silent) setState({ status: 'error' });
    throw error;
  });
}

function applyDashboard(dashboard: Dashboard, silent: boolean): Dashboard {
  const articles = sortArticles(dashboard.articles || [], 'score').map(restoreSummary);
  applyStats(dashboard.stats);
  applyHealth(dashboard.sources);
  setState((s) => ({ pollFailures: s.offlineSnapshot ? 1 : 0, status: 'ready' }));

  // A silent poll must not swap the list out from under the reader. New
  // headlines queue behind the pill instead; anything else (rescored,
  // reordered) applies straight away because nothing moves under the eye.
  const s = getState();
  if (silent && s.articles.length) {
    const known = new Set(s.articles.map((article) => article.id));
    const fresh = articles.filter((article) => !known.has(article.id) && !s.hiddenSet.has(article.id));
    if (fresh.length) {
      setState({ pending: articles, pendingCount: fresh.length });
      return dashboard;
    }
  }

  setState({ articles, pending: null, pendingCount: 0 });
  return dashboard;
}

export function applyPending(): void {
  const s = getState();
  if (!s.pending) return;
  commit({ articles: s.pending, pending: null, pendingCount: 0 });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* == Refresh job ========================================================= */

// No longer offered from the header or the keyboard (scraping runs on its
// schedule) but still reached from the sources dialog and the status
// panel's fix-it action.
export function refresh(): void {
  fetchJson<{ status: string; message: string; job?: RefreshJob }>('/api/refresh', { method: 'POST' })
    .then((result) => {
      if (result.status === 'checked') {
        return load({ silent: true }).then(() => {
          applyPending();
          toast('success', result.message);
        });
      }
      followJob(result.job || null);

      // Deployed serverlessly the scrape runs inside the request and comes
      // back already finished, so there is no job to poll: reload here
      // instead, the way the poller would have.
      if (result.status === 'completed') {
        const job = result.job || ({} as RefreshJob);
        if (job.state === 'error') toast('error', 'Scrape failed: ' + (job.error || 'unknown error'));
        load({ silent: true }).then(() => {
          applyPending();
          if (job.state === 'done') toast('success', 'Sources re-scraped — ' + getState().articles.length + ' headlines');
          if (getState().sources.open) drawSourceList();
        }).catch(() => {});
        return;
      }

      const health = getState().health;
      toast('success', result.status === 'already_running'
        ? 'A scrape is already running'
        : 'Scraping ' + (health ? health.total : 'all') + ' sources…');
    })
    .catch((error: Error) => {
      // A refresh that cannot even reach the server is the same connectivity
      // problem the status logic reports, so say so there too.
      setState((s) => ({ pollFailures: s.pollFailures + 1 }));
      toast('error', error.message || 'Could not refresh the feed.');
    });
}

let jobTimer: ReturnType<typeof setTimeout> | null = null;

// The scrape takes minutes, so the UI follows it with a determinate bar and
// reloads once when it finishes. This also picks up a scrape the server
// started by itself.
function followJob(job: RefreshJob | null): void {
  setState({ job });

  if (!job || job.state !== 'running') {
    if (jobTimer) {
      clearTimeout(jobTimer);
      jobTimer = null;
    }
    return;
  }
  if (jobTimer) return;

  const tick = () => {
    jobTimer = null;
    fetchJson<RefreshJob>('/api/refresh/status').then((next) => {
      const current = getState().job;
      const wasRunning = Boolean(current && current.state === 'running');
      setState({ job: next });

      if (next.state === 'running') {
        jobTimer = setTimeout(tick, JOB_POLL_MS);
        return;
      }
      if (!wasRunning) return;

      if (next.state === 'error') toast('error', 'Scrape failed: ' + (next.error || 'unknown error'));
      load({ silent: true }).then(() => {
        applyPending();
        if (next.state === 'done') toast('success', 'Sources re-scraped — ' + getState().articles.length + ' headlines');
        if (getState().sources.open) drawSourceList();
      }).catch(() => {});
    }).catch(() => {
      jobTimer = setTimeout(tick, JOB_POLL_MS * 2);
    });
  };

  jobTimer = setTimeout(tick, JOB_POLL_MS);
}

/* == Status ==============================================================
   Everything wrong with the data, gathered in one place: the chip names
   each in two or three words, and the panel behind it carries the
   sentences. The order is the order they matter in, which is also the order
   the action is taken from. (The chip is parked: it never paints, but stays
   current.) */

export interface Condition {
  tone: 'error' | 'warn';
  label: string;
  text: string;
  action: { label: string; handler: () => void };
}

export function statusConditions(s: AppState): Condition[] {
  const list: Condition[] = [];
  if (s.pollFailures >= 1) {
    list.push({
      tone: 'error',
      label: 'offline',
      text: 'Cannot reach the server — showing the last data we loaded. Retrying…',
      action: { label: 'Retry now', handler: () => { load({ silent: true }).catch(() => {}); } },
    });
  }
  if (s.stats && s.stats.storage_error) {
    list.push({ tone: 'error', label: 'storage error', text: s.stats.storage_error, action: { label: 'Retry now', handler: refresh } });
  }
  if (s.status === 'ready' && s.lastSync && Date.now() - s.lastSync.getTime() > 2 * 3600000) {
    list.push({
      tone: 'warn',
      label: shortAge(Date.now() - s.lastSync.getTime()) + ' stale',
      text: 'These headlines are over two hours old. The hourly scrape may not be running.',
      action: { label: s.stats && s.stats.refresh_mode === 'check' ? 'Check updates' : 'Re-scrape', handler: refresh },
    });
  }
  if (s.health && s.health.failing > 0) {
    list.push({
      tone: 'warn',
      label: s.health.failing + ' failing',
      text: plural(s.health.failing, 'source') + ' stopped returning headlines, so parts of the feed are missing.',
      action: { label: 'Review sources', handler: () => selectView('sources') },
    });
  }
  return list;
}

/* == Theme ============================================================== */

const THEMES: Theme[] = ['light', 'dark'];

// No usable stored choice opens in whichever theme the machine asks for.
// The button owns it from then on.
export function storedTheme(): Theme {
  const stored = readPref(KEYS.theme, '');
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

// `sync` renders before returning: the view transition snapshots the page
// as soon as its callback returns, so the new theme must be painted by then.
export function applyTheme(preference: Theme, sync = false): void {
  const resolved: Theme = preference === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = resolved;
  writePref(KEYS.theme, resolved);
  (sync ? commit : setState)({ theme: resolved });
}

export function nextTheme(theme: Theme): Theme {
  return THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
}

// The swap, wrapped in a circular wipe out of the control that caused it.
// Only the click animates: the initial paint has no origin to open from.
export function switchTheme(origin: HTMLElement): void {
  const preference = nextTheme(getState().theme);
  if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    applyTheme(preference);
    return;
  }
  const root = document.documentElement;
  const box = origin.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  root.style.setProperty('--theme-x', x + 'px');
  root.style.setProperty('--theme-y', y + 'px');
  // Reach the furthest corner, or the circle stops short of the page.
  root.style.setProperty('--theme-r', Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  ) + 'px');
  root.dataset.themeSwitching = 'true';
  const clear = () => { delete root.dataset.themeSwitching; };
  document.startViewTransition(() => applyTheme(preference, true)).finished.then(clear, clear);
}

/* == URL, views and filters ============================================= */

function readParam(name: string): string | null {
  try {
    return new URLSearchParams(window.location.search).get(name);
  } catch {
    return null;
  }
}

function syncUrl(): void {
  // The lab's pages keep their own URL: their state is a sandbox.
  if (isSandbox()) return;
  const s = getState();
  try {
    const params = new URLSearchParams();
    params.set('view', s.view);
    if (s.source) params.set('source', s.source);
    if (s.categories.length) params.set('category', s.categories.join(','));
    if (s.minScore) params.set('min_score', String(s.minScore));
    history.replaceState(null, '', window.location.pathname + '?' + params);
  } catch { /* the URL just stays put */ }
}

// Anything that changes which headlines qualify puts the feed back on its
// first page: a reader who has just narrowed the list did not ask to stay
// eight pages deep in the one they narrowed away.
const firstPage = { limit: FEED_PAGE };

export function selectScore(score: number): void {
  const floor = SCORE_FLOORS.indexOf(score) === -1 ? 0 : score;
  setState({ minScore: floor, ...firstPage });
  writePref(KEYS.minScore, String(floor));
  syncUrl();
}

export function selectView(input: string): void {
  let view = (VIEW_ALIASES[input] || input) as View;
  if (VIEWS.indexOf(view) === -1) view = 'today';
  setState({ view, expandedId: null, ...firstPage });
  writePref(KEYS.view, view);
  syncUrl();
}

export function setFilter(kind: 'source' | 'category', value: string): void {
  if (kind === 'source') {
    setState((s) => ({ source: s.source === value ? '' : value }));
  } else {
    setState((s) => ({
      categories: s.categories.indexOf(value) === -1
        ? [...s.categories, value]
        : s.categories.filter((name) => name !== value),
    }));
  }
  setState(firstPage);
  syncUrl();
}

export function dropFilter(kind: 'all' | 'query' | 'score' | 'source' | 'category', value?: string): void {
  if (kind === 'all') {
    setState({ source: '', categories: [], query: '', searchText: '' });
    selectScore(0);
  }
  if (kind === 'query') setState({ query: '', searchText: '' });
  if (kind === 'score') selectScore(0);
  if (kind === 'source') setState({ source: '' });
  if (kind === 'category') {
    setState((s) => ({ categories: value ? s.categories.filter((name) => name !== value) : [] }));
  }
  setState(firstPage);
  syncUrl();
}

let searchTimer: ReturnType<typeof setTimeout> | undefined;

export function typeSearch(text: string): void {
  setState({ searchText: text });
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => setState({ query: getState().searchText, ...firstPage }), 120);
}

export function clearSearch(): void {
  clearTimeout(searchTimer);
  setState({ searchText: '', query: '', ...firstPage });
}

/* == Keyboard ============================================================ */

function isTyping(target: EventTarget | null): boolean {
  const node = target as HTMLElement | null;
  return Boolean(node && (node.tagName === 'INPUT' || node.tagName === 'TEXTAREA' ||
    node.tagName === 'SELECT' || node.isContentEditable));
}

export function openHelp(): void {
  setState({ helpOpen: true });
}

function focusTopicsButton(): void {
  document.getElementById('topicsBtn')?.focus();
}

export function onKeydown(event: KeyboardEvent): void {
  const s = getState();
  // A modal dialog handles its own Escape; stepping on it here would also
  // collapse the row behind the dialog.
  if (s.sources.open || s.helpOpen) return;

  if (event.key === 'Escape') {
    if (s.menuOpen) { setState({ menuOpen: false }); return; }
    if (s.topicsOpen) { commit({ topicsOpen: false }); focusTopicsButton(); return; }
    if (s.statusOpen) { commit({ statusOpen: false }); document.getElementById('statusChip')?.focus(); return; }
    const search = document.getElementById('search');
    if (document.activeElement === search) {
      clearSearch();
      search?.blur();
    } else if (s.expandedId) {
      collapse();
    }
    return;
  }

  if (isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
  // Letters typed in an open menu or the Topics panel are theirs.
  if ((event.target as Element | null)?.closest?.('[role="menu"], .hs-topics__panel')) return;

  const article = articleById(s.selectedId);

  switch (event.key) {
    case 'j': event.preventDefault(); moveSelection(1); break;
    case 'k': event.preventDefault(); moveSelection(-1); break;
    case 'o':
    case 'Enter':
      if (article) { event.preventDefault(); openArticle(article, true); }
      break;
    case ' ':
      if (article) { event.preventDefault(); toggleExpanded(article.id); }
      break;
    case 'm':
      if (article) { event.preventDefault(); readFromRow(article); }
      break;
    case 'x':
      if (article) { event.preventDefault(); handleHide(article); }
      break;
    case '/': {
      event.preventDefault();
      const search = document.getElementById('search') as HTMLInputElement | null;
      search?.focus();
      search?.select();
      break;
    }
    case '?':
      event.preventDefault();
      openHelp();
      break;
    case '1': selectView('today'); break;
    case '2': selectView('latest'); break;
    case '3': selectView('topics'); break;
    case '4': selectView('sources'); break;
    default: break;
  }
}

/* == Boot ================================================================ */

export function initialPreferences(): { theme: Theme; read: string[]; hidden: string[]; pinned: string[] } {
  const list = (key: string) => {
    const value = readJson<unknown>(key, []);
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  };
  return { theme: storedTheme(), read: list(KEYS.read), hidden: list(KEYS.hidden), pinned: list(KEYS.pinned) };
}

export function boot(): () => void {
  applyTheme(storedTheme());

  // Read every stored and linked preference before applying any of them:
  // each selector rewrites the URL, which would clobber the others.
  const start = {
    view: readParam('view') || readPref(KEYS.view, 'today'),
    score: Number(readParam('min_score') || readPref(KEYS.minScore, '0')) || 0,
    source: readParam('source') || '',
    // Several topics travel as one comma-separated list; no topic name has a comma.
    categories: (readParam('category') || '').split(',').map((name) => name.trim()).filter(Boolean),
  };
  setState({ source: start.source, categories: start.categories });
  selectView(start.view);
  selectScore(start.score);

  const onVisibility = () => {
    if (document.hidden) {
      stampVisit();
    } else {
      load({ silent: true }).catch(() => {});
      scheduleSourceToolPoll();
    }
  };
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', stampVisit);

  load().catch(() => {});

  const poll = setInterval(() => {
    if (!document.hidden) load({ silent: true }).catch(() => {});
  }, POLL_MS);
  const clock = setInterval(() => {
    if (getState().status === 'ready') setState({ clock: Date.now() });
  }, 20000);

  return () => {
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', stampVisit);
    clearInterval(poll);
    clearInterval(clock);
  };
}

