import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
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

interface PublicBriefShardState {
  loadedShards: Map<number, BriefTable>;
  pendingShards: Map<number, Promise<BriefTable>>;
}

const PUBLIC_BRIEF_SHARDS_TOKEN = createRuntimeToken<PublicBriefShardState>(
  'content/readTierPublicBriefLookup',
);

function shardStateFor(runtime: AppRuntime): PublicBriefShardState {
  return runtime.get(PUBLIC_BRIEF_SHARDS_TOKEN, () => ({
    loadedShards: new Map(),
    pendingShards: new Map(),
  }));
}

function importShard(index: number): Promise<BriefTable> {
  const loader = READ_TIER_PUBLIC_BRIEF_SHARD_LOADERS[index];
  return (loader ? loader() : Promise.resolve({ READ_TIER_PUBLIC_BRIEF_SHARD: {} })).then(
    (module) => module.READ_TIER_PUBLIC_BRIEF_SHARD,
  );
}

function loadShard(index: number, runtime: AppRuntime = currentAppRuntime()): Promise<BriefTable> {
  const { loadedShards, pendingShards } = shardStateFor(runtime);
  const loaded = loadedShards.get(index);
  if (loaded) return Promise.resolve(loaded);
  let pending = pendingShards.get(index);
  if (!pending) {
    pending = importShard(index).then((table) => {
      loadedShards.set(index, table);
      return table;
    });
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
export async function loadPublicBriefShardsFor(
  item: Item,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<void> {
  const indexes = new Set(briefKeysFor(item).map(readTierPublicBriefShardIndex));
  await Promise.all([...indexes].map((index) => loadShard(index, runtime)));
}

/** Load every shard — for catalog-wide readers such as the memory hubs. */
export async function loadAllPublicBriefShards(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<void> {
  await Promise.all(
    READ_TIER_PUBLIC_BRIEF_SHARD_LOADERS.map((_, index) => loadShard(index, runtime)),
  );
}

/** One brief by its exact key, loading only that key's shard. */
export async function loadReadTierPublicBrief(
  key: string,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<ReadTierPublicBrief | undefined> {
  const table = await loadShard(readTierPublicBriefShardIndex(key), runtime);
  return hasOwn(table, key) ? table[key] : undefined;
}

/**
 * Synchronous lookup over the shards already loaded on `runtime`. Callers that
 * need a given item's brief await {@link loadPublicBriefShardsFor} first.
 */
export function publicBriefFor(
  item: Item,
  runtime: AppRuntime = currentAppRuntime(),
): ReadTierPublicBrief | undefined {
  const { loadedShards } = shardStateFor(runtime);
  for (const key of briefKeysFor(item)) {
    const table = loadedShards.get(readTierPublicBriefShardIndex(key));
    if (table && hasOwn(table, key)) return table[key];
  }
  return undefined;
}
