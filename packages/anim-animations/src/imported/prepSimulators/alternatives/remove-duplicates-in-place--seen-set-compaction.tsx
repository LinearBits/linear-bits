import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import {
  ArrayCanvas,
  Cell,
  Cells,
  Hopper,
  Track,
  useReplacedValues,
} from '../problems/array-canvas';
import type { AlternativeSimulator } from '../types';

interface RemoveDupInput {
  nums: number[];
}

type Step = 'init' | 'skip' | 'add' | 'write' | 'done';

interface SeenSetState {
  nums: number[];
  /** Values in the seen set, in insertion order. */
  seen: number[];
  write: number;
  i: number | null;
  /** What the current frame did with nums[i]. */
  step: Step;
  length: number | null;
  done: boolean;
}

function record({ nums: input }: RemoveDupInput): Frame<SeenSetState>[] {
  const nums = input.slice();
  const n = nums.length;
  const seen = new Set<number>();
  let write = 0;
  const { emit, frames } = createPrepRecorder<SeenSetState>(() => ({
    nums: nums.slice(),
    seen: [...seen],
    write,
    i: null,
    step: 'init',
    length: null,
    done: false,
  }));

  emit(
    'INIT',
    'seen = {}',
    `Make an empty set seen and set write = 0. Each value is kept only the first time it shows up — this never relies on the array being sorted, but the set can grow to ${n} entries.`,
    {},
  );

  for (let i = 0; i < n; i++) {
    const value = nums[i]!;
    if (seen.has(value)) {
      emit(
        'SKIP',
        `dup ${value}`,
        `nums[${i}] = ${value} is already in seen, so it is a duplicate: continue without writing. write stays at ${write}.`,
        { i, step: 'skip' },
        'bad',
      );
      continue;
    }
    seen.add(value);
    emit(
      'ADD',
      `seen += ${value}`,
      `nums[${i}] = ${value} is not in seen yet — the first time it appears. Add it, so seen now holds ${seen.size} value${seen.size === 1 ? '' : 's'}.`,
      { i, step: 'add' },
    );
    nums[write] = value;
    write++;
    emit(
      'WRITE',
      `nums[${write - 1}]=${value}`,
      write - 1 === i
        ? `nums[${write - 1}] = ${value}: write equals the read index, so the value stays where it is. Advance write to ${write}.`
        : `nums[${write - 1}] = ${value}: compact it down into the next free slot. Advance write to ${write}.`,
      { i, step: 'write' },
      'good',
    );
  }

  emit(
    'DONE',
    `length ${write}`,
    `The scan is finished. ${write} distinct value${write === 1 ? '' : 's'} sit in nums[0..${Math.max(write - 1, 0)}], and seen holds the same ${seen.size}. Return write = ${write}.`,
    { step: 'done', length: write, done: true },
    'good',
  );
  return frames;
}

const SEEN_STEPS = [
  { id: 'check', label: 'Check seen' },
  { id: 'write', label: 'Write' },
  { id: 'len', label: 'Length' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<SeenSetState>) {
  const s = frame.state;
  const n = s.nums.length;
  const replaced = useReplacedValues(s.nums, previousFrame?.state.nums);
  const step = s.done ? 2 : s.step === 'write' ? 1 : 0;
  const here = s.i !== null ? s.nums[s.i] : null;
  const story = s.done
    ? `length ${s.length}`
    : s.step === 'skip'
      ? `${here} seen before`
      : s.step === 'add'
        ? `${here} is new`
        : s.step === 'write'
          ? `write ${s.nums[s.write - 1]}`
          : 'empty set';
  const writeAt = s.done ? null : s.write < n ? s.write : null;
  return (
    <ArrayCanvas
      steps={SEEN_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'read', v: s.i == null ? '—' : String(s.i) },
        { k: 'write', v: String(s.write) },
        { k: 'seen', v: `${s.seen.length} value${s.seen.length === 1 ? '' : 's'}` },
        {
          k: 'length',
          v: String(s.length ?? s.write),
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <Track n={n}>
        <Cells n={n}>
          {s.nums.map((value, index) => {
            const tone = s.done
              ? index < s.write
                ? 'is-good'
                : 'is-dim'
              : s.step === 'write' && index === s.write - 1
                ? 'is-good'
                : index === s.i
                  ? s.step === 'skip'
                    ? 'is-bad'
                    : 'is-now'
                  : index < s.write
                    ? 'is-window'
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
        <Hopper at={s.done ? null : s.i} label="i" side="right" />
        <Hopper at={writeAt} label="write" tone="good" side="left" />
      </Track>
      <div className="ac-chips" aria-label="seen set">
        <em>seen</em>
        {s.seen.length === 0 ? (
          <i>empty</i>
        ) : (
          s.seen.map((value) => (
            <i
              key={value}
              className={
                !s.done && here === value && (s.step === 'skip' || s.step === 'add')
                  ? 'is-good'
                  : undefined
              }
            >
              {value}
            </i>
          ))
        )}
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<SeenSetState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="i (read)" v={s.i ?? '—'} />
      <VizStatRow k="nums[i]" v={s.i !== null ? s.nums[s.i]! : '—'} />
      <VizStatRow k="write" v={s.write} />
      <VizStatRow k="seen" v={`{${s.seen.join(', ')}}`} />
      <VizStatRow k="length" v={s.length ?? '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-remove-duplicates-in-place';
export const approachId = 'seen-set-compaction';

export const simulator: AlternativeSimulator = {
  time: 'O(n)',
  space: 'O(n)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SeenSetState | undefined;
    return { ok: true, label: `length ${s?.length ?? 0}` };
  },
};
