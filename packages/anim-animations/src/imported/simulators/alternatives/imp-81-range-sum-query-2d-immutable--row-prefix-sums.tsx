import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';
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
import type { AlternativeSimulator } from '../types';

interface RsqInput {
  matrix: number[][];
  row1: number;
  col1: number;
  row2: number;
  col2: number;
}

interface RowTerm {
  row: number;
  hi: number;
  lo: number;
}

interface RowPrefixState {
  matrix: number[][];
  /** prefix[row] has n + 1 slots; prefix[row][c] = matrix[row][0..c). null = row not made / slot not filled. */
  prefix: ((number | null)[] | null)[];
  /** Active prefix slot [row, col]. */
  cur: [number, number] | null;
  /** Prefix slots read by the current query row: [row, col2 + 1] (+) and [row, col1] (−). */
  reads: [number, number][];
  query: { row1: number; col1: number; row2: number; col2: number };
  phase: 'build' | 'query' | 'done';
  terms: RowTerm[];
  sum: number | null;
  answer: number | null;
}

function record({ matrix, row1, col1, row2, col2 }: RsqInput): Frame<RowPrefixState>[] {
  const m = matrix.length;
  const n = matrix[0]!.length;
  const prefix: ((number | null)[] | null)[] = new Array(m).fill(null);
  const query = { row1, col1, row2, col2 };
  let cur: [number, number] | null = null;
  let reads: [number, number][] = [];
  let phase: RowPrefixState['phase'] = 'build';
  const terms: RowTerm[] = [];
  let sum: number | null = null;
  let answer: number | null = null;
  const { emit, frames } = createRecorder<RowPrefixState>(() => ({
    matrix,
    prefix: prefix.map((row) => (row ? row.slice() : null)),
    cur,
    reads: reads.map(([r, c]): [number, number] => [r, c]),
    query,
    phase,
    terms: terms.map((t) => ({ ...t })),
    sum,
    answer,
  }));

  emit(
    'INIT',
    `${m} rows`,
    `Row prefix sums: instead of one 2D table, keep a separate 1D prefix array for each of the ${m} matrix rows. prefix starts with ${m} empty row slots.`,
    {},
  );

  for (let row = 0; row < m; row++) {
    prefix[row] = new Array<number | null>(n + 1).fill(null);
    prefix[row]![0] = 0;
    cur = [row, 0];
    emit(
      'ROW',
      `prefix[${row}] = ${n + 1} slots`,
      `Row ${row}: make prefix[${row}] with ${n} + 1 = ${n + 1} slots. prefix[${row}][0] = 0 is the empty sum before column 0.`,
      {},
    );
    for (let column = 0; column < n; column++) {
      const value = matrix[row]![column]!;
      const before = prefix[row]![column] as number;
      prefix[row]![column + 1] = before + value;
      cur = [row, column + 1];
      emit(
        'FILL',
        `prefix[${row}][${column + 1}]=${before + value}`,
        `prefix[${row}][${column + 1}] = prefix[${row}][${column}] (${before}) + matrix[${row}][${column}] (${value}) = ${before + value}: row ${row} summed through column ${column}.`,
        {},
      );
    }
  }

  cur = null;
  emit(
    'BUILT',
    'rows ready',
    `Every row has its running sums: ${m} × ${n + 1} slots, built in one pass over the matrix. Now answer sumRegion(${row1}, ${col1}, ${row2}, ${col2}).`,
    {},
  );

  phase = 'query';
  sum = 0;
  emit(
    'QSTART',
    'sum = 0',
    `Query: start sum at 0 and walk rows ${row1} to ${row2}. Each row adds its own slice, so the query costs one step per row (${row2 - row1 + 1} here), not O(1).`,
    {},
  );

  for (let row = row1; row <= row2; row++) {
    const hi = prefix[row]![col2 + 1] as number;
    const lo = prefix[row]![col1] as number;
    const before = sum;
    sum += hi - lo;
    terms.push({ row, hi, lo });
    cur = null;
    reads = [
      [row, col2 + 1],
      [row, col1],
    ];
    emit(
      'QROW',
      `row ${row}: +${hi - lo}`,
      `Row ${row}: columns ${col1}..${col2} sum to prefix[${row}][${col2 + 1}] − prefix[${row}][${col1}] = ${hi} − ${lo} = ${hi - lo}, so sum = ${before} + ${hi - lo} = ${sum}.`,
      {},
    );
  }

  reads = [];
  phase = 'done';
  answer = sum;
  emit(
    'DONE',
    `sum = ${answer}`,
    `sumRegion(${row1}, ${col1}, ${row2}, ${col2}) = ${terms.map((t) => t.hi - t.lo).join(' + ')} = ${answer}, after ${terms.length} row ${terms.length === 1 ? 'lookup' : 'lookups'}.`,
    {},
    'good',
  );
  return frames;
}

function buildDisplay(s: RowPrefixState): (number | string)[][] {
  const n = s.matrix[0]!.length;
  const display: (number | string)[][] = [
    ['pre', ...Array.from({ length: n + 1 }, (_, j) => `j${j}`)],
  ];
  s.prefix.forEach((row, r) => {
    display.push([`r${r}`, ...Array.from({ length: n + 1 }, (_, j) => row?.[j] ?? '')]);
  });
  return display;
}

function View({ frame }: PluginViewProps<RowPrefixState>) {
  const s = frame.state;
  const display = buildDisplay(s);
  const q = s.query;
  const readSign = new Map<string, 1 | -1>();
  s.reads.forEach(([r, c], index) => readSign.set(`${r},${c}`, index === 0 ? 1 : -1));
  const cellTone = (r: number, c: number) => {
    if (r === 0 || c === 0) return 'land';
    const sign = readSign.get(`${r - 1},${c - 1}`);
    if (sign !== undefined) return sign === 1 ? 'path' : 'active';
    if (s.cur && s.cur[0] + 1 === r && s.cur[1] + 1 === c) return 'active';
    const v = s.prefix[r - 1]?.[c - 1];
    if (v === null || v === undefined) return '';
    if (s.phase !== 'build') {
      const used = s.terms.some(
        (t) => t.row === r - 1 && (c - 1 === q.col2 + 1 || c - 1 === q.col1),
      );
      if (used) return s.phase === 'done' ? 'path' : 'fill';
    }
    return 'visited';
  };
  const active: [number, number] | null = s.cur ? [s.cur[0] + 1, s.cur[1] + 1] : null;
  const rail = (
    <>
      <RailGroup label="query">
        <RailStat k="rows" v={`${q.row1}..${q.row2}`} />
        <RailStat k="cols" v={`${q.col1}..${q.col2}`} />
        <RailStat
          k="lookups"
          v={`${s.terms.length}/${q.row2 - q.row1 + 1}`}
          tone={s.phase === 'query' ? 'accent' : undefined}
        />
      </RailGroup>
      {s.terms.length > 0 && (
        <RailStack
          label="row slices"
          items={s.terms.map((t) => ({
            label: `r${t.row}: ${t.hi}−${t.lo}=${t.hi - t.lo}`,
            tone: 'good' as const,
          }))}
        />
      )}
      <RailResult
        label="sum"
        value={s.answer !== null ? s.answer : s.sum === null ? '…' : `${s.sum}…`}
        tone={s.phase === 'done' ? 'good' : 'accent'}
      />
    </>
  );
  return (
    <VizStage rail={rail}>
      <GridBoard grid={display} cellTone={cellTone} active={active} cellSize={34} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<RowPrefixState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const q = s.query;
  return (
    <VizInspector>
      <VizStatRow k="matrix" v={`${s.matrix.length}×${s.matrix[0]!.length}`} />
      <VizStatRow k="query" v={`(${q.row1},${q.col1})→(${q.row2},${q.col2})`} />
      <VizStatRow k="slot" v={s.cur ? `prefix[${s.cur[0]}][${s.cur[1]}]` : '—'} />
      <VizStatRow k="rows read" v={s.terms.length} />
      <VizStatRow k="sum" v={s.sum ?? '—'} />
      <VizStatRow k="sumRegion" v={s.answer ?? '…'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-81-range-sum-query-2d-immutable';
export const approachId = 'row-prefix-sums';

export const simulator: AlternativeSimulator = {
  time: 'O(R·C) build; O(H) query',
  space: 'O(R·C)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const last = frames[frames.length - 1]?.state as RowPrefixState | undefined;
    return { ok: true, label: `sum = ${last?.answer ?? 0}` };
  },
};
