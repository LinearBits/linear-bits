import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  MoreHorizontalIcon,
  SmartphoneIcon,
  XIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { browseBreadcrumbForItem, getSiblingItems } from '@/content/browse';
import { useLiveCatalog } from '@/content/catalogStore';
import { cn } from '@/lib/utils/cn';
import { keepFocusWhenDisabled } from '@/lib/utils/keepFocusWhenDisabled';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useIsMobile } from '@/lib/utils/useMediaQuery';
import { chromeText } from '@/shell/chromeUi';
import { useCanvasStatic, Chip, difficultyTone } from '@/surfaces/collaboration/canvas';
import { usePlanRunState } from '@/surfaces/learning/learn/plans/PlanContext';
import { MemorySceneRecallButton } from '@/surfaces/learning/learn/scenes/MemorySceneRecall';
import { pagerItemsForItem, usePagerScopeDeps } from '@/store/study/pagerItems';
import { openAdjacent } from '@/hooks/useProblemPager';
import { GlobalCodeLanguageSelect } from '@/shell/chrome/GlobalCodeLanguageSelect';
import { IssueCredentialButton } from './IssueCredentialButton';
import { AddToBoardButton } from '@/shell/chrome/AddToBoardButton';
import { useAnimationVariant } from '@/shell/animationVariantContext';
import { problemContentIdForItem } from '@/lib/content/itemAliases';
import { ExtensionStudioActions } from '@/shell/extensions';
import { CollabSurfaceCapsule } from '@/hooks/useCollabSurface';
import { ProblemConfidenceButton } from '@/surfaces/learning/learn/marks/ProblemConfidenceButton';
import { InterviewModeTrigger } from './interview-mode/InterviewModeDrawer';
import { StudioShortcutHud } from './StudioShortcutHud';

const VariantSwitcher = lazy(() =>
  import('@/shell/VariantSwitcher').then((m) => ({ default: m.VariantSwitcher })),
);

const PAGER_CONTROL =
  'grid size-8 place-items-center rounded-md text-ink3 transition-colors hover:bg-panel hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent aria-disabled:pointer-events-none aria-disabled:opacity-40 max-md:size-11 pointer-coarse:size-11';

/* ------------------------------------------------------------ primitives */

function BarDivider() {
  return <div className="mx-0.5 hidden h-4 w-px shrink-0 bg-border-default sm:block" aria-hidden />;
}

/** Identity tile shown before the title — either a bordered accent chip or a track gradient tile. */
export function HeaderBadge({
  icon,
  gradient,
  className,
}: {
  icon: ReactNode;
  gradient?: { c1: string; c2: string } | undefined;
  className?: string;
}) {
  if (gradient) {
    return (
      <span
        aria-hidden
        className={cn(
          'surface-badge grid size-7 shrink-0 place-items-center rounded-lg text-white shadow-[var(--shadow-sm)] [&>svg]:size-4',
          className,
        )}
        style={{ background: `linear-gradient(135deg, ${gradient.c1}, ${gradient.c2})` }}
      >
        {icon}
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        'surface-badge hidden size-7 shrink-0 place-items-center rounded-lg border border-edge bg-panel2 text-accent sm:grid [&>svg]:size-4',
        className,
      )}
    >
      {icon}
    </span>
  );
}

/* ------------------------------------------------------------------- bar */

export interface ProblemSurfaceBarProps {
  /** Play surface: leading back button (e.g. back to category). */
  onBack?: (() => void) | undefined;
  backTitle?: string;
  /** Identity tile rendered before the title (use `HeaderBadge`). */
  badge?: ReactNode;
  /** Right-aligned, surface-specific action controls. */
  actions?: ReactNode;
}

/** Shared compact header for the learn and play problem surfaces. */
export function ProblemSurfaceBar({
  onBack,
  backTitle = 'Back',
  badge,
  actions,
}: ProblemSurfaceBarProps) {
  const { item } = useCanvasStatic();
  const variant = useAnimationVariant();
  const isMobile = useIsMobile();
  const { activeItemId, activeTrackId, activeCategoryId, openProblem, backToBrowse, enterMobile } =
    useWorkspaceNavigation();
  const { isRunning } = usePlanRunState();
  const [overflowOpen, setOverflowOpen] = useState(false);
  const actionsId = useId();
  const menuRef = useRef<HTMLDivElement>(null);
  const overflowTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!overflowOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOverflowOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOverflowOpen(false);
        if (menuRef.current?.contains(document.activeElement)) overflowTriggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [overflowOpen]);
  // Live snapshot, not the store proxy: the proxy's identity never changes, so
  // the sibling memo below would keep boot-catalog results after the API
  // catalog lands (an empty pager on a cold deep-link that never recovers).
  const catalog = useLiveCatalog();
  const browseCrumb = browseBreadcrumbForItem(item.id, catalog);

  // The same list ←/→ step through: a Practice set or the Library's filtered
  // rows own paging, so these buttons must not walk the category beside them.
  const scopeDeps = usePagerScopeDeps();
  const siblings = useMemo(
    () =>
      pagerItemsForItem(catalog, activeItemId, activeTrackId, activeCategoryId) ??
      getSiblingItems(activeItemId, catalog),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeItemId, activeTrackId, activeCategoryId, catalog, ...scopeDeps],
  );
  const siblingIdx = siblings.findIndex((i) => i.id === activeItemId);

  // PlanRunner owns plan pagination; hide local pager during a run.
  const navList = siblings.map((i) => i.id);
  const navIdx = siblingIdx;
  const showNav = !isRunning && navList.length >= 2 && navIdx >= 0 && navIdx < navList.length;

  const goNav = (delta: number) => {
    // Clamped, not wrapped: pressing Next on the last sibling jumped back to the
    // first, and the disabled state below could never be reached.
    const n = siblingIdx + delta;
    if (n < 0 || n >= siblings.length) return;
    openAdjacent(siblings[n], openProblem, delta < 0 ? 'prev' : 'next');
  };

  return (
    <header className="problem-surface-bar nodrag sticky top-0 z-20 flex min-h-11 shrink-0 items-center gap-1.5 border-b border-border-default bg-surface-100 px-2 py-1 sm:gap-2 sm:px-2.5">
      {onBack ? (
        <Tooltip label={backTitle} side="right" className="shrink-0">
          <button
            tabIndex={0}
            type="button"
            aria-label={backTitle}
            onClick={onBack}
            className="studio-top-bar__icon-btn"
          >
            <ChevronLeftIcon aria-hidden />
          </button>
        </Tooltip>
      ) : null}
      {onBack ? <BarDivider /> : null}

      <div className="flex min-w-0 flex-1 items-center gap-2">
        {badge}
        <div className="min-w-0 leading-tight">
          <span
            className={cn('line-clamp-2 font-semibold text-ink', chromeText.sm)}
            title={item.title}
          >
            {item.title}
          </span>
          {!isMobile && browseCrumb.track && browseCrumb.category && (
            <Tooltip label="Back to browse" side="bottom" className="max-w-full">
              <button
                tabIndex={0}
                type="button"
                aria-label={`Back to browse: ${browseCrumb.track.title} › ${browseCrumb.category.title}`}
                onClick={backToBrowse}
                className={cn(
                  'min-w-0 max-w-full truncate rounded text-left text-ink3 transition-colors hover:text-accent focus-visible:outline-2 focus-visible:outline-accent',
                  chromeText.xs,
                )}
              >
                {browseCrumb.track.title} › {browseCrumb.category.title}
              </button>
            </Tooltip>
          )}
        </div>
      </div>
      <BarDivider />
      {item.difficulty && (
        <Chip tone={difficultyTone(item.difficulty)} className="hidden sm:inline-flex">
          {item.difficulty}
        </Chip>
      )}

      {showNav && (
        <div
          className="relative flex shrink-0 items-center gap-0.5 overflow-hidden rounded-lg border border-edge bg-panel2/70 p-0.5"
          role="group"
          aria-label="Problem navigation"
        >
          <Tooltip
            label={isRunning ? 'Previous in plan (p)' : 'Previous problem (←)'}
            side="bottom"
          >
            <button
              type="button"
              tabIndex={0}
              {...keepFocusWhenDisabled(navIdx <= 0, () => goNav(-1))}
              aria-label={isRunning ? 'Previous in plan (p)' : 'Previous problem (←)'}
              aria-keyshortcuts={isRunning ? 'p' : 'ArrowLeft'}
              className={PAGER_CONTROL}
            >
              <ChevronLeftIcon className="size-4 rtl:-scale-x-100" aria-hidden />
            </button>
          </Tooltip>
          <span
            className={cn('hidden px-1 font-mono tabular-nums text-ink3 sm:inline', chromeText.xs)}
          >
            {navIdx + 1}/{navList.length}
            {isRunning ? ' plan' : ''}
          </span>
          <Tooltip label={isRunning ? 'Next in plan (n)' : 'Next problem (→)'} side="bottom">
            <button
              type="button"
              tabIndex={0}
              {...keepFocusWhenDisabled(navIdx >= navList.length - 1, () => goNav(1))}
              aria-label={isRunning ? 'Next in plan (n)' : 'Next problem (→)'}
              aria-keyshortcuts={isRunning ? 'n' : 'ArrowRight'}
              className={PAGER_CONTROL}
            >
              <ChevronRightIcon className="size-4 rtl:-scale-x-100" aria-hidden />
            </button>
          </Tooltip>
          <svg
            aria-hidden="true"
            viewBox="0 0 100 2"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] w-full"
          >
            <rect
              x="0"
              y="0"
              width="100"
              height="2"
              fill="var(--edge, currentColor)"
              fillOpacity="0.25"
            />
            <rect
              x="0"
              y="0"
              width={Math.max(4, Math.min(100, ((navIdx + 1) / Math.max(1, navList.length)) * 100))}
              height="2"
              fill="var(--accent, currentColor)"
            />
          </svg>
        </div>
      )}

      {isMobile ? (
        <div className="relative shrink-0" ref={menuRef}>
          <button
            tabIndex={0}
            ref={overflowTriggerRef}
            type="button"
            onClick={() => setOverflowOpen((prev) => !prev)}
            aria-label={overflowOpen ? 'Close actions' : 'More actions'}
            aria-expanded={overflowOpen}
            aria-controls={overflowOpen ? actionsId : undefined}
            className="grid size-11 place-items-center rounded-lg border border-edge bg-panel2/80 text-ink3 transition-colors hover:bg-panel hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
          >
            {overflowOpen ? (
              <XIcon className="size-5" aria-hidden />
            ) : (
              <MoreHorizontalIcon className="size-5" aria-hidden />
            )}
          </button>

          {overflowOpen ? (
            <div
              id={actionsId}
              role="group"
              aria-label="Problem actions"
              className="absolute end-0 top-full mt-1.5 z-[var(--z-dropdown)] flex min-w-[220px] max-w-[calc(100vw-1.5rem)] flex-col gap-2 rounded-lg border border-edge bg-panel p-3 shadow-floating"
            >
              <div className="flex items-center justify-between pb-1.5 border-b border-edge/60">
                <span
                  className={cn('font-semibold uppercase tracking-wider text-ink3', chromeText.xs)}
                >
                  Actions
                </span>
                {item.difficulty && (
                  <Chip tone={difficultyTone(item.difficulty)}>{item.difficulty}</Chip>
                )}
              </div>

              {typeof enterMobile === 'function' ? (
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => {
                    setOverflowOpen(false);
                    enterMobile(activeCategoryId ?? undefined, item.id);
                  }}
                  className="flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-ink transition-colors hover:bg-panel2 hover:text-accent focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <SmartphoneIcon className="size-4 shrink-0 text-accent" aria-hidden />
                  <span>Practice in Swipe Deck</span>
                </button>
              ) : null}

              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-xs text-ink3">Language</span>
                <GlobalCodeLanguageSelect className="shrink-0" />
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-edge/60">
                <ProblemConfidenceButton itemId={item.id} />
                <InterviewModeTrigger
                  problemId={item.id}
                  problemTitle={item.title}
                  patternHints={[
                    item.title,
                    item.id,
                    browseCrumb.category?.title,
                    browseCrumb.track?.title,
                  ]}
                />
                <MemorySceneRecallButton
                  problemId={item.id}
                  problemTitle={item.title}
                  variant="chip"
                />
                <CollabSurfaceCapsule variant="toolbar" />
                <AddToBoardButton
                  compact
                  className="shrink-0"
                  entity={{ kind: 'problem', id: item.id, title: item.title }}
                />
                <IssueCredentialButton key={item.id} item={item} />
              </div>

              {variant && item?.pluginId ? (
                <div className="pt-1 border-t border-edge/60">
                  <Suspense fallback={null}>
                    <VariantSwitcher
                      problemId={problemContentIdForItem(item) ?? item.pluginId}
                      itemId={item.id}
                      activeId={variant.activeAnimationId ?? item.pluginId}
                      onSelect={(id) => {
                        variant.onSelectAnimation?.(id);
                        setOverflowOpen(false);
                      }}
                      surface="bar"
                    />
                  </Suspense>
                </div>
              ) : null}

              {actions ? (
                <div className="pt-1 border-t border-edge/60 flex flex-wrap items-center gap-2">
                  {actions}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="flex items-center gap-2" role="group" aria-label="Problem actions">
          <InterviewModeTrigger
            problemId={item.id}
            problemTitle={item.title}
            patternHints={[
              item.title,
              item.id,
              browseCrumb.category?.title,
              browseCrumb.track?.title,
            ]}
          />

          <ProblemConfidenceButton itemId={item.id} />

          <MemorySceneRecallButton problemId={item.id} problemTitle={item.title} variant="chip" />

          <ExtensionStudioActions surface="problem" />

          <AddToBoardButton
            compact
            className="shrink-0"
            entity={{ kind: 'problem', id: item.id, title: item.title }}
          />

          <CollabSurfaceCapsule variant="toolbar" />

          <IssueCredentialButton key={item.id} item={item} />

          {variant && item?.pluginId ? (
            <Suspense fallback={null}>
              <VariantSwitcher
                problemId={problemContentIdForItem(item) ?? item.pluginId}
                itemId={item.id}
                activeId={variant.activeAnimationId ?? item.pluginId}
                onSelect={variant.onSelectAnimation}
                surface="bar"
              />
            </Suspense>
          ) : null}

          <GlobalCodeLanguageSelect className="shrink-0" />

          <StudioShortcutHud />

          {actions}
        </div>
      )}
    </header>
  );
}
