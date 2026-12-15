import { getPackProblemSummary } from '@/core/pluginBoot';
import { primaryTwinOf } from '@/lib/content/catalogTwins';
import { canonicalProblemDifficulty } from './difficultyLevel';

/**
 * Catalog item ids whose slug differs from their underlying problem/plugin id.
 * Used when `isProProblemId` is called with an item id alone (before the full
 * catalog item or `pluginId` is available).
 */
const ITEM_TO_PLUGIN_ID: Readonly<Record<string, string>> = {
  'valid-palindrome-core': 'prep-strings-is-palindrome',
  'frequency-counts-core': 'prep-hash-maps-get-all-element-counts',
  'validate-parentheses-core': 'prep-stacks-queues-validate-parentheses',
  'trie-methods-core': 'prep-tries-implement-trie-methods',
  'sorted-matrix-search-core': 'prep-matrices-search-in-sorted-matrix',
  'department-salaries-core': 'prep-database-department-top-three-salaries',
  subsets: 'imp-26-subsets',
  'is-bipartite': 'imp-7-is-graph-bipartite',
  'number-of-islands': 'imp-24-number-of-islands',
  'topological-sort': 'imp-0-08-topological-sort-with-dfs',
  'course-schedule': 'imp-20-course-schedule',
  dijkstra: 'imp-6-find-shortest-path-with-dijkstra-s',
  'climbing-stairs': 'imp-58-climbing-stairs',
  'edit-distance': 'imp-61-edit-distance',
  'minimum-window-substring-core': 'prep-sliding-window-minimum-window-substring',
  'three-sum-core': 'prep-sorting-3sum',
  'merge-intervals-core': 'prep-intervals-merge-intervals',
  'subarray-sum-k-core': 'prep-prefix-sum-subarray-sum-equals-k',
  'powx-n-core': 'prep-math-powx-n',
  'file-line-iterator-core': 'prep-streams-io-file-line-iterator',
  'lru-cache-core': 'prep-design-lru-cache',
};

/**
 * Easy problems are open to everyone; Medium, Hard, and uncalibrated non-Easy
 * problems default to Pro unless a live catalog override (`accessTier: 'free'`)
 * says otherwise.
 */
export function isProProblemId(problemId: string | null | undefined): boolean {
  const trimmed = problemId?.trim();
  if (!trimmed) return false;
  const base = trimmed.includes('--') ? trimmed.slice(0, trimmed.indexOf('--')) : trimmed;
  const canonical = primaryTwinOf(base) ?? base;
  const pluginId = ITEM_TO_PLUGIN_ID[canonical] ?? canonical;

  const level = canonicalProblemDifficulty({ id: base, pluginId }, undefined);
  if (level) return level !== 'Easy';
  const packSummary = getPackProblemSummary(pluginId) ?? getPackProblemSummary(base);
  if (packSummary) {
    return packSummary.d !== 'Easy';
  }
  return false;
}
