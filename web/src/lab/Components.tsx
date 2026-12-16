// Section 08: every component the app draws, set with today's feed. The
// story components are the reader's own (web/src/components, web/src/views),
// running on the lab's memory-only store, so this sheet can no longer drift
// from the app. The chrome, menus, dialogs and controls are shown open and
// static, as specimens.
import { Fragment, useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { Icon } from '@/components/Icon';
import { Lead, Row, Side, StoryOverride } from '@/components/story';
import { SourceListRow } from '@/dialogs/SourcesDialog';
import { categoryOf } from '@/lib/categories';
import { FEED_PAGE, type Group } from '@/lib/corpus';
import { ageOf, dateline, dayBucket, plural } from '@/lib/format';
import type { Article, Dashboard, Health } from '@/lib/types';
import { Band, Dots, Field } from '@/gfx/pictures';
import { growBars, onFirstView } from '@static/js/gfx/motion.js';
import { applyTheme } from '@/state/actions';
import { getState, setState, useApp } from '@/state/store';
import {
  BandHead, BrokenCard, CategoryIndex, LoadMore, Posters, Rest, SourceCard, Topic,
} from '@/views/Reading';
import type { Feed } from './feed';
import { Section } from './parts';

function Spec({ id, title, note, wide = true, children }: {
  id: string; title: string; note: ReactNode; wide?: boolean; children: ReactNode;
}) {
  return (
    <article className={'lab-spec' + (wide ? ' lab-spec--wide' : '')} id={'spec-' + id}>
      <header className="lab-spec__head"><h3>{title}</h3><p className="lab-cap">{note}</p></header>
      <div className="lab-spec__stage">{children}</div>
    </article>
  );
}

const c = (name: string) => <code>{name}</code>;

/* == Chrome ============================================================== */

function Chrome({ stats }: { stats: Dashboard['stats'] | null }) {
  const theme = useApp((s) => s.theme);
  const runs = (stats as { run?: { enabled?: number } } | null)?.run?.enabled || 23;
  const tabs = ['Today', 'Latest', 'Topics', 'Sources'];
  return (
    <Spec id="mast" title="Masthead, views and floor"
      note={<>replaces {c('.masthead')}, {c('.drawers')}, {c('.floor')}, {c('.filters')}, {c('.newpill')}, {c('.progress')}. The info line is the dateline, as now.</>}>
      <div className="hs-mast">
        <div className="hs-mast__row"><a className="hs-mast__word" href="#comp">High Signal</a><Band id="compBand" /></div>
        <div className="hs-mast__info"><span>{dateline(new Date())}</span>
          <div className="hs-mast__tools">
            <label className="hs-search hs-cut-sm"><Icon id="ui-search" /><span className="hs-visually-hidden">Search headlines</span>
              <input className="hs-search__input" type="search" placeholder="Search" autoComplete="off" />
              <kbd className="hs-search__kbd hs-cut-sm" aria-hidden="true">/</kbd></label>
            <button className="hs-iconbtn hs-cut-sm" title="Reading tools" aria-label="Reading tools" aria-haspopup="menu" aria-expanded="false"><Icon id="ui-tools" /></button>
            <button className="hs-iconbtn hs-cut-sm" title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts" aria-haspopup="dialog"><Icon id="ui-help" /></button>
            <button className="hs-iconbtn hs-cut-sm" aria-label="Colour theme" onClick={() => applyTheme(theme === 'dark' ? 'light' : 'dark')}><Icon id="ui-theme" /></button>
          </div>
        </div>
        <nav className="hs-tabs" aria-label="Views">
          {tabs.map((t, i) => (
            <a key={t} className="hs-tab hs-cut-sm" href="#comp" aria-current={i === 0 ? 'page' : undefined}
              onClick={(event) => event.preventDefault()}><span>{t}</span><span className="hs-tab__num">{'0' + (i + 1)}</span></a>
          ))}
          <div className="hs-floor hs-cut-sm"><span className="hs-floor__label" id="compFloorLabel">Signal floor</span>
            <div className="hs-floor__track" role="radiogroup" aria-labelledby="compFloorLabel">
              <button className="hs-floor__item hs-cut-sm" role="radio" aria-checked="true">All</button>
              <button className="hs-floor__item hs-cut-sm" role="radio" aria-checked="false">High signal</button>
            </div></div>
        </nav>
        <div className="hs-filters" aria-label="Active filters">
          <button type="button" className="hs-filter hs-cut-sm" title="Remove this filter">Hacker News<Icon id="ui-close" /></button>
          <button type="button" className="hs-filter hs-filter--topic hs-cut-sm hs-ink-blue" title="Remove AI Research">
            <Icon id="cat-research" className="hs-filter__mark" />Research<Icon id="ui-close" /></button>
          <button type="button" className="hs-filter hs-filter--clear">Clear all</button>
        </div>
        <div className="hs-progress"><span className="hs-progress__track"><span className="hs-progress__bar" style={{ width: Math.round((12 / runs) * 100) + '%' }}></span></span>
          <span className="hs-progress__label">{'12/' + runs + ' · Hacker News'}</span></div>
        <button className="hs-newpill hs-cut-sm">3 new headlines — show</button>
      </div>
      <div className="lab-spec__aside">
        <p className="lab-cap">Reading tools, open</p>
        <div className="hs-menu" role="menu" aria-label="Reading tools">
          <div className="hs-menu__group"><button className="hs-menu__item" role="menuitem"><Icon id="ui-read" />Mark everything shown as read</button></div>
          <div className="hs-menu__group">
            <button className="hs-menu__item" role="menuitem"><Icon id="ui-copy" />Copy visible links</button>
            <button className="hs-menu__item" role="menuitem"><Icon id="ui-copy" />Copy as Markdown</button>
            <a className="hs-menu__item" role="menuitem" href="/api/export.json"><Icon id="ui-download" />Download JSON</a>
            <a className="hs-menu__item" role="menuitem" href="/feed.xml" target="_blank" rel="noopener"><Icon id="ui-rss" />RSS feed</a>
          </div>
          <div className="hs-menu__group">
            <button className="hs-menu__item" role="menuitem"><Icon id="ui-download" />Save reading state to a file</button>
            <button className="hs-menu__item" role="menuitem"><Icon id="ui-upload" />Load reading state from a file</button>
          </div>
        </div>
        <p className="lab-cap">Narrow screens: the topic index becomes</p>
        <label className="hs-field hs-jump"><span className="hs-field__label">Jump to category</span>
          <select className="hs-input hs-cut-sm"><option>All categories</option></select></label>
      </div>
    </Spec>
  );
}

/* == Stories ============================================================= */

// Buckets in the order each name first appears (score order), then the
// biggest first: ties keep that order, so the specimens are today's leaders.
function bucket(articles: Article[], key: (a: Article) => string): Group[] {
  const map = new Map<string, Group>();
  articles.forEach((a) => {
    const name = key(a);
    if (!map.has(name)) map.set(name, { name, articles: [] });
    map.get(name)!.articles.push(a);
  });
  return [...map.values()].sort((a, b) => b.articles.length - a.articles.length);
}

function Today({ articles }: { articles: Article[] }) {
  const hero = articles.slice(0, 3);
  return (
    <Spec id="today" title="Today"
      note={<>replaces {c('renderLead()')}, {c('renderSide()')}, {c('renderPick()')}, {c('renderWorth()')}, {c('renderRest()')}, {c('bandHead()')}. Today’s real stories, in rank order; Worth a look and The rest are cut short here.</>}>
      <section className="hs-hero" aria-label="Top stories">
        <Lead article={hero[0]} query="" />
        <div className="hs-sides">{hero.slice(1).map((a) => <Side key={a.id} article={a} query="" />)}</div>
      </section>
      <section className="hs-band hs-band--top"><BandHead label="Top picks" range="#4–8" /><Posters items={articles.slice(3, 8)} query="" /></section>
      <section className="hs-band hs-band--worth"><BandHead label="Worth a look" range="#9–20" />
        <ol className="hs-list hs-cut">{articles.slice(8, 14).map((a) => <Row key={a.id} article={a} query="" meta="worth" withNew />)}</ol></section>
      <section className="hs-band hs-band--rest"><BandHead label="The rest" range={'#21–' + articles.length} /><Rest items={articles.slice(20, 35)} query="" /></section>
      <LoadMore shown={Math.min(FEED_PAGE, articles.length)} total={articles.length} />
    </Spec>
  );
}

function States({ articles }: { articles: Article[] }) {
  const base = articles[9] || articles[0];
  const variants: [string, Article, object][] = [
    ['At rest', base, { open: false }],
    ['Selected with j / k: the bar, and its tools show', articles[10] || base, { selected: true, open: false }],
    ['Read', articles[11] || base, { read: true, open: false }],
    ['New since the last visit, from a source whose last fetch failed', { ...(articles[12] || base), is_stale: true }, { fresh: true, open: false }],
  ];
  return (
    <Spec id="states" title="A row and its states"
      note={<>One row, four states. The app sets {c('data-selected')} and {c('data-read')}; the design only answers them. Stale and NEW here are switched on for the specimen.</>}>
      <ol className="hs-list hs-cut lab-states">
        {variants.map(([label, a, state]) => [
          <li key={label + ':l'} className="lab-states__label lab-cap">{label}</li>,
          <StoryOverride.Provider key={label} value={state}><Row article={a} query="" meta="worth" withNew /></StoryOverride.Provider>,
        ])}
      </ol>
    </Spec>
  );
}

function DetailSpec({ article }: { article: Article }) {
  const chart = useRef<HTMLDivElement>(null);
  useEffect(() => (chart.current
    ? onFirstView(chart.current, () => growBars(Array.from(chart.current!.querySelectorAll('.hs-why__piece'))))
    : undefined), []);
  return (
    <Spec id="detail" title={'The detail panel ("Why ' + article.signal_score + '?")'}
      note={<>replaces {c('renderDetail()')} and {c('renderScoreBreakdown()')}. Space on any story opens it in place. The summary is set for reading; the breakdown is the scorer’s own arithmetic. Bars grow once, when it opens.</>}>
      <div ref={chart}>
        <ol className="hs-list hs-cut">
          <StoryOverride.Provider value={{ open: true }}><Row article={article} query="" meta="worth" /></StoryOverride.Provider>
        </ol>
      </div>
    </Spec>
  );
}

function Latest({ articles }: { articles: Article[] }) {
  const sorted = articles.slice().sort((a, b) => (ageOf(b).date?.getTime() || 0) - (ageOf(a).date?.getTime() || 0));
  const groups: { label: string; articles: Article[] }[] = [];
  sorted.slice(0, 7).forEach((a) => {
    const day = dayBucket(ageOf(a).date);
    if (!groups.length || groups[groups.length - 1].label !== day) groups.push({ label: day, articles: [] });
    groups[groups.length - 1].articles.push(a);
  });
  return (
    <Spec id="latest" title="Latest"
      note={<>replaces {c('renderLatest()')}: newest first, under a day label, each story a card with its topic’s tab, and the high-signal flag where it applies.</>}>
      {groups.map((g) => (
        <section className="hs-band hs-band--day" key={g.label}>
          <BandHead label={g.label} range={plural(g.articles.length, 'story', 'stories')} />
          <ol className="hs-feed">{g.articles.map((a) => <Row key={a.id} article={a} query="" meta="card" card flag withNew />)}</ol>
        </section>
      ))}
    </Spec>
  );
}

function Topics({ articles }: { articles: Article[] }) {
  const groups = bucket(articles, categoryOf);
  // The specimen shows a pinned topic: pin the second, once.
  useEffect(() => {
    const name = groups[1]?.name;
    if (name && !getState().pinned.length) setState({ pinned: [name], pinnedSet: new Set([name]) });
  }, [groups[1]?.name]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Spec id="topics" title="Topics"
      note={<>replaces {c('renderTopic()')} and {c('renderCategoryIndex()')}. Each topic opens on its ink with its picture, drawn once and then still.</>}>
      <div className="lab-topics">
        <aside><nav className="hs-catindex" aria-label="Categories"><CategoryIndex groups={groups} /></nav></aside>
        <div>{groups.slice(0, 2).map((g) => <Topic key={g.name} group={g} query="" />)}</div>
      </div>
    </Spec>
  );
}

function Sources({ articles, health }: { articles: Article[]; health: Health | null }) {
  const rows = health?.sources || [];
  const groups = bucket(articles, (a) => a.source)
    .map((g) => ({ ...g, health: rows.find((r) => r.name === g.name)?.state ?? null }));
  const broken = rows.filter((r) => r.state === 'error' || r.state === 'empty');
  return (
    <Spec id="sources" title="Sources"
      note={<>replaces {c('renderSourceCard()')} and {c('renderBrokenCard()')}. A working source says nothing about its health; one in trouble keeps its place and says what is wrong.</>}>
      <div className="hs-srcgrid">
        {groups.slice(0, 2).map((g) => <SourceCard key={g.name} group={g} query="" />)}
        {broken.slice(0, 1).map((row) => <BrokenCard key={row.name} row={row} />)}
      </div>
    </Spec>
  );
}

/* == Dialogs, feedback, controls ========================================= */

const KEYS: [string[], string][] = [
  [['j', 'k'], 'Next / previous headline'], [['o', 'Enter'], 'Open in a new tab'],
  [['Space'], 'Expand details and score breakdown'], [['m'], 'Toggle read / unread'],
  [['x'], 'Hide this headline'], [['1', '4'], 'Today, Latest, Topics, Sources'],
  [['/'], 'Search'], [['?'], 'This list'], [['Esc'], 'Clear search, close panels'],
];

const Kbd = ({ k }: { k: string }) => <kbd className="hs-kbd hs-cut-sm">{k}</kbd>;

function Dialogs({ health }: { health: Health | null }) {
  const rows = health?.sources || [];
  const picked = [rows.find((r) => r.state === 'ok'), rows.find((r) => r.state === 'error' || r.state === 'empty'),
    rows.find((r) => r.state === 'disabled')].filter(Boolean) as Health['sources'];
  return (
    <Spec id="dialogs" title="Dialogs"
      note={<>replaces {c('#helpDialog')} and {c('#sourcesDialog')}. Menus and dialogs float over cut cards, so they are the one square thing, on paper with an ink rule and a hard shadow.</>}>
      <div className="lab-dialogs">
        <div className="hs-dialog" role="dialog" aria-labelledby="compHelpTitle">
          <header className="hs-dialog__header"><h2 className="hs-dialog__title" id="compHelpTitle">Keyboard shortcuts</h2>
            <button className="hs-btn hs-btn--ghost hs-btn--icon hs-btn--sm hs-cut-sm" aria-label="Close"><Icon id="ui-close" /></button></header>
          <div className="hs-dialog__body"><dl className="hs-keys">
            {KEYS.map(([ks, what]) => (
              <div className="hs-keys__row" key={what}>
                <dt>{ks[0] === '1' ? <><Kbd k="1" />–<Kbd k="4" /></> : ks.map((k, i) => <Fragment key={k}>{i > 0 ? ' ' : ''}<Kbd k={k} /></Fragment>)}</dt>
                <dd>{what}</dd>
              </div>
            ))}</dl>
            <p className="hs-dialog__note" style={{ marginTop: 16 }}>Scores are rule-based and fully itemised — press <Kbd k="Space" /> on any headline to see exactly where its number came from.</p></div>
        </div>
        <div className="hs-dialog hs-dialog--wide" role="dialog" aria-labelledby="compSrcTitle">
          <header className="hs-dialog__header"><h2 className="hs-dialog__title" id="compSrcTitle">Sources</h2>
            <p className="hs-dialog__sub">{health ? health.ok + ' working · ' + health.failing + ' failing · ' + health.disabled + ' disabled · ' + health.total + ' configured' : ''}</p>
            <button className="hs-btn hs-btn--ghost hs-btn--icon hs-btn--sm hs-cut-sm" aria-label="Close"><Icon id="ui-close" /></button></header>
          <div className="hs-dialog__body">
            <div className="lab-ownerbar"><label className="hs-field"><span className="hs-field__label">Owner token</span>
              <input className="hs-input" type="password" autoComplete="off" placeholder="Required to change or test sources" /></label>
              <p className="hs-dialog__note">Public source health is visible. Owner actions require the token for this session.</p></div>
            <p className="lab-addsource"><Icon id="ui-plus" />Add a source</p>
            {picked.map((row) => <SourceListRow key={row.name} row={row} canManage={false} focused={false} />)}
          </div>
          <footer className="hs-dialog__footer"><span className="hs-dialog__note">Cloudflare changes apply to the next scheduled publication.</span>
            <button className="hs-btn hs-btn--sm hs-cut-sm">Re-scrape now</button></footer>
        </div>
      </div>
    </Spec>
  );
}

function StaticToast({ kind, message, undo }: { kind: 'success' | 'error'; message: string; undo?: boolean }) {
  return (
    <div className={'hs-toast hs-toast--' + kind + ' hs-cut-sm'} role="status">
      <Icon id={kind === 'success' ? 'ui-read' : 'ui-alert'} /><span>{message}</span>
      {undo && <button type="button" className="hs-btn hs-btn--sm">Undo</button>}
    </div>
  );
}

function Feedback() {
  let dots = 0;
  return (
    <Spec id="feedback" title="Toasts, empty and loading"
      note={<>replaces {c('toast()')}, {c('renderState()')}, {c('renderSkeleton()')}. The empty page gets the particle field; loading rows are a slow dot-matrix wave, still under reduced motion.</>}>
      <div className="lab-feedback">
        <div><p className="lab-cap">Toasts</p><div className="hs-toasts">
          <StaticToast kind="success" message="Hidden — undo from the toast" undo />
          <StaticToast kind="success" message="Everything shown was already read" />
          <StaticToast kind="error" message="Enter the owner token first." />
        </div></div>
        <div className="lab-feedback__empty hs-cut"><div className="hs-state">
          <Field />
          <p className="hs-state__title">No headlines yet</p>
          <p className="hs-state__body">Sources are scraped on a schedule. Check back after the next run.</p>
          <button type="button" className="hs-btn hs-btn--sm hs-cut-sm">Check again</button>
        </div></div>
        <div><p className="lab-cap">Loading</p><div className="hs-skel hs-cut">
          {[0, 1, 2, 3].map((r) => (
            <div className="hs-skel__row" key={r}><Dots index={dots++} className="hs-skel__score" />
              <div><Dots index={dots++} className="hs-skel__line" /><Dots index={dots++} className="hs-skel__line" /></div></div>
          ))}
        </div></div>
      </div>
    </Spec>
  );
}

function Controls() {
  return (
    <Spec id="controls" title="Buttons and fields"
      note={<>replaces {c('.btn')}, {c('.slant')}, {c('.input')}, {c('.field')}. Solid for the one action that matters on a surface; sand for the rest; ghost where the surface is already sand.</>}>
      <div className="lab-controls-grid">
        <div className="lab-row"><button className="hs-btn hs-btn--solid hs-cut-sm">Read story ↗</button><button className="hs-btn hs-cut-sm">Why 90?</button>
          <button className="hs-btn hs-btn--ghost hs-cut-sm">Only this source</button>
          <button className="hs-btn hs-btn--icon hs-cut-sm" aria-label="Add"><Icon id="ui-plus" /></button></div>
        <div className="lab-row"><button className="hs-btn hs-btn--solid hs-btn--sm hs-cut-sm">Add source</button>
          <button className="hs-btn hs-btn--sm hs-cut-sm"><Icon id="ui-search" />Find options</button>
          <button className="hs-btn hs-btn--sm hs-cut-sm"><Icon id="ui-play" />Test selected</button>
          <button className="hs-btn hs-btn--ghost hs-btn--sm hs-cut-sm" aria-pressed="true">On</button>
          <button className="hs-btn hs-btn--ghost hs-btn--sm hs-cut-sm" disabled>Off</button></div>
        <div className="lab-row lab-row--fields">
          <label className="hs-field"><span className="hs-field__label">Name</span><input className="hs-input" placeholder="Simon Willison's Weblog" /></label>
          <label className="hs-field"><span className="hs-field__label">Tier</span><select className="hs-input" defaultValue="medium">
            <option value="high">High — first-party</option><option value="medium">Medium — roundup</option><option value="low">Low — general press</option></select></label>
        </div>
        <div className="lab-row lab-row--inked">{['orange', 'blue', 'olive', 'char'].map((name) => (
          <div key={name} className={'hs-cut hs-inked hs-ink-' + name + ' lab-inkbtns'}>
            <button className="hs-btn hs-btn--solid hs-btn--sm hs-cut-sm">Read story ↗</button>
            <button className="hs-btn hs-btn--ghost hs-btn--sm hs-cut-sm">Why 90?</button></div>
        ))}</div>
      </div>
    </Spec>
  );
}

/* == The sheet =========================================================== */

// j and k move through the Today specimen, as they do on the page.
function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
  const target = event.target as HTMLElement;
  if (target.matches('input, select, textarea') || (event.key !== 'j' && event.key !== 'k')) return;
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('#spec-today [data-item]'));
  if (!items.length) return;
  const at = items.findIndex((el) => el.dataset.id === getState().selectedId);
  const next = items[Math.max(0, Math.min(items.length - 1, at + (event.key === 'j' ? 1 : -1)))];
  setState({ selectedId: next.dataset.id || null });
  next.scrollIntoView({ block: 'nearest' });
}

export function Components({ feed }: { feed: Feed }) {
  const hidden = useApp((s) => s.hiddenSet);
  const payload = feed.state === 'ready' ? feed.payload : null;
  // The sheet answers Hide as the page does: the story goes.
  const articles = (payload?.articles || []).slice()
    .sort((a, b) => (b.signal_score || 0) - (a.signal_score || 0))
    .filter((a) => !hidden.has(a.id));
  return (
    <Section id="components" title="Components" num="08">
      <p className="lab-cap lab-lede">Every component the app draws, set with today's feed and saying exactly what the app says now. The stories are the reader's own components. Try j and k in Today, "Why N?" on the lead or a score, hiding a row, pins, tabs and the floor.</p>
      <div className="lab-specs" id="compSheet" onKeyDown={onKeyDown}>
        {feed.state === 'loading' && <p className="lab-cap">Loading the feed…</p>}
        {feed.state !== 'loading' && <Chrome stats={payload?.stats || null} />}
        {articles.length > 0 && <>
          <Today articles={articles} />
          <States articles={articles} />
          <DetailSpec article={articles[0]} />
          <Latest articles={articles} />
          <Topics articles={articles} />
          <Sources articles={articles} health={payload?.sources || null} />
          <Dialogs health={payload?.sources || null} />
        </>}
        {feed.state !== 'loading' && <Feedback />}
        {feed.state !== 'loading' && <Controls />}
        {feed.state !== 'loading' && !articles.length && (
          <p className="lab-cap">The feed did not load, so the story components are not shown. They are only ever set with real stories.</p>
        )}
      </div>
    </Section>
  );
}
