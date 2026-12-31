import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarkedIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  CircleIcon,
  CloudUploadIcon,
  Loader2Icon,
  PlayIcon,
  XCircleIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { useMediaQuery } from '@/lib/utils/useMediaQuery';
import { useCatalog } from '@/content/catalogLive';
import type { Item } from '@/content/types';
import {
  catalogLockPresentation,
  ContentLockChip,
  useLockHold,
} from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { chromeText } from '@/shell/chromeUi';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { usePlan } from './PlanContext';
import { planItemFallbackTitle } from './planItemLabel';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { requestPlanProblemAccess } from './planProblemAccessRequest';
import { nextIncompleteIndex, nextReachableIndex } from './planRunAdvance';
import { usePlanReachable } from './usePlanReachable';
import { isUnknownCatalogItem } from '@/store/navigation/shareState';
import { useWorkspaceChrome, useWorkspaceNavigation } from '@/store/workspace';
import { useGalleryPagerSession } from '@/store/study/galleryPagerSession';
import { usePracticeProblemOpener } from './practicePagerScope';

// ─── One item row ───────────────────────────────────────────────────────────────

type RowVerdict = ReturnType<ReturnType<typeof useCatalogItemVerdict>>;
type RowLock = ReturnType<typeof catalogLockPresentation>;

const ItemRow = memo(function ItemRow({
  itemId,
  item,
  unavailable,
  catalogPending,
  verdict,
  lock,
  index,
  completed,
  onToggleItem,
  onOpenItem,
}: {
  itemId: string;
  /** Resolved by the tray body, which already holds the catalog, verdict and
      wallet hooks — per row they cost a tokens-store subscription and an
      entitlement effect each. */
  item: Item | undefined;
  unavailable: boolean;
  catalogPending: boolean;
  verdict: RowVerdict;
  lock: RowLock | null;
  index: number;
  completed: boolean;
  onToggleItem: (itemId: string) => void;
  onOpenItem: (itemId: string) => void;
}) {
  const runtime = useAppRuntime();
  const onToggle = useCallback(() => onToggleItem(itemId), [onToggleItem, itemId]);
  const onOpen = useCallback(() => onOpenItem(itemId), [onOpenItem, itemId]);
  const label = item?.title ?? planItemFallbackTitle(itemId);

  return (
    <div
      className={cn(
        'plan-tray-row group flex items-center gap-1.5 rounded-2xl border border-transparent px-1.5 py-1.5 transition',
        'hover:border-edge hover:bg-panel2 hover:shadow-theme-sm',
        completed && 'opacity-60',
      )}
    >
      <Tooltip
        label={
          unavailable
            ? 'Problem unavailable'
            : catalogPending
              ? 'Checking problem catalog'
              : lock?.locked
                ? 'Unlock this problem to track completion'
                : completed
                  ? 'Mark incomplete'
                  : 'Mark complete'
        }
        className="shrink-0"
      >
        <button
          tabIndex={unavailable || catalogPending || lock?.locked ? -1 : 0}
          type="button"
          onClick={onToggle}
          disabled={unavailable || catalogPending || lock?.locked}
          className="plan-tray-row__toggle rounded-full text-ink3 transition hover:text-good disabled:cursor-not-allowed disabled:opacity-40"
          aria-pressed={completed}
          aria-label={
            unavailable
              ? `${label} is unavailable`
              : catalogPending
                ? `${label} is loading`
                : lock?.locked
                  ? `Unlock ${label} to mark it complete`
                  : completed
                    ? 'Mark incomplete'
                    : 'Mark complete'
          }
        >
          {completed ? (
            <CheckCircle2Icon className="h-3.5 w-3.5 text-good" />
          ) : (
            <CircleIcon className="h-3.5 w-3.5" />
          )}
        </button>
      </Tooltip>

      {unavailable ? (
        <span className="shrink-0 rounded-full bg-panel2 px-2 py-0.5 text-[length:var(--fs-xs)] text-ink3">
          Unavailable
        </span>
      ) : catalogPending ? (
        <span className="shrink-0 rounded-full bg-panel2 px-2 py-0.5 text-[length:var(--fs-xs)] text-ink3">
          Checking
        </span>
      ) : lock?.locked ? (
        <ContentLockChip
          data-testid="plan-tray-lock"
          unlock={lock.unlock}
          itemKind={item?.kind ?? 'problem'}
          className="shrink-0"
        />
      ) : null}
      <button
        tabIndex={unavailable || catalogPending ? -1 : 0}
        type="button"
        onClick={() => {
          if (lock?.locked) {
            requestPlanProblemAccess(itemId, verdict.reason ?? 'plan', runtime);
            return;
          }
          onOpen();
        }}
        disabled={unavailable || catalogPending}
        className={cn(
          'min-w-0 flex-1 truncate text-left text-ink transition-colors hover:text-accent disabled:cursor-not-allowed disabled:text-ink3',
          chromeText.sm,
          completed && 'line-through text-ink3',
        )}
        aria-label={
          unavailable
            ? `Unavailable problem: ${label}`
            : catalogPending
              ? `Checking problem: ${label}`
              : `Open ${label}${lock?.ariaSuffix ?? ''}`
        }
      >
        <span className="mr-1.5 text-ink3">{index + 1}.</span>
        {label}
        {lock?.locked ? <span className="sr-only">{lock.ariaSuffix}</span> : null}
      </button>
    </div>
  );
});

function TrayPillCount() {
  const { itemIds } = usePlan();
  const { reachable } = usePlanReachable();
  if (itemIds.length === 0) return <>empty</>;
  return (
    <>
      {reachable.completed}/{reachable.total}
    </>
  );
}

// ─── Shared tray body (header, stats, list, footer) ──────────────────────────────

function TrayBody({
  onCollapse,
  collapseIcon,
  collapseLabel,
  onOpenItem,
}: {
  onCollapse: () => void;
  collapseIcon: ReactIcon;
  /** Names what the header control does: closing the plan, or only the sheet. */
  collapseLabel: string;
  /** Opens a plan item; on mobile this also collapses the sheet. */
  onOpenItem: (itemId: string) => void;
}) {
  const {
    activePlan,
    itemIds,
    completed,
    saving,
    toggleComplete,
    save,
    resumeRun,
    goToItem,
    stopRun,
  } = usePlan();
  const { catalog, source: catalogSource, loading: catalogLoading } = useCatalog();
  const lockVerdictFor = useCatalogItemVerdict();
  const lockHold = useLockHold();
  const { unreachableIds, reachable } = usePlanReachable();
  // A step the catalog has not loaded yet still counts, but a run cannot open
  // it yet, so Start skips it and waits while every step is in that state.
  const notOpenable = useMemo(() => {
    const out = new Set(unreachableIds);
    for (const id of itemIds) if (!catalog.getItem(id)) out.add(id);
    return out;
  }, [catalog, itemIds, unreachableIds]);
  const canStart = itemIds.some((id) => !notOpenable.has(id));

  const handleStartRun = useCallback(async () => {
    await save();
    if (itemIds.length > 0) {
      const index = resumeRun();
      const currentId = itemIds[index];
      const nextIndex =
        currentId && !notOpenable.has(currentId)
          ? index
          : (nextIncompleteIndex(itemIds, completed, index - 1, notOpenable) ??
            nextReachableIndex(itemIds, index - 1, notOpenable));
      if (nextIndex === null) {
        stopRun();
        return;
      }
      if (nextIndex !== index) goToItem(nextIndex);
      const itemId = itemIds[nextIndex];
      if (!itemId) return;
      onOpenItem(itemId);
    }
  }, [save, resumeRun, itemIds, completed, notOpenable, goToItem, stopRun, onOpenItem]);

  if (!activePlan) return null;

  const CollapseIcon = collapseIcon;

  return (
    <>
      {/* Header */}
      <div className="plan-tray-head flex h-12 shrink-0 items-center gap-2 border-b border-edge bg-panel/40 px-3">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-2xl bg-accent text-[var(--accent-contrast)] shadow-theme-sm">
          <BookMarkedIcon className="h-3.5 w-3.5" />
        </span>
        <div
          className={cn(
            'plan-tray-title min-w-0 flex-1 truncate font-medium text-ink',
            chromeText.sm,
          )}
        >
          {activePlan.title}
        </div>
        <Tooltip label={collapseLabel} side="left" className="shrink-0">
          <button
            tabIndex={0}
            type="button"
            onClick={onCollapse}
            className="plan-tray-head__close rounded-full p-1 text-ink3 transition hover:bg-panel2 hover:text-ink"
            aria-label={collapseLabel}
          >
            <CollapseIcon className="h-4 w-4" />
          </button>
        </Tooltip>
      </div>

      {/* Stats row */}
      <div
        className={cn(
          'flex items-center gap-2 border-b border-edge px-3 py-2 text-ink3',
          'plan-tray-stats',
          chromeText.xs,
        )}
      >
        <span>
          {itemIds.length === 0
            ? 'No problems in plan'
            : `${reachable.completed} / ${reachable.total} done`}
        </span>
        {saving && <Loader2Icon className="h-3 w-3 animate-spin" />}
        {!saving && itemIds.length > 0 && (
          <Tooltip label="Save now" side="left" className="ml-auto">
            <button
              tabIndex={0}
              type="button"
              onClick={() => void save()}
              className="rounded-full p-1 text-accent transition hover:bg-accentbg"
              aria-label="Save now"
            >
              <CloudUploadIcon className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
        )}
      </div>

      {/* Item list */}
      <div className="plan-tray-list min-h-0 flex-1 overflow-y-auto px-1.5 py-1.5">
        {itemIds.length === 0 ? (
          <div className="plan-tray-empty mt-6 px-2 text-center text-ink3">
            <p className={chromeText.sm}>This default plan has no problems yet.</p>
          </div>
        ) : (
          itemIds.map((id, i) => {
            const item = catalog.getItem(id);
            const verdict = lockVerdictFor(id);
            const unavailable = isUnknownCatalogItem(id) || (!item && catalogSource === 'api');
            const catalogPending = !item && !unavailable;
            return (
              <ItemRow
                key={id}
                itemId={id}
                item={item}
                unavailable={unavailable}
                catalogPending={catalogPending}
                verdict={verdict}
                lock={
                  item && !unavailable
                    ? catalogLockPresentation(
                        item.kind ? item : { ...item, kind: 'problem' },
                        verdict,
                        lockHold,
                      )
                    : null
                }
                index={i}
                completed={completed.has(id)}
                onToggleItem={toggleComplete}
                onOpenItem={onOpenItem}
              />
            );
          })
        )}
      </div>

      {/* Footer */}
      <div className="plan-tray-footer flex flex-col gap-2 border-t border-edge p-2.5">
        <button
          tabIndex={!canStart ? -1 : 0}
          type="button"
          onClick={() => void handleStartRun()}
          disabled={!canStart}
          className="plan-tray-start flex w-full items-center justify-center gap-1.5 rounded-full bg-accent py-2 text-sm font-semibold text-[var(--accent-contrast)] shadow-theme-sm transition hover:-translate-y-0.5 hover:opacity-90 hover:shadow-theme-md disabled:translate-y-0 disabled:opacity-40"
        >
          <PlayIcon className="h-3.5 w-3.5" />
          {itemIds.length > 0 && !canStart
            ? catalogLoading
              ? 'Checking plan problems'
              : 'No available problems'
            : 'Start run'}
        </button>
      </div>
    </>
  );
}

type ReactIcon = typeof XCircleIcon;

// ─── Tray shell (responsive) ─────────────────────────────────────────────────────

export function PlanTray() {
  const { activePlan, isBuilding, isRunning, closePlan } = usePlan();
  const { isMobile } = useWorkspaceChrome();
  const { problemFocused, activeItemId } = useWorkspaceNavigation();
  const session = useGalleryPagerSession();
  const anotherCollection =
    problemFocused &&
    activeItemId &&
    session?.source === 'practice' &&
    session.planId !== activePlan?.id &&
    session.itemIds.includes(activeItemId);
  const visible = Boolean(isBuilding && !isRunning && activePlan && !anotherCollection);
  const compactViewport = useMediaQuery('(max-width: 1279px)');
  const compact = isMobile || compactViewport;
  const openProblem = usePracticeProblemOpener();
  const [mobileOpen, setMobileOpen] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeSheet = useCallback(() => setMobileOpen(false), []);
  // The expand pill unmounts as the sheet opens, so the trap would otherwise
  // record <body> as the opener and leave keyboard focus there on close.
  useFocusTrap(visible && compact && mobileOpen, sheetRef, {
    onEscape: closeSheet,
    restoreFocusSelector: '[data-plan-tray-expand]',
  });
  useEffect(() => {
    if (!compact || !visible) setMobileOpen(false);
  }, [compact, visible]);

  const openPlanItem = useCallback(
    (itemId: string) => {
      openProblem(itemId);
      if (compact) setMobileOpen(false);
    },
    [openProblem, compact],
  );

  if (!visible || !activePlan) return null;

  // ── Mobile: collapsible bottom sheet with a compact pill ──
  if (compact) {
    return (
      <>
        {mobileOpen && (
          <div
            className="plan-tray-mobile-backdrop fixed inset-0 z-40 bg-bg/50 backdrop-blur-sm"
            onClick={closeSheet}
            aria-hidden
          />
        )}
        <div
          ref={sheetRef}
          data-plan-tray-layout={isMobile ? 'phone' : 'tablet'}
          className={cn(
            'plan-tray-mobile fixed inset-x-0 bottom-0 z-50 flex flex-col rounded-t-3xl border-t border-edge bg-[var(--surface-glass)] shadow-theme-xl backdrop-blur-xl transition-transform',
            mobileOpen ? 'h-[70dvh] translate-y-0' : 'h-auto',
          )}
          {...(mobileOpen
            ? { role: 'dialog', 'aria-modal': true, 'aria-label': `${activePlan.title} plan` }
            : {})}
        >
          {mobileOpen ? (
            <TrayBody
              onCollapse={closeSheet}
              collapseIcon={ChevronDownIcon}
              collapseLabel="Collapse plan"
              onOpenItem={openPlanItem}
            />
          ) : (
            <div className="plan-tray-mobile-pill flex items-center gap-2 px-4 py-3">
              <button
                tabIndex={0}
                type="button"
                onClick={() => setMobileOpen(true)}
                className="flex flex-1 items-center gap-2 text-left"
                data-plan-tray-expand
                aria-label="Expand plan tray"
                aria-expanded={false}
              >
                <BookMarkedIcon className="h-4 w-4 shrink-0 text-accent" />
                <span className={cn('flex-1 truncate font-semibold text-ink', chromeText.sm)}>
                  {activePlan.title}
                </span>
                <span className={cn('shrink-0 text-ink3', chromeText.xs)}>
                  <TrayPillCount />
                </span>
              </button>
              <Tooltip label="Close plan" side="left" className="shrink-0">
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => closePlan()}
                  className="rounded-full p-1 text-ink3 hover:bg-panel2 hover:text-ink"
                  aria-label="Close plan"
                >
                  <XCircleIcon className="h-4 w-4" />
                </button>
              </Tooltip>
            </div>
          )}
        </div>
      </>
    );
  }

  // ── Desktop: docked right panel ──
  return (
    <div className="plan-tray-desktop flex w-64 shrink-0 flex-col border-l border-edge bg-[var(--surface-glass)] backdrop-blur-xl">
      <TrayBody
        onCollapse={closePlan}
        collapseIcon={XCircleIcon}
        collapseLabel="Close plan"
        onOpenItem={openPlanItem}
      />
    </div>
  );
}
