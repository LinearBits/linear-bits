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
  type RowSpan,
  type ShelfProbe,
  type ShelfTile,
  type TileTone,
  type Tone,
} from './hash-family-kit';

interface RepeatedSubsInput {
  s: string;
  k: number;
}

interface RepeatedSubsState {
  chars: string[]; // the string split into characters, one per array cell
  k: number;
  i: number | null; // window start index (window is [i, i+k-1])
  sub: string | null; // the current length-k substring
  count: number | null; // seen[sub]! after incrementing on this step
  seen: [string, number][]; // substring -> occurrence count so far
  out: string[]; // repeated substrings collected (emitted when count first hits 2)
  justEmitted: boolean; // this step pushed sub into out
  done: boolean;
}

function record({ s, k }: RepeatedSubsInput): Frame<RepeatedSubsState>[] {
  const chars = s.split('');
  const seen = new Map<string, number>();
  const out: string[] = [];

  const { emit, frames } = createPrepRecorder<RepeatedSubsState>(() => ({
    chars,
    k,
    i: null,
    sub: null,
    count: null,
    seen: [...seen.entries()],
    out: out.slice(),
    justEmitted: false,
    done: false,
  }));

  emit(
    'INIT',
    `k=${k}`,
    `Find repeated substrings of size ${k}: slide a length-${k} window across "${s}", tally each substring in a hash map, and collect a substring the moment its count first reaches 2.`,
    {},
  );

  if (k === 0 || s.length < k) {
    emit(
      'DONE',
      'no windows',
      k === 0
        ? `k is 0, so there are no length-k substrings to scan. The answer is empty.`
        : `The string has length ${s.length}, which is shorter than k=${k}, so no window fits. The answer is empty.`,
      { done: true },
      'bad',
    );
    return frames;
  }

  for (let i = 0; i + k <= s.length; i++) {
    const sub = s.slice(i, i + k);
    emit(
      'WINDOW',
      `"${sub}"`,
      `Slide the window to start at index ${i}: the substring is s[${i}..${i + k - 1}] = "${sub}". Look it up in the map.`,
      { i, sub },
    );
    const next = (seen.get(sub) ?? 0) + 1;
    seen.set(sub, next);
    if (next === 2) {
      out.push(sub);
      emit(
        'REPEAT',
        `"${sub}" x2`,
        `seen["${sub}"] just went from 1 to 2 — this is the first time "${sub}" repeats, so add it to the result once.`,
        { i, sub, count: next, justEmitted: true },
        'good',
      );
    } else {
      emit(
        'TALLY',
        `count ${next}`,
        next === 1
          ? `First time we have seen "${sub}"; store seen["${sub}"] = 1 and keep sliding.`
          : `"${sub}" already counted (now ${next}); we only emit on the first repeat, so skip it and keep sliding.`,
        { i, sub, count: next },
      );
    }
  }

  emit(
    'DONE',
    out.length ? out.map((w) => `"${w}"`).join(', ') : 'none',
    out.length
      ? `Window reached the end. The substrings that repeated at least once are: ${out.map((w) => `"${w}"`).join(', ')}.`
      : `Window reached the end and no length-${k} substring ever repeated, so the result is empty.`,
    { done: true },
    out.length ? 'good' : undefined,
  );
  return frames;
}

const REPEAT_STEPS = [
  { id: 'slide', label: 'Slide' },
  { id: 'count', label: 'Count' },
  { id: 'collect', label: 'Collect' },
  { id: 'answer', label: 'Answer' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<RepeatedSubsState>) {
  const s = frame.state;
  const move = frame.move.type;
  const step = s.done ? 3 : move === 'REPEAT' ? 2 : move === 'TALLY' ? 1 : 0;
  const diff = diffMap(s.seen, previousFrame?.state.seen);
  const live = s.i !== null && s.sub !== null && !s.done;
  const start = live ? s.i! : -1;
  const end = live ? start + s.k - 1 : -1;
  const windowAt = (j: number) => s.chars.slice(j, j + s.k).join('');
  // Once the map has answered, show the last earlier window with the same text.
  let prior: number | null = null;
  if (live && (move === 'REPEAT' || move === 'TALLY')) {
    for (let j = start - 1; j >= 0; j--) {
      if (windowAt(j) === s.sub) {
        prior = j;
        break;
      }
    }
  }
  // At the end, light every copy of each repeated substring.
  const answer = new Set<number>();
  if (s.done) {
    for (let j = 0; j + s.k <= s.chars.length && s.k > 0; j++) {
      if (s.out.includes(windowAt(j))) for (let t = j; t < j + s.k; t++) answer.add(t);
    }
  }

  const cells: RowCell[] = s.chars.map((c, index) => {
    let tone: Tone | '' = '';
    if (s.done) tone = answer.has(index) ? 'good' : 'dim';
    else if (live && index >= start && index <= end) tone = move === 'REPEAT' ? 'good' : 'now';
    else if (prior !== null && index >= prior && index < prior + s.k) tone = 'look';
    return { value: c, tone };
  });

  const spans: RowSpan[] = [];
  if (prior !== null) spans.push({ l: prior, r: prior + s.k - 1, tone: 'mem' });
  if (live) {
    spans.push({
      l: start,
      r: end,
      tone: move === 'REPEAT' ? 'good' : move === 'TALLY' ? 'mem' : 'look',
    });
  }

  const tiles: ShelfTile[] = s.seen.map(([sub, n]) => {
    let tone: TileTone | undefined;
    if (s.done) tone = s.out.includes(sub) ? 'pick' : 'dim';
    else if (live && sub === s.sub) {
      tone =
        move === 'REPEAT'
          ? 'hit'
          : diff.added.has(sub)
            ? 'new'
            : diff.was.has(sub)
              ? 'bump'
              : 'look';
    }
    return {
      id: sub,
      k: sub,
      v: n,
      pips: n,
      tone,
      ...(diff.was.has(sub) ? { was: diff.was.get(sub) as number } : {}),
    };
  });

  const probe: ShelfProbe | null = !live
    ? null
    : move === 'WINDOW'
      ? { k: s.sub!, state: 'ask', note: 'seen?' }
      : move === 'REPEAT'
        ? { k: s.sub!, state: 'hit', note: '×2 → out' }
        : s.count === 1
          ? { k: s.sub!, state: 'miss', note: 'first' }
          : { k: s.sub!, state: 'warn', note: 'already out' };

  const story = s.done
    ? s.out.length
      ? `${s.out.length} repeated substring${s.out.length === 1 ? '' : 's'}`
      : s.k === 0 || s.chars.length < s.k
        ? `no ${s.k}-char window fits`
        : 'nothing repeats'
    : !live
      ? `slide a ${s.k}-char window`
      : move === 'WINDOW'
        ? `window "${s.sub!}" · seen?`
        : move === 'REPEAT'
          ? `"${s.sub!}" ×2 → repeated`
          : s.count === 1
            ? `seen["${s.sub!}"] = 1`
            : `"${s.sub!}" ×${s.count ?? 0} · already out`;

  return (
    <ArrayCanvas
      className="hk-board hk-dense"
      steps={REPEAT_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'k', v: String(s.k) },
        { k: 'window', v: live ? `"${s.sub!}"` : '—' },
        { k: 'count', v: live && s.count !== null ? String(s.count) : '—' },
        {
          k: 'repeated',
          v: String(s.out.length),
          ...(s.done ? { tone: s.out.length ? ('yes' as const) : ('no' as const) } : {}),
        },
      ]}
    >
      <HashRow
        cells={cells}
        linkGutter
        spans={spans}
        pointers={[{ at: live ? start : null, label: 'i' }]}
        links={
          prior !== null
            ? [
                {
                  from: start,
                  to: prior,
                  tone: move === 'REPEAT' ? 'good' : 'mem',
                  label: `×${s.count ?? 0}`,
                },
              ]
            : []
        }
      />
      <MapShelf label="seen" kv="substr → count" probe={probe} tiles={tiles} limit={6} />
      <ChipList
        label="repeated"
        items={s.out.map((w, at) => ({
          id: w,
          v: w,
          tone: move === 'REPEAT' && at === s.out.length - 1 ? 'hit' : 'pick',
        }))}
        empty={s.done ? 'none' : 'none yet'}
      />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<RepeatedSubsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="k" v={s.k} />
      <VizStatRow k="i (window start)" v={s.i ?? '—'} />
      <VizStatRow k="substring" v={s.sub !== null ? `"${s.sub}"` : '—'} />
      <VizStatRow k="seen[sub]" v={s.count ?? '—'} />
      <VizStatRow k="distinct seen" v={s.seen.length} />
      <VizStatRow k="repeated found" v={s.out.length} />
    </VizInspector>
  );
}

export const manifestId = 'prep-strings-find-repeated-substrings-size-k';
export const title = 'Find repeated substrings size K';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz(
  'prep-strings-find-repeated-substrings-size-k',
);
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'frs1', label: '"banana", k=3', value: { s: 'banana', k: 3 } },
    { id: 'frs2', label: '"abcabc", k=2', value: { s: 'abcabc', k: 2 } },
    {
      id: 'frs3',
      label: '"abababa", k=3 (three copies)',
      value: { s: 'abababa', k: 3 },
      hint: 'Expected ["aba", "bab"]: "aba" occurs three times (starts 0, 2, 4) but is listed once, when its count first reaches 2.',
    },
    {
      id: 'frs4',
      label: '"ab", k=3 (k too long)',
      value: { s: 'ab', k: 3 },
      hint: 'Expected []: no window of length 3 fits in "ab", so the answer is an empty list.',
    },
  ] satisfies SampleInput<RepeatedSubsInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as RepeatedSubsState | undefined;
    const out = s?.out ?? [];
    return out.length
      ? { ok: true, label: `[${out.map((w) => `"${w}"`).join(', ')}]` }
      : { ok: false, label: '[] (none)' };
  },
};
