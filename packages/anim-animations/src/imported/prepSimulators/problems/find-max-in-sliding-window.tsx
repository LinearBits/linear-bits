import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { cn } from '@linear-anim/runtime';
import {
  VizStatRow,
  RailResult,
  VizInspector,
  VizEmpty,
  VizStage,
  vizText,
} from '@linear-anim/runtime';

interface MaxWindowInput {
  nums: number[];
  k: number;
}

interface MaxWindowState {
  nums: number[];
  k: number;
  i: number | null; // index currently being processed
  dq: number[]; // monotonic decreasing deque of indices (front = max)
  res: number[]; // window maxima recorded so far
  windowLo: number | null; // current window start (i-k+1) once a full window exists
  popped: number | null; // index just popped off the tail (for highlight)
  dropped: number | null; // index just dropped off the front (out of window)
  recorded: number | null; // index whose value was just recorded as a max
  done: boolean;
}

function record({ nums, k }: MaxWindowInput): Frame<MaxWindowState>[] {
  const dq: number[] = [];
  const res: number[] = [];

  const { emit, frames } = createPrepRecorder<MaxWindowState>(() => ({
    nums,
    k,
    i: null,
    dq: dq.slice(),
    res: res.slice(),
    windowLo: null,
    popped: null,
    dropped: null,
    recorded: null,
    done: false,
  }));

  emit(
    'INIT',
    `k=${k}`,
    'Keep a decreasing deque of indices. The front is the maximum of the current window.',
    {},
  );

  if (k === 0 || nums.length === 0) {
    emit(
      'DONE',
      'empty',
      `k is 0 or the array is empty, so there are no windows and nothing is returned.`,
      { done: true },
      'bad',
    );
    return frames;
  }

  for (let i = 0; i < nums.length; i++) {
    const x = nums[i]!;
    emit(
      'SCAN',
      `i=${i} x=${x}`,
      `Look at index ${i} (value ${x}). Before pushing it, drop any tail indices whose value is ≤ ${x} — they can never be the max while ${x} is in the window.`,
      { i },
    );

    while (dq.length > 0 && nums[dq[dq.length - 1]!]! <= x!) {
      const p = dq[dq.length - 1]!;
      dq.pop();
      emit(
        'POP_TAIL',
        `pop ${p}`,
        `nums[${p}] = ${nums[p!]!} ≤ ${x}, so pop index ${p} off the tail; a later, larger (or equal, newer) value dominates it.`,
        { i, popped: p },
      );
    }

    dq.push(i);
    emit(
      'PUSH',
      `push ${i}`,
      `Push index ${i} onto the tail. The deque values stay decreasing front-to-back, so the front still names the window's max candidate.`,
      { i },
    );

    if (dq[0]! <= i - k) {
      const old = dq[0]!;
      dq.shift();
      emit(
        'DROP_FRONT',
        `drop ${old}`,
        `The front index ${old} is now outside the window [${i - k + 1}, ${i}] (it is ≤ ${i} − ${k} = ${i - k}), so drop it from the front.`,
        { i, dropped: old, windowLo: i - k + 1 },
      );
    }

    if (i >= k - 1) {
      const front = dq[0]!;
      res.push(nums[front!]!);
      emit(
        'RECORD',
        `max=${nums[front!]!}`,
        `Window [${i - k + 1}, ${i}] is complete. The front of the deque is index ${front}, so its value ${nums[front!]!} is this window's maximum — record it.`,
        { i, windowLo: i - k + 1, recorded: front },
        'good',
      );
    }
  }

  emit(
    'DONE',
    `[${res.join(',')}]`,
    `Every window has been processed. The list of window maxima is [${res.join(', ')}].`,
    { done: true, windowLo: nums.length - k },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<MaxWindowState>) {
  const s = frame.state;
  // The window ending at i, every step (it is shorter than k until i reaches k − 1).
  const lo = s.i !== null ? Math.max(0, s.i - s.k + 1) : null;
  const hi = s.i;
  const front = s.dq.length > 0 ? s.dq[0]! : null;

  const pointers: ArrayPointer[] = [];
  if (s.i !== null && !s.done)
    pointers.push({ i: s.i, label: 'i', tone: 'accent', place: 'above' });
  if (front !== null) pointers.push({ i: front, label: 'max', tone: 'good', place: 'below' });

  const windowRange: [number, number] | null = lo !== null && hi !== null ? [lo, hi] : null;

  // Indices held by the deque are green; the one just popped or dropped fades out.
  const tone = (idx: number) => {
    if (s.recorded === idx) return 'found';
    if (s.popped === idx || s.dropped === idx) return 'dead';
    if (s.dq.includes(idx)) return 'match';
    return '';
  };

  // The deque itself, front (the max) on the left; each cell is captioned with its index in nums.
  // A popped tail / dropped front stays one frame, dimmed, so it visibly leaves.
  const dqIdx =
    s.popped !== null ? [...s.dq, s.popped] : s.dropped !== null ? [s.dropped, ...s.dq] : s.dq;
  const dqEmpty = dqIdx.length === 0;
  const dqTone = (k: number) => {
    const idx = dqIdx[k];
    if (dqEmpty || idx === s.popped || idx === s.dropped) return 'dead';
    return idx === s.recorded ? 'found' : '';
  };
  const dqPointers: ArrayPointer[] =
    front !== null
      ? [{ i: dqIdx.indexOf(front), label: 'front', tone: 'good', place: 'above' }]
      : [];
  const rowLabel = cn('text-right font-mono', vizText.xs, 'text-ink3');

  return (
    <VizStage
      // Wide enough for the whole maxima list on one line, so it never wraps and resizes the board.
      railWidth={190}
      rail={
        <RailResult
          label="window maxima"
          value={`[${s.res.join(', ')}]`}
          tone={s.done ? (s.res.length > 0 ? 'good' : 'bad') : 'accent'}
        />
      }
    >
      <div className={cn(vizText.sm, 'text-ink3')}>
        k = <span className="font-mono text-ink">{s.k}</span>
        {windowRange && (
          <>
            {' · '}window{' '}
            <span className="font-mono text-ink">
              [{windowRange[0]}, {windowRange[1]}]
            </span>
          </>
        )}
      </div>

      <div className="grid items-center gap-x-3" style={{ gridTemplateColumns: 'auto auto' }}>
        <span className={rowLabel}>nums</span>
        <ArrayRow values={s.nums} cellTone={tone} pointers={pointers} windowRange={windowRange} />
        <span className={rowLabel}>deque</span>
        <ArrayRow
          values={dqEmpty ? ['∅'] : dqIdx.map((idx) => s.nums[idx]!)}
          cellTone={dqTone}
          pointers={dqPointers}
          windowRange={null}
          label={(k) => (dqEmpty ? '\u00a0' : dqIdx[k]!)}
        />
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<MaxWindowState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const front = s.dq.length > 0 ? s.dq[0]! : null;
  return (
    <VizInspector>
      <VizStatRow k="k (window)" v={s.k} />
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="nums[i]" v={s.i !== null ? s.nums[s.i]! : '—'} />
      <VizStatRow k="deque (idx)" v={s.dq.length ? `[${s.dq.join(', ')}]` : 'empty'} />
      <VizStatRow k="front max" v={front !== null ? s.nums[front!]! : '—'} />
      <VizStatRow k="result" v={`[${s.res.join(', ')}]`} />
    </VizInspector>
  );
}

export const manifestId = 'prep-stacks-queues-find-max-in-sliding-window';
export const title = 'Find max in sliding window';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-stacks-queues-find-max-in-sliding-window');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'mw1', label: '[1,3,-1,-3,5,3], k=3', value: { nums: [1, 3, -1, -3, 5, 3], k: 3 } },
    { id: 'mw2', label: '[9,11,8,5,7], k=2', value: { nums: [9, 11, 8, 5, 7], k: 2 } },
    {
      id: 'mw3',
      label: '[4,4,2,1], k=2',
      value: { nums: [4, 4, 2, 1], k: 2 },
      hint: 'Expected [4, 4, 2]: the second 4 pops the first (≤), so index 1 is the front for windows [0, 1] and [1, 2], and it expires only at i = 3. A deque of values cannot tell the two 4s apart and drops the newer one too early, answering [4, 2, 2].',
    },
  ] satisfies SampleInput<MaxWindowInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MaxWindowState | undefined;
    const res = s?.res ?? [];
    return { ok: res.length > 0, label: `[${res.join(', ')}]` };
  },
};
