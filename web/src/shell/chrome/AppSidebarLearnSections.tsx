import {
  type MouseEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react';
import { ChevronRightIcon, LibraryBigIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { useLiveCatalog } from '@/content/catalogStore';
import { useContentTracks, type BrowseTrack, type TrackId } from '@/content/taxonomy';
import { microCodingCourseOrder } from '@/content/microCodingCourses';
import { useAppSidebarPrefs } from '@/store/user-prefs/appSidebarPrefs';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useWorkspaceAppearance, useWorkspaceNavigation } from '@/store/workspace';
import { subscribeAppUrl } from '@/lib/navigation/appRoute';
import { readMapCourseId } from '@/lib/navigation/learnMapRoute';
import { usePagerScopeDeps } from '@/store/study/pagerItems';
import { reopenDataStructureTopicIntroIfUnchanged } from '@/surfaces/learning/learn/data-structures/dataStructureTopicIntroRequest';
import { hasTopicIntroMedia } from '@/surfaces/learning/learn/data-structures/dataStructureTopicMedia';
import { packTrackSections } from '@/lib/extensions/packTrackSections';
import { useLearnHeaderDestinations } from '@/shell/learnHeaderDestinations';
import { useNavRegistry } from '@/shell/navRegistryContext';
import { useOptimisticNavKey } from './useOptimisticNavKey';
import { resolveSidebarProblemContext } from './sidebarProblemContext';
import { browseNavKey, parseBrowseNavKey } from './appSidebarNavKeys';
import { ContinueRow } from './AppSidebarContinue';
import { ReviewsSection } from './AppSidebarReviews';
import { TrackRows } from './AppSidebarLibrary';
import { ProblemContextSection } from './AppSidebarProblemContext';
import { GROUP_LABEL } from './appSidebarRow';
import { NavRow, TreeNode } from './appSidebarTree';
import { buildToolSections, splitTrackSections } from './sidebarSections';
import { useLearnMapPresence } from '@/shell/learnMapPresence';
import { SidebarPulsePortal } from '@/shell/AppHeaderContext';
import { useDueCount } from '@/store/study';
import { KeyboardIcon, Repeat2Icon } from 'lucide-react';
import { useStartReview } from './useStartReview';
import { LearnPageFinder } from './LearnPageFinder';

import './appSidebar.css';
import './appSidebarLearnSections.css';

/**
 * Groups docked into the sidebar footer popover (`ErpSidebarHelpPopover`), so
 * Help & Support never clutters the scrolling sidebar body.
 */
const DOCKED_GROUP_IDS: ReadonlySet<string> = new Set(['support']);

/**
 * Registry groups the sidebar never lists as their own branch. Practice and
 * Knowledge are regrouped into the Study tools / Explore sections
 * (`buildToolSections`); Interviews open from the header's My caret and
 * Account lives in the header's account menu, so listing them here would put
 * the same destination in two pieces of chrome.
 */
const SIDEBAR_HIDDEN_GROUP_IDS: ReadonlySet<string> = new Set([
  'practice',
  'knowledge',
  'interviews',
  'account',
]);

/**
 * The registry and course shelf, split into the sidebar's sections. One
 * derivation per registry or catalog change: these arrays are handed to keyed
 * children and DockGroup/LibraryBranch props, so fresh identities on every
 * sidebar render (route change, prefs write, the SRS minute tick) re-rendered
 * the whole dock.
 */
function useSidebarTree() {
  const { primary, sidebar, groups } = useNavRegistry();
  const headerIds = useLearnHeaderDestinations();
  const contentTracks = useContentTracks();
  const registry = useMemo(() => {
    const availableGroups = groups.map((group) => ({
      ...group,
      items: group.items.filter((item) => !headerIds.has(item.id)),
    }));
    return {
      treeGroups: availableGroups.filter(
        (group) => !DOCKED_GROUP_IDS.has(group.id) && !SIDEBAR_HIDDEN_GROUP_IDS.has(group.id),
      ),
      toolSections: buildToolSections(availableGroups),
      quickItems: sidebar.filter(
        (item) => !headerIds.has(item.id) && !primary.some((pill) => pill.id === item.id),
      ),
    };
  }, [groups, sidebar, primary, headerIds]);
  // Interview prep first, then courses — each keeps the catalog's own order,
  // with the micro-coding languages in their fixed Go → Java → Python order.
  const trackSections = useMemo(
    () =>
      splitTrackSections(
        [...contentTracks].sort(
          (left, right) => microCodingCourseOrder(left.id) - microCodingCourseOrder(right.id),
        ),
        packTrackSections,
      ),
    [contentTracks],
  );
  return { ...registry, trackSections };
}

type SidebarGroups = ReturnType<typeof useSidebarTree>['treeGroups'];

/**
 * Learn's sidebar body under the rail's destinations: the open problem's topic,
 * a compact collapsed-by-default Courses & tracks disclosure, and Explore. The
 * drawer adds Continue and due reviews, which the header offers everywhere else.
 * Help & support lives in the compact footer `?` popover.
 */
function LearnSidebarSections({
  rail,
  showExpanded,
  filter = '',
  trailingGroups,
  jumpBack = false,
}: {
  rail: boolean;
  /** Continue and due reviews: the header's Start button carries them where it is on screen. */
  jumpBack?: boolean;
  /** The context block renders its rows only while the panel is wide. */
  showExpanded: boolean;
  filter?: string;
  /** Extra registry groups listed after the tree when explicitly requested. */
  trailingGroups?: SidebarGroups;
}) {
  useLearnMapPresence();
  const { treeGroups, toolSections, quickItems, trackSections } = useSidebarTree();
  const [prefs, patchPrefs] = useAppSidebarPrefs();
  const {
    route,
    hubPage,
    problemFocused,
    activeItemId,
    activeTrackId,
    activeCategoryId,
    enterBrowse,
    openProblem,
  } = useWorkspaceNavigation();
  const catalog = useLiveCatalog();
  const runtime = useAppRuntime();
  const groupLabelId = useId();
  const tracksLabelId = useId();

  // Course-to-course moves on the map route change the URL but no store state,
  // so without this subscription the highlight would stick to the old course.
  const readMapCourse = useCallback(() => (route === 'course' ? readMapCourseId() : null), [route]);
  const mapCourseId = useSyncExternalStore(subscribeAppUrl, readMapCourse, () => null);

  const inGallery = route === 'workspace' && hubPage === 'gallery' && !problemFocused;
  const scopeDeps = usePagerScopeDeps();
  const openItemId = route === 'workspace' && problemFocused && activeItemId ? activeItemId : null;
  const problemContext = useMemo(
    () =>
      openItemId
        ? resolveSidebarProblemContext(
            openItemId,
            catalog,
            {
              trackId: activeTrackId,
              categoryId: activeCategoryId,
            },
            runtime,
          )
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeCategoryId, activeTrackId, catalog, openItemId, runtime, ...scopeDeps],
  );

  const settledBrowseKey = useMemo(() => {
    if (route === 'course' && mapCourseId) return browseNavKey(mapCourseId, null, true);
    if (inGallery && activeTrackId) return browseNavKey(activeTrackId, activeCategoryId, false);
    return null;
  }, [activeCategoryId, activeTrackId, inGallery, mapCourseId, route]);
  const { activeKey: browseKey, select: selectBrowse } = useOptimisticNavKey(settledBrowseKey);
  const trailTrackId = problemContext?.trackId ?? null;
  const browse = useMemo(() => parseBrowseNavKey(browseKey), [browseKey]);

  // A deep-linked topic must expose its current row, opening the Courses & tracks
  // disclosure automatically while keeping default visits sleek and compact.
  const appliedBrowseTarget = useRef<string | null>(null);
  useEffect(() => {
    if (!inGallery || !activeTrackId || !activeCategoryId) {
      appliedBrowseTarget.current = null;
      return;
    }
    const target = `${activeTrackId}:${activeCategoryId}`;
    if (appliedBrowseTarget.current === target) return;
    appliedBrowseTarget.current = target;
    patchPrefs({ tracksExpanded: true, openCourses: [activeTrackId] });
  }, [activeCategoryId, activeTrackId, inGallery, patchPrefs]);

  const pickCourse = (track: BrowseTrack) => {
    const key = browseNavKey(track.id, null, false);
    if (key === browseKey) {
      if (hasTopicIntroMedia(track.id)) reopenDataStructureTopicIntroIfUnchanged(true, track.id);
      return;
    }
    selectBrowse(key, () => enterBrowse(track.id as TrackId, null));
  };
  const pickTopic = (track: BrowseTrack, categoryId: string) => {
    const key = browseNavKey(track.id, categoryId, false);
    if (key === browseKey) {
      if (hasTopicIntroMedia(categoryId, track.id))
        reopenDataStructureTopicIntroIfUnchanged(true, categoryId);
      return;
    }
    selectBrowse(key, () => enterBrowse(track.id as TrackId, categoryId));
  };
  const toggleCourse = (id: string) => {
    patchPrefs({
      openCourses: prefs.openCourses.includes(id) ? [] : [id],
    });
  };
  const toggleGroup = (id: string) => {
    patchPrefs({
      closedGroups: prefs.closedGroups.includes(id)
        ? prefs.closedGroups.filter((g) => g !== id)
        : [...prefs.closedGroups, id],
    });
  };

  const query = filter.trim().toLowerCase();
  const totalTrackCount = trackSections.reduce((sum, s) => sum + s.tracks.length, 0);
  const activeTrackIdForHighlight = browse.trackId ?? trailTrackId;
  const anyTrackActive = trackSections.some((section) =>
    section.tracks.some((track) => track.id === activeTrackIdForHighlight),
  );
  const tracksOpen = Boolean(query) || prefs.tracksExpanded;

  return (
    <>
      {openItemId && problemContext ? (
        <ProblemContextSection
          itemId={openItemId}
          context={problemContext}
          visible={showExpanded}
        />
      ) : null}
      <LearnPageFinder prefs={prefs} patchPrefs={patchPrefs} />
      {jumpBack || quickItems.length > 0 ? (
        <div className="app-sidebar__quick" role="group" aria-label="Jump back in">
          {jumpBack ? (
            <>
              <ContinueRow rail={rail} />
              <ReviewsSection rail={rail} />
            </>
          ) : null}
          {quickItems.map((item) => (
            <TreeNode key={item.id} depth={0}>
              <NavRow item={item} rail={rail} />
            </TreeNode>
          ))}
        </div>
      ) : null}
      {trackSections.length > 0 && (
        <SidebarSection
          id="courses-tracks"
          label="Courses & tracks"
          count={totalTrackCount}
          labelId={tracksLabelId}
          rail={rail}
          open={tracksOpen}
          active={anyTrackActive}
          onToggle={() => patchPrefs({ tracksExpanded: !prefs.tracksExpanded })}
        >
          {trackSections.map((section) => (
            <SidebarSection
              key={section.id}
              id={section.id}
              label={section.label}
              labelId={`${groupLabelId}-${section.id}`}
              rail={rail}
              open={!prefs.closedGroups.includes(section.id)}
              active={section.tracks.some((track) => track.id === activeTrackIdForHighlight)}
              onToggle={() => toggleGroup(section.id)}
            >
              <TrackRows
                tracks={section.tracks}
                browse={browse}
                openCourses={prefs.openCourses}
                activeItemId={problemContext ? null : openItemId}
                trailTrackId={trailTrackId}
                onPickCourse={pickCourse}
                onPickTopic={pickTopic}
                onToggleCourse={toggleCourse}
                onOpenItem={openProblem}
              />
            </SidebarSection>
          ))}
        </SidebarSection>
      )}
      {[...toolSections, ...treeGroups, ...(trailingGroups ?? [])]
        .map((group) => {
          if (!query || rail) return group;
          const items = group.items.filter((item) => item.label.toLowerCase().includes(query));
          return { ...group, items };
        })
        .filter((group) => group.items.length > 0)
        .map((group) => (
          <SidebarSection
            key={group.id}
            id={group.id}
            label={group.label}
            labelId={`${groupLabelId}-${group.id}`}
            rail={rail}
            open={Boolean(query) || !prefs.closedGroups.includes(group.id)}
            active={group.items.some((item) => item.active)}
            onToggle={() => toggleGroup(group.id)}
          >
            {group.items.map((item) => (
              <TreeNode key={item.id} depth={0}>
                <NavRow item={item} rail={rail} />
              </TreeNode>
            ))}
          </SidebarSection>
        ))}
    </>
  );
}

/**
 * Learn's compact sidebar body inside the unified rail on Learn routes.
 * Help & Support now docks in the unified footer `?` popover (`ErpSidebarHelpPopover`),
 * while Continue, Reviews, active Problem Context, and the collapsed-by-default
 * Courses & tracks disclosure stay accessible in the rail. `onNavigate` marks the drawer.
 */
function FinderOnly() {
  const [prefs, patchPrefs] = useAppSidebarPrefs();
  return <LearnPageFinder prefs={prefs} patchPrefs={patchPrefs} />;
}

function LearnRailPulse() {
  const dueCount = useDueCount();
  const startReview = useStartReview();
  const triggerJump = () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'g', bubbles: true }));
  };
  return (
    <div className="flex items-center justify-between gap-2 text-xs text-ink3">
      {dueCount > 0 ? (
        <button
          type="button"
          tabIndex={0}
          onClick={() => void startReview()}
          className="inline-flex min-w-0 items-center gap-1.5 rounded-[var(--radius)] border border-border-muted bg-surface-100 px-2 py-1 text-xs font-medium text-ink transition-colors hover:border-border-control-hover hover:bg-surface-200 pointer-coarse:min-h-11"
        >
          <Repeat2Icon aria-hidden="true" className="size-3 shrink-0 text-accent" />
          <span className="truncate tabular-nums">
            {dueCount} due {dueCount === 1 ? 'card' : 'cards'}
          </span>
        </button>
      ) : (
        <span className="truncate text-foreground-light">All caught up</span>
      )}
      <button
        type="button"
        tabIndex={0}
        onClick={triggerJump}
        aria-label="Open keyboard jump hints"
        title="Press g to jump between spaces"
        className="inline-flex shrink-0 items-center gap-1 rounded-[var(--radius)] border border-border-muted bg-surface-100 px-1.5 py-0.5 text-xs font-medium text-foreground-light transition-colors hover:border-border-control-hover hover:bg-surface-200 hover:text-ink pointer-coarse:hidden"
      >
        <KeyboardIcon aria-hidden="true" className="size-3 shrink-0" />
        <kbd className="font-mono text-xs leading-none">g</kbd>
      </button>
    </div>
  );
}

export function AppSidebarLearnSections({
  onNavigate,
  finderOnly = false,
}: {
  onNavigate?: () => void;
  finderOnly?: boolean;
}) {
  const { density } = useWorkspaceAppearance();
  const closeOnDestination = onNavigate
    ? (event: MouseEvent<HTMLDivElement>) => {
        const target = event.target;
        if (
          target instanceof Element &&
          target.closest('[data-sidebar-destination]:not([data-sidebar-destination="step"])')
        ) {
          onNavigate();
        }
      }
    : undefined;
  return (
    <div
      role="group"
      aria-label="Learn"
      data-app-sidebar-embedded=""
      data-density={density}
      onClick={closeOnDestination}
      className="app-sidebar app-sidebar__nav app-sidebar--embedded flex flex-col"
    >
      {finderOnly ? <FinderOnly /> : <LearnSidebarSections rail={false} showExpanded jumpBack />}
      <SidebarPulsePortal>
        <LearnRailPulse />
      </SidebarPulsePortal>
    </div>
  );
}

/**
 * One titled branch of the tree. The heading is the disclosure; in the rail it
 * is hidden and a hairline divides the sections instead, and the rows always
 * show there — a collapsed section would otherwise leave the rail with holes
 * the learner cannot open (the heading that opens it is not on screen).
 */
function SidebarSection({
  id,
  label,
  count,
  labelId,
  rail,
  open,
  active,
  onToggle,
  children,
}: {
  id: string;
  label: string;
  count?: number | undefined;
  labelId: string;
  rail: boolean;
  open: boolean;
  active: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const listId = `${labelId}-items`;
  const showRows = open || rail;
  return (
    <div
      role="group"
      aria-labelledby={labelId}
      className="app-sidebar__group"
      data-section={id}
      data-active={active ? 'true' : undefined}
    >
      <TreeNode depth={0} className="app-sidebar__group-head">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          data-active={active ? 'true' : undefined}
          tabIndex={0}
          {...(showRows ? { 'aria-controls': listId } : {})}
          className="app-sidebar__group-btn flex min-w-0 flex-1 items-center gap-1.5 text-start transition-colors"
        >
          {id === 'courses-tracks' && (
            <LibraryBigIcon aria-hidden="true" className="app-sidebar__shelf-icon" />
          )}
          <span id={labelId} className={GROUP_LABEL}>
            {label}
          </span>
          {count !== undefined && count > 0 && (
            <span
              className={cn(chromeText.xs, 'app-sidebar__shelf-count tabular-nums')}
              aria-hidden="true"
            >
              {count}
            </span>
          )}
          <span className="app-sidebar__group-caret grid shrink-0 place-items-center" aria-hidden>
            <ChevronRightIcon
              className={cn('transition-transform', open && 'rotate-90')}
              strokeWidth={2.25}
            />
          </span>
        </button>
      </TreeNode>
      {showRows ? (
        <div id={listId} className="flex flex-col gap-px">
          {children}
        </div>
      ) : null}
    </div>
  );
}
