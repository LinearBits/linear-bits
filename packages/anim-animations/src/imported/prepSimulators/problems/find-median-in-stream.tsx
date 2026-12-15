import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailStack,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';
import type { DualHeapMedianState } from '@linear-anim/runtime';
import { recordDualHeapMedian } from '@linear-anim/runtime';
import { DualHeapBoard } from '@linear-anim/runtime';

interface MedianStreamInput {
  nums: number[];
}

type MedianStreamState = DualHeapMedianState & { medians: number[] };

function record({ nums }: MedianStreamInput): Frame<MedianStreamState>[] {
  return recordDualHeapMedian(nums, {
    initCaption:
      "Find median in stream: max-heap `low` holds the smaller half, min-heap `high` the larger. pushLow(v), move low's top to high, rebalance if needed.",
    trackMedians: true,
    doneCaption: (_final, medians) =>
      `Stream complete. Median after each add: [${medians.join(', ')}].`,
  }) as Frame<MedianStreamState>[];
}

function View({ frame }: PluginViewProps<MedianStreamState>) {
  const s = frame.state;
  const rail = (
    <>
      <RailGroup label="step">
        <RailStat k="op" v={s.op || '—'} />
        {s.added !== null && <RailStat k="added" v={s.added} tone="accent" />}
        <RailStat k="median" v={s.median ?? '—'} tone={s.done ? 'good' : 'accent'} />
      </RailGroup>
      <RailStack label="medians" items={(s.medians ?? []).map(String)} highlightEnd="bottom" />
    </>
  );
  return (
    <VizStage rail={rail} railWidth={130}>
      <DualHeapBoard
        low={s.low}
        high={s.high}
        highlightLow={s.highlightLow}
        highlightHigh={s.highlightHigh}
        median={s.done ? null : s.median}
      />
      {s.done && (
        <RailResult
          label="median after each add"
          value={`[${(s.medians ?? []).join(', ')}]`}
          tone="good"
        />
      )}
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<MedianStreamState>) {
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

export const manifestId = 'prep-streams-io-find-median-in-stream';
export const title = 'Find median in stream';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-streams-io-find-median-in-stream');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'mis1', label: '1, 2, 3, 4, 5', value: { nums: [1, 2, 3, 4, 5] } },
    { id: 'mis2', label: '5, 15, 1, 3', value: { nums: [5, 15, 1, 3] } },
    {
      id: 'mis3',
      label: '-5, -3, 3, -3, 5, 7',
      hint: 'Expect [-5, -4, -3, -3, -3, 0]: sorted, the six values are -5, -3, -3, 3, 5, 7, so the last median is (-3 + 3) / 2 = 0. Popping the high heap without sifting down leaves 5 on its root and answers 1.',
      value: { nums: [-5, -3, 3, -3, 5, 7] },
    },
  ] satisfies SampleInput<MedianStreamInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MedianStreamState | undefined;
    return s?.done && s.median != null
      ? { ok: true, label: `[${(s.medians ?? []).join(', ')}]` }
      : { ok: false, label: 'incomplete' };
  },
};
