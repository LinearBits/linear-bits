import type {
  LearningRecommendation,
  SimilarItem,
  SkillMastery,
  SkillMasteryResponse,
} from '@linearbits/shared';
import { AsyncLruCache } from '@/lib/cache/asyncLruCache';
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

const skillMasteryCache = new Map<string, MasteryCacheEntry>();
let skillMasteryCacheAudience = '';

function rememberSkillMastery(key: string, entry: MasteryCacheEntry): void {
  skillMasteryCache.delete(key);
  skillMasteryCache.set(key, entry);
  while (skillMasteryCache.size > MASTERY_CACHE_MAX_ENTRIES) {
    const oldest = skillMasteryCache.keys().next().value;
    if (oldest === undefined) break;
    skillMasteryCache.delete(oldest);
  }
}
/**
 * Shared in-flight GET so a hint pull and the settled-owner pull are one HTTP.
 * The share stops at the audience: a sign-in must not be handed the guest's
 * in-flight mastery list.
 */
let skillMasteryFlight: {
  audience: string;
  isHint: boolean;
  promise: Promise<PlatformResult<SkillMastery[]>>;
} | null = null;

function isMasteryHintOwner(owner: string): boolean {
  return owner === 'signed-in-hint' || owner === 'hint';
}

function skillMasteryCacheKey(owner: string): string {
  const audience = getPlatformFetchAudienceKey();
  if (audience !== skillMasteryCacheAudience) {
    const prevAudience = skillMasteryCacheAudience;
    const isColdBootHintConfirmation =
      prevAudience === 'anon\u{0}0' && audience.startsWith('user:') && audience.endsWith('\0boot');
    const migratedHints: Array<[string, MasteryCacheEntry]> = [];
    if (isColdBootHintConfirmation) {
      for (const hintOwner of ['signed-in-hint', 'hint']) {
        const entry = skillMasteryCache.get(`${prevAudience}\0${hintOwner}`);
        if (entry) migratedHints.push([`${audience}\0${hintOwner}`, entry]);
      }
      if (skillMasteryFlight?.audience === prevAudience && skillMasteryFlight.isHint) {
        skillMasteryFlight.audience = audience;
      }
    }
    skillMasteryCache.clear();
    for (const [migratedKey, entry] of migratedHints) {
      skillMasteryCache.set(migratedKey, entry);
    }
    skillMasteryCacheAudience = audience;
  }
  const key = `${audience}\0${owner}`;
  if (!isMasteryHintOwner(owner) && !skillMasteryCache.has(key)) {
    for (const hintOwner of ['signed-in-hint', 'hint']) {
      const hintKey = `${audience}\0${hintOwner}`;
      const hintEntry = skillMasteryCache.get(hintKey);
      if (hintEntry) {
        skillMasteryCache.delete(hintKey);
        skillMasteryCache.set(key, hintEntry);
        break;
      }
    }
  }
  return key;
}

async function fetchSkillMastery(
  audience: string,
  isHint: boolean,
): Promise<PlatformResult<SkillMastery[]>> {
  if (skillMasteryFlight?.audience === audience) return skillMasteryFlight.promise;
  const tracked = platformFetchResult<SkillMasteryResponse>('/api/learning/mastery').then((res) => {
    if (!res.ok) return res;
    return { ok: true as const, data: res.data?.skills ?? [], status: res.status };
  });
  skillMasteryFlight = { audience, isHint, promise: tracked };
  void tracked.finally(() => {
    if (skillMasteryFlight?.promise === tracked) skillMasteryFlight = null;
  });
  return tracked;
}

/** Sync peek of a fresh cached mastery list (undefined when cold / expired). */
export function peekSkillMasteryCache(ownerKey: string): SkillMastery[] | undefined {
  const owner = ownerKey.trim();
  if (!owner) return undefined;
  const key = skillMasteryCacheKey(owner);
  const hit = skillMasteryCache.get(key);
  if (!hit || hit.data === undefined) return undefined;
  if (Date.now() - hit.fetchedAt >= MASTERY_CACHE_TTL_MS) {
    skillMasteryCache.delete(key);
    return undefined;
  }
  rememberSkillMastery(key, hit);
  return hit.data;
}

/**
 * Pull server-computed per-skill mastery. Returns ok:false on transport/auth
 * failure so callers can distinguish empty deck from unavailable service.
 * Dedupes in-flight / fresh results per owner for 60s (dashboard remounts).
 */
export async function pullSkillMastery(
  ownerKey = 'session',
): Promise<PlatformResult<SkillMastery[]>> {
  const owner = ownerKey.trim() || 'session';
  const key = skillMasteryCacheKey(owner);
  const audience = getPlatformFetchAudienceKey();
  const now = Date.now();
  const hit = skillMasteryCache.get(key);
  if (hit && now - hit.fetchedAt < MASTERY_CACHE_TTL_MS) {
    rememberSkillMastery(key, hit);
    return hit.promise;
  }

  const fetchedAt = now;
  let entry!: MasteryCacheEntry;
  const tracked = fetchSkillMastery(audience, isMasteryHintOwner(owner)).then(
    (result) => {
      if (!result.ok) {
        if (skillMasteryCache.get(key)?.promise === tracked) skillMasteryCache.delete(key);
        return result;
      }
      entry.data = result.data ?? [];
      return result;
    },
    (error: unknown) => {
      if (skillMasteryCache.get(key)?.promise === tracked) skillMasteryCache.delete(key);
      throw error;
    },
  );
  entry = { fetchedAt, promise: tracked };
  rememberSkillMastery(key, entry);
  return tracked;
}

/** @internal test-only */
export function resetSkillMasteryCacheForTests(): void {
  skillMasteryCache.clear();
  skillMasteryCacheAudience = '';
  skillMasteryFlight = null;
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

const similarItemsCache = new AsyncLruCache<string, PlatformResult<SimilarItem[]>>({
  maxResolved: 32,
  ttlMs: 5 * 60 * 1_000,
  keep: (result) => result.ok,
});
let similarItemsCacheAudience = '';

function similarItemsCacheKey(itemId: string, limit: number): string {
  const audience = getPlatformFetchAudienceKey();
  if (audience !== similarItemsCacheAudience) {
    similarItemsCache.clear();
    similarItemsCacheAudience = audience;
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
): Promise<PlatformResult<SimilarItem[]>> {
  const id = itemId.trim();
  if (!id) {
    return { ok: false, status: 400, error: 'itemId required' };
  }
  const key = similarItemsCacheKey(id, limit);
  return similarItemsCache.getOrLoad(key, () => fetchSimilarItems(id, limit));
}

/** @internal test-only */
export function resetSimilarItemsCacheForTests(): void {
  similarItemsCache.clear();
  similarItemsCacheAudience = '';
}
