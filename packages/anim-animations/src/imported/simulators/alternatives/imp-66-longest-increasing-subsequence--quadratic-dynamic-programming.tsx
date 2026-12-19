import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import type { AlternativeSimulator } from '../types';
import {
  Cell,
  Cells,
  DP_STEPS,
  DpCanvas,
  Hopper,
  Lane,
  Track,
  dpPhase,
  useReplacedValues,
} from '../problems/dp-canvas';

interface LISInput {
  nums: number[];
}

interface QuadState {
  nums: number[];
  /** dp[i] = longest strictly increasing run ending at i; 0 = not allocated yet. */
  dp: number[];
  i: number | null;
  j: number | null;
  res: number;
  checks: number;
  /** Outcome of the j comparison on this frame. */
  verdict: 'extend' | 'larger' | 'nogain' | null;
  done: boolean;
}

function record({ nums }: LISInput): Frame<QuadState>[] {
  const n = nums.length;
  let dp = new Array<number>(n).fill(0);
  let i: number | null = null;
  let j: number | null = null;
  let res = 0;
  let checks = 0;
  let verdict: QuadState['verdict'] = null;
  let done = false;
  const { emit, frames } = createRecorder<QuadState>(() => ({
    nums,
    dp: dp.slice(),
    i,
    j,
    res,
    checks,
    verdict,
    done,
  }));

  emit(
    'INIT',
    `n=${n}`,
    `dp[i] = the longest strictly increasing run that ends at index i. Allocate dp for ${n} values; for each i, look back at every earlier j.`,
    {},
  );
  if (n === 0) {
    done = true;
    emit('DONE', 'LIS = 0', 'nums is empty, so return 0.', {}, 'good');
    return frames;
  }

  res = 1;
  dp = dp.map(() => 1);
  emit(
    'ONES',
    'dp = 1…1',
    `Every value alone is a run of length 1, so set every dp[i] = 1, and res = 1.`,
    {},
  );

  for (let cur = 1; cur < n; cur++) {
    i = cur;
    for (let prev = 0; prev < cur; prev++) {
      j = prev;
      checks += 1;
      const a = nums[prev]!;
      const b = nums[cur]!;
      if (a < b && dp[prev]! + 1 > dp[cur]!) {
        dp[cur] = dp[prev]! + 1;
        verdict = 'extend';
        emit(
          'EXTEND',
          `dp[${cur}]=${dp[cur]}`,
          `nums[${prev}] = ${a} < nums[${cur}] = ${b}, and dp[${prev}] + 1 = ${dp[cur]} beats the old dp[${cur}], so ${b} extends that run: dp[${cur}] = ${dp[cur]}.`,
          {},
        );
      } else if (a < b) {
        verdict = 'nogain';
        emit(
          'NOGAIN',
          `dp[${prev}]+1 ≤ dp[${cur}]`,
          `nums[${prev}] = ${a} < ${b}, but dp[${prev}] + 1 = ${dp[prev]! + 1} is not more than dp[${cur}] = ${dp[cur]}, so dp[${cur}] stays ${dp[cur]}.`,
          {},
        );
      } else {
        verdict = 'larger';
        emit(
          'SKIP',
          `${a} ≥ ${b}`,
          `nums[${prev}] = ${a} is not smaller than nums[${cur}] = ${b}${a === b ? ' (equal values never extend a strictly increasing run)' : ''}, so ${b} cannot follow it. dp[${cur}] stays ${dp[cur]}.`,
          {},
        );
      }
    }
    j = null;
    verdict = null;
    if (dp[cur]! > res) {
      res = dp[cur]!;
      emit(
        'BEST',
        `res=${res}`,
        `${cur === 1 ? 'The one earlier value' : `All ${cur} earlier values`} checked: dp[${cur}] = ${dp[cur]} is a new best, so res = ${res}.`,
        {},
      );
    } else {
      emit(
        'BEST',
        `res=${res}`,
        `${cur === 1 ? 'The one earlier value' : `All ${cur} earlier values`} checked: dp[${cur}] = ${dp[cur]} does not beat res = ${res}, so res stays.`,
        {},
      );
    }
  }

  i = null;
  done = true;
  emit(
    'DONE',
    `LIS = ${res}`,
    `Return res = ${res}, the longest strictly increasing subsequence, after ${checks} pair ${checks === 1 ? 'check' : 'checks'} — the quadratic cost of looking back at every earlier value.`,
    {},
    'good',
  );
  return frames;
}

function shown(dp: readonly number[]) {
  return dp.map((value) => (value === 0 ? '·' : value));
}

function View({ frame, previousFrame }: PluginViewProps<QuadState>) {
  const s = frame.state;
  const type = frame.move.type;
  const values = shown(s.dp);
  const replaced = useReplacedValues(values, previousFrame ? shown(previousFrame.state.dp) : null);
  const jTone = s.verdict === 'extend' ? 'is-good' : s.verdict === 'larger' ? 'is-bad' : 'is-pick';
  const story = s.done
    ? `LIS = ${s.res}`
    : s.i !== null && s.j !== null
      ? s.verdict === 'extend'
        ? `dp[${s.i}] = dp[${s.j}] + 1`
        : `nums[${s.j}] vs nums[${s.i}]`
      : s.i !== null
        ? `dp[${s.i}] = ${s.dp[s.i]}`
        : type === 'ONES'
          ? 'dp = 1…1'
          : `[${s.nums.join(', ')}]`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={type === 'ONES' ? 0 : dpPhase(type, s.done)}
      story={story}
      meta={[
        { k: 'i', v: s.i == null ? '—' : String(s.i) },
        { k: 'j', v: s.j == null ? '—' : String(s.j) },
        { k: 'checks', v: String(s.checks) },
        {
          k: 'LIS',
          v: s.res ? String(s.res) : '…',
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <Lane label="nums">
        <Track n={s.nums.length}>
          <Cells n={s.nums.length}>
            {s.nums.map((value, index) => {
              const tone = s.i === index ? 'is-now' : s.j === index ? jTone : '';
              return <Cell key={index} i={index} value={value} tone={tone} indexOutside />;
            })}
          </Cells>
          <Hopper at={s.i} label="i" />
          <Hopper at={s.j} label="j" tone={s.verdict === 'larger' ? 'bad' : 'good'} side="left" />
        </Track>
      </Lane>
      <Lane label="dp">
        <Track n={s.dp.length}>
          <Cells n={s.dp.length}>
            {values.map((value, index) => {
              const tone =
                s.done && s.dp[index] === s.res
                  ? 'is-good'
                  : s.i === index
                    ? 'is-now'
                    : s.j === index
                      ? jTone
                      : value === '·'
                        ? 'is-dim'
                        : s.i !== null && index > s.i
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
        </Track>
      </Lane>
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<QuadState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="j" v={s.j ?? '—'} />
      <VizStatRow k="dp[i]" v={s.i !== null ? s.dp[s.i] : '—'} />
      <VizStatRow k="dp[j]" v={s.j !== null ? s.dp[s.j] : '—'} />
      <VizStatRow k="pair checks" v={s.checks} />
      <VizStatRow k="res" v={s.res} />
    </VizInspector>
  );
}

export const manifestId = 'imp-66-longest-increasing-subsequence';
export const approachId = 'quadratic-dynamic-programming';

export const simulator: AlternativeSimulator = {
  time: 'O(N²)',
  space: 'O(N)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const v = (frames[frames.length - 1]?.state as QuadState | undefined)?.res ?? 0;
    return { ok: true, label: `LIS = ${v}` };
  },
};
