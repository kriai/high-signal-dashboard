// Every way a story is drawn. The markup and classes are the design
// system's (web/src/styles/components.css, hs- classes; /lab section 08 shows
// every piece). Every story wears its category's ink, mark and picture.
import { Fragment, createContext, useContext, useRef, type CSSProperties, type ReactNode } from 'react';
import { categoryOf, categoryStyle, inkClass } from '@/lib/categories';
import { HIGH_SIGNAL, scoreOf, scorePieces, type ScorePiece } from '@/lib/corpus';
import { ageOf, decodeEntities, parseDate, safeUrl, shortDate, usableSummary } from '@/lib/format';
import type { Article } from '@/lib/types';
import { Orb, useGrowBars, usePicture } from '@/gfx/pictures';
import {
  handleHide, openArticle, readFromRow, setFilter, toggleExpanded,
} from '@/state/actions';
import { isNew } from '@/state/selectors';
import { useApp } from '@/state/store';
import { Icon } from './Icon';

/* == Small parts ========================================================= */

/** /lab's component sheet pins a story in one state (selected, read, new,
    opened) for its specimens, whatever the reader's own state says. */
export interface StoryState { selected?: boolean; read?: boolean; fresh?: boolean; open?: boolean }
export const StoryOverride = createContext<StoryState | null>(null);


// Escapes nothing (React does), but wraps every case-insensitive hit of
// `query` in a <mark>.
export function Highlight({ text, query }: { text: string; query: string }) {
  const raw = String(text == null ? '' : text);
  if (!query) return <>{raw}</>;
  const haystack = raw.toLowerCase();
  const needle = query.toLowerCase();
  const out: ReactNode[] = [];
  let cursor = 0;
  let hit = haystack.indexOf(needle);
  while (hit !== -1) {
    if (hit > cursor) out.push(raw.slice(cursor, hit));
    out.push(<mark key={hit}>{raw.slice(hit, hit + needle.length)}</mark>);
    cursor = hit + needle.length;
    hit = haystack.indexOf(needle, cursor);
  }
  out.push(raw.slice(cursor));
  return <>{out}</>;
}

// Metadata under a headline is a sentence, not a row of pills: plain words at
// one size, separated by a middle dot. The two that filter are still buttons,
// they just do not dress like one.
function metaLine(parts: ReactNode[]): ReactNode {
  const shown = parts.filter((part) => part !== null && part !== undefined && part !== false && part !== '');
  return shown.map((part, i) => (
    <Fragment key={i}>
      {i > 0 && <span className="hs-meta__dot" aria-hidden="true">·</span>}
      {part}
    </Fragment>
  ));
}

function metaFilter(kind: 'source' | 'category', value: string, className = ''): ReactNode {
  return (
    <button type="button" tabIndex={-1} className={'hs-textbtn' + (className ? ' ' + className : '')}
      data-act={'filter-' + kind} data-value={value} title={'Show only ' + value}
      onClick={() => setFilter(kind, value)}>{value}</button>
  );
}

const metaSource = (article: Article) => metaFilter('source', article.source);
const metaTopic = (article: Article) => metaFilter('category', categoryOf(article));

function metaAge(article: Article, ago = false): ReactNode {
  const age = ageOf(article);
  if (!age.text) return null;
  const text = ago && /^\d+(m|h|d|w|mo)$/.test(age.text) ? age.text + ' ago' : age.text;
  return <span className={age.estimated ? 'hs-meta__est' : undefined} title={age.title}>{text}</span>;
}

function metaAlso(article: Article): ReactNode {
  const also = article.also_in || [];
  if (!also.length) return null;
  return <span title={'Also carried by ' + also.join(', ')}>{'+' + also.length}</span>;
}

function staleNote(article: Article): ReactNode {
  if (!article.is_stale) return null;
  return (
    <span className="hs-stale" title="The latest source fetch failed; this is the last successful copy">
      <Icon id="st-stale" />{'stale copy'}
    </span>
  );
}

// Always in the markup and shown by [data-read='true'].
const readMark = <span className="hs-readmark">✓ Read</span>;

function NewTag({ article }: { article: Article }) {
  const read = useApp((s) => s.readSet);
  const fixed = useContext(StoryOverride)?.fresh;
  if (!(fixed ?? isNew(article, read))) return null;
  return <span className="hs-newtag" title="First seen since your last visit">NEW</span>;
}

function StoryLink({ article, query }: { article: Article; query: string }) {
  return (
    <a className="hs-story__link" href={safeUrl(article.link)} target="_blank" rel="noopener noreferrer"
      data-act="open" onClick={() => openArticle(article, false)}>
      <Highlight text={article.title} query={query} />
    </a>
  );
}

// The number reads as plain type, but it is still the door to its own
// arithmetic.
function useOpen(article: Article): boolean {
  const open = useApp((s) => s.expandedId === article.id);
  return useContext(StoryOverride)?.open ?? open;
}

function ScoreButton({ article, className }: { article: Article; className: string }) {
  const expanded = useOpen(article);
  const score = scoreOf(article);
  return (
    <button type="button" tabIndex={-1} className={'hs-textbtn ' + className} data-act="expand"
      aria-expanded={expanded ? 'true' : 'false'}
      title={'Why ' + score + '? Open the score breakdown'}
      aria-label={'Signal score ' + score + '. Open the breakdown'}
      onClick={() => toggleExpanded(article.id)}>{score}</button>
  );
}

// Rows carry no number. Only the exceptions are marked: a story at or above
// the line gets a small ink flag. Only Latest, ordered by time, is flagged:
// everywhere else is ordered by score, so the flags would just stack up.
function SignalFlag({ article }: { article: Article }) {
  const score = scoreOf(article);
  if (score < HIGH_SIGNAL) return null;
  return (
    <button type="button" tabIndex={-1} className="hs-flag" data-act="expand"
      title={'Signal score ' + score} aria-label={'High signal, score ' + score + '. Open the breakdown'}
      onClick={() => toggleExpanded(article.id)}>
      <i aria-hidden="true"></i>High signal
    </button>
  );
}

// Per-row controls are deliberately out of the tab sequence: the keyboard
// reaches them through j/k plus x, m and Space. Each names itself and its
// key in a tip of its own (data-tip, drawn by the CSS).
function RowButton({ act, icon, label, keyName, onClick, expanded }: {
  act: string; icon: string; label: string; keyName: string; onClick: () => void; expanded?: boolean;
}) {
  return (
    <button type="button" tabIndex={-1} className="hs-rowbtn" data-act={act} aria-label={label}
      data-tip={label + (keyName ? ' · ' + keyName : '')}
      aria-expanded={expanded === undefined ? undefined : (expanded ? 'true' : 'false')}
      onClick={onClick}>
      <Icon id={icon} />
    </button>
  );
}

// Every story carries the same hooks: data-item for j/k, data-id for the
// actions, data-read for the muted title.
function useStoryAttrs(article: Article) {
  const fixed = useContext(StoryOverride);
  const read = useApp((s) => s.readSet.has(article.id)) || Boolean(fixed?.read);
  const selected = useApp((s) => s.selectedId === article.id) || Boolean(fixed?.selected);
  return {
    'data-item': '',
    'data-id': article.id,
    'data-read': read ? 'true' : 'false',
    'data-selected': selected ? 'true' : undefined,
  };
}

/* == Why this score ======================================================
   One 0-100 bar: the source in ink, each boost after it in grey, and
   penalties in a striped lane underneath, eating back from the top. Every
   piece drops a line to its own number and reason. The piece furthest
   right takes the top row, so a label only ever runs under lines that have
   already stopped. Where there is no room beside the bar, the same pieces
   are a list under it instead. */

function signed(piece: ScorePiece): string {
  if (piece.kind === 'source') return String(piece.delta);
  return (piece.delta > 0 ? '+' : '−') + Math.abs(piece.delta);
}

// "first-party, high-signal source" says the same as "first-party" here.
function shortTier(tier: string): string {
  return String(tier).split(',')[0].replace(/ or aggregator$/, '').replace(/^general tech press$/, 'general press');
}

function PieceLabel({ piece }: { piece: ScorePiece }) {
  return (
    <span className="hs-why__what">
      {piece.label}
      {piece.sub ? <>{' '}<span className="hs-why__sub">{'· ' + shortTier(piece.sub)}</span></> : null}
    </span>
  );
}

const clampPct = (value: number) => Math.max(0, Math.min(100, value));

function ScoreBreakdown({ article }: { article: Article }) {
  const chart = useRef<HTMLDivElement>(null);
  useGrowBars(chart);
  const pieces = scorePieces(article);
  if (!pieces.length) {
    return (
      <p className="hs-detail__empty">This headline was cached before scores became itemised. It will pick up a breakdown on the next scrape.</p>
    );
  }
  const score = scoreOf(article);
  const high = score >= HIGH_SIGNAL;
  const penalties = pieces.some((piece) => piece.kind === 'penalty');
  const order = pieces.slice().sort((a, b) => (b.from + b.to) - (a.from + a.to));
  const listRow = (piece: ScorePiece, i: number) => (
    <li className={'hs-why__item hs-why__item--' + piece.kind} key={i}>
      <span className="hs-why__swatch" aria-hidden="true"></span>
      <b className="hs-why__num">{signed(piece)}</b><PieceLabel piece={piece} />
    </li>
  );

  return (
    <section className="hs-why" aria-label="Why this score">
      <div className="hs-why__head">
        <span className="hs-why__score">{score}<small>/100</small></span>
        <span className={'hs-why__verdict' + (high ? '' : ' hs-why__verdict--low')}>
          {high ? 'HIGH SIGNAL' : 'below high signal'}
        </span>
      </div>
      <div className="hs-why__chart" style={{ '--rows': order.length } as CSSProperties} ref={chart}>
        <div className="hs-why__track">
          <div className={'hs-why__bar' + (penalties ? ' hs-why__bar--penalties' : '')} aria-hidden="true">
            {pieces.map((piece, i) => (
              <i key={i} className={'hs-why__piece hs-why__piece--' + piece.kind}
                style={{ left: clampPct(piece.from) + '%', width: (clampPct(piece.to) - clampPct(piece.from)) + '%' }}></i>
            ))}
            <i className="hs-why__at" style={{ left: clampPct(score) + '%' }}></i>
            <i className="hs-why__line" style={{ left: HIGH_SIGNAL + '%' }}><span>{'high signal · ' + HIGH_SIGNAL}</span></i>
          </div>
        </div>
        <div className="hs-why__hanging" aria-hidden="true">
          {order.map((piece, row) => (
            <span key={row} className={'hs-why__hang' + (piece.kind === 'penalty' ? ' hs-why__hang--penalty' : '')}
              style={{ '--x': clampPct((piece.from + piece.to) / 2).toFixed(2), '--row': row } as CSSProperties}>
              <b className="hs-why__num">{signed(piece)}</b><PieceLabel piece={piece} />
            </span>
          ))}
        </div>
        <div className="hs-why__ends" aria-hidden="true"><span>0</span><span>100</span></div>
      </div>
      <div className="hs-why__legend">
        <p className="hs-why__group">Starts from the source</p>
        <ul className="hs-why__list">{pieces.filter((p) => p.kind === 'source').map(listRow)}</ul>
        {pieces.length > 1 && <>
          <p className="hs-why__group">The headline</p>
          <ul className="hs-why__list">{pieces.filter((p) => p.kind !== 'source').map(listRow)}</ul>
        </>}
      </div>
    </section>
  );
}

/* == The opened story ====================================================
   What it says and why it scored that in the main column; what you can do
   with it in a rail beside them, with the few facts left at the rail's foot. */

export function Detail({ article }: { article: Article }) {
  const read = useApp((s) => s.readSet.has(article.id)) || Boolean(useContext(StoryOverride)?.read);
  const age = ageOf(article);
  const also = article.also_in || [];
  const summary = article.summary || (article.summary_error
    ? 'Summary unavailable. Open the original for the full story.'
    : 'Fetching publisher summary...');
  const fetching = !article.summary && !article.summary_error;
  const fetched = parseDate(article.last_fetched_at);
  const facts = [
    age.date ? (age.estimated ? 'First seen ' : 'Published ') + shortDate(age.date) : null,
    also.length ? 'Also in ' + also.join(', ') : 'No other sources yet',
    article.is_stale ? 'Source fetch failed; this copy is from ' + (fetched ? shortDate(fetched) : 'an earlier run') : null,
  ].filter(Boolean) as string[];

  return (
    <div className="hs-detail"><div className="hs-detail__body">
      <div className="hs-detail__main">
        {fetching
          ? <p className="hs-detail__summary hs-detail__summary--pending"><Orb size={20} />{summary}</p>
          : <p className="hs-detail__summary">{decodeEntities(summary)}</p>}
        <ScoreBreakdown article={article} />
      </div>
      <div className="hs-detail__rail">
        <a className="hs-railbtn hs-railbtn--solid" href={safeUrl(article.link)} target="_blank" rel="noopener noreferrer"
          data-act="open" onClick={() => openArticle(article, false)}>
          <Icon id="ui-arrow-out" /><span>Open original<small>{article.source}</small></span>
        </a>
        <button type="button" className="hs-railbtn" data-act="toggle-read" aria-pressed={read ? 'true' : 'false'}
          onClick={() => readFromRow(article)}>
          <Icon id="ui-read" /><span>{read ? 'Mark unread' : 'Mark read'}<small>or press m</small></span>
        </button>
        <button type="button" className="hs-railbtn" data-act="filter-source" data-value={article.source}
          onClick={() => setFilter('source', article.source)}>
          <Icon id="ui-chevrons" /><span>{'More from ' + article.source}<small>only this source</small></span>
        </button>
        <p className="hs-detail__facts">{facts.map((fact, i) => <span key={i}>{fact}</span>)}</p>
      </div>
    </div></div>
  );
}

function DetailFor({ article }: { article: Article }) {
  const open = useOpen(article);
  return open ? <Detail article={article} /> : null;
}

// Cards too narrow to hold a breakdown (posters, the rest's columns) open it
// under their band instead, full width.
export function BandDetail({ items }: { items: Article[] }) {
  const expandedId = useApp((s) => s.expandedId);
  const article = items.find((item) => item.id === expandedId);
  if (!article) return null;
  return <div className="hs-band-detail" data-for={article.id}><Detail article={article} /></div>;
}

/* == Rows ================================================================
   A row carries whatever context its surroundings do not, and never more
   than one line of it. The headline is the same size in every layout; only
   the sentence under it changes. Inside a topic or source card the card
   already wears the ink, so the row drops its swatch (`plain`). */

export type RowMeta = 'worth' | 'card' | 'topic' | 'source';

function rowMeta(article: Article, meta: RowMeta): ReactNode {
  if (meta === 'worth') return metaLine([metaSource(article), metaAge(article)]);
  if (meta === 'card') return metaLine([metaSource(article), metaTopic(article), metaAge(article), metaAlso(article)]);
  if (meta === 'topic') return metaLine([metaSource(article), metaAge(article), metaAlso(article)]);
  return metaLine([metaTopic(article), metaAge(article)]);
}

export function Row({ article, query, meta, card = false, plain = false, withNew = false, flag = false }: {
  article: Article; query: string; meta: RowMeta; card?: boolean; plain?: boolean; withNew?: boolean; flag?: boolean;
}) {
  const attrs = useStoryAttrs(article);
  const read = attrs['data-read'] === 'true';
  const open = useOpen(article);
  const category = categoryOf(article);
  const variant = card ? ' hs-item--card hs-cut-sm' : (plain ? ' hs-item--plain' : '');
  return (
    <li className={'hs-item' + variant + ' ' + inkClass(category)} {...attrs}>
      {card && <span className="hs-item__tab" aria-hidden="true"><Icon id={categoryStyle(category).symbol} /></span>}
      {plain || card ? null : <span className="hs-swatch" aria-hidden="true"></span>}
      <div>
        <h3 className="hs-item__title"><StoryLink article={article} query={query} /></h3>
        <p className="hs-meta">
          {metaLine([rowMeta(article, meta), staleNote(article)])}
          {withNew && <NewTag article={article} />}
          {readMark}
        </p>
      </div>
      <div className="hs-item__end">
        <div className="hs-item__tools">
          <RowButton act="expand" icon="ui-chevron" label={open ? 'Close details' : 'Details and score'} keyName="Space"
            expanded={open} onClick={() => toggleExpanded(article.id)} />
          <RowButton act="toggle-read" icon="ui-read" label={read ? 'Mark unread' : 'Mark read'} keyName="m"
            onClick={() => readFromRow(article)} />
          <RowButton act="hide" icon="ui-hide" label="Hide this headline" keyName="x" onClick={() => handleHide(article)} />
        </div>
        {flag && <SignalFlag article={article} />}
      </div>
      <DetailFor article={article} />
    </li>
  );
}

/* == Today's front page ==================================================
   Visual weight follows rank and never goes back up: a big ink panel beside
   the lead's headline, then two inked cards, then posters, a list, and a
   two-column index of titles. */

export function Lead({ article, query }: { article: Article; query: string }) {
  const attrs = useStoryAttrs(article);
  const expanded = useOpen(article);
  const plate = useRef<HTMLDivElement>(null);
  const art = useRef<HTMLDivElement>(null);
  const category = categoryOf(article);
  usePicture(plate, categoryStyle(category).generator, article.id, 'lead', { target: art });
  const score = scoreOf(article);
  return (
    <article className={'hs-lead ' + inkClass(category)} {...attrs}>
      <div className="hs-lead__plate hs-cut hs-inked" ref={plate}><div className="hs-lead__art" ref={art}></div></div>
      <div className="hs-lead__body">
        <div className="hs-lead__kicker">
          <span className="hs-lead__badge">{score + ' SIGNAL'}</span>
          {metaFilter('category', category, 'hs-lead__topic')}
        </div>
        <h3 className="hs-lead__title"><StoryLink article={article} query={query} /></h3>
        <p className="hs-meta">
          {metaLine([metaSource(article), metaAge(article, true), metaAlso(article), staleNote(article)])}
          {readMark}
        </p>
        <div className="hs-lead__actions">
          <a className="hs-btn hs-btn--solid hs-cut-sm" href={safeUrl(article.link)} target="_blank" rel="noopener noreferrer"
            data-act="open" onClick={() => openArticle(article, false)}>Read story ↗</a>
          <button type="button" className="hs-btn hs-cut-sm" data-act="expand" aria-expanded={expanded ? 'true' : 'false'}
            onClick={() => toggleExpanded(article.id)}>{'Why ' + score + '?'}</button>
        </div>
      </div>
      <DetailFor article={article} />
    </article>
  );
}

export function Side({ article, query }: { article: Article; query: string }) {
  const attrs = useStoryAttrs(article);
  const host = useRef<HTMLDivElement>(null);
  const category = categoryOf(article);
  const picture = usePicture(host, categoryStyle(category).generator, article.id, 'side');
  return (
    <article className={'hs-side hs-cut hs-inked ' + inkClass(category)} {...attrs}
      onPointerEnter={() => picture.hover(true)} onPointerLeave={() => picture.hover(false)}>
      <div>
        <div className="hs-side__kicker">
          <ScoreButton article={article} className="hs-mono" /><span aria-hidden="true">·</span>
          {metaFilter('category', category)}
        </div>
        <h3 className="hs-side__title"><StoryLink article={article} query={query} /></h3>
        <p className="hs-meta">{metaLine([metaSource(article), metaAge(article)])}{readMark}</p>
      </div>
      <div className="hs-frame hs-side__plate"><span className="hs-frame__ticks"></span>
        <div className="hs-side__art" ref={host}></div></div>
      <DetailFor article={article} />
    </article>
  );
}

export function Poster({ article, query }: { article: Article; query: string }) {
  const attrs = useStoryAttrs(article);
  const host = useRef<HTMLDivElement>(null);
  const category = categoryOf(article);
  const picture = usePicture(host, categoryStyle(category).generator, article.id, 'poster');
  const summary = usableSummary(article);
  return (
    <li className={'hs-poster hs-cut hs-inked ' + inkClass(category)} {...attrs}
      onPointerEnter={() => picture.hover(true)} onPointerLeave={() => picture.hover(false)}>
      <div className="hs-poster__glyph" ref={host}></div>
      {metaFilter('category', category, 'hs-poster__topic')}
      <h3 className="hs-poster__title"><StoryLink article={article} query={query} /></h3>
      {summary ? <p className="hs-poster__summary">{summary}</p> : null}
      <div className="hs-poster__foot">
        <p className="hs-meta">
          {metaLine([metaSource(article), metaAge(article), metaAlso(article), staleNote(article)])}
          <NewTag article={article} />{readMark}
        </p>
        <ScoreButton article={article} className="hs-poster__score" />
      </div>
    </li>
  );
}

export function RestItem({ article, query }: { article: Article; query: string }) {
  const attrs = useStoryAttrs(article);
  return (
    <li className={'hs-restitem ' + inkClass(categoryOf(article))} {...attrs}>
      <ScoreButton article={article} className="hs-restitem__score" />
      <span className="hs-swatch" aria-hidden="true"></span>
      <h3 className="hs-restitem__title"><StoryLink article={article} query={query} /><NewTag article={article} />{readMark}</h3>
    </li>
  );
}
