import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownIcon,
  LayersIcon,
  LibraryIcon,
  PenSquareIcon,
  RssIcon,
  SearchIcon,
} from 'lucide-react';
import { SIMULATOR_STACK } from './simulatorStack';
import { SimulatorStackPicker } from './SimulatorUnitView';
import './articleDoc.css';
import { allArticlesWithCustom, articleSeriesWithCustom, filterArticles } from './catalog';
import { CUSTOM_ARTICLES_EVENT, getArticleMetadata } from './articleDrafts';
import { FINISHED_AT, readingHistory, type ReadingEntry } from './readingHistory';
import {
  ArticleIndexRow,
  ContinueReadingStrip,
  DashboardCard,
  FeaturedSpotlight,
  SeriesIndexPanel,
  SeriesShelfHeader,
} from './ArticlesLandingParts';
import {
  ArticlesLandingToolbar,
  type LandingViewMode,
  type SortMode,
  type StatusFilter,
} from './ArticlesLandingToolbar';
import { countOf, formatCount, formatDuration } from './format';
import { articlesRoot, libraryHref, rememberShelf } from './shared';
import type { ArticleSummary } from './types';
import { studioArticlesHref, useCanAuthorStudioContent } from '@/hooks/useStudioAuthoring';
import { useSlashFocus, useViewerChoice } from './viewerHooks';

const VIEW_MODES: readonly LandingViewMode[] = ['series', 'grid', 'index'];
const VIEW_KEY = 'article-studio:landing-view';

function newestFirst(articles: readonly ArticleSummary[]): ArticleSummary[] {
  return [...articles].sort(
    (left, right) => (right.date ?? '').localeCompare(left.date ?? '') || right.part - left.part,
  );
}

/** The story the dashboard highlights: one the studio marked featured, else the newest. */
function pickFeatured(articles: readonly ArticleSummary[]): ArticleSummary | null {
  const featured = articles.find((article) => getArticleMetadata(article.slug).featured === true);
  return featured ?? newestFirst(articles)[0] ?? null;
}

function sortArticles(
  articles: readonly ArticleSummary[],
  sort: SortMode,
): readonly ArticleSummary[] {
  if (sort === 'series') return articles;
  const copy = [...articles];
  if (sort === 'newest') {
    return copy.sort(
      (left, right) => (right.date ?? '').localeCompare(left.date ?? '') || right.part - left.part,
    );
  }
  if (sort === 'shortest') {
    return copy.sort(
      (left, right) =>
        left.readingMinutes - right.readingMinutes || left.title.localeCompare(right.title),
    );
  }
  return copy.sort(
    (left, right) =>
      right.sceneCount - left.sceneCount || right.readingMinutes - left.readingMinutes,
  );
}

function matchesStatus(progress: number, status: StatusFilter): boolean {
  if (status === 'all') return true;
  if (status === 'read') return progress >= FINISHED_AT;
  if (status === 'started') return progress > 0 && progress < FINISHED_AT;
  return progress <= 0;
}

/**
 * The articles landing dashboard: compact masthead, unobstructed featured spotlight,
 * live series index, optional continue-reading strip, sticky search/filter toolbar,
 * and three switchable browsing layouts (grouped series shelves, compact grid, ledger index).
 */
export function ArticlesLanding() {
  const canAuthor = useCanAuthorStudioContent();
  const [version, setVersion] = useState(0);
  const [history, setHistory] = useState<readonly ReadingEntry[]>([]);
  const [stackOpen, setStackOpen] = useState(false);

  const [queryText, setQueryText] = useState('');
  const [category, setCategory] = useState<string | undefined>(undefined);
  const [seriesId, setSeriesId] = useState<string | undefined>(undefined);
  const [tag, setTag] = useState<string | undefined>(undefined);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sort, setSort] = useState<SortMode>('series');
  const [tagsOpen, setTagsOpen] = useState(false);
  const [viewMode, chooseViewMode] = useViewerChoice(VIEW_KEY, VIEW_MODES, 'series');

  const searchRef = useRef<HTMLInputElement>(null);
  useSlashFocus(searchRef);

  useEffect(() => {
    rememberShelf(articlesRoot());
    setHistory(readingHistory());
    const onCustomChange = () => setVersion((value) => value + 1);
    window.addEventListener(CUSTOM_ARTICLES_EVENT, onCustomChange);
    return () => window.removeEventListener(CUSTOM_ARTICLES_EVENT, onCustomChange);
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const allSeries = useMemo(() => articleSeriesWithCustom(), [version]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const articles = useMemo(() => allArticlesWithCustom(), [version]);

  const bySlug = useMemo(
    () => new Map(articles.map((article) => [article.slug, article] as const)),
    [articles],
  );
  const progressBySlug = useMemo(
    () => new Map(history.map((entry) => [entry.slug, entry.progress] as const)),
    [history],
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const featured = useMemo(() => pickFeatured(articles), [articles, version]);

  const { totalMinutes, totalRooms, categories, tags } = useMemo(() => {
    let minutes = 0;
    let rooms = 0;
    const catCounts = new Map<string, number>();
    const tagCounts = new Map<string, number>();
    for (const article of articles) {
      minutes += article.readingMinutes;
      rooms += article.sceneCount;
      catCounts.set(article.category, (catCounts.get(article.category) ?? 0) + 1);
      for (const item of article.tags) {
        tagCounts.set(item, (tagCounts.get(item) ?? 0) + 1);
      }
    }
    const categoryList = [...catCounts.entries()]
      .map(([id, count]) => ({ id, count }))
      .sort((left, right) => right.count - left.count || left.id.localeCompare(right.id));
    const tagList = [...tagCounts.entries()].sort(
      (left, right) => right[1] - left[1] || left[0].localeCompare(right[0]),
    );
    return { totalMinutes: minutes, totalRooms: rooms, categories: categoryList, tags: tagList };
  }, [articles]);

  const trimmedQuery = queryText.trim();
  const hasFilters = Boolean(trimmedQuery || category || seriesId || tag || statusFilter !== 'all');

  const matched = useMemo(() => {
    const base = filterArticles(
      {
        ...(category ? { category } : {}),
        ...(seriesId ? { seriesId } : {}),
        ...(tag ? { tag } : {}),
        ...(trimmedQuery ? { query: trimmedQuery } : {}),
      },
      articles,
    );
    const withStatus =
      statusFilter === 'all'
        ? base
        : base.filter((article) =>
            matchesStatus(progressBySlug.get(article.slug) ?? 0, statusFilter),
          );
    return sortArticles(withStatus, sort);
  }, [articles, category, seriesId, tag, trimmedQuery, statusFilter, progressBySlug, sort]);

  const topicCounts = useMemo(() => {
    const base = filterArticles(
      {
        ...(seriesId ? { seriesId } : {}),
        ...(tag ? { tag } : {}),
        ...(trimmedQuery ? { query: trimmedQuery } : {}),
      },
      articles,
    ).filter((article) => matchesStatus(progressBySlug.get(article.slug) ?? 0, statusFilter));
    const counts = new Map<string, number>();
    for (const article of base) {
      counts.set(article.category, (counts.get(article.category) ?? 0) + 1);
    }
    return { map: counts, total: base.length };
  }, [articles, seriesId, tag, trimmedQuery, statusFilter, progressBySlug]);

  const seriesCounts = useMemo(() => {
    const base = filterArticles(
      {
        ...(category ? { category } : {}),
        ...(tag ? { tag } : {}),
        ...(trimmedQuery ? { query: trimmedQuery } : {}),
      },
      articles,
    ).filter((article) => matchesStatus(progressBySlug.get(article.slug) ?? 0, statusFilter));
    const counts = new Map<string, number>();
    for (const article of base) {
      counts.set(article.seriesId, (counts.get(article.seriesId) ?? 0) + 1);
    }
    return counts;
  }, [articles, category, tag, trimmedQuery, statusFilter, progressBySlug]);

  const isCrossFilteredForSeries = Boolean(
    trimmedQuery || category || tag || statusFilter !== 'all',
  );
  const showSeriesShelves = viewMode === 'series' && sort === 'series' && !isCrossFilteredForSeries;

  const visibleShelves = useMemo(() => {
    if (!showSeriesShelves) return [];
    return allSeries.filter((series) => !seriesId || series.id === seriesId);
  }, [showSeriesShelves, allSeries, seriesId]);

  const libraryCarryHref = libraryHref({
    ...(category ? { topic: category } : {}),
    ...(seriesId ? { series: seriesId } : {}),
    ...(tag ? { tag } : {}),
    ...(trimmedQuery ? { q: trimmedQuery } : {}),
    ...(sort === 'newest' ? { sort: 'newest' } : {}),
  });

  const clearFilters = () => {
    setQueryText('');
    setCategory(undefined);
    setSeriesId(undefined);
    setTag(undefined);
    setStatusFilter('all');
    searchRef.current?.focus();
  };

  const toggleSeries = (nextId: string) => {
    setSeriesId((current) => (current === nextId ? undefined : nextId));
  };

  const focusResults = () => {
    const region = document.getElementById('article-dashboard-results');
    region?.focus({ preventScroll: true });
    region?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  };

  const toggleIndexSort = (col: SortMode) => {
    setSort((current) => (current === col ? 'series' : col));
  };

  return (
    <div className="article-studio article-landing">
      <header className="article-landing__masthead">
        <div className="article-landing__masthead-left">
          <h1>Articles</h1>
          <p>Research essays built as walkable memory rooms and interactive simulators.</p>
        </div>

        <div className="article-landing__masthead-right">
          <dl className="article-landing__stats" aria-label="Catalog overview">
            <div>
              <dt>Essays</dt>
              <dd>{formatCount(articles.length)}</dd>
            </div>
            <div>
              <dt>Series</dt>
              <dd>{formatCount(allSeries.length)}</dd>
            </div>
            <div>
              <dt>Rooms</dt>
              <dd>{formatCount(totalRooms)}</dd>
            </div>
            <div>
              <dt>Read time</dt>
              <dd>{formatDuration(totalMinutes)}</dd>
            </div>
          </dl>

          <div className="article-landing__actions">
            <button
              tabIndex={0}
              type="button"
              className="article-landing__btn"
              onClick={() => setStackOpen(true)}
            >
              <LayersIcon size={14} aria-hidden="true" />
              <span>Simulators</span>
              <span className="article-landing__pill-count">
                {formatCount(SIMULATOR_STACK.length)}
              </span>
            </button>
            <a className="article-landing__btn" href={libraryCarryHref}>
              <LibraryIcon size={14} aria-hidden="true" />
              <span>Full library</span>
            </a>
            {canAuthor ? (
              <a
                className="article-landing__btn article-landing__btn--accent"
                href={studioArticlesHref()}
              >
                <PenSquareIcon size={14} aria-hidden="true" />
                <span>Write in Studio</span>
              </a>
            ) : null}
          </div>
        </div>
      </header>

      {stackOpen ? <SimulatorStackPicker onClose={() => setStackOpen(false)} /> : null}

      <div className="article-landing__deck">
        {featured ? <FeaturedSpotlight article={featured} onSelectSeries={toggleSeries} /> : null}
        <SeriesIndexPanel
          seriesList={allSeries}
          counts={seriesCounts}
          activeSeriesId={seriesId}
          isCrossFiltered={isCrossFilteredForSeries}
          onSelectSeries={toggleSeries}
        />
      </div>

      <ContinueReadingStrip entries={history} bySlug={bySlug} />

      <ArticlesLandingToolbar
        searchRef={searchRef}
        queryText={queryText}
        onQueryChange={setQueryText}
        onSubmitSearch={focusResults}
        hasHistory={history.length > 0}
        statusFilter={statusFilter}
        onStatusChange={setStatusFilter}
        sort={sort}
        onSortChange={setSort}
        viewMode={viewMode}
        onViewModeChange={chooseViewMode}
        categories={categories}
        topicCounts={topicCounts}
        category={category}
        onCategoryChange={setCategory}
        tags={tags}
        tag={tag}
        onTagChange={setTag}
        tagsOpen={tagsOpen}
        onToggleTags={() => setTagsOpen((open) => !open)}
        seriesId={seriesId}
        onClearSeries={() => setSeriesId(undefined)}
        hasFilters={hasFilters}
        onClearFilters={clearFilters}
        matchedCount={matched.length}
        totalCount={articles.length}
        libraryCarryHref={libraryCarryHref}
      />

      <section
        id="article-dashboard-results"
        className="article-landing__results"
        aria-label="Browse articles"
        tabIndex={-1}
      >
        {matched.length === 0 ? (
          <div className="article-studio__empty article-landing__empty">
            <SearchIcon size={24} aria-hidden="true" />
            <h3>
              {trimmedQuery
                ? `No matches for “${trimmedQuery}”`
                : 'No articles match these filters'}
            </h3>
            <p>Broaden your search or clear active topic, series, or tag filters.</p>
            <button tabIndex={0} type="button" onClick={clearFilters}>
              Clear filters
            </button>
          </div>
        ) : viewMode === 'index' ? (
          <div className="article-landing__index-wrap">
            <div className="article-landing__index-head">
              <span />
              <span>Pt</span>
              <span>Article</span>
              <span>Topic</span>
              <span>Series</span>
              <button
                tabIndex={0}
                type="button"
                className="article-landing__col-num"
                aria-pressed={sort === 'rooms'}
                onClick={() => toggleIndexSort('rooms')}
              >
                Rooms
                {sort === 'rooms' ? <ArrowDownIcon size={11} aria-hidden="true" /> : null}
              </button>
              <button
                tabIndex={0}
                type="button"
                className="article-landing__col-num"
                aria-pressed={sort === 'shortest'}
                onClick={() => toggleIndexSort('shortest')}
              >
                Time
                {sort === 'shortest' ? <ArrowDownIcon size={11} aria-hidden="true" /> : null}
              </button>
              <button
                tabIndex={0}
                type="button"
                aria-pressed={sort === 'newest'}
                onClick={() => toggleIndexSort('newest')}
              >
                Date
                {sort === 'newest' ? <ArrowDownIcon size={11} aria-hidden="true" /> : null}
              </button>
              <span />
            </div>
            <div className="article-landing__index-body">
              {matched.map((article) => (
                <ArticleIndexRow
                  key={article.slug}
                  article={article}
                  progress={progressBySlug.get(article.slug) ?? 0}
                />
              ))}
            </div>
          </div>
        ) : showSeriesShelves ? (
          <div className="article-landing__shelves">
            {visibleShelves.map((series) => {
              const plannedRemaining = Math.max(0, series.plannedParts - series.articles.length);
              const singlePlanned = series.articles.length === 1 && plannedRemaining > 0;
              return (
                <section
                  key={series.id}
                  className="article-landing__shelf"
                  aria-labelledby={`landing-series-${series.id}`}
                >
                  <SeriesShelfHeader
                    series={series}
                    isFocused={seriesId === series.id}
                    onFocusSeries={() => toggleSeries(series.id)}
                  />
                  <div
                    className="article-landing__grid"
                    data-single-series={singlePlanned || undefined}
                  >
                    {series.articles.map((article) => (
                      <DashboardCard
                        key={article.slug}
                        article={article}
                        progress={progressBySlug.get(article.slug) ?? 0}
                        showSeries={false}
                      />
                    ))}
                    {singlePlanned ? (
                      <div className="article-landing__planned">
                        <span className="article-landing__planned-label">
                          {countOf(plannedRemaining, 'more part')} planned
                        </span>
                        <p>{series.description}</p>
                        <span className="article-landing__planned-next">
                          Next up: Part {series.articles.length + 1} of {series.plannedParts}
                        </span>
                      </div>
                    ) : null}
                  </div>
                </section>
              );
            })}
          </div>
        ) : (
          <div className="article-landing__grid">
            {matched.map((article) => (
              <DashboardCard
                key={article.slug}
                article={article}
                progress={progressBySlug.get(article.slug) ?? 0}
                showSeries
              />
            ))}
          </div>
        )}
      </section>

      <footer className="article-landing__footer">
        <p>
          Every essay pairs an illustrated memory room with sourced evidence and a hidden-prose
          recall test.
        </p>
        <div className="article-landing__footer-links">
          <a href={libraryHref()}>Full library</a>
          <button tabIndex={0} type="button" onClick={() => setStackOpen(true)}>
            Simulators ({formatCount(SIMULATOR_STACK.length)})
          </button>
          <a href="/articles/feed.xml">
            <RssIcon size={13} aria-hidden="true" />
            RSS
          </a>
        </div>
      </footer>
    </div>
  );
}
