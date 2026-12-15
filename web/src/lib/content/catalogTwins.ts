/**
 * The same interview problem imported twice under two ids, now merged into the
 * primary. Each secondary twin is a retired alias: the server lists the pair in
 * `public.item_aliases` (migration 375), which moved every learner row onto the
 * primary, and Learn folds the twin into the primary through
 * `LEGACY_ITEM_ALIASES` (`itemAliases.ts`). A learner catalog never lists the
 * twin, getItem opens the primary, local progress keyed by the twin merges into
 * it, and the twin's old public URL answers 301 with the primary's
 * (`publicProblemRedirects`).
 *
 * Only the alias is new: the twin's authored content (room art, scenes,
 * scribble specs) stays in the authoring corpus, untouched. The backend pins
 * its alias table to this list and to migration 375, so a pair added here
 * needs a new item_aliases migration in the same change.
 */
export const SAME_PROBLEM_TWINS: ReadonlyArray<
  Readonly<{ primary: string; twins: readonly string[] }>
> = [
  { primary: 'max-subarray-sum-k', twins: ['prep-arrays-max-sum-of-subarray-size-k'] },
  { primary: 'longest-substring', twins: ['prep-strings-longest-substring-with-unique'] },
  {
    primary: 'prep-stacks-queues-trapping-rain-water',
    twins: ['prep-arrays-trap-rain-water'],
  },
  { primary: 'minimum-window-substring-core', twins: ['prep-strings-min-window-substring'] },
  { primary: 'imp-49-kth-largest-element-in-an-array', twins: ['prep-hash-maps-find-kth-largest'] },
  {
    primary: 'prep-hash-maps-find-top-k-frequent-elements',
    twins: ['prep-sorting-top-k-frequent-elements'],
  },
  { primary: 'reverse-linked-list', twins: ['prep-linked-lists-reverse-linked-list'] },
  // The gallery room page is the richer one, so the statement twin points at it.
  { primary: 'trie-methods-core', twins: ['trie'] },
  { primary: 'prep-trees-binary-tree-right-side-view', twins: ['prep-trees-print-side-view'] },
  {
    primary: 'prep-trees-binary-tree-vertical-order-traversal',
    twins: ['prep-trees-print-vertical'],
  },
  {
    primary: 'prep-trees-serialize-and-deserialize-binary-tree',
    twins: ['prep-trees-serialize-and-deserialize'],
  },
  {
    primary: 'prep-design-find-median-from-data-stream',
    twins: ['prep-streams-io-find-median-in-stream'],
  },
  {
    primary: 'prep-matrices-longest-increasing-path-in-a-matrix',
    twins: ['prep-matrices-longest-increasing-path'],
  },
  { primary: 'prep-matrices-spiral-matrix', twins: ['prep-matrices-print-matrix-in-spiral-order'] },
  { primary: 'imp-44-word-search', twins: ['prep-matrices-word-search-on-board'] },
  { primary: 'imp-52-missing-number', twins: ['prep-math-find-missing-number'] },
  { primary: 'prep-math-multiply-strings', twins: ['prep-math-multiply-string-numbers'] },
  { primary: 'prep-math-power-two', twins: ['prep-math-is-binary'] },
];

const PRIMARY_BY_TWIN: ReadonlyMap<string, string> = new Map(
  SAME_PROBLEM_TWINS.flatMap(({ primary, twins }) => twins.map((twin) => [twin, primary])),
);

/** The primary a retired secondary twin merged into, when `itemId` is one. */
export function primaryTwinOf(itemId: string): string | undefined {
  return PRIMARY_BY_TWIN.get(itemId);
}
