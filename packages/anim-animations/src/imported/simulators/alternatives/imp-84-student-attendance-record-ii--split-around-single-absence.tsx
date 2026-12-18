import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../types';

const MOD = 1_000_000_007;
const BIG_MOD = BigInt(MOD);
/** Lengths (and split positions) drawn one frame each before a long run is summarised. */
const STEP_LENGTHS = 12;
const STEP_SPLITS = 4;
/** Only the most recent rows stay on the board. */
const WINDOW = 6;

interface AttInput {
  n: number;
}

interface SplitRow {
  before: number;
  left: number;
  right: number;
  product: number;
}

interface SplitState {
  n: number;
  phase: 'fill' | 'split' | 'done';
  /** Recent withoutAbsence entries, oldest first. */
  wRows: { length: number; value: number }[];
  /** Recent split terms, oldest first. */
  splitRows: SplitRow[];
  /** Highlighted length (fill) or split position (split). */
  at: number | null;
  total: number | null;
  answer: number | null;
}

const mulMod = (a: number, b: number) => Number((BigInt(a) * BigInt(b)) % BIG_MOD);

/** "a + b + c = raw", plus "≡ value" when the raw sum wrapped mod 1e9+7. */
function sumText(terms: number[], value: number): string {
  const raw = terms.reduce((acc, v) => acc + v, 0);
  return `${terms.join(' + ')} = ${raw}${raw === value ? '' : ` ≡ ${value}`}`;
}

function productText(left: number, right: number, product: number): string {
  const raw = BigInt(left) * BigInt(right);
  return `${left} × ${right} = ${raw}${raw === BigInt(product) ? '' : ` ≡ ${product}`}`;
}

function record({ n }: AttInput): Frame<SplitState>[] {
  const w = new Array<number>(n + 1).fill(0);
  const splits: SplitRow[] = [];
  let phase: SplitState['phase'] = 'fill';
  let shownUpTo = -1;
  let at: number | null = null;
  let total: number | null = null;
  let answer: number | null = null;
  const wWindow = () => {
    const from = Math.max(0, shownUpTo - WINDOW + 1);
    const rows: { length: number; value: number }[] = [];
    for (let len = from; len <= shownUpTo; len++) rows.push({ length: len, value: w[len]! });
    return rows;
  };
  const { emit, frames } = createRecorder<SplitState>(() => ({
    n,
    phase,
    wRows: wWindow(),
    splitRows: splits.slice(-WINDOW).map((row) => ({ ...row })),
    at,
    total,
    answer,
  }));

  emit(
    'INIT',
    `n=${n}`,
    `Split around the single absence: let W[len] (withoutAbsence) count length-len records with no 'A' and never 3 'L' in a row. Allocate W[0..${n}]; every answer has 0 or 1 'A'.`,
    {},
  );

  w[0] = 1;
  shownUpTo = 0;
  at = 0;
  emit('BASE', 'W[0]=1', `W[0] = 1: the empty record is the one A-free record of length 0.`, {});
  if (n >= 1) {
    w[1] = 2;
    shownUpTo = 1;
    at = 1;
    emit('BASE', 'W[1]=2', `W[1] = 2: "P" and "L".`, {});
  }
  if (n >= 2) {
    w[2] = 4;
    shownUpTo = 2;
    at = 2;
    emit(
      'BASE',
      'W[2]=4',
      `W[2] = 4: PP, PL, LP and LL, since two L's in a row are still allowed.`,
      {},
    );
  }

  const fillCaption = (len: number) =>
    `W[${len}] = W[${len - 1}] + W[${len - 2}] + W[${len - 3}] = ${sumText([w[len - 1]!, w[len - 2]!, w[len - 3]!], w[len]!)}: the record ends in P, PL or PLL after a shorter A-free record.`;
  const stepUntil = Math.min(n, STEP_LENGTHS);
  for (let len = 3; len <= n; len++) {
    w[len] = (w[len - 1]! + w[len - 2]! + w[len - 3]!) % MOD;
    if (len <= stepUntil || len === n) {
      shownUpTo = len;
      at = len;
      emit('FILL', `W[${len}]=${w[len]}`, fillCaption(len), {});
    } else if (len === n - 1) {
      shownUpTo = len;
      at = len;
      emit(
        'SKIP',
        `W[${STEP_LENGTHS + 1}…${n - 1}]`,
        `Lengths ${STEP_LENGTHS + 1} to ${n - 1} repeat the same three-term sum, reduced mod 1e9+7 each time. W[${n - 1}] = ${w[n - 1]}.`,
        {},
      );
    }
  }

  phase = 'split';
  total = w[n]!;
  at = null;
  emit(
    'TOTAL',
    `total = W[${n}]`,
    `Records with no 'A' at all: total starts at W[${n}] = ${total}. Next, add the records with exactly one 'A'.`,
    {},
  );

  for (let before = 0; before < n; before++) {
    const left = w[before]!;
    const right = w[n - 1 - before]!;
    const product = mulMod(left, right);
    const prior = total;
    total = (total + product) % MOD;
    const shown = before < STEP_SPLITS || before === n - 1 || n <= STEP_LENGTHS;
    if (shown) {
      splits.push({ before, left, right, product });
      at = before;
      emit(
        'SPLIT',
        `A at ${before}: +${product}`,
        `'A' at index ${before}: W[${before}] × W[${n - 1 - before}] = ${productText(left, right, product)} ways to fill its left and right sides, so total = ${sumText([prior, product], total)}.`,
        {},
      );
    } else if (before === n - 2) {
      at = before;
      emit(
        'SKIP',
        `A at ${STEP_SPLITS}…${n - 2}`,
        `Positions ${STEP_SPLITS} to ${n - 2} add W[before] × W[${n - 1} − before] the same way, mod 1e9+7. total = ${total}.`,
        {},
      );
    }
  }

  phase = 'done';
  answer = total;
  at = null;
  emit(
    'DONE',
    `${answer} records`,
    `total = ${answer}: W[${n}] = ${w[n]} records with no 'A', plus the one-'A' records summed over all ${n} places it can go${n > STEP_LENGTHS ? ', all mod 1e9+7' : ''}.`,
    {},
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<SplitState>) {
  const s = frame.state;
  const splitting = s.phase !== 'fill' && s.splitRows.length > 0;
  const grid: (number | string)[][] = splitting
    ? [
        ['A at', 'left', 'right', '×'],
        ...s.splitRows.map((r) => [r.before, r.left, r.right, r.product]),
      ]
    : [['len', 'W[len]'], ...s.wRows.map((r) => [r.length, r.value])];
  const cellTone = (r: number, c: number) => {
    if (r === 0) return '';
    if (c === 0) return 'land';
    const key = splitting ? s.splitRows[r - 1]!.before : s.wRows[r - 1]!.length;
    if (s.phase === 'done') return 'path';
    if (s.at !== null && key === s.at) return 'active';
    return 'visited';
  };
  const big = s.n > 999;
  return (
    <VizStage
      rail={
        <>
          <RailGroup label={splitting ? 'one A' : 'no A'}>
            <RailStat k="n" v={s.n} />
            <RailStat k={splitting ? 'A at' : 'len'} v={s.at ?? '—'} tone="accent" />
            <RailStat
              k="splits"
              v={
                s.phase === 'fill'
                  ? '—'
                  : `${s.splitRows.length ? s.splitRows[s.splitRows.length - 1]!.before + 1 : 0}/${s.n}`
              }
            />
          </RailGroup>
          <RailResult
            label="total"
            value={s.answer !== null ? `${s.answer}` : s.total !== null ? `${s.total}…` : '…'}
            tone={s.phase === 'done' ? 'good' : 'accent'}
          />
        </>
      }
    >
      <GridBoard grid={grid} cellTone={cellTone} active={null} cellSize={big ? 84 : 52} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<SplitState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="n" v={s.n} />
      <VizStatRow
        k="phase"
        v={s.phase === 'fill' ? 'W table' : s.phase === 'split' ? 'placing the A' : 'done'}
      />
      <VizStatRow k="at" v={s.at ?? '—'} />
      <VizStatRow k="total" v={s.total ?? '—'} />
      <VizStatRow k="answer" v={s.answer !== null ? `${s.answer} records` : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-84-student-attendance-record-ii';
export const approachId = 'split-around-single-absence';

export const simulator: AlternativeSimulator = {
  time: 'O(N)',
  space: 'O(N)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SplitState | undefined;
    return { ok: true, label: `${s?.answer ?? 0} records` };
  },
};
