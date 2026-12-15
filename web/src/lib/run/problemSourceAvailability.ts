import { canonicalItemId } from '@/lib/content/itemAliases';
import { PACK_PROBLEM_SUMMARY } from '@/lib/_generated/catalogBoot';
import { hasOwn } from '@/lib/runtime/hasOwn';

export type ProblemSourceAvailability = 'unknown' | 'available' | 'unavailable';

const availability = new Map<string, boolean>();
const pending = new Map<string, Promise<boolean>>();

/**
 * Runner-support lookup key for a catalog problem.
 *
 * The generated table is keyed by the curated catalog item id (`dijkstra`,
 * `valid-palindrome-core`). Imported twins still carry a different `pluginId`
 * (`imp-6-find-shortest-path-with-dijkstra-s`, `prep-strings-is-palindrome`),
 * which is the `/api/content/problems/{id}` key — not the runner row.
 */
export function problemSourceLookupId(item: { id: string; pluginId?: string }): string {
  return canonicalItemId(item.pluginId?.trim() || item.id.trim());
}

export function getProblemSourceAvailability(problemId: string): ProblemSourceAvailability {
  const id = problemId.trim();
  if (hasOwn(PACK_PROBLEM_SUMMARY, id)) return 'available';
  if (!id || !availability.has(id)) return 'unknown';
  return availability.get(id) ? 'available' : 'unavailable';
}

export function resolveProblemSourceAvailability(problemId: string): Promise<boolean> {
  const id = problemId.trim();
  if (!id) return Promise.resolve(false);
  if (hasOwn(PACK_PROBLEM_SUMMARY, id)) return Promise.resolve(true);
  const cached = availability.get(id);
  if (cached !== undefined) return Promise.resolve(cached);
  const active = pending.get(id);
  if (active) return active;

  const request = import('./verifiedLanguages')
    .then(async ({ hasRunnerVerifiedProblemSource, runnerVariantSupportLoaded }) => {
      const available = await hasRunnerVerifiedProblemSource(id);
      const confirmed =
        typeof runnerVariantSupportLoaded !== 'function' || runnerVariantSupportLoaded(id);
      if (confirmed) availability.set(id, available);
      pending.delete(id);
      return available;
    })
    .catch(() => {
      pending.delete(id);
      return false;
    });
  pending.set(id, request);
  return request;
}

export function prefetchProblemSourceAvailability(problemId: string): void {
  void resolveProblemSourceAvailability(problemId);
}

export function resetProblemSourceAvailabilityForTests(): void {
  availability.clear();
  pending.clear();
}
