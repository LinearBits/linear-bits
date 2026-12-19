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

interface MatrixInput {
  mat: number[][];
  key: number;
}

interface MatrixState {
  mat: number[][];
  key: number;
  i: number | null; // current row
  j: number | null; // current column
  cur: number | null; // mat[i]![j] under inspection
  visited: [number, number][]; // cells the walk has already touched
  result: [number, number] | null; // answer cell, or null when not found
  done: boolean;
}

function record({ mat, key }: MatrixInput): Frame<MatrixState>[] {
  const visited: [number, number][] = [];

  const { emit, frames } = createPrepRecorder<MatrixState>(() => ({
    mat,
    key,
    i: null,
    j: null,
    cur: null,
    visited: visited.map((p): [number, number] => [p[0]!, p[1]!]),
    result: null,
    done: false,
  }));

  if (mat.length === 0) {
    emit(
      'DONE',
      'empty',
      `The matrix is empty, so the key ${key} cannot be present. Return [-1, -1].`,
      { done: true },
      'bad',
    );
    return frames;
  }

  let i = 0;
  let j = mat[0]!.length - 1;

  emit(
    'INIT',
    `key=${key}`,
    'Start at the top-right. A bigger cell steps left. A smaller cell steps down.',
    { i, j, cur: mat[i]![j] },
  );

  while (i < mat.length && j >= 0) {
    const cur = mat[i]![j];
    emit(
      'LOOK',
      `mat[${i}][${j}]=${cur}`,
      `Inspect the corner cell mat[${i}][${j}] = ${cur} and compare it with the key ${key}.`,
      { i, j, cur },
    );

    if (cur === key) {
      emit(
        'FOUND',
        `${i},${j}`,
        `mat[${i}][${j}] = ${cur} equals the key. The key is found at row ${i}, column ${j}. Return [${i}, ${j}].`,
        { i, j, cur, result: [i, j], done: true },
        'good',
      );
      return frames;
    }

    visited.push([i, j]);

    if (cur! > key) {
      emit(
        'LEFT',
        `j-- → ${j - 1}`,
        `${cur} > ${key}, so the rest of column ${j} is too big — every cell below this corner is even larger. Discard the column and move left: j becomes ${j - 1}.`,
        { i, j, cur },
      );
      j--;
    } else {
      emit(
        'DOWN',
        `i++ → ${i + 1}`,
        `${cur} < ${key}, so this whole row is too small from this corner leftward — everything to the left in row ${i} is even smaller. Discard the row and move down: i becomes ${i + 1}.`,
        { i, j, cur },
      );
      i++;
    }
  }

  emit(
    'DONE',
    'not found',
    `The walk stepped off the matrix (i=${i}, j=${j}) without matching, so the key ${key} is not present. Return [-1, -1].`,
    { i: i < mat.length ? i : null, j: j >= 0 ? j : null, done: true },
    'bad',
  );
  return frames;
}

function View({ frame }: PluginViewProps<MatrixState>) {
  const s = frame.state;
  const isVisited = (r: number, c: number) => s.visited.some((p) => p[0]! === r && p[1]! === c);
  const cellTone = (r: number, c: number): string => {
    if (s.result && s.result[0]! === r && s.result[1]! === c) return 'path';
    if (s.i === r && s.j === c && !s.done) return 'active';
    if (isVisited(r, c)) return 'visited';
    return '';
  };
  const active: [number, number] | null =
    s.i !== null && s.j !== null && !s.done ? [s.i, s.j] : null;
  return (
    <div className="board-area">
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <span className={cn(vizText.xs, 'uppercase tracking-[0.08em] text-ink3')}>key</span>
        <span
          className={cn(
            'rounded-md border border-edge px-1.5 py-0.5 font-mono',
            vizText.sm,
            'text-ink',
          )}
        >
          {s.key}
        </span>
        {s.cur !== null && !s.done && (
          <span
            className={cn(
              'rounded-md border px-1.5 py-0.5 font-mono',
              vizText.sm,
              s.cur === s.key
                ? 'border-good/40 text-good'
                : s.cur > s.key
                  ? 'border-accent/50 text-ink'
                  : 'border-edge text-ink2',
            )}
          >
            {s.cur}{' '}
            {s.cur === s.key ? 'found' : s.cur > s.key ? 'too big → left' : 'too small → down'}
          </span>
        )}
      </div>
      {s.mat.length === 0 ? (
        <VizEmpty message="empty matrix" />
      ) : (
        <GridBoard grid={s.mat} cellTone={cellTone} active={active} />
      )}
      {s.result ? (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>
          → [{s.result[0]!}, {s.result[1]!}]
        </div>
      ) : s.done ? (
        <div className={cn('mt-1 font-mono text-bad', vizText.base)}>→ [-1, -1]</div>
      ) : null}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<MatrixState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cmp =
    s.cur === null || s.done ? '—' : s.cur === s.key ? '= key' : s.cur > s.key ? '> key' : '< key';
  return (
    <VizInspector>
      <VizStatRow k="key" v={s.key} />
      <VizStatRow k="i (row)" v={s.i ?? '—'} />
      <VizStatRow k="j (col)" v={s.j ?? '—'} />
      <VizStatRow k="mat[i][j]" v={s.cur ?? '—'} />
      <VizStatRow k="vs key" v={cmp} />
      <VizStatRow
        k="result"
        v={s.result ? `[${s.result.join(', ')}]` : s.done ? '[-1, -1]' : '…'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-matrices-search-in-sorted-matrix';
export const title = 'Search in sorted matrix';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The walk for 29 starts on 11, the top-right cell. 11 is smaller than 29. Which way?',
    choices: [
      { label: 'Left. A smaller cell eliminates the row' },
      { label: 'Down. Everything above 11 is even smaller', correct: true },
      { label: 'Right. The next column may hold 29' },
      { label: 'Restart at the top-left and scan the row' },
    ],
    explain: '11 is smaller than 29, so the rest of that row is smaller too. The walk steps down.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The cursor is on 30 and the key is 29. Which step is legal?',
    choices: [
      { label: 'Down. 30 is too big, so the next row is smaller' },
      { label: 'Left onto 29. Everything to the right of 30 is larger', correct: true },
      { label: 'Up, back to 22' },
      { label: 'Binary-search the whole row' },
    ],
    explain:
      '30 is bigger than 29, so the rest of that column is bigger too. The walk steps left onto 29.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Why does the walk start at the top-right instead of the top-left?',
    choices: [
      {
        label: 'Top-left is the minimum: both right and down increase, so neither prunes',
        correct: true,
      },
      { label: 'The top-left is unsorted' },
      { label: 'The top-right is always the key' },
      { label: 'Rows are sorted descending' },
    ],
    explain:
      'From the top-right, left is smaller and down is larger. From the top-left, both directions grow.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'Which rule drops the key?',
    choices: [
      { label: 'Too big steps left, too small steps down' },
      { label: 'Too big steps down, too small steps left', correct: true },
      { label: 'Equal returns the current row and column' },
      { label: 'Stepping off the board returns [-1, -1]' },
    ],
    explain: 'Swapping the directions walks into the discarded region and can miss the key.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each comparison drops one row or one column. What is the cost of the walk?',
    choices: [
      { label: 'O(m+n) time and O(1) space', correct: true },
      { label: 'O(m·n) time — every cell is visited' },
      { label: 'O(m log n) time — each row is binary-searched' },
      { label: 'O(1) time — the key is always the top-right cell' },
    ],
    explain: 'The walk takes at most m down steps and n left steps, and it stores only the cursor.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'ssm1',
      label: 'find 29',
      value: {
        mat: [
          [1, 4, 7, 11],
          [8, 9, 16, 22],
          [10, 13, 29, 30],
          [21, 27, 33, 34],
        ],
        key: 29,
      },
    },
    {
      id: 'ssm2',
      label: 'find 5 (absent)',
      value: {
        mat: [
          [1, 4, 7, 11],
          [8, 9, 16, 22],
          [10, 13, 29, 30],
          [21, 27, 33, 34],
        ],
        key: 5,
      },
    },
    {
      id: 'ssm3',
      label: 'find 21 (bottom-left corner)',
      value: {
        mat: [
          [1, 4, 7, 11],
          [8, 9, 16, 22],
          [10, 13, 29, 30],
          [21, 27, 33, 34],
        ],
        key: 21,
      },
      hint: 'Expected [3, 0]: the walk zigzags 11 → 22 → 16 → 29 → 13 → 27 before reaching mat[3][0] = 21. A loop guard of j > 0 or i < rows − 1 stops one step short and wrongly returns [-1, -1].',
    },
    {
      id: 'ssm4',
      label: 'find 40 (larger than every value)',
      value: {
        mat: [
          [1, 4, 7, 11],
          [8, 9, 16, 22],
          [10, 13, 29, 30],
          [21, 27, 33, 34],
        ],
        key: 40,
      },
      hint: 'Expected [-1, -1]: every corner (11, 22, 30, 34) is smaller than 40, so the walk only moves down and leaves through the bottom edge (i = 4); the i < rows guard must stop it before indexing.',
    },
  ] satisfies SampleInput<MatrixInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MatrixState | undefined;
    return s?.result
      ? { ok: true, label: `[${s.result.join(',')}]` }
      : { ok: false, label: '[-1,-1]' };
  },
};
