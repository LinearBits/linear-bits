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
import { KVMap, type KVSpec, Pane, TokenRow, type TokenSpec } from './hash-family-kit';
import { OpBanner, dkMeta, dkSteps } from './design-family-kit';

interface PickIdxInput {
  nums: number[];
  target: number;
  /** Deterministic picks: each value is the random draw (0..cnt-1) for that target occurrence. */
  draws?: number[];
}

interface PickIdxState {
  nums: number[];
  target: number;
  i: number;
  cnt: number;
  res: number;
  op: string;
  picked: number | null;
  done: boolean;
}

function record({ nums, target, draws = [] }: PickIdxInput): Frame<PickIdxState>[] {
  let cnt = 0;
  let res = -1;
  let drawIdx = 0;

  const { emit, frames } = createPrepRecorder<PickIdxState>(() => ({
    nums: [...nums],
    target,
    i: 0,
    cnt,
    res,
    op: '',
    picked: null,
    done: false,
  }));

  emit(
    'INIT',
    `target=${target}`,
    `Random Pick Index: start with cnt=0, res=-1; only when nums[i] === target, increment cnt and replace res with i with probability 1/cnt.`,
    {},
  );

  for (let i = 0; i < nums.length; i++) {
    if (nums[i]! !== target) continue;
    cnt++;
    const draw = draws[drawIdx]! ?? 0;
    drawIdx++;
    const replace = draw === 0;
    if (replace) res = i;
    emit(
      'HIT',
      `i=${i} cnt=${cnt}`,
      `nums[${i}]=${target}: cnt→${cnt}. rand(0..${cnt - 1}) drew ${draw}${replace ? ` → res=${i}.` : `≠0 → keep res=${res}.`}`,
      { i, cnt, res, op: `@${i} cnt=${cnt}`, picked: replace ? i : null },
      replace ? 'good' : undefined,
    );
  }

  emit(
    'DONE',
    `index ${res}`,
    cnt === 0
      ? `Pick(${target}) → -1: the target never occurs.`
      : cnt === 1
        ? `Pick(${target}) → index ${res}, the only occurrence, every time.`
        : `Pick(${target}) → index ${res}; each of the ${cnt} occurrences is returned with probability 1/${cnt}.`,
    { op: 'done', res, picked: res, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<PickIdxState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;

  const step = s.done ? 3 : s.picked !== null && s.cnt > 0 ? 2 : s.cnt > 0 ? 1 : 0;

  const numTokens: TokenSpec[] = s.nums.map((v, idx) => {
    const isMatch = v === s.target;
    const isRes = idx === s.res;
    const isCur = s.cnt > 0 && idx === s.i && !s.done;
    return {
      id: `num-${idx}`,
      text: String(v),
      idx,
      sub: isRes
        ? isCur
          ? '★ REPLACED res'
          : '★ reservoir res'
        : isCur
          ? 'kept old res'
          : isMatch
            ? 'target==v'
            : 'skip',
      state: isRes ? 'hit' : isCur ? 'active' : isMatch ? 'stored' : 'visited',
    };
  });

  const reservoirEntries: KVSpec[] = [
    { k: 'target value', v: s.target, state: 'idle' },
    { k: 'occurrences seen (cnt)', v: s.cnt, state: s.cnt > 0 ? 'bumped' : 'idle' },
    {
      k: 'replace probability',
      v: s.cnt > 0 ? `1/${s.cnt} (rand(0..${s.cnt - 1}) == 0)` : '—',
      state: 'idle',
    },
    {
      k: 'reservoir winner (res)',
      v: s.res >= 0 ? `index ${s.res}` : '—',
      state: s.picked !== null ? 'hit' : 'idle',
    },
  ];

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'scan nums[i]; skip if nums[i] != target',
        'increment match counter cnt++',
        'draw rand(0..cnt-1); if 0 replace res = i (prob 1/cnt)',
        'return uniform reservoir index res',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'target', v: s.target, tone: 'now' },
        { k: 'cnt', v: s.cnt, tone: 'look' },
        { k: 'res', v: s.res >= 0 ? `idx ${s.res}` : '—', tone: 'good' },
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={
            s.done ? 'DONE' : s.picked !== null ? 'REPLACE RES' : s.cnt > 0 ? 'KEEP RES' : 'INIT'
          }
          sig={
            s.done
              ? `pick(${s.target}) → index ${s.res} (each of ${s.cnt} indices has prob 1/${s.cnt})`
              : s.cnt > 0
                ? `hit #${s.cnt} at nums[${s.i}] = ${s.target} → res = ${s.res}`
                : `Solution(nums) · pick(target = ${s.target})`
          }
          tone={s.done || s.picked !== null ? 'good' : 'now'}
          pills={[
            { label: 'target', value: s.target, tone: 'now' },
            { label: 'cnt', value: s.cnt, tone: 'look' },
            ...(s.cnt > 0
              ? [{ label: 'P(replace)', value: `1/${s.cnt}`, tone: 'mem' as const }]
              : []),
            ...(s.res >= 0 ? [{ label: 'res', value: `idx ${s.res}`, tone: 'good' as const }] : []),
          ]}
        />

        <Pane
          label={`Reservoir Scan over nums[0 .. ${s.nums.length - 1}] — O(1) Extra Space`}
          tag={s.res >= 0 ? `reservoir holds idx ${s.res}` : 'scanning for first match'}
          tagTone="good"
        >
          <TokenRow tokens={numTokens} />
        </Pane>

        <Pane
          label="Reservoir Sampling Invariant — Telescoping 1/k × k/(k+1) ... = 1/cnt"
          tag={s.cnt > 0 ? `uniform 1/${s.cnt}` : 'cnt = 0'}
          tagTone="mem"
        >
          <KVMap entries={reservoirEntries} />
        </Pane>
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<PickIdxState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="target" v={s.target} />
      <VizStatRow k="cnt" v={s.cnt} />
      <VizStatRow k="res" v={s.res} />
      <VizStatRow k="i" v={s.cnt > 0 ? s.i : '—'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-random-pick-index';
export const title = 'Random Pick Index';

const practiceQuiz: QuizQuestion[] = designPracticeQuiz('random-pick-index');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'rpi1',
      label: '[1,2,3,3,3] target=3 draws=[0,0,1]',
      value: { nums: [1, 2, 3, 3, 3], target: 3, draws: [0, 0, 1] },
    },
    {
      id: 'rpi2',
      label: '[4,9,4,4] target=4 draws=[0,1,0]',
      value: { nums: [4, 9, 4, 4], target: 4, draws: [0, 1, 0] },
      hint: 'The first match at index 0 stays after index 2, then the draw at index 3 replaces it. Each of indices 0, 2, and 3 is equally likely across random runs.',
    },
  ] satisfies SampleInput<PickIdxInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PickIdxState | undefined;
    return s?.done ? { ok: true, label: `index ${s.res}` } : { ok: false, label: 'incomplete' };
  },
};
