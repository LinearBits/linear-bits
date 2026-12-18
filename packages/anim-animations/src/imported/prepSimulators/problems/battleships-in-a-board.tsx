import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';

interface BattleshipsInput {
  board: string[][]; // each cell is 'X' (ship) or '.' (water)
}

interface BattleshipsState {
  board: string[][];
  i: number | null; // current row
  j: number | null; // current col
  count: number; // ships counted so far
  counted: [number, number][]; // top-left corners we have counted
  isShip: boolean; // current cell is 'X'
  isCorner: boolean; // current cell is a newly counted top-left corner
  done: boolean;
}

function record({ board }: BattleshipsInput): Frame<BattleshipsState>[] {
  const counted: [number, number][] = [];
  let count = 0;
  const rows = board.length;
  const cols = board[0]?.length ?? 0;

  const { emit, frames } = createPrepRecorder<BattleshipsState>(() => ({
    board,
    i: null,
    j: null,
    count,
    counted: counted.map((c): [number, number] => [c[0]!, c[1]!]),
    isShip: false,
    isCorner: false,
    done: false,
  }));

  emit(
    'INIT',
    `${rows}x${cols}`,
    "Count an X only when the cell above and the cell to the left are not X. That cell is the ship's top-left.",
    {},
  );

  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const ship = board[i]![j] === 'X';
      if (!ship) {
        emit(
          'WATER',
          `(${i},${j})=.`,
          `Cell (${i}, ${j}) is water ('.'). Nothing to count here — keep scanning.`,
          { i, j, isShip: false, isCorner: false },
        );
        continue;
      }
      const up = i === 0 || board[i - 1]![j] !== 'X';
      const left = j === 0 || board[i]![j - 1] !== 'X';
      if (up && left) {
        count++;
        counted.push([i, j]);
        emit(
          'CORNER',
          `ship #${count}`,
          `Cell (${i}, ${j}) is 'X' and both its top neighbour ${i === 0 ? '(off-board)' : `(${i - 1}, ${j})`} and left neighbour ${j === 0 ? '(off-board)' : `(${i}, ${j - 1})`} are NOT 'X'. This is a ship's top-left corner — count it. Ships = ${count}.`,
          { i, j, isShip: true, isCorner: true },
          'good',
        );
      } else {
        const reason = !up
          ? `the cell above (${i - 1}, ${j}) is also 'X'`
          : `the cell to the left (${i}, ${j - 1}) is also 'X'`;
        emit(
          'BODY',
          `(${i},${j}) body`,
          `Cell (${i}, ${j}) is 'X', but ${reason}, so it belongs to a ship already counted at its corner. Skip it to avoid double-counting.`,
          { i, j, isShip: true, isCorner: false },
        );
      }
    }
  }

  emit(
    'DONE',
    `${count} ship${count === 1 ? '' : 's'}`,
    `Finished the single pass over all ${rows * cols} cells. Each ship was counted exactly once at its top-left corner, giving ${count} battleship${count === 1 ? '' : 's'}.`,
    { i: null, j: null, isShip: false, isCorner: false, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<BattleshipsState>) {
  const s = frame.state;
  const isCounted = (r: number, c: number) => s.counted.some(([cr, cc]) => cr === r && cc === c);
  const grid = s.board.map((row) => row.map((ch) => (ch === 'X' ? 'X' : '·')));
  const active: [number, number] | null = s.i !== null && s.j !== null ? [s.i, s.j] : null;
  const cellTone = (r: number, c: number) => {
    if (isCounted(r, c)) return 'path'; // top-left corners that were counted
    if (s.board[r]![c] === 'X') return 'land'; // ship body (not a corner)
    return 'water';
  };
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        ships counted = <span className="font-mono text-ink">{s.count}</span>
        {active && (
          <>
            {' · '}at (
            <span className="font-mono text-ink">
              {active[0]!}, {active[1]!}
            </span>
            )
          </>
        )}
      </div>
      <GridBoard grid={grid} cellTone={cellTone} active={active} />
      <div className={cn(vizText.xs, 'text-ink3')}>
        <span className="font-mono text-good">highlighted</span> = counted top-left corner ·{' '}
        <span className="font-mono">X</span> = ship body · <span className="font-mono">·</span> =
        water
      </div>
      {s.done && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>
          → {s.count} battleship{s.count === 1 ? '' : 's'}
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<BattleshipsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cell = s.i !== null && s.j !== null ? s.board[s.i]![s.j] : null;
  return (
    <VizInspector>
      <VizStatRow k="cell (i,j)" v={s.i !== null && s.j !== null ? `(${s.i}, ${s.j})` : '—'} />
      <VizStatRow k="value" v={cell === null ? '—' : cell === 'X' ? "'X'" : "'.'"} />
      <VizStatRow k="is ship" v={s.isShip ? 'yes' : 'no'} />
      <VizStatRow
        k="top-left corner"
        v={s.isCorner ? 'yes — counted' : s.isShip ? 'no (body)' : '—'}
      />
      <VizStatRow k="ships" v={s.count} />
      <VizStatRow k="status" v={s.done ? 'done' : 'scanning'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-matrices-battleships-in-a-board';
export const title = 'Battleships in a Board';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The board is X . . X / . . . X / . . . X. How many ships?',
    choices: [
      { label: '2. The corners are (0, 0) and (0, 3)', correct: true },
      { label: '4. Every X is a ship' },
      { label: '1. The vertical ship joins the first X' },
      { label: '3. The bottom X starts a new ship' },
    ],
    explain:
      '(1, 3) and (2, 3) have an X above them, so they belong to the ship that started at (0, 3).',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt:
      'The scan reaches (0, 3), which is X. The cell above is off the board and the cell to the left is water. What happens?',
    choices: [
      { label: "Count it. This is the second ship's top-left", correct: true },
      { label: 'Skip it because another X exists in the row' },
      { label: 'Flood the whole column before moving on' },
      { label: 'Count it only after visiting (2, 3)' },
    ],
    explain: 'A corner is an X with no X above and no X to the left. Both checks pass at (0, 3).',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Cell (1, 3) is X and the cell above it is also X. Is it a new ship?',
    choices: [
      { label: 'No. It continues the ship that started at (0, 3)', correct: true },
      { label: 'Yes. Each row starts its own ship' },
      { label: 'Yes. Only the left neighbor matters' },
      { label: 'No. Water in column 2 splits every column' },
    ],
    explain: 'The cell above is X, so (1, 3) is not a top-left corner.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The board is X . X X / X . . . / X . X .. Checking only the cell above counts (0, 3). What is the right count?',
    choices: [
      { label: '3. (0, 3) has an X to its left, so it is the same ship as (0, 2)', correct: true },
      { label: '4. The cell above (0, 3) is empty, so it is a new ship' },
      { label: '2. The one-cell ship at (2, 2) is ignored' },
      { label: '5. Every X in column 0 is its own ship' },
    ],
    explain:
      'Both neighbors matter. The horizontal ship starts at (0, 2). A left-only miss returns 4.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each cell is visited once and the scan stores only the count. What is the cost?',
    choices: [
      { label: 'O(m·n) time and O(1) space', correct: true },
      { label: 'O(m·n) time and O(m·n) space — a visited cell for every X' },
      { label: 'O(number of ships) time — water cells are skipped' },
      { label: 'O(m + n) time — only the border is scanned' },
    ],
    explain: 'The scan is one pass over the board and keeps only the running count.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'bb1',
      label: '2 ships',
      value: {
        board: [
          ['X', '.', '.', 'X'],
          ['.', '.', '.', 'X'],
          ['.', '.', '.', 'X'],
        ],
      },
    },
    {
      id: 'bb2',
      label: '3 ships',
      value: {
        board: [
          ['X', '.', 'X', 'X'],
          ['X', '.', '.', '.'],
          ['X', '.', 'X', '.'],
        ],
      },
      hint: 'Expected 3: a vertical ship down column 0, a horizontal ship at (0, 2)–(0, 3), and a one-cell ship at (2, 2). Checking only the cell above would also count (0, 3) and return 4.',
    },
  ] satisfies SampleInput<BattleshipsInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as BattleshipsState | undefined;
    const n = s?.count ?? 0;
    return { ok: true, label: `${n} battleship${n === 1 ? '' : 's'}` };
  },
};
