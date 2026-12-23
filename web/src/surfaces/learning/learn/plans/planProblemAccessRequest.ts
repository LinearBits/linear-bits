import { useCallback, useSyncExternalStore } from 'react';
import type { CatalogLockReason } from '@/content/catalogLock';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { onAccountDeparture } from '@/lib/session/accountDeparture';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

export interface PlanProblemAccessRequest {
  itemId: string;
  /**
   * The clicking surface's read of the lock, kept because it keys the dedupe —
   * NOT the ask that gets rendered. {@link PlanProblemAccessDialogHost}
   * re-resolves the verdict and the wallet when the request lands, so a caller
   * that guesses 'plan' for a learner holding tokens still gets the spend
   * offered rather than a subscription.
   */
  reason: CatalogLockReason;
}

interface PlanProblemAccessStore {
  current: PlanProblemAccessRequest | null;
  listeners: Set<() => void>;
}

const PLAN_PROBLEM_ACCESS_TOKEN = createRuntimeToken<PlanProblemAccessStore>(
  'learning/planProblemAccessRequest',
);

function accessStore(runtime: AppRuntime): PlanProblemAccessStore {
  return runtime.get(PLAN_PROBLEM_ACCESS_TOKEN, (rt) => {
    const store: PlanProblemAccessStore = { current: null, listeners: new Set() };
    onAccountDeparture(rt, () => {
      store.current = null;
      emit(store);
    });
    return store;
  });
}

function emit(store: PlanProblemAccessStore): void {
  for (const listener of [...store.listeners]) listener();
}

export function requestPlanProblemAccess(
  itemId: string,
  reason: CatalogLockReason,
  runtime: AppRuntime,
): void {
  const clean = itemId.trim();
  if (!clean) return;
  const store = accessStore(runtime);
  if (store.current?.itemId === clean && store.current.reason === reason) return;
  store.current = { itemId: clean, reason };
  emit(store);
}

export function dismissPlanProblemAccess(runtime: AppRuntime): void {
  const store = accessStore(runtime);
  if (store.current === null) return;
  store.current = null;
  emit(store);
}

function subscribe(store: PlanProblemAccessStore, listener: () => void): () => void {
  store.listeners.add(listener);
  return () => store.listeners.delete(listener);
}

export function usePlanProblemAccessRequest(): PlanProblemAccessRequest | null {
  const runtime = useAppRuntime();
  const store = accessStore(runtime);
  const sub = useCallback((listener: () => void) => subscribe(store, listener), [store]);
  const getSnapshot = useCallback(() => store.current, [store]);
  return useSyncExternalStore(sub, getSnapshot, getSnapshot);
}

export function resetPlanProblemAccessForTests(runtime: AppRuntime): void {
  const store = accessStore(runtime);
  store.current = null;
  store.listeners.clear();
}
