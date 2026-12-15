import { normalizeProblemDojoSeedPluginId, problemDojoSeedShardIndex } from './problemDojoSeedHash';
import type { ProblemDojoDefinition } from './problemDojoTypes';
import type { ProblemDojoSeedShard } from './problemDojoSeedTypes';

const shardLoaders = import.meta.glob<{ PROBLEM_DOJO_SEEDS: ProblemDojoSeedShard }>(
  './_generated/problemDojoSeedShard*.ts',
);

function shardLoaderFor(
  pluginId: string,
): (() => Promise<{ PROBLEM_DOJO_SEEDS: ProblemDojoSeedShard }>) | undefined {
  const suffix = `problemDojoSeedShard${String(problemDojoSeedShardIndex(pluginId)).padStart(2, '0')}.ts`;
  const match = Object.entries(shardLoaders).find(([path]) => path.endsWith(suffix));
  return match?.[1];
}

/** Load the definition payload only after an exact Problem Dojo is opened. */
export async function loadProblemDojoDefinition(
  pluginId: string | null | undefined,
): Promise<ProblemDojoDefinition | undefined> {
  const normalized = normalizeProblemDojoSeedPluginId(pluginId);
  if (!normalized) return undefined;
  const loader = shardLoaderFor(normalized);
  if (!loader) return undefined;
  const { PROBLEM_DOJO_SEEDS } = await loader();
  const seed = PROBLEM_DOJO_SEEDS[normalized];
  if (!seed) return undefined;
  const { buildProblemDojoDefinition } = await import('./buildProblemDojoDefinition');
  return buildProblemDojoDefinition(seed, seed.brief);
}
