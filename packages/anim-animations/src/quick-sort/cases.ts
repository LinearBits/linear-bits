import type { WorkedCase } from '@linear-anim/runtime';
import type { SortInput } from './index';

export const goodCases: WorkedCase<SortInput>[] = [
  {
    id: 'pivot-partition',
    title: 'Pivot lands in final position',
    input: { values: [3, 1, 4, 2] },
    inputLabel: '[3, 1, 4, 2]',
    returns: 'sorted',
    tone: 'ok',
    question: 'After partitioning on the last value (pivot 2), where does the pivot end up?',
    answer:
      'Values below the pivot move left of the boundary and the rest stay right; the pivot lands at index 1 — its sorted position — and each side is sorted independently.',
  },
];

export const badCases: WorkedCase<SortInput>[] = [
  {
    id: 'sorted-pivot',
    title: 'Already sorted — unbalanced partitions',
    input: { values: [1, 2, 3, 4, 5] },
    inputLabel: '[1, 2, 3, 4, 5]',
    returns: 'sorted but Θ(n²) if pivot is always max',
    tone: 'bad',
    question: 'Why can quicksort degrade on sorted input?',
    answer:
      'Choosing the last element as pivot on sorted data leaves the right partition empty every time — recursion depth becomes n instead of log n.',
  },
];

export const intro =
  'Quick sort picks a pivot, partitions so smaller values sit left and larger right, then recurses on each side until subarrays have size ≤ 1.';
