/**
 * "The server's copy of this learner's history has landed at least once."
 *
 * The stores seed synchronously from localStorage and fill in from the server a
 * round trip later, so between those two moments a learner with years of history
 * looks exactly like a learner with none. Anything that decides something
 * irreversible from emptiness — the first-run walkthrough burns a one-shot flag —
 * has to wait for this, not merely for auth to resolve.
 *
 * A module-level singleton for the same reason the sync engines are: it is set
 * from the hydrate orchestrator, which is not a component, and read from wherever
 * the question comes up.
 */

import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

interface LearningHydrationState {
  hydratedUserId: string | null;
  readonly listeners: Set<() => void>;
}

const LEARNING_HYDRATION_TOKEN = createRuntimeToken<LearningHydrationState>(
  'store/sync/learningHydration',
);

function stateOf(runtime: AppRuntime): LearningHydrationState {
  return runtime.get(LEARNING_HYDRATION_TOKEN, (rt) => {
    const state: LearningHydrationState = {
      hydratedUserId: null,
      listeners: new Set(),
    };
    rt.onAccountReset(() => {
      if (state.hydratedUserId === null) return;
      state.hydratedUserId = null;
      for (const listener of [...state.listeners]) listener();
    });
    return state;
  });
}

/** Records that the first-paint history stores finished pulling for `userId`. */
export function markLearningHydrated(userId: string | null, runtime: AppRuntime): void {
  const state = stateOf(runtime);
  if (state.hydratedUserId === userId) return;
  state.hydratedUserId = userId;
  for (const listener of [...state.listeners]) listener();
}

/** Sign-out, account switch, or a failed pull: the mark no longer vouches for anyone. */
export function clearLearningHydration(runtime: AppRuntime): void {
  markLearningHydrated(null, runtime);
}

/** Non-reactive snapshot: the account whose server state has landed, or null. */
function learningHydratedFor(runtime: AppRuntime): string | null {
  return stateOf(runtime).hydratedUserId;
}

function subscribe(runtime: AppRuntime, listener: () => void): () => void {
  const state = stateOf(runtime);
  state.listeners.add(listener);
  return () => {
    state.listeners.delete(listener);
  };
}

export function useLearningHydratedFor(): string | null {
  const runtime = useAppRuntime();
  const subscribeFn = useCallback(
    (listener: () => void) => subscribe(runtime, listener),
    [runtime],
  );
  const getSnapshot = useCallback(() => learningHydratedFor(runtime), [runtime]);
  return useSyncExternalStore(subscribeFn, getSnapshot, getSnapshot);
}
