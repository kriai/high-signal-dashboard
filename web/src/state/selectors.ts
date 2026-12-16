// What the page derives from the store, computed once per change.
import { CATEGORY_ORDER, categoryOf } from '@/lib/categories';
import {
  TOPIC_FRESH_DAYS, freshFirst, groupBy, isPagedView, topicCounts, visibleArticles, type Filters, type Visible,
} from '@/lib/corpus';
import { parseDate } from '@/lib/format';
import { KEYS, readPref, readSession, writeSession } from '@/lib/storage';
import type { Article } from '@/lib/types';
import type { AppState } from './store';

// Remembers the last result for each selector, keyed by the identity of the
// state it read: a render that changed nothing they read reuses it.
function memo<T>(inputs: (s: AppState) => unknown[], compute: (s: AppState) => T): (s: AppState) => T {
  let lastInputs: unknown[] | null = null;
  let lastValue: T;
  return (s) => {
    const next = inputs(s);
    if (lastInputs && next.length === lastInputs.length && next.every((value, i) => value === lastInputs![i])) {
      return lastValue;
    }
    lastInputs = next;
    lastValue = compute(s);
    return lastValue;
  };
}

export const selectFilters = memo(
  (s) => [s.hiddenSet, s.minScore, s.source, s.categories],
  (s): Filters => ({ hidden: s.hiddenSet, minScore: s.minScore, source: s.source, categories: s.categories }),
);

export const selectVisible = memo(
  (s) => [s.articles, selectFilters(s), s.query, s.view],
  (s): Visible => visibleArticles(s.articles, selectFilters(s), s.query, s.view),
);

export const selectTopicCounts = memo(
  (s) => [s.articles, selectFilters(s), s.query],
  (s) => topicCounts(s.articles, selectFilters(s), s.query),
);

export const selectCorpusTotal = memo(
  (s) => [s.articles, s.hiddenSet],
  (s) => s.articles.filter((a) => !s.hiddenSet.has(a.id)).length,
);

// What is actually on the page right now. Today and Latest page themselves,
// so "copy visible links" and "mark everything shown as read" mean the rows
// the reader can see, not the whole filtered corpus behind them.
export function renderedArticles(s: AppState): Article[] {
  const articles = selectVisible(s).articles;
  return isPagedView(s.view) ? articles.slice(0, s.limit) : articles;
}

export interface Pill { kind: 'query' | 'score' | 'source' | 'category'; label: string; value?: string }

export function activeFilters(s: AppState): Pill[] {
  const pills: Pill[] = [];
  if (s.query.trim()) pills.push({ kind: 'query', label: '“' + s.query.trim() + '”' });
  if (s.minScore) pills.push({ kind: 'score', label: 'score ' + s.minScore + '+' });
  if (s.source) pills.push({ kind: 'source', label: s.source });
  s.categories.forEach((name) => pills.push({ kind: 'category', label: name, value: name }));
  return pills;
}

export function isFiltered(s: AppState): boolean {
  return activeFilters(s).length > 0;
}

// The pills speak for the filters that have no control of their own. The
// signal floor is switched on in plain sight beside the tabs, and the search
// box shows its own query, so a pill for either is the same state said twice.
export const selectPills = memo(
  (s) => [s.query, s.minScore, s.source, s.categories],
  (s) => activeFilters(s).filter((pill) => pill.kind !== 'score' && pill.kind !== 'query'),
);

/* -- What is new since the last visit ----------------------------------
   A headline is NEW when High Signal first saw it after the reader's
   previous visit. The visit is stamped when the page is hidden or closed,
   and the baseline it is compared against is pinned for the life of the
   tab, so reloading mid-read does not wipe the tags the reader came back
   for. A first visit has no baseline, so nothing is NEW. */
// Read on first use, not at import, so a sandboxed page (the lab) has
// switched its storage over before this looks.
let previousVisit: Date | null | undefined;

function visitBaseline(): Date | null {
  if (previousVisit !== undefined) return previousVisit;
  let pinned = readSession(KEYS.visitBaseline);
  if (pinned === null) {
    pinned = readPref(KEYS.lastVisit, '');
    writeSession(KEYS.visitBaseline, pinned);
  }
  previousVisit = parseDate(pinned);
  return previousVisit;
}

export function isNew(article: Article, readSet: Set<string>): boolean {
  const baseline = visitBaseline();
  if (!baseline || readSet.has(article.id)) return false;
  const seen = parseDate(article.first_seen) || parseDate(article.timestamp);
  return Boolean(seen && seen > baseline);
}

// The Topics page: every topic a section, in the taxonomy's editorial
// order; pinning promotes a topic within it rather than reshuffling
// everything around it. Each topic leads with its past week.
export const selectTopicGroups = memo(
  (s) => [selectVisible(s), s.pinnedSet],
  (s) => {
    const topics = groupBy(selectVisible(s).articles, categoryOf);
    topics.forEach((group) => { group.articles = freshFirst(group.articles, TOPIC_FRESH_DAYS); });
    topics.sort((a, b) => {
      const ai = CATEGORY_ORDER.indexOf(a.name);
      const bi = CATEGORY_ORDER.indexOf(b.name);
      return (ai < 0 ? CATEGORY_ORDER.length : ai) - (bi < 0 ? CATEGORY_ORDER.length : bi) || a.name.localeCompare(b.name);
    });
    return topics.filter((g) => s.pinnedSet.has(g.name)).concat(topics.filter((g) => !s.pinnedSet.has(g.name)));
  },
);

// Sources: alphabetical, because a board is scanned by name, not by size.
export const selectSourceGroups = memo(
  (s) => [selectVisible(s), s.health],
  (s) => {
    const sources = groupBy(selectVisible(s).articles, (a) => a.source);
    sources.sort((a, b) => a.name.localeCompare(b.name));
    if (s.health) {
      const byName: Record<string, string> = {};
      s.health.sources.forEach((row) => { byName[row.name] = row.state; });
      sources.forEach((group) => { group.health = byName[group.name] ?? null; });
    }
    return sources;
  },
);
