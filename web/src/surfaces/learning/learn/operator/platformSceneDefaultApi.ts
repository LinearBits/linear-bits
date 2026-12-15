import { platformAuthRequest, platformFetchStatus } from '@linearbits/shared/api/client';
import { FRONT_SCENE_ID } from '@/store/persistence/scenePreferences';

type AdminScene = {
  id: string;
  published: boolean;
  displayVersion: number;
};

type AdminSceneProblem = {
  problemId: string;
  frontSceneDisplayVersion: number;
  scenes: AdminScene[];
};

type AdminSceneCatalog = { problems: AdminSceneProblem[] };

export async function readPlatformSceneDefaultVersion(
  problemId: string,
  sceneId: string,
  frontAvailable: boolean,
): Promise<number> {
  const response = await platformFetchStatus<AdminSceneCatalog>('/api/admin/memory-scenes');
  if (!response.ok) throw new Error(response.error);
  const problem = response.data.problems?.find((row) => row.problemId === problemId);
  if (!problem) throw new Error('This illustration is not in the admin scene catalog.');
  if (sceneId === FRONT_SCENE_ID) {
    if (!frontAvailable || !Number.isSafeInteger(problem.frontSceneDisplayVersion)) {
      throw new Error('The front illustration cannot be set as the platform default yet.');
    }
    return problem.frontSceneDisplayVersion;
  }
  const scene = problem.scenes?.find((row) => row.id === sceneId);
  if (!scene?.published) throw new Error('Only a published illustration can be the default.');
  if (!Number.isSafeInteger(scene.displayVersion) || scene.displayVersion < 0) {
    throw new Error('The illustration version is unavailable. Reload and try again.');
  }
  return scene.displayVersion;
}

export function setPlatformSceneDefault(
  problemId: string,
  sceneId: string,
  expectedVersion: number,
) {
  return platformAuthRequest(
    `/api/admin/memory-scenes/${encodeURIComponent(problemId)}/${encodeURIComponent(sceneId)}/set-default`,
    { method: 'POST', body: JSON.stringify({ expectedVersion }) },
  );
}
