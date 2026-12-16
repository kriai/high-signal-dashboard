// The whole corpus is a few hundred headlines, fetched once from
// /api/dashboard; every filter (score floor, text query, source, topics)
// and every grouping and ordering runs here, client-side, which keeps
// switching views and filtering instant.
import { ageOf, parseDate } from './format';
import { UNCATEGORIZED, categoryNames, categoryOf } from './categories';
import type { Article, View } from './types';

// One line splits the corpus: stories at or above it are high signal. It is
// the scorer's own "high" threshold, so the flag on a row and the floor's
// "High signal" button always mean the same stories.
export const HIGH_SIGNAL = 75;
export const SCORE_FLOORS = [0, HIGH_SIGNAL];

// How much of each layout opens unasked. Four headlines is the most a topic
// section can show without the next topic falling off the screen; three is
// the same judgement in a four-column board.
export const TOPIC_PREVIEW = 4;
export const SOURCE_PREVIEW = 3;
export const FEED_PAGE = 30;

// Today is the last three days, ranked by score. The scraper keeps two weeks
// (scraper.py ARTICLE_HORIZON_DAYS), and ranked by score alone a strong
// month-old post outranked this morning's news. A quiet stretch widens the
// window to a week rather than leaving the page thin. A search ignores the
// window: looking for a story is not the same as reading today's.
export const TODAY_DAYS = 3;
export const TODAY_WIDE_DAYS = 7;
const TODAY_MIN = FEED_PAGE;
// Topic cards lead with the past week and fill from older stories after it.
export const TOPIC_FRESH_DAYS = 7;

export function scoreOf(article: Article): number {
  return article.signal_score || 0;
}

export function isPagedView(view: View): boolean {
  return view === 'today' || view === 'latest';
}

export interface Filters {
  hidden: Set<string>;
  minScore: number;
  source: string;
  categories: string[];
}

// The query matches the source name as well as the title, so typing
// "techmeme" narrows the page to one source without leaving the view.
//
// `anyTopic` leaves the topic filter out, for the Topics picker: its counts
// say what each topic would show, not what the current picks already do.
export function passesFilters(article: Article, filters: Filters, query: string, anyTopic: boolean): boolean {
  if (filters.hidden.has(article.id)) return false;
  if (scoreOf(article) < filters.minScore) return false;
  if (filters.source && article.source !== filters.source) return false;
  if (!anyTopic && filters.categories.length && filters.categories.indexOf(categoryOf(article)) === -1) return false;
  if (!query) return true;
  return String(article.title || '').toLowerCase().indexOf(query) !== -1 ||
    String(article.source || '').toLowerCase().indexOf(query) !== -1;
}

// Undated stories count as recent: with neither a publish date nor a first
// sighting there is nothing to age them by.
export function withinDays(article: Article, days: number): boolean {
  const date = ageOf(article).date;
  return !date || Date.now() - date.getTime() <= days * 86400000;
}

export interface Visible {
  articles: Article[];
  /** The window Today is showing; 0 while searching or on another view. */
  todayDays: number;
}

function todayWindow(articles: Article[], query: string): Visible {
  if (query) return { articles, todayDays: 0 };
  let recent: Article[] = [];
  let todayDays = TODAY_DAYS;
  for (const days of [TODAY_DAYS, TODAY_WIDE_DAYS]) {
    todayDays = days;
    recent = articles.filter((article) => withinDays(article, days));
    if (recent.length >= TODAY_MIN) break;
  }
  return { articles: recent, todayDays };
}

export function visibleArticles(corpus: Article[], filters: Filters, rawQuery: string, view: View): Visible {
  const query = rawQuery.trim().toLowerCase();
  const articles = corpus.filter((article) => passesFilters(article, filters, query, false));
  if (view === 'today') return todayWindow(articles, query);
  return { articles: view === 'latest' ? sortArticles(articles, 'recent') : articles, todayDays: 0 };
}

// Stable: both halves keep their score order.
export function freshFirst(articles: Article[], days: number): Article[] {
  const fresh: Article[] = [];
  const older: Article[] = [];
  articles.forEach((article) => (withinDays(article, days) ? fresh : older).push(article));
  return fresh.concat(older);
}

export interface Group { name: string; articles: Article[]; health?: string | null }

// Buckets articles by `key`, biggest bucket first, then alphabetically, with
// the catch-all category pinned last so it never leads the page.
export function groupBy(articles: Article[], key: (article: Article) => string): Group[] {
  const buckets: Record<string, Article[]> = {};
  const names: string[] = [];
  articles.forEach((article) => {
    const name = key(article);
    if (!buckets[name]) {
      buckets[name] = [];
      names.push(name);
    }
    buckets[name].push(article);
  });
  names.sort((a, b) => {
    if (a === UNCATEGORIZED) return 1;
    if (b === UNCATEGORIZED) return -1;
    return buckets[b].length - buckets[a].length || a.localeCompare(b);
  });
  return names.map((name) => ({
    name,
    articles: buckets[name].slice().sort((a, b) => scoreOf(b) - scoreOf(a)),
  }));
}

export function distinct(articles: Article[], key: (article: Article) => string): number {
  return new Set(articles.map(key)).size;
}

function articleSortTime(article: Article): number {
  return (parseDate(article.published) || parseDate(article.first_seen) ||
    parseDate(article.timestamp) || new Date(0)).getTime();
}

export function sortArticles(input: Article[], sort: 'recent' | 'score'): Article[] {
  const articles = input.slice();
  if (sort === 'recent') {
    return articles.sort((a, b) => articleSortTime(b) - articleSortTime(a) || scoreOf(b) - scoreOf(a));
  }
  return articles.sort((a, b) => scoreOf(b) - scoreOf(a) || a.source.localeCompare(b.source));
}

// Latest's Topics picker: counts ignore the topic picks (they say what each
// topic holds) but follow every other filter, search included.
export function topicCounts(corpus: Article[], filters: Filters, rawQuery: string): { name: string; count: number }[] {
  const query = rawQuery.trim().toLowerCase();
  const order = categoryNames();
  const counts: Record<string, number> = {};
  corpus.forEach((article) => {
    if (!passesFilters(article, filters, query, true)) return;
    const name = categoryOf(article);
    counts[name] = (counts[name] || 0) + 1;
  });
  // A picked topic stays in the list even when nothing matches it, so it
  // can still be switched off where it was switched on.
  filters.categories.forEach((name) => { if (!counts[name]) counts[name] = 0; });
  const rank = (name: string) => {
    const i = order.indexOf(name);
    return i === -1 ? order.length : i;
  };
  return Object.keys(counts).map((name) => ({ name, count: counts[name] }))
    .sort((a, b) => b.count - a.count || rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
}

/* -- Why this score ----------------------------------------------------
   A score is built one way: the source sets where it starts (its tier),
   then the headline adds and takes away (scraper.py score_headline). */

export interface ScorePiece {
  kind: 'source' | 'boost' | 'penalty';
  from: number;
  to: number;
  delta: number;
  label: string;
  sub?: string;
}

// The source first, then each boost from where the last one ended, then
// each penalty eating back from the top. Deltas always sum to the score.
export function scorePieces(article: Article): ScorePiece[] {
  const reasons = article.score_reasons || [];
  const pieces: ScorePiece[] = [];
  let at = 0;
  reasons.forEach((reason) => {
    if (reason.kind !== 'source') return;
    const parts = String(reason.label).split(' -- ');
    pieces.push({ kind: 'source', from: 0, to: reason.delta, delta: reason.delta, label: parts[0], sub: parts[1] || '' });
    at = reason.delta;
  });
  reasons.forEach((reason) => {
    if (reason.kind === 'source' || !(reason.delta > 0)) return;
    pieces.push({ kind: 'boost', from: at, to: at + reason.delta, delta: reason.delta, label: reason.label });
    at += reason.delta;
  });
  reasons.forEach((reason) => {
    if (reason.kind === 'source' || !(reason.delta < 0)) return;
    pieces.push({ kind: 'penalty', from: at + reason.delta, to: at, delta: reason.delta, label: reason.label });
    at += reason.delta;
  });
  return pieces;
}
