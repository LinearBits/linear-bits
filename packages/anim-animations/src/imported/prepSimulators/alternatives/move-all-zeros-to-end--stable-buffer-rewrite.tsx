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

interface ZerosInput {
  nums: number[];
}

type Phase = 'collect' | 'copy' | 'fill' | 'done';

interface StableBufferState {
  nums: number[];
  /** The nonZeros buffer (capacity len(nums), length grows with each append). */
  nonZeros: number[];
  phase: Phase;
  /** Read position in the collect pass. */
  i: number | null;
  /** Slot being zeroed in the fill pass. */
  fillAt: number | null;
  /** Value just appended this frame (collect pass). */
  appended: boolean;
  done: boolean;
}

function record({ nums: input }: ZerosInput): Frame<StableBufferState>[] {
  const nums = input.slice();
  const n = nums.length;
  const nonZeros: number[] = [];
  const { emit, frames } = createPrepRecorder<StableBufferState>(() => ({
    nums: nums.slice(),
    nonZeros: nonZeros.slice(),
    phase: 'collect',
    i: null,
    fillAt: null,
    appended: false,
    done: false,
  }));

  emit(
    'INIT',
    `cap ${n}`,
    `Make an empty buffer nonZeros with room for all ${n} values. Pass 1 collects the non-zeros into it in order; then they are copied back and the tail is zeroed.`,
    {},
  );

  for (let i = 0; i < n; i++) {
    const value = nums[i]!;
    if (value !== 0) {
      nonZeros.push(value);
      emit(
        'KEEP',
        `append ${value}`,
        `nums[${i}] = ${value} is non-zero, so append it: nonZeros = [${nonZeros.join(', ')}]. Appending keeps the original order.`,
        { i, appended: true },
      );
    } else {
      emit(
        'SKIP',
        `skip 0 @${i}`,
        `nums[${i}] = 0, so it is not appended. The buffer stays at ${nonZeros.length} value${nonZeros.length === 1 ? '' : 's'}.`,
        { i },
      );
    }
  }

  for (let i = 0; i < nonZeros.length; i++) nums[i] = nonZeros[i]!;
  const stale = n - nonZeros.length;
  emit(
    'COPY',
    `copy ${nonZeros.length}`,
    stale
      ? `Copy the buffer back over the first ${nonZeros.length} slots of nums. The last ${stale} slot${stale === 1 ? '' : 's'} still hold${stale === 1 ? 's' : ''} old values and must become 0.`
      : `Copy the buffer back over all ${n} slots of nums. There were no zeros, so nothing is left to fill.`,
    { phase: 'copy' },
  );

  for (let index = nonZeros.length; index < n; index++) {
    nums[index] = 0;
    emit(
      'FILL',
      `nums[${index}] = 0`,
      `nums[${index}] = 0. Every slot from index ${nonZeros.length} (the count of non-zeros) to the end belongs to a zero.`,
      { phase: 'fill', fillAt: index },
    );
  }

  emit(
    'DONE',
    `${nums.join(',')}`,
    `nums is rebuilt: [${nums.join(', ')}] — non-zeros in their original order, zeros at the end. Same answer as the in-place version, but the buffer cost up to ${n} extra slots.`,
    { phase: 'done', done: true },
    'good',
  );
  return frames;
}

const BUFFER_STEPS = [
  { id: 'collect', label: 'Collect' },
  { id: 'copy', label: 'Copy back' },
  { id: 'fill', label: 'Zero tail' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<StableBufferState>) {
  const s = frame.state;
  const n = s.nums.length;
  const kept = s.nonZeros.length;
  const replaced = useReplacedValues(s.nums, previousFrame?.state.nums);
  const step = s.done || s.phase === 'fill' ? 2 : s.phase === 'copy' ? 1 : 0;
  const here = s.i !== null ? s.nums[s.i] : null;
  const story = s.done
    ? `[${s.nums.join(', ')}]`
    : s.phase === 'fill'
      ? `zero at ${s.fillAt}`
      : s.phase === 'copy'
        ? `copy ${kept} back`
        : here === null
          ? 'empty buffer'
          : here === 0
            ? 'skip 0'
            : `append ${here}`;
  const collecting = s.phase === 'collect';
  return (
    <ArrayCanvas
      steps={BUFFER_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'read', v: s.i == null ? '—' : String(s.i) },
        { k: 'buffer', v: `${kept}/${n}` },
        { k: 'extra', v: `${n} slots` },
        { k: 'nums', v: `[${s.nums.join(',')}]`, ...(s.done ? { tone: 'yes' as const } : {}) },
      ]}
    >
      <Lane label="nums">
        <Track n={n}>
          <Cells n={n}>
            {s.nums.map((value, index) => {
              const tone = s.done
                ? value === 0
                  ? 'is-dim'
                  : 'is-good'
                : collecting
                  ? index === s.i
                    ? value === 0
                      ? 'is-bad'
                      : 'is-now'
                    : s.i !== null && index < s.i
                      ? 'is-dim'
                      : ''
                  : index === s.fillAt
                    ? 'is-now'
                    : index < kept
                      ? 'is-good'
                      : s.phase === 'fill' && s.fillAt !== null && index < s.fillAt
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
          <Hopper at={collecting ? s.i : null} label="i" />
          <Hopper at={s.phase === 'fill' ? s.fillAt : null} label="index" tone="good" side="left" />
        </Track>
      </Lane>
      <Lane label="nonZeros">
        <Track n={n}>
          <Cells n={n}>
            {Array.from({ length: n }, (_, index) => {
              const has = index < kept;
              const tone = !has
                ? 'is-dim'
                : s.done || s.phase === 'fill'
                  ? 'is-dim'
                  : s.appended && index === kept - 1
                    ? 'is-now'
                    : 'is-good';
              return (
                <Cell
                  key={index}
                  i={index}
                  value={has ? s.nonZeros[index]! : '·'}
                  tone={tone}
                  indexOutside
                />
              );
            })}
          </Cells>
        </Track>
      </Lane>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<StableBufferState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="phase" v={s.phase} />
      <VizStatRow k="i (read)" v={s.i ?? '—'} />
      <VizStatRow k="nonZeros" v={`[${s.nonZeros.join(', ')}]`} />
      <VizStatRow k="len / cap" v={`${s.nonZeros.length} / ${s.nums.length}`} />
      <VizStatRow k="fill index" v={s.fillAt ?? '—'} />
      <VizStatRow k="nums" v={`[${s.nums.join(', ')}]`} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-move-all-zeros-to-end';
export const approachId = 'stable-buffer-rewrite';

export const simulator: AlternativeSimulator = {
  time: 'O(n)',
  space: 'O(n)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as StableBufferState | undefined;
    if (!s) return { ok: false, label: 'no frames' };
    return { ok: true, label: `[${s.nums.join(',')}]` };
  },
};
