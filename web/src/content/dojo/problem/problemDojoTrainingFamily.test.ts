import { describe, expect, it } from 'vitest';
import { GENERATED_PROBLEM_BRIEFS } from '@/content/_generated/problemBriefs';
import { PLUGIN_META } from '@/plugins/_generated/pluginMeta';
import {
  buildProblemDojoTrainingModel,
  problemDojoTrainingFamilyFor,
  type ProblemDojoTrainingFamily,
} from './problemDojoTraining';

function source(over: {
  id: string;
  title: string;
  summary: string;
  tags?: readonly string[];
  pattern?: string;
}) {
  return { tags: [] as readonly string[], ...over };
}

const auditedFamilyRepairs: Readonly<Record<string, ProblemDojoTrainingFamily>> = {
  'prep-arrays-max-profit-selling-stocks': 'greedy',
  'prep-arrays-rotate-array': 'two-pointers',
  'prep-arrays-task-scheduler': 'greedy',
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
  'prep-linked-lists-print-from-end': 'stack',
  'prep-math-add-binary': 'string',
  'prep-math-fizzbuzz': 'simulation',
  'prep-math-integer-to-english-words': 'math',
  'prep-math-is-palindromic-number': 'math',
  'prep-matrices-longest-increasing-path-in-a-matrix': 'dynamic-programming',
  'prep-matrices-search-in-sorted-matrix': 'simulation',
  'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations': 'greedy',
  'prep-streams-io-add-spaces-around-parentheses-in': 'string',
  'prep-streams-io-clean-directories-recursively': 'tree',
  'prep-streams-io-count-words-in-file': 'string',
  'prep-streams-io-find-files-size-larger-than-5m': 'graph-traversal',
  'prep-streams-io-reverse-content-of-file-in-place': 'two-pointers',
  'prep-strings-find-repeated-substrings-size-k': 'hash-map',
  'prep-strings-minimum-add-to-make-parentheses-valid': 'string',
  'prep-strings-reverse-words': 'string',
  'prep-strings-rotate-string': 'string',
  'prep-trees-binary-search-tree-iterator': 'stack',
  'prep-trees-convert-binary-tree-to-doubly': 'tree',
  'prep-trees-is-bst': 'tree',
  'prep-trees-path-sum-to-k': 'prefix-sum',
  'prep-trees-recover-binary-search-tree': 'tree',
  'prep-tries-longest-repeated-substring': 'sorting',
};

const falseGenericProfileCohorts: ReadonlyArray<{
  ids: readonly string[];
  forbidden: RegExp;
}> = [
  {
    ids: [
      'prep-arrays-find-duplicate-number',
      'prep-arrays-find-intersection-of-two-sorted',
      'prep-arrays-move-all-zeros-to-end',
      'prep-arrays-remove-duplicates-in-place',
      'prep-design-dot-product-of-two-sparse-vectors',
      'prep-linked-lists-detect-loop',
      'prep-linked-lists-find-intersection-of-two-lists',
      'prep-strings-shortest-way-to-form-string',
      'prep-strings-swap-adjacent-in-lr-string',
      'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii',
    ],
    forbidden: /outside the pointers|pointers meet or cross|advances at least one boundary/i,
  },
  {
    ids: [
      'prep-design-find-median-from-data-stream',
      'prep-design-find-servers-that-handled-most-number-of-requests',
      'prep-design-meeting-rooms-iii',
      'prep-design-sequentially-ordinal-rank-tracker',
      'prep-streams-io-find-kth-largest-in-stream',
      'prep-streams-io-find-median-in-stream',
      'prep-streams-io-merge-k-sorted-streams-in-one',
    ],
    forbidden: /discard stale entries|each extraction in .* settles one candidate/i,
  },
  {
    ids: [
      'prep-design-my-calendar-i',
      'prep-intervals-draw-skyline',
      'prep-intervals-is-overlapped',
      'prep-intervals-meeting-rooms-ii',
      'prep-intervals-schedule-meetings',
    ],
    forbidden:
      /processed intervals are already merged|active one isn't emitted|merging or emitting|merges or emits one interval/i,
  },
  {
    ids: ['prep-linked-lists-add-two-numbers', 'prep-linked-lists-find-node'],
    forbidden:
      /processed prefix has its final links|save the next pointer before rewiring|moves one node into the finished prefix/i,
  },
  {
    ids: ['prep-arrays-self-exclude-product'],
    forbidden: /leading zero/i,
  },
  {
    ids: ['heap-sort'],
    forbidden: /discard stale entries|heap root is always the best pending candidate/i,
  },
  {
    ids: ['prep-arrays-jump-game', 'prep-arrays-max-profit-selling-stocks'],
    forbidden: /choices made so far can still extend to an optimal solution/i,
  },
  {
    ids: ['prep-arrays-trap-most-water', 'prep-arrays-trap-rain-water'],
    forbidden: /everything outside the pointers is already settled/i,
  },
  {
    ids: [
      'prep-streams-io-binary-tree-in-order-iterator',
      'prep-trees-binary-tree-traversal-iteratively',
      'prep-trees-nary-tree-traversal-iteratively',
    ],
    forbidden: /combine results|finishes one subtree/i,
  },
];

const auditedProfileSignals: Readonly<Record<string, RegExp>> = {
  'max-subarray-sum-k': /current width-k window/i,
  'prep-arrays-max-sum-of-subarray-size-k': /current width-k window/i,
  'longest-substring': /active substring contains no repeated character/i,
  'bubble-sort': /largest remaining value.*right edge/i,
  'selection-sort': /sorted prefix contains the smallest values/i,
  'insertion-sort': /prefix before the next key is sorted/i,
  'merge-sort': /each source run is sorted/i,
  'heap-sort': /active prefix is a max heap/i,
  'prep-arrays-find-duplicate-and-missing': /duplicate XOR missing/i,
  'prep-arrays-find-duplicate-number': /fast walker follows two/i,
  'prep-arrays-jump-game': /farthest index reachable/i,
  'prep-arrays-max-product-of-subarray': /largest and smallest products/i,
  'prep-arrays-max-profit-selling-stocks': /later sell day/i,
  'prep-arrays-merge-two-sorted-arrays': /already filled suffix/i,
  'prep-arrays-next-permutation': /suffix after the rightmost ascent/i,
  'prep-arrays-rotate-array': /final last k values move to the front/i,
  'prep-arrays-trap-most-water': /shorter wall cannot improve/i,
  'prep-arrays-trap-rain-water': /lower maximum determines a safe side/i,
  'prep-arrays-two-sum': /different earlier position/i,
  'prep-arrays-find-intersection-of-two-sorted': /smallest still-unprocessed entry/i,
  'prep-arrays-move-all-zeros-to-end': /prefix before the write index/i,
  'prep-arrays-remove-duplicates-in-place': /prefix before the write index/i,
  'prep-arrays-self-exclude-product': /strictly to its left/i,
  'prep-arrays-task-scheduler': /maximum frequency.*unavoidable cooldown frame/i,
  'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations':
    /original gap minus the gains already spent/i,
  'prep-sorting-max-chunks-to-make-sorted-ii': /maximum of one surviving sortable chunk/i,
  'prep-sorting-minimum-deletions-to-make-character-frequencies-unique':
    /positive frequency.*distinct/i,
  'prep-sorting-sort-integers-by-the-power-value': /power\(1\) is zero/i,
  'prep-sorting-the-number-of-weak-characters-in-the-game': /descending attack order/i,
  'prep-hash-maps-find-k-closest-to-center': /x²\+y²/i,
  'prep-hash-maps-find-kth-largest': /zero-based index n−k/i,
  'prep-hash-maps-find-most-popular-cost-books': /count for each cost/i,
  'prep-hash-maps-find-top-k-frequent-elements': /bucket indexed by its total frequency/i,
  'prep-hash-maps-find-top-k-tweet-words-in-last': /active inclusive window/i,
  'prep-hash-maps-find-x-to-make-array-sum-to-k': /sum of min\(value,x\)/i,
  'prep-hash-maps-find-year-with-most-population': /births so far minus ended lifespans/i,
  'prep-hash-maps-object-as-key': /both ID and Name fields match/i,
  'prep-hash-maps-remove-duplicate-contacts': /same union-find root/i,
  'prep-hash-maps-sort-pairs': /source key absent from the destination set/i,
  'prep-tries-longest-repeated-substring':
    /longest common prefix among adjacent sorted suffix pairs/i,
  'prep-design-dot-product-of-two-sparse-vectors': /smallest still-unprocessed entry/i,
  'prep-design-find-median-from-data-stream': /heap sizes differ by at most one/i,
  'prep-design-find-servers-that-handled-most-number-of-requests': /availability index/i,
  'prep-design-meeting-rooms-iii': /preserve duration while delaying/i,
  'prep-design-my-calendar-i': /half-open endpoints/i,
  'prep-design-random-pick-index': /every matching index seen so far is selected/i,
  'prep-design-range-module': /union of all currently tracked half-open ranges/i,
  'prep-design-sequentially-ordinal-rank-tracker': /worst-first heap.*best-first heap/i,
  'prep-design-version-control-snapshot': /history index names an immutable map/i,
  'prep-intervals-distance-of-nearest-stores': /minimum squared distance/i,
  'prep-intervals-draw-skyline': /active heights/i,
  'prep-intervals-is-overlapped': /both axis projections/i,
  'prep-intervals-meeting-rooms-ii': /starts consumed minus ends consumed/i,
  'prep-intervals-schedule-meetings': /previous sorted interval/i,
  'prep-linked-lists-add-two-numbers': /completed low-order digits/i,
  'prep-linked-lists-detect-loop': /fast walker follows two/i,
  'prep-linked-lists-find-intersection-of-two-lists': /same combined path length/i,
  'prep-linked-lists-find-node': /every node before the cursor/i,
  'prep-linked-lists-merge-k-sorted-lists': /reduces the number of lists by about half/i,
  'prep-streams-io-binary-tree-in-order-iterator': /deferred nodes/i,
  'prep-streams-io-find-kth-largest-in-stream': /k largest values seen/i,
  'prep-streams-io-find-median-in-stream': /heap sizes differ by at most one/i,
  'prep-streams-io-merge-k-sorted-streams-in-one': /current head of every nonempty stream/i,
  'prep-strings-shortest-way-to-form-string': /full pass consumes no target character/i,
  'prep-strings-swap-adjacent-in-lr-string': /non-X tokens match in order/i,
  'prep-trees-binary-search-tree-iterator': /next inorder node/i,
  'prep-trees-binary-tree-traversal-iteratively': /deferred nodes/i,
  'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii': /depth-aligned/i,
  'prep-trees-nary-tree-traversal-iteratively': /deferred nodes/i,
};

const semanticCopyContracts: ReadonlyArray<{
  id: string;
  required: readonly RegExp[];
  forbidden: RegExp;
}> = [
  {
    id: 'prep-arrays-task-scheduler',
    required: [/frequency/i, /cooldown/i],
    forbidden: /\bheap\b/i,
  },
  {
    id: 'prep-linked-lists-merge-k-sorted-lists',
    required: [/pairwise/i, /divide-and-conquer|divide and conquer/i],
    forbidden: /min[- ]?heap/i,
  },
  {
    id: 'prep-strings-word-wrap',
    required: [/dynamic programming|\bdp\b/i],
    forbidden: /greedy line break/i,
  },
  {
    id: 'prep-design-random-pick-index',
    required: [/reservoir sampling/i],
    forbidden: /value-to-index-list|precomputed index/i,
  },
  {
    id: 'prep-design-sequentially-ordinal-rank-tracker',
    required: [/two heaps/i, /worst-first heap/i, /best-first heap/i],
    forbidden: /ordered rank list|sorted (?:array|list)/i,
  },
  {
    id: 'prep-design-my-calendar-i',
    required: [/linear/i, /overlap/i],
    forbidden: /binary search/i,
  },
  {
    id: 'prep-intervals-distance-of-nearest-stores',
    required: [/squared distance/i, /every store|brute-force|brute force/i],
    forbidden: /binary search|sorted (?:store )?positions/i,
  },
  {
    id: 'prep-design-range-module',
    required: [/merge/i, /cover/i, /(?:left\/right|outside) fragments/i],
    forbidden:
      /binary[- ]search(?:es|ing)?[^.;]{0,120}(?:add, query, and remove|all (?:operations|updates))/i,
  },
  {
    id: 'prep-design-version-control-snapshot',
    required: [
      /copy-on-write version snapshots|version-indexed|indexed snapshot|snapshot history/i,
      /clone|copy/i,
    ],
    forbidden: /stack of maps/i,
  },
];

function trainingSource(id: string) {
  const meta = PLUGIN_META.find((entry) => entry.id === id);
  if (!meta) throw new Error(`Missing plugin metadata for ${id}`);
  return meta;
}

function modelFor(id: string) {
  return buildProblemDojoTrainingModel(trainingSource(id), GENERATED_PROBLEM_BRIEFS[id]);
}

/**
 * The family drives every gate's correct answer and its distractors, so a
 * misclassification does not merely mislabel the problem — it teaches and
 * grades the wrong algorithm.
 */
describe('problemDojoTrainingFamilyFor', () => {
  it('keeps authoritative algorithms ahead of stale structural tags', () => {
    expect(
      problemDojoTrainingFamilyFor(
        source({
          id: 'imp-52-missing-number',
          title: 'Missing Number',
          summary: 'Subtract every observed value from the complete 0-to-n total.',
          pattern: 'Gauss sum difference',
          tags: ['binary-search'],
        }),
      ),
    ).toBe('math');

    expect(
      problemDojoTrainingFamilyFor(
        source({
          id: 'prep-streams-io-check-palindrome-in-stream',
          title: 'Check palindrome in stream',
          summary: 'Buffer the stream and compare mirrored pairs.',
          pattern: 'Buffered mirror compare',
          tags: ['design', 'string'],
        }),
      ),
    ).toBe('two-pointers');

    expect(
      problemDojoTrainingFamilyFor(
        source({
          id: 'prep-database-department-top-three-salaries',
          title: 'Department Top Three Salaries',
          summary: 'Rank each department with DENSE_RANK and keep ranks one through three.',
          pattern: 'Window Function (DENSE_RANK)',
          tags: ['database'],
        }),
      ),
    ).toBe('sql');
  });

  it('does not read a trie out of ordinary English words', () => {
    expect(
      problemDojoTrainingFamilyFor(
        source({
          id: 'prep-design-stock-price-fluctuation',
          title: 'Stock Price Fluctuation',
          summary: 'Keep lazy min and max heaps and discard stale heap entries.',
        }),
      ),
    ).toBe('heap');

    expect(
      problemDojoTrainingFamilyFor(
        source({
          id: 'prep-design-rank-tracker',
          title: 'Sequentially Ordinal Rank Tracker',
          summary: 'Two ordered heaps balance retrieval of the current rank.',
        }),
      ),
    ).toBe('heap');
  });

  it('does not read a bst out of "substring"', () => {
    expect(
      problemDojoTrainingFamilyFor(
        source({
          id: 'prep-strings-longest-palindromic-substring',
          title: 'Longest Palindromic Substring',
          summary: 'Expand around every center to find the longest substring.',
        }),
      ),
    ).toBe('string');
  });

  it('still classifies genuine trie and tree problems', () => {
    expect(
      problemDojoTrainingFamilyFor(
        source({
          id: 'prep-tries-implement-trie',
          title: 'Implement Trie',
          summary: 'Insert and search words in a prefix tree.',
        }),
      ),
    ).toBe('trie');

    expect(
      problemDojoTrainingFamilyFor(
        source({
          id: 'prep-trees-inorder',
          title: 'Binary Tree Inorder Traversal',
          summary: 'Visit the left subtree, the node, then the right subtree.',
        }),
      ),
    ).toBe('tree');

    // Plurals and punctuation-adjacent hits survive the boundary check.
    expect(
      problemDojoTrainingFamilyFor(
        source({
          id: 'prep-trees-merge',
          title: 'Merge Two Trees',
          summary: 'Walk both trees together and sum overlapping nodes.',
        }),
      ),
    ).toBe('tree');

    expect(
      problemDojoTrainingFamilyFor(
        source({
          id: 'prep-trees-validate',
          title: 'Validate Search Structure',
          summary: 'Every node must respect the bst ordering bounds.',
        }),
      ),
    ).toBe('tree');
  });

  it('matches the audited family repairs against the actual prep catalog', () => {
    for (const [id, expectedFamily] of Object.entries(auditedFamilyRepairs)) {
      const meta = trainingSource(id);
      expect(problemDojoTrainingFamilyFor(meta, GENERATED_PROBLEM_BRIEFS[id]), id).toBe(
        expectedFamily,
      );
    }
  });

  it('keeps a complete reviewed family table for all 281 prep problems', () => {
    const table = Object.fromEntries(
      PLUGIN_META.filter((meta) => meta.group === 'prep')
        .map((meta): [string, ReturnType<typeof problemDojoTrainingFamilyFor>] => [
          meta.id,
          problemDojoTrainingFamilyFor(meta, GENERATED_PROBLEM_BRIEFS[meta.id]),
        ])
        .sort(([left], [right]) => left.localeCompare(right)),
    );

    expect(Object.keys(table)).toHaveLength(281);
    expect(table).toMatchSnapshot();
  });

  it('uses audited per-problem mechanics instead of false generic family copy', () => {
    for (const { ids, forbidden } of falseGenericProfileCohorts) {
      for (const id of ids) {
        expect(JSON.stringify(modelFor(id)), id).not.toMatch(forbidden);
      }
    }

    const bstIterator = modelFor('prep-trees-binary-search-tree-iterator');
    expect(bstIterator.family).toBe('stack');
    expect(JSON.stringify(bstIterator)).toContain('left spine');
    expect(JSON.stringify(bstIterator)).not.toMatch(/ordered-search signal|shrinks the range/i);
  });

  it('keeps every audited profile attached to its problem-specific mechanic', () => {
    for (const [id, expectedSignal] of Object.entries(auditedProfileSignals)) {
      expect(JSON.stringify(modelFor(id)), id).toMatch(expectedSignal);
    }
  });

  it('emits complete training copy for every prep problem', () => {
    const models = PLUGIN_META.filter((meta) => meta.group === 'prep').map((meta) =>
      modelFor(meta.id),
    );

    expect(models).toHaveLength(281);
    expect(JSON.stringify(models)).not.toMatch(/…|\.\.\./);
  });

  it('keeps learner copy aligned with each reviewed implementation contract', () => {
    for (const { id, required, forbidden } of semanticCopyContracts) {
      const corpus = JSON.stringify({
        source: trainingSource(id),
        brief: GENERATED_PROBLEM_BRIEFS[id],
        training: modelFor(id),
      });
      for (const signal of required) expect(corpus, `${id}:${signal}`).toMatch(signal);
      expect(corpus, id).not.toMatch(forbidden);
    }
  });

  it('keeps repaired prep asks grammatical and recall recipes actionable', () => {
    const asks: Readonly<Record<string, RegExp>> = {
      'prep-hash-maps-sort-pairs': /reconstruct|order/i,
      'prep-linked-lists-delete-node': /\bdelete it in place\b/i,
      'prep-linked-lists-detect-loop': /determine|return|detect/i,
      'prep-linked-lists-find-node': /return|find/i,
      'prep-math-add-binary': /^given two binary strings\b/i,
      'prep-strings-word-wrap': /\bsplit the words\b.*minimiz/i,
    };
    for (const [id, expected] of Object.entries(asks)) {
      const ask = GENERATED_PROBLEM_BRIEFS[id]?.statements[0] ?? '';
      expect(ask, id).toMatch(expected);
      expect(ask, id).not.toMatch(/^find the (?:sort|delete|detect|find|add)\b/i);
    }

    const recipes: Readonly<Record<string, RegExp>> = {
      'prep-design-design-an-expression-tree-with-evaluate-function':
        /push (?:values|operands).*operator.*pop/i,
      'prep-design-detect-squares': /frequenc|count.*multip/i,
      'prep-design-range-module': /add.*merg.*quer.*cover.*remov.*fragment/i,
    };
    for (const [id, expected] of Object.entries(recipes)) {
      expect(GENERATED_PROBLEM_BRIEFS[id]?.recipe ?? '', id).toMatch(expected);
    }
  });

  it('teaches Graph shortest routes and scoring with their actual invariants', () => {
    for (const id of [
      'imp-0-03-find-shortest-path-with-bfs',
      'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati',
      'imp-12-shortest-path-in-binary-matrix',
    ]) {
      const training = modelFor(id);
      expect(training.family, id).toBe('unweighted-shortest-path');
      expect(training.guardrail, id).toMatch(/FIFO layers.*complete state/i);
      expect(JSON.stringify(training), id).not.toMatch(
        /negative edges|skip stale entries|distance-relaxation/i,
      );
    }

    const floyd = modelFor('imp-4-floyd-city-of-blinding-lights');
    expect(floyd.family).toBe('dynamic-programming');
    expect(floyd.invariant).toMatch(/processed cities as intermediates/i);
    expect(floyd.guardrail).toMatch(/intermediate-city loop outside/i);

    const swim = modelFor('imp-5-swim-in-rising-water');
    expect(swim.invariant).toMatch(/highest elevation/i);
    expect(swim.guardrail).toMatch(/max\(current bottleneck, neighbor elevation\)/i);
    expect(JSON.stringify(swim)).not.toMatch(/negative edges|distance-relaxation/i);

    for (const [id, signal] of [
      ['imp-17-maximal-network-rank', /subtract one.*shared road/i],
      ['imp-19-maximum-score-of-a-node-sequence', /top-three neighbors.*rejecting repeated nodes/i],
    ] as const) {
      const training = modelFor(id);
      expect(training.family, id).toBe('graph-enumeration');
      expect(training.guardrail, id).toMatch(signal);
      expect(JSON.stringify(training), id).not.toMatch(
        /frontier-traversal|mark a state the moment/i,
      );
    }

    expect(modelFor('imp-0-07-shortest-distance-from-all-buildings').guardrail).toMatch(
      /fresh visited set for each building/i,
    );
    expect(modelFor('imp-25-critical-connections-in-a-network').guardrail).toMatch(
      /low\[v\] > disc\[u\]/,
    );
    expect(modelFor('imp-6-find-shortest-path-with-dijkstra-s').family).toBe('shortest-path');
  });

  it('teaches the actual state and transition for the six mixed-technique DP problems', () => {
    const contracts = [
      [
        'imp-66-longest-increasing-subsequence',
        'binary-search',
        /tails\[k\].*smallest ending value/,
        /equal values extend/,
      ],
      [
        'imp-69-longest-valid-parentheses',
        'stack',
        /unmatched closing index as a base/,
        /counting matched pairs anywhere/,
      ],
      [
        'imp-79-partition-array-into-two-arrays-to-minimize-sum-',
        'binary-search',
        /exactly half the input values/,
        /may use any number of values/,
      ],
      [
        'imp-80-race-car',
        'unweighted-shortest-path',
        /\(position, speed\) pair/,
        /position alone identifies/,
      ],
      [
        'imp-81-range-sum-query-2d-immutable',
        'prefix-sum',
        /prefix\[r \+ 1\]\[c \+ 1\]/,
        /does not remove their overlap twice/,
      ],
      [
        'imp-83-sentence-screen-fitting',
        'simulation',
        /offset points to the next word/,
        /a word may continue/,
      ],
    ] as const;
    for (const [id, family, invariant, misconception] of contracts) {
      const training = modelFor(id);
      expect(training.family, id).toBe(family);
      expect(training.invariant, id).toMatch(invariant);
      expect(JSON.stringify(training.gates), id).toMatch(misconception);
      expect(training.guardrail, id).not.toMatch(
        /define base cases first|move past the losing half/i,
      );
    }
  });

  it('teaches each Binary Search course problem with its actual algorithm', () => {
    const contracts = [
      ['binary-search', 'binary-search', /everything left of lo is smaller/i],
      ['binary-search-recursive', 'binary-search', /inclusive \[lo, hi\]/i],
      ['imp-46-search-in-rotated-sorted-array', 'binary-search', /at least one half.*sorted/i],
      ['imp-47-maximum-length-of-ribbon-cut', 'binary-search', /floor\(ribbon\/L\)/i],
      [
        'imp-48-find-smallest-letter-greater-than-target',
        'binary-search',
        /saved candidate.*greater/i,
      ],
      ['imp-49-kth-largest-element-in-an-array', 'sorting', /pivot.*final sorted rank/i],
      ['imp-50-find-right-interval', 'binary-search', /greatest inspected start below/i],
      [
        'imp-51-missing-number-in-arithmetic-progression',
        'binary-search',
        /a\[0\] \+ index \* difference/i,
      ],
      ['imp-52-missing-number', 'math', /remainder.*expected value/i],
      [
        'imp-53-find-first-and-last-position-of-element-in-sorte',
        'binary-search',
        /lower search.*upper search/i,
      ],
      ['imp-54-find-peak-element', 'binary-search', /contains at least one local peak/i],
      ['imp-55-leftmost-column-with-at-least-a-one', 'simulation', /leftmost 1 seen so far/i],
      ['imp-56-squares-of-a-sorted-array', 'two-pointers', /output cells to the right/i],
    ] as const;
    for (const [id, family, invariant] of contracts) {
      const training = modelFor(id);
      expect(training.family, id).toBe(family);
      expect(training.invariant, id).toMatch(invariant);
      expect(JSON.stringify(training), id).not.toMatch(
        /the target can't be in a range you already ruled out|finished region is fully ordered|everything outside the pointers is already settled/i,
      );
    }
    expect(modelFor('imp-48-find-smallest-letter-greater-than-target').guardrail).toMatch(
      /wrapping to the first letter/i,
    );
    expect(modelFor('imp-50-find-right-interval').guardrail).toMatch(/next original index or -1/i);
    expect(modelFor('imp-55-leftmost-column-with-at-least-a-one').guardrail).toMatch(
      /left.*on 1.*down on 0/i,
    );
    expect(modelFor('imp-56-squares-of-a-sorted-array').guardrail).toMatch(
      /rightmost empty output cell/i,
    );
  });

  it('teaches Backtracking course problems with their own search state', () => {
    const contracts = [
      ['n-queens', 'backtracking', /no shared column or diagonal/i],
      ['imp-32-generate-binary-strings', 'backtracking', /one 0 or 1 for each completed slot/i],
      ['imp-33-strobogrammatic-number-ii', 'backtracking', /outer pair rotates into its partner/i],
      ['imp-34-generate-parentheses', 'backtracking', /closes ≤ opens ≤ n/i],
      [
        'imp-36-letter-combinations-of-a-phone-number',
        'backtracking',
        /one letter from each digit/i,
      ],
      [
        'imp-37-maximum-length-of-a-concatenated-string-with-uni',
        'backtracking',
        /pairwise disjoint letter masks/i,
      ],
      ['imp-38-nested-list-weight-sum', 'tree', /value times its actual nesting depth/i],
      ['imp-40-restore-ip-addresses', 'backtracking', /every completed segment is a valid octet/i],
      ['imp-41-permutations', 'backtracking', /positions before the swap index are fixed/i],
      ['imp-43-permutations', 'backtracking', /positions before the swap index are fixed/i],
      [
        'imp-44-word-search',
        'backtracking',
        /orthogonally adjacent path spelling exactly the word prefix/i,
      ],
      ['imp-45-word-search-ii', 'backtracking', /active trie prefix/i],
    ] as const;
    for (const [id, family, invariant] of contracts) {
      const training = modelFor(id);
      expect(training.family, id).toBe(family);
      expect(training.invariant, id).toMatch(invariant);
      expect(training.guardrail, id).not.toMatch(
        /undo a branch's changes before its sibling, and prune as soon as a rule breaks/i,
      );
    }
    expect(modelFor('imp-34-generate-parentheses').guardrail).toMatch(/closes < opens/i);
    expect(modelFor('imp-40-restore-ip-addresses').guardrail).toMatch(/consume all digits/i);
    expect(modelFor('imp-45-word-search-ii').guardrail).toMatch(/trie child is absent/i);
  });
});
