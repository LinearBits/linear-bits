import {
  platformAuthRequest,
  platformFetchStatus,
  type FetchResult,
} from '@linearbits/shared/api/client';

export type AdminMemoryScene = {
  id: string;
  title: string;
  trigger: string;
  story: string;
  artKind: 'image' | 'drawn';
  imageUrl?: string;
  motifIds: string[];
  source: 'embedded' | 'admin_created';
  customized: boolean;
  version: number;
  updatedAt?: string;
  updatedBy?: string;
  /** Whether learners see this scene. False once unpublished, or for a draft. */
  published: boolean;
  /** When and by whom the scene was unpublished (the server's retirement row). */
  deletedAt?: string;
  deletedBy?: string;
  /** Position within the admin display-order table; null until one exists. */
  sortOrder: number | null;
  /** Whether this scene is the one shown first for its problem. */
  isDefault: boolean;
  /** CAS version for the display-order row — separate from `version` (the
   *  scene's own content version). 0 means no display row exists yet. */
  displayVersion: number;
};

export type AdminMemorySceneProblem = {
  topicId: string;
  topicTitle: string;
  problemId: string;
  problemTitle: string;
  /** CAS version of the front illustration's display row; zero until first save. */
  frontSceneDisplayVersion?: number;
  activeCount: number;
  totalCount: number;
  scenes: AdminMemoryScene[];
};

/** Artwork uploaded from this console, stored and served by the API. */
export type AdminMemorySceneUpload = {
  /** Root-relative API path; resolve it with `resolveSceneImageSrc` to display. */
  src: string;
  label: string;
  mime: string;
  width: number;
  height: number;
  bytes: number;
  createdAt: string;
  createdBy?: string;
};

export type AdminMemorySceneCatalog = {
  problems: AdminMemorySceneProblem[];
  /** Developer-published artwork exported with the Scene Book. */
  assets: Array<{ src: string; label: string }>;
  /** Newest-first artwork uploaded from the console. */
  uploads: AdminMemorySceneUpload[];
  totals: {
    problems: number;
    active: number;
    deleted: number;
  };
};

export type AdminMemorySceneWrite = {
  title: string;
  trigger: string;
  story: string;
  artSrc: string;
  motifIds: string[];
  reason: string;
};

export async function fetchAdminMemoryScenes(): Promise<AdminMemorySceneCatalog> {
  const res = await platformFetchStatus<AdminMemorySceneCatalog>('/api/admin/memory-scenes');
  if (!res.ok) throw new Error(res.error);
  const problems = Array.isArray(res.data.problems) ? res.data.problems : [];
  return {
    problems: problems.map((problem) => ({
      ...problem,
      scenes: Array.isArray(problem.scenes) ? problem.scenes : [],
    })),
    assets: Array.isArray(res.data.assets) ? res.data.assets : [],
    uploads: Array.isArray(res.data.uploads) ? res.data.uploads : [],
    totals: res.data.totals ?? { problems: 0, active: 0, deleted: 0 },
  };
}

/** `publish: false` saves the new scene as an unpublished draft. */
export function createAdminMemoryScene(
  problemId: string,
  input: AdminMemorySceneWrite & { id: string; publish: boolean },
) {
  return platformAuthRequest<{ ok: boolean; version: number; published?: boolean }>(
    `/api/admin/memory-scenes/${encodeURIComponent(problemId)}`,
    { method: 'POST', body: JSON.stringify(input) },
  );
}

export function updateAdminMemoryScene(
  problemId: string,
  sceneId: string,
  input: AdminMemorySceneWrite & { expectedVersion: number },
) {
  return platformAuthRequest<{ ok: boolean; version: number }>(
    `/api/admin/memory-scenes/${encodeURIComponent(problemId)}/${encodeURIComponent(sceneId)}`,
    { method: 'PATCH', body: JSON.stringify(input) },
  );
}

type SceneStatusResult = { ok: boolean; changed: boolean; published: boolean };

/**
 * Take a scene off every learner surface. Reversible: the scene, its artwork
 * and its history stay here, and `publishAdminMemoryScene` brings it back.
 */
export function unpublishAdminMemoryScene(problemId: string, sceneId: string, reason = '') {
  return platformAuthRequest<SceneStatusResult>(
    `/api/admin/memory-scenes/${encodeURIComponent(problemId)}/${encodeURIComponent(sceneId)}/unpublish`,
    { method: 'POST', body: JSON.stringify({ reason: reason.trim() }) },
  );
}

/** Put an unpublished scene or a draft in front of learners. */
export function publishAdminMemoryScene(problemId: string, sceneId: string, reason = '') {
  return platformAuthRequest<SceneStatusResult>(
    `/api/admin/memory-scenes/${encodeURIComponent(problemId)}/${encodeURIComponent(sceneId)}/publish`,
    { method: 'POST', body: JSON.stringify({ reason: reason.trim() }) },
  );
}

/**
 * Store one image and get back the `src` a scene write can reference. The
 * body is the raw file; the server content-hashes it, so uploading the same
 * bytes twice returns the same image.
 */
export function uploadAdminMemorySceneImage(image: Blob, name: string) {
  const query = name.trim() ? `?name=${encodeURIComponent(name.trim())}` : '';
  return platformAuthRequest<{ image: AdminMemorySceneUpload }>(
    `/api/admin/memory-scene-images${query}`,
    { method: 'POST', body: image, headers: { 'Content-Type': image.type } },
  );
}

async function problemResult(
  pending: Promise<FetchResult<AdminMemorySceneProblem>>,
): Promise<FetchResult<AdminMemorySceneProblem>> {
  const result = await pending;
  if (!result.ok) return result;
  const scenes = Array.isArray(result.data.scenes) ? result.data.scenes : [];
  return { ...result, data: { ...result.data, scenes } };
}

/**
 * Every currently-active scene for the problem must be submitted, in the
 * desired order, each with its current `displayVersion` — a partial
 * submission is rejected with a 409.
 */
export function reorderAdminMemoryScenes(
  problemId: string,
  items: { sceneId: string; expectedVersion: number }[],
) {
  return problemResult(
    platformAuthRequest<AdminMemorySceneProblem>(
      `/api/admin/memory-scenes/${encodeURIComponent(problemId)}/order`,
      { method: 'PUT', body: JSON.stringify({ items }) },
    ),
  );
}

export function setDefaultAdminMemoryScene(
  problemId: string,
  sceneId: string,
  expectedVersion: number,
) {
  return problemResult(
    platformAuthRequest<AdminMemorySceneProblem>(
      `/api/admin/memory-scenes/${encodeURIComponent(problemId)}/${encodeURIComponent(sceneId)}/set-default`,
      { method: 'POST', body: JSON.stringify({ expectedVersion }) },
    ),
  );
}
