import type { CatalogLockVerdict } from '@/content/catalogLock';
import { completionPercent } from '@/lib/utils/completionPercent';
import { isUnknownCatalogItem } from '@/store/navigation/shareState';

/**
 * Plan steps this viewer cannot complete. Every progress count and every "next
 * step" search goes through this one rule, so the tray, its pill, the detail
 * view and the runner always agree on a plan's total. A step is unreachable
 * when the server marked it locked, when the live catalog gate blocks it, or
 * when the authoritative API catalog has no such item. A catalog that is still
 * the static fallback (or empty) never makes a step unreachable: it cannot
 * prove an id is gone.
 */
export function planUnreachableIds(
  itemIds: readonly string[],
  entries: readonly { readonly itemId: string; readonly locked?: boolean }[] | undefined,
  verdictFor: (itemId: string) => CatalogLockVerdict,
): Set<string> {
  const serverLocked = new Set(
    (entries ?? []).filter((entry) => entry.locked).map((entry) => entry.itemId),
  );
  const out = new Set<string>();
  for (const id of itemIds) {
    const verdict = verdictFor(id);
    if (
      serverLocked.has(id) ||
      verdict.locked ||
      verdict.reason !== undefined ||
      isUnknownCatalogItem(id)
    ) {
      out.add(id);
    }
  }
  return out;
}

/**
 * Next actionable plan item after `fromIndex`, wrapping once through the list.
 *
 * Returns null when nothing is left to do — which is what opens the plan's
 * finish ritual. `unreachable` holds items the learner cannot complete at all
 * (a paywalled or sign-in-locked problem): they can never enter `completed`, so
 * counting them as outstanding parked the run on them forever and made "Plan
 * complete" unreachable for anyone whose plan contained one.
 */
export function nextIncompleteIndex(
  itemIds: readonly string[],
  completed: ReadonlySet<string>,
  fromIndex: number,
  unreachable: ReadonlySet<string> = new Set(),
): number | null {
  const n = itemIds.length;
  if (n === 0) return null;
  for (let step = 1; step <= n; step++) {
    const i = (fromIndex + step) % n;
    const id = itemIds[i];
    if (id !== undefined && !completed.has(id) && !unreachable.has(id)) return i;
  }
  return null;
}

/**
 * First item the learner can open after `fromIndex`, completed or not, wrapping
 * once. Starting a run on a finished plan reopens it from here: null from
 * {@link nextIncompleteIndex} means "nothing left to do", not "nothing to open".
 */
export function nextReachableIndex(
  itemIds: readonly string[],
  fromIndex: number,
  unreachable: ReadonlySet<string> = new Set(),
): number | null {
  const n = itemIds.length;
  for (let step = 1; step <= n; step++) {
    const i = (((fromIndex + step) % n) + n) % n;
    const id = itemIds[i];
    if (id !== undefined && !unreachable.has(id)) return i;
  }
  return null;
}

/** Compact elapsed label for the plan-run finish ritual (e.g. "12m 04s"). */
export function planReachableProgress(
  itemIds: readonly string[],
  completed: ReadonlySet<string>,
  unreachable: ReadonlySet<string> = new Set(),
): { completed: number; total: number; pct: number } {
  let total = 0;
  let done = 0;
  for (const id of itemIds) {
    if (unreachable.has(id)) continue;
    total += 1;
    if (completed.has(id)) done += 1;
  }
  return {
    completed: done,
    total,
    pct: completionPercent(done, total),
  };
}

export function formatPlanRunElapsed(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '0s';
  const totalSec = Math.floor(ms / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m`;
  if (minutes > 0) return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
  return `${seconds}s`;
}
