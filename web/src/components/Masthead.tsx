// The masthead: the wordmark beside the halftone band, then one blue mono
// line with today's date and the errands, then the four views as numbered
// cut tabs with the signal floor opposite them. Nothing here is sticky:
// the page is the only thing that scrolls.
import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent, type RefObject } from 'react';
import { categoryStyle, inkClass } from '@/lib/categories';
import { SCORE_FLOORS } from '@/lib/corpus';
import { dateline, plural, slug } from '@/lib/format';
import type { View } from '@/lib/types';
import { Band } from '@/gfx/pictures';
import {
  VIEWS, copyVisible, downloadReadingState, dropFilter, importReadingState, markEverythingShownRead,
  nextTheme, openHelp, scrollToAnchor, selectScore, selectView, setFilter, statusConditions,
  switchTheme, typeSearch,
} from '@/state/actions';
import { selectPills, selectTopicCounts, selectTopicGroups, selectVisible } from '@/state/selectors';
import { commit, setState, useApp } from '@/state/store';
import { showIndexFor } from '@/views/Reading';
import { Icon } from './Icon';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLinkItem, DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';

// Titles never reach the page: they name the view for the document outline
// and for anything reading the page aloud.
export const VIEW_TITLES: Record<View, string> = {
  today: 'Today', latest: 'Latest', topics: 'Topics', sources: 'Sources',
};

function Dateline() {
  useApp((s) => s.clock);
  return <span id="dateline">{dateline(new Date())}</span>;
}

function Search() {
  const text = useApp((s) => s.searchText);
  return (
    <label className="hs-search hs-cut-sm">
      <Icon id="ui-search" />
      <span className="hs-visually-hidden">Search headlines</span>
      <input id="search" className="hs-search__input" type="search" autoComplete="off" placeholder="Search"
        value={text} onChange={(event) => typeSearch(event.target.value)} />
      <kbd className="hs-search__kbd hs-cut-sm" aria-hidden="true">/</kbd>
    </label>
  );
}

// Parked, not removed: the status logic still runs and keeps this chip up to
// date, but the masthead has no place for it yet, so it never paints.
// Dropping data-parked brings it back.
function StatusChip() {
  const state = useApp((s) => s);
  const open = useApp((s) => s.statusOpen);
  const conditions = statusConditions(state);
  const action = conditions[0]?.action;

  useEffect(() => {
    if (!conditions.length && open) setState({ statusOpen: false });
  }, [conditions.length, open]);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (!(event.target as Element).closest('.hs-status')) setState({ statusOpen: false });
    };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [open]);

  return (
    <div className="hs-status" id="status" data-parked="" hidden={!conditions.length}
      data-tone={conditions.length ? (conditions.some((c) => c.tone === 'error') ? 'error' : 'warn') : undefined}>
      <button id="statusChip" className="hs-statuschip hs-cut-sm" aria-haspopup="true" aria-expanded={open ? 'true' : 'false'}
        aria-label={conditions.length ? conditions.map((c) => c.text).join(' ') : undefined}
        onClick={(event) => { event.stopPropagation(); setState({ statusOpen: !open }); }}>
        <span className="hs-statuschip__text" id="statusChipText">{conditions.map((c) => c.label).join(' · ')}</span>
        <Icon id="ui-chevron" />
      </button>
      <div className="hs-menu hs-statuspanel" id="statusPanel" role="status" hidden={!open}>
        <ul className="hs-statuspanel__list" id="statusPanelList">
          {conditions.map((c, i) => <li key={i}>{c.text}</li>)}
        </ul>
        {/* One button, for the first thing worth doing. */}
        <button className="hs-btn hs-btn--solid hs-btn--sm hs-cut-sm" id="statusPanelAction" hidden={!action}
          onClick={() => { setState({ statusOpen: false }); action?.handler(); }}>{action?.label}</button>
      </div>
    </div>
  );
}

// Everything in here is an errand: it runs once and it is done, so any
// click dismisses the menu on its way out.
function MoreMenu({ onLoadState }: { onLoadState: () => void }) {
  const open = useApp((s) => s.menuOpen);
  const wrap = useRef<HTMLDivElement>(null);
  return (
    <div className="hs-menuwrap" ref={wrap}>
      <DropdownMenu open={open} onOpenChange={(next) => setState({ menuOpen: next })}>
        <DropdownMenuTrigger id="moreBtn" className="hs-iconbtn hs-cut-sm" title="Reading tools" aria-label="Reading tools">
          <Icon id="ui-tools" />
        </DropdownMenuTrigger>
        <DropdownMenuContent container={wrap} id="moreMenu">
          <DropdownMenuGroup aria-label="Reading">
            <DropdownMenuItem id="markReadBtn" onClick={markEverythingShownRead}>
              <Icon id="ui-read" />Mark everything shown as read
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuGroup aria-label="Export">
            <DropdownMenuItem data-export="copy" onClick={() => copyVisible('copy')}>
              <Icon id="ui-copy" />Copy visible links
            </DropdownMenuItem>
            <DropdownMenuItem data-export="markdown" onClick={() => copyVisible('markdown')}>
              <Icon id="ui-copy" />Copy as Markdown
            </DropdownMenuItem>
            <DropdownMenuLinkItem href="/api/export.json" closeOnClick>
              <Icon id="ui-download" />Download JSON
            </DropdownMenuLinkItem>
            <DropdownMenuLinkItem href="/feed.xml" target="_blank" rel="noopener" closeOnClick>
              <Icon id="ui-rss" />RSS feed
            </DropdownMenuLinkItem>
          </DropdownMenuGroup>
          {/* Read, hidden and pinned state lives in this browser under this
              hostname. Moving the site to a new address would otherwise leave
              it behind, so it travels as a file. */}
          <DropdownMenuGroup aria-label="Reading state">
            <DropdownMenuItem data-state="export" onClick={downloadReadingState}>
              <Icon id="ui-download" />Save reading state to a file
            </DropdownMenuItem>
            <DropdownMenuItem data-state="import" onClick={onLoadState}>
              <Icon id="ui-upload" />Load reading state from a file
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function ThemeButton() {
  const theme = useApp((s) => s.theme);
  return (
    <button id="themeBtn" className="hs-iconbtn hs-cut-sm"
      aria-label={'Colour theme: ' + theme + '. Click for ' + nextTheme(theme) + '.'} title={'Theme: ' + theme}
      onClick={(event) => switchTheme(event.currentTarget)}>
      <svg className="hs-symbol" aria-hidden="true" data-theme-icon=""><use href="/static/symbols.svg#ui-theme" /></svg>
    </button>
  );
}

/* -- Latest's Topics button ------------------------------------------
   One button in the tabs row, beside the signal floor: both decide which
   stories show. It opens a panel with every topic as a checkbox, so picking
   several is plain; what is picked shows as tags in the row below. */

function TopicsPicker({ nav }: { nav: RefObject<HTMLElement | null> }) {
  const view = useApp((s) => s.view);
  const status = useApp((s) => s.status);
  const open = useApp((s) => s.topicsOpen);
  const picked = useApp((s) => s.categories);
  const counts = useApp(selectTopicCounts);
  const shown = useApp(selectVisible).articles.length;
  const show = view === 'latest' && status === 'ready';
  const first = useRef<HTMLButtonElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!show && open) setState({ topicsOpen: false });
  }, [show, open]);

  const done = () => {
    commit({ topicsOpen: false });
    button.current?.focus();
  };

  return (
    <div className="hs-topics" id="topics" hidden={!show}>
      <Popover open={open && show} onOpenChange={(next) => setState({ topicsOpen: next })}>
        <PopoverTrigger id="topicsBtn" ref={button} className="hs-topics__btn hs-cut-sm"
          aria-label={picked.length ? 'Topics, ' + picked.length + ' picked' : 'Topics'}>
          <Icon id="ui-topics" />
          <span>Topics</span>
          <b className="hs-topics__picked" id="topicsCount" hidden={!picked.length}>{picked.length ? String(picked.length) : ''}</b>
          <Icon id="ui-chevron" className="hs-topics__chevron" />
        </PopoverTrigger>
        <PopoverContent anchor={nav} container={nav} className="hs-topics__panel hs-menu" id="topicsPanel"
          aria-label="Pick topics" initialFocus={first} finalFocus={button}>
          <div className="hs-topics__grid">
            {counts.map((topic, i) => {
              const on = picked.indexOf(topic.name) !== -1;
              return (
                <button type="button" key={topic.name} ref={i === 0 ? first : undefined}
                  className={'hs-topics__item ' + inkClass(topic.name)} data-topic={topic.name}
                  aria-pressed={on ? 'true' : 'false'} onClick={() => setFilter('category', topic.name)}>
                  <span className="hs-topics__box" aria-hidden="true"><Icon id="ui-tick" /></span>
                  <span className="hs-topics__mark" aria-hidden="true"><Icon id={categoryStyle(topic.name).symbol} /></span>
                  <span className="hs-topics__name">{topic.name}</span>
                  <span className="hs-topics__count">{topic.count}</span>
                </button>
              );
            })}
          </div>
          <div className="hs-topics__foot">
            <button type="button" className="hs-textbtn hs-topics__clear" data-topics="clear" disabled={!picked.length}
              onClick={() => dropFilter('category')}>Clear all</button>
            <button type="button" className="hs-btn hs-btn--solid hs-btn--sm hs-cut-sm" data-topics="done" onClick={done}>
              {'Show ' + plural(shown, 'story', 'stories')}
            </button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

// Radiogroups owe the keyboard arrow keys and Home/End, not just clicks.
function SignalFloor() {
  const minScore = useApp((s) => s.minScore);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(event.currentTarget.children) as HTMLElement[];
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (index === -1) return;
    let next: number;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = index + 1;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = index - 1;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = items.length - 1;
    else return;
    event.preventDefault();
    const target = items[(next + items.length) % items.length];
    target.focus();
    selectScore(Number(target.dataset.score));
  };
  return (
    <>
      <span className="hs-floor__label" id="scoreLabel">Signal floor</span>
      <div className="hs-floor__track" id="scoreSwitch" role="radiogroup" aria-labelledby="scoreLabel" onKeyDown={onKeyDown}>
        {SCORE_FLOORS.map((score) => (
          <button key={score} className="hs-floor__item hs-cut-sm" role="radio" data-score={score}
            aria-checked={minScore === score ? 'true' : 'false'} tabIndex={minScore === score ? 0 : -1}
            onClick={() => selectScore(score)}>{score ? 'High signal' : 'All'}</button>
        ))}
      </div>
    </>
  );
}

// Real links, so a view is addressable and opens in a new tab; a plain
// click switches in place.
function ViewTabs() {
  const view = useApp((s) => s.view);
  const nav = useRef<HTMLElement>(null);

  // On a narrow screen the tabs scroll sideways; keep the open one in view.
  useLayoutEffect(() => {
    const strip = nav.current;
    const open = strip?.querySelector<HTMLElement>('[aria-current]');
    if (strip && open && strip.scrollWidth > strip.clientWidth) {
      const offset = open.getBoundingClientRect().left - strip.getBoundingClientRect().left;
      strip.scrollLeft += offset - (strip.clientWidth - open.offsetWidth) / 2;
    }
  }, [view]);

  const onClick = (event: MouseEvent<HTMLAnchorElement>, next: View) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    if (next !== view) selectView(next);
  };

  return (
    <nav className="hs-tabs" id="viewSwitch" aria-label="Views" ref={nav}>
      {VIEWS.map((name, i) => (
        <a key={name} className="hs-tab hs-cut-sm" href={'/?view=' + name} data-view={name}
          aria-current={name === view ? 'page' : undefined} onClick={(event) => onClick(event, name)}>
          <span>{VIEW_TITLES[name]}</span><span className="hs-tab__num">{'0' + (i + 1)}</span>
        </a>
      ))}
      <div className="hs-floor hs-cut-sm">
        {/* Latest only: pick any number of topics. The picks show as tags in
            the filter row below. Its panel hangs from the whole tab row. */}
        <TopicsPicker nav={nav} />
        <SignalFloor />
      </div>
    </nav>
  );
}

// Filters set from a headline's source or topic. They have no control of
// their own, so they say so here, removable. Topics wear their mark in
// their ink, so a pick reads at a glance; the count says what they leave.
function Filters() {
  const pills = useApp(selectPills);
  const status = useApp((s) => s.status);
  const shown = useApp(selectVisible).articles.length;
  return (
    <div className="hs-filters" id="filters" hidden={!pills.length} aria-label="Active filters">
      {pills.length > 0 && <>
        {pills.map((pill) => pill.kind === 'category'
          ? (
            <button type="button" key={'c:' + pill.value}
              className={'hs-filter hs-filter--topic hs-cut-sm ' + inkClass(pill.value!)}
              data-act="drop-filter" data-value="category" data-topic={pill.value}
              title={'Remove ' + pill.value} aria-label={'Remove ' + pill.value}
              onClick={() => dropFilter('category', pill.value)}>
              <Icon id={categoryStyle(pill.value!).symbol} className="hs-filter__mark" />
              {categoryStyle(pill.value!).short || pill.value}<Icon id="ui-close" />
            </button>
          )
          : (
            <button type="button" key={pill.kind} className="hs-filter hs-cut-sm" data-act="drop-filter"
              data-value={pill.kind} title="Remove this filter" onClick={() => dropFilter(pill.kind)}>
              {pill.label}<Icon id="ui-close" />
            </button>
          ))}
        {status === 'ready' && <span className="hs-filters__count">{plural(shown, 'story', 'stories')}</span>}
        <button type="button" className="hs-filter hs-filter--clear" data-act="drop-filter" data-value="all"
          onClick={() => dropFilter('all')}>Clear all</button>
      </>}
    </div>
  );
}

// Below 960px the category index cannot be a column, so it becomes this:
// the same list, in the same order, one control tall.
function JumpBar() {
  const view = useApp((s) => s.view);
  const status = useApp((s) => s.status);
  const groups = useApp(selectTopicGroups);
  const active = useApp((s) => s.activeTopic);
  const show = showIndexFor(view, status, groups);
  return (
    <div className="hs-jumpbar" id="jumpBar" hidden={!show}>
      <label className="hs-field hs-jump"><span className="hs-field__label">Jump to category</span>
        <select className="hs-input hs-cut-sm" id="jump" value={show && active ? active : 'top'}
          onChange={(event) => scrollToAnchor(event.target.value)}>
          <option value="top">All categories</option>
          {show && groups.map((group) => (
            <option key={group.name} value={'topic-' + slug(group.name)}>{group.name}</option>
          ))}
        </select></label>
    </div>
  );
}

// Determinate progress for a background scrape. A full pass takes minutes,
// so an indeterminate spinner would read as "hung".
function Progress() {
  const job = useApp((s) => s.job);
  const running = Boolean(job && job.state === 'running');
  const total = (job && job.total) || 1;
  const done = Math.min((job && job.done) || 0, total);
  return (
    <div className="hs-progress" id="progress" hidden={!running}>
      <span className="hs-progress__track">
        <span className="hs-progress__bar" id="progressBar" style={running ? { width: Math.round((done / total) * 100) + '%' } : undefined}></span>
      </span>
      <span className="hs-progress__label" id="progressLabel">
        {running ? done + '/' + total + (job!.source ? ' · ' + job!.source : ' · finishing up') : ''}
      </span>
    </div>
  );
}

export function Masthead() {
  const file = useRef<HTMLInputElement>(null);
  return (
    <header className="hs-page hs-page--head">
      <div className="hs-mast__row">
        <a className="hs-mast__word" href="/">High Signal</a>
        <Band />
      </div>
      <div className="hs-mast__info">
        <Dateline />
        <div className="hs-mast__tools">
          <Search />
          <StatusChip />
          <MoreMenu onLoadState={() => file.current?.click()} />
          <input type="file" id="stateFile" accept="application/json,.json" hidden ref={file}
            onChange={(event) => {
              const chosen = event.target.files && event.target.files[0];
              // Reset first: choosing the same file twice should still fire a change.
              event.target.value = '';
              if (chosen) importReadingState(chosen);
            }} />
          <button id="helpBtn" className="hs-iconbtn hs-cut-sm" title="Keyboard shortcuts (?)"
            aria-label="Keyboard shortcuts" aria-haspopup="dialog" onClick={openHelp}>
            <Icon id="ui-help" />
          </button>
          <ThemeButton />
        </div>
      </div>
      <ViewTabs />
      <Filters />
      <JumpBar />
      <Progress />
    </header>
  );
}
