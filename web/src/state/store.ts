// One store for the whole reader. Components read slices of it with
// useApp(selector); actions (actions.ts) are the only writers.
//
// It is a plain external store rather than React state because most of what
// changes it is not a click: polls, a refresh job, a source tool job, timers.
import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import type { Article, Candidate, Health, RefreshJob, SourceRow, Stats, TestResult, View } from '@/lib/types';

export type Status = 'loading' | 'ready' | 'error';
export type Theme = 'light' | 'dark';

export interface Toast {
  id: number;
  kind: 'success' | 'error';
  message: string;
  undo?: () => void;
  leaving?: boolean;
}

/** What one of the sources dialog's result areas shows. */
export type ToolResult =
  | { kind: 'pending'; text: string }
  | { kind: 'fail'; message: string; retry?: { id: string; kind: string } }
  | { kind: 'preview'; result: TestResult }
  | { kind: 'candidates' };

export interface SourceForm {
  name: string;
  url: string;
  tier: string;
  category: string;
  type: string;
  feed_url: string;
  selector: string;
  fallback: string;
}

export const EMPTY_FORM: SourceForm = {
  name: '', url: '', tier: 'medium', category: 'Security', type: 'static', feed_url: '', selector: '', fallback: '',
};

export interface SourcesState {
  open: boolean;
  focusName: string | null;
  /** Bumped whenever the list is drawn afresh, to bring the focused row into view. */
  drawn: number;
  token: string;
  adminStatus: string;
  adminSources: Record<string, SourceRow>;
  listError: boolean;
  /** Result areas: 'discovery', 'preview', or 'row:<source name>'. */
  results: Record<string, ToolResult | undefined>;
  /** Buttons waiting on a request: 'discover', 'test', 'row:<source name>'. */
  busy: Record<string, boolean>;
  retrying: Record<string, boolean>;
  candidates: Candidate[];
  selected: number;
  form: SourceForm;
  addOpen: boolean;
}

export interface AppState {
  articles: Article[];
  /** Fetched but withheld so the list never jumps; shown by the new pill. */
  pending: Article[] | null;
  pendingCount: number;
  stats: Stats | null;
  health: Health | null;
  thresholds: { high: number; mid: number };
  view: View;
  minScore: number;
  /** What the search box shows. */
  searchText: string;
  /** What filters the page: the search box, 120 ms behind. */
  query: string;
  source: string;
  /** Picked topics, in the order they were picked; any of them passes. */
  categories: string[];
  status: Status;
  pollFailures: number;
  lastSync: Date | null;
  selectedId: string | null;
  expandedId: string | null;
  // Which topic sections and source cards the reader has opened past their
  // preview. Names, not indexes, so a rescrape cannot expand the wrong one.
  openTopics: Record<string, true>;
  openSources: Record<string, true>;
  limit: number;
  job: RefreshJob | null;
  offlineSnapshot: boolean;
  read: string[];
  hidden: string[];
  pinned: string[];
  readSet: Set<string>;
  hiddenSet: Set<string>;
  pinnedSet: Set<string>;
  theme: Theme;
  /** Ticks every 20 s while the feed is up, for the dateline and status. */
  clock: number;
  /** The topic section being read (its element id), from the scroll. */
  activeTopic: string | null;
  helpOpen: boolean;
  topicsOpen: boolean;
  menuOpen: boolean;
  statusOpen: boolean;
  toasts: Toast[];
  sources: SourcesState;
}

type Listener = () => void;

const listeners = new Set<Listener>();
let state: AppState;

export function initStore(initial: AppState): void {
  state = initial;
}

export function getState(): AppState {
  return state;
}

export type Patch = Partial<AppState> | ((current: AppState) => Partial<AppState>);

export function setState(patch: Patch): void {
  const next = typeof patch === 'function' ? patch(state) : patch;
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

/** Set, and have React render it before returning, for an action that
    reads or moves the DOM afterwards (focus, scroll, selection). */
export function commit(patch: Patch): void {
  flushSync(() => setState(patch));
}

export function setSources(patch: Partial<SourcesState> | ((current: SourcesState) => Partial<SourcesState>)): void {
  setState((s) => ({ sources: { ...s.sources, ...(typeof patch === 'function' ? patch(s.sources) : patch) } }));
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useApp<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state), () => selector(state));
}

