/**
 * Compact input-bound chips for problem briefs.
 * Priority: curated override → generated → tag/title inference.
 */

export type BriefConstraintSource = {
  id: string;
  title?: string;
  summary?: string;
  tags?: readonly string[];
  pattern?: string;
};

/** Hand-tuned bounds for high-traffic / memory-hub problems. */
import { CURATED_CONSTRAINTS_A } from './briefConstraintsCuratedA';
import { CURATED_CONSTRAINTS_B } from './briefConstraintsCuratedB';
import { CURATED_CONSTRAINTS_C } from './briefConstraintsCuratedC';

export const CURATED_CONSTRAINTS: Readonly<Record<string, readonly string[]>> = {
  ...CURATED_CONSTRAINTS_A,
  ...CURATED_CONSTRAINTS_B,
  ...CURATED_CONSTRAINTS_C,
};

function haystackOf(source: BriefConstraintSource): string {
  return [
    source.id,
    source.title ?? '',
    source.summary ?? '',
    source.pattern ?? '',
    ...(source.tags ?? []),
  ]
    .join(' ')
    .toLowerCase();
}

function tagSet(source: BriefConstraintSource): Set<string> {
  return new Set((source.tags ?? []).map((tag) => tag.trim().toLowerCase()).filter(Boolean));
}

function hasAny(haystack: string, needles: readonly string[]): boolean {
  return needles.some((needle) => haystack.includes(needle));
}

/** `bst` must be its own token — as a plain substring it matches "substring". */
function mentionsBst(haystack: string): boolean {
  return /(^|[^a-z])bst([^a-z]|$)/.test(haystack);
}

function pushUnique(out: string[], chip: string | undefined): void {
  if (!chip) return;
  const trimmed = chip.trim();
  if (!trimmed || out.includes(trimmed)) return;
  out.push(trimmed);
}

function stringCharsetChip(haystack: string): string {
  if (hasAny(haystack, ['parenthes', 'bracket', '()', 'valid paren'])) return 'chars ∈ ()';
  if (hasAny(haystack, ['binary string', 'bits', '0/1 string', 'generate binary'])) {
    return 'chars ∈ {0, 1}';
  }
  if (hasAny(haystack, ['lr string', 'swap adjacent in lr'])) return 'chars ∈ LRX';
  if (hasAny(haystack, ['string balanced', 'balanced string'])) return 'chars ∈ ab';
  if (hasAny(haystack, ['ip address', 'restore ip'])) return 'digits and dots';
  if (hasAny(haystack, ['strobogrammatic'])) return 'digits 0–9';
  if (hasAny(haystack, ['decode string', 'encoded string', 'expression add'])) {
    return 'letters, digits, brackets';
  }
  if (
    hasAny(haystack, [
      'digit',
      'decode way',
      'numeric',
      'number string',
      'time difference',
      'big string number',
      'multiply string',
      'add two big',
      'atoi',
      'string to integer',
    ])
  ) {
    return 'digits 0–9';
  }
  if (hasAny(haystack, ['regular expression', 'regex', 'wildcard'])) {
    return 'letters plus . *';
  }
  if (
    hasAny(haystack, [
      'lowercase',
      'a-z',
      'anagram',
      'palindrome',
      'ransom',
      'isomorphic',
      'word break',
      'word ladder',
      'common prefix',
      'shifted string',
      'alien',
      'dictionary',
      'string chain',
      'concatenated string',
      'unique character',
      'permutation',
      'subset string',
      'sentence',
    ]) ||
    haystack.includes('prep-strings')
  ) {
    return 'a–z only';
  }
  if (hasAny(haystack, ['letter', 'alphabet', 'words', 'word'])) return 'English letters';
  return 'ASCII text';
}

function designChips(haystack: string, out: string[]): void {
  pushUnique(out, '1 ≤ ops ≤ 10⁵');
  if (hasAny(haystack, ['stack', 'queue', 'deque'])) {
    pushUnique(out, '−10⁹ ≤ val ≤ 10⁹');
  } else if (hasAny(haystack, ['hash', 'map', 'dict', 'lru', 'lfu', 'cache'])) {
    pushUnique(out, '−10⁹ ≤ key, val ≤ 10⁹');
  } else if (hasAny(haystack, ['heap', 'priority'])) {
    pushUnique(out, '−10⁹ ≤ val ≤ 10⁹');
  } else if (hasAny(haystack, ['trie', 'word'])) {
    pushUnique(out, 'a–z keys');
  } else {
    pushUnique(out, '−10⁹ ≤ key/val ≤ 10⁹');
  }
}

/** Infer compact problem bounds from tags/title when nothing is authored. */
export function inferBriefConstraints(source: BriefConstraintSource): string[] {
  const haystack = haystackOf(source);
  const tags = tagSet(source);
  const out: string[] = [];

  const isGrid =
    tags.has('grid') ||
    hasAny(haystack, ['matrix', 'grid', 'board', 'image', 'island', 'sudoku', 'queen']);
  const isTrie = tags.has('trie') || /(^|[\s-])trie([\s-]|$)/.test(haystack);
  const isTree =
    !isTrie &&
    (tags.has('tree') || hasAny(haystack, ['binary-tree', 'binary tree']) || mentionsBst(haystack));
  const isLinkedList =
    tags.has('linked-list') || hasAny(haystack, ['linked-list', 'linked list', 'listnode']);
  const isGraph =
    tags.has('graph') ||
    tags.has('union-find') ||
    tags.has('topological-sort') ||
    tags.has('dijkstra') ||
    tags.has('mst') ||
    hasAny(haystack, [
      'graph',
      'edges',
      'adjacency',
      'course schedule',
      'alien dictionary',
      'word ladder',
      'similar string group',
    ]);
  // Avoid false positives from titles like "smallest letter greater than target".
  const isString =
    tags.has('string') ||
    hasAny(haystack, [
      'string',
      'substring',
      'anagram',
      'palindrome',
      'word break',
      'word ladder',
      'parentheses',
      'ransom',
      'isomorphic',
    ]) ||
    source.id.startsWith('prep-strings');
  const isIntervals =
    tags.has('intervals') || hasAny(haystack, ['interval', 'meeting', 'calendar']);
  const isBacktracking =
    tags.has('backtracking') ||
    hasAny(haystack, ['permutation', 'combination', 'subset', 'sudoku']);
  const isMath =
    tags.has('math') ||
    tags.has('bitmask') ||
    tags.has('bit-manipulation') ||
    hasAny(haystack, ['prime', 'factorial', 'pow(', 'sqrt', 'modulo', 'digit dp']);
  const isHeap =
    tags.has('heap') || tags.has('priority-queue') || hasAny(haystack, ['heap', 'kth']);
  const isDesign = tags.has('design');
  const isStackQueue =
    tags.has('stack') || tags.has('queue') || hasAny(haystack, ['stack', 'queue', 'monotonic']);
  const isDp = tags.has('dynamic-programming') || tags.has('dp');
  const isSorted = hasAny(haystack, ['sorted', 'non-decreasing', 'nondecreasing', 'ascending']);
  const isTwoSeq = hasAny(haystack, [
    'two array',
    'two-array',
    'two sorted',
    'nums1',
    'nums2',
    'intersection of two',
    'merge two',
    'of two sorted',
  ]);
  const isPositive = hasAny(haystack, ['positive', 'non-negative', 'nonnegative', 'natural']);
  const isBinaryMatrix = hasAny(haystack, [
    'binary matrix',
    '0/1',
    '0-1',
    'ones and zeros',
    'island',
    'maximal square',
    'maximal rectangle',
  ]);
  const isSmallN =
    isBacktracking ||
    hasAny(haystack, ['n-queens', 'n queens', 'sudoku', 'permutation', 'combination', 'subset']);

  if (isGrid) {
    pushUnique(out, isSmallN && haystack.includes('queen') ? '1 ≤ n ≤ 9' : '1 ≤ R, C ≤ 10³');
    pushUnique(
      out,
      isBinaryMatrix || haystack.includes('island') ? 'cells ∈ {0, 1}' : '−10⁹ ≤ cell ≤ 10⁹',
    );
    if (haystack.includes('sudoku')) pushUnique(out, '9×9 board');
  } else if (isTrie) {
    pushUnique(out, '1 ≤ words ≤ 10⁴');
    pushUnique(out, '1 ≤ |word| ≤ 10³');
    pushUnique(out, 'a–z only');
  } else if (isTree) {
    pushUnique(out, '0 ≤ nodes ≤ 10⁴');
    pushUnique(out, '−10⁹ ≤ val ≤ 10⁹');
    if (mentionsBst(haystack) || haystack.includes('binary search tree')) {
      pushUnique(out, 'BST ordered');
    }
  } else if (isLinkedList) {
    pushUnique(out, '0 ≤ nodes ≤ 10⁴');
    pushUnique(out, '−10⁹ ≤ val ≤ 10⁹');
    if (haystack.includes('cycle')) pushUnique(out, 'may contain a cycle');
  } else if (isGraph) {
    if (hasAny(haystack, ['word ladder', 'similar string', 'alien dictionary'])) {
      pushUnique(out, '1 ≤ |words| ≤ 5000');
      pushUnique(out, 'equal word lengths');
      pushUnique(out, 'a–z only');
    } else {
      pushUnique(out, '1 ≤ n ≤ 10⁴');
      pushUnique(out, '0 ≤ edges ≤ 10⁵');
      if (hasAny(haystack, ['dijkstra', 'shortest path', 'distance'])) {
        // Dijkstra's greedy settle is only sound for non-negative weights.
        pushUnique(out, '0 ≤ weight ≤ 10⁴');
      } else if (hasAny(haystack, ['weight', 'cost', 'bellman', 'floyd'])) {
        pushUnique(out, '−10⁴ ≤ weight ≤ 10⁴');
      }
    }
  } else if (isIntervals) {
    pushUnique(out, '1 ≤ n ≤ 10⁴ intervals');
    pushUnique(out, '−10⁹ ≤ start ≤ end ≤ 10⁹');
  } else if (isDesign) {
    designChips(haystack, out);
  } else if (isString || (isStackQueue && hasAny(haystack, ['string', 'decode', 'parenthes']))) {
    if (isSmallN) {
      pushUnique(out, '1 ≤ n ≤ 15');
    } else if (
      isDp &&
      hasAny(haystack, ['edit', 'lcs', 'subsequence', 'regex', 'regular expression'])
    ) {
      pushUnique(out, '1 ≤ n, m ≤ 1000');
    } else {
      pushUnique(out, '1 ≤ n ≤ 10⁵');
    }
    pushUnique(out, stringCharsetChip(haystack));
    if (isDp) pushUnique(out, 'answer fits 32-bit int');
  } else if (
    (isMath || tags.has('math')) &&
    (isString ||
      hasAny(haystack, ['string number', 'multiply string', 'big string', 'string to integer']))
  ) {
    pushUnique(out, '1 ≤ n, m ≤ 10⁴');
    pushUnique(out, 'digit strings');
  } else if (isMath && !tags.has('array') && !isHeap && !isDp) {
    if (hasAny(haystack, ['prime', 'factor', 'sieve'])) {
      pushUnique(out, '1 ≤ n ≤ 10⁷');
    } else if (hasAny(haystack, ['perfect square', 'square'])) {
      pushUnique(out, '1 ≤ n ≤ 10⁴');
    } else if (hasAny(haystack, ['pow', 'power', 'exponent'])) {
      pushUnique(out, '−100 ≤ x ≤ 100');
      pushUnique(out, '−2³¹ ≤ n ≤ 2³¹−1');
    } else {
      pushUnique(out, '1 ≤ n ≤ 10⁹');
    }
    pushUnique(out, isPositive ? 'n ≥ 1' : 'result fits 64-bit int');
  } else if (isHeap) {
    pushUnique(out, '1 ≤ n ≤ 10⁵');
    pushUnique(out, '−10⁹ ≤ aᵢ ≤ 10⁹');
    if (haystack.includes('kth') || /\bk\b/.test(haystack)) pushUnique(out, '1 ≤ k ≤ n');
  } else if (isStackQueue && !isString) {
    pushUnique(out, '1 ≤ n ≤ 10⁵');
    pushUnique(out, '−10⁹ ≤ aᵢ ≤ 10⁹');
  } else {
    // Default sequence / array / dp / binary-search / sorting family.
    if (isTwoSeq) {
      pushUnique(out, isSmallN ? '1 ≤ n, m ≤ 20' : '1 ≤ n, m ≤ 10⁵');
    } else if (isDp && hasAny(haystack, ['path', 'grid', 'matrix'])) {
      pushUnique(out, '1 ≤ m, n ≤ 100');
    } else {
      pushUnique(out, isSmallN ? '1 ≤ n ≤ 15' : '1 ≤ n ≤ 10⁵');
    }
    if (isPositive) {
      pushUnique(out, 'aᵢ ≥ 0');
    } else {
      pushUnique(out, '−10⁹ ≤ aᵢ ≤ 10⁹');
    }
    if (isSorted) pushUnique(out, 'sorted ascending');
    if (isDp) pushUnique(out, 'answer fits 32-bit int');
  }

  // Shared refinements when we still have room.
  if (out.length < 3 && isSorted && !out.some((chip) => chip.includes('sorted'))) {
    pushUnique(out, 'sorted ascending');
  }
  if (
    out.length < 3 &&
    isPositive &&
    !out.some((chip) => chip.includes('≥ 0') || chip.includes('≥ 1') || chip.includes('positive'))
  ) {
    pushUnique(out, 'values ≥ 0');
  }

  // Always ship at least two specific chips.
  if (out.length < 2) pushUnique(out, '1 ≤ n ≤ 10⁵');
  if (out.length < 2) pushUnique(out, '−10⁹ ≤ values ≤ 10⁹');

  return out.slice(0, 4);
}

/** Resolve bounds: curated/override/generated first, else infer. */
export function resolveBriefConstraints(
  source: BriefConstraintSource,
  options: {
    override?: readonly string[];
    generated?: readonly string[];
    /** Extra ids to probe in CURATED_CONSTRAINTS (pluginId + item id). */
    curatedIds?: readonly string[];
  } = {},
): string[] {
  const curated =
    normalizeConstraints(CURATED_CONSTRAINTS[source.id]) ??
    (options.curatedIds ?? []).reduce<string[] | undefined>((found, id) => {
      return found ?? normalizeConstraints(CURATED_CONSTRAINTS[id]);
    }, undefined);
  // An authored list is the problem's real bounds: a one-line list (a lone n)
  // is complete, and padding it with inferred chips invented contradictions
  // such as "1 ≤ n ≤ 8" next to "1 ≤ n ≤ 10⁵".
  const authored = normalizeConstraints(options.override) ?? curated;
  if (authored) return authored.slice(0, 6);
  const picked = normalizeConstraints(options.generated) ?? inferBriefConstraints(source);

  // Guarantee a usable Bounds row for generated and inferred bounds.
  if (picked.length >= 2) return picked.slice(0, 4);
  const inferred = inferBriefConstraints(source);
  for (const chip of inferred) {
    if (picked.length >= 2) break;
    if (!picked.includes(chip)) picked.push(chip);
  }
  if (picked.length < 2) picked.push('1 ≤ n ≤ 10⁵');
  if (picked.length < 2) picked.push('−10⁹ ≤ values ≤ 10⁹');
  return picked.slice(0, 4);
}

export function normalizeConstraints(
  constraints: readonly string[] | undefined,
): string[] | undefined {
  if (!constraints?.length) return undefined;
  const cleaned = constraints.map((line) => line.trim()).filter(Boolean);
  return cleaned.length > 0 ? cleaned : undefined;
}
