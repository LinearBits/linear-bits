import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas, Cell, Cells, Hopper, Track } from '../problems/array-canvas';
import type { AlternativeSimulator } from '../types';

interface MaxSumKInput {
  nums: number[];
  k: number;
}

interface WindowsState {
  nums: number[];
  k: number;
  start: number | null;
  /** Index being added into the window sum on this frame. */
  index: number | null;
  sum: number | null;
  best: number;
  bestRange: [number, number] | null;
  /** Additions done so far — a sliding window would do about one per step. */
  adds: number;
  done: boolean;
}

const fmt = (v: number) => (v < 0 ? `(${v})` : String(v));

function record({ nums, k }: MaxSumKInput): Frame<WindowsState>[] {
  const n = nums.length;
  let best = 0;
  let bestRange: [number, number] | null = null;
  let adds = 0;
  const { emit, frames } = createPrepRecorder<WindowsState>(() => ({
    nums,
    k,
    start: null,
    index: null,
    sum: null,
    best,
    bestRange,
    adds,
    done: false,
  }));

  if (n < k) {
    emit(
      'INIT',
      `k=${k}`,
      `Brute force over every window of size ${k}. First guard: the array has ${n} elements, fewer than k = ${k}.`,
      {},
    );
    emit(
      'DONE',
      'too short',
      `The array has only ${n} elements, fewer than k = ${k}, so no window of size ${k} exists. Return 0.`,
      { done: true },
      'bad',
    );
    return frames;
  }

  const windows = n - k + 1;
  emit(
    'INIT',
    'best=0',
    `Brute force: re-add all ${k} elements of every window from scratch. Start best at 0; the first window will overwrite it. ${windows} window${windows === 1 ? '' : 's'} × ${k} = ${windows * k} additions.`,
    {},
  );

  for (let start = 0; start + k <= n; start++) {
    let sum = 0;
    emit(
      'WINDOW',
      `start=${start}`,
      `Window [${start}..${start + k - 1}]: reset sum to 0 and add its ${k} elements one by one${start > 0 && k > 1 ? `, even though ${k - 1} of them were just added for the previous window` : ''}.`,
      { start, sum },
    );
    for (let index = start; index < start + k; index++) {
      const before = sum;
      sum += nums[index]!;
      adds += 1;
      emit(
        'ADD',
        `sum=${sum}`,
        `sum = ${before} + ${fmt(nums[index]!)} = ${sum} (nums[${index}]).${index === start + k - 1 ? ` That is the full window [${start}..${index}].` : ''}`,
        { start, index, sum },
      );
    }
    if (start === 0 || sum > best) {
      const prev = best;
      best = sum;
      bestRange = [start, start + k - 1];
      emit(
        'BEST',
        `best=${best}`,
        start === 0
          ? `start == 0, so the first window sets best = ${sum} whatever its sign — the starting 0 is not a real window sum.`
          : `Window [${start}..${start + k - 1}] sums to ${sum}, more than best = ${prev}. Set best = ${best}.`,
        { start, sum },
        'good',
      );
    } else {
      emit(
        'KEEP',
        `best=${best}`,
        `Window [${start}..${start + k - 1}] sums to ${sum}, not more than best = ${best}. Keep best.`,
        { start, sum },
      );
    }
  }

  const [lo, hi] = bestRange!;
  emit(
    'DONE',
    `${best}`,
    `${windows === 1 ? 'The only window is' : `All ${windows} windows are`} summed with ${adds} additions. The maximum is ${best}, from window [${lo}..${hi}]. Return ${best}.`,
    { done: true, start: lo, sum: best },
    'good',
  );

  return frames;
}

const STEPS = [
  { id: 'window', label: 'Window' },
  { id: 'add', label: 'Add' },
  { id: 'best', label: 'Best' },
] as const;

function View({ frame }: PluginViewProps<WindowsState>) {
  const s = frame.state;
  const step = s.done ? 2 : s.index !== null ? 1 : 0;
  const lo = s.start;
  const hi = s.start === null ? null : s.start + s.k - 1;
  const story = s.done
    ? `max ${s.best}`
    : lo === null
      ? `window ${s.k}`
      : `[${lo}..${hi}] = ${s.sum}`;
  return (
    <ArrayCanvas
      steps={STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'k', v: String(s.k) },
        { k: 'sum', v: s.sum == null ? '—' : String(s.sum) },
        {
          k: 'best',
          v: s.bestRange ? String(s.best) : '—',
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
        { k: 'adds', v: String(s.adds) },
      ]}
    >
      <Track n={s.nums.length}>
        <Cells n={s.nums.length}>
          {s.nums.map((value, index) => {
            const inside = lo !== null && hi !== null && index >= lo && index <= hi;
            const best =
              s.done && s.bestRange && index >= s.bestRange[0] && index <= s.bestRange[1];
            // Already added into this window's sum.
            const added = inside && s.index !== null && index < s.index;
            const tone = best
              ? 'is-good'
              : s.done
                ? 'is-dim'
                : index === s.index
                  ? 'is-now'
                  : added || inside
                    ? 'is-window'
                    : 'is-dim';
            return <Cell key={index} i={index} value={value} tone={tone} />;
          })}
        </Cells>
        <Hopper at={lo} label="lo" side="left" />
        <Hopper at={hi} label="hi" tone="good" side="right" />
      </Track>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<WindowsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="k (window)" v={s.k} />
      <VizStatRow k="start" v={s.start ?? '—'} />
      <VizStatRow k="index" v={s.index !== null ? `nums[${s.index}]=${s.nums[s.index]!}` : '—'} />
      <VizStatRow k="window sum" v={s.sum ?? '—'} />
      <VizStatRow k="best" v={s.best} />
      <VizStatRow
        k="best window"
        v={s.bestRange ? `[${s.bestRange[0]}..${s.bestRange[1]}]` : '—'}
      />
      <VizStatRow k="additions" v={s.adds} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-max-sum-of-subarray-size-k';
export const approachId = 'brute-force-windows';

export const simulator: AlternativeSimulator = {
  time: 'O((n−k+1)·k)',
  space: 'O(1)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as WindowsState | undefined;
    if (!s) return { ok: false, label: 'no result' };
    return { ok: true, label: `max sum = ${s.best}` };
  },
};
