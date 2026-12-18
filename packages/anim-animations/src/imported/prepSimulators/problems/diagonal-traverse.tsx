import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStack,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';

interface DiagonalInput {
  mat: number[][];
}

interface DiagonalState {
  mat: number[][];
  r: number; // current row
  c: number; // current column
  dir: 1 | -1; // 1 = up-right, -1 = down-left
  res: number[]; // values emitted so far, in output order
  visited: boolean[][]; // cells already appended to res
  done: boolean;
}

function record({ mat }: DiagonalInput): Frame<DiagonalState>[] {
  const m = mat.length;
  const n = mat[0]!.length;
  const res: number[] = [];
  const visited: boolean[][] = mat.map((row) => row.map(() => false));

  let r = 0;
  let c = 0;
  let dir: 1 | -1 = 1;

  const cloneVisited = () => visited.map((row) => row.slice());
  const dirName = (d: 1 | -1) => (d === 1 ? 'up-right ↗' : 'down-left ↙');

  const { emit, frames } = createPrepRecorder<DiagonalState>(() => ({
    mat: mat,
    r: r,
    c: c,
    dir: dir,
    res: res.slice(),
    visited: cloneVisited(),
    done: false,
  }));

  emit(
    'INIT',
    `${m}×${n}`,
    'On a border, step along that border and reverse direction. Otherwise keep moving up-right or down-left.',
    {},
  );

  for (let i = 0; i < m * n; i++) {
    // Append current cell.
    res.push(mat[r]![c]!);
    visited[r]![c] = true;
    emit(
      'VISIT',
      `take ${mat[r]![c]}`,
      `Read mat[${r}][${c}] = ${mat[r]![c]} and append it to the output (now length ${res.length}). Current direction is ${dirName(dir)}.`,
      {},
    );

    if (i === m * n - 1) break; // all cells collected; stop before moving off-grid

    // Decide the next cell, mirroring the Go solution exactly.
    if (dir === 1) {
      if (c === n - 1) {
        r++;
        dir = -1;
        emit(
          'TURN',
          `→ down to (${r},${c})`,
          `Moving up-right but already at the last column (c = ${c} = n−1), so we can't go right. Step DOWN to (${r},${c}) and flip direction to ${dirName(dir)}.`,
          {},
        );
      } else if (r === 0) {
        c++;
        dir = -1;
        emit(
          'TURN',
          `→ right to (${r},${c})`,
          `Moving up-right but already on the top row (r = 0), so we can't go up. Step RIGHT to (${r},${c}) and flip direction to ${dirName(dir)}.`,
          {},
        );
      } else {
        r--;
        c++;
        emit(
          'STEP',
          `↗ to (${r},${c})`,
          `Continue up-right: r−1, c+1 → (${r},${c}). Still inside the grid, keep going ${dirName(dir)}.`,
          {},
        );
      }
    } else {
      if (r === m - 1) {
        c++;
        dir = 1;
        emit(
          'TURN',
          `→ right to (${r},${c})`,
          `Moving down-left but already on the last row (r = ${r} = m−1), so we can't go down. Step RIGHT to (${r},${c}) and flip direction to ${dirName(dir)}.`,
          {},
        );
      } else if (c === 0) {
        r++;
        dir = 1;
        emit(
          'TURN',
          `→ down to (${r},${c})`,
          `Moving down-left but already on the first column (c = 0), so we can't go left. Step DOWN to (${r},${c}) and flip direction to ${dirName(dir)}.`,
          {},
        );
      } else {
        r++;
        c--;
        emit(
          'STEP',
          `↙ to (${r},${c})`,
          `Continue down-left: r+1, c−1 → (${r},${c}). Still inside the grid, keep going ${dirName(dir)}.`,
          {},
        );
      }
    }
  }

  emit(
    'DONE',
    `[${res.join(',')}]`,
    `Every one of the ${m * n} cells has been read exactly once. The diagonal order is [${res.join(', ')}].`,
    { done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<DiagonalState>) {
  const s = frame.state;
  const cellTone = (r: number, c: number) => {
    if (!s.done && r === s.r && c === s.c) return 'path';
    if (s.visited[r]?.[c]) return 'visited';
    return '';
  };
  const active: [number, number] | null = s.done ? null : [s.r, s.c];
  const dirLabel = s.dir === 1 ? '↗' : '↙';
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="pos">
            <RailStat k="r" v={s.r} />
            <RailStat k="c" v={s.c} />
            <RailStat k="dir" v={dirLabel} tone="accent" />
          </RailGroup>
          <RailStack
            label="output"
            items={s.res.map(String)}
            highlightEnd="bottom"
            topLabel="last"
          />
          {s.done && <RailResult label="answer" value={`[${s.res.join(',')}]`} tone="good" />}
        </>
      }
    >
      <GridBoard grid={s.mat} cellTone={cellTone} active={active} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<DiagonalState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="r,c" v={`(${s.r}, ${s.c})`} />
      <VizStatRow k="dir" v={s.dir === 1 ? 'up-right ↗' : 'down-left ↙'} />
      <VizStatRow k="mat[r][c]" v={s.mat[s.r]?.[s.c] ?? '—'} />
      <VizStatRow k="collected" v={s.res.length} />
      <VizStatRow k="result" v={s.done ? `[${s.res.join(', ')}]` : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-matrices-diagonal-traverse';
export const title = 'Diagonal Traverse';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The grid is [[1,2,3],[4,5,6],[7,8,9]]. What is the diagonal order?',
    choices: [
      { label: '[1, 2, 4, 7, 5, 3, 6, 8, 9]', correct: true },
      { label: '[1, 2, 3, 6, 5, 4, 7, 8, 9]. The walk follows rows' },
      { label: '[1, 4, 7, 2, 5, 8, 3, 6, 9]. The walk follows columns' },
      { label: '[1, 2, 3, 4, 5, 6, 7, 8, 9]. Diagonals are read left to right only' },
    ],
    explain:
      '1 turns right to 2, 2 goes down-left to 4, and the first column turns down to 7. The climb then reads 5 and 3.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: '2 has just stepped to 4, and the direction is down-left. What is next?',
    choices: [
      { label: 'Step down to 7 and head up-right. The next reads are 5, then 3', correct: true },
      { label: 'Step left off the grid. The first column keeps going down-left' },
      { label: 'Step right to 5 before reversing' },
      { label: 'Jump to 3. The diagonal skips the bottom-left cell' },
    ],
    explain:
      'Down-left cannot leave the first column. The walk steps down onto 7 and heads up-right through 5 to 3.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Just after 1 is taken from the top-left, where does the walk go?',
    choices: [
      { label: 'The next cell is 2, and the direction is now down-left', correct: true },
      { label: 'Up-right off the grid. The top row does not turn' },
      { label: 'Down to 4. The first move follows the column' },
      { label: '2 and 4 are already taken. The turn waits for the whole diagonal' },
    ],
    explain: 'Up-right cannot leave the top row, so the walk steps right onto 2 and reverses.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The grid is [[1,2,3],[4,5,6]], and the column count is taken from the two rows. What is missed?',
    choices: [
      {
        label: 'Order is [1, 2, 4, 5, 3, 6]: climb 5->3, then step down to 6 on right',
        correct: true,
      },
      { label: 'The walk stops early at [1, 2, 4, 5] when column 2 goes out of bounds' },
      { label: 'The order is [1, 2, 3, 4, 5, 6]. A wide grid is read by rows' },
      { label: 'The order is [1, 4, 2, 5, 3, 6]. Every diagonal is read downward' },
    ],
    explain:
      'The third column is real. From 5 the up-right step lands on 3, and the last column then steps down to 6.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each cell is read once, and the walk keeps only the cursor and the direction. What is the cost?',
    choices: [
      { label: 'O(m·n) time and O(1) extra space', correct: true },
      { label: 'O(m·n) time and O(m·n) extra space — every diagonal is stored first' },
      { label: 'O((m·n)²) time and O(1) extra space — rescan the full grid per diagonal' },
      { label: 'O(m+n) time and O(1) extra space — only the borders are visited' },
    ],
    explain: 'One pass visits every cell. The extra state is the cursor and the direction.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'dt1',
      label: '[[1,2,3],[4,5,6],[7,8,9]]',
      value: {
        mat: [
          [1, 2, 3],
          [4, 5, 6],
          [7, 8, 9],
        ],
      },
    },
    {
      id: 'dt2',
      label: '[[1,2],[3,4]]',
      value: {
        mat: [
          [1, 2],
          [3, 4],
        ],
      },
    },
    {
      id: 'dt3',
      label: '[[1,2,3],[4,5,6]]',
      value: {
        mat: [
          [1, 2, 3],
          [4, 5, 6],
        ],
      },
      hint: 'Expected [1, 2, 4, 5, 3, 6]: in this 2 × 3 grid the third diagonal climbs from (1, 1) to the top-right corner (0, 2), where the walk must step down to (1, 2). Code that bounds columns by the row count (or assumes a square grid) runs off the grid.',
    },
  ] satisfies SampleInput<DiagonalInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DiagonalState | undefined;
    return s ? { ok: true, label: `[${s.res.join(',')}]` } : { ok: false, label: 'no result' };
  },
};
