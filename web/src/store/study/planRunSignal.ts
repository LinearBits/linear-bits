import { useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { onAccountDeparture } from '@/lib/session/accountDeparture';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { createMemoryStore, type SyncStore } from '@/store/createSyncStore';

/**
 * The loaded plan as pagination sees it — membership, completion, and the
 * run's position. Published by PlanProvider so surfaces that cannot reach
 * `usePlan()` (the sidebar, the replay and memory-room dialogs, the pure pager
 * resolvers) still step through the practice set and nothing else.
 */
export interface PlanScopeSignal {
  planId: string | null;
  isFreePractice?: boolean;
  title: string;
  /**
   * Catalog ids, the ones `openProblem` lands on. A plan may store a legacy
   * alias; comparing that against the open item's canonical id let the set
   * leak and a run's step drift from the screen.
   */
  itemIds: readonly string[];
  /** The plan's own ids, index-aligned with `itemIds` — what its ticks key on. */
  planItemIds?: readonly string[];
  /** Done items, as catalog ids. */
  completed: ReadonlySet<string>;
  running: boolean;
  runnerIndex: number;
}

/** The plan's own id for a catalog id in the scope, for `toggleComplete`. */
export function planItemIdFor(scope: PlanScopeSignal, itemId: string): string | null {
  const index = scope.itemIds.indexOf(itemId);
  if (index < 0) return null;
  return (scope.planItemIds ?? scope.itemIds)[index] ?? null;
}

const EMPTY_SCOPE: PlanScopeSignal = {
  planId: null,
  title: '',
  itemIds: [],
  completed: new Set(),
  running: false,
  runnerIndex: 0,
};

interface PlanRunSignalState {
  /**
   * "A plan run is in progress" — published by PlanProvider, read by chrome that
   * sits above the provider (the app sidebar) and must not offer its own
   * catalog paging while PlanRunner owns pagination. Same reason the studio
   * pager hides during a run; the sidebar just cannot reach `usePlan()`.
   */
  readonly store: SyncStore<boolean>;
  readonly scopeStore: SyncStore<PlanScopeSignal>;
  runStepper: ((index: number) => void) | null;
}

const PLAN_RUN_SIGNAL_TOKEN = createRuntimeToken<PlanRunSignalState>('store/study/planRunSignal');

function stateOf(runtime: AppRuntime): PlanRunSignalState {
  return runtime.get(PLAN_RUN_SIGNAL_TOKEN, (rt) => {
    const state: PlanRunSignalState = {
      store: createMemoryStore<boolean>(false),
      scopeStore: createMemoryStore<PlanScopeSignal>(EMPTY_SCOPE),
      runStepper: null,
    };
    const clear = () => {
      state.scopeStore.set(EMPTY_SCOPE);
      state.store.set(false);
    };
    // Surfaces outside the provider (the Memory House) keep reading the scope after
    // it unmounts; a sign-out must not leave the departed account's ticks there.
    onAccountDeparture(rt, clear);
    onAccountStateCleared(clear);
    return state;
  });
}

export function publishPlanRunning(
  running: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  stateOf(runtime).store.set(running);
}

export function publishPlanScope(
  next: PlanScopeSignal | null,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  stateOf(runtime).scopeStore.set(next ?? EMPTY_SCOPE);
}

/** The provider left: keep membership and ticks, drop the run. */
export function settlePlanScope(runtime: AppRuntime = currentAppRuntime()): void {
  const { scopeStore } = stateOf(runtime);
  const scope = scopeStore.get();
  if (scope.running) scopeStore.set({ ...scope, running: false, runnerIndex: 0 });
}

export function readPlanScope(runtime: AppRuntime = currentAppRuntime()): PlanScopeSignal {
  return stateOf(runtime).scopeStore.get();
}

export function usePlanScope(): PlanScopeSignal {
  const runtime = useAppRuntime();
  const { scopeStore } = stateOf(runtime);
  return useSyncExternalStore(scopeStore.subscribe, scopeStore.get, scopeStore.get);
}

/** One slice of the plan scope — re-renders only when that slice changes. */
export function usePlanScopeSelector<S>(
  selector: (scope: PlanScopeSignal) => S,
  isEqual: (a: S, b: S) => boolean = Object.is,
): S {
  const runtime = useAppRuntime();
  return stateOf(runtime).scopeStore.useSelector(selector, isEqual);
}

/** PlanProvider registers its `goToItem`; null when the provider leaves. */
export function registerPlanRunStepper(
  step: ((index: number) => void) | null,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  stateOf(runtime).runStepper = step;
}

/**
 * Move a running plan to `itemId` instead of opening it beside the run.
 * PlanRunner's sync then opens it (or raises the lock wall), so the runner
 * bar, the pager and every dialog stay on the same step. False when no run
 * holds the item — the caller opens it the ordinary way.
 */
export function stepPlanRunTo(itemId: string, runtime: AppRuntime = currentAppRuntime()): boolean {
  const state = stateOf(runtime);
  const scope = state.scopeStore.get();
  if (!scope.running || !state.runStepper) return false;
  const index = scope.itemIds.indexOf(itemId);
  if (index < 0) return false;
  state.runStepper(index);
  return true;
}

/** Test hook — resets the store on the given runtime. */
export function resetPlanRunningForTests(runtime: AppRuntime = currentAppRuntime()): void {
  const state = stateOf(runtime);
  state.store.set(false);
  state.scopeStore.set(EMPTY_SCOPE);
  state.runStepper = null;
}
