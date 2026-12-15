/// <reference types="vite/client" />
import type { ProblemModule, ProblemSimulator } from './types';

export type { ProblemSimulator, ProblemModule } from './types';

const moduleLoaders = import.meta.glob<ProblemModule>([
  './problems/*.tsx',
  '!./problems/*.test.tsx',
]);
const pendingByKey = new Map<string, Promise<ProblemSimulator | undefined>>();

const SIMULATED = new Set(['dynamic-programming', 'graph', 'backtracking', 'binary-search']);

/**
 * Simulators whose file slug is not a `-suffix` of their manifest id (the ids
 * are truncated or reworded titles). The manifest-id fallback below would still
 * find them, but only by importing every simulator first; mapping them here
 * keeps opening one of these problems to a single chunk. `runtime.test.ts`
 * fails when a simulator is unreachable or resolves to the wrong file.
 */
const modulePathOverrides: Record<string, string> = {
  'imp-0-03-find-shortest-path-with-bfs': './problems/find-shortest-path-bfs.tsx',
  'imp-0-05-has-path-from-source-to-destination': './problems/has-path-source-dest.tsx',
  'imp-0-06-print-all-paths-from-source-to-destination': './problems/print-all-paths.tsx',
  'imp-0-07-shortest-distance-from-all-buildings': './problems/shortest-distance-all-buildings.tsx',
  'imp-0-08-topological-sort-with-dfs': './problems/topological-sort-dfs.tsx',
  'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati':
    './problems/shortest-path-grid-obstacles.tsx',
  'imp-12-shortest-path-in-binary-matrix': './problems/shortest-path-binary-matrix.tsx',
  'imp-14-the-earliest-moment-when-everyone-become-friends':
    './problems/earliest-moment-friends.tsx',
  'imp-15-find-all-possible-recipes-from-given-supplies': './problems/find-all-recipes.tsx',
  'imp-16-detonate-the-maximum-bombs': './problems/detonate-maximum-bombs.tsx',
  'imp-19-maximum-score-of-a-node-sequence': './problems/maximum-score-node-sequence.tsx',
  'imp-25-critical-connections-in-a-network': './problems/critical-connections.tsx',
  'imp-28-combination-of-subset-strings': './problems/combination-subset-strings.tsx',
  'imp-36-letter-combinations-of-a-phone-number': './problems/letter-combinations.tsx',
  'imp-37-maximum-length-of-a-concatenated-string-with-uni':
    './problems/max-length-concat-unique.tsx',
  'imp-39-different-ways-to-add-parentheses': './problems/different-ways-add-parens.tsx',
  'imp-4-floyd-city-of-blinding-lights': './problems/floyd-city-blinding-lights.tsx',
  'imp-42-cartesian-product-of-multiple-arrays': './problems/cartesian-product.tsx',
  'imp-43-permutations': './problems/permutations-string.tsx',
  'imp-46-search-in-rotated-sorted-array': './problems/search-rotated.tsx',
  'imp-47-maximum-length-of-ribbon-cut': './problems/max-length-ribbon-cut.tsx',
  'imp-48-find-smallest-letter-greater-than-target': './problems/smallest-letter-greater.tsx',
  'imp-49-kth-largest-element-in-an-array': './problems/kth-largest.tsx',
  'imp-51-missing-number-in-arithmetic-progression': './problems/missing-number-ap.tsx',
  'imp-53-find-first-and-last-position-of-element-in-sorte': './problems/find-first-last.tsx',
  'imp-55-leftmost-column-with-at-least-a-one': './problems/leftmost-column-one.tsx',
  'imp-56-squares-of-a-sorted-array': './problems/squares-sorted-array.tsx',
  'imp-57-check-if-an-original-string-exists-given-two-enc':
    './problems/original-string-exists.tsx',
  'imp-6-find-shortest-path-with-dijkstra-s': './problems/find-shortest-path-dijkstra.tsx',
  'imp-63-0-1-knapsack': './problems/knapsack-01.tsx',
  'imp-72-maximum-and-sum-of-array': './problems/maximum-and-sum.tsx',
  'imp-73-maximum-number-of-points-with-cost': './problems/maximum-points-with-cost.tsx',
  'imp-75-minimum-deletions-to-make-string-balanced': './problems/minimum-deletions-balanced.tsx',
  'imp-79-partition-array-into-two-arrays-to-minimize-sum-':
    './problems/partition-minimize-difference.tsx',
  'imp-81-range-sum-query-2d-immutable': './problems/range-sum-query-2d.tsx',
};

/** The loader the override map or suffix rule picks — exported so the test can pin it. */
export function moduleLoaderById(manifestId: string): (() => Promise<ProblemModule>) | undefined {
  const override = modulePathOverrides[manifestId];
  if (override) return moduleLoaders[override];

  const matches = Object.entries(moduleLoaders)
    .filter(([path]) => {
      const slug = path.slice('./problems/'.length, -'.tsx'.length);
      return manifestId === slug || manifestId.endsWith(`-${slug}`);
    })
    .sort(([left], [right]) => right.length - left.length);
  return matches[0]?.[1];
}

// Filenames are often shorter than the manifest id (`knapsack-01.tsx` for
// `imp-63-0-1-knapsack`), and a suffix hit can be the wrong file
// (`permutations.tsx` vs `permutations-string.tsx`). The exported manifestId
// is the real key; the override map and suffix lookup stay as the cheap path
// that avoids importing every simulator.
let manifestLoaders: Promise<Map<string, () => Promise<ProblemModule>>> | undefined;

function loadersByManifestId(): Promise<Map<string, () => Promise<ProblemModule>>> {
  manifestLoaders ??= Promise.all(
    Object.values(moduleLoaders).map(async (load) => {
      const module = await load();
      return module?.manifestId && module.simulator ? ([module.manifestId, load] as const) : null;
    }),
  ).then(
    (rows) => {
      const map = new Map<string, () => Promise<ProblemModule>>();
      for (const row of rows) if (row) map.set(row[0], row[1]);
      return map;
    },
    (error: unknown) => {
      // One failed chunk must not poison every later lookup until a reload.
      manifestLoaders = undefined;
      throw error;
    },
  );
  return manifestLoaders;
}

function loadWith(
  key: string,
  load: (() => Promise<ProblemModule>) | undefined,
  accept: (module: ProblemModule) => boolean,
): Promise<ProblemSimulator | undefined> {
  const cached = pendingByKey.get(key);
  if (cached) return cached;
  if (!load) return Promise.resolve(undefined);

  const pending = load()
    .then((module) => (module?.simulator && accept(module) ? module.simulator : undefined))
    .finally(() => {
      if (pendingByKey.get(key) === pending) pendingByKey.delete(key);
    });
  pendingByKey.set(key, pending);
  return pending;
}

export function loadSimulator(
  manifestId: string,
  _title: string,
  category: string,
): Promise<ProblemSimulator | undefined> {
  if (!SIMULATED.has(category)) return Promise.resolve(undefined);
  const direct = moduleLoaderById(manifestId);
  return loadWith(`id:${manifestId}`, direct, (module) => module.manifestId === manifestId).then(
    async (simulator) => {
      if (simulator) return simulator;
      const load = (await loadersByManifestId()).get(manifestId);
      if (!load || load === direct) return undefined;
      return loadWith(
        `id:${manifestId}:manifest`,
        load,
        (module) => module.manifestId === manifestId,
      );
    },
  );
}

export function invalidateSimulator(id?: string): void {
  manifestLoaders = undefined;
  if (!id) {
    pendingByKey.clear();
    return;
  }
  pendingByKey.delete(`id:${id}`);
  pendingByKey.delete(`id:${id}:manifest`);
}
