import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { createPrepRecorder } from '@linear-anim/runtime';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  RailStack,
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';

interface SpiralInput {
  matrix: number[][];
}

interface SpiralState {
  matrix: number[][];
  top: number;
  bot: number;
  left: number;
  right: number;
  active: [number, number] | null; // cell appended this frame
  visited: boolean[][]; // cells already appended to res
  res: number[]; // output so far
  done: boolean;
}

function emptyVisited(rows: number, cols: number): boolean[][] {
  return Array.from({ length: rows }, () => new Array<boolean>(cols).fill(false));
}

function cloneVisited(v: boolean[][]): boolean[][] {
  return v.map((row) => row.slice());
}

function record({ matrix }: SpiralInput): Frame<SpiralState>[] {
  const rows = matrix.length;
  const cols = rows > 0 ? matrix[0]!.length : 0;
  const visited = emptyVisited(rows, cols);
  const res: number[] = [];

  let top = 0;
  let bot = rows - 1;
  let left = 0;
  let right = cols - 1;

  const { emit, frames } = createPrepRecorder<SpiralState>(() => ({
    matrix,
    top,
    bot,
    left,
    right,
    active: null,
    visited: cloneVisited(visited),
    res: res.slice(),
    done: false,
  }));

  const snap = (
    type: string,
    note: string,
    caption: string,
    active: [number, number] | null,
    done: boolean,
    tone?: 'good' | 'bad',
  ) => emit(type, note, caption, { active, done }, tone);

  if (rows === 0 || cols === 0) {
    snap(
      'DONE',
      'empty',
      'The matrix is empty, so the spiral order is the empty list.',
      null,
      true,
      'good',
    );
    return frames;
  }

  snap(
    'INIT',
    `${rows}x${cols}`,
    `Peel one ring clockwise, then pull the four bounds in. Open rectangle: rows [${top}..${bot}], cols [${left}..${right}].`,
    null,
    false,
  );

  const take = (r: number, c: number) => {
    visited[r]![c] = true;
    res.push(matrix[r]![c]!);
  };

  while (top <= bot && left <= right) {
    // Top row: left -> right.
    for (let c = left; c <= right; c++) {
      take(top, c);
      snap(
        'TOP',
        `${matrix[top]![c]}`,
        `Top edge, row ${top}: append ${matrix[top]![c]} at (${top}, ${c}), then this row leaves the open rectangle.`,
        [top, c],
        false,
      );
    }
    top++;
    snap(
      'SHRINK',
      `top=${top}`,
      `Finished the top row. Move the top boundary down: top = ${top}. Remaining rows [${top}..${bot}].`,
      null,
      false,
    );

    // Right column: top -> bottom.
    const beforeRight = res.length;
    for (let r = top; r <= bot; r++) {
      take(r, right);
      snap(
        'RIGHT',
        `${matrix[r]![right]}`,
        `Right edge, column ${right}: append ${matrix[r]![right]} at (${r}, ${right}).`,
        [r, right],
        false,
      );
    }
    right--;
    snap(
      'SHRINK',
      `right=${right}`,
      res.length > beforeRight
        ? `Finished the right column. Move the right boundary in: right = ${right}. Remaining cols [${left}..${right}].`
        : `The right column is empty: rows [${top}..${bot}] have crossed, so nothing is appended. The right boundary still moves in: right = ${right}.`,
      null,
      false,
    );

    // Bottom row: right -> left (only if a row still remains).
    if (top <= bot) {
      const beforeBottom = res.length;
      for (let c = right; c >= left; c--) {
        take(bot, c);
        snap(
          'BOTTOM',
          `${matrix[bot]![c]}`,
          `Bottom edge, row ${bot}: append ${matrix[bot]![c]} at (${bot}, ${c}), walking right to left.`,
          [bot, c],
          false,
        );
      }
      bot--;
      snap(
        'SHRINK',
        `bot=${bot}`,
        res.length > beforeBottom
          ? `Finished the bottom row. Move the bottom boundary up: bot = ${bot}. Remaining rows [${top}..${bot}].`
          : `The bottom row is empty: cols [${left}..${right}] have crossed, so nothing is appended. The bottom boundary still moves up: bot = ${bot}.`,
        null,
        false,
      );
    } else {
      snap(
        'GUARD',
        'skip bottom',
        `top has passed bot, so that row was already taken on the way right. Skip the bottom pass or those cells are appended twice.`,
        null,
        false,
      );
    }

    // Left column: bottom -> top (only if a column still remains).
    if (left <= right) {
      const beforeLeft = res.length;
      for (let r = bot; r >= top; r--) {
        take(r, left);
        snap(
          'LEFT',
          `${matrix[r]![left]}`,
          `Left edge, column ${left}: append ${matrix[r]![left]} at (${r}, ${left}), walking bottom to top.`,
          [r, left],
          false,
        );
      }
      left++;
      snap(
        'SHRINK',
        `left=${left}`,
        res.length > beforeLeft
          ? `Finished the left column. Move the left boundary in: left = ${left}. Remaining cols [${left}..${right}].`
          : `The left column is empty: rows [${top}..${bot}] have crossed, so nothing is appended. The left boundary still moves in: left = ${left}.`,
        null,
        false,
      );
    } else {
      snap(
        'GUARD',
        'skip left',
        `left has passed right, so that column was already taken on the way down. Skip the upward pass.`,
        null,
        false,
      );
    }
  }

  snap(
    'DONE',
    `${res.length} cells`,
    `Bounds crossed (top > bot or left > right), so every cell has been peeled exactly once. Spiral order: [${res.join(', ')}].`,
    null,
    true,
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<SpiralState>) {
  const s = frame.state;
  const cellTone = (r: number, c: number) => {
    if (s.active && s.active[0]! === r && s.active[1]! === c) return 'path';
    if (s.visited[r]?.[c]) return 'visited';
    return 'land';
  };
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="bounds">
            <RailStat k="rows" v={`[${s.top}..${s.bot}]`} />
            <RailStat k="cols" v={`[${s.left}..${s.right}]`} />
          </RailGroup>
          <RailStack
            label="result"
            items={s.res.map(String)}
            highlightEnd="bottom"
            topLabel="last"
          />
          {s.done && <RailResult label="order" value={`[${s.res.join(', ')}]`} tone="good" />}
        </>
      }
    >
      <GridBoard grid={s.matrix} cellTone={cellTone} active={s.active} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<SpiralState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="top" v={s.top} />
      <VizStatRow k="bot" v={s.bot} />
      <VizStatRow k="left" v={s.left} />
      <VizStatRow k="right" v={s.right} />
      <VizStatRow k="current" v={s.active ? `(${s.active[0]!}, ${s.active[1]!})` : '—'} />
      <VizStatRow k="appended" v={s.res.length} />
      <VizStatRow k="result" v={s.done ? `[${s.res.join(', ')}]` : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-matrices-spiral-matrix';
export const title = 'Spiral Matrix';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt:
      'On [[1,2,3],[4,5,6],[7,8,9]] the top row has just taken 1, 2, 3 and top moved from 0 to 1. What is appended next?',
    choices: [
      { label: '4, then 5, across the middle row' },
      { label: '6, then 9, down the right column', correct: true },
      { label: '3 again, because the corner belongs to two edges' },
      { label: '9, 8, 7, along the bottom before the right column' },
    ],
    explain:
      'Clockwise order is right, down, left, up. After the top edge, the right edge is next.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt:
      'A single row [1, 2, 3] just finished left to right, so top has passed bot. Which legs still run?',
    choices: [
      { label: 'Bottom and left. Every spiral walks four sides' },
      {
        label: 'None. The row was already taken, so both remaining legs are skipped',
        correct: true,
      },
      { label: 'Only the left column, upward over 1' },
      { label: 'The same row again, right to left' },
    ],
    explain: 'Once top > bot the open rectangle is empty. Another pass reprints 1, 2, 3.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt:
      'On a 5×3 the inner lap is the column 5, 8, 11. After 5 is appended rightward, the right bound is already consumed. What does left ≤ right decide?',
    choices: [
      { label: 'Skip the upward leg, so 8 is not printed a second time', correct: true },
      { label: 'Climb that column and append 8 again' },
      { label: 'Restart the outer ring' },
      { label: 'Stop before 11, because the rectangle looks like one cell' },
    ],
    explain:
      'The rightward step took the only remaining cell in that row and pulled right past left. The upward leg must not run.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'Which rule appends a cell twice?',
    choices: [
      { label: 'Pull top down after the rightward pass, before walking down' },
      { label: 'Walk the bottom row after top has passed bot', correct: true },
      { label: 'Append the top row from left to right' },
      { label: 'Stop when top > bot or left > right' },
    ],
    explain:
      'The last remaining row was already consumed on the way right. A bottom pass walks it again.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'sm1',
      label: '3×3',
      value: {
        matrix: [
          [1, 2, 3],
          [4, 5, 6],
          [7, 8, 9],
        ],
      },
    },
    {
      id: 'sm2',
      label: '3×4',
      value: {
        matrix: [
          [1, 2, 3, 4],
          [5, 6, 7, 8],
          [9, 10, 11, 12],
        ],
      },
    },
    {
      id: 'sm3',
      label: '5×3 (tall)',
      value: {
        matrix: [
          [1, 2, 3],
          [4, 5, 6],
          [7, 8, 9],
          [10, 11, 12],
          [13, 14, 15],
        ],
      },
      hint: 'Expected [1, 2, 3, 6, 9, 12, 15, 14, 13, 10, 7, 4, 5, 8, 11]: the inner lap prints 5, then 8 and 11 down the right side, which empties the matrix. The left ≤ right re-check (1 ≤ 0) then fails; without it the up leg prints 8 a second time.',
    },
  ] satisfies SampleInput<SpiralInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SpiralState | undefined;
    if (!s) return { ok: false, label: 'no frames' };
    return { ok: true, label: `[${s.res.join(', ')}]` };
  },
};
