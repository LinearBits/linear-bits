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

interface MRInput {
  matrix: string[][];
}

interface Rect {
  top: number;
  bottom: number;
  left: number;
  /** Exclusive, like right[column]. */
  right: number;
}

type Phase = 'init' | 'left' | 'right' | 'area' | 'done';

interface BoundState {
  matrix: string[][];
  rows: number;
  cols: number;
  phase: Phase;
  row: number | null;
  column: number | null;
  height: number[];
  left: number[];
  right: number[];
  currentLeft: number | null;
  currentRight: number | null;
  /** Areas of the current row (area phase), one per column. */
  areas: number[] | null;
  best: number;
  /** Rectangle the area phase just measured, or the answer at the end. */
  rect: Rect | null;
}

const fmt = (values: readonly number[]) => `[${values.join(', ')}]`;

function record({ matrix }: MRInput): Frame<BoundState>[] {
  const rows = matrix.length;
  const columns = rows === 0 ? 0 : matrix[0]!.length;
  const height = new Array<number>(columns).fill(0);
  const left = new Array<number>(columns).fill(0);
  const right = new Array<number>(columns).fill(columns);
  let best = 0;
  let bestRect: Rect | null = null;
  let phase: Phase = 'init';
  let row: number | null = null;
  let column: number | null = null;
  let currentLeft: number | null = null;
  let currentRight: number | null = null;
  let areas: number[] | null = null;
  let rect: Rect | null = null;
  const { emit, frames } = createRecorder<BoundState>(() => ({
    matrix,
    rows,
    cols: columns,
    phase,
    row,
    column,
    height: height.slice(),
    left: left.slice(),
    right: right.slice(),
    currentLeft,
    currentRight,
    areas: areas ? areas.slice() : null,
    best,
    rect,
  }));

  emit(
    'INIT',
    `${rows}×${columns}`,
    `Three arrays per column instead of a stack: height (1s stacked above), left and right (the widest span that height fits, right exclusive). right starts at ${columns}, best at 0.`,
    {},
  );

  for (let r = 0; r < rows; r++) {
    row = r;
    areas = null;
    rect = null;
    phase = 'left';
    currentLeft = 0;
    currentRight = null;
    for (let c = 0; c < columns; c++) {
      column = c;
      if (matrix[r]![c] === '1') {
        height[c]! += 1;
        const before = left[c]!;
        if (left[c]! < currentLeft) left[c] = currentLeft;
        emit(
          'ONE',
          `h[${c}]=${height[c]}`,
          before < currentLeft
            ? `Row ${r}, column ${c} is '1': height[${c}] = ${height[c]}. The 1s here start at column ${currentLeft}, so raise left[${c}] from ${before} to ${currentLeft}.`
            : `Row ${r}, column ${c} is '1': height[${c}] = ${height[c]}. left[${c}] stays ${left[c]}, since max(${before}, currentLeft ${currentLeft}) = ${left[c]}.`,
          {},
        );
      } else {
        height[c] = 0;
        left[c] = 0;
        currentLeft = c + 1;
        emit(
          'ZERO',
          `cut at ${c}`,
          `Row ${r}, column ${c} is '0': height[${c}] and left[${c}] reset to 0, and currentLeft = ${c} + 1 = ${currentLeft}, since no run of 1s can reach across this cell.`,
          {},
        );
      }
    }
    phase = 'right';
    currentLeft = null;
    currentRight = columns;
    for (let c = columns - 1; c >= 0; c--) {
      column = c;
      if (matrix[r]![c] === '1') {
        const before = right[c]!;
        if (right[c]! > currentRight) right[c] = currentRight;
        emit(
          'RONE',
          `right[${c}]=${right[c]}`,
          before > currentRight
            ? `Right to left, column ${c} is '1'. The 1s here end before column ${currentRight}, so lower right[${c}] from ${before} to ${currentRight}.`
            : `Right to left, column ${c} is '1'. right[${c}] stays ${right[c]}, since min(${before}, currentRight ${currentRight}) = ${right[c]}.`,
          {},
        );
      } else {
        right[c] = columns;
        currentRight = c;
        emit(
          'RZERO',
          `cut at ${c}`,
          `Right to left, column ${c} is '0': right[${c}] resets to ${columns} (no height to bound) and currentRight = ${c}, so the 1s to its left end here.`,
          {},
        );
      }
    }
    phase = 'area';
    column = null;
    currentRight = null;
    const rowAreas = new Array<number>(columns).fill(0);
    const bestBefore = best;
    let rowBest = -1;
    for (let c = 0; c < columns; c++) {
      rowAreas[c] = (right[c]! - left[c]!) * height[c]!;
      if (rowAreas[c]! > best) {
        best = rowAreas[c]!;
        bestRect = { top: r - height[c]! + 1, bottom: r, left: left[c]!, right: right[c]! };
      }
      if (rowBest < 0 || rowAreas[c]! > rowAreas[rowBest]!) rowBest = c;
    }
    areas = rowAreas;
    const top = rowBest >= 0 ? rowAreas[rowBest]! : 0;
    rect =
      rowBest >= 0 && top > 0
        ? {
            top: r - height[rowBest]! + 1,
            bottom: r,
            left: left[rowBest]!,
            right: right[rowBest]!,
          }
        : null;
    column = top > 0 ? rowBest : null;
    emit(
      'AREA',
      `row ${r}: ${top}`,
      top === 0
        ? `Row ${r}: every (right − left) × height is 0, so best stays ${best}.`
        : `Row ${r}: (right − left) × height = ${fmt(rowAreas)}. Largest is column ${rowBest}: (${right[rowBest]} − ${left[rowBest]}) × ${height[rowBest]} = ${top}, ${best > bestBefore ? `the new best` : `so best stays ${best}`}.`,
      {},
    );
  }

  phase = 'done';
  row = null;
  column = null;
  areas = null;
  rect = bestRect;
  emit(
    'DONE',
    `area ${best}`,
    bestRect
      ? `All rows done. The largest rectangle is rows ${bestRect.top}–${bestRect.bottom}, columns ${bestRect.left}–${bestRect.right - 1}: area ${best}.`
      : `All rows done and no cell holds a 1, so the maximal rectangle area is 0.`,
    {},
    'good',
  );
  return frames;
}

const GRID_GAP = 'var(--space-1, 4px)';
const CELL = 40;
const HEAD_W = 52;

function View({ frame }: PluginViewProps<BoundState>) {
  const s = frame.state;
  const inRect = (r: number, c: number) =>
    s.rect !== null &&
    r >= s.rect.top &&
    r <= s.rect.bottom &&
    c >= s.rect.left &&
    c < s.rect.right;
  const cellTone = (r: number, c: number) => {
    if (s.phase !== 'area' && s.phase !== 'done' && s.row === r && s.column === c) return 'active';
    if (inRect(r, c)) return 'path';
    if (s.row !== null && r < s.row && s.matrix[r]![c] === '1') return 'visited';
    if (s.row === r && s.matrix[r]![c] === '1') return 'visited';
    return '';
  };
  const colIdx = Array.from({ length: s.cols }, (_, c) => c);
  const lane = (values: readonly (number | string)[]) =>
    colIdx.map((c) => (
      <DpHeader key={c} width={CELL}>
        <span className={s.column === c && s.phase !== 'done' ? 'text-accent' : undefined}>
          {values[c] ?? '·'}
        </span>
      </DpHeader>
    ));
  const passLabel =
    s.phase === 'left'
      ? 'height · left →'
      : s.phase === 'right'
        ? 'right ←'
        : s.phase === 'area'
          ? 'areas'
          : s.phase === 'done'
            ? 'done'
            : 'setup';
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="row">
            <RailStat k="row" v={s.row ?? '—'} />
            <RailStat k="pass" v={passLabel} tone="accent" />
            <RailStat
              k={s.phase === 'right' ? 'curRight' : 'curLeft'}
              v={s.phase === 'right' ? (s.currentRight ?? '—') : (s.currentLeft ?? '—')}
            />
          </RailGroup>
          <RailGroup label="memory">
            <RailStat k="arrays" v={`3 × ${s.cols}`} />
          </RailGroup>
          <RailResult
            label="best area"
            value={s.best > 0 || s.phase === 'done' ? s.best : '…'}
            tone={s.phase === 'done' ? 'good' : 'accent'}
          />
        </>
      }
    >
      <div className="flex items-start" style={{ gap: GRID_GAP }}>
        <div className="flex flex-col" style={{ gap: GRID_GAP }}>
          <DpHeader width={HEAD_W}>{null}</DpHeader>
          {s.matrix.map((_, r) => (
            <DpCell key={r} width={HEAD_W} height={CELL} tone="whitespace-nowrap text-ink3">
              row {r}
            </DpCell>
          ))}
          <DpHeader width={HEAD_W}>height</DpHeader>
          <DpHeader width={HEAD_W}>left</DpHeader>
          <DpHeader width={HEAD_W}>right</DpHeader>
          <DpHeader width={HEAD_W}>area</DpHeader>
        </div>
        <div className="flex flex-col" style={{ gap: GRID_GAP }}>
          <div className="flex" style={{ gap: GRID_GAP }}>
            {colIdx.map((c) => (
              <DpHeader key={c} width={CELL}>
                {c}
              </DpHeader>
            ))}
          </div>
          <GridBoard grid={s.matrix} cellTone={cellTone} active={null} cellSize={CELL} />
          <div className="flex" style={{ gap: GRID_GAP }}>
            {lane(s.height)}
          </div>
          <div className="flex" style={{ gap: GRID_GAP }}>
            {lane(s.left)}
          </div>
          <div className="flex" style={{ gap: GRID_GAP }}>
            {lane(s.right)}
          </div>
          <div className="flex" style={{ gap: GRID_GAP }}>
            {lane(s.areas ?? [])}
          </div>
        </div>
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<BoundState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="grid" v={`${s.rows}×${s.cols}`} />
      <VizStatRow k="row" v={s.row ?? '—'} />
      <VizStatRow k="column" v={s.column ?? '—'} />
      <VizStatRow k="height" v={fmt(s.height)} />
      <VizStatRow k="left" v={fmt(s.left)} />
      <VizStatRow k="right" v={fmt(s.right)} />
      <VizStatRow k="best" v={s.best} />
      <VizStatRow k="answer" v={s.phase === 'done' ? `area ${s.best}` : '…filling'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-70-maximal-rectangle';
export const approachId = 'row-boundary-dynamic-programming';

export const simulator: AlternativeSimulator = {
  time: 'O(R·C)',
  space: 'O(C)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as BoundState | undefined;
    return { ok: true, label: `area ${s ? s.best : 0}` };
  },
};
