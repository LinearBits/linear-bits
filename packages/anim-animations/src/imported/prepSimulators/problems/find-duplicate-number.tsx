import { useEffect, useState } from 'react';
import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { markAlgorithmCanvasView } from '../../../canvas';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import {
  TrackMark,
  arcBetween,
  nextFrame,
  prefersReducedMotion,
  useRowMetrics,
} from './array-anchors';
import './find-duplicate-number.css';

export interface DupInput {
  nums: number[];
}

type Phase = 'init' | 'p1' | 'p2' | 'done';

export interface DupState {
  nums: number[];
  slow: number;
  fast: number;
  phase: Phase;
  meetAt: number | null;
  result: number | null;
  /** Index slow hopped from on this step. */
  fromSlow: number | null;
  /** Index fast hopped from on this step. */
  fromFast: number | null;
  /** Middle index of fast's two-hop. Null when fast takes one hop. */
  viaFast: number | null;
}

const STEPS = [
  { id: 'p1', label: 'Race' },
  { id: 'p2', label: 'Entrance' },
  { id: 'done', label: 'Found' },
] as const;

/** Indices that participate in the functional-graph cycle (reachable from 0). */
export function cycleIndices(nums: number[]): Set<number> {
  const seen = new Map<number, number>();
  const path: number[] = [];
  let i = 0;
  while (i >= 0 && i < nums.length && !seen.has(i)) {
    seen.set(i, path.length);
    path.push(i);
    i = nums[i]!;
  }
  if (i < 0 || i >= nums.length || !seen.has(i)) return new Set();
  return new Set(path.slice(seen.get(i)!));
}

function blank(nums: number[]): DupState {
  return {
    nums,
    slow: 0,
    fast: 0,
    phase: 'init',
    meetAt: null,
    result: null,
    fromSlow: null,
    fromFast: null,
    viaFast: null,
  };
}

export function record({ nums }: DupInput): Frame<DupState>[] {
  const { emit, frames, setState } = createPrepRecorder<DupState>(() => blank(nums));
  let current = blank(nums);
  const step = (
    type: string,
    note: string,
    caption: string,
    patch: Partial<DupState>,
    tone?: 'good',
  ) => {
    current = { ...current, ...patch };
    setState(current);
    emit(type, note, caption, current, tone);
  };

  let slow = nums[0]!;
  const viaFast = slow;
  let fast = nums[viaFast]!;
  step(
    'INIT',
    `slow=${slow} fast=${fast}`,
    `Each value is a jump to that index. slow starts one hop in at nums[0] = ${slow}, fast two hops in at nums[nums[0]] = ${fast}. The cycle entrance is the duplicate, not where they first meet.`,
    { slow, fast, phase: 'p1', fromSlow: 0, fromFast: 0, viaFast },
  );

  while (slow !== fast) {
    const fromSlow = slow;
    const fromFast = fast;
    const via = nums[fast]!;
    slow = nums[slow]!;
    fast = nums[via]!;
    step(
      'STEP1',
      `slow=${slow} fast=${fast}`,
      slow === fast
        ? `Phase 1 — slow takes one hop (now at index ${slow}), fast takes two (now at index ${fast}). Both land on index ${slow}, so the race ends here.`
        : `Phase 1 — slow takes one hop (now at index ${slow}), fast takes two (now at index ${fast}). They have not collided yet, so keep racing.`,
      { slow, fast, phase: 'p1', fromSlow, fromFast, viaFast: via },
    );
  }

  const meetAt = slow;
  step(
    'MEET',
    `meet@${meetAt}`,
    `Phase 1 done — slow and fast collide at index ${meetAt}. This proves a cycle exists, but the meeting point is somewhere inside the loop, not necessarily its entrance.`,
    { slow, fast, phase: 'p1', meetAt, fromSlow: null, fromFast: null, viaFast: null },
    'good',
  );

  const parked = slow;
  slow = 0;
  step(
    'RESET',
    `slow=0`,
    `Phase 2 — reset slow back to the start (index 0). Now advance both pointers one hop at a time; the spot where they meet is the cycle's entrance, which is the duplicate value.`,
    { slow, fast, phase: 'p2', meetAt, fromSlow: parked, fromFast: null, viaFast: null },
  );

  while (slow !== fast) {
    const fromSlow = slow;
    const fromFast = fast;
    slow = nums[slow]!;
    fast = nums[fast]!;
    step(
      'STEP2',
      `slow=${slow} fast=${fast}`,
      slow === fast
        ? `Phase 2 — both pointers take a single hop: slow → ${slow}, fast → ${fast}. They land on the same index, so the walk stops.`
        : `Phase 2 — both pointers take a single hop: slow → ${slow}, fast → ${fast}. Still apart, so keep stepping together.`,
      { slow, fast, phase: 'p2', meetAt, fromSlow, fromFast, viaFast: null },
    );
  }

  step(
    'FOUND',
    `dup=${slow}`,
    `Phase 2 done — the pointers meet at index ${slow}. That index is the cycle entrance, so the duplicated number is ${slow}.`,
    {
      slow,
      fast,
      phase: 'done',
      meetAt,
      result: slow,
      fromSlow: null,
      fromFast: null,
      viaFast: null,
    },
    'good',
  );

  return frames;
}

function activeStep(state: DupState): number {
  if (state.phase === 'done') return 2;
  if (state.phase === 'p2') return 1;
  return 0;
}

function boardStory(state: DupState): string {
  if (state.phase === 'done' && state.result !== null) return `duplicate ${state.result}`;
  if (state.phase === 'p2' && state.slow === 0) return 'slow returns to 0';
  if (state.phase === 'p2' && state.fromSlow !== null && state.fromFast !== null) {
    return `slow ${state.fromSlow} → ${state.slow} · fast ${state.fromFast} → ${state.fast}`;
  }
  if (state.meetAt !== null && state.slow === state.fast) return `meet at ${state.meetAt}`;
  if (state.fromSlow !== null && state.fromFast !== null && state.viaFast !== null) {
    return `slow ${state.fromSlow} → ${state.slow} · fast ${state.fromFast} → ${state.viaFast} → ${state.fast}`;
  }
  return 'each value jumps to that index';
}

function arcPath(from: number, to: number): string {
  const x1 = from + 0.5;
  const x2 = to + 0.5;
  if (from === to) {
    return `M ${x1 - 0.16} 0.9 C ${x1 - 0.34} 0.28, ${x1 + 0.34} 0.28, ${x1 + 0.16} 0.9`;
  }
  const mid = (x1 + x2) / 2;
  const lift = Math.min(0.72, 0.22 + Math.abs(to - from) * 0.1);
  return `M ${x1} 0.92 Q ${mid} ${0.92 - lift} ${x2} 0.92`;
}

const HOP_MS = 480;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Positions the walker visits, including the cell it leaves. */
function jumpStops(from: number | null, via: number | null, at: number): number[] {
  if (from == null || from === at) return [at];
  if (via != null && via !== from && via !== at) return [from, via, at];
  return [from, at];
}

function useJumpPosition(from: number | null, via: number | null, at: number) {
  const [shown, setShown] = useState(() => jumpStops(from, via, at)[0] ?? at);
  const [air, setAir] = useState(0);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const path = jumpStops(from, via, at);
    if (path.length < 2 || prefersReducedMotion()) {
      setShown(at);
      setAir(0);
      setStill(false);
      return;
    }
    let cancelled = false;
    const run = async () => {
      setStill(true);
      setAir(0);
      setShown(path[0]!);
      await nextFrame();
      if (cancelled) return;
      setStill(false);
      await nextFrame();
      for (let index = 1; index < path.length; index++) {
        if (cancelled) return;
        setAir((count) => count + 1);
        setShown(path[index]!);
        await wait(HOP_MS);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [from, via, at]);

  return { shown, air, still };
}

function Walker({
  kind,
  from,
  via,
  at,
  share,
}: {
  kind: 'slow' | 'fast';
  from: number | null;
  via: number | null;
  at: number;
  share: boolean;
}) {
  const { shown, air, still } = useJumpPosition(from, via, at);
  return (
    <TrackMark
      at={shown}
      row=".floyd-cells"
      className={`floyd-walker is-${kind}${share ? ' is-share' : ''}${still ? ' is-still' : ''}${air ? ' is-air' : ''}`}
    >
      <span key={air} className="floyd-walker__pill">
        {kind}
      </span>
    </TrackMark>
  );
}

function hopRole(state: DupState, index: number): 'slow' | 'fast' | 'both' | null {
  const slowHop = state.fromSlow === index;
  const fastHop = state.fromFast === index || state.viaFast === index;
  if (slowHop && fastHop) return 'both';
  if (slowHop) return 'slow';
  if (fastHop) return 'fast';
  return null;
}

function View({ frame, selectedNode, onSelectNode }: PluginViewProps<DupState>) {
  const state = frame.state;
  const n = state.nums.length;
  const step = activeStep(state);
  const cycle = state.meetAt !== null ? cycleIndices(state.nums) : new Set<number>();
  const meet = state.slow === state.fast;
  const cells = useRowMetrics(n);
  const arcBox = cells.metrics.width;

  return (
    <div className="floyd-jump-board floyd-array-board board-area" data-react-canvas="true">
      <div className="floyd-array-board__body">
        <ol className="floyd-steps">
          {STEPS.map((item, index) => (
            <li
              key={item.id}
              className={index === step ? 'is-active' : index < step ? 'is-complete' : undefined}
            >
              <span>{String(index + 1).padStart(2, '0')}</span>
              <strong>{item.label}</strong>
            </li>
          ))}
        </ol>

        <p className="floyd-story">{boardStory(state)}</p>

        <div className="floyd-stage">
          <div className="floyd-track" style={{ ['--n' as string]: n }}>
            <svg
              className="floyd-arcs"
              viewBox={arcBox ? `0 0 ${arcBox} 112` : `0 0 ${n} 1`}
              preserveAspectRatio="none"
              style={arcBox ? { left: cells.metrics.left, width: arcBox } : undefined}
              aria-hidden="true"
            >
              {state.nums.map((target, index) => {
                const role = hopRole(state, index);
                const centers = cells.metrics.centers;
                const x0 = centers[index];
                const x1 = centers[Math.min(target, n - 1)];
                const d =
                  arcBox && x0 != null && x1 != null
                    ? arcBetween(x0, x1, 112)
                    : arcPath(index, target);
                return (
                  <path key={`arc-${index}`} d={d} className={role ? `is-${role}` : undefined} />
                );
              })}
            </svg>

            <div className="floyd-cells" ref={cells.ref}>
              {state.nums.map((value, index) => {
                const isSlow = state.slow === index;
                const isFast = state.fast === index;
                const isDup = state.result === index;
                const isVia = state.viaFast === index && !isSlow && !isFast;
                const selected = selectedNode === index;
                return (
                  <button
                    tabIndex={0}
                    key={index}
                    type="button"
                    className={[
                      'floyd-cell',
                      isSlow && isFast ? 'is-meet' : '',
                      isSlow && !isFast ? 'is-slow' : '',
                      isFast && !isSlow ? 'is-fast' : '',
                      isVia ? 'is-via' : '',
                      isDup ? 'is-dup' : '',
                      cycle.has(index) ? 'is-cycle' : '',
                      selected ? 'is-selected' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    aria-label={`Index ${index}, jumps to ${value}`}
                    aria-pressed={selected}
                    onClick={() => onSelectNode?.(index)}
                  >
                    <span>{index}</span>
                    <strong>{value}</strong>
                    <i>→ {value}</i>
                  </button>
                );
              })}
            </div>

            <Walker kind="slow" from={state.fromSlow} via={null} at={state.slow} share={meet} />
            <Walker
              kind="fast"
              from={state.fromFast}
              via={state.viaFast}
              at={state.fast}
              share={meet}
            />
          </div>
        </div>

        <div className="floyd-answer">
          <div>
            <span>slow</span>
            <strong key={state.slow}>{state.slow}</strong>
          </div>
          <div>
            <span>fast</span>
            <strong key={state.fast}>{state.fast}</strong>
          </div>
          <div className={state.result !== null ? 'is-dup' : undefined}>
            <span>duplicate</span>
            <strong key={state.result ?? '…'}>{state.result ?? '…'}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

function Inspector({ frame, selectedNode }: InspectorProps<DupState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const selectedValue =
    selectedNode !== null && selectedNode >= 0 && selectedNode < s.nums.length
      ? s.nums[selectedNode]
      : null;
  return (
    <VizInspector>
      <VizStatRow k="selected index" v={selectedValue === null ? '—' : selectedNode} />
      <VizStatRow k="selected jump" v={selectedValue ?? '—'} />
      <VizStatRow k="phase" v={s.phase} />
      <VizStatRow k="slow (index)" v={s.slow} />
      <VizStatRow k="fast (index)" v={s.fast} />
      <VizStatRow
        k="nums[slow]"
        v={s.slow >= 0 && s.slow < s.nums.length ? s.nums[s.slow]! : '—'}
      />
      <VizStatRow k="meet point" v={s.meetAt ?? '—'} />
      <VizStatRow k="duplicate" v={s.result ?? (s.phase === 'done' ? 'none' : '…')} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-find-duplicate-number';
export const title = 'Find duplicate number';

export const findDuplicateInputs = [
  {
    id: 'fd1',
    label: '[1,3,4,2,2]',
    value: { nums: [1, 3, 4, 2, 2] },
    hint: 'Jump links form a cycle; the entrance index is the duplicate value 2.',
  },
  {
    id: 'fd2',
    label: '[3,1,3,4,2]',
    value: { nums: [3, 1, 3, 4, 2] },
    hint: 'Two indices store 3 — Floyd finds it without extra memory.',
  },
  {
    id: 'fd3',
    label: '[3,1,4,4,5,6,4]',
    value: { nums: [3, 1, 4, 4, 5, 6, 4] },
    hint: 'Answer 4: it is stored three times (2 is missing), so a sum shortcut gives 6; the walk 0→3→4 enters the ring 4→5→6 at 4.',
  },
] satisfies SampleInput<DupInput>[];

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The array is [1, 3, 4, 2, 2]. What is the duplicate?',
    choices: [
      { label: '2. The first collision is index 4, and the entrance is 2', correct: true },
      { label: '4. The first collision index is the duplicate' },
      { label: '1. The value at index 0 is the duplicate' },
      { label: '3. The second value is the duplicate' },
    ],
    explain: 'Index 4 holds 2, and index 3 also holds 2. The entrance walk meets at 2.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The walkers have met at index 4 in [1, 3, 4, 2, 2]. What happens next?',
    choices: [
      { label: 'Reset one walker to index 0. Both jump once until they meet at 2', correct: true },
      { label: 'Return 4. The first meeting index is the answer' },
      { label: 'Keep the faster walker at two jumps' },
      { label: 'Start both walkers at index 4' },
    ],
    explain:
      'One walker restarts at 0 and the other stays at 4. Equal steps meet at the entrance, which is 2.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'The walkers are racing through [1, 3, 4, 2, 2]. What stays true?',
    choices: [
      {
        label: 'One jumps once and the other jumps twice. Their first meeting is index 4',
        correct: true,
      },
      { label: 'Both jump once from the start. The race uses one speed' },
      { label: '2 is already returned. The entrance is known before the race ends' },
      { label: 'They meet at index 2. The first collision is the entrance' },
    ],
    explain:
      'The faster walker gains one hop each round. They collide at index 4, inside the loop.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The array is [3, 1, 3, 4, 2]. What is the duplicate?',
    choices: [
      {
        label: '3. The first collision is index 2, and that index is not the duplicate',
        correct: true,
      },
      { label: '2. The first collision index is the duplicate' },
      { label: '1. The second value is the duplicate' },
      { label: '4. The last new value before a repeat is the duplicate' },
    ],
    explain:
      '3 is stored at index 0 and index 2. The race meets at index 2, and the entrance walk meets at 3.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each phase advances a walker, and only the two indices are stored. What is the cost?',
    choices: [
      { label: 'O(n) time and O(1) space', correct: true },
      { label: 'O(n) time and O(n) space — every seen value is stored' },
      { label: 'O(n log n) time and O(n) space — the array is sorted first' },
      { label: 'O(n²) time and O(1) space — every pair of values is compared' },
    ],
    explain: 'The two walks each take a linear number of hops, and no extra list is stored.',
  },
];

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: findDuplicateInputs,
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DupState | undefined;
    return s?.result !== null && s?.result !== undefined
      ? { ok: true, label: `dup = ${s.result}` }
      : { ok: false, label: 'no duplicate' };
  },
};
