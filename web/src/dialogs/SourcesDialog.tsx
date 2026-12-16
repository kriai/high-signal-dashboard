// The sources dialog: every configured source with its health, owner
// access, and the tools to add, test, switch off and remove sources.
import { useEffect, useRef } from 'react';
import { Icon } from '@/components/Icon';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { KNOWN_CATEGORIES } from '@/lib/categories';
import { parseDate, plural, relativePast, safeUrl } from '@/lib/format';
import type { SourceRow } from '@/lib/types';
import { Orb } from '@/gfx/pictures';
import { refresh } from '@/state/actions';
import {
  candidateDetail, candidateLabel, canManageSources, closeSources, discoverFromForm, editForm, pickCandidate,
  retryJob, rowKey, setAddOpen, sourceAction, submitSource, testFromForm, typeToken,
} from '@/state/sources';
import { useApp, type ToolResult } from '@/state/store';
import { healthLabel } from '@/views/Reading';

function scoreTone(score: number, thresholds: { high: number; mid: number }): string {
  if (score >= thresholds.high) return 'jade';
  if (score >= thresholds.mid) return 'amber';
  return 'red';
}

function Result({ result, target }: { result: ToolResult | undefined; target: string }) {
  const thresholds = useApp((s) => s.thresholds);
  const retrying = useApp((s) => s.sources.retrying);
  const candidates = useApp((s) => s.sources.candidates);
  const selected = useApp((s) => s.sources.selected);
  if (!result) return null;

  if (result.kind === 'pending') {
    return <p className="hs-preview__pending"><Orb size={20} />{result.text}</p>;
  }
  if (result.kind === 'fail') {
    const retry = result.retry;
    return (
      <>
        <p className="hs-preview__fail"><Icon id="ui-alert" />{result.message}</p>
        {retry && (
          <button type="button" className="hs-btn hs-btn--sm hs-cut-sm" data-job-retry={retry.id} data-job-kind={retry.kind}
            disabled={Boolean(retrying[retry.id])} onClick={() => retryJob(retry.id, retry.kind, target)}>Retry job</button>
        )}
      </>
    );
  }
  if (result.kind === 'preview') {
    const { count = 0, duration_ms = 0, preview = [] } = result.result;
    return (
      <>
        <p className="hs-preview__ok"><Icon id="ui-read" />
          {plural(count, 'headline') + ' matched in ' + Math.round(duration_ms / 100) / 10 + 's'}</p>
        <ul className="hs-preview__list">
          {preview.map((item, i) => (
            <li key={i}>
              <span className={'hs-preview__score hs-preview__score--' + scoreTone(item.signal_score, thresholds)}>{item.signal_score}</span>
              <span>{item.title}</span>
            </li>
          ))}
        </ul>
      </>
    );
  }
  return (
    <>
      <div className="hs-discovery__head"><span>{plural(candidates.length, 'option') + ' found'}</span></div>
      <div className="hs-candidate-list">
        {candidates.map((candidate, index) => (
          <section key={index} className={'hs-candidate hs-cut-sm' + (index === selected ? ' hs-candidate--selected' : '')}
            data-candidate={index}>
            <div className="hs-candidate__top">
              <div className="hs-candidate__title">
                <strong>{candidateLabel(candidate)}</strong>
                <span>{(candidate.count || 0) + ' headlines · ' + (candidate.confidence || 0) + '% confidence'}</span>
              </div>
              <button type="button" className="hs-btn hs-btn--sm hs-cut-sm" data-candidate-pick={index}
                onClick={() => pickCandidate(index)}>{index === selected ? 'Selected' : 'Use'}</button>
            </div>
            <code className="hs-candidate__selector">{candidateDetail(candidate)}</code>
            <ul className="hs-candidate__preview">
              {(candidate.preview || []).slice(0, 5).map((item, i) => <li key={i}><span>{item.title}</span></li>)}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

export function SourceListRow({ row, canManage, focused }: { row: SourceRow; canManage: boolean; focused: boolean }) {
  const key = rowKey(row.name);
  const result = useApp((s) => s.sources.results[key]);
  const busy = useApp((s) => Boolean(s.sources.busy[key]));
  const last = row.last_success
    ? relativePast(parseDate(row.last_success)).replace('updated ', 'ok ')
    : 'never returned a headline';
  const mark = ({ ok: 'st-fresh', error: 'st-broken', empty: 'st-broken' } as Record<string, string>)[row.state] || 'st-stale';
  return (
    <div className={'hs-srow' + (focused ? ' hs-srow--focus' : '')} data-name={row.name} data-state={row.state}>
      <span title={healthLabel(row.state)}><Icon id={mark} className="hs-srow__state" /></span>
      <div className="hs-srow__main">
        <a className="hs-srow__name" href={safeUrl(row.url)} target="_blank" rel="noopener noreferrer">{row.name}</a>
        <span className="hs-srow__meta">
          {(row.tier ?? '') + ' tier · ' + row.count + ' cached · ' + last +
            (row.error ? ' · ' + String(row.error).slice(0, 90) : '') +
            (row.retained_articles ? ' · showing ' + row.retained_articles + ' retained' : '') +
            (row.state === 'empty' ? ' · selector matched nothing' : '')}
        </span>
        {row.selector ? <code className="hs-srow__selector">{row.selector}</code> : null}
      </div>
      <div className="hs-srow__actions">
        <button type="button" className="hs-btn hs-btn--ghost hs-btn--sm hs-btn--icon hs-cut-sm" data-src-act="test"
          disabled={!canManage || busy} title="Test now" aria-label={'Test ' + row.name}
          onClick={() => sourceAction('test', row.name)}><Icon id="ui-play" /></button>
        <button type="button" className="hs-btn hs-btn--ghost hs-btn--sm hs-cut-sm" data-src-act="toggle"
          disabled={!canManage} aria-pressed={row.enabled ? 'true' : 'false'}
          onClick={() => sourceAction('toggle', row.name)}>{row.enabled ? 'On' : 'Off'}</button>
        <button type="button" className="hs-btn hs-btn--ghost hs-btn--sm hs-btn--icon hs-cut-sm" data-src-act="delete"
          disabled={!canManage} title="Remove source" aria-label={'Remove ' + row.name}
          onClick={() => sourceAction('delete', row.name)}><Icon id="ui-trash" /></button>
      </div>
      <div className="hs-srow__result" hidden={!result}><Result result={result} target={key} /></div>
    </div>
  );
}

function SourceList({ canManage }: { canManage: boolean }) {
  const health = useApp((s) => s.health);
  const listError = useApp((s) => s.sources.listError);
  const focusName = useApp((s) => s.sources.focusName);
  const drawn = useApp((s) => s.sources.drawn);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (focusName) list.current?.querySelector('.hs-srow--focus')?.scrollIntoView({ block: 'center' });
  }, [drawn, focusName]);

  return (
    <div className="hs-sourcelist" id="sourceList" ref={list}>
      {health
        ? health.sources.map((row) => (
          <SourceListRow key={row.name} row={row} canManage={canManage} focused={focusName === row.name} />
        ))
        : <p className="hs-dialog__note">{listError ? 'Could not load sources.' : 'Loading…'}</p>}
    </div>
  );
}

function AddSource({ canManage }: { canManage: boolean }) {
  const form = useApp((s) => s.sources.form);
  const open = useApp((s) => s.sources.addOpen);
  const busy = useApp((s) => s.sources.busy);
  const discovery = useApp((s) => s.sources.results.discovery);
  const preview = useApp((s) => s.sources.results.preview);
  return (
    <details className={'hs-addsource' + (canManage ? '' : ' hs-addsource--locked')} id="addSource" open={open}
      onToggle={(event) => setAddOpen(event.currentTarget.open)}>
      <summary className="hs-addsource__summary"><Icon id="ui-plus" />Add a source</summary>

      <form className="hs-addsource__form" id="addSourceForm" onSubmit={(event) => { event.preventDefault(); submitSource(); }}>
        <label className="hs-field">
          <span className="hs-field__label">Name</span>
          <input className="hs-input hs-cut-sm" name="name" required maxLength={80} placeholder="Simon Willison's Weblog"
            value={form.name} onChange={(e) => editForm('name', e.target.value)} />
        </label>
        <label className="hs-field">
          <span className="hs-field__label">URL</span>
          <input className="hs-input hs-cut-sm" name="url" type="url" required placeholder="https://simonwillison.net/"
            value={form.url} onChange={(e) => editForm('url', e.target.value)} />
        </label>
        <label className="hs-field">
          <span className="hs-field__label">Tier</span>
          <select className="hs-input hs-cut-sm" name="tier" value={form.tier} onChange={(e) => editForm('tier', e.target.value)}>
            <option value="high">High — first-party</option>
            <option value="medium">Medium — roundup</option>
            <option value="low">Low — general press</option>
          </select>
        </label>
        <label className="hs-field">
          <span className="hs-field__label">Default category</span>
          <select className="hs-input hs-cut-sm" name="category" id="categorySelect" value={form.category}
            onChange={(e) => editForm('category', e.target.value)}>
            {KNOWN_CATEGORIES.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        <input type="hidden" name="type" id="sourceType" value={form.type} />
        <input type="hidden" name="feed_url" id="sourceFeedUrl" value={form.feed_url} />

        <div className="hs-addsource__actions">
          <button type="button" className="hs-btn hs-btn--sm hs-cut-sm" id="discoverSourceBtn" disabled={Boolean(busy.discover)}
            onClick={discoverFromForm}><Icon id="ui-search" />Find options</button>
          <button type="button" className="hs-btn hs-btn--sm hs-cut-sm" id="testSourceBtn" disabled={Boolean(busy.test)}
            onClick={testFromForm}><Icon id="ui-play" />Test selected</button>
          <button type="submit" className="hs-btn hs-btn--solid hs-btn--sm hs-cut-sm">Add source</button>
        </div>

        <div className="hs-discovery" id="sourceDiscovery" hidden={!discovery}><Result result={discovery} target="discovery" /></div>

        <details className="hs-selectorbox">
          <summary className="hs-selectorbox__summary">Advanced selectors</summary>
          <div className="hs-selectorbox__grid">
            <label className="hs-field">
              <span className="hs-field__label">CSS selector</span>
              <input className="hs-input hs-cut-sm" name="selector" id="sourceSelector" placeholder="h2 a, h3 a"
                value={form.selector} onChange={(e) => editForm('selector', e.target.value)} />
            </label>
            <label className="hs-field">
              <span className="hs-field__label">Fallback selector</span>
              <input className="hs-input hs-cut-sm" name="fallback" id="sourceFallback" placeholder="article a"
                value={form.fallback} onChange={(e) => editForm('fallback', e.target.value)} />
            </label>
          </div>
        </details>

        {/* The preview is the whole point: a selector is either right or
            wrong, and waiting 30 minutes to find out is not a workflow. */}
        <div className="hs-preview" id="testPreview" hidden={!preview}><Result result={preview} target="preview" /></div>
      </form>
    </details>
  );
}

export function SourcesDialog() {
  const open = useApp((s) => s.sources.open);
  const token = useApp((s) => s.sources.token);
  const adminStatus = useApp((s) => s.sources.adminStatus);
  const health = useApp((s) => s.health);
  const checkMode = useApp((s) => Boolean(s.stats && s.stats.refresh_mode === 'check'));
  const canManage = useApp((s) => canManageSources(s));
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) closeSources(); }}>
      <DialogContent className="hs-dialog--wide" id="sourcesDialog" aria-labelledby="sourcesTitle">
        <header className="hs-dialog__header">
          <DialogTitle id="sourcesTitle">Sources</DialogTitle>
          <p className="hs-dialog__sub" id="sourcesSummary">
            {health ? health.ok + ' working · ' + health.failing + ' failing · ' + health.disabled + ' disabled · ' + health.total + ' configured' : ''}
          </p>
          <DialogClose className="hs-btn hs-btn--ghost hs-btn--icon hs-btn--sm hs-cut-sm" data-close="" aria-label="Close">
            <Icon id="ui-close" />
          </DialogClose>
        </header>

        <div className="hs-dialog__body">
          <div className="hs-ownerbar">
            <label className="hs-field">
              <span className="hs-field__label">Owner token</span>
              <input className="hs-input hs-cut-sm" id="adminToken" type="password" autoComplete="off" spellCheck={false}
                placeholder="Required to change or test sources" value={token} onChange={(e) => typeToken(e.target.value)} />
            </label>
            <p className="hs-dialog__note" id="adminStatus">{adminStatus}</p>
          </div>
          <AddSource canManage={canManage} />
          <SourceList canManage={canManage} />
        </div>

        <footer className="hs-dialog__footer">
          <span className="hs-dialog__note">Cloudflare changes apply to the next scheduled publication.</span>
          <button className="hs-btn hs-btn--sm hs-cut-sm" id="refreshFromDialog" onClick={refresh}>
            {checkMode ? 'Check for updates' : 'Re-scrape now'}
          </button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
