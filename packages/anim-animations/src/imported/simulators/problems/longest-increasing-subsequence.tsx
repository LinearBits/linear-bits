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
import { Cell, Cells, DpCanvas, Hopper, Lane, Track, useReplacedValues } from './dp-canvas';

interface LISInput {
  nums: number[];
}

interface LISState {
  nums: number[];
  /** tails[k] = smallest last value of an increasing run of length k + 1. */
  tails: number[];
  /** Index in nums of the value x being placed, or null. */
  k: number | null;
  low: number | null;
  high: number | null;
  mid: number | null;
  /** Slot in tails just written (appended or overwritten), or null. */
  wrote: number | null;
  probes: number;
  done: boolean;
}

function record({ nums }: LISInput): Frame<LISState>[] {
  const tails: number[] = [];
  let k: number | null = null;
  let low: number | null = null;
  let high: number | null = null;
  let mid: number | null = null;
  let wrote: number | null = null;
  let probes = 0;
  let done = false;
  const { emit, frames } = createRecorder<LISState>(() => ({
    nums,
    tails: tails.slice(),
    k,
    low,
    high,
    mid,
    wrote,
    probes,
    done,
  }));

  emit(
    'INIT',
    `n=${nums.length}`,
    `tails starts empty. tails[k] will hold the smallest last value of any increasing run of length k + 1, so its length is the answer. Each value of [${nums.join(', ')}] is placed by binary search.`,
    {},
  );

  for (let index = 0; index < nums.length; index++) {
    const x = nums[index]!;
    k = index;
    wrote = null;
    low = 0;
    high = tails.length;
    mid = null;
    while (low < high) {
      mid = low + Math.floor((high - low) / 2);
      probes += 1;
      if (tails[mid]! < x) {
        const was = mid;
        low = mid + 1;
        emit(
          'PROBE',
          `tails[${was}] < ${x}`,
          `x = ${x}: tails[${was}] = ${tails[was]} < ${x}, so a run of length ${was + 1} can be extended — search right: low = mid + 1 = ${low}.`,
          {},
        );
      } else {
        const was = mid;
        high = mid;
        emit(
          'PROBE',
          `tails[${was}] ≥ ${x}`,
          `x = ${x}: tails[${was}] = ${tails[was]} ≥ ${x}, so slot ${was} or an earlier one is where x goes — search left: high = mid = ${high}.`,
          {},
        );
      }
    }
    mid = null;
    if (low === tails.length) {
      tails.push(x);
      wrote = low;
      emit(
        'APPEND',
        `append ${x}`,
        low === 0
          ? `x = ${x}: tails is empty, so low = 0 = len(tails). Append it: the first run, length 1.`
          : `x = ${x}: it is larger than every tail, so low = ${low} = len(tails). Append it: the longest run grows to length ${tails.length}.`,
        {},
      );
    } else {
      const old = tails[low]!;
      tails[low] = x;
      wrote = low;
      emit(
        'REPLACE',
        `tails[${low}]=${x}`,
        old === x
          ? `x = ${x}: tails[${low}] = ${old} is the first tail ≥ ${x} and already equals it, so overwriting changes nothing. Length stays ${tails.length}.`
          : `x = ${x}: tails[${low}] = ${old} is the first tail ≥ ${x}. Overwrite it with ${x}: a run of length ${low + 1} can now end on a smaller value. Length stays ${tails.length}.`,
        {},
      );
    }
  }

  k = null;
  low = null;
  high = null;
  wrote = null;
  done = true;
  emit(
    'DONE',
    `LIS = ${tails.length}`,
    `Every value is placed. len(tails) = ${tails.length}, the length of the longest strictly increasing subsequence, after ${probes} binary-search ${probes === 1 ? 'probe' : 'probes'}.`,
    {},
    'good',
  );
  return frames;
}

const TAILS_STEPS = [
  { id: 'search', label: 'Search' },
  { id: 'place', label: 'Place' },
  { id: 'done', label: 'Answer' },
] as const;

function shown(s: LISState) {
  return s.nums.map((_, index) => (index < s.tails.length ? s.tails[index]! : '·'));
}

function View({ frame, previousFrame }: PluginViewProps<LISState>) {
  const s = frame.state;
  const type = frame.move.type;
  const values = shown(s);
  const replaced = useReplacedValues(values, previousFrame ? shown(previousFrame.state) : null);
  const x = s.k !== null ? s.nums[s.k] : null;
  const step = s.done ? 2 : type === 'APPEND' || type === 'REPLACE' ? 1 : 0;
  const story = s.done
    ? `LIS = ${s.tails.length}`
    : type === 'APPEND'
      ? `append ${x}`
      : type === 'REPLACE' && s.wrote !== null
        ? `tails[${s.wrote}] = ${x}`
        : type === 'PROBE'
          ? `search [${s.low}, ${s.high})`
          : `[${s.nums.join(', ')}]`;
  return (
    <DpCanvas
      steps={TAILS_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'x', v: x == null ? '—' : String(x) },
        { k: 'probes', v: String(s.probes) },
        {
          k: 'LIS',
          v: s.done ? String(s.tails.length) : s.tails.length ? `${s.tails.length}…` : '…',
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <Lane label="nums">
        <Track n={s.nums.length}>
          <Cells n={s.nums.length}>
            {s.nums.map((value, index) => {
              const tone =
                s.k === index
                  ? 'is-now'
                  : s.k !== null && index < s.k
                    ? 'is-dim'
                    : s.done
                      ? 'is-dim'
                      : '';
              return <Cell key={index} i={index} value={value} tone={tone} indexOutside />;
            })}
          </Cells>
          <Hopper at={s.k} label="x" />
        </Track>
      </Lane>
      <Lane label="tails">
        <Track n={values.length}>
          <Cells n={values.length}>
            {values.map((value, index) => {
              const inRange = s.low !== null && s.high !== null && index >= s.low && index < s.high;
              const tone =
                s.done && index < s.tails.length
                  ? 'is-good'
                  : s.wrote === index
                    ? 'is-good'
                    : s.mid === index
                      ? 'is-now'
                      : value === '·'
                        ? 'is-dim'
                        : type === 'PROBE' && !inRange
                          ? 'is-dim'
                          : '';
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
          <Hopper
            at={type === 'PROBE' ? s.low : s.wrote}
            label={type === 'PROBE' ? 'low' : 'slot'}
            tone="good"
            side="left"
          />
        </Track>
      </Lane>
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<LISState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="x" v={s.k !== null ? s.nums[s.k] : '—'} />
      <VizStatRow k="tails" v={`[${s.tails.join(', ')}]`} />
      <VizStatRow k="low / high" v={s.low !== null ? `${s.low} / ${s.high}` : '—'} />
      <VizStatRow k="probes" v={s.probes} />
      <VizStatRow k="answer" v={s.done ? s.tails.length : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-66-longest-increasing-subsequence';
export const title = 'Longest Increasing Subsequence';

export const simulator: ProblemSimulator = {
  inputs: [
    {
      id: 'lis8',
      label: '[10, 9, 2, 5, 3, 7, 101, 18]',
      value: { nums: [10, 9, 2, 5, 3, 7, 101, 18] },
    },
    { id: 'lis6', label: '[0, 1, 0, 3, 2, 3]', value: { nums: [0, 1, 0, 3, 2, 3] } },
    {
      id: 'lis7s',
      label: '[7, 7, 7, 7, 7, 7, 7]',
      value: { nums: [7, 7, 7, 7, 7, 7, 7] },
      hint: 'Expected 1: the subsequence must be strictly increasing, so equal values never extend a chain; comparing with ≤ instead of < answers 7.',
    },
    {
      id: 'lis-drop',
      label: '[2, 2, 5, 3, 7, 1]',
      value: { nums: [2, 2, 5, 3, 7, 1] },
      hint: 'Expected 3 (2, 5, 7 or 2, 3, 7): the chain ending at the last value 1 has length 1, so the answer is the largest dp value, not dp[n − 1].',
    },
  ] satisfies SampleInput<LISInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = (frames[frames.length - 1]?.state as LISState) ?? null;
    const v = s ? s.tails.length : 0;
    return { ok: true, label: `LIS = ${v}` };
  },
};
