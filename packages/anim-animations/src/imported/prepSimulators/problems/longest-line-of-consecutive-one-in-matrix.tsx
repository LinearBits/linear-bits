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
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';

interface LineInput {
  mat: number[][];
}

interface DirLengths {
  hor: number; // → consecutive 1s ending here, going left
  ver: number; // ↓ consecutive 1s ending here, going up
  diag: number; // ↘ consecutive 1s ending here, going up-left
  anti: number; // ↙ consecutive 1s ending here, going up-right
}

interface LineState {
  mat: number[][];
  // best[r]![c] = the longest of the 4 direction lengths ending at (r,c); 0 if not visited / cell is 0
  best: number[][];
  cur: [number, number] | null; // current cell being processed
  dirs: DirLengths | null; // the 4 direction lengths computed for cur
  res: number; // best line length found so far
  bestDir: string; // which direction gave the local max at cur
  done: boolean;
}

function record({ mat }: LineInput): Frame<LineState>[] {
  const m = mat.length;
  const n = m > 0 ? mat[0]!.length : 0;

  // best[r]![c] for the View — longest line ending at each visited cell.
  const best: number[][] = Array.from({ length: m }, () => new Array<number>(n).fill(0));

  // dp[j]! holds the 4 direction lengths for the PREVIOUS row at column j.
  let dp: DirLengths[] = Array.from({ length: n }, () => ({ hor: 0, ver: 0, diag: 0, anti: 0 }));
  let res = 0;

  const { emit, frames } = createPrepRecorder<LineState>(() => ({
    mat: mat,
    best: best.map((row) => row.slice()),
    res: res,
    cur: null,
    dirs: null,
    bestDir: '',
    done: false,
  }));

  emit(
    'INIT',
    `${m}×${n} grid`,
    `Longest Line of Consecutive One: find the longest run of 1s in any of 4 directions — horizontal →, vertical ↓, diagonal ↘, or anti-diagonal ↙. We sweep the matrix once, and for each 1 we extend the run from its neighbours, keeping only the previous row in memory.`,
    { cur: null, dirs: null, bestDir: '' },
  );

  for (let i = 0; i < m; i++) {
    const nd: DirLengths[] = Array.from({ length: n }, () => ({
      hor: 0,
      ver: 0,
      diag: 0,
      anti: 0,
    }));
    for (let j = 0; j < n; j++) {
      if (mat[i]![j] === 1) {
        // horizontal: extend the cell to the left in this row
        nd[j]!.hor = j > 0 ? nd[j - 1]!.hor + 1 : 1;
        // vertical: extend the cell above (previous row, same column)
        nd[j]!.ver = dp[j]!.ver + 1;
        // diagonal ↘: extend the cell up-left (previous row, column j-1)
        nd[j]!.diag = j > 0 ? dp[j - 1]!.diag + 1 : 1;
        // anti-diagonal ↙: extend the cell up-right (previous row, column j+1)
        nd[j]!.anti = j < n - 1 ? dp[j + 1]!.anti + 1 : 1;

        const local = Math.max(nd[j]!.hor, nd[j]!.ver, nd[j]!.diag, nd[j]!.anti);
        const bestDir =
          local === nd[j]!.hor
            ? 'horizontal →'
            : local === nd[j]!.ver
              ? 'vertical ↓'
              : local === nd[j]!.diag
                ? 'diagonal ↘'
                : 'anti-diagonal ↙';
        best[i]![j] = local;

        const improved = local > res;
        if (improved) res = local;

        emit(
          improved ? 'GROW' : 'CELL',
          `(${i},${j}) max=${local}`,
          `Cell (${i},${j}) is a 1. Extend each direction from its neighbours: horizontal=${nd[j]!.hor}, vertical=${nd[j]!.ver}, diagonal=${nd[j]!.diag}, anti-diagonal=${nd[j]!.anti}. The longest line ending here is ${local} (${bestDir}).${improved ? ` That beats the old best, so res = ${res}.` : ` The best so far stays ${res}.`}`,
          { cur: [i, j], dirs: { ...nd[j]! }, bestDir: bestDir },
        );
      } else {
        emit(
          'ZERO',
          `(${i},${j})=0`,
          `Cell (${i},${j}) is a 0, so no line can pass through it. All four direction lengths reset to 0 here.`,
          { cur: [i, j], dirs: { hor: 0, ver: 0, diag: 0, anti: 0 }, bestDir: '' },
        );
      }
    }
    dp = nd; // slide the window: this row becomes "previous" for the next one
  }

  emit(
    'DONE',
    `${res}`,
    res === 0
      ? `Sweep complete. The matrix has no 1 at all, so there is no line and the answer is 0.`
      : `Sweep complete. The longest line of consecutive 1s in any direction is ${res}.`,
    { cur: null, dirs: null, bestDir: '', done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<LineState>) {
  const s = frame.state;
  const cellTone = (r: number, c: number) => {
    if (s.cur && s.cur[0]! === r && s.cur[1]! === c) return s.mat[r]![c] === 1 ? 'active' : 'water';
    if (s.mat[r]![c] === 0) return 'water';
    if (s.best[r]![c]! > 0) return s.best[r]![c] === s.res ? 'path' : 'visited';
    return 'land';
  };
  const showDirs = s.cur && s.dirs && s.mat[s.cur[0]!]![s.cur[1]!] === 1;
  const at = s.cur ? `(${s.cur[0]!},${s.cur[1]!})` : '—';
  const rail = (
    <>
      {showDirs && (
        <RailGroup label="cell dirs">
          <RailStat k="cell" v={at} tone="accent" />
          <RailStat k="→" v={s.dirs!.hor} />
          <RailStat k="↓" v={s.dirs!.ver} />
          <RailStat k="↘" v={s.dirs!.diag} />
          <RailStat k="↙" v={s.dirs!.anti} />
          {s.bestDir && <RailStat k="best" v={s.bestDir} />}
        </RailGroup>
      )}
      <RailResult label="longest" value={s.res} tone={s.done ? 'good' : 'accent'} />
    </>
  );
  return (
    <VizStage rail={rail}>
      <GridBoard grid={s.mat} cellTone={cellTone} active={s.cur} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<LineState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const at = s.cur ? `(${s.cur[0]!}, ${s.cur[1]!})` : '—';
  return (
    <VizInspector>
      <VizStatRow k="cell" v={at} />
      <VizStatRow k="value" v={s.cur ? s.mat[s.cur[0]!]![s.cur[1]!] : '—'} />
      <VizStatRow k="horizontal →" v={s.dirs ? s.dirs.hor : '—'} />
      <VizStatRow k="vertical ↓" v={s.dirs ? s.dirs.ver : '—'} />
      <VizStatRow k="diagonal ↘" v={s.dirs ? s.dirs.diag : '—'} />
      <VizStatRow k="anti-diag ↙" v={s.dirs ? s.dirs.anti : '—'} />
      <VizStatRow k="best dir" v={s.bestDir || '—'} />
      <VizStatRow k="res (answer)" v={s.res} />
    </VizInspector>
  );
}

export const manifestId = 'prep-matrices-longest-line-of-consecutive-one-in-matrix';
export const title = 'Longest Line of Consecutive One in Matrix';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-matrices-longest-line-of-consecutive-one-in-matrix');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'lloc1',
      label: '3×4, diagonal line of 3',
      value: {
        mat: [
          [0, 1, 1, 0],
          [0, 1, 1, 0],
          [0, 0, 0, 1],
        ],
      },
    },
    {
      id: 'lloc2',
      label: '3×4, horizontal and anti-diagonal lines of 3',
      value: {
        mat: [
          [1, 1, 1, 0],
          [0, 1, 0, 1],
          [1, 0, 0, 1],
        ],
      },
    },
    {
      id: 'lloc3',
      label: '3×4, only the anti-diagonal reaches 3',
      hint: 'Expected 3: the only line of three is the anti-diagonal (0,3) → (1,2) → (2,1), where each 1 extends its up-right parent (r−1, c+1). No horizontal, vertical or diagonal run is longer than 2, so code that skips the anti-diagonal answers 2.',
      value: {
        mat: [
          [0, 0, 0, 1],
          [0, 0, 1, 0],
          [1, 1, 0, 0],
        ],
      },
    },
    {
      id: 'lloc4',
      label: '2×3, all zeros',
      hint: 'Expected 0: with no 1 anywhere there is no line at all, so the answer must start at 0, not 1.',
      value: {
        mat: [
          [0, 0, 0],
          [0, 0, 0],
        ],
      },
    },
  ] satisfies SampleInput<LineInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as LineState | undefined;
    const ans = s ? s.res : 0;
    return { ok: s?.done === true, label: `longest line = ${ans}` };
  },
};
