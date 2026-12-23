/**
 * Which catalog problems the team has reviewed and verified, from the public
 * `/api/problem-verifications` mirror. The fetch lives one layer up in
 * `src/shell/config/loadProblemVerifications.ts` (`lib` cannot import the
 * platform client), so this module only holds the map on `AppRuntime`, the pure
 * operations on it, and the subscription React reads through
 * {@link useProblemVerifiedAt}.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

export type ProblemVerificationMark = Readonly<{ itemId: string; verifiedAt: string }>;

interface ProblemVerificationState {
  verifiedAtByItem: Map<string, string>;
  /**
   * Staff writes made in this tab. The mirror is proxy-cached, so a fetch that
   * lands after a write can predate it; these win until the page reloads.
   */
  localWrites: Map<string, string | null>;
  listeners: Set<() => void>;
}

const PROBLEM_VERIFICATION_TOKEN = createRuntimeToken<ProblemVerificationState>(
  'lib/problem/problemVerificationStore',
);

function verificationState(runtime: AppRuntime): ProblemVerificationState {
  return runtime.get(PROBLEM_VERIFICATION_TOKEN, () => ({
    verifiedAtByItem: new Map(),
    localWrites: new Map(),
    listeners: new Set(),
  }));
}

function notify(state: ProblemVerificationState): void {
  for (const listener of [...state.listeners]) listener();
}

/** ISO date the problem was last verified, or null when it is not verified. */
export function problemVerifiedAt(
  itemId: string,
  runtime: AppRuntime = currentAppRuntime(),
): string | null {
  return verificationState(runtime).verifiedAtByItem.get(itemId) ?? null;
}

function applyLocalWrites(
  localWrites: Map<string, string | null>,
  map: Map<string, string>,
): Map<string, string> {
  for (const [itemId, verifiedAt] of localWrites) {
    if (verifiedAt) map.set(itemId, verifiedAt);
    else map.delete(itemId);
  }
  return map;
}

/** Replace the whole map with the public mirror's rows. */
export function setProblemVerifications(
  rows: readonly ProblemVerificationMark[],
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = verificationState(runtime);
  const next = new Map<string, string>();
  for (const row of rows) {
    if (typeof row?.itemId === 'string' && typeof row.verifiedAt === 'string') {
      next.set(row.itemId, row.verifiedAt);
    }
  }
  state.verifiedAtByItem = applyLocalWrites(state.localWrites, next);
  notify(state);
}

/** Apply one staff write locally, so the badge moves before the mirror's cache expires. */
export function setProblemVerification(
  itemId: string,
  verifiedAt: string | null,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = verificationState(runtime);
  state.localWrites.set(itemId, verifiedAt);
  state.verifiedAtByItem = applyLocalWrites(state.localWrites, new Map(state.verifiedAtByItem));
  notify(state);
}

export function useProblemVerifiedAt(itemId: string): string | null {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => {
      const state = verificationState(runtime);
      state.listeners.add(listener);
      return () => {
        state.listeners.delete(listener);
      };
    },
    [runtime],
  );
  const getSnapshot = useCallback(() => problemVerifiedAt(itemId, runtime), [itemId, runtime]);
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

/** Re-seed the map directly, bypassing the network. Test utility. */
export function resetProblemVerificationsForTests(
  rows?: readonly ProblemVerificationMark[],
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = verificationState(runtime);
  state.localWrites.clear();
  setProblemVerifications(rows ?? [], runtime);
}
