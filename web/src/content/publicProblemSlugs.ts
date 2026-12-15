import { hasOwn } from '@/lib/runtime/hasOwn';

/**
 * Public URL slugs for problems whose item id reads badly in an address bar:
 * cut off by the import's length limit (`…-eliminati`, `…-minimize-sum-`) or
 * named for something other than the problem (`prep-math-power-x-of-y` is
 * "Integer Power").
 *
 * Only the URL changes. Learner records (progress, reviews, marks, notes, room
 * records — ~35 tables) stay keyed by the item id, and so do room hashes
 * (`#p/{id}`), share images and every API call. `/learn/problems/{slug}`
 * resolves back to the id; the old `/learn/problems/{id}` answers 301 from the
 * production server (`public/seo-redirects.json`) and is replaced in place by
 * the client.
 *
 * Each slug is the problem's canonical title, slugged. A published slug is a
 * URL: never change or remove one — add a redirect instead.
 */
export const PUBLIC_PROBLEM_SLUGS: Readonly<Record<string, string>> = Object.freeze({
  'three-sum-core': '3sum',
  'prep-linked-lists-detect-loop': 'linked-list-cycle-ii',
  'prep-trees-get-height': 'maximum-depth-of-binary-tree',
  'prep-trees-is-bst': 'validate-binary-search-tree',
  'prep-strings-shortest-subarray-contains-all': 'minimum-size-subarray-sum',
  'prep-math-power-x-of-y': 'integer-power',
  'imp-28-combination-of-subset-strings': 'all-length-k-strings-from-a-character-set',
  'prep-strings-min-insertions-to-form-palin': 'minimum-insertions-to-form-a-palindrome',
  'prep-tries-find-distinct-palindromic-sub': 'find-distinct-palindromic-substrings',
  'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati':
    'shortest-path-in-a-grid-with-obstacles-elimination',
  'imp-37-maximum-length-of-a-concatenated-string-with-uni':
    'maximum-length-of-a-concatenated-string-with-unique-characters',
  'imp-53-find-first-and-last-position-of-element-in-sorte':
    'find-first-and-last-position-of-element-in-sorted-array',
  'imp-57-check-if-an-original-string-exists-given-two-enc':
    'check-if-an-original-string-exists-given-two-encoded-strings',
  'imp-79-partition-array-into-two-arrays-to-minimize-sum-':
    'partition-array-into-two-arrays-to-minimize-sum-difference',
});

const ITEM_ID_BY_SLUG: ReadonlyMap<string, string> = new Map(
  Object.entries(PUBLIC_PROBLEM_SLUGS).map(([itemId, slug]) => [slug, itemId]),
);

/** The `/learn/problems/{segment}` segment a problem is published under. */
export function publicProblemSlug(itemId: string): string {
  return hasOwn(PUBLIC_PROBLEM_SLUGS, itemId) ? (PUBLIC_PROBLEM_SLUGS[itemId] ?? itemId) : itemId;
}

/** The item id a public URL segment names: the slug's id, else the segment itself. */
export function itemIdForPublicProblemSlug(segment: string): string {
  return ITEM_ID_BY_SLUG.get(segment) ?? segment;
}
