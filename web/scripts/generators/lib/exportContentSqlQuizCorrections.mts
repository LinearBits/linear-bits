/**
 * Legacy quiz reconciliation snapshots and SQL emission for
 * `export-content-sql.mts`.
 */
import { bool, q, type ChoiceRow, type QRow } from './exportContentSqlHelpers.mts';

const legacyUnionFindQuiz = [
  {
    id: 'easy-pattern',
    prompt: 'Which approach fits "Union-Find · Kruskal MST"?',
    labels: [
      'DFS — different approach',
      'Backtracking — different approach',
      'Stack — different approach',
      'Union find — fits this problem',
    ],
    correctIndex: 3,
  },
  {
    id: 'easy-goal',
    prompt: 'What is "Union-Find · Kruskal MST" primarily asking you to do?',
    labels: [
      "Kruskal's MST driven by a disjoint-set — matches the problem goal",
      'Remove all duplicates in place — different problem goal',
      'Count every substring length — different problem goal',
      'Sort the input for free side effects — different problem goal',
    ],
    correctIndex: 0,
  },
  {
    id: 'medium-core',
    prompt: 'What should you lock in as the core move for "Union-Find · Kruskal MST"?',
    labels: [
      'Scan every subset exhaustively — not the core move',
      "Kruskal's MST driven by a disjoint-set — core recall line",
      'Brute force every pair — not the core move',
      'Precompute the full answer table — not the core move',
    ],
    correctIndex: 1,
  },
  {
    id: 'hard-pitfall',
    prompt: 'Which pitfall most often breaks a solution to "Union-Find · Kruskal MST"?',
    labels: [
      'Off-by-one bounds on the loop — less relevant here',
      'Using the wrong comparison when ties — less relevant here',
      'Forgetting an empty or single-element — common failure mode',
      'Mixing up inclusive vs exclusive ranges — less relevant here',
    ],
    correctIndex: 2,
  },
] as const;
const legacyUnionFindExplain =
  "Kruskal's MST driven by a disjoint-set sort edges by weight union endpoints in different sets (add to tree) skip same-set edges (cycle).";
const legacyLinkedListCycleQuiz = [
  {
    id: 'easy-pattern',
    prompt: 'Which approach fits "Linked list cycle"?',
    labels: [
      'Heap priority queue — different approach',
      'BFS — different approach',
      'Binary search — different approach',
      'Two pointers — fits this problem',
    ],
    correctIndex: 3,
  },
  {
    id: 'easy-goal',
    prompt: 'What is "Linked list cycle" primarily asking you to do?',
    labels: [
      'Run two pointers — a slow tortoise (1 — matches the problem goal',
      'Remove all duplicates in place — different problem goal',
      'Count every substring length — different problem goal',
      'Sort the input for free side effects — different problem goal',
    ],
    correctIndex: 0,
  },
  {
    id: 'medium-core',
    prompt: 'What should you lock in as the core move for "Linked list cycle"?',
    labels: [
      'Scan every subset exhaustively — not the core move',
      'Run two pointers — a slow tortoise — core recall line',
      'Brute force every pair — not the core move',
      'Precompute the full answer table — not the core move',
    ],
    correctIndex: 1,
  },
  {
    id: 'hard-pitfall',
    prompt: 'Which pitfall most often breaks a solution to "Linked list cycle"?',
    labels: [
      'Mixing up inclusive vs exclusive ranges — less relevant here',
      'Ignoring duplicate values in the input — less relevant here',
      'Returning early before the full scan — common failure mode',
      'Mutating shared state across iterations — less relevant here',
    ],
    correctIndex: 2,
  },
] as const;
const legacyLinkedListCycleExplain =
  'Run two pointers — a slow tortoise (1 step) and a fast hare (2 steps). If the hare falls off the end there is no cycle if it ever catches the tortoise the list loops.';
const legacyMaxSubarrayQuiz = [
  {
    id: 'easy-pattern',
    prompt: 'Which approach fits "Max subarray sum (size k)"?',
    labels: [
      'Two pointers — different approach',
      'Backtracking — different approach',
      'Sliding window — fits this problem',
      'Dynamic programming — different approach',
    ],
    correctIndex: 2,
  },
  {
    id: 'easy-goal',
    prompt: 'What is "Max subarray sum (size k)" primarily asking you to do?',
    labels: [
      'Sort the input for free side effects — different problem goal',
      'Remove all duplicates in place — different problem goal',
      'Serialize the tree into a string — different problem goal',
      'Fixed-size sliding window seed the sum — matches the problem goal',
    ],
    correctIndex: 3,
  },
  {
    id: 'medium-core',
    prompt: 'What should you lock in as the core move for "Max subarray sum (size k)"?',
    labels: [
      'Fixed-size sliding window seed the sum — core recall line',
      'Scan every subset exhaustively — not the core move',
      'Brute force every pair — not the core move',
      'Sort then binary search always — not the core move',
    ],
    correctIndex: 0,
  },
  {
    id: 'hard-pitfall',
    prompt: 'Which pitfall most often breaks a solution to "Max subarray sum (size k)"?',
    labels: [
      'Using the wrong comparison when ties — less relevant here',
      'Forgetting an empty or single-element — less relevant here',
      'Mutating shared state across iterations — common failure mode',
      'Returning early before the full scan — less relevant here',
    ],
    correctIndex: 2,
  },
] as const;
const legacyMaxSubarrayExplain =
  'Fixed-size sliding window seed the sum of the first k elements then slide one step at a time adding the entering value and dropping the leaving one to track the best window in O(n).';
const legacyLongestSubstringQuiz = [
  {
    id: 'easy-pattern',
    prompt: 'Which approach fits "Longest substring w/o repeat"?',
    labels: [
      'Sliding window — fits this problem',
      'Binary search — different approach',
      'Union-find — different approach',
      'Greedy — different approach',
    ],
    correctIndex: 0,
  },
  {
    id: 'easy-goal',
    prompt: 'What is "Longest substring w/o repeat" primarily asking you to do?',
    labels: [
      'Remove all duplicates in place — different problem goal',
      'A variable-size sliding window expand — matches the problem goal',
      'Count every substring length — different problem goal',
      'Find the median of two arrays — different problem goal',
    ],
    correctIndex: 1,
  },
  {
    id: 'medium-core',
    prompt: 'What should you lock in as the core move for "Longest substring w/o repeat"?',
    labels: [
      'Allocate the final answer — not the core move',
      'Precompute the full answer table — not the core move',
      'A variable-size sliding window expand — core recall line',
      'Recurse without a base case — not the core move',
    ],
    correctIndex: 2,
  },
  {
    id: 'hard-pitfall',
    prompt: 'Which pitfall most often breaks a solution to "Longest substring w/o repeat"?',
    labels: [
      'Off-by-one bounds on the loop — less relevant here',
      'Ignoring duplicate values in the input — less relevant here',
      'Mixing up inclusive vs exclusive ranges — less relevant here',
      'Using the wrong comparison when ties — common failure mode',
    ],
    correctIndex: 3,
  },
] as const;
const legacyLongestSubstringExplain =
  'A variable-size sliding window expand right over fresh characters and shrink from the left whenever a duplicate appears tracking the longest unique span.';
const legacyTrieQuiz = [
  {
    id: 'easy-pattern',
    prompt: 'Which approach fits "Trie (prefix tree)"?',
    labels: [
      'Trie — fits this problem',
      'Binary search — different approach',
      'Heap priority queue — different approach',
      'Sliding window — different approach',
    ],
    correctIndex: 0,
  },
  {
    id: 'easy-goal',
    prompt: 'What is "Trie (prefix tree)" primarily asking you to do?',
    labels: [
      'Remove all duplicates in place — different problem goal',
      'Insert several words into a prefix tree — matches the problem goal',
      'Count every substring length — different problem goal',
      'Find the median of two arrays — different problem goal',
    ],
    correctIndex: 1,
  },
  {
    id: 'medium-core',
    prompt: 'What should you lock in as the core move for "Trie (prefix tree)"?',
    labels: [
      'Allocate the final answer — not the core move',
      'Precompute the full answer table — not the core move',
      'Insert several words into a prefix tree — core recall line',
      'Recurse without a base case — not the core move',
    ],
    correctIndex: 2,
  },
  {
    id: 'hard-pitfall',
    prompt: 'Which pitfall most often breaks a solution to "Trie (prefix tree)"?',
    labels: [
      'Using the wrong comparison when ties — less relevant here',
      'Mixing up inclusive vs exclusive ranges — less relevant here',
      'Off-by-one bounds on the loop — less relevant here',
      'Leaking O(n) extra memory unnecessarily — common failure mode',
    ],
    correctIndex: 3,
  },
] as const;
const legacyTrieExplain =
  'Insert several words into a prefix tree then search one — walking and creating child nodes per character.';

function legacySortingQuiz(title: string, goalLabel: string, coreLabel: string) {
  return [
    {
      id: 'easy-pattern',
      prompt: 'Which approach fits "' + title + '"?',
      labels: [
        'Binary search — different approach',
        'Sorting — fits this problem',
        'Heap priority queue — different approach',
        'BFS — different approach',
      ],
      correctIndex: 1,
    },
    {
      id: 'easy-goal',
      prompt: 'What is "' + title + '" primarily asking you to do?',
      labels: [
        'Rebuild the graph from scratch — different problem goal',
        'Count every substring length — different problem goal',
        goalLabel,
        'Find the median of two arrays — different problem goal',
      ],
      correctIndex: 2,
    },
    {
      id: 'medium-core',
      prompt: 'What should you lock in as the core move for "' + title + '"?',
      labels: [
        'Sort then binary search always — not the core move',
        'Recurse without a base case — not the core move',
        coreLabel,
        'Allocate the final answer — not the core move',
      ],
      correctIndex: 2,
    },
    {
      id: 'hard-pitfall',
      prompt: 'Which pitfall most often breaks a solution to "' + title + '"?',
      labels: [
        'Using the wrong comparison when ties — less relevant here',
        'Leaking O(n) extra memory unnecessarily — less relevant here',
        'Off-by-one bounds on the loop — less relevant here',
        'Mixing up inclusive vs exclusive ranges — common failure mode',
      ],
      correctIndex: 3,
    },
  ];
}
const legacyMergeSortQuiz = legacySortingQuiz(
  'Merge sort',
  'Treat each element as a sorted run — matches the problem goal',
  'Treat each element as a sorted run — core recall line',
);
legacyMergeSortQuiz[3] = {
  id: 'hard-pitfall',
  prompt: 'Which pitfall most often breaks a solution to "Merge sort"?',
  labels: [
    'Forgetting an empty or single-element — common failure mode',
    'Leaking O(n) extra memory unnecessarily — less relevant here',
    'Mutating shared state across iterations — less relevant here',
    'Ignoring duplicate values in the input — less relevant here',
  ],
  correctIndex: 0,
};
const legacyQuickSortQuiz = [
  {
    id: 'easy-pattern',
    prompt: 'Which approach fits "Quick sort"?',
    labels: [
      'Backtracking — different approach',
      'Sliding window — different approach',
      'DFS — different approach',
      'Sorting — fits this problem',
    ],
    correctIndex: 3,
  },
  {
    id: 'easy-goal',
    prompt: 'What is "Quick sort" primarily asking you to do?',
    labels: [
      'Remove all duplicates in place — different problem goal',
      'Pick a pivot partition smaller values — matches the problem goal',
      'Count every substring length — different problem goal',
      'Find the median of two arrays — different problem goal',
    ],
    correctIndex: 1,
  },
  {
    id: 'medium-core',
    prompt: 'What should you lock in as the core move for "Quick sort"?',
    labels: [
      'Recurse without a base case — not the core move',
      'Brute force every pair — not the core move',
      'Pick a pivot partition smaller values left — core recall line',
      'Precompute the full answer table — not the core move',
    ],
    correctIndex: 2,
  },
  {
    id: 'hard-pitfall',
    prompt: 'Which pitfall most often breaks a solution to "Quick sort"?',
    labels: [
      'Forgetting an empty or single-element — less relevant here',
      'Using the wrong comparison when ties — less relevant here',
      'Off-by-one bounds on the loop — common failure mode',
      'Mixing up inclusive vs exclusive ranges — less relevant here',
    ],
    correctIndex: 2,
  },
] as const;
const legacyHeapSortQuiz = [
  {
    id: 'easy-pattern',
    prompt: 'Which approach fits "Heap sort"?',
    labels: [
      'Sorting — fits this problem',
      'Binary search — different approach',
      'Heap priority queue — different approach',
      'Sliding window — different approach',
    ],
    correctIndex: 0,
  },
  {
    id: 'easy-goal',
    prompt: 'What is "Heap sort" primarily asking you to do?',
    labels: [
      'Remove all duplicates in place — different problem goal',
      'Read the array as an in-place binary — matches the problem goal',
      'Count every substring length — different problem goal',
      'Find the median of two arrays — different problem goal',
    ],
    correctIndex: 1,
  },
  {
    id: 'medium-core',
    prompt: 'What should you lock in as the core move for "Heap sort"?',
    labels: [
      'Allocate the final answer — not the core move',
      'Precompute the full answer table — not the core move',
      'Read the array as an in-place binary — core recall line',
      'Recurse without a base case — not the core move',
    ],
    correctIndex: 2,
  },
  {
    id: 'hard-pitfall',
    prompt: 'Which pitfall most often breaks a solution to "Heap sort"?',
    labels: [
      'Off-by-one bounds on the loop — less relevant here',
      'Ignoring duplicate values in the input — less relevant here',
      'Mixing up inclusive vs exclusive ranges — less relevant here',
      'Using the wrong comparison when ties — common failure mode',
    ],
    correctIndex: 3,
  },
] as const;
const legacyNQueensQuiz = [
  {
    id: 'easy-pattern',
    prompt: 'Which approach fits "N-Queens"?',
    labels: [
      'Stack — different approach',
      'DFS — different approach',
      'Two pointers — different approach',
      'Backtracking — fits this problem',
    ],
    correctIndex: 3,
  },
  {
    id: 'easy-goal',
    prompt: 'What is "N-Queens" primarily asking you to do?',
    labels: [
      'Place one queen per row try columns left — matches the problem goal',
      'Remove all duplicates in place — different problem goal',
      'Count every substring length — different problem goal',
      'Sort the input for free side effects — different problem goal',
    ],
    correctIndex: 0,
  },
  {
    id: 'medium-core',
    prompt: 'What should you lock in as the core move for "N-Queens"?',
    labels: [
      'Scan every subset exhaustively — not the core move',
      'Place one queen per row try columns — core recall line',
      'Brute force every pair — not the core move',
      'Precompute the full answer table — not the core move',
    ],
    correctIndex: 1,
  },
  {
    id: 'hard-pitfall',
    prompt: 'Which pitfall most often breaks a solution to "N-Queens"?',
    labels: [
      'Mixing up inclusive vs exclusive ranges — less relevant here',
      'Ignoring duplicate values in the input — less relevant here',
      'Returning early before the full scan — common failure mode',
      'Mutating shared state across iterations — less relevant here',
    ],
    correctIndex: 2,
  },
] as const;
const legacyBinaryStepsExplain =
  'See Number Of Steps To Reduce A Number In Binary Representation To One pattern';
const legacyBinaryStepsQuiz = [
  {
    id: 'easy-pattern',
    prompt: 'Which approach fits "Number of Steps to Reduce a Number in Binary to One"?',
    labels: [
      'Vertical scan — different approach',
      'Right-to-Left with Carry — fits this problem',
      'DP reachability — different approach',
      'Greedy (keep max in group) — different approach',
    ],
    correctIndex: 1,
  },
  {
    id: 'easy-goal',
    prompt:
      'What is "Number of Steps to Reduce a Number in Binary to One" primarily asking you to do?',
    labels: [
      'Rebuild the graph from scratch — different problem goal',
      'Count every substring length — different problem goal',
      'See Number Of Steps To Reduce A Number — matches the problem goal',
      'Find the median of two arrays — different problem goal',
    ],
    correctIndex: 2,
  },
  {
    id: 'medium-core',
    prompt:
      'What should you lock in as the core move for "Number of Steps to Reduce a Number in Binary to One"?',
    labels: [
      'Sort then binary search always — not the core move',
      'Recurse without a base case — not the core move',
      'Number Of Steps To Reduce A Number — core recall line',
      'Allocate the final answer — not the core move',
    ],
    correctIndex: 2,
    explain: 'Number Of Steps To Reduce A Number In Binary Representation To One',
  },
  {
    id: 'medium-edge',
    prompt:
      'Which invariant or edge detail matters most while solving "Number of Steps to Reduce a Number in Binary to One"?',
    labels: [
      'Sort then binary search always — not the key detail',
      'Scan every subset exhaustively — not the key detail',
      'Allocate the final answer — not the key detail',
      'See Number Of Steps To Reduce — keep this invariant',
    ],
    correctIndex: 3,
  },
  {
    id: 'hard-complexity',
    prompt:
      'What are the time and space complexities for the standard solution to "Number of Steps to Reduce a Number in Binary to One"?',
    labels: [
      'O(m·n) time O(n) space — wrong order of growth',
      'O(n) time O(1) space — standard bounds here',
      'O(n*m) time O(1) space — wrong order of growth',
      'O(1) time O(n) space — wrong order of growth',
    ],
    correctIndex: 1,
    explain: 'O(n). O(1). Number Of Steps To Reduce A Number In Binary Representation To One',
  },
] as const;

export function emitLegacyQuizCorrectionsSql(
  L: string[],
  quizQRows: readonly QRow[],
  choiceRows: readonly ChoiceRow[],
): void {
  for (const group of [
    { problemId: 'union-find', explain: legacyUnionFindExplain, questions: legacyUnionFindQuiz },
    {
      problemId: 'linked-list-cycle',
      explain: legacyLinkedListCycleExplain,
      questions: legacyLinkedListCycleQuiz,
    },
    {
      problemId: 'max-subarray-sum-k',
      explain: legacyMaxSubarrayExplain,
      questions: legacyMaxSubarrayQuiz,
    },
    {
      problemId: 'longest-substring',
      explain: legacyLongestSubstringExplain,
      questions: legacyLongestSubstringQuiz,
    },
    { problemId: 'trie', explain: legacyTrieExplain, questions: legacyTrieQuiz },
    {
      problemId: 'insertion-sort',
      explain:
        'Grow a sorted prefix take each next element as a key shift larger sorted elements right then drop the key into the gap.',
      questions: legacySortingQuiz(
        'Insertion sort',
        'Grow a sorted prefix take — matches the problem goal',
        'Grow a sorted prefix take — core recall line',
      ),
    },
    {
      problemId: 'selection-sort',
      explain:
        'Each round scan the unsorted suffix for its minimum and swap it into the next slot the prefix grows sorted one element at a time.',
      questions: legacySortingQuiz(
        'Selection sort',
        'Solve Selection sort correctly — matches the problem goal',
        'Each round scan the unsorted suffix — core recall line',
      ),
    },
    {
      problemId: 'merge-sort',
      explain:
        'Treat each element as a sorted run then repeatedly merge adjacent runs by comparing their fronts and writing the smaller value back doubling run width each pass.',
      questions: legacyMergeSortQuiz,
    },
    {
      problemId: 'quick-sort',
      explain:
        'Pick a pivot partition smaller values left and larger right with Lomuto seat the pivot then sort each side — driven by an explicit range stack.',
      questions: legacyQuickSortQuiz,
    },
    {
      problemId: 'heap-sort',
      explain:
        'Read the array as an in-place binary max-heap build it by sifting down then repeatedly swap the root to the tail and re-heapify the shrinking prefix.',
      questions: legacyHeapSortQuiz,
    },
    {
      problemId: 'n-queens',
      explain:
        'Place one queen per row try columns left to right recurse when a spot is safe and backtrack when a row runs out. Stops at the first full solution.',
      questions: legacyNQueensQuiz,
    },
    {
      problemId: 'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation',
      explain: legacyBinaryStepsExplain,
      questions: legacyBinaryStepsQuiz,
    },
  ]) {
    for (const legacy of group.questions) {
      const questionId = group.problemId + '::' + legacy.id;
      const authoredQuestion = quizQRows.find((question) => question.id === questionId);
      const authoredChoices = choiceRows
        .filter((choice) => choice.questionId === questionId)
        .sort((a, b) => a.sort - b.sort);
      if (!authoredQuestion || authoredChoices.length !== legacy.labels.length) {
        throw new Error('Quiz correction lacks authored content: ' + questionId);
      }
      const oldChoiceChecks = legacy.labels.map((label, index) =>
        [
          'exists (select 1 from public.quiz_choices as choice',
          'where choice.id = ' + q(questionId + '#' + index),
          'and choice.question_id = questions.id',
          'and choice.label = ' + q(label),
          'and choice.is_correct = ' + bool(index === legacy.correctIndex) + ')',
        ].join(' '),
      );
      const newChoices = authoredChoices.map(
        (choice) => '(' + q(choice.id) + ', ' + q(choice.label) + ', ' + bool(choice.correct) + ')',
      );
      L.push(
        [
          'with eligible as (',
          '  select questions.id from public.quiz_questions as questions',
          '  where questions.id = ' + q(questionId),
          '    and questions.problem_id = ' + q(group.problemId),
          '    and questions.prompt = ' + q(legacy.prompt),
          '    and questions.explain = ' + q('explain' in legacy ? legacy.explain : group.explain),
          '    and (select count(*) from public.quiz_choices as choice where choice.question_id = questions.id) = ' +
            legacy.labels.length,
          '    and ' + oldChoiceChecks.join('\n    and '),
          '), updated_question as (',
          '  update public.quiz_questions as questions',
          '  set prompt = ' + q(authoredQuestion.prompt) + ',',
          '      explain = ' + q(authoredQuestion.explain),
          '  from eligible',
          '  where questions.id = eligible.id',
          '  returning questions.id',
          ')',
          'update public.quiz_choices as choices',
          'set label = authored.label,',
          '    is_correct = authored.is_correct',
          'from (values ' + newChoices.join(', ') + ') as authored(id, label, is_correct),',
          '     updated_question',
          'where choices.id = authored.id',
          '  and choices.question_id = updated_question.id;',
        ].join('\n'),
      );
      L.push('');
    }
  }
}
