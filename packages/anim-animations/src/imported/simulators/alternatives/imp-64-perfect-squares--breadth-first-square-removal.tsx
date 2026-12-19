import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import type { AlternativeSimulator } from '../types';
import { Cell, Cells, DpCanvas, Hopper, Track, useReplacedValues } from '../problems/dp-canvas';

interface SquaresInput {
  n: number;
}

interface BfsState {
  n: number;
  squares: number[];
  /** depth[r] = squares peeled off n to first reach remainder r; -1 = not visited. */
  depth: number[];
  queue: number[];
  steps: number;
  levelSize: number;
  remaining: number | null;
  square: number | null;
  next: number | null;
  answer: number | null;
}

const UNSEEN = -1;
const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

function record({ n }: SquaresInput): Frame<BfsState>[] {
  const squares: number[] = [];
  const depth = new Array<number>(n + 1).fill(UNSEEN);
  let queue: number[] = [];
  let steps = 0;
  let levelSize = 0;
  let remaining: number | null = null;
  let square: number | null = null;
  let next: number | null = null;
  let answer: number | null = null;
  const { emit, frames } = createRecorder<BfsState>(() => ({
    n,
    squares: squares.slice(),
    depth: depth.slice(),
    queue: queue.slice(),
    steps,
    levelSize,
    remaining,
    square,
    next,
    answer,
  }));

  for (let value = 1; value * value <= n; value++) squares.push(value * value);
  emit(
    'INIT',
    `squares ${squares.join(',')}`,
    `List every square ≤ ${n}: [${squares.join(', ')}]. Each one is an edge: subtract it from a remainder. The first level of the search that hits 0 exactly uses the fewest squares.`,
    {},
  );

  depth[n] = 0;
  queue = [n];
  emit(
    'SEED',
    `queue [${n}]`,
    `Mark ${n} visited and queue it: the search starts from the whole number, with 0 squares used.`,
    {},
  );

  while (queue.length > 0) {
    levelSize = queue.length;
    steps += 1;
    remaining = null;
    square = null;
    next = null;
    emit(
      'LEVEL',
      `steps=${steps}`,
      `Start level ${steps} with the ${levelSize} queued ${plural(levelSize, 'remainder', 'remainders')} [${queue.join(', ')}]: subtracting one more square from ${plural(levelSize, 'it', 'any of them')} makes ${steps} ${plural(steps, 'square', 'squares')} used.`,
      {},
    );
    for (let count = 0; count < levelSize; count++) {
      remaining = queue[0]!;
      queue = queue.slice(1);
      square = null;
      next = null;
      emit(
        'POP',
        `pop ${remaining}`,
        `Take ${remaining} off the front of the queue and try subtracting each square from it.`,
        {},
      );
      for (const sq of squares) {
        square = sq;
        next = null;
        if (sq > remaining) {
          emit(
            'BREAK',
            `${sq} > ${remaining}`,
            `Square ${sq} is bigger than ${remaining}, and the list is sorted, so no later square fits either. Stop trying squares for ${remaining}.`,
            {},
          );
          break;
        }
        if (sq === remaining) {
          answer = steps;
          next = 0;
          depth[0] = steps;
          emit(
            'FOUND',
            `${steps} ${plural(steps, 'square', 'squares')}`,
            `Square ${sq} equals ${remaining}: subtracting it reaches 0 on level ${steps}. Return ${steps} — no shorter level got there, so ${steps} is the fewest squares summing to ${n}.`,
            {},
            'good',
          );
          return frames;
        }
        next = remaining - sq;
        if (depth[next] === UNSEEN) {
          depth[next] = steps;
          queue = [...queue, next];
          emit(
            'PUSH',
            `queue ${next}`,
            `${remaining} − ${sq} = ${next}, not seen before. Mark it visited and queue it: it is ${steps} ${plural(steps, 'square', 'squares')} away from ${n}.`,
            {},
          );
        } else {
          emit(
            'SEEN',
            `${next} seen`,
            `${remaining} − ${sq} = ${next}, but ${next} is already visited (reached in ${depth[next]} ${plural(depth[next]!, 'square', 'squares')}), so it is not queued again.`,
            {},
          );
        }
      }
    }
  }
  answer = 0;
  emit('DONE', '0', `The queue ran dry without reaching 0, so return 0.`, {});
  return frames;
}

function shown(depth: readonly number[]) {
  return depth.map((value) => (value === UNSEEN ? '·' : value));
}

const BFS_STEPS = [
  { id: 'seed', label: 'Seed' },
  { id: 'search', label: 'Search' },
  { id: 'done', label: 'Answer' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<BfsState>) {
  const s = frame.state;
  const type = frame.move.type;
  const values = shown(s.depth);
  const replaced = useReplacedValues(
    values,
    previousFrame ? shown(previousFrame.state.depth) : null,
  );
  const done = s.answer !== null;
  const step = done ? 2 : type === 'INIT' || type === 'SEED' ? 0 : 1;
  const story = done
    ? `${s.answer} ${plural(s.answer!, 'square', 'squares')}`
    : s.remaining !== null && s.square !== null
      ? `${s.remaining} − ${s.square}`
      : s.remaining !== null
        ? `pop ${s.remaining}`
        : type === 'LEVEL'
          ? `level ${s.steps}`
          : `n = ${s.n}`;
  const visited = s.depth.filter((value) => value !== UNSEEN).length;
  return (
    <DpCanvas
      steps={BFS_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'steps', v: String(s.steps) },
        { k: 'queue', v: String(s.queue.length) },
        { k: 'visited', v: String(visited) },
        {
          k: 'squares',
          v: done ? String(s.answer) : '…',
          ...(done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <Track n={values.length}>
        <Cells n={values.length}>
          {values.map((value, index) => {
            const tone =
              done && index === 0
                ? 'is-good'
                : index === s.remaining
                  ? 'is-now'
                  : index === s.next
                    ? type === 'SEEN'
                      ? 'is-bad'
                      : 'is-good'
                    : s.queue.includes(index)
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
        <Hopper at={s.remaining} label="rem" />
        <Hopper
          at={s.next}
          label={s.square === null ? 'next' : `−${s.square}`}
          tone="good"
          side="left"
        />
      </Track>
      <div className="ac-chips" aria-label="squares">
        <em>squares</em>
        {s.squares.map((sq) => (
          <i
            key={sq}
            className={sq === s.square ? (type === 'BREAK' ? 'is-bad' : 'is-good') : undefined}
          >
            {sq}
          </i>
        ))}
      </div>
      <div className="ac-chips" aria-label="queue">
        <em>queue</em>
        {s.queue.length === 0 ? (
          <i>empty</i>
        ) : (
          s.queue.map((item, index) => <i key={`${item}-${index}`}>{item}</i>)
        )}
      </div>
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<BfsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="n" v={s.n} />
      <VizStatRow k="steps (level)" v={s.steps} />
      <VizStatRow k="remaining" v={s.remaining ?? '—'} />
      <VizStatRow k="square" v={s.square ?? '—'} />
      <VizStatRow k="queue" v={s.queue.join(', ') || '—'} />
      <VizStatRow k="answer" v={s.answer ?? '…'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-64-perfect-squares';
export const approachId = 'breadth-first-square-removal';

export const simulator: AlternativeSimulator = {
  time: 'O(N·√N)',
  space: 'O(N)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const v = (frames[frames.length - 1]?.state as BfsState | undefined)?.answer ?? 0;
    return { ok: true, label: `${v} squares` };
  },
};
