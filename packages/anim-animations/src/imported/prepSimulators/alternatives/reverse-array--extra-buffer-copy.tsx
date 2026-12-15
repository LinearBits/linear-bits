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

interface ReverseArrayInput {
  nums: number[];
}

interface BufferReverseState {
  nums: number[];
  reversed: number[];
  /** Which buffer slots have been written; unwritten slots still hold make()'s zero. */
  filled: boolean[];
  index: number | null;
  target: number | null;
  done: boolean;
}

function record({ nums: input }: ReverseArrayInput): Frame<BufferReverseState>[] {
  const nums = input.slice();
  const n = nums.length;
  const reversed = new Array<number>(n).fill(0);
  const filled = new Array<boolean>(n).fill(false);
  const { emit, frames } = createPrepRecorder<BufferReverseState>(() => ({
    nums: nums.slice(),
    reversed: reversed.slice(),
    filled: filled.slice(),
    index: null,
    target: null,
    done: false,
  }));

  emit(
    'INIT',
    `reversed[${n}]`,
    `Allocate a second array reversed of length ${n}. No swapping: each value is copied straight to its mirrored slot there, at the cost of ${n} extra slots.`,
    {},
  );

  for (let index = 0; index < n; index++) {
    const value = nums[index]!;
    const target = n - 1 - index;
    reversed[target] = value;
    filled[target] = true;
    emit(
      'PLACE',
      `reversed[${target}]=${value}`,
      `index ${index} holds ${value}. Its mirror slot is n − 1 − index = ${n} − 1 − ${index} = ${target}, so reversed[${target}] = ${value}.`,
      { index, target },
    );
  }

  for (let index = 0; index < n; index++) nums[index] = reversed[index]!;
  emit(
    'DONE',
    `[${nums.join(',')}]`,
    `Every slot of reversed is filled. Copy it back over nums: [${nums.join(', ')}]. ${n} writes plus a ${n}-slot copy — O(n) time, but O(n) extra memory.`,
    { done: true },
    'good',
  );
  return frames;
}

const BUFFER_STEPS = [
  { id: 'alloc', label: 'Buffer' },
  { id: 'mirror', label: 'Mirror' },
  { id: 'copy', label: 'Copy back' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<BufferReverseState>) {
  const s = frame.state;
  const n = s.nums.length;
  const replaced = useReplacedValues(s.nums, previousFrame?.state.nums);
  const step = s.done ? 2 : s.index !== null ? 1 : 0;
  const placed = s.filled.filter(Boolean).length;
  const story = s.done
    ? `[${s.nums.join(', ')}]`
    : s.index !== null && s.target !== null
      ? `${s.index} → ${s.target}`
      : `buffer of ${n}`;
  return (
    <ArrayCanvas
      steps={BUFFER_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'index', v: s.index == null ? '—' : String(s.index) },
        { k: 'buffer', v: `${placed}/${n} placed` },
        { k: 'extra', v: `${n} slots` },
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
      <Lane label="reversed">
        <Track n={n}>
          <Cells n={n}>
            {s.reversed.map((value, index) => {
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
          <Hopper at={s.done ? null : s.target} label="mirror" tone="good" side="left" />
        </Track>
      </Lane>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<BufferReverseState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="length" v={s.nums.length} />
      <VizStatRow k="index" v={s.index ?? '—'} />
      <VizStatRow k="mirror slot" v={s.target ?? '—'} />
      <VizStatRow k="reversed" v={`[${s.reversed.join(', ')}]`} />
      <VizStatRow k="nums" v={`[${s.nums.join(', ')}]`} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-reverse-array';
export const approachId = 'extra-buffer-copy';

export const simulator: AlternativeSimulator = {
  time: 'O(n)',
  space: 'O(n)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as BufferReverseState | undefined;
    return s ? { ok: true, label: `[${s.nums.join(',')}]` } : { ok: false, label: 'no result' };
  },
};
