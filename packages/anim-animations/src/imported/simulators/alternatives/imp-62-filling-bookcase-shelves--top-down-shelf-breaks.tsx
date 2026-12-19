import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import type { AlternativeSimulator } from '../types';
import { Cell, Cells, DpCanvas, Hopper, Track, useReplacedValues } from '../problems/dp-canvas';

interface ShelfInput {
  books: [number, number][]; // [thickness, height]
  shelfWidth: number;
}

interface MemoState {
  books: [number, number][];
  shelfWidth: number;
  /** memo[start] for start = 0..n-1, plus the base cell n (place(n) = 0, never stored); EMPTY = not known. */
  memo: number[];
  stack: number[];
  start: number | null;
  /** Last book on the shelf being tried (inclusive), or null. */
  end: number | null;
  width: number | null;
  height: number | null;
  best: number | null;
  calls: number;
  answer: number | null;
}

const EMPTY = -1;
const INF = 1 << 30;
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const show = (value: number | null) => (value === null ? '—' : value >= INF ? '∞' : String(value));
const span = (from: number, to: number) =>
  from === to ? `books[${from}]` : `books[${from}..${to}]`;

function record({ books, shelfWidth }: ShelfInput): Frame<MemoState>[] {
  const n = books.length;
  const memo = new Array<number>(n + 1).fill(EMPTY);
  const stack: number[] = [];
  let start: number | null = null;
  let end: number | null = null;
  let width: number | null = null;
  let height: number | null = null;
  let best: number | null = null;
  let calls = 0;
  let answer: number | null = null;
  const { emit, frames } = createRecorder<MemoState>(() => ({
    books,
    shelfWidth,
    memo: memo.slice(),
    stack: stack.slice(),
    start,
    end,
    width,
    height,
    best,
    calls,
    answer,
  }));

  emit(
    'INIT',
    `${n} books, width ${shelfWidth}`,
    `Top-down: place(start) = least height to shelve books[start:], starting a fresh shelf at start. memo starts empty; ask for place(0).`,
    {},
  );

  const place = (from: number): number => {
    stack.push(from);
    calls += 1;
    start = from;
    end = null;
    width = null;
    height = null;
    best = null;
    if (from === n) {
      memo[n] = 0;
      emit(
        'BASE',
        `place(${n})=0`,
        `place(${n}): every book is already shelved, so no more height is needed — return 0.`,
        {},
        'good',
      );
      stack.pop();
      return 0;
    }
    if (memo[from] !== EMPTY) {
      emit(
        'HIT',
        `memo[${from}]`,
        `place(${from}) is already in memo: ${memo[from]}. Return it without trying the shelf breaks again.`,
        {},
      );
      stack.pop();
      return memo[from]!;
    }
    let w = 0;
    let h = 0;
    let localBest = INF;
    width = w;
    height = h;
    best = localBest;
    emit(
      'ENTER',
      `place(${from})`,
      `place(${from}) is not in memo. Open a new shelf at books[${from}]: width = 0, height = 0, best = inf. Try ending the shelf after each book that still fits.`,
      {},
    );
    for (let e = from; e < n; e++) {
      w += books[e]![0];
      start = from;
      end = e;
      width = w;
      height = h;
      best = localBest;
      if (w > shelfWidth) {
        emit(
          'BREAK',
          `width ${w} > ${shelfWidth}`,
          `Adding books[${e}] (thickness ${books[e]![0]}) makes the shelf ${w} wide, over the limit ${shelfWidth} — stop; no longer shelf can start at ${from}.`,
          {},
          'bad',
        );
        break;
      }
      if (books[e]![1] > h) h = books[e]![1];
      height = h;
      emit(
        'ADD',
        `${span(from, e)}`,
        `Put books[${e}] on this shelf: width ${w} ≤ ${shelfWidth}, height = tallest so far = ${h}. Break the shelf here and ask place(${e + 1}) for the rest.`,
        {},
      );
      const rest = place(e + 1);
      const candidate = h + rest;
      start = from;
      end = e;
      width = w;
      height = h;
      if (candidate < localBest) {
        localBest = candidate;
        best = localBest;
        emit(
          'BETTER',
          `best=${localBest}`,
          `Back in place(${from}): shelf ${span(from, e)} costs ${h} + place(${e + 1}) = ${h} + ${rest} = ${candidate}, better than before — best = ${candidate}.`,
          {},
        );
      } else {
        best = localBest;
        emit(
          'NOGAIN',
          `best=${localBest}`,
          `Back in place(${from}): shelf ${span(from, e)} costs ${h} + ${rest} = ${candidate}, not below best = ${localBest}. Keep best.`,
          {},
        );
      }
    }
    memo[from] = localBest;
    start = from;
    end = null;
    best = localBest;
    emit(
      'STORE',
      `memo[${from}]=${localBest}`,
      `All shelf breaks from books[${from}] tried: store memo[${from}] = ${localBest} and return it.`,
      {},
    );
    stack.pop();
    return localBest;
  };

  answer = place(0);
  start = 0;
  end = null;
  width = null;
  height = null;
  best = null;
  emit(
    'DONE',
    `height ${answer}`,
    `place(0) returns ${answer}: the minimum total shelf height for all ${n} books, after ${plural(calls, 'call', 'calls')}.`,
    {},
    'good',
  );
  return frames;
}

const MEMO_STEPS = [
  { id: 'ask', label: 'Ask' },
  { id: 'unwind', label: 'Unwind' },
  { id: 'done', label: 'Answer' },
] as const;

function shown(memo: readonly number[]) {
  return memo.map((value) => (value === EMPTY ? '·' : value));
}

function View({ frame, previousFrame }: PluginViewProps<MemoState>) {
  const s = frame.state;
  const type = frame.move.type;
  const values = shown(s.memo);
  const replaced = useReplacedValues(
    values,
    previousFrame ? shown(previousFrame.state.memo) : null,
  );
  const step =
    s.answer !== null ? 2 : type === 'INIT' || type === 'ENTER' || type === 'ADD' ? 0 : 1;
  const child =
    type === 'ADD' || type === 'BETTER' || type === 'NOGAIN'
      ? s.end === null
        ? null
        : s.end + 1
      : null;
  const story =
    s.answer !== null
      ? `height ${s.answer}`
      : s.start === null
        ? 'place(0)'
        : type === 'STORE'
          ? `memo[${s.start}] = ${values[s.start]}`
          : type === 'HIT'
            ? `memo[${s.start}] hit`
            : s.end !== null
              ? `shelf ${span(s.start, s.end)}`
              : `place(${s.start})`;
  return (
    <DpCanvas
      steps={MEMO_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'calls', v: String(s.calls) },
        { k: 'depth', v: String(s.stack.length) },
        {
          k: 'width',
          v: s.width === null ? '—' : `${s.width}/${s.shelfWidth}`,
          ...(type === 'BREAK' ? { tone: 'no' as const } : {}),
        },
        { k: 'best', v: show(s.best) },
        {
          k: 'height',
          v: s.answer === null ? '…' : String(s.answer),
          ...(s.answer !== null ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <Track n={values.length}>
        <Cells n={values.length}>
          {values.map((value, index) => {
            const tone =
              s.answer !== null && index === 0
                ? 'is-good'
                : index === s.start
                  ? type === 'HIT' || type === 'STORE' || type === 'BASE'
                    ? 'is-good'
                    : 'is-now'
                  : index === child
                    ? 'is-pick'
                    : s.stack.includes(index)
                      ? 'is-pick'
                      : value === '·'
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
        <Hopper at={s.start} label="start" />
        <Hopper at={child} label="end+1" tone="good" side="left" />
      </Track>
      <div className="ac-chips" aria-label="current shelf">
        <em>shelf</em>
        {s.start === null || s.end === null ? (
          <i>none open</i>
        ) : (
          s.books.slice(s.start, s.end + 1).map((book, index) => (
            <i
              key={index}
              className={type === 'BREAK' && index === s.end! - s.start! ? 'is-bad' : 'is-good'}
            >
              {book[0]}×{book[1]}
            </i>
          ))
        )}
      </div>
      <div className="ac-chips" aria-label="call stack">
        <em>calls</em>
        {s.stack.length === 0 ? (
          <i>none open</i>
        ) : (
          s.stack.map((call, index) => (
            <i key={index} className={index === s.stack.length - 1 ? 'is-good' : undefined}>
              place({call})
            </i>
          ))
        )}
      </div>
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<MemoState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="shelf width" v={s.shelfWidth} />
      <VizStatRow k="current call" v={s.start === null ? '—' : `place(${s.start})`} />
      <VizStatRow k="shelf" v={s.start !== null && s.end !== null ? span(s.start, s.end) : '—'} />
      <VizStatRow k="width / height" v={s.width === null ? '—' : `${s.width} / ${s.height ?? 0}`} />
      <VizStatRow k="best so far" v={show(s.best)} />
      <VizStatRow k="calls made" v={s.calls} />
      <VizStatRow k="answer" v={s.answer === null ? '…' : `height ${s.answer}`} />
    </VizInspector>
  );
}

export const manifestId = 'imp-62-filling-bookcase-shelves';
export const approachId = 'top-down-shelf-breaks';

export const simulator: AlternativeSimulator = {
  time: 'O(N²)',
  space: 'O(N)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const v = (frames[frames.length - 1]?.state as MemoState | undefined)?.answer ?? 0;
    return { ok: true, label: `height ${v}` };
  },
};
