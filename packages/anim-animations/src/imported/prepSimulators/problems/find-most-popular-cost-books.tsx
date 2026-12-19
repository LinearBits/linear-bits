import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import {
  ChipList,
  diffMap,
  HashRow,
  MapShelf,
  type RowCell,
  type TileTone,
  type Tone,
} from './hash-family-kit';

interface Book {
  id: string;
  cost: number;
}

interface BooksInput {
  books: Book[];
}

interface BooksState {
  costs: number[]; // bookList[i]!.cost — the row of values shown
  ids: string[]; // bookList[i]!.id — labels under each cell
  i: number | null; // index being processed in the active pass
  phase: 'count' | 'best' | 'collect' | 'done';
  count: [number, number][]; // costCount map entries: [cost, count]
  bestCost: number | null;
  bestCnt: number;
  consideredCost: number | null; // cost being weighed against best (best pass)
  result: string[]; // ids collected so far / final answer
  done: boolean;
}

function record({ books }: BooksInput): Frame<BooksState>[] {
  const costs = books.map((b) => b.cost);
  const ids = books.map((b) => b.id);
  const costCount = new Map<number, number>();
  let bestCost = 0;
  let bestCnt = 0;
  const result: string[] = [];

  const { emit, frames } = createPrepRecorder<BooksState>(() => ({
    costs,
    ids,
    i: null,
    phase: 'count',
    count: [...costCount.entries()],
    bestCost: null,
    bestCnt,
    consideredCost: null,
    result: [...result],
    done: false,
  }));

  emit(
    'INIT',
    `${books.length} books`,
    `Find Most Popular Cost Books: among ${books.length} books, find the cost shared by the most books, then list every book at that cost. Pass 1 tallies a frequency map of costs, pass 2 picks the mode, pass 3 collects matching ids.`,
    { phase: 'count' },
  );

  // Pass 1 — tally cost frequencies.
  for (let i = 0; i < books.length; i++) {
    const c = costs[i]!;
    costCount.set(c!, (costCount.get(c!) ?? 0) + 1);
    emit(
      'COUNT',
      `cost ${c} → ${costCount.get(c!)}`,
      `Pass 1, index ${i}: book ${ids[i]!} costs ${c}. Bump costCount[${c}] to ${costCount.get(c!)}.`,
      { phase: 'count', i },
    );
  }

  // Pass 2 — find the cost with the highest count (ties: first reaching the max wins).
  for (const [cost, cnt] of costCount.entries()) {
    const prevCnt = bestCnt;
    const beats = cnt > bestCnt;
    if (beats) {
      bestCnt = cnt;
      bestCost = cost;
    }
    emit(
      'BEST',
      beats ? `new best cost ${cost}` : `keep cost ${bestCost}`,
      beats
        ? `Pass 2: cost ${cost} appears ${cnt}× — that beats the previous best count of ${prevCnt}, so the most-popular cost is now ${cost} (count ${cnt}).`
        : `Pass 2: cost ${cost} appears ${cnt}×, which does not beat the current best count ${bestCnt}. Keep best cost ${bestCost}.`,
      { phase: 'best', consideredCost: cost, bestCost, bestCnt },
    );
  }

  emit(
    'PICK',
    `best = ${bestCost} (${bestCnt}×)`,
    `The most popular cost is ${bestCost}, shared by ${bestCnt} book${bestCnt === 1 ? '' : 's'}. Now collect every book at cost ${bestCost}.`,
    { phase: 'collect', bestCost, bestCnt },
  );

  // Pass 3 — collect ids whose cost equals bestCost, in original order.
  for (let i = 0; i < books.length; i++) {
    const hit = costs[i]! === bestCost;
    if (hit) result.push(ids[i]!);
    emit(
      'COLLECT',
      hit ? `take ${ids[i]!}` : `skip ${ids[i]!}`,
      hit
        ? `Pass 3, index ${i}: book ${ids[i]!} costs ${costs[i]!} = best cost ${bestCost}. Add ${ids[i]!} to the result.`
        : `Pass 3, index ${i}: book ${ids[i]!} costs ${costs[i]!} ≠ best cost ${bestCost}. Skip it.`,
      { phase: 'collect', i, bestCost, bestCnt },
      hit ? 'good' : undefined,
    );
  }

  emit(
    'DONE',
    `[${result.join(', ')}]`,
    `Done. Cost ${bestCost} is the most popular (${bestCnt} book${bestCnt === 1 ? '' : 's'}), so the answer is every book at that cost: [${result.join(', ')}].`,
    { phase: 'done', bestCost, bestCnt, done: true },
    'good',
  );

  return frames;
}

const BOOKS_STEPS = [
  { id: 'count', label: 'Count costs' },
  { id: 'best', label: 'Best cost' },
  { id: 'collect', label: 'Collect' },
  { id: 'answer', label: 'Answer' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<BooksState>) {
  const s = frame.state;
  const move = frame.move.type;
  const step = s.done ? 3 : s.phase === 'collect' ? 2 : s.phase === 'best' ? 1 : 0;
  const diff = diffMap(s.count, previousFrame?.state.count);
  const countOf = (cost: number) => s.count.find(([c]) => c === cost)?.[1] ?? 0;
  const weighing = move === 'BEST' && s.consideredCost !== null;
  // The best pass walks the map in insertion order: the best count before this
  // entry is the largest count among the entries already weighed.
  const at = weighing ? s.count.findIndex(([c]) => c === s.consideredCost) : -1;
  const before = at > 0 ? Math.max(...s.count.slice(0, at).map(([, n]) => n)) : 0;
  const beats = weighing && s.bestCost === s.consideredCost;
  const counted = s.phase !== 'count';
  const collecting = s.phase === 'collect' || s.phase === 'done';
  const hitAt = (index: number) => s.bestCost !== null && s.costs[index] === s.bestCost;
  const cur = s.i !== null ? s.i : null;
  const story = s.done
    ? fit(`[${s.result.join(', ')}]`, `${s.result.length} books at ${s.bestCost ?? '—'}`)
    : move === 'COUNT' && cur !== null
      ? `count[${s.costs[cur]!}] = ${countOf(s.costs[cur]!)}`
      : weighing
        ? beats
          ? `${s.consideredCost} ×${countOf(s.consideredCost!)} beats ×${before}`
          : `${s.consideredCost} ×${countOf(s.consideredCost!)} ≤ best ×${s.bestCnt}`
        : move === 'PICK'
          ? `best cost ${s.bestCost ?? '—'} (×${s.bestCnt})`
          : move === 'COLLECT' && cur !== null
            ? hitAt(cur)
              ? `take ${s.ids[cur]!} (${s.costs[cur]!})`
              : `skip ${s.ids[cur]!} (${s.costs[cur]!} ≠ ${s.bestCost ?? '—'})`
            : `${s.costs.length} books`;
  const cells: RowCell[] = s.costs.map((cost, index) => {
    let tone: Tone | '' = '';
    let sub: string | undefined;
    let subTone: Tone | '' = '';
    if (s.phase === 'count') {
      if (index === cur) {
        tone = 'now';
        sub = `×${countOf(cost)}`;
        subTone = 'now';
      } else if (cur !== null && index < cur) tone = 'mem';
    } else if (s.phase === 'best') {
      const considered = cost === s.consideredCost;
      tone = considered ? (beats ? 'good' : 'look') : cost === s.bestCost ? 'good' : '';
      subTone = considered ? (beats ? 'good' : 'look') : cost === s.bestCost ? 'good' : '';
    } else if (s.done) {
      tone = hitAt(index) ? 'good' : 'dim';
      subTone = hitAt(index) ? 'good' : 'dim';
    } else {
      if (index === cur) tone = hitAt(index) ? 'good' : 'bad';
      else if (cur !== null && index < cur) tone = hitAt(index) ? 'good' : 'dim';
      subTone = hitAt(index) ? 'good' : 'dim';
    }
    if (counted) sub = `×${countOf(cost)}`;
    return {
      value: cost,
      index: s.ids[index] ?? String(index),
      tone,
      ...(sub !== undefined ? { sub, subTone } : {}),
    };
  });
  const tileTone = (cost: number): TileTone | undefined => {
    if (s.phase === 'count')
      return diff.added.has(cost) ? 'new' : diff.was.has(cost) ? 'bump' : undefined;
    if (s.phase === 'best') {
      if (cost === s.consideredCost) return beats ? 'hit' : 'miss';
      return cost === s.bestCost ? 'pick' : undefined;
    }
    if (cost !== s.bestCost) return 'dim';
    return move === 'PICK' ? 'hit' : 'pick';
  };
  const justTook = move === 'COLLECT' && cur !== null && hitAt(cur) ? s.ids[cur] : null;
  return (
    <ArrayCanvas
      className="hk-board hk-dense"
      steps={BOOKS_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'pass', v: s.done ? 'done' : String(step + 1) },
        { k: 'best', v: s.bestCost !== null ? `${s.bestCost} ×${s.bestCnt}` : '—' },
        {
          k: 'answer',
          v: s.result.length ? `[${s.result.join(', ')}]` : '…',
          ...(s.done ? { tone: s.result.length ? ('yes' as const) : ('no' as const) } : {}),
        },
      ]}
    >
      <HashRow
        cells={cells}
        pointers={[
          {
            at: s.phase === 'count' || (s.phase === 'collect' && !s.done) ? cur : null,
            label: 'i',
            ...(move === 'COLLECT' && cur !== null
              ? { tone: hitAt(cur) ? ('good' as const) : ('bad' as const) }
              : {}),
          },
        ]}
      />
      <MapShelf
        label="costCount"
        kv="cost → books"
        limit={8}
        tiles={s.count.map(([cost, n]) => ({
          id: String(cost),
          k: cost,
          v: n,
          pips: n,
          tone: tileTone(cost),
          tag: s.phase !== 'count' && cost === s.bestCost ? 'best' : undefined,
          ...(diff.was.has(cost) ? { was: diff.was.get(cost) as number } : {}),
        }))}
      />
      <ChipList
        label="result"
        empty={collecting ? 'none yet' : 'filled in pass 3'}
        items={s.result.map((id) => ({
          id,
          v: id,
          tone: id === justTook ? ('hit' as const) : ('pick' as const),
        }))}
      />
    </ArrayCanvas>
  );
}

/** The long form of a headline, or a short fallback once it outgrows the strip. */
function fit(long: string, short: string): string {
  return long.length <= 30 ? long : short;
}

function Inspector({ frame }: InspectorProps<BooksState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="phase" v={s.phase} />
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="cost[i]" v={s.i !== null ? s.costs[s.i]! : '—'} />
      <VizStatRow k="distinct costs" v={s.count.length} />
      <VizStatRow k="best cost" v={s.bestCost ?? '—'} />
      <VizStatRow k="best count" v={s.bestCnt} />
      <VizStatRow
        k="result"
        v={s.result.length ? `[${s.result.join(', ')}]` : s.done ? 'none' : '…'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-hash-maps-find-most-popular-cost-books';
export const title = 'Find most popular cost books';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz(
  'prep-hash-maps-find-most-popular-cost-books',
);
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'mpc1',
      label: 'A:10 B:20 C:10 D:30 E:20 F:10',
      value: {
        books: [
          { id: 'A', cost: 10 },
          { id: 'B', cost: 20 },
          { id: 'C', cost: 10 },
          { id: 'D', cost: 30 },
          { id: 'E', cost: 20 },
          { id: 'F', cost: 10 },
        ],
      },
    },
    {
      id: 'mpc2',
      label: 'P:5 Q:5 R:5 S:8',
      value: {
        books: [
          { id: 'P', cost: 5 },
          { id: 'Q', cost: 5 },
          { id: 'R', cost: 5 },
          { id: 'S', cost: 8 },
        ],
      },
    },
    {
      id: 'mpc3',
      label: 'G:7 H:5 I:4 J:5 K:7 L:9 M:5',
      hint: 'The winner is neither the first book’s cost (7), the cheapest (4) nor the priciest (9): cost 5 appears 3 times and 7 only twice, so the answer is [H, J, M].',
      value: {
        books: [
          { id: 'G', cost: 7 },
          { id: 'H', cost: 5 },
          { id: 'I', cost: 4 },
          { id: 'J', cost: 5 },
          { id: 'K', cost: 7 },
          { id: 'L', cost: 9 },
          { id: 'M', cost: 5 },
        ],
      },
    },
  ] satisfies SampleInput<BooksInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as BooksState | undefined;
    const ids = s ? s.result : [];
    return { ok: ids.length > 0, label: `[${ids.join(', ')}]` };
  },
};
