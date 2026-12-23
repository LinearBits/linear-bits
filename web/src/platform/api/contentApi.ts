import type { ApiContentCourse, ApiContentItem, ApiContentProblem } from '@/lib/content/apiTypes';
import type { ApiContentCheckpoint, ApiContentPatternQuest } from '@linearbits/shared';
import { EMPTY_RESPONSE_ERROR_MESSAGE, requestAbortScope } from '@linearbits/shared/api';
import { AsyncLruCache } from '@/lib/cache/asyncLruCache';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { takeFreshCatalogAfterCheckout } from './catalogFreshness';
import type { ApiTechSkillCatalog } from './techSkillsApiTypes';
export type { ApiTechSkillCatalog } from './techSkillsApiTypes';
import {
  getPlatformFetchAudience,
  getPlatformFetchAudienceKey,
  platformFetch,
  platformFetchResult,
  type PlatformResult,
} from './platformClient';

/**
 * REST read wrappers for the learning-content API (backend/internal/domains/learning/content).
 * Reads degrade to null when the backend/Postgres is absent; the Result-shaped
 * variants keep an outage distinguishable from content the API has no row for.
 *
 * Writes and admin reads deliberately do NOT live here. The admin console's
 * content client is `@linearbits/shared`'s api/contentApi, which every admin
 * module imports directly — a second copy in this file only invited the two to
 * drift.
 */

export type { ApiContentCourse, ApiContentItem, ApiContentProblem } from '@/lib/content/apiTypes';
export type { ApiContentCheckpoint, ApiContentPatternQuest } from '@linearbits/shared';

export type ApiPublicProblemPreview = Readonly<{
  version: 'v1';
  itemId: string;
  title: string;
  summary: string;
  difficulty: string;
  pattern: string;
  course: Readonly<{ id: string; title: string }>;
  room: Readonly<{ imageUrl: string; caption: string; cue: string }>;
  recall: Readonly<{ prompt: string; answer: string; feedback: string }>;
  relatedProblems: readonly Readonly<{ itemId: string; title: string }>[];
  /** A Pro problem's teaser: `room` is blank, only Free problems show theirs. */
  locked?: boolean;
}>;

export type ApiPublicProblemPreviewCollection = Readonly<{
  version: 'v1';
  items: readonly ApiPublicProblemPreview[];
}>;

export function pullPublicProblemPreviews(
  signal?: AbortSignal,
): Promise<PlatformResult<ApiPublicProblemPreviewCollection>> {
  return platformFetchResult<ApiPublicProblemPreviewCollection>('/api/content/public-previews', {
    auth: false,
    ...(signal ? { signal } : {}),
  });
}

export function pullPublicProblemPreview(
  itemId: string,
  signal?: AbortSignal,
): Promise<PlatformResult<ApiPublicProblemPreview>> {
  return platformFetchResult<ApiPublicProblemPreview>(
    `/api/content/public-previews/${encodeURIComponent(itemId)}`,
    { auth: false, ...(signal ? { signal } : {}) },
  );
}

export interface ApiContentBrowse {
  tracks: Array<{
    id: string;
    title: string;
    summary: string;
    icon: string;
    categoryIds: string[];
  }>;
  categories: Array<{
    id: string;
    title: string;
    summary?: string;
    description?: string;
    icon?: string;
    itemMode: 'problems' | 'curriculum';
    curriculumContract: 'teach-practice-assess' | 'lesson-only';
    sources: Array<{ courseId: string; topicIds?: string[] }>;
  }>;
}

export interface ApiContentPattern {
  id: string;
  title: string;
  idea: string;
  whenToUse: string;
  complexity: string;
  realWorld: string;
  interviewTip: string;
  pitfall?: string;
  tradeoff?: string;
}

interface ContentApiState {
  readonly catalogFlights: Map<string, Promise<PlatformResult<ApiContentCourse[]>>>;
  readonly freshCatalogFlights: Map<string, Promise<PlatformResult<ApiContentCourse[]>>>;
  readonly browseFlights: Map<string, Promise<PlatformResult<ApiContentBrowse>>>;
  readonly patternsFlights: Map<string, Promise<PlatformResult<ApiContentPattern[]>>>;
  techSkillsRequest: {
    promise: Promise<PlatformResult<ApiTechSkillCatalog>>;
    startedAt: number;
  } | null;
  certificationRulesRequest: Promise<PlatformResult<ApiCertificationRuleCatalog>> | null;
  readonly problemRequests: AsyncLruCache<string, PlatformResult<ApiContentProblem>>;
  readonly problemFlights: Map<string, AbortController>;
}

const CONTENT_API_TOKEN = createRuntimeToken<ContentApiState>('platform/api/contentApi');

function clearProblemEntries(state: ContentApiState): void {
  state.problemRequests.clear();
  const abandoned = Array.from(state.problemFlights.values());
  state.problemFlights.clear();
  for (const controller of abandoned) controller.abort();
}

function contentApiStateFor(runtime: AppRuntime): ContentApiState {
  return runtime.get(CONTENT_API_TOKEN, (rt) => {
    const state: ContentApiState = {
      catalogFlights: new Map(),
      freshCatalogFlights: new Map(),
      browseFlights: new Map(),
      patternsFlights: new Map(),
      techSkillsRequest: null,
      certificationRulesRequest: null,
      problemRequests: new AsyncLruCache<string, PlatformResult<ApiContentProblem>>({
        keep: (result) => result.ok && result.data != null,
      }),
      problemFlights: new Map(),
    };
    rt.onAccountReset(() => {
      state.catalogFlights.clear();
      state.freshCatalogFlights.clear();
      state.browseFlights.clear();
      state.patternsFlights.clear();
      state.techSkillsRequest = null;
      clearProblemEntries(state);
    });
    return state;
  });
}

function abortedPlatformResult<T>(): PlatformResult<T> {
  return {
    ok: false,
    status: 0,
    error: 'The user aborted a request.',
    reason: 'aborted',
  };
}

function awaitWithSignal<T>(
  promise: Promise<PlatformResult<T>>,
  signal?: AbortSignal,
): Promise<PlatformResult<T>> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.resolve(abortedPlatformResult());
  return new Promise<PlatformResult<T>>((resolve, reject) => {
    const onAbort = () => resolve(abortedPlatformResult());
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

function shareAudienceFlight<T>(
  flights: Map<string, Promise<PlatformResult<T>>>,
  load: () => Promise<PlatformResult<T>>,
  signal?: AbortSignal,
): Promise<PlatformResult<T>> {
  if (signal?.aborted) return Promise.resolve(abortedPlatformResult());
  const audienceKey =
    typeof getPlatformFetchAudienceKey === 'function' ? getPlatformFetchAudienceKey() : 'default';
  let flight = flights.get(audienceKey);
  if (!flight) {
    const started = load().finally(() => {
      if (flights.get(audienceKey) === started) {
        flights.delete(audienceKey);
      }
    });
    flight = started;
    flights.set(audienceKey, started);
  }
  return awaitWithSignal(flight, signal);
}

export async function pullContentBrowse(
  signal?: AbortSignal,
  runtime?: AppRuntime,
): Promise<PlatformResult<ApiContentBrowse>> {
  const load = () =>
    platformFetchResult<ApiContentBrowse>('/api/content/browse', { cache: 'no-store' });
  if (!runtime) return awaitWithSignal(load(), signal);
  return shareAudienceFlight(contentApiStateFor(runtime).browseFlights, load, signal);
}

const TECH_SKILLS_FRESH_MS = 30_000;

export function pullTechSkills({
  fresh = false,
  runtime,
}: { fresh?: boolean; runtime?: AppRuntime } = {}): Promise<PlatformResult<ApiTechSkillCatalog>> {
  if (!runtime) {
    return platformFetchResult<ApiTechSkillCatalog>('/api/tech-skills', { cache: 'no-store' });
  }
  const state = contentApiStateFor(runtime);
  const now = Date.now();
  if (
    !fresh &&
    state.techSkillsRequest &&
    now - state.techSkillsRequest.startedAt < TECH_SKILLS_FRESH_MS
  ) {
    return state.techSkillsRequest.promise;
  }
  const promise = platformFetchResult<ApiTechSkillCatalog>('/api/tech-skills', {
    cache: 'no-store',
  }).then((result) => {
    if (!result.ok && state.techSkillsRequest?.promise === promise) state.techSkillsRequest = null;
    return result;
  });
  state.techSkillsRequest = { promise, startedAt: now };
  return promise;
}

/** Wire shape of the server's certification rule catalog (internal/domains/learning/certifications). */
export interface ApiCertificationRuleCatalog {
  version: string;
  certifications: Array<{
    id: string;
    title: string;
    description: string;
    version: string;
    requirements: Array<{ kind: string; count?: number; days?: number }>;
  }>;
}

// Resolved + in-flight cache: this rule catalog is effectively static per
// session but was refetched in full on every mount.
export function pullCertificationRules(
  runtime?: AppRuntime,
): Promise<PlatformResult<ApiCertificationRuleCatalog>> {
  if (!runtime) {
    return platformFetchResult<ApiCertificationRuleCatalog>('/api/certifications/rules');
  }
  const state = contentApiStateFor(runtime);
  if (state.certificationRulesRequest) return state.certificationRulesRequest;
  const request = platformFetchResult<ApiCertificationRuleCatalog>(
    '/api/certifications/rules',
  ).then((result) => {
    if (!result.ok && state.certificationRulesRequest === request) {
      state.certificationRulesRequest = null;
    }
    return result;
  });
  state.certificationRulesRequest = request;
  return request;
}

/**
 * The learner catalog is the API's `index` view: the full catalog minus the
 * item fields `courseDefsFromApi` never reads (placement ids, publish
 * bookkeeping, a problemId behind its pluginId, a default contentVersion).
 * Same gating, ETag and Cache-Control; about a fifth smaller on the wire.
 * Scripts and the mobile client keep the bare URL's full body.
 */
const CONTENT_CATALOG_PATH = '/api/content/catalog?view=index';

/**
 * A signed-in catalog is `private, max-age=60`. `fresh` revalidates instead, for
 * a re-pull after a grant or plan change: the browser cache would otherwise
 * answer with the body painted before it, still showing the unlock as locked.
 * The first pull after a Stripe return revalidates on its own
 * (takeFreshCatalogAfterCheckout).
 */
export async function pullContentCatalog(
  signal?: AbortSignal,
  options?: { fresh?: boolean; runtime?: AppRuntime },
): Promise<PlatformResult<ApiContentCourse[]>> {
  const runtime = options?.runtime;
  const fresh = takeFreshCatalogAfterCheckout(runtime) || options?.fresh === true;
  const load = () =>
    platformFetchResult<ApiContentCourse[]>(
      CONTENT_CATALOG_PATH,
      fresh ? { cache: 'no-cache' } : {},
    );
  if (!runtime) return awaitWithSignal(load(), signal);
  const state = contentApiStateFor(runtime);
  if (!fresh) {
    const activeFresh = state.freshCatalogFlights.get(getPlatformFetchAudienceKey());
    if (activeFresh) {
      return shareAudienceFlight(state.freshCatalogFlights, () => activeFresh, signal);
    }
  }
  return shareAudienceFlight(
    fresh ? state.freshCatalogFlights : state.catalogFlights,
    load,
    signal,
  );
}

export async function pullContentPatterns(
  signal?: AbortSignal,
  runtime?: AppRuntime,
): Promise<PlatformResult<ApiContentPattern[]>> {
  const load = () =>
    platformFetchResult<ApiContentPattern[]>('/api/content/patterns', { cache: 'no-store' });
  if (!runtime) return awaitWithSignal(load(), signal);
  return shareAudienceFlight(contentApiStateFor(runtime).patternsFlights, load, signal);
}

function normalizeProblemIds(id: string, itemId?: string): { problemId: string; itemId: string } {
  const problemId = id.trim();
  const normalizedItemId = itemId?.trim() || problemId;
  return { problemId, itemId: normalizedItemId };
}

function problemQuery(itemId?: string, view?: 'brief'): string {
  const params = new URLSearchParams();
  if (itemId) params.set('itemId', itemId);
  if (view) params.set('view', view);
  const query = params.toString();
  return query ? `?${query}` : '';
}

/** Full body is `<id>\0<itemId>`; the statement view prefixes `brief\0`. */
function problemCacheKey(id: string, itemId: string | undefined, view?: 'brief'): string {
  const normalized = normalizeProblemIds(id, itemId);
  const scope = `${normalized.problemId}\0${normalized.itemId}`;
  return view === 'brief' ? `brief\0${scope}` : scope;
}

function problemCacheKeyMatches(key: string, id: string): boolean {
  const target = id.trim();
  if (!target) return false;
  return key === target || key.startsWith(`${target}\0`) || key.startsWith(`brief\0${target}\0`);
}

/**
 * A cleared cache aborts the GET under it. The same viewer's readers are still
 * waiting, so they join a fresh read: the abort would reach them as status 0,
 * which the studio shows as an outage.
 */
async function loadProblemResult(
  key: string,
  path: string,
  rereads = 3,
  runtime?: AppRuntime,
): Promise<PlatformResult<ApiContentProblem>> {
  if (!runtime) return platformFetchResult<ApiContentProblem>(path);
  const state = contentApiStateFor(runtime);
  const audience = getPlatformFetchAudience();
  const result = await state.problemRequests.getOrLoad(key, () => {
    const controller = new AbortController();
    state.problemFlights.set(key, controller);
    return platformFetchResult<ApiContentProblem>(
      path,
      { signal: controller.signal },
      runtime,
    ).finally(() => {
      if (state.problemFlights.get(key) === controller) state.problemFlights.delete(key);
    });
  });
  const abandoned =
    !result.ok && (result.reason === 'aborted' || result.reason === 'audience-changed');
  if (!abandoned || rereads === 0 || audience !== getPlatformFetchAudience()) return result;
  return loadProblemResult(key, path, rereads - 1, runtime);
}

/**
 * Result-shaped read: an unreachable backend (status 0 / 5xx) is distinguishable
 * from a problem the API answered for with no body. The studio needs that split —
 * flattening both to null makes an outage look like missing content.
 */
export function pullContentProblemResult(
  id: string,
  itemId?: string,
  runtime?: AppRuntime,
): Promise<PlatformResult<ApiContentProblem>> {
  const normalized = normalizeProblemIds(id, itemId);
  const key = problemCacheKey(normalized.problemId, normalized.itemId);
  return loadProblemResult(
    key,
    `/api/content/problems/${encodeURIComponent(normalized.problemId)}${problemQuery(normalized.itemId)}`,
    3,
    runtime,
  );
}

/** Statement-only GET — skips solutions, quiz, tags, and animations. */
export function pullContentProblemBriefResult(
  id: string,
  itemId?: string,
  runtime?: AppRuntime,
): Promise<PlatformResult<ApiContentProblem>> {
  const normalized = normalizeProblemIds(id, itemId);
  const key = problemCacheKey(normalized.problemId, normalized.itemId, 'brief');
  return loadProblemResult(
    key,
    `/api/content/problems/${encodeURIComponent(normalized.problemId)}${problemQuery(normalized.itemId, 'brief')}`,
    3,
    runtime,
  );
}

export function pullContentProblem(
  id: string,
  itemId?: string,
  runtime?: AppRuntime,
): Promise<ApiContentProblem | null> {
  return pullContentProblemResult(id, itemId, runtime).then((result) => {
    // A failed or empty read is not a problem with no solution. Callers that
    // flatten this to null deal a blank block or hide database variants for
    // the rest of the mount. Reject so their existing failure path runs.
    if (!result.ok || result.data == null) {
      throw new Error(result.ok ? EMPTY_RESPONSE_ERROR_MESSAGE : result.error);
    }
    return result.data;
  });
}

/**
 * A problem's doodle explainer spec. Specs end on the verbatim reference
 * solution, so the API serves one only to viewers the problem's own solution
 * gate lets in; everyone else gets 403 (404: the problem has none). `method`
 * asks for one of its alternate solutions' explainers.
 */
export function pullProblemDoodlesResult(
  itemId: string,
  method?: string,
): Promise<PlatformResult<unknown>> {
  const query = method ? `?method=${encodeURIComponent(method)}` : '';
  return platformFetchResult<unknown>(
    `/api/content/problems/${encodeURIComponent(itemId.trim())}/doodles${query}`,
  );
}

/** GET /api/content/problems/{id}/solutions. */
export interface ProblemSolutionsView {
  problemId: string;
  solutions: NonNullable<ApiContentProblem['solutions']>;
  proSolutionLanguages?: string[];
  locked?: boolean;
  unlock?: ApiContentProblem['unlock'];
  /** The view is on the learner's record: a later verified pass counts as assisted. */
  recorded: boolean;
}

/**
 * A problem's reference solutions, under the problem page's paywall. For a
 * signed-in learner the server records the view before it answers (and refuses
 * with 503 if it cannot), so a pass made after it is "assisted".
 */
export function pullProblemSolutions(
  id: string,
  itemId?: string,
  signal?: AbortSignal,
): Promise<PlatformResult<ProblemSolutionsView>> {
  const normalized = normalizeProblemIds(id, itemId);
  return platformFetchResult<ProblemSolutionsView>(
    `/api/content/problems/${encodeURIComponent(normalized.problemId)}/solutions${problemQuery(normalized.itemId)}`,
    { cache: 'no-store', ...(signal ? { signal } : {}) },
  );
}

export function pullContentProblemBrief(
  id: string,
  itemId?: string,
  runtime?: AppRuntime,
): Promise<ApiContentProblem | null> {
  return pullContentProblemBriefResult(id, itemId, runtime).then((result) => {
    if (!result.ok || result.data == null) {
      throw new Error(result.ok ? EMPTY_RESPONSE_ERROR_MESSAGE : result.error);
    }
    return result.data;
  });
}

/** Drop a cached problem payload so the next pull issues a fresh GET. */
export function invalidateContentProblem(id: string, runtime?: AppRuntime): void {
  if (!runtime) return;
  const state = contentApiStateFor(runtime);
  state.problemRequests.deleteWhere((key) => problemCacheKeyMatches(key, id));
  for (const [key, controller] of state.problemFlights) {
    if (!problemCacheKeyMatches(key, id)) continue;
    state.problemFlights.delete(key);
    controller.abort();
  }
}

/**
 * Drop every cached problem payload. Bodies are painted per viewer (guest rows
 * are stripped), so an identity change must not keep serving the previous
 * viewer's payloads.
 */
export function clearContentProblemCache(runtime?: AppRuntime): void {
  if (!runtime) return;
  clearProblemEntries(contentApiStateFor(runtime));
}

/**
 * A caller `signal` cancels only that caller's GET: the platform client never
 * coalesces a signal-bearing read with other in-flight ones. A cache that hands
 * one promise to several awaiters must therefore own the signal it passes,
 * never forward one caller's.
 */
export function pullContentItemResult(
  id: string,
  init: { signal?: AbortSignal; runtime?: AppRuntime } = {},
): Promise<PlatformResult<ApiContentItem>> {
  return platformFetchResult<ApiContentItem>(
    `/api/content/items/${encodeURIComponent(id)}`,
    init.signal ? { signal: init.signal } : {},
    init.runtime,
  );
}

export async function pullContentPatternQuests(): Promise<ApiContentPatternQuest[] | null> {
  return platformFetch<ApiContentPatternQuest[]>('/api/content/pattern-quests');
}

export async function pullContentCheckpointResult(id: string, init: { signal?: AbortSignal } = {}) {
  // requestAbortScope, not AbortSignal.any: Safari before 17.4 has no `any`.
  const scope = requestAbortScope(init.signal, 5_000);
  try {
    return await platformFetchResult<ApiContentCheckpoint>(
      `/api/content/checkpoints/${encodeURIComponent(id)}`,
      { signal: scope.signal },
    );
  } finally {
    scope.cleanup();
  }
}

export { checkPatternQuestAnswer } from './patternQuestApi';
