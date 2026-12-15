import { hasFrontIllustration, isRemovedSceneSample } from '@/content/removedIllustrations';

/** Scene votes are `{problemId}:{sceneId}`. Neither side may contain a colon. */

export function sceneContentReactionEntityId(problemId: string, sceneId: string): string | null {
  const problem = problemId.trim();
  const scene = sceneId.trim();
  if (!problem || !scene || problem.includes(':') || scene.includes(':') || problem.includes('/')) {
    return null;
  }
  if (
    scene === 'front-scene' ? !hasFrontIllustration(problem) : isRemovedSceneSample(problem, scene)
  ) {
    return null;
  }
  const entityId = `${problem}:${scene}`;
  return entityId.length <= 200 ? entityId : null;
}

export function parseSceneContentReactionEntityId(
  entityId: string,
): { problemId: string; sceneId: string } | null {
  const colon = entityId.indexOf(':');
  if (colon <= 0 || entityId.indexOf(':', colon + 1) !== -1) return null;
  const problemId = entityId.slice(0, colon);
  const sceneId = entityId.slice(colon + 1);
  if (!problemId || !sceneId) return null;
  return { problemId, sceneId };
}
