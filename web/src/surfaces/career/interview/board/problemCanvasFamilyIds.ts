export const FAMILY_PROBLEMS = [
  { id: 'prep-arrays-two-sum', title: 'Two Sum (unsorted)' },
  { id: 'prep-hash-maps-find-top-k-frequent-elements', title: 'Top K Frequent Elements' },
  { id: 'prep-prefix-sum-subarray-sum-equals-k', title: 'Subarray Sum Equals K' },
  {
    id: 'frequency-counts-core',
    title: 'Build a Frequency Table',
    pluginId: 'prep-hash-maps-get-all-element-counts',
  },
  { id: 'prep-trees-path-sum-to-k', title: 'Path Sum to K' },
  { id: 'prep-prefix-sum-continuous-subarray-sum', title: 'Continuous Subarray Sum' },
  {
    id: 'prep-trees-lowest-common-ancestor-of-a-binary-tree',
    title: 'Lowest Common Ancestor of a Binary Tree',
  },
  { id: 'prep-strings-find-first-unique-character', title: 'First Unique Character in a String' },
] as const;

/** The study canvas's Similarity tab, home of its similarity tree. */
export const SIMILARITY_PAGE = 'study-similarity-rooms';
/** Every similarity tree card's id: the prefix, then its problem's id. */
export const TREE_NODE_PREFIX = 'study-tree:';

const FAMILY_CANVAS_ALIASES = new Set(['subarray-sum-k-core']);

export function isFamilyStudyCanvas(itemId: string): boolean {
  return FAMILY_CANVAS_ALIASES.has(itemId) || FAMILY_PROBLEMS.some((entry) => entry.id === itemId);
}
