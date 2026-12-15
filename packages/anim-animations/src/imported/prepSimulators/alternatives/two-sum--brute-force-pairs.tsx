import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { ArrayPatternInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from '../problems/array-canvas';
import { HashRow, type RowCell, type Tone } from '../problems/hash-family-kit';
import type { AlternativeSimulator } from '../types';

interface TwoSumInput {
  nums: number[];
  target: number;
}

interface PairsState {
  nums: number[];
  target: number;
  left: number | null;
  right: number | null;
  sum: number | null;
  /** Pairs already ruled out, so the board can show how much work piles up. */
  checked: number;
  result: [number, number] | null;
  done: boolean;
}

function record({ nums, target }: TwoSumInput): Frame<PairsState>[] {
  let checked = 0;
  const { emit, frames } = createPrepRecorder<PairsState>(() => ({
    nums,
    target,
    left: null,
    right: null,
    sum: null,
    checked,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `target=${target}`,
    `Brute force: try every pair of indices and stop at the first pair that adds up to ${target}. No map, no extra memory — but up to n·(n−1)/2 = ${(nums.length * (nums.length - 1)) / 2} checks.`,
    {},
  );

  for (let left = 0; left < nums.length; left++) {
    emit(
      'OUTER',
      `left=${left}`,
      left + 1 < nums.length
        ? `Fix left = ${left} (value ${nums[left]}). Now pair it with every index after it, starting at ${left + 1}.`
        : `left = ${left} is the last index — nothing after it to pair with.`,
      { left, checked },
    );
    for (let right = left + 1; right < nums.length; right++) {
      const sum = nums[left]! + nums[right]!;
      if (sum === target) {
        emit(
          'FOUND',
          `${left},${right}`,
          `nums[${left}] + nums[${right}] = ${nums[left]} + ${nums[right]} = ${target}. That is the target — return [${left}, ${right}] after ${checked + 1} check${checked ? 's' : ''}.`,
          { left, right, sum, checked: checked + 1, result: [left, right], done: true },
          'good',
        );
        return frames;
      }
      checked += 1;
      emit(
        'CHECK',
        `${sum}≠${target}`,
        `nums[${left}] + nums[${right}] = ${nums[left]} + ${nums[right]} = ${sum}, not ${target}. Move right on.`,
        { left, right, sum, checked },
      );
    }
  }

  emit(
    'MISS',
    'no pair',
    `Every one of the ${checked} pairs was checked and none sums to ${target}, so return nil.`,
    { checked, done: true },
    'bad',
  );
  return frames;
}

const PAIR_STEPS = [
  { id: 'fix', label: 'Fix left' },
  { id: 'try', label: 'Try right' },
  { id: 'pair', label: 'Pair' },
] as const;

function View({ frame }: PluginViewProps<PairsState>) {
  const s = frame.state;
  const step = s.done ? 2 : s.right !== null ? 1 : 0;
  const story = s.result
    ? `${s.nums[s.result[0]]} + ${s.nums[s.result[1]]} = ${s.target}`
    : s.done
      ? 'no pair'
      : s.sum !== null
        ? `${s.nums[s.left!]} + ${s.nums[s.right!]} = ${s.sum} ≠ ${s.target}`
        : s.left === null
          ? `target ${s.target}`
          : `left = ${s.left}`;
  const cells: RowCell[] = s.nums.map((value, index) => {
    const pair = !!s.result && (index === s.result[0] || index === s.result[1]);
    // Indices before `left` have been paired with everything already.
    const spent = s.left !== null && index < s.left;
    const tone: Tone | '' = pair
      ? 'good'
      : s.done
        ? 'dim'
        : index === s.left
          ? 'now'
          : index === s.right
            ? 'look'
            : spent
              ? 'dim'
              : '';
    return { value, tone };
  });
  const link =
    s.left !== null && s.right !== null
      ? [
          {
            from: s.left,
            to: s.right,
            tone: s.result ? ('good' as const) : ('bad' as const),
            label: s.result ? `= ${s.target}` : `${s.sum}`,
          },
        ]
      : [];
  return (
    <ArrayCanvas
      className="hk-board"
      steps={PAIR_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'target', v: String(s.target) },
        { k: 'sum', v: s.sum == null ? '—' : String(s.sum) },
        { k: 'checks', v: String(s.checked) },
        {
          k: 'pair',
          v: s.result ? `[${s.result[0]}, ${s.result[1]}]` : s.done ? 'none' : '…',
          ...(s.result ? { tone: 'yes' as const } : s.done ? { tone: 'no' as const } : {}),
        },
      ]}
    >
      <HashRow
        cells={cells}
        linkGutter
        links={link}
        pointers={[
          { at: s.left, label: 'left' },
          { at: s.right, label: 'right', tone: s.result ? 'good' : 'accent', side: 'left' },
        ]}
      />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<PairsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <ArrayPatternInspector
      rows={[
        ['target', s.target],
        ['left', s.left ?? '—'],
        ['right', s.right ?? '—'],
        ['sum', s.sum ?? '—'],
        ['pairs checked', s.checked],
        ['result', s.result ? `[${s.result.join(', ')}]` : s.done ? 'none' : '…'],
      ]}
    />
  );
}

export const manifestId = 'prep-arrays-two-sum';
export const approachId = 'brute-force-pairs';

export const simulator: AlternativeSimulator = {
  time: 'O(n²)',
  space: 'O(1)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PairsState | undefined;
    return s?.result
      ? { ok: true, label: `[${s.result.join(',')}]` }
      : { ok: false, label: 'no pair' };
  },
};
