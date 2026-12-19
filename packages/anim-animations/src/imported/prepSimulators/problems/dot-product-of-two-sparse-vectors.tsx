import practiceQuiz from '@linearbits/course-design/problem-quizzes/dot-product-of-two-sparse-vectors' with { type: 'json' };
import {
  type QuizQuestion,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { Pane, TokenRow, type TokenSpec } from './hash-family-kit';
import { OpBanner, dkMeta, dkSteps } from './design-family-kit';

interface SparseInput {
  nums1: number[];
  nums2: number[];
}

interface SparseState {
  pairs1: [number, number][];
  pairs2: [number, number][];
  i: number;
  j: number;
  acc: number;
  op: string;
  result: number | null;
  done: boolean;
}

function toPairs(nums: number[]): [number, number][] {
  const pairs: [number, number][] = [];
  for (let i = 0; i < nums.length; i++) if (nums[i]! !== 0) pairs.push([i, nums[i]!]);
  return pairs;
}

function record({ nums1, nums2 }: SparseInput): Frame<SparseState>[] {
  const pairs1 = toPairs(nums1);
  const pairs2 = toPairs(nums2);
  let i = 0;
  let j = 0;
  let acc = 0;

  const { emit, frames } = createPrepRecorder<SparseState>(() => ({
    pairs1: [...pairs1],
    pairs2: [...pairs2],
    i,
    j,
    acc,
    op: '',
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `${pairs1.length}+${pairs2.length} pairs`,
    'Keep only nonzero pairs in index order. Equal indexes multiply; the smaller index steps alone.',
    {},
  );

  while (i < pairs1.length && j < pairs2.length) {
    const [i1, v1] = pairs1[i]!;
    const [i2, v2] = pairs2[j]!;
    if (i1 === i2) {
      const prod = v1 * v2;
      acc += prod;
      emit(
        'MATCH',
        `idx ${i1}: ${v1}×${v2}`,
        `Index ${i1} in both: ${v1}×${v2}=${prod}. Running sum → ${acc}.`,
        { op: `match @${i1}`, i, j, acc },
        'good',
      );
      i++;
      j++;
    } else if (i1 < i2) {
      emit(
        'SKIP',
        `skip v1 @${i1}`,
        `Index ${i1} < ${i2}: index ${i1} is only in vec1 (vec2's cursor is already past it), so advance i.`,
        {
          op: `skip v1 @${i1}`,
          i,
          j,
        },
      );
      i++;
    } else {
      emit(
        'SKIP',
        `skip v2 @${i2}`,
        `Index ${i2} < ${i1}: index ${i2} is only in vec2 (vec1's cursor is already past it), so advance j.`,
        {
          op: `skip v2 @${i2}`,
          i,
          j,
        },
      );
      j++;
    }
  }

  const left = pairs1.length - i + (pairs2.length - j);
  emit(
    'DONE',
    `dot=${acc}`,
    `Dot product = ${acc}. Only indices stored in both vectors contributed${
      left > 0
        ? `; the walk stopped once one list ran out, leaving ${left} pair${left === 1 ? '' : 's'} that could not match anything`
        : ''
    }.`,
    { op: 'done', result: acc, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<SparseState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;

  const isMatch = s.op.startsWith('match');
  const isSkip = s.op.startsWith('skip');
  const step = s.done ? 3 : isMatch ? 2 : isSkip ? 1 : 0;

  const p1Tokens: TokenSpec[] = s.pairs1.map(([idx, val], k) => ({
    id: `p1-${k}`,
    text: `@${idx}: ${val}`,
    idx: k,
    sub: k === s.i ? (isMatch ? 'MATCH · i' : '← i') : k < s.i ? 'done' : `p1[${k}]`,
    state: k === s.i && isMatch ? 'hit' : k === s.i ? 'active' : k < s.i ? 'visited' : 'stored',
  }));

  const p2Tokens: TokenSpec[] = s.pairs2.map(([idx, val], k) => ({
    id: `p2-${k}`,
    text: `@${idx}: ${val}`,
    idx: k,
    sub: k === s.j ? (isMatch ? 'MATCH · j' : '← j') : k < s.j ? 'done' : `p2[${k}]`,
    state: k === s.j && isMatch ? 'hit' : k === s.j ? 'active' : k < s.j ? 'visited' : 'stored',
  }));

  const cur1 = s.pairs1[s.i];
  const cur2 = s.pairs2[s.j];

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'compress nonzero entries to (idx, val) pairs',
        'compare i1 = p1[i].idx vs i2 = p2[j].idx',
        'if i1 == i2: acc += v1 * v2, step both',
        'else advance smaller index cursor only',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'i / j', v: `${s.i} / ${s.j}`, tone: 'now' },
        { k: 'acc', v: s.acc, tone: 'good' },
        ...(s.result !== null ? [{ k: 'dotProduct', v: s.result, tone: 'good' as const }] : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={s.done ? 'DONE' : isMatch ? 'INDEX MATCH' : isSkip ? 'ADVANCE SMALLER' : 'INIT'}
          sig={
            s.done
              ? `dotProduct(vec2) = ${s.result}`
              : cur1 && cur2
                ? `compare idx ${cur1[0]} (val=${cur1[1]}) vs idx ${cur2[0]} (val=${cur2[1]})`
                : `SparseVector(${s.pairs1.length} + ${s.pairs2.length} nonzero pairs)`
          }
          tone={isMatch || s.done ? 'good' : 'now'}
          pills={[
            { label: 'cursor i', value: `${s.i}/${s.pairs1.length}`, tone: 'look' },
            { label: 'cursor j', value: `${s.j}/${s.pairs2.length}`, tone: 'mem' },
            { label: 'running sum', value: s.acc, tone: 'good' },
          ]}
        />

        <Pane
          label="Sparse Vector 1 — Nonzero (index : value) Pairs"
          tag={cur1 ? `i=${s.i} (@idx ${cur1[0]})` : `i=${s.i} (end)`}
          tagTone={isMatch ? 'good' : 'look'}
        >
          {p1Tokens.length === 0 ? (
            <span className="hk-empty">all zeros — empty pair list</span>
          ) : (
            <TokenRow tokens={p1Tokens} />
          )}
        </Pane>

        <Pane
          label="Sparse Vector 2 — Nonzero (index : value) Pairs"
          tag={cur2 ? `j=${s.j} (@idx ${cur2[0]})` : `j=${s.j} (end)`}
          tagTone={isMatch ? 'good' : 'mem'}
        >
          {p2Tokens.length === 0 ? (
            <span className="hk-empty">all zeros — empty pair list</span>
          ) : (
            <TokenRow tokens={p2Tokens} />
          )}
        </Pane>
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<SparseState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state as SparseState;
  return (
    <VizInspector>
      <VizStatRow k="i" v={s.i} />
      <VizStatRow k="j" v={s.j} />
      <VizStatRow k="acc" v={s.acc} />
      <VizStatRow k="result" v={s.result ?? '—'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-dot-product-of-two-sparse-vectors';
export const title = 'Dot Product of Two Sparse Vectors';

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz as QuizQuestion[] },
  inputs: [
    {
      id: 'sp1',
      label: '[1,0,0,2,3] · [0,3,0,4,0]',
      value: { nums1: [1, 0, 0, 2, 3], nums2: [0, 3, 0, 4, 0] },
    },
    {
      id: 'sp2',
      label: '[2,3,0,5,0] · [0,4,0,6,7]',
      hint: 'Returns 42 = 3·4 + 5·6. Index 0 is only in the first vector and index 4 only in the second. Advancing both cursors on a mismatch would skip both matches and return 0, and zipping the pair lists by position would return 61.',
      value: { nums1: [2, 3, 0, 5, 0], nums2: [0, 4, 0, 6, 7] },
    },
    {
      id: 'sp3',
      label: '[0,0,0] · [1,2,3]',
      hint: 'Returns 0: the first vector has no nonzero entry, so its pair list is empty and the walk never starts.',
      value: { nums1: [0, 0, 0], nums2: [1, 2, 3] },
    },
  ] satisfies SampleInput<SparseInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SparseState | undefined;
    return s?.done ? { ok: true, label: `${s.result}` } : { ok: false, label: 'incomplete' };
  },
};
