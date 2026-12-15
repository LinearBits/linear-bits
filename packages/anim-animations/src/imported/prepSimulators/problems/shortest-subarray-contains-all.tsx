import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { createPrepRecorder } from '@linear-anim/runtime';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  VizStatRow,
  VizInspector,
  VizEmpty,
  vizText,
} from '@linear-anim/runtime';
import { cn } from '@linear-anim/runtime';

interface ShortestInput {
  nums: number[];
  target: number;
}

interface ShortestState {
  nums: number[];
  target: number;
  l: number; // left edge of the window
  r: number | null; // right edge just added (null before the scan)
  sum: number; // running sum over nums[l..r]!
  best: number; // shortest window length found so far (0 = none yet)
  windowLen: number | null; // r-l+1 recorded on this step, if any
  done: boolean;
}

const INF = Number.MAX_SAFE_INTEGER;

function record({ nums, target }: ShortestInput): Frame<ShortestState>[] {
  let sum = 0;
  let l = 0;
  let best = INF;

  const { emit, frames } = createPrepRecorder<ShortestState>(() => ({
    nums,
    target,
    l: 0,
    r: null,
    sum: 0,
    best: 0,
    windowLen: null,
    done: false,
  }));

  emit(
    'INIT',
    `target=${target}`,
    `Shortest subarray reaching a target sum. Slide a window: grow the right edge to add elements, and shrink from the left while the window sum still reaches ${target}, recording the smallest length seen.`,
    { l, r: null, sum, best: 0 },
  );

  for (let r = 0; r < nums.length; r++) {
    sum += nums[r]!;
    emit(
      'GROW',
      `+nums[${r}]=${nums[r]!}`,
      `Grow the window: add nums[${r}] = ${nums[r]!}. The window is [${l}..${r}] with sum ${sum}.`,
      { l, r, sum, best: best === INF ? 0 : best },
    );

    while (sum >= target) {
      const windowLen = r - l + 1;
      const isBetter = windowLen < best;
      if (isBetter) best = windowLen;
      emit(
        isBetter ? 'RECORD' : 'SHRINK',
        `len ${windowLen}`,
        `Window [${l}..${r}] has sum ${sum} ≥ ${target}. Its length is ${r} − ${l} + 1 = ${windowLen}` +
          (isBetter
            ? `, the shortest so far — record best = ${windowLen}.`
            : `, not shorter than the current best (${best}).`) +
          ` Now shrink from the left: drop nums[${l}] = ${nums[l]!}.`,
        { l, r, sum, best, windowLen },
        isBetter ? 'good' : undefined,
      );
      sum -= nums[l]!;
      l++;
    }
  }

  const answer = best === INF ? 0 : best;
  emit(
    'DONE',
    answer === 0 ? 'none' : `best=${answer}`,
    answer === 0
      ? `The scan is over and no window ever reached the target ${target}. There is no qualifying subarray, so the answer is 0.`
      : `The scan is over. The shortest subarray whose sum reaches ${target} has length ${answer}.`,
    { l, r: nums.length - 1, sum, best: answer, done: true },
    answer === 0 ? 'bad' : 'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<ShortestState>) {
  const s = frame.state;
  const hasWindow = s.r !== null && s.l <= s.r;
  const pointers: ArrayPointer[] = [];
  if (hasWindow) {
    pointers.push({ i: s.l, label: 'l', tone: 'accent', place: 'below' });
    if (s.r !== null) pointers.push({ i: s.r, label: 'r', tone: 'good', place: 'above' });
  }
  const windowRange: [number, number] | null = hasWindow && s.r !== null ? [s.l, s.r] : null;
  // The window turns green only while its sum reaches the target.
  const reached = hasWindow && s.sum >= s.target;
  const tone = (i: number) => (reached && s.r !== null && i >= s.l && i <= s.r ? 'match' : '');

  const bestLabel = s.done ? (s.best === 0 ? 'none' : s.best) : s.best === 0 ? '…' : s.best;
  const winLabel = hasWindow && s.r !== null ? `[${s.l}..${s.r}]` : '—';
  const winLen = hasWindow && s.r !== null ? s.r - s.l + 1 : '—';

  const rail = (
    <>
      <RailGroup label="window">
        <RailStat k="l" v={s.l} tone="accent" />
        <RailStat k="r" v={s.r ?? '—'} tone="good" />
        <RailStat k="range" v={winLabel} />
        <RailStat k="len" v={winLen} />
      </RailGroup>
      <RailGroup label="scan">
        <RailStat k="target" v={s.target} />
        <RailStat k="sum" v={s.sum} tone={s.sum >= s.target ? 'good' : 'accent'} />
        {s.windowLen !== null && <RailStat k="recorded" v={s.windowLen} tone="good" />}
      </RailGroup>
      {/* Always mounted ('…' until a window qualifies) so the board never shifts. */}
      <RailResult
        label="best"
        value={bestLabel}
        tone={s.done ? (s.best === 0 ? 'bad' : 'good') : 'accent'}
      />
    </>
  );

  return (
    <VizStage rail={rail}>
      <div className={cn(vizText.sm, 'text-ink3')}>
        target = <span className="font-mono text-ink">{s.target}</span>
        {' · '}sum ={' '}
        <span className={cn('font-mono', reached ? 'text-good' : 'text-ink')}>{s.sum}</span>
        {' · '}len = <span className="font-mono text-ink">{winLen}</span>
      </div>
      <ArrayRow values={s.nums} cellTone={tone} pointers={pointers} windowRange={windowRange} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<ShortestState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const hasWindow = s.r !== null && s.l <= s.r;
  return (
    <VizInspector>
      <VizStatRow k="target" v={s.target} />
      <VizStatRow k="l" v={s.l} />
      <VizStatRow k="r" v={s.r ?? '—'} />
      <VizStatRow k="window" v={hasWindow && s.r !== null ? `[${s.l}..${s.r}]` : '—'} />
      <VizStatRow k="sum" v={s.sum} />
      <VizStatRow
        k="best"
        v={s.done ? (s.best === 0 ? 'none' : s.best) : s.best === 0 ? '…' : s.best}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-strings-shortest-subarray-contains-all';
export const title = 'Shortest subarray contains all';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-strings-shortest-subarray-contains-all');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'ssc1', label: '[2,3,1,2,4,3] → 7', value: { nums: [2, 3, 1, 2, 4, 3], target: 7 } },
    { id: 'ssc2', label: '[1,1,1,1] → 6', value: { nums: [1, 1, 1, 1], target: 6 } },
    {
      id: 'ssc3',
      label: '[1,2,3,4,5] → 11',
      value: { nums: [1, 2, 3, 4, 5], target: 11 },
      hint: 'No window sums to exactly 11, but [3, 4, 5] reaches 12 ≥ 11 while no two neighbours do (4 + 5 = 9), so the answer is 3.',
    },
  ] satisfies SampleInput<ShortestInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ShortestState | undefined;
    const answer = s ? s.best : 0;
    return answer > 0
      ? { ok: true, label: `${answer}` }
      : { ok: false, label: '0 (no subarray)' };
  },
};
