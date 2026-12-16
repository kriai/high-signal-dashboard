// The sources dialog: source health, owner (admin) access, adding, testing,
// switching and removing sources, and the source tool jobs that do the
// fetching on GitHub Actions when the site runs on Cloudflare.
//
// Results land in named areas rather than DOM nodes: 'discovery' (Find
// options), 'preview' (Test selected) and 'row:<name>' (a row's test).
import { fetchJson, postJson, setAdminToken, type ApiError } from '@/lib/api';
import { KEYS, readJson, writeJson } from '@/lib/storage';
import type { Candidate, DiscoveryResult, Health, SourceRow, TestResult, ToolJob } from '@/lib/types';
import { applyHealth, toast } from './actions';
import { EMPTY_FORM, getState, setSources, type AppState, type SourceForm, type ToolResult } from './store';

export const PUBLIC_ADMIN_STATUS =
  'Public source health is visible. Owner actions require the token for this session.';

export function hostedSourceMode(s: AppState = getState()): boolean {
  return Boolean(s.stats && s.stats.refresh_mode === 'check');
}

let adminToken = '';

export function canManageSources(s: AppState = getState()): boolean {
  return !hostedSourceMode(s) || Boolean(adminToken);
}

function setResult(key: string, result: ToolResult | undefined): void {
  setSources((src) => ({ results: { ...src.results, [key]: result } }));
}

function setBusy(key: string, busy: boolean): void {
  setSources((src) => ({ busy: { ...src.busy, [key]: busy } }));
}

export function rowKey(name: string): string {
  return 'row:' + name;
}

/* -- The list ----------------------------------------------------------- */

export function openSources(focusName?: string): void {
  setSources({ open: true });
  drawSourceList(focusName);
  if (adminToken && hostedSourceMode()) loadAdminSources().catch(() => {});
}

export function closeSources(): void {
  setSources({ open: false });
}

// The list follows the health the page already has; without any yet, it
// asks for it. Drawing it names the row to bring into view, if any.
export function drawSourceList(focusName?: string): void {
  setSources((src) => ({ focusName: focusName ?? null, drawn: src.drawn + 1, listError: false }));
  if (getState().health) return;
  fetchJson<Health>('/api/sources').then((health) => {
    applyHealth(health);
    drawSourceList(focusName);
  }).catch(() => {
    setSources({ listError: true });
  });
}

function mergeAuthoritativeSources(configs: SourceRow[]): void {
  const previous: Record<string, SourceRow> = {};
  (getState().health?.sources || []).forEach((row) => { previous[row.name] = row; });
  const adminSources: Record<string, SourceRow> = {};
  const rows = configs.map((config) => {
    adminSources[config.name] = config;
    return Object.assign({
      state: config.enabled === false ? 'disabled' : 'pending',
      count: 0, articles: 0, error: null, last_success: null,
    }, previous[config.name] || {}, config) as SourceRow;
  });
  const states: Record<string, number> = {};
  rows.forEach((row) => { states[row.state] = (states[row.state] || 0) + 1; });
  setSources({ adminSources });
  applyHealth({
    sources: rows, total: rows.length, ok: states.ok || 0,
    failing: (states.error || 0) + (states.empty || 0),
    disabled: states.disabled || 0, states,
  });
}

function loadAdminSources(): Promise<void> {
  if (!adminToken || !hostedSourceMode()) return Promise.resolve();
  setSources({ adminStatus: 'Checking owner access…' });
  return fetchJson<{ sources?: SourceRow[] }>('/api/admin/sources', { admin: true }).then((result) => {
    mergeAuthoritativeSources(result.sources || []);
    setSources({ adminStatus: 'Owner access active for this tab. The token is not stored.' });
    drawSourceList();
    resumeStoredSourceToolJob();
  }).catch((error: ApiError) => {
    setSources({
      adminSources: {},
      adminStatus: error.status === 401 ? 'That owner token was not accepted.' : (error.message || 'Owner access failed.'),
    });
    drawSourceList();
    throw error;
  });
}

let tokenTimer: ReturnType<typeof setTimeout> | undefined;

export function typeToken(value: string): void {
  setSources({ token: value });
  clearTimeout(tokenTimer);
  tokenTimer = setTimeout(() => {
    adminToken = value.trim();
    setAdminToken(adminToken);
    setSources({ adminSources: {} });
    if (!adminToken) {
      setSources({
        adminStatus: hostedSourceMode() ? PUBLIC_ADMIN_STATUS : 'Local source controls do not require an owner token.',
      });
      drawSourceList();
      return;
    }
    loadAdminSources().catch(() => {});
  }, 250);
}

function sourceConfig(name: string): SourceRow | null {
  const s = getState();
  if (s.sources.adminSources[name]) return s.sources.adminSources[name];
  return s.health?.sources.find((item) => item.name === name) || null;
}

function reloadHealth(): Promise<unknown> {
  return hostedSourceMode() ? loadAdminSources() : fetchJson<Health>('/api/sources').then(applyHealth);
}

/* -- Results ------------------------------------------------------------ */

function failText(error: string | null | undefined, httpStatus?: number | null): string {
  return String(error) + (httpStatus ? ' (HTTP ' + httpStatus + ')' : '');
}

function renderPreview(key: string, result: TestResult): void {
  if (result.error && !result.count) {
    setResult(key, { kind: 'fail', message: failText(result.error, result.http_status) });
    return;
  }
  setResult(key, { kind: 'preview', result });
}

export function candidateLabel(candidate: Candidate): string {
  if (candidate.type === 'rss') return 'RSS feed';
  return candidate.selector || 'CSS selector';
}

export function candidateDetail(candidate: Candidate): string {
  if (candidate.type === 'rss') return candidate.feed_url || '';
  return candidate.selector + (candidate.fallback ? ' | fallback ' + candidate.fallback : '');
}

function renderDiscovery(result: DiscoveryResult): void {
  const candidates = result.candidates || [];
  const selected = candidates.length ? 0 : -1;
  setSources({ candidates, selected });
  if (result.error && !candidates.length) {
    setResult('discovery', { kind: 'fail', message: failText(result.error, result.http_status) });
    return;
  }
  if (!candidates.length) {
    setResult('discovery', { kind: 'fail', message: 'No working options found.' });
    return;
  }
  setResult('discovery', { kind: 'candidates' });
  applyCandidate(candidates[selected], true);
}

function setForm(patch: Partial<SourceForm>): void {
  setSources((src) => ({ form: { ...src.form, ...patch } }));
}

function applyCandidate(candidate: Candidate | undefined, quiet: boolean): void {
  if (!candidate) return;
  setForm({
    type: candidate.type || 'static',
    feed_url: candidate.feed_url || '',
    selector: candidate.selector || '',
    fallback: candidate.fallback || '',
  });
  if (!quiet) toast('success', candidateLabel(candidate) + ' selected');
}

export function pickCandidate(index: number): void {
  setSources({ selected: index });
  applyCandidate(getState().sources.candidates[index], false);
}

function resetDiscovery(): void {
  setSources({ candidates: [], selected: -1 });
  setResult('discovery', undefined);
  setForm({ type: 'static', feed_url: '' });
}

/* -- The add-source form ------------------------------------------------ */

export function editForm(field: keyof SourceForm, value: string): void {
  setForm({ [field]: value });
  if (field === 'url') {
    resetDiscovery();
    setResult('preview', undefined);
  }
  if (field === 'selector' || field === 'fallback') setForm({ type: 'static', feed_url: '' });
}

export function setAddOpen(open: boolean): void {
  setSources({ addOpen: open });
}

function formPayload(): Record<string, string> {
  const form = getState().sources.form;
  const payload: Record<string, string> = {};
  (['name', 'url', 'selector', 'fallback', 'tier', 'category', 'type', 'feed_url'] as const).forEach((key) => {
    payload[key] = (form[key] || '').toString().trim();
  });
  return payload;
}

export function discoverFromForm(): void {
  const payload = formPayload();
  if (!payload.url) {
    toast('error', 'Add a URL first.');
    return;
  }
  if (hostedSourceMode()) {
    submitSourceToolJob('discover', payload, 'discovery', 'discover', renderDiscovery).catch(() => {});
    return;
  }
  setBusy('discover', true);
  setResult('discovery', { kind: 'pending', text: 'Finding options…' });
  postJson<DiscoveryResult>('/api/sources/discover', payload)
    .then(renderDiscovery)
    .catch((error: Error) => renderDiscovery({ error: error.message, candidates: [] }))
    .finally(() => setBusy('discover', false));
}

function testSource(payload: Record<string, unknown>, target: string, button: string): void {
  if (hostedSourceMode()) {
    submitSourceToolJob('test', payload, target, button, (result) => renderPreview(target, result as TestResult)).catch(() => {});
    return;
  }
  setBusy(button, true);
  setResult(target, { kind: 'pending', text: 'Fetching…' });
  postJson<TestResult>('/api/sources/test', payload)
    .then((result) => renderPreview(target, result))
    .catch((error: Error) => renderPreview(target, { error: error.message, count: 0 }))
    .finally(() => setBusy(button, false));
}

export function testFromForm(): void {
  const payload = formPayload();
  if (!payload.url) {
    toast('error', 'Add a URL first.');
    return;
  }
  testSource(payload, 'preview', 'test');
}

export function submitSource(): void {
  const payload = formPayload();
  if (!canManageSources()) {
    toast('error', 'Enter the owner token first.');
    return;
  }
  postJson(hostedSourceMode() ? '/api/admin/sources' : '/api/sources', payload, { admin: hostedSourceMode() })
    .then(() => {
      setSources({ form: EMPTY_FORM, addOpen: false });
      resetDiscovery();
      setResult('preview', undefined);
      return reloadHealth();
    })
    .then(() => {
      drawSourceList(payload.name);
      toast('success', payload.name + ' added — it will appear after the next scrape');
    })
    .catch((error: Error) => toast('error', error.message));
}

/* -- A row's own buttons ------------------------------------------------ */

export function sourceAction(act: 'test' | 'toggle' | 'delete', name: string): void {
  const config = sourceConfig(name);
  if (!config) return;
  if (!canManageSources()) {
    toast('error', 'Enter the owner token first.');
    return;
  }
  const hosted = hostedSourceMode();

  if (act === 'test') {
    testSource({
      name, url: config.url, selector: config.selector,
      fallback: config.fallback, tier: config.tier, category: config.category,
      type: config.type, feed_url: config.feed_url,
      fetch_strategies: config.fetch_strategies,
      retention_hours: config.retention_hours,
      allow_empty: config.allow_empty,
      allowed_hosts: config.allowed_hosts,
      path_prefixes: config.path_prefixes,
    }, rowKey(name), rowKey(name));
    return;
  }

  if (act === 'toggle') {
    const row = getState().health?.sources.find((item) => item.name === name);
    const enable = !(row && row.enabled);
    const url = hosted ? '/api/admin/sources/' + encodeURIComponent(config.id || '') : '/api/sources/' + encodeURIComponent(name);
    postJson(url, hosted ? { revision: config.revision, changes: { enabled: enable } } : { enabled: enable },
      { admin: hosted, method: 'PATCH' })
      .then(reloadHealth)
      .then(() => {
        drawSourceList(name);
        toast('success', name + (enable ? ' enabled' : ' disabled'));
      })
      .catch((error: Error) => toast('error', error.message));
    return;
  }

  if (!window.confirm('Remove "' + name + '" from shared sources?')) return;
  const url = hosted ? '/api/admin/sources/' + encodeURIComponent(config.id || '') : '/api/sources/' + encodeURIComponent(name);
  fetchJson(url, {
    admin: hosted, method: 'DELETE',
    headers: hosted ? { 'Content-Type': 'application/json' } : {},
    body: hosted ? JSON.stringify({ revision: config.revision }) : undefined,
  })
    .then(reloadHealth)
    .then(() => {
      drawSourceList();
      toast('success', name + ' removed');
    })
    .catch((error: Error) => toast('error', error.message));
}

/* -- Source tool jobs ---------------------------------------------------
   On Cloudflare the fetching runs on GitHub Actions: the dialog queues a
   job and polls it, backing off from 1.5 s to 10 s, and stops while the tab
   is hidden. The job's id is kept so a reload picks the wait back up. */

interface ActiveJob {
  id: string;
  kind: string;
  target: string;
  button: string | null;
  onComplete: (result: unknown) => void;
  delay: number;
  sourceName: string;
}

let activeJob: ActiveJob | null = null;
let pollTimer: ReturnType<typeof setTimeout> | null = null;

function completer(kind: string, target: string): (result: unknown) => void {
  return kind === 'discover'
    ? (result) => renderDiscovery(result as DiscoveryResult)
    : (result) => renderPreview(target, result as TestResult);
}

function submitSourceToolJob(kind: string, payload: Record<string, unknown>, target: string, button: string,
  onComplete: (result: never) => void): Promise<ToolJob | null> {
  if (!adminToken) {
    toast('error', 'Enter the owner token first.');
    return Promise.reject(new Error('Owner token required'));
  }
  setBusy(button, true);
  setResult(target, { kind: 'pending', text: 'Queueing with GitHub Actions…' });
  return postJson<ToolJob>('/api/admin/jobs', { kind, payload }, { admin: true }).then((job) => {
    const sourceName = target.startsWith('row:') ? String(payload.name || '') : '';
    activeJob = { id: job.id, kind, target, button, onComplete: onComplete as (result: unknown) => void, delay: 1500, sourceName };
    writeJson(KEYS.sourceToolJob, { id: job.id, kind, sourceName });
    renderSourceToolPending(target, job);
    scheduleSourceToolPoll();
    return job;
  }).catch((error: ApiError) => {
    const failedId = error.body && (error.body.id as string | undefined);
    setResult(target, { kind: 'fail', message: error.message, retry: failedId ? { id: failedId, kind } : undefined });
    return null;
  }).finally(() => {
    if (!activeJob || activeJob.button !== button) setBusy(button, false);
  });
}

function renderSourceToolPending(target: string, job: { state: string }): void {
  setResult(target, {
    kind: 'pending',
    text: job.state === 'running' ? 'Testing source…' : 'Queued. GitHub Actions may take a few minutes to start…',
  });
}

export function scheduleSourceToolPoll(): void {
  if (!activeJob || pollTimer || document.hidden) return;
  pollTimer = setTimeout(pollSourceToolJob, activeJob.delay || 1500);
}

function pollSourceToolJob(): void {
  pollTimer = null;
  const active = activeJob;
  if (!active || document.hidden || !adminToken) return;
  fetchJson<ToolJob>('/api/admin/jobs/' + encodeURIComponent(active.id), { admin: true })
    .then((job) => {
      if (!activeJob || activeJob.id !== job.id) return;
      if (job.state === 'queued' || job.state === 'running') {
        renderSourceToolPending(active.target, job);
        active.delay = Math.min((active.delay || 1500) * 1.7, 10000);
        scheduleSourceToolPoll();
        return;
      }
      if (active.button) setBusy(active.button, false);
      if (job.state === 'completed' && job.result) {
        active.onComplete(job.result);
        writeJson(KEYS.sourceToolJob, { id: job.id, kind: active.kind, completed: true });
      } else {
        setResult(active.target, {
          kind: 'fail', message: job.error || 'Source tool failed', retry: { id: job.id, kind: active.kind },
        });
        writeJson(KEYS.sourceToolJob, { id: job.id, kind: active.kind, failed: true });
      }
      activeJob = null;
    })
    .catch((error: Error) => {
      setResult(active.target, { kind: 'fail', message: error.message });
      active.delay = Math.min((active.delay || 1500) * 2, 10000);
      scheduleSourceToolPoll();
    });
}

function resumeStoredSourceToolJob(): void {
  if (activeJob || !adminToken) return;
  const saved = readJson<{ id?: string; kind?: string; sourceName?: string; completed?: boolean; failed?: boolean } | null>(
    KEYS.sourceToolJob, null);
  if (!saved || !saved.id || saved.completed || saved.failed) return;
  const kind = saved.kind || 'test';
  const hasRow = Boolean(saved.sourceName && getState().health?.sources.some((row) => row.name === saved.sourceName));
  const target = kind === 'discover' ? 'discovery' : (hasRow ? rowKey(saved.sourceName!) : 'preview');
  const button = kind === 'discover' ? 'discover' : (hasRow ? rowKey(saved.sourceName!) : 'test');
  activeJob = {
    id: saved.id, kind, target, button,
    onComplete: completer(kind, target), delay: 500, sourceName: saved.sourceName || '',
  };
  renderSourceToolPending(target, { state: 'queued' });
  scheduleSourceToolPoll();
}

export function retryJob(id: string, kind: string, target: string): void {
  setSources((src) => ({ retrying: { ...src.retrying, [id]: true } }));
  const sourceName = target.startsWith('row:') ? target.slice(4) : '';
  fetchJson<ToolJob>('/api/admin/jobs/' + encodeURIComponent(id) + '/retry', { admin: true, method: 'POST' })
    .then((job) => {
      activeJob = { id: job.id, kind, target, button: null, onComplete: completer(kind, target), delay: 1500, sourceName };
      writeJson(KEYS.sourceToolJob, { id: job.id, kind, sourceName });
      renderSourceToolPending(target, job);
      scheduleSourceToolPoll();
    })
    .catch((error: Error) => {
      toast('error', error.message);
      setSources((src) => ({ retrying: { ...src.retrying, [id]: false } }));
    });
}
