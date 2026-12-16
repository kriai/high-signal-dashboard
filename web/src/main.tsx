import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/styles/app.css';
import { App } from '@/app/App';
import { FEED_PAGE } from '@/lib/corpus';
import { initialPreferences } from '@/state/actions';
import { openSources, PUBLIC_ADMIN_STATUS } from '@/state/sources';
import { EMPTY_FORM, initStore } from '@/state/store';

const prefs = initialPreferences();

initStore({
  articles: [],
  pending: null,
  pendingCount: 0,
  stats: null,
  health: null,
  thresholds: { high: 75, mid: 60 },
  view: 'today',
  minScore: 0,
  searchText: '',
  query: '',
  source: '',
  categories: [],
  status: 'loading',
  pollFailures: 0,
  lastSync: null,
  selectedId: null,
  expandedId: null,
  openTopics: {},
  openSources: {},
  limit: FEED_PAGE,
  job: null,
  offlineSnapshot: false,
  read: prefs.read,
  hidden: prefs.hidden,
  pinned: prefs.pinned,
  readSet: new Set(prefs.read),
  hiddenSet: new Set(prefs.hidden),
  pinnedSet: new Set(prefs.pinned),
  theme: prefs.theme,
  clock: Date.now(),
  activeTopic: null,
  helpOpen: false,
  topicsOpen: false,
  menuOpen: false,
  statusOpen: false,
  toasts: [],
  sources: {
    open: false,
    focusName: null,
    drawn: 0,
    token: '',
    adminStatus: PUBLIC_ADMIN_STATUS,
    adminSources: {},
    listError: false,
    results: {},
    busy: {},
    retrying: {},
    candidates: [],
    selected: -1,
    form: EMPTY_FORM,
    addOpen: false,
  },
});

// The sources dialog has no way in from the page (the status chip that led
// to it is parked); in development, or a build made with VITE_HS_HOOKS=1,
// it opens from the console with __hs.openSources().
if (import.meta.env.DEV || import.meta.env.VITE_HS_HOOKS) Object.assign(window, { __hs: { openSources } });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
