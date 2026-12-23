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
import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';

interface MemorizationGateState {
  allowed: boolean;
  readonly listeners: Set<() => void>;
}

const MEMORIZATION_GATE_TOKEN = createRuntimeToken<MemorizationGateState>(
  'store/study/memorizationGate',
);

function stateOf(runtime: AppRuntime): MemorizationGateState {
  return runtime.get(MEMORIZATION_GATE_TOKEN, (rt) => {
    const state: MemorizationGateState = { allowed: false, listeners: new Set() };
    const reset = () => {
      if (!state.allowed) return;
      state.allowed = false;
      for (const listener of [...state.listeners]) listener();
    };
    rt.onAccountReset(reset);
    onAccountStateCleared(reset);
    return state;
  });
}

export function isMemorizationAllowed(runtime: AppRuntime = currentAppRuntime()): boolean {
  return stateOf(runtime).allowed;
}

export function setMemorizationAllowed(
  next: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = stateOf(runtime);
  if (next === state.allowed) return;
  state.allowed = next;
  for (const listener of [...state.listeners]) listener();
}

function subscribe(runtime: AppRuntime, listener: () => void): () => void {
  const state = stateOf(runtime);
  state.listeners.add(listener);
  return () => {
    state.listeners.delete(listener);
  };
}

/** Reactive read for store-layer hooks (useReviewQueue and friends). */
export function useMemorizationAllowed(): boolean {
  const runtime = useAppRuntime();
  const subscribeRt = useCallback(
    (listener: () => void) => subscribe(runtime, listener),
    [runtime],
  );
  const readRt = useCallback(() => isMemorizationAllowed(runtime), [runtime]);
  return useSyncExternalStore(subscribeRt, readRt, readRt);
}

export function resetMemorizationGateForTests(runtime: AppRuntime = currentAppRuntime()): void {
  setMemorizationAllowed(false, runtime);
}
