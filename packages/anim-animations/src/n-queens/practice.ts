import type { QuizQuestion } from '@linear-anim/runtime';
import type { CodePiece } from '@linear-anim/runtime';

export const quiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'For n=4, a queen is at row 0, column 0. Which is the first safe column in row 1?',
    choices: [
      {
        label: 'Column 0 — reuse the occupied column.',
      },
      {
        label: 'Column 2 — avoid the same column and diagonal.',
        correct: true,
      },
      {
        label: 'Column 1 — adjacent columns cannot attack.',
      },
      {
        label: 'No column — every square in row 1 is attacked.',
      },
    ],
    explain:
      'Column 0 shares a column and column 1 is diagonal to (0,0). Column 2 is the first candidate safe from that queen.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'What should a first-solution N-Queens search report for n=3?',
    choices: [
      {
        label: 'Attacking queens — three columns can still attack.',
      },
      {
        label: 'Partial success — a partial board with success true.',
      },
      {
        label: 'Attempt count — how many placements were tried.',
      },
      {
        label: 'Failed search — no placement and success false.',
        correct: true,
      },
    ],
    explain:
      'No arrangement of three nonattacking queens exists on a 3×3 board. Backtracking exhausts the branches and reports failure, not a partial solution.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'A queen is at (row 0, col 1). Is (row 2, col 3) safe from that queen?',
    choices: [
      {
        label: 'Diagonal hit — both gaps are 2, so they share a diagonal.',
        correct: true,
      },
      {
        label: 'Different cells — a different row and column is enough.',
      },
      {
        label: 'Whole rows — every later row is attacked.',
      },
      {
        label: 'Next row — diagonals reach only one row ahead.',
      },
    ],
    explain:
      'The row difference and absolute column difference are both 2. Equal differences mean the squares share a diagonal.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'A deeper recursive call fails after setting queens[row]=col. What must happen before trying another column?',
    choices: [
      {
        label: 'Early success — one filled row means the search is done.',
      },
      {
        label: 'Keep the column — the next trial stacks two queens.',
      },
      {
        label: 'Undo the row — set queens[row] back to -1.',
        correct: true,
      },
      {
        label: 'Restart the board — search again from row 0.',
      },
    ],
    explain:
      'Backtracking removes the failed placement before exploring the next choice. Restoring the row to -1 keeps the partial board consistent.',
  },
];

export const goSolution = `func solveNQueens(n int) ([]int, bool) {
	queens := make([]int, n)
	for i := range queens {
		queens[i] = -1
	}

	safe := func(row, col int) bool {
		for r := 0; r < row; r++ {
			c := queens[r]
			if c == col || abs(c-col) == abs(r-row) {
				return false
			}
		}
		return true
	}

	var place func(row int) bool
	place = func(row int) bool {
		if row == n {
			return true
		}
		for col := 0; col < n; col++ {
			if safe(row, col) {
				queens[row] = col
				if place(row + 1) {
					return true
				}
				queens[row] = -1 // backtrack
			}
		}
		return false
	}

	if place(0) {
		return queens, true
	}
	return nil, false
}

func abs(x int) int {
	if x < 0 {
		return -x
	}
	return x
}
`;

const stages = [
  [
    'initialize-board',
    'func solveNQueens(n int)',
    '\tsafe := func(row, col int) bool {',
    'initialize each row without a queen',
  ],
  [
    'check-conflicts',
    '\tsafe := func(row, col int) bool {',
    '\tvar place func(row int) bool',
    'reject shared columns and diagonals',
  ],
  [
    'base-case',
    '\tvar place func(row int) bool',
    '\t\tfor col := 0; col < n; col++ {',
    'stop when every row has a queen',
  ],
  [
    'try-columns',
    '\t\tfor col := 0; col < n; col++ {',
    '\t\treturn false\n\t}',
    'try each column and backtrack',
  ],
  [
    'return-placement',
    '\t\treturn false\n\t}',
    'func abs(x int)',
    'return a complete placement or no solution',
  ],
  ['diagonal-distance', 'func abs(x int)', '', 'compare diagonal distances'],
] as const;

export const codePieces: CodePiece[] = stages.map(([id, start, end, role]) => {
  const begin = goSolution.indexOf(start);
  const finish = end ? goSolution.indexOf(end, begin + start.length) : goSolution.length;
  if (begin < 0 || finish < 0) throw new Error('Missing queens code stage: ' + id);
  return { id, code: goSolution.slice(begin, finish).trimEnd(), role };
});
