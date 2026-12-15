import removed from './removedIllustrations.json';
import reviewed from './reviewedProblemIllustrations.json';
import { SCENE_BOOK_PROBLEM_ALIASES } from './sceneBookProblemAliases';

const removedFrontProblemIds = new Set<string>([
  ...removed.frontProblemIds,
  ...reviewed.frontProblemIds,
]);
const removedSampleKeys = new Set(
  removed.samples.map(({ problemId, sceneId }) => problemId + ':' + sceneId),
);

export function hasFrontIllustration(problemId: string): boolean {
  return !removedFrontProblemIds.has(SCENE_BOOK_PROBLEM_ALIASES[problemId] ?? problemId);
}

export function isRemovedSceneSample(problemId: string, sceneId: string): boolean {
  return removedSampleKeys.has(
    (SCENE_BOOK_PROBLEM_ALIASES[problemId] ?? problemId) + ':' + sceneId,
  );
}
