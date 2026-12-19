import type { ApiContentCourse, ApiContentItem, ApiContentProblem } from '@/lib/content/apiTypes';
import type { ApiContentCheckpoint, ApiContentPatternQuest } from '@linearbits/shared';
import { EMPTY_RESPONSE_ERROR_MESSAGE, requestAbortScope } from '@linearbits/shared/api';
import { AsyncLruCache } from '@/lib/cache/asyncLruCache';
import { takeFreshCatalogAfterCheckout } from './catalogFreshness';
import {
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

const catalogFlights = new Map<string, Promise<PlatformResult<ApiContentCourse[]>>>();
const freshCatalogFlights = new Map<string, Promise<PlatformResult<ApiContentCourse[]>>>();
const browseFlights = new Map<string, Promise<PlatformResult<ApiContentBrowse>>>();
const patternsFlights = new Map<string, Promise<PlatformResult<ApiContentPattern[]>>>();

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
): Promise<PlatformResult<ApiContentBrowse>> {
  return shareAudienceFlight(
    browseFlights,
    () => platformFetchResult<ApiContentBrowse>('/api/content/browse', { cache: 'no-store' }),
    signal,
  );
}

/** Wire shape of GET /api/tech-skills (backend internal/techskills). */
export interface ApiTechSkillCatalog {
  categories: Array<{
    id: string;
    title: string;
    summary?: string;
    icon?: string;
    sortOrder?: number;
  }>;
  skills: Array<{
    id: string;
    name: string;
    lexiconName?: string;
    kind: string;
    categoryIds?: string[];
    aliases?: string[];
    summary: string;
    description?: string;
    whenToUse?: string[];
    whenNot?: string[];
    pitfalls?: Array<{ title: string; detail?: string }>;
    interviewAngles?: Array<{ prompt: string; notes?: string }>;
    interviewQuestions?: Array<{
      id: string;
      kind: 'concept' | 'tradeoff' | 'pitfall' | 'system_design' | 'debugging' | 'resume_verify';
      difficulty: 'core' | 'production' | 'staff';
      question: string;
      whyAsked: string;
      keyPoints: string[];
      conciseAnswer: string;
      deepAnswer: string;
      redFlags: string[];
      followUps: string[];
      roles?: string[];
      source: 'curated' | 'derived';
    }>;
    resumeSignals?: {
      canonicalCategory: string;
      typicalRoles: string[];
      expertiseLevels: Array<{
        level: 'foundational' | 'production' | 'staff';
        signals: string[];
      }>;
      strongBulletPatterns: string[];
      weakBulletFlags: string[];
      verificationHints: string[];
      atsAliases: string[];
    };
    cheatSheet?: Array<{ term: string; meaning: string }>;
    docsUrl?: string;
    usageExamples?: Array<{ title: string; lang?: string; code?: string; note?: string }>;
    reviewPoints?: Array<{ point: string; detail?: string }>;
    productionChecklist?: string[];
    scaleProfile?: {
      latencyTier: 'sub-ms' | 'low-ms' | 'tens-ms' | 'batch-seconds' | 'compile-time';
      opsComplexity: 'low' | 'moderate' | 'high';
      learningCurve: 'gentle' | 'moderate' | 'steep';
      maturity: 'foundational' | 'mainstream' | 'emerging';
      bestForWorkload: string;
    };
    incidentPlaybooks?: Array<{
      symptom: string;
      rootCause: string;
      mitigation: string;
    }>;
    courseLinks?: Array<{
      courseSlug: string;
      title: string;
      path: string;
      focus: string;
    }>;
    related?: Array<{ toId: string; kind: string }>;
    icon?: string;
    sortOrder?: number;
  }>;
}

/**
 * The KB payload is large and the encyclopedia pulls it on every mount. Share
 * one in-flight request and reuse a settled success briefly, so a route bounce
 * (list -> home -> back, StrictMode remount) does not re-download it; after
 * the window the next mount revalidates with no-store. Failures are not kept.
 */
const TECH_SKILLS_FRESH_MS = 30_000;
let techSkillsRequest: {
  promise: Promise<PlatformResult<ApiTechSkillCatalog>>;
  startedAt: number;
} | null = null;

export function pullTechSkills(): Promise<PlatformResult<ApiTechSkillCatalog>> {
  const now = Date.now();
  if (techSkillsRequest && now - techSkillsRequest.startedAt < TECH_SKILLS_FRESH_MS) {
    return techSkillsRequest.promise;
  }
  const promise = platformFetchResult<ApiTechSkillCatalog>('/api/tech-skills', {
    cache: 'no-store',
  }).then((result) => {
    if (!result.ok && techSkillsRequest?.promise === promise) techSkillsRequest = null;
    return result;
  });
  techSkillsRequest = { promise, startedAt: now };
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
let certificationRulesRequest: Promise<PlatformResult<ApiCertificationRuleCatalog>> | null = null;

export function pullCertificationRules(): Promise<PlatformResult<ApiCertificationRuleCatalog>> {
  if (certificationRulesRequest) return certificationRulesRequest;
  const request = platformFetchResult<ApiCertificationRuleCatalog>(
    '/api/certifications/rules',
  ).then((result) => {
    if (!result.ok && certificationRulesRequest === request) certificationRulesRequest = null;
    return result;
  });
  certificationRulesRequest = request;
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
  options?: { fresh?: boolean },
): Promise<PlatformResult<ApiContentCourse[]>> {
  const fresh = takeFreshCatalogAfterCheckout() || options?.fresh === true;
  if (!fresh) {
    const activeFresh = freshCatalogFlights.get(getPlatformFetchAudienceKey());
    if (activeFresh) {
      return shareAudienceFlight(freshCatalogFlights, () => activeFresh, signal);
    }
  }
  return shareAudienceFlight(
    fresh ? freshCatalogFlights : catalogFlights,
    () =>
      platformFetchResult<ApiContentCourse[]>(
        CONTENT_CATALOG_PATH,
        fresh ? { cache: 'no-cache' } : {},
      ),
    signal,
  );
}

export async function pullContentPatterns(
  signal?: AbortSignal,
): Promise<PlatformResult<ApiContentPattern[]>> {
  return shareAudienceFlight(
    patternsFlights,
    () => platformFetchResult<ApiContentPattern[]>('/api/content/patterns', { cache: 'no-store' }),
    signal,
  );
}

/** Resolved + in-flight cache — reopen / overlay callers reuse the same GET. */
const problemRequests = new AsyncLruCache<string, PlatformResult<ApiContentProblem>>({
  keep: (result) => result.ok && result.data != null,
});
const problemFlights = new Map<string, AbortController>();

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

function loadProblemResult(key: string, path: string): Promise<PlatformResult<ApiContentProblem>> {
  return problemRequests.getOrLoad(key, () => {
    const controller = new AbortController();
    problemFlights.set(key, controller);
    return platformFetchResult<ApiContentProblem>(path, { signal: controller.signal }).finally(
      () => {
        if (problemFlights.get(key) === controller) problemFlights.delete(key);
      },
    );
  });
}

/**
 * Result-shaped read: an unreachable backend (status 0 / 5xx) is distinguishable
 * from a problem the API answered for with no body. The studio needs that split —
 * flattening both to null makes an outage look like missing content.
 */
export function pullContentProblemResult(
  id: string,
  itemId?: string,
): Promise<PlatformResult<ApiContentProblem>> {
  const normalized = normalizeProblemIds(id, itemId);
  const key = problemCacheKey(normalized.problemId, normalized.itemId);
  return loadProblemResult(
    key,
    `/api/content/problems/${encodeURIComponent(normalized.problemId)}${problemQuery(normalized.itemId)}`,
  );
}

/** Statement-only GET — skips solutions, quiz, tags, and animations. */
export function pullContentProblemBriefResult(
  id: string,
  itemId?: string,
): Promise<PlatformResult<ApiContentProblem>> {
  const normalized = normalizeProblemIds(id, itemId);
  const key = problemCacheKey(normalized.problemId, normalized.itemId, 'brief');
  return loadProblemResult(
    key,
    `/api/content/problems/${encodeURIComponent(normalized.problemId)}${problemQuery(normalized.itemId, 'brief')}`,
  );
}

export function pullContentProblem(id: string, itemId?: string): Promise<ApiContentProblem | null> {
  return pullContentProblemResult(id, itemId).then((result) => {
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
): Promise<ApiContentProblem | null> {
  return pullContentProblemBriefResult(id, itemId).then((result) => {
    if (!result.ok || result.data == null) {
      throw new Error(result.ok ? EMPTY_RESPONSE_ERROR_MESSAGE : result.error);
    }
    return result.data;
  });
}

/** Drop a cached problem payload so the next pull issues a fresh GET. */
export function invalidateContentProblem(id: string): void {
  problemRequests.deleteWhere((key) => problemCacheKeyMatches(key, id));
  for (const [key, controller] of problemFlights) {
    if (!problemCacheKeyMatches(key, id)) continue;
    problemFlights.delete(key);
    controller.abort();
  }
}

/**
 * Drop every cached problem payload. Bodies are painted per viewer (guest rows
 * are stripped), so an identity change must not keep serving the previous
 * viewer's payloads.
 */
export function clearContentProblemCache(): void {
  problemRequests.clear();
  const abandoned = Array.from(problemFlights.values());
  problemFlights.clear();
  for (const controller of abandoned) controller.abort();
}

/**
 * A caller `signal` cancels only that caller's GET: the platform client never
 * coalesces a signal-bearing read with other in-flight ones. A cache that hands
 * one promise to several awaiters must therefore own the signal it passes,
 * never forward one caller's.
 */
export function pullContentItemResult(
  id: string,
  init: { signal?: AbortSignal } = {},
): Promise<PlatformResult<ApiContentItem>> {
  return platformFetchResult<ApiContentItem>(
    `/api/content/items/${encodeURIComponent(id)}`,
    init.signal ? { signal: init.signal } : {},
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

/** The server's verdict on one committed Pattern Quest answer. */
export interface PatternQuestAnswerVerdict {
  correct: boolean;
  correctChoiceId: string;
  explain: string;
  contentVersion: string;
}

/**
 * Ask the server to judge one Pattern Quest pick. The checkpoint payload never
 * carries the answer key, so this is the only source of right/wrong and of the
 * explanation. It records nothing — a POST only because it carries a body, so
 * it is never replayed and each call owns its own signal.
 *
 * A 200 that is not a whole verdict is reported as a failure: installing it
 * would mark an answer the server never judged.
 */
export async function checkPatternQuestAnswer(
  checkpointId: string,
  answer: { questionId: string; choiceId: string; expectedContentVersion: string },
  init: { signal?: AbortSignal } = {},
): Promise<PlatformResult<PatternQuestAnswerVerdict>> {
  const scope = requestAbortScope(init.signal, 8_000);
  let result: PlatformResult<PatternQuestAnswerVerdict>;
  try {
    result = await platformFetchResult<PatternQuestAnswerVerdict>(
      `/api/content/checkpoints/${encodeURIComponent(checkpointId)}/answer`,
      { method: 'POST', body: JSON.stringify(answer), signal: scope.signal },
    );
  } finally {
    scope.cleanup();
  }
  if (!result.ok) return result;
  const verdict = result.data;
  if (
    !verdict ||
    typeof verdict.correct !== 'boolean' ||
    typeof verdict.correctChoiceId !== 'string' ||
    !verdict.correctChoiceId ||
    typeof verdict.explain !== 'string' ||
    typeof verdict.contentVersion !== 'string'
  ) {
    return { ok: false, status: result.status, error: EMPTY_RESPONSE_ERROR_MESSAGE };
  }
  return result;
}
