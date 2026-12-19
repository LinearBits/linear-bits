import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { markAlgorithmCanvasView } from '../../../canvas';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import {
  Cell,
  Cells,
  DP_STEPS,
  DpCanvas,
  Hopper,
  Track,
  dpPhase,
  useReplacedValues,
} from './dp-canvas';

interface ShelfInput {
  books: [number, number][]; // [thickness, height]
  shelfWidth: number;
}

interface ShelfState {
  books: [number, number][];
  shelfWidth: number;
  dp: number[]; // dp[i] = min total height for first i books; INF = not yet decided
  i: number | null; // book count currently being filled (1..n)
  from: number | null; // chosen shelf start: dp[from] is reused
  done: boolean;
}

const INF = 1 << 30;

const firstBooks = (count: number) => (count === 1 ? 'the first book' : `the first ${count} books`);
const bookSpan = (from: number, to: number) =>
  from === to ? `book ${to} alone` : `books ${from}..${to}`;

function record({ books, shelfWidth }: ShelfInput): Frame<ShelfState>[] {
  const n = books.length;
  const dp = new Array<number>(n + 1).fill(0);
  const { emit, frames } = createRecorder<ShelfState>(() => ({
    books: books,
    shelfWidth: shelfWidth,
    dp: dp.slice(),
    i: null,
    from: null,
    done: false,
  }));

  emit(
    'INIT',
    `${n} books, width ${shelfWidth}`,
    `dp[i] will hold the least total height for the first i books. dp starts as ${n + 1} zeros, and dp[0] = 0 is already right: shelving no books takes no height.`,
    { i: 0, from: null },
  );

  for (let i = 1; i <= n; i++) dp[i] = INF;
  emit(
    'BASE',
    `dp[1..${n}]=∞`,
    `Mark dp[1..${n}] as ∞ (1 << 30) so the first real shelf layout found for each prefix replaces it.`,
    { i: null, from: null },
  );

  for (let i = 1; i <= n; i++) {
    let w = 0;
    let h = 0;
    let best = INF;
    let bestFrom: number | null = null;
    let tried = 0;
    // Pull books j..i onto one new shelf, scanning j from i down to 1.
    for (let j = i; j >= 1; j--) {
      w += books[j - 1]![0];
      if (w > shelfWidth) break;
      tried += 1;
      if (books[j - 1]![1] > h) h = books[j - 1]![1];
      if (dp[j - 1]! + h < best) {
        best = dp[j - 1]! + h;
        bestFrom = j - 1;
      }
    }
    dp[i] = best;
    const start = (bestFrom as number) + 1; // first book index (1-based) on the last shelf
    const shelfH = best - dp[bestFrom as number]!;
    emit(
      'FILL',
      `dp[${i}]=${best}`,
      `Best for ${firstBooks(i)} (${tried} last-shelf ${tried === 1 ? 'start fits' : 'starts fit'}): put ${bookSpan(start, i)} on the last shelf (height ${shelfH}) on top of dp[${bestFrom}] (=${dp[bestFrom as number]}), so dp[${i}] = ${dp[bestFrom as number]} + ${shelfH} = ${best}.`,
      { i: i, from: bestFrom },
    );
  }

  emit(
    'DONE',
    `height ${dp[n]}`,
    `Every prefix is done. Return dp[${n}] = ${dp[n]}: the minimum total shelf height for all ${n} books.`,
    { i: n, from: null, done: true },
    'good',
  );
  return frames;
}

function shown(dp: readonly number[]) {
  return dp.map((value) => (value >= INF ? '∞' : value));
}

function View({ frame, previousFrame }: PluginViewProps<ShelfState>) {
  const s = frame.state;
  const values = shown(s.dp);
  const replaced = useReplacedValues(values, previousFrame ? shown(previousFrame.state.dp) : null);
  const n = s.books.length;
  const known = s.dp[n]! < INF;
  const story = s.done
    ? `height ${s.dp[n]}`
    : s.i !== null && s.from !== null
      ? `dp[${s.i}] = dp[${s.from}] + shelf`
      : s.i !== null
        ? `dp[${s.i}] = ${values[s.i]}`
        : `${n} books`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={dpPhase(frame.move.type, s.done)}
      story={story}
      meta={[
        { k: 'i', v: s.i == null ? '—' : String(s.i) },
        { k: 'from', v: s.from == null ? '—' : String(s.from) },
        {
          k: 'height',
          v: known ? String(s.dp[n]) : '…',
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <Track n={s.dp.length}>
        <Cells n={s.dp.length}>
          {values.map((value, index) => {
            const tone =
              s.done && index === n
                ? 'is-good'
                : s.i === index
                  ? 'is-now'
                  : s.from === index
                    ? 'is-pick'
                    : value === '∞'
                      ? 'is-dim'
                      : '';
            return (
              <Cell
                key={index}
                i={index}
                value={value}
                tone={tone}
                prev={replaced[index]}
                indexOutside
              />
            );
          })}
        </Cells>
        <Hopper at={s.i} label="i" />
        <Hopper at={s.from} label="from" tone="good" side="left" />
      </Track>
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<ShelfState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cell = (idx: number) =>
    idx >= 0 && idx < s.dp.length ? (s.dp[idx]! >= INF ? '∞' : s.dp[idx]) : '—';
  const n = s.books.length;
  const done = s.dp[n]! < INF;
  return (
    <VizInspector>
      <VizStatRow k="books" v={n} />
      <VizStatRow k="shelf width" v={s.shelfWidth} />
      <VizStatRow k="placing i" v={s.i ?? '—'} />
      <VizStatRow k="shelf start (from)" v={s.from !== null ? s.from + 1 : '—'} />
      <VizStatRow k="dp[from]" v={s.from !== null ? cell(s.from) : '—'} />
      <VizStatRow k="dp[i]" v={s.i !== null ? cell(s.i) : '—'} />
      <VizStatRow k="answer" v={done ? `height ${s.dp[n]}` : '…filling'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-62-filling-bookcase-shelves';
export const title = 'Filling Bookcase Shelves';

export const simulator: ProblemSimulator = {
  inputs: [
    {
      id: 'bk7',
      label: '7 books, width 4',
      value: {
        books: [
          [1, 1],
          [2, 3],
          [2, 3],
          [1, 1],
          [1, 1],
          [1, 1],
          [1, 2],
        ],
        shelfWidth: 4,
      },
    },
    {
      id: 'bk3',
      label: '3 books, width 4',
      value: {
        books: [
          [1, 3],
          [2, 4],
          [3, 2],
        ],
        shelfWidth: 4,
      },
    },
  ] satisfies SampleInput<ShelfInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = (frames[frames.length - 1]?.state as ShelfState) ?? null;
    const v = s ? s.dp[s.books.length] : INF;
    return { ok: true, label: `height ${v}` };
  },
};
