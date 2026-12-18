import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { diffMap, HashRow, MapShelf, type RowCell } from './hash-family-kit';

interface CountsInput {
  a: number[];
}

interface CountsState {
  a: number[];
  i: number | null; // current index being tallied
  x: number | null; // value at index i
  counts: [number, number][]; // value -> running count entries
  bumped: number | null; // value whose count we just incremented
  done: boolean;
}

function record({ a }: CountsInput): Frame<CountsState>[] {
  const counts = new Map<number, number>();

  const { emit, frames } = createPrepRecorder<CountsState>(() => ({
    a,
    i: null,
    x: null,
    counts: [...counts.entries()],
    bumped: null,
    done: false,
  }));

  emit('INIT', `n=${a.length}`, `Bump counts[x] by 1. A repeat uses the same key.`, {});

  for (let i = 0; i < a.length; i++) {
    const x = a[i]!;
    const before = counts.get(x!) ?? 0;
    emit(
      'SCAN',
      `x=${x}`,
      `At index ${i} the value is ${x}. Its current count is ${before}${before === 0 ? ' (not seen yet, so it starts at 0)' : ''}. Increment it: counts[${x}]++.`,
      { i, x },
    );
    counts.set(x!, before + 1);
    emit(
      'BUMP',
      `counts[${x}]=${before + 1}`,
      `counts[${x}] is now ${before + 1}. After ${i + 1} of ${a.length} values the map holds ${counts.size} distinct key${counts.size === 1 ? '' : 's'}, and its counts sum to ${i + 1}.`,
      { i, x, bumped: x },
    );
  }

  const distinct = counts.size;
  emit(
    'DONE',
    `${distinct} keys`,
    `All ${a.length} values are tallied: the map holds ${distinct} distinct value${distinct === 1 ? '' : 's'} whose counts sum to ${a.length} — that map is the answer.`,
    { done: true },
    'good',
  );
  return frames;
}

const COUNT_STEPS = [
  { id: 'read', label: 'Read' },
  { id: 'bump', label: 'Bump' },
  { id: 'map', label: 'Map' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<CountsState>) {
  const s = frame.state;
  const move = frame.move.type;
  const step = s.done ? 2 : move === 'BUMP' ? 1 : 0;
  const diff = diffMap(s.counts, previousFrame?.state.counts);
  const countOf = (value: number) => s.counts.find(([v]) => v === value)?.[1] ?? 0;
  // The last earlier sighting of the value being read: the same key it will bump.
  let twin: number | null = null;
  if (s.i !== null && !s.done) {
    for (let j = s.i - 1; j >= 0; j--) {
      if (s.a[j] === s.x) {
        twin = j;
        break;
      }
    }
  }
  const story = s.done
    ? `${s.counts.length} keys · ${s.a.length} values`
    : s.x === null
      ? `n = ${s.a.length}`
      : move === 'BUMP'
        ? `counts[${s.x}] = ${countOf(s.x)}`
        : `counts[${s.x}]++`;
  const cells: RowCell[] = s.a.map((value, index) => {
    const now = index === s.i && !s.done;
    return {
      value,
      tone: s.done
        ? 'mem'
        : now
          ? 'now'
          : index === twin
            ? 'look'
            : s.i !== null && index < s.i
              ? 'mem'
              : '',
      ...(now
        ? move === 'BUMP'
          ? { sub: `→ ${countOf(value)}`, subTone: 'now' as const }
          : { sub: `has ${countOf(value)}`, subTone: 'look' as const }
        : {}),
    };
  });
  const probe =
    move === 'SCAN' && s.x !== null && countOf(s.x) === 0
      ? { k: s.x, state: 'ask' as const, note: 'new key' }
      : null;
  return (
    <ArrayCanvas
      className="hk-board"
      steps={COUNT_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'n', v: String(s.a.length) },
        { k: 'keys', v: String(s.counts.length) },
        {
          k: 'counted',
          v: String(s.done ? s.a.length : s.i === null ? 0 : s.i + (move === 'BUMP' ? 1 : 0)),
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <HashRow
        cells={cells}
        linkGutter
        pointers={[{ at: s.done ? null : s.i, label: 'i' }]}
        links={
          twin !== null && s.i !== null
            ? [{ from: s.i, to: twin, tone: 'look', label: 'same key' }]
            : []
        }
      />
      <MapShelf
        label="counts"
        kv="value → count"
        probe={probe}
        tiles={s.counts.map(([value, count]) => ({
          id: String(value),
          k: value,
          v: count,
          pips: count,
          tone: s.done
            ? 'pick'
            : diff.added.has(value)
              ? 'new'
              : diff.was.has(value)
                ? 'bump'
                : value === s.x
                  ? 'look'
                  : undefined,
          ...(diff.was.has(value) ? { was: diff.was.get(value) as number } : {}),
        }))}
      />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<CountsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="n (length)" v={s.a.length} />
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="a[i] (x)" v={s.x ?? '—'} />
      <VizStatRow k="distinct keys" v={s.counts.length} />
      <VizStatRow
        k="counts[x]"
        v={s.x !== null ? (s.counts.find(([v]) => v === s.x)?.[1] ?? 0) : '—'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-hash-maps-get-all-element-counts';
export const title = 'Get all element counts';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'a = [1, 2, 2, 3, 3, 3] finishes as {1:1, 2:2, 3:3}. Which structure is that?',
    choices: [
      { label: 'Two pointers shrinking a window' },
      { label: 'A frequency map: one key per value, value is its count', correct: true },
      { label: 'A stack of unmatched opens' },
      { label: 'Prefix sums for O(1) range queries' },
    ],
    explain: 'Each distinct value is a key. The stored number is how many times it appeared.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'What does the function return?',
    choices: [
      { label: 'The array with duplicates removed, in original order' },
      { label: 'The values sorted, with ties broken by first index' },
      { label: 'A map from each distinct value to how many times it appears', correct: true },
      { label: 'The single most frequent value' },
    ],
    explain: 'The whole map is the answer, not the mode and not a deduped list.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'counts[2] is 1 and the next value is 2. What is the move?',
    choices: [
      { label: 'counts[2] becomes 2. A repeat uses the same key.', correct: true },
      { label: 'Skip 2. It is already in the map.' },
      { label: 'Insert a second key so each sighting is stored apart.' },
      { label: 'Replace 2 with its index and binary-search later.' },
    ],
    explain: 'counts[a[i]] += 1. The second 2 bumps the existing key.',
  },
  {
    id: 'medium-edge',
    difficulty: 'Medium',
    prompt: 'Which update loses a repeat of 2?',
    choices: [
      { label: 'Read the current count, then add 1.' },
      { label: 'Write counts[2] = 1 so the latest sighting wins.', correct: true },
      { label: 'Start a missing key at 0, then add 1.' },
      { label: 'Keep going until every index has been visited.' },
    ],
    explain: 'Assignment erases the earlier 2. The honest update is the current count plus one.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'a has negatives and zeros, length n, d distinct values. What is the cost of the hash-map tally?',
    choices: [
      { label: 'O(n log n) time, because the keys must be sorted' },
      { label: 'O(n) time and O(d) space. One increment per element.', correct: true },
      { label: 'O(n) time and O(1) space, using an array indexed by the value' },
      { label: 'O(d²) time, comparing every pair of distinct keys' },
    ],
    explain:
      'One pass, one hash update each. Negatives cannot live in an array indexed by value, so the map is O(d) space.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'gec1', label: '[1,2,2,3,3,3]', value: { a: [1, 2, 2, 3, 3, 3] } },
    { id: 'gec2', label: '[5,5,1,5,2,1]', value: { a: [5, 5, 1, 5, 2, 1] } },
    {
      id: 'gec3',
      label: '[-2,0,-2,7,0,-2]',
      value: { a: [-2, 0, -2, 7, 0, -2] },
      hint: 'Negative values and zero are ordinary keys: -2 appears 3 times, 0 twice and 7 once, so the answer is {-2:3, 0:2, 7:1}. An array indexed by value cannot hold -2.',
    },
  ] satisfies SampleInput<CountsInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CountsState | undefined;
    if (!s) return { ok: false, label: 'no frames' };
    const label = `{${s.counts.map(([v, c]) => `${v}:${c}`).join(', ')}}`;
    return { ok: true, label };
  },
};
