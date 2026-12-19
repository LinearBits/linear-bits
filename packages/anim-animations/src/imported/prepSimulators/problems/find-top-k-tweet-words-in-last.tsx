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
  BucketRow,
  diffMap,
  HashRow,
  MapShelf,
  type Bucket,
  type RowCell,
  type TileTone,
  type Tone,
} from './hash-family-kit';

interface Tweet {
  word: string;
  time: number;
}

interface TopKInput {
  tweets: Tweet[];
  now: number;
  window: number;
  k: number;
}

interface TopKState {
  tweets: Tweet[];
  now: number;
  window: number;
  k: number;
  lo: number; // earliest time still inside the window (now - window)
  i: number | null; // tweet currently being inspected
  inWindow: number | null; // index range start of the contiguous kept block (display only)
  counts: [string, number][]; // running word -> count entries
  ranked: [string, number][] | null; // counts sorted desc once we sort
  result: string[] | null; // top-k words
  phase: 'scan' | 'count' | 'sort' | 'done';
}

/** Highest count first; equal counts in alphabetical order. */
function byCountThenWord(a: [string, number], b: [string, number]): number {
  if (a[1] !== b[1]) return b[1] - a[1];
  return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0;
}

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

function record({ tweets, now, window, k }: TopKInput): Frame<TopKState>[] {
  const counts = new Map<string, number>();
  const lo = now - window;

  const { emit, frames } = createPrepRecorder<TopKState>(() => ({
    tweets,
    now,
    window,
    k,
    lo,
    i: null,
    inWindow: null,
    counts: [...counts.entries()],
    ranked: null,
    result: null,
    phase: 'scan',
  }));

  emit(
    'INIT',
    `now=${now}, window=${window}, k=${k}`,
    `Find the ${k === 1 ? 'most frequent tweet word' : `top ${k} tweet words`} within the last ${window} time units. A tweet at time t is kept only when ${lo} ≤ t ≤ ${now} (the window now − window … now, both ends included). We count words inside that window, then rank by count, breaking ties alphabetically.`,
    { phase: 'scan' },
  );

  for (let i = 0; i < tweets.length; i++) {
    const tw = tweets[i]!;
    const tooNew = tw!.time > now;
    const tooOld = now - tw!.time > window;
    if (tooNew || tooOld) {
      const why = tooNew
        ? `t=${tw!.time} is after now=${now}`
        : `now − t = ${now} − ${tw!.time} = ${now - tw!.time} > window ${window}`;
      emit(
        'SKIP',
        `skip "${tw!.word}"`,
        `Tweet ${i} ("${tw!.word}", t=${tw!.time}) is outside the window because ${why}. Ignore it.`,
        { i, phase: 'scan' },
        'bad',
      );
      continue;
    }
    const next = (counts.get(tw!.word) ?? 0) + 1;
    counts.set(tw!.word, next);
    emit(
      'COUNT',
      `${tw!.word} → ${next}`,
      `Tweet ${i} ("${tw!.word}", t=${tw!.time}) sits inside ${lo} … ${now}, so it counts. counts["${tw!.word}"] = ${next}.`,
      { i, phase: 'count', counts: [...counts.entries()] },
      'good',
    );
  }

  const ranked = [...counts.entries()].sort(byCountThenWord);
  emit(
    'SORT',
    'rank by count',
    `Every kept tweet is counted. Sort the ${plural(ranked.length, 'distinct word')} by count, highest first, with equal counts in alphabetical order: ${
      ranked.map(([w, c]) => `${w}=${c}`).join(', ') || '(none)'
    }.`,
    { phase: 'sort', ranked },
  );

  const take = Math.min(k, ranked.length);
  const result = ranked.slice(0, take).map(([w]) => w);
  emit(
    'DONE',
    result.length ? `[${result.join(', ')}]` : 'empty',
    take === 0
      ? `No tweet falls inside [${lo}, ${now}], so the answer is empty.`
      : take === 1
        ? `Take the top word of the ranking → [${result[0]}]: the most frequent word tweeted during [${lo}, ${now}].`
        : `Take the first ${take} words of the ranking → [${result.join(', ')}]: the top ${take} words tweeted during [${lo}, ${now}].`,
    { phase: 'done', ranked, result },
    'good',
  );

  return frames;
}

const TWEET_STEPS = [
  { id: 'count', label: 'Window · count' },
  { id: 'rank', label: 'Rank' },
  { id: 'take', label: 'Top k' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<TopKState>) {
  const s = frame.state;
  const move = frame.move.type;
  const step = s.phase === 'done' ? 2 : s.phase === 'sort' ? 1 : 0;
  const diff = diffMap(s.counts, previousFrame?.state.counts);
  const countOf = (word: string) => s.counts.find(([w]) => w === word)?.[1] ?? 0;
  const inWindow = (index: number) => {
    const t = s.tweets[index]!.time;
    return t <= s.now && s.now - t <= s.window;
  };
  const done = s.phase === 'done';
  const scanned = s.phase === 'sort' || done;
  const picked = new Set(s.result ?? []);
  const cur = s.i;
  const tweet = cur !== null ? s.tweets[cur] : undefined;
  const skipped = move === 'SKIP' && tweet !== undefined;
  const why = (t: Tweet) => (t.time > s.now ? 'future' : 'old');
  const kept = s.counts.reduce((sum, [, n]) => sum + n, 0);
  // The kept window drawn as spans over each contiguous run of in-window tweets.
  const runs: { l: number; r: number }[] = [];
  s.tweets.forEach((_, index) => {
    if (!inWindow(index)) return;
    const last = runs[runs.length - 1];
    if (last && last.r === index - 1) last.r = index;
    else runs.push({ l: index, r: index });
  });
  const story = done
    ? s.result && s.result.length
      ? fit(`top ${s.k} = [${s.result.join(', ')}]`, `top ${s.k}: ${s.result.length} words`)
      : `nothing in [${s.lo}, ${s.now}]`
    : move === 'SORT'
      ? 'rank: count ↓, then a → z'
      : skipped && tweet
        ? fit(
            `skip ${tweet.word}@${tweet.time} · ${why(tweet) === 'old' ? 'too old' : 'future'}`,
            `skip @${tweet.time} · ${why(tweet)}`,
          )
        : move === 'COUNT' && tweet !== undefined
          ? fit(`count[${tweet.word}] = ${countOf(tweet.word)}`, `count → ${countOf(tweet.word)}`)
          : `window [${s.lo}, ${s.now}] · k = ${s.k}`;
  const cells: RowCell[] = s.tweets.map((t, index) => {
    const inside = inWindow(index);
    let tone: Tone | '' = '';
    if (done) tone = inside && picked.has(t.word) ? 'good' : 'dim';
    else if (index === cur) tone = inside ? 'now' : 'bad';
    else if (scanned || (cur !== null && index < cur)) tone = inside ? 'mem' : 'dim';
    return {
      value: t.word,
      index: `t=${t.time}`,
      tone,
      ...(index === cur
        ? inside
          ? { sub: `→ ${countOf(t.word)}`, subTone: 'now' as const }
          : { sub: why(t), subTone: 'bad' as const }
        : {}),
    };
  });
  const tileTone = (word: string): TileTone | undefined => {
    if (done) return picked.has(word) ? 'pick' : 'dim';
    if (move === 'COUNT')
      return diff.added.has(word) ? 'new' : diff.was.has(word) ? 'bump' : undefined;
    return undefined;
  };
  // Ranked words grouped by count, highest first; ties already sit a → z.
  const groups: { count: number; words: string[] }[] = [];
  for (const [word, n] of s.ranked ?? []) {
    const last = groups[groups.length - 1];
    if (last && last.count === n) last.words.push(word);
    else groups.push({ count: n, words: [word] });
  }
  const ranked: Bucket[] = groups.map(({ count, words }) => ({
    count,
    tone: done && !words.some((word) => picked.has(word)) ? 'done' : undefined,
    values: words.map((word) => ({
      id: word,
      v: word,
      tone: done ? (picked.has(word) ? 'pick' : 'dim') : move === 'SORT' ? 'new' : undefined,
    })),
  }));
  return (
    <ArrayCanvas
      className="hk-board hk-dense"
      steps={TWEET_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'window', v: `[${s.lo}, ${s.now}]` },
        { k: 'k', v: String(s.k) },
        { k: 'kept', v: String(kept) },
        {
          k: 'top k',
          v: s.result ? `[${s.result.join(', ')}]` : '…',
          ...(done ? { tone: picked.size ? ('yes' as const) : ('no' as const) } : {}),
        },
      ]}
    >
      <HashRow
        cells={cells}
        pointers={[{ at: cur, label: 'i', ...(skipped ? { tone: 'bad' as const } : {}) }]}
        spans={runs.map((run) => ({ ...run, tone: 'look' as const }))}
      />
      <MapShelf
        label="counts"
        kv="word → count"
        limit={8}
        tiles={s.counts.map(([word, n]) => ({
          id: word,
          k: word,
          v: n,
          pips: n,
          tone: tileTone(word),
          ...(diff.was.has(word) ? { was: diff.was.get(word) as number } : {}),
        }))}
      />
      <BucketRow label="ranked" buckets={ranked} />
    </ArrayCanvas>
  );
}

/** The long form of a headline, or a short fallback once it outgrows the strip. */
function fit(long: string, short: string): string {
  return long.length <= 30 ? long : short;
}

function Inspector({ frame }: InspectorProps<TopKState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="now" v={s.now} />
      <VizStatRow k="window [lo…hi]" v={`[${s.lo}…${s.now}]`} />
      <VizStatRow k="k" v={s.k} />
      <VizStatRow k="i (tweet)" v={s.i ?? '—'} />
      <VizStatRow k="word @ i" v={s.i !== null ? s.tweets[s.i]!.word : '—'} />
      <VizStatRow k="distinct words" v={s.counts.length} />
      <VizStatRow k="phase" v={s.phase} />
      <VizStatRow k="result" v={s.result ? `[${s.result.join(', ')}]` : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-hash-maps-find-top-k-tweet-words-in-last';
export const title = 'Find top K tweet words in last';

function computeResult(input: TopKInput): string[] {
  const counts = new Map<string, number>();
  for (const tw of input.tweets) {
    if (tw.time > input.now || input.now - tw.time > input.window) continue;
    counts.set(tw.word, (counts.get(tw.word) ?? 0) + 1);
  }
  const ranked = [...counts.entries()].sort(byCountThenWord);
  return ranked.slice(0, Math.min(input.k, ranked.length)).map(([w]) => w);
}

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz(
  'prep-hash-maps-find-top-k-tweet-words-in-last',
);
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'tk1',
      label: 'cat@3 dog@6 cat@7 fox@9 cat@10 dog@12 · now=10, win=5, k=2',
      hint: 'The window is [5, 10]: cat@3 is too old and dog@12 is in the future, so cat=2, dog=1, fox=1; the tie at 1 goes alphabetically, giving [cat, dog].',
      value: {
        tweets: [
          { word: 'cat', time: 3 },
          { word: 'dog', time: 6 },
          { word: 'cat', time: 7 },
          { word: 'fox', time: 9 },
          { word: 'cat', time: 10 },
          { word: 'dog', time: 12 },
        ],
        now: 10,
        window: 5,
        k: 2,
      },
    },
    {
      id: 'tk2',
      label: 'hi@2 go@5 hi@6 go@8 · now=8, win=4, k=1',
      value: {
        tweets: [
          { word: 'hi', time: 2 },
          { word: 'go', time: 5 },
          { word: 'hi', time: 6 },
          { word: 'go', time: 8 },
        ],
        now: 8,
        window: 4,
        k: 1,
      },
    },
    {
      id: 'tk3',
      label: 'go@4 map@5 key@7 map@8 go@9 key@9 sql@11 · now=9, win=5, k=2',
      hint: 'The window [4, 9] includes both ends, so go@4 counts and sql@11 does not; go, key and map each appear twice, so ties go alphabetically: [go, key].',
      value: {
        tweets: [
          { word: 'go', time: 4 },
          { word: 'map', time: 5 },
          { word: 'key', time: 7 },
          { word: 'map', time: 8 },
          { word: 'go', time: 9 },
          { word: 'key', time: 9 },
          { word: 'sql', time: 11 },
        ],
        now: 9,
        window: 5,
        k: 2,
      },
    },
    {
      id: 'tk4',
      label: 'old@1 old@2 old@3 new@7 new@9 late@11 late@12 late@13 · now=10, win=4, k=1',
      hint: 'Only new@7 and new@9 fall inside [6, 10]: old is too old and late is still in the future, so the answer is [new] — counting every tweet would pick late or old (3 each).',
      value: {
        tweets: [
          { word: 'old', time: 1 },
          { word: 'old', time: 2 },
          { word: 'old', time: 3 },
          { word: 'new', time: 7 },
          { word: 'new', time: 9 },
          { word: 'late', time: 11 },
          { word: 'late', time: 12 },
          { word: 'late', time: 13 },
        ],
        now: 10,
        window: 4,
        k: 1,
      },
    },
  ] satisfies SampleInput<TopKInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as TopKState | undefined;
    const res = s?.result ?? [];
    return res.length
      ? { ok: true, label: `[${res.join(', ')}]` }
      : { ok: false, label: 'no words' };
  },
};

// Reference used by sample-input authoring / sanity checks.
void computeResult;
