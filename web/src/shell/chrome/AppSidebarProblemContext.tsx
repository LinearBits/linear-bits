import { useCallback, useEffect, useId, useMemo, useRef, type CSSProperties } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { difficultyTint } from '@/content/difficultyTint';
import type { Item } from '@/content/types';
import { Meter } from '@linearbits/design/components';
import { useLearningStateResolver } from '@/store/study';
import { useWorkspaceNavigation } from '@/store/workspace';
import {
  catalogLockPresentation,
  ContentLockChip,
  useLockHold,
} from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { ProblemSaveButton } from '@/surfaces/learning/learn/marks/ProblemSaveButton';
import { carryCurrentStage } from '@/store/study/studioStageCarry';
import { stepPlanRunTo, usePlanScopeSelector } from '@/store/study/planRunSignal';
import { requestPlanOpen } from '@/surfaces/learning/learn/plans/planOpenRequest';
import type { SidebarProblemContext } from './sidebarProblemContext';
import { ROW_CURRENT, ROW_IDLE } from './appSidebarRow';
import { TreeNode } from './appSidebarTree';

/** Completion glyph in the bullet column: done, started, or untouched. */
function ItemStatusMark({ completed, attempted }: { completed: boolean; attempted: boolean }) {
  if (completed) {
    return (
      <CheckIcon className="app-sidebar__lesson-done shrink-0" strokeWidth={2.5} aria-hidden />
    );
  }
  return (
    <span
      className="app-sidebar__leaf-bullet"
      data-started={attempted ? 'true' : undefined}
      aria-hidden
    />
  );
}

/**
 * Where you are: the open item's topic, listed so the next problem is one
 * click away and the whole run is visible at a glance. Follows the open item
 * — step with ←/→ in the studio and the highlight moves with you; finish a
 * problem and its row ticks. The trail heads back to the gallery.
 *
 * The caller resolves the context (see {@link resolveSidebarProblemContext})
 * so it can also tell the library tree to stand down from `aria-current`.
 */
export function ProblemContextSection({
  itemId,
  context,
  visible,
}: {
  itemId: string;
  context: SidebarProblemContext;
  /** False while the rail hides this block; the scroll-into-view waits for it. */
  visible: boolean;
}) {
  const runtime = useAppRuntime();
  const { openProblem, backToBrowse, enterBrowse, enterPlans } = useWorkspaceNavigation();
  const learningStateFor = useLearningStateResolver();
  const lockVerdictFor = useCatalogItemVerdict();
  const lockHold = useLockHold();
  const headingId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const { items, index, trail, prev, next } = context;
  // A Practice set ticks what the plan marks done — the same count the tray
  // and the pager show — not every problem solved anywhere in the app.
  const practicePlanId = context.practicePlanId ?? null;
  // Identity compare: the store's shallow default sees every Set as equal,
  // which froze these ticks at the first one.
  const planCompleted = usePlanScopeSelector(
    (plan) => (practicePlanId && plan.planId === practicePlanId ? plan.completed : null),
    Object.is,
  );
  const rowState = useCallback(
    (item: Item) => {
      const state = learningStateFor(item);
      return planCompleted ? { ...state, completed: planCompleted.has(item.id) } : state;
    },
    [learningStateFor, planCompleted],
  );

  // Keep the current row in view as the learner steps through a long topic;
  // `nearest` so the tree does not lurch when the row is already visible. In
  // the rail the block has no box, so the scroll waits for the flyout.
  useEffect(() => {
    if (!visible) return;
    const row = listRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    row?.scrollIntoView?.({ block: 'nearest' });
  }, [index, itemId, visible]);

  const done = useMemo(
    () => items.filter((item) => rowState(item).completed).length,
    [items, rowState],
  );
  const trailLabel = trail.join(' › ');
  const unit = items[index]?.pluginId ? 'problem' : 'lesson';

  const open = (target: Item | undefined) => {
    if (!target || target.id === itemId) return;
    // Same carry as the studio pager: the next problem opens on the stage
    // this one is showing, so stepping through a topic stays in rhythm.
    carryCurrentStage(runtime);
    if (stepPlanRunTo(target.id, runtime)) return;
    openProblem(target.id);
  };
  // The label names a place, so the click goes to that place — not to
  // wherever backToBrowse would guess from stale browse state.
  const backToTrail = () => {
    if (context.practicePlanId) {
      requestPlanOpen(context.practicePlanId);
      enterPlans();
    } else if (context.categoryId) {
      enterBrowse(context.trackId, context.categoryId);
    } else {
      backToBrowse();
    }
  };

  return (
    // role="group", not <section>: the sidebar contributes exactly one landmark
    // (the <nav>), and a labelled section would add a region to every problem.
    <div
      role="group"
      className="app-sidebar__context"
      aria-labelledby={headingId}
      data-testid="sidebar-problem-context"
    >
      <div className="app-sidebar__context-head">
        <button
          tabIndex={0}
          type="button"
          data-sidebar-destination
          onClick={backToTrail}
          title={trailLabel ? `Back to ${trailLabel}` : 'Back to browse'}
          aria-label={trailLabel ? `Back to ${trailLabel}` : 'Back to browse'}
          className="app-sidebar__context-trail min-w-0 flex-1 text-start transition-colors"
        >
          <span id={headingId} className="app-sidebar__context-label block truncate">
            {trail.length > 0 ? trail[trail.length - 1] : 'This topic'}
          </span>
          {trail.length > 1 ? (
            <span className="app-sidebar__context-crumb block truncate">
              {trail.slice(0, -1).join(' › ')}
            </span>
          ) : null}
        </button>
        <span
          className="app-sidebar__progress-count shrink-0"
          data-started={done > 0 ? 'true' : undefined}
          aria-label={`${done} of ${items.length} done`}
        >
          {done}/{items.length}
        </span>
        {/* aria-disabled, not disabled: a button that turns disabled under
            keyboard focus drops focus to <body>, and the last step in a
            topic is exactly when that would happen. */}
        <span className="app-sidebar__context-pager shrink-0" role="group" aria-label="Step">
          <button
            tabIndex={0}
            type="button"
            data-sidebar-destination={prev ? 'step' : undefined}
            aria-disabled={!prev}
            onClick={() => open(prev)}
            aria-label={prev ? `Previous ${unit}: ${prev.title}` : `No previous ${unit}`}
            title={prev ? `Previous: ${prev.title}` : undefined}
            className="app-sidebar__context-step"
          >
            <ChevronLeftIcon strokeWidth={2.25} aria-hidden />
          </button>
          <button
            tabIndex={0}
            type="button"
            data-sidebar-destination={next ? 'step' : undefined}
            aria-disabled={!next}
            onClick={() => open(next)}
            aria-label={next ? `Next ${unit}: ${next.title}` : `No next ${unit}`}
            title={next ? `Next: ${next.title}` : undefined}
            className="app-sidebar__context-step"
          >
            <ChevronRightIcon strokeWidth={2.25} aria-hidden />
          </button>
        </span>
      </div>
      {done > 0 ? (
        <span aria-hidden className="app-sidebar__context-meter">
          <Meter
            value={done}
            max={Math.max(items.length, 1)}
            tone="good"
            height={2}
            label="Topic progress"
          />
        </span>
      ) : null}
      <div
        ref={listRef}
        role="group"
        aria-label={trailLabel ? `${trailLabel} ${unit}s` : `${unit}s in this topic`}
        className="app-sidebar__context-list flex flex-col gap-px"
      >
        {items.map((item, position) => {
          const state = rowState(item);
          const lock = catalogLockPresentation(item, lockVerdictFor(item.id), lockHold);
          const current = position === index;
          const difficulty = item.difficulty;
          return (
            <TreeNode key={item.id} depth={0} className="app-sidebar__context-node">
              <button
                tabIndex={0}
                type="button"
                data-sidebar-destination
                onClick={() => open(item)}
                title={difficulty ? `${item.title} · ${difficulty}` : item.title}
                aria-label={`${item.title}${difficulty ? `, ${difficulty}` : ''}${
                  state.completed ? ', done' : state.attempted ? ', started' : ''
                }${lock.ariaSuffix}`}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'app-sidebar__topic flex min-w-0 flex-1 items-center gap-1 text-start transition-colors',
                  current ? ROW_CURRENT : ROW_IDLE,
                )}
              >
                <ItemStatusMark completed={state.completed} attempted={state.attempted} />
                <span className="min-w-0 flex-1 truncate">{item.title}</span>
                {lock.locked ? (
                  <ContentLockChip unlock={lock.unlock} itemKind={item.kind} className="shrink-0" />
                ) : null}
                {/* One tinted letter, not a colour dot: Easy/Hard is the
                    red/green pair colour-blind learners cannot separate, so
                    the letter is the second channel. The row's accessible
                    name carries the full word. */}
                {difficulty ? (
                  <span
                    className="app-sidebar__difficulty shrink-0"
                    style={{ '--sb-difficulty': difficultyTint(difficulty, '') } as CSSProperties}
                    aria-hidden
                  >
                    {difficulty.charAt(0)}
                  </span>
                ) : null}
              </button>
              <ProblemSaveButton itemId={item.id} variant="row" className="self-center" />
            </TreeNode>
          );
        })}
      </div>
    </div>
  );
}
