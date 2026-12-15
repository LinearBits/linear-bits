import { definePlugin, type ProblemPlugin } from '@linear-anim/runtime';
import { loadAlternativeSimulator } from './alternativeSimulators';
import { splitAlternativeAnimationId } from './imported/prepAlternativeIds';
import { curatedPluginLoaders } from './publicCurated.generated';

/** An alternate solution's replay of a curated problem: its examples, the alternate's walk. */
async function loadAlternative(
  problemId: string,
  approachId: string,
  id: string,
): Promise<ProblemPlugin<any, any>> {
  const [owner, alt] = await Promise.all([
    curatedPluginLoaders[problemId]!(),
    loadAlternativeSimulator(problemId, approachId),
  ]);
  if (!alt) return owner;
  return definePlugin<any, any>({
    meta: { ...owner.meta, id },
    inputs: alt.inputs ?? owner.inputs,
    record: alt.record,
    View: alt.View,
    ...(alt.Inspector ? { Inspector: alt.Inspector } : {}),
    verdict: alt.verdict ?? owner.verdict,
  });
}

export function loadPublicCuratedAnimation(
  id: string,
): Promise<ProblemPlugin<any, any>> | undefined {
  const alternative = splitAlternativeAnimationId(id);
    if (alternative && curatedPluginLoaders[alternative.problemId]) {
      return loadAlternative(alternative.problemId, alternative.approachId, id);
    }
    return curatedPluginLoaders[id]?.();
  }
