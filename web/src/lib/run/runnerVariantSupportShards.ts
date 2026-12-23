import { once } from '@/lib/utils/pureMemo';
import {
  RUNNER_VARIANT_SUPPORT_PLAN_DIGEST,
  RUNNER_VARIANT_SUPPORT_SCHEMA_VERSION,
  RUNNER_VARIANT_SUPPORT_SHARD_LOADERS,
} from './runnerVariantSupport/index.generated';
import { RUNNER_VARIANT_SUPPORT_SHARD_COUNT } from './runnerVariantSupportSharding';

export type RunnerVariantSupportShard = {
  readonly RUNNER_VARIANT_SUPPORT_SHARD: Readonly<Record<string, unknown>>;
  readonly RUNNER_SNIPPET_SUPPORT_SHARD: Readonly<Record<string, unknown>>;
};

/** The always-loaded header: schema, a real plan digest, and one loader per shard. */
export const RUNNER_VARIANT_SUPPORT_MANIFEST_VALID =
  RUNNER_VARIANT_SUPPORT_SCHEMA_VERSION === 1 &&
  /^[a-f0-9]{64}$/.test(RUNNER_VARIANT_SUPPORT_PLAN_DIGEST) &&
  !/^0{64}$/.test(RUNNER_VARIANT_SUPPORT_PLAN_DIGEST) &&
  RUNNER_VARIANT_SUPPORT_SHARD_LOADERS.length === RUNNER_VARIANT_SUPPORT_SHARD_COUNT;

const shardLoaderState = once(() => ({
  loaded: new Map<number, RunnerVariantSupportShard>(),
  pending: new Map<number, Promise<RunnerVariantSupportShard | null>>(),
}));

/** Resolves to the shard, or null when its chunk failed to load (a later call retries). */
export function loadRunnerVariantSupportShard(
  index: number,
): Promise<RunnerVariantSupportShard | null> {
  const { loaded: loadedShards, pending: pendingShards } = shardLoaderState();
  const loaded = loadedShards.get(index);
  if (loaded) return Promise.resolve(loaded);
  const pending = pendingShards.get(index);
  if (pending) return pending;
  const loader = RUNNER_VARIANT_SUPPORT_SHARD_LOADERS[index];
  const request = (
    loader ? loader() : Promise.reject(new Error(`No runner support shard ${index}`))
  )
    .then((shard: RunnerVariantSupportShard) => {
      loadedShards.set(index, shard);
      return shard;
    })
    .catch(() => null)
    .finally(() => {
      pendingShards.delete(index);
    });
  pendingShards.set(index, request);
  return request;
}

/** The shard if it has already resolved; null until then. */
export function loadedRunnerVariantSupportShard(index: number): RunnerVariantSupportShard | null {
  return shardLoaderState().loaded.get(index) ?? null;
}
