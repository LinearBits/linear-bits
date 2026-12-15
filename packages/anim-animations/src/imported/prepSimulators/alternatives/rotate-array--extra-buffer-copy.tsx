import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import {
  ArrayCanvas,
  Cell,
  Cells,
  Hopper,
  Lane,
  Track,
  useReplacedValues,
} from '../problems/array-canvas';
import type { AlternativeSimulator } from '../types';

interface RotateInput {
  nums: number[];
  k: number;
}

type Phase = 'init' | 'alloc' | 'place' | 'done';

interface BufferRotateState {
  nums: number[];
  rotated: number[];
  /** Which buffer slots have been written; unwritten slots still hold make()'s zero. */
  filled: boolean[];
  k: number;
  rawK: number;
  phase: Phase;
  index: number | null;
  target: number | null;
  done: boolean;
}

function record({ nums: input, k: rawK }: RotateInput): Frame<BufferRotateState>[] {
  const nums = input.slice();
  const n = nums.length;
  let k = rawK;
  let rotated: number[] = [];
  let filled: boolean[] = [];
  const { emit, frames } = createPrepRecorder<BufferRotateState>(() => ({
    nums: nums.slice(),
    rotated: rotated.slice(),
    filled: filled.slice(),
    k,
    rawK,
    phase: 'init',
    index: null,
    target: null,
    done: false,
  }));

  if (n === 0) {
    emit(
      'DONE',
      'empty',
      'The array is empty, so there is nothing to rotate — return right away.',
      { phase: 'done', done: true },
      'good',
    );
    return frames;
  }

  k = ((rawK % n) + n) % n;
  emit(
    'INIT',
    `k=${rawK} → ${k}`,
    rawK === k
      ? `Rotate right by ${rawK}. k %= n keeps ${rawK} % ${n} = ${k}, since a shift of n is a full lap that changes nothing.`
      : `Rotate right by ${rawK}. A shift of n = ${n} is a full lap that changes nothing, so k %= n leaves ${rawK} % ${n} = ${k}.`,
    { phase: 'init' },
  );

  rotated = new Array<number>(n).fill(0);
  filled = new Array<boolean>(n).fill(false);
  emit(
    'ALLOC',
    `rotated[${n}]`,
    `Allocate a second array rotated of length ${n}. Instead of swapping in place, each value is written straight to its final slot here — at the cost of ${n} extra slots.`,
    { phase: 'alloc' },
  );

  for (let index = 0; index < n; index++) {
    const value = nums[index]!;
    const target = (index + k) % n;
    rotated[target] = value;
    filled[target] = true;
    const wraps = index + k >= n;
    emit(
      'PLACE',
      `rotated[${target}]=${value}`,
      wraps
        ? `index ${index} holds ${value}. (${index}+${k}) % ${n} = ${target}: the shift runs past the end and wraps to the front, so rotated[${target}] = ${value}.`
        : `index ${index} holds ${value}. Shifting right by ${k} lands it at (${index}+${k}) % ${n} = ${target}, so rotated[${target}] = ${value}.`,
      { phase: 'place', index, target },
    );
  }

  for (let index = 0; index < n; index++) nums[index] = rotated[index]!;
  emit(
    'DONE',
    `[${nums.join(',')}]`,
    `Every slot of rotated is filled. Copy it back over nums: [${nums.join(', ')}] — rotated right by ${k}. One pass and one copy, but O(n) extra memory.`,
    { phase: 'done', done: true },
    'good',
  );
  return frames;
}

const BUFFER_STEPS = [
  { id: 'norm', label: 'k %= n' },
  { id: 'place', label: 'Place' },
  { id: 'copy', label: 'Copy back' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<BufferRotateState>) {
  const s = frame.state;
  const n = s.nums.length;
  const replaced = useReplacedValues(s.nums, previousFrame?.state.nums);
  const step = s.done ? 2 : s.phase === 'place' ? 1 : 0;
  const placed = s.filled.filter(Boolean).length;
  const story = s.done
    ? `rotated by ${s.k}`
    : s.target !== null && s.index !== null
      ? `${s.nums[s.index]} → slot ${s.target}`
      : s.phase === 'alloc'
        ? `buffer of ${n}`
        : `k = ${s.k}`;
  return (
    <ArrayCanvas
      steps={BUFFER_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'k', v: String(s.k) },
        { k: 'buffer', v: s.rotated.length ? `${placed}/${n} placed` : '—' },
        { k: 'extra', v: s.rotated.length ? `${n} slots` : '0' },
        { k: 'nums', v: `[${s.nums.join(',')}]`, ...(s.done ? { tone: 'yes' as const } : {}) },
      ]}
    >
      <Lane label="nums">
        <Track n={n}>
          <Cells n={n}>
            {s.nums.map((value, index) => {
              const tone = s.done
                ? 'is-good'
                : index === s.index
                  ? 'is-now'
                  : s.index !== null && index < s.index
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
          <Hopper at={s.done ? null : s.index} label="index" />
        </Track>
      </Lane>
      {s.rotated.length ? (
        <Lane label="rotated">
          <Track n={n}>
            <Cells n={n}>
              {s.rotated.map((value, index) => {
                const tone = s.done
                  ? 'is-dim'
                  : index === s.target
                    ? 'is-now'
                    : s.filled[index]
                      ? 'is-good'
                      : 'is-dim';
                return <Cell key={index} i={index} value={value} tone={tone} indexOutside />;
              })}
            </Cells>
            <Hopper at={s.done ? null : s.target} label="slot" tone="good" side="left" />
          </Track>
        </Lane>
      ) : null}
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<BufferRotateState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="raw k" v={s.rawK} />
      <VizStatRow k="effective k" v={s.k} />
      <VizStatRow k="index" v={s.index ?? '—'} />
      <VizStatRow k="target" v={s.target ?? '—'} />
      <VizStatRow k="rotated" v={s.rotated.length ? `[${s.rotated.join(',')}]` : '—'} />
      <VizStatRow k="nums" v={`[${s.nums.join(',')}]`} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-rotate-array';
export const approachId = 'extra-buffer-copy';

export const simulator: AlternativeSimulator = {
  time: 'O(n)',
  space: 'O(n)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as BufferRotateState | undefined;
    return s ? { ok: true, label: `[${s.nums.join(',')}]` } : { ok: false, label: 'no result' };
  },
};
