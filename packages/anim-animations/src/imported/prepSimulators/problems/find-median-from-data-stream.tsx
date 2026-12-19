import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { designPracticeQuiz } from '../designPracticeQuizzes';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import type { DualHeapMedianState } from '@linear-anim/runtime';
import { recordDualHeapMedian } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { OutputPill, type OutputItem } from './hash-family-kit';
import { DualHeapScale, OpBanner, dkMeta, dkSteps } from './design-family-kit';

interface MedianInput {
  nums: number[];
}

type MedianState = DualHeapMedianState;

function record({ nums }: MedianInput): Frame<MedianState>[] {
  return recordDualHeapMedian(nums, {
    initCaption:
      "Find Median from Data Stream: max-heap `low` holds the smaller half, min-heap `high` the larger. Each addNum pushes into low, moves low's top to high, and moves high's top back if high grew larger.",
    trackMedians: true,
    doneCaption: (_final, medians) =>
      `Stream complete. findMedian after each addNum: [${medians.join(', ')}].`,
  });
}

function View({ frame, previousFrame }: PluginViewProps<MedianState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const step = s.done ? 3 : s.median !== null ? 2 : s.added !== null ? 1 : 0;
  const medians = s.medians ?? [];
  const outItems: OutputItem[] = medians.map((m, i) => ({
    text: String(m),
    fresh: i === medians.length - 1 && (prev?.medians?.length ?? 0) !== medians.length,
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'push to low (max-heap)',
        'move low.top → high',
        'rebalance if |high| > |low|',
        'read median O(1)',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: '|low|', v: s.low.length, tone: 'look' },
        { k: '|high|', v: s.high.length, tone: 'mem' },
        ...(s.median !== null ? [{ k: 'median', v: s.median, tone: 'good' as const }] : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={s.done ? 'DONE' : (s.op || 'INIT').toUpperCase()}
          sig={
            s.added !== null
              ? `addNum(${s.added}) → findMedian() = ${s.median ?? '…'}`
              : s.done
                ? `Stream complete (${s.low.length + s.high.length} numbers)`
                : 'MedianFinder()'
          }
          tone={s.done || s.median !== null ? 'good' : 'now'}
          pills={[
            {
              label: 'balance',
              value: `|low|=${s.low.length} vs |high|=${s.high.length}`,
              tone: 'look',
            },
            ...(s.median !== null
              ? [
                  {
                    label: 'median',
                    value:
                      s.low.length > s.high.length
                        ? `low[0] = ${s.median}`
                        : `(${s.low[0]} + ${s.high[0]}) / 2 = ${s.median}`,
                    tone: 'good' as const,
                  },
                ]
              : []),
          ]}
        />

        <DualHeapScale
          leftTitle="Lower Half — low (Max-Heap)"
          leftBadge={s.low.length ? `root max = ${s.low[0]}` : 'empty'}
          leftHighlight={s.highlightLow}
          leftItems={s.low.map((v, i) => ({
            id: `low-${i}`,
            label: v,
            sub: i === 0 ? 'MAX ROOT' : `#${i}`,
            top: i === 0,
            tone: i === 0 && s.highlightLow ? 'now' : 'look',
          }))}
          rightTitle="Upper Half — high (Min-Heap)"
          rightBadge={s.high.length ? `root min = ${s.high[0]}` : 'empty'}
          rightHighlight={s.highlightHigh}
          rightItems={s.high.map((v, i) => ({
            id: `high-${i}`,
            label: v,
            sub: i === 0 ? 'MIN ROOT' : `#${i}`,
            top: i === 0,
            tone: i === 0 && s.highlightHigh ? 'now' : 'mem',
          }))}
        />

        <OutputPill
          label="Running Median Stream — findMedian()"
          items={outItems}
          tone="good"
          emptyText="awaiting first addNum(x)"
        />
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<MedianState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="low size" v={s.low.length} />
      <VizStatRow k="high size" v={s.high.length} />
      <VizStatRow k="low top" v={s.low[0]! ?? '—'} />
      <VizStatRow k="high top" v={s.high[0]! ?? '—'} />
      <VizStatRow k="median" v={s.median ?? '—'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-find-median-from-data-stream';
export const title = 'Find Median From Data Stream';

const practiceQuiz: QuizQuestion[] = designPracticeQuiz('find-median-from-data-stream');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'med1',
      label: '1, 2, 3, 4, 5',
      value: { nums: [1, 2, 3, 4, 5] },
    },
    {
      id: 'med2',
      label: '5, 15, 1, 3',
      value: { nums: [5, 15, 1, 3] },
    },
    {
      id: 'med3',
      label: '4, 1, -2, -5, -7 (falling)',
      value: { nums: [4, 1, -2, -5, -7] },
      hint: 'Medians [4, 2.5, 1, -0.5, -2]: each new value is the smallest so far and must end up in low. Pushing into high and only evening the sizes leaves 1 in high while 4 sits in low, so the third findMedian wrongly returns 4.',
    },
  ] satisfies SampleInput<MedianInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MedianState | undefined;
    return s?.done && s.median != null
      ? { ok: true, label: `[${(s.medians ?? []).join(', ')}]` }
      : { ok: false, label: 'incomplete' };
  },
};
