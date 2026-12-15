import type { ProblemPlugin } from '@linear-anim/runtime';
import { loadAlternativeSimulator } from './alternativeSimulators';
import { ALTERNATIVE_APPROACHES } from './imported/alternativeApproaches';
import { makeAlternativePlugin } from './imported/alternativePlugin';
import { splitAlternativeAnimationId } from './imported/prepAlternativeIds';

/**
 * Authoring build: an alternate solution's replay for a curated problem, with
 * that approach's code in every port. `owners` is the curated set with its
 * language ports attached (the public build goes through `publicCurated.ts`).
 */
export async function loadCuratedAlternative(
  id: string,
  owners: readonly ProblemPlugin<any, any>[],
): Promise<ProblemPlugin<any, any> | undefined> {
  const split = splitAlternativeAnimationId(id);
  const owner = split ? owners.find((plugin) => plugin.meta.id === split.problemId) : undefined;
  const approach = split
    ? ALTERNATIVE_APPROACHES[split.problemId]?.find((entry) => entry.id === split.approachId)
    : undefined;
  if (!split || !owner || !approach) return undefined;
  const alt = await loadAlternativeSimulator(split.problemId, split.approachId);
  return alt ? makeAlternativePlugin(owner.meta, approach, alt, owner) : undefined;
}
