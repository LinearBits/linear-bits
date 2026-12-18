import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';
import {
  DpCell,
  DpHeader,
  VizStatRow,
  RailGroup,
  RailResult,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../types';

interface MPInput {
  points: number[][];
}

interface QuadState {
  points: number[][];
  rows: number;
  cols: number;
  /** Finished rows of dp (one per points row); UNSET = not filled yet. */
  dp: number[][];
  row: number | null;
  column: number | null;
  previous: number | null;
  /** dp[previous] − |previous − column| for each previous tried so far. */
  candidates: (number | null)[];
  best: number | null;
  bestPrevious: number | null;
  /** Candidate evaluations so far — the O(C²) work per row. */
  checks: number;
  answer: number | null;
  answerColumn: number | null;
}

const UNSET = -Infinity;
const num = (v: number) => (v < 0 ? `−${-v}` : String(v));

function record({ points }: MPInput): Frame<QuadState>[] {
  const rows = points.length;
  const columns = rows === 0 ? 0 : points[0]!.length;
  const table: number[][] = Array.from({ length: rows }, () =>
    new Array<number>(columns).fill(UNSET),
  );
  let row: number | null = null;
  let column: number | null = null;
  let previous: number | null = null;
  let candidates: (number | null)[] = new Array<number | null>(columns).fill(null);
  let best: number | null = null;
  let bestPrevious: number | null = null;
  let checks = 0;
  let answer: number | null = null;
  let answerColumn: number | null = null;
  const { emit, frames } = createRecorder<QuadState>(() => ({
    points,
    rows,
    cols: columns,
    dp: table.map((r) => r.slice()),
    row,
    column,
    previous,
    candidates: candidates.slice(),
    best,
    bestPrevious,
    checks,
    answer,
    answerColumn,
  }));

  emit(
    'INIT',
    `${rows}×${columns}`,
    `No sweeps here: for every cell, try every column of the row above and keep the best dp[previous] − |previous − column|. dp holds one row of ${columns} scores.`,
    {},
  );

  let dp = new Array<number>(columns).fill(0);
  for (let c = 0; c < columns; c++) {
    dp[c] = points[0]![c]!;
    table[0]![c] = dp[c]!;
    row = 0;
    column = c;
    emit(
      'BASE',
      `dp[${c}]=${dp[c]}`,
      `Row 0 has nothing above it, so dp[${c}] = points[0][${c}] = ${dp[c]}.`,
      {},
    );
  }

  for (let r = 1; r < rows; r++) {
    row = r;
    const next = new Array<number>(columns).fill(0);
    for (let c = 0; c < columns; c++) {
      column = c;
      candidates = new Array<number | null>(columns).fill(null);
      previous = 0;
      best = dp[0]! - c;
      bestPrevious = 0;
      candidates[0] = best;
      checks += 1;
      emit(
        'START',
        `best=${best}`,
        `Row ${r}, column ${c}: start with previous column 0. best = dp[0] − ${c} = ${dp[0]} − ${c} = ${num(best)}.`,
        {},
      );
      for (let p = 1; p < columns; p++) {
        previous = p;
        const distance = Math.abs(p - c);
        const candidate = dp[p]! - distance;
        candidates[p] = candidate;
        checks += 1;
        const improved = candidate > best!;
        if (improved) {
          best = candidate;
          bestPrevious = p;
        }
        emit(
          'TRY',
          `cand ${candidate}`,
          `Previous column ${p}: candidate = dp[${p}] − |${p} − ${c}| = ${dp[p]} − ${distance} = ${num(candidate)}${improved ? `, the new best` : `, not above best ${num(best!)}`}.`,
          {},
        );
      }
      previous = null;
      next[c] = best! + points[r]![c]!;
      table[r]![c] = next[c]!;
      emit(
        'STORE',
        `next[${c}]=${next[c]}`,
        `Best over all ${columns} previous columns is ${best} (from column ${bestPrevious}). next[${c}] = ${best} + points[${r}][${c}] (${points[r]![c]}) = ${next[c]}.`,
        {},
      );
    }
    dp = next;
    column = null;
    candidates = new Array<number | null>(columns).fill(null);
    best = null;
    bestPrevious = null;
    emit(
      'SWAP',
      `dp=row ${r}`,
      `Row ${r} is done after ${columns} × ${columns} = ${columns * columns} candidate checks. dp = next = [${dp.join(', ')}].`,
      {},
    );
  }

  row = null;
  column = null;
  let top = dp[0] ?? 0;
  let topColumn = 0;
  for (let c = 1; c < columns; c++) {
    if (dp[c]! > top) {
      top = dp[c]!;
      topColumn = c;
    }
  }
  answer = top;
  answerColumn = topColumn;
  emit(
    'DONE',
    `${top} points`,
    `The last dp row is [${dp.join(', ')}]. Its largest score is ${top} (column ${topColumn}), so the maximum number of points is ${top}, after ${checks} candidate checks.`,
    {},
    'good',
  );
  return frames;
}

const GRID_GAP = 'var(--space-1, 4px)';
const CELL = 48;
const HEAD_W = 44;

function View({ frame }: PluginViewProps<QuadState>) {
  const s = frame.state;
  const display: (number | string)[][] = s.dp.map((r, ri) =>
    r.map((v, ci) => (v === UNSET ? `+${s.points[ri]![ci]}` : v)),
  );
  const cur: [number, number] | null =
    s.row !== null && s.column !== null ? [s.row, s.column] : null;
  const cellTone = (r: number, c: number) => {
    if (s.answer !== null && r === s.rows - 1 && c === s.answerColumn) return 'path';
    if (cur && cur[0] === r && cur[1] === c) return 'active';
    if (s.row !== null && r === s.row - 1 && c === s.previous) return 'found';
    if (s.row !== null && r === s.row - 1 && s.previous === null && c === s.bestPrevious)
      return 'found';
    return s.dp[r]![c] !== UNSET ? 'visited' : '';
  };
  const colIdx = Array.from({ length: s.cols }, (_, c) => c);
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="scan">
            <RailStat k="cell" v={cur ? `(${cur[0]},${cur[1]})` : '—'} tone="accent" />
            <RailStat k="prev" v={s.previous ?? '—'} />
            <RailStat k="best" v={s.best ?? '—'} tone="accent" />
          </RailGroup>
          <RailGroup label="work">
            <RailStat k="checks" v={s.checks} />
          </RailGroup>
          <RailResult
            label="answer"
            value={s.answer !== null ? `${s.answer} pts` : '…filling'}
            tone={s.answer !== null ? 'good' : 'accent'}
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
          <DpHeader width={HEAD_W}>cand</DpHeader>
        </div>
        <div className="flex flex-col" style={{ gap: GRID_GAP }}>
          <div className="flex" style={{ gap: GRID_GAP }}>
            {colIdx.map((c) => (
              <DpHeader key={c} width={CELL}>
                {c}
              </DpHeader>
            ))}
          </div>
          <GridBoard grid={display} cellTone={cellTone} active={cur} cellSize={CELL} />
          <div className="flex" style={{ gap: GRID_GAP }}>
            {colIdx.map((c) => {
              const v = s.candidates[c];
              const lit = v !== null && v !== undefined && c === s.bestPrevious;
              return (
                <DpHeader key={c} width={CELL}>
                  <span className={lit ? 'text-accent' : undefined}>{v ?? '·'}</span>
                </DpHeader>
              );
            })}
          </div>
        </div>
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<QuadState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="grid" v={`${s.rows}×${s.cols}`} />
      <VizStatRow
        k="cell"
        v={s.row !== null && s.column !== null ? `(${s.row}, ${s.column})` : '—'}
      />
      <VizStatRow k="previous" v={s.previous ?? '—'} />
      <VizStatRow k="best" v={s.best ?? '—'} />
      <VizStatRow k="checks" v={s.checks} />
      <VizStatRow k="answer" v={s.answer !== null ? `${s.answer} points` : '…filling'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-73-maximum-number-of-points-with-cost';
export const approachId = 'quadratic-transition-dynamic-programming';

export const simulator: AlternativeSimulator = {
  time: 'O(R·C²)',
  space: 'O(C)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as QuadState | undefined;
    return { ok: true, label: `${s?.answer ?? 0} points` };
  },
};
