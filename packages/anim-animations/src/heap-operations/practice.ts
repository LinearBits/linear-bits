import type { QuizQuestion } from '@linear-anim/runtime';
import type { CodePiece } from '@linear-anim/runtime';

export const quiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'Insert puts 1 at the end of [5, 3, 8]. Which repair runs?',
    choices: [
      { label: 'Sort the whole array' },
      { label: 'Sift down from the root' },
      {
        label: 'Sift up: 1 is smaller than its parent, so it bubbles toward the root',
        correct: true,
      },
      { label: 'Leave 1 at the leaf. The root is already the minimum' },
    ],
    explain: 'Insert appends, then sifts up while the new value is smaller than its parent.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'What does extract return from a min-heap?',
    choices: [
      { label: 'The last leaf, because it is cheapest to remove' },
      { label: 'The current root, which is the minimum', correct: true },
      { label: 'The larger child of the root' },
      { label: 'Whichever value was inserted first' },
    ],
    explain:
      'The root is the minimum. Extract returns it, moves the last leaf to the root, then sifts down.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'After extract, 4 is at the root with children 3 and 2. Which swap is right?',
    choices: [
      { label: 'Swap 4 with 3, the left child, and stop' },
      { label: 'Swap 4 with 2, the smaller child, then keep sifting if needed', correct: true },
      { label: 'Swap 4 with the larger child so the big value sinks faster' },
      { label: 'Do not swap. 4 was a leaf, so the heap is already valid' },
    ],
    explain:
      'A min-heap sifts down toward the smaller child. Swapping with 3 would leave 3 above 2.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'Which repair runs on the wrong operation?',
    choices: [
      { label: 'Sift up after an append, while the new value is smaller than its parent' },
      { label: 'Sift down after extract, from the root toward the smaller child' },
      { label: 'Sift down after insert, and sift up after extract', correct: true },
      { label: 'Stop sifting up once the value is ≥ its parent' },
    ],
    explain:
      'Insert sifts up from the new leaf. Extract sifts down from the root. Swapping those repairs breaks the heap.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'One insert or one extract walks a single path. What does that cost?',
    choices: [
      { label: 'O(n) time and O(1) space — the whole array is scanned' },
      { label: 'O(log n) time per operation and O(n) space for the heap', correct: true },
      { label: 'O(1) time — the root is always the answer with no repair' },
      { label: 'O(n log n) time per insert — the array is fully sorted' },
    ],
    explain: 'The path from leaf to root is at most the height. The array holds n values.',
  },
];

export const goSolution = `type MinHeap struct{ a []int }

func (h *MinHeap) Insert(v int) {
	h.a = append(h.a, v)
	h.siftUp(len(h.a) - 1)
}

func (h *MinHeap) ExtractMin() int {
	if len(h.a) == 0 {
		return 0
	}
	min := h.a[0]
	last := len(h.a) - 1
	h.a[0] = h.a[last]
	h.a = h.a[:last]
	if len(h.a) > 0 {
		h.siftDown(0)
	}
	return min
}

func (h *MinHeap) siftUp(i int) {
	for i > 0 {
		p := (i - 1) / 2
		if h.a[i] >= h.a[p] {
			return
		}
		h.a[i], h.a[p] = h.a[p], h.a[i]
		i = p
	}
}

func (h *MinHeap) siftDown(i int) {
	n := len(h.a)
	for {
		l, r, smallest := 2*i+1, 2*i+2, i
		if l < n && h.a[l] < h.a[smallest] {
			smallest = l
		}
		if r < n && h.a[r] < h.a[smallest] {
			smallest = r
		}
		if smallest == i {
			return
		}
		h.a[i], h.a[smallest] = h.a[smallest], h.a[i]
		i = smallest
	}
}
`;

const stages = [
  [
    'heap-type-insert',
    'type MinHeap struct',
    'func (h *MinHeap) ExtractMin()',
    'define the heap and insert a value',
  ],
  [
    'extract-root',
    'func (h *MinHeap) ExtractMin()',
    '\tif len(h.a) > 0 {',
    'return the minimum and replace the root',
  ],
  [
    'repair-after-extract',
    '\tif len(h.a) > 0 {',
    'func (h *MinHeap) siftUp(i int)',
    'restore the heap after extraction',
  ],
  [
    'sift-up',
    'func (h *MinHeap) siftUp(i int)',
    'func (h *MinHeap) siftDown(i int)',
    'move a new value toward the root',
  ],
  [
    'choose-child',
    'func (h *MinHeap) siftDown(i int)',
    '\t\tif smallest == i {',
    'choose the smaller child',
  ],
  ['finish-sift-down', '\t\tif smallest == i {', '', 'stop or keep moving down'],
] as const;

export const codePieces: CodePiece[] = stages.map(([id, start, end, role]) => {
  const begin = goSolution.indexOf(start);
  const finish = end ? goSolution.indexOf(end, begin + start.length) : goSolution.length;
  if (begin < 0 || finish < 0) throw new Error('Missing heap code stage: ' + id);
  return { id, code: goSolution.slice(begin, finish).trimEnd(), role };
});
