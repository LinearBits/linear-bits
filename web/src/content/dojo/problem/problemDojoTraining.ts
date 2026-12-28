import { escapeRegExp } from '@linearbits/shared/escapeRegExp';
import {
  AUTHORITATIVE_PROFILE_OVERRIDES,
  clause,
  FAMILY_PROFILES,
} from './problemDojoTrainingProfiles';
import type { ProblemDojoLevelKind } from './problemDojoTypes';
import { cleanText, firstText } from './text';

export type ProblemDojoTrainingFamily =
  | 'binary-search'
  | 'two-pointers'
  | 'sliding-window'
  | 'graph-traversal'
  | 'unweighted-shortest-path'
  | 'shortest-path'
  | 'graph-enumeration'
  | 'topological-sort'
  | 'union-find'
  | 'tree'
  | 'trie'
  | 'dynamic-programming'
  | 'greedy'
  | 'backtracking'
  | 'monotonic-stack'
  | 'monotonic-deque'
  | 'stack'
  | 'heap'
  | 'interval'
  | 'linked-list'
  | 'prefix-sum'
  | 'hash-map'
  | 'sorting'
  | 'voting'
  | 'bit-manipulation'
  | 'math'
  | 'string'
  | 'simulation'
  | 'design'
  | 'sql'
  | 'state-machine';

export interface ProblemDojoTrainingSource {
  id: string;
  title: string;
  tags: readonly string[];
  summary: string;
  pattern?: string;
  timeComplexity?: string;
  spaceComplexity?: string;
}

export interface ProblemDojoTrainingBrief {
  statements?: readonly string[];
  pattern?: string;
  recipe?: string;
  caseNotes?: readonly string[];
  cases?: readonly { note?: string; output?: string }[];
  authoredEdge?: {
    answer: string;
    explanation: string;
  };
}

export interface ProblemDojoTrainingGate {
  title: string;
  objective: string;
  prompt: string;
  correct: string;
  distractors: readonly [string, string, string];
  explanation: string;
}

export interface ProblemDojoTrainingModel {
  family: ProblemDojoTrainingFamily;
  pattern: string;
  statement: string;
  scenario: string;
  invariant: string;
  nextMove: string;
  guardrail: string;
  proof: string;
  complexity: {
    time: string;
    space: string;
  };
  gates: Readonly<Record<ProblemDojoLevelKind, ProblemDojoTrainingGate>>;
}

interface TrainingContext {
  id: string;
  title: string;
  pattern: string;
  statement: string;
  scenario: string;
  recipe: string;
  time: string;
  space: string;
}

export interface FamilyProfile {
  label: string;
  invariant: (context: TrainingContext) => string;
  guardrail: (context: TrainingContext) => string;
  progress: (context: TrainingContext) => string;
  misconceptions: (context: TrainingContext) => readonly [string, string, string];
}

const UNIT_WORD_REGEXES: ReadonlyMap<string, RegExp> = new Map([
  ['time', /\btime\b/i],
  ['space', /\bspace\b/i],
]);
const WORD_START_REGEXES: ReadonlyMap<string, RegExp> = new Map([
  ['trie', /\btrie/],
  ['tree', /\btree/],
  ['bst', /\bbst/],
]);

/**
 * Appends `unit` unless `value` already ends with it — the fallback
 * complexity strings ("input-dependent time" / "input-dependent auxiliary
 * space") already carry their unit word, so appending it unconditionally
 * produced "input-dependent time time" in every proof answer whenever a
 * problem had no explicit complexity metadata.
 */
function withUnit(value: string, unit: string): string {
  const re = UNIT_WORD_REGEXES.get(unit) ?? new RegExp(`\\b${escapeRegExp(unit)}\\b`, 'i');
  return re.test(value) ? value : `${value} ${unit}`;
}

function contextualTrap(value: string, title: string): string {
  const escapedTitle = escapeRegExp(title);
  return value
    .replace(new RegExp(`\\s+(?:in|for)\\s+${escapedTitle}`, 'gi'), '')
    .replace(/\s+/g, ' ')
    .trim();
}

function algorithmReference(value: string, title: string): string {
  return value.split(title).join('the algorithm');
}

function includesAny(haystack: string, needles: readonly string[]): boolean {
  return needles.some((needle) => haystack.includes(needle));
}

/**
 * `includesAny` with a word boundary in FRONT of single-word needles.
 *
 * Short needles are the ones that misfire: bare `includes` read `trie` out of
 * "en**trie**s" and "re**trie**val", and `bst` out of "su**bst**ring", so heap
 * and string problems were classified — and then *taught and graded* — as
 * tries and trees. Only the leading boundary is required, so plurals and
 * suffixes ("trees", "tries") still match the way the old space-padded needles
 * did.
 */
function wordStartRegex(needle: string): RegExp {
  return WORD_START_REGEXES.get(needle) ?? new RegExp(`\\b${needle}`);
}

function startsWordAny(haystack: string, needles: readonly string[]): boolean {
  return needles.some((needle) =>
    /^[a-z0-9]+$/.test(needle) ? wordStartRegex(needle).test(haystack) : haystack.includes(needle),
  );
}

const AUTHORITATIVE_FAMILY_OVERRIDES: Readonly<Record<string, ProblemDojoTrainingFamily>> = {
  'imp-33-strobogrammatic-number-ii': 'backtracking',
  'imp-38-nested-list-weight-sum': 'tree',
  'imp-55-leftmost-column-with-at-least-a-one': 'simulation',
  'imp-69-longest-valid-parentheses': 'stack',
  'imp-80-race-car': 'unweighted-shortest-path',
  'imp-81-range-sum-query-2d-immutable': 'prefix-sum',
  'imp-83-sentence-screen-fitting': 'simulation',
  'imp-52-missing-number': 'math',
  'imp-4-floyd-city-of-blinding-lights': 'dynamic-programming',
  'prep-arrays-max-profit-selling-stocks': 'greedy',
  'prep-arrays-merge-two-sorted-arrays': 'sorting',
  'prep-arrays-next-permutation': 'sorting',
  'prep-arrays-rotate-array': 'two-pointers',
  'prep-arrays-task-scheduler': 'greedy',
  'prep-database-customer-order-counts': 'sql',
  'prep-database-customers-above-average-spend': 'sql',
  'prep-database-customers-without-orders': 'sql',
  'prep-database-department-top-three-salaries': 'sql',
  'prep-database-duplicate-active-emails': 'sql',
  'prep-database-employee-department-roster': 'sql',
  'prep-database-latest-order-per-customer': 'sql',
  'prep-database-managers-with-two-reports': 'sql',
  'prep-database-monthly-payment-totals': 'sql',
  'prep-database-reporting-hierarchy-depth': 'sql',
  'prep-database-second-highest-distinct-salary': 'sql',
  'prep-design-amount-of-new-area-painted-each-day': 'design',
  'prep-design-design-an-expression-tree-with-evaluate-function': 'stack',
  'prep-design-version-control-snapshot': 'design',
  'prep-hash-maps-find-k-closest-to-center': 'sorting',
  'prep-hash-maps-find-kth-largest': 'sorting',
  'prep-hash-maps-find-top-k-tweet-words-in-last': 'hash-map',
  'prep-intervals-distance-of-nearest-stores': 'math',
  'prep-intervals-is-square': 'math',
  'prep-linked-lists-deep-copy-random-pointers': 'graph-traversal',
  'prep-linked-lists-flatten-doubly-linked-list': 'linked-list',
  'prep-linked-lists-merge-k-sorted-lists': 'linked-list',
  'prep-linked-lists-merge-two-sorted-lists': 'linked-list',
  'prep-linked-lists-print-from-end': 'stack',
  'prep-math-add-binary': 'string',
  'prep-math-fizzbuzz': 'simulation',
  'prep-math-integer-to-english-words': 'math',
  'prep-math-is-palindromic-number': 'math',
  'prep-math-log-two': 'math',
  'prep-math-next-greater-element-iii': 'sorting',
  'prep-matrices-longest-increasing-path-in-a-matrix': 'dynamic-programming',
  'prep-matrices-search-in-sorted-matrix': 'simulation',
  'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations': 'greedy',
  'prep-sorting-minimum-deletions-to-make-character-frequencies-unique': 'sorting',
  'prep-streams-io-add-spaces-around-parentheses-in': 'string',
  'prep-streams-io-clean-directories-recursively': 'tree',
  'prep-streams-io-check-palindrome-in-stream': 'two-pointers',
  'prep-streams-io-count-words-in-file': 'string',
  'prep-streams-io-find-files-size-larger-than-5m': 'graph-traversal',
  'prep-streams-io-reverse-content-of-file-in-place': 'two-pointers',
  'prep-strings-find-repeated-substrings-size-k': 'hash-map',
  'prep-strings-longest-palindromic-substring': 'string',
  'prep-strings-minimum-add-to-make-parentheses-valid': 'string',
  'prep-strings-reverse-words': 'string',
  'prep-strings-reverse-words-in-a-string': 'sql',
  'prep-strings-rotate-string': 'string',
  'prep-trees-binary-search-tree-iterator': 'stack',
  'prep-trees-convert-binary-tree-to-doubly': 'tree',
  'prep-trees-is-bst': 'tree',
  'prep-trees-path-sum-to-k': 'prefix-sum',
  'prep-trees-recover-binary-search-tree': 'tree',
  'prep-tries-longest-repeated-substring': 'sorting',
};

export function problemDojoTrainingFamilyFor(
  source: ProblemDojoTrainingSource,
  brief?: ProblemDojoTrainingBrief,
): ProblemDojoTrainingFamily {
  const normalizedId = cleanText(source.id)?.toLowerCase();
  const authoritativeFamily = normalizedId
    ? AUTHORITATIVE_FAMILY_OVERRIDES[normalizedId]
    : undefined;
  if (authoritativeFamily) return authoritativeFamily;
  const haystack = [
    source.id,
    source.title,
    source.pattern,
    source.summary,
    brief?.pattern,
    ...source.tags,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  if (includesAny(haystack, ['union-find', 'disjoint set', 'disjoint-set', 'kruskal'])) {
    return 'union-find';
  }
  if (includesAny(haystack, ['topological', "kahn's", 'indegree', 'in-degree'])) {
    return 'topological-sort';
  }
  if (
    includesAny(haystack, ['bfs', 'breadth-first']) &&
    includesAny(haystack, ['shortest path', 'shortest reach', 'shortest distance', 'minimum moves'])
  ) {
    return 'unweighted-shortest-path';
  }
  if (includesAny(haystack, ['dijkstra', 'shortest path', 'bellman', 'minimum effort'])) {
    return 'shortest-path';
  }
  if (includesAny(haystack, ['degree counting + edge set', 'top-3 neighbors + edge enumeration'])) {
    return 'graph-enumeration';
  }
  if (includesAny(haystack, ['binary search', 'binary-search', 'lower bound', 'upper bound'])) {
    return 'binary-search';
  }
  // Ahead of both 'sliding-window' and 'stack', because a monotonic deque is
  // neither and both would otherwise claim these problems: the window maximum
  // has "sliding window" in its own title, and the max-queue carries a `stack`
  // tag. A deque deliberately does NOT hold the window — it drops most values
  // from the back long before they leave it — so classifying it either way
  // teaches and grades an invariant the algorithm does not maintain.
  if (
    includesAny(haystack, [
      'monotonic deque',
      'monotone deque',
      'decreasing deque',
      'increasing deque',
      'max deque',
      'min deque',
      'sliding window maximum',
      'sliding window minimum',
    ])
  ) {
    return 'monotonic-deque';
  }
  if (includesAny(haystack, ['sliding window', 'sliding-window', 'window']))
    return 'sliding-window';
  if (
    includesAny(haystack, [
      'two pointer',
      'two-pointer',
      'two pointers',
      'fast and slow',
      'floyd cycle',
    ])
  ) {
    return 'two-pointers';
  }
  if (includesAny(haystack, ['monotonic stack', 'monotonic-stack', 'histogram'])) {
    return 'monotonic-stack';
  }
  if (
    includesAny(haystack, [
      'dynamic programming',
      'dynamic-programming',
      ' dp ',
      'memoiz',
      'tabulation',
      'knapsack',
      'min/max product',
    ])
  ) {
    return 'dynamic-programming';
  }
  if (includesAny(haystack, ['backtrack', 'backtracking', 'choose, explore']))
    return 'backtracking';
  if (startsWordAny(haystack, ['trie', 'prefix tree'])) return 'trie';
  if (includesAny(haystack, ['heap', 'priority queue', 'priority-queue'])) return 'heap';
  if (startsWordAny(haystack, ['binary tree', 'tree traversal', 'tree', 'bst'])) return 'tree';
  if (
    includesAny(haystack, ['breadth-first', 'depth-first', 'bfs', 'dfs', 'flood fill', 'graph'])
  ) {
    return 'graph-traversal';
  }
  if (includesAny(haystack, ['earliest finish', 'activity selection', 'interval scheduling'])) {
    return 'greedy';
  }
  if (includesAny(haystack, ['interval', 'meeting room', 'calendar'])) return 'interval';
  if (includesAny(haystack, ['linked list', 'linked-list', 'pointer reversal']))
    return 'linked-list';
  if (includesAny(haystack, ['prefix sum', 'prefix-sum', 'prefix + suffix', 'cumulative sum'])) {
    return 'prefix-sum';
  }
  if (includesAny(haystack, ['hash map', 'hash-map', 'frequency map', 'frequency counting'])) {
    return 'hash-map';
  }
  if (
    includesAny(haystack, [
      'sort',
      'sorting',
      'partition',
      'merge sort',
      'quicksort',
      'permutation',
      'reverse segments',
    ])
  )
    return 'sorting';
  if (includesAny(haystack, ['greedy', 'earliest finish', 'locally optimal'])) return 'greedy';
  if (includesAny(haystack, ['boyer-moore voting', 'majority vote'])) return 'voting';
  if (includesAny(haystack, ['stack', 'parentheses', 'postfix', 'operator precedence']))
    return 'stack';
  if (includesAny(haystack, ['bit', 'xor', 'bitmask', 'binary representation'])) {
    return 'bit-manipulation';
  }
  if (includesAny(haystack, ['sql', 'join', 'dense rank', 'database query'])) return 'sql';
  if (includesAny(haystack, ['design', 'cache', 'snapshot', 'iterator', 'filesystem']))
    return 'design';
  if (includesAny(haystack, ['string', 'substring', 'palindrome', 'character'])) return 'string';
  if (includesAny(haystack, ['math', 'number theory', 'power', 'geometry', 'gcd'])) return 'math';
  if (includesAny(haystack, ['simulation', 'matrix', 'matrices', 'grid', 'spiral', 'stateful'])) {
    return 'simulation';
  }
  return 'state-machine';
}

function familyProfile(family: ProblemDojoTrainingFamily, id: string): FamilyProfile {
  return AUTHORITATIVE_PROFILE_OVERRIDES[id.trim().toLowerCase()] ?? FAMILY_PROFILES[family];
}

function rotate<T>(values: readonly [T, T, T], offset: number): [T, T, T] {
  return [values[offset % 3]!, values[(offset + 1) % 3]!, values[(offset + 2) % 3]!];
}

function gateCopy(
  kind: ProblemDojoLevelKind,
  context: TrainingContext,
  profile: FamilyProfile,
  invariant: string,
  nextMove: string,
  guardrail: string,
  proof: string,
  authoredEdge?: { answer: string; explanation: string },
): ProblemDojoTrainingGate {
  const rawTraps = profile.misconceptions(context);
  const traps = rawTraps.map((trap) => contextualTrap(trap, context.title)) as [
    string,
    string,
    string,
  ];
  if (kind === 'recognize') {
    const [a, b, c] = rotate(traps, 0);
    return {
      title: `Spot the ${profile.label}`,
      objective: `Match ${context.title} to its pattern.`,
      prompt: `${context.scenario} Which pattern fits?`,
      correct: `${context.pattern}: ${clause(context.statement)}.`,
      distractors: [
        `Misread ${context.title}: ${a}.`,
        `Misread ${context.title}: ${b}.`,
        `Misread ${context.title}: ${c}.`,
      ],
      explanation: `${context.title} is ${context.pattern}: ${clause(context.statement)}.`,
    };
  }
  if (kind === 'invariant') {
    const [a, b, c] = rotate(traps, 1);
    if (authoredEdge) {
      return {
        title: `Recall the ${profile.label} edge`,
        objective: `Recall the key detail for ${context.title}.`,
        prompt: `What detail matters most for ${context.title}?`,
        correct: authoredEdge.answer,
        distractors: [
          `Wrong for ${context.title}: ${a}.`,
          `Wrong for ${context.title}: ${b}.`,
          `Wrong for ${context.title}: ${c}.`,
        ],
        explanation: `${clause(authoredEdge.explanation)}. It also keeps ${context.title} true: ${invariant}`,
      };
    }
    return {
      title: `Hold the ${profile.label}`,
      objective: `Say what stays true in ${context.title}.`,
      prompt: `In ${context.title}, what must stay true?`,
      correct: invariant,
      distractors: [
        `Wrong for ${context.title}: ${a}.`,
        `Wrong for ${context.title}: ${b}.`,
        `Wrong for ${context.title}: ${c}.`,
      ],
      // Not `invariant` itself: repeating the correct answer verbatim as its own
      // explanation teaches nothing after a miss.
      explanation: `${clause(context.pattern)} keeps this true — break it and ${context.title} goes wrong.`,
    };
  }
  if (kind === 'move') {
    const [a, b, c] = rotate(traps, 2);
    return {
      title: `Make the ${profile.label} move`,
      objective: `Recall the next step for ${context.title}.`,
      prompt: `${context.title}'s invariant holds. What's next?`,
      correct: nextMove,
      distractors: [
        `Bad move for ${context.title}: ${a}.`,
        `Bad move for ${context.title}: ${b}.`,
        `Bad move for ${context.title}: ${c}.`,
      ],
      explanation: `The move: ${clause(context.recipe)}.`,
    };
  }
  if (kind === 'guardrail') {
    const [a, b, c] = rotate(traps, 0);
    return {
      title: `Guard the ${profile.label}`,
      objective: `Protect ${context.title} at its weak spot.`,
      prompt: `Before the next ${context.title} move, what must you check?`,
      correct: guardrail,
      distractors: [
        `Skips a check in ${context.title}: ${a}.`,
        `Skips a check in ${context.title}: ${b}.`,
        `Skips a check in ${context.title}: ${c}.`,
      ],
      explanation: `Skip this and ${context.title} still runs — just wrong.`,
    };
  }
  const [a, b, c] = rotate(traps, 1);
  return {
    title: `Prove ${context.title}`,
    objective: `Justify why ${context.title} is correct.`,
    prompt: `What proves ${context.title} terminates with the right answer?`,
    correct: proof,
    distractors: [
      `Not proof for ${context.title}: ${a}.`,
      `Not proof for ${context.title}: ${b}.`,
      `Not proof for ${context.title}: ${c}.`,
    ],
    explanation: `A full proof needs three things: the claim holds, each step makes progress, and the cost fits the bound.`,
  };
}

export function buildProblemDojoTrainingModel(
  source: ProblemDojoTrainingSource,
  brief?: ProblemDojoTrainingBrief,
): ProblemDojoTrainingModel {
  const title = firstText(source.title, source.id) ?? 'Algorithm problem';
  const tags = source.tags
    .map((tag) => cleanText(tag))
    .filter((tag): tag is string => Boolean(tag));
  const statement =
    firstText(brief?.statements?.[0], source.summary) ??
    `Complete ${title} without breaking any accepted step.`;
  const pattern =
    firstText(brief?.pattern, source.pattern, tags.slice(0, 3).join(' + ')) ?? 'problem-solving';
  const recipe =
    firstText(brief?.recipe, brief?.statements?.[1], source.summary) ??
    `model the ${title} state and take one valid step at a time`;
  const caseObservation = [
    ...(brief?.caseNotes
      ?.map((note) => cleanText(note))
      .filter((note): note is string => Boolean(note)) ?? []),
    ...(brief?.cases
      ?.map((problemCase) => firstText(problemCase.note, problemCase.output))
      .filter((note): note is string => Boolean(note)) ?? []),
  ].sort((left, right) => left.length - right.length)[0];
  const scenario = caseObservation
    ? `${title} visible case: ${clause(caseObservation)}.`
    : `${title} check: look at the first case for "${clause(statement)}."`;
  const time = firstText(source.timeComplexity) ?? 'input-dependent time';
  const space = firstText(source.spaceComplexity) ?? 'input-dependent auxiliary space';
  const context: TrainingContext = {
    id: source.id,
    title,
    pattern,
    statement,
    scenario,
    recipe,
    time,
    space,
  };
  const family = problemDojoTrainingFamilyFor(source, brief);
  const profile = familyProfile(family, source.id);
  const invariant = profile.invariant(context);
  const nextMove = `For ${title}, ${clause(recipe)}.`;
  const guardrail = profile.guardrail(context);
  const progress = algorithmReference(profile.progress(context), title);
  const proof = `${invariant} ${progress}, so it terminates. Complexity: ${withUnit(time, 'time')} and ${withUnit(space, 'space')}.`;
  const authoredEdgeAnswer = cleanText(brief?.authoredEdge?.answer);
  const authoredEdgeExplanation = cleanText(brief?.authoredEdge?.explanation);
  const authoredEdge =
    authoredEdgeAnswer && authoredEdgeExplanation
      ? { answer: authoredEdgeAnswer, explanation: authoredEdgeExplanation }
      : undefined;
  return {
    family,
    pattern,
    statement,
    scenario,
    invariant,
    nextMove,
    guardrail,
    proof,
    complexity: { time, space },
    gates: {
      recognize: gateCopy(
        'recognize',
        context,
        profile,
        invariant,
        nextMove,
        guardrail,
        proof,
        authoredEdge,
      ),
      invariant: gateCopy(
        'invariant',
        context,
        profile,
        invariant,
        nextMove,
        guardrail,
        proof,
        authoredEdge,
      ),
      move: gateCopy('move', context, profile, invariant, nextMove, guardrail, proof, authoredEdge),
      guardrail: gateCopy(
        'guardrail',
        context,
        profile,
        invariant,
        nextMove,
        guardrail,
        proof,
        authoredEdge,
      ),
      proof: gateCopy(
        'proof',
        context,
        profile,
        invariant,
        nextMove,
        guardrail,
        proof,
        authoredEdge,
      ),
    },
  };
}
