import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { CircleCheckIcon } from 'lucide-react';
import { getAdminSiteConfig, putAdminSiteConfig } from '@linearbits/shared/api/adminUsersApi';
import type { SiteConfig } from '@linearbits/shared/api/usersApi';
import {
  adminEmailAllowedForProfile,
  profileCanAccessModule,
} from '@linearbits/shared/permissions';
import { browseBreadcrumbForItem } from '@/content/browse';
import { useLiveCatalog } from '@/content/catalogStore';
import type { Item } from '@/content/types';
import { cn } from '@/lib/utils/cn';
import { MAX_LIBRARY_PINS, normalizeLibraryPins } from '@/lib/siteConfig';
import { useIsMobile } from '@/lib/utils/useMediaQuery';
import {
  useLockHold,
  useLiveProblemUnlockBalance,
  useLiveProblemUnlockCost,
} from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { useAuthOptional } from '@/platform/session/authContext';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import type { LearningItemState } from '@/store/study';
import type { GalleryFacets } from '@/store/study/studioGalleryFacets';
import type { GalleryDensity } from '@/store/study/studioGalleryPrefs';
import { StudioLibraryEmptyState } from './StudioLibraryEmptyState';
import { StudioLibraryPager } from './StudioLibraryPager';
import { LibraryRow } from './StudioLibraryRow';
import {
  libraryCountLabel,
  type LibrarySortDir,
  type LibrarySortKey,
} from '@/store/study/studioLibraryRows';
import { useLibraryKeyboard } from '@/hooks/useLibraryKeyboard';
import type { LibraryGameProgressFor } from '@/hooks/useLibraryGameProgress';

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
        tabIndex={0}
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
  blindMode = false,
  showGames,
  gameProgressFor,
  lastOpenedId,
  revealId,
  learningStateFor,
  onOpen,
  onPage,
  onSort,
  onPickTopic,
  onSelectCompany,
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
  blindMode?: boolean;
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
  onSelectCompany?: (companyId: string) => void;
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
                <CircleCheckIcon className="h-3 w-3" aria-hidden />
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
                className="studio-library-table__th--title"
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
              {isMobile ? null : (
                <SortHeader
                  label="Frequency"
                  sortKey="asked"
                  activeKey={sortKey}
                  dir={sortDir}
                  onSort={onSort}
                  className="studio-library-table__th--freq"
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
                  blindMode={blindMode}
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
                  {...(onSelectCompany ? { onSelectCompany } : {})}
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
      <StudioLibraryPager
        page={page}
        pageCount={pageCount}
        isMobile={isMobile}
        onGoToPage={goToPage}
      />
    </div>
  );
}
