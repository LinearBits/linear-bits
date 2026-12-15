import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { createPrepRecorder } from '@linear-anim/runtime';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';

interface SearchInput {
  matrix: number[][];
  target: number;
}

interface SearchState {
  matrix: number[][];
  target: number;
  r: number | null; // current row
  c: number | null; // current column
  visited: [number, number][]; // cells the staircase has stepped on
  found: [number, number] | null; // cell where target was located
  result: boolean | null; // final answer (null while searching)
  done: boolean;
}

function record({ matrix, target }: SearchInput): Frame<SearchState>[] {
  const m = matrix.length;
  const n = matrix[0]!.length;
  const visited: [number, number][] = [];

  const { emit, frames } = createPrepRecorder<SearchState>(() => ({
    matrix,
    target,
    r: null,
    c: null,
    visited: visited.map(([rr, cc]) => [rr, cc] as [number, number]),
    found: null,
    result: null,
    done: false,
  }));

  let r = 0;
  let c = n - 1;

  emit(
    'INIT',
    `target=${target}`,
    `Search a 2D Matrix II: every row is sorted left-to-right and every column top-to-bottom. Start at the top-right corner (${r},${c}) — the only spot that is the largest in its row and smallest in its column, which lets each comparison rule out a whole row or column.`,
    { r, c },
  );

  while (r < m && c >= 0) {
    const v = matrix[r]![c];
    emit(
      'LOOK',
      `cell ${v}`,
      `Look at cell (${r},${c}) = ${v}. Compare it with the target ${target}.`,
      { r, c },
    );

    if (v === target) {
      visited.push([r, c]);
      emit(
        'FOUND',
        `at ${r},${c}`,
        `matrix[${r}][${c}] = ${v} equals the target ${target}. The value is in the matrix — return true.`,
        { r, c, found: [r, c], result: true, done: true },
        'good',
      );
      return frames;
    }

    visited.push([r, c]);
    if (v! > target) {
      const nc = c - 1;
      emit(
        'LEFT',
        `${v} > ${target}`,
        `${v} is bigger than ${target}. Everything below in column ${c} is even larger, so this whole column is ruled out — slide left to column ${nc}.`,
        { r, c },
      );
      c = nc;
    } else {
      const nr = r + 1;
      emit(
        'DOWN',
        `${v} < ${target}`,
        `${v} is smaller than ${target}. Everything to the left in row ${r} is even smaller, so this whole row is ruled out — drop down to row ${nr}.`,
        { r, c },
      );
      r = nr;
    }
  }

  emit(
    'DONE',
    'not found',
    `The staircase walked off the matrix (r=${r}, c=${c}) without a match, so ${target} is not present — return false.`,
    { result: false, done: true },
    'bad',
  );
  return frames;
}

function View({ frame }: PluginViewProps<SearchState>) {
  const s = frame.state;
  const isVisited = (r: number, c: number) => s.visited.some(([rr, cc]) => rr === r && cc === c);
  // Each rejected comparison rules out a whole column (value too big) or row
  // (value too small); dim everything outside the shrinking search window.
  const isRuledOut = (r: number, c: number) =>
    s.visited.some(([vr, vc]) => {
      const v = s.matrix[vr]![vc]!;
      if (v > s.target) return c >= vc;
      if (v < s.target) return r <= vr;
      return false;
    });
  const cellTone = (r: number, c: number) => {
    if (s.found && s.found[0]! === r && s.found[1]! === c) return 'found';
    if (isVisited(r, c)) return 'bad';
    if (isRuledOut(r, c)) return 'water';
    return '';
  };
  const active: [number, number] | null = s.r !== null && s.c !== null ? [s.r, s.c] : null;
  const current = s.r !== null && s.c !== null ? s.matrix[s.r]![s.c] : null;
  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="target" v={s.target} />
        <RailStat k="r" v={s.r ?? '—'} tone="accent" />
        <RailStat k="c" v={s.c ?? '—'} tone="accent" />
        <RailStat k="cell" v={current ?? '—'} />
        <RailStat k="steps" v={s.visited.length} />
      </RailGroup>
      {s.result !== null && (
        <RailResult
          label="found?"
          value={s.result ? 'true' : 'false'}
          tone={s.result ? 'good' : 'bad'}
        />
      )}
    </>
  );
  return (
    <VizStage rail={rail}>
      <GridBoard grid={s.matrix} cellTone={cellTone} active={active} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<SearchState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cell = s.r !== null && s.c !== null ? s.matrix[s.r]![s.c] : '—';
  return (
    <VizInspector>
      <VizStatRow k="target" v={s.target} />
      <VizStatRow k="r (row)" v={s.r ?? '—'} />
      <VizStatRow k="c (col)" v={s.c ?? '—'} />
      <VizStatRow k="matrix[r][c]" v={cell} />
      <VizStatRow k="steps" v={s.visited.length} />
      <VizStatRow
        k="result"
        v={s.result === null ? (s.done ? 'none' : '…') : s.result ? 'true' : 'false'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-matrices-search-a-2d-matrix-ii';
export const title = 'Search a 2D Matrix II';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-matrices-search-a-2d-matrix-ii');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'sm1',
      label: 'find 5 (present)',
      value: {
        matrix: [
          [1, 4, 7, 11],
          [2, 5, 8, 12],
          [3, 6, 9, 16],
          [10, 13, 14, 17],
        ],
        target: 5,
      },
    },
    {
      id: 'sm2',
      label: 'find 15 (absent)',
      value: {
        matrix: [
          [1, 4, 7, 11],
          [2, 5, 8, 12],
          [3, 6, 9, 16],
          [10, 13, 14, 17],
        ],
        target: 15,
      },
    },
    {
      id: 'sm3',
      label: 'find 10 (bottom-left)',
      value: {
        matrix: [
          [1, 4, 7, 11],
          [2, 5, 8, 12],
          [3, 6, 9, 16],
          [10, 13, 14, 17],
        ],
        target: 10,
      },
      hint: 'Expected true: the walk visits 11 → 7 → 8 → 9 → 14 → 13 → 10 and needs the column index to reach 0. A top-left start that moves right while the next value is ≤ 10, or a loop guard of c > 0, misses it and returns false.',
    },
  ] satisfies SampleInput<SearchInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SearchState | undefined;
    const found = s?.result ?? false;
    return { ok: found, label: found ? 'true (found)' : 'false (not found)' };
  },
};
