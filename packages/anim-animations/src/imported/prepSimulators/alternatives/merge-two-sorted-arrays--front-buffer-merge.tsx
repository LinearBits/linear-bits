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

interface MergeInput {
  a: number[];
  m: number;
  b: number[];
  n: number;
}

interface BufferState {
  a: number[];
  b: number[];
  m: number;
  n: number;
  left: number;
  right: number;
  /** The temporary buffer — the O(m + n) extra memory this method spends. */
  merged: number[];
  /** Buffer slots appended this frame: [from, to). */
  fresh: [number, number] | null;
  /** Comparing a[left] with b[right] this frame. */
  comparing: boolean;
  chose: 'a' | 'b' | null;
  /** The bulk tail append has consumed the rest of a / b (the pointers themselves do not move). */
  tailA: boolean;
  tailB: boolean;
  phase: 'merge' | 'tail' | 'copy';
  done: boolean;
}

function record({ a, m, b, n }: MergeInput): Frame<BufferState>[] {
  const work = a.slice();
  const merged: number[] = [];
  const { emit, frames } = createPrepRecorder<BufferState>(() => ({
    a: work.slice(),
    b,
    m,
    n,
    left: 0,
    right: 0,
    merged: merged.slice(),
    fresh: null,
    comparing: false,
    chose: null,
    tailA: false,
    tailB: false,
    phase: 'merge',
    done: false,
  }));

  emit(
    'INIT',
    `buffer ${m + n}`,
    `Set up a separate buffer for all m + n = ${m + n} values — the extra memory the in-place back-to-front merge avoids. Read both arrays from the front with left = 0 and right = 0.`,
    {},
  );

  let left = 0;
  let right = 0;
  while (left < m && right < n) {
    const takeA = work[left]! <= b[right]!;
    emit(
      'COMPARE',
      takeA
        ? `a[${left}]=${work[left]} ≤ b[${right}]=${b[right]}`
        : `a[${left}]=${work[left]} > b[${right}]=${b[right]}`,
      takeA
        ? `a[${left}] = ${work[left]} ≤ b[${right}] = ${b[right]}, so a's value is the smallest unread one${work[left] === b[right] ? ' (ties go to a, keeping the merge stable)' : ''}.`
        : `a[${left}] = ${work[left]} > b[${right}] = ${b[right]}, so b's value is the smallest unread one.`,
      { left, right, comparing: true, chose: takeA ? 'a' : 'b' },
    );
    if (takeA) {
      merged.push(work[left]!);
      left++;
      emit(
        'TAKE_A',
        `merged+=${merged[merged.length - 1]}`,
        `Append ${merged[merged.length - 1]} to the buffer (slot ${merged.length - 1}) and move left to ${left}.`,
        { left, right, fresh: [merged.length - 1, merged.length], chose: 'a' },
      );
    } else {
      merged.push(b[right]!);
      right++;
      emit(
        'TAKE_B',
        `merged+=${merged[merged.length - 1]}`,
        `Append ${merged[merged.length - 1]} to the buffer (slot ${merged.length - 1}) and move right to ${right}.`,
        { left, right, fresh: [merged.length - 1, merged.length], chose: 'b' },
      );
    }
  }

  const stop = left >= m ? `left = m = ${m}: a is used up` : `right = n = ${n}: b is used up`;
  const tailA = work.slice(left, m);
  const fromA = merged.length;
  merged.push(...tailA);
  emit(
    'TAIL_A',
    `+${tailA.length} from a`,
    tailA.length
      ? `${stop}, so the loop stops. Append a's unread values a[${left}..${m - 1}] = [${tailA.join(', ')}] to the buffer.`
      : `${stop}, so the loop stops. a has nothing left to append.`,
    {
      left,
      right,
      tailA: true,
      phase: 'tail',
      fresh: tailA.length ? [fromA, merged.length] : null,
    },
  );

  const tailB = b.slice(right, n);
  const fromB = merged.length;
  merged.push(...tailB);
  emit(
    'TAIL_B',
    `+${tailB.length} from b`,
    tailB.length
      ? `Append b's unread values b[${right}..${n - 1}] = [${tailB.join(', ')}]. The buffer now holds all ${merged.length} values in order.`
      : `b has nothing left to append. The buffer now holds all ${merged.length} values in order.`,
    {
      left,
      right,
      tailA: true,
      tailB: true,
      phase: 'tail',
      fresh: tailB.length ? [fromB, merged.length] : null,
    },
  );

  for (let k = 0; k < merged.length; k++) work[k] = merged[k]!;
  emit(
    'DONE',
    `a=[${work.join(',')}]`,
    `Copy the ${merged.length} buffered values back over a, front to back: a = [${work.join(', ')}]. Same O(m + n) time as the in-place merge, plus O(m + n) extra memory.`,
    { left, right, tailA: true, tailB: true, phase: 'copy', done: true },
    'good',
  );
  return frames;
}

const BUFFER_STEPS = [
  { id: 'compare', label: 'Compare' },
  { id: 'append', label: 'Append' },
  { id: 'copy', label: 'Copy back' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<BufferState>) {
  const s = frame.state;
  const replaced = useReplacedValues(s.a, previousFrame?.state.a);
  const total = s.m + s.n;
  const step = s.done ? 2 : s.merged.length > 0 || s.phase === 'tail' ? 1 : 0;
  const story = s.done
    ? `[${s.a.join(', ')}]`
    : s.comparing
      ? `${s.a[s.left]} vs ${s.b[s.right]}`
      : s.fresh
        ? `buffer += ${s.merged.slice(s.fresh[0], s.fresh[1]).join(', ')}`
        : s.phase === 'tail'
          ? 'nothing left'
          : 'read from the front';
  const isFresh = (index: number) => s.fresh !== null && index >= s.fresh[0] && index < s.fresh[1];
  return (
    <ArrayCanvas
      steps={BUFFER_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'left', v: String(s.left) },
        { k: 'right', v: String(s.right) },
        { k: 'buffer', v: `${s.merged.length}/${total}` },
        { k: 'extra memory', v: `${total} slots`, tone: 'no' as const },
      ]}
    >
      <Lane label="a">
        <Track n={s.a.length}>
          <Cells n={s.a.length}>
            {s.a.map((value, index) => (
              <Cell
                key={index}
                i={index}
                value={value}
                prev={replaced[index]}
                indexOutside
                tone={
                  s.done
                    ? 'is-good'
                    : index >= s.m || index < s.left || s.tailA
                      ? 'is-dim'
                      : index === s.left
                        ? s.comparing && s.chose === 'b'
                          ? 'is-bad'
                          : 'is-now'
                        : ''
                }
              />
            ))}
          </Cells>
          <Hopper at={!s.tailA && s.left < s.m ? s.left : null} label="left" />
        </Track>
      </Lane>
      <Lane label="b">
        <Track n={s.b.length}>
          <Cells n={s.b.length}>
            {s.b.map((value, index) => (
              <Cell
                key={index}
                i={index}
                value={value}
                tone={
                  s.tailB || index < s.right
                    ? 'is-dim'
                    : index === s.right
                      ? s.comparing && s.chose === 'a'
                        ? 'is-bad'
                        : 'is-now'
                      : ''
                }
              />
            ))}
          </Cells>
          <Hopper at={!s.tailB && s.right < s.n ? s.right : null} label="right" tone="good" />
        </Track>
      </Lane>
      <Lane label="merged">
        <Track n={total}>
          <Cells n={total}>
            {Array.from({ length: total }, (_, index) => {
              const filled = index < s.merged.length;
              return (
                <Cell
                  key={index}
                  i={index}
                  value={filled ? s.merged[index] : '·'}
                  tone={
                    !filled ? 'is-dim' : s.done ? 'is-dim' : isFresh(index) ? 'is-now' : 'is-good'
                  }
                />
              );
            })}
          </Cells>
        </Track>
      </Lane>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<BufferState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="left" v={s.left} />
      <VizStatRow k="a[left]" v={s.left < s.m ? s.a[s.left]! : '—'} />
      <VizStatRow k="right" v={s.right} />
      <VizStatRow k="b[right]" v={s.right < s.n ? s.b[s.right]! : '—'} />
      <VizStatRow k="merged" v={`[${s.merged.join(', ')}]`} />
      <VizStatRow k="result" v={s.done ? `[${s.a.join(', ')}]` : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-merge-two-sorted-arrays';
export const approachId = 'front-buffer-merge';

export const simulator: AlternativeSimulator = {
  time: 'O(m + n)',
  space: 'O(m + n)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as BufferState | undefined;
    if (!s) return { ok: false, label: 'no result' };
    const sorted = s.a.every((v, idx) => idx === 0 || s.a[idx - 1]! <= v);
    return { ok: sorted, label: `[${s.a.join(', ')}]` };
  },
};
