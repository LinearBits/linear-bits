import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GENERATED_PROBLEM_BRIEFS } from '../../src/content/_generated/problemBriefs';
import {
  PROBLEM_DOJO_SEED_SHARD_COUNT,
  normalizeProblemDojoSeedPluginId,
  problemDojoSeedShardIndex,
} from '../../src/content/dojo/problem/problemDojoSeedHash';
import { PROBLEM_DOJO_AUTHORED_TRAINING } from '../../src/content/dojo/problem/problemDojoCatalog';
import {
  buildProblemDojoTrainingModel,
  type ProblemDojoTrainingModel,
} from '../../src/content/dojo/problem/problemDojoTraining';
import type {
  ProblemDojoSeed,
  ProblemDojoSeedBrief,
} from '../../src/content/dojo/problem/problemDojoSeedTypes';
import {
  PROBLEM_ARCADE_UNMATCHED_ALGORITHM_IDS,
  PROBLEM_ARCADE_UNMATCHED_DESIGN_IDS,
  problemArcadeEngineFor,
} from '../../src/content/dojo/problem-arcade/problemArcadeEngines';
import type { ProblemArcadeEngineKind } from '../../src/content/dojo/problem-arcade/problemArcadeEngines';
import { PLUGIN_META } from '../../src/plugins/_generated/pluginMeta';
import { reviewedProblemDojoEdgeSignals } from '../lib/problemDojoLegacyQuizMigration.mts';

// These algorithms have no matching keyboard engine; do not route them to a game that teaches a different method.
const PROBLEM_ARCADE_UNMAPPED_ALLOWLIST = [
  ...new Set([
    'imp-17-maximal-network-rank',
    'imp-19-maximum-score-of-a-node-sequence',
    ...PROBLEM_ARCADE_UNMATCHED_ALGORITHM_IDS,
    ...PROBLEM_ARCADE_UNMATCHED_DESIGN_IDS,
    'prep-database-customer-order-counts',
    'prep-database-customers-above-average-spend',
    'prep-database-customers-without-orders',
    'prep-database-department-top-three-salaries',
    'prep-database-duplicate-active-emails',
    'prep-database-employee-department-roster',
    'prep-database-latest-order-per-customer',
    'prep-database-managers-with-two-reports',
    'prep-database-monthly-payment-totals',
    'prep-database-reporting-hierarchy-depth',
    'prep-database-second-highest-distinct-salary',
  ]),
].sort();
const AUTHORED_ARCADE_ENGINES: Readonly<Record<string, ProblemArcadeEngineKind>> = {
  'binary-search': 'bisect',
  'binary-search-recursive': 'bisect',
  'imp-60-coin-change-ii': 'sack',
  'imp-62-filling-bookcase-shelves': 'seam',
  'prep-linked-lists-deep-copy-random-pointers': 'vault',
  'prep-strings-find-all-subset-words': 'tally',
  'prep-strings-find-first-unique-character': 'tally',
  'prep-trees-binary-tree-zigzag-level-order-traversal': 'tiers',
  // Pair-sum on a sorted row is the Pincer game's complete move.
  'two-sum-sorted': 'pincer',
};

const workspaceRoot = fileURLToPath(new URL('../..', import.meta.url));
// These reviewed fields predate the generator's source inputs; keep them as authored data.
const editorial = JSON.parse(
  readFileSync(
    join(workspaceRoot, 'src/content/dojo/problem/problemDojoSeedEditorial.json'),
    'utf8',
  ),
) as {
  seeds: Record<string, Partial<Pick<ProblemDojoSeed, 'summary' | 'brief' | 'training'>>>;
  arcadeEngines: Record<string, ProblemArcadeEngineKind>;
};
const PROBLEM_DOJO_SEED_EDITORIAL = editorial.seeds;
const PROBLEM_ARCADE_ENGINE_EDITORIAL = editorial.arcadeEngines;
const outDir = join(workspaceRoot, 'src/content/dojo/problem/_generated');
const arcadeOutDir = join(workspaceRoot, 'src/content/dojo/problem-arcade/_generated');
// Keep reviewed lessons as source overrides so regeneration preserves their authored gates.
const authoredOverrides = JSON.parse(
  readFileSync(join(workspaceRoot, 'scripts/data/problem-dojo-authored-overrides.json'), 'utf8'),
) as Record<string, unknown>;
if (Object.keys(authoredOverrides).length !== 76) {
  throw new Error('Problem Dojo authored override count changed unexpectedly');
}

function applyAuthoredOverride<T>(base: T, override: unknown, path: string): T {
  if (override && typeof override === 'object' && !Array.isArray(override)) {
    if (!base || typeof base !== 'object' || Array.isArray(base)) {
      throw new Error(`Problem Dojo authored override shape differs at ${path}`);
    }
    const merged = { ...(base as Record<string, unknown>) };
    for (const [key, value] of Object.entries(override)) {
      if (!(key in merged)) throw new Error(`Unknown Problem Dojo authored field: ${path}.${key}`);
      merged[key] = applyAuthoredOverride(merged[key], value, `${path}.${key}`);
    }
    return merged as T;
  }
  if (Array.isArray(override) !== Array.isArray(base)) {
    throw new Error(`Problem Dojo authored override array shape differs at ${path}`);
  }
  return override as T;
}
const check = process.argv.includes('--check');
const onlyIdsArg = process.argv.find((arg) => arg.startsWith('--only-ids='));
const onlyIds = onlyIdsArg
  ? new Set(onlyIdsArg.slice('--only-ids='.length).split(',').filter(Boolean))
  : null;
if (onlyIdsArg && !onlyIds?.size) throw new Error('--only-ids requires at least one plugin id');
const briefPluginIds = new Set<string>();
for (const rawId of Object.keys(GENERATED_PROBLEM_BRIEFS)) {
  const id = normalizeProblemDojoSeedPluginId(rawId);
  if (!id) throw new Error(`Problem Dojo brief has an empty plugin id: ${JSON.stringify(rawId)}`);
  if (briefPluginIds.has(id)) throw new Error(`Duplicate Problem Dojo brief plugin id: ${id}`);
  briefPluginIds.add(id);
}

function compactBrief(pluginId: string): ProblemDojoSeedBrief | undefined {
  const brief = GENERATED_PROBLEM_BRIEFS[pluginId];
  if (!brief) return undefined;
  const caseNotes = [
    ...new Set(
      brief.cases
        .map((problemCase) => problemCase.note?.trim() || problemCase.output?.trim())
        .filter((signal): signal is string => Boolean(signal)),
    ),
  ];
  return {
    statements: brief.statements,
    ...(brief.pattern ? { pattern: brief.pattern } : {}),
    ...(brief.recipe ? { recipe: brief.recipe } : {}),
    ...(caseNotes.length ? { caseNotes } : {}),
  };
}

const seeds: ProblemDojoSeed[] = [];
const seen = new Set<string>();
for (const meta of PLUGIN_META) {
  const id = normalizeProblemDojoSeedPluginId(meta.id);
  if (!id) throw new Error(`Problem Dojo seed has an empty plugin id: ${JSON.stringify(meta.id)}`);
  if (seen.has(id)) throw new Error(`Duplicate Problem Dojo seed plugin id: ${id}`);
  seen.add(id);
}
for (const id of Object.keys(PROBLEM_DOJO_SEED_EDITORIAL)) {
  if (!seen.has(id)) throw new Error(`Curated Problem Dojo seed has no plugin metadata: ${id}`);
}
const reviewedEdges = reviewedProblemDojoEdgeSignals(GENERATED_PROBLEM_BRIEFS);

for (const meta of PLUGIN_META) {
  const id = normalizeProblemDojoSeedPluginId(meta.id);
  if (!id) throw new Error(`Problem Dojo seed has an empty plugin id: ${JSON.stringify(meta.id)}`);
  const baseBrief = compactBrief(id);
  if (!baseBrief?.pattern || !baseBrief.recipe || !baseBrief.caseNotes?.length) {
    throw new Error(`Problem Dojo seed ${id} requires a pattern, recipe, and visible case note`);
  }
  const editorial = PROBLEM_DOJO_SEED_EDITORIAL[id];
  const brief = editorial?.brief ?? baseBrief;
  if (!brief.pattern || !brief.recipe || !brief.caseNotes?.length) {
    throw new Error(`Problem Dojo seed ${id} has an incomplete curated brief`);
  }
  const authoredEdge = reviewedEdges[id];
  const training =
    editorial?.training ??
    PROBLEM_DOJO_AUTHORED_TRAINING[id] ??
    buildProblemDojoTrainingModel(meta, authoredEdge ? { ...baseBrief, authoredEdge } : baseBrief);
  // Truncation leaves an ellipsis at the END of a string; a mid-sentence one
  // ("positions k, 2k, 3k, … from the head") is authored notation.
  if (id.startsWith('prep-') && /(?:…|\.\.\.)"/.test(JSON.stringify(training))) {
    throw new Error(`Problem Dojo seed ${id} contains truncated learner copy`);
  }
  if (training.family === 'state-machine') {
    throw new Error(`Problem Dojo seed ${id} requires a specialized training family`);
  }
  if (
    training.complexity.time === 'input-dependent time' ||
    training.complexity.space === 'input-dependent auxiliary space'
  ) {
    throw new Error(`Problem Dojo seed ${id} requires explicit time and space complexity`);
  }
  if (training.invariant === training.statement || brief.caseNotes.includes(training.guardrail)) {
    throw new Error(`Problem Dojo seed ${id} has a summary invariant or sample-output guardrail`);
  }
  for (const [kind, gate] of Object.entries(training.gates)) {
    if (new Set(gate.distractors.map((choice) => choice.toLowerCase())).size !== 3) {
      throw new Error(`Problem Dojo seed ${id}:${kind} requires three distinct misconceptions`);
    }
  }
  const baseSeed: ProblemDojoSeed = {
    id,
    title: meta.title,
    difficulty: meta.difficulty,
    tags: meta.tags,
    summary: editorial?.summary ?? PROBLEM_DOJO_AUTHORED_TRAINING[id]?.statement ?? meta.summary,
    group: meta.group,
    ...(meta.pattern ? { pattern: meta.pattern } : {}),
    ...(meta.timeComplexity ? { timeComplexity: meta.timeComplexity } : {}),
    ...(meta.spaceComplexity ? { spaceComplexity: meta.spaceComplexity } : {}),
    training,
    ...(brief ? { brief } : {}),
  };
  seeds.push(
    authoredOverrides[id] ? applyAuthoredOverride(baseSeed, authoredOverrides[id], id) : baseSeed,
  );
}
for (const id of Object.keys(authoredOverrides)) {
  if (!seen.has(id)) throw new Error(`Orphan Problem Dojo authored override: ${id}`);
}
seeds.sort((left, right) => left.id.localeCompare(right.id));
if (onlyIds) {
  const known = new Set(seeds.map((seed) => seed.id));
  for (const id of onlyIds) if (!known.has(id)) throw new Error(`Unknown --only-ids plugin: ${id}`);
}
const missingBriefs = [...seen].filter((id) => !briefPluginIds.has(id));
const orphanBriefs = [...briefPluginIds].filter((id) => !seen.has(id));
if (missingBriefs.length || orphanBriefs.length) {
  throw new Error(
    `Problem Dojo meta/brief drift: ${missingBriefs.length} missing briefs, ${orphanBriefs.length} orphan briefs`,
  );
}

const shards = Array.from(
  { length: PROBLEM_DOJO_SEED_SHARD_COUNT },
  () => ({}) as Record<string, ProblemDojoSeed>,
);
for (const seed of seeds) {
  const shard = shards[problemDojoSeedShardIndex(seed.id)];
  if (!shard) throw new Error(`Missing Problem Dojo seed shard for ${seed.id}`);
  shard[seed.id] = seed;
}

if (!check) mkdirSync(outDir, { recursive: true });
const stale: string[] = [];
for (let index = 0; index < PROBLEM_DOJO_SEED_SHARD_COUNT; index += 1) {
  const suffix = String(index).padStart(2, '0');
  const target = join(outDir, `problemDojoSeedShard${suffix}.ts`);
  const prefix =
    `// AUTO-GENERATED by scripts/build-problem-dojo-seeds.mts — do not edit by hand.\n` +
    `// Run \`npm run build-problem-dojo-seeds\` after plugin metadata or problem briefs change.\n` +
    `import type { ProblemDojoSeedShard } from '../problemDojoSeedTypes';\n\n` +
    `export const PROBLEM_DOJO_SEEDS: ProblemDojoSeedShard = `;
  const current = existsSync(target) ? readFileSync(target, 'utf8') : null;
  const generatedShard = shards[index];
  if (!generatedShard) throw new Error(`Missing generated Problem Dojo shard ${index}`);
  const selected = onlyIds ? Object.keys(generatedShard).filter((id) => onlyIds.has(id)) : null;
  if (selected && !selected.length) continue;
  if (selected && current && !current.startsWith(prefix)) {
    throw new Error(`Cannot update unrecognized Problem Dojo shard: ${target}`);
  }
  const outputShard =
    selected && current
      ? (JSON.parse(current.slice(prefix.length).trim().replace(/;$/, '')) as Record<
          string,
          ProblemDojoSeed
        >)
      : generatedShard;
  if (selected) for (const id of selected) outputShard[id] = generatedShard[id];
  const source = `${prefix}${JSON.stringify(outputShard, null, 2)};\n`;
  if (current === source) continue;
  if (check) stale.push(target);
  else writeFileSync(target, source);
}

const arcadeEngines: Record<string, string> = {};
for (const seed of seeds) {
  // The named technique wins over the family default: every kind of dynamic
  // programming is one family, but the games drill them separately.
  const engine =
    AUTHORED_ARCADE_ENGINES[seed.id] ??
    problemArcadeEngineFor(
      {
        id: seed.id,
        pattern: seed.training.pattern,
        recipe: seed.brief?.recipe,
        title: seed.title,
      },
      seed.training.family,
    );
  if (engine) arcadeEngines[seed.id] = engine;
}
for (const [id, engine] of Object.entries(PROBLEM_ARCADE_ENGINE_EDITORIAL)) {
  if (!(id in arcadeEngines))
    throw new Error(`Curated Problem Arcade engine has no mapped seed: ${id}`);
  arcadeEngines[id] = engine;
}
const unmappedArcade = seeds
  .map((seed) => seed.id)
  .filter((id) => !(id in arcadeEngines))
  .sort();
if (JSON.stringify(unmappedArcade) !== JSON.stringify(PROBLEM_ARCADE_UNMAPPED_ALLOWLIST)) {
  throw new Error(
    `Problem Arcade unmapped allowlist drift: ${unmappedArcade.join(', ') || '(none)'}`,
  );
}

mkdirSync(arcadeOutDir, { recursive: true });
const arcadeTarget = join(arcadeOutDir, 'problemArcadeIndex.ts');
const arcadePrefix =
  `// AUTO-GENERATED by scripts/build-problem-dojo-seeds.mts — do not edit by hand.\n` +
  `// Run \`npm run build-problem-dojo-seeds\` after plugin metadata or problem briefs change.\n` +
  `import type { ProblemArcadeEngineKind } from '../problemArcadeEngines';\n\n` +
  `/** Plugin id → the keyboard game that problem's algorithm family plays as. */\n` +
  `export const PROBLEM_ARCADE_ENGINES: Readonly<Record<string, ProblemArcadeEngineKind>> = `;
const currentArcade = existsSync(arcadeTarget) ? readFileSync(arcadeTarget, 'utf8') : null;
if (onlyIds && currentArcade && !currentArcade.startsWith(arcadePrefix)) {
  throw new Error(`Cannot update unrecognized Problem Arcade index: ${arcadeTarget}`);
}
const outputArcadeEngines =
  onlyIds && currentArcade
    ? (JSON.parse(currentArcade.slice(arcadePrefix.length).trim().replace(/;$/, '')) as Record<
        string,
        string
      >)
    : arcadeEngines;
if (onlyIds) {
  for (const id of onlyIds) {
    if (arcadeEngines[id]) outputArcadeEngines[id] = arcadeEngines[id];
    else delete outputArcadeEngines[id];
  }
}
const arcadeSource = `${arcadePrefix}${JSON.stringify(outputArcadeEngines, null, 2)};\n`;
if (currentArcade !== arcadeSource) {
  if (check) stale.push(arcadeTarget);
  else writeFileSync(arcadeTarget, arcadeSource);
}

const pluginIdsTarget = join(outDir, 'problemDojoPluginIds.ts');
const pluginIdsSource =
  `// AUTO-GENERATED by scripts/build-problem-dojo-seeds.mts — do not edit by hand.\n` +
  `// Run \`npm run build-problem-dojo-seeds\` after plugin metadata or problem briefs change.\n\n` +
  `export const AUTHORED_PROBLEM_DOJO_PLUGIN_IDS = ${JSON.stringify(
    seeds.map((seed) => seed.id),
    null,
    2,
  )} as const;\n`;
const currentPluginIds = existsSync(pluginIdsTarget) ? readFileSync(pluginIdsTarget, 'utf8') : null;
if (!onlyIds && currentPluginIds !== pluginIdsSource) {
  if (check) stale.push(pluginIdsTarget);
  else writeFileSync(pluginIdsTarget, pluginIdsSource);
}

// Authored training overrides, sharded like the seeds so the runtime rebuild of
// one problem's seed reads a few KB instead of the whole hand-authored catalog.
const authoredTrainingIds = Object.keys(PROBLEM_DOJO_AUTHORED_TRAINING).sort();
const authoredTrainingShards = Array.from(
  { length: PROBLEM_DOJO_SEED_SHARD_COUNT },
  () => ({}) as Record<string, ProblemDojoTrainingModel>,
);
for (const id of authoredTrainingIds) {
  if (normalizeProblemDojoSeedPluginId(id) !== id) {
    throw new Error(`Authored Problem Dojo training key is not a normalized plugin id: ${id}`);
  }
  authoredTrainingShards[problemDojoSeedShardIndex(id)]![id] = PROBLEM_DOJO_AUTHORED_TRAINING[id]!;
}
const authoredTrainingBanner =
  `// AUTO-GENERATED by scripts/build-problem-dojo-seeds.mts — do not edit by hand.\n` +
  `// Run \`npm run build-problem-dojo-seeds\` after editing PROBLEM_DOJO_AUTHORED_TRAINING in problemDojoCatalog.ts.\n`;
const authoredTrainingFiles: Array<[string, string]> = authoredTrainingShards.map(
  (shard, index) => [
    join(outDir, `problemDojoAuthoredTrainingShard${String(index).padStart(2, '0')}.ts`),
    authoredTrainingBanner +
      `import type { ProblemDojoTrainingModel } from '../problemDojoTraining';\n\n` +
      `export const AUTHORED_TRAINING: Readonly<Record<string, ProblemDojoTrainingModel>> = ${JSON.stringify(shard, null, 2)};\n`,
  ],
);
authoredTrainingFiles.push([
  join(outDir, 'problemDojoAuthoredTraining.ts'),
  authoredTrainingBanner +
    `import type { ProblemDojoTrainingModel } from '../problemDojoTraining';\n` +
    `import { problemDojoSeedShardIndex } from '../problemDojoSeedHash';\n\n` +
    `type AuthoredTrainingShard = { AUTHORED_TRAINING: Readonly<Record<string, ProblemDojoTrainingModel>> };\n\n` +
    `/** Normalized plugin ids with an authored training override. */\n` +
    `const AUTHORED_TRAINING_IDS: ReadonlySet<string> = new Set(${JSON.stringify(authoredTrainingIds, null, 2)});\n\n` +
    `const LOADERS: readonly (() => Promise<AuthoredTrainingShard>)[] = [\n` +
    authoredTrainingShards
      .map(
        (_, index) =>
          `  () => import('./problemDojoAuthoredTrainingShard${String(index).padStart(2, '0')}'),\n`,
      )
      .join('') +
    `];\n\n` +
    `/** The authored override for one normalized plugin id, loading only its shard. */\n` +
    `export async function loadAuthoredProblemDojoTraining(\n` +
    `  pluginId: string,\n` +
    `): Promise<ProblemDojoTrainingModel | undefined> {\n` +
    `  if (!AUTHORED_TRAINING_IDS.has(pluginId)) return undefined;\n` +
    `  const loader = LOADERS[problemDojoSeedShardIndex(pluginId)];\n` +
    `  if (!loader) return undefined;\n` +
    `  const { AUTHORED_TRAINING } = await loader();\n` +
    `  return AUTHORED_TRAINING[pluginId];\n` +
    `}\n`,
]);
for (const [target, source] of authoredTrainingFiles) {
  const current = existsSync(target) ? readFileSync(target, 'utf8') : null;
  if (current === source) continue;
  if (check) stale.push(target);
  else writeFileSync(target, source);
}

if (stale.length) {
  console.error(
    `Problem Dojo generated files are out of date (${stale.length}); run \`npm run build-problem-dojo-seeds\`.`,
  );
  process.exit(1);
}

const distribution = shards.map((shard) => Object.keys(shard).length);
console.log(
  `${check ? '✓ verified' : '✓ wrote'} ${seeds.length} Problem Dojo seeds across ${PROBLEM_DOJO_SEED_SHARD_COUNT} shards (${Math.min(...distribution)}–${Math.max(...distribution)} seeds each).`,
);
console.log(
  `✓ mapped ${Object.keys(arcadeEngines).length} of ${seeds.length} problems onto a keyboard arcade game; ` +
    `${unmappedArcade.length} unmatched algorithms explicitly allowlisted (${unmappedArcade.join(', ')}).`,
);
console.log(
  `✓ preserved ${Object.keys(reviewedEdges).length} reviewed Problem Dojo edge insights.`,
);
