/**
 * Which catalog problems the team has reviewed and verified, from the public
 * `/api/problem-verifications` mirror. The fetch lives one layer up in
 * `src/shell/config/loadProblemVerifications.ts` (`lib` cannot import the
 * platform client), so this module only holds the map, the pure operations on
 * it, and the subscription React reads through {@link useProblemVerifiedAt}.
 */
import { useSyncExternalStore } from 'react';

export type ProblemVerificationMark = Readonly<{ itemId: string; verifiedAt: string }>;

let verifiedAtByItem = new Map<string, string>();
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** ISO date the problem was last verified, or null when it is not verified. */
export function problemVerifiedAt(itemId: string): string | null {
  return verifiedAtByItem.get(itemId) ?? null;
}

/**
 * Staff writes made in this tab. The mirror is proxy-cached, so a fetch that
 * lands after a write can predate it; these win until the page reloads.
 */
const localWrites = new Map<string, string | null>();

function applyLocalWrites(map: Map<string, string>): Map<string, string> {
  for (const [itemId, verifiedAt] of localWrites) {
    if (verifiedAt) map.set(itemId, verifiedAt);
    else map.delete(itemId);
  }
  return map;
}

/** Replace the whole map with the public mirror's rows. */
export function setProblemVerifications(rows: readonly ProblemVerificationMark[]): void {
  const next = new Map<string, string>();
  for (const row of rows) {
    if (typeof row?.itemId === 'string' && typeof row.verifiedAt === 'string') {
      next.set(row.itemId, row.verifiedAt);
    }
  }
  verifiedAtByItem = applyLocalWrites(next);
  notify();
}

/** Apply one staff write locally, so the badge moves before the mirror's cache expires. */
export function setProblemVerification(itemId: string, verifiedAt: string | null): void {
  localWrites.set(itemId, verifiedAt);
  verifiedAtByItem = applyLocalWrites(new Map(verifiedAtByItem));
  notify();
}

export function useProblemVerifiedAt(itemId: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => problemVerifiedAt(itemId),
    () => null,
  );
}

/** Re-seed the map directly, bypassing the network. Test utility. */
export function resetProblemVerificationsForTests(rows?: readonly ProblemVerificationMark[]): void {
  localWrites.clear();
  setProblemVerifications(rows ?? []);
}
