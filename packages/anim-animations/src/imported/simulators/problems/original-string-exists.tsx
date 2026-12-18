import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { markAlgorithmCanvasView } from '../../../canvas';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { DP_STEPS, DpCanvas, DpTable, dpPhase, useReplacedGrid } from './dp-canvas';

interface OSEInput {
  s1: string;
  s2: string;
}

// Per (i, j) reachability projection: 1 = some explored state here is reachable,
// 0 = explored but all false, -1 = not yet visited.
interface OSEState {
  s1: string;
  s2: string;
  grid: number[][]; // (m+1) x (n+1) over -1 / 0 / 1
  cur: [number, number] | null; // (i, j) being resolved
  diff: number | null; // diff component of the current state
  answer: boolean | null;
  done: boolean;
}

const isDigit = (c: string) => c >= '0' && c <= '9';
const isLower = (c: string) => c >= 'a' && c <= 'z';

function record({ s1, s2 }: OSEInput): Frame<OSEState>[] {
  const m = s1.length;
  const n = s2.length;
  const grid: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(-1));
  const memo = new Map<string, boolean>();
  const { emit, frames } = createRecorder<OSEState>(() => ({
    s1: s1,
    s2: s2,
    grid: grid.map((r) => r.slice()),
    cur: null,
    diff: null,
    answer: null,
    done: false,
  }));

  emit(
    'INIT',
    `"${s1}" ?= "${s2}"`,
    'memo starts empty. A state is (i, j, diff): diff counts the hidden letters s1 is ahead by. A digit run can split into counts; at diff 0 the next letters must match.',
    { cur: null, diff: null, answer: null },
  );

  const at = (i: number, j: number, diff: number) => ({
    cur: [i, j] as [number, number],
    diff,
    answer: null,
  });

  const bt = (i: number, j: number, diff: number): boolean => {
    if (i === m && j === n) {
      const ok = diff === 0;
      if (grid[i]![j] !== 1) grid[i]![j] = ok ? 1 : 0;
      emit(
        ok ? 'GOAL' : 'END',
        `(${i},${j},${diff})`,
        ok
          ? `Reached the end of both strings with diff = 0 — the lengths reconcile, so this branch returns true.`
          : `Reached the end of both strings but diff = ${diff} ≠ 0 — one side still owes letters, so this branch returns false.`,
        at(i, j, diff),
        ok ? 'good' : 'bad',
      );
      return ok;
    }
    const key = `${i},${j},${diff}`;
    const cached = memo.get(key);
    if (cached !== undefined) {
      emit(
        'MEMO',
        `(${i},${j},${diff})`,
        `State (${i}, ${j}, diff=${diff}) was already resolved to ${cached} — return the memo, no recompute.`,
        at(i, j, diff),
      );
      return cached;
    }

    let res = false;
    if (i < m && isDigit(s1[i]!)) {
      emit(
        'VISIT',
        `(${i},${j},${diff})`,
        `Visit (${i}, ${j}, diff=${diff}): s1[${i}] = '${s1[i]}' is a digit, so try each prefix of this digit run in s1 as a count of hidden letters.`,
        at(i, j, diff),
      );
      let num = 0;
      for (let p = i; p < m && isDigit(s1[p]!); p++) {
        num = num * 10 + (s1.charCodeAt(p) - 48);
        emit(
          'TRY',
          `s1 +${num}`,
          `Read s1's run as ${num} hidden ${num === 1 ? 'letter' : 'letters'}: move to (${p + 1}, ${j}, diff=${diff + num}) — diff grows by ${num}.`,
          at(i, j, diff),
        );
        if (bt(p + 1, j, diff + num)) {
          res = true;
          break;
        }
      }
    } else if (j < n && isDigit(s2[j]!)) {
      emit(
        'VISIT',
        `(${i},${j},${diff})`,
        `Visit (${i}, ${j}, diff=${diff}): s2[${j}] = '${s2[j]}' is a digit, so try each prefix of this digit run in s2 as a count of hidden letters.`,
        at(i, j, diff),
      );
      let num = 0;
      for (let p = j; p < n && isDigit(s2[p]!); p++) {
        num = num * 10 + (s2.charCodeAt(p) - 48);
        emit(
          'TRY',
          `s2 +${num}`,
          `Read s2's run as ${num} hidden ${num === 1 ? 'letter' : 'letters'}: move to (${i}, ${p + 1}, diff=${diff - num}) — diff drops by ${num}.`,
          at(i, j, diff),
        );
        if (bt(i, p + 1, diff - num)) {
          res = true;
          break;
        }
      }
    } else if (diff > 0 && j < n) {
      if (isLower(s2[j]!)) {
        emit(
          'VISIT',
          `(${i},${j},${diff})`,
          `Visit (${i}, ${j}, diff=${diff}): diff > 0, so s1 has ${diff} hidden ${diff === 1 ? 'letter' : 'letters'} to spare — let one stand for s2[${j}] = '${s2[j]}' and move to (${i}, ${j + 1}, diff=${diff - 1}).`,
          at(i, j, diff),
        );
        res = bt(i, j + 1, diff - 1);
      }
    } else if (diff < 0 && i < m) {
      if (isLower(s1[i]!)) {
        emit(
          'VISIT',
          `(${i},${j},${diff})`,
          `Visit (${i}, ${j}, diff=${diff}): diff < 0, so s2 has ${-diff} hidden ${diff === -1 ? 'letter' : 'letters'} to spare — let one stand for s1[${i}] = '${s1[i]}' and move to (${i + 1}, ${j}, diff=${diff + 1}).`,
          at(i, j, diff),
        );
        res = bt(i + 1, j, diff + 1);
      }
    } else if (diff === 0 && i < m && j < n && isLower(s1[i]!) && isLower(s2[j]!)) {
      const same = s1[i] === s2[j];
      emit(
        'VISIT',
        `(${i},${j},${diff})`,
        same
          ? `Visit (${i}, ${j}, diff=0): both sides show a letter, and s1[${i}] = s2[${j}] = '${s1[i]}' match — move to (${i + 1}, ${j + 1}, diff=0).`
          : `Visit (${i}, ${j}, diff=0): both sides show a letter, but '${s1[i]}' ≠ '${s2[j]}' — the comparison fails, so res is false.`,
        at(i, j, diff),
        same ? undefined : 'bad',
      );
      res = same && bt(i + 1, j + 1, 0);
    } else {
      emit(
        'VISIT',
        `(${i},${j},${diff})`,
        `Visit (${i}, ${j}, diff=${diff}): no branch applies — ${diff > 0 ? 's2 is used up but s1 still has hidden letters' : diff < 0 ? 's1 is used up but s2 still has hidden letters' : 'one string is used up while the other is not'}. res stays false.`,
        at(i, j, diff),
        'bad',
      );
    }

    memo.set(key, res);
    if (res) grid[i]![j] = 1;
    else if (grid[i]![j] !== 1) grid[i]![j] = 0;

    emit(
      'STATE',
      `(${i},${j},${diff})=${res}`,
      `Store memo[(${i}, ${j}, ${diff})] = ${res} and return it${res ? ' — a consistent decoding exists from here' : ' — no decoding works from here'}.`,
      at(i, j, diff),
      res ? 'good' : undefined,
    );
    return res;
  };

  const answer = bt(0, 0, 0);
  emit(
    'DONE',
    answer ? 'true' : 'false',
    answer
      ? `The root state (0, 0, 0) is reachable: "${s1}" and "${s2}" can encode the same original string. Answer: true.`
      : `The root state (0, 0, 0) has no reachable solution: "${s1}" and "${s2}" cannot encode the same original string. Answer: false.`,
    { cur: [0, 0], diff: 0, answer: answer, done: true },
    answer ? 'good' : 'bad',
  );
  return frames;
}

function shownGrid(grid: readonly (readonly number[])[]) {
  return grid.map((row) => row.map((value) => (value === 1 ? '✓' : value === 0 ? '✗' : '·')));
}

function View({ frame, previousFrame }: PluginViewProps<OSEState>) {
  const s = frame.state;
  const cells = shownGrid(s.grid);
  const prev = useReplacedGrid(cells, previousFrame ? shownGrid(previousFrame.state.grid) : null);
  const story = s.done
    ? s.answer
      ? 'true'
      : 'false'
    : s.cur
      ? `(${s.cur[0]}, ${s.cur[1]}, ${s.diff})`
      : `"${s.s1}" ?= "${s.s2}"`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={dpPhase(frame.move.type, s.done)}
      story={story}
      meta={[
        { k: 'diff', v: s.diff == null ? '—' : String(s.diff) },
        { k: 'cell', v: s.cur ? `[${s.cur[0]},${s.cur[1]}]` : '—' },
        {
          k: 'same',
          v: s.answer === null ? '…' : s.answer ? 'true' : 'false',
          ...(s.done ? { tone: s.answer ? ('yes' as const) : ('no' as const) } : {}),
        },
      ]}
    >
      <DpTable
        cells={cells}
        rowHeads={['ε', ...s.s1.split('')]}
        colHeads={['ε', ...s.s2.split('')]}
        active={s.cur}
        prev={prev}
        done={s.done}
      />
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<OSEState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const ans = s.answer === null ? '…searching' : s.answer ? 'true' : 'false';
  return (
    <VizInspector>
      <VizStatRow k="s1" v={`"${s.s1}"`} />
      <VizStatRow k="s2" v={`"${s.s2}"`} />
      <VizStatRow k="state (i,j)" v={s.cur ? `(${s.cur[0]}, ${s.cur[1]})` : '—'} />
      <VizStatRow k="diff" v={s.diff ?? '—'} />
      <VizStatRow k="answer" v={ans} />
    </VizInspector>
  );
}

export const manifestId = 'imp-57-check-if-an-original-string-exists-given-two-enc';
export const title = 'Check if An Original String Exists Given Two Encoded Strings';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'l2t-leet', label: '"l2t" ?= "leet" (true)', value: { s1: 'l2t', s2: 'leet' } },
    { id: 'ab-a2', label: '"ab" ?= "a2" (false)', value: { s1: 'ab', s2: 'a2' } },
    {
      id: 'l123e-44',
      label: '"l123e" ?= "44" (true)',
      value: { s1: 'l123e', s2: '44' },
      hint: 'Expected true only because runs split: "l123e" read as l + 1 + 2 + 3 + e is 8 characters, and "44" read as 4 + 4 is 8 hidden letters, which can spell l, six letters and e.',
    },
    {
      id: 'a5b-c5b',
      label: '"a5b" ?= "c5b" (false)',
      value: { s1: 'a5b', s2: 'c5b' },
      hint: 'Expected false: both decode to 7 characters, but at diff = 0 the first letters a and c must match and do not.',
    },
  ] satisfies SampleInput<OSEInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as OSEState | undefined;
    const ok = s?.answer === true;
    return { ok, label: ok ? 'true' : 'false' };
  },
};
