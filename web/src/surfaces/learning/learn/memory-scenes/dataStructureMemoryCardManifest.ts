import { ROOMLESS_SQL_PRACTICE_ITEM_IDS } from '@/content/allowlists/roomlessSqlPractice';
import type { DataStructureMemoryHubId } from '@/content/dataStructureMemoryHubSpecs';

export type DataStructureMemoryCardOverride = {
  title?: string;
  recognitionCue?: string;
  invariant?: string;
  moves?: readonly [string, string, string];
  anchor?: string;
  story?: string;
  edgeChecks?: readonly string[];
  pitfall?: string;
  complexity?: string;
  visualToken?: string;
  visualLabel?: string;
};

export type DataStructureMemoryCardManifestEntry = {
  hubId: DataStructureMemoryHubId;
  familyId: string;
  visualToken: string;
  override?: DataStructureMemoryCardOverride;
};

type ManifestGroup = {
  familyId: string;
  visualToken: string;
  cardIds: readonly string[];
};

const MANIFEST_GROUPS = {
  'memory-hub-strings': [
    {
      familyId: 'string-counter-vault',
      visualToken: 'ledger',
      cardIds: [
        'prep-strings-count-words-obtained-after-adding-a-letter',
        'prep-strings-custom-sort-string',
        'prep-strings-find-all-subset-words',
        'prep-strings-find-first-unique-character',
        'prep-strings-group-anagrams',
        'prep-strings-group-shifted-strings',
        'prep-strings-is-anagram',
        'prep-strings-is-isomorphic',
        'prep-strings-number-of-matching-subsequences',
        'prep-strings-ransom-note',
        'prep-strings-strings-differ-by-one-character',
      ],
    },
    {
      familyId: 'string-window-train',
      visualToken: 'window',
      // Find Repeated Substrings of Size K moved to Sliding Window (migration
      // 374), whose fixed-window district files its reviewed card.
      cardIds: ['prep-strings-longest-substring-with-unique', 'prep-strings-min-window-substring'],
    },
    {
      familyId: 'string-mirror-hall',
      visualToken: 'mirror',
      cardIds: [
        'valid-palindrome-core',
        'prep-strings-longest-palindromic-substring',
        'prep-strings-min-insertions-to-form-palin',
      ],
    },
    {
      familyId: 'string-parser-desk',
      visualToken: 'parser',
      cardIds: [
        'prep-strings-minimum-add-to-make-parentheses-valid',
        'prep-strings-minimum-remove-to-make-valid-parentheses',
        'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation',
        'prep-strings-run-length-encoding',
        'prep-strings-valid-number',
      ],
    },
    {
      familyId: 'string-prefix-archive',
      visualToken: 'prefix',
      cardIds: [
        'prep-strings-longest-common-prefix',
        'prep-strings-text-justification',
        'prep-strings-word-break',
        'prep-strings-word-wrap',
      ],
    },
    {
      familyId: 'string-transform-workshop',
      visualToken: 'transform',
      cardIds: [
        'prep-strings-find-and-replace-in-string',
        'prep-strings-minimum-time-difference',
        'prep-strings-reverse-words',
        'prep-strings-reverse-words-in-a-string',
        'prep-strings-rotate-string',
        'prep-strings-shortest-way-to-form-string',
        'prep-strings-swap-adjacent-in-lr-string',
        'prep-strings-swap-even-odd',
      ],
    },
  ],
  'memory-hub-hash-maps': [
    {
      familyId: 'hash-ledger',
      visualToken: 'ledger',
      cardIds: [
        'frequency-counts-core',
        'prep-hash-maps-find-most-popular-cost-books',
        'prep-hash-maps-find-top-k-tweet-words-in-last',
        'prep-hash-maps-find-year-with-most-population',
        'prep-hash-maps-sort-pairs',
      ],
    },
    {
      familyId: 'hash-ranking-dock',
      visualToken: 'ranking',
      cardIds: [
        'prep-hash-maps-find-k-closest-to-center',
        'prep-hash-maps-find-kth-largest',
        'prep-hash-maps-find-top-k-frequent-elements',
        'prep-hash-maps-find-x-to-make-array-sum-to-k',
      ],
    },
    {
      familyId: 'hash-identity-lab',
      visualToken: 'identity',
      cardIds: ['prep-hash-maps-object-as-key', 'prep-hash-maps-remove-duplicate-contacts'],
    },
  ],
  'memory-hub-linked-lists': [
    {
      familyId: 'list-pointer-workbench',
      visualToken: 'pointer',
      cardIds: [
        'reverse-linked-list',
        'prep-linked-lists-add-two-numbers',
        'prep-linked-lists-delete-every-kth-node-in-dll',
        'prep-linked-lists-delete-node',
        'prep-linked-lists-find-node',
        'prep-linked-lists-flatten-doubly-linked-list',
        'prep-linked-lists-insert-into-a-sorted-circular-linked-list',
        'prep-linked-lists-print-from-end',
        'prep-linked-lists-reverse-linked-list',
        'prep-linked-lists-reverse-nodes-in-k-group',
      ],
    },
    {
      familyId: 'list-cycle-track',
      visualToken: 'cycle',
      cardIds: [
        'linked-list-cycle',
        'prep-linked-lists-detect-loop',
        'prep-linked-lists-last-men-standing',
      ],
    },
    {
      familyId: 'list-merge-lane',
      visualToken: 'merge',
      cardIds: [
        'prep-linked-lists-merge-k-sorted-lists',
        'prep-linked-lists-merge-two-sorted-lists',
        'prep-linked-lists-sort-linked-list',
      ],
    },
    {
      familyId: 'list-intersection-yard',
      visualToken: 'intersection',
      cardIds: ['prep-linked-lists-find-intersection-of-two-lists'],
    },
    {
      familyId: 'list-copy-maze',
      visualToken: 'copy',
      cardIds: [
        'prep-linked-lists-copy-list-with-random-pointer',
        'prep-linked-lists-deep-copy-random-pointers',
      ],
    },
  ],
  'memory-hub-stacks-queues': [
    {
      familyId: 'stack-unfinished-desk',
      visualToken: 'unfinished',
      cardIds: [
        'validate-parentheses-core',
        'prep-stacks-queues-decode-string',
        'prep-stacks-queues-simplify-path',
      ],
    },
    {
      familyId: 'stack-expression-foundry',
      visualToken: 'expression',
      cardIds: [
        'prep-stacks-queues-basic-calculator',
        'prep-stacks-queues-calculate-infix',
        'prep-stacks-queues-calculate-postfix',
        'prep-stacks-queues-infix-to-postfix',
        'prep-stacks-queues-prefix-to-postfix',
      ],
    },
    {
      familyId: 'stack-monotonic-roof',
      visualToken: 'monotonic',
      cardIds: [
        'prep-stacks-queues-buildings-with-an-ocean-view',
        'prep-stacks-queues-trapping-rain-water',
      ],
    },
    {
      familyId: 'queue-rolling-line',
      visualToken: 'queue',
      cardIds: ['prep-stacks-queues-find-moving-average-in-sliding'],
    },
    {
      familyId: 'stack-augmented-toolbox',
      visualToken: 'augmented',
      cardIds: [
        'prep-stacks-queues-implement-queue-with-max',
        'prep-stacks-queues-implement-stack-with-min',
      ],
    },
  ],
  'memory-hub-trees': [
    {
      familyId: 'tree-traversal-trails',
      visualToken: 'traversal',
      cardIds: [
        'tree-traversals',
        'trie',
        'prep-trees-binary-search-tree-iterator',
        'prep-trees-binary-tree-traversal-iteratively',
        'prep-trees-binary-tree-vertical-order-traversal',
        'prep-trees-nary-tree-monarchy-succession',
        'prep-trees-nary-tree-traversal-iteratively',
        'prep-trees-print-all-root-to-leaf-paths',
        'prep-trees-print-leaves',
        'prep-trees-print-side-view',
        'prep-trees-print-vertical',
        'prep-trees-sum-of-nodes',
        'prep-trees-vertical-order-traversal-of-a-binary-tree',
      ],
    },
    {
      familyId: 'tree-level-balcony',
      visualToken: 'levels',
      cardIds: [
        'prep-trees-binary-tree-right-side-view',
        'prep-trees-binary-tree-zigzag-level-order-traversal',
        'prep-trees-level-order',
        'prep-trees-nary-tree-level-order',
        'prep-trees-populate-next-pointers-to-right',
      ],
    },
    {
      familyId: 'tree-bst-orchard',
      visualToken: 'bst',
      cardIds: [
        'prep-trees-find-kth-largest-in-bst',
        'prep-trees-inorder-successor-in-bst',
        'prep-trees-is-bst',
        'prep-trees-recover-binary-search-tree',
      ],
    },
    {
      familyId: 'tree-ancestry-court',
      visualToken: 'ancestry',
      cardIds: [
        'prep-trees-count-good-nodes-in-binary-tree',
        'prep-trees-find-distance-of-two-nodes',
        'prep-trees-nary-tree-distance-of-two-nodes',
        'prep-trees-nary-tree-lowest-common-ancestor',
        'prep-trees-lowest-common-ancestor-of-a-binary-tree',
        'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii',
        'prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another',
      ],
    },
    {
      familyId: 'tree-shape-clinic',
      visualToken: 'shape',
      cardIds: [
        'prep-trees-binary-tree-maximum-path-sum',
        'prep-trees-find-leaves-of-binary-tree',
        'prep-trees-flip-tree',
        'prep-trees-get-diameter',
        'prep-trees-nary-tree-diameter',
        'prep-trees-get-height',
        'prep-trees-nary-tree-height',
        'prep-trees-is-balanced',
        'prep-trees-is-complete',
        'prep-trees-is-subtree',
        'prep-trees-is-symmetric',
        'prep-trees-longest-path-with-different-adjacent-characters',
      ],
    },
    {
      familyId: 'tree-conversion-workshop',
      visualToken: 'conversion',
      cardIds: [
        'prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list',
        'prep-trees-convert-binary-tree-to-doubly',
        'prep-trees-convert-sorted-array-to-bst',
        'prep-trees-convert-sorted-linked-list-to-bst',
      ],
    },
    {
      familyId: 'tree-codec-vault',
      visualToken: 'codec',
      cardIds: [
        'prep-trees-serialize-and-deserialize',
        'prep-trees-serialize-and-deserialize-binary-tree',
      ],
    },
  ],
  'memory-hub-tries': [
    {
      familyId: 'trie-prefix-gate',
      visualToken: 'prefix',
      cardIds: [
        'trie-methods-core',
        'prep-design-dictionary-and-spell',
        'prep-strings-sum-of-prefix-scores-of-strings',
      ],
    },
    {
      familyId: 'trie-suffix-observatory',
      visualToken: 'suffix',
      cardIds: [
        'prep-tries-find-distinct-palindromic-sub',
        'prep-tries-longest-repeated-substring',
      ],
    },
  ],
  'memory-hub-heaps': [
    {
      familyId: 'heap-priority-dock',
      visualToken: 'heap',
      cardIds: [
        'heap-operations',
        'prep-design-find-median-from-data-stream',
        'prep-design-meeting-rooms-iii',
        'prep-design-sequentially-ordinal-rank-tracker',
        'prep-design-stock-price-fluctuation',
      ],
    },
  ],
  'memory-hub-matrices': [
    {
      familyId: 'matrix-search-staircase',
      visualToken: 'search',
      cardIds: [
        'sorted-matrix-search-core',
        'prep-matrices-min-distance-of-meeting-point',
        'prep-matrices-nearest-bikes',
        'prep-matrices-search-a-2d-matrix-ii',
      ],
    },
    {
      familyId: 'matrix-boundary-walk',
      visualToken: 'traversal',
      cardIds: [
        'prep-matrices-battleships-in-a-board',
        'prep-matrices-check-if-word-can-be-placed-in-crossword',
        'prep-matrices-diagonal-traverse',
        'prep-matrices-print-matrix-in-spiral-order',
        'prep-matrices-spiral-matrix',
      ],
    },
    {
      familyId: 'matrix-transform-workshop',
      visualToken: 'transform',
      cardIds: [
        'prep-matrices-fill-rows-and-columns-with-1s',
        'prep-matrices-remove-all-ones-with-row-and-column-flips',
        'prep-matrices-rotate-matrix-by-90-degrees',
      ],
    },
    {
      familyId: 'matrix-flood-field',
      visualToken: 'flood',
      cardIds: [
        'prep-matrices-find-path-between-cells',
        'prep-matrices-max-region',
        'prep-matrices-word-search-on-board',
      ],
    },
    {
      familyId: 'matrix-path-greenhouse',
      visualToken: 'paths',
      cardIds: [
        'prep-matrices-longest-increasing-path',
        'prep-matrices-longest-increasing-path-in-a-matrix',
        'prep-matrices-longest-line-of-consecutive-one-in-matrix',
      ],
    },
  ],
  'memory-hub-database': [
    {
      familyId: 'database-ranking-floor',
      visualToken: 'ranking',
      cardIds: [
        'department-salaries-core',
        'prep-database-latest-order-per-customer',
        'prep-database-second-highest-distinct-salary',
      ],
    },
    {
      familyId: 'database-join-desk',
      visualToken: 'join',
      cardIds: [
        'prep-database-employee-department-roster',
        'prep-database-customers-without-orders',
        'prep-database-customer-order-counts',
      ],
    },
    {
      familyId: 'database-group-ledger',
      visualToken: 'group',
      cardIds: [
        'prep-database-duplicate-active-emails',
        'prep-database-monthly-payment-totals',
        'prep-database-customers-above-average-spend',
      ],
    },
    {
      familyId: 'database-self-join-ladder',
      visualToken: 'hierarchy',
      cardIds: [
        'prep-database-managers-with-two-reports',
        'prep-database-reporting-hierarchy-depth',
      ],
    },
  ],
  'memory-hub-graphs': [
    {
      familyId: 'graph-traversal-terminal',
      visualToken: 'traversal',
      cardIds: [
        'imp-0-02-clone-graph',
        'imp-0-04-graph-traversal',
        'imp-0-05-has-path-from-source-to-destination',
        'imp-16-detonate-the-maximum-bombs',
        'imp-17-maximal-network-rank',
        'imp-19-maximum-score-of-a-node-sequence',
        'imp-22-find-degree-of-vertex',
      ],
    },
    {
      familyId: 'graph-shortest-route',
      visualToken: 'shortest-path',
      cardIds: [
        'dijkstra',
        'imp-0-01-bfs-shortest-reach',
        'imp-0-03-find-shortest-path-with-bfs',
        'imp-0-07-shortest-distance-from-all-buildings',
        'imp-4-floyd-city-of-blinding-lights',
        'imp-5-swim-in-rising-water',
        'imp-10-word-ladder',
      ],
    },
    {
      familyId: 'graph-dependency-yard',
      visualToken: 'dependency',
      cardIds: [
        'topological-sort',
        'course-schedule',
        'imp-2-alien-dictionary',
        'imp-15-find-all-possible-recipes-from-given-supplies',
      ],
    },
    {
      familyId: 'graph-component-forge',
      visualToken: 'components',
      cardIds: [
        'union-find',
        'imp-1-subset-component',
        'imp-8-merging-communities',
        'imp-9-similar-string-groups',
        'imp-14-the-earliest-moment-when-everyone-become-friends',
        'imp-18-number-of-good-paths',
      ],
    },
    {
      familyId: 'graph-cycle-color-lab',
      visualToken: 'cycle-color',
      cardIds: ['is-bipartite', 'imp-23-detect-cycle'],
    },
    {
      familyId: 'graph-bridge-foundry',
      visualToken: 'bridge',
      cardIds: ['imp-25-critical-connections-in-a-network'],
    },
    {
      familyId: 'graph-state-expedition',
      visualToken: 'state-space',
      cardIds: [
        'number-of-islands',
        'imp-0-06-print-all-paths-from-source-to-destination',
        'imp-3-remove-invalid-parentheses',
        'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati',
        'imp-12-shortest-path-in-binary-matrix',
        'imp-13-robot-room-cleaner',
      ],
    },
  ],
  'memory-hub-design': [
    {
      familyId: 'design-contract-studio',
      visualToken: 'design-contract',
      cardIds: [
        'prep-design-design-parking-system',
        'prep-design-design-tic-tac-toe',
        'prep-design-phone-directory',
      ],
    },
    {
      familyId: 'design-version-vault',
      visualToken: 'design-version',
      cardIds: [
        'prep-design-design-in-memory-file-system',
        'prep-design-design-an-expression-tree-with-evaluate-function',
        'prep-design-snapshot-array',
        'prep-design-version-control-snapshot',
      ],
    },
    {
      familyId: 'design-index-engine',
      visualToken: 'design-index',
      cardIds: [
        'prep-design-detect-squares',
        'prep-design-dot-product-of-two-sparse-vectors',
        'prep-design-insert-delete-getrandom-o1',
        'lru-cache-core',
        'prep-design-range-module',
      ],
    },
    {
      familyId: 'design-time-control',
      visualToken: 'design-time',
      cardIds: [
        'prep-design-amount-of-new-area-painted-each-day',
        'prep-design-exclusive-time-of-functions',
        'prep-design-find-servers-that-handled-most-number-of-requests',
        'prep-design-logger-rate-limiter',
        'prep-design-my-calendar-i',
      ],
    },
    {
      familyId: 'design-stream-pipeline',
      visualToken: 'design-stream',
      cardIds: [
        'prep-design-log-analyzer',
        'prep-design-read-n-characters-given-read4-ii-call-multiple-times',
        'prep-design-rle-iterator',
      ],
    },
    {
      familyId: 'design-random-lab',
      visualToken: 'design-random',
      cardIds: ['prep-design-guess-the-word', 'prep-design-random-pick-index'],
    },
    {
      familyId: 'design-service-gateway',
      visualToken: 'design-service',
      cardIds: ['prep-design-load-balancer', 'prep-design-tiny-url'],
    },
  ],
} as const satisfies Record<DataStructureMemoryHubId, readonly ManifestGroup[]>;

const CARD_OVERRIDES: Readonly<Record<string, DataStructureMemoryCardOverride>> = {
  'prep-strings-longest-palindromic-substring': {
    visualToken: 'mirror:center-expansion',
    visualLabel: 'Odd and even palindrome centers',
  },
  'prep-strings-min-insertions-to-form-palin': {
    visualToken: 'mirror:interval-dp',
    visualLabel: 'Palindrome interval table',
  },
  'prep-hash-maps-find-x-to-make-array-sum-to-k': {
    visualToken: 'ranking:answer-search',
    visualLabel: 'Monotonic cap and capped sum',
  },
  'prep-linked-lists-add-two-numbers': {
    visualToken: 'pointer:digit-carry',
    visualLabel: 'Two digit rails and one carry',
  },
  'prep-linked-lists-delete-every-kth-node-in-dll': {
    visualToken: 'pointer:dll-delete',
    visualLabel: 'Doubly linked deletion splice',
  },
  'prep-linked-lists-flatten-doubly-linked-list': {
    visualToken: 'pointer:multilevel-splice',
    visualLabel: 'Child-list splice and return link',
  },
  'prep-linked-lists-insert-into-a-sorted-circular-linked-list': {
    visualToken: 'pointer:circular-wrap',
    visualLabel: 'Sorted edge and maximum-to-minimum wrap edge',
  },
  'prep-linked-lists-reverse-nodes-in-k-group': {
    visualToken: 'pointer:k-group',
    visualLabel: 'Fixed-width reversal block and untouched suffix',
  },
  'prep-stacks-queues-trapping-rain-water': {
    visualToken: 'monotonic:two-boundaries',
    visualLabel: 'Two walls and settled water',
  },
  trie: {
    visualToken: 'traversal:prefix-tree',
    visualLabel: 'Shared prefix path and terminal marker',
  },
  'prep-trees-binary-tree-maximum-path-sum': {
    visualToken: 'shape:two-branch-gain',
    visualLabel: 'One returned branch and one global path',
  },
  'prep-tries-longest-repeated-substring': {
    visualToken: 'suffix:lcp-neighbors',
    visualLabel: 'Adjacent suffixes and their shared prefix',
  },
  'prep-design-dictionary-and-spell': {
    visualToken: 'prefix:subtree-suggestions',
    visualLabel: 'Flagged word nodes under one prefix node, read in letter order',
  },
  'prep-strings-sum-of-prefix-scores-of-strings': {
    visualToken: 'prefix:node-traffic',
    visualLabel: 'Pass count on every node along each word path',
  },
  'heap-operations': {
    visualToken: 'heap:sift-path',
    visualLabel: 'Tree edge order mirrored in the heap array',
  },
  'prep-design-find-median-from-data-stream': {
    visualToken: 'heap:two-heap-median',
    visualLabel: 'Low max-heap and high min-heap whose tops meet at the median',
  },
  'prep-design-meeting-rooms-iii': {
    visualToken: 'heap:free-busy-rooms',
    visualLabel: 'Free rooms by number and busy rooms by end time',
  },
  'prep-design-sequentially-ordinal-rank-tracker': {
    visualToken: 'heap:rank-border',
    visualLabel: 'Worst-first selected heap and best-first candidate heap at the get border',
  },
  'prep-design-stock-price-fluctuation': {
    visualToken: 'heap:lazy-extremes',
    visualLabel: 'Max-heap and min-heap tops checked against the timestamp map',
  },
  'prep-matrices-check-if-word-can-be-placed-in-crossword': {
    visualToken: 'traversal:crossword-slot',
    visualLabel: 'Bounded crossword slot',
  },
  'prep-matrices-battleships-in-a-board': {
    visualToken: 'traversal:ship-origins',
    visualLabel: 'Top-left origin of every battleship',
  },
  'prep-matrices-longest-line-of-consecutive-one-in-matrix': {
    visualToken: 'paths:four-direction-dp',
    visualLabel: 'Four directional runs ending at one cell',
  },
  'prep-matrices-min-distance-of-meeting-point': {
    visualToken: 'search:axis-medians',
    visualLabel: 'Row and column median projections',
  },
  'prep-matrices-nearest-bikes': {
    visualToken: 'search:manhattan-pairs',
    visualLabel: 'Person-bike Manhattan distance',
  },
  'department-salaries-core': {
    visualToken: 'ranking:dense-rank',
    visualLabel: 'Department partitions with tied salary ranks',
  },
  'prep-database-latest-order-per-customer': {
    visualToken: 'ranking:row-number-latest',
    visualLabel: 'Customer partitions numbered newest first, keeping row 1',
  },
  'prep-database-second-highest-distinct-salary': {
    visualToken: 'ranking:below-max',
    visualLabel: 'Every top-salary row swept aside, the tallest left is second',
  },
  'prep-database-employee-department-roster': {
    visualToken: 'join:inner-match',
    visualLabel: 'Badges hung on matching department hooks, strays dropped',
  },
  'prep-database-customers-without-orders': {
    visualToken: 'join:not-exists',
    visualLabel: 'Customers whose order probe comes back empty',
  },
  'prep-database-customer-order-counts': {
    visualToken: 'join:left-count',
    visualLabel: 'Every customer kept, order ids counted, empty trays read 0',
  },
  'prep-database-duplicate-active-emails': {
    visualToken: 'group:having-two',
    visualLabel: 'Active addresses binned, holes with two or more flagged',
  },
  'prep-database-monthly-payment-totals': {
    visualToken: 'group:case-buckets',
    visualLabel: 'One tray per month, paid and refunded jars side by side',
  },
  'prep-database-customers-above-average-spend': {
    visualToken: 'group:totals-vs-average',
    visualLabel: 'Customer totals poured first, then compared to the average line',
  },
  'prep-database-managers-with-two-reports': {
    visualToken: 'hierarchy:reports-per-boss',
    visualLabel: 'Report strings counted per boss badge, two or more kept',
  },
  'prep-database-reporting-hierarchy-depth': {
    visualToken: 'hierarchy:recursive-depth',
    visualLabel: 'Roots flagged 0, each pass one rung deeper',
  },
  'imp-4-floyd-city-of-blinding-lights': {
    visualToken: 'shortest-path:floyd-layers',
    visualLabel: 'All-pairs distance layers by intermediary',
  },
  'imp-16-detonate-the-maximum-bombs': {
    visualToken: 'traversal:directed-blast',
    visualLabel: 'Directed blast-radius graph',
  },
  'imp-19-maximum-score-of-a-node-sequence': {
    visualToken: 'traversal:top-three-neighbors',
    visualLabel: 'Middle edge with two distinct best outer neighbors',
  },
};

function buildManifest(): Record<string, DataStructureMemoryCardManifestEntry> {
  const manifest: Record<string, DataStructureMemoryCardManifestEntry> = {};
  for (const [hubId, groups] of Object.entries(MANIFEST_GROUPS) as [
    DataStructureMemoryHubId,
    readonly ManifestGroup[],
  ][]) {
    for (const group of groups) {
      for (const cardId of group.cardIds) {
        if (manifest[cardId]) {
          throw new Error(`Duplicate data-structure memory manifest id: ${cardId}`);
        }
        manifest[cardId] = {
          hubId,
          familyId: group.familyId,
          visualToken: group.visualToken,
          ...(CARD_OVERRIDES[cardId] ? { override: CARD_OVERRIDES[cardId] } : {}),
        };
      }
    }
  }
  return manifest;
}

export const DATA_STRUCTURE_MEMORY_CARD_MANIFEST = buildManifest();

/**
 * SQL practice problems held out of every hub because no Database family fits
 * them yet. Without a manifest entry the builder would file one under whichever
 * family scores best and draw it with that family's scene. A new SQL problem
 * stays here until it has a manifest entry. Today every one has one.
 */
export const DATA_STRUCTURE_MEMORY_HELD_CARD_IDS: readonly string[] =
  ROOMLESS_SQL_PRACTICE_ITEM_IDS.filter((id) => !DATA_STRUCTURE_MEMORY_CARD_MANIFEST[id]);

export function dataStructureMemoryCardManifestEntry(
  itemId: string,
): DataStructureMemoryCardManifestEntry | undefined {
  return DATA_STRUCTURE_MEMORY_CARD_MANIFEST[itemId];
}
