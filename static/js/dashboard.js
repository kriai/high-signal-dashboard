/* ---------------------------------------------------------------------------
   High Signal dashboard.

   Four layouts over one corpus, each shaped by what the reader came to do:

     today       the front page: the top three as a hero, then bands by rank
                 (top picks, worth a look, the rest), each step down the page
                 visibly lighter than the one above it
     latest      the same corpus newest first, grouped by day
     topics      a sticky index of topics beside one continuous page of topic
                 sections, four headlines each until a section is expanded
     sources     a board of publisher cards, three headlines each, no column
                 scrolls inside another column

   None of the four scrolls inside itself. The page scroll is the only scroll,
   which is what lets a headline be as long as it needs to be.

   The whole corpus is a few hundred headlines, so it is fetched once from
   /api/dashboard and every filter (score threshold, text query, source,
   category) plus every grouping and ordering runs client-side. That keeps
   switching views and filtering instant.

   A few things live only in the browser, because they are per-person and the
   server has no accounts: read state, hidden headlines, pinned topics and the
   time of the last visit (which is what marks a headline NEW). They are id
   sets or single values in localStorage, capped so they cannot grow without
   bound.

   Scores are rule-based and arrive with their own arithmetic attached
   (`score_reasons`), which is what the expanded row renders. Nothing about the
   number is hidden from the reader.
--------------------------------------------------------------------------- */

(function () {
  'use strict';

  var POLL_MS = 300000;
  var JOB_POLL_MS = 1500;
  var VIEWS = ['today', 'latest', 'topics', 'sources'];
  // Names the views had before the A5 front page. Old bookmarks and stored
  // preferences still land somewhere sensible; Saved no longer exists.
  var VIEW_ALIASES = { feed: 'today', categories: 'topics', saved: 'today' };
  // One line splits the corpus: stories at or above it are high signal. It is
  // the scorer's own "high" threshold, so the flag on a row and the floor's
  // "High signal" button always mean the same stories.
  var HIGH_SIGNAL = 75;
  var SCORE_FLOORS = [0, HIGH_SIGNAL];
  var UNCATEGORIZED = 'Other';
  var READ_CAP = 4000;
  var HIDDEN_CAP = 1000;

  // How much of each layout opens unasked. Four headlines is the most a topic
  // section can show without the next topic falling off the screen; three is
  // the same judgement in a four-column board.
  var TOPIC_PREVIEW = 4;
  var SOURCE_PREVIEW = 3;
  var FEED_PAGE = 30;

  // Today is the last three days, ranked by score. The scraper keeps two weeks
  // (scraper.py ARTICLE_HORIZON_DAYS), and ranked by score alone a strong
  // month-old post outranked this morning's news. A quiet stretch widens the
  // window to a week rather than leaving the page thin. A search ignores the
  // window: looking for a story is not the same as reading today's.
  var TODAY_DAYS = 3;
  var TODAY_WIDE_DAYS = 7;
  var TODAY_MIN = FEED_PAGE;
  // Topic cards lead with the past week and fill from older stories after
  // it, so a quiet topic still has headlines but never leads with old ones.
  var TOPIC_FRESH_DAYS = 7;

  // The front page bands by rank, not by score: real scores bunch together
  // (90, 90, 90, 86, then seventeen between 80 and 84), so fixed thresholds
  // would leave a top band of one. Positions are 1-based and inclusive.
  var HERO_SIZE = 3;
  var BANDS = [
    { key: 'top',   label: 'Top picks',    from: 4,  to: 8 },
    { key: 'worth', label: 'Worth a look', from: 9,  to: 20 },
    { key: 'rest',  label: 'The rest',     from: 21, to: Infinity }
  ];
  var REST_COLUMNS = 2;

  // Publisher text that is a bot wall or newsletter boilerplate rather than a
  // summary of the story.
  var JUNK_SUMMARY = /not a robot|click the box|^welcome to|subscribe now|^curated weekly/i;
  // The scraper's own placeholder (scraper.py LEGACY_SUMMARY_PREFIX).
  var GENERATED_SUMMARY_PREFIX = 'Headline picked up from ';

  // Titles never reach the page: they name the view for the document outline
  // and for anything reading the page aloud.
  var VIEW_TITLES = {
    today: 'Today',
    latest: 'Latest',
    topics: 'Topics',
    sources: 'Sources'
  };

  var KNOWN_CATEGORIES = [
    'Security', 'Policy & Regulation', 'Funding & M&A', 'Chips & Hardware',
    'Crypto & Fintech', 'Science & Space', 'AI Research', 'Models & Releases',
    'AI Tools & Agents', 'Engineering & Open Source', 'Big Tech',
    'Business & Markets', 'Other'
  ];

  var CATEGORY_ORDER = [
    'Chips & Hardware', 'Funding & M&A', 'Big Tech', 'Models & Releases',
    'Policy & Regulation', 'Crypto & Fintech', 'Security', 'AI Research',
    'Enterprise AI', 'Data & Infrastructure', 'AI Tools & Agents',
    'Engineering & Open Source', 'Science & Space', 'Business & Markets', 'Other'
  ];

  var state = {
    articles: [],
    pending: null,          // fetched but withheld so the list never jumps
    pendingCount: 0,
    stats: null,
    health: null,
    thresholds: { high: 75, mid: 60 },
    view: 'today',
    minScore: 0,
    query: '',
    source: '',
    categories: [],  // picked topics, in the order they were picked; any of them passes
    status: 'loading',      // loading | ready | error
    pollFailures: 0,
    lastSync: null,
    selectedId: null,
    expandedId: null,
    // Which topic sections and source cards the reader has opened past their
    // preview. Names, not indexes, so a rescrape cannot expand the wrong one.
    openTopics: {},
    openSources: {},
    limit: FEED_PAGE,
    todayDays: TODAY_DAYS,  // the window Today is showing; 0 while searching
    job: null,
    jobTimer: null,
    adminToken: '',        // deliberately memory-only
    adminSources: {},
    sourceToolJob: null,
    sourceToolTimer: null,
    offlineSnapshot: false
  };

  var el = {};
  [
    'grid', 'reading', 'search', 'scoreSwitch', 'viewSwitch', 'dateline',
    'themeBtn', 'resultCount', 'toasts',
    'status', 'statusChip', 'statusChipText', 'statusPanel',
    'statusPanelList', 'statusPanelAction', 'helpBtn',
    'progress', 'progressBar', 'progressLabel',
    'filters', 'topics', 'topicsBtn', 'topicsCount', 'topicsPanel', 'newPill', 'moreBtn',
    'moreMenu', 'markReadBtn', 'sourcesDialog', 'helpDialog', 'sourceList',
    'sourcesSummary', 'addSource', 'addSourceForm', 'discoverSourceBtn',
    'testSourceBtn', 'testPreview', 'sourceDiscovery', 'sourceType',
    'sourceFeedUrl', 'sourceSelector', 'sourceFallback', 'categorySelect',
    'refreshFromDialog', 'viewTitle', 'catIndex',
    'catIndexNav', 'jumpBar', 'jump', 'adminToken', 'adminStatus', 'stateFile'
  ].forEach(function (id) { el[id] = document.getElementById(id); });

  /* == Escaping =============================================================
     Titles and links come from third-party pages, so never trust them as
     markup. */

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(value) {
    try {
      var parsed = new URL(value, window.location.origin);
      return ['http:', 'https:'].indexOf(parsed.protocol) !== -1 ? parsed.href : '#';
    } catch (error) {
      return '#';
    }
  }

  // Escapes `text` while wrapping every case-insensitive hit of `query` in a
  // <mark>. Slicing happens on the raw string so escaping can never split an
  // entity in half.
  function highlight(text, query) {
    var raw = String(text == null ? '' : text);
    if (!query) return escapeHtml(raw);

    var haystack = raw.toLowerCase();
    var needle = query.toLowerCase();
    var out = '';
    var cursor = 0;
    var hit = haystack.indexOf(needle);

    while (hit !== -1) {
      out += escapeHtml(raw.slice(cursor, hit));
      out += '<mark>' + escapeHtml(raw.slice(hit, hit + needle.length)) + '</mark>';
      cursor = hit + needle.length;
      hit = haystack.indexOf(needle, cursor);
    }

    return out + escapeHtml(raw.slice(cursor));
  }

  /* == Preferences and local state ========================================= */

  function readPref(key, fallback) {
    try {
      var value = localStorage.getItem(key);
      return value === null ? fallback : value;
    } catch (error) {
      return fallback;
    }
  }

  function writePref(key, value) {
    try { localStorage.setItem(key, value); } catch (error) { /* private mode */ }
  }

  function readJson(key, fallback) {
    try {
      var value = JSON.parse(localStorage.getItem(key));
      return value == null ? fallback : value;
    } catch (error) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (error) { /* full */ }
  }

  // Read and hidden are per-person and the server has no accounts, so they
  // live here. Ids are kept newest-first and truncated, which bounds the
  // storage without a migration.
  var store = {
    read: readJson('hs.read', []),
    hidden: readJson('hs.hidden', []),
    pinned: readJson('hs.pinned', [])
  };

  var readIndex = {};
  store.read.forEach(function (id) { readIndex[id] = true; });
  var hiddenIndex = {};
  store.hidden.forEach(function (id) { hiddenIndex[id] = true; });
  var pinnedIndex = {};
  store.pinned.forEach(function (name) { pinnedIndex[name] = true; });


  function isRead(id) { return readIndex[id] === true; }
  function isHidden(id) { return hiddenIndex[id] === true; }
  function isPinned(name) { return pinnedIndex[name] === true; }

  // Pinning only moves a category to the front of the grid. Categories are a
  // closed taxonomy of a dozen or so names, so this set needs no cap.
  function togglePinned(name) {
    if (isPinned(name)) {
      delete pinnedIndex[name];
      store.pinned = store.pinned.filter(function (existing) { return existing !== name; });
    } else {
      pinnedIndex[name] = true;
      store.pinned.push(name);
    }
    writeJson('hs.pinned', store.pinned);
    return isPinned(name);
  }

  function markRead(id, read) {
    if (read === isRead(id)) return false;
    if (read) {
      readIndex[id] = true;
      store.read.unshift(id);
      if (store.read.length > READ_CAP) {
        store.read.slice(READ_CAP).forEach(function (old) { delete readIndex[old]; });
        store.read = store.read.slice(0, READ_CAP);
      }
    } else {
      delete readIndex[id];
      store.read = store.read.filter(function (existing) { return existing !== id; });
    }
    writeJson('hs.read', store.read);
    return true;
  }

  /* -- What is new since the last visit ----------------------------------
     A headline is NEW when High Signal first saw it after the reader's
     previous visit. The visit is stamped when the page is hidden or closed,
     and the baseline it is compared against is pinned for the life of the
     tab, so reloading mid-read does not wipe the tags the reader came back
     for. A first visit has no baseline, so nothing is NEW. */

  var previousVisit = (function () {
    var pinned = null;
    try { pinned = sessionStorage.getItem('hs.visitBaseline'); } catch (error) { /* blocked */ }
    if (pinned === null) {
      pinned = readPref('hs.lastVisit', '');
      try { sessionStorage.setItem('hs.visitBaseline', pinned); } catch (error) { /* blocked */ }
    }
    return parseDate(pinned);
  })();

  function stampVisit() {
    writePref('hs.lastVisit', new Date().toISOString());
  }

  function isNew(article) {
    if (!previousVisit || isRead(article.id)) return false;
    var seen = parseDate(article.first_seen) || parseDate(article.timestamp);
    return Boolean(seen && seen > previousVisit);
  }

  function toggleHidden(id) {
    if (isHidden(id)) {
      delete hiddenIndex[id];
      store.hidden = store.hidden.filter(function (existing) { return existing !== id; });
    } else {
      hiddenIndex[id] = true;
      store.hidden.unshift(id);
      store.hidden = store.hidden.slice(0, HIDDEN_CAP);
    }
    writeJson('hs.hidden', store.hidden);
  }

  /* -- Moving reading state between addresses -----------------------------
     localStorage is scoped to one origin, so a reader who follows the site to
     a new hostname arrives with nothing. This exports the lists as a file and
     merges one back in. Merging, not replacing: importing an old file should
     never throw away what has been read since. Files from before Saved was
     retired still load; their `saved` list is ignored. */

  var STATE_FILE_KIND = 'high-signal-reading-state';

  function readingStateDocument() {
    return {
      kind: STATE_FILE_KIND,
      version: 1,
      exported_at: new Date().toISOString(),
      origin: location.origin,
      read: store.read,
      hidden: store.hidden,
      pinned: store.pinned
    };
  }

  function idList(value, cap) {
    if (!Array.isArray(value)) return [];
    var out = [];
    var seen = {};
    value.forEach(function (entry) {
      if (typeof entry !== 'string' || !entry || seen[entry]) return;
      seen[entry] = true;
      if (out.length < cap) out.push(entry);
    });
    return out;
  }

  function mergeReadingState(document) {
    if (!document || typeof document !== 'object' || document.kind !== STATE_FILE_KIND) {
      throw new Error('That file is not a High Signal reading state export.');
    }
    var added = { read: 0, hidden: 0, pinned: 0 };

    idList(document.read, READ_CAP).forEach(function (id) {
      if (isRead(id)) return;
      readIndex[id] = true;
      store.read.push(id);
      added.read += 1;
    });
    store.read = store.read.slice(0, READ_CAP);

    idList(document.hidden, HIDDEN_CAP).forEach(function (id) {
      if (isHidden(id)) return;
      hiddenIndex[id] = true;
      store.hidden.push(id);
      added.hidden += 1;
    });
    store.hidden = store.hidden.slice(0, HIDDEN_CAP);

    idList(document.pinned, 100).forEach(function (name) {
      if (isPinned(name)) return;
      pinnedIndex[name] = true;
      store.pinned.push(name);
      added.pinned += 1;
    });

    // Rebuild the indexes the caps may have trimmed, then persist once.
    readIndex = {};
    store.read.forEach(function (id) { readIndex[id] = true; });
    hiddenIndex = {};
    store.hidden.forEach(function (id) { hiddenIndex[id] = true; });

    writeJson('hs.read', store.read);
    writeJson('hs.hidden', store.hidden);
    writeJson('hs.pinned', store.pinned);
    return added;
  }

  /* == Formatting ========================================================== */

  function scoreTone(score) {
    if (score >= state.thresholds.high) return 'jade';
    if (score >= state.thresholds.mid) return 'amber';
    return 'red';
  }

  function plural(count, noun, pluralNoun) {
    if (count === 1) return count + ' ' + noun;
    return count + ' ' + (pluralNoun || noun + 's');
  }

  function parseDate(value) {
    if (!value) return null;
    var date = new Date(value);
    return isNaN(date.getTime()) ? null : date;
  }

  function shortAge(ms) {
    var minutes = Math.round(ms / 60000);
    if (minutes < 1) return 'now';
    if (minutes < 60) return minutes + 'm';
    var hours = Math.round(minutes / 60);
    if (hours < 24) return hours + 'h';
    var days = Math.round(hours / 24);
    if (days < 8) return days + 'd';
    var weeks = Math.round(days / 7);
    if (weeks < 6) return weeks + 'w';
    return Math.round(days / 30) + 'mo';
  }

  function relativePast(date) {
    if (!date) return 'never synced';
    var minutes = Math.round((Date.now() - date.getTime()) / 60000);
    if (minutes < 1) return 'updated just now';
    if (minutes < 60) return 'updated ' + plural(minutes, 'min') + ' ago';
    return 'updated ' + plural(Math.round(minutes / 60), 'hr') + ' ago';
  }

  var DAY_FORMAT = { day: 'numeric', month: 'short' };

  function formatDay(date) {
    try {
      return date.toLocaleDateString(undefined, DAY_FORMAT);
    } catch (error) {
      return date.toDateString().slice(4, 10);
    }
  }

  // Most scraped pages publish no date, so recency has two meanings and the UI
  // must not blur them: a real publish time reads "2h", a first-sighting reads
  // "2h" in a muted style with the distinction spelled out on hover.
  function ageOf(article) {
    var published = parseDate(article.published);
    if (published) {
      var precise = article.published_precision === 'exact';
      return {
        date: published,
        text: precise ? shortAge(Date.now() - published.getTime()) : formatDay(published),
        title: 'Published ' + published.toLocaleString(),
        estimated: false
      };
    }

    var seen = parseDate(article.first_seen) || parseDate(article.timestamp);
    if (!seen) return { date: null, text: '', title: '', estimated: true };

    return {
      date: seen,
      text: shortAge(Date.now() - seen.getTime()),
      title: 'This source publishes no date. First seen by High Signal '
             + seen.toLocaleString(),
      estimated: true
    };
  }

  // Day precision is only useful while the reader still thinks in days. Older
  // items collapse to months, which turned a 28-header wall into four.
  function dayBucket(date) {
    if (!date) return 'Undated';
    var now = new Date();
    var startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var days = Math.floor((startOfToday - new Date(
      date.getFullYear(), date.getMonth(), date.getDate())) / 86400000);
    if (days <= 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 7) return 'Earlier this week';

    var options = date.getFullYear() === now.getFullYear()
      ? { month: 'long' }
      : { month: 'long', year: 'numeric' };
    try {
      return date.toLocaleDateString(undefined, options);
    } catch (error) {
      return formatDay(date);
    }
  }

  /* == Corpus ============================================================== */

  function categoryOf(article) {
    return article.category || UNCATEGORIZED;
  }

  function scoreOf(article) {
    return article.signal_score || 0;
  }

  function corpus() {
    return state.articles;
  }

  function isPaged() {
    return state.view === 'today' || state.view === 'latest';
  }

  // The query matches the source name as well as the title, so typing
  // "techmeme" narrows the page to one source without leaving the view.
  // state.articles is kept in signal order; Latest re-sorts its own copy.
  //
  // `anyTopic` leaves the topic filter out, for the topic bar: its counts say
  // what each topic would show, not what the current one already does.
  function passesFilters(article, query, anyTopic) {
    if (isHidden(article.id)) return false;
    if (scoreOf(article) < state.minScore) return false;
    if (state.source && article.source !== state.source) return false;
    if (!anyTopic && state.categories.length && state.categories.indexOf(categoryOf(article)) === -1) return false;
    if (!query) return true;
    return String(article.title || '').toLowerCase().indexOf(query) !== -1 ||
           String(article.source || '').toLowerCase().indexOf(query) !== -1;
  }

  function visibleArticles() {
    var query = state.query.trim().toLowerCase();

    var articles = corpus().filter(function (article) {
      return passesFilters(article, query, false);
    });
    if (state.view === 'today') return todayWindow(articles, query);
    return state.view === 'latest' ? sortedDashboardArticles(articles, 'recent') : articles;
  }

  // Undated stories count as recent: with neither a publish date nor a first
  // sighting there is nothing to age them by, and the scraper stamps every
  // story it keeps with one or the other.
  function withinDays(article, days) {
    var date = ageOf(article).date;
    return !date || Date.now() - date.getTime() <= days * 86400000;
  }

  function todayWindow(articles, query) {
    if (query) {
      state.todayDays = 0;
      return articles;
    }
    var days = [TODAY_DAYS, TODAY_WIDE_DAYS];
    var recent = [];
    for (var i = 0; i < days.length; i++) {
      state.todayDays = days[i];
      recent = articles.filter(function (article) {
        return withinDays(article, state.todayDays);
      });
      if (recent.length >= TODAY_MIN) break;
    }
    return recent;
  }

  // Stable: both halves keep their score order.
  function freshFirst(articles, days) {
    var fresh = [];
    var older = [];
    articles.forEach(function (article) {
      (withinDays(article, days) ? fresh : older).push(article);
    });
    return fresh.concat(older);
  }

  // What is actually on the page right now. Today and Latest page themselves,
  // so "copy visible links" and "mark everything shown as read" have to mean
  // the rows the reader can see, not the whole filtered corpus behind them.
  function renderedArticles() {
    var articles = visibleArticles();
    return isPaged() ? articles.slice(0, state.limit) : articles;
  }

  function corpusTotal() {
    return corpus().filter(function (a) { return !isHidden(a.id); }).length;
  }

  // Expanding a section is a reading decision, not a filter, so it survives a
  // rescrape and is deliberately not written to localStorage or the URL.
  function toggleOpen(set, name, anchorPrefix) {
    var closing = set[name] === true;
    if (closing) delete set[name];
    else set[name] = true;

    var offset = window.scrollY;
    render();
    // Collapsing pulls the page up from under the reader, so put them back at
    // the head of the section they just closed. Expanding adds below the fold
    // and needs nothing but the scroll position they already had.
    if (closing) scrollToAnchor(anchorPrefix + slug(name), true);
    else window.scrollTo(0, offset);
  }

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function scrollToAnchor(id, instant) {
    var smooth = !instant && !reducedMotion.matches;
    var options = { behavior: smooth ? 'smooth' : 'auto', block: 'start' };
    if (id === 'top') {
      window.scrollTo({ top: 0, behavior: options.behavior });
      return;
    }
    var target = document.getElementById(id);
    if (target) target.scrollIntoView(options);
  }

  // Buckets articles by `key`, biggest bucket first, then alphabetically, with
  // the catch-all category pinned last so it never leads the page.
  function groupBy(articles, key) {
    var buckets = {};
    var names = [];

    articles.forEach(function (article) {
      var name = key(article);
      if (!buckets[name]) {
        buckets[name] = [];
        names.push(name);
      }
      buckets[name].push(article);
    });

    names.sort(function (a, b) {
      if (a === UNCATEGORIZED) return 1;
      if (b === UNCATEGORIZED) return -1;
      return buckets[b].length - buckets[a].length || a.localeCompare(b);
    });

    return names.map(function (name) {
      var items = buckets[name].slice().sort(function (a, b) {
        return scoreOf(b) - scoreOf(a);
      });
      return { name: name, articles: items };
    });
  }

  function distinct(articles, key) {
    var seen = {};
    var count = 0;
    articles.forEach(function (article) {
      var value = key(article);
      if (!seen[value]) {
        seen[value] = true;
        count++;
      }
    });
    return count;
  }

  function articleById(id) {
    var pool = corpus();
    for (var i = 0; i < pool.length; i++) {
      if (pool[i].id === id) return pool[i];
    }
    return null;
  }

  function activeFilters() {
    var pills = [];
    if (state.query.trim()) pills.push({ kind: 'query', label: '“' + state.query.trim() + '”' });
    if (state.minScore) pills.push({ kind: 'score', label: 'score ' + state.minScore + '+' });
    if (state.source) pills.push({ kind: 'source', label: state.source });
    state.categories.forEach(function (name) {
      pills.push({ kind: 'category', label: name, value: name });
    });
    return pills;
  }

  function isFiltered() {
    return activeFilters().length > 0;
  }

  // The pills speak for the filters that have no control of their own. The
  // signal floor is switched on in plain sight beside the tabs, and the search
  // box shows its own query, so a pill for either is the same state said
  // twice.
  function pillFilters() {
    return activeFilters().filter(function (pill) {
      return pill.kind !== 'score' && pill.kind !== 'query';
    });
  }

  /* == Rendering ===========================================================
     The markup is the design system's (static/css/components.css, hs-
     classes; /lab section 08 shows every piece). Each renderer still says
     exactly what it said before; only the clothes changed. Every story is
     wearing its category's ink, mark and picture, from categories.js. */

  var SPRITE = document.body.dataset.sprite || '/static/symbols.svg';
  var FALLBACK_STYLE = { ink: 'char', symbol: 'cat-other', generator: 'radial' };

  function icon(id, className) {
    return '<svg class="hs-symbol' + (className ? ' ' + className : '') + '" aria-hidden="true">' +
           '<use href="' + SPRITE + '#' + id + '"/></svg>';
  }

  function categoryStyle(name) {
    return window.HSDesign ? window.HSDesign.categoryStyle(name) : FALLBACK_STYLE;
  }

  function inkClass(name) {
    return 'hs-ink-' + categoryStyle(name).ink;
  }

  // A host for a picture: app-pictures.js finds these after every render and
  // draws the category's generator into them, seeded so a story keeps its
  // picture. Without that module they stay empty and nothing else changes.
  function pictureAttrs(name, seed) {
    return ' data-gen="' + escapeHtml(categoryStyle(name).generator) + '"' +
      ' data-seed="' + escapeHtml(seed) + '"';
  }

  function slug(name) {
    return String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'x';
  }

  // Metadata under a headline is a sentence, not a row of pills: plain words at
  // one size, separated by a middle dot. The two that filter are still buttons,
  // they just do not dress like one.
  function metaLine(parts) {
    return parts.filter(Boolean).join('<span class="hs-meta__dot" aria-hidden="true">·</span>');
  }

  function metaFilter(kind, value, className) {
    return '<button type="button" tabindex="-1" class="hs-textbtn' +
      (className ? ' ' + className : '') +
      '" data-act="filter-' + kind + '" data-value="' + escapeHtml(value) +
      '" title="Show only ' + escapeHtml(value) + '">' + escapeHtml(value) + '</button>';
  }

  function metaSource(article) {
    return metaFilter('source', article.source, '');
  }

  function metaTopic(article) {
    return metaFilter('category', categoryOf(article), '');
  }

  function metaAge(article, ago) {
    var age = ageOf(article);
    if (!age.text) return '';
    var text = ago && /^\d+(m|h|d|w|mo)$/.test(age.text) ? age.text + ' ago' : age.text;
    return '<span' + (age.estimated ? ' class="hs-meta__est"' : '') +
      ' title="' + escapeHtml(age.title) + '">' + escapeHtml(text) + '</span>';
  }

  function metaAlso(article) {
    var also = article.also_in || [];
    if (!also.length) return '';
    return '<span title="Also carried by ' +
      escapeHtml(also.join(', ')) + '">+' + also.length + '</span>';
  }

  // Per-row controls are deliberately out of the tab sequence. With a few
  // hundred rows, five tab stops each would put the app's own controls hundreds
  // of presses away; the keyboard reaches these through j/k plus x, m and
  // Space instead, and the search box filters by source name as well.
  //
  // Each names itself and its key in a tip of its own (data-tip, drawn by
  // the CSS) rather than a title: the browser's tooltip waits a second and
  // often never comes, and an icon alone does not say what it does.
  function iconButton(action, iconId, label, key, extra) {
    return '<button type="button" tabindex="-1" class="hs-rowbtn" data-act="' + action + '"' +
      ' aria-label="' + escapeHtml(label) + '"' +
      ' data-tip="' + escapeHtml(label + (key ? ' · ' + key : '')) + '"' + (extra || '') + '>' +
      icon(iconId) + '</button>';
  }

  /* -- Why this score ----------------------------------------------------
     A score is built one way: the source sets where it starts (its tier),
     then the headline adds and takes away (scraper.py score_headline). So it
     is drawn as one 0-100 bar: the source in ink, each boost after it in
     grey, and penalties in a striped lane underneath, eating back from the
     top. Every piece drops a line to its own number and reason. The piece
     furthest right takes the top row, so a label only ever runs under lines
     that have already stopped. Where there is no room beside the bar (a
     phone, a narrow card), the same pieces are a list under it instead. */

  // The source first, then each boost from where the last one ended, then
  // each penalty eating back from the top. Deltas always sum to the score.
  function scorePieces(article) {
    var reasons = article.score_reasons || [];
    var pieces = [];
    var at = 0;
    reasons.forEach(function (reason) {
      if (reason.kind !== 'source') return;
      var parts = String(reason.label).split(' -- ');
      pieces.push({ kind: 'source', from: 0, to: reason.delta, delta: reason.delta,
                    label: parts[0], sub: parts[1] || '' });
      at = reason.delta;
    });
    reasons.forEach(function (reason) {
      if (reason.kind === 'source' || !(reason.delta > 0)) return;
      pieces.push({ kind: 'boost', from: at, to: at + reason.delta, delta: reason.delta, label: reason.label });
      at += reason.delta;
    });
    reasons.forEach(function (reason) {
      if (reason.kind === 'source' || !(reason.delta < 0)) return;
      pieces.push({ kind: 'penalty', from: at + reason.delta, to: at, delta: reason.delta, label: reason.label });
      at += reason.delta;
    });
    return pieces;
  }

  function signed(piece) {
    if (piece.kind === 'source') return String(piece.delta);
    return (piece.delta > 0 ? '+' : '−') + Math.abs(piece.delta);
  }

  function pieceLabel(piece) {
    return '<span class="hs-why__what">' + escapeHtml(piece.label) +
      (piece.sub ? ' <span class="hs-why__sub">· ' + escapeHtml(shortTier(piece.sub)) + '</span>' : '') +
      '</span>';
  }

  // "first-party, high-signal source" says the same as "first-party" here.
  function shortTier(tier) {
    return String(tier).split(',')[0].replace(/ or aggregator$/, '').replace(/^general tech press$/, 'general press');
  }

  function clampPct(value) {
    return Math.max(0, Math.min(100, value));
  }

  function renderScoreBreakdown(article) {
    var pieces = scorePieces(article);
    if (!pieces.length) {
      return '<p class="hs-detail__empty">This headline was cached before scores '
           + 'became itemised. It will pick up a breakdown on the next scrape.</p>';
    }
    var score = scoreOf(article);
    var high = score >= HIGH_SIGNAL;
    var penalties = pieces.some(function (piece) { return piece.kind === 'penalty'; });

    var bar = '<div class="hs-why__bar' + (penalties ? ' hs-why__bar--penalties' : '') + '" aria-hidden="true">' +
      pieces.map(function (piece) {
        return '<i class="hs-why__piece hs-why__piece--' + piece.kind + '"' +
          ' style="left:' + clampPct(piece.from) + '%;width:' + (clampPct(piece.to) - clampPct(piece.from)) + '%"></i>';
      }).join('') +
      '<i class="hs-why__at" style="left:' + clampPct(score) + '%"></i>' +
      '<i class="hs-why__line" style="left:' + HIGH_SIGNAL + '%"><span>high signal · ' + HIGH_SIGNAL + '</span></i>' +
    '</div>';

    var order = pieces.slice().sort(function (a, b) {
      return (b.from + b.to) - (a.from + a.to);
    });
    var hanging = order.map(function (piece, row) {
      var x = clampPct((piece.from + piece.to) / 2);
      var style = ' style="--x:' + x.toFixed(2) + ';--row:' + row + '"';
      var kind = piece.kind === 'penalty' ? ' hs-why__hang--penalty' : '';
      return '<span class="hs-why__hang' + kind + '"' + style + '>' +
        '<b class="hs-why__num">' + signed(piece) + '</b>' + pieceLabel(piece) + '</span>';
    }).join('');

    var listRow = function (piece) {
      return '<li class="hs-why__item hs-why__item--' + piece.kind + '">' +
        '<span class="hs-why__swatch" aria-hidden="true"></span>' +
        '<b class="hs-why__num">' + signed(piece) + '</b>' + pieceLabel(piece) + '</li>';
    };
    var list =
      '<p class="hs-why__group">Starts from the source</p>' +
      '<ul class="hs-why__list">' + pieces.filter(function (p) { return p.kind === 'source'; }).map(listRow).join('') + '</ul>' +
      (pieces.length > 1
        ? '<p class="hs-why__group">The headline</p>' +
          '<ul class="hs-why__list">' + pieces.filter(function (p) { return p.kind !== 'source'; }).map(listRow).join('') + '</ul>'
        : '');

    return '<section class="hs-why" aria-label="Why this score">' +
      '<div class="hs-why__head">' +
        '<span class="hs-why__score">' + score + '<small>/100</small></span>' +
        '<span class="hs-why__verdict' + (high ? '' : ' hs-why__verdict--low') + '">' +
          (high ? 'HIGH SIGNAL' : 'below high signal') + '</span>' +
      '</div>' +
      '<div class="hs-why__chart" style="--rows:' + order.length + '">' +
        '<div class="hs-why__track">' + bar + '</div>' +
        '<div class="hs-why__hanging" aria-hidden="true">' + hanging + '</div>' +
        '<div class="hs-why__ends" aria-hidden="true"><span>0</span><span>100</span></div>' +
      '</div>' +
      '<div class="hs-why__legend">' + list + '</div>' +
    '</section>';
  }

  function shortDate(date) {
    return date.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }

  // The panel under an opened story: what it says and why it scored that in
  // the main column; what you can do with it in a rail beside them, with the
  // few facts that are left at the rail's foot.
  function renderDetail(article) {
    var age = ageOf(article);
    var also = (article.also_in || []);
    var read = isRead(article.id);
    var summary = article.summary || (
      article.summary_error
        ? 'Summary unavailable. Open the original for the full story.'
        : 'Fetching publisher summary...'
    );
    var fetching = !article.summary && !article.summary_error;
    var fetched = parseDate(article.last_fetched_at);
    var facts = [
      age.date ? (age.estimated ? 'First seen ' : 'Published ') + shortDate(age.date) : null,
      also.length ? 'Also in ' + also.join(', ') : 'No other sources yet',
      article.is_stale ? 'Source fetch failed; this copy is from ' +
        (fetched ? shortDate(fetched) : 'an earlier run') : null
    ].filter(Boolean);

    return '<div class="hs-detail"><div class="hs-detail__body">' +
      '<div class="hs-detail__main">' +
        (fetching
          ? '<p class="hs-detail__summary hs-detail__summary--pending">' + '<span class="hs-orb-host" data-orb="20"></span>' + escapeHtml(summary) + '</p>'
          : '<p class="hs-detail__summary">' + escapeHtml(decodeEntities(summary)) + '</p>') +
        renderScoreBreakdown(article) +
      '</div>' +
      '<div class="hs-detail__rail">' +
        '<a class="hs-railbtn hs-railbtn--solid" href="' + escapeHtml(safeUrl(article.link)) + '"' +
        ' target="_blank" rel="noopener noreferrer" data-act="open">' + icon('ui-arrow-out') +
          '<span>Open original<small>' + escapeHtml(article.source) + '</small></span></a>' +
        '<button type="button" class="hs-railbtn" data-act="toggle-read" aria-pressed="' + (read ? 'true' : 'false') + '">' +
          icon('ui-read') + '<span>' + (read ? 'Mark unread' : 'Mark read') + '<small>or press m</small></span></button>' +
        '<button type="button" class="hs-railbtn" data-act="filter-source" data-value="' + escapeHtml(article.source) + '">' +
          icon('ui-chevrons') + '<span>More from ' + escapeHtml(article.source) + '<small>only this source</small></span></button>' +
        '<p class="hs-detail__facts">' + facts.map(function (fact) {
          return '<span>' + escapeHtml(fact) + '</span>';
        }).join('') + '</p>' +
      '</div>' +
    '</div></div>';
  }

  // A row carries whatever context its surroundings do not, and never more than
  // one line of it. The headline is the same size in every layout; only the
  // sentence under it changes -- source and topic in Latest, source and date
  // inside a topic section, topic and date inside a source card, where the card
  // header has already said the publisher's name.
  //
  // Inside a topic or source card the card already wears the ink, so the row
  // drops its swatch (`plain`).
  function renderRow(article, query, options) {
    var opts = options || {};
    var read = isRead(article.id);
    var open = state.expandedId === article.id;
    var category = categoryOf(article);
    var variant = opts.card ? ' hs-item--card hs-cut-sm' : (opts.plain ? ' hs-item--plain' : '');
    return '<li' + storyAttrs(article, 'hs-item' + variant + ' ' + inkClass(category)) + '>' +
      // A card wears its category as an ink tab with the category's mark.
      (opts.card ? '<span class="hs-item__tab" aria-hidden="true">' +
        icon(categoryStyle(category).symbol) + '</span>' : '') +
      (opts.plain || opts.card ? '' : '<span class="hs-swatch" aria-hidden="true"></span>') +
      '<div>' +
        '<h3 class="hs-item__title">' + storyLink(article, query) + '</h3>' +
        '<p class="hs-meta">' + metaLine([opts.meta || '', staleNote(article)]) +
          (opts.withNew ? newTag(article) : '') + readMark() + '</p>' +
      '</div>' +
      '<div class="hs-item__end">' +
        '<div class="hs-item__tools">' +
          iconButton('expand', 'ui-chevron', open ? 'Close details' : 'Details and score', 'Space',
                     ' aria-expanded="' + (open ? 'true' : 'false') + '"') +
          iconButton('toggle-read', 'ui-read', read ? 'Mark unread' : 'Mark read', 'm') +
          iconButton('hide', 'ui-hide', 'Hide this headline', 'x') +
        '</div>' +
        (opts.flag ? signalFlag(article) : '') +
      '</div>' +
      detailFor(article) +
    '</li>';
  }

  /* -- Today and Latest ---------------------------------------------------
     The front page is one idea: visual weight follows rank and never goes
     back up. The lead is a big ink panel beside its headline, then two inked
     cards; then three bands, each a visible step lighter than the one above
     -- posters, a list, then a three-column index of titles. Latest is the
     same corpus newest first, at the list's weight. */

  // Markup inside a textarea is parsed as text, so this decodes entities
  // (&nbsp; &amp; &#8217;) without ever building an element from the input.
  // The result is escaped again on the way out like any other text.
  var entityDecoder = document.createElement('textarea');

  function decodeEntities(text) {
    entityDecoder.innerHTML = text;
    return entityDecoder.value;
  }

  // A summary line is shown only when it is the publisher's own words about
  // this story: not missing, not the app's placeholder, not a bot wall or a
  // newsletter's welcome paragraph.
  function usableSummary(article) {
    var raw = String(article.summary || '').trim();
    if (!raw || !article.summary_source) return '';
    if (raw.indexOf(GENERATED_SUMMARY_PREFIX) === 0) return '';
    if (raw === article.source + ': ' + article.title) return '';
    var text = decodeEntities(raw).replace(/\s+/g, ' ').trim();
    if (!text || JUNK_SUMMARY.test(text)) return '';
    return text;
  }

  // Always in the markup and shown by [data-read='true'], so reading a story
  // marks it at once, without waiting for the next render.
  function readMark() {
    return '<span class="hs-readmark">✓ Read</span>';
  }

  function newTag(article) {
    if (!isNew(article)) return '';
    return '<span class="hs-newtag" title="First seen since your last visit">NEW</span>';
  }

  function staleNote(article) {
    return article.is_stale
      ? '<span class="hs-stale" title="The latest source fetch failed; this is the last successful copy">' +
        icon('st-stale') + 'stale copy</span>'
      : '';
  }

  // Every story carries the same hooks: data-item for j/k, data-id for the
  // actions, data-read for the muted title.
  function storyAttrs(article, className) {
    return ' class="' + className + '" data-item data-id="' + escapeHtml(article.id) + '"' +
      ' data-read="' + (isRead(article.id) ? 'true' : 'false') + '"' +
      (state.selectedId === article.id ? ' data-selected="true"' : '');
  }

  function storyLink(article, query) {
    return '<a class="hs-story__link" href="' + escapeHtml(safeUrl(article.link)) + '"' +
      ' target="_blank" rel="noopener noreferrer" data-act="open">' +
      highlight(article.title, query) + '</a>';
  }

  // The number reads as plain type, but it is still the door to its own
  // arithmetic, the same as the score on every other row.
  function scoreButton(article, className) {
    var score = scoreOf(article);
    return '<button type="button" tabindex="-1" class="hs-textbtn ' + className + '" data-act="expand"' +
      ' aria-expanded="' + (state.expandedId === article.id ? 'true' : 'false') + '"' +
      ' title="Why ' + score + '? Open the score breakdown"' +
      ' aria-label="Signal score ' + score + '. Open the breakdown">' + score + '</button>';
  }

  function detailFor(article) {
    return state.expandedId === article.id ? renderDetail(article) : '';
  }

  // Cards too narrow to hold a breakdown (posters, the rest's columns) open it
  // under their band instead, full width.
  function bandDetail(items) {
    for (var i = 0; i < items.length; i++) {
      if (items[i].id === state.expandedId) {
        return '<div class="hs-band-detail" data-for="' + escapeHtml(items[i].id) + '">' +
          renderDetail(items[i]) + '</div>';
      }
    }
    return '';
  }

  function renderLead(article, query) {
    var score = scoreOf(article);
    var category = categoryOf(article);
    var expanded = state.expandedId === article.id;
    return '<article' + storyAttrs(article, 'hs-lead ' + inkClass(category)) + '>' +
      '<div class="hs-lead__plate hs-cut hs-inked"' + pictureAttrs(category, article.id) + '>' +
        '<div class="hs-lead__art"></div></div>' +
      '<div class="hs-lead__body">' +
        '<div class="hs-lead__kicker">' +
          '<span class="hs-lead__badge">' + score + ' SIGNAL</span>' +
          metaFilter('category', category, 'hs-lead__topic') +
        '</div>' +
        '<h3 class="hs-lead__title">' + storyLink(article, query) + '</h3>' +
        '<p class="hs-meta">' +
          metaLine([metaSource(article), metaAge(article, true), metaAlso(article),
                    staleNote(article)]) + readMark() +
        '</p>' +
        '<div class="hs-lead__actions">' +
          '<a class="hs-btn hs-btn--solid hs-cut-sm" href="' + escapeHtml(safeUrl(article.link)) + '"' +
          ' target="_blank" rel="noopener noreferrer" data-act="open">Read story ↗</a>' +
          '<button type="button" class="hs-btn hs-cut-sm" data-act="expand"' +
          ' aria-expanded="' + (expanded ? 'true' : 'false') + '">Why ' + score + '?</button>' +
        '</div>' +
      '</div>' +
      detailFor(article) +
    '</article>';
  }

  function renderSide(article, query) {
    var category = categoryOf(article);
    return '<article' + storyAttrs(article, 'hs-side hs-cut hs-inked ' + inkClass(category)) + '>' +
      '<div>' +
        '<div class="hs-side__kicker">' +
          scoreButton(article, 'hs-mono') + '<span aria-hidden="true">·</span>' +
          metaFilter('category', category, '') +
        '</div>' +
        '<h3 class="hs-side__title">' + storyLink(article, query) + '</h3>' +
        '<p class="hs-meta">' + metaLine([metaSource(article), metaAge(article)]) + readMark() + '</p>' +
      '</div>' +
      '<div class="hs-frame hs-side__plate"><span class="hs-frame__ticks"></span>' +
        '<div class="hs-side__art"' + pictureAttrs(category, article.id) + '></div></div>' +
      detailFor(article) +
    '</article>';
  }

  function renderPick(article, query) {
    var summary = usableSummary(article);
    var category = categoryOf(article);
    return '<li' + storyAttrs(article, 'hs-poster hs-cut hs-inked ' + inkClass(category)) + '>' +
      '<div class="hs-poster__glyph"' + pictureAttrs(category, article.id) + '></div>' +
      metaFilter('category', category, 'hs-poster__topic') +
      '<h3 class="hs-poster__title">' + storyLink(article, query) + '</h3>' +
      (summary ? '<p class="hs-poster__summary">' + escapeHtml(summary) + '</p>' : '') +
      '<div class="hs-poster__foot">' +
        '<p class="hs-meta">' +
          metaLine([metaSource(article), metaAge(article), metaAlso(article), staleNote(article)]) +
          newTag(article) + readMark() + '</p>' +
        scoreButton(article, 'hs-poster__score') +
      '</div>' +
    '</li>';
  }

  // Rows carry no number. Only the exceptions are marked: a story at or above
  // the line gets a small ink flag, the rest stay quiet. The exact score is
  // one click (or Space) away, in the breakdown. Only Latest, ordered by time,
  // is flagged: Today, topic cards and source cards are all ordered by score,
  // so there the flags would just stack up at the top of every list.
  function signalFlag(article) {
    var score = scoreOf(article);
    if (score < HIGH_SIGNAL) return '';
    return '<button type="button" tabindex="-1" class="hs-flag" data-act="expand"' +
      ' title="Signal score ' + score + '"' +
      ' aria-label="High signal, score ' + score + '. Open the breakdown">' +
      '<i aria-hidden="true"></i>High signal</button>';
  }

  function renderWorth(article, query, withTopic) {
    return renderRow(article, query, {
      withNew: true,
      flag: withTopic,
      card: withTopic,
      meta: metaLine([metaSource(article), withTopic ? metaTopic(article) : '',
                      metaAge(article), withTopic ? metaAlso(article) : ''])
    });
  }

  function renderRestItem(article, query) {
    return '<li' + storyAttrs(article, 'hs-restitem ' + inkClass(categoryOf(article))) + '>' +
      scoreButton(article, 'hs-restitem__score') +
      '<span class="hs-swatch" aria-hidden="true"></span>' +
      '<h3 class="hs-restitem__title">' + storyLink(article, query) + newTag(article) + readMark() + '</h3>' +
    '</li>';
  }

  // Column-down reading order, split as evenly as the count allows: the
  // first column takes the odd one, so eleven stories land 6 / 5.
  function renderRest(items, query) {
    var base = Math.floor(items.length / REST_COLUMNS);
    var extra = items.length % REST_COLUMNS;
    var columns = [];
    var cursor = 0;
    for (var c = 0; c < REST_COLUMNS; c++) {
      var size = base + (c < extra ? 1 : 0);
      columns.push(items.slice(cursor, cursor + size));
      cursor += size;
    }
    return '<div class="hs-rest">' + columns.map(function (column) {
      return '<ol class="hs-rest__col">' + column.map(function (article) {
        return renderRestItem(article, query);
      }).join('') + '</ol>';
    }).join('') + '</div>' + bandDetail(items);
  }

  // ◇ Label ······ range
  function bandHead(label, range) {
    return '<header class="hs-seclabel hs-bandhead">' + icon('ui-marker') +
      '<h2>' + escapeHtml(label) + '</h2>' +
      '<span class="hs-seclabel__leader" aria-hidden="true"></span>' +
      '<span>' + escapeHtml(range) + '</span>' +
    '</header>';
  }

  function renderLoadMore(shown, total) {
    if (shown >= total) return '';
    return '<div class="hs-loadmore">' +
      '<button type="button" class="hs-btn hs-cut-sm" data-act="load-more">' +
      'Load more · ' + shown + ' of ' + total + '</button></div>';
  }

  // `articles` is the page already cut to the current limit; `total` is how
  // many qualify. Bands are cut by position, so loading more only ever adds
  // to the last band and never moves a story between bands.
  function renderToday(articles, query, total) {
    var hero = articles.slice(0, HERO_SIZE);
    var out = '<section class="hs-hero" aria-label="Top stories">' +
      renderLead(hero[0], query) +
      (hero.length > 1
        ? '<div class="hs-sides">' + hero.slice(1).map(function (article) {
            return renderSide(article, query);
          }).join('') + '</div>'
        : '') +
    '</section>';

    BANDS.forEach(function (band) {
      var items = articles.slice(band.from - 1,
        band.to === Infinity ? undefined : band.to);
      if (!items.length) return;
      var last = band.from + items.length - 1;
      var range = '#' + band.from + (last > band.from ? '–' + last : '');
      var body;
      if (band.key === 'top') {
        body = '<ol class="hs-posters hs-bare">' + items.map(function (article) {
          return renderPick(article, query);
        }).join('') + '</ol>' + bandDetail(items);
      } else if (band.key === 'worth') {
        body = '<ol class="hs-list hs-cut">' + items.map(function (article) {
          return renderWorth(article, query, false);
        }).join('') + '</ol>';
      } else {
        body = renderRest(items, query);
      }
      out += '<section class="hs-band hs-band--' + band.key + '">' +
        bandHead(band.label, range) + body + '</section>';
    });

    return out + renderLoadMore(articles.length, total);
  }

  // Day headers only earn their space when the list is in date order, which
  // is the whole point of this view.
  function renderLatest(articles, query, total) {
    var groups = [];
    var current = null;
    articles.forEach(function (article) {
      var day = dayBucket(ageOf(article).date);
      if (!current || current.label !== day) {
        current = { label: day, articles: [] };
        groups.push(current);
      }
      current.articles.push(article);
    });

    return groups.map(function (group) {
      return '<section class="hs-band hs-band--day">' +
        bandHead(group.label, plural(group.articles.length, 'story', 'stories')) +
        '<ol class="hs-feed">' + group.articles.map(function (article) {
          return renderWorth(article, query, true);
        }).join('') + '</ol>' +
      '</section>';
    }).join('') + renderLoadMore(articles.length, total);
  }

  /* -- Categories --------------------------------------------------------- */

  function pinButton(name) {
    var pinned = isPinned(name);
    var label = (pinned ? 'Unpin ' : 'Pin ') + name;
    return '<button type="button" class="hs-pin" data-act="toggle-pin"' +
      ' data-value="' + escapeHtml(name) + '" aria-pressed="' + (pinned ? 'true' : 'false') + '"' +
      ' title="' + escapeHtml(label) + '" aria-label="' + escapeHtml(label) + '">' +
      icon('ui-pin') + '</button>';
  }

  // Every topic is a section on one page. Four headlines show; the rest wait
  // behind a link that opens them in place, so nothing scrolls inside anything.
  function renderTopic(group, query) {
    var open = state.openTopics[group.name] === true || Boolean(query);
    var rows = open ? group.articles : group.articles.slice(0, TOPIC_PREVIEW);
    var name = escapeHtml(group.name);
    var style = categoryStyle(group.name);

    var more = '';
    if (!query && group.articles.length > TOPIC_PREVIEW) {
      more = '<button type="button" class="hs-more" data-act="expand-topic"' +
        ' data-value="' + name + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
        (open ? 'Show fewer ↑' : 'Show all ' + group.articles.length + ' articles →') +
        '</button>';
    }

    return '<section class="hs-topic hs-ink-' + style.ink + '" id="topic-' + slug(group.name) + '"' +
      ' data-name="' + name + '" aria-labelledby="topic-title-' + slug(group.name) + '">' +
      '<header class="hs-topic__head hs-inked">' +
        icon(style.symbol, 'hs-topic__mark') +
        '<h2 class="hs-topic__title" id="topic-title-' + slug(group.name) + '">' + name + '</h2>' +
        '<div class="hs-topic__art"' + pictureAttrs(group.name, group.name) + '></div>' +
        pinButton(group.name) +
        '<span class="hs-topic__count">' + plural(group.articles.length, 'article') + '</span>' +
      '</header>' +
      // The header and its rows are one card: the header is cut at the top,
      // the body at the bottom, and the topic's ink runs down the body's edge.
      '<div class="hs-topic__body">' +
        '<ol class="hs-list">' + rows.map(function (article) {
          return renderRow(article, query, {
            plain: true,
            meta: metaLine([metaSource(article), metaAge(article), metaAlso(article)])
          });
        }).join('') + '</ol>' + more +
      '</div>' +
    '</section>';
  }

  function renderCategoryIndex(groups) {
    var links = groups.map(function (group) {
      return '<span class="hs-catindex__row ' + inkClass(group.name) +
        (isPinned(group.name) ? ' hs-catindex__row--pinned' : '') + '">' +
        '<span class="hs-catindex__mark" aria-hidden="true">' +
          icon(categoryStyle(group.name).symbol) + '</span>' +
        '<a class="hs-catindex__link" href="#topic-' + slug(group.name) + '">' +
          '<span>' + escapeHtml(group.name) + '</span>' +
        '</a>' +
        '<span class="hs-catindex__count">' + group.articles.length + '</span>' +
        pinButton(group.name) +
      '</span>';
    }).join('');

    // The same ◇ dotted label every section on the page opens with, then the
    // topics as one cut card of seamed rows, each with its ink tab and mark.
    el.catIndexNav.innerHTML =
      '<a class="hs-catindex__link hs-catindex__all hs-seclabel" href="#top">' +
        icon('ui-marker') + '<span>All categories</span>' +
        '<span class="hs-seclabel__leader" aria-hidden="true"></span></a>' +
      '<div class="hs-catindex__list hs-cut-sm">' + links + '</div>';

    el.jump.innerHTML = '<option value="top">All categories</option>' +
      groups.map(function (group) {
        return '<option value="topic-' + slug(group.name) + '">' +
          escapeHtml(group.name) + '</option>';
      }).join('');
  }

  /* -- Sources ------------------------------------------------------------ */

  // A board, not a stack of scrollers: every publisher is a card of the same
  // shape, three headlines deep, and the page is the only thing that scrolls.
  function renderSourceCard(group, query) {
    var open = state.openSources[group.name] === true || Boolean(query);
    var rows = open ? group.articles : group.articles.slice(0, SOURCE_PREVIEW);
    var name = escapeHtml(group.name);

    var foot = query ? '<span>All matches shown</span>' : '<span>All articles shown</span>';
    if (!query && group.articles.length > SOURCE_PREVIEW) {
      foot = '<button type="button" class="hs-more" data-act="expand-source"' +
        ' data-value="' + name + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
        (open ? 'Show fewer ↑' : 'View all ' + group.articles.length + ' articles →') +
        '</button>';
    }

    return '<section class="hs-srccard hs-cut" id="source-' + slug(group.name) + '"' +
      ' aria-labelledby="source-title-' + slug(group.name) + '">' +
      '<header class="hs-srccard__head">' +
        '<h2 class="hs-srccard__title" id="source-title-' + slug(group.name) + '">' +
        name + '</h2>' +
        // Nothing else, while the source is working. A green light on every one
        // of twenty-five cards says nothing. What survives is the case worth
        // reading: a source in trouble names its trouble.
        (group.health && group.health !== 'ok'
          ? '<p class="hs-srccard__kicker" title="' +
            escapeHtml(healthLabel(group.health)) + '">' + icon('st-broken') +
            '<span>' + (group.health === 'empty' ? 'no match' : 'error') +
            '</span></p>'
          : '') +
      '</header>' +
      '<ol class="hs-list">' + rows.map(function (article) {
        return renderRow(article, query, {
          plain: true,
          meta: metaLine([metaTopic(article), metaAge(article)])
        });
      }).join('') + '</ol>' +
      '<footer class="hs-srccard__foot">' + foot + '</footer>' +
    '</section>';
  }

  // A source that fetched fine but matched nothing, or errored outright, keeps
  // its place on the board. The old dashboard simply omitted it, so a broken
  // selector was indistinguishable from a quiet news day.
  function renderBrokenCard(row) {
    var detail = row.state === 'empty'
      ? 'The page loaded but no headline matched the selector.'
      : (row.error || 'The fetch failed.');
    var since = row.last_success
      ? 'Last worked ' + relativePast(parseDate(row.last_success)).replace('updated ', '')
      : 'Never returned a headline';

    return '<section class="hs-srccard hs-srccard--broken hs-cut">' +
      '<header class="hs-srccard__head">' +
        '<h2 class="hs-srccard__title">' + escapeHtml(row.name) + '</h2>' +
        '<p class="hs-srccard__kicker">' + icon('st-broken') +
          '<span>' + escapeHtml(row.state === 'empty' ? 'no match' : 'error') + '</span>' +
        '</p>' +
      '</header>' +
      '<div class="hs-srccard__broken">' +
        '<p>' + escapeHtml(detail) + '</p>' +
        '<p class="hs-srccard__since">' + escapeHtml(since) +
        (row.http_status ? ' · HTTP ' + row.http_status : '') + '</p>' +
      '</div>' +
    '</section>';
  }

  function healthLabel(state_) {
    return {
      ok: 'Working', empty: 'Fetched, but nothing matched the selector',
      error: 'Fetch failed', disabled: 'Disabled', pending: 'Not scraped yet'
    }[state_] || state_;
  }

  // Wordless: the rows are halftone dots (app-pictures.js) standing in for
  // headlines, in the shape of the view that is loading.
  function renderSkeleton() {
    function block(count) {
      var rows = '';
      for (var r = 0; r < count; r++) {
        rows += '<div class="hs-skel__row"><span class="hs-skel__score" data-dots></span>' +
          '<div><div class="hs-skel__line" data-dots></div>' +
          '<div class="hs-skel__line" data-dots></div></div></div>';
      }
      return '<div class="hs-skel hs-cut">' + rows + '</div>';
    }

    var out;
    if (state.view === 'sources') {
      out = '<div class="hs-srcgrid">';
      for (var c = 0; c < 6; c++) out += block(3);
      out += '</div>';
    } else if (state.view === 'topics') {
      out = '';
      for (var t = 0; t < 3; t++) out += '<section class="hs-topic">' + block(4) + '</section>';
    } else {
      out = block(8);
    }
    // A thinking orb (app-pictures.js) heads the rows: the one thing that
    // keeps moving while the feed loads.
    el.grid.innerHTML = '<div class="hs-loading" aria-busy="true">' +
      '<div class="hs-loading__orb"><span class="hs-orb-host" data-orb="32"></span></div>' + out + '</div>';
  }

  // Empty and error states: a quiet landscape drawn in the muted ink stands
  // where the icon was, above the same words as before.
  function renderState(iconName, title, body, bodyClass, action) {
    el.grid.innerHTML = '<div class="hs-cut hs-sanded"><div class="hs-state">' +
      '<div class="hs-state__field" data-field></div>' +
      '<p class="hs-state__title">' + escapeHtml(title) + '</p>' +
      '<p class="hs-state__body' + (bodyClass ? ' ' + bodyClass : '') + '">' +
        escapeHtml(body) + '</p>' +
      (action ? '<button type="button" class="hs-btn hs-btn--sm hs-cut-sm" data-act="' +
        action.act + '">' + escapeHtml(action.label) + '</button>' : '') +
    '</div></div>';
  }

  // Today's date and nothing else. The date is the reader's, not the
  // scrape's: freshness problems are the status logic's job, not the
  // masthead's. How much is showing is said by Load more and, for screen
  // readers, by the results summary.
  function renderDateline() {
    var now = new Date();
    var date;
    try {
      date = now.toLocaleDateString('en-GB', { weekday: 'long' }) + ', ' +
        now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    } catch (error) {
      date = now.toDateString();
    }
    el.dateline.textContent = date;
  }

  /* == Status ==============================================================
     Everything wrong with the data, gathered in one place. These used to be
     four mutually exclusive banners, so a page that was both stale and losing
     sources only ever admitted to one of them. They are a list now: the chip
     names each in two or three words, and the panel behind it carries the
     sentences. The order is the order they matter in, which is also the order
     the panel reads and the order the action is taken from -- an unreachable
     server is worth fixing before a stale headline is. */
  function statusConditions() {
    var list = [];

    if (state.pollFailures >= 1) {
      list.push({
        tone: 'error',
        label: 'offline',
        text: 'Cannot reach the server — showing the last data we loaded. Retrying…',
        action: { label: 'Retry now', handler: function () { load({ silent: true }); } }
      });
    }

    if (state.stats && state.stats.storage_error) {
      list.push({
        tone: 'error',
        label: 'storage error',
        text: state.stats.storage_error,
        action: { label: 'Retry now', handler: refresh }
      });
    }

    if (state.status === 'ready' && state.lastSync &&
        Date.now() - state.lastSync.getTime() > 2 * 3600000) {
      list.push({
        tone: 'warn',
        label: shortAge(Date.now() - state.lastSync.getTime()) + ' stale',
        text: 'These headlines are over two hours old. The hourly scrape may not be running.',
        action: {
          label: state.stats && state.stats.refresh_mode === 'check' ? 'Check updates' : 'Re-scrape',
          handler: refresh
        }
      });
    }

    if (state.health && state.health.failing > 0) {
      list.push({
        tone: 'warn',
        label: state.health.failing + ' failing',
        text: plural(state.health.failing, 'source') + ' stopped returning headlines, ' +
              'so parts of the feed are missing.',
        action: { label: 'Review sources', handler: function () { selectView('sources'); } }
      });
    }

    return list;
  }

  function renderStatus() {
    var conditions = statusConditions();

    el.status.hidden = conditions.length === 0;
    if (!conditions.length) {
      closeStatusPanel();
      return;
    }

    var tone = conditions.some(function (c) { return c.tone === 'error'; }) ? 'error' : 'warn';
    el.status.dataset.tone = tone;

    el.statusChipText.textContent = conditions.map(function (c) { return c.label; }).join(' · ');
    el.statusChip.setAttribute('aria-label',
      conditions.map(function (c) { return c.text; }).join(' '));

    el.statusPanelList.innerHTML = conditions.map(function (c) {
      return '<li>' + escapeHtml(c.text) + '</li>';
    }).join('');

    // One button, for the first thing worth doing. The rest of the list is
    // reachable from the sources dialog, and two competing buttons in a panel
    // this small reads as a choice rather than a fix.
    var action = conditions[0].action;
    el.statusPanelAction.hidden = !action;
    if (action) {
      el.statusPanelAction.textContent = action.label;
      el.statusPanelAction.onclick = function () {
        closeStatusPanel();
        action.handler();
      };
    }
  }

  function closeStatusPanel() {
    el.statusPanel.hidden = true;
    el.statusChip.setAttribute('aria-expanded', 'false');
  }

  // The row under the tabs says what is filtering the page, each part
  // removable on its own. Topics wear their mark in their ink, so a pick
  // reads at a glance; the count says what the picks leave.
  function renderFilters() {
    var pills = pillFilters();
    el.filters.hidden = pills.length === 0;
    if (!pills.length) {
      el.filters.innerHTML = '';
      return;
    }
    var shown = state.status === 'ready' ? visibleArticles().length : 0;
    el.filters.innerHTML = pills.map(function (pill) {
      if (pill.kind === 'category') {
        return '<button type="button" class="hs-filter hs-filter--topic hs-cut-sm ' + inkClass(pill.value) + '"' +
          ' data-act="drop-filter" data-value="category" data-topic="' + escapeHtml(pill.value) + '"' +
          ' title="Remove ' + escapeHtml(pill.value) + '" aria-label="Remove ' + escapeHtml(pill.value) + '">' +
          icon(categoryStyle(pill.value).symbol, 'hs-filter__mark') +
          escapeHtml(categoryStyle(pill.value).short || pill.value) + icon('ui-close') + '</button>';
      }
      return '<button type="button" class="hs-filter hs-cut-sm" data-act="drop-filter"' +
        ' data-value="' + pill.kind + '" title="Remove this filter">' +
        escapeHtml(pill.label) + icon('ui-close') + '</button>';
    }).join('') +
      (state.status === 'ready'
        ? '<span class="hs-filters__count">' + plural(shown, 'story', 'stories') + '</span>' : '') +
      '<button type="button" class="hs-filter hs-filter--clear" data-act="drop-filter"' +
      ' data-value="all">Clear all</button>';
  }

  /* -- Latest's Topics button --------------------------------------------
     One button in the tabs row, beside the signal floor: both decide which
     stories show. It opens a panel with every topic as a checkbox, so
     picking several is plain; what is picked shows as tags in the row
     below. Counts ignore the topic picks (they say what each topic holds)
     but follow every other filter, search included. */
  function topicCounts() {
    var query = state.query.trim().toLowerCase();
    var order = window.HSDesign ? window.HSDesign.categories.map(function (c) { return c.name; }) : [];
    var counts = {};
    corpus().forEach(function (article) {
      if (!passesFilters(article, query, true)) return;
      var name = categoryOf(article);
      counts[name] = (counts[name] || 0) + 1;
    });
    // A picked topic stays in the list even when nothing matches it, so it
    // can still be switched off where it was switched on.
    state.categories.forEach(function (name) { if (!counts[name]) counts[name] = 0; });
    var rank = function (name) {
      var i = order.indexOf(name);
      return i === -1 ? order.length : i;
    };
    return Object.keys(counts).map(function (name) {
      return { name: name, count: counts[name] };
    }).sort(function (a, b) {
      return b.count - a.count || rank(a.name) - rank(b.name) || a.name.localeCompare(b.name);
    });
  }

  function topicOption(topic) {
    var on = state.categories.indexOf(topic.name) !== -1;
    return '<button type="button" class="hs-topics__item ' + inkClass(topic.name) + '"' +
      ' data-topic="' + escapeHtml(topic.name) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
      '<span class="hs-topics__box" aria-hidden="true">' + icon('ui-tick') + '</span>' +
      '<span class="hs-topics__mark" aria-hidden="true">' + icon(categoryStyle(topic.name).symbol) + '</span>' +
      '<span class="hs-topics__name">' + escapeHtml(topic.name) + '</span>' +
      '<span class="hs-topics__count">' + topic.count + '</span></button>';
  }

  function renderTopics() {
    var show = state.view === 'latest' && state.status === 'ready';
    el.topics.hidden = !show;
    if (!show) {
      closeTopics();
      return;
    }
    var picked = state.categories.length;
    el.topicsCount.hidden = !picked;
    el.topicsCount.textContent = picked ? String(picked) : '';
    el.topicsBtn.setAttribute('aria-label', picked ? 'Topics, ' + picked + ' picked' : 'Topics');
    if (el.topicsPanel.hidden) return;
    var shown = visibleArticles().length;
    el.topicsPanel.innerHTML =
      '<div class="hs-topics__grid">' + topicCounts().map(topicOption).join('') + '</div>' +
      '<div class="hs-topics__foot">' +
        '<button type="button" class="hs-textbtn hs-topics__clear" data-topics="clear"' +
        (picked ? '' : ' disabled') + '>Clear all</button>' +
        '<button type="button" class="hs-btn hs-btn--solid hs-btn--sm hs-cut-sm" data-topics="done">' +
          'Show ' + plural(shown, 'story', 'stories') + '</button>' +
      '</div>';
  }

  function openTopics() {
    el.topicsPanel.hidden = false;
    el.topicsBtn.setAttribute('aria-expanded', 'true');
    renderTopics();
    var first = el.topicsPanel.querySelector('.hs-topics__item');
    if (first) first.focus();
  }

  function closeTopics() {
    if (el.topicsPanel.hidden) return false;
    el.topicsPanel.hidden = true;
    el.topicsBtn.setAttribute('aria-expanded', 'false');
    return true;
  }

  // The view's title is the hidden h1 and the document title: the tabs have
  // already said which view this is. The visible part is the dateline.
  function renderHead(articles, total) {
    var title = VIEW_TITLES[state.view] || VIEW_TITLES.today;

    document.title = title + ' · High Signal';
    el.viewTitle.textContent = title;
    renderDateline();

    if (state.status !== 'ready') {
      el.resultCount.textContent = '';
      return;
    }

    if (!articles.length) {
      // "0 articles in 0 categories" is arithmetic, not information. The empty
      // state below says what is missing and what to do about it.
      el.resultCount.textContent = '';
      return;
    }

    var scope = state.view === 'sources'
      ? plural(distinct(articles, function (a) { return a.source; }), 'source')
      : plural(distinct(articles, categoryOf), 'category', 'categories');

    var span = state.view === 'today' && state.todayDays
      ? ' · last ' + plural(state.todayDays, 'day') : '';

    el.resultCount.textContent = state.view === 'sources'
      ? scope + ' · ' + plural(articles.length, 'article')
      : plural(articles.length, 'article') +
        (isFiltered() ? ' of ' + total : '') + span + ' · ' + scope;
  }

  // The category index is a column beside the page on wide screens and a select
  // above it on narrow ones. Both are built from the same list in the same
  // order, so the two never disagree about where a topic sits.
  //
  // The flag drives the layout rather than the view name, because a category
  // view with nothing to index -- loading, or a search that matched nothing --
  // still owes its one column the full width.
  function renderReading(groups) {
    var showIndex = state.view === 'topics' && state.status === 'ready' &&
                    Boolean(groups && groups.length);
    el.reading.dataset.index = showIndex ? 'on' : 'off';
    el.catIndex.hidden = !showIndex;
    el.jumpBar.hidden = !showIndex;
    if (showIndex) renderCategoryIndex(groups);
  }

  function render() {
    el.grid.dataset.view = state.view;

    renderFilters();
    renderTopics();
    renderStatus();

    if (state.status === 'loading') {
      renderHead([], 0);
      renderReading(null);
      renderSkeleton();
      return;
    }

    if (state.status === 'error') {
      renderHead([], 0);
      renderReading(null);
      renderState('ui-alert', 'Could not reach the server',
        'The dashboard could not load its published snapshot. Check the server and try again.',
        'state__body--error', { act: 'retry', label: 'Try again' });
      return;
    }

    var articles = visibleArticles();
    var query = state.query.trim();
    var total = corpusTotal();
    var scrollY = window.scrollY;

    renderHead(articles, total);

    if (!articles.length) {
      renderReading(null);
      renderEmpty();
      return;
    }

    if (isPaged()) {
      renderReading(null);
      var page = articles.slice(0, state.limit);
      el.grid.innerHTML = state.view === 'today'
        ? renderToday(page, query, articles.length)
        : renderLatest(page, query, articles.length);
      window.scrollTo(0, scrollY);
      return;
    }

    if (state.view === 'topics') {
      var topics = groupBy(articles, categoryOf);
      topics.forEach(function (group) {
        group.articles = freshFirst(group.articles, TOPIC_FRESH_DAYS);
      });

      // The taxonomy has an editorial order of its own; pinning promotes a
      // topic within it rather than reshuffling everything around it.
      topics.sort(function (a, b) {
        var ai = CATEGORY_ORDER.indexOf(a.name);
        var bi = CATEGORY_ORDER.indexOf(b.name);
        return (ai < 0 ? CATEGORY_ORDER.length : ai) -
               (bi < 0 ? CATEGORY_ORDER.length : bi) || a.name.localeCompare(b.name);
      });
      var lead = [];
      var rest = [];
      topics.forEach(function (group) {
        (isPinned(group.name) ? lead : rest).push(group);
      });
      topics = lead.concat(rest);

      renderReading(topics);
      el.grid.innerHTML = topics.map(function (group) {
        return renderTopic(group, query);
      }).join('');
      window.scrollTo(0, scrollY);
      updateActiveTopic();
      return;
    }

    // Sources: alphabetical, because a board is scanned by name, not by size.
    var sources = groupBy(articles, function (a) { return a.source; });
    sources.sort(function (a, b) { return a.name.localeCompare(b.name); });

    if (state.health) {
      var byName = {};
      state.health.sources.forEach(function (row) { byName[row.name] = row; });
      sources.forEach(function (group) {
        var row = byName[group.name];
        group.health = row ? row.state : null;
      });
    }

    var board = sources.map(function (group) {
      return renderSourceCard(group, query);
    }).join('');

    if (state.health && !isFiltered()) {
      board += state.health.sources.filter(function (row) {
        return row.state === 'error' || row.state === 'empty';
      }).map(renderBrokenCard).join('');
    }

    renderReading(null);
    el.grid.innerHTML = '<div class="hs-srcgrid">' + board + '</div>';
    window.scrollTo(0, scrollY);
  }

  // Which topic section the reader is actually inside. The index follows the
  // page rather than the last thing clicked, so scrolling away from a topic
  // moves the marker with it.
  function updateActiveTopic() {
    if (state.view !== 'topics') return;
    var sections = el.grid.querySelectorAll('.hs-topic[id]');
    if (!sections.length) return;

    var offset = 96;
    var current = sections[0];
    Array.prototype.forEach.call(sections, function (section) {
      if (section.getBoundingClientRect().top <= offset) current = section;
    });

    Array.prototype.forEach.call(el.catIndexNav.querySelectorAll('.hs-catindex__link'),
      function (link) {
        if (link.getAttribute('href') === '#' + current.id) {
          link.setAttribute('aria-current', 'location');
        } else {
          link.removeAttribute('aria-current');
        }
      });
    el.jump.value = current.id;
  }

  function renderEmpty() {
    if (isFiltered()) {
      renderState('ui-inbox', 'Nothing matches',
        'No headlines clear these filters.', '',
        { act: 'clear-filters', label: 'Clear filters' });
      return;
    }
    renderState('ui-inbox', 'No headlines yet',
      'Sources are scraped on a schedule. Check back after the next run.', '',
      { act: 'retry', label: 'Check again' });
  }

  /* == Selection and keyboard navigation =================================== */

  function visibleIds() {
    return Array.prototype.map.call(
      el.grid.querySelectorAll('[data-item][data-id]'),
      function (row) { return row.dataset.id; });
  }

  function moveSelection(step) {
    var ids = visibleIds();
    if (!ids.length) return;
    var index = ids.indexOf(state.selectedId);
    var next = index === -1 ? (step > 0 ? 0 : ids.length - 1)
                            : Math.min(ids.length - 1, Math.max(0, index + step));
    select(ids[next], true);
  }

  function select(id, scrollIntoView) {
    var previous = el.grid.querySelector('[data-item][data-selected]');
    if (previous) previous.removeAttribute('data-selected');
    state.selectedId = id;
    var row = id && el.grid.querySelector('[data-item][data-id="' + cssEscape(id) + '"]');
    if (!row) return;
    row.dataset.selected = 'true';
    if (scrollIntoView) row.scrollIntoView({ block: 'nearest' });
  }

  function cssEscape(value) {
    return String(value).replace(/["\\]/g, '\\$&');
  }

  function selectedArticle() {
    return state.selectedId ? articleById(state.selectedId) : null;
  }

  /* == Row actions ========================================================= */

  function openArticle(article, viaKeyboard) {
    if (!article) return;
    markRead(article.id, true);
    var row = el.grid.querySelector('[data-item][data-id="' + cssEscape(article.id) + '"]');
    if (row) row.dataset.read = 'true';
    if (viaKeyboard) window.open(safeUrl(article.link), '_blank', 'noopener');
  }

  function toggleExpanded(id) {
    var opening = state.expandedId !== id;
    state.expandedId = opening ? id : null;
    state.selectedId = id;
    render();
    select(id, true);
    if (opening) loadSummary(articleById(id));
  }

  function handleHide(article) {
    if (!article) return;
    var ids = visibleIds();
    var next = ids[Math.min(ids.length - 1, ids.indexOf(article.id) + 1)];
    toggleHidden(article.id);
    if (state.expandedId === article.id) state.expandedId = null;
    state.selectedId = next === article.id ? null : next;
    render();
    if (state.selectedId) select(state.selectedId);
    toast('success', 'Hidden — undo from the toast', function () {
      toggleHidden(article.id);
      render();
    });
  }

  /* == Data ================================================================ */

  function fetchJson(url, options) {
    options = options || {};
    var admin = options.admin;
    var requestOptions = {};
    Object.keys(options).forEach(function (key) {
      if (key !== 'admin') requestOptions[key] = options[key];
    });
    requestOptions.headers = Object.assign({}, options.headers || {});
    if (admin) {
      if (!state.adminToken) return Promise.reject(new Error('Enter the owner token first.'));
      requestOptions.headers.Authorization = 'Bearer ' + state.adminToken;
    }
    return fetch(url, requestOptions).then(function (response) {
      if (!response.ok) {
        return response.json().catch(function () { return {}; })
          .then(function (body) {
            var error = new Error(body.error || (url + ' ' + response.status));
            error.status = response.status;
            error.body = body;
            throw error;
          });
      }
      return response.json();
    });
  }

  var DASHBOARD_DB = 'high-signal-dashboard';
  var DASHBOARD_STORE = 'snapshots';

  function openDashboardDb() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('IndexedDB unavailable')); return; }
      var request = indexedDB.open(DASHBOARD_DB, 1);
      request.onupgradeneeded = function () {
        if (!request.result.objectStoreNames.contains(DASHBOARD_STORE)) {
          request.result.createObjectStore(DASHBOARD_STORE);
        }
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error || new Error('IndexedDB failed')); };
    });
  }

  function readDashboardSlot(key) {
    return openDashboardDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var request = db.transaction(DASHBOARD_STORE, 'readonly')
          .objectStore(DASHBOARD_STORE).get(key);
        request.onsuccess = function () { db.close(); resolve(request.result || null); };
        request.onerror = function () { db.close(); reject(request.error); };
      });
    });
  }

  function validDashboard(payload) {
    return Boolean(payload && typeof payload === 'object' &&
      typeof payload.publication_id === 'string' && payload.publication_id &&
      Array.isArray(payload.articles) && payload.stats && payload.sources &&
      parseDate(payload.generated_at));
  }

  function lastDashboardSnapshot() {
    return readDashboardSlot('current').then(function (payload) {
      if (validDashboard(payload)) return payload;
      return readDashboardSlot('previous').then(function (previous) {
        return validDashboard(previous) ? previous : null;
      });
    }).catch(function () { return null; });
  }

  function saveDashboardSnapshot(payload) {
    if (!validDashboard(payload)) return Promise.resolve();
    return readDashboardSlot('current').catch(function () { return null; })
      .then(function (current) {
        return openDashboardDb().then(function (db) {
          return new Promise(function (resolve, reject) {
            var transaction = db.transaction(DASHBOARD_STORE, 'readwrite');
            var snapshots = transaction.objectStore(DASHBOARD_STORE);
            if (validDashboard(current) &&
                current.publication_id !== payload.publication_id) {
              snapshots.put(current, 'previous');
            }
            snapshots.put(payload, 'current');
            transaction.oncomplete = function () { db.close(); resolve(); };
            transaction.onerror = function () { db.close(); reject(transaction.error); };
            transaction.onabort = transaction.onerror;
          });
        });
      });
  }

  function articleSortTime(article) {
    return (parseDate(article.published) || parseDate(article.first_seen) ||
            parseDate(article.timestamp) || new Date(0)).getTime();
  }

  function sortedDashboardArticles(input, sort) {
    var articles = input.slice();
    if (sort === 'recent') {
      return articles.sort(function (a, b) {
        return articleSortTime(b) - articleSortTime(a) || scoreOf(b) - scoreOf(a);
      });
    }
    return articles.sort(function (a, b) {
      return scoreOf(b) - scoreOf(a) || a.source.localeCompare(b.source);
    });
  }

  var summaryRequests = {};
  var browserSummaries = readJson('hs.summaries', {});
  if (!browserSummaries || typeof browserSummaries !== 'object' || Array.isArray(browserSummaries)) {
    browserSummaries = {};
  }

  Object.keys(browserSummaries).forEach(function (id) {
    var entry = browserSummaries[id];
    if (!entry || typeof entry.summary !== 'string' ||
        typeof entry.checked_at !== 'number') delete browserSummaries[id];
  });

  function restoreSummary(article) {
    var cached = browserSummaries[article.id];
    if (!article.summary && cached && typeof cached.summary === 'string' &&
        Date.now() - cached.checked_at < 6 * 3600000) {
      article.summary = cached.summary;
      article.summary_source = cached.summary_source || '';
    }
  }

  function applySummary(article, result) {
    article.summary = result.summary || '';
    article.summary_source = result.summary_source || '';
    article.summary_error = result.summary_error || '';
    browserSummaries[article.id] = {
      summary: article.summary,
      summary_source: article.summary_source,
      checked_at: Date.now()
    };
    var keys = Object.keys(browserSummaries).sort(function (a, b) {
      return browserSummaries[b].checked_at - browserSummaries[a].checked_at;
    });
    keys.slice(500).forEach(function (key) { delete browserSummaries[key]; });
    writeJson('hs.summaries', browserSummaries);
  }

  function loadSummary(article) {
    if (!article || article.summary || summaryRequests[article.id]) return;

    summaryRequests[article.id] = true;
    fetchJson('/api/article/' + encodeURIComponent(article.id) + '/summary')
      .then(function (result) {
        applySummary(article, result);
        if (state.expandedId === article.id) {
          render();
          select(article.id);
        }
      })
      .catch(function (error) {
        article.summary_error = error.message || 'Could not load summary';
        if (state.expandedId === article.id) {
          render();
          select(article.id);
        }
      })
      .finally(function () {
        delete summaryRequests[article.id];
      });
  }

  // The signal floor is a fixed All / 80+ / 90+ now, chosen for where real
  // scores sit; the server's thresholds still colour the source-tool preview.
  function applyStats(stats) {
    state.stats = stats;
    if (stats && stats.thresholds) state.thresholds = stats.thresholds;
    state.lastSync = parseDate(stats && stats.last_update) || state.lastSync;
    if (stats && stats.refresh) followJob(stats.refresh);
    var checkMode = stats && stats.refresh_mode === 'check';
    el.refreshFromDialog.textContent = checkMode ? 'Check for updates' : 'Re-scrape now';
  }

  function applyHealth(health) {
    state.health = health;
    if (!health) return;
    renderStatus();
    el.sourcesSummary.textContent =
      health.ok + ' working · ' + health.failing + ' failing · ' +
      health.disabled + ' disabled · ' + health.total + ' configured';
  }

  function load(options) {
    var silent = options && options.silent;
    if (!silent) {
      state.status = 'loading';
      render();
    }

    return fetchJson('/api/dashboard').then(function (dashboard) {
      if (!validDashboard(dashboard)) throw new Error('The dashboard response is invalid.');
      saveDashboardSnapshot(dashboard).catch(function () {});
      state.offlineSnapshot = false;
      return applyDashboard(dashboard, silent);
    }).catch(function (error) {
      if (silent || state.articles.length) throw error;
      return lastDashboardSnapshot().then(function (dashboard) {
        if (!dashboard) throw error;
        state.pollFailures++;
        state.offlineSnapshot = true;
        applyDashboard(dashboard, false);
      });
    }).catch(function (error) {
      console.error(error);
      state.pollFailures++;
      if (silent) {
        renderStatus();
      } else {
        state.status = 'error';
        render();
      }
      throw error;
    });
  }

  function applyDashboard(dashboard, silent) {
      var articles = sortedDashboardArticles(dashboard.articles || [], 'score');
      articles.forEach(restoreSummary);
      applyStats(dashboard.stats);
      applyHealth(dashboard.sources);
      state.pollFailures = 0;
      if (state.offlineSnapshot) state.pollFailures = 1;
      state.status = 'ready';

      // A silent poll must not swap the list out from under the reader. New
      // headlines queue behind the pill instead; anything else (rescored,
      // reordered) applies straight away because nothing moves under the eye.
      if (silent && state.articles.length) {
        var known = {};
        state.articles.forEach(function (article) { known[article.id] = true; });
        var fresh = articles.filter(function (article) {
          return !known[article.id] && !isHidden(article.id);
        });
        if (fresh.length) {
          state.pending = articles;
          state.pendingCount = fresh.length;
          showNewPill();
          renderStatus();
          return dashboard;
        }
      }

      state.articles = articles;
      state.pending = null;
      state.pendingCount = 0;
      hideNewPill();
      render();
      return dashboard;
  }

  function showNewPill() {
    el.newPill.hidden = false;
    el.newPill.textContent = state.pendingCount === 1
      ? '1 new headline — show'
      : state.pendingCount + ' new headlines — show';
  }

  function hideNewPill() {
    el.newPill.hidden = true;
  }

  function applyPending() {
    if (!state.pending) return;
    state.articles = state.pending;
    state.pending = null;
    state.pendingCount = 0;
    hideNewPill();
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* == Refresh job ========================================================= */

  // No longer offered from the header or the keyboard -- scraping runs on its
  // schedule -- but still reached from the sources dialog and the status
  // panel's fix-it action.
  function refresh() {
    fetchJson('/api/refresh', { method: 'POST' })
      .then(function (result) {
        if (result.status === 'checked') {
          return load({ silent: true }).then(function () {
            applyPending();
            toast('success', result.message);
          });
        }
        followJob(result.job);

        // Deployed serverlessly the scrape runs inside the request and comes
        // back already finished, so there is no job to poll -- reload here
        // instead, the way the poller would have.
        if (result.status === 'completed') {
          var job = result.job || {};
          if (job.state === 'error') {
            toast('error', 'Scrape failed: ' + (job.error || 'unknown error'));
          }
          load({ silent: true }).then(function () {
            applyPending();
            if (job.state === 'done') {
              toast('success', 'Sources re-scraped — ' + state.articles.length + ' headlines');
            }
            if (el.sourcesDialog.open) renderSourceList();
          }).catch(function () {});
          return;
        }

        toast('success', result.status === 'already_running'
          ? 'A scrape is already running'
          : 'Scraping ' + (state.health ? state.health.total : 'all') + ' sources…');
      })
      .catch(function (error) {
        // A refresh that cannot even reach the server is the same connectivity
        // problem the status logic reports, so say so there too.
        state.pollFailures++;
        renderStatus();
        toast('error', error.message || 'Could not refresh the feed.');
      });
  }

  // The scrape takes minutes, so the UI follows it with a determinate bar and
  // reloads once when it finishes. This also picks up the scrape that the
  // server starts by itself on a cold boot.
  function followJob(job) {
    state.job = job;
    renderJob();

    if (!job || job.state !== 'running') {
      if (state.jobTimer) {
        clearTimeout(state.jobTimer);
        state.jobTimer = null;
      }
      return;
    }

    if (state.jobTimer) return;

    var tick = function () {
      state.jobTimer = null;
      fetchJson('/api/refresh/status').then(function (next) {
        var wasRunning = state.job && state.job.state === 'running';
        state.job = next;
        renderJob();

        if (next.state === 'running') {
          state.jobTimer = setTimeout(tick, JOB_POLL_MS);
          return;
        }

        if (!wasRunning) return;

        if (next.state === 'error') {
          toast('error', 'Scrape failed: ' + (next.error || 'unknown error'));
        }
        load({ silent: true }).then(function () {
          applyPending();
          if (next.state === 'done') {
            toast('success', 'Sources re-scraped — ' + state.articles.length + ' headlines');
          }
          if (el.sourcesDialog.open) renderSourceList();
        }).catch(function () {});
      }).catch(function () {
        state.jobTimer = setTimeout(tick, JOB_POLL_MS * 2);
      });
    };

    state.jobTimer = setTimeout(tick, JOB_POLL_MS);
  }

  function renderJob() {
    var job = state.job;
    var running = job && job.state === 'running';
    el.progress.hidden = !running;

    if (!running) return;

    var total = job.total || 1;
    var done = Math.min(job.done || 0, total);
    el.progressBar.style.width = Math.round((done / total) * 100) + '%';
    el.progressLabel.textContent = done + '/' + total +
      (job.source ? ' · ' + job.source : ' · finishing up');
  }

  /* == Sources dialog ====================================================== */

  function hostedSourceMode() {
    return Boolean(state.stats && state.stats.refresh_mode === 'check');
  }

  function canManageSources() {
    return !hostedSourceMode() || Boolean(state.adminToken);
  }

  function mergeAuthoritativeSources(configs) {
    var previous = {};
    (state.health && state.health.sources || []).forEach(function (row) {
      previous[row.name] = row;
    });
    state.adminSources = {};
    var rows = configs.map(function (config) {
      state.adminSources[config.name] = config;
      return Object.assign({
        state: config.enabled === false ? 'disabled' : 'pending',
        count: 0, articles: 0, error: null, last_success: null
      }, previous[config.name] || {}, config);
    });
    var states = {};
    rows.forEach(function (row) {
      states[row.state] = (states[row.state] || 0) + 1;
    });
    applyHealth({
      sources: rows, total: rows.length, ok: states.ok || 0,
      failing: (states.error || 0) + (states.empty || 0),
      disabled: states.disabled || 0, states: states
    });
  }

  function loadAdminSources() {
    if (!state.adminToken || !hostedSourceMode()) return Promise.resolve();
    el.adminStatus.textContent = 'Checking owner access…';
    return fetchJson('/api/admin/sources', { admin: true }).then(function (result) {
      mergeAuthoritativeSources(result.sources || []);
      el.adminStatus.textContent = 'Owner access active for this tab. The token is not stored.';
      renderSourceList();
      resumeStoredSourceToolJob();
    }).catch(function (error) {
      state.adminSources = {};
      el.adminStatus.textContent = error.status === 401
        ? 'That owner token was not accepted.' : (error.message || 'Owner access failed.');
      renderSourceList();
      throw error;
    });
  }

  function openSources(focusName) {
    if (!el.sourcesDialog.open) el.sourcesDialog.showModal();
    renderSourceList(focusName);
    if (state.adminToken && hostedSourceMode()) loadAdminSources().catch(function () {});
    if (!el.categorySelect.options.length) {
      el.categorySelect.innerHTML = KNOWN_CATEGORIES.map(function (name) {
        return '<option value="' + escapeHtml(name) + '">' + escapeHtml(name) + '</option>';
      }).join('');
    }
  }

  function renderSourceList(focusName) {
    if (!state.health) {
      el.sourceList.innerHTML = '<p class="hs-dialog__note">Loading…</p>';
      fetchJson('/api/sources').then(function (health) {
        applyHealth(health);
        renderSourceList(focusName);
      }).catch(function () {
        el.sourceList.innerHTML = '<p class="hs-dialog__note">Could not load sources.</p>';
      });
      return;
    }

    var canManage = canManageSources();
    el.addSource.classList.toggle('hs-addsource--locked', !canManage);
    el.sourceList.innerHTML = state.health.sources.map(function (row) {
      var name = escapeHtml(row.name);
      var last = row.last_success
        ? relativePast(parseDate(row.last_success)).replace('updated ', 'ok ')
        : 'never returned a headline';

      var mark = { ok: 'st-fresh', error: 'st-broken', empty: 'st-broken' }[row.state] || 'st-stale';
      return '<div class="hs-srow' + (focusName === row.name ? ' hs-srow--focus' : '') +
        '" data-name="' + name + '" data-state="' + escapeHtml(row.state) + '">' +
        '<span title="' + escapeHtml(healthLabel(row.state)) + '">' +
        icon(mark, 'hs-srow__state') + '</span>' +
        '<div class="hs-srow__main">' +
          '<a class="hs-srow__name" href="' + escapeHtml(safeUrl(row.url)) +
          '" target="_blank" rel="noopener noreferrer">' + name + '</a>' +
          '<span class="hs-srow__meta">' +
            escapeHtml(row.tier) + ' tier · ' + row.count + ' cached · ' +
            escapeHtml(last) +
            (row.error ? ' · ' + escapeHtml(String(row.error).slice(0, 90)) : '') +
            (row.retained_articles ? ' · showing ' + row.retained_articles + ' retained' : '') +
            (row.state === 'empty' ? ' · selector matched nothing' : '') +
          '</span>' +
          (row.selector ? '<code class="hs-srow__selector">' +
            escapeHtml(row.selector) + '</code>' : '') +
        '</div>' +
        '<div class="hs-srow__actions">' +
          '<button type="button" class="hs-btn hs-btn--ghost hs-btn--sm hs-btn--icon hs-cut-sm" data-src-act="test"' +
          (canManage ? '' : ' disabled') +
          ' title="Test now" aria-label="Test ' + name + '">' + icon('ui-play') + '</button>' +
          '<button type="button" class="hs-btn hs-btn--ghost hs-btn--sm hs-cut-sm" data-src-act="toggle"' +
          (canManage ? '' : ' disabled') +
          ' aria-pressed="' + (row.enabled ? 'true' : 'false') + '">' +
          (row.enabled ? 'On' : 'Off') + '</button>' +
          '<button type="button" class="hs-btn hs-btn--ghost hs-btn--sm hs-btn--icon hs-cut-sm" data-src-act="delete"' +
          (canManage ? '' : ' disabled') +
          ' title="Remove source" aria-label="Remove ' + name + '">' + icon('ui-trash') +
          '</button>' +
        '</div>' +
        '<div class="hs-srow__result" hidden></div>' +
      '</div>';
    }).join('');

    if (focusName) {
      var focused = el.sourceList.querySelector('.hs-srow--focus');
      if (focused) focused.scrollIntoView({ block: 'center' });
    }
  }

  function renderPreview(target, result) {
    if (result.error && !result.count) {
      target.hidden = false;
      target.innerHTML = '<p class="hs-preview__fail">' + icon('ui-alert') +
        escapeHtml(result.error) +
        (result.http_status ? ' (HTTP ' + result.http_status + ')' : '') + '</p>';
      return;
    }

    target.hidden = false;
    target.innerHTML = '<p class="hs-preview__ok">' + icon('ui-read') +
      escapeHtml(plural(result.count, 'headline') + ' matched in ' +
                 Math.round(result.duration_ms / 100) / 10 + 's') + '</p>' +
      '<ul class="hs-preview__list">' + result.preview.map(function (item) {
        return '<li><span class="hs-preview__score hs-preview__score--' + scoreTone(item.signal_score) +
          '">' + item.signal_score + '</span><span>' + escapeHtml(item.title) + '</span></li>';
      }).join('') + '</ul>';
  }

  var sourceCandidates = [];
  var selectedCandidate = -1;

  function resetDiscovery() {
    sourceCandidates = [];
    selectedCandidate = -1;
    el.sourceDiscovery.hidden = true;
    el.sourceDiscovery.innerHTML = '';
    el.sourceType.value = 'static';
    el.sourceFeedUrl.value = '';
  }

  function candidateLabel(candidate) {
    if (candidate.type === 'rss') return 'RSS feed';
    return candidate.selector || 'CSS selector';
  }

  function candidateDetail(candidate) {
    if (candidate.type === 'rss') return candidate.feed_url || '';
    return candidate.selector + (candidate.fallback ? ' | fallback ' + candidate.fallback : '');
  }

  function renderDiscovery(result) {
    sourceCandidates = result.candidates || [];
    selectedCandidate = sourceCandidates.length ? 0 : -1;
    el.sourceDiscovery.hidden = false;

    if (result.error && !sourceCandidates.length) {
      el.sourceDiscovery.innerHTML = '<p class="hs-preview__fail">' + icon('ui-alert') +
        escapeHtml(result.error) +
        (result.http_status ? ' (HTTP ' + result.http_status + ')' : '') + '</p>';
      return;
    }

    if (!sourceCandidates.length) {
      el.sourceDiscovery.innerHTML = '<p class="hs-preview__fail">' + icon('ui-alert') +
        'No working options found.</p>';
      return;
    }

    el.sourceDiscovery.innerHTML =
      '<div class="hs-discovery__head">' +
        '<span>' + escapeHtml(plural(sourceCandidates.length, 'option')) + ' found</span>' +
      '</div>' +
      '<div class="hs-candidate-list">' + sourceCandidates.map(function (candidate, index) {
        var preview = (candidate.preview || []).slice(0, 5).map(function (item) {
          return '<li><span>' + escapeHtml(item.title) + '</span></li>';
        }).join('');
        return '<section class="hs-candidate hs-cut-sm' + (index === selectedCandidate ? ' hs-candidate--selected' : '') +
          '" data-candidate="' + index + '">' +
          '<div class="hs-candidate__top">' +
            '<div class="hs-candidate__title">' +
              '<strong>' + escapeHtml(candidateLabel(candidate)) + '</strong>' +
              '<span>' + escapeHtml(candidate.count || 0) + ' headlines · ' +
                escapeHtml(candidate.confidence || 0) + '% confidence</span>' +
            '</div>' +
            '<button type="button" class="hs-btn hs-btn--sm hs-cut-sm" data-candidate-pick="' +
              index + '">' + (index === selectedCandidate ? 'Selected' : 'Use') + '</button>' +
          '</div>' +
          '<code class="hs-candidate__selector">' + escapeHtml(candidateDetail(candidate)) + '</code>' +
          '<ul class="hs-candidate__preview">' + preview + '</ul>' +
        '</section>';
      }).join('') + '</div>';

    applyCandidate(sourceCandidates[selectedCandidate], { quiet: true });
  }

  function applyCandidate(candidate, options) {
    if (!candidate) return;
    el.sourceType.value = candidate.type || 'static';
    el.sourceFeedUrl.value = candidate.feed_url || '';
    el.sourceSelector.value = candidate.selector || '';
    el.sourceFallback.value = candidate.fallback || '';

    if (!options || !options.quiet) {
      Array.prototype.forEach.call(el.sourceDiscovery.querySelectorAll('.hs-candidate'), function (node) {
        node.classList.toggle('hs-candidate--selected',
          Number(node.dataset.candidate) === selectedCandidate);
        var button = node.querySelector('[data-candidate-pick]');
        if (button) button.textContent =
          Number(button.dataset.candidatePick) === selectedCandidate ? 'Selected' : 'Use';
      });
      toast('success', candidateLabel(candidate) + ' selected');
    }
  }

  function sourceConfig(name) {
    if (state.adminSources[name]) return state.adminSources[name];
    var row = state.health && state.health.sources.filter(function (item) {
      return item.name === name;
    })[0];
    return row || null;
  }

  function discoverSource(payload, button) {
    if (hostedSourceMode()) {
      return submitSourceToolJob('discover', payload, el.sourceDiscovery, button, renderDiscovery);
    }
    button.disabled = true;
    el.sourceDiscovery.hidden = false;
    el.sourceDiscovery.innerHTML = '<p class="hs-preview__pending">' + '<span class="hs-orb-host" data-orb="20"></span>' + 'Finding options…</p>';

    return fetchJson('/api/sources/discover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (result) {
      renderDiscovery(result);
    }).catch(function (error) {
      renderDiscovery({ error: error.message, candidates: [] });
    }).finally(function () {
      button.disabled = false;
    });
  }

  function testSource(payload, target, button) {
    if (hostedSourceMode()) {
      return submitSourceToolJob('test', payload, target, button, function (result) {
        renderPreview(target, result);
      });
    }
    button.disabled = true;
    target.hidden = false;
    target.innerHTML = '<p class="hs-preview__pending">' + '<span class="hs-orb-host" data-orb="20"></span>' + 'Fetching…</p>';

    return fetchJson('/api/sources/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (result) {
      renderPreview(target, result);
    }).catch(function (error) {
      renderPreview(target, { error: error.message, count: 0 });
    }).finally(function () {
      button.disabled = false;
    });
  }

  function submitSourceToolJob(kind, payload, target, button, onComplete) {
    if (!state.adminToken) {
      toast('error', 'Enter the owner token first.');
      return Promise.reject(new Error('Owner token required'));
    }
    button.disabled = true;
    target.hidden = false;
    target.innerHTML = '<p class="hs-preview__pending">' + '<span class="hs-orb-host" data-orb="20"></span>' + 'Queueing with GitHub Actions…</p>';
    return fetchJson('/api/admin/jobs', {
      admin: true, method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: kind, payload: payload })
    }).then(function (job) {
      var sourceName = target.classList.contains('hs-srow__result') ? payload.name : '';
      state.sourceToolJob = { id: job.id, kind: kind, target: target,
        button: button, onComplete: onComplete, delay: 1500, sourceName: sourceName };
      writeJson('hs.sourceToolJob', { id: job.id, kind: kind, sourceName: sourceName });
      renderSourceToolPending(target, job);
      scheduleSourceToolPoll();
      return job;
    }).catch(function (error) {
      var failedId = error.body && error.body.id;
      target.innerHTML = '<p class="hs-preview__fail">' + icon('ui-alert') +
        escapeHtml(error.message) + '</p>' + (failedId
          ? '<button type="button" class="hs-btn hs-btn--sm hs-cut-sm" data-job-retry="' +
            escapeHtml(failedId) + '" data-job-kind="' + escapeHtml(kind) + '">Retry job</button>'
          : '');
      return null;
    }).finally(function () {
      if (!state.sourceToolJob || state.sourceToolJob.button !== button) button.disabled = false;
    });
  }

  function renderSourceToolPending(target, job) {
    target.hidden = false;
    target.innerHTML = '<p class="hs-preview__pending">' + '<span class="hs-orb-host" data-orb="20"></span>' +
      (job.state === 'running' ? 'Testing source…' :
       'Queued. GitHub Actions may take a few minutes to start…') + '</p>';
  }

  function scheduleSourceToolPoll() {
    if (!state.sourceToolJob || state.sourceToolTimer || document.hidden) return;
    state.sourceToolTimer = setTimeout(pollSourceToolJob, state.sourceToolJob.delay || 1500);
  }

  function pollSourceToolJob() {
    state.sourceToolTimer = null;
    var active = state.sourceToolJob;
    if (!active || document.hidden || !state.adminToken) return;
    fetchJson('/api/admin/jobs/' + encodeURIComponent(active.id), { admin: true })
      .then(function (job) {
        if (!state.sourceToolJob || state.sourceToolJob.id !== job.id) return;
        if (job.state === 'queued' || job.state === 'running') {
          renderSourceToolPending(active.target, job);
          active.delay = Math.min((active.delay || 1500) * 1.7, 10000);
          scheduleSourceToolPoll();
          return;
        }
        if (active.button) active.button.disabled = false;
        if (job.state === 'completed' && job.result) {
          active.onComplete(job.result);
          writeJson('hs.sourceToolJob', { id: job.id, kind: active.kind,
            completed: true });
        } else {
          active.target.innerHTML = '<p class="hs-preview__fail">' + icon('ui-alert') +
            escapeHtml(job.error || 'Source tool failed') + '</p>' +
            '<button type="button" class="hs-btn hs-btn--sm hs-cut-sm" data-job-retry="' +
            escapeHtml(job.id) + '" data-job-kind="' + escapeHtml(active.kind) + '">Retry job</button>';
          writeJson('hs.sourceToolJob', { id: job.id, kind: active.kind,
            failed: true });
        }
        state.sourceToolJob = null;
      }).catch(function (error) {
        active.target.innerHTML = '<p class="hs-preview__fail">' + icon('ui-alert') +
          escapeHtml(error.message) + '</p>';
        active.delay = Math.min((active.delay || 1500) * 2, 10000);
        scheduleSourceToolPoll();
      });
  }

  function resumeStoredSourceToolJob() {
    if (state.sourceToolJob || !state.adminToken) return;
    var saved = readJson('hs.sourceToolJob', null);
    if (!saved || !saved.id || saved.completed || saved.failed) return;
    var row = saved.sourceName && el.sourceList.querySelector(
      '.hs-srow[data-name="' + cssEscape(saved.sourceName) + '"]');
    var target = saved.kind === 'discover' ? el.sourceDiscovery
      : (row ? row.querySelector('.hs-srow__result') : el.testPreview);
    state.sourceToolJob = {
      id: saved.id, kind: saved.kind, target: target,
      button: saved.kind === 'discover' ? el.discoverSourceBtn
        : (row ? row.querySelector('[data-src-act="test"]') : el.testSourceBtn),
      onComplete: saved.kind === 'discover' ? renderDiscovery : function (result) {
        renderPreview(target, result);
      }, delay: 500, sourceName: saved.sourceName || ''
    };
    renderSourceToolPending(target, { state: 'queued' });
    scheduleSourceToolPoll();
  }

  el.sourcesDialog.addEventListener('click', function (event) {
    var retry = event.target.closest('[data-job-retry]');
    if (!retry) return;
    var target = retry.closest('.hs-discovery, .hs-preview, .hs-srow__result') || el.testPreview;
    var retryRow = retry.closest('.hs-srow');
    var sourceName = retryRow ? retryRow.dataset.name : '';
    retry.disabled = true;
    fetchJson('/api/admin/jobs/' + encodeURIComponent(retry.dataset.jobRetry) + '/retry', {
      admin: true, method: 'POST'
    }).then(function (job) {
      state.sourceToolJob = {
        id: job.id, kind: retry.dataset.jobKind, target: target, button: null,
        onComplete: retry.dataset.jobKind === 'discover' ? renderDiscovery : function (result) {
          renderPreview(target, result);
        }, delay: 1500, sourceName: sourceName
      };
      writeJson('hs.sourceToolJob', { id: job.id, kind: retry.dataset.jobKind,
        sourceName: sourceName });
      renderSourceToolPending(target, job);
      scheduleSourceToolPoll();
    }).catch(function (error) {
      toast('error', error.message);
      retry.disabled = false;
    });
  });

  /* == Toasts ============================================================== */

  function toast(kind, message, undo) {
    var node = document.createElement('div');
    node.className = 'hs-toast hs-toast--' + kind + ' hs-cut-sm';
    node.innerHTML = icon(kind === 'success' ? 'ui-read' : 'ui-alert') +
                     '<span>' + escapeHtml(message) + '</span>';

    if (undo) {
      var button = document.createElement('button');
      button.className = 'hs-btn hs-btn--sm';
      button.textContent = 'Undo';
      button.addEventListener('click', function () {
        undo();
        node.remove();
      });
      node.appendChild(button);
      node.style.pointerEvents = 'auto';
    }

    el.toasts.appendChild(node);

    setTimeout(function () {
      node.dataset.leaving = 'true';
      setTimeout(function () { node.remove(); }, 200);
    }, undo ? 6000 : 3600);
  }

  /* == Theme =============================================================== */

  var THEMES = ['light', 'dark'];

  // No usable stored choice — nothing yet, or the retired 'system' — opens in
  // whichever theme the machine asks for. The button owns it from then on.
  function storedTheme() {
    var stored = readPref('hs.theme', '');
    if (stored === 'light' || stored === 'dark') return stored;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function applyTheme(preference) {
    var resolved = preference === 'dark' ? 'dark' : 'light';

    document.documentElement.dataset.theme = resolved;
    el.themeBtn.setAttribute('aria-label', 'Colour theme: ' + resolved +
      '. Click for ' + THEMES[(THEMES.indexOf(resolved) + 1) % THEMES.length] + '.');
    el.themeBtn.title = 'Theme: ' + resolved;
    writePref('hs.theme', resolved);
  }

  // Same swap, wrapped in a circular wipe out of the control that caused it.
  // Only the click path animates: the initial paint has no origin to open
  // from, and no gesture to explain the motion.
  function switchTheme(preference, origin) {
    if (!document.startViewTransition ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      applyTheme(preference);
      return;
    }

    var root = document.documentElement;
    var box = origin.getBoundingClientRect();
    var x = box.left + box.width / 2;
    var y = box.top + box.height / 2;

    root.style.setProperty('--theme-x', x + 'px');
    root.style.setProperty('--theme-y', y + 'px');
    // Reach the furthest corner, or the circle stops short of the page.
    root.style.setProperty('--theme-r', Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    ) + 'px');

    root.dataset.themeSwitching = 'true';
    document.startViewTransition(function () {
      applyTheme(preference);
    }).finished.then(clear, clear);

    function clear() { delete root.dataset.themeSwitching; }
  }

  /* == URL and selectors =================================================== */

  function readParam(name) {
    try {
      return new URLSearchParams(window.location.search).get(name);
    } catch (error) {
      return null;
    }
  }

  function syncUrl() {
    try {
      var params = new URLSearchParams();
      params.set('view', state.view);
      if (state.source) params.set('source', state.source);
      if (state.categories.length) params.set('category', state.categories.join(','));
      if (state.minScore) params.set('min_score', String(state.minScore));
      history.replaceState(null, '', window.location.pathname + '?' + params);
    } catch (error) { /* older browser: the URL just stays put */ }
  }

  function checkRadios(container, attribute, value) {
    Array.prototype.forEach.call(container.children, function (button) {
      var checked = button.dataset[attribute] === String(value);
      button.setAttribute('aria-checked', checked ? 'true' : 'false');
      button.tabIndex = checked ? 0 : -1;
    });
  }

  // Anything that changes which headlines qualify puts the feed back on its
  // first page: a reader who has just narrowed the list did not ask to stay
  // eight pages deep in the one they narrowed away.
  function resetPaging() {
    state.limit = FEED_PAGE;
  }

  function selectScore(score, options) {
    if (SCORE_FLOORS.indexOf(score) === -1) score = 0;
    state.minScore = score;
    resetPaging();
    writePref('hs.minScore', String(score));
    checkRadios(el.scoreSwitch, 'score', score);
    syncUrl();
    if (!options || !options.quiet) render();
  }

  // The nav also holds the signal floor, so only the tabs take part.
  function syncViewTabs(view) {
    Array.prototype.forEach.call(el.viewSwitch.querySelectorAll('[data-view]'), function (tab) {
      if (tab.dataset.view === view) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    });

    // On a narrow screen the tabs scroll sideways; keep the open one in view.
    var strip = el.viewSwitch;
    var open = strip.querySelector('[aria-current]');
    if (open && strip.scrollWidth > strip.clientWidth) {
      var offset = open.getBoundingClientRect().left - strip.getBoundingClientRect().left;
      strip.scrollLeft += offset - (strip.clientWidth - open.offsetWidth) / 2;
    }
  }

  function selectView(view, options) {
    view = VIEW_ALIASES[view] || view;
    if (VIEWS.indexOf(view) === -1) view = 'today';
    state.view = view;
    state.expandedId = null;
    resetPaging();
    writePref('hs.view', view);
    syncViewTabs(view);
    syncUrl();
    if (!options || !options.quiet) render();
  }

  function setFilter(kind, value) {
    if (kind === 'source') state.source = state.source === value ? '' : value;
    if (kind === 'category') {
      var at = state.categories.indexOf(value);
      if (at === -1) state.categories.push(value);
      else state.categories.splice(at, 1);
    }
    resetPaging();
    syncUrl();
    render();
  }

  function dropFilter(kind, value) {
    if (kind === 'all') {
      state.source = '';
      state.categories = [];
      state.query = '';
      el.search.value = '';
      selectScore(0, { quiet: true });
    }
    if (kind === 'query') { state.query = ''; el.search.value = ''; }
    if (kind === 'score') selectScore(0, { quiet: true });
    if (kind === 'source') state.source = '';
    if (kind === 'category') {
      state.categories = value
        ? state.categories.filter(function (name) { return name !== value; })
        : [];
    }
    resetPaging();
    syncUrl();
    render();
  }

  /* == Wiring ============================================================== */

  function debounce(fn, wait) {
    var timer;
    return function () {
      clearTimeout(timer);
      timer = setTimeout(fn, wait);
    };
  }

  // Radiogroups owe the keyboard arrow keys and Home/End, not just clicks.
  function wireSegment(container, attribute, onSelect) {
    container.addEventListener('click', function (event) {
      var button = event.target.closest('[data-' + attribute + ']');
      if (button && container.contains(button)) onSelect(button.dataset[attribute], button);
    });

    container.addEventListener('keydown', function (event) {
      var items = Array.prototype.slice.call(container.children);
      var index = items.indexOf(document.activeElement);
      if (index === -1) return;

      var next = null;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = index + 1;
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = index - 1;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = items.length - 1;
      else return;

      event.preventDefault();
      var target = items[(next + items.length) % items.length];
      target.focus();
      onSelect(target.dataset[attribute], target);
    });
  }

  wireSegment(el.scoreSwitch, 'score', function (value) {
    selectScore(Number(value));
  });

  // The tabs are links, so a modified click still opens the view in a new
  // tab; a plain one switches in place.
  el.viewSwitch.addEventListener('click', function (event) {
    var tab = event.target.closest('[data-view]');
    if (!tab || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
        event.button !== 0) return;
    event.preventDefault();
    if (tab.dataset.view !== state.view) selectView(tab.dataset.view);
  });

  el.search.addEventListener('input', debounce(function () {
    state.query = el.search.value;
    resetPaging();
    render();
  }, 120));

  el.refreshFromDialog.addEventListener('click', refresh);
  el.newPill.addEventListener('click', applyPending);
  el.helpBtn.addEventListener('click', function () { el.helpDialog.showModal(); });
  el.statusChip.addEventListener('click', function (event) {
    event.stopPropagation();
    var open = el.statusPanel.hidden;
    el.statusPanel.hidden = !open;
    el.statusChip.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  el.markReadBtn.addEventListener('click', function () {
    var articles = renderedArticles();
    var changed = 0;
    articles.forEach(function (article) {
      if (markRead(article.id, true)) changed++;
    });
    render();
    toast('success', changed
      ? plural(changed, 'headline') + ' marked read'
      : 'Everything shown was already read');
  });

  /* -- Grid delegation ---------------------------------------------------- */

  el.grid.addEventListener('click', function (event) {
    var trigger = event.target.closest('[data-act]');
    if (!trigger) return;

    var act = trigger.dataset.act;
    var rowNode = trigger.closest('[data-item][data-id]');
    var article = rowNode ? articleById(rowNode.dataset.id) : null;

    if (act === 'open') {
      // Let the browser follow the link; only the read flag is ours.
      openArticle(article, false);
      return;
    }

    event.preventDefault();

    if (act === 'expand') toggleExpanded(rowNode.dataset.id);
    else if (act === 'hide') handleHide(article);
    else if (act === 'toggle-read') {
      markRead(article.id, !isRead(article.id));
      render();
      select(article.id);
    } else if (act === 'toggle-pin') {
      togglePinned(trigger.dataset.value);
      render();
    } else if (act === 'expand-topic') toggleOpen(state.openTopics, trigger.dataset.value, 'topic-');
    else if (act === 'expand-source') toggleOpen(state.openSources, trigger.dataset.value, 'source-');
    else if (act === 'load-more') {
      state.limit += FEED_PAGE;
      render();
    } else if (act === 'filter-source') setFilter('source', trigger.dataset.value);
    else if (act === 'filter-category') setFilter('category', trigger.dataset.value);
    else if (act === 'clear-filters') dropFilter('all');
    else if (act === 'retry') load();
  });

  el.grid.addEventListener('mousedown', function (event) {
    var row = event.target.closest('[data-item][data-id]');
    if (row) select(row.dataset.id);
  });

  el.filters.addEventListener('click', function (event) {
    var trigger = event.target.closest('[data-act="drop-filter"]');
    if (trigger) dropFilter(trigger.dataset.value, trigger.dataset.topic);
  });

  el.topicsBtn.addEventListener('click', function (event) {
    event.stopPropagation();
    if (!closeTopics()) openTopics();
  });

  // Picking re-renders the panel in place, so focus goes back to the topic
  // just pressed and the keyboard keeps its place in the list.
  el.topicsPanel.addEventListener('click', function (event) {
    // Picking redraws the panel, so by the time this click reaches the
    // document its target is gone and would read as a click outside.
    event.stopPropagation();
    var item = event.target.closest('[data-topic]');
    if (item) {
      var name = item.dataset.topic;
      setFilter('category', name);
      var again = Array.prototype.filter.call(el.topicsPanel.querySelectorAll('[data-topic]'),
        function (node) { return node.dataset.topic === name; })[0];
      if (again) again.focus();
      return;
    }
    var action = event.target.closest('[data-topics]');
    if (!action) return;
    if (action.dataset.topics === 'clear') dropFilter('category');
    if (action.dataset.topics === 'done') { closeTopics(); el.topicsBtn.focus(); }
  });

  // Anchors in the category index scroll rather than jump, so the reader keeps
  // their place in the page instead of being teleported into it.
  el.catIndexNav.addEventListener('click', function (event) {
    var pin = event.target.closest('[data-act="toggle-pin"]');
    if (pin) {
      event.preventDefault();
      togglePinned(pin.dataset.value);
      render();
      return;
    }

    var link = event.target.closest('.hs-catindex__link');
    if (!link) return;
    event.preventDefault();
    scrollToAnchor(link.getAttribute('href').slice(1));
  });

  el.jump.addEventListener('change', function () { scrollToAnchor(el.jump.value); });

  window.addEventListener('scroll', updateActiveTopic, { passive: true });

  el.themeBtn.addEventListener('click', function () {
    var current = storedTheme();
    switchTheme(THEMES[(THEMES.indexOf(current) + 1) % THEMES.length], el.themeBtn);
  });

  /* -- Reading tools menu ------------------------------------------------- */

  function closeMoreMenu() {
    el.moreMenu.hidden = true;
    el.moreBtn.setAttribute('aria-expanded', 'false');
  }

  el.moreBtn.addEventListener('click', function (event) {
    event.stopPropagation();
    var open = el.moreMenu.hidden;
    el.moreMenu.hidden = !open;
    el.moreBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  el.moreMenu.addEventListener('click', function (event) {
    // Everything left in here is an errand -- it runs once and it is done --
    // so any click dismisses the menu on its way out.
    closeMoreMenu();

    var transfer = event.target.closest('[data-state]');
    if (transfer) {
      if (transfer.dataset.state === 'import') el.stateFile.click();
      else downloadReadingState();
      return;
    }

    var trigger = event.target.closest('[data-export]');
    if (!trigger) return;

    var articles = renderedArticles();
    var text = trigger.dataset.export === 'markdown'
      ? articles.map(function (a) {
          return '- [' + a.title + '](' + a.link + ') — ' + a.source +
                 ' (' + scoreOf(a) + ')';
        }).join('\n')
      : articles.map(function (a) { return a.link; }).join('\n');

    if (!navigator.clipboard) {
      toast('error', 'Clipboard is unavailable in this browser.');
      return;
    }
    navigator.clipboard.writeText(text).then(function () {
      toast('success', plural(articles.length, 'link') + ' copied');
    }).catch(function () {
      toast('error', 'Could not write to the clipboard.');
    });
  });

  function downloadReadingState() {
    var blob = new Blob([JSON.stringify(readingStateDocument(), null, 2)],
      { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'high-signal-reading-state.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast('success', plural(store.read.length, 'read headline') + ' and ' +
      plural(store.hidden.length, 'hidden headline') + ' saved to a file');
  }

  el.stateFile.addEventListener('change', function () {
    var file = el.stateFile.files && el.stateFile.files[0];
    if (!file) return;
    // Reset first: choosing the same file twice should still fire a change.
    el.stateFile.value = '';
    if (file.size > 8 * 1024 * 1024) {
      toast('error', 'That file is too large to be a reading state export.');
      return;
    }
    file.text().then(function (text) {
      var added = mergeReadingState(JSON.parse(text));
      var counts = [
        added.read ? plural(added.read, 'read headline') : '',
        added.hidden ? plural(added.hidden, 'hidden headline') : '',
        added.pinned ? plural(added.pinned, 'pinned category') : ''
      ].filter(Boolean);
      render();
      toast('success', counts.length
        ? 'Merged ' + counts.join(', ')
        : 'That file held nothing this browser did not already have');
    }).catch(function (error) {
      toast('error', error instanceof SyntaxError
        ? 'That file is not valid JSON.'
        : error.message || 'Could not read that file.');
    });
  });

  document.addEventListener('click', function (event) {
    if (!el.moreMenu.hidden && !event.target.closest('.hs-menuwrap')) closeMoreMenu();
    if (!event.target.closest('.hs-topics, .hs-topics__panel')) closeTopics();
    if (!el.statusPanel.hidden && !event.target.closest('.hs-status')) closeStatusPanel();
  });

  /* -- Dialogs ------------------------------------------------------------ */

  [el.sourcesDialog, el.helpDialog].forEach(function (dialog) {
    dialog.addEventListener('click', function (event) {
      if (event.target.closest('[data-close]')) dialog.close();
      // A click on the backdrop lands on the dialog element itself.
      if (event.target === dialog) dialog.close();
    });
  });

  el.adminToken.addEventListener('input', debounce(function () {
    state.adminToken = el.adminToken.value.trim();
    state.adminSources = {};
    if (!state.adminToken) {
      el.adminStatus.textContent = hostedSourceMode()
        ? 'Public source health is visible. Owner actions require the token for this session.'
        : 'Local source controls do not require an owner token.';
      renderSourceList();
      return;
    }
    loadAdminSources().catch(function () {});
  }, 250));

  el.sourceList.addEventListener('click', function (event) {
    var trigger = event.target.closest('[data-src-act]');
    if (!trigger) return;

    var rowNode = trigger.closest('.hs-srow');
    var name = rowNode.dataset.name;
    var config = sourceConfig(name);
    if (!config) return;

    var act = trigger.dataset.srcAct;
    if (!canManageSources()) {
      toast('error', 'Enter the owner token first.');
      return;
    }

    if (act === 'test') {
      var target = rowNode.querySelector('.hs-srow__result');
      testSource({
        name: name, url: config.url, selector: config.selector,
        fallback: config.fallback, tier: config.tier, category: config.category,
        type: config.type, feed_url: config.feed_url,
        fetch_strategies: config.fetch_strategies,
        retention_hours: config.retention_hours,
        allow_empty: config.allow_empty,
        allowed_hosts: config.allowed_hosts,
        path_prefixes: config.path_prefixes
      }, target, trigger);
      return;
    }

    if (act === 'toggle') {
      var enable = trigger.getAttribute('aria-pressed') !== 'true';
      var toggleUrl = hostedSourceMode()
        ? '/api/admin/sources/' + encodeURIComponent(config.id)
        : '/api/sources/' + encodeURIComponent(name);
      fetchJson(toggleUrl, {
        admin: hostedSourceMode(),
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(hostedSourceMode()
          ? { revision: config.revision, changes: { enabled: enable } }
          : { enabled: enable })
      }).then(function () {
        return hostedSourceMode() ? loadAdminSources() : fetchJson('/api/sources').then(applyHealth);
      }).then(function () {
        renderSourceList(name);
        render();
        toast('success', name + (enable ? ' enabled' : ' disabled'));
      }).catch(function (error) {
        toast('error', error.message);
      });
      return;
    }

    if (act === 'delete') {
      if (!window.confirm('Remove "' + name + '" from shared sources?')) return;
      var deleteUrl = hostedSourceMode()
        ? '/api/admin/sources/' + encodeURIComponent(config.id)
        : '/api/sources/' + encodeURIComponent(name);
      fetchJson(deleteUrl, {
        admin: hostedSourceMode(), method: 'DELETE',
        headers: hostedSourceMode() ? { 'Content-Type': 'application/json' } : {},
        body: hostedSourceMode() ? JSON.stringify({ revision: config.revision }) : undefined
      })
        .then(function () {
          return hostedSourceMode() ? loadAdminSources() : fetchJson('/api/sources').then(applyHealth);
        })
        .then(function () {
          renderSourceList();
          render();
          toast('success', name + ' removed');
        }).catch(function (error) {
          toast('error', error.message);
        });
    }
  });

  function addSourcePayload() {
    var data = new FormData(el.addSourceForm);
    var payload = {};
    ['name', 'url', 'selector', 'fallback', 'tier', 'category', 'type', 'feed_url'].forEach(function (key) {
      payload[key] = (data.get(key) || '').toString().trim();
    });
    return payload;
  }

  el.discoverSourceBtn.addEventListener('click', function () {
    var payload = addSourcePayload();
    if (!payload.url) {
      toast('error', 'Add a URL first.');
      return;
    }
    discoverSource(payload, el.discoverSourceBtn);
  });

  el.testSourceBtn.addEventListener('click', function () {
    var payload = addSourcePayload();
    if (!payload.url) {
      toast('error', 'Add a URL first.');
      return;
    }
    testSource(payload, el.testPreview, el.testSourceBtn);
  });

  el.sourceDiscovery.addEventListener('click', function (event) {
    var button = event.target.closest('[data-candidate-pick]');
    if (!button) return;
    selectedCandidate = Number(button.dataset.candidatePick);
    applyCandidate(sourceCandidates[selectedCandidate]);
  });

  el.addSourceForm.elements.url.addEventListener('input', function () {
    resetDiscovery();
    el.testPreview.hidden = true;
  });

  [el.sourceSelector, el.sourceFallback].forEach(function (input) {
    input.addEventListener('input', function () {
      el.sourceType.value = 'static';
      el.sourceFeedUrl.value = '';
    });
  });

  el.addSourceForm.addEventListener('submit', function (event) {
    event.preventDefault();
    var payload = addSourcePayload();

    if (!canManageSources()) {
      toast('error', 'Enter the owner token first.');
      return;
    }
    fetchJson(hostedSourceMode() ? '/api/admin/sources' : '/api/sources', {
      admin: hostedSourceMode(),
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function () {
      el.addSourceForm.reset();
      resetDiscovery();
      el.testPreview.hidden = true;
      el.addSource.open = false;
      return hostedSourceMode() ? loadAdminSources() : fetchJson('/api/sources').then(applyHealth);
    }).then(function () {
      renderSourceList(payload.name);
      toast('success', payload.name + ' added — it will appear after the next scrape');
    }).catch(function (error) {
      toast('error', error.message);
    });
  });

  /* -- Keyboard ----------------------------------------------------------- */

  function isTyping(target) {
    return target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' ||
                      target.tagName === 'SELECT' || target.isContentEditable);
  }

  document.addEventListener('keydown', function (event) {
    // A modal <dialog> handles its own Escape; stepping on it here would also
    // collapse the row behind the dialog.
    if (el.sourcesDialog.open || el.helpDialog.open) return;

    if (event.key === 'Escape') {
      if (!el.moreMenu.hidden) { closeMoreMenu(); return; }
      if (closeTopics()) { el.topicsBtn.focus(); return; }
      if (!el.statusPanel.hidden) { closeStatusPanel(); el.statusChip.focus(); return; }
      if (document.activeElement === el.search) {
        el.search.value = '';
        state.query = '';
        resetPaging();
        render();
        el.search.blur();
      } else if (state.expandedId) {
        state.expandedId = null;
        render();
      }
      return;
    }

    if (isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;

    var article = selectedArticle();

    switch (event.key) {
      case 'j': event.preventDefault(); moveSelection(1); break;
      case 'k': event.preventDefault(); moveSelection(-1); break;
      case 'o':
      case 'Enter':
        if (article) { event.preventDefault(); openArticle(article, true); }
        break;
      case ' ':
        if (article) { event.preventDefault(); toggleExpanded(article.id); }
        break;
      case 'm':
        if (article) {
          event.preventDefault();
          markRead(article.id, !isRead(article.id));
          render();
          select(article.id);
        }
        break;
      case 'x':
        if (article) { event.preventDefault(); handleHide(article); }
        break;
      case '/':
        event.preventDefault();
        el.search.focus();
        el.search.select();
        break;
      case '?':
        event.preventDefault();
        el.helpDialog.showModal();
        break;
      case '1': selectView('today'); break;
      case '2': selectView('latest'); break;
      case '3': selectView('topics'); break;
      case '4': selectView('sources'); break;
      default: break;
    }
  });

  /* == Boot ================================================================ */

  applyTheme(storedTheme());

  // Read every stored and linked preference before applying any of them: each
  // selector rewrites the URL, which would clobber the others mid-boot.
  var boot = {
    view: readParam('view') || readPref('hs.view', 'today'),
    score: Number(readParam('min_score') || readPref('hs.minScore', '0')) || 0,
    source: readParam('source') || '',
    // Several topics travel as one comma-separated list; no topic name has a comma.
    categories: (readParam('category') || '').split(',').map(function (name) {
      return name.trim();
    }).filter(Boolean)
  };

  state.source = boot.source;
  state.categories = boot.categories;

  selectView(boot.view, { quiet: true });
  selectScore(boot.score, { quiet: true });

  // Stamp the visit on the way out, not on the way in, so the tags are there
  // for as long as the reader is.
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stampVisit();
  });
  window.addEventListener('pagehide', stampVisit);

  load().catch(function () {});

  setInterval(function () {
    if (!document.hidden) load({ silent: true }).catch(function () {});
  }, POLL_MS);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) {
      load({ silent: true }).catch(function () {});
      scheduleSourceToolPoll();
    }
  });
  setInterval(function () {
    if (state.status === 'ready') { renderDateline(); renderStatus(); }
  }, 20000);
})();
