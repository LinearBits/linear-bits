import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import type { AlternativeSimulator } from '../types';
import { Cell, Cells, DpCanvas, Hopper, Track, useReplacedValues } from '../problems/dp-canvas';

interface StairsInput {
  n: number;
}

interface MemoState {
  n: number;
  /** memo[k] for k = 0..n; -1 = not computed yet (k ≤ 2 is never stored). */
  memo: number[];
  /** The open calls, outermost first. */
  stack: number[];
  k: number | null;
  calls: number;
  answer: number | null;
}

const EMPTY = -1;
const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

function record({ n }: StairsInput): Frame<MemoState>[] {
  const memo = new Array<number>(n + 1).fill(EMPTY);
  const stack: number[] = [];
  let calls = 0;
  let k: number | null = null;
  let answer: number | null = null;
  const { emit, frames } = createRecorder<MemoState>(() => ({
    n,
    memo: memo.slice(),
    stack: stack.slice(),
    k,
    calls,
    answer,
  }));

  emit(
    'INIT',
    `n=${n}`,
    `Top-down: ask for ways(${n}) and let it ask for the two smaller answers. memo starts empty, so each step is worked out once and then looked up.`,
    {},
  );

  const ways = (steps: number): number => {
    stack.push(steps);
    calls += 1;
    k = steps;
    if (steps <= 2) {
      emit(
        'BASE',
        `ways(${steps})=${steps}`,
        `ways(${steps}): ${steps} ≤ 2, so return ${steps} directly — ${steps === 0 ? 'no stairs' : steps === 1 ? 'one 1-step' : 'two 1-steps or one 2-step'}.`,
        {},
      );
      stack.pop();
      return steps;
    }
    if (memo[steps] !== EMPTY) {
      emit(
        'HIT',
        `memo[${steps}]`,
        `ways(${steps}) was already worked out: memo[${steps}] = ${memo[steps]}. Return it without recursing.`,
        {},
      );
      stack.pop();
      return memo[steps]!;
    }
    emit(
      'CALL',
      `ways(${steps})`,
      `ways(${steps}) is not in memo yet, so it needs ways(${steps - 1}) + ways(${steps - 2}). Call ways(${steps - 1}) first.`,
      {},
    );
    const one = ways(steps - 1);
    const two = ways(steps - 2);
    memo[steps] = one + two;
    k = steps;
    emit(
      'STORE',
      `memo[${steps}]=${memo[steps]}`,
      `Back in ways(${steps}): ways(${steps - 1}) = ${one} and ways(${steps - 2}) = ${two}, so memo[${steps}] = ${one} + ${two} = ${memo[steps]}.`,
      {},
    );
    stack.pop();
    return memo[steps]!;
  };

  answer = ways(n);
  k = n;
  emit(
    'DONE',
    `${answer} ${plural(answer, 'way', 'ways')}`,
    `ways(${n}) returns ${answer}: ${answer} distinct ${plural(answer, 'way', 'ways')} to climb ${n} ${plural(n, 'step', 'steps')}, after ${calls} ${plural(calls, 'call', 'calls')}.`,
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
  return memo.map((value, index) => (index <= 2 ? index : value === EMPTY ? '·' : value));
}

function View({ frame, previousFrame }: PluginViewProps<MemoState>) {
  const s = frame.state;
  const type = frame.move.type;
  const values = shown(s.memo);
  const replaced = useReplacedValues(
    values,
    previousFrame ? shown(previousFrame.state.memo) : null,
  );
  const step = s.answer !== null ? 2 : type === 'STORE' || type === 'HIT' ? 1 : 0;
  const story =
    s.answer !== null
      ? `${s.answer} ${plural(s.answer, 'way', 'ways')}`
      : s.k === null
        ? `ways(${s.n})`
        : type === 'STORE'
          ? `memo[${s.k}] = ${s.memo[s.k]}`
          : type === 'HIT'
            ? `memo[${s.k}] hit`
            : `ways(${s.k})`;
  return (
    <DpCanvas
      steps={MEMO_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'n', v: String(s.n) },
        { k: 'calls', v: String(s.calls) },
        { k: 'depth', v: String(s.stack.length) },
        {
          k: 'ways',
          v: s.answer === null ? '…' : String(s.answer),
          ...(s.answer !== null ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <Track n={values.length}>
        <Cells n={values.length}>
          {values.map((value, index) => {
            const tone =
              s.answer !== null && index === s.n
                ? 'is-good'
                : index === s.k
                  ? type === 'HIT' || type === 'STORE'
                    ? 'is-good'
                    : 'is-now'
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
        <Hopper at={s.k} label="k" />
      </Track>
      <div className="ac-chips" aria-label="call stack">
        <em>calls</em>
        {s.stack.length === 0 ? (
          <i>none open</i>
        ) : (
          s.stack.map((call, index) => (
            <i key={index} className={index === s.stack.length - 1 ? 'is-good' : undefined}>
              ways({call})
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
      <VizStatRow k="n" v={s.n} />
      <VizStatRow k="k (current call)" v={s.k ?? '—'} />
      <VizStatRow k="open calls" v={s.stack.map((call) => `ways(${call})`).join(' → ') || '—'} />
      <VizStatRow k="calls made" v={s.calls} />
      <VizStatRow k="answer" v={s.answer ?? '…'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-58-climbing-stairs';
export const approachId = 'top-down-memoization';

export const simulator: AlternativeSimulator = {
  time: 'O(n)',
  space: 'O(n)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const v = (frames[frames.length - 1]?.state as MemoState | undefined)?.answer ?? 0;
    return { ok: true, label: `${v} ${plural(v, 'way', 'ways')}` };
  },
};
