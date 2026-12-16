// The reader's state before anything has loaded. One place, so the reader,
// /lab-screens and /lab's component sheet start from the same thing.
import { FEED_PAGE } from '@/lib/corpus';
import { initialPreferences } from './actions';
import { PUBLIC_ADMIN_STATUS } from './sources';
import { EMPTY_FORM, initStore, type AppState } from './store';

export function initialState(): AppState {
  const prefs = initialPreferences();
  return {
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
  };
}

export function startStore(patch: Partial<AppState> = {}): void {
  initStore({ ...initialState(), ...patch });
}
