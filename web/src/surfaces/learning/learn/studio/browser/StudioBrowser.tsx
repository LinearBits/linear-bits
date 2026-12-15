import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  parseStudioGalleryProblemId,
  subscribeStudioGalleryHash,
  writeStudioGalleryHash,
} from '@/lib/navigation/studioGalleryRoute';
import { browseBreadcrumbForItem } from '@/content/browse';
import { useCatalog } from '@/content/catalogLive';
import { getCategoryById, getTrackById, useContentTracks, type TrackId } from '@/content/taxonomy';
import type { Difficulty, Item } from '@/content/types';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { pageTitle } from '@/lib/seo';
import { cn } from '@/lib/utils/cn';
import { useIsMobile } from '@/lib/utils/useMediaQuery';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useIsPracticeBlocked } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { useBookmarks } from '@/store/persistence/bookmarks';
import { useProblemTags } from '@/store/persistence/problemTags';
import { useLearningStateResolver } from '@/store/study';
import { LibraryProgressStrip } from './LibraryProgressStrip';
import { LibraryToolbar } from './LibraryToolbar';
import {
  libraryGameFor,
  libraryGameShare,
  libraryGameStage,
  type LibraryGameProgress,
  type LibraryGameStage,
} from '@/store/study/libraryGames';
import {
  StudioGalleryChrome,
  trackIdForTopic,
  type LibraryActiveChip,
} from './StudioGalleryChrome';
import { StudioLibraryFilterRail } from './StudioLibraryFilterRail';
import { StudioLibraryTable } from './StudioLibraryTable';
import {
  EMPTY_GALLERY_FACETS,
  GALLERY_KIND_FACETS,
  GALLERY_STATUS_FACETS,
  galleryCompanyLabel,
  galleryGameLabel,
  type GalleryFacets,
} from '@/store/study/studioGalleryFacets';
import {
  DEFAULT_LIBRARY_SORT,
  libraryScopeKey,
  libraryViewForScope,
  readGalleryDensity,
  readGalleryRailCollapsed,
  readLibraryViewState,
  rememberGalleryQuery,
  writeGalleryDensity,
  writeGalleryRailCollapsed,
  writeLibraryViewState,
  type GalleryDensity,
  type LibrarySort,
  type LibraryViewState,
} from '@/store/study/studioGalleryPrefs';
import {
  filterLibraryItems,
  libraryCountLabel,
  libraryFacetCounts,
  libraryProgressSummary,
  listLibraryItems,
  paginateLibraryItems,
  pickLibraryItem,
  sortLibraryItems,
  type LibrarySortContext,
  type LibrarySortKey,
} from '@/store/study/studioLibraryRows';
import {
  readGalleryPagerSession,
  recordGalleryPagerSession,
} from '@/store/study/galleryPagerSession';
import { useLibraryGameProgress } from '@/hooks/useLibraryGameProgress';
import { taggedItemsMatching } from './studioGalleryModel';
import './studio-gallery.css';

export interface StudioGalleryProps {
  /** Optional controlled search query; omitted → local gallery search state. */
  query?: string;
  onQueryChange?: (query: string) => void;
}

const STATUS_RANK = {
  'not-started': 0,
  'in-progress': 1,
  completed: 2,
  mastered: 3,
} as const;

const NO_GAME = (): LibraryGameProgress | null => null;

const ROW_NOUN: Readonly<Record<string, readonly [one: string, many: string]>> = {
  problem: ['problem', 'problems'],
  reading: ['lesson', 'lessons'],
  quiz: ['quiz', 'quizzes'],
  all: ['item', 'items'],
};

function useStudioGalleryProblemId(): string | undefined {
  const [problemId, setProblemId] = useState(() =>
    typeof location === 'undefined'
      ? undefined
      : parseStudioGalleryProblemId(location.hash, location.pathname),
  );
  useEffect(() => subscribeStudioGalleryHash(setProblemId), []);
  return problemId;
}

/**
 * Learning Studio library: compact filters over a paginated problem table.
 * The view (filters, sort, page, search) survives a trip into a problem for
 * the life of the tab.
 */
export function StudioGallery({ query: queryProp, onQueryChange }: StudioGalleryProps) {
  useDocumentTitle(pageTitle('Library · Studio'));
  const { activeTrackId, activeCategoryId, enterBrowse, openProblem } = useWorkspaceNavigation();
  const scope = libraryScopeKey(activeTrackId, activeCategoryId);
  const [restored] = useState(() => {
    const saved = readLibraryViewState();
    const view = libraryViewForScope(saved, scope);
    return { view, returning: view === saved };
  });
  const [localQuery, setLocalQuery] = useState(restored.view.query);
  const [facets, setFacets] = useState<GalleryFacets>(restored.view.facets);
  const [sort, setSort] = useState<LibrarySort>(restored.view.sort);
  const [page, setPage] = useState(restored.view.page);
  const [lastOpenedId, setLastOpenedId] = useState(restored.view.lastOpenedId);
  const [density, setDensity] = useState<GalleryDensity>(readGalleryDensity);
  const [railCollapsed, setRailCollapsed] = useState(() => readGalleryRailCollapsed());
  const toggleRailCollapsed = useCallback(() => {
    setRailCollapsed((prev) => {
      const next = !prev;
      writeGalleryRailCollapsed(next);
      return next;
    });
  }, []);
  const query = queryProp ?? localQuery;
  const setQuery = onQueryChange ?? setLocalQuery;
  const deferredQuery = useDeferredValue(query);
  const featuredHashId = useStudioGalleryProblemId();
  const openedHash = useRef<string | null>(null);
  const { catalog, loading: catalogLoading, source: catalogSource } = useCatalog();
  const [catalogSettledOnce, setCatalogSettledOnce] = useState(!catalogLoading);
  const [showFallbackWhileLoading, setShowFallbackWhileLoading] = useState(false);
  const waitingForCatalog = catalogLoading && catalogSource === 'static' && !catalogSettledOnce;
  useEffect(() => {
    if (!catalogLoading) setCatalogSettledOnce(true);
  }, [catalogLoading]);
  useEffect(() => {
    if (!waitingForCatalog) return;
    const timer = window.setTimeout(() => setShowFallbackWhileLoading(true), 1_200);
    return () => window.clearTimeout(timer);
  }, [waitingForCatalog]);
  const tracks = useContentTracks();
  const isMobile = useIsMobile();
  const dojoEnabled = useFeatureFlag('dojo');
  const learningStateFor = useLearningStateResolver();
  const isPracticeBlocked = useIsPracticeBlocked();
  const { itemIds: savedIds } = useBookmarks();

  const view: LibraryViewState = {
    scope,
    facets,
    sort,
    page,
    query: queryProp === undefined ? localQuery : '',
    lastOpenedId,
  };
  const viewRef = useRef(view);
  viewRef.current = view;
  useEffect(() => {
    writeLibraryViewState(viewRef.current);
  }, [scope, facets, sort, page, localQuery, queryProp, lastOpenedId]);

  const sortedRef = useRef<readonly Item[]>([]);
  const activeChipsRef = useRef<readonly LibraryActiveChip[]>([]);

  useEffect(() => {
    if (!featuredHashId || openedHash.current === featuredHashId) return;
    openedHash.current = featuredHashId;
    if (sortedRef.current.length > 0) {
      recordGalleryPagerSession({
        itemIds: sortedRef.current.map((item) => item.id),
        scope,
      });
    }
    openProblem(featuredHashId, { returnToLibrary: true });
    writeStudioGalleryHash(null);
  }, [featuredHashId, openProblem, scope]);

  const openRow = useCallback(
    (id: string) => {
      // Written before navigating: the library unmounts on the way out, so an
      // effect would never get to persist where the learner left from.
      writeLibraryViewState({ ...viewRef.current, lastOpenedId: id });
      setLastOpenedId(id);
      if (viewRef.current.query.trim()) rememberGalleryQuery(viewRef.current.query);
      const items = sortedRef.current;
      const chips = activeChipsRef.current;
      // A typeahead hit can sit outside the filtered rows; paging that list from it
      // would be meaningless, so the pager session (a Practice set too) stays as is.
      if (items.some((item) => item.id === id)) {
        recordGalleryPagerSession({
          itemIds: items.map((item) => item.id),
          filterDescription: chips.length > 0 ? chips.map((c) => c.label).join(' · ') : undefined,
          scope,
        });
      }
      openProblem(id, { returnToLibrary: true });
    },
    [openProblem, scope],
  );

  const pickCourse = useCallback(
    (id: TrackId | null) => {
      enterBrowse(id, null);
    },
    [enterBrowse],
  );
  const pickTopic = useCallback(
    (id: string) => {
      enterBrowse(trackIdForTopic(id, activeTrackId), id);
    },
    [activeTrackId, enterBrowse],
  );
  const clearQuery = useCallback(() => setQuery(''), [setQuery]);
  const clearFilters = useCallback(() => {
    setFacets(EMPTY_GALLERY_FACETS);
    setQuery('');
    enterBrowse();
  }, [enterBrowse, setQuery]);
  const changeDensity = useCallback((next: GalleryDensity) => {
    setDensity(next);
    writeGalleryDensity(next);
  }, []);
  const toggleDifficulty = useCallback((difficulty: Difficulty) => {
    setFacets((current) => ({
      ...current,
      difficulty: current.difficulty === difficulty ? null : difficulty,
    }));
  }, []);

  const allItems = useMemo(() => {
    // Taxonomy swaps keep the catalog identity; `tracks` is the signal.
    void tracks;
    return listLibraryItems(catalog);
  }, [catalog, tracks]);
  const gameProgress = useLibraryGameProgress();
  const gameProgressFor = dojoEnabled ? gameProgress : NO_GAME;
  const marks = useMemo(() => {
    const attemptedIds = new Set<string>();
    const solvedIds = new Set<string>();
    const gameStages = new Map<string, LibraryGameStage>();
    for (const item of allItems) {
      const state = learningStateFor(item);
      if (state.completed || state.mastered) solvedIds.add(item.id);
      else if (state.attempted || state.status === 'in-progress') attemptedIds.add(item.id);
      const progress = gameProgressFor(item);
      if (progress && progress.total > 0) gameStages.set(item.id, libraryGameStage(progress));
    }
    return { attemptedIds, solvedIds, savedIds: new Set(savedIds), gameStages };
  }, [allItems, gameProgressFor, learningStateFor, savedIds]);

  // A remembered Game filter the viewer can no longer change — the dojo is off —
  // must not blank the table. Saved stays on: bookmarks are free.
  const activeFacets = useMemo<GalleryFacets>(() => {
    const game = dojoEnabled ? facets.game : 'all';
    return game === facets.game ? facets : { ...facets, game };
  }, [dojoEnabled, facets]);
  // The rail sees `activeFacets`; with the dojo off it must not write the
  // remembered Game filter back as "all" on every click.
  const changeFacets = useCallback(
    (next: GalleryFacets) =>
      setFacets((current) => (dojoEnabled ? next : { ...next, game: current.game })),
    [dojoEnabled],
  );
  const learnerTags = useProblemTags();
  const taggedIds = useMemo(
    () =>
      deferredQuery.trim()
        ? new Set(
            taggedItemsMatching(learnerTags.items, deferredQuery, catalog).map((item) => item.id),
          )
        : undefined,
    [catalog, deferredQuery, learnerTags],
  );
  const filtered = useMemo(
    () =>
      filterLibraryItems(allItems, {
        catalog,
        query: deferredQuery,
        trackId: activeTrackId,
        categoryId: activeCategoryId,
        ...(taggedIds ? { taggedIds } : {}),
        facets: activeFacets,
        marks,
      }),
    [
      activeCategoryId,
      activeFacets,
      activeTrackId,
      allItems,
      catalog,
      deferredQuery,
      marks,
      taggedIds,
    ],
  );
  const counts = useMemo(
    () =>
      libraryFacetCounts(
        filtered.scoped,
        marks,
        filtered.effectiveKind,
        activeFacets,
        filtered.inScope,
      ),
    [activeFacets, filtered.effectiveKind, filtered.inScope, filtered.scoped, marks],
  );
  const summaryItems = useMemo(
    () =>
      filtered.effectiveKind === 'all'
        ? filtered.scoped
        : filtered.scoped.filter((item) => item.kind === filtered.effectiveKind),
    [filtered.effectiveKind, filtered.scoped],
  );
  const summary = useMemo(
    () => libraryProgressSummary(summaryItems, marks, gameProgressFor),
    [gameProgressFor, marks, summaryItems],
  );

  const activeChips = useMemo(() => {
    const chips: LibraryActiveChip[] = [];
    if (facets.status !== 'all') {
      chips.push({
        id: 'status',
        label:
          GALLERY_STATUS_FACETS.find((entry) => entry.id === facets.status)?.label ?? facets.status,
        onClear: () => setFacets((current) => ({ ...current, status: 'all' })),
      });
    }
    if (facets.difficulty) {
      chips.push({
        id: 'difficulty',
        label: facets.difficulty,
        onClear: () => setFacets((current) => ({ ...current, difficulty: null })),
      });
    }
    if (activeFacets.game !== 'all') {
      chips.push({
        id: 'game',
        label: `Game: ${galleryGameLabel(activeFacets.game)}`,
        onClear: () => setFacets((current) => ({ ...current, game: 'all' })),
      });
    }
    if (facets.company) {
      chips.push({
        id: 'company',
        label: galleryCompanyLabel(facets.company),
        onClear: () => setFacets((current) => ({ ...current, company: null })),
      });
    }
    if (facets.kind !== 'problem') {
      chips.push({
        id: 'kind',
        label:
          facets.kind === 'all'
            ? 'All types'
            : (GALLERY_KIND_FACETS.find((entry) => entry.id === facets.kind)?.label ?? facets.kind),
        onClear: () => setFacets((current) => ({ ...current, kind: 'problem' })),
      });
    }
    if (activeFacets.saved) {
      chips.push({
        id: 'saved',
        label: 'Saved',
        onClear: () => setFacets((current) => ({ ...current, saved: false })),
      });
    }
    if (query.trim()) {
      chips.push({ id: 'query', label: `“${query.trim()}”`, onClear: () => setQuery('') });
    }
    if (activeTrackId) {
      chips.push({
        id: 'course',
        label: getTrackById(activeTrackId)?.title ?? activeTrackId,
        onClear: () => enterBrowse(),
      });
    }
    if (activeCategoryId) {
      chips.push({
        id: 'topic',
        label: getCategoryById(activeCategoryId)?.title ?? activeCategoryId,
        onClear: () => enterBrowse(activeTrackId, null),
      });
    }
    return chips;
  }, [
    activeCategoryId,
    activeFacets.game,
    activeFacets.saved,
    activeTrackId,
    enterBrowse,
    facets,
    query,
    setQuery,
  ]);

  // Each config refresh builds a new array; key on the ids so a poll that
  // changes nothing does not re-sort the table.
  const pinsKey = (useSiteConfig().config.libraryPins ?? []).join('\n');
  const libraryPins = useMemo(() => (pinsKey ? pinsKey.split('\n') : []), [pinsKey]);
  const sortContext = useMemo<LibrarySortContext>(
    () => ({
      pinnedIds: libraryPins,
      statusRank: (item: Item) => STATUS_RANK[learningStateFor(item).status] ?? 0,
      topicTitle: (item: Item) => browseBreadcrumbForItem(item.id, catalog).category?.title ?? null,
      gameShare: (item: Item) => {
        const progress = gameProgressFor(item);
        return progress && progress.total > 0 ? libraryGameShare(progress) : null;
      },
    }),
    [catalog, gameProgressFor, learningStateFor, libraryPins],
  );
  const showGames = useMemo(
    () => dojoEnabled && filtered.items.some((item) => libraryGameFor(item) !== null),
    [dojoEnabled, filtered.items],
  );
  // The toolbar's sort menu names every order and is on every layout, so only
  // a game sort over rows without games falls back.
  const activeSort = useMemo<LibrarySort>(
    () => (sort.key !== 'game' || showGames ? sort : DEFAULT_LIBRARY_SORT),
    [showGames, sort],
  );
  const sorted = useMemo(
    () => sortLibraryItems(filtered.items, catalog, activeSort.key, activeSort.dir, sortContext),
    [activeSort, catalog, filtered.items, sortContext],
  );
  sortedRef.current = sorted;
  activeChipsRef.current = activeChips;

  // Named from the deferred query, like `sorted`: the raw query changes on every
  // keystroke and would rewrite the stored session (and wake every pager) each time.
  const pagerDescription = useMemo(() => {
    const deferredLabel = deferredQuery.trim() ? `“${deferredQuery.trim()}”` : null;
    const labels = activeChips.flatMap((chip) =>
      chip.id !== 'query' ? [chip.label] : deferredLabel ? [deferredLabel] : [],
    );
    return labels.length > 0 ? labels.join(' · ') : undefined;
  }, [activeChips, deferredQuery]);

  // Keeps the library's list current while the learner browses it. Passive, so
  // it never replaces a Practice set: only opening a row (`openRow`) moves the
  // pager off a set the learner is still working through.
  useEffect(() => {
    if (sorted.length > 0 && readGalleryPagerSession()?.source !== 'practice') {
      recordGalleryPagerSession({
        itemIds: sorted.map((item) => item.id),
        filterDescription: pagerDescription,
        scope,
      });
    }
  }, [pagerDescription, scope, sorted]);

  const paged = useMemo(() => paginateLibraryItems(sorted, page), [page, sorted]);

  // Back to page one when the result set changes — but not on the first
  // render, which restores the page the learner left from.
  const resultKey = JSON.stringify([
    activeCategoryId,
    activeTrackId,
    deferredQuery,
    activeFacets,
    activeSort,
  ]);
  const shownResultKey = useRef(resultKey);
  const [firstResultKey] = useState(resultKey);
  useEffect(() => {
    if (shownResultKey.current === resultKey) return;
    shownResultKey.current = resultKey;
    setPage(0);
  }, [resultKey]);
  // Scroll back to the row the learner opened only while the list is still
  // the one they left.
  const revealId = restored.returning && resultKey === firstResultKey ? lastOpenedId : null;

  // Ascending, descending, then back to library order — so every layout,
  // including a phone without the "#" column, can undo a sort.
  const changeSort = useCallback(
    (key: LibrarySortKey) => {
      const current = activeSort;
      if (current.key !== key) setSort({ key, dir: 'asc' });
      else if (current.dir === 'asc') setSort({ key, dir: 'desc' });
      else setSort(key === 'default' ? { key, dir: 'asc' } : DEFAULT_LIBRARY_SORT);
    },
    [activeSort],
  );

  const pickRandom = useCallback(() => {
    const pick = pickLibraryItem(sorted, {
      isSolved: (item) => marks.solvedIds.has(item.id),
      isBlocked: (item) => isPracticeBlocked(item.id),
    });
    if (pick) openRow(pick.id);
  }, [isPracticeBlocked, marks.solvedIds, openRow, sorted]);
  const [rowNoun, rowsNoun] = ROW_NOUN[filtered.effectiveKind] ?? ['item', 'items'];

  // Clip, not hidden: hidden still scrolls. Sticky table headers inflate this
  // frame, and the browser then anchors the list by sliding the search under
  // the tab strip.
  return (
    <div className="studio-gallery-body relative flex h-full w-full min-h-0 flex-col overflow-clip bg-bg">
      <h1 className="sr-only">Studio library</h1>
      <div className={cn('studio-gallery-shell', railCollapsed && 'is-rail-collapsed')}>
        <StudioLibraryFilterRail
          hasQuery={query.trim() !== ''}
          trackId={activeTrackId}
          categoryId={activeCategoryId}
          onPickCourse={pickCourse}
          onPickTopic={pickTopic}
          facets={activeFacets}
          onFacetsChange={changeFacets}
          effectiveKind={filtered.effectiveKind}
          onClearFilters={clearFilters}
          counts={counts}
          gameFacet={dojoEnabled}
          collapsed={railCollapsed}
          onToggleCollapsed={toggleRailCollapsed}
        />
        <div className="studio-gallery-main">
          <StudioGalleryChrome
            query={query}
            onQueryChange={setQuery}
            onClearQuery={clearQuery}
            placeholder='Try "two sum", Arrays, or binary search'
            onOpenProblem={openRow}
            onPickTopic={pickTopic}
            chips={activeChips}
            onClearAllChips={clearFilters}
            countLabel={libraryCountLabel(paged.start, paged.end, sorted.length)}
            trailing={
              <LibraryToolbar
                canPick={sorted.length > 0}
                onPick={pickRandom}
                pickNoun={rowNoun}
                density={density}
                onDensityChange={changeDensity}
                compact={isMobile}
                activeCategoryId={activeCategoryId}
                sort={activeSort}
                onSortChange={setSort}
                showGames={showGames}
              />
            }
          />
          <LibraryProgressStrip
            summary={summary}
            noun={rowsNoun}
            activeDifficulty={facets.difficulty}
            onPickDifficulty={toggleDifficulty}
            showGames={dojoEnabled}
          />
          <div data-testid="studio-gallery-pane" className="studio-gallery-pane">
            {waitingForCatalog && !showFallbackWhileLoading ? (
              <div className="studio-library-loading" role="status">
                Loading library…
              </div>
            ) : (
              <StudioLibraryTable
                items={paged.items}
                rowsNoun={rowsNoun}
                start={paged.start}
                total={sorted.length}
                page={paged.page}
                pageCount={paged.pageCount}
                searchQuery={deferredQuery.trim()}
                sortKey={activeSort.key}
                sortDir={activeSort.dir}
                facets={activeFacets}
                density={density}
                showGames={showGames}
                gameProgressFor={gameProgressFor}
                lastOpenedId={lastOpenedId}
                revealId={revealId}
                learningStateFor={learningStateFor}
                onOpen={openRow}
                onPage={setPage}
                onSort={changeSort}
                onPickTopic={pickTopic}
                onClearFilters={clearFilters}
                onPickRandom={pickRandom}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
