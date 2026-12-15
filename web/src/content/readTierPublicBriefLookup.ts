import type { Item } from './types';
import { problemContentIdForItem } from './catalog';
import { READ_TIER_PUBLIC_BRIEF_SHARD_LOADERS } from './_generated/readTierPublicBriefShards';
import {
  readTierPublicBriefShardIndex,
  type ReadTierPublicBrief,
} from './readTierPublicBriefContract';
import { hasOwn } from '@/lib/runtime/hasOwn';

export type { ReadTierPublicBrief };

type BriefTable = Readonly<Record<string, ReadTierPublicBrief>>;

const loadedShards = new Map<number, BriefTable>();
const pendingShards = new Map<number, Promise<BriefTable>>();

function loadShard(index: number): Promise<BriefTable> {
  const loaded = loadedShards.get(index);
  if (loaded) return Promise.resolve(loaded);
  let pending = pendingShards.get(index);
  if (!pending) {
    const loader = READ_TIER_PUBLIC_BRIEF_SHARD_LOADERS[index];
    pending = (loader ? loader() : Promise.resolve({ READ_TIER_PUBLIC_BRIEF_SHARD: {} })).then(
      (module) => {
        loadedShards.set(index, module.READ_TIER_PUBLIC_BRIEF_SHARD);
        return module.READ_TIER_PUBLIC_BRIEF_SHARD;
      },
    );
    // A failed chunk load stays retryable.
    pending.then(
      () => pendingShards.delete(index),
      () => pendingShards.delete(index),
    );
    pendingShards.set(index, pending);
  }
  return pending;
}

/** The keys a catalog item's brief may be filed under, in lookup order. */
function briefKeysFor(item: Item): string[] {
  return [item.id, item.pluginId, problemContentIdForItem(item)].filter((key): key is string =>
    Boolean(key),
  );
}

/** This item's brief in a whole table — for build scripts and tests that hold every shard. */
export function publicBriefIn(table: BriefTable, item: Item): ReadTierPublicBrief | undefined {
  for (const key of briefKeysFor(item)) {
    if (hasOwn(table, key)) return table[key];
  }
  return undefined;
}

/** Load the shards that can hold this item's brief (at most three). */
export async function loadPublicBriefShardsFor(item: Item): Promise<void> {
  const indexes = new Set(briefKeysFor(item).map(readTierPublicBriefShardIndex));
  await Promise.all([...indexes].map(loadShard));
}

/** Load every shard — for catalog-wide readers such as the memory hubs. */
export async function loadAllPublicBriefShards(): Promise<void> {
  await Promise.all(READ_TIER_PUBLIC_BRIEF_SHARD_LOADERS.map((_, index) => loadShard(index)));
}

/** One brief by its exact key, loading only that key's shard. */
export async function loadReadTierPublicBrief(
  key: string,
): Promise<ReadTierPublicBrief | undefined> {
  const table = await loadShard(readTierPublicBriefShardIndex(key));
  return hasOwn(table, key) ? table[key] : undefined;
}

/**
 * Synchronous lookup over the shards already loaded. Callers that need a given
 * item's brief await {@link loadPublicBriefShardsFor} first.
 */
export function publicBriefFor(item: Item): ReadTierPublicBrief | undefined {
  for (const key of briefKeysFor(item)) {
    const table = loadedShards.get(readTierPublicBriefShardIndex(key));
    if (table && hasOwn(table, key)) return table[key];
  }
  return undefined;
}
