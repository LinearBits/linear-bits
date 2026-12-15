import type { QuizQuestion } from '@linear-anim/runtime';
import { quizChoices } from '../quizChoices.ts';

type QuestionSpec = readonly [
  prompt: string,
  answer: string,
  distractors: readonly [string, string, string],
  explanation: string,
];

const questions = {
  'imp-64-perfect-squares': [
    [
      'What is the fewest number of perfect squares that sum to 12?',
      '3',
      ['2', '4', '12'],
      '12 = 4 + 4 + 4, and no pair of perfect squares sums to 12.',
    ],
    [
      'Which recurrence fills the minimum-count table?',
      'dp[i] = 1 + min(dp[i - j²]) over squares j² ≤ i',
      ['dp[i] = dp[i - 1] + 1 only', 'dp[i] = the largest square ≤ i', 'dp[i] = dp[i / 2] + 1'],
      'Choose the last square and reuse the best answer for the remainder.',
    ],
    [
      'Why is dp[0] initialized to 0?',
      'Zero squares are needed to make sum 0',
      [
        'Every positive sum uses zero squares',
        'The square 0 must be counted once',
        'It prevents considering square 1',
      ],
      'The recurrence builds positive sums from the empty sum.',
    ],
    ['What is the answer for n=7?', '4', ['2', '3', '7'], '7 needs four squares: 4+1+1+1.'],
  ],
  'imp-65-longest-common-subsequence': [
    [
      'For a="abcde" and b="ace", what LCS length is returned?',
      '3',
      ['2', '4', '5'],
      'a, c, e appear in order in both strings.',
    ],
    [
      'What happens when the two current characters match?',
      'Extend the diagonal subproblem by 1',
      [
        'Discard both prefixes and return 0',
        'Take the maximum of the left and upper cells without adding',
        'Require the characters to be adjacent in both strings',
      ],
      'A matching pair can close a common subsequence.',
    ],
    [
      'What happens when the two current characters differ?',
      'Take the larger result from skipping one character of either prefix',
      [
        'Always take the smaller result',
        'Add 2 to the diagonal',
        'Declare that no common subsequence exists',
      ],
      'One of the two current characters must be excluded from a best matching prefix.',
    ],
    [
      'Does an LCS require its characters to be contiguous?',
      'No; order is preserved but gaps are allowed',
      [
        'Yes; it is the same as a common substring',
        'Only in the first string',
        'Only when the strings have equal length',
      ],
      'The example uses a, c, e with gaps in abcde.',
    ],
  ],
  'imp-66-longest-increasing-subsequence': [
    [
      'For [10,9,2,5,3,7,101,18], what LIS length is returned?',
      '4',
      ['3', '5', '8'],
      'A strictly increasing subsequence such as 2,3,7,18 has length four.',
    ],
    [
      'In the O(n²) walkthrough, what does dp[i] mean?',
      'The longest strictly increasing subsequence ending at index i',
      [
        'The LIS length anywhere before i, whether it ends there or not',
        'The number of values smaller than nums[i]',
        'The length of a contiguous increasing run only',
      ],
      'An earlier j extends dp[i] only when nums[j] < nums[i].',
    ],
    [
      'Why is the final answer max(dp) instead of dp[n−1]?',
      'The best subsequence need not end at the final array element',
      [
        'The final element is always the smallest',
        'dp[n−1] is uninitialized',
        'The array must be sorted first',
      ],
      'A small final value can start a new length-one chain after a longer chain already ended.',
    ],
    [
      'In the faster tails method, what does tails[len−1] store?',
      'The smallest tail found for an increasing subsequence of length len',
      [
        'The largest value anywhere in the input',
        'Every complete subsequence of that length',
        'The number of equal values',
      ],
      'A smaller tail leaves more room to extend the same-length subsequence later.',
    ],
  ],
  'imp-67-longest-palindromic-subsequence': [
    [
      'For s="bbbab", what LPS length is returned?',
      '4',
      ['2', '3', '5'],
      'Four b characters form a palindromic subsequence after skipping a.',
    ],
    [
      'When the two ends of an interval match, what recurrence applies?',
      'dp[l][r] = 2 + dp[l+1][r−1]',
      [
        'dp[l][r] = dp[l+1][r] only',
        'dp[l][r] = 1 regardless of the middle',
        'dp[l][r] = 2 × dp[l+1][r−1]',
      ],
      'Both matching ends can surround the best palindromic subsequence inside.',
    ],
    [
      'When the interval ends differ, what does the recurrence compare?',
      'Skip the left end or skip the right end and take the larger result',
      ['Keep both differing ends', 'Reverse the entire string', 'Count only contiguous runs'],
      'At least one mismatched end cannot be used as the pair of outer characters.',
    ],
    [
      'Is a palindromic subsequence required to be contiguous?',
      'No; characters may be skipped while order remains',
      [
        'Yes; it is a substring',
        'Only if the string length is odd',
        'Only when all characters are distinct',
      ],
      'Skipping a in bbbab leaves bbbb.',
    ],
  ],
  'imp-68-longest-string-chain': [
    [
      'For ["a","b","ba","bca","bda","bdca"], what longest chain length is returned?',
      '4',
      ['2', '3', '6'],
      'For example, a→ba→bda→bdca has four words.',
    ],
    [
      'How is a predecessor of a word found?',
      'Delete one letter at each index and look up the shorter word in the map',
      [
        'Swap any two characters without changing length',
        'Add any two characters at once',
        'Require the shorter word to be a prefix',
      ],
      'One insertion between consecutive chain words is equivalent to one deletion backward.',
    ],
    [
      'Why process words from shorter to longer?',
      'Every possible predecessor then has its best chain length already known',
      [
        'Longer words can never be in a chain',
        'It makes all strings lexicographically sorted',
        'It removes duplicate characters',
      ],
      'The DP transition depends on words one character shorter.',
    ],
    [
      'Can a predecessor omit a character from the middle of a word?',
      'Yes; deletion can occur at any position',
      [
        'No; only the first character may be deleted',
        'No; only the last character may be deleted',
        'Only if the word has even length',
      ],
      'A valid chain insertion is not restricted to either end.',
    ],
  ],
  'imp-69-longest-valid-parentheses': [
    [
      'For s="(()", what is the longest valid parentheses substring length?',
      '2',
      ['0', '3', '4'],
      'The final two characters, (), form the longest contiguous valid substring.',
    ],
    [
      'What does the stack store during the scan?',
      'Indices of unmatched opening parentheses plus a boundary for valid spans',
      [
        'Only the count of all opening characters',
        'Every possible substring copy',
        'Indices sorted by character code',
      ],
      'An index boundary lets a closing parenthesis measure the current valid span.',
    ],
    [
      'What does an unmatched closing parenthesis establish?',
      'A new boundary after which a valid substring may begin',
      [
        'A valid span from the start of the string',
        'A reason to stop scanning entirely',
        'A matching opening parenthesis at index 0',
      ],
      'No valid substring can cross an unmatched closing parenthesis.',
    ],
    [
      'Does the answer count a subsequence with characters skipped?',
      'No; it counts a contiguous valid substring',
      [
        'Yes; any balanced subsequence counts',
        'Only if the string has no unmatched characters',
        'Only when all openings come first',
      ],
      'The stack computes lengths of uninterrupted spans in the original string.',
    ],
  ],
  'imp-70-maximal-rectangle': [
    [
      'For the first binary matrix, what largest rectangle area is shown?',
      '6',
      ['4', '5', '9'],
      'Rows form a 2-by-3 all-ones rectangle in columns 2 through 4.',
    ],
    [
      'How is each matrix row turned into a one-dimensional subproblem?',
      'Treat consecutive 1 heights ending at that row as a histogram',
      ['Sum every row into one scalar', 'Sort each row independently', 'Ignore zeros in the row'],
      'Each histogram bar counts consecutive 1s above its column.',
    ],
    [
      'What does a 0 cell do to its histogram height?',
      'Reset it to 0',
      ['Increase it by 1', 'Copy its left neighbor’s height', 'Leave its old height unchanged'],
      'A rectangle of 1s cannot continue through a zero.',
    ],
    [
      'Why use a monotonic stack for each histogram?',
      'To find how far a bar can extend before a shorter bar bounds it',
      [
        'To count only square shapes',
        'To sort the original matrix',
        'To store all paths through the grid',
      ],
      'The nearest shorter heights determine each candidate rectangle width.',
    ],
  ],
  'imp-71-maximal-square': [
    [
      'For the first binary matrix, what maximal square area is shown?',
      '4',
      ['2', '6', '9'],
      'The largest all-ones square has side length 2, so its area is 2² = 4.',
    ],
    [
      'At a 1 cell, how is the largest square side ending there computed?',
      '1 + min(top, left, top-left side lengths)',
      [
        '1 + max(top, left, top-left)',
        'The sum of its entire row',
        'The height of the column alone',
      ],
      'All three neighboring squares must support the smaller inner square.',
    ],
    [
      'What side length does a 0 cell have?',
      '0',
      ['1', 'The top neighbor’s side', 'The left neighbor’s side'],
      'No all-ones square can end at a zero cell.',
    ],
    [
      'What must be returned after finding the maximum DP side length?',
      'Its square, because the answer is area',
      ['The side length unchanged', 'Twice the side length', 'The count of all 1 cells'],
      'A side of 2 corresponds to area 4.',
    ],
  ],
  'imp-72-maximum-and-sum-of-array': [
    [
      'For nums=[1,2,3,4,5,6] and 3 slots, what maximum AND sum is shown?',
      '9',
      ['6', '8', '12'],
      'The best assignment across the six seats produces score 9.',
    ],
    [
      'What does each base-3 digit in the DP state record?',
      'How many numbers are assigned to that slot: 0, 1, or 2',
      [
        'The value of the latest assigned number',
        'The slot’s bitwise AND score only',
        'Whether the slot is odd or even',
      ],
      'Each slot has capacity two, giving three occupancy states.',
    ],
    [
      'For nums=[2,3,2] and two slots, must every seat be filled to form a valid answer?',
      'No; the best score 5 uses three of four seats',
      [
        'Yes; reject all states with an empty seat',
        'Yes; insert a zero to fill the last seat',
        'No; each slot may hold unlimited numbers',
      ],
      'The DP accepts states after assigning every input number, even if some capacity remains.',
    ],
    [
      'What score does assigning number x to slot s add?',
      'x AND s',
      ['x + s', 'x XOR s', 'The number of free seats in s'],
      'The objective sums the bitwise AND of each number with its assigned slot index.',
    ],
  ],
  'imp-73-maximum-number-of-points-with-cost': [
    [
      'For points [[1,2,3],[1,5,1],[3,1,1]], what maximum score is returned?',
      '9',
      ['7', '8', '10'],
      'The best final-row DP value is 9.',
    ],
    [
      'What cost is paid for moving from column i on one row to column j on the next?',
      '|i−j|',
      ['i+j', 'The value of the previous cell', 'No cost for any move'],
      'The score subtracts the absolute column distance between consecutive row choices.',
    ],
    [
      'Why sweep best values from left to right and right to left?',
      'Together they give the best prior column after subtracting |c - prevC|',
      [
        'They sort each row numerically',
        'They count paths that skip rows',
        'They make the cost depend only on row number',
      ],
      'Each direction carries a running maximum reduced by one per column moved.',
    ],
    [
      'Where is the answer read after all rows are processed?',
      'The maximum value among the final row’s DP states',
      [
        'Only the final row’s first column',
        'Only the last column in the matrix',
        'The sum of every DP state',
      ],
      'The path may end at whichever final column yields the most points.',
    ],
  ],
  'imp-74-minimum-path-sum': [
    [
      'For grid [[1,3,1],[1,5,1],[4,2,1]], what minimum path sum is returned?',
      '7',
      ['5', '9', '12'],
      'The route right, right, down, down sums to 1+3+1+1+1=7.',
    ],
    [
      'How is the cost of an interior cell computed?',
      'Its value plus the smaller cost from above or left',
      [
        'Its value plus both neighboring costs',
        'Its value plus the larger neighboring cost',
        'Only its own value',
      ],
      'A path moves right or down, so the final step comes from above or left.',
    ],
    [
      'What initializes the top-left DP cell?',
      'The value of the top-left grid cell',
      [
        '0 regardless of the grid',
        'The sum of the first row',
        'The smallest value anywhere in the grid',
      ],
      'Every valid path begins by visiting the top-left cell.',
    ],
    [
      'Can a path move diagonally to avoid an expensive cell?',
      'No; moves are right or down only',
      ['Yes; diagonal movement is free', 'Yes; but only once', 'Only if the grid is square'],
      'The recurrence has only top and left predecessors.',
    ],
  ],
  'imp-75-minimum-deletions-to-make-string-balanced': [
    [
      'For s="aababbab", how many deletions are needed to make it balanced?',
      '2',
      ['0', '1', '3'],
      'Two deletions suffice, and no single deletion removes every a-after-b conflict.',
    ],
    [
      'What order defines a balanced string of a and b?',
      'All retained a characters come before all retained b characters',
      [
        'a and b must alternate',
        'Every b must come before every a',
        'The counts of a and b must be equal',
      ],
      'There may be no a after a retained b.',
    ],
    [
      'When scanning a new a after bCount previous b characters, what two choices are compared?',
      'Delete this a, or delete the earlier b characters',
      [
        'Delete every a in the whole string, or reverse it',
        'Keep this a without cost in every case',
        'Swap this a with the first b',
      ],
      'The DP update is min(previous deletions + 1, bCount).',
    ],
    [
      'What happens to bCount when the next character is b?',
      'Increase bCount by one',
      [
        'Reset bCount to zero',
        'Decrease bCount by one',
        'Increase the deletion answer unconditionally',
      ],
      'The new b may need deletion if a later a is retained.',
    ],
  ],
  'imp-77-unique-paths': [
    [
      'How many right-and-down paths cross a 3×3 grid?',
      '6',
      ['3', '4', '9'],
      'Each path uses two rights and two downs; there are six arrangements.',
    ],
    [
      'What recurrence counts paths to an interior grid cell?',
      'Paths from above plus paths from the left',
      [
        'Paths from above times paths from the left',
        'Only paths from the diagonal cell',
        'The value of the row index',
      ],
      'The last move is either down from above or right from the left.',
    ],
    [
      'How many paths reach a cell on the top row or leftmost column?',
      '1',
      ['0', '2', 'The number of all grid cells'],
      'Only one straight route reaches a boundary cell.',
    ],
    [
      'How many unique paths cross a 3×4 grid?',
      '10',
      ['6', '9', '12'],
      'The extra column raises the count to ten at the bottom-right.',
    ],
  ],
  'imp-79-partition-array-into-two-arrays-to-minimize-sum-': [
    [
      'For nums=[3,9,7,3], what minimum sum difference is returned?',
      '2',
      ['0', '4', '6'],
      'A two-versus-two split gives sums 10 and 12, differing by 2.',
    ],
    [
      'What must be preserved when pairing subset sums from the two halves?',
      'The selected counts must add up to half the original array length',
      [
        'Any total number of selected elements is allowed',
        'Every selected value must be positive',
        'Both half-subsets must have the same sum',
      ],
      'The two output arrays must contain equal numbers of elements.',
    ],
    [
      'Why binary-search the second half’s subset sums?',
      'To find a complement whose total is closest to half the overall sum',
      [
        'To sort the original array in place',
        'To find only exact duplicates',
        'To maximize the number of chosen elements',
      ],
      'For each first-half sum and selected count, a nearby complementary sum minimizes the difference.',
    ],
    [
      'For nums=[1,1,1,5], why is the answer 4 rather than 0?',
      'Every legal two-versus-two split sums to 2 versus 6',
      [
        'All four elements may be placed in one output array',
        'The value 5 can be split across both arrays',
        'The algorithm ignores repeated 1 values',
      ],
      'Equal output sizes are required even when an unequal-size split could look closer.',
    ],
  ],
  'imp-80-race-car': [
    [
      'How many instructions first reach target 6?',
      '5',
      ['2', '4', '6'],
      'AAARA reaches position 6 in five commands.',
    ],
    [
      'What state must BFS track to distinguish future moves?',
      'Position and signed speed',
      ['Position only', 'Number of reverses only', 'Distance to target only'],
      'Two visits to one position with different speeds have different next positions.',
    ],
    [
      'What does command A do?',
      'Move by the current speed, then double the speed',
      ['Reverse without moving', 'Move one step toward zero', 'Halve the speed'],
      'Acceleration changes both position and the next speed.',
    ],
    [
      'What does command R do?',
      'Stay in place and set speed to +1 or −1 in the opposite direction',
      [
        'Move backward by the full current speed',
        'Set speed to zero permanently',
        'Double the current speed',
      ],
      'Reverse changes direction without changing position on that command.',
    ],
  ],
  'imp-81-range-sum-query-2d-immutable': [
    [
      'For the first matrix, what is sumRegion(1,1,2,2)?',
      '11',
      ['8', '14', '21'],
      'The four cells 6,3,2,0 sum to 11.',
    ],
    [
      'What does a 2D prefix entry P[r][c] store?',
      'The sum of the rectangle from the origin through that prefix boundary',
      [
        'Only the value at cell (r,c)',
        'The maximum value in row r',
        'The sum of the diagonal only',
      ],
      'A cumulative rectangle lets later region sums use constant-time inclusion-exclusion.',
    ],
    [
      'Why does a rectangle query add the overlap corner back?',
      'Subtracting the top and left excluded strips removed their overlap twice',
      [
        'The corner is always the largest cell',
        'Every query must add one arbitrary cell',
        'The matrix contains negative values',
      ],
      'Inclusion-exclusion corrects the double subtraction.',
    ],
    [
      'How long should a query take after the prefix table is built?',
      'O(1)',
      ['O(rows × columns)', 'O(log rows × log columns)', 'O(number of nonzero cells)'],
      'A region sum reads four prefix entries.',
    ],
  ],
  'imp-82-regular-expression-matching': [
    [
      'Does s="aa" match p="a*" under whole-string matching?',
      'True',
      ['False', 'Only the first a matches', 'The pattern is invalid'],
      'The star allows the preceding a to repeat twice.',
    ],
    [
      'What does a dot represent in this pattern language?',
      'Any single character',
      ['Any number of characters', 'A literal period only', 'An empty string only'],
      'The dot consumes exactly one character when it matches.',
    ],
    [
      'What does a star apply to?',
      'Zero or more repetitions of the immediately preceding pattern element',
      [
        'The entire pattern before it',
        'Exactly one arbitrary character',
        'The following element only',
      ],
      'For a*, the repeated element is a.',
    ],
    [
      'If the next pattern element is followed by *, what two branches must be considered?',
      'Skip the x* pair (0 matches) or consume one matching char and stay on *',
      [
        'Always consume exactly one character',
        'Skip the entire input',
        'Reverse the pattern before testing',
      ],
      'Memoized DFS explores zero occurrences and one-or-more occurrences.',
    ],
  ],
  'imp-83-sentence-screen-fitting': [
    [
      'How many times does ["hello","world"] fit on a 2-row, 8-column screen?',
      '1',
      ['0', '2', '3'],
      'The first row fits hello and the second fits world, completing one sentence.',
    ],
    [
      'What may not be split across a row boundary?',
      'A word',
      ['A repeated sentence', 'A space', 'The row count'],
      'When the next word will not fit, it starts on the next row.',
    ],
    [
      'What does the circular sentence pointer represent?',
      'How many characters of repeated sentence text have been placed so far',
      [
        'Only the current word length',
        'The number of unused columns',
        'The number of screen rows remaining',
      ],
      'Dividing the final pointer by one sentence-cycle length gives the completed copy count.',
    ],
    [
      'For ["a","bcd","e"] on a 3-row, 6-column screen, how many copies fit?',
      '2',
      ['1', '3', '6'],
      'The simulated pointer advances 16 characters, which is two 8-character sentence cycles.',
    ],
  ],
  'imp-84-student-attendance-record-ii': [
    [
      'How many awardable attendance records have length 2?',
      '8',
      ['6', '9', '19'],
      'Only AA is excluded among nine length-two strings.',
    ],
    [
      'Which two state components determine whether a prefix can be extended?',
      'Number of absences so far and current trailing-late streak',
      [
        'Total presents and total record length only',
        'The first and last character only',
        'A sorted list of all days',
      ],
      'The rules allow at most one A and forbid three consecutive L.',
    ],
    [
      'What does adding a P do to the trailing-late count?',
      'Reset it to zero',
      ['Increase it by one', 'Leave it unchanged', 'Make the record invalid'],
      'A present day breaks any consecutive late streak.',
    ],
    [
      'What happens when an A is appended to a state that already has one absence?',
      'That transition is forbidden',
      [
        'The absence count resets',
        'It is allowed if the late streak is zero',
        'It counts as a present day',
      ],
      'Awardable records contain at most one absence.',
    ],
  ],
  'imp-85-valid-palindrome-iii': [
    [
      'For s="abcdeca" and k=2, can it become a palindrome after at most k deletions?',
      'True',
      ['False', 'Only after three deletions', 'Only if its letters are sorted'],
      'Its longest palindromic subsequence has length 5, so 7−5=2 deletions suffice.',
    ],
    [
      'How are minimum deletions related to longest palindromic subsequence length?',
      'deletions = string length − LPS length',
      [
        'deletions = LPS length',
        'deletions = string length + LPS length',
        'deletions = number of distinct letters',
      ],
      'Keep the longest palindromic subsequence and delete every other character.',
    ],
    [
      'What would the first example return if k were 1 instead of 2?',
      'False',
      ['True', 'The LPS length becomes 6', 'The string becomes empty'],
      'Two deletions are required, which exceeds a budget of one.',
    ],
    [
      'When interval ends match in an LPS recurrence, what can they contribute?',
      'Two characters around the best inner subsequence',
      [
        'Only one character total',
        'No characters because they are equal',
        'A reversal of the middle substring',
      ],
      'Matching ends can both be kept in a palindrome.',
    ],
  ],
} satisfies Record<string, readonly QuestionSpec[]>;

const difficulties = ['Easy', 'Easy', 'Medium', 'Hard'] as const;

export function dynamicProgrammingPracticeQuiz(id: keyof typeof questions): QuizQuestion[] {
  return questions[id].map(([prompt, answer, distractors, explain], index) => ({
    id: `dynamic-${index + 1}`,
    difficulty: difficulties[index] ?? 'Hard',
    prompt,
    choices: quizChoices(id, index, answer, distractors),
    explain,
  }));
}
