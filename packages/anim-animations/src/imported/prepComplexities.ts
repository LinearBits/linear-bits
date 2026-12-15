export interface PrepComplexity {
  time: string;
  space: string;
}

/**
 * Complexity metadata for legacy prep sources whose solution headers do not
 * carry Pattern/Time/Space fields. Explicit solution headers still win.
 */
export const PREP_COMPLEXITY_OVERRIDES: Readonly<Record<string, PrepComplexity>> = {
  'prep-database-department-top-three-salaries': {
    time: 'O(d log d + e log e)',
    space: 'O(d + e)',
  },
  'prep-design-design-in-memory-file-system': {
    time: 'O(p + k log k) ls · O(p + c) others',
    space: 'O(total stored data)',
  },
  'prep-design-design-parking-system': {
    time: 'O(1)',
    space: 'O(1)',
  },
  'prep-design-design-tic-tac-toe': {
    time: 'O(1) per move',
    space: 'O(n)',
  },
  'prep-design-detect-squares': {
    time: 'O(1) add · O(p) count',
    space: 'O(p)',
  },
  'prep-design-dot-product-of-two-sparse-vectors': {
    time: 'O(a + b)',
    space: 'O(a + b)',
  },
  'prep-design-find-median-from-data-stream': {
    time: 'O(log n) add · O(1) median',
    space: 'O(n)',
  },
  'prep-design-guess-the-word': {
    time: 'O(G · n² · L), G ≤ 10',
    space: 'O(n)',
  },
  'prep-design-insert-delete-getrandom-o1': {
    time: 'O(1) average per operation',
    space: 'O(n)',
  },
  'prep-design-logger-rate-limiter': {
    time: 'O(1) average per message',
    space: 'O(m)',
  },
  'prep-design-my-calendar-i': {
    time: 'O(n) per booking',
    space: 'O(n)',
  },
  'prep-design-random-pick-index': {
    time: 'O(n) per pick',
    space: 'O(1) extra',
  },
  'prep-design-random-pick-with-weight': {
    time: 'O(n) build · O(log n) pick',
    space: 'O(n)',
  },
  'prep-design-range-module': {
    time: 'O(n) add/remove · O(log n) query',
    space: 'O(n)',
  },
  'prep-design-read-n-characters-given-read4-ii-call-multiple-times': {
    time: 'O(n) per read',
    space: 'O(1)',
  },
  'prep-design-rle-iterator': {
    time: 'O(r) total across calls',
    space: 'O(1) extra',
  },
  'prep-design-sequentially-ordinal-rank-tracker': {
    time: 'O(log n) add · O(log n) get',
    space: 'O(n)',
  },
  'prep-design-snapshot-array': {
    time: 'O(1) set/snap · O(log u) get',
    space: 'O(n + u)',
  },
  'prep-design-stock-price-fluctuation': {
    time: 'O(log n) update · O(log n) amortized min/max',
    space: 'O(n)',
  },
  'prep-strings-number-of-matching-subsequences': {
    time: 'O(|s| + Σ|word|)',
    space: 'O(words)',
  },
  'prep-strings-shortest-way-to-form-string': {
    time: 'O(|source| · |target|) worst',
    space: 'O(1)',
  },
};
