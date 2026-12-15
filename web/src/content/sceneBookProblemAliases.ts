/**
 * Catalog ids that share a spread with an entry filed under another id.
 *
 * A spread is keyed by the memory-palace id it was authored against, and the
 * catalog often reaches the same algorithm through a different item — the DP
 * palace calls it `coin-change` while the course ships `imp-59-coin-change`.
 * Without this map the studio's Scene Book link disappears on exactly the
 * problems the book covers best. Keys are catalog ids; values are entry ids.
 * `sceneBookData.test.ts` checks every value is a real entry and every key is
 * not, so an alias can never shadow a spread of its own.
 */
export const SCENE_BOOK_PROBLEM_ALIASES: Readonly<Record<string, string>> = {
  // Dynamic programming: the memory palace names, reached through course items.
  'imp-59-coin-change': 'coin-change',
  'imp-63-0-1-knapsack': 'zero-one-knapsack',
  'imp-65-longest-common-subsequence': 'longest-common-subsequence',
  'imp-66-longest-increasing-subsequence': 'longest-increasing-subsequence',
  'imp-71-maximal-square': 'maximal-square',
  'imp-74-minimum-path-sum': 'minimum-path-sum',
  'imp-77-unique-paths': 'unique-paths',
  'imp-78-decode-ways': 'decode-ways',
  // The trees course teaches the same three trie methods as the tries volume.
  trie: 'trie-methods-core',
  'prep-tries-implement-trie-methods': 'trie-methods-core',
  // The sliding-window foundation is the strings volume's window, item for item.
  // Both the promoted pluginId and the course item id land on the strings spread.
  'minimum-window-substring-core': 'prep-strings-min-window-substring',
  'prep-sliding-window-minimum-window-substring': 'prep-strings-min-window-substring',
  // Promoted foundation problems: the spread is indexed under the item's
  // `pluginId`, so the catalog id needs an alias or the studio link, the
  // `#p/{id}` deep link, and `hasSceneBookEntry` all miss. Kept in step with the
  // catalog by the pluginId-parity test in `sceneBookData.test.ts`.
  'prep-strings-is-palindrome': 'valid-palindrome-core',
  'prep-prefix-sum-subarray-sum-equals-k': 'subarray-sum-k-core',
  'prep-sorting-3sum': 'three-sum-core',
  'prep-hash-maps-get-all-element-counts': 'frequency-counts-core',
  'prep-intervals-merge-intervals': 'merge-intervals-core',
  'prep-stacks-queues-validate-parentheses': 'validate-parentheses-core',
  'prep-matrices-search-in-sorted-matrix': 'sorted-matrix-search-core',
  'prep-math-powx-n': 'powx-n-core',
  'prep-design-lru-cache': 'lru-cache-core',
  'prep-database-department-top-three-salaries': 'department-salaries-core',
  'prep-streams-io-file-line-iterator': 'file-line-iterator-core',
  // Indexed memory-palace problems reached through their course item id.
  'imp-0-08-topological-sort-with-dfs': 'topological-sort',
  'imp-6-find-shortest-path-with-dijkstra-s': 'dijkstra',
  'imp-7-is-graph-bipartite': 'is-bipartite',
  'imp-20-course-schedule': 'course-schedule',
  'imp-24-number-of-islands': 'number-of-islands',
  'imp-26-subsets': 'subsets',
  'imp-58-climbing-stairs': 'climbing-stairs',
  'imp-61-edit-distance': 'edit-distance',
};
