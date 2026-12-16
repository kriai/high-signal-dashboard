// The reader: the masthead, the page, two dialogs and the toasts.
import { useEffect } from 'react';
import { HelpDialog } from '@/dialogs/HelpDialog';
import { SourcesDialog } from '@/dialogs/SourcesDialog';
import { Masthead, VIEW_TITLES } from '@/components/Masthead';
import { NewPill } from '@/components/NewPill';
import { Toasts } from '@/components/Toasts';
import { distinct } from '@/lib/corpus';
import { categoryOf } from '@/lib/categories';
import { plural } from '@/lib/format';
import { boot, onKeydown } from '@/state/actions';
import { isFiltered, selectCorpusTotal, selectVisible } from '@/state/selectors';
import { useApp } from '@/state/store';
import { Reading } from '@/views/Reading';

// The view's title is the hidden h1 and the document title: the tabs have
// already said which view this is.
function ViewTitle() {
  const view = useApp((s) => s.view);
  const title = VIEW_TITLES[view] || VIEW_TITLES.today;
  useEffect(() => { document.title = title + ' · High Signal'; }, [title]);
  return <h1 className="hs-visually-hidden" id="viewTitle">{title}</h1>;
}

// Not painted, but a live region: the only thing that tells someone using a
// screen reader how many headlines a search or a filter just left behind.
function ResultCount() {
  const status = useApp((s) => s.status);
  const view = useApp((s) => s.view);
  const visible = useApp(selectVisible);
  const total = useApp(selectCorpusTotal);
  const filtered = useApp(isFiltered);
  let text = '';
  const articles = visible.articles;
  // "0 articles in 0 categories" is arithmetic, not information.
  if (status === 'ready' && articles.length) {
    const scope = view === 'sources'
      ? plural(distinct(articles, (a) => a.source), 'source')
      : plural(distinct(articles, categoryOf), 'category', 'categories');
    const span = view === 'today' && visible.todayDays ? ' · last ' + plural(visible.todayDays, 'day') : '';
    text = view === 'sources'
      ? scope + ' · ' + plural(articles.length, 'article')
      : plural(articles.length, 'article') + (filtered ? ' of ' + total : '') + span + ' · ' + scope;
  }
  return <p className="hs-visually-hidden" id="resultCount" role="status" aria-live="polite">{text}</p>;
}

export function App() {
  useEffect(() => boot(), []);
  useEffect(() => {
    // Capture, so Escape reaches the reader's own order (menus, then the
    // Topics panel, then search, then an opened story) before a popup's.
    document.addEventListener('keydown', onKeydown, true);
    return () => document.removeEventListener('keydown', onKeydown, true);
  }, []);

  return (
    <>
        <a className="hs-skip" href="#grid">Skip to headlines</a>
        <Masthead />
        <main className="hs-page" id="top">
          <ViewTitle />
          <ResultCount />
          <NewPill />
          <Reading />
        </main>
        <SourcesDialog />
        <HelpDialog />
        <Toasts />
    </>
  );
}
