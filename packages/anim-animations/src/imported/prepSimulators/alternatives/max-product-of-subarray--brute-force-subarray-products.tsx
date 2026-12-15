import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas, Cell, Cells, Hopper, Track } from '../problems/array-canvas';
import type { AlternativeSimulator } from '../types';

interface MaxProductInput {
  nums: number[];
}

interface RunsState {
  nums: number[];
  start: number | null;
  end: number | null;
  /** Running product of nums[start..end]. */
  product: number | null;
  best: number;
  bestRange: [number, number] | null;
  /** Multiplications done so far — the repeated work Kadane's max/min avoids. */
  mults: number;
  bestUpdated: boolean;
  done: boolean;
}

const fmt = (v: number) => (v < 0 ? `(${v})` : String(v));

function record({ nums }: MaxProductInput): Frame<RunsState>[] {
  const n = nums.length;
  let best = nums[0]!;
  let bestRange: [number, number] | null = [0, 0];
  let mults = 0;
  const { emit, frames } = createPrepRecorder<RunsState>(() => ({
    nums,
    start: null,
    end: null,
    product: null,
    best,
    bestRange,
    mults,
    bestUpdated: false,
    done: false,
  }));

  emit(
    'INIT',
    `best=${best}`,
    `Brute force: start a run at every index and extend it to every later index, multiplying as we go. Seed best with nums[0] = ${nums[0]}, a real one-element subarray. ${n} starts → ${(n * (n + 1)) / 2} subarrays.`,
    {},
  );

  for (let start = 0; start < n; start++) {
    let product = 1;
    emit(
      'START',
      `start=${start}`,
      `New run at start = ${start}: reset product to 1, the empty product, so the first multiply gives just nums[${start}].`,
      { start, product },
    );
    for (let end = start; end < n; end++) {
      const before = product;
      product *= nums[end]!;
      mults += 1;
      const span = `nums[${start}..${end}]`;
      if (product > best) {
        const prev = best;
        best = product;
        bestRange = [start, end];
        emit(
          'BEST',
          `best=${best}`,
          `product = ${before} × ${fmt(nums[end]!)} = ${product} for ${span}, more than best = ${prev}. Set best = ${best}.`,
          { start, end, product, bestUpdated: true },
          'good',
        );
      } else {
        emit(
          'MUL',
          `p=${product}`,
          `product = ${before} × ${fmt(nums[end]!)} = ${product} for ${span}${nums[end] === 0 && before !== 0 && end + 1 < n ? ', and every longer run from here stays 0' : ''}. Not more than best = ${best}; ${end + 1 < n ? `extend to index ${end + 1}` : 'this run has reached the end'}.`,
          { start, end, product },
        );
      }
    }
  }

  const [lo, hi] = bestRange!;
  emit(
    'DONE',
    `${best}`,
    `All ${mults} subarray products are checked. The largest is ${best}, from nums[${lo}..${hi}]. Return ${best}.`,
    { done: true },
    'good',
  );

  return frames;
}

const STEPS = [
  { id: 'start', label: 'Start' },
  { id: 'extend', label: 'Extend' },
  { id: 'best', label: 'Best' },
] as const;

function View({ frame }: PluginViewProps<RunsState>) {
  const s = frame.state;
  const step = s.done ? 2 : s.end !== null ? 1 : 0;
  const story = s.done
    ? `product ${s.best}`
    : s.start === null
      ? `best ${s.best}`
      : s.end === null
        ? `start ${s.start} · product 1`
        : `[${s.start}..${s.end}] = ${s.product}`;
  return (
    <ArrayCanvas
      steps={STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'product', v: s.product == null ? '—' : String(s.product) },
        {
          k: 'best',
          v: String(s.best),
          ...(s.done || s.bestUpdated ? { tone: 'yes' as const } : {}),
        },
        { k: 'range', v: s.bestRange ? `${s.bestRange[0]}..${s.bestRange[1]}` : '—' },
        { k: 'mults', v: String(s.mults) },
      ]}
    >
      <Track n={s.nums.length}>
        <Cells n={s.nums.length}>
          {s.nums.map((value, index) => {
            const answer =
              s.done && s.bestRange && index >= s.bestRange[0] && index <= s.bestRange[1];
            const inRun = s.start !== null && s.end !== null && index >= s.start && index < s.end;
            const tone = answer
              ? 'is-good'
              : s.done
                ? 'is-dim'
                : index === s.end
                  ? s.bestUpdated
                    ? 'is-good'
                    : 'is-now'
                  : inRun
                    ? 'is-window'
                    : s.start !== null && index < s.start
                      ? 'is-dim'
                      : '';
            return <Cell key={index} i={index} value={value} tone={tone} />;
          })}
        </Cells>
        <Hopper at={s.done ? (s.bestRange?.[0] ?? null) : s.start} label="start" side="left" />
        <Hopper
          at={s.done ? (s.bestRange?.[1] ?? null) : s.end}
          label="end"
          tone="good"
          side="right"
        />
      </Track>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<RunsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="start" v={s.start ?? '—'} />
      <VizStatRow k="end" v={s.end ?? '—'} />
      <VizStatRow k="nums[end]" v={s.end !== null ? s.nums[s.end]! : '—'} />
      <VizStatRow k="product" v={s.product ?? '—'} />
      <VizStatRow k="best" v={s.best} />
      <VizStatRow k="best run" v={s.bestRange ? `[${s.bestRange[0]}..${s.bestRange[1]}]` : '—'} />
      <VizStatRow k="multiplications" v={s.mults} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-max-product-of-subarray';
export const approachId = 'brute-force-subarray-products';

export const simulator: AlternativeSimulator = {
  time: 'O(n²)',
  space: 'O(1)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as RunsState | undefined;
    return s ? { ok: true, label: `${s.best}` } : { ok: false, label: '—' };
  },
};
