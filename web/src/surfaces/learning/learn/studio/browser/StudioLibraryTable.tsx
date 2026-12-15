import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import {
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Circle,
  CircleCheck,
  CircleDot,
  Pin,
} from 'lucide-react';
import { getAdminSiteConfig, putAdminSiteConfig } from '@linearbits/shared/api/adminUsersApi';
import type { SiteConfig } from '@linearbits/shared/api/usersApi';
import {
  adminEmailAllowedForProfile,
  profileCanAccessModule,
} from '@linearbits/shared/permissions';
import { browseBreadcrumbForItem } from '@/content/browse';
import { useLiveCatalog } from '@/content/catalogStore';
import type { Item } from '@/content/types';
import type { CatalogAccessVerdict } from '@/content/catalogLock';
import { DifficultyChip } from '@linearbits/design/components';
import { useProblemDragSource } from '@/hooks/useProblemDragSource';
import { cn } from '@/lib/utils/cn';
import { keepFocusWhenDisabled } from '@/lib/utils/keepFocusWhenDisabled';
import { MAX_LIBRARY_PINS, normalizeLibraryPins } from '@/lib/siteConfig';
import { useIsMobile } from '@/lib/utils/useMediaQuery';
import {
  catalogLockPresentation,
  useLockHold,
  ContentLockChip,
  lockChipKind,
  lockHoverLabel,
  useLiveProblemUnlockBalance,
  useLiveProblemUnlockCost,
  type LockHold,
} from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { useAuthOptional } from '@/platform/session/authContext';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { CompanyInterviewTags } from '@/surfaces/learning/learn/problems/company-tags';
import { useStudioItemPrefetch } from '@/surfaces/learning/learn/studio/useStudioItemPrefetch';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { buildWorkspaceEntryUrl } from '@/store/navigation/shareState';
import { toggleBookmark, useIsBookmarked } from '@/store/persistence/bookmarks';
import {
  librarySaveLabel,
  useBookmarkAccountPending,
} from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import type { LearningItemState } from '@/store/study';
import { isLessonKind, isProblemKind, KindMark } from '@/surfaces/learning/learn/marks/LessonMark';
import { LibraryGameCell } from './LibraryGameCell';
import { libraryGameFor, type LibraryGameProgress } from '@/store/study/libraryGames';
import type { GalleryFacets } from '@/store/study/studioGalleryFacets';
import type { GalleryDensity } from '@/store/study/studioGalleryPrefs';
import { LibraryHoverCard } from './LibraryHoverCard';
import { StudioLibraryEmptyState } from './StudioLibraryEmptyState';
import {
  kindLabel,
  libraryPreviewMeta,
  libraryStatusHelp,
  librarySubline,
} from '@/store/study/libraryPreview';
import {
  libraryCountLabel,
  libraryPageWindow,
  type LibrarySortDir,
  type LibrarySortKey,
} from '@/store/study/studioLibraryRows';
import { statusLabel, statusTone } from '@/store/study/studioTableCells';
import { useLibraryKeyboard } from '@/hooks/useLibraryKeyboard';
import { ProblemVerifiedBadge } from '@/surfaces/learning/learn/problems/verified/ProblemVerifiedBadge';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { useProblemVerifiedAt } from '@/lib/problem/problemVerificationStore';
import type { LibraryGameProgressFor } from '@/hooks/useLibraryGameProgress';

const STATUS_ICON = {
  'not-started': Circle,
  'in-progress': CircleDot,
  completed: CheckCircle2,
  mastered: CheckCircle2,
} as const;

const KIND_MARK: Readonly<Record<string, string>> = {
  problem: 'P',
  reading: 'L',
  quiz: 'Q',
};

const SORT_NAME: Readonly<Record<LibrarySortKey, string>> = {
  default: 'recommended order',
  path: 'course path',
  free: 'open first',
  asked: 'most asked',
  title: 'title',
  difficulty: 'difficulty',
  status: 'status',
  topic: 'topic',
  game: 'game progress',
};

/** A plain click opens in place; modified and middle clicks keep the link's own behavior. */
function isPlainClick(event: MouseEvent): boolean {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

/** A drag that selected text inside this row is a copy, not a request to open it. */
function selectsTextIn(row: HTMLElement): boolean {
  const selection = typeof window === 'undefined' ? null : window.getSelection();
  if (!selection || selection.isCollapsed || !selection.toString()) return false;
  return Boolean(selection.anchorNode && row.contains(selection.anchorNode));
}

const LibraryRow = memo(function LibraryRow({
  item,
  index,
  topic,
  topicId,
  state,
  verdict,
  isMobile,
  comfortable,
  showGames,
  gameProgress,
  lastOpened,
  lockHold,
  liveUnlockCost,
  problemUnlockBalance,
  onOpen,
  onPickTopic,
  onSetLibraryLead,
  libraryPinRank,
  libraryPinBusy,
}: {
  item: Item;
  index: number;
  topic: string;
  topicId: string | null;
  state: LearningItemState;
  verdict: CatalogAccessVerdict;
  isMobile: boolean;
  comfortable: boolean;
  showGames: boolean;
  gameProgress: LibraryGameProgress | null;
  lastOpened: boolean;
  /** Wallet and plan reads, taken once by the table rather than per row. */
  lockHold: LockHold;
  liveUnlockCost: number | null;
  problemUnlockBalance: number | null;
  onOpen: (id: string) => void;
  onPickTopic?: (categoryId: string) => void;
  onSetLibraryLead?: (id: string) => void;
  libraryPinRank?: number;
  libraryPinBusy?: boolean;
}) {
  // Same answer as useQuotedProblemTokenCost(item.kind, item.unlock), from the
  // one list-level price.
  const problemTokenCost =
    item.kind === 'problem' && lockChipKind(item.unlock) === 'plan' ? liveUnlockCost : null;
  const lock = catalogLockPresentation(item, verdict, lockHold);
  const marksOn = useFeatureFlag('problem_marks');
  const bookmarkPending = useBookmarkAccountPending();
  const saved = useIsBookmarked(item.id) && !bookmarkPending;
  const { cancel, prefetchNow, prefetchOnHover } = useStudioItemPrefetch(item, lock.locked);
  const drag = useProblemDragSource(item.id);
  const StatusIcon = STATUS_ICON[state.status];
  const preview = useMemo(() => libraryPreviewMeta(item, topic, state), [item, topic, state]);
  // The link's own label hides the seal from screen readers, so the label says it.
  const verified =
    Boolean(useProblemVerifiedAt(canonicalItemId(item.id))) && isProblemKind(item.kind);
  const href = useMemo(() => buildWorkspaceEntryUrl({ itemId: item.id }), [item.id]);
  const game = showGames ? libraryGameFor(item) : null;
  const subline = comfortable ? librarySubline(item) : '';
  const mobileMeta = isMobile && topic !== '—' ? topic : '';
  const hoverOff = isMobile;
  const open = () => {
    prefetchNow();
    onOpen(item.id);
  };
  const onRowClick = (event: MouseEvent<HTMLTableRowElement>) => {
    if ((event.target as HTMLElement).closest('button, a, input')) return;
    if (selectsTextIn(event.currentTarget)) return;
    open();
  };

  return (
    <tr
      className={cn('studio-library-table__row', lastOpened && 'is-last-opened')}
      data-library-row
      data-library-id={item.id}
      onClick={onRowClick}
      {...drag}
    >
      <td className="studio-library-table__status">
        <LibraryHoverCard disabled={hoverOff} content={<p>{libraryStatusHelp(state.status)}</p>}>
          <span
            className={cn('studio-library-table__status-mark', statusTone(state.status))}
            role="img"
            aria-label={statusLabel(state.status)}
          >
            <StatusIcon className="h-3.5 w-3.5" aria-hidden />
          </span>
        </LibraryHoverCard>
      </td>
      {isMobile ? null : <td className="studio-library-table__num">{index}</td>}
      <td className="studio-library-table__title">
        <div className="studio-library-table__title-row">
          {lock.locked ? (
            <LibraryHoverCard
              disabled={hoverOff}
              content={
                <p>
                  {lockHoverLabel(
                    lock.unlock,
                    item.kind,
                    lockHold,
                    problemTokenCost,
                    problemUnlockBalance,
                  )}
                </p>
              }
            >
              <ContentLockChip
                data-testid="studio-gallery-lock"
                unlock={lock.unlock}
                itemKind={item.kind}
                hold={lockHold}
                tokenCost={problemTokenCost}
                iconOnly
                className="studio-library-table__lock shrink-0"
              />
            </LibraryHoverCard>
          ) : null}
          <LibraryHoverCard
            className="studio-library-hover--title"
            disabled={hoverOff}
            content={
              <div className="studio-library-hover__body">
                <p className="studio-library-hover__title">
                  <KindMark kind={item.kind} />
                  <span className="studio-library-hover__title-text">{preview.title}</span>
                </p>
                {preview.blurb ? (
                  <p className="studio-library-hover__blurb">{preview.blurb}</p>
                ) : null}
                <p className="studio-library-hover__facts">{preview.facts.join(' · ')}</p>
              </div>
            }
          >
            <a
              href={href}
              data-library-row-link
              draggable={false}
              onClick={(event) => {
                if (!isPlainClick(event)) return;
                event.preventDefault();
                open();
              }}
              onMouseEnter={prefetchOnHover}
              onMouseLeave={cancel}
              onFocus={prefetchOnHover}
              onBlur={cancel}
              className={cn(
                'studio-library-table__open',
                item.difficulty && `studio-library-table__open--${item.difficulty.toLowerCase()}`,
              )}
              aria-label={`Open ${item.title}${verified ? ', verified' : ''}${lock.ariaSuffix}`}
            >
              <KindMark kind={item.kind} className="studio-library-table__kind-mark" />
              <span className="studio-library-table__open-text">{item.title}</span>
              {isProblemKind(item.kind) ? (
                <ProblemVerifiedBadge itemId={item.id} className="studio-library-table__verified" />
              ) : null}
            </a>
          </LibraryHoverCard>
          {isLessonKind(item.kind) || isProblemKind(item.kind) ? null : (
            <LibraryHoverCard disabled={hoverOff} content={<p>{kindLabel(item.kind)}</p>}>
              <span
                className="studio-library-table__kind"
                role="img"
                aria-label={kindLabel(item.kind)}
              >
                {KIND_MARK[item.kind] ?? '·'}
              </span>
            </LibraryHoverCard>
          )}
          {isMobile && item.difficulty ? <DifficultyChip difficulty={item.difficulty} /> : null}
          <span className="studio-library-table__tags">
            <CompanyInterviewTags problem={item} compact maxVisible={2} />
          </span>
          {item.kind === 'problem' && onSetLibraryLead ? (
            <button
              type="button"
              className={cn(
                'studio-library-table__operator-pin nodrag nowheel',
                libraryPinRank === 0 && 'is-on',
              )}
              aria-label={
                libraryPinRank === 0
                  ? `Remove ${item.title} from Recommended lead`
                  : `Make ${item.title} first in Recommended`
              }
              aria-pressed={libraryPinRank === 0}
              title={
                libraryPinRank === 0 ? 'Remove from Recommended lead' : 'Make first in Recommended'
              }
              disabled={libraryPinBusy}
              onClick={(event) => {
                event.stopPropagation();
                onSetLibraryLead(item.id);
              }}
            >
              <Pin className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : null}
          {marksOn ? (
            <button
              type="button"
              data-library-save
              className={cn('studio-library-table__save nodrag nowheel', saved && 'is-on')}
              aria-pressed={saved}
              aria-label={
                bookmarkPending
                  ? `Sign in to save ${item.title}`
                  : librarySaveLabel(item.title, saved)
              }
              onClick={(event) => {
                event.stopPropagation();
                if (!bookmarkPending) toggleBookmark(item.id);
              }}
            >
              <Bookmark className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : null}
        </div>
        {mobileMeta || subline ? (
          <p className="studio-library-table__sub">
            {[mobileMeta, subline].filter(Boolean).join(' · ')}
          </p>
        ) : null}
      </td>
      {isMobile ? null : (
        <td className="studio-library-table__topic">
          {topicId && onPickTopic ? (
            <LibraryHoverCard disabled={hoverOff} content={<p>{`Filter the table to ${topic}`}</p>}>
              <button
                type="button"
                className="studio-library-table__topic-btn"
                onClick={(event) => {
                  event.stopPropagation();
                  onPickTopic(topicId);
                }}
                aria-label={`Filter to ${topic}`}
              >
                {topic}
              </button>
            </LibraryHoverCard>
          ) : (
            topic
          )}
        </td>
      )}
      {showGames ? (
        <td className="studio-library-table__game">
          {game && gameProgress ? (
            <LibraryGameCell
              item={item}
              game={game}
              progress={gameProgress}
              compact={isMobile}
              hoverOff={hoverOff}
            />
          ) : (
            <span className="studio-library-table__none">
              <span aria-hidden>—</span>
              <span className="sr-only">No game</span>
            </span>
          )}
        </td>
      ) : null}
      {isMobile ? null : (
        <td className="studio-library-table__diff">
          {item.difficulty ? (
            <LibraryHoverCard disabled={hoverOff} content={<p>{item.difficulty}</p>}>
              <DifficultyChip difficulty={item.difficulty} />
            </LibraryHoverCard>
          ) : (
            <span className="text-ink3">—</span>
          )}
        </td>
      )}
    </tr>
  );
});

function SortHeader({
  label,
  sortKey,
  activeKey,
  dir,
  onSort,
  className,
  children,
}: {
  label: string;
  sortKey: LibrarySortKey;
  activeKey: LibrarySortKey;
  dir: LibrarySortDir;
  onSort: (key: LibrarySortKey) => void;
  className?: string;
  /** Visible content when it differs from the label (an icon, a "#"). */
  children?: ReactNode;
}) {
  const active = activeKey === sortKey;
  return (
    <th
      scope="col"
      aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={cn('studio-library-table__th', className)}
    >
      <button
        type="button"
        className={cn('studio-library-table__sort', active && 'is-active')}
        onClick={() => onSort(sortKey)}
        aria-label={children ? label : undefined}
      >
        {children ?? label}
        <span className="studio-library-table__sort-mark" aria-hidden>
          {active ? (dir === 'asc' ? '↑' : '↓') : '↕'}
        </span>
      </button>
    </th>
  );
}

function PageButton({
  page,
  current,
  onPage,
}: {
  page: number;
  current: boolean;
  onPage: (page: number) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onPage(page)}
      aria-current={current ? 'page' : undefined}
      aria-label={`Page ${page + 1}`}
      className={cn(
        'studio-library-pager__btn studio-library-pager__number',
        current && 'is-current',
      )}
    >
      {page + 1}
    </button>
  );
}

export function StudioLibraryTable({
  items,
  rowsNoun,
  start,
  total,
  page,
  pageCount,
  searchQuery,
  sortKey,
  sortDir,
  facets,
  density,
  showGames,
  gameProgressFor,
  lastOpenedId,
  revealId,
  learningStateFor,
  onOpen,
  onPage,
  onSort,
  onPickTopic,
  onClearFilters,
  onPickRandom,
}: {
  items: readonly Item[];
  rowsNoun: string;
  start: number;
  total: number;
  page: number;
  pageCount: number;
  searchQuery?: string;
  sortKey: LibrarySortKey;
  sortDir: LibrarySortDir;
  facets: GalleryFacets;
  density: GalleryDensity;
  /** The Game Dojo column: the dojo is on and at least one row has a game. */
  showGames: boolean;
  /** Every row's game progress, kept live by the host off one store epoch. */
  gameProgressFor: LibraryGameProgressFor;
  lastOpenedId: string | null;
  /** Row to bring into view once, while the list is still the one the learner left. */
  revealId: string | null;
  learningStateFor: (item: Item) => LearningItemState;
  onOpen: (id: string) => void;
  onPage: (page: number) => void;
  onSort: (key: LibrarySortKey) => void;
  onPickTopic?: (categoryId: string) => void;
  onClearFilters?: () => void;
  onPickRandom: () => void;
}) {
  const catalog = useLiveCatalog();
  const lockVerdictFor = useCatalogItemVerdict();
  const lockHold = useLockHold();
  const liveUnlockCost = useLiveProblemUnlockCost();
  const problemUnlockBalance = useLiveProblemUnlockBalance();
  const isMobile = useIsMobile();
  const auth = useAuthOptional();
  const { config: siteConfig, refresh: refreshSiteConfig } = useSiteConfig();
  const libraryPins = normalizeLibraryPins(siteConfig.libraryPins);
  const canManageLibraryLead =
    !auth?.loading &&
    Boolean(auth?.userId) &&
    !auth?.isAnonymous &&
    !auth?.impersonating &&
    adminEmailAllowedForProfile(auth?.profile) &&
    profileCanAccessModule(auth?.profile ?? null, 'config', 'manage');
  const [libraryPinSaving, setLibraryPinSaving] = useState(false);
  const libraryPinSavePending = useRef(false);
  const [libraryPinMessage, setLibraryPinMessage] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const pages = useMemo(
    () => libraryPageWindow(page, pageCount, isMobile ? 1 : 2),
    [page, pageCount, isMobile],
  );
  const comfortable = density === 'comfortable';
  const end = start + items.length;

  const setLibraryLead = useCallback(
    async (id: string) => {
      if (!canManageLibraryLead || libraryPinSavePending.current) return;
      libraryPinSavePending.current = true;
      setLibraryPinSaving(true);
      setLibraryPinMessage('');
      try {
        const current = await getAdminSiteConfig();
        const version = (current as (SiteConfig & { configVersion?: string }) | null)
          ?.configVersion;
        if (!current || !version) throw new Error('Could not load the latest Library order.');
        const pins = normalizeLibraryPins(current.libraryPins);
        const next =
          pins[0] === id
            ? pins.filter((entry) => entry !== id)
            : [id, ...pins.filter((entry) => entry !== id)].slice(0, MAX_LIBRARY_PINS);
        const body: SiteConfig & { expectedVersion: string } = {
          libraryPins: next,
          expectedVersion: version,
        };
        const result = await putAdminSiteConfig(body);
        if (!result.ok) {
          throw new Error(
            result.status === 409 ? 'Library order changed elsewhere. Try again.' : result.error,
          );
        }
        await refreshSiteConfig();
        setLibraryPinMessage(
          next[0] === id ? 'Recommended lead updated.' : 'Recommended lead removed.',
        );
      } catch (error) {
        setLibraryPinMessage(
          error instanceof Error ? error.message : 'Could not update Library order.',
        );
      } finally {
        libraryPinSavePending.current = false;
        setLibraryPinSaving(false);
      }
    },
    [canManageLibraryLead, refreshSiteConfig],
  );
  // Stable, or every memoized row re-renders on each keystroke for staff.
  const onSetLibraryLead = useCallback(
    (id: string) => {
      void setLibraryLead(id);
    },
    [setLibraryLead],
  );

  // A new page starts at its top; the first render keeps the restored place.
  // Declared before the keyboard hook so its effect runs first: a `k` step
  // onto the previous page focuses that page's LAST row, which must not be
  // scrolled away again afterwards.
  const shownPage = useRef(page);
  useEffect(() => {
    if (shownPage.current === page) return;
    shownPage.current = page;
    const scroller = scrollerRef.current;
    const scrollOwner =
      scroller && getComputedStyle(scroller).overflowY === 'visible'
        ? scroller.closest<HTMLElement>('.studio-gallery-shell')
        : scroller;
    scrollOwner?.scrollTo?.({ top: 0 });
  }, [page]);

  // Once the learner turns a page, the list is theirs: no late jump to the
  // row they came back from.
  const movedByLearner = useRef(false);
  const goToPage = useCallback(
    (next: number) => {
      movedByLearner.current = true;
      onPage(next);
    },
    [onPage],
  );
  const onPageStep = useCallback(
    (delta: 1 | -1) => {
      const next = page + delta;
      if (next < 0 || next >= pageCount) return false;
      goToPage(next);
      return true;
    },
    [goToPage, page, pageCount],
  );
  useLibraryKeyboard(rootRef, { onPageStep, onPickRandom }, `${page}`);

  // Coming back from a problem: bring its row into view once it is on screen.
  // A cold load paints the small offline catalog first, so this keeps looking
  // until the row appears — unless the learner moves on first.
  const revealed = useRef(false);
  useEffect(() => {
    if (revealed.current || movedByLearner.current || !revealId || !rootRef.current) return;
    const row = [...rootRef.current.querySelectorAll<HTMLElement>('[data-library-id]')].find(
      (candidate) => candidate.dataset.libraryId === revealId,
    );
    if (!row) return;
    revealed.current = true;
    row.scrollIntoView?.({ block: 'center' });
  }, [items, revealId]);

  if (total === 0) {
    return (
      <StudioLibraryEmptyState
        facets={facets}
        query={searchQuery}
        onClearFilters={onClearFilters}
      />
    );
  }

  const firstInWindow = pages[0] ?? 0;
  const lastInWindow = pages[pages.length - 1] ?? 0;
  // One keyed list, so page 1 (or the last page) keeps its button, and the
  // keyboard focus on it, as it moves between the edge slot and the window.
  const pageSlots: (number | 'gap-start' | 'gap-end')[] = [
    ...(firstInWindow > 0 ? [0] : []),
    ...(firstInWindow > 1 ? (['gap-start'] as const) : []),
    ...pages,
    ...(lastInWindow < pageCount - 2 ? (['gap-end'] as const) : []),
    ...(lastInWindow < pageCount - 1 ? [pageCount - 1] : []),
  ];

  return (
    <div className="studio-library-table" ref={rootRef}>
      <div className="studio-library-table__scroller" ref={scrollerRef}>
        <table
          className={cn(
            'studio-library-table__grid',
            comfortable && 'is-comfortable',
            isMobile && 'is-mobile',
          )}
          aria-label={`Library ${rowsNoun}`}
        >
          <caption className="sr-only">
            {`Sorted by ${SORT_NAME[sortKey]}${sortKey === 'default' && sortDir === 'asc' ? '' : sortDir === 'asc' ? ', ascending' : ', descending'}. Rows ${libraryCountLabel(start, end, total)}.`}
          </caption>
          <thead {...tourAnchor(TOUR_ANCHORS.libraryColumns)}>
            <tr>
              <SortHeader
                label="Status"
                sortKey="status"
                activeKey={sortKey}
                dir={sortDir}
                onSort={onSort}
                className="studio-library-table__th--status"
              >
                <CircleCheck className="h-3 w-3" aria-hidden />
              </SortHeader>
              {isMobile ? null : (
                <SortHeader
                  label="# Recommended order"
                  sortKey="default"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  className="studio-library-table__th--num"
                >
                  #
                </SortHeader>
              )}
              <SortHeader
                label="Title"
                sortKey="title"
                activeKey={sortKey}
                dir={sortDir}
                onSort={onSort}
              />
              {isMobile ? null : (
                <SortHeader
                  label="Topic"
                  sortKey="topic"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  className="studio-library-table__th--topic"
                />
              )}
              {showGames ? (
                <SortHeader
                  label="Game"
                  sortKey="game"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  className="studio-library-table__th--game"
                />
              ) : null}
              {isMobile ? null : (
                <SortHeader
                  label="Difficulty"
                  sortKey="difficulty"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  className="studio-library-table__th--diff"
                />
              )}
            </tr>
          </thead>
          <tbody>
            {items.map((item, offset) => {
              const crumb = browseBreadcrumbForItem(item.id, catalog);
              return (
                <LibraryRow
                  key={item.id}
                  item={item}
                  index={start + offset + 1}
                  topic={crumb.category?.title ?? '—'}
                  topicId={crumb.category?.id ?? null}
                  state={learningStateFor(item)}
                  verdict={lockVerdictFor(item.id)}
                  isMobile={isMobile}
                  comfortable={comfortable}
                  showGames={showGames}
                  gameProgress={showGames ? gameProgressFor(item) : null}
                  lastOpened={item.id === lastOpenedId}
                  lockHold={lockHold}
                  liveUnlockCost={liveUnlockCost}
                  problemUnlockBalance={problemUnlockBalance}
                  onOpen={onOpen}
                  {...(canManageLibraryLead
                    ? {
                        onSetLibraryLead,
                        libraryPinRank: libraryPins.indexOf(item.id),
                        libraryPinBusy: libraryPinSaving,
                      }
                    : {})}
                  {...(onPickTopic ? { onPickTopic } : {})}
                />
              );
            })}
          </tbody>
        </table>
      </div>
      {canManageLibraryLead && libraryPinMessage ? (
        <p role="status" className="px-3 py-1 text-xs text-ink2">
          {libraryPinMessage}
        </p>
      ) : null}
      <p className="sr-only" aria-live="polite">
        {`Page ${page + 1} of ${pageCount}, rows ${libraryCountLabel(start, end, total)}`}
      </p>
      {pageCount > 1 ? (
        <nav className="studio-library-pager" aria-label="Library pages">
          <button
            type="button"
            {...keepFocusWhenDisabled(page === 0, () => goToPage(0))}
            aria-label="First page"
            className="studio-library-pager__btn"
          >
            <ChevronsLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            {...keepFocusWhenDisabled(page === 0, () => goToPage(page - 1))}
            aria-label="Previous page"
            className="studio-library-pager__btn"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <select
            className="studio-library-pager__jump"
            aria-label="Go to library page"
            value={page}
            onChange={(event) => goToPage(Number(event.currentTarget.value))}
          >
            {Array.from({ length: pageCount }, (_, index) => (
              <option key={index} value={index}>
                {index + 1} / {pageCount}
              </option>
            ))}
          </select>
          {pageSlots.map((slot) =>
            typeof slot === 'number' ? (
              <PageButton key={slot} page={slot} current={slot === page} onPage={goToPage} />
            ) : (
              <span key={slot} className="studio-library-pager__gap" aria-hidden>
                …
              </span>
            ),
          )}
          <button
            type="button"
            {...keepFocusWhenDisabled(page >= pageCount - 1, () => goToPage(page + 1))}
            aria-label="Next page"
            className="studio-library-pager__btn"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            {...keepFocusWhenDisabled(page >= pageCount - 1, () => goToPage(pageCount - 1))}
            aria-label="Last page"
            className="studio-library-pager__btn"
          >
            <ChevronsRight className="h-3.5 w-3.5" />
          </button>
        </nav>
      ) : null}
    </div>
  );
}
