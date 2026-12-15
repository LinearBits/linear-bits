import type { Difficulty, Item, ItemKind } from '@/lib/content/types';

export const PROBLEM_ILLUSTRATION_COURSE_IDS = [
  'arrays',
  'strings',
  'hash-maps',
  'linked-lists',
  'stacks-queues',
  'trees',
  'tries',
  'heaps',
  'matrices',
  'database',
  'backtracking',
  'graphs',
  'binary-search',
  'dynamic-programming',
  'greedy',
  'sliding-window',
  'sorting',
  'intervals',
  'prefix-sum',
  'math',
  'streams-io',
] as const;

export type ProblemIllustrationAccent = 'cyan' | 'violet' | 'amber' | 'mint' | 'rose';

export interface ProblemIllustrationCard {
  eyebrow: string;
  label: string;
  detail: string;
  glyph: string;
}

export interface ProblemIllustrationSpec {
  accent: ProblemIllustrationAccent;
  pattern: string;
  caption: string;
  input: ProblemIllustrationCard;
  steps: readonly [ProblemIllustrationCard, ProblemIllustrationCard, ProblemIllustrationCard];
  output: ProblemIllustrationCard;
}

type IllustrationItem = Pick<
  Item,
  'id' | 'kind' | 'difficulty' | 'courseId' | 'topicId' | 'title' | 'summary' | 'tags'
>;

type EligibilityItem = {
  kind: ItemKind;
  difficulty?: Difficulty;
  courseId: string;
};

type IllustrationTemplate = Omit<ProblemIllustrationSpec, 'pattern'> & { pattern: string };

const card = (
  eyebrow: string,
  label: string,
  detail: string,
  glyph: string,
): ProblemIllustrationCard => ({ eyebrow, label, detail, glyph });

const COURSE_TEMPLATES: Record<
  (typeof PROBLEM_ILLUSTRATION_COURSE_IDS)[number],
  IllustrationTemplate
> = {
  arrays: {
    accent: 'cyan',
    pattern: 'Indexed state',
    caption: 'Move through stable positions while preserving the useful boundary.',
    input: card('INPUT', 'Indexed values', 'Read by position', '[ ]'),
    steps: [
      card('01 · LOCATE', 'Choose index', 'Anchor the scan', 'i'),
      card('02 · UPDATE', 'Shape state', 'Move or compare', '↔'),
      card('03 · LOCK', 'Keep invariant', 'Commit the range', '✓'),
    ],
    output: card('OUTPUT', 'Resolved range', 'Answer from state', '→'),
  },
  strings: {
    accent: 'violet',
    pattern: 'Character scan',
    caption: 'Treat the text as a stream of symbols and carry only the state that matters.',
    input: card('INPUT', 'Character stream', 'Ordered symbols', 'Aa'),
    steps: [
      card('01 · READ', 'Normalize', 'Decode one symbol', 'a'),
      card('02 · MATCH', 'Apply rule', 'Compare the pattern', '≈'),
      card('03 · ADVANCE', 'Move cursor', 'Preserve context', '›'),
    ],
    output: card('OUTPUT', 'Matched span', 'Return the result', '✓'),
  },
  'hash-maps': {
    accent: 'mint',
    pattern: 'Indexed lookup',
    caption: 'Trade a little memory for direct access to the fact needed next.',
    input: card('INPUT', 'Keys + values', 'Facts to index', '{ }'),
    steps: [
      card('01 · KEY', 'Choose identity', 'Normalize the key', '#'),
      card('02 · STORE', 'Record state', 'Count or remember', '+'),
      card('03 · QUERY', 'Resolve lookup', 'Find the complement', '?'),
    ],
    output: card('OUTPUT', 'Direct answer', 'Use indexed state', 'O1'),
  },
  'linked-lists': {
    accent: 'amber',
    pattern: 'Pointer choreography',
    caption: 'Save the next link before rewiring the current one.',
    input: card('INPUT', 'Head pointer', 'Linked nodes', '●→'),
    steps: [
      card('01 · HOLD', 'Track links', 'Keep next safe', 'N'),
      card('02 · REWIRE', 'Move pointer', 'Change one edge', '↳'),
      card('03 · ADVANCE', 'Shift cursor', 'Continue safely', '›'),
    ],
    output: card('OUTPUT', 'New chain', 'Return the head', '→●'),
  },
  'stacks-queues': {
    accent: 'rose',
    pattern: 'Ordered frontier',
    caption: 'Let insertion and removal order encode which candidate is next.',
    input: card('INPUT', 'Incoming item', 'Ordered events', '↓'),
    steps: [
      card('01 · ADD', 'Push / enqueue', 'Extend frontier', '+'),
      card('02 · PEEK', 'Inspect next', 'Read boundary', '◉'),
      card('03 · TAKE', 'Pop / dequeue', 'Consume in order', '−'),
    ],
    output: card('OUTPUT', 'Ordered result', 'Frontier resolved', '✓'),
  },
  trees: {
    accent: 'violet',
    pattern: 'Recursive structure',
    caption: 'Solve one node from the answers produced by its children.',
    input: card('INPUT', 'Root node', 'Hierarchical data', '♢'),
    steps: [
      card('01 · VISIT', 'Choose traversal', 'Enter the node', '↓'),
      card('02 · CARRY', 'Pass state', 'Explore children', '↙↘'),
      card('03 · COMBINE', 'Fold answers', 'Return upward', '↑'),
    ],
    output: card('OUTPUT', 'Tree answer', 'Root aggregation', '◆'),
  },
  tries: {
    accent: 'cyan',
    pattern: 'Prefix routing',
    caption: 'Each character chooses the next branch in a shared prefix tree.',
    input: card('INPUT', 'Character path', 'Word or prefix', 'abc'),
    steps: [
      card('01 · FOLLOW', 'Read prefix', 'Walk one edge', 'a'),
      card('02 · BRANCH', 'Create path', 'Share common stem', 'Y'),
      card('03 · MARK', 'Set terminal', 'Close the word', '•'),
    ],
    output: card('OUTPUT', 'Prefix result', 'Found or inserted', '✓'),
  },
  heaps: {
    accent: 'amber',
    pattern: 'Priority invariant',
    caption: 'Keep the strongest candidate at the root while the heap repairs itself.',
    input: card('INPUT', 'Candidate stream', 'Values with priority', '⋮'),
    steps: [
      card('01 · PLACE', 'Insert value', 'Add at the fringe', '+'),
      card('02 · COMPARE', 'Check parent', 'Test priority', '↕'),
      card('03 · REPAIR', 'Sift position', 'Restore the heap', '△'),
    ],
    output: card('OUTPUT', 'Best candidate', 'Peek the root', '★'),
  },
  matrices: {
    accent: 'cyan',
    pattern: 'Grid traversal',
    caption: 'Turn row and column movement into a small, explicit neighborhood rule.',
    input: card('INPUT', 'Cell grid', 'Rows × columns', '▦'),
    steps: [
      card('01 · LOCATE', 'Choose cell', 'Bind row + column', '•'),
      card('02 · EXPAND', 'Visit neighbors', 'Apply directions', '✣'),
      card('03 · MARK', 'Record state', 'Avoid duplicate work', '✓'),
    ],
    output: card('OUTPUT', 'Grid result', 'Path or region', '▣'),
  },
  database: {
    accent: 'mint',
    pattern: 'Relational pipeline',
    caption: 'Shape the question, narrow the rows, then combine only what survives.',
    input: card('INPUT', 'Rows + query', 'Structured records', 'DB'),
    steps: [
      card('01 · FILTER', 'Shape predicate', 'Reduce candidates', 'σ'),
      card('02 · JOIN', 'Connect rows', 'Match stable keys', '⋈'),
      card('03 · FOLD', 'Aggregate', 'Group the result', 'Σ'),
    ],
    output: card('OUTPUT', 'Result set', 'Projected rows', '▤'),
  },
  backtracking: {
    accent: 'rose',
    pattern: 'Choose · explore · undo',
    caption: 'Build one candidate, abandon impossible branches, and restore state exactly.',
    input: card('INPUT', 'Choice space', 'Candidate decisions', '◇'),
    steps: [
      card('01 · CHOOSE', 'Take option', 'Extend candidate', '+'),
      card('02 · EXPLORE', 'Descend', 'Test the branch', '↓'),
      card('03 · UNDO', 'Restore state', 'Try the next path', '↶'),
    ],
    output: card('OUTPUT', 'Valid build', 'Complete candidate', '◆'),
  },
  graphs: {
    accent: 'violet',
    pattern: 'Frontier traversal',
    caption: 'Grow a frontier across edges while recording every node already understood.',
    input: card('INPUT', 'Nodes + edges', 'Connected state', '●—●'),
    steps: [
      card('01 · SEED', 'Open frontier', 'Choose a start', '◎'),
      card('02 · VISIT', 'Read neighbor', 'Cross one edge', '→'),
      card('03 · RECORD', 'Mark reach', 'Prevent repeats', '✓'),
    ],
    output: card('OUTPUT', 'Path / component', 'Resolved reach', '⌁'),
  },
  'binary-search': {
    accent: 'cyan',
    pattern: 'Monotone boundary',
    caption: 'Ask one midpoint question and permanently discard half the search space.',
    input: card('INPUT', 'Ordered range', 'Monotone values', 'L··R'),
    steps: [
      card('01 · MID', 'Choose pivot', 'Split the range', 'M'),
      card('02 · TEST', 'Check predicate', 'Read direction', '?'),
      card('03 · SHRINK', 'Discard half', 'Keep the boundary', '½'),
    ],
    output: card('OUTPUT', 'Boundary found', 'Return index', '✓'),
  },
  'dynamic-programming': {
    accent: 'rose',
    pattern: 'State + transition',
    caption: 'Name the repeated state once, connect its transition, and reuse the answer.',
    input: card('INPUT', 'Overlapping states', 'Repeated subproblems', 'S'),
    steps: [
      card('01 · DEFINE', 'Name state', 'Choose dimensions', 'dp'),
      card('02 · RELATE', 'Apply transition', 'Combine prior work', 'ƒ'),
      card('03 · CACHE', 'Store result', 'Never recompute', '▦'),
    ],
    output: card('OUTPUT', 'Optimal answer', 'Read final state', '★'),
  },
  greedy: {
    accent: 'mint',
    pattern: 'Safe local choice',
    caption: 'Select the best available move only when the global invariant makes it safe.',
    input: card('INPUT', 'Candidate set', 'Possible choices', '⋯'),
    steps: [
      card('01 · RANK', 'Order choices', 'Expose the best', '≻'),
      card('02 · TAKE', 'Choose locally', 'Commit one move', '+'),
      card('03 · PROVE', 'Keep invariant', 'Protect the future', '✓'),
    ],
    output: card('OUTPUT', 'Final selection', 'Globally valid', '★'),
  },
  'sliding-window': {
    accent: 'cyan',
    pattern: 'Elastic window',
    caption: 'Expand to gain information, then shrink until the invariant is valid again.',
    input: card('INPUT', 'Value stream', 'Contiguous data', '····'),
    steps: [
      card('01 · EXPAND', 'Move right', 'Include new value', 'R→'),
      card('02 · UPDATE', 'Track state', 'Count or measure', 'Σ'),
      card('03 · SHRINK', 'Move left', 'Restore invariant', 'L→'),
    ],
    output: card('OUTPUT', 'Best window', 'Return span', '[ ]'),
  },
  sorting: {
    accent: 'amber',
    pattern: 'Order restoration',
    caption: 'Compare local structure, move values, and lock more of the global order.',
    input: card('INPUT', 'Unordered values', 'Keys to arrange', '≋'),
    steps: [
      card('01 · COMPARE', 'Read keys', 'Choose relation', '≤'),
      card('02 · MOVE', 'Swap / merge', 'Repair local order', '↔'),
      card('03 · LOCK', 'Commit region', 'Grow sorted state', '✓'),
    ],
    output: card('OUTPUT', 'Ordered sequence', 'Stable result', '↗'),
  },
  intervals: {
    accent: 'violet',
    pattern: 'Timeline sweep',
    caption: 'Sort the boundaries so every overlap decision becomes local and visible.',
    input: card('INPUT', 'Time spans', 'Start + end pairs', '[—]'),
    steps: [
      card('01 · ORDER', 'Sort endpoints', 'Expose sequence', '↦'),
      card('02 · SWEEP', 'Check overlap', 'Compare boundary', '∩'),
      card('03 · RESOLVE', 'Merge / select', 'Commit timeline', '✓'),
    ],
    output: card('OUTPUT', 'Clean timeline', 'Resolved spans', '—'),
  },
  'prefix-sum': {
    accent: 'mint',
    pattern: 'Cumulative state',
    caption: 'Precompute every prefix once so any later range becomes one subtraction.',
    input: card('INPUT', 'Value sequence', 'Indexed numbers', '123'),
    steps: [
      card('01 · FOLD', 'Accumulate', 'Carry running sum', 'Σ'),
      card('02 · INDEX', 'Store prefix', 'Bind sum to edge', 'P'),
      card('03 · QUERY', 'Subtract bounds', 'Right minus left', '−'),
    ],
    output: card('OUTPUT', 'Range result', 'Constant-time query', 'O1'),
  },
  math: {
    accent: 'amber',
    pattern: 'Invariant reduction',
    caption: 'Reduce the numeric state until a stable relation reveals the answer.',
    input: card('INPUT', 'Numeric state', 'Values + constraints', '123'),
    steps: [
      card('01 · REDUCE', 'Normalize form', 'Remove noise', '÷'),
      card('02 · RELATE', 'Apply identity', 'Transform safely', '='),
      card('03 · CHECK', 'Test bounds', 'Protect edge cases', '≤'),
    ],
    output: card('OUTPUT', 'Computed value', 'Verified result', '✓'),
  },
  'streams-io': {
    accent: 'cyan',
    pattern: 'Buffered stream',
    caption: 'Consume only complete units and carry the unfinished remainder forward.',
    input: card('INPUT', 'Incoming chunks', 'Partial data', '~~~'),
    steps: [
      card('01 · BUFFER', 'Collect bytes', 'Join partial input', '+'),
      card('02 · CONSUME', 'Read safely', 'Take complete unit', '→'),
      card('03 · CARRY', 'Keep remainder', 'Preserve next state', '…'),
    ],
    output: card('OUTPUT', 'Complete output', 'Ordered delivery', '✓'),
  },
};

const FALLBACK_TEMPLATE: IllustrationTemplate = {
  accent: 'violet',
  pattern: 'State transition',
  caption:
    'Turn the input into a small working state, preserve its invariant, and read the answer.',
  input: card('INPUT', 'Problem state', 'Values + constraints', 'IN'),
  steps: [
    card('01 · READ', 'Observe', 'Extract the signal', '◉'),
    card('02 · SHAPE', 'Transform', 'Maintain state', '↔'),
    card('03 · CHECK', 'Verify', 'Protect invariant', '✓'),
  ],
  output: card('OUTPUT', 'Resolved answer', 'Return final state', 'OUT'),
};

/** Shared two-pointer shape — used when tags/title say two-pointers but no per-id override exists. */
const TWO_POINTERS_TEMPLATE: IllustrationTemplate = {
  accent: 'cyan',
  pattern: 'Two Pointers',
  caption: 'Seat pointers on both ends, then let the running sum decide which end moves inward.',
  input: card('INPUT', 'Sorted values', 'Monotone ascending', '[↑]'),
  steps: [
    card('01 · ANCHOR', 'Seat L & R', 'Leftmost and rightmost', 'L·R'),
    card('02 · COMPARE', 'Test the sum', 'Against the target', 'Σ'),
    card('03 · MOVE', 'Advance one end', 'Too small→L++ · too big→R--', '↔'),
  ],
  output: card('OUTPUT', 'Index pair', 'Locked answer indices', '[i,j]'),
};

/**
 * Per-problem concept galleries. Prefer these over course templates so the
 * Concept canvas mirrors the Trace board language for curated problems.
 */
const ILLUSTRATION_BY_ID: Record<string, IllustrationTemplate> = {
  'two-sum-sorted': {
    accent: 'cyan',
    pattern: 'Two Pointers',
    caption:
      'Board: L and R start at opposite ends. LIVE SUM vs target chooses the next inward move until the pair locks.',
    input: card('INPUT', 'Sorted board', '[2, 7, 11, 15] · target', '[↑]'),
    steps: [
      card('01 · ANCHOR', 'Place LEFT & RIGHT', 'Ends of the live range', 'L·R'),
      card('02 · COMPARE', 'Read LIVE SUM', 'nums[L] + nums[R] ? target', 'Σ'),
      card('03 · MOVE', 'Shrink one side', 'LOW→LEFT++ · HIGH→RIGHT--', '↔'),
    ],
    output: card('OUTPUT', 'Pair found', 'Return locked indices', '[i,j]'),
  },
};

const TEMPLATE_OVERRIDES: readonly [RegExp, keyof typeof COURSE_TEMPLATES][] = [
  [/sliding[\s-]?window|moving[\s-]?window/i, 'sliding-window'],
  [/prefix[\s-]?sum/i, 'prefix-sum'],
  [/binary[\s-]?search/i, 'binary-search'],
  [/dynamic[\s-]?program|memoization|tabulation/i, 'dynamic-programming'],
  [/backtrack|permutation|combination/i, 'backtracking'],
  [/interval|meeting room|calendar/i, 'intervals'],
  [/heap|priority queue/i, 'heaps'],
  [/trie|prefix tree/i, 'tries'],
  [/linked[\s-]?list|fast[\s-]?slow/i, 'linked-lists'],
  [/matrix|grid/i, 'matrices'],
  [/graph|breadth[\s-]?first|depth[\s-]?first|\bbfs\b|\bdfs\b|union[\s-]?find/i, 'graphs'],
  [/stack|queue|monotonic/i, 'stacks-queues'],
  // Avoid matching "sorted" inside two-sum-sorted / "Two Sum II (sorted)".
  [/\bsorting\b|merge[\s-]?sort|quick[\s-]?sort/i, 'sorting'],
  [/greedy/i, 'greedy'],
  [/stream|buffer|read4/i, 'streams-io'],
  [/\bsql\b|database|relational/i, 'database'],
  [/hash|frequency map|lookup table/i, 'hash-maps'],
];

const PATTERN_TAG =
  /two[\s-]?pointer|sliding[\s-]?window|binary[\s-]?search|breadth[\s-]?first|depth[\s-]?first|\bbfs\b|\bdfs\b|dynamic[\s-]?program|memo|backtrack|greedy|prefix[\s-]?sum|union[\s-]?find|topological|monotonic|heap|trie|sweep|fast[\s-]?slow/i;

function titleCase(value: string): string {
  return value
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .replace(/\bBfs\b/g, 'BFS')
    .replace(/\bDfs\b/g, 'DFS')
    .replace(/\bDp\b/g, 'DP');
}

function resolveTemplate(item: IllustrationItem): IllustrationTemplate {
  const byId = ILLUSTRATION_BY_ID[item.id];
  if (byId) return byId;

  const searchable = [item.courseId, item.topicId, item.title, ...item.tags].join(' ');
  if (/two[\s-]?pointer/i.test(searchable)) return TWO_POINTERS_TEMPLATE;

  const override = TEMPLATE_OVERRIDES.find(([matcher]) => matcher.test(searchable))?.[1];
  return override
    ? COURSE_TEMPLATES[override]
    : (COURSE_TEMPLATES[item.courseId as keyof typeof COURSE_TEMPLATES] ?? FALLBACK_TEMPLATE);
}

export function isStaticProblemIllustrationEligible(item: EligibilityItem): boolean {
  return (
    item.kind === 'problem' &&
    item.courseId !== 'design' &&
    (item.difficulty === 'Easy' || item.difficulty === 'Medium')
  );
}

export function buildProblemIllustration(item: IllustrationItem): ProblemIllustrationSpec | null {
  if (!isStaticProblemIllustrationEligible(item)) return null;
  const curated = ILLUSTRATION_BY_ID[item.id];
  const template = resolveTemplate(item);
  const patternTag = item.tags.find((tag) => PATTERN_TAG.test(tag));
  return {
    ...template,
    pattern: patternTag ? titleCase(patternTag) : template.pattern,
    // Per-id galleries keep board-aligned captions; others prefer the problem summary.
    caption: curated ? template.caption : item.summary?.trim() || template.caption,
  };
}
