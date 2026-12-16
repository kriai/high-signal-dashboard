// Words and numbers for the page: ages, days, plurals, safe links.
import type { Article } from './types';

export function plural(count: number, noun: string, pluralNoun?: string): string {
  if (count === 1) return count + ' ' + noun;
  return count + ' ' + (pluralNoun || noun + 's');
}

export function parseDate(value: unknown): Date | null {
  if (!value) return null;
  const date = new Date(value as string);
  return isNaN(date.getTime()) ? null : date;
}

export function shortAge(ms: number): string {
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

export function relativePast(date: Date | null): string {
  if (!date) return 'never synced';
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return 'updated just now';
  if (minutes < 60) return 'updated ' + plural(minutes, 'min') + ' ago';
  return 'updated ' + plural(Math.round(minutes / 60), 'hr') + ' ago';
}

const DAY_FORMAT: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };

export function formatDay(date: Date): string {
  try {
    return date.toLocaleDateString(undefined, DAY_FORMAT);
  } catch {
    return date.toDateString().slice(4, 10);
  }
}

export interface Age {
  date: Date | null;
  text: string;
  title: string;
  estimated: boolean;
}

// Most scraped pages publish no date, so recency has two meanings and the UI
// must not blur them: a real publish time reads "2h", a first-sighting reads
// "2h" in a muted style with the distinction spelled out on hover.
export function ageOf(article: Article): Age {
  const published = parseDate(article.published);
  if (published) {
    const precise = article.published_precision === 'exact';
    return {
      date: published,
      text: precise ? shortAge(Date.now() - published.getTime()) : formatDay(published),
      title: 'Published ' + published.toLocaleString(),
      estimated: false,
    };
  }

  const seen = parseDate(article.first_seen) || parseDate(article.timestamp);
  if (!seen) return { date: null, text: '', title: '', estimated: true };

  return {
    date: seen,
    text: shortAge(Date.now() - seen.getTime()),
    title: 'This source publishes no date. First seen by High Signal ' + seen.toLocaleString(),
    estimated: true,
  };
}

// Day precision is only useful while the reader still thinks in days. Older
// items collapse to months, which turned a 28-header wall into four.
export function dayBucket(date: Date | null): string {
  if (!date) return 'Undated';
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.floor((startOfToday.getTime() - new Date(
    date.getFullYear(), date.getMonth(), date.getDate()).getTime()) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return 'Earlier this week';

  const options: Intl.DateTimeFormatOptions = date.getFullYear() === now.getFullYear()
    ? { month: 'long' }
    : { month: 'long', year: 'numeric' };
  try {
    return date.toLocaleDateString(undefined, options);
  } catch {
    return formatDay(date);
  }
}

export function shortDate(date: Date): string {
  return date.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

// Today's date and nothing else: the reader's date, not the scrape's.
export function dateline(now: Date): string {
  try {
    return now.toLocaleDateString('en-GB', { weekday: 'long' }) + ', ' +
      now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return now.toDateString();
  }
}

// Titles and links come from third-party pages: only http(s) links leave.
export function safeUrl(value: unknown): string {
  try {
    const parsed = new URL(String(value), window.location.origin);
    return ['http:', 'https:'].indexOf(parsed.protocol) !== -1 ? parsed.href : '#';
  } catch {
    return '#';
  }
}

export function slug(name: string): string {
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'x';
}

// Markup inside a textarea is parsed as text, so this decodes entities
// (&nbsp; &amp; &#8217;) without ever building an element from the input.
let entityDecoder: HTMLTextAreaElement | null = null;

export function decodeEntities(text: string): string {
  entityDecoder ??= document.createElement('textarea');
  entityDecoder.innerHTML = text;
  return entityDecoder.value;
}

// Publisher text that is a bot wall or newsletter boilerplate rather than a
// summary of the story.
const JUNK_SUMMARY = /not a robot|click the box|^welcome to|subscribe now|^curated weekly/i;
// The scraper's own placeholder (scraper.py LEGACY_SUMMARY_PREFIX).
const GENERATED_SUMMARY_PREFIX = 'Headline picked up from ';

// A summary line is shown only when it is the publisher's own words about
// this story: not missing, not the app's placeholder, not a bot wall or a
// newsletter's welcome paragraph.
export function usableSummary(article: Article): string {
  const raw = String(article.summary || '').trim();
  if (!raw || !article.summary_source) return '';
  if (raw.indexOf(GENERATED_SUMMARY_PREFIX) === 0) return '';
  if (raw === article.source + ': ' + article.title) return '';
  const text = decodeEntities(raw).replace(/\s+/g, ' ').trim();
  if (!text || JUNK_SUMMARY.test(text)) return '';
  return text;
}
