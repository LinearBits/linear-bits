/**
 * Mirror of Pro saved-review access for the
 * store layer and non-React callers — the layer boundary forbids store code
 * from importing the shell's premium hooks directly, and the plans session
 * generator reads `srsSnapshot()` outside React entirely.
 *
 * The shell-side `useMemorizationEntitlement` (shell/learn/premium) writes the
 * mirror once identity and the release flag resolve; every gated surface mounts it. The
 * mirror defaults to locked so unresolved surfaces fail closed. Public
 * practice does not create review schedules; `canPostReviewGrade` allows the
 * authoritative `POST /api/reviews/grade` only for Pro account sync.
 */
import { useSyncExternalStore } from 'react';

let allowed = false;
const listeners = new Set<() => void>();

export function isMemorizationAllowed(): boolean {
  return allowed;
}

export function setMemorizationAllowed(next: boolean): void {
  if (next === allowed) return;
  allowed = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Reactive read for store-layer hooks (useReviewQueue and friends). */
export function useMemorizationAllowed(): boolean {
  return useSyncExternalStore(subscribe, isMemorizationAllowed, isMemorizationAllowed);
}

export function resetMemorizationGateForTests(): void {
  setMemorizationAllowed(false);
}
