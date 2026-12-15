import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical tries memory records.
 *
 * Arrays and DP own memory palaces that the Scene Book adapts, and graphs are
 * authored directly in `sceneGraphProblems.ts`. Tries have neither: the data
 * structure memory hub *generates* its three trie cards from
 * `problemBriefs.ts`, which yields templated prose ("During <Pattern>, preserve
 * this rule…", "Execute the core move…"). A scene built on that would be a
 * memorable picture wrapped around unmemorable text, so the records below are
 * authored by hand and are the canonical source for the tries topic. The two
 * hand-written overrides in `dataStructureMemoryCardManifest.ts` (`trie`,
 * `prep-tries-longest-repeated-substring`) were the starting point and are
 * sharpened here; if that manifest is ever rewritten it should import from this
 * file rather than restate an invariant.
 *
 * Ids are the memory-hub card ids for `memory-hub-tries`; `studioItemId`
 * carries the catalog plugin id that "Open problem" resolves when it differs.
 */
const TRIE_SCENE_PROBLEMS = [
  {
    id: 'trie-methods-core',
    family: 'prefix-tree',
    title: 'Implement trie methods',
    invariant:
      'After consuming k characters you stand at the one node whose root path spells exactly that prefix, so reaching a node proves the prefix was inserted and only its end-of-word flag proves a word finished there.',
    steps: [
      'Walk from the root taking children[c], one character per edge.',
      'insert: create the missing child before descending, and set isEnd on the node the last character lands on.',
      'search and startsWith share that walk: startsWith answers "did the walk survive", search answers "did it survive and is isEnd set".',
    ],
    mnemonic: 'One character, one edge; only search asks isEnd.',
    pitfall:
      'Letting search return true because the walk survived — after inserting "apple", the walk for "app" reaches a real node, so without the isEnd test every prefix is reported as a stored word and search collapses into startsWith.',
    edgeCases: [
      'Inserting a word that is a prefix of an existing one ("app" after "apple") allocates no nodes at all; it only flips isEnd on a node that already exists.',
      'The empty string sits at the root: startsWith("") is always true, and search("") is true only if isEnd was set on the root itself.',
      'A missing edge must fail the walk immediately rather than step into the absent child — a 26-slot array also assumes lowercase a–z, so any other alphabet needs a larger array or a hash map.',
      'Deleting is not the mirror of inserting: clearing isEnd is enough, and pruning a node is only safe when it has no children and no other word ends at it.',
    ],
    timeComplexity: 'O(L) per insert, search, and startsWith for a word of length L',
    spaceComplexity: 'O(total characters inserted) for the trie, O(1) per query',
    studioItemId: 'prep-tries-implement-trie-methods',
  },
  {
    id: 'prep-tries-find-distinct-palindromic-sub',
    family: 'suffix-index',
    title: 'Find distinct palindromic substrings',
    invariant:
      'Every substring of s is a prefix of some suffix of s, so once all n suffixes share one trie each node is exactly one distinct substring — distinctness is the structure, not a seen-set.',
    steps: [
      'Insert all n suffixes s[i:] into a single trie; shared paths collapse repeated substrings onto one node.',
      'DFS from the root carrying the characters on the current path — that string is the substring this node stands for.',
      'Count the node when its path string reads the same in both directions, and keep extending the DFS past it.',
    ],
    mnemonic: 'Every substring is a prefix of a suffix; one node, one distinct string.',
    pitfall:
      'Counting occurrences instead of distinct strings — the (i, j) double loop finds "a" twice in "aba" and answers 4. Deduplication comes from the shared trie path, so the count must run over nodes, never over start positions.',
    edgeCases: [
      'Single characters are palindromes: "aba" answers 3 (a, b, aba), and "aabb" answers 4 (a, b, aa, bb).',
      '"aaaa" is one long path and answers n — a, aa, aaa, aaaa, one palindrome per depth.',
      '"abcd" also answers n, but only its n single letters count — every longer path under the n root branches (ab, abc, …) fails the test.',
      'The empty string has no substrings and answers 0; do not seed the count with the root node.',
    ],
    timeComplexity:
      'O(n³) as written: O(n²) trie nodes, each rebuilding and rescanning a path string of length up to n (O(n²) only with an O(1) incremental check such as rolling hashes)',
    spaceComplexity: 'O(n²) trie nodes, O(n) DFS stack',
  },
  {
    id: 'prep-tries-longest-repeated-substring',
    family: 'suffix-index',
    title: 'Longest repeated substring',
    invariant:
      'A substring repeats exactly when two distinct suffixes share it as a prefix, and after a lexicographic sort the longest prefix any two suffixes share is also shared by some adjacent pair — so scanning adjacent pairs misses nothing.',
    steps: [
      'Form the n suffixes s[i:] and sort them lexicographically — Go substrings share the original bytes, while the Python and Java slices copy them.',
      'Walk adjacent sorted pairs and count their matching leading characters — that is their longest common prefix.',
      'Track the largest such length and return the prefix it names; an all-zero scan means no repeat.',
    ],
    mnemonic: 'Sort the suffixes; the repeat hides between neighbors.',
    pitfall:
      'Comparing suffixes at adjacent starting positions rather than adjacent sorted positions — "banana" puts "ana" and "anana" side by side only after the sort, and index order never would.',
    edgeCases: [
      'No repeat at all ("abcd"): every adjacent LCP is 0, so return the empty string rather than a stray one-character slice.',
      'Occurrences are allowed to overlap: "banana" answers "ana", whose two copies share a character.',
      '"aaaa" gives nested suffixes whose top adjacent LCP is n − 1, so the answer is "aaa" — the repeat can be almost the whole string.',
      'Ties happen: in "aabb" both "a" and "b" repeat, so either is a correct answer; the strict > keeps the first maximum in sorted order, "a".',
    ],
    timeComplexity:
      'O(n² log n) as written: the sort makes O(n log n) comparisons of up to n characters, and the adjacent-pair scan adds O(n²) at worst (a suffix array plus Kasai’s LCP array would bring it to O(n log n))',
    spaceComplexity:
      'O(n) when the suffixes are views or start indices (Go substrings); O(n²) when each suffix is copied (the Python and Java versions)',
  },
] as const satisfies readonly SceneProblem[];

type TrieSceneProblemId = (typeof TRIE_SCENE_PROBLEMS)[number]['id'];

/**
 * The trees course also ships a `trie` item (plugin id `trie`) that teaches the
 * same three methods; it resolves to the prefix-tree record rather than a
 * second copy of the same invariant.
 */
const ID_ALIASES: Readonly<Record<string, TrieSceneProblemId>> = {
  trie: 'trie-methods-core',
  'prep-tries-implement-trie-methods': 'trie-methods-core',
};

const BY_ID = new Map<string, SceneProblem>(
  TRIE_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireTrieProblem(id: string): SceneProblem {
  const problem = BY_ID.get(ID_ALIASES[id] ?? id);
  if (!problem) throw new Error(`Scene Book trie problem is missing: ${id}`);
  return problem;
}
