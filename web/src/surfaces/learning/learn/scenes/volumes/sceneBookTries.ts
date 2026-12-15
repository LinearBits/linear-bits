import { requireTrieProblem } from '../problems/sceneTrieProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The corridor of lettered doors: every edge carries one character, every node
 * is exactly the prefix consumed to reach it, and the end-of-word ring is a
 * fact stored on the node rather than a consequence of the path existing. A
 * trie never holds a value in a slot — it only ever spells.
 */

const TRIE_METHODS_MOTIFS = [
  'lettered-edge',
  'prefix-node',
  'terminal-ring',
  'absent-door',
] as const satisfies readonly SceneMotifId[];

const DISTINCT_PALINDROMES_MOTIFS = [
  'suffix-fan',
  'prefix-node',
  'shared-stem',
  'path-spelling',
] as const satisfies readonly SceneMotifId[];

const LONGEST_REPEAT_MOTIFS = [
  'suffix-fan',
  'sorted-rails',
  'neighbour-pair',
  'matched-run',
  'running-best',
] as const satisfies readonly SceneMotifId[];

/** Prefix trees: walk the doors, ring the words, then hang every suffix on one. */
export const TRIE_SCENE_ENTRIES = [
  {
    problem: requireTrieProblem('trie-methods-core'),
    eyebrow: 'One letter per edge',
    method: 'Prefix walk · only search asks isEnd',
    accent: 'amber',
    requiredMotifIds: TRIE_METHODS_MOTIFS,
    samples: [
      {
        id: 'trie-methods-build-the-door',
        title: 'Build The Door',
        trigger: 'No door for t? Build it, then ring',
        story:
          'Inserting cat, the walk rides the lettered doors c and a onto the prefix landing ca, finds no t door, cuts one, and rings only the node cat.',
        art: drawn({
          archetype: 'trie',
          caption: 'one letter, one door',
          // Depth of each node: the number of characters consumed to reach it.
          values: [0, 1, 2, 3, 3],
          // The character on the edge that enters each node; the root enters from nowhere.
          labels: ['', 'c', 'a', 'r', 't'],
          // Parent of each node; the root is its own parent.
          secondary: [0, 0, 1, 2, 2],
          // The node itself is the prefix consumed so far.
          secondaryLabels: ['', 'c', 'ca', 'car', 'cat'],
          // End-of-word rings: car was stored earlier, cat is stored now.
          marks: [3, 4],
          focus: 4,
          band: { label: 'car was already stored' },
          note: 'insert cat',
        }),
        motifIds: TRIE_METHODS_MOTIFS,
      },
      {
        id: 'trie-methods-ring-or-nothing',
        title: 'Ring Or Nothing',
        trigger: 'Walk survived? That is startsWith',
        story:
          'Searching car rides three lettered doors onto a real prefix landing with no missing door anywhere along the way, yet no end-of-word ring sits there, so startsWith answers yes and search answers no.',
        art: drawn({
          archetype: 'trie',
          caption: 'landing without a ring',
          // The trie holds card, cat and do; car is only a landing on the way to card.
          values: [0, 1, 1, 2, 2, 3, 3, 4],
          labels: ['', 'c', 'd', 'a', 'o', 'r', 't', 'd'],
          secondary: [0, 0, 0, 1, 2, 3, 3, 5],
          secondaryLabels: ['', 'c', 'd', 'ca', 'do', 'car', 'cat', 'card'],
          marks: [4, 6, 7],
          focus: 5,
          band: { label: 'car is a landing, not a word' },
          note: 'search: false',
        }),
        motifIds: TRIE_METHODS_MOTIFS,
      },
      {
        id: 'trie-methods-no-such-door',
        title: 'Dead End',
        trigger: 'No child for b? Fail on the spot',
        story:
          'Searching cab rides two lettered doors to the prefix landing ca, where the b door simply does not exist, so the walk dies before any end-of-word ring is ever consulted.',
        art: drawn({
          archetype: 'chain',
          caption: 'the walk hits nothing',
          // Characters consumed: the corridor the query actually gets to walk.
          values: [0, 1, 2],
          labels: ['root', 'c', 'ca'],
          // Landings already behind the walk; `focus` is where it stands, so it
          // must stay unmarked or the standing node draws exactly like the rest.
          marks: [0, 1],
          focus: 2,
          cursors: [{ at: 2, label: 'need b', tone: 'pivot' }],
          band: { label: 'children[b] is missing' },
          note: 'fails at depth 2',
        }),
        motifIds: TRIE_METHODS_MOTIFS,
      },
    ],
  },
  {
    problem: requireTrieProblem('prep-tries-find-distinct-palindromic-sub'),
    eyebrow: 'Every substring, once',
    method: 'Suffix trie · one node per substring',
    accent: 'ice',
    requiredMotifIds: DISTINCT_PALINDROMES_MOTIFS,
    samples: [
      {
        id: 'distinct-palindromes-three-tails',
        title: 'Three Tails',
        trigger: 'Cut s at every index · keep the tails',
        story:
          'Cutting aba at each index gives the tails aba, ba and a, and every substring is a prefix of one tail, so all three tails enter one shared trie where their common prefixes collapse onto a single path before any two-ended palindrome test runs.',
        art: drawn({
          archetype: 'rail',
          caption: 'cut at every index',
          // Start index of each tail of "aba".
          values: [0, 1, 2],
          labels: ['a', 'b', 'a'],
          // The two positions that spell the same one-letter substring.
          marks: [0, 2],
          cursors: [
            { at: 0, label: 'aba', tone: 'left' },
            { at: 1, label: 'ba', tone: 'left' },
            { at: 2, label: 'a', tone: 'left' },
          ],
          band: { from: 0, to: 2, label: 'every substring is a prefix of a tail' },
          note: 'two a positions',
        }),
        motifIds: DISTINCT_PALINDROMES_MOTIFS,
      },
      {
        id: 'distinct-palindromes-node-per-string',
        title: 'Node Per String',
        trigger: 'Count nodes, never start pairs',
        story:
          'The three tails fan into one trie whose five prefix landings are the five distinct substrings, and the DFS counts a landing only when the string its path from the root spells reads the same from both ends.',
        art: drawn({
          archetype: 'trie',
          caption: 'one node, one substring',
          // 1 where the node's own string is a palindrome, 0 where it is not.
          values: [0, 1, 1, 0, 0, 1],
          labels: ['', 'a', 'b', 'b', 'a', 'a'],
          secondary: [0, 0, 0, 1, 2, 3],
          secondaryLabels: ['', 'a', 'b', 'ab', 'ba', 'aba'],
          marks: [1, 2, 5],
          focus: 5,
          band: { label: 'a, b and aba read both ways' },
          note: 'count = 3',
        }),
        motifIds: DISTINCT_PALINDROMES_MOTIFS,
      },
      {
        id: 'distinct-palindromes-counted-twice',
        title: 'Counted Twice',
        trigger: 'i, j loop finds a twice · wrong',
        story:
          'Both a positions spell the same one-letter string, so the start-pair loop counts it twice and answers four, while in the shared suffix trie those two paths collapse onto one stem and land on a single prefix node, keeping the distinct count at three.',
        art: drawn({
          archetype: 'rail',
          caption: 'start pairs double count',
          // Every (i, j) substring of "aba"; 1 marks the palindromic ones.
          values: [1, 0, 1, 1, 0, 1],
          labels: ['a', 'ab', 'aba', 'b', 'ba', 'a'],
          marks: [0, 2, 3, 5],
          cursors: [
            { at: 0, label: 'a', tone: 'read', step: 0 },
            { at: 5, label: 'a again', tone: 'read', step: 0 },
          ],
          band: { from: 0, to: 5, label: 'six pairs, five distinct strings' },
          note: 'answers 4, not 3',
        }),
        motifIds: DISTINCT_PALINDROMES_MOTIFS,
      },
    ],
  },
  {
    problem: requireTrieProblem('prep-tries-longest-repeated-substring'),
    eyebrow: 'Repeats hide between neighbors',
    method: 'Sorted suffixes · scan adjacent pairs',
    accent: 'amber',
    requiredMotifIds: LONGEST_REPEAT_MOTIFS,
    samples: [
      {
        id: 'longest-repeat-sorted-line-up',
        title: 'Sorted Line-Up',
        trigger: 'Sort the tails · compare neighbors',
        story:
          'Banana’s six tails stand in lexicographic order, and each neighboring pair is scored by its run of matching leading characters, so the best-so-far length climbs to three where ana sits beside anana.',
        art: drawn({
          archetype: 'rail',
          caption: 'order, then compare',
          // Characters this tail shares with the tail on its left.
          values: [0, 1, 3, 0, 0, 2],
          labels: ['a', 'ana', 'anana', 'banana', 'na', 'nana'],
          marks: [1, 2],
          cursors: [{ at: 2, label: 'lcp 3', tone: 'write', step: 0 }],
          band: { from: 1, to: 2, label: 'the winning neighbors' },
          note: 'answer: ana',
        }),
        motifIds: LONGEST_REPEAT_MOTIFS,
      },
      {
        id: 'longest-repeat-index-order-trap',
        title: 'Index Order',
        trigger: 'Neighbors in the string prove nothing',
        story:
          'Left in index order the six tails give every neighboring pair a matching run of zero characters, so the best-so-far length never leaves zero until the lexicographic sort stands ana beside anana.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'index order hides it',
          // Top lane: the tails left in index order, each numbered by what it
          // shares with the tail on its left — zero for every index-order pair.
          values: [0, 0, 0, 0, 0, 0],
          labels: ['banana', 'anana', 'nana', 'ana', 'na', 'a'],
          // Bottom lane: the same six tails sorted, with their real overlaps.
          secondary: [0, 1, 3, 0, 0, 2],
          secondaryLabels: ['a', 'ana', 'anana', 'banana', 'na', 'nana'],
          // The winning pair, gated lane to lane: anana (top 1 → sorted 2) and
          // ana (top 3 → sorted 1), two apart above and neighbours below.
          marks: [1, 3],
          secondaryMarks: [2, 1],
          cursors: [{ at: 2, label: 'now adjacent', tone: 'write', lane: 'bottom', step: 0 }],
          band: { from: 1, to: 3 },
          note: 'index lcps all 0',
        }),
        motifIds: LONGEST_REPEAT_MOTIFS,
      },
      {
        id: 'longest-repeat-nested-tails',
        title: 'Nested Tails',
        trigger: 'All tails nested? The answer is n-1',
        story:
          'In aaa every tail is a prefix of the next longer one, so all three share one stem of lettered doors; the sorted neighbors a, aa and then aa, aaa match one and then two letters before the shorter tail runs out, so the best-so-far length stops at two.',
        art: drawn({
          archetype: 'trie',
          caption: 'nested tails, one corridor',
          // Tails of "aaa" passing through each node: a, aa and aaa.
          values: [3, 3, 2, 1],
          labels: ['', 'a', 'a', 'a'],
          secondary: [0, 0, 1, 2],
          secondaryLabels: ['', 'a', 'aa', 'aaa'],
          // Every node is the end of a tail, so every node carries a ring.
          marks: [1, 2, 3],
          focus: 2,
          band: { label: 'aa is shared by two tails' },
          note: 'answer: aa',
        }),
        motifIds: [...LONGEST_REPEAT_MOTIFS, 'shared-stem', 'lettered-edge'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
