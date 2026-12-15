import type { ProblemDojoSeed, ProblemDojoSeedShard } from './problemDojoSeedTypes';

interface SeedShardModule {
  PROBLEM_DOJO_SEEDS: ProblemDojoSeedShard;
}

const shardModules = import.meta.glob<SeedShardModule>('./_generated/problemDojoSeedShard*.ts', {
  eager: true,
});

/** Full authored corpus for integrity tests; never import from production code. */
export const authoringProblemDojoSeeds: ProblemDojoSeedShard = Object.assign(
  {},
  ...Object.values(shardModules).map((module) => module.PROBLEM_DOJO_SEEDS),
);

export function authoringProblemDojoSeed(pluginId: string): ProblemDojoSeed | undefined {
  return authoringProblemDojoSeeds[pluginId.trim().toLowerCase()];
}
