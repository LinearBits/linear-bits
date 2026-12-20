import { createContext, useContext } from 'react';
import type { PrepPlan } from '../data/prepPlansApi';
import type { PlansRepository } from '../data/planRepository';

/**
 * Context object lives in its own module so Vite HMR can re-evaluate
 * `PlanContext.tsx` (provider logic) without minting a second `createContext`
 * identity. When provider + hook share a recreated context, `usePlan` sees null
 * even though the tree still shows a `PlanProvider` ancestor.
 */
export interface PlanBuilderApi {
  /** The plan currently loaded in the builder/runner, or null. */
  activePlan: PrepPlan | null;
  /** Ordered item ids in the active plan. */
  itemIds: string[];
  /** Set of item ids marked as completed. */
  completed: Set<string>;
  /** Count of plan items currently marked complete. */
  completedCount: number;
  /** True while a plan is loaded and the tray is visible. */
  isBuilding: boolean;
  /** True while the step-through runner is active. */
  isRunning: boolean;
  /** Current index in the runner (0-based). */
  runnerIndex: number;
  /**
   * Wall-clock ms when the current run started (`startRun` / `resumeRun`).
   * Null when not running. Used by the finish ritual for an elapsed summary.
   */
  runStartedAt: number | null;
  /** Storage backing the plans feature — cloud when entitled, guest-local otherwise. */
  repo: PlansRepository;

  /** Load a plan from the repository and enter building mode. Resolves to the plan. */
  loadPlan: (planId: string) => Promise<PrepPlan | null>;
  /**
   * Unload the active plan (exit building/running). `deleted` drops its queued
   * completion instead of flushing it to a plan that no longer exists.
   */
  closePlan: (opts?: { deleted?: boolean }) => void;

  /** Toggle the completed state of an item. */
  toggleComplete: (itemId: string) => void;

  /** Manually trigger a save to the repository (also auto-debounced on change). */
  save: () => Promise<void>;
  /** Whether a save is in flight. */
  saving: boolean;

  /** Enter run mode at a specific index (default 0). */
  startRun: (index?: number, planId?: string, itemCount?: number) => void;
  /**
   * Enter run mode at the persisted position for the plan (falls back to the
   * start). A stored index of `count` means the finish ritual ended the run,
   * so resume starts over. Stopping on the last problem reopens it.
   * Pass the plan when it was just awaited from `loadPlan` — state hasn't
   * committed yet. When `canOpen` is supplied, skip inaccessible items while
   * keeping the saved position as the starting point. Returns the index opened.
   */
  resumeRun: (plan?: PrepPlan, canOpen?: (itemId: string) => boolean) => number;
  /** Exit run mode. `finished` stores the past-the-end index the ritual uses. */
  stopRun: (finished?: boolean) => void;
  /** Go to next item in runner. */
  nextItem: () => void;
  /** Go to previous item in runner. */
  prevItem: () => void;
  /** Go to a specific item in runner, clamped to the active plan. */
  goToItem: (index: number) => void;
}

export const PlanContext = createContext<PlanBuilderApi | null>(null);

/**
 * The imperative half of {@link PlanBuilderApi}. Every function keeps one
 * identity for the provider's whole life (ref-backed forwarders), so a consumer
 * that only calls into the plan never re-renders for a state flip, and a
 * callback built on `loadPlan`/`closePlan` stays stable across saves.
 */
export type PlanActions = Pick<
  PlanBuilderApi,
  | 'loadPlan'
  | 'closePlan'
  | 'toggleComplete'
  | 'save'
  | 'startRun'
  | 'resumeRun'
  | 'stopRun'
  | 'nextItem'
  | 'prevItem'
  | 'goToItem'
>;

export const PlanActionsContext = createContext<PlanActions | null>(null);

/**
 * Just the run/navigation slice — what the workspace chrome reads to page a
 * run. Completion toggles, saves and re-exposed plans do not republish it.
 */
export type PlanRunState = Pick<
  PlanBuilderApi,
  'isBuilding' | 'isRunning' | 'itemIds' | 'runnerIndex'
>;

export const PlanRunStateContext = createContext<PlanRunState | null>(null);

export function usePlan(): PlanBuilderApi {
  const ctx = useContext(PlanContext);
  if (!ctx) throw new Error('usePlan must be used within a PlanProvider');
  return ctx;
}

export const useOptionalPlan = (): PlanBuilderApi | null => useContext(PlanContext);

/** Stable plan actions only — never re-renders the caller for a state flip. */
export function usePlanActions(): PlanActions {
  const ctx = useContext(PlanActionsContext);
  if (!ctx) throw new Error('usePlanActions must be used within a PlanProvider');
  return ctx;
}

/** The run/navigation slice only — untouched by toggles, saves and re-exposes. */
export function usePlanRunState(): PlanRunState {
  const ctx = useContext(PlanRunStateContext);
  if (!ctx) throw new Error('usePlanRunState must be used within a PlanProvider');
  return ctx;
}
