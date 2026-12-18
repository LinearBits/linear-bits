import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import type { AlternativeSimulator } from '../types';
import { Choice, DpCanvas, DpTable, type DpCoord, useReplacedGrid } from '../problems/dp-canvas';

interface KnapInput {
  weights: number[];
  values: number[];
  capacity: number;
}

interface MemoState {
  weights: number[];
  values: number[];
  capacity: number;
  /** memo[idx][cap] for idx = 0..n (row n is the no-items-left base); -1 = not known yet. */
  memo: number[][];
  /** Open calls as [idx, cap], outermost first. */
  stack: [number, number][];
  cur: [number, number] | null;
  skip: number | null;
  take: number | null;
  calls: number;
  hits: number;
  answer: number | null;
}

const EMPTY = -1;
const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

function record({ weights, values, capacity }: KnapInput): Frame<MemoState>[] {
  const n = weights.length;
  const memo: number[][] = Array.from({ length: n + 1 }, () =>
    new Array<number>(capacity + 1).fill(EMPTY),
  );
  const stack: [number, number][] = [];
  let cur: [number, number] | null = null;
  let skip: number | null = null;
  let take: number | null = null;
  let calls = 0;
  let hits = 0;
  let answer: number | null = null;
  const { emit, frames } = createRecorder<MemoState>(() => ({
    weights,
    values,
    capacity,
    memo: memo.map((row) => row.slice()),
    stack: stack.map((call) => [call[0], call[1]] as [number, number]),
    cur,
    skip,
    take,
    calls,
    hits,
    answer,
  }));

  emit(
    'INIT',
    `${n} items, cap ${capacity}`,
    `Top-down: best(idx, cap) is the most value from items idx..${n - 1} with cap room left. Ask for best(0, ${capacity}); memo starts empty so each (idx, cap) pair is solved once.`,
    {},
  );

  const best = (idx: number, cap: number): number => {
    stack.push([idx, cap]);
    calls += 1;
    cur = [idx, cap];
    skip = null;
    take = null;
    if (idx === n) {
      memo[idx]![cap] = 0;
      emit(
        'BASE',
        `best(${idx},${cap})=0`,
        `best(${idx}, ${cap}): idx = ${n} means no items are left, so return 0.`,
        {},
      );
      stack.pop();
      return 0;
    }
    if (memo[idx]![cap] !== EMPTY) {
      hits += 1;
      emit(
        'HIT',
        `memo[${idx},${cap}]`,
        `best(${idx}, ${cap}) is already in memo: ${memo[idx]![cap]}. Return it without exploring item ${idx} again.`,
        {},
      );
      stack.pop();
      return memo[idx]![cap]!;
    }
    const w = weights[idx]!;
    const val = values[idx]!;
    emit(
      'SKIP',
      `skip item ${idx}`,
      `best(${idx}, ${cap}) is not in memo. First try skipping item ${idx} (weight ${w}, value ${val}): call best(${idx + 1}, ${cap}).`,
      {},
    );
    let result = best(idx + 1, cap);
    cur = [idx, cap];
    skip = result;
    take = null;
    if (w <= cap) {
      emit(
        'TAKE',
        `take item ${idx}`,
        `Back in best(${idx}, ${cap}): skipping gives ${result}. Item ${idx} (weight ${w}) fits in ${cap}, so also try taking it: ${val} + best(${idx + 1}, ${cap - w}).`,
        {},
      );
      const rest = best(idx + 1, cap - w);
      cur = [idx, cap];
      skip = result;
      take = val + rest;
      result = Math.max(result, take);
    }
    memo[idx]![cap] = result;
    emit(
      'STORE',
      `memo[${idx},${cap}]=${result}`,
      take === null
        ? `Back in best(${idx}, ${cap}): item ${idx} (weight ${w}) does not fit in ${cap}, so only skipping counts. memo[${idx},${cap}] = ${result}.`
        : `Back in best(${idx}, ${cap}): skip gives ${skip}, take gives ${val} + ${take - val} = ${take}. memo[${idx},${cap}] = max(${skip}, ${take}) = ${result}.`,
      {},
    );
    stack.pop();
    return result;
  };

  answer = best(0, capacity);
  cur = [0, capacity];
  skip = null;
  take = null;
  emit(
    'DONE',
    `value ${answer}`,
    `best(0, ${capacity}) returns ${answer}: the most value that fits in capacity ${capacity}, after ${calls} ${plural(calls, 'call', 'calls')} (${hits} memo ${plural(hits, 'hit', 'hits')}).`,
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
  const n = s.weights.length;
  const cells = shown(s.memo);
  const prev = useReplacedGrid(cells, previousFrame ? shown(previousFrame.state.memo) : null);
  const done = s.answer !== null;
  const idx = s.cur ? s.cur[0] : -1;
  const cap = s.cur ? s.cur[1] : -1;
  const w = idx >= 0 && idx < n ? s.weights[idx]! : null;
  const sources: DpCoord[] = [];
  if (!done && idx >= 0 && idx < n && (type === 'SKIP' || type === 'TAKE' || type === 'STORE')) {
    sources.push([idx + 1, cap]);
    if (w !== null && w <= cap && type !== 'SKIP') sources.push([idx + 1, cap - w]);
  }
  const step = done ? 2 : type === 'STORE' || type === 'HIT' || type === 'BASE' ? 1 : 0;
  const story = done
    ? `value ${s.answer}`
    : s.cur === null
      ? `best(0, ${s.capacity})`
      : type === 'STORE'
        ? `memo[${idx},${cap}] = ${s.memo[idx]![cap]}`
        : type === 'HIT'
          ? `memo[${idx},${cap}] hit`
          : `best(${idx}, ${cap})`;
  const memoCount = s.memo
    .slice(0, n)
    .reduce((sum, row) => sum + row.filter((v) => v !== EMPTY).length, 0);
  return (
    <DpCanvas
      steps={MEMO_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'calls', v: String(s.calls) },
        { k: 'memo', v: String(memoCount) },
        { k: 'hits', v: String(s.hits) },
        {
          k: 'value',
          v: done ? String(s.answer) : '…',
          ...(done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <DpTable
        cells={cells}
        rowHeads={[...s.weights.map((weight) => `w${weight}`), '∅']}
        colHeads={Array.from({ length: s.capacity + 1 }, (_, c) => c)}
        corner="idx\\cap"
        active={done ? [0, s.capacity] : s.cur}
        sources={sources}
        prev={prev}
        done={done}
      />
      <Choice
        options={[
          {
            id: 'skip',
            label: 'skip',
            value: s.skip == null ? '—' : String(s.skip),
            picked: s.skip !== null && (s.take === null || s.skip >= s.take) && type === 'STORE',
          },
          {
            id: 'take',
            label: 'take',
            value: s.take == null ? '—' : String(s.take),
            picked: s.take !== null && s.skip !== null && s.take > s.skip,
          },
        ]}
      />
      <div className="ac-chips" aria-label="call stack">
        <em>calls</em>
        {s.stack.length === 0 ? (
          <i>none open</i>
        ) : (
          s.stack.map((call, index) => (
            <i key={index} className={index === s.stack.length - 1 ? 'is-good' : undefined}>
              best({call[0]},{call[1]})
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
  return (
    <VizInspector>
      <VizStatRow k="call" v={s.cur ? `best(${s.cur[0]}, ${s.cur[1]})` : '—'} />
      <VizStatRow k="skip" v={s.skip ?? '—'} />
      <VizStatRow k="take" v={s.take ?? '—'} />
      <VizStatRow k="depth" v={s.stack.length} />
      <VizStatRow k="calls / hits" v={`${s.calls} / ${s.hits}`} />
      <VizStatRow k="answer" v={s.answer ?? '…'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-63-0-1-knapsack';
export const approachId = 'top-down-memoization';

export const simulator: AlternativeSimulator = {
  time: 'O(N·C)',
  space: 'O(N·C)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const v = (frames[frames.length - 1]?.state as MemoState | undefined)?.answer ?? 0;
    return { ok: true, label: `value ${v}` };
  },
};
