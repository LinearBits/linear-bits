import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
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
  mat: number[][];
}

interface SpiralState {
  mat: number[][];
  startR: number;
  startC: number;
  endR: number;
  endC: number;
  active: [number, number] | null; // cell just appended this frame
  visited: boolean[][]; // cells already appended
  res: number[]; // output so far
  done: boolean;
}

function emptyVisited(rows: number, cols: number): boolean[][] {
  return Array.from({ length: rows }, () => new Array<boolean>(cols).fill(false));
}

function cloneVisited(v: boolean[][]): boolean[][] {
  return v.map((row) => row.slice());
}

function record({ mat }: SpiralInput): Frame<SpiralState>[] {
  const rows = mat.length;
  const cols = rows > 0 ? mat[0]!.length : 0;
  const visited = emptyVisited(rows, cols);
  const res: number[] = [];

  let startR = 0;
  let startC = 0;
  let endR = rows - 1;
  let endC = cols - 1;

  const { emit, frames } = createPrepRecorder<SpiralState>(() => ({
    mat: mat,
    startR: startR,
    startC: startC,
    endR: endR,
    endC: endC,
    visited: cloneVisited(visited),
    res: res.slice(),
    active: null,
    done: false,
  }));

  if (rows === 0 || cols === 0) {
    emit(
      'DONE',
      'empty',
      'The matrix is empty, so the spiral order is the empty list.',
      { active: null, done: true },
      'good',
    );
    return frames;
  }

  emit(
    'INIT',
    `${rows}x${cols}`,
    `Spiral order: peel the outer ring of a ${rows}×${cols} matrix, then shrink the four boundaries inward and repeat. Bounds start at rows [${startR}..${endR}] and cols [${startC}..${endC}].`,
    { active: null, done: false },
  );

  const take = (r: number, c: number) => {
    visited[r]![c] = true;
    res.push(mat[r]![c]!);
  };

  while (startR <= endR && startC <= endC) {
    // Top row, left -> right.
    for (let c = startC; c <= endC; c++) {
      take(startR, c);
      emit(
        'TOP',
        `${mat[startR]![c]}`,
        `Top row: walk left → right across row ${startR}, appending ${mat[startR]![c]} from (${startR}, ${c}).`,
        { active: [startR, c], done: false },
      );
    }
    startR++;
    emit(
      'SHRINK',
      `startR=${startR}`,
      `Top row finished. Drop the top boundary down: startR = ${startR}. Remaining rows [${startR}..${endR}].`,
      { active: null, done: false },
    );

    // Right column, top -> bottom.
    const beforeRight = res.length;
    for (let r = startR; r <= endR; r++) {
      take(r, endC);
      emit(
        'RIGHT',
        `${mat[r]![endC]}`,
        `Right column: walk top → bottom down column ${endC}, appending ${mat[r]![endC]} from (${r}, ${endC}).`,
        { active: [r, endC], done: false },
      );
    }
    endC--;
    emit(
      'SHRINK',
      `endC=${endC}`,
      res.length > beforeRight
        ? `Right column finished. Pull the right boundary in: endC = ${endC}. Remaining cols [${startC}..${endC}].`
        : `Right column is empty: rows [${startR}..${endR}] have crossed, so nothing is appended. The right boundary still moves in: endC = ${endC}.`,
      { active: null, done: false },
    );

    // Bottom row, right -> left (only if a row remains).
    if (startR <= endR) {
      const beforeBottom = res.length;
      for (let c = endC; c >= startC; c--) {
        take(endR, c);
        emit(
          'BOTTOM',
          `${mat[endR]![c]}`,
          `Bottom row: walk right → left across row ${endR}, appending ${mat[endR]![c]} from (${endR}, ${c}).`,
          { active: [endR, c], done: false },
        );
      }
      const bottomEmpty = res.length === beforeBottom;
      const colsWalked = `cols [${startC}..${endC}]`;
      endR--;
      emit(
        'SHRINK',
        `endR=${endR}`,
        bottomEmpty
          ? `Bottom row is empty: ${colsWalked} have crossed, so nothing is appended. The bottom boundary still moves up: endR = ${endR}.`
          : `Bottom row finished. Lift the bottom boundary up: endR = ${endR}. Remaining rows [${startR}..${endR}].`,
        { active: null, done: false },
      );
    } else {
      emit(
        'GUARD',
        'skip bottom',
        `Re-check startR ≤ endR fails (${startR} > ${endR}): row ${endR} was just printed as the top row, so skip the bottom leg instead of printing it again.`,
        { active: null, done: false },
      );
    }

    // Left column, bottom -> top (only if a column remains).
    if (startC <= endC) {
      const beforeLeft = res.length;
      for (let r = endR; r >= startR; r--) {
        take(r, startC);
        emit(
          'LEFT',
          `${mat[r]![startC]}`,
          `Left column: walk bottom → top up column ${startC}, appending ${mat[r]![startC]} from (${r}, ${startC}).`,
          { active: [r, startC], done: false },
        );
      }
      startC++;
      emit(
        'SHRINK',
        `startC=${startC}`,
        res.length > beforeLeft
          ? `Left column finished. Push the left boundary in: startC = ${startC}. Remaining cols [${startC}..${endC}].`
          : `Left column is empty: rows [${startR}..${endR}] have crossed, so nothing is appended. The left boundary still moves in: startC = ${startC}.`,
        { active: null, done: false },
      );
    } else {
      emit(
        'GUARD',
        'skip left',
        `Re-check startC ≤ endC fails (${startC} > ${endC}): column ${startC} is already fully printed, so skip the left leg instead of printing it again.`,
        { active: null, done: false },
      );
    }
  }

  emit(
    'DONE',
    `${res.length} cells`,
    `Bounds crossed (startR > endR or startC > endC), so every cell has been peeled. Spiral order: [${res.join(', ')}].`,
    { active: null, done: true },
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
  const rail = (
    <>
      <RailGroup label="bounds">
        <RailStat k="r" v={`${s.startR}..${s.endR}`} />
        <RailStat k="c" v={`${s.startC}..${s.endC}`} />
      </RailGroup>
      <RailStack label="result" items={s.res.map(String)} />
      {s.done && <RailResult label="spiral" value={`[${s.res.join(', ')}]`} tone="good" />}
    </>
  );
  return (
    <VizStage rail={rail}>
      <GridBoard grid={s.mat} cellTone={cellTone} active={s.active} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<SpiralState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="startR" v={s.startR} />
      <VizStatRow k="endR" v={s.endR} />
      <VizStatRow k="startC" v={s.startC} />
      <VizStatRow k="endC" v={s.endC} />
      <VizStatRow k="current" v={s.active ? `(${s.active[0]!}, ${s.active[1]!})` : '—'} />
      <VizStatRow k="appended" v={s.res.length} />
      <VizStatRow k="result" v={s.done ? `[${s.res.join(', ')}]` : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-matrices-print-matrix-in-spiral-order';
export const title = 'Print matrix in spiral Order';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-matrices-print-matrix-in-spiral-order');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'sp1',
      label: '3×3',
      value: {
        mat: [
          [1, 2, 3],
          [4, 5, 6],
          [7, 8, 9],
        ],
      },
    },
    {
      id: 'sp2',
      label: '3×4',
      value: {
        mat: [
          [1, 2, 3, 4],
          [5, 6, 7, 8],
          [9, 10, 11, 12],
        ],
      },
    },
    {
      id: 'sp3',
      label: '4×1 (single column)',
      value: {
        mat: [[1], [2], [3], [4]],
      },
      hint: 'Expected [1, 2, 3, 4]: the top leg prints 1 and the right leg prints 2, 3, 4. The bottom leg is empty (endC = −1) and the startC ≤ endC re-check (0 ≤ −1) fails, so the left leg never reprints 3 and 2 — without that re-check the output is [1, 2, 3, 4, 3, 2].',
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
