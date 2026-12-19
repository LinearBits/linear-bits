import type { QuizQuestion } from '@linear-anim/runtime';
import type { CodePiece } from '@linear-anim/runtime';

export const quiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt:
      'The intervals are [[0,3],[1,2],[2,5],[4,6],[3,9]], sorted by finish time. What is kept?',
    choices: [
      { label: '[[0,3],[4,6]]. The first interval by start is always kept' },
      { label: '[[1,2],[2,5]]. [1,2] ends first, and 2 reaches that end', correct: true },
      { label: '[[1,2],[0,3],[2,5]]. Every interval that overlaps is still kept' },
      { label: '[[3,9]]. The longest interval is the one to keep' },
    ],
    explain: '[1,2] ends first. [2,5] starts at that end, so sharing the endpoint is allowed.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt:
      '[1,2] is kept, so the last end is 2. The next interval by finish time is [0,3]. What happens?',
    choices: [
      { label: 'Keep [0,3]. It ends later, so it replaces [1,2]' },
      { label: 'Reject [0,3]. It starts at 0, before 2', correct: true },
      { label: 'Keep both. Overlap is allowed when the earlier one is shorter' },
      { label: 'Stop. One rejection ends the sweep' },
    ],
    explain: '0 is before the last kept end, so [0,3] overlaps [1,2].',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'The last end is 2, and the next interval is [2,5]. What happens?',
    choices: [
      { label: 'Reject [2,5]. Sharing the endpoint 2 is an overlap' },
      { label: 'Keep [2,5]. 2 is at the last end, so it fits', correct: true },
      { label: 'Keep [4,6] instead. A later start is safer' },
      { label: 'Keep [3,9]. It covers more of the timeline' },
    ],
    explain: 'A start equal to the last end does not overlap. The last end then becomes 5.',
  },
  {
    id: 'medium-edge',
    difficulty: 'Medium',
    prompt:
      'The intervals are [[1,10],[2,3],[4,5]]. What does sorting by start keep, and what does finish order keep?',
    choices: [
      { label: 'Both orders keep [1,10] only' },
      { label: 'Start order keeps [1,10]. Finish order keeps [2,3] and [4,5]', correct: true },
      { label: 'Start order keeps [2,3] and [4,5]. Finish order keeps [1,10]' },
      { label: 'Finish order keeps all three, because they were sorted' },
    ],
    explain:
      '[1,10] starts first and blocks both short jobs. Finish order takes [2,3], then [4,5].',
  },
];

export const codePieces: CodePiece[] = [
  {
    id: 'sig',
    code: 'func schedule(intervals [][]int) int {\n\tsort.Slice(intervals, func(i, j int) bool {\n\t\treturn intervals[i][1] < intervals[j][1]\n\t})',
    role: 'maximum number of non-overlapping intervals',
  },
  {
    id: 'core-a',
    code: '\tcount, end := 0, math.MinInt\n\tfor _, iv := range intervals {',
    role: 'greedy scan: take non-overlapping intervals in end-time order',
  },
  {
    id: 'core-b',
    code: '\t\tif iv[0] >= end {\n\t\t\tcount++\n\t\t\tend = iv[1]\n\t\t}',
    role: 'keep the interval when it starts after the last chosen end',
  },
  {
    id: 'close',
    code: '\t}\n\treturn count\n}',
    role: 'return job count',
  },
];
