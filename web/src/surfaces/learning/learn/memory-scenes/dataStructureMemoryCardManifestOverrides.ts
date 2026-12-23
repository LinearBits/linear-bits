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

export const CARD_OVERRIDES: Readonly<Record<string, DataStructureMemoryCardOverride>> = {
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
