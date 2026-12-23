import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { readReducedMotion } from '@/lib/utils/useReducedMotion';
import { countLabel } from '@/lib/utils/plural';
import {
  BookmarkIcon,
  CircleHelpIcon,
  LockIcon,
  LogInIcon,
  SearchIcon,
  ShuffleIcon,
  SparklesIcon,
  XIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { useLiveCatalog } from '@/content/catalogStore';
import { ACCESS_RANK_FREE, itemAccessRank } from '@/content/catalogLock';
import { useFreeSetConfig } from '@/hooks/useFreeSetConfig';
import { DIFFICULTIES, DIFFICULTY_TINT } from '@/content/difficultyTint';
import type { Difficulty } from '@/content/types';
import { microCodingLogo } from '@/content/microCodingLogos';
import { courseIcon } from '@/surfaces/learning/sync/courseIcon';
import {
  ContentLockChip,
  lockChipKind,
  type LockChipKind,
} from '@/surfaces/commerce/billing/cards/ContentLockChip';
import type { MapCardFlowNode, MapGraph, MapNodeStatus } from '@/domain/learn/mapTypes';
import { MiniFlowPreview } from './nodes/MiniFlowPreview';
import { PatternFlowCanvas } from '@/surfaces/learning/panels/problem/PatternFlowCanvas';
import { KindMark } from '@/surfaces/learning/learn/marks/LessonMark';
import { STATUS_META, cardAriaLabel, kindIcon } from './statusMeta';
import {
  BOARD_SORTS,
  BOARD_STATUS_FACETS,
  DEFAULT_BOARD_SORT,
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
  type BoardSort,
  type BoardStatusFacet,
} from './boardFacets';
import { useBookmarks } from '@/store/persistence/bookmarks';
import { useProblemTags } from '@/store/persistence/problemTags';
import { completionPercent } from '@/lib/utils/completionPercent';
import './course-grid.css';

const RING_R = 12;
const RING_C = 2 * Math.PI * RING_R;

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function scrollKey(scopeKey: string): string {
  return `cgb:scroll:${scopeKey}`;
}

function facetsKey(scopeKey: string): string {
  return `cgb:facets:${scopeKey}`;
}

interface SavedScroll {
  top: number;
  /** Discard the memo when the window changed size enough to reflow columns. */
  windowWidth: number;
}

/**
 * Facets outlive a trip into a problem and back — same session, same surface.
 * Field-by-field, so a persisted record from an older shape (missing or
 * unknown fields) loads cleanly.
 */
function readSavedFacets(scopeKey: string): BoardFacets {
  try {
    const raw = sessionStorage.getItem(facetsKey(scopeKey));
    if (!raw) return EMPTY_FACETS;
    const saved = JSON.parse(raw) as Partial<BoardFacets>;
    return {
      status: BOARD_STATUS_FACETS.some((f) => f.id === saved.status)
        ? (saved.status as BoardStatusFacet)
        : 'all',
      difficulty: DIFFICULTIES.includes(saved.difficulty as Difficulty)
        ? (saved.difficulty as Difficulty)
        : null,
      sort: BOARD_SORTS.some((s) => s.id === saved.sort)
        ? (saved.sort as BoardSort)
        : DEFAULT_BOARD_SORT,
      saved: saved.saved === true,
      tag: typeof saved.tag === 'string' && saved.tag.trim() ? saved.tag : null,
    };
  } catch {
    return EMPTY_FACETS;
  }
}

/** Frames a jump waits for a virtualized row to mount before giving up. */
const REVEAL_RETRY_FRAMES = 8;

function findCard(board: HTMLElement, nodeId: string): HTMLButtonElement | null {
  return board.querySelector<HTMLButtonElement>(`[data-card-id="${CSS.escape(nodeId)}"]`);
}

function focusCard(board: HTMLElement, el: HTMLElement): void {
  el.focus({ preventScroll: true });
  // Scroll the board directly — scrollIntoView's smooth animation gets
  // cancelled by the focus/keydown interplay in Chromium.
  const boardRect = board.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();
  const target =
    board.scrollTop + (elRect.top - boardRect.top) - (board.clientHeight - elRect.height) / 2;
  board.scrollTo({
    top: Math.max(0, Math.round(target)),
    behavior: readReducedMotion() ? 'auto' : 'smooth',
  });
}

interface BoardSection {
  id: string;
  title: string | null;
  index: number;
  /** Required-for-completion count from the topic label (0 when unlabelled). */
  count: number;
  completed?: number;
  progress?: number;
  cards: MapCardFlowNode[];
}

/** Walk the graph in author order: each label opens a section, cards fill it. */
function deriveSections(graph: MapGraph): BoardSection[] {
  const sections: BoardSection[] = [];
  let current: BoardSection | null = null;
  for (const node of graph.nodes) {
    if (node.type === 'mapLabel') {
      current = {
        id: node.id.replace(/^map:label:/, ''),
        title: node.data.title,
        index: node.data.index,
        count: node.data.count,
        ...(node.data.completed !== undefined ? { completed: node.data.completed } : {}),
        ...(node.data.progress !== undefined ? { progress: node.data.progress } : {}),
        cards: [],
      };
      sections.push(current);
    } else {
      if (!current) {
        current = { id: '__board', title: null, index: 0, count: 0, cards: [] };
        sections.push(current);
      }
      current.cards.push(node);
    }
  }
  return sections;
}

/** Round-capped progress arc over a faint track — the board twin of the canvas ring. */
function GridRing({
  progress,
  status,
  locked,
  lockKind,
  children,
}: {
  progress: number;
  status: MapNodeStatus;
  locked: boolean;
  lockKind?: LockChipKind | undefined;
  children: ReactNode;
}) {
  const p = clamp01(progress);
  return (
    <span
      className="grid-card__ring"
      data-status={status}
      {...(lockKind ? { 'data-lock': lockKind } : {})}
      aria-hidden="true"
    >
      <svg className="grid-card__ring-svg" viewBox="0 0 28 28">
        <circle className="grid-card__ring-track" cx="14" cy="14" r={RING_R} />
        {!locked && p > 0 ? (
          <circle
            className="grid-card__ring-arc"
            cx="14"
            cy="14"
            r={RING_R}
            style={{ strokeDasharray: `${(p * RING_C).toFixed(2)} ${RING_C.toFixed(2)}` }}
          />
        ) : null}
      </svg>
      <span className="grid-card__ring-glyph">{children}</span>
    </span>
  );
}

/**
 * Memoized: the board re-renders on every search keystroke and facet change
 * (new `visibleSections` array), but most individual card `node` objects are
 * referentially unchanged from the last render — memo skips re-rendering those.
 */
const GridCard = memo(function GridCard({
  node,
  onOpen,
}: {
  node: MapCardFlowNode;
  onOpen: (node: MapCardFlowNode) => void;
}) {
  const data = node.data;
  const status = data.status;
  const locked = status === 'locked';
  const lockKind = data.paywallLocked ? lockChipKind(data.unlock) : undefined;
  // A paywall card remains one native trigger: centralized navigation decides
  // whether to open sign-in or the premium dialog. Prerequisite locks stay inert.
  const actionable = !locked || data.paywallLocked === true;
  const LanguageLogo = data.variant === 'course' ? microCodingLogo(data.refId) : null;
  const Icon = data.variant === 'item' ? kindIcon(data.kind) : courseIcon(data.icon);
  const difficultyColor = data.difficulty ? DIFFICULTY_TINT[data.difficulty] : undefined;
  const pct = completionPercent(data.progress, 1);
  const showPct = data.variant === 'course' && pct > 0 && pct < 100;
  const blockedBy = locked ? (data.blockedBy ?? []) : [];
  // An aria-label on a button replaces its whole subtree for screen readers,
  // so the visible subtitle/meta must come back as a description.
  const uid = useId();
  const subtitleId = `${uid}s`;
  const footId = `${uid}f`;
  const hasFootText = Boolean(data.difficulty || data.meta || blockedBy.length);
  const describedBy =
    [data.subtitle ? subtitleId : null, hasFootText ? footId : null].filter(Boolean).join(' ') ||
    undefined;

  return (
    <button
      type="button"
      className={cn(
        'grid-card',
        data.beacon && 'grid-card--beacon',
        data.active && 'grid-card--active',
      )}
      data-variant={data.variant}
      data-status={status}
      {...(lockKind ? { 'data-lock': lockKind } : {})}
      data-card-id={node.id}
      // The graph builders compose this with the live lock hold, token price
      // and balance, and rebuild the nodes when those change.
      aria-label={node.ariaLabel ?? cardAriaLabel(data)}
      {...(describedBy ? { 'aria-describedby': describedBy } : {})}
      aria-disabled={!actionable || undefined}
      // A course grid can hold dozens of prerequisite-locked cards whose
      // activation does nothing. Skip those while keeping paywall cards in the
      // tab order because centralized navigation gives them a real next step.
      tabIndex={actionable ? undefined : -1}
      onClick={() => {
        if (actionable) onOpen(node);
      }}
    >
      <span className="grid-card__head">
        <GridRing progress={data.progress} status={status} locked={locked} lockKind={lockKind}>
          {locked ? (
            lockKind === 'sign-in' ? (
              <LogInIcon size={9} />
            ) : (
              <LockIcon size={9} />
            )
          ) : LanguageLogo ? (
            <LanguageLogo className="h-2.5 w-2.5" />
          ) : (
            <Icon size={10} />
          )}
        </GridRing>
        {data.sequence ? (
          <span className="grid-card__step">{String(data.sequence.index).padStart(2, '0')}</span>
        ) : null}
        {data.beacon ? (
          <span className="grid-card__beacon-tag">
            <SparklesIcon size={9} /> Up next
          </span>
        ) : (
          <span className="grid-card__status" data-status={status}>
            {showPct ? `${pct}%` : STATUS_META[status].label}
          </span>
        )}
      </span>
      <span className="grid-card__titles">
        <strong>
          <KindMark kind={data.kind} className="grid-card__kind-mark" />
          <span className="grid-card__title-text">{data.title}</span>
        </strong>
        {data.subtitle ? <small id={subtitleId}>{data.subtitle}</small> : null}
      </span>
      {data.preview ? (
        <span className="grid-card__preview" aria-hidden="true">
          {data.variant === 'lab' ? (
            <PatternFlowCanvas spec={data.preview} label={`${data.title} flow`} />
          ) : (
            <MiniFlowPreview spec={data.preview} />
          )}
        </span>
      ) : null}
      <span className="grid-card__foot" id={footId}>
        {data.difficulty ? (
          <span
            className="grid-card__difficulty"
            style={{ ['--diff-tint' as string]: difficultyColor }}
          >
            {data.difficulty}
          </span>
        ) : null}
        {data.meta ? <span className="grid-card__meta">{data.meta}</span> : null}
        {blockedBy.length ? (
          // Full list, wrapped — a "+2" would hide prereq names from touch
          // users, who get no hover title and no rail below 820px.
          <span className="grid-card__blocked">After {blockedBy.join(', ')}</span>
        ) : null}
        {data.paywallLocked ? (
          <ContentLockChip
            unlock={data.unlock}
            itemKind={data.kind}
            data-testid="grid-card-lock"
            className="grid-card__unlock"
          />
        ) : null}
      </span>
    </button>
  );
});

const VIRTUALIZE_BOARD_CARDS_AT = 48;
const BOARD_CARD_COL_MIN = 196;
const BOARD_CARD_GAP = 6;
const BOARD_CARD_ROW = 194;

/**
 * Scrolls a virtualized grid's window onto one of its cards so the row mounts.
 * Returns false when the card is not in this grid.
 */
type RevealCard = (nodeId: string) => boolean;
type RevealRegistry = Map<string, RevealCard>;

function BoardCardGrid({
  sectionId,
  cards,
  onOpen,
  scrollRef,
  revealers,
}: {
  sectionId: string;
  cards: readonly MapCardFlowNode[];
  onOpen: (node: MapCardFlowNode) => void;
  scrollRef: RefObject<HTMLDivElement | null>;
  revealers: RefObject<RevealRegistry | null>;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(1);
  useLayoutEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const measure = () => {
      const width = el.clientWidth;
      setCols(
        Math.max(1, Math.floor((width + BOARD_CARD_GAP) / (BOARD_CARD_COL_MIN + BOARD_CARD_GAP))),
      );
    };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);

  const virtualize = cards.length >= VIRTUALIZE_BOARD_CARDS_AT;
  // The board's ref attaches after this child's layout effects on mount, so the
  // scroller is read in a passive effect and held as state: the virtualizer
  // would otherwise stay detached until some unrelated re-render.
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (virtualize) setScroller(scrollRef.current);
  }, [virtualize, scrollRef]);
  // The grid sits below the toolbar and every earlier section, so the
  // virtualizer must know where it starts inside the scroller or it renders
  // the rows for a window measured from the top of the board. Re-measured when
  // filtering hands this grid new cards (earlier sections reflow with it) and
  // when the board resizes.
  const [scrollMargin, setScrollMargin] = useState(0);
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!virtualize || !grid || !scroller) return;
    const measure = () => {
      const next = Math.round(
        grid.getBoundingClientRect().top -
          scroller.getBoundingClientRect().top -
          scroller.clientTop +
          scroller.scrollTop,
      );
      setScrollMargin((prev) => (prev === next ? prev : next));
    };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(scroller);
    return () => ro?.disconnect();
  }, [virtualize, scroller, cards, cols]);
  const rowCount = Math.ceil(cards.length / cols);
  const virtualizer = useVirtualizer({
    count: virtualize ? rowCount : 0,
    getScrollElement: () => scroller,
    estimateSize: () => BOARD_CARD_ROW,
    overscan: 4,
    scrollMargin,
  });

  // Jumps (N, Random) query the DOM for their card; a virtualized row off-screen
  // has none, so the board asks this grid to scroll it into the window first.
  useEffect(() => {
    const registry = revealers.current;
    if (!virtualize || !registry) return;
    registry.set(sectionId, (nodeId) => {
      const index = cards.findIndex((node) => node.id === nodeId);
      if (index === -1) return false;
      virtualizer.scrollToIndex(Math.floor(index / cols), { align: 'center' });
      return true;
    });
    return () => {
      registry.delete(sectionId);
    };
  }, [cards, cols, revealers, sectionId, virtualize, virtualizer]);

  if (!virtualize) {
    return (
      <div ref={gridRef} className="course-board__grid" role="list">
        {cards.map((node) => (
          <div key={node.id} role="listitem" className="course-board__cell">
            <GridCard node={node} onOpen={onOpen} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      ref={gridRef}
      className="course-board__grid course-board__grid--virtual"
      role="list"
      style={{ height: virtualizer.getTotalSize() }}
    >
      {virtualizer.getVirtualItems().map((row) => {
        const start = row.index * cols;
        const slice = cards.slice(start, start + cols);
        return (
          <div
            key={row.key}
            role="presentation"
            className="course-board__virtual-row"
            style={{
              transform: `translateY(${row.start - scrollMargin}px)`,
              gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
            }}
          >
            {slice.map((node) => (
              <div key={node.id} role="listitem" className="course-board__cell">
                <GridCard node={node} onOpen={onOpen} />
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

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
      <div ref={toolbarRef} className="course-board__toolbar">
        {/* The rail owns the visible h1; below its breakpoint the board must
            still give the document a top-level heading. */}
        {heading ? <h1 className="course-board__heading">{heading}</h1> : null}
        <div className="course-board__primary">
          {chrome ? <div className="course-board__chrome">{chrome}</div> : null}
          <div className="course-board__deck" role="search">
            <div className="course-board__search">
              <SearchIcon size={14} aria-hidden="true" />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Find a topic or skill"
                aria-label="Find a topic or skill on the board"
              />
              {query ? (
                <Tooltip label="Clear search">
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear board search"
                  >
                    <XIcon size={13} />
                  </button>
                </Tooltip>
              ) : (
                <kbd>/</kbd>
              )}
            </div>
            <label className="course-board__select">
              <span>Status</span>
              <select
                value={facets.status}
                onChange={(event) =>
                  setFacets((current) => ({
                    ...current,
                    status: event.target.value as BoardStatusFacet,
                  }))
                }
              >
                {BOARD_STATUS_FACETS.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label} ({facetCounts.status[entry.id]})
                  </option>
                ))}
              </select>
            </label>
            {hasDifficulty ? (
              <label className="course-board__select">
                <span>Difficulty</span>
                <select
                  value={facets.difficulty ?? ''}
                  onChange={(event) =>
                    setFacets((current) => ({
                      ...current,
                      difficulty: event.target.value ? (event.target.value as Difficulty) : null,
                    }))
                  }
                >
                  <option value="">All</option>
                  {DIFFICULTIES.map((level) => (
                    <option key={level} value={level}>
                      {level} ({facetCounts.difficulty[level]})
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <Tooltip label={facets.saved ? 'Show all problems' : 'Only saved problems'}>
              <button
                tabIndex={0}
                type="button"
                className={cn(
                  'course-board__action course-board__action--saved',
                  facets.saved && 'course-board__action--saved-on',
                )}
                aria-pressed={facets.saved}
                aria-label={
                  facets.saved ? 'Show all problems' : `Only saved problems (${facetCounts.saved})`
                }
                onClick={() => setFacets((current) => ({ ...current, saved: !current.saved }))}
              >
                <BookmarkIcon size={13} />
                Saved{facetCounts.saved > 0 ? ` (${facetCounts.saved})` : ''}
              </button>
            </Tooltip>
            {tagOptions.length > 0 ? (
              <label className="course-board__select">
                <span>Tag</span>
                <select
                  value={facets.tag ?? ''}
                  onChange={(event) =>
                    setFacets((current) => ({ ...current, tag: event.target.value || null }))
                  }
                >
                  <option value="">All</option>
                  {tagOptions.map((tag) => (
                    <option key={tag} value={tag}>
                      {tag} ({facetCounts.tag[tag] ?? 0})
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label className="course-board__select">
              <span>Sort</span>
              <select
                value={facets.sort}
                onChange={(event) =>
                  setFacets((current) => ({ ...current, sort: event.target.value as BoardSort }))
                }
              >
                {BOARD_SORTS.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="course-board__deck-end">
              <span className="course-board__shown" aria-hidden="true">
                {matchingIds.size === cardCount && !boardFiltered
                  ? countLabel(cardCount, 'card')
                  : `${matchingIds.size}/${cardCount} shown`}
              </span>
              {/* The compact ratio reads as noise aloud; announce the sentence. */}
              <span className="sr-only" role="status">
                {boardFiltered
                  ? `${matchingIds.size} of ${countLabel(cardCount, 'card')} shown`
                  : countLabel(cardCount, 'card')}
              </span>
              <Tooltip label="Pick a random card (R)">
                <button
                  tabIndex={0}
                  type="button"
                  className="course-board__action"
                  onClick={pickRandom}
                  disabled={shufflePool.length === 0}
                  aria-label="Pick a random card (R)"
                >
                  <ShuffleIcon size={13} />
                  Random
                </button>
              </Tooltip>
              <Tooltip label="Jump to Up next (N)">
                <button
                  tabIndex={!graph.beaconNodeId ? -1 : 0}
                  type="button"
                  className="course-board__action course-board__action--next"
                  onClick={jumpToBeacon}
                  disabled={!graph.beaconNodeId}
                  aria-label="Jump to Up next (N)"
                >
                  <SparklesIcon size={13} />
                  Next
                </button>
              </Tooltip>
              <Tooltip label="Keyboard shortcuts (?)">
                <button
                  tabIndex={0}
                  type="button"
                  className="course-board__icon-action"
                  onClick={() => setShowShortcuts((visible) => !visible)}
                  aria-expanded={showShortcuts}
                  aria-label="Show board keyboard shortcuts (?)"
                >
                  <CircleHelpIcon size={15} />
                </button>
              </Tooltip>
            </div>
          </div>
        </div>

        {activeChips.length > 0 ? (
          <div className="course-board__chips" role="group" aria-label="Active filters">
            {activeChips.map((chip) => (
              <button
                tabIndex={0}
                key={chip.key}
                type="button"
                className="course-board__chip"
                onClick={() => clearFacet(chip.key)}
                aria-label={`Clear ${chip.label}`}
              >
                {chip.label}
                <XIcon size={11} aria-hidden="true" />
              </button>
            ))}
            <button
              tabIndex={0}
              type="button"
              className="course-board__chip course-board__chip--all"
              onClick={clearExplorer}
            >
              Clear all
            </button>
          </div>
        ) : null}

        {showShortcuts ? (
          <div className="course-board__shortcuts">
            <strong>Board shortcuts</strong>
            <span>
              <kbd>/</kbd> Find
            </span>
            <span>
              <kbd>N</kbd> Up next
            </span>
            <span>
              <kbd>R</kbd> Random card
            </span>
            <span>
              <kbd>←↑↓→</kbd> Move between cards
            </span>
            <span>
              <kbd>↵</kbd> Open card
            </span>
            <span>
              <kbd>Esc</kbd> Clear / back
            </span>
            <button tabIndex={0} type="button" onClick={() => setShowShortcuts(false)}>
              Close
            </button>
          </div>
        ) : null}
      </div>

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
