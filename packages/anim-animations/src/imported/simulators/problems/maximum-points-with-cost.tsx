import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  VizStatRow,
  VizInspector,
  VizEmpty,
  DpCell,
  DpHeader,
} from '@linear-anim/runtime';

interface MPInput {
  points: number[][];
}

interface MPState {
  points: number[][];
  rows: number;
  cols: number;
  dp: number[][]; // null sentinel via -Infinity = not yet filled
  // Sweep lanes over the finished row: best dp[k] − |j − k| from the left / from the right.
  left: number[] | null;
  right: number[] | null;
  cur: [number, number] | null;
  bestCol: number; // column of the overall answer (last row)
  done: boolean;
}

const UNSET = -Infinity;

function record({ points }: MPInput): Frame<MPState>[] {
  const rows = points.length;
  const cols = points[0]!.length;
  const dp: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(UNSET));
  let left: number[] | null = null;
  let right: number[] | null = null;
  const { emit, frames } = createRecorder<MPState>(() => ({
    points: points,
    rows: rows,
    cols: cols,
    dp: dp.map((r) => r.slice()),
    left: left ? left.slice() : null,
    right: right ? right.slice() : null,
    cur: null,
    bestCol: 0,
    done: false,
  }));

  emit(
    'INIT',
    `${rows}×${cols}`,
    `Pick one cell per row; moving from column k to column j costs |j − k|. dp[i][j] = points[i][j] + max over k of (dp[i − 1][k] − |j − k|). Two sweeps per row find that max for every column at once.`,
    { cur: null, bestCol: 0 },
  );

  // Base row: dp[0][j] = points[0][j].
  for (let j = 0; j < cols; j++) {
    dp[0]![j]! = points[0]![j]!;
    emit(
      'BASE',
      `dp[0][${j}]=${dp[0]![j]}`,
      `Base row: with nothing above it, picking column ${j} in row 0 just scores its own value points[0][${j}] = ${points[0]![j]}.`,
      { cur: [0, j], bestCol: 0 },
    );
  }

  for (let i = 1; i < rows; i++) {
    const prev = dp[i - 1]!;
    // The primary's two sweeps: carry the best sideways, losing 1 per column crossed.
    const l = new Array<number>(cols);
    l[0] = prev[0]!;
    for (let j = 1; j < cols; j++) l[j] = Math.max(l[j - 1]! - 1, prev[j]!);
    const r = new Array<number>(cols);
    r[cols - 1] = prev[cols - 1]!;
    for (let j = cols - 2; j >= 0; j--) r[j] = Math.max(r[j + 1]! - 1, prev[j]!);
    left = l;
    right = null;
    emit(
      'SWEEP',
      `left sweep row ${i - 1}`,
      `Row ${i - 1} is finished: [${prev.join(', ')}]. Sweep it left to right, carrying the best rightwards and losing 1 per column crossed: left = [${l.join(', ')}].`,
      { cur: null, bestCol: 0 },
    );
    right = r;
    emit(
      'SWEEP',
      `right sweep row ${i - 1}`,
      `Right to left, the same carry going leftwards: right = [${r.join(', ')}]. Now max(left[j], right[j]) is the best dp[${i - 1}][k] − |j − k| over every k.`,
      { cur: null, bestCol: 0 },
    );
    for (let j = 0; j < cols; j++) {
      const best = Math.max(l[j]!, r[j]!);
      // The column that best value comes from (the first one on ties), named in the caption.
      let bestK = 0;
      for (let k = 1; k < cols; k++) {
        if (prev[k]! - Math.abs(j - k) > prev[bestK]! - Math.abs(j - bestK)) bestK = k;
      }
      dp[i]![j] = points[i]![j]! + best;
      emit(
        'FILL',
        `dp[${i}][${j}]=${dp[i]![j]}`,
        `Column ${j} of row ${i}: max(left[${j}] = ${l[j]}, right[${j}] = ${r[j]}) = ${best}, which is dp[${i - 1}][${bestK}] = ${prev[bestK]} minus the toll |${j} − ${bestK}| = ${Math.abs(j - bestK)}. Add points[${i}][${j}] = ${points[i]![j]}: dp[${i}][${j}] = ${points[i]![j]} + ${best} = ${dp[i]![j]}.`,
        { cur: [i, j], bestCol: 0 },
      );
    }
  }
  left = null;
  right = null;

  // Answer = max of last row.
  let answer = UNSET;
  let bestCol = 0;
  for (let j = 0; j < cols; j++) {
    if (dp[rows - 1]![j]! > answer) {
      answer = dp[rows - 1]![j]!;
      bestCol = j;
    }
  }

  emit(
    'DONE',
    `${answer} points`,
    `The table is full. The best score in the last row is dp[${rows - 1}][${bestCol}] = ${answer}, so the maximum number of points is ${answer}.`,
    { cur: [rows - 1, bestCol], bestCol: bestCol, done: true },
    'good',
  );
  return frames;
}

/** `.grid-board`'s own gap, reused by the header strips so they track its rows and columns. */
const GRID_GAP = 'var(--space-1, 4px)';
const CELL = 48;
/** Row-header column: "row 2", "left", "right". */
const HEAD_W = 44;

function View({ frame }: PluginViewProps<MPState>) {
  const s = frame.state;
  // A cell not filled yet shows the points it will add, so the input stays on the board.
  const display: (number | string)[][] = s.dp.map((row, r) =>
    row.map((v, c) => (v === UNSET ? `+${s.points[r]![c]}` : v)),
  );
  const cellTone = (r: number, c: number) => {
    // The answer cell keeps its highlight; GridBoard still rings it.
    if (s.done && r === s.rows - 1 && c === s.bestCol) return 'path';
    if (s.cur && s.cur[0] === r && s.cur[1] === c) return 'active';
    return s.dp[r]![c] !== UNSET ? 'visited' : '';
  };
  const ans = s.done ? s.dp[s.rows - 1]![s.bestCol] : '—';
  const curCell = s.cur ? `dp[${s.cur[0]}][${s.cur[1]}]` : '—';
  const ownPts = s.cur ? s.points[s.cur[0]]![s.cur[1]] : '—';
  const dpVal = s.cur && s.dp[s.cur[0]]![s.cur[1]] !== UNSET ? s.dp[s.cur[0]]![s.cur[1]] : '—';
  const colIdx = Array.from({ length: s.cols }, (_, c) => c);
  // While row i is filled, column j reads max(left[j], right[j]): light the lane value it takes.
  const fillCol = s.cur && s.left && s.right ? s.cur[1] : -1;
  // The sweep lanes always hold their two rows (blank between sweeps), so the board never resizes.
  const lane = (values: number[] | null, other: number[] | null) =>
    colIdx.map((j) => {
      const v = values?.[j];
      const lit = j === fillCol && v !== undefined && v >= (other?.[j] ?? -Infinity);
      return (
        <DpHeader key={j} width={CELL}>
          <span className={lit ? 'text-accent' : undefined}>{v ?? '·'}</span>
        </DpHeader>
      );
    });
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="scan">
            <RailStat k="cell" v={curCell} tone="accent" />
            <RailStat k="pts" v={ownPts} />
            <RailStat k="dp" v={dpVal} tone="accent" />
          </RailGroup>
          <RailResult
            label="answer"
            value={s.done ? `${ans} pts` : '…filling'}
            tone={s.done ? 'good' : 'accent'}
          />
        </>
      }
    >
      <div className="flex items-start" style={{ gap: GRID_GAP }}>
        <div className="flex flex-col" style={{ gap: GRID_GAP }}>
          <DpHeader width={HEAD_W}>{null}</DpHeader>
          {s.dp.map((_, r) => (
            <DpCell key={r} width={HEAD_W} height={CELL} tone="whitespace-nowrap text-ink3">
              row {r}
            </DpCell>
          ))}
          <DpHeader width={HEAD_W}>left</DpHeader>
          <DpHeader width={HEAD_W}>right</DpHeader>
        </div>
        <div className="flex flex-col" style={{ gap: GRID_GAP }}>
          <div className="flex" style={{ gap: GRID_GAP }}>
            {colIdx.map((c) => (
              <DpHeader key={c} width={CELL}>
                {c}
              </DpHeader>
            ))}
          </div>
          <GridBoard grid={display} cellTone={cellTone} active={s.cur} cellSize={CELL} />
          <div className="flex" style={{ gap: GRID_GAP }}>
            {lane(s.left, s.right)}
          </div>
          <div className="flex" style={{ gap: GRID_GAP }}>
            {lane(s.right, s.left)}
          </div>
        </div>
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<MPState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cell = (r: number, c: number) =>
    r >= 0 && c >= 0 && s.dp[r]?.[c] !== undefined && s.dp[r][c] !== UNSET ? s.dp[r][c] : '—';
  const ans = s.done ? `${s.dp[s.rows - 1]![s.bestCol]} points` : '…filling';
  return (
    <VizInspector>
      <VizStatRow k="grid" v={`${s.rows}×${s.cols}`} />
      <VizStatRow k="cell" v={s.cur ? `dp[${s.cur[0]}][${s.cur[1]}]` : '—'} />
      <VizStatRow k="own points" v={s.cur ? s.points[s.cur[0]]![s.cur[1]] : '—'} />
      <VizStatRow k="dp value" v={s.cur ? cell(s.cur[0], s.cur[1]) : '—'} />
      <VizStatRow k="left lane" v={s.left ? `[${s.left.join(', ')}]` : '—'} />
      <VizStatRow k="right lane" v={s.right ? `[${s.right.join(', ')}]` : '—'} />
      <VizStatRow k="answer" v={ans} />
    </VizInspector>
  );
}

export const manifestId = 'imp-73-maximum-number-of-points-with-cost';
export const title = 'Maximum Number of Points with Cost';

export const simulator: ProblemSimulator = {
  inputs: [
    {
      id: 'p3x3',
      label: '[[1,2,3],[1,5,1],[3,1,1]]',
      value: {
        points: [
          [1, 2, 3],
          [1, 5, 1],
          [3, 1, 1],
        ],
      },
    },
    {
      id: 'p2x3',
      label: '[[1,2,3],[1,5,1]]',
      value: {
        points: [
          [1, 2, 3],
          [1, 5, 1],
        ],
      },
    },
  ] satisfies SampleInput<MPInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MPState | undefined;
    if (!s) return { ok: true, label: '0 points' };
    let v = UNSET;
    for (let j = 0; j < s.cols; j++) if (s.dp[s.rows - 1]![j]! > v) v = s.dp[s.rows - 1]![j]!;
    return { ok: true, label: `${v} points` };
  },
};
