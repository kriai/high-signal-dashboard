// The shapes /api/dashboard and the source tools return. Only the fields the
// reader reads are named; the rest pass through untouched.

export type View = 'today' | 'latest' | 'topics' | 'sources';

export interface ScoreReason {
  label: string;
  delta: number;
  kind: 'source' | 'bonus' | 'penalty' | string;
}

export interface Article {
  id: string;
  title: string;
  link: string;
  source: string;
  category?: string | null;
  signal_score?: number;
  score_reasons?: ScoreReason[];
  summary?: string | null;
  summary_source?: string | null;
  summary_error?: string | null;
  published?: string | null;
  published_precision?: string | null;
  first_seen?: string | null;
  timestamp?: string | null;
  also_in?: string[];
  is_stale?: boolean;
  last_fetched_at?: string | null;
}

export interface RefreshJob {
  state: 'idle' | 'running' | 'done' | 'error' | string;
  total?: number;
  done?: number;
  source?: string | null;
  error?: string | null;
  count?: number;
}

export interface Stats {
  thresholds?: { high: number; mid: number };
  last_update?: string | null;
  refresh?: RefreshJob | null;
  refresh_mode?: 'check' | string;
  storage_error?: string | null;
}

export interface SourceRow {
  name: string;
  url: string;
  tier?: string;
  state: 'ok' | 'empty' | 'error' | 'disabled' | 'pending' | string;
  count?: number;
  articles?: number;
  error?: string | null;
  last_success?: string | null;
  http_status?: number | null;
  retained_articles?: number;
  selector?: string | null;
  fallback?: string | null;
  enabled?: boolean;
  id?: string;
  revision?: number;
  category?: string;
  type?: string;
  feed_url?: string | null;
  fetch_strategies?: unknown;
  retention_hours?: number;
  allow_empty?: boolean;
  allowed_hosts?: string[];
  path_prefixes?: string[];
}

export interface Health {
  sources: SourceRow[];
  total: number;
  ok: number;
  failing: number;
  disabled: number;
  states?: Record<string, number>;
}

export interface Dashboard {
  publication_id: string;
  generated_at: string;
  articles: Article[];
  stats: Stats;
  sources: Health;
}

export interface PreviewItem { title: string; signal_score: number }

export interface TestResult {
  error?: string | null;
  http_status?: number | null;
  count?: number;
  duration_ms?: number;
  preview?: PreviewItem[];
}

export interface Candidate {
  type?: string;
  feed_url?: string | null;
  selector?: string | null;
  fallback?: string | null;
  count?: number;
  confidence?: number;
  preview?: { title: string }[];
}

export interface DiscoveryResult {
  error?: string | null;
  http_status?: number | null;
  candidates?: Candidate[];
}

export interface ToolJob {
  id: string;
  state: 'queued' | 'running' | 'completed' | 'failed' | string;
  result?: unknown;
  error?: string | null;
}
