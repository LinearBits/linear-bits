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
import { OutputPill, type OutputItem, Pane, TokenRow, type TokenSpec } from './hash-family-kit';
import { IntervalTrack, OpBanner, dkMeta, dkSteps } from './design-family-kit';

interface PickWInput {
  weights: number[];
  /** Deterministic targets in [1, sum] for each PickIndex call. */
  targets: number[];
}

interface PickWState {
  weights: number[];
  prefix: number[];
  target: number;
  picked: number;
  picks: number[];
  op: string;
  done: boolean;
}

function record({ weights, targets }: PickWInput): Frame<PickWState>[] {
  const prefix: number[] = [];
  for (let i = 0; i < weights.length; i++) {
    prefix.push(i === 0 ? weights[0]! : prefix[i - 1]! + weights[i]!);
  }
  const total = prefix[prefix.length - 1]!;

  const { emit, frames } = createPrepRecorder<PickWState>(() => ({
    weights: [...weights],
    prefix: prefix.slice(),
    target: 0,
    picked: -1,
    picks: [],
    op: '',
    done: false,
  }));

  emit(
    'INIT',
    `sum=${total}`,
    `Random Pick with Weight: prefix = [${prefix.join(', ')}], so index i owns tickets prefix[i−1]+1 … prefix[i]. Each PickIndex draws a ticket in [1, ${total}] and lower-bound searches prefix.`,
    { prefix: prefix.slice() },
  );

  const picks: number[] = [];
  for (let t = 0; t < targets.length; t++) {
    const target = targets[t]!;
    let lo = 0;
    let hi = prefix.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (prefix[mid]! < target!) lo = mid + 1;
      else hi = mid;
    }
    const picked = lo;
    picks.push(picked);
    emit(
      'PICK',
      `ticket=${target} → ${picked}`,
      `PickIndex(): ticket ${target} of [1,${total}]. First prefix ≥ ${target} is prefix[${picked}]=${prefix[picked]!} → index ${picked} (weight ${weights[picked]!}).`,
      { target, picked, picks: picks.slice(), op: `pick → ${picked}` },
      'good',
    );
  }

  emit(
    'DONE',
    `picks [${picks.join(', ')}]`,
    `PickIndex calls returned [${picks.join(', ')}]; over many calls index i comes back with probability w[i]/${total}.`,
    { op: 'done', picks: picks.slice(), done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<PickWState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const total = s.prefix[s.prefix.length - 1] ?? 1;
  const step = s.done ? 3 : s.picked >= 0 ? 2 : s.target > 0 ? 1 : 0;

  const prefixTokens: TokenSpec[] = s.weights.map((w, i) => {
    const lo = i === 0 ? 1 : (s.prefix[i - 1] ?? 0) + 1;
    const hi = s.prefix[i] ?? w;
    const isHit = i === s.picked && !s.done;
    return {
      id: `pf-${i}`,
      text: `prefix[${i}]=${hi}`,
      idx: i,
      sub: `w=${w} · tickets [${lo}..${hi}]`,
      state: isHit ? 'hit' : 'stored',
    };
  });

  const outItems: OutputItem[] = s.picks.map((p, i) => ({
    text: `idx ${p}`,
    tag: `w=${s.weights[p] ?? 0}`,
    fresh: i === s.picks.length - 1 && prev?.picks.length !== s.picks.length,
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'precompute cumulative prefix[i] = prefix[i-1] + w[i]',
        'draw uniform ticket in [1, total]',
        'lower_bound binary search first prefix[i] >= ticket',
        'return index i (prob w[i]/total)',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'total weight', v: total, tone: 'mem' },
        ...(s.target > 0 ? [{ k: 'ticket', v: `${s.target}/${total}`, tone: 'now' as const }] : []),
        ...(s.picked >= 0 ? [{ k: 'picked idx', v: s.picked, tone: 'good' as const }] : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={s.done ? 'DONE' : s.picked >= 0 ? 'LOWER BOUND' : 'INIT'}
          sig={
            s.picked >= 0 && !s.done
              ? `pickIndex() [ticket=${s.target}] → first prefix >= ${s.target} is prefix[${s.picked}]=${s.prefix[s.picked]} → idx ${s.picked}`
              : s.done
                ? `Completed ${s.picks.length} weighted draws`
                : `Solution(w = [${s.weights.join(', ')}])`
          }
          tone={s.done || s.picked >= 0 ? 'good' : 'now'}
          pills={[
            { label: 'total sum', value: total, tone: 'mem' },
            ...(s.target > 0 ? [{ label: 'ticket', value: s.target, tone: 'now' as const }] : []),
            ...(s.picked >= 0
              ? [
                  {
                    label: 'picked',
                    value: `idx ${s.picked} (P=${s.weights[s.picked]}/${total})`,
                    tone: 'good' as const,
                  },
                ]
              : []),
          ]}
        />

        <Pane
          label={`Proportional Ticket Number Line — [1 .. ${total}]`}
          tag={
            s.target > 0 && !s.done
              ? `ticket #${s.target} lands in idx ${s.picked}`
              : `${s.weights.length} weighted buckets`
          }
          tagTone="good"
        >
          <IntervalTrack
            minCoord={0}
            maxCoord={total}
            segments={s.weights.map((w, i) => {
              const start = i === 0 ? 0 : (s.prefix[i - 1] ?? 0);
              const end = s.prefix[i] ?? start + w;
              return {
                start,
                end,
                label: `i=${i} (w=${w})`,
                tone: i === s.picked && !s.done ? 'now' : 'good',
              };
            })}
          />
        </Pane>

        <div className="hk-row">
          <Pane
            label="Cumulative Prefix Sums — prefix[i] = ∑ w[0..i]"
            tag="O(log n) binary search"
            tagTone="look"
          >
            <TokenRow tokens={prefixTokens} />
          </Pane>
          <OutputPill
            label="pickIndex() Return Stream"
            items={outItems}
            tone="good"
            emptyText="no picks yet"
          />
        </div>
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<PickWState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="target" v={s.target || '—'} />
      <VizStatRow k="picked" v={s.picked >= 0 ? s.picked : '—'} />
      <VizStatRow k="prefix" v={`[${s.prefix.join(', ')}]`} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-random-pick-with-weight';
export const title = 'Random Pick with Weight';

const practiceQuiz: QuizQuestion[] = designPracticeQuiz('random-pick-with-weight');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'rpw1',
      label: 'weights [1,3] · targets 1,4',
      value: { weights: [1, 3], targets: [1, 4] },
    },
    {
      id: 'rpw2',
      label: 'weights=[2,5,3], tickets=[1,2,3,7,8,10]',
      value: { weights: [2, 5, 3], targets: [1, 2, 3, 7, 8, 10] },
      hint: 'Prefix totals [2,7,10] assign tickets 1–2 to index 0, 3–7 to index 1, and 8–10 to index 2; the six test tickets yield [0,0,1,1,2,2].',
    },
  ] satisfies SampleInput<PickWInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PickWState | undefined;
    return s?.done
      ? { ok: true, label: `[${s.picks.join(', ')}]` }
      : { ok: false, label: 'incomplete' };
  },
};
