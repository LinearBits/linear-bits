import {
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { countLabel } from '@/lib/utils/plural';
import { cn } from '@/lib/utils/cn';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { useLiveCatalog } from '@/content/catalogStore';
import { ACCESS_RANK_FREE, itemAccessRank } from '@/content/catalogLock';
import { useFreeSetConfig } from '@/hooks/useFreeSetConfig';
import type { MapCardFlowNode, MapGraph } from '@/domain/learn/mapTypes';
import {
  EMPTY_FACETS,
  activeBoardChips,
  boardFacetsActive,
  boardHasDifficulty,
  countBoardFacets,
  describeBoardExclusion,
  matchesBoard,
  sortBoardCards,
  type BoardAccessRank,
  type BoardFacetKey,
  type BoardFacets,
  type BoardMarks,
} from './boardFacets';
import { useBookmarks } from '@/store/persistence/bookmarks';
import { useProblemTags } from '@/store/persistence/problemTags';
import {
  REVEAL_RETRY_FRAMES,
  clamp01,
  deriveSections,
  facetsKey,
  findCard,
  focusCard,
  readSavedFacets,
  scrollKey,
  type SavedScroll,
} from './courseGridHelpers';
import { BoardCardGrid, type RevealRegistry } from './CourseGridCards';
import { CourseGridToolbar } from './CourseGridToolbar';
import './course-grid.css';

export interface CourseGridBoardProps {
  graph: MapGraph;
  /** sessionStorage scroll memo key — pass a stable id per surface. */
  scopeKey: string;
  onOpenNode: (node: MapCardFlowNode) => void;
  onEscape?: () => void;
  /** Rendered inside the sticky toolbar (chrome strip). */
  chrome?: ReactNode;
  /** Surface name — the page heading when the rail (which owns the h1) is hidden. */
  heading?: string;
  className?: string;
}

/**
 * The learning board: every course as a scrollable grid of cards grouped by
 * topic. A document, not a canvas — native scroll, sticky toolbar and section
 * headers, real buttons. Replaces the pan/zoom mosaic for atlas + course maps.
 */
export function CourseGridBoard({
  graph,
  scopeKey,
  onOpenNode,
  onEscape,
  chrome,
  heading,
  className,
}: CourseGridBoardProps) {
  const [facets, setFacets] = useState<BoardFacets>(() => readSavedFacets(scopeKey));
  const [query, setQuery] = useState('');
  const [showShortcuts, setShowShortcuts] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  /** Set when a jump had to clear a filter first — runs once cards remount. */
  const pendingJumpRef = useRef(false);

  const sections = useMemo(() => deriveSections(graph), [graph]);
  const cardNodes = useMemo(() => sections.flatMap((s) => s.cards), [sections]);
  const cardCount = cardNodes.length;

  const catalog = useLiveCatalog();
  // Same policy object the row chips are painted from, so the order a learner
  // sees can never contradict the badges on it.
  const freeSet = useFreeSetConfig();
  // Course cards and labs are not catalog items. They stay put as a free-rank
  // tie so a hole in getItem cannot sink a whole atlas section under Pro.
  const accessRank = useMemo<BoardAccessRank>(() => {
    const ranks = new Map<string, number>();
    return (refId) => {
      const cached = ranks.get(refId);
      if (cached !== undefined) return cached;
      const item = catalog.getItem(refId);
      const rank = item ? itemAccessRank(catalog, item, freeSet) : ACCESS_RANK_FREE;
      ranks.set(refId, rank);
      return rank;
    };
  }, [catalog, freeSet]);

  const { itemIds: bookmarkedIds } = useBookmarks();
  const tagsData = useProblemTags();
  const marks = useMemo<BoardMarks>(
    () => ({ savedIds: new Set(bookmarkedIds), tagsById: tagsData.items }),
    [bookmarkedIds, tagsData],
  );

  // The input stays on `query`; filtering, counts and sorting follow the
  // deferred copy so a keystroke never waits on a whole-board pass.
  const deferredQuery = useDeferredValue(query);
  const normalizedQuery = deferredQuery.trim().toLocaleLowerCase();
  const boardFiltered = boardFacetsActive(facets, normalizedQuery);
  const matchingIds = useMemo(
    () =>
      new Set(
        cardNodes
          .filter((node) => matchesBoard(node.data, facets, normalizedQuery, marks))
          .map((node) => node.id),
      ),
    [cardNodes, facets, marks, normalizedQuery],
  );

  const facetCounts = useMemo(
    () => countBoardFacets(cardNodes, facets, normalizedQuery, marks),
    [cardNodes, facets, marks, normalizedQuery],
  );

  // Alphabetical, and keep the active tag listed even when its count is 0 so
  // the learner can still see and clear it.
  const tagOptions = useMemo(() => {
    const tags = new Set(Object.keys(facetCounts.tag));
    if (facets.tag) tags.add(facets.tag);
    return [...tags].sort((a, b) => a.localeCompare(b));
  }, [facetCounts.tag, facets.tag]);
  const hasDifficulty = useMemo(() => boardHasDifficulty(cardNodes), [cardNodes]);
  const activeChips = useMemo(() => activeBoardChips(facets, query.trim()), [facets, query]);

  const visibleSections = useMemo(
    () =>
      sections
        .map((section) => ({
          ...section,
          cards: sortBoardCards(
            boardFiltered
              ? section.cards.filter((card) => matchingIds.has(card.id))
              : section.cards,
            facets.sort,
            accessRank,
          ),
        }))
        .filter((section) => section.cards.length > 0),
    [accessRank, boardFiltered, facets.sort, matchingIds, sections],
  );

  const clearExplorer = useCallback(() => {
    // Sort is a view preference, not a filter — clearing must not reorder.
    setFacets((current) => ({ ...EMPTY_FACETS, sort: current.sort }));
    setQuery('');
  }, []);

  const clearFacet = useCallback((key: BoardFacetKey) => {
    if (key === 'query') {
      setQuery('');
      return;
    }
    setFacets((current) => ({
      ...current,
      [key]: key === 'status' ? 'all' : key === 'saved' ? false : null,
    }));
  }, []);

  // Persist per surface; a scopeKey swap restores that surface's own facets
  // instead of writing the outgoing ones under the incoming key.
  const restoredScopeRef = useRef(scopeKey);
  useEffect(() => {
    if (restoredScopeRef.current !== scopeKey) {
      restoredScopeRef.current = scopeKey;
      setFacets(readSavedFacets(scopeKey));
      setQuery('');
      return;
    }
    try {
      sessionStorage.setItem(facetsKey(scopeKey), JSON.stringify(facets));
    } catch {
      /* private mode */
    }
  }, [facets, scopeKey]);

  // Sticky section headers sit under the toolbar — publish its live height.
  useLayoutEffect(() => {
    const toolbar = toolbarRef.current;
    const board = boardRef.current;
    if (!toolbar || !board) return;
    let lastHeight = -1;
    const apply = (height: number) => {
      const rounded = Math.round(height);
      if (rounded <= 0 || rounded === lastHeight) return;
      lastHeight = rounded;
      board.style.setProperty('--board-toolbar-h', `${rounded}px`);
    };
    let pendingHeight = 0;
    let frame = 0;
    const schedule = (height: number) => {
      pendingHeight = height;
      if (frame !== 0) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        apply(pendingHeight);
      });
    };
    frame = requestAnimationFrame(() => {
      frame = 0;
      apply(toolbar.offsetHeight);
    });
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver((entries) => {
            const entry = entries[0];
            if (entry) schedule(entry.contentRect.height);
          });
    observer?.observe(toolbar);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, []);

  // Scroll memory per surface (best-effort, mirrors the old viewport memo).
  // Layout effect so a restored position paints once, without a top-flash.
  useLayoutEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    try {
      const raw = sessionStorage.getItem(scrollKey(scopeKey));
      const saved = raw ? (JSON.parse(raw) as SavedScroll) : null;
      // Columns reflow with width, so a position saved at another size would
      // land on unrelated cards — discard it like the old viewport memo did.
      if (
        saved &&
        typeof saved.top === 'number' &&
        typeof saved.windowWidth === 'number' &&
        Math.abs(saved.windowWidth - window.innerWidth) <= 160
      ) {
        board.scrollTop = saved.top;
      }
    } catch {
      /* private mode */
    }
    const persist = (top: number) => {
      try {
        sessionStorage.setItem(
          scrollKey(scopeKey),
          JSON.stringify({
            top: Math.round(top),
            windowWidth: window.innerWidth,
          } satisfies SavedScroll),
        );
      } catch {
        /* private mode */
      }
    };
    // Trailing debounce, not per-frame: sessionStorage writes are synchronous
    // and a sustained scroll at rAF cadence blocks the scroll thread. The
    // flush uses the position captured while attached — by passive-cleanup
    // time the board may be detached and read scrollTop 0.
    let timer = 0;
    let pendingTop = -1;
    const onScroll = () => {
      pendingTop = board.scrollTop;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        persist(pendingTop);
        pendingTop = -1;
      }, 200);
    };
    board.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      board.removeEventListener('scroll', onScroll);
      window.clearTimeout(timer);
      if (pendingTop >= 0) persist(pendingTop);
    };
  }, [scopeKey]);

  const revealersRef = useRef<RevealRegistry>(new Map());

  const scrollToCard = useCallback((nodeId: string) => {
    const board = boardRef.current;
    if (!board) return;
    const el = findCard(board, nodeId);
    if (el) {
      focusCard(board, el);
      return;
    }
    // Not mounted: a virtualized section only renders rows near its window.
    // Scroll that window onto the card, then focus once the row has painted.
    for (const reveal of revealersRef.current.values()) {
      if (!reveal(nodeId)) continue;
      let frames = REVEAL_RETRY_FRAMES;
      const retry = () => {
        const live = boardRef.current;
        if (!live) return;
        const mounted = findCard(live, nodeId);
        if (mounted) focusCard(live, mounted);
        else if (frames-- > 0) requestAnimationFrame(retry);
      };
      requestAnimationFrame(retry);
      return;
    }
  }, []);

  const jumpToBeacon = useCallback(() => {
    const beaconId = graph.beaconNodeId;
    if (!beaconId) return;
    // The beacon is never mastered or locked, so those filters (and most
    // searches) unmount its card. Clear the filter and jump once it is back.
    if (boardFiltered && !matchingIds.has(beaconId)) {
      pendingJumpRef.current = true;
      clearExplorer();
      return;
    }
    scrollToCard(beaconId);
  }, [boardFiltered, clearExplorer, graph.beaconNodeId, matchingIds, scrollToCard]);

  useEffect(() => {
    if (!pendingJumpRef.current) return;
    // Filtering follows the deferred query, so the first render after the
    // clear still hides the beacon behind the old search. Spending the jump
    // there would find no card and never try again.
    if (deferredQuery !== query) return;
    pendingJumpRef.current = false;
    if (graph.beaconNodeId) scrollToCard(graph.beaconNodeId);
  }, [deferredQuery, graph.beaconNodeId, query, scrollToCard, visibleSections]);

  /** Openable cards under the current facets — the pool a random pick draws from. */
  const shufflePool = useMemo(
    () => visibleSections.flatMap((s) => s.cards).filter((card) => card.data.status !== 'locked'),
    [visibleSections],
  );

  const pickRandom = useCallback(() => {
    const node = shufflePool[Math.floor(Math.random() * shufflePool.length)];
    if (node) scrollToCard(node.id);
  }, [scrollToCard, shufflePool]);

  // Arrow-key roving across visible cards; up/down pick the nearest card in
  // the adjacent visual row so navigation follows the responsive grid.
  const onGridKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
      return;
    }
    const board = boardRef.current;
    if (!board) return;
    const cards = Array.from(board.querySelectorAll<HTMLButtonElement>('.grid-card'));
    const index = cards.indexOf(document.activeElement as HTMLButtonElement);
    if (index === -1 || cards.length === 0) return;
    let next = index;
    if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = cards.length - 1;
    else if (e.key === 'ArrowLeft') next = Math.max(0, index - 1);
    else if (e.key === 'ArrowRight') next = Math.min(cards.length - 1, index + 1);
    else {
      const from = cards[index]!.getBoundingClientRect();
      const cx = from.left + from.width / 2;
      const dir = e.key === 'ArrowDown' ? 1 : -1;
      let best = -1;
      let bestTop = 0;
      let bestDist = Infinity;
      for (let i = index + dir; i >= 0 && i < cards.length; i += dir) {
        const rect = cards[i]!.getBoundingClientRect();
        const sameRow = Math.abs(rect.top - from.top) < 4;
        if (sameRow) continue;
        // First non-same row reached; measure within it, stop once past it.
        if (best !== -1 && Math.abs(rect.top - bestTop) >= 4) break;
        const dist = Math.abs(rect.left + rect.width / 2 - cx);
        if (dist < bestDist) {
          best = i;
          bestTop = rect.top;
          bestDist = dist;
        }
      }
      // No row that way — leave the browser's own scrolling alone.
      if (best === -1) return;
      next = best;
    }
    e.preventDefault();
    cards[next]?.focus();
  }, []);

  // Bound once: the handler reads the board through a ref, so a search
  // keystroke (which recomputes the jump and shuffle callbacks) does not tear
  // the window listener down and put it back.
  const latest = useRef({
    boardFiltered,
    clearExplorer,
    jumpToBeacon,
    onEscape,
    pickRandom,
    showShortcuts,
  });
  latest.current = {
    boardFiltered,
    clearExplorer,
    jumpToBeacon,
    onEscape,
    pickRandom,
    showShortcuts,
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // An overlay (menu, dialog) that already acted on this key owns it.
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const board = boardRef.current;
      const active = document.activeElement;
      if (!board || !active) return;
      // Board shortcuts stay the board's: they must not fire while focus sits
      // in the header, the rail, or anything layered over the page.
      if (!board.contains(active) && active !== document.body) return;

      const inSearch = active === searchRef.current;
      const typing = isEditableTarget(active);
      const now = latest.current;

      if (e.key === 'Escape') {
        if (now.showShortcuts) {
          e.preventDefault();
          setShowShortcuts(false);
        } else if (now.boardFiltered) {
          e.preventDefault();
          now.clearExplorer();
          if (inSearch) searchRef.current?.blur();
        } else if (!typing && now.onEscape) {
          e.preventDefault();
          now.onEscape();
        }
        return;
      }
      // Character shortcuts never steal keystrokes meant for a text field.
      if (typing) return;
      if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        now.jumpToBeacon();
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        now.pickRandom();
      } else if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === '?') {
        e.preventDefault();
        setShowShortcuts((visible) => !visible);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div ref={boardRef} className={cn('course-board', className)} data-board-scope={scopeKey}>
      <CourseGridToolbar
        toolbarRef={toolbarRef}
        searchRef={searchRef}
        heading={heading}
        chrome={chrome}
        query={query}
        onQueryChange={setQuery}
        facets={facets}
        setFacets={setFacets}
        facetCounts={facetCounts}
        hasDifficulty={hasDifficulty}
        tagOptions={tagOptions}
        activeChips={activeChips}
        matchingCount={matchingIds.size}
        cardCount={cardCount}
        boardFiltered={boardFiltered}
        shuffleDisabled={shufflePool.length === 0}
        hasBeacon={Boolean(graph.beaconNodeId)}
        showShortcuts={showShortcuts}
        onPickRandom={pickRandom}
        onJumpToBeacon={jumpToBeacon}
        onToggleShortcuts={() => setShowShortcuts((visible) => !visible)}
        onCloseShortcuts={() => setShowShortcuts(false)}
        onClearFacet={clearFacet}
        onClearAll={clearExplorer}
      />

      <div className="course-board__body" onKeyDown={onGridKeyDown}>
        {visibleSections.length === 0 ? (
          <div className="course-board__empty">
            <p>{describeBoardExclusion(cardNodes, facets, deferredQuery.trim(), marks)}</p>
            {/* An empty board has nothing to clear — offering the button there
                promises a fix that would not change anything. */}
            {boardFiltered ? (
              <button tabIndex={0} type="button" onClick={clearExplorer}>
                Clear filters
              </button>
            ) : null}
          </div>
        ) : (
          visibleSections.map((section) => (
            <section
              key={section.id}
              className="course-board__section"
              aria-label={section.title ?? 'All cards'}
            >
              {section.title ? (
                <header className="course-board__section-head">
                  <span className="course-board__section-index" aria-hidden="true">
                    {String(section.index + 1).padStart(2, '0')}
                  </span>
                  <h2>{section.title}</h2>
                  <span className="course-board__section-count">
                    {boardFiltered
                      ? `${section.cards.length} match${section.cards.length === 1 ? '' : 'es'}`
                      : `${countLabel(section.cards.length, 'item')}`}
                  </span>
                  {section.completed !== undefined && section.count > 0 ? (
                    <span className="course-board__section-progress">
                      <span>
                        {section.completed}/{section.count}
                      </span>
                      <i
                        aria-hidden="true"
                        style={{
                          ['--board-progress' as string]: `${Math.round(
                            clamp01(section.progress ?? 0) * 100,
                          )}%`,
                        }}
                      />
                    </span>
                  ) : null}
                </header>
              ) : null}
              <BoardCardGrid
                sectionId={section.id}
                cards={section.cards}
                onOpen={onOpenNode}
                scrollRef={boardRef}
                revealers={revealersRef}
              />
            </section>
          ))
        )}
      </div>
    </div>
  );
}
