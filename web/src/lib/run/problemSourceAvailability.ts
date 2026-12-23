import { canonicalItemId } from '@/lib/content/itemAliases';
import { PACK_PROBLEM_SUMMARY } from '@/lib/_generated/catalogBoot';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { hasOwn } from '@/lib/runtime/hasOwn';

export type ProblemSourceAvailability = 'unknown' | 'available' | 'unavailable';

interface ProblemSourceAvailabilityState {
  availability: Map<string, boolean>;
  pending: Map<string, Promise<boolean>>;
}

const PROBLEM_SOURCE_AVAILABILITY_TOKEN = createRuntimeToken<ProblemSourceAvailabilityState>(
  'lib/run/problemSourceAvailability',
);

function availabilityState(runtime: AppRuntime): ProblemSourceAvailabilityState {
  return runtime.get(PROBLEM_SOURCE_AVAILABILITY_TOKEN, () => ({
    availability: new Map(),
    pending: new Map(),
  }));
}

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

export function getProblemSourceAvailability(
  problemId: string,
  runtime?: AppRuntime,
): ProblemSourceAvailability {
  const id = problemId.trim();
  if (hasOwn(PACK_PROBLEM_SUMMARY, id)) return 'available';
  if (!id || !runtime) return 'unknown';
  const { availability } = availabilityState(runtime);
  if (!availability.has(id)) return 'unknown';
  return availability.get(id) ? 'available' : 'unavailable';
}

export function resolveProblemSourceAvailability(
  problemId: string,
  runtime?: AppRuntime,
): Promise<boolean> {
  const id = problemId.trim();
  if (!id) return Promise.resolve(false);
  if (hasOwn(PACK_PROBLEM_SUMMARY, id)) return Promise.resolve(true);
  if (!runtime) {
    return import('./verifiedLanguages')
      .then(({ hasRunnerVerifiedProblemSource }) => hasRunnerVerifiedProblemSource(id))
      .catch(() => false);
  }
  const state = availabilityState(runtime);
  const cached = state.availability.get(id);
  if (cached !== undefined) return Promise.resolve(cached);
  const active = state.pending.get(id);
  if (active) return active;

  const request = import('./verifiedLanguages')
    .then(async ({ hasRunnerVerifiedProblemSource, runnerVariantSupportLoaded }) => {
      const available = await hasRunnerVerifiedProblemSource(id);
      const confirmed =
        typeof runnerVariantSupportLoaded !== 'function' || runnerVariantSupportLoaded(id);
      if (confirmed) state.availability.set(id, available);
      state.pending.delete(id);
      return available;
    })
    .catch(() => {
      state.pending.delete(id);
      return false;
    });
  state.pending.set(id, request);
  return request;
}

export function prefetchProblemSourceAvailability(problemId: string, runtime?: AppRuntime): void {
  void resolveProblemSourceAvailability(problemId, runtime);
}

export function resetProblemSourceAvailabilityForTests(runtime?: AppRuntime): void {
  if (!runtime) return;
  const state = availabilityState(runtime);
  state.availability.clear();
  state.pending.clear();
}
