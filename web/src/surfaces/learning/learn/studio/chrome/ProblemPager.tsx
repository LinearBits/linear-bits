import {
  CheckCircle2Icon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  CircleIcon,
  ListOrderedIcon,
  ShuffleIcon,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react';
import { useCatalog } from '@/content/catalogLive';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { keepFocusWhenDisabled } from '@/lib/utils/keepFocusWhenDisabled';
import { chromeText } from '@/shell/chromeUi';
import { usePlanActions, usePlanRunState } from '@/surfaces/learning/learn/plans/PlanContext';
import { planItemIdFor, usePlanScopeSelector } from '@/store/study/planRunSignal';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { useWorkspaceNavigation } from '@/store/workspace';
import {
  pagerItemsForItem,
  pagerScopeSourceForItem,
  usePagerScopeDeps,
} from '@/store/study/pagerItems';
import {
  openAdjacent,
  pagerFillPercent,
  resolveStudioPagerNeighbors,
  unitLabel,
  useProblemPagerKeys,
} from '@/hooks/useProblemPager';
import {
  useGalleryPagerSession,
  type GalleryPagerSession,
} from '@/store/study/galleryPagerSession';

const PracticeSetNavigator = lazy(() =>
  import('@/surfaces/learning/learn/plans/PracticeSetNavigator').then((module) => ({
    default: module.PracticeSetNavigator,
  })),
);

export { pagerFillPercent, useProblemPagerKeys } from '@/hooks/useProblemPager';

/** Mount from shell chrome so ←/→ catalog pager shortcuts survive panel hide. */
export function ProblemPagerKeys() {
  useProblemPagerKeys();
  return null;
}

/**
 * Tick the open problem done in its Practice set without leaving it. Shown
 * only while the set's plan is the one loaded — that is where the tick lives.
 * Reads one slice of the plan scope, so only this button wakes on a tick.
 */
function PracticeDoneToggle({ itemId, session }: { itemId: string; session: GalleryPagerSession }) {
  const { toggleComplete } = usePlanActions();
  const planTitle = usePlanScopeSelector((plan) =>
    plan.planId && plan.planId === session.planId ? plan.title : null,
  );
  // The plan ticks its own ids, which may be legacy aliases of the open one.
  const planItemId = usePlanScopeSelector((plan) =>
    plan.planId && plan.planId === session.planId ? planItemIdFor(plan, itemId) : null,
  );
  const done = usePlanScopeSelector((plan) => plan.completed.has(itemId));
  const lockVerdictFor = useCatalogItemVerdict();
  const { catalog } = useCatalog();
  if (planTitle === null || planItemId === null) return null;
  const verdict = lockVerdictFor(itemId);
  if (verdict.locked || verdict.reason !== undefined) return null;
  const title = catalog.getItem(itemId)?.title ?? 'this problem';
  const label = done
    ? `Mark ${title} not done in ${planTitle}`
    : `Mark ${title} done in ${planTitle}`;
  return (
    <Tooltip portal label={done ? 'Done — click to undo' : 'Mark done in this practice set'}>
      <button
        tabIndex={0}
        type="button"
        className={cn('hub-spine-bar__btn studio-command__pager-done', done && 'is-done')}
        aria-pressed={done}
        aria-label={label}
        onClick={() => toggleComplete(planItemId)}
      >
        {done ? (
          <CheckCircle2Icon className="hub-spine-bar__icon" aria-hidden />
        ) : (
          <CircleIcon className="hub-spine-bar__icon" aria-hidden />
        )}
      </button>
    </Tooltip>
  );
}

/** First / previous / next / last pager for the focused problem or lesson. */
export function ProblemPager({
  className,
  problemTitle,
}: {
  className?: string;
  /** Shown on the index label tooltip (e.g. top-bar compact clone). */
  problemTitle?: string;
}) {
  const { activeItemId, activeTrackId, activeCategoryId, openProblem } = useWorkspaceNavigation();
  const { isRunning } = usePlanRunState();
  const { catalog } = useCatalog();
  const scopeDeps = usePagerScopeDeps();
  const session = useGalleryPagerSession();
  const pager = useMemo(
    () =>
      resolveStudioPagerNeighbors(
        catalog,
        activeItemId,
        pagerItemsForItem(catalog, activeItemId, activeTrackId, activeCategoryId),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [catalog, activeItemId, activeTrackId, activeCategoryId, ...scopeDeps],
  );
  const scopeSource = useMemo(
    () => pagerScopeSourceForItem(activeItemId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeItemId, ...scopeDeps],
  );
  const practice = scopeSource === 'practice' && session?.source === 'practice' ? session : null;
  const library = scopeSource === 'library' && session?.source === 'library' ? session : null;
  // "to do" only while the skip really applies: it needs the set's plan
  // loaded to know what is done, and pages every problem until then.
  const loadedPlanId = usePlanScopeSelector((plan) => plan.planId);
  const skipsDone = Boolean(practice?.todoOnly && practice.planId === loadedPlanId);
  const navRef = useRef<HTMLElement>(null);
  const folioRef = useRef<HTMLButtonElement>(null);
  const [navigatorOpen, setNavigatorOpen] = useState(false);
  const closeNavigator = useCallback((options?: { restoreFocus?: boolean }) => {
    setNavigatorOpen(false);
    if (!options?.restoreFocus) return;
    // "Leave set" swaps the folio button for a plain label on the next paint,
    // so focus lands on the pager's first live control instead of the body.
    requestAnimationFrame(() => {
      const target =
        folioRef.current ??
        navRef.current?.querySelector<HTMLElement>('button:not([aria-disabled="true"])') ??
        null;
      target?.focus();
    });
  }, []);
  const openFromNavigator = useCallback(
    (itemId: string) => {
      setNavigatorOpen(false);
      openAdjacent({ id: itemId }, openProblem);
    },
    [openProblem],
  );

  // PlanRunner owns plan pagination; hide catalog counter during a run.
  if (isRunning) return null;
  if (!pager || pager.index == null || pager.total <= 0) return null;

  const unit = unitLabel(pager.kind);
  const fill = pagerFillPercent(pager.index, pager.total);
  const folioText = `${pager.index} of ${pager.total}`;
  const practiceTitle = practice?.filterDescription || 'Practice set';
  const folioTitle = practice
    ? `Open problem queue · ${practiceTitle} · ${folioText}${skipsDone ? ' to do' : ''}`
    : (problemTitle ??
      (library
        ? `Library ${folioText}${library.filterDescription ? ` (${library.filterDescription})` : ''} · Press ←/→ to step`
        : folioText));
  const folioLabel = (
    <>
      <span className={cn('studio-command__pager-label', chromeText.xs)}>
        {practice ? (
          <span className="studio-command__pager-badge is-practice" title={practiceTitle}>
            {practice.shuffled ? (
              <ShuffleIcon className="studio-command__pager-badge-icon" aria-hidden />
            ) : (
              <ListOrderedIcon className="studio-command__pager-badge-icon" aria-hidden />
            )}
            Practice
          </span>
        ) : library ? (
          <span className="studio-command__pager-badge" title="Browsing from Library">
            Library
          </span>
        ) : null}
        <span className="studio-command__pager-index">{pager.index}</span>
        <span className="studio-command__pager-sep">of</span>
        <span className="studio-command__pager-total">{pager.total}</span>
      </span>
      <span className="studio-command__pager-rail" aria-hidden>
        <span className="studio-command__pager-rail-fill" style={{ width: `${fill}%` }} />
      </span>
    </>
  );

  return (
    <nav
      ref={navRef}
      aria-label={pager.kind === 'problem' ? 'Problem pagination' : 'Lesson pagination'}
      className={cn('studio-command__pager hub-spine-bar nodrag', className)}
    >
      <Tooltip
        portal
        label={pager.first ? `First ${unit}: ${pager.first.title}` : `Already at first ${unit}`}
      >
        <button
          type="button"
          className="hub-spine-bar__btn hub-spine-bar__btn--jump"
          aria-label={
            pager.first ? `First ${unit}: ${pager.first.title}` : `Already at first ${unit}`
          }
          tabIndex={0}
          {...keepFocusWhenDisabled(!pager.first, () =>
            openAdjacent(pager.first, openProblem, 'prev'),
          )}
        >
          <ChevronsLeftIcon className="hub-spine-bar__icon" aria-hidden />
        </button>
      </Tooltip>
      <Tooltip
        portal
        label={pager.prev ? `Previous: ${pager.prev.title} (←)` : `No previous ${unit}`}
      >
        <button
          type="button"
          className="hub-spine-bar__btn hub-spine-bar__btn--step"
          aria-label={pager.prev ? `Previous: ${pager.prev.title} (←)` : `No previous ${unit}`}
          tabIndex={0}
          {...keepFocusWhenDisabled(!pager.prev, () =>
            openAdjacent(pager.prev, openProblem, 'prev'),
          )}
        >
          <ChevronLeftIcon className="hub-spine-bar__icon" aria-hidden />
        </button>
      </Tooltip>
      {practice ? (
        <button
          tabIndex={0}
          ref={folioRef}
          type="button"
          className="studio-command__pager-folio is-gallery is-practice"
          aria-haspopup="dialog"
          aria-expanded={navigatorOpen}
          aria-label={`Practice set ${practiceTitle}, ${folioText}${skipsDone ? ' to do' : ''}. Show every problem in the set`}
          title={folioTitle}
          onClick={() => setNavigatorOpen((open) => !open)}
        >
          {folioLabel}
          <span className="sr-only" aria-live="polite">
            {folioText}
          </span>
        </button>
      ) : (
        <span
          className={cn('studio-command__pager-folio', library && 'is-gallery')}
          aria-live="polite"
          aria-current="page"
          title={folioTitle}
        >
          {folioLabel}
        </span>
      )}
      <Tooltip portal label={pager.next ? `Next: ${pager.next.title} (→)` : `No next ${unit}`}>
        <button
          type="button"
          className="hub-spine-bar__btn hub-spine-bar__btn--step"
          aria-label={pager.next ? `Next: ${pager.next.title} (→)` : `No next ${unit}`}
          tabIndex={0}
          {...keepFocusWhenDisabled(!pager.next, () =>
            openAdjacent(pager.next, openProblem, 'next'),
          )}
        >
          <ChevronRightIcon className="hub-spine-bar__icon" aria-hidden />
        </button>
      </Tooltip>
      <Tooltip
        portal
        label={pager.last ? `Last ${unit}: ${pager.last.title}` : `Already at last ${unit}`}
      >
        <button
          type="button"
          className="hub-spine-bar__btn hub-spine-bar__btn--jump"
          aria-label={pager.last ? `Last ${unit}: ${pager.last.title}` : `Already at last ${unit}`}
          tabIndex={0}
          {...keepFocusWhenDisabled(!pager.last, () =>
            openAdjacent(pager.last, openProblem, 'next'),
          )}
        >
          <ChevronsRightIcon className="hub-spine-bar__icon" aria-hidden />
        </button>
      </Tooltip>
      {practice?.planId && activeItemId ? (
        <PracticeDoneToggle itemId={activeItemId} session={practice} />
      ) : null}
      {practice && navigatorOpen && folioRef.current ? (
        <Suspense fallback={null}>
          <PracticeSetNavigator
            session={practice}
            activeItemId={activeItemId}
            onOpen={openFromNavigator}
            onClose={closeNavigator}
          />
        </Suspense>
      ) : null}
    </nav>
  );
}
