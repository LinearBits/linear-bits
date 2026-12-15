import type { QuizQuestion } from '@linear-anim/runtime';
import { quizChoices } from '../quizChoices.ts';

type QuestionSpec = readonly [
  prompt: string,
  answer: string,
  distractors: readonly [string, string, string],
  explanation: string,
];

const questions = {
  'imp-46-search-in-rotated-sorted-array': [
    [
      'For [4,5,6,7,0,1,2] with target 0, which index is returned?',
      '4',
      ['0', '3', '-1'],
      'The value 0 sits at zero-based index 4.',
    ],
    [
      'What can be identified at each midpoint in a rotated array with distinct values?',
      'At least one of the two halves is sorted',
      [
        'Both halves are always unsorted',
        'The target must be at the pivot',
        'The left half always contains the minimum',
      ],
      'The sorted half can be checked to discard half the remaining range.',
    ],
    [
      'If the target lies inside the sorted half’s value range, where should the search continue?',
      'Inside that sorted half',
      [
        'Only in the other half',
        'At the original first index',
        'By scanning every value from the start',
      ],
      'The sorted range tells us whether that half can contain the target.',
    ],
    [
      'What is returned for target 3 in the same array?',
      '-1',
      ['0', '3', '4'],
      'The search bounds cross without finding 3.',
    ],
  ],
  'imp-47-maximum-length-of-ribbon-cut': [
    [
      'For ribbons [5,7,9] and k=4, what largest integer cut length works?',
      '4',
      ['3', '5', '7'],
      'Length 4 gives 1+1+2=4 pieces; length 5 gives only three.',
    ],
    [
      'How is a proposed length L checked?',
      'Sum floor(ribbonLength / L) and compare with k',
      [
        'Sum ribbon lengths and compare directly with k',
        'Count only the longest ribbon',
        'Round each quotient up',
      ],
      'Each ribbon contributes exactly the number of full pieces it can yield.',
    ],
    [
      'If length L is feasible, what is true of a shorter positive length?',
      'It is also feasible',
      [
        'It must be infeasible',
        'It always gives exactly the same piece count',
        'It can be checked only by sorting ribbons',
      ],
      'Shorter pieces cannot reduce the number obtainable, giving monotonic feasibility.',
    ],
    [
      'Why is L=0 not a valid binary-search candidate?',
      'A zero-length piece is undefined and division by zero is invalid',
      [
        'It always produces exactly k pieces',
        'It is the required answer when ribbons are nonempty',
        'It makes every ribbon disappear',
      ],
      'Search lengths start at a positive integer.',
    ],
  ],
  'imp-48-find-smallest-letter-greater-than-target': [
    [
      'For letters [c,f,j] and target c, what letter is returned?',
      'f',
      ['c', 'j', 'No letter'],
      'The comparison is strictly greater, so c itself is skipped.',
    ],
    [
      'What boundary does binary search look for?',
      'The first letter strictly greater than target',
      [
        'The last letter less than target',
        'The first letter equal to target',
        'The median letter regardless of target',
      ],
      'Sorted order makes the first greater value the smallest valid answer.',
    ],
    [
      'What happens if no letter is strictly greater than target j?',
      'Wrap around to c, the first letter',
      ['Return j', 'Return no result', 'Return the previous letter f'],
      'The selection is circular when the target is at or above the largest letter.',
    ],
    [
      'For target a in the same array, what is returned?',
      'c',
      ['a', 'f', 'j'],
      'c is the first and smallest letter greater than a.',
    ],
  ],
  'imp-49-kth-largest-element-in-an-array': [
    [
      'For [3,2,1,5,6,4] and k=2, what value is returned?',
      '5',
      ['4', '6', '2'],
      'The descending order begins 6,5, so the second largest is 5.',
    ],
    [
      'Which zero-based index is the kth largest after ascending partitioning an n-element array?',
      'n−k',
      ['k', 'k−1', 'n+k'],
      'For n=6 and k=2, target index 4 holds 5 after partitioning.',
    ],
    [
      'Why can quickselect recurse into only one side of a pivot?',
      'The pivot’s final index shows which side contains the target index',
      [
        'Both sides always contain the same values',
        'The array is fully sorted after one partition',
        'The target is always on the left',
      ],
      'The other side cannot contain the desired order statistic.',
    ],
    [
      'Do repeated equal values count as separate positions for k?',
      'Yes; kth order statistics include duplicates',
      [
        'No; duplicates are removed first',
        'Only when k is even',
        'Only if the array is already sorted',
      ],
      'For example, two equal fifth-largest positions still occupy two ranks.',
    ],
  ],
  'imp-50-find-right-interval': [
    [
      'For intervals [[3,4],[2,3],[1,2]], what original indices are returned?',
      '[-1, 0, 1]',
      ['[0, 1, 2]', '[2, 1, 0]', '[-1, 1, 0]'],
      'The interval ending at 4 has no right interval; ends 3 and 2 match starts at original indices 0 and 1.',
    ],
    [
      'What makes interval j a right interval for interval i?',
      'start[j] is at least end[i]',
      [
        'end[j] is at most start[i]',
        'j must be the next original array index',
        'The intervals must have equal length',
      ],
      'The qualifying start is the first one not before i’s end.',
    ],
    [
      'Why retain original indices while sorting starts?',
      'The answer must refer to positions in the input order',
      [
        'Original indices determine interval length',
        'Sorted positions and original positions are always equal',
        'The output must be sorted by endpoint',
      ],
      'Binary search occurs in sorted-start order, but results use original IDs.',
    ],
    [
      'What is returned when no start is at least the interval’s end?',
      '-1',
      ['0', 'The interval’s own index', 'The last sorted index'],
      'There is no qualifying right interval.',
    ],
  ],
  'imp-51-missing-number-in-arithmetic-progression': [
    [
      'For [5,7,11,13] with common difference 2, what term is missing?',
      '9',
      ['8', '10', '12'],
      'The expected sequence is 5,7,9,11,13.',
    ],
    [
      'What expected value should appear at observed index i before the gap?',
      'first + i × commonDifference',
      ['first × i', 'last − i', 'The average of the adjacent observed values at every index'],
      'The first mismatch marks where observed values shifted past the missing term.',
    ],
    [
      'How does binary search move when the value at mid differs from its expected progression value?',
      'Search the left half including mid for the first mismatch',
      ['Search the right half only', 'Return the last element immediately', 'Sort the array again'],
      'The missing term lies at or before the first shifted observed index.',
    ],
    [
      'For descending [15,13,12] with difference −1, what is missing?',
      '14',
      ['11', '12', '16'],
      'The complete progression is 15,14,13,12.',
    ],
  ],
  'imp-52-missing-number': [
    [
      'For nums=[3,0,1] from the range 0..3, what is missing?',
      '2',
      ['0', '1', '3'],
      'The complete sum is 6; the observed sum is 4, leaving 2.',
    ],
    [
      'Which calculation finds the missing number without sorting?',
      'n(n+1)/2 minus the sum of observed values',
      [
        'The largest observed value minus the smallest',
        'The count of zero values',
        'The median observed value',
      ],
      'The difference removes every present value from the full 0..n total.',
    ],
    [
      'Can the missing value be n itself?',
      'Yes; [0,1] has n=2 and is missing 2',
      ['No; only 0..n−1 are allowed', 'Only when n is odd', 'Only if every value is duplicated'],
      'The allowed range contains n+1 values, 0 through n.',
    ],
    [
      'What extra array is needed by the sum-difference method?',
      'None beyond a running sum',
      [
        'A sorted copy of the input',
        'A boolean slot for every possible value',
        'A heap of all values',
      ],
      'The arithmetic total and observed total suffice.',
    ],
  ],
  'imp-54-find-peak-element': [
    [
      'For [1,2,1,3,5,6,4], which index does the shown halving search return?',
      '5',
      ['0', '3', '6'],
      'The search lands on value 6 at index 5; index 1 is also a valid peak.',
    ],
    [
      'If nums[mid] > nums[mid+1], which half is guaranteed to contain a peak?',
      'The left half including mid',
      ['Only the right half beyond mid', 'Neither half', 'Only the final array cell'],
      'A descending slope guarantees a peak no farther right than mid.',
    ],
    [
      'Must a valid input have exactly one peak?',
      'No; the first example also has a peak at index 1',
      [
        'Yes; any second peak is invalid',
        'Yes; only the global maximum counts',
        'No; every index is a peak',
      ],
      'Any element greater than its immediate neighbors is acceptable.',
    ],
    [
      'For [1,2,3,1], which peak index is returned?',
      '2',
      ['0', '1', '3'],
      'Value 3 at index 2 exceeds both adjacent values.',
    ],
  ],
  'imp-55-leftmost-column-with-at-least-a-one': [
    [
      'For [[0,0,0,1],[0,0,1,1],[0,1,1,1]], what leftmost 1 column is returned?',
      '1',
      ['0', '2', '3'],
      'The bottom row has a 1 at column 1, and no row has one in column 0.',
    ],
    [
      'Where does the O(rows+columns) walk begin?',
      'At the top-right cell',
      ['At the bottom-left cell', 'At the center cell', 'At every row’s midpoint simultaneously'],
      'From the top-right, each step can eliminate one row or one column.',
    ],
    [
      'When the current cell is 1, how should the walk move?',
      'Record its column and move left',
      [
        'Move right',
        'Move down immediately without recording',
        'Stop even if a farther-left 1 exists',
      ],
      'The row is sorted, so a farther-left 1 might improve the answer.',
    ],
    [
      'What happens for an all-zero binary matrix?',
      'Return -1',
      ['Return 0', 'Return the final column', 'Return the row count'],
      'No column contains a 1.',
    ],
  ],
  'imp-56-squares-of-a-sorted-array': [
    [
      'For [-4,-1,0,3,10], what sorted square array is returned?',
      '[0, 1, 9, 16, 100]',
      ['[16, 1, 0, 9, 100]', '[0, 1, 9, 100, 16]', '[1, 9, 16, 100]'],
      'Squaring changes the order of negatives, so the results are sorted afterward by the two-pointer construction.',
    ],
    [
      'Which end of the input holds the larger square candidate?',
      'Whichever end has the larger absolute value',
      ['Always the right end', 'Always the left end', 'Whichever end has the smaller raw value'],
      'The extreme absolute value yields the next largest square.',
    ],
    [
      'Where should the next largest square be written?',
      'At the rightmost unfilled output slot',
      [
        'At the leftmost unfilled output slot',
        'Back into the input array’s middle',
        'Into a separate unsorted stack only',
      ],
      'Filling output from right to left produces ascending order.',
    ],
    [
      'For [-7,-3,2,3,11], what is the first output value after all slots are filled?',
      '4',
      ['9', '49', '121'],
      'The smallest absolute input value is 2, whose square is 4.',
    ],
  ],
} satisfies Record<string, readonly QuestionSpec[]>;

const difficulties = ['Easy', 'Easy', 'Medium', 'Hard'] as const;

export function binarySearchPracticeQuiz(id: keyof typeof questions): QuizQuestion[] {
  return questions[id].map(([prompt, answer, distractors, explain], index) => ({
    id: `binary-${index + 1}`,
    difficulty: difficulties[index] ?? 'Hard',
    prompt,
    choices: quizChoices(id, index, answer, distractors),
    explain,
  }));
}
