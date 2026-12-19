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
  type RowLink,
  type RowPointer,
  type ShelfProbe,
  type Tone,
} from './hash-family-kit';

interface SortPairsInput {
  // Each entry maps a key to the value that follows it in the chain.
  pairs: [string, string][];
}

interface SortPairsState {
  pairs: [string, string][]; // the raw key->next links
  dest: string[]; // values seen on the right-hand side (cannot be the head)
  keys: string[]; // all keys, for the pointer row
  start: string | null; // the discovered head (key never used as a value)
  scanKey: string | null; // key being checked while hunting for the head
  cur: string | null; // current key while walking the chain
  next: string | null; // the successor link we just followed
  route: string[]; // accumulated 'a-b' segments
  done: boolean;
}

function record({ pairs }: SortPairsInput): Frame<SortPairsState>[] {
  const inputMap = new Map<string, string>(pairs);
  const keys = pairs.map(([k]) => k);

  const dest: string[] = [];
  let start: string | null = null;
  const route: string[] = [];

  const { emit, frames } = createPrepRecorder<SortPairsState>(() => ({
    pairs,
    keys,
    dest: [...dest],
    start,
    scanKey: null,
    cur: null,
    next: null,
    route: [...route],
    done: false,
  }));

  emit(
    'INIT',
    `${pairs.length} pairs`,
    `Sort pairs: each entry links a key to its next value. We rebuild the single chain by finding the head (a key that never appears as a value) and walking the map from there.`,
    {},
  );

  // Pass 1: collect every value into the dest set — these can never be the head.
  for (const [, v] of pairs) {
    dest.push(v);
    emit(
      'DEST',
      `dest += ${v}`,
      `Record "${v}" as a destination: it appears on the right of a link, so it has something pointing at it and cannot be the start.`,
      { dest: [...dest] },
    );
  }

  // Pass 2: the head is the one key that is not in dest.
  const destSet = new Set(dest);
  for (const k of keys) {
    if (!destSet.has(k)) {
      start = k;
      emit(
        'HEAD',
        `start=${k}`,
        `"${k}" is a key but never showed up as a destination, so nothing points to it — it is the head of the chain. Start walking here.`,
        { scanKey: k, start: k },
        'good',
      );
      break;
    }
    emit(
      'SCAN',
      `${k} in dest`,
      `"${k}" is also a destination, so something points to it — it is not the head. Keep looking.`,
      { scanKey: k },
    );
  }

  // Pass 3: walk the chain, appending 'cur-next' until a key has no link.
  let cur: string | null = start;
  while (cur !== null) {
    const next = inputMap.get(cur);
    if (next === undefined) {
      emit(
        'TAIL',
        `tail=${cur}`,
        `"${cur}" has no outgoing link, so it is the tail. Stop without appending a phantom "${cur}-" segment.`,
        { cur, next: null, route: [...route] },
        'good',
      );
      break;
    }
    const segment = `${cur}-${next}`;
    route.push(segment);
    emit(
      'WALK',
      `${segment}`,
      `Follow the link from "${cur}" to "${next}". Append the segment "${segment}" to the route, then move to "${next}".`,
      { cur, next, route: [...route] },
    );
    cur = next;
  }

  emit(
    'DONE',
    `${route.length} segments`,
    `Done. The reconstructed route is [${route.join(', ')}] — one pass to find destinations, one to find the head, one to walk the chain: Time O(n), Space O(n).`,
    { cur: null, next: null, done: true },
    'good',
  );

  return frames;
}

const SORT_PAIRS_STEPS = [
  { id: 'dest', label: 'Collect dest' },
  { id: 'head', label: 'Find head' },
  { id: 'walk', label: 'Walk chain' },
  { id: 'route', label: 'Route' },
] as const;

/** dest as the map it is in code: value → true, one tile per distinct value. */
function destEntries(dest: readonly string[]): [string, string][] {
  return [...new Set(dest)].map((v) => [v, 'true']);
}

function View({ frame, previousFrame }: PluginViewProps<SortPairsState>) {
  const s = frame.state;
  const move = frame.move.type;
  const hunting = move === 'SCAN' || move === 'HEAD';
  const walking = move === 'WALK' || move === 'TAIL';
  const step = s.done ? 3 : walking ? 2 : hunting ? 1 : 0;
  const nextOf = new Map(s.pairs);
  const destTiles = destEntries(s.dest);
  const diff = diffMap(destTiles, previousFrame ? destEntries(previousFrame.state.dest) : null);
  // DEST files the values in pair order, so the pair just read is the last one filed.
  const reading = move === 'DEST' ? s.dest.length - 1 : null;
  const scanAt = s.scanKey !== null ? s.keys.indexOf(s.scanKey) : -1;
  // The pair whose value is the scanned key: proof something points at it.
  const pointedFrom =
    move === 'SCAN' && s.scanKey !== null ? s.pairs.findIndex(([, v]) => v === s.scanKey) : -1;
  // The chain from the head, so walked keys stay lit even when the keys are out of order.
  const chain: string[] = [];
  for (
    let at = s.start;
    at !== null && nextOf.has(at) && chain.length < s.pairs.length;
    at = nextOf.get(at)!
  ) {
    chain.push(at);
  }
  const walkedCount =
    s.done || move === 'TAIL' ? s.route.length : move === 'WALK' ? s.route.length - 1 : 0;
  const walked = new Set(chain.slice(0, Math.max(0, walkedCount)));
  const curAt = walking && s.cur !== null ? s.keys.indexOf(s.cur) : -1;
  const nextAt = move === 'WALK' && s.next !== null ? s.keys.indexOf(s.next) : -1;
  const story = s.done
    ? `route of ${s.route.length} segments`
    : move === 'DEST'
      ? `dest[${s.dest[s.dest.length - 1]}] = true`
      : move === 'SCAN'
        ? `${s.scanKey} in dest · not the head`
        : move === 'HEAD'
          ? `${s.scanKey} not in dest → head`
          : move === 'WALK'
            ? `route += ${s.cur}-${s.next}`
            : move === 'TAIL'
              ? `${s.cur} has no link → tail`
              : `${s.pairs.length} pairs · find the head`;
  const cells: RowCell[] = s.keys.map((key, index) => {
    let tone: Tone | '' = '';
    let subTone: Tone | '' = '';
    if (s.done) {
      tone = 'good';
      subTone = 'good';
    } else if (reading !== null) {
      tone = index === reading ? 'now' : index < reading ? 'mem' : '';
      subTone = tone;
    } else if (hunting) {
      if (index === scanAt) tone = move === 'HEAD' ? 'good' : 'bad';
      else if (index === pointedFrom) {
        tone = 'look';
        subTone = 'look';
      } else if (index < scanAt) tone = 'dim';
    } else if (walking) {
      if (index === curAt) {
        tone = 'now';
        subTone = 'now';
      } else if (index === nextAt) tone = 'look';
      else if (walked.has(key)) {
        tone = 'mem';
        subTone = 'mem';
      }
    }
    const next = nextOf.get(key);
    return { value: key, tone, ...(next !== undefined ? { sub: `→ ${next}`, subTone } : {}) };
  });
  const links: RowLink[] =
    move === 'SCAN' && scanAt >= 0 && pointedFrom >= 0
      ? [
          {
            from: scanAt,
            to: pointedFrom,
            tone: 'bad',
            label: `${s.pairs[pointedFrom]![0]}→${s.scanKey}`,
          },
        ]
      : curAt >= 0 && nextAt >= 0
        ? [{ from: curAt, to: nextAt, tone: 'now', label: `${s.cur}-${s.next}` }]
        : [];
  const pointers: RowPointer[] = [
    { at: reading, label: 'v' },
    {
      at: hunting && scanAt >= 0 ? scanAt : null,
      label: 'k',
      ...(move === 'HEAD' ? { tone: 'good' as const } : {}),
    },
    { at: curAt >= 0 ? curAt : null, label: 'cur' },
  ];
  const probe: ShelfProbe | null =
    move === 'SCAN' && s.scanKey !== null
      ? { k: s.scanKey, state: 'hit', note: 'in dest' }
      : move === 'HEAD' && s.scanKey !== null
        ? { k: s.scanKey, state: 'miss', note: 'not in dest' }
        : null;
  return (
    <ArrayCanvas
      className="hk-board hk-dense"
      steps={SORT_PAIRS_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'pairs', v: String(s.pairs.length) },
        { k: 'head', v: s.start ?? '?' },
        { k: 'cur', v: s.cur ?? '—' },
        {
          k: 'route',
          v: `${s.route.length}/${s.pairs.length}`,
          ...(s.done ? { tone: s.route.length > 0 ? ('yes' as const) : ('no' as const) } : {}),
        },
      ]}
    >
      <HashRow cells={cells} linkGutter pointers={pointers} links={links} />
      <MapShelf
        label="dest"
        kv="value → true"
        probe={probe}
        limit={8}
        tiles={destTiles.map(([v, flag]) => ({
          id: v,
          k: v,
          v: flag,
          tone:
            s.done || walking
              ? 'dim'
              : move === 'SCAN' && v === s.scanKey
                ? 'look'
                : move === 'DEST' && (diff.added.has(v) || v === s.dest[s.dest.length - 1])
                  ? 'new'
                  : undefined,
        }))}
      />
      <ChipList
        label="route"
        empty={hunting || reading !== null ? 'after the head' : 'none yet'}
        items={s.route.map((segment, index) => ({
          id: `${index}:${segment}`,
          v: segment,
          tone:
            s.done || move === 'TAIL'
              ? 'pick'
              : move === 'WALK' && index === s.route.length - 1
                ? 'new'
                : undefined,
        }))}
      />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<SortPairsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="pairs" v={s.pairs.length} />
      <VizStatRow k="dest size" v={s.dest.length} />
      <VizStatRow k="start (head)" v={s.start ?? '—'} />
      <VizStatRow k="cur" v={s.cur ?? '—'} />
      <VizStatRow k="next" v={s.next ?? '—'} />
      <VizStatRow k="route len" v={s.route.length} />
    </VizInspector>
  );
}

export const manifestId = 'prep-hash-maps-sort-pairs';
export const title = 'Sort pairs';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-hash-maps-sort-pairs');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'sp1',
      label: 'a→b→c→d',
      value: {
        pairs: [
          ['c', 'd'],
          ['a', 'b'],
          ['b', 'c'],
        ],
      },
    },
    {
      id: 'sp2',
      label: 'x→y→z',
      value: {
        pairs: [
          ['y', 'z'],
          ['x', 'y'],
        ],
      },
    },
    {
      id: 'sp3',
      label: 'b→c→e→a→d',
      value: {
        pairs: [
          ['e', 'a'],
          ['c', 'e'],
          ['a', 'd'],
          ['b', 'c'],
        ],
      },
      hint: 'The chain is not alphabetical: b is the only key that is never a destination, so the route is b-c, c-e, e-a, a-d. Sorting the pairs would wrongly start with a-d.',
    },
  ] satisfies SampleInput<SortPairsInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SortPairsState | undefined;
    return s && s.route.length > 0
      ? { ok: true, label: s.route.join(', ') }
      : { ok: false, label: 'no chain' };
  },
};
