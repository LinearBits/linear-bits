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
  VizStatRow,
  RailGroup,
  RailResult,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';

const MOD = 1_000_000_007;

// The 6 DP states, column order = [A0L0, A0L1, A0L2, A1L0, A1L1, A1L2].
// absences = a (0 or 1), trailing Ls = l (0, 1 or 2).
const STATE_LABELS = ['A0L0', 'A0L1', 'A0L2', 'A1L0', 'A1L1', 'A1L2'];
const idx = (a: number, l: number) => a * 3 + l;

interface AttInput {
  n: number;
}

interface AttState {
  n: number;
  days: number[]; // day number of each visible table row
  table: number[][]; // the 6 counts of each visible day
  day: number | null; // day just filled (highlight)
  done: boolean;
  answer: number | null;
}

/** Days are drawn one frame each up to this length; longer runs skip to the last day. */
const STEP_DAYS = 12;
/** Only the most recent days stay on the board, like the two rows the code keeps. */
const WINDOW = 6;

// Returns one full table where row d = the 6-state vector after d characters.
function buildTable(n: number): number[][] {
  // Day 0: empty record sits in state A0L0 (no absences, no trailing Ls).
  const table: number[][] = [[1, 0, 0, 0, 0, 0]];
  if (n === 0) return table;

  // Day 1 base case (mirrors the Go seed dp[0][0]=dp[0][1]=dp[1][0]=1).
  const day1 = [0, 0, 0, 0, 0, 0];
  day1[idx(0, 0)] = 1; // "P"
  day1[idx(0, 1)] = 1; // "L"
  day1[idx(1, 0)] = 1; // "A"
  table.push(day1);

  for (let i = 2; i <= n; i++) {
    const prev = table[i - 1];
    const nd = [0, 0, 0, 0, 0, 0];
    // Append 'P': resets trailing Ls to 0, absences unchanged.
    nd[idx(0, 0)] = (prev![idx(0, 0)]! + prev![idx(0, 1)]! + prev![idx(0, 2)]!) % MOD;
    nd[idx(1, 0)] = (prev![idx(1, 0)]! + prev![idx(1, 1)]! + prev![idx(1, 2)]!) % MOD;
    // Append 'L': bumps trailing Ls by one, absences unchanged.
    nd[idx(0, 1)]! = prev![idx(0, 0)]!;
    nd[idx(0, 2)]! = prev![idx(0, 1)]!;
    nd[idx(1, 1)]! = prev![idx(1, 0)]!;
    nd[idx(1, 2)]! = prev![idx(1, 1)]!;
    // Append 'A': only legal from a 0-absence state; lands in A1L0.
    nd[idx(1, 0)] =
      (nd[idx(1, 0)]! + prev![idx(0, 0)]! + prev![idx(0, 1)]! + prev![idx(0, 2)]!) % MOD;
    table.push(nd);
  }
  return table;
}

function sumRow(row: number[]): number {
  return row.reduce((acc, v) => (acc + v) % MOD, 0);
}

/** "a + b + c = raw", plus "≡ value (mod 1e9+7)" when the raw sum wrapped. */
function sumText(terms: number[], value: number): string {
  const raw = terms.reduce((acc, v) => acc + v, 0);
  return `${terms.join(' + ')} = ${raw}${raw === value ? '' : ` ≡ ${value} (mod 1e9+7)`}`;
}

function dayCaption(day: number, p: number[], q: number[]): string {
  const a0 = [p[0]!, p[1]!, p[2]!];
  const a1 = [p[3]!, p[4]!, p[5]!];
  const a0Sum = a0.reduce((acc, v) => acc + v, 0) % MOD;
  const a1Sum = a1.reduce((acc, v) => acc + v, 0) % MOD;
  return `Day ${day}: adding P ends any L streak, so A0L0 = ${sumText(a0, q[0]!)}. Adding L moves each L0/L1 booth one step right. A1L0 = (P after one A) + (A after none) = ${sumText([a1Sum, a0Sum], q[3]!)}.`;
}

function record({ n }: AttInput): Frame<AttState>[] {
  const full = buildTable(n);
  const board = (upTo: number) => {
    const from = Math.max(0, upTo - WINDOW + 1);
    const days = Array.from({ length: upTo - from + 1 }, (_, k) => from + k);
    return { days, table: days.map((d) => full[d]!.slice()) };
  };
  const { emit, frames } = createRecorder<AttState>(() => ({
    n: n,
    day: null,
    ...board(0),
    answer: null,
    done: false,
  }));

  emit(
    'INIT',
    `n=${n}`,
    `Count length-${n} records over P, L, A with fewer than 2 'A' and never 3 'L' in a row, mod 1e9+7. Each row holds six booths AxLy: x absences so far (0–1), y trailing L's (0–2). Day 0 is the empty record in A0L0.`,
    { day: 0 },
  );

  // Day 1 base case.
  emit(
    'BASE',
    'day 1 seeded',
    `Day 1 base case: a 1-char record is "P" (booth A0L0), "L" (booth A0L1) or "A" (booth A1L0), one record each, so those three booths hold 1.`,
    { day: 1, ...board(1) },
  );

  const stepUntil = n > STEP_DAYS ? STEP_DAYS : n;
  for (let i = 2; i <= stepUntil; i++) {
    emit('FILL', `day ${i}`, dayCaption(i, full[i - 1]!, full[i]!), { day: i, ...board(i) });
  }
  if (n > STEP_DAYS) {
    if (n - 1 > STEP_DAYS) {
      emit(
        'SKIP',
        `days ${STEP_DAYS + 1}…${n - 1}`,
        `Days ${STEP_DAYS + 1} to ${n - 1} repeat the same three moves, reducing each booth mod 1e9+7 as it is summed, and only the previous row is ever needed. Day ${n - 1} ends as [${full[n - 1]!.join(', ')}].`,
        { day: n - 1, ...board(n - 1) },
      );
    }
    emit('FILL', `day ${n}`, dayCaption(n, full[n - 1]!, full[n]!), { day: n, ...board(n) });
  }

  const answer = n === 0 ? 1 : sumRow(full[n]!);
  emit(
    'DONE',
    `${answer} records`,
    `Every awardable record ends in exactly one booth, so add up day ${n}: ${sumText(full[n]!, answer)}. That gives ${answer} awardable records of length ${n}${full[n]!.reduce((acc, v) => acc + v, 0) === answer ? '' : ', counted mod 1e9+7'}.`,
    { day: n, ...board(n), answer: answer, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<AttState>) {
  const s = frame.state;
  const grid: (number | string)[][] = [['day', ...STATE_LABELS]];
  s.table.forEach((row, k) => {
    grid.push([s.days[k] ?? k, ...row]);
  });

  const cellTone = (r: number, c: number) => {
    if (r === 0 || c === 0) return '';
    const day = s.days[r - 1];
    if (s.day !== null && day === s.day) return s.done ? 'path' : 'active';
    return 'visited';
  };

  const k = s.day !== null ? s.days.indexOf(s.day) : -1;
  const row = k >= 0 ? s.table[k] : undefined;
  const rowSum = row ? sumRow(row) : null;

  return (
    <VizStage
      rail={
        <>
          <RailGroup label="scan">
            <RailStat k="n" v={s.n} />
            <RailStat k="day" v={s.day ?? '—'} tone="accent" />
            <RailStat k="row sum" v={rowSum ?? '—'} />
          </RailGroup>
          <RailResult
            label="answer"
            value={s.answer !== null ? `${s.answer}` : '…'}
            tone={s.done ? 'good' : 'accent'}
          />
        </>
      }
    >
      <GridBoard grid={grid} cellTone={cellTone} active={null} cellSize={s.n > 999 ? 84 : 52} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<AttState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const k = s.day !== null ? s.days.indexOf(s.day) : -1;
  const row = k >= 0 ? s.table[k] : undefined;
  return (
    <VizInspector>
      <VizStatRow k="n" v={s.n} />
      <VizStatRow k="current day" v={s.day ?? '—'} />
      <VizStatRow k="row sum" v={row ? sumRow(row) : '—'} />
      <VizStatRow k="answer" v={s.answer !== null ? `${s.answer} records` : '…filling'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-84-student-attendance-record-ii';
export const title = 'Student Attendance Record II';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'n2', label: 'n = 2', value: { n: 2 } },
    { id: 'n3', label: 'n = 3', value: { n: 3 } },
    {
      id: 'n10101',
      label: 'n = 10101 (modulus)',
      value: { n: 10101 },
      hint: 'Expected 183236316: the true count has thousands of digits, so every booth sum is reduced mod 1e9+7 as it is taken. Summing without the mod, or in 32-bit ints, overflows.',
    },
  ] satisfies SampleInput<AttInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as AttState | undefined;
    const v = s?.answer ?? 0;
    return { ok: true, label: `${v} records` };
  },
};
