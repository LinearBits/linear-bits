import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  LayersIcon,
  LayoutGridIcon,
  PenSquareIcon,
  Rows3Icon,
  RssIcon,
  SearchIcon,
  XIcon,
} from 'lucide-react';
import { SIMULATOR_STACK } from './simulatorStack';
import { replaceAppUrl, subscribeAppUrl } from '@/hooks/appRoute';
import { SimulatorStackPicker } from './SimulatorUnitView';
import './articleDoc.css';
import {
  ALL_ARTICLES,
  ARTICLE_CATEGORIES,
  ARTICLE_SERIES,
  LATEST_ARTICLE,
  allArticlesWithCustom,
  articleSeriesWithCustom,
  cleanLibraryView,
  facetCounts,
  facetTotal,
  filterArticles,
  groupArticlesByMonth,
  isLibraryFiltered,
  seriesFor,
  type LibraryView,
} from './catalog';
import { CUSTOM_ARTICLES_EVENT } from './articleDrafts';
import { DENSITIES, DENSITY_KEY, Lead, LibraryResults, NavItem } from './ArticleLibraryParts';
import { libraryViewFromSearch, writeLibraryView } from './libraryUrl';
import {
  Emblem,
  articleHref,
  articlesRoot,
  categoryStyle,
  rememberShelf,
  safeArticleAssetSrc,
} from './shared';
import { studioArticlesHref, useCanAuthorStudioContent } from '@/hooks/useStudioAuthoring';
import { countOf, formatCount, formatDuration } from './format';
import { useSlashFocus, useViewerChoice } from './viewerHooks';

const initialView = () => libraryViewFromSearch(window.location.search);

const TOTAL_MINUTES = ALL_ARTICLES.reduce((total, article) => total + article.readingMinutes, 0);

export function Library() {
  const canAuthor = useCanAuthorStudioContent();
  const [view, setView] = useState(initialView);
  // The box keeps what was typed; the view keeps the trimmed query. Binding the
  // box to the trimmed value swallowed every space, so "memory palace" became
  // "memorypalace".
  const [queryText, setQueryText] = useState(() => view.query ?? '');
  const searchRef = useRef<HTMLInputElement>(null);
  useSlashFocus(searchRef);
  const [density, chooseDensity] = useViewerChoice(DENSITY_KEY, DENSITIES, 'grid');
  const [customVersion, setCustomVersion] = useState(0);
  const [stackOpen, setStackOpen] = useState(false);
  useEffect(() => {
    const onPopState = () => {
      const next = initialView();
      setView(next);
      // The shelf's own URL writes echo back through subscribeAppUrl with the
      // trimmed query; keep what was typed when it still means the same search.
      setQueryText((typed) =>
        typed.trim() === (next.query ?? '').trim() ? typed : (next.query ?? ''),
      );
    };
    const onCustomChange = () => setCustomVersion((v) => v + 1);
    const stopAppUrl = subscribeAppUrl(onPopState);
    window.addEventListener('popstate', onPopState);
    window.addEventListener(CUSTOM_ARTICLES_EVENT, onCustomChange);
    rememberShelf(`${window.location.pathname}${window.location.search}`);
    return () => {
      stopAppUrl();
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener(CUSTOM_ARTICLES_EVENT, onCustomChange);
    };
  }, []);

  const update = (patch: Partial<Record<keyof LibraryView, string | undefined>>) => {
    const raw = { ...view, ...patch };
    const next = cleanLibraryView({
      category: raw.category ?? null,
      seriesId: raw.seriesId ?? null,
      tag: raw.tag ?? null,
      query: raw.query ?? null,
      sort: raw.sort ?? null,
    });
    const url = new URL(window.location.href);
    writeLibraryView(url, next);
    replaceAppUrl(`${url.pathname}${url.search}${url.hash}`);
    rememberShelf(`${url.pathname}${url.search}`);
    setView(next);
    // A topic or series click leaves the box as typed; re-reading the trimmed
    // view would drop a trailing space and glue the next word onto the last.
    if ('query' in patch) setQueryText(patch.query ?? '');
  };
  // The control that clears the filters leaves with them, so focus goes to the search box.
  const clearAll = () => {
    update({ category: undefined, seriesId: undefined, tag: undefined, query: undefined });
    searchRef.current?.focus();
  };
  const showResults = () => {
    const region = document.getElementById('article-results');
    region?.focus({ preventScroll: true });
    region?.scrollIntoView?.({ block: 'start' });
  };

  const { allSeries, allArticles } = useMemo(
    () => ({ allSeries: articleSeriesWithCustom(), allArticles: allArticlesWithCustom() }),
    // A custom-article change is announced by event, not by a value this page holds.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [customVersion],
  );
  const { results, categoryCounts, seriesCounts, categoryTotal, seriesTotal } = useMemo(
    () => ({
      results: filterArticles(view),
      categoryCounts: facetCounts(view, 'category'),
      seriesCounts: facetCounts(view, 'seriesId'),
      categoryTotal: facetTotal(view, 'category'),
      seriesTotal: facetTotal(view, 'seriesId'),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [view, customVersion],
  );
  // The bookshelf: series in reading order, each under its own heading. Any
  // narrowing other than "one series" turns the page into a flat result list.
  const shelved = !view.sort && !view.query && !view.category && !view.tag;
  const shelves = useMemo(
    () =>
      shelved ? allSeries.filter((series) => !view.seriesId || series.id === view.seriesId) : [],
    [shelved, view.seriesId, allSeries],
  );
  const filtered = isLibraryFiltered(view);
  const start = allArticles[0] ?? ALL_ARTICLES[0];
  const totalMinutes = useMemo(
    () =>
      allArticles === ALL_ARTICLES
        ? TOTAL_MINUTES
        : allArticles.reduce((total, article) => total + article.readingMinutes, 0),
    [allArticles],
  );
  const showLead = shelved && !view.seriesId && LATEST_ARTICLE !== null;
  const months = useMemo(
    () => (view.sort === 'newest' ? groupArticlesByMonth(results) : []),
    [results, view.sort],
  );
  const heading = view.seriesId
    ? (seriesFor(view.seriesId)?.title ?? 'All articles')
    : view.category
      ? view.category
      : view.tag
        ? `#${view.tag}`
        : view.query
          ? 'Search results'
          : view.sort === 'newest'
            ? 'Newest first'
            : 'All articles';

  return (
    <div className="article-studio article-studio--library">
      <div className="article-studio__lib">
        <aside className="article-studio__rail" aria-label="Browse the articles">
          <header className="article-studio__intro">
            <a className="article-studio__eyebrow article-studio__crumb" href={articlesRoot()}>
              <ArrowLeftIcon size={12} aria-hidden="true" /> Articles front page
            </a>
            <h1>The library.</h1>
            <p>
              Every article in one place. Filter by topic, series or tag, search the ideas, or read
              newest first.
            </p>
            <dl className="article-studio__stats">
              <div>
                <dt>Articles</dt>
                <dd>{formatCount(allArticles.length)}</dd>
              </div>
              <div>
                <dt>Series</dt>
                <dd>{formatCount(allSeries.length)}</dd>
              </div>
              <div>
                <dt>Reading</dt>
                <dd>{formatDuration(totalMinutes)}</dd>
              </div>
            </dl>
            <div className="article-studio__rail-actions">
              <button
                tabIndex={0}
                type="button"
                className="article-studio__rail-action"
                onClick={() => setStackOpen(true)}
              >
                <LayersIcon size={14} aria-hidden="true" />
                Simulator Stack ({SIMULATOR_STACK.length})
              </button>
              {canAuthor ? (
                <a
                  href={studioArticlesHref()}
                  className="article-studio__rail-action"
                  data-tone="author"
                >
                  <PenSquareIcon size={14} aria-hidden="true" />
                  Write articles in YouTube Studio
                </a>
              ) : null}
            </div>
          </header>
          {stackOpen ? <SimulatorStackPicker onClose={() => setStackOpen(false)} /> : null}

          <div className="article-studio__controls">
            <div className="article-studio__search">
              <SearchIcon size={16} aria-hidden="true" />
              <input
                ref={searchRef}
                aria-label="Search articles"
                aria-keyshortcuts="/"
                value={queryText}
                onChange={(event) => update({ query: event.target.value })}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    showResults();
                    return;
                  }
                  if (event.key !== 'Escape' || !queryText) return;
                  event.preventDefault();
                  event.stopPropagation();
                  update({ query: undefined });
                }}
                placeholder="Search titles, ideas, and topics"
                type="search"
              />
              {queryText ? (
                <button
                  tabIndex={0}
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    update({ query: undefined });
                    searchRef.current?.focus();
                  }}
                >
                  <XIcon size={14} aria-hidden="true" />
                </button>
              ) : (
                <kbd aria-hidden="true">/</kbd>
              )}
            </div>
            <div className="article-studio__controls-row">
              <div className="article-studio__segment" role="group" aria-label="Order">
                <button
                  tabIndex={0}
                  type="button"
                  aria-pressed={view.sort !== 'newest'}
                  onClick={() => update({ sort: undefined })}
                >
                  Reading order
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  aria-pressed={view.sort === 'newest'}
                  onClick={() => update({ sort: 'newest' })}
                >
                  Newest
                </button>
              </div>
              <div className="article-studio__segment" role="group" aria-label="Layout">
                <button
                  tabIndex={0}
                  type="button"
                  aria-label="Grid layout"
                  title="Grid"
                  aria-pressed={density === 'grid'}
                  onClick={() => chooseDensity('grid')}
                >
                  <LayoutGridIcon size={15} aria-hidden="true" />
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  aria-label="List layout"
                  title="List"
                  aria-pressed={density === 'list'}
                  onClick={() => chooseDensity('list')}
                >
                  <Rows3Icon size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <button
            tabIndex={0}
            type="button"
            className="article-studio__jump-results"
            aria-controls="article-results"
            onClick={showResults}
          >
            View results
            <span>{countOf(results.length, 'article')}</span>
          </button>

          <nav className="article-studio__index" aria-label="Topics">
            <p className="article-studio__index-label">Topics</p>
            <ul>
              <NavItem
                active={!view.category}
                count={categoryTotal}
                onClick={() => update({ category: undefined })}
              >
                All topics
              </NavItem>
              {ARTICLE_CATEGORIES.map((category) => (
                <NavItem
                  key={category.id}
                  active={view.category === category.id}
                  count={categoryCounts.get(category.id) ?? 0}
                  lead={<i className="article-studio__dot" style={categoryStyle(category.id)} />}
                  onClick={() =>
                    update({ category: view.category === category.id ? undefined : category.id })
                  }
                >
                  {category.label}
                </NavItem>
              ))}
            </ul>
          </nav>

          <nav className="article-studio__index" aria-label="Series">
            <p className="article-studio__index-label">Series</p>
            <ul>
              <NavItem
                active={!view.seriesId}
                count={seriesTotal}
                onClick={() => update({ seriesId: undefined })}
              >
                All series
              </NavItem>
              {ARTICLE_SERIES.map((series) => (
                <NavItem
                  key={series.id}
                  active={view.seriesId === series.id}
                  count={seriesCounts.get(series.id) ?? 0}
                  lead={<Emblem emblem={series.emblem} size={13} />}
                  onClick={() =>
                    update({ seriesId: view.seriesId === series.id ? undefined : series.id })
                  }
                >
                  {series.title}
                </NavItem>
              ))}
            </ul>
          </nav>

          {view.tag || filtered ? (
            <div className="article-studio__active" role="group" aria-label="Active filters">
              {view.category ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="article-studio__tagchip"
                  aria-label={`Remove topic ${view.category}`}
                  onClick={() => {
                    update({ category: undefined });
                    searchRef.current?.focus();
                  }}
                >
                  {view.category}
                  <XIcon size={12} aria-hidden="true" />
                </button>
              ) : null}
              {view.seriesId ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="article-studio__tagchip"
                  aria-label={`Remove series ${seriesFor(view.seriesId)?.title ?? view.seriesId}`}
                  onClick={() => {
                    update({ seriesId: undefined });
                    searchRef.current?.focus();
                  }}
                >
                  {seriesFor(view.seriesId)?.title ?? view.seriesId}
                  <XIcon size={12} aria-hidden="true" />
                </button>
              ) : null}
              {view.tag ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="article-studio__tagchip"
                  aria-pressed="true"
                  onClick={() => {
                    update({ tag: undefined });
                    searchRef.current?.focus();
                  }}
                >
                  #{view.tag}
                  <XIcon size={12} aria-hidden="true" />
                </button>
              ) : null}
              {filtered ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="article-studio__clear"
                  onClick={clearAll}
                >
                  Clear all
                </button>
              ) : null}
            </div>
          ) : null}

          <footer className="article-studio__rail-foot">
            {start ? (
              <a className="article-studio__start" href={articleHref(start.slug)}>
                <img
                  src={safeArticleAssetSrc(start.cover.src) || undefined}
                  alt=""
                  width={1280}
                  height={720}
                />
                <span className="article-studio__start-copy">
                  <span className="article-studio__eyebrow">
                    Start here <ArrowRightIcon size={12} aria-hidden="true" />
                  </span>
                  <strong>{start.title}</strong>
                </span>
              </a>
            ) : null}
            <a className="article-studio__rss" href="/articles/feed.xml">
              <RssIcon size={13} aria-hidden="true" /> Follow by RSS
            </a>
          </footer>
        </aside>

        <div className="article-studio__main">
          {showLead && LATEST_ARTICLE ? <Lead article={LATEST_ARTICLE} /> : null}
          <LibraryResults
            shelves={shelved && results.length ? shelves : null}
            narrowedToSeries={Boolean(view.seriesId)}
            onOnlySeries={(seriesId) => update({ seriesId })}
            heading={heading}
            query={view.query}
            results={results}
            months={months}
            density={density}
            onClearAll={clearAll}
          />
        </div>
      </div>
    </div>
  );
}
