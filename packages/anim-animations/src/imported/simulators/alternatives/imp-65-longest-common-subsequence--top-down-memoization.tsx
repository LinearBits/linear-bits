import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import type { AlternativeSimulator } from '../types';
import { DpCanvas, DpTable, type DpCoord, useReplacedGrid } from '../problems/dp-canvas';

interface LCSInput {
  a: string;
  b: string;
}

interface MemoState {
  a: string;
  b: string;
  /** memo[i][j] = LCS of a[i:] and b[j:], for i = 0..m, j = 0..n (last row/column = empty suffix); -1 = unknown. */
  memo: number[][];
  stack: [number, number][];
  cur: [number, number] | null;
  calls: number;
  hits: number;
  answer: number | null;
}

const EMPTY = -1;
const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

function record({ a, b }: LCSInput): Frame<MemoState>[] {
  const m = a.length;
  const n = b.length;
  const memo: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(EMPTY),
  );
  const stack: [number, number][] = [];
  let cur: [number, number] | null = null;
  let calls = 0;
  let hits = 0;
  let answer: number | null = null;
  const { emit, frames } = createRecorder<MemoState>(() => ({
    a,
    b,
    memo: memo.map((row) => row.slice()),
    stack: stack.map((call) => [call[0], call[1]] as [number, number]),
    cur,
    calls,
    hits,
    answer,
  }));

  emit(
    'INIT',
    `"${a}" vs "${b}"`,
    `Top-down: lcs(i, j) is the LCS length of the suffixes a[i:] and b[j:]. Ask for lcs(0, 0); memo starts empty so each (i, j) pair is solved once.`,
    {},
  );

  const lcs = (i: number, j: number): number => {
    stack.push([i, j]);
    calls += 1;
    cur = [i, j];
    if (i === m || j === n) {
      memo[i]![j] = 0;
      emit(
        'BASE',
        `lcs(${i},${j})=0`,
        `lcs(${i}, ${j}): ${i === m ? `"${a}" is used up` : `"${b}" is used up`}, so nothing more can match. Return 0.`,
        {},
      );
      stack.pop();
      return 0;
    }
    if (memo[i]![j] !== EMPTY) {
      hits += 1;
      emit(
        'HIT',
        `memo[${i},${j}]`,
        `lcs(${i}, ${j}) is already in memo: ${memo[i]![j]}. Return it without recursing.`,
        {},
      );
      stack.pop();
      return memo[i]![j]!;
    }
    let result: number;
    if (a[i] === b[j]) {
      emit(
        'MATCH',
        `'${a[i]}' = '${b[j]}'`,
        `a[${i}] = '${a[i]}' equals b[${j}] = '${b[j]}': keep the pair and add 1 to lcs(${i + 1}, ${j + 1}). Call it.`,
        {},
      );
      const inner = lcs(i + 1, j + 1);
      result = 1 + inner;
      memo[i]![j] = result;
      cur = [i, j];
      emit(
        'STORE',
        `memo[${i},${j}]=${result}`,
        `Back in lcs(${i}, ${j}) after a match: 1 + lcs(${i + 1}, ${j + 1}) = 1 + ${inner} = ${result}. Store memo[${i},${j}] = ${result}.`,
        {},
      );
    } else {
      emit(
        'SPLIT',
        `'${a[i]}' ≠ '${b[j]}'`,
        `a[${i}] = '${a[i]}' differs from b[${j}] = '${b[j]}': drop one of them. Try lcs(${i + 1}, ${j}) (skip '${a[i]}') and then lcs(${i}, ${j + 1}) (skip '${b[j]}').`,
        {},
      );
      const down = lcs(i + 1, j);
      const right = lcs(i, j + 1);
      result = Math.max(down, right);
      memo[i]![j] = result;
      cur = [i, j];
      emit(
        'STORE',
        `memo[${i},${j}]=${result}`,
        `Back in lcs(${i}, ${j}) after a mismatch: max(lcs(${i + 1}, ${j}) = ${down}, lcs(${i}, ${j + 1}) = ${right}) = ${result}. Store memo[${i},${j}] = ${result}.`,
        {},
      );
    }
    stack.pop();
    return result;
  };

  answer = lcs(0, 0);
  cur = [0, 0];
  emit(
    'DONE',
    `LCS = ${answer}`,
    `lcs(0, 0) returns ${answer}: the longest common subsequence of "${a}" and "${b}" has length ${answer}, after ${calls} ${plural(calls, 'call', 'calls')} (${hits} memo ${plural(hits, 'hit', 'hits')}).`,
    {},
    'good',
  );
  return frames;
}

function shown(memo: readonly (readonly number[])[]) {
  return memo.map((row) => row.map((value) => (value === EMPTY ? '·' : value)));
}

const MEMO_STEPS = [
  { id: 'ask', label: 'Ask' },
  { id: 'unwind', label: 'Unwind' },
  { id: 'done', label: 'Answer' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<MemoState>) {
  const s = frame.state;
  const type = frame.move.type;
  const m = s.a.length;
  const n = s.b.length;
  const cells = shown(s.memo);
  const prev = useReplacedGrid(cells, previousFrame ? shown(previousFrame.state.memo) : null);
  const done = s.answer !== null;
  const i = s.cur ? s.cur[0] : -1;
  const j = s.cur ? s.cur[1] : -1;
  const match = i >= 0 && i < m && j >= 0 && j < n && s.a[i] === s.b[j];
  const sources: DpCoord[] =
    done || i < 0 || i >= m || j >= n || (type !== 'MATCH' && type !== 'SPLIT' && type !== 'STORE')
      ? []
      : match
        ? [[i + 1, j + 1]]
        : [
            [i + 1, j],
            [i, j + 1],
          ];
  const step = done ? 2 : type === 'STORE' || type === 'HIT' || type === 'BASE' ? 1 : 0;
  const story = done
    ? `LCS = ${s.answer}`
    : s.cur === null
      ? `lcs(0, 0)`
      : type === 'STORE'
        ? `memo[${i},${j}] = ${s.memo[i]![j]}`
        : type === 'HIT'
          ? `memo[${i},${j}] hit`
          : `lcs(${i}, ${j})`;
  return (
    <DpCanvas
      steps={MEMO_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'calls', v: String(s.calls) },
        { k: 'hits', v: String(s.hits) },
        { k: 'depth', v: String(s.stack.length) },
        {
          k: 'LCS',
          v: done ? String(s.answer) : '…',
          ...(done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <DpTable
        cells={cells}
        rowHeads={[...s.a.split(''), 'ε']}
        colHeads={[...s.b.split(''), 'ε']}
        active={s.cur}
        sources={sources}
        prev={prev}
        done={done}
      />
      <div className="ac-chips" aria-label="call stack">
        <em>calls</em>
        {s.stack.length === 0 ? (
          <i>none open</i>
        ) : (
          s.stack.map((call, index) => (
            <i key={index} className={index === s.stack.length - 1 ? 'is-good' : undefined}>
              lcs({call[0]},{call[1]})
            </i>
          ))
        )}
      </div>
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<MemoState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const i = s.cur ? s.cur[0] : -1;
  const j = s.cur ? s.cur[1] : -1;
  return (
    <VizInspector>
      <VizStatRow k="call" v={s.cur ? `lcs(${i}, ${j})` : '—'} />
      <VizStatRow k="suffixes" v={s.cur ? `"${s.a.slice(i)}" / "${s.b.slice(j)}"` : '—'} />
      <VizStatRow k="depth" v={s.stack.length} />
      <VizStatRow k="calls / hits" v={`${s.calls} / ${s.hits}`} />
      <VizStatRow k="answer" v={s.answer ?? '…'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-65-longest-common-subsequence';
export const approachId = 'top-down-memoization';

export const simulator: AlternativeSimulator = {
  time: 'O(M·N)',
  space: 'O(M·N)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const v = (frames[frames.length - 1]?.state as MemoState | undefined)?.answer ?? 0;
    return { ok: true, label: `LCS = ${v}` };
  },
};
