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
import {
  Cell,
  Cells,
  DP_STEPS,
  DpCanvas,
  Hopper,
  Track,
  dpPhase,
  useReplacedValues,
} from './dp-canvas';

interface StairsInput {
  n: number;
}

interface StairsState {
  n: number;
  dp: number[]; // dp[i] = ways to reach step i, as the rolling pair has produced it; -1 = not reached yet
  i: number | null; // step whose count `cur` now holds
  one: number | null; // i-1 (source carried as prev)
  two: number | null; // i-2 (source dropped after this step)
  prev: number | null; // the code's `prev` (ways to reach i-1)
  cur: number | null; // the code's `cur` (ways to reach i)
  done: boolean;
}

const EMPTY = -1;

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

function record({ n }: StairsInput): Frame<StairsState>[] {
  const dp = new Array<number>(n + 1).fill(EMPTY);
  const { emit, frames } = createRecorder<StairsState>(() => ({
    n: n,
    dp: dp.slice(),
    i: null,
    one: null,
    two: null,
    prev: null,
    cur: null,
    done: false,
  }));

  if (n <= 2) {
    emit(
      'INIT',
      `n=${n}`,
      `Check n ≤ 2 first: n = ${n}, so the answer is n itself — ${n === 1 ? 'one 1-step' : n === 2 ? 'two 1-steps or one 2-step' : 'nothing to climb'}. No loop is needed.`,
      { i: null, one: null, two: null },
    );
    if (n >= 0) dp[n] = n;
    emit(
      'DONE',
      `${n} ${plural(n, 'way', 'ways')}`,
      `Return n = ${n}: there ${plural(n, 'is', 'are')} ${n} distinct ${plural(n, 'way', 'ways')} to climb ${n} ${plural(n, 'step', 'steps')}.`,
      { i: n, one: null, two: null, cur: n, done: true },
      'good',
    );
    return frames;
  }

  emit(
    'INIT',
    `n=${n}`,
    `Check n ≤ 2 first: n = ${n} is bigger, so roll forward. Each step's count is the step below plus the step two below, so only the last two counts are kept.`,
    { i: null, one: null, two: null },
  );

  dp[1] = 1;
  dp[2] = 2;
  let prev = 1;
  let cur = 2;
  emit(
    'BASE',
    'prev=1 cur=2',
    `Seed the pair: prev = 1 way to reach step 1 (one 1-step), cur = 2 ways to reach step 2 (1+1 or 2).`,
    { i: 2, one: 1, two: null, prev, cur },
  );

  for (let i = 3; i <= n; i++) {
    const next = prev + cur;
    const lastPrev = prev;
    const lastCur = cur;
    prev = cur;
    cur = next;
    dp[i] = cur;
    emit(
      'FILL',
      `cur=${cur}`,
      `Step ${i} is reached from step ${i - 1} or step ${i - 2}: cur = ${lastCur} + ${lastPrev} = ${cur}, and prev slides up to ${prev}. The count for step ${i - 2} is no longer needed.`,
      { i: i, one: i - 1, two: i - 2, prev, cur },
    );
  }

  emit(
    'DONE',
    `${cur} ${plural(cur, 'way', 'ways')}`,
    `The loop ends at step ${n}. Return cur = ${cur}: there are ${cur} distinct ways to climb ${n} steps.`,
    { i: n, one: null, two: null, prev, cur, done: true },
    'good',
  );
  return frames;
}

function shown(dp: readonly number[]) {
  return dp.map((value) => (value === EMPTY ? '·' : value));
}

function View({ frame, previousFrame }: PluginViewProps<StairsState>) {
  const s = frame.state;
  const values = shown(s.dp);
  const replaced = useReplacedValues(values, previousFrame ? shown(previousFrame.state.dp) : null);
  const known = s.dp[s.n] !== EMPTY;
  const story = s.done
    ? `${s.dp[s.n]} ${plural(s.dp[s.n]!, 'way', 'ways')}`
    : s.one !== null && s.two !== null
      ? `cur = ${s.dp[s.one]} + ${s.dp[s.two]}`
      : s.cur !== null
        ? `prev = ${s.prev}, cur = ${s.cur}`
        : `n = ${s.n}`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={dpPhase(frame.move.type, s.done)}
      story={story}
      meta={[
        { k: 'n', v: String(s.n) },
        { k: 'step', v: s.i == null ? '—' : String(s.i) },
        { k: 'prev', v: s.prev == null ? '—' : String(s.prev) },
        { k: 'cur', v: s.cur == null ? '—' : String(s.cur) },
        {
          k: 'ways',
          v: known ? String(s.dp[s.n]) : '…',
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <Track n={s.dp.length}>
        <Cells n={s.dp.length}>
          {values.map((value, index) => {
            const tone =
              s.done && index === s.n
                ? 'is-good'
                : s.i === index
                  ? 'is-now'
                  : s.one === index || s.two === index
                    ? 'is-pick'
                    : 'is-dim';
            return (
              <Cell
                key={index}
                i={index}
                value={value}
                tone={tone}
                prev={replaced[index]}
                indexOutside
              />
            );
          })}
        </Cells>
        <Hopper at={s.i} label={s.done ? 'n' : 'cur'} />
        <Hopper at={s.done ? null : s.one} label="prev" tone="good" side="left" />
        <Hopper at={s.done ? null : s.two} label="i−2" tone="bad" side="right" />
      </Track>
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<StairsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cell = (i: number | null) =>
    i !== null && i >= 0 && i < s.dp.length ? (s.dp[i] === EMPTY ? '·' : s.dp[i]) : '—';
  const known = s.dp[s.n] !== EMPTY;
  return (
    <VizInspector>
      <VizStatRow k="n (steps)" v={s.n} />
      <VizStatRow k="i (step)" v={s.i ?? '—'} />
      <VizStatRow k="prev (ways to i−1)" v={s.prev ?? '—'} />
      <VizStatRow k="cur (ways to i)" v={s.cur ?? cell(s.i)} />
      <VizStatRow
        k="answer"
        v={known ? `${s.dp[s.n]} ${plural(s.dp[s.n]!, 'way', 'ways')}` : '…filling'}
      />
    </VizInspector>
  );
}

export const manifestId = 'imp-58-climbing-stairs';
export const title = 'Climbing Stairs';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'cs6', label: 'n = 6', value: { n: 6 } },
    { id: 'cs5', label: 'n = 5', value: { n: 5 } },
    {
      id: 'cs1',
      label: 'n = 1',
      value: { n: 1 },
      hint: 'Expected 1: a single stair has exactly one way up, one 1-step, so no sum is ever taken.',
    },
  ] satisfies SampleInput<StairsInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = (frames[frames.length - 1]?.state as StairsState) ?? null;
    const v = s ? s.dp[s.n] : 0;
    return { ok: true, label: `${v} ${plural(v, 'way', 'ways')}` };
  },
};
