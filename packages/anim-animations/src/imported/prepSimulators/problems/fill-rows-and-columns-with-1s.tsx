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
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';

interface FillInput {
  mat: number[][];
}

type Phase = 'init' | 'scan-row0' | 'scan-col0' | 'mark' | 'apply' | 'borders' | 'done';

interface FillState {
  mat: number[][]; // current matrix snapshot
  m: number;
  n: number;
  phase: Phase;
  row0: boolean; // does the original first row contain a 1?
  col0: boolean; // does the original first column contain a 1?
  active: [number, number] | null; // cell being looked at this step
  marked: [number, number][]; // marker cells written into row0/col0 during the mark pass
  filled: [number, number][]; // interior cells turned to 1 during the apply pass
  border: [number, number][]; // border cells restored to 1 during the borders pass
  done: boolean;
}

function clone(mat: number[][]): number[][] {
  return mat.map((row) => row.slice());
}

function record({ mat: input }: FillInput): Frame<FillState>[] {
  const mat = clone(input);
  const m = mat.length;
  const n = m > 0 ? mat[0]!.length : 0;
  let row0 = false;
  let col0 = false;
  const marked: [number, number][] = [];
  const filled: [number, number][] = [];
  const border: [number, number][] = [];

  const { emit, frames } = createPrepRecorder<FillState>(() => ({
    mat: clone(mat),
    m: m,
    n: n,
    row0: row0,
    col0: col0,
    marked: marked.map((p) => [p[0]!, p[1]!] as [number, number]),
    filled: filled.map((p) => [p[0]!, p[1]!] as [number, number]),
    border: border.map((p) => [p[0]!, p[1]!] as [number, number]),
    phase: 'init',
    active: null,
    done: false,
  }));

  emit(
    'INIT',
    `${m}x${n}`,
    'Remember whether the first row and first column already hold a 1. Interior 1s mark those lanes, and the lanes are filled last.',
    { phase: 'init', active: null },
  );

  if (m === 0 || n === 0) {
    emit(
      'DONE',
      'empty',
      `The matrix is empty, so there is nothing to fill.`,
      { phase: 'done', active: null, done: true },
      'good',
    );
    return frames;
  }

  // Pass 1a: flag whether the original first row has a 1.
  for (let j = 0; j < n; j++) {
    if (mat[0]![j] === 1) row0 = true;
    emit(
      'SCAN_ROW0',
      `row0=${row0}`,
      `Scanning the first row to record its own state before we overwrite it. mat[0][${j}] = ${mat[0]![j]}. row0 is now ${row0}${row0 ? ' — the top row already had a 1, so we must rebuild it fully at the end.' : '.'}`,
      { phase: 'scan-row0', active: [0, j] },
    );
  }

  // Pass 1b: flag whether the original first column has a 1.
  for (let i = 0; i < m; i++) {
    if (mat[i]![0] === 1) col0 = true;
    emit(
      'SCAN_COL0',
      `col0=${col0}`,
      `Scanning the first column to record its own state before we overwrite it. mat[${i}][0] = ${mat[i]![0]}. col0 is now ${col0}${col0 ? ' — the left column already had a 1, so we must rebuild it fully at the end.' : '.'}`,
      { phase: 'scan-col0', active: [i, 0] },
    );
  }

  // Pass 2: mark from the interior. A 1 at (i,j) records itself in row0 and col0.
  for (let i = 1; i < m; i++) {
    for (let j = 1; j < n; j++) {
      if (mat[i]![j] === 1) {
        mat[i]![0] = 1;
        mat[0]![j] = 1;
        marked.push([i, 0]);
        marked.push([0, j]);
        emit(
          'MARK',
          `mark ${i},${j}`,
          `Interior cell mat[${i}][${j}] = 1, so this row and column must become all 1s. We record that by setting the markers mat[${i}][0] = 1 and mat[0][${j}] = 1 in the marker lanes.`,
          { phase: 'mark', active: [i, j] },
        );
      } else {
        emit(
          'MARK',
          `skip ${i},${j}`,
          `Interior cell mat[${i}][${j}] = 0 — nothing to mark for this cell.`,
          { phase: 'mark', active: [i, j] },
        );
      }
    }
  }

  // Pass 3: apply markers to the interior.
  for (let i = 1; i < m; i++) {
    for (let j = 1; j < n; j++) {
      if (mat[i]![0] === 1 || mat[0]![j] === 1) {
        const already = mat[i]![j] === 1;
        mat[i]![j] = 1;
        if (!already) filled.push([i, j]);
        emit(
          'APPLY',
          `fill ${i},${j}`,
          `Row marker mat[${i}][0] = ${mat[i]![0]}, column marker mat[0][${j}] = ${mat[0]![j]} — at least one is set, so set mat[${i}][${j}] = 1${already ? ' (it was already 1).' : '.'}`,
          { phase: 'apply', active: [i, j] },
        );
      } else {
        emit(
          'APPLY',
          `keep ${i},${j}`,
          `Neither marker fires for mat[${i}][${j}] (row marker ${mat[i]![0]}, column marker ${mat[0]![j]}), so it stays 0.`,
          { phase: 'apply', active: [i, j] },
        );
      }
    }
  }

  // Pass 4: restore the borders using the flags we saved up front.
  if (row0) {
    for (let j = 0; j < n; j++) {
      const already = mat[0]![j] === 1;
      mat[0]![j] = 1;
      if (!already) border.push([0, j]);
      emit(
        'BORDER',
        `row0 ${j}`,
        `Because the original top row contained a 1 (row0 = true), the entire first row becomes 1: set mat[0][${j}] = 1.`,
        { phase: 'borders', active: [0, j] },
      );
    }
  }
  if (col0) {
    for (let i = 0; i < m; i++) {
      const already = mat[i]![0] === 1;
      mat[i]![0] = 1;
      if (!already) border.push([i, 0]);
      emit(
        'BORDER',
        `col0 ${i}`,
        `Because the original left column contained a 1 (col0 = true), the entire first column becomes 1: set mat[${i}][0] = 1.`,
        { phase: 'borders', active: [i, 0] },
      );
    }
  }

  const ones = mat.reduce((acc, row) => acc + row.reduce((a, v) => a + v, 0), 0);
  emit(
    'DONE',
    `${ones} ones`,
    `Every row and column that originally held a 1 is now completely filled, using only row 0 and column 0 as scratch space. The matrix now has ${ones} ones.`,
    { phase: 'done', active: null, done: true },
    'good',
  );
  return frames;
}

function inList(list: [number, number][], r: number, c: number): boolean {
  return list.some((p) => p[0]! === r && p[1]! === c);
}

function View({ frame }: PluginViewProps<FillState>) {
  const s = frame.state;
  const isMarker = (r: number, c: number) => r === 0 || c === 0;
  const cellTone = (r: number, c: number): string => {
    if (s.active && s.active[0]! === r && s.active[1]! === c) return 'active';
    if (s.phase === 'borders' && inList(s.border, r, c)) return 'path';
    if (s.phase === 'apply' && inList(s.filled, r, c)) return 'fill';
    if ((s.phase === 'mark' || s.phase === 'apply') && inList(s.marked, r, c)) return 'visited';
    if (s.mat[r]![c] === 1) return 'land';
    if (isMarker(r, c)) return 'water';
    return '';
  };
  const ones = s.done ? s.mat.reduce((acc, row) => acc + row.reduce((a, v) => a + v, 0), 0) : null;
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="flags">
            <RailStat k="phase" v={s.phase} tone="accent" />
            <RailStat k="row0" v={String(s.row0)} tone={s.row0 ? 'good' : undefined} />
            <RailStat k="col0" v={String(s.col0)} tone={s.col0 ? 'good' : undefined} />
          </RailGroup>
          <RailGroup label="progress">
            <RailStat k="marked" v={s.marked.length} />
            <RailStat k="filled" v={s.filled.length} />
          </RailGroup>
          {ones !== null && <RailResult label="ones" value={ones} tone="good" />}
        </>
      }
    >
      <GridBoard grid={s.mat} cellTone={cellTone} active={s.active} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<FillState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="size (m × n)" v={`${s.m} × ${s.n}`} />
      <VizStatRow k="phase" v={s.phase} />
      <VizStatRow k="row0 flag" v={String(s.row0)} />
      <VizStatRow k="col0 flag" v={String(s.col0)} />
      <VizStatRow k="active cell" v={s.active ? `[${s.active.join(', ')}]` : '—'} />
      <VizStatRow k="markers set" v={s.marked.length} />
      <VizStatRow k="interior filled" v={s.filled.length} />
    </VizInspector>
  );
}

export const manifestId = 'prep-matrices-fill-rows-and-columns-with-1s';
export const title = 'Fill rows and columns with 1s';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The matrix is [[0,0,0],[0,1,0],[0,0,0]]. What does it become?',
    choices: [
      { label: '[[0,1,0],[1,1,1],[0,1,0]]. That is 5 ones', correct: true },
      { label: 'A matrix of all ones. One 1 fills every cell' },
      { label: 'The input unchanged. The 1 is already in place' },
      { label: '[[1,1,1],[1,1,1],[0,1,0]]. The marker in row 0 fills that whole row' },
    ],
    explain:
      'The center writes a row marker and a column marker. Those two lines become 1s. The corners off both lines stay 0.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt:
      'Markers are at (1,0) and (0,1), and the center is already 1. Which interior cells change?',
    choices: [
      { label: 'Fill (1,2) and (2,1). Leave (2,2) at 0', correct: true },
      { label: 'Fill (2,2) too. Any nearby 1 spreads to the diagonal' },
      { label: 'Clear the markers. The lanes go back to 0 after the note is read' },
      { label: 'Fill row 0 completely. The column marker is treated as an original 1' },
    ],
    explain:
      'An interior cell becomes 1 when its row lane or its column lane is marked. (2,2) has neither.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'After (1,1) is marked and before the interior is filled, what is saved?',
    choices: [
      { label: 'Markers at (1,0) and (0,1). The saved flags are still false', correct: true },
      { label: 'Row 0 is already filled because its marker means row 0 started with a 1' },
      { label: 'The saved flags are true. Writing a marker sets the original-border flag' },
      { label: 'Cell (2,2) is filled immediately during the initial marker pass' },
    ],
    explain:
      'The flags were saved before any marker was written. A 1 placed in the lane is a note.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The matrix has 1s at (0,2) and (2,1), and row 0 is filled before the interior. What is missed?',
    choices: [
      {
        label: '[[1,1,1,1],[0,1,1,0],[1,1,1,1],[0,1,1,0]]; filling row 0 early ruins it',
        correct: true,
      },
      { label: 'Nothing. A matrix of all ones is the right result' },
      { label: 'Row 0 stays [0,0,1,0], ignoring the original 1 in row 0' },
      { label: 'The left column should fill too, even though it started empty' },
    ],
    explain:
      'The 1 at (0,2) is recorded in the flag. Filling that row first would turn every column marker on.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each cell is visited a constant number of times, and the only extra memory is the two flags. What is the cost?',
    choices: [
      { label: 'O(m·n) time and O(1) space', correct: true },
      { label: 'O(m·n) time and O(m+n) space — a separate marker array is stored' },
      { label: 'O(m·n) time and O(m·n) space — a copy of the matrix is kept' },
      { label: 'O(ones) time and O(1) space — only the cells that hold a 1 are visited' },
    ],
    explain: 'The passes walk the matrix, and the saved flags are the only extra memory.',
  },
];

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'fr1',
      label: '3×3 single 1',
      value: {
        mat: [
          [0, 0, 0],
          [0, 1, 0],
          [0, 0, 0],
        ],
      },
    },
    {
      id: 'fr2',
      label: '4×4 two 1s',
      value: {
        mat: [
          [0, 0, 0, 0],
          [0, 1, 0, 0],
          [0, 0, 0, 1],
          [0, 0, 0, 0],
        ],
      },
    },
    {
      id: 'fr3',
      label: '4×4 with a 1 in the top row',
      value: {
        mat: [
          [0, 0, 1, 0],
          [0, 0, 0, 0],
          [0, 1, 0, 0],
          [0, 0, 0, 0],
        ],
      },
      hint: 'Expected [[1,1,1,1],[0,1,1,0],[1,1,1,1],[0,1,1,0]]: the 1 at (0,2) sits in the marker lane, so only the saved row0 flag fills row 0 — and that fill must run after the inner pass, or every column marker turns on and every inner cell becomes 1.',
    },
    {
      id: 'fr4',
      label: '3×2 with a 1 in the left column',
      value: {
        mat: [
          [0, 0],
          [1, 0],
          [0, 0],
        ],
      },
      hint: 'Expected [[1,0],[1,1],[1,0]]: the 1 at (1,0) is already its own row marker, so row 1 fills in the inner pass; only the saved col0 flag fills column 0, after that pass.',
    },
  ] satisfies SampleInput<FillInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as FillState | undefined;
    if (!s) return { ok: false, label: 'no frames' };
    return { ok: true, label: JSON.stringify(s.mat) };
  },
};
