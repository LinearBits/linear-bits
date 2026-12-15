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

import { useSyncExternalStore } from 'react';

let hydratedUserId: string | null = null;
const listeners = new Set<() => void>();

/** Records that the first-paint history stores finished pulling for `userId`. */
export function markLearningHydrated(userId: string | null): void {
  if (hydratedUserId === userId) return;
  hydratedUserId = userId;
  for (const listener of listeners) listener();
}

/** Sign-out, account switch, or a failed pull: the mark no longer vouches for anyone. */
export function clearLearningHydration(): void {
  markLearningHydrated(null);
}

/** Non-reactive snapshot: the account whose server state has landed, or null. */
function learningHydratedFor(): string | null {
  return hydratedUserId;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useLearningHydratedFor(): string | null {
  return useSyncExternalStore(subscribe, learningHydratedFor, learningHydratedFor);
}
