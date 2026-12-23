import type {
  LearningRecommendation,
  SimilarItem,
  SkillMastery,
  SkillMasteryResponse,
} from '@linearbits/shared';
import { AsyncLruCache } from '@/lib/cache/asyncLruCache';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { FsrsParamsResponse, SceneTopicResponse } from './learningApiModels';
import {
  getPlatformFetchAudienceKey,
  platformFetchResult,
  type PlatformResult,
} from './platformClient';

const MASTERY_CACHE_TTL_MS = 60_000;
const MASTERY_CACHE_MAX_ENTRIES = 16;

type MasteryCacheEntry = {
  fetchedAt: number;
  promise: Promise<PlatformResult<SkillMastery[]>>;
  /** Settled ok payload for remount hydration without a loading flash. */
  data?: SkillMastery[];
};

type SkillMasteryState = {
  readonly cache: Map<string, MasteryCacheEntry>;
  audience: string;
  flight: {
    audience: string;
    isHint: boolean;
    promise: Promise<PlatformResult<SkillMastery[]>>;
  } | null;
};

const SKILL_MASTERY_TOKEN = createRuntimeToken<SkillMasteryState>(
  'platform/api/learningPersonalizationApi/mastery',
);

function skillMasteryStateFor(runtime: AppRuntime): SkillMasteryState {
  return runtime.get(SKILL_MASTERY_TOKEN, (rt) => {
    const state: SkillMasteryState = {
      cache: new Map(),
      audience: '',
      flight: null,
    };
    rt.onAccountReset(() => {
      state.cache.clear();
      state.audience = '';
      state.flight = null;
    });
    return state;
  });
}

function rememberSkillMastery(
  state: SkillMasteryState,
  key: string,
  entry: MasteryCacheEntry,
): void {
  state.cache.delete(key);
  state.cache.set(key, entry);
  while (state.cache.size > MASTERY_CACHE_MAX_ENTRIES) {
    const oldest = state.cache.keys().next().value;
    if (oldest === undefined) break;
    state.cache.delete(oldest);
  }
}

function isMasteryHintOwner(owner: string): boolean {
  return owner === 'signed-in-hint' || owner === 'hint';
}

function skillMasteryCacheKey(state: SkillMasteryState, owner: string): string {
  const audience = getPlatformFetchAudienceKey();
  if (audience !== state.audience) {
    const prevAudience = state.audience;
    const isColdBootHintConfirmation =
      prevAudience === 'anon\u{0}0' && audience.startsWith('user:') && audience.endsWith('\0boot');
    const migratedHints: Array<[string, MasteryCacheEntry]> = [];
    if (isColdBootHintConfirmation) {
      for (const hintOwner of ['signed-in-hint', 'hint']) {
        const entry = state.cache.get(`${prevAudience}\0${hintOwner}`);
        if (entry) migratedHints.push([`${audience}\0${hintOwner}`, entry]);
      }
      if (state.flight?.audience === prevAudience && state.flight.isHint) {
        state.flight.audience = audience;
      }
    }
    state.cache.clear();
    for (const [migratedKey, entry] of migratedHints) {
      state.cache.set(migratedKey, entry);
    }
    state.audience = audience;
  }
  const key = `${audience}\0${owner}`;
  if (!isMasteryHintOwner(owner) && !state.cache.has(key)) {
    for (const hintOwner of ['signed-in-hint', 'hint']) {
      const hintKey = `${audience}\0${hintOwner}`;
      const hintEntry = state.cache.get(hintKey);
      if (hintEntry) {
        state.cache.delete(hintKey);
        state.cache.set(key, hintEntry);
        break;
      }
    }
  }
  return key;
}

function requestSkillMasteryRaw(): Promise<PlatformResult<SkillMastery[]>> {
  return platformFetchResult<SkillMasteryResponse>('/api/learning/mastery').then((res) => {
    if (!res.ok) return res;
    return { ok: true as const, data: res.data?.skills ?? [], status: res.status };
  });
}

async function fetchSkillMastery(
  state: SkillMasteryState,
  audience: string,
  isHint: boolean,
): Promise<PlatformResult<SkillMastery[]>> {
  if (state.flight?.audience === audience) return state.flight.promise;
  const tracked = requestSkillMasteryRaw();
  state.flight = { audience, isHint, promise: tracked };
  void tracked.finally(() => {
    if (state.flight?.promise === tracked) state.flight = null;
  });
  return tracked;
}

/** Sync peek of a fresh cached mastery list (undefined when cold / expired). */
export function peekSkillMasteryCache(
  ownerKey: string,
  runtime?: AppRuntime,
): SkillMastery[] | undefined {
  if (!runtime) return undefined;
  const owner = ownerKey.trim();
  if (!owner) return undefined;
  const state = skillMasteryStateFor(runtime);
  const key = skillMasteryCacheKey(state, owner);
  const hit = state.cache.get(key);
  if (!hit || hit.data === undefined) return undefined;
  if (Date.now() - hit.fetchedAt >= MASTERY_CACHE_TTL_MS) {
    state.cache.delete(key);
    return undefined;
  }
  rememberSkillMastery(state, key, hit);
  return hit.data;
}

/**
 * Pull server-computed per-skill mastery. Returns ok:false on transport/auth
 * failure so callers can distinguish empty deck from unavailable service.
 * Dedupes in-flight / fresh results per owner for 60s (dashboard remounts).
 */
export async function pullSkillMastery(
  ownerKey = 'session',
  runtime?: AppRuntime,
): Promise<PlatformResult<SkillMastery[]>> {
  if (!runtime) return requestSkillMasteryRaw();
  const state = skillMasteryStateFor(runtime);
  const owner = ownerKey.trim() || 'session';
  const key = skillMasteryCacheKey(state, owner);
  const audience = getPlatformFetchAudienceKey();
  const now = Date.now();
  const hit = state.cache.get(key);
  if (hit && now - hit.fetchedAt < MASTERY_CACHE_TTL_MS) {
    rememberSkillMastery(state, key, hit);
    return hit.promise;
  }

  const fetchedAt = now;
  let entry!: MasteryCacheEntry;
  const tracked = fetchSkillMastery(state, audience, isMasteryHintOwner(owner)).then(
    (result) => {
      if (!result.ok) {
        if (state.cache.get(key)?.promise === tracked) state.cache.delete(key);
        return result;
      }
      entry.data = result.data ?? [];
      return result;
    },
    (error: unknown) => {
      if (state.cache.get(key)?.promise === tracked) state.cache.delete(key);
      throw error;
    },
  );
  entry = { fetchedAt, promise: tracked };
  rememberSkillMastery(state, key, entry);
  return tracked;
}

/** @internal test-only */
export function resetSkillMasteryCacheForTests(runtime?: AppRuntime): void {
  if (!runtime) return;
  const state = skillMasteryStateFor(runtime);
  state.cache.clear();
  state.audience = '';
  state.flight = null;
}

/**
 * Pull server-ranked recommendations (overdue reviews + weak skills).
 */
export async function pullRecommendations(): Promise<PlatformResult<LearningRecommendation[]>> {
  const res = await platformFetchResult<{ recommendations: LearningRecommendation[] }>(
    '/api/learning/recommendations',
  );
  if (!res.ok) return res;
  return { ok: true, status: res.status, data: res.data?.recommendations ?? [] };
}

export async function pullSceneTopic(
  topicId: string,
): Promise<PlatformResult<SceneTopicResponse | null>> {
  const res = await platformFetchResult<SceneTopicResponse>(
    `/api/learn/scenes/${encodeURIComponent(topicId)}`,
  );
  if (!res.ok) return res;
  return { ok: true, status: res.status, data: res.data ?? null };
}

/** Pull review schedule metadata. */
export async function pullFsrsParamsDetail(): Promise<PlatformResult<FsrsParamsResponse>> {
  const res = await platformFetchResult<FsrsParamsResponse>('/api/learning/fsrs-params');
  if (!res.ok) return res;
  return {
    ok: true,
    status: res.status,
    data: {
      contractVersion: res.data?.contractVersion ?? 1,
      policyVersion: res.data?.policyVersion ?? 'fsrs-v1',
      w: res.data?.w ?? null,
      scope: res.data?.scope ?? 'default',
      ...(res.data?.source ? { source: res.data.source } : {}),
    },
  };
}

interface SimilarItemsCacheState {
  readonly cache: AsyncLruCache<string, PlatformResult<SimilarItem[]>>;
  audience: string;
}

const SIMILAR_ITEMS_TOKEN = createRuntimeToken<SimilarItemsCacheState>(
  'platform/api/learningPersonalizationApi/similar',
);

function similarItemsStateFor(runtime: AppRuntime): SimilarItemsCacheState {
  return runtime.get(SIMILAR_ITEMS_TOKEN, (rt) => {
    const state: SimilarItemsCacheState = {
      cache: new AsyncLruCache<string, PlatformResult<SimilarItem[]>>({
        maxResolved: 32,
        ttlMs: 5 * 60 * 1_000,
        keep: (result) => result.ok,
      }),
      audience: '',
    };
    rt.onAccountReset(() => {
      state.cache.clear();
      state.audience = '';
    });
    return state;
  });
}

function similarItemsCacheKey(
  state: SimilarItemsCacheState,
  itemId: string,
  limit: number,
): string {
  const audience = getPlatformFetchAudienceKey();
  if (audience !== state.audience) {
    state.cache.clear();
    state.audience = audience;
  }
  return `${audience}\0${itemId}\0${limit}`;
}

async function fetchSimilarItems(
  itemId: string,
  limit: number,
): Promise<PlatformResult<SimilarItem[]>> {
  const q = new URLSearchParams({ itemId, limit: String(limit) });
  const res = await platformFetchResult<{ items: SimilarItem[] }>(
    `/api/learning/similar?${q.toString()}`,
  );
  if (!res.ok) return res;
  return { ok: true, status: res.status, data: res.data?.items ?? [] };
}

/** Semantic "learn next" neighbors for an item. */
export async function pullSimilarItems(
  itemId: string,
  limit = 6,
  runtime?: AppRuntime,
): Promise<PlatformResult<SimilarItem[]>> {
  const id = itemId.trim();
  if (!id) {
    return { ok: false, status: 400, error: 'itemId required' };
  }
  if (!runtime) return fetchSimilarItems(id, limit);
  const state = similarItemsStateFor(runtime);
  const key = similarItemsCacheKey(state, id, limit);
  return state.cache.getOrLoad(key, () => fetchSimilarItems(id, limit));
}

/** @internal test-only */
export function resetSimilarItemsCacheForTests(runtime?: AppRuntime): void {
  if (!runtime) return;
  const state = similarItemsStateFor(runtime);
  state.cache.clear();
  state.audience = '';
}
