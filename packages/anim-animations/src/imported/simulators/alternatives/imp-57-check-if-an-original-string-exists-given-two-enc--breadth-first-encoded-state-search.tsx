import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import type { AlternativeSimulator } from '../types';
import { DpCanvas, DpTable, type DpCoord } from '../problems/dp-canvas';

interface OSEInput {
  s1: string;
  s2: string;
}

/** [firstIndex, secondIndex, difference] */
type EncodedState = [number, number, number];

interface BfsState {
  s1: string;
  s2: string;
  /** States still waiting in the queue (from head on). */
  queue: EncodedState[];
  /** Every state ever enqueued, in order. */
  seen: EncodedState[];
  /** The state popped at this step. */
  cur: EncodedState | null;
  /** State this frame enqueued (or found already seen). */
  next: EncodedState | null;
  popped: number;
  answer: boolean | null;
}

const isDigit = (c: string | undefined) => c !== undefined && c >= '0' && c <= '9';
const isLower = (c: string | undefined) => c !== undefined && c >= 'a' && c <= 'z';
const fmt = (s: EncodedState) => `(${s[0]}, ${s[1]}, ${s[2]})`;

function record({ s1, s2 }: OSEInput): Frame<BfsState>[] {
  const m = s1.length;
  const n = s2.length;
  const queue: EncodedState[] = [[0, 0, 0]];
  const seenKeys = new Set<string>(['0,0,0']);
  const seen: EncodedState[] = [[0, 0, 0]];
  let popped = 0;
  let cur: EncodedState | null = null;
  let next: EncodedState | null = null;
  let answer: boolean | null = null;
  const { emit, frames } = createRecorder<BfsState>(() => ({
    s1,
    s2,
    queue: queue.slice(popped).map((s) => [s[0], s[1], s[2]] as EncodedState),
    seen: seen.map((s) => [s[0], s[1], s[2]] as EncodedState),
    cur,
    next,
    popped,
    answer,
  }));

  emit(
    'INIT',
    `"${s1}" ?= "${s2}"`,
    'BFS over encoded states (i in s1, j in s2, diff = hidden letters s1 is ahead by). The queue and the seen set both start with (0, 0, 0).',
    {},
  );

  const enqueue = (state: EncodedState, why: string) => {
    next = state;
    const key = state.join(',');
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      seen.push(state);
      queue.push(state);
      emit(
        'PUSH',
        fmt(state),
        `${why} → ${fmt(state)} is new: mark it seen and add it to the queue (${queue.length - popped} waiting).`,
        {},
      );
    } else {
      emit(
        'SEEN',
        fmt(state),
        `${why} → ${fmt(state)} was already seen, so enqueue does nothing.`,
        {},
      );
    }
  };

  for (let head = 0; head < queue.length; head++) {
    const state = queue[head]!;
    const [i, j, diff] = state;
    cur = state;
    next = null;
    popped = head + 1;
    emit(
      'POP',
      fmt(state),
      `Take ${fmt(state)} from the front of the queue: i = ${i}, j = ${j}, diff = ${diff}.`,
      {},
    );
    if (i === m && j === n) {
      if (diff === 0) {
        answer = true;
        emit(
          'FOUND',
          'true',
          `Both strings are used up and diff = 0: "${s1}" and "${s2}" can encode the same original string. Return true after ${popped} ${popped === 1 ? 'pop' : 'pops'}.`,
          {},
          'good',
        );
        return frames;
      }
      emit(
        'ENDSKIP',
        `diff ${diff}`,
        `Both strings are used up but diff = ${diff} ≠ 0 — the lengths disagree. Skip it (continue) and take the next state.`,
        {},
        'bad',
      );
      continue;
    }
    let moves = 0;
    if (i < m && isDigit(s1[i])) {
      let value = 0;
      for (let index = i; index < m && isDigit(s1[index]); index++) {
        value = value * 10 + (s1.charCodeAt(index) - 48);
        moves += 1;
        enqueue([index + 1, j, diff + value], `s1's digit run read as ${value}`);
      }
    }
    if (j < n && isDigit(s2[j])) {
      let value = 0;
      for (let index = j; index < n && isDigit(s2[index]); index++) {
        value = value * 10 + (s2.charCodeAt(index) - 48);
        moves += 1;
        enqueue([i, index + 1, diff - value], `s2's digit run read as ${value}`);
      }
    }
    if (diff > 0 && j < n && isLower(s2[j])) {
      moves += 1;
      enqueue([i, j + 1, diff - 1], `diff > 0: a hidden s1 letter covers s2[${j}] = '${s2[j]}'`);
    }
    if (diff < 0 && i < m && isLower(s1[i])) {
      moves += 1;
      enqueue([i + 1, j, diff + 1], `diff < 0: a hidden s2 letter covers s1[${i}] = '${s1[i]}'`);
    }
    if (diff === 0 && i < m && j < n && isLower(s1[i]) && isLower(s2[j]) && s1[i] === s2[j]) {
      moves += 1;
      enqueue([i + 1, j + 1, 0], `diff = 0 and letters match: s1[${i}] = s2[${j}] = '${s1[i]}'`);
    }
    if (moves === 0) {
      next = null;
      const reason =
        diff === 0 && i < m && j < n
          ? `diff = 0 but '${s1[i]}' ≠ '${s2[j]}'`
          : diff > 0
            ? `diff = ${diff} > 0 but s2 has no letter left to cover`
            : diff < 0
              ? `diff = ${diff} < 0 but s1 has no letter left to cover`
              : 'one string is used up while the other is not';
      emit(
        'STUCK',
        fmt(state),
        `${reason}: no rule applies, so ${fmt(state)} adds nothing to the queue.`,
        {},
        'bad',
      );
    }
  }

  cur = null;
  next = null;
  answer = false;
  emit(
    'MISS',
    'false',
    `The queue is empty after ${popped} ${popped === 1 ? 'pop' : 'pops'} and no state reached the end with diff 0: "${s1}" and "${s2}" cannot encode the same string. Return false.`,
    {},
    'bad',
  );
  return frames;
}

const BFS_STEPS = [
  { id: 'pop', label: 'Pop' },
  { id: 'push', label: 'Expand' },
  { id: 'done', label: 'Answer' },
] as const;

function cellsFor(s: BfsState) {
  const m = s.s1.length;
  const n = s.s2.length;
  const diffs: number[][][] = Array.from({ length: m + 1 }, () =>
    Array.from({ length: n + 1 }, () => []),
  );
  for (const [i, j, diff] of s.seen) diffs[i]![j]!.push(diff);
  return diffs.map((row) =>
    row.map((list) =>
      list.length === 0
        ? '·'
        : list.length <= 2
          ? list.join(',')
          : `${list.slice(0, 2).join(',')}…`,
    ),
  );
}

function View({ frame }: PluginViewProps<BfsState>) {
  const s = frame.state;
  const type = frame.move.type;
  const cells = cellsFor(s);
  const step = s.answer !== null ? 2 : type === 'POP' || type === 'INIT' ? 0 : 1;
  const active: DpCoord | null = s.cur ? [s.cur[0], s.cur[1]] : null;
  const sources: DpCoord[] = s.next ? [[s.next[0], s.next[1]]] : [];
  const story =
    s.answer !== null
      ? String(s.answer)
      : s.next
        ? `${s.cur ? fmt(s.cur) : ''} → ${fmt(s.next)}`
        : s.cur
          ? fmt(s.cur)
          : `"${s.s1}" ?= "${s.s2}"`;
  return (
    <DpCanvas
      steps={BFS_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'popped', v: String(s.popped) },
        { k: 'queue', v: String(s.queue.length) },
        { k: 'seen', v: String(s.seen.length) },
        {
          k: 'same',
          v: s.answer === null ? '…' : String(s.answer),
          ...(s.answer !== null ? { tone: s.answer ? ('yes' as const) : ('no' as const) } : {}),
        },
      ]}
    >
      <DpTable
        cells={cells}
        rowHeads={['ε', ...s.s1.split('')]}
        colHeads={['ε', ...s.s2.split('')]}
        corner="i\j"
        active={active}
        sources={sources}
        done={s.answer === true}
      />
      <div className="ac-chips" aria-label="queue">
        <em>queue</em>
        {s.queue.length === 0 ? (
          <i>empty</i>
        ) : (
          s.queue.slice(0, 6).map((state, index) => (
            <i
              key={index}
              className={
                s.next && type === 'PUSH' && state.join(',') === s.next.join(',')
                  ? 'is-good'
                  : undefined
              }
            >
              ({state[0]},{state[1]},{state[2]})
            </i>
          ))
        )}
        {s.queue.length > 6 ? <i>+{s.queue.length - 6}</i> : null}
      </div>
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<BfsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="s1" v={`"${s.s1}"`} />
      <VizStatRow k="s2" v={`"${s.s2}"`} />
      <VizStatRow k="state" v={s.cur ? fmt(s.cur) : '—'} />
      <VizStatRow k="queue waiting" v={s.queue.length} />
      <VizStatRow k="seen states" v={s.seen.length} />
      <VizStatRow k="answer" v={s.answer === null ? '…searching' : String(s.answer)} />
    </VizInspector>
  );
}

export const manifestId = 'imp-57-check-if-an-original-string-exists-given-two-enc';
export const approachId = 'breadth-first-encoded-state-search';

export const simulator: AlternativeSimulator = {
  time: 'O(N·M·D·L)',
  space: 'O(N·M·D)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const ok = (frames[frames.length - 1]?.state as BfsState | undefined)?.answer === true;
    return { ok, label: ok ? 'true' : 'false' };
  },
};
