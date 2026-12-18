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
import './dup-miss-board.css';

export interface DupMissInput {
  nums: number[];
}

type Phase = 'init' | 'xorAll' | 'split' | 'bucket' | 'decide' | 'done';

export interface DupMissState {
  nums: number[];
  n: number;
  phase: Phase;
  /** XOR so far. After the range fold this is 1..n; after the array fold it is duplicate XOR missing. */
  xorAll: number;
  rangeXor: number;
  rightBit: number | null;
  x: number;
  y: number;
  /** Which bucket the value on this frame just entered. */
  bucketSide: 'x' | 'y' | null;
  dup: number | null;
  missing: number | null;
  done: boolean;
  /** The array fold has finished, so matched copies are dimmed. */
  cancelled: boolean;
  /** The extra array value, known once the array fold finishes. */
  extra: number | null;
  /** The expected value that never appears, known once the array fold finishes. */
  hole: number | null;
  /** How many expected values 1..n have been XOR'd. */
  foldedExpect: number;
  /** How many array values have been XOR'd. */
  foldedActual: number;
  /** How many expected values have been routed into a bucket. */
  routedExpect: number;
  /** How many array values have been routed into a bucket. */
  routedActual: number;
  /** Expected value the current loop step is touching. */
  liveExpect: number | null;
  /** Array index the current loop step is touching. */
  liveActual: number | null;
}

export type DupMissChipRole =
  | 'plain'
  | 'folded'
  | 'gone'
  | 'extra'
  | 'hole'
  | 'dup'
  | 'miss'
  | 'seek';

const STEPS = [
  { id: 'rows', label: 'Rows' },
  { id: 'cancel', label: 'Cancel' },
  { id: 'bit', label: 'Bit' },
  { id: 'split', label: 'Split' },
  { id: 'answer', label: 'Answer' },
] as const;

function pairFromCounts(nums: readonly number[]): { extra: number; hole: number } {
  const n = nums.length;
  const count = new Array<number>(n + 1).fill(0);
  for (const value of nums) {
    if (value >= 1 && value <= n) count[value] = (count[value] ?? 0) + 1;
  }
  let extra = 0;
  let hole = 0;
  for (let value = 1; value <= n; value++) {
    const seen = count[value] ?? 0;
    if (seen === 0) hole = value;
    if (seen > 1) extra = value;
  }
  return { extra, hole };
}

function bitSentence(extra: number, hole: number, rightBit: number): string {
  if (rightBit === 1) {
    const even = extra % 2 === 0 ? extra : hole;
    const odd = even === extra ? hole : extra;
    return `rightBit = ${extra ^ hole} & -${extra ^ hole} = 1: ${extra} and ${hole} differ in the lowest bit. ${even} is even and ${odd} is odd, so they land in different buckets.`;
  }
  const set = (extra & rightBit) !== 0 ? extra : hole;
  const clear = set === extra ? hole : extra;
  return `rightBit = ${extra ^ hole} & -${extra ^ hole} = ${rightBit}, the lowest bit where ${extra} and ${hole} differ. ${set} has it set and ${clear} has it clear.`;
}

function expectCancelled(nums: readonly number[], through: number, value: number): boolean {
  let budget = 1;
  for (let index = 0; index < through; index++) {
    if (nums[index] !== value) continue;
    if (budget > 0) budget -= 1;
  }
  return budget === 0;
}

function actualCancelled(nums: readonly number[], through: number, index: number): boolean {
  if (index >= through) return false;
  const value = nums[index]!;
  let prior = 0;
  for (let cursor = 0; cursor < index; cursor++) {
    if (nums[cursor] === value) prior += 1;
  }
  return value >= 1 && value <= nums.length && prior < 1;
}

export function expectedChipRole(state: DupMissState, value: number): DupMissChipRole {
  if (state.missing !== null && value === state.missing) return 'miss';
  if (state.liveExpect === value) return 'seek';
  if (state.foldedActual > 0 && expectCancelled(state.nums, state.foldedActual, value))
    return 'gone';
  if (state.foldedActual === state.n && state.hole === value) return 'hole';
  if (state.foldedExpect >= value) return 'folded';
  return 'plain';
}

export function actualChipRole(state: DupMissState, index: number): DupMissChipRole {
  const value = state.nums[index]!;
  if (state.dup !== null && value === state.dup) return 'dup';
  if (state.liveActual === index) return 'seek';
  if (index < state.foldedActual)
    return actualCancelled(state.nums, state.foldedActual, index) ? 'gone' : 'extra';
  return 'plain';
}

function routedMembers(state: DupMissState, side: 'x' | 'y'): number[] {
  if (state.rightBit === null || state.rightBit === 0) return [];
  const wantSet = side === 'x';
  const has = (value: number) => ((value & state.rightBit!) !== 0) === wantSet;
  const members: number[] = [];
  for (let value = 1; value <= state.routedExpect; value++) {
    if (has(value)) members.push(value);
  }
  for (let index = 0; index < state.routedActual; index++) {
    const value = state.nums[index]!;
    if (has(value)) members.push(value);
  }
  return members;
}

function blankState(nums: number[]): DupMissState {
  return {
    nums,
    n: nums.length,
    phase: 'init',
    xorAll: 0,
    rangeXor: 0,
    rightBit: null,
    x: 0,
    y: 0,
    bucketSide: null,
    dup: null,
    missing: null,
    done: false,
    cancelled: false,
    extra: null,
    hole: null,
    foldedExpect: 0,
    foldedActual: 0,
    routedExpect: 0,
    routedActual: 0,
    liveExpect: null,
    liveActual: null,
  };
}

export function record({ nums }: DupMissInput): Frame<DupMissState>[] {
  const n = nums.length;
  const { emit, frames, setState } = createPrepRecorder<DupMissState>(() => blankState(nums));

  // Each emit merges onto the baseline, not the previous frame, so publish the
  // whole snapshot before recording it.
  let current: DupMissState = blankState(nums);
  const step = (
    type: string,
    note: string,
    caption: string,
    patch: Partial<DupMissState>,
    tone?: 'good',
  ) => {
    current = { ...current, ...patch };
    setState(current);
    emit(type, note, caption, current, tone);
  };

  step(
    'INIT',
    `n=${n}`,
    `1..${n} should each appear once in [${nums.join(', ')}]. Start xorAll = 0, then fold in every expected value and every array value.`,
    {
      phase: 'init',
    },
  );

  let xorAll = 0;
  for (let value = 1; value <= n; value++) {
    xorAll ^= value;
    step('XOR_RANGE', `^${value}`, `Fold ${value} into the accumulator. xorAll = ${xorAll}.`, {
      phase: 'xorAll',
      xorAll,
      rangeXor: xorAll,
      foldedExpect: value,
      liveExpect: value,
      liveActual: null,
    });
  }

  for (let index = 0; index < n; index++) {
    const value = nums[index]!;
    xorAll ^= value;
    const finished = index === n - 1;
    const pair = finished ? pairFromCounts(nums) : null;
    step(
      'XOR_NUMS',
      finished && pair ? `${pair.extra} XOR ${pair.hole} = ${xorAll}` : `^nums[${index}]=${value}`,
      finished && pair
        ? `Fold nums[${index}] = ${value}. Matches cancel, leaving ${pair.extra} XOR ${pair.hole} = ${xorAll}.`
        : `Fold nums[${index}] = ${value}. xorAll = ${xorAll}.`,
      {
        phase: 'xorAll',
        xorAll,
        foldedActual: index + 1,
        liveActual: index,
        liveExpect: null,
        ...(finished && pair ? { cancelled: true, extra: pair.extra, hole: pair.hole } : {}),
      },
    );
  }

  const { extra, hole } = pairFromCounts(nums);
  const rightBit = xorAll & -xorAll;
  step('RIGHT_BIT', `bit ${rightBit}`, bitSentence(extra, hole, rightBit), {
    phase: 'split',
    rightBit,
    xorAll,
    liveExpect: null,
    liveActual: null,
  });

  let x = 0;
  let y = 0;
  const take = (value: number) => {
    const hasBit = rightBit !== 0 && (value & rightBit) !== 0;
    if (hasBit) x ^= value;
    else y ^= value;
    return hasBit ? 'x' : 'y';
  };
  const why = (value: number) =>
    rightBit === 1
      ? value % 2 === 1
        ? 'is odd'
        : 'is even'
      : `has bit ${rightBit} ${(value & rightBit) !== 0 ? 'set' : 'clear'}`;

  for (let value = 1; value <= n; value++) {
    const side = take(value);
    const bucket = side === 'x' ? 'X' : 'Y';
    const total = side === 'x' ? x : y;
    step(
      'BUCKET_RANGE',
      side === 'x' ? `x^=${value}` : `y^=${value}`,
      `Expected ${value} ${why(value)}, so it goes to bucket ${bucket}: ${bucket} ^= ${value} → ${total}.`,
      {
        phase: 'bucket',
        x,
        y,
        bucketSide: side,
        routedExpect: value,
        liveExpect: value,
        liveActual: null,
      },
    );
  }

  for (let index = 0; index < n; index++) {
    const value = nums[index]!;
    const side = take(value);
    const bucket = side === 'x' ? 'X' : 'Y';
    const total = side === 'x' ? x : y;
    step(
      'BUCKET_NUMS',
      side === 'x' ? `x^=${value}` : `y^=${value}`,
      `nums[${index}] = ${value} ${why(value)}, so it goes to bucket ${bucket}: ${bucket} ^= ${value} → ${total}.`,
      {
        phase: 'bucket',
        x,
        y,
        bucketSide: side,
        routedActual: index + 1,
        liveActual: index,
        liveExpect: null,
      },
    );
  }

  let xPresent = false;
  for (let index = 0; index < n; index++) {
    const value = nums[index]!;
    const found = value === x;
    step(
      'SCAN',
      `nums[${index}]=${value}`,
      found
        ? `nums[${index}] = ${value} equals X = ${x}, so X is in the array.`
        : `nums[${index}] = ${value} is not X = ${x}. Keep looking for ${x}.`,
      { phase: 'decide', liveActual: index, liveExpect: null },
    );
    if (found) {
      xPresent = true;
      break;
    }
  }

  const dup = xPresent ? x : y;
  const missing = xPresent ? y : x;
  step(
    'DECIDE',
    `dup ${dup}, miss ${missing}`,
    xPresent
      ? `${x} occurs in the array, so ${x} is the duplicate and ${y} is missing.`
      : `${x} never occurs, so ${x} is missing and ${y} is the duplicate.`,
    { phase: 'decide', dup, missing, liveExpect: null, liveActual: null },
  );

  step(
    'DONE',
    `dup=${dup}, missing=${missing}`,
    `Answer: ${dup} is the duplicate and ${missing} is the missing value. A few linear passes and a handful of integers — O(n) time, O(1) space.`,
    { phase: 'done', dup, missing, done: true },
    'good',
  );

  return frames;
}

function activeStep(state: DupMissState): number {
  if (state.phase === 'init' || (state.phase === 'xorAll' && state.foldedActual === 0)) return 0;
  if (state.phase === 'xorAll') return 1;
  if (state.phase === 'split') return 2;
  if (state.phase === 'bucket') return 3;
  return 4;
}

function boardStory(state: DupMissState): string {
  if (state.phase === 'init') return `1..${state.n} once each`;
  if (state.phase === 'xorAll' && state.foldedActual === 0 && state.liveExpect !== null) {
    return `^ ${state.liveExpect} = ${state.xorAll}`;
  }
  if (state.phase === 'xorAll' && state.extra !== null && state.hole !== null) {
    return `${state.extra} XOR ${state.hole} = ${state.xorAll}`;
  }
  if (state.phase === 'xorAll' && state.liveActual !== null) {
    return `^ nums[${state.liveActual}] = ${state.xorAll}`;
  }
  if (state.phase === 'split' && state.rightBit !== null) {
    return state.rightBit === 1
      ? 'rightBit 1 splits even and odd'
      : `rightBit ${state.rightBit} splits the pair`;
  }
  if (state.phase === 'bucket' && state.bucketSide === 'x' && state.liveExpect !== null) {
    return `${state.liveExpect} → bucket X = ${state.x}`;
  }
  if (state.phase === 'bucket' && state.bucketSide === 'y' && state.liveExpect !== null) {
    return `${state.liveExpect} → bucket Y = ${state.y}`;
  }
  if (state.phase === 'bucket' && state.bucketSide === 'x' && state.liveActual !== null) {
    return `nums[${state.liveActual}] → bucket X = ${state.x}`;
  }
  if (state.phase === 'bucket' && state.bucketSide === 'y' && state.liveActual !== null) {
    return `nums[${state.liveActual}] → bucket Y = ${state.y}`;
  }
  if (state.phase === 'decide' && state.dup === null && state.liveActual !== null) {
    const value = state.nums[state.liveActual];
    return value === state.x
      ? `nums[${state.liveActual}] = ${state.x}`
      : `nums[${state.liveActual}] ≠ ${state.x}`;
  }
  if (state.dup !== null && state.missing !== null)
    return `dup ${state.dup} · miss ${state.missing}`;
  return '';
}

function chipTag(value: number, role: DupMissChipRole, rightBit: number | null): string | null {
  if (rightBit === null) return null;
  if (role === 'plain' || role === 'folded' || role === 'gone') return null;
  if (rightBit === 1) return value % 2 === 0 ? 'even' : 'odd';
  return (value & rightBit) !== 0 ? 'set' : 'clear';
}

function Chip({
  value,
  role,
  bit,
  tag,
}: {
  value: number;
  role: DupMissChipRole;
  bit: 'set' | 'clear' | null;
  tag: string | null;
}) {
  return (
    <span className={`dup-miss-chip is-${role}${bit ? ` has-bit-${bit}` : ''}`}>
      <b>{value}</b>
      {tag ? <i>{tag}</i> : null}
    </span>
  );
}

function BucketMark() {
  return (
    <svg className="dup-miss-bucket__icon" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M9.2 8.4a2.8 2.8 0 0 1 5.6 0"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M5.2 8.2h13.6a1 1 0 0 1 1 1.15l-1.35 11.1a1.3 1.3 0 0 1-1.28 1.15H6.83a1.3 1.3 0 0 1-1.28-1.15L4.2 9.35a1 1 0 0 1 1-1.15z"
        fill="currentColor"
      />
    </svg>
  );
}

function Figure({ tick, value }: { tick: string; value: number | string }) {
  const numeric = typeof value === 'number';
  return (
    <strong key={tick} className={numeric ? 'dup-miss-figure is-value' : 'dup-miss-figure'}>
      {value}
    </strong>
  );
}

function BucketLane({
  name,
  value,
  members,
  revealed,
  active,
}: {
  name: 'X' | 'Y';
  value: number;
  members: number[];
  revealed: boolean;
  active: boolean;
}) {
  const side = name.toLowerCase();
  return (
    <section
      className={`dup-miss-lane dup-miss-bucket is-${side}${active ? ' is-active' : ''}${revealed ? ' is-live' : ''}`}
    >
      <span className="dup-miss-lane__rail" aria-hidden="true" />
      <span className="dup-miss-bucket__name">
        <BucketMark />
        bucket {name}
      </span>
      <div className="dup-miss-members">
        {revealed
          ? members.map((member, index) => <span key={`${name}-${index}`}>{member}</span>)
          : null}
      </div>
      <Figure
        tick={`${revealed ? 'v' : 'w'}:${value}:${members.length}`}
        value={revealed ? value : '—'}
      />
    </section>
  );
}

function View({ frame }: PluginViewProps<DupMissState>) {
  const state = frame.state;
  const step = activeStep(state);
  const showBits =
    state.rightBit !== null &&
    (state.phase === 'split' ||
      state.phase === 'bucket' ||
      state.phase === 'decide' ||
      state.phase === 'done');
  const showBuckets =
    state.phase === 'bucket' || state.phase === 'decide' || state.phase === 'done';
  const story = boardStory(state);
  const expected = Array.from({ length: state.n }, (_, index) => index + 1);
  const dot = (value: number): 'set' | 'clear' | null => {
    if (!showBits || state.rightBit === null || state.rightBit === 0) return null;
    return (value & state.rightBit) !== 0 ? 'set' : 'clear';
  };

  return (
    <div className="dup-miss-board board-area" data-react-canvas="true">
      <div className="dup-miss-board__body">
        <ol className="dup-miss-steps">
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

        <div className="dup-miss-rows">
          <div className="dup-miss-row">
            <span>expected</span>
            <div className="dup-miss-row__chips">
              {expected.map((value) => {
                const role = expectedChipRole(state, value);
                return (
                  <Chip
                    key={`e-${value}`}
                    value={value}
                    role={role}
                    bit={dot(value)}
                    tag={chipTag(value, role, showBits ? state.rightBit : null)}
                  />
                );
              })}
            </div>
          </div>
          <div className="dup-miss-row">
            <span>actual</span>
            <div className="dup-miss-row__chips">
              {state.nums.map((value, index) => {
                const role = actualChipRole(state, index);
                return (
                  <Chip
                    key={`a-${index}`}
                    value={value}
                    role={role}
                    bit={dot(value)}
                    tag={chipTag(value, role, showBits ? state.rightBit : null)}
                  />
                );
              })}
            </div>
          </div>
        </div>

        <p key={story} className="dup-miss-story">
          {story}
        </p>

        <div className="dup-miss-buckets">
          <BucketLane
            name="X"
            value={state.x}
            members={routedMembers(state, 'x')}
            revealed={showBuckets}
            active={state.phase === 'bucket' && state.bucketSide === 'x'}
          />
          <BucketLane
            name="Y"
            value={state.y}
            members={routedMembers(state, 'y')}
            revealed={showBuckets}
            active={state.phase === 'bucket' && state.bucketSide === 'y'}
          />
        </div>

        <div className="dup-miss-answer">
          <div className={`dup-miss-lane${state.dup !== null ? ' is-dup' : ''}`}>
            <span className="dup-miss-lane__rail" aria-hidden="true" />
            <span>duplicate</span>
            <span className="dup-miss-members" />
            <Figure
              tick={state.dup === null ? 'dup-wait' : `dup:${state.dup}`}
              value={state.dup ?? '…'}
            />
          </div>
          <div className={`dup-miss-lane${state.missing !== null ? ' is-miss' : ''}`}>
            <span className="dup-miss-lane__rail" aria-hidden="true" />
            <span>missing</span>
            <span className="dup-miss-members" />
            <Figure
              tick={state.missing === null ? 'miss-wait' : `miss:${state.missing}`}
              value={state.missing ?? '…'}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<DupMissState>) {
  if (!frame) return <VizEmpty />;
  const state = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="n" v={state.n} />
      <VizStatRow k="phase" v={state.phase} />
      <VizStatRow k="xorAll" v={`${state.xorAll} (0b${state.xorAll.toString(2)})`} />
      <VizStatRow k="rightBit" v={state.rightBit ?? '—'} />
      <VizStatRow k="X" v={state.x} />
      <VizStatRow k="Y" v={state.y} />
      <VizStatRow k="extra" v={state.extra ?? '…'} />
      <VizStatRow k="hole" v={state.hole ?? '…'} />
      <VizStatRow k="dup" v={state.dup ?? '…'} />
      <VizStatRow k="missing" v={state.missing ?? '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-find-duplicate-and-missing';
export const title = 'Find duplicate and missing';

export const duplicateMissingInputs = [
  { id: 'dm1', label: '[1,2,2,4] → dup 2, miss 3', value: { nums: [1, 2, 2, 4] } },
  { id: 'dm2', label: '[1,2,4,4,5] → dup 4, miss 3', value: { nums: [1, 2, 4, 4, 5] } },
  {
    id: 'dm3',
    label: '[3,5,1,3,2] → dup 3, miss 4',
    value: { nums: [3, 5, 1, 3, 2] },
    hint: 'Expected [3, 4]: the array is unsorted, so the duplicate must be found by scanning — nums[2] is 1, not 3, yet 3 appears twice.',
  },
] satisfies SampleInput<DupMissInput>[];

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt:
      'The array is [1, 2, 2, 4]. Which value is repeated, and which value from 1..4 is absent?',
    choices: [
      { label: '[2, 3]. 2 is the duplicate and 3 is missing', correct: true },
      { label: '[3, 2]. The missing value is reported first' },
      { label: '[2, 4]. The last value is treated as missing' },
      { label: '[1, 3]. The first value is the duplicate' },
    ],
    explain:
      '1 and 4 cancel against 1..4. 2 is left over from the extra copy, and 3 was never in the array.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The set-bit bucket is 3 and the clear-bit bucket is 2. Which one is the duplicate?',
    choices: [
      { label: '2. 3 never occurs in the array, so 3 is missing', correct: true },
      { label: '3. The set-bit bucket is always the duplicate' },
      { label: 'Both. The answer is [2, 2]' },
      { label: '4. The last array value replaces the clear-bit bucket' },
    ],
    explain: 'A scan finds 1, 2, 2, and 4. 3 is absent, so the other bucket, 2, is the duplicate.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: '[1, 2, 2, 4] has been folded with 1..4. What is left?',
    choices: [
      { label: 'The accumulator is 1, which is 2 XOR 3. Bit 1 separates them', correct: true },
      { label: 'The accumulator is 0. Every value cancelled, including the extra 2' },
      { label: '2 is already chosen as the duplicate. The buckets are not needed' },
      { label: 'The accumulator is 4. The last array value is the whole fold' },
    ],
    explain: 'Matched numbers cancel. What remains is the extra 2 combined with the absent 3.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The array is [3, 5, 1, 3, 2]. What is the duplicate and the missing value?',
    choices: [
      { label: '[3, 4]. Index 2 holds 1. 3 occurs at index 0 and index 3', correct: true },
      { label: '[1, 4]. Index 2 is the duplicate' },
      { label: '[4, 3]. The missing value is reported as the duplicate' },
      { label: '[5, 4]. The largest value is the duplicate' },
    ],
    explain:
      'The array is unsorted. 3 is the value that occurs, and 4 is the value from 1..5 that does not.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'The array is scanned a constant number of times, and only a few integers are stored. What is the cost?',
    choices: [
      { label: 'O(n) time and O(1) space', correct: true },
      { label: 'O(n log n) time and O(n) space — the array is sorted first' },
      { label: 'O(n) time and O(n) space — a count is stored per value' },
      { label: 'O(n²) time and O(1) space — every pair is compared' },
    ],
    explain: 'Each pass walks the array once, and the buckets are two integers.',
  },
];

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: duplicateMissingInputs,
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const state = frames[frames.length - 1]?.state as DupMissState | undefined;
    if (!state || state.dup === null || state.missing === null) {
      return { ok: false, label: 'no answer' };
    }
    return { ok: true, label: `dup ${state.dup}, missing ${state.missing}` };
  },
};
