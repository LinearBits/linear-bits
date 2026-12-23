/**
 * Solution code for the side-by-side comparison.
 *
 * Reads only the audience-painted content API. Bundled plugin solutions are a
 * reference implementation, not an authorization boundary, and must never be
 * used as a fallback for a paid comparison surface.
 */
import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { problemContentIdForItem } from '@/content/catalog';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import type { Item } from '@/content/types';
import {
  isPrimaryChainVariant,
  solutionCodeVariants,
  type CodeVariant,
} from '@/domain/learn/codeVariants';
import { AsyncLruCache } from '@/lib/cache/asyncLruCache';
import { pullProblemSolutions } from '@/platform/api/contentApi';
import { loadDepthRooms } from '../depthRoomScene';
import {
  getContentBodyCacheEpoch,
  registerContentAudienceCacheClearer,
  subscribeContentBodyCacheEpoch,
} from '@/platform/api/contentBodyCache';
import {
  memoryRoomCacheAudience,
  subscribeMemoryRoomCacheInvalidation,
} from '@/platform/api/memoryRoomsApi';
import {
  DEPTH_ROOMS,
  PROBLEM_SCENES,
  usePremiumFeature,
} from '@/surfaces/learning/learn/premium/premiumFeatures';

const STANDALONE_AUTHOR_BEAST_ITEM_IDS: ReadonlySet<string> = new Set([
  'lc-4-median-of-two-sorted-arrays',
  'lc-410-split-array-largest-sum',
  'lc-862-shortest-subarray-with-sum-at-least-k',
  'lc-327-count-of-range-sum',
]);

function loadsLocalStandaloneSolutions(everyRoom: boolean): boolean {
  return import.meta.env.MODE !== 'test' && (everyRoom || import.meta.env.DEV);
}

export type MemoryRoomSolution = Readonly<{
  itemId: string;
  variants: readonly CodeVariant[];
  /** True when nothing could be resolved — no plugin chunk and no API row. */
  unavailable: boolean;
  /**
   * True when the read itself failed (offline / timeout / 5xx) rather than the
   * API answering with no published solution. The pane must not claim absence
   * on an outage — the two look identical once a failure flattens to null.
   */
  unreachable: boolean;
  /**
   * The API answered with its paywall and withheld the code for this viewer.
   * The solution exists; the pane must ask for the unlock, not claim absence.
   * The client's catalog verdict can disagree (a dev billing unlock, a plan
   * change in flight), so the server's own answer is the one shown.
   */
  locked?: boolean;
  unlock?: Item['unlock'];
}>;

const MEMORY_ROOM_SOLUTION_TOKEN = createRuntimeToken<AsyncLruCache<string, MemoryRoomSolution>>(
  'learning/memory-room-solution-cache',
);

function solutionCacheOf(runtime: AppRuntime): AsyncLruCache<string, MemoryRoomSolution> {
  return runtime.get(MEMORY_ROOM_SOLUTION_TOKEN, (rt) => {
    const cache = new AsyncLruCache<string, MemoryRoomSolution>({
      maxResolved: 16,
      ttlMs: 5 * 60_000,
      keep: (solution) => !solution.unavailable,
    });
    const clear = () => cache.clear();
    subscribeMemoryRoomCacheInvalidation(clear);
    registerContentAudienceCacheClearer(clear, rt);
    rt.onAccountReset(clear);
    return cache;
  });
}

function solutionCacheKey(
  itemId: string,
  contentId: string,
  allowLocalStandalone: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): { audienceKey: string; isStandalone: boolean; key: string } {
  const isStandalone = STANDALONE_AUTHOR_BEAST_ITEM_IDS.has(itemId);
  const audienceKey = memoryRoomCacheAudience(runtime);
  const key = audienceKey
    ? `${audienceKey}\0${isStandalone ? (allowLocalStandalone ? '1' : '0') : ''}\0${itemId}\0${contentId}`
    : '';
  return { audienceKey, isStandalone, key };
}

/** Synchronous read of an already-resolved, audience-matching solution from the LRU cache. */
export function peekMemoryRoomSolution(
  itemId: string,
  contentId: string,
  options?: Readonly<{ allowLocalStandalone?: boolean; runtime?: AppRuntime }>,
): MemoryRoomSolution | undefined {
  const runtime = options?.runtime ?? currentAppRuntime();
  const allowLocalStandalone =
    options?.allowLocalStandalone ?? loadsLocalStandaloneSolutions(false);
  const { key } = solutionCacheKey(itemId, contentId, allowLocalStandalone, runtime);
  if (!key) return undefined;
  return solutionCacheOf(runtime).peek(key);
}

export function loadMemoryRoomSolution(
  itemId: string,
  contentId: string,
  options?: Readonly<{ allowLocalStandalone?: boolean; runtime?: AppRuntime }>,
): Promise<MemoryRoomSolution> {
  const allowLocalStandalone =
    options?.allowLocalStandalone ?? loadsLocalStandaloneSolutions(false);
  const runtime = options?.runtime ?? currentAppRuntime();
  const { audienceKey, isStandalone, key } = solutionCacheKey(
    itemId,
    contentId,
    allowLocalStandalone,
    runtime,
  );
  const load = () => {
    if (isStandalone) {
      if (!allowLocalStandalone) {
        return Promise.resolve({ itemId, variants: [], unavailable: true, unreachable: false });
      }
      // Pro solutions: the entitlement-checked depth-room API in production,
      // the authoring modules in a local build. Never a bundled chunk.
      return loadDepthRooms(itemId).then(
        (lookup): MemoryRoomSolution => {
          if (audienceKey && memoryRoomCacheAudience(runtime) !== audienceKey) {
            return { itemId, variants: [], unavailable: true, unreachable: false };
          }
          const variants = solutionCodeVariants(lookup?.solutions ?? []);
          return { itemId, variants, unavailable: variants.length === 0, unreachable: false };
        },
        (): MemoryRoomSolution => ({
          itemId,
          variants: [],
          unavailable: true,
          unreachable: true,
        }),
      );
    }
    return pullProblemSolutions(contentId, itemId).then((result): MemoryRoomSolution => {
      // An account or entitlement switch can happen while the request is in
      // flight. Never deliver the previous audience's answer into the new tree.
      if (audienceKey && memoryRoomCacheAudience(runtime) !== audienceKey) {
        return { itemId, variants: [], unavailable: true, unreachable: false };
      }
      const unreachable = !result.ok && (result.status === 0 || result.status >= 500);
      const live = result.ok ? result.data : null;
      const variants = live && !live.locked ? solutionCodeVariants(live.solutions ?? []) : [];
      const locked =
        variants.length === 0 &&
        Boolean(live?.locked || (live?.unlock as { locked?: boolean } | undefined)?.locked);
      return {
        itemId,
        variants,
        unavailable: variants.length === 0,
        unreachable,
        ...(locked ? { locked: true, ...(live?.unlock ? { unlock: live.unlock } : {}) } : {}),
      };
    });
  };

  // No resolved auth/billing audience means there is no safe cache namespace.
  if (!key) return load();
  return solutionCacheOf(runtime).getOrLoad(key, load);
}

/** Keep the code on the approach encoded by the room. */
export function comparableSolutionVariants(
  variants: readonly CodeVariant[],
  approachId?: string,
): readonly CodeVariant[] {
  if (approachId) return variants.filter((variant) => variant.approachId === approachId);
  const primary = variants.filter(isPrimaryChainVariant);
  return primary.length > 0 ? primary : variants;
}

/** Prefer the chosen language within the reference approach's available ports. */
export function pickComparableVariant(
  variants: readonly CodeVariant[],
  preferredLang: string | undefined,
  approachId?: string,
): CodeVariant | undefined {
  const comparable = comparableSolutionVariants(variants, approachId);
  if (!comparable.length) return undefined;
  if (preferredLang) {
    const match = comparable.find(
      (variant) => (variant.lang ?? '').toLowerCase() === preferredLang.toLowerCase(),
    );
    if (match) return match;
  }
  return comparable[0];
}

/** Languages both sides can show, in the order the left pane offers them. */
export function sharedLanguages(
  left: readonly CodeVariant[],
  right: readonly CodeVariant[],
): readonly string[] {
  const rightLangs = new Set(right.map((variant) => (variant.lang ?? '').toLowerCase()));
  const seen = new Set<string>();
  const shared: string[] = [];
  for (const variant of left) {
    const lang = (variant.lang ?? '').toLowerCase();
    if (!lang || seen.has(lang) || !rightLangs.has(lang)) continue;
    seen.add(lang);
    shared.push(lang);
  }
  return shared;
}

/**
 * The solution for one problem (null while it loads) and a retry for a failed
 * read. A failed read is never cached, so `retry` only has to re-run the load.
 *
 * Shared by the Memory Rooms page and the per-problem dialog so the two read
 * the same audience-scoped cache without falling back to bundled paid code.
 */
export function useMemoryRoomSolution(
  subject: Readonly<{ itemId: string; pluginId?: string | undefined }> | null,
): { solution: MemoryRoomSolution | null; retry: () => void } {
  const runtime = useAppRuntime();
  const itemId = subject?.itemId;
  const pluginId = subject?.pluginId;
  const { allowed: scenesAllowed } = usePremiumFeature(PROBLEM_SCENES);
  const { allowed: depthRoomsAllowed } = usePremiumFeature(DEPTH_ROOMS);
  const allowLocalStandalone = loadsLocalStandaloneSolutions(scenesAllowed && depthRoomsAllowed);
  const cacheEpoch = useSyncExternalStore(
    subscribeContentBodyCacheEpoch,
    getContentBodyCacheEpoch,
    getContentBodyCacheEpoch,
  );

  const contentId = itemId
    ? problemContentIdForItem({
        id: itemId,
        ...(pluginId ? { pluginId } : {}),
      })
    : '';
  // Synchronously match the cache key so switching back to a recently viewed
  // problem (or reopening the dialog) renders immediately with no skeleton flash.
  const cachedSolution = itemId
    ? peekMemoryRoomSolution(itemId, contentId, { allowLocalStandalone, runtime })
    : undefined;

  const query = useMemo(
    () =>
      itemId
        ? accountQuery<MemoryRoomSolution>(
            [
              'learning',
              'memory-room-solution',
              itemId,
              contentId,
              allowLocalStandalone,
              cacheEpoch,
            ],
            async () => {
              const cached = peekMemoryRoomSolution(itemId, contentId, {
                allowLocalStandalone,
                runtime,
              });
              if (cached) return cached;
              try {
                return await loadMemoryRoomSolution(itemId, contentId, {
                  allowLocalStandalone,
                  runtime,
                });
              } catch {
                // A throw is an outage, not an absence: settle as unreachable so the
                // pane offers its retry instead of loading forever.
                return { itemId, variants: [], unavailable: true, unreachable: true };
              }
            },
            { staleTime: 0 },
          )
        : null,
    [allowLocalStandalone, cacheEpoch, contentId, itemId, runtime],
  );
  const result = useAccountQuery(query, { enabled: Boolean(itemId && !cachedSolution) });
  const refetch = result.refetch;
  const retry = useCallback(() => {
    void refetch();
  }, [refetch]);

  const currentSolution =
    itemId && result.data?.itemId === itemId ? result.data : (cachedSolution ?? null);
  return { solution: currentSolution, retry };
}
