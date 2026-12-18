import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { designPracticeQuiz } from '../designPracticeQuizzes';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import {
  KVMap,
  type KVSpec,
  OutputPill,
  type OutputItem,
  Pane,
  TokenRow,
  type TokenSpec,
} from './hash-family-kit';
import { OpBanner, dkMeta, dkSteps } from './design-family-kit';

type RsOp =
  | { kind: 'insert'; val: number }
  | { kind: 'remove'; val: number }
  | { kind: 'getRandom' };

interface RsInput {
  ops: RsOp[];
  /** Deterministic "random" index for getRandom demos. */
  randomIdx?: number;
}

interface RsState {
  nums: number[];
  op: string;
  out: boolean | number | null;
  swapFrom: number | null;
  swapTo: number | null;
  active: number | null;
  /** Return value of every call so far. */
  outs: string[];
  done: boolean;
}

function record({ ops, randomIdx = 0 }: RsInput): Frame<RsState>[] {
  const nums: number[] = [];
  const idx = new Map<number, number>();
  const outs: string[] = [];

  const { emit, frames } = createPrepRecorder<RsState>(() => ({
    nums: nums.slice(),
    op: '',
    out: null,
    swapFrom: null,
    swapTo: null,
    active: null,
    outs: outs.slice(),
    done: false,
  }));

  emit(
    'INIT',
    'empty set',
    `RandomizedSet: a dynamic array of values plus a map val→index. Insert appends; Remove copies the last value into the hole, repairs its index and pops; GetRandom returns a uniformly random slot — each O(1) on average.`,
    {},
  );

  for (const o of ops) {
    if (o.kind === 'insert') {
      if (idx.has(o.val)) {
        outs.push('false');
        emit(
          'INSERT',
          `insert ${o.val} dup`,
          `Insert(${o.val}): already present → return false.`,
          { op: `insert ${o.val}`, out: false },
          'bad',
        );
        continue;
      }
      idx.set(o.val, nums.length);
      nums.push(o.val);
      outs.push('true');
      emit(
        'INSERT',
        `insert ${o.val}`,
        `Insert(${o.val}): append at index ${nums.length - 1}, map[${o.val}]=${nums.length - 1} → return true.`,
        { op: `insert ${o.val}`, out: true, active: nums.length - 1 },
        'good',
      );
    } else if (o.kind === 'remove') {
      const i = idx.get(o.val);
      if (i === undefined) {
        outs.push('false');
        emit(
          'REMOVE',
          `remove ${o.val} miss`,
          `Remove(${o.val}): not in map → return false.`,
          { op: `remove ${o.val}`, out: false },
          'bad',
        );
        continue;
      }
      const last = nums[nums.length - 1]!;
      const lastIdx = nums.length - 1;
      emit(
        'REMOVE',
        `swap ${o.val}`,
        i === lastIdx
          ? `Remove(${o.val}) at index ${i}: it already sits in the last slot, so the copy is a self-assignment.`
          : `Remove(${o.val}) at index ${i}: copy the last value ${last} from index ${lastIdx} into slot ${i} and repair map[${last}] = ${i}, so nothing shifts.`,
        { op: `remove ${o.val}`, swapFrom: i, swapTo: lastIdx, active: i },
      );
      nums[i]! = last;
      idx.set(last!, i);
      nums.pop();
      idx.delete(o.val);
      outs.push('true');
      emit(
        'REMOVE',
        `removed ${o.val}`,
        `Pop the last slot and delete map[${o.val}]. Array now [${nums.join(', ')}] → return true.`,
        { op: `remove ${o.val}`, out: true },
        'good',
      );
    } else {
      if (nums.length === 0) {
        emit(
          'RANDOM',
          'empty',
          `GetRandom on empty set — undefined in Go; demo skips.`,
          { op: 'getRandom' },
          'bad',
        );
        continue;
      }
      const pick = randomIdx % nums.length;
      outs.push(String(nums[pick]!));
      emit(
        'RANDOM',
        `pick idx ${pick}`,
        nums.length === 1
          ? `GetRandom: only index 0 is live, so every draw returns nums[0] = ${nums[0]!}.`
          : `GetRandom: draw an index from 0..${nums.length - 1} uniformly; this demo draws ${pick} → return nums[${pick}] = ${nums[pick]!}. A real run may return any of ${nums.join(', ')}.`,
        { op: 'getRandom', out: nums[pick]!, active: pick },
        'good',
      );
    }
  }

  emit(
    'DONE',
    `[${nums.join(',')}]`,
    `Done. Calls returned [${outs.join(', ')}]; the set holds {${nums.join(', ')}}.`,
    { op: 'done', done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<RsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const isSwap = s.swapFrom !== null && s.swapTo !== null;
  const step = s.done ? 3 : isSwap ? 2 : s.op.startsWith('getRandom') ? 2 : s.op ? 1 : 0;
  const tone = s.out === false ? 'bad' : s.out !== null ? 'good' : 'now';

  const arrayTokens: TokenSpec[] = s.nums.map((val, i) => {
    const isHole = i === s.swapFrom;
    const isTail = i === s.swapTo;
    const isAct = i === s.active;
    return {
      id: `slot-${i}`,
      text: String(val),
      idx: i,
      sub: isHole
        ? 'hole←last'
        : isTail
          ? 'last→hole'
          : isAct && s.op.startsWith('getRandom')
            ? 'RAND'
            : isAct
              ? 'slot'
              : `idx ${i}`,
      state: isAct && s.out !== false ? 'hit' : isHole || isTail ? 'active' : 'stored',
    };
  });

  const mapEntries: KVSpec[] = s.nums.map((val, i) => ({
    k: `val ${val}`,
    v: `idx ${i}`,
    state:
      i === s.active
        ? 'hit'
        : prev && prev.nums.indexOf(val) !== -1 && prev.nums.indexOf(val) !== i
          ? 'bumped'
          : prev && !prev.nums.includes(val)
            ? 'fresh'
            : 'idle',
  }));

  if (prev && prev.nums.length > s.nums.length) {
    const curSet = new Set(s.nums);
    for (const oldVal of prev.nums) {
      if (!curSet.has(oldVal)) {
        mapEntries.push({
          k: `val ${oldVal}`,
          v: 'popped',
          state: 'gone',
        });
      }
    }
  }

  const outItems: OutputItem[] = s.outs.map((o, i) => ({
    text: o,
    fresh: i === s.outs.length - 1 && prev?.outs.length !== s.outs.length,
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'lookup idx[val]',
        'append or swap-with-last',
        'pop & repair map',
        'uniform O(1)',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'size', v: s.nums.length, tone: 'mem' },
        { k: 'op', v: s.op || 'init', tone: 'now' },
        ...(s.out !== null
          ? [
              {
                k: 'return',
                v: String(s.out),
                tone: (s.out === false ? 'bad' : 'good') as 'bad' | 'good',
              },
            ]
          : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={
            s.done ? 'DONE' : isSwap ? 'SWAP-POP' : s.op.split(' ')[0]?.toUpperCase() || 'INIT'
          }
          sig={s.op || 'RandomizedSet()'}
          tone={tone}
          pills={[
            { label: 'len(nums)', value: s.nums.length, tone: 'mem' },
            ...(isSwap
              ? [
                  {
                    label: 'swap',
                    value: `nums[${s.swapFrom}] ← nums[${s.swapTo}]`,
                    tone: 'now' as const,
                  },
                ]
              : []),
            ...(s.out !== null
              ? [
                  {
                    label: 'return',
                    value: String(s.out),
                    tone: (s.out === false ? 'bad' : 'good') as 'bad' | 'good',
                  },
                ]
              : []),
          ]}
        />

        <Pane
          label="Dense Backing Array — nums[0 .. n-1] (Contiguous for O(1) getRandom)"
          tag={isSwap ? `copy slot ${s.swapTo} → ${s.swapFrom}` : `${s.nums.length} slots`}
          tagTone={isSwap ? 'now' : s.active !== null ? 'good' : 'look'}
        >
          {arrayTokens.length === 0 ? (
            <span className="hk-empty">array empty — insert(val) appends at index 0</span>
          ) : (
            <TokenRow tokens={arrayTokens} />
          )}
        </Pane>

        <div className="hk-row">
          <Pane
            label="Index Directory — idx[val] → array slot"
            tag="O(1) lookup & repair"
            tagTone="mem"
          >
            <KVMap entries={mapEntries} emptyText="index map empty" />
          </Pane>
          <OutputPill
            label="Call Return Transcript"
            items={outItems}
            tone={s.out === false ? 'bad' : 'good'}
            emptyText="no returns yet"
          />
        </div>
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<RsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="op" v={s.op || '—'} />
      <VizStatRow k="size" v={s.nums.length} />
      <VizStatRow k="result" v={s.out ?? '—'} />
      <VizStatRow k="array" v={s.nums.join(', ') || 'empty'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-insert-delete-getrandom-o1';
export const title = 'Insert Delete GetRandom O(1)';

const practiceQuiz: QuizQuestion[] = designPracticeQuiz('insert-delete-getrandom-o1');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'rs1',
      label: 'insert 1,2,3 · remove 2 · random',
      value: {
        ops: [
          { kind: 'insert', val: 1 },
          { kind: 'insert', val: 2 },
          { kind: 'insert', val: 3 },
          { kind: 'remove', val: 2 },
          { kind: 'getRandom' },
        ],
        randomIdx: 0,
      },
    },
    {
      id: 'rs2',
      label: 'duplicate insert · chained removes',
      value: {
        ops: [
          { kind: 'insert', val: 1 },
          { kind: 'insert', val: 1 },
          { kind: 'insert', val: 2 },
          { kind: 'insert', val: 3 },
          { kind: 'remove', val: 2 },
          { kind: 'remove', val: 3 },
          { kind: 'remove', val: 4 },
          { kind: 'getRandom' },
        ],
        randomIdx: 0,
      },
      hint: 'Expected [true, false, true, true, true, true, false, 1]: the repeated insert(1) and remove(4) return false; remove(2) moves 3 into slot 1, so remove(3) must look there (a stale map index points past the end); only 1 is left, so getRandom returns 1.',
    },
  ] satisfies SampleInput<RsInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as RsState | undefined;
    return s?.done
      ? { ok: true, label: `[${s.outs.join(', ')}]` }
      : { ok: false, label: 'incomplete' };
  },
};
