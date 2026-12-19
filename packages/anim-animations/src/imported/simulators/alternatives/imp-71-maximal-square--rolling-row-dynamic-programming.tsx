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

interface MSInput {
  matrix: string[][];
}

interface RollState {
  matrix: string[][];
  m: number;
  n: number;
  /** The one rolling row: dp[0] is padding, dp[column] for column 1..n. */
  dp: number[];
  /** Value dp[column] had before this step (the row above), or null. */
  overwritten: number | null;
  row: number | null;
  /** 1-based column, as in the code. */
  column: number | null;
  diagonal: number;
  best: number;
  bestCell: [number, number] | null;
  done: boolean;
}

function record({ matrix }: MSInput): Frame<RollState>[] {
  const m = matrix.length;
  const columns = m === 0 ? 0 : matrix[0]!.length;
  const dp = new Array<number>(columns + 1).fill(0);
  let best = 0;
  let bestCell: [number, number] | null = null;
  let row: number | null = null;
  let column: number | null = null;
  let diagonal = 0;
  let overwritten: number | null = null;
  let done = false;
  const { emit, frames } = createRecorder<RollState>(() => ({
    matrix,
    m,
    n: columns,
    dp: dp.slice(),
    overwritten,
    row,
    column,
    diagonal,
    best,
    bestCell,
    done,
  }));

  emit(
    'INIT',
    `dp[0..${columns}]`,
    `One row of ${columns + 1} values instead of a full table: dp[column] is the side of the largest square ending in this row at that column. dp[0] is zero padding; best = 0.`,
    {},
  );

  for (let r = 0; r < m; r++) {
    row = r;
    diagonal = 0;
    for (let c = 1; c <= columns; c++) {
      column = c;
      const above = dp[c]!;
      overwritten = above;
      const start = c === 1 ? ' (new row, so diagonal = 0)' : '';
      if (matrix[r]![c - 1] === '1') {
        const left = dp[c - 1]!;
        const smallest = Math.min(above, left, diagonal);
        dp[c] = smallest + 1;
        const improved = dp[c]! > best;
        if (improved) {
          best = dp[c]!;
          bestCell = [r, c - 1];
        }
        emit(
          'ONE',
          `dp[${c}]=${dp[c]}`,
          `matrix[${r}][${c - 1}] is '1'${start}: min(above ${above}, left ${left}, diagonal ${diagonal}) + 1 = ${dp[c]} overwrites dp[${c}]${improved ? `; best = ${best}` : ''}. Then diagonal = ${above}.`,
          {},
        );
      } else {
        dp[c] = 0;
        emit(
          'ZERO',
          `dp[${c}]=0`,
          `matrix[${r}][${c - 1}] is '0'${start}: no square ends here, so dp[${c}] = 0 (it held ${above} from the row above). Then diagonal = ${above}.`,
          {},
        );
      }
      diagonal = above;
    }
  }

  row = null;
  column = null;
  overwritten = null;
  done = true;
  emit(
    'DONE',
    `area ${best * best}`,
    best === 0
      ? `Every row is done and no cell holds a '1', so the maximal square area is 0.`
      : `Every row is done. The largest side is ${best} (ending at cell (${bestCell![0]}, ${bestCell![1]})), so return ${best} × ${best} = ${best * best}.`,
    {},
    'good',
  );
  return frames;
}

const GRID_GAP = 'var(--space-1, 4px)';
const CELL = 40;
const HEAD_W = 52;

function View({ frame }: PluginViewProps<RollState>) {
  const s = frame.state;
  const cur: [number, number] | null =
    s.row !== null && s.column !== null ? [s.row, s.column - 1] : null;
  const inBest = (r: number, c: number) =>
    s.bestCell !== null &&
    r <= s.bestCell[0] &&
    c <= s.bestCell[1] &&
    r > s.bestCell[0] - s.best &&
    c > s.bestCell[1] - s.best;
  const cellTone = (r: number, c: number) => {
    if (cur && cur[0] === r && cur[1] === c) return 'active';
    if (inBest(r, c)) return 'path';
    if (s.row !== null && (r < s.row || (r === s.row && s.column !== null && c < s.column - 1)))
      return 'visited';
    return '';
  };
  const lanes = Array.from({ length: s.n + 1 }, (_, k) => k);
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="cell">
            <RailStat k="row" v={s.row ?? '—'} />
            <RailStat k="column" v={s.column ?? '—'} tone="accent" />
            <RailStat k="diagonal" v={s.done ? '—' : s.diagonal} />
          </RailGroup>
          <RailGroup label="memory">
            <RailStat k="dp" v={`${s.n + 1} cells`} />
            <RailStat k="best side" v={s.best} tone={s.best > 0 ? 'accent' : undefined} />
          </RailGroup>
          <RailResult
            label="area"
            value={s.done ? s.best * s.best : '…'}
            tone={s.done ? 'good' : 'accent'}
          />
        </>
      }
    >
      <div className="flex items-start" style={{ gap: GRID_GAP }}>
        <div className="flex flex-col" style={{ gap: GRID_GAP }}>
          {s.matrix.map((_, r) => (
            <DpCell key={r} width={HEAD_W} height={CELL} tone="whitespace-nowrap text-ink3">
              row {r}
            </DpCell>
          ))}
          <DpHeader width={HEAD_W}>dp</DpHeader>
          <DpHeader width={HEAD_W}>column</DpHeader>
        </div>
        <div className="flex flex-col" style={{ gap: GRID_GAP }}>
          <div className="flex" style={{ gap: GRID_GAP }}>
            <DpHeader width={CELL}>{null}</DpHeader>
            <GridBoard grid={s.matrix} cellTone={cellTone} active={cur} cellSize={CELL} />
          </div>
          <div className="flex" style={{ gap: GRID_GAP }}>
            {lanes.map((k) => (
              <DpHeader key={k} width={CELL}>
                <span
                  className={s.column === k ? 'text-accent' : k === 0 ? 'text-ink3' : undefined}
                >
                  {s.column === k && s.overwritten !== null && s.overwritten !== s.dp[k] ? (
                    <>
                      <s className="text-ink3">{s.overwritten}</s> {s.dp[k]}
                    </>
                  ) : (
                    s.dp[k]
                  )}
                </span>
              </DpHeader>
            ))}
          </div>
          <div className="flex" style={{ gap: GRID_GAP }}>
            {lanes.map((k) => (
              <DpHeader key={k} width={CELL}>
                <span className="text-ink3">{k === 0 ? 'pad' : k}</span>
              </DpHeader>
            ))}
          </div>
        </div>
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<RollState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="matrix" v={`${s.m}×${s.n}`} />
      <VizStatRow k="row" v={s.row ?? '—'} />
      <VizStatRow k="column" v={s.column ?? '—'} />
      <VizStatRow k="dp" v={`[${s.dp.join(', ')}]`} />
      <VizStatRow k="diagonal" v={s.diagonal} />
      <VizStatRow k="best side" v={s.best} />
      <VizStatRow k="answer" v={s.done ? `area ${s.best * s.best}` : '…filling'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-71-maximal-square';
export const approachId = 'rolling-row-dynamic-programming';

export const simulator: AlternativeSimulator = {
  time: 'O(R·C)',
  space: 'O(C)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as RollState | undefined;
    return { ok: true, label: `area ${s ? s.best * s.best : 0}` };
  },
};
