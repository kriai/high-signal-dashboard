// One /api/dashboard request for every section that sets real stories. The
// stories also go into the (memory-only) reader store, so the component
// sheet's real components read them the way the reader does.
import { useEffect, useState } from 'react';
import { sortArticles } from '@/lib/corpus';
import type { Article, Dashboard } from '@/lib/types';
import { setState } from '@/state/store';

let request: Promise<Dashboard> | null = null;

export function feedPayload(): Promise<Dashboard> {
  request ||= fetch('/api/dashboard', { headers: { accept: 'application/json' } })
    .then((response) => {
      if (!response.ok) throw new Error(String(response.status));
      return response.json() as Promise<Dashboard>;
    })
    .then((payload) => {
      const articles = sortArticles(Array.isArray(payload.articles) ? payload.articles : [], 'score');
      setState({ articles, health: payload.sources || null, stats: payload.stats || null, status: 'ready' });
      return payload;
    });
  return request;
}

export type Feed = { state: 'loading' } | { state: 'ready'; payload: Dashboard } | { state: 'failed' };

export function useFeed(): Feed {
  const [feed, setFeed] = useState<Feed>({ state: 'loading' });
  useEffect(() => {
    let live = true;
    feedPayload().then(
      (payload) => { if (live) setFeed({ state: 'ready', payload }); },
      () => { if (live) setFeed({ state: 'failed' }); },
    );
    return () => { live = false; };
  }, []);
  return feed;
}

export function feedArticles(feed: Feed): Article[] {
  return feed.state === 'ready' && Array.isArray(feed.payload.articles) ? feed.payload.articles : [];
}

export function topStories(articles: Article[]): Article[] {
  return articles.slice().sort((a, b) =>
    (b.signal_score || 0) - (a.signal_score || 0) || a.source.localeCompare(b.source));
}
