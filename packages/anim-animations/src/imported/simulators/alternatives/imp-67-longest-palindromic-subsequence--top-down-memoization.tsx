import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import type { AlternativeSimulator } from '../types';
import { DpCanvas, DpTable, type DpCoord, useReplacedGrid } from '../problems/dp-canvas';

interface LPSInput {
  s: string;
}

interface MemoState {
  s: string;
  /** memo[i][j] for i < j; -1 = not solved yet. Single characters (i == j) are never stored. */
  memo: number[][];
  stack: [number, number][];
  cur: [number, number] | null;
  calls: number;
  hits: number;
  answer: number | null;
}

const EMPTY = -1;
const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

function record({ s }: LPSInput): Frame<MemoState>[] {
  const n = s.length;
  const memo: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(EMPTY));
  const stack: [number, number][] = [];
  let cur: [number, number] | null = null;
  let calls = 0;
  let hits = 0;
  let answer: number | null = null;
  const { emit, frames } = createRecorder<MemoState>(() => ({
    s,
    memo: memo.map((row) => row.slice()),
    stack: stack.map((call) => [call[0], call[1]] as [number, number]),
    cur,
    calls,
    hits,
    answer,
  }));

  emit(
    'INIT',
    `s="${s}"`,
    `Top-down: lps(i, j) is the longest palindromic subsequence inside s[i..j]. Ask for lps(0, ${n - 1}); memo starts empty so each span is solved once.`,
    {},
  );

  const lps = (i: number, j: number): number => {
    stack.push([i, j]);
    calls += 1;
    cur = [i, j];
    if (i > j) {
      emit(
        'EMPTY',
        `lps(${i},${j})=0`,
        `lps(${i}, ${j}): i > j, the span is empty — the two ends just wrapped an empty middle. Return 0.`,
        {},
      );
      stack.pop();
      return 0;
    }
    if (i === j) {
      emit(
        'SINGLE',
        `lps(${i},${j})=1`,
        `lps(${i}, ${j}): one character "${s[i]}" is a palindrome by itself. Return 1.`,
        {},
      );
      stack.pop();
      return 1;
    }
    if (memo[i]![j] !== EMPTY) {
      hits += 1;
      emit(
        'HIT',
        `memo[${i},${j}]`,
        `lps(${i}, ${j}) for "${s.slice(i, j + 1)}" is already in memo: ${memo[i]![j]}. Return it without recursing.`,
        {},
      );
      stack.pop();
      return memo[i]![j]!;
    }
    let result: number;
    if (s[i] === s[j]) {
      emit(
        'MATCH',
        `"${s[i]}" = "${s[j]}"`,
        `s[${i}] = "${s[i]}" matches s[${j}] = "${s[j]}": both ends join the palindrome, so the answer is 2 + lps(${i + 1}, ${j - 1}). Call it.`,
        {},
      );
      const inner = lps(i + 1, j - 1);
      result = 2 + inner;
      memo[i]![j] = result;
      cur = [i, j];
      emit(
        'STORE',
        `memo[${i},${j}]=${result}`,
        `Back in lps(${i}, ${j}) after a match: 2 + lps(${i + 1}, ${j - 1}) = 2 + ${inner} = ${result}. Store memo[${i},${j}] = ${result}.`,
        {},
      );
    } else {
      emit(
        'SPLIT',
        `"${s[i]}" ≠ "${s[j]}"`,
        `s[${i}] = "${s[i]}" ≠ s[${j}] = "${s[j]}": one end must go. Try lps(${i + 1}, ${j}) (drop the left end), then lps(${i}, ${j - 1}) (drop the right end).`,
        {},
      );
      const dropLeft = lps(i + 1, j);
      const dropRight = lps(i, j - 1);
      result = Math.max(dropLeft, dropRight);
      memo[i]![j] = result;
      cur = [i, j];
      emit(
        'STORE',
        `memo[${i},${j}]=${result}`,
        `Back in lps(${i}, ${j}) after a mismatch: max(lps(${i + 1}, ${j}) = ${dropLeft}, lps(${i}, ${j - 1}) = ${dropRight}) = ${result}. Store memo[${i},${j}] = ${result}.`,
        {},
      );
    }
    stack.pop();
    return result;
  };

  answer = lps(0, n - 1);
  cur = n > 0 ? [0, n - 1] : null;
  emit(
    'DONE',
    `LPS = ${answer}`,
    `lps(0, ${n - 1}) returns ${answer}: the longest palindromic subsequence of "${s}" has length ${answer}, after ${calls} ${plural(calls, 'call', 'calls')} (${hits} memo ${plural(hits, 'hit', 'hits')}).`,
    {},
    'good',
  );
  return frames;
}

function shown(memo: readonly (readonly number[])[]) {
  return memo.map((row, i) => row.map((value, j) => (i === j ? 1 : value === EMPTY ? '·' : value)));
}

const MEMO_STEPS = [
  { id: 'ask', label: 'Ask' },
  { id: 'unwind', label: 'Unwind' },
  { id: 'done', label: 'Answer' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<MemoState>) {
  const st = frame.state;
  const type = frame.move.type;
  const cells = shown(st.memo);
  const prev = useReplacedGrid(cells, previousFrame ? shown(previousFrame.state.memo) : null);
  const done = st.answer !== null;
  const i = st.cur ? st.cur[0] : -1;
  const j = st.cur ? st.cur[1] : -1;
  const match = i >= 0 && i < j && st.s[i] === st.s[j];
  const sources: DpCoord[] =
    done || i < 0 || i >= j || (type !== 'MATCH' && type !== 'SPLIT' && type !== 'STORE')
      ? []
      : match
        ? i + 1 <= j - 1
          ? [[i + 1, j - 1]]
          : []
        : [
            [i + 1, j],
            [i, j - 1],
          ];
  const step = done
    ? 2
    : type === 'STORE' || type === 'HIT' || type === 'EMPTY' || type === 'SINGLE'
      ? 1
      : 0;
  const story = done
    ? `LPS = ${st.answer}`
    : st.cur === null
      ? `lps(0, ${st.s.length - 1})`
      : type === 'STORE'
        ? `memo[${i},${j}] = ${st.memo[i]![j]}`
        : type === 'HIT'
          ? `memo[${i},${j}] hit`
          : `lps(${i}, ${j})`;
  return (
    <DpCanvas
      steps={MEMO_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'span', v: i >= 0 && i <= j ? `"${st.s.slice(i, j + 1)}"` : i > j ? 'empty' : '—' },
        { k: 'calls', v: String(st.calls) },
        { k: 'hits', v: String(st.hits) },
        {
          k: 'LPS',
          v: done ? String(st.answer) : '…',
          ...(done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <DpTable
        cells={cells}
        rowHeads={st.s.split('')}
        colHeads={st.s.split('')}
        active={st.cur}
        sources={sources}
        prev={prev}
        done={done}
      />
      <div className="ac-chips" aria-label="call stack">
        <em>calls</em>
        {st.stack.length === 0 ? (
          <i>none open</i>
        ) : (
          st.stack.map((call, index) => (
            <i key={index} className={index === st.stack.length - 1 ? 'is-good' : undefined}>
              lps({call[0]},{call[1]})
            </i>
          ))
        )}
      </div>
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<MemoState>) {
  if (!frame) return <VizEmpty />;
  const st = frame.state;
  const i = st.cur ? st.cur[0] : -1;
  const j = st.cur ? st.cur[1] : -1;
  return (
    <VizInspector>
      <VizStatRow k="call" v={st.cur ? `lps(${i}, ${j})` : '—'} />
      <VizStatRow k="span" v={st.cur && i <= j ? `"${st.s.slice(i, j + 1)}"` : '—'} />
      <VizStatRow k="depth" v={st.stack.length} />
      <VizStatRow k="calls / hits" v={`${st.calls} / ${st.hits}`} />
      <VizStatRow k="answer" v={st.answer ?? '…'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-67-longest-palindromic-subsequence';
export const approachId = 'top-down-memoization';

export const simulator: AlternativeSimulator = {
  time: 'O(N²)',
  space: 'O(N²)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const v = (frames[frames.length - 1]?.state as MemoState | undefined)?.answer ?? 0;
    return { ok: true, label: `LPS = ${v}` };
  },
};
