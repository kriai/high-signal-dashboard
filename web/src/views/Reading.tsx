// The page under the masthead: the topic index (a column in the Topics
// view on wide screens) and the grid, which holds whichever of the four
// layouts is open. None of them scrolls inside itself: the page scroll is
// the only scroll, which is what lets a headline be as long as it needs.
import { useEffect, useLayoutEffect, useRef, type MouseEvent } from 'react';
import { categoryStyle, inkClass } from '@/lib/categories';
import { SOURCE_PREVIEW, TOPIC_PREVIEW, isPagedView, type Group } from '@/lib/corpus';
import { ageOf, dayBucket, parseDate, plural, relativePast, slug } from '@/lib/format';
import type { Article, SourceRow } from '@/lib/types';
import { Icon } from '@/components/Icon';
import { BandDetail, Lead, Poster, RestItem, Row, Side } from '@/components/story';
import { Dots, Field, Orb, usePicture, useRevealPosters } from '@/gfx/pictures';
import {
  dropFilter, load, loadMore, scrollToAnchor, select, toggleOpen, togglePinned,
} from '@/state/actions';
import {
  isFiltered, selectSourceGroups, selectTopicGroups, selectVisible,
} from '@/state/selectors';
import { getState, setState, useApp } from '@/state/store';

// The front page bands by rank, not by score: real scores bunch together,
// so fixed thresholds would leave a top band of one. Positions are 1-based
// and inclusive.
const HERO_SIZE = 3;
const BANDS = [
  { key: 'top', label: 'Top picks', from: 4, to: 8 },
  { key: 'worth', label: 'Worth a look', from: 9, to: 20 },
  { key: 'rest', label: 'The rest', from: 21, to: Infinity },
] as const;
const REST_COLUMNS = 2;

/* == Shared pieces ======================================================= */

// ◇ Label ······ range
export function BandHead({ label, range }: { label: string; range: string }) {
  return (
    <header className="hs-seclabel hs-bandhead">
      <Icon id="ui-marker" />
      <h2>{label}</h2>
      <span className="hs-seclabel__leader" aria-hidden="true"></span>
      <span>{range}</span>
    </header>
  );
}

export function LoadMore({ shown, total }: { shown: number; total: number }) {
  if (shown >= total) return null;
  return (
    <div className="hs-loadmore">
      <button type="button" className="hs-btn hs-cut-sm" data-act="load-more" onClick={loadMore}>
        {'Load more · ' + shown + ' of ' + total}
      </button>
    </div>
  );
}

function PinButton({ name }: { name: string }) {
  const pinned = useApp((s) => s.pinnedSet.has(name));
  const label = (pinned ? 'Unpin ' : 'Pin ') + name;
  return (
    <button type="button" className="hs-pin" data-act="toggle-pin" data-value={name}
      aria-pressed={pinned ? 'true' : 'false'} title={label} aria-label={label}
      onClick={(event) => { event.preventDefault(); togglePinned(name); }}>
      <Icon id="ui-pin" />
    </button>
  );
}

/* == Today =============================================================== */

export function Posters({ items, query }: { items: Article[]; query: string }) {
  const list = useRef<HTMLOListElement>(null);
  useRevealPosters(list);
  return (
    <>
      <ol className="hs-posters hs-bare" ref={list}>
        {items.map((article) => <Poster key={article.id} article={article} query={query} />)}
      </ol>
      <BandDetail items={items} />
    </>
  );
}

// Column-down reading order, split as evenly as the count allows: the first
// column takes the odd one, so eleven stories land 6 / 5.
export function Rest({ items, query }: { items: Article[]; query: string }) {
  const base = Math.floor(items.length / REST_COLUMNS);
  const extra = items.length % REST_COLUMNS;
  const columns: Article[][] = [];
  let cursor = 0;
  for (let c = 0; c < REST_COLUMNS; c++) {
    const size = base + (c < extra ? 1 : 0);
    columns.push(items.slice(cursor, cursor + size));
    cursor += size;
  }
  return (
    <>
      <div className="hs-rest">
        {columns.map((column, c) => (
          <ol className="hs-rest__col" key={c}>
            {column.map((article) => <RestItem key={article.id} article={article} query={query} />)}
          </ol>
        ))}
      </div>
      <BandDetail items={items} />
    </>
  );
}

// `articles` is the page already cut to the current limit; `total` is how
// many qualify. Bands are cut by position, so loading more only ever adds
// to the last band and never moves a story between bands.
function Today({ articles, query, total }: { articles: Article[]; query: string; total: number }) {
  const hero = articles.slice(0, HERO_SIZE);
  return (
    <>
      <section className="hs-hero" aria-label="Top stories">
        <Lead key={hero[0].id} article={hero[0]} query={query} />
        {hero.length > 1 && (
          <div className="hs-sides">
            {hero.slice(1).map((article) => <Side key={article.id} article={article} query={query} />)}
          </div>
        )}
      </section>
      {BANDS.map((band) => {
        const items = articles.slice(band.from - 1, band.to === Infinity ? undefined : band.to);
        if (!items.length) return null;
        const last = band.from + items.length - 1;
        const range = '#' + band.from + (last > band.from ? '–' + last : '');
        return (
          <section className={'hs-band hs-band--' + band.key} key={band.key}>
            <BandHead label={band.label} range={range} />
            {band.key === 'top' && <Posters items={items} query={query} />}
            {band.key === 'worth' && (
              <ol className="hs-list hs-cut">
                {items.map((article) => <Row key={article.id} article={article} query={query} meta="worth" withNew />)}
              </ol>
            )}
            {band.key === 'rest' && <Rest items={items} query={query} />}
          </section>
        );
      })}
      <LoadMore shown={articles.length} total={total} />
    </>
  );
}

/* == Latest ==============================================================
   Day headers only earn their space when the list is in date order, which
   is the whole point of this view. */

function Latest({ articles, query, total }: { articles: Article[]; query: string; total: number }) {
  const groups: { label: string; articles: Article[] }[] = [];
  let current: { label: string; articles: Article[] } | null = null;
  articles.forEach((article) => {
    const day = dayBucket(ageOf(article).date);
    if (!current || current.label !== day) {
      current = { label: day, articles: [] };
      groups.push(current);
    }
    current.articles.push(article);
  });
  return (
    <>
      {groups.map((group, i) => (
        <section className="hs-band hs-band--day" key={group.label + i}>
          <BandHead label={group.label} range={plural(group.articles.length, 'story', 'stories')} />
          <ol className="hs-feed">
            {group.articles.map((article) => (
              <Row key={article.id} article={article} query={query} meta="card" card flag withNew />
            ))}
          </ol>
        </section>
      ))}
      <LoadMore shown={articles.length} total={total} />
    </>
  );
}

/* == Topics ==============================================================
   Every topic is a section on one page. Four headlines show; the rest wait
   behind a link that opens them in place, so nothing scrolls inside anything. */

export function Topic({ group, query }: { group: Group; query: string }) {
  const open = useApp((s) => s.openTopics[group.name] === true) || Boolean(query);
  const id = 'topic-' + slug(group.name);
  const active = useApp((s) => s.activeTopic === id);
  const art = useRef<HTMLDivElement>(null);
  const style = categoryStyle(group.name);
  usePicture(art, style.generator, group.name, 'topic', { active });
  const rows = open ? group.articles : group.articles.slice(0, TOPIC_PREVIEW);
  return (
    <section className={'hs-topic hs-ink-' + style.ink} id={id} data-name={group.name}
      aria-labelledby={'topic-title-' + slug(group.name)}>
      <header className="hs-topic__head hs-inked">
        <Icon id={style.symbol} className="hs-topic__mark" />
        <h2 className="hs-topic__title" id={'topic-title-' + slug(group.name)}>{group.name}</h2>
        <div className="hs-topic__art" ref={art}></div>
        <PinButton name={group.name} />
        <span className="hs-topic__count">{plural(group.articles.length, 'article')}</span>
      </header>
      {/* The header and its rows are one card: the header is cut at the top,
          the body at the bottom, and the topic's ink runs down the body's edge. */}
      <div className="hs-topic__body">
        <ol className="hs-list">
          {rows.map((article) => <Row key={article.id} article={article} query={query} meta="topic" plain />)}
        </ol>
        {!query && group.articles.length > TOPIC_PREVIEW && (
          <button type="button" className="hs-more" data-act="expand-topic" data-value={group.name}
            aria-expanded={open ? 'true' : 'false'} onClick={() => toggleOpen('topic', group.name)}>
            {open ? 'Show fewer ↑' : 'Show all ' + group.articles.length + ' articles →'}
          </button>
        )}
      </div>
    </section>
  );
}

// Which topic section the reader is actually inside. The index follows the
// page rather than the last thing clicked, so scrolling away from a topic
// moves the marker with it.
function updateActiveTopic(): void {
  if (getState().view !== 'topics') return;
  const grid = document.getElementById('grid');
  const sections = grid ? grid.querySelectorAll<HTMLElement>('.hs-topic[id]') : [];
  if (!sections.length) return;
  let current = sections[0];
  sections.forEach((section) => {
    if (section.getBoundingClientRect().top <= 96) current = section;
  });
  if (getState().activeTopic !== current.id) setState({ activeTopic: current.id });
}

function Topics({ groups, query }: { groups: Group[]; query: string }) {
  useLayoutEffect(updateActiveTopic);
  useEffect(() => {
    window.addEventListener('scroll', updateActiveTopic, { passive: true });
    return () => window.removeEventListener('scroll', updateActiveTopic);
  }, []);
  return <>{groups.map((group) => <Topic key={group.name} group={group} query={query} />)}</>;
}

// The same ◇ dotted label every section on the page opens with, then the
// topics as one cut card of seamed rows, each with its ink tab and mark.
// Anchors scroll rather than jump, so the reader keeps their place.
export function CategoryIndex({ groups }: { groups: Group[] }) {
  const active = useApp((s) => s.activeTopic);
  const go = (event: MouseEvent, id: string) => {
    event.preventDefault();
    scrollToAnchor(id);
  };
  return (
    <>
      <a className="hs-catindex__link hs-catindex__all hs-seclabel" href="#top" onClick={(e) => go(e, 'top')}>
        <Icon id="ui-marker" /><span>All categories</span>
        <span className="hs-seclabel__leader" aria-hidden="true"></span>
      </a>
      <div className="hs-catindex__list hs-cut-sm">
        {groups.map((group) => {
          const id = 'topic-' + slug(group.name);
          return <IndexRow key={group.name} group={group} id={id} current={active === id} go={go} />;
        })}
      </div>
    </>
  );
}

function IndexRow({ group, id, current, go }: {
  group: Group; id: string; current: boolean; go: (event: MouseEvent, id: string) => void;
}) {
  const pinned = useApp((s) => s.pinnedSet.has(group.name));
  return (
    <span className={'hs-catindex__row ' + inkClass(group.name) + (pinned ? ' hs-catindex__row--pinned' : '')}>
      <span className="hs-catindex__mark" aria-hidden="true"><Icon id={categoryStyle(group.name).symbol} /></span>
      <a className="hs-catindex__link" href={'#' + id} aria-current={current ? 'location' : undefined}
        onClick={(e) => go(e, id)}>
        <span>{group.name}</span>
      </a>
      <span className="hs-catindex__count">{group.articles.length}</span>
      <PinButton name={group.name} />
    </span>
  );
}

/* == Sources =============================================================
   A board, not a stack of scrollers: every publisher is a card of the same
   shape, three headlines deep, and the page is the only thing that scrolls. */

export function healthLabel(state: string): string {
  return ({
    ok: 'Working', empty: 'Fetched, but nothing matched the selector',
    error: 'Fetch failed', disabled: 'Disabled', pending: 'Not scraped yet',
  } as Record<string, string>)[state] || state;
}

export function SourceCard({ group, query }: { group: Group; query: string }) {
  const open = useApp((s) => s.openSources[group.name] === true) || Boolean(query);
  const rows = open ? group.articles : group.articles.slice(0, SOURCE_PREVIEW);
  return (
    <section className="hs-srccard hs-cut" id={'source-' + slug(group.name)} aria-labelledby={'source-title-' + slug(group.name)}>
      <header className="hs-srccard__head">
        <h2 className="hs-srccard__title" id={'source-title-' + slug(group.name)}>{group.name}</h2>
        {/* Nothing else, while the source is working: a green light on every
            card says nothing. A source in trouble names its trouble. */}
        {group.health && group.health !== 'ok' && (
          <p className="hs-srccard__kicker" title={healthLabel(group.health)}>
            <Icon id="st-broken" /><span>{group.health === 'empty' ? 'no match' : 'error'}</span>
          </p>
        )}
      </header>
      <ol className="hs-list">
        {rows.map((article) => <Row key={article.id} article={article} query={query} meta="source" plain />)}
      </ol>
      <footer className="hs-srccard__foot">
        {!query && group.articles.length > SOURCE_PREVIEW
          ? (
            <button type="button" className="hs-more" data-act="expand-source" data-value={group.name}
              aria-expanded={open ? 'true' : 'false'} onClick={() => toggleOpen('source', group.name)}>
              {open ? 'Show fewer ↑' : 'View all ' + group.articles.length + ' articles →'}
            </button>
          )
          : <span>{query ? 'All matches shown' : 'All articles shown'}</span>}
      </footer>
    </section>
  );
}

// A source that fetched fine but matched nothing, or errored outright, keeps
// its place on the board, so a broken selector is not mistaken for a quiet day.
export function BrokenCard({ row }: { row: SourceRow }) {
  const detail = row.state === 'empty'
    ? 'The page loaded but no headline matched the selector.'
    : (row.error || 'The fetch failed.');
  const since = row.last_success
    ? 'Last worked ' + relativePast(parseDate(row.last_success)).replace('updated ', '')
    : 'Never returned a headline';
  return (
    <section className="hs-srccard hs-srccard--broken hs-cut">
      <header className="hs-srccard__head">
        <h2 className="hs-srccard__title">{row.name}</h2>
        <p className="hs-srccard__kicker"><Icon id="st-broken" /><span>{row.state === 'empty' ? 'no match' : 'error'}</span></p>
      </header>
      <div className="hs-srccard__broken">
        <p>{detail}</p>
        <p className="hs-srccard__since">{since + (row.http_status ? ' · HTTP ' + row.http_status : '')}</p>
      </div>
    </section>
  );
}

function Sources({ query }: { query: string }) {
  const groups = useApp(selectSourceGroups);
  const health = useApp((s) => s.health);
  const filtered = useApp(isFiltered);
  const broken = health && !filtered
    ? health.sources.filter((row) => row.state === 'error' || row.state === 'empty')
    : [];
  return (
    <div className="hs-srcgrid">
      {groups.map((group) => <SourceCard key={group.name} group={group} query={query} />)}
      {broken.map((row) => <BrokenCard key={'broken:' + row.name} row={row} />)}
    </div>
  );
}

/* == Loading, empty, error =============================================== */

// Wordless: the rows are halftone dots standing in for headlines, in the
// shape of the view that is loading, under a thinking orb.
export function Skeleton({ view }: { view: string }) {
  let dots = 0;
  const block = (count: number, key: number) => (
    <div className="hs-skel hs-cut" key={key}>
      {Array.from({ length: count }, (_, r) => (
        <div className="hs-skel__row" key={r}>
          <Dots index={dots++} className="hs-skel__score" />
          <div><Dots index={dots++} className="hs-skel__line" /><Dots index={dots++} className="hs-skel__line" /></div>
        </div>
      ))}
    </div>
  );
  let out;
  if (view === 'sources') {
    out = <div className="hs-srcgrid">{Array.from({ length: 6 }, (_, c) => block(3, c))}</div>;
  } else if (view === 'topics') {
    out = Array.from({ length: 3 }, (_, t) => <section className="hs-topic" key={t}>{block(4, t)}</section>);
  } else {
    out = block(8, 0);
  }
  return (
    <div className="hs-loading" aria-busy="true">
      <div className="hs-loading__orb"><Orb size={32} /></div>
      {out}
    </div>
  );
}

export function StateView({ title, body, bodyClass, action }: {
  title: string; body: string; bodyClass?: string; action: { act: string; label: string; run: () => void };
}) {
  return (
    <div className="hs-cut hs-sanded"><div className="hs-state">
      <Field />
      <p className="hs-state__title">{title}</p>
      <p className={'hs-state__body' + (bodyClass ? ' ' + bodyClass : '')}>{body}</p>
      <button type="button" className="hs-btn hs-btn--sm hs-cut-sm" data-act={action.act} onClick={action.run}>{action.label}</button>
    </div></div>
  );
}

const retry = () => { load().catch(() => {}); };

/* == The grid ============================================================ */

function Grid() {
  const view = useApp((s) => s.view);
  const status = useApp((s) => s.status);
  const visible = useApp(selectVisible);
  const limit = useApp((s) => s.limit);
  const query = useApp((s) => s.query.trim());
  const filtered = useApp(isFiltered);
  const topics = useApp(selectTopicGroups);

  // A re-render never moves the page: the reader stays where they were.
  const scrollY = window.scrollY;
  const keepScroll = status === 'ready' && visible.articles.length > 0;
  useLayoutEffect(() => {
    if (keepScroll && window.scrollY !== scrollY) window.scrollTo(0, scrollY);
  });

  let body;
  if (status === 'loading') {
    body = <Skeleton view={view} />;
  } else if (status === 'error') {
    body = (
      <StateView title="Could not reach the server"
        body="The dashboard could not load its published snapshot. Check the server and try again."
        bodyClass="state__body--error" action={{ act: 'retry', label: 'Try again', run: retry }} />
    );
  } else if (!visible.articles.length) {
    body = filtered
      ? <StateView title="Nothing matches" body="No headlines clear these filters."
        action={{ act: 'clear-filters', label: 'Clear filters', run: () => dropFilter('all') }} />
      : <StateView title="No headlines yet" body="Sources are scraped on a schedule. Check back after the next run."
        action={{ act: 'retry', label: 'Check again', run: retry }} />;
  } else if (isPagedView(view)) {
    const page = visible.articles.slice(0, limit);
    body = view === 'today'
      ? <Today articles={page} query={query} total={visible.articles.length} />
      : <Latest articles={page} query={query} total={visible.articles.length} />;
  } else if (view === 'topics') {
    body = <Topics groups={topics} query={query} />;
  } else {
    body = <Sources query={query} />;
  }

  // Selecting is a mousedown on any story.
  const onMouseDown = (event: MouseEvent) => {
    const row = (event.target as Element).closest<HTMLElement>('[data-item][data-id]');
    if (row) select(row.dataset.id || null);
  };

  return (
    <div className="hs-grid" id="grid" data-view={view} tabIndex={-1} onMouseDown={onMouseDown}>
      {body}
    </div>
  );
}

// Two columns in the Topics view, one everywhere else. The flag drives the
// layout rather than the view name, because a Topics view with nothing to
// index (loading, or a search that matched nothing) still owes its one
// column the full width.
export function Reading() {
  const view = useApp((s) => s.view);
  const status = useApp((s) => s.status);
  const groups = useApp(selectTopicGroups);
  const showIndex = showIndexFor(view, status, groups);
  return (
    <div className="hs-reading" id="reading" data-index={showIndex ? 'on' : 'off'}>
      <aside className="hs-reading__index" id="catIndex" hidden={!showIndex}>
        <nav className="hs-catindex" id="catIndexNav" aria-label="Categories">
          {showIndex && <CategoryIndex groups={groups} />}
        </nav>
      </aside>
      <Grid />
    </div>
  );
}

export function showIndexFor(view: string, status: string, groups: Group[]): boolean {
  return view === 'topics' && status === 'ready' && groups.length > 0;
}
