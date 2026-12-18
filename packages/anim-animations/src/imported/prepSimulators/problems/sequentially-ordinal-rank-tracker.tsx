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
import { OutputPill, type OutputItem } from './hash-family-kit';
import { DualHeapScale, OpBanner, dkMeta, dkSteps } from './design-family-kit';

type SorOp = { kind: 'add'; name: string; score: number } | { kind: 'get' };

interface SorInput {
  ops: SorOp[];
}

interface Loc {
  name: string;
  score: number;
}

interface SorState {
  selected: Loc[];
  candidates: Loc[];
  queries: number;
  op: string;
  result: string;
  results: string[];
  done: boolean;
}

type HeapOrder = (a: Loc, b: Loc) => boolean;

function better(a: Loc, b: Loc): boolean {
  return a.score > b.score || (a.score === b.score && a.name < b.name);
}

function worse(a: Loc, b: Loc): boolean {
  return better(b, a);
}

function heapPush(heap: Loc[], value: Loc, first: HeapOrder): Loc[] {
  const out = heap.slice();
  out.push(value);
  let i = out.length - 1;
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (!first(out[i]!, out[parent]!)) break;
    [out[i], out[parent]] = [out[parent]!, out[i]!];
    i = parent;
  }
  return out;
}

function heapPop(heap: Loc[], first: HeapOrder): { item: Loc | null; heap: Loc[] } {
  if (heap.length === 0) return { item: null, heap: [] };
  const out = heap.slice();
  const item = out[0]!;
  const last = out.pop()!;
  if (out.length > 0) {
    out[0] = last;
    let i = 0;
    while (true) {
      const left = i * 2 + 1;
      const right = left + 1;
      let best = i;
      if (left < out.length && first(out[left]!, out[best]!)) best = left;
      if (right < out.length && first(out[right]!, out[best]!)) best = right;
      if (best === i) break;
      [out[i], out[best]] = [out[best]!, out[i]!];
      i = best;
    }
  }
  return { item, heap: out };
}

function record({ ops }: SorInput): Frame<SorState>[] {
  let selected: Loc[] = [];
  let candidates: Loc[] = [];
  let queries = 0;
  const results: string[] = [];

  const { emit, frames } = createPrepRecorder<SorState>(() => ({
    selected: selected.map((x) => ({ ...x })),
    candidates: candidates.map((x) => ({ ...x })),
    queries,
    op: '',
    result: '',
    results: results.slice(),
    done: false,
  }));

  emit(
    'INIT',
    'empty',
    `Sequentially Ordinal Rank Tracker ranks by score descending, then name ascending, with two heaps. After i gets, selected (worst-first) holds the best i + 1 locations, so its root is the answer to the next get; candidates (best-first) holds every other location.`,
    {},
  );

  for (const o of ops) {
    if (o.kind === 'add') {
      const entry = { name: o.name, score: o.score };
      let detail: string;
      if (selected.length < queries + 1) {
        selected = heapPush(selected, entry, worse);
        detail = `selected needed its rank-${queries + 1} boundary, so push ${o.name}:${o.score} there.`;
      } else if (better(entry, selected[0]!)) {
        const displaced = heapPop(selected, worse);
        selected = heapPush(displaced.heap, entry, worse);
        candidates = heapPush(candidates, displaced.item!, better);
        detail = `${o.name}:${o.score} outranks boundary ${displaced.item!.name}:${displaced.item!.score}; replace it and move the displaced location to candidates.`;
      } else {
        candidates = heapPush(candidates, entry, better);
        detail = `${o.name}:${o.score} does not outrank boundary ${selected[0]!.name}:${selected[0]!.score}, so push it into candidates.`;
      }
      emit('ADD', `${o.name}@${o.score}`, `Add("${o.name}", ${o.score}): ${detail}`, {
        op: `add ${o.name}`,
        selected: selected.map((x) => ({ ...x })),
        candidates: candidates.map((x) => ({ ...x })),
      });
    } else {
      const boundary = selected[0];
      if (!boundary) {
        emit('MISS', 'no rank', `Get() has no available rank boundary.`, { op: 'get' }, 'bad');
        continue;
      }
      const rank = queries + 1;
      const res = boundary.name;
      results.push(res);
      queries++;
      const promoted = heapPop(candidates, better);
      candidates = promoted.heap;
      if (promoted.item) selected = heapPush(selected, promoted.item, worse);
      emit(
        'GET',
        res,
        `Get() #${rank}: selected's worst-first root is the rank-${rank} location, so return "${res}".${promoted.item ? ` Promote the best candidate ${promoted.item.name}:${promoted.item.score} into selected, which now holds the best ${rank + 1}.` : ' No candidate is waiting, so selected stays as it is.'} Each step is O(log n).`,
        {
          op: 'get',
          result: res,
          queries,
          selected: selected.map((x) => ({ ...x })),
          candidates: candidates.map((x) => ({ ...x })),
        },
        'good',
      );
    }
  }

  emit(
    'DONE',
    `[${results.map((name) => `"${name}"`).join(', ')}]`,
    `The ${results.length} get call${results.length === 1 ? '' : 's'} returned [${results.map((name) => `"${name}"`).join(', ')}].`,
    { op: 'done', done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<SorState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const isGet = s.op === 'get';
  const step = s.done ? 3 : isGet ? 2 : s.op.startsWith('add') ? 1 : 0;
  const boundary = s.selected[0];
  const nextBest = s.candidates[0];

  const outItems: OutputItem[] = s.results.map((r, i) => ({
    text: `"${r}"`,
    tag: `#${i + 1}`,
    fresh: i === s.results.length - 1 && prev?.results.length !== s.results.length,
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'compare with rank-(i+1) boundary',
        'maintain selected (worst-first)',
        'get() reads selected[0] & promotes candidate',
        'O(log n) per call',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'gets (i)', v: s.queries, tone: 'now' },
        { k: '|selected|', v: `${s.selected.length}/${s.queries + 1}`, tone: 'look' },
        { k: '|candidates|', v: s.candidates.length, tone: 'mem' },
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={s.done ? 'DONE' : (s.op.split(' ')[0] || 'INIT').toUpperCase()}
          sig={isGet ? `get() #${s.queries} → "${s.result}"` : s.op ? `${s.op}` : 'SORTracker()'}
          tone={isGet || s.done ? 'good' : 'now'}
          pills={[
            { label: 'target rank', value: `#${s.queries + 1}`, tone: 'now' },
            ...(boundary
              ? [
                  {
                    label: 'boundary root',
                    value: `${boundary.name}:${boundary.score}`,
                    tone: 'look' as const,
                  },
                ]
              : []),
            ...(s.result
              ? [{ label: 'returned', value: `"${s.result}"`, tone: 'good' as const }]
              : []),
          ]}
        />

        <DualHeapScale
          leftTitle={`selected (Worst-First Min-Heap · Top ${s.queries + 1})`}
          leftBadge={
            boundary ? `rank-${s.queries + 1}: ${boundary.name} (${boundary.score})` : 'empty'
          }
          leftHighlight={isGet || s.op.startsWith('add')}
          leftItems={s.selected.map((loc, i) => ({
            id: `sel-${loc.name}-${i}`,
            label: `${loc.name} (${loc.score})`,
            sub: i === 0 ? `BOUNDARY #${s.queries + 1}` : `top`,
            top: i === 0,
            tone: i === 0 ? 'now' : 'look',
          }))}
          leftEmpty="no selected locations yet"
          rightTitle="candidates (Best-First Max-Heap · Waiting Pool)"
          rightBadge={nextBest ? `next up: ${nextBest.name} (${nextBest.score})` : 'empty'}
          rightHighlight={isGet && s.candidates.length > 0}
          rightItems={s.candidates.map((loc, i) => ({
            id: `cand-${loc.name}-${i}`,
            label: `${loc.name} (${loc.score})`,
            sub: i === 0 ? 'NEXT PROMOTE' : 'pool',
            top: i === 0,
            tone: i === 0 ? 'good' : 'mem',
          }))}
          rightEmpty="all added locations fit in selected"
        />

        <OutputPill
          label="Sequential get() Rank Answers"
          items={outItems}
          tone="good"
          emptyText="no get() calls yet"
        />
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<SorState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="op" v={s.op || '—'} />
      <VizStatRow k="queries" v={s.queries} />
      <VizStatRow k="selected" v={s.selected.length} />
      <VizStatRow k="candidates" v={s.candidates.length} />
      <VizStatRow k="result" v={s.result || '—'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-sequentially-ordinal-rank-tracker';
export const title = 'Sequentially Ordinal Rank Tracker';

const practiceQuiz: QuizQuestion[] = designPracticeQuiz('sequentially-ordinal-rank-tracker');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'sor1',
      label: 'add 3 · get 2',
      value: {
        ops: [
          { kind: 'add', name: 'bradford', score: 2 },
          { kind: 'add', name: 'branta', score: 3 },
          { kind: 'add', name: 'alameda', score: 3 },
          { kind: 'get' },
          { kind: 'get' },
        ],
      },
    },
    {
      id: 'sor2',
      label: 'score tie · get 1',
      value: {
        ops: [
          { kind: 'add', name: 'aurora', score: 5 },
          { kind: 'add', name: 'bravo', score: 5 },
          { kind: 'add', name: 'alpine', score: 4 },
          { kind: 'get' },
        ],
      },
      hint: 'aurora and bravo tie at 5, so the smaller name aurora is the best location → ["aurora"]',
    },
    {
      id: 'sor3',
      label: 'adds between gets',
      value: {
        ops: [
          { kind: 'add', name: 'bradford', score: 2 },
          { kind: 'add', name: 'branta', score: 3 },
          { kind: 'get' },
          { kind: 'add', name: 'alps', score: 2 },
          { kind: 'get' },
          { kind: 'add', name: 'orland', score: 2 },
          { kind: 'get' },
          { kind: 'add', name: 'orlando', score: 3 },
          { kind: 'get' },
          { kind: 'add', name: 'alpine', score: 2 },
          { kind: 'get' },
          { kind: 'get' },
        ],
      },
      hint: 'Each get returns the i-th best of everything added so far, even a name already returned: bradford is 3rd, then 4th once orlando joins and 5th once alpine joins → ["branta", "alps", "bradford", "bradford", "bradford", "orland"]',
    },
  ] satisfies SampleInput<SorInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SorState | undefined;
    return s?.done
      ? { ok: true, label: `[${s.results.map((name) => `"${name}"`).join(', ')}]` }
      : { ok: false, label: 'incomplete' };
  },
};
