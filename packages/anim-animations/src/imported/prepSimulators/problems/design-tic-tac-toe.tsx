import practiceQuiz from '@linearbits/course-design/problem-quizzes/design-tic-tac-toe' with { type: 'json' };
import {
  type QuizQuestion,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { KVMap, type KVSpec, OutputPill, type OutputItem, Pane } from './hash-family-kit';
import { OpBanner, dkMeta, dkSteps } from './design-family-kit';

interface Move {
  row: number;
  col: number;
  player: number;
}

interface TttInput {
  n: number;
  moves: Move[];
}

interface TttState {
  n: number;
  board: (number | null)[][];
  rows: number[];
  cols: number[];
  diag: number;
  antiDiag: number;
  op: string;
  winner: number | null;
  /** Every move() return value so far, in call order — the transcript's output. */
  results: number[];
  done: boolean;
}

function record({ n, moves }: TttInput): Frame<TttState>[] {
  const board: (number | null)[][] = Array.from({ length: n }, () => Array(n).fill(null));
  const rows = new Array(n).fill(0);
  const cols = new Array(n).fill(0);
  let diag = 0;
  let antiDiag = 0;
  let winner: number | null = null;
  const results: number[] = [];

  const { emit, frames } = createPrepRecorder<TttState>(() => ({
    n,
    board: board.map((r) => r.slice()),
    rows: rows.slice(),
    cols: cols.slice(),
    diag,
    antiDiag,
    op: '',
    winner,
    results: [...results],
    done: false,
  }));

  emit(
    'INIT',
    `${n}×${n}`,
    'Player 1 adds 1 and player 2 adds -1 on the row, the column, and a diagonal the cell sits on. A move wins when a touched total reaches n or -n.',
    {},
  );

  for (const { row, col, player } of moves) {
    const add = player === 2 ? -1 : 1;
    board[row]![col] = player;
    rows[row]! += add;
    cols[col]! += add;
    if (row === col) diag += add;
    if (row + col === n - 1) antiDiag += add;
    const abs = (x: number) => (x < 0 ? -x : x);
    const w =
      abs(rows[row]!) === n || abs(cols[col]!) === n || abs(diag) === n || abs(antiDiag) === n
        ? player
        : 0;
    if (w) winner = w;
    results.push(w);
    const touched = [
      `rows[${row}]=${rows[row]!}`,
      `cols[${col}]=${cols[col]!}`,
      ...(row === col ? [`diag=${diag}`] : []),
      ...(row + col === n - 1 ? [`anti=${antiDiag}`] : []),
    ];
    emit(
      'MOVE',
      `P${player} @(${row},${col})${w ? ' win' : ''}`,
      `Move(${row},${col}, player=${player}): add ${add > 0 ? '+1' : '−1'} → ${touched.join(', ')}. ${w ? `A total reached ±${n}: return ${w}.` : `No total at ±${n}: return 0.`}`,
      { op: `(${row},${col}) P${player}`, winner: w || null },
      w ? 'good' : undefined,
    );
    if (w) break;
  }

  emit(
    'DONE',
    winner ? `P${winner} wins` : 'no winner',
    `${winner ? `Player ${winner} wins.` : 'All moves played, no winner.'} move() returned [${results.join(', ')}].`,
    { op: 'done', done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<TttState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const step = s.done ? 3 : s.winner ? 2 : s.op ? 1 : 0;
  const fmtSigned = (v: number) => (v > 0 ? `+${v}` : String(v));

  const tallyEntries: KVSpec[] = [
    ...s.rows.map((v, r) => ({
      k: `row[${r}]`,
      v: fmtSigned(v),
      state: (Math.abs(v) === s.n
        ? 'hit'
        : prev && prev.rows[r] !== v
          ? 'bumped'
          : 'idle') as KVSpec['state'],
    })),
    ...s.cols.map((v, c) => ({
      k: `col[${c}]`,
      v: fmtSigned(v),
      state: (Math.abs(v) === s.n
        ? 'hit'
        : prev && prev.cols[c] !== v
          ? 'bumped'
          : 'idle') as KVSpec['state'],
    })),
    {
      k: 'diag (r==c)',
      v: fmtSigned(s.diag),
      state: Math.abs(s.diag) === s.n ? 'hit' : prev && prev.diag !== s.diag ? 'bumped' : 'idle',
    },
    {
      k: `anti (r+c=${s.n - 1})`,
      v: fmtSigned(s.antiDiag),
      state:
        Math.abs(s.antiDiag) === s.n
          ? 'hit'
          : prev && prev.antiDiag !== s.antiDiag
            ? 'bumped'
            : 'idle',
    },
  ];

  const outItems: OutputItem[] = s.results.map((r, i) => ({
    text: String(r),
    fresh: i === s.results.length - 1 && prev?.results.length !== s.results.length,
    tag: r > 0 ? `P${r} win` : undefined,
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'P1 adds +1, P2 adds -1',
        'update rows[r], cols[c], diag/antiDiag',
        'check if |tally| == n',
        'return winner O(1)',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'board', v: `${s.n}×${s.n}`, tone: 'look' },
        { k: 'win threshold', v: `±${s.n}`, tone: 'now' },
        ...(s.winner ? [{ k: 'winner', v: `Player ${s.winner}`, tone: 'good' as const }] : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={s.done ? 'DONE' : s.winner ? `P${s.winner} WINS` : s.op ? 'MOVE' : 'INIT'}
          sig={s.op ? `move ${s.op} → ${s.winner ?? 0}` : `TicTacToe(n = ${s.n})`}
          tone={s.winner || s.done ? 'good' : 'now'}
          pills={[
            { label: 'target', value: `|sum| == ${s.n}`, tone: 'look' },
            {
              label: 'diag / anti',
              value: `${fmtSigned(s.diag)} / ${fmtSigned(s.antiDiag)}`,
              tone: 'mem',
            },
            ...(s.winner
              ? [{ label: 'winner', value: `Player ${s.winner}`, tone: 'good' as const }]
              : []),
          ]}
        />

        <div className="dk-board-split">
          <div
            className="dk-ttt-grid"
            style={{ gridTemplateColumns: `repeat(${s.n}, minmax(0, 1fr))` }}
          >
            {s.board.flatMap((row, r) =>
              row.map((cell, c) => {
                const mark = cell === 1 ? 'X' : cell === 2 ? 'O' : undefined;
                const isFresh = Boolean(cell && prev && prev.board[r]?.[c] !== cell);
                return (
                  <div
                    key={`${r}-${c}`}
                    className="dk-ttt-cell"
                    data-mark={mark}
                    data-fresh={isFresh ? 'true' : undefined}
                    title={`(${r}, ${c})`}
                  >
                    <span>{mark ?? '·'}</span>
                    <span className="dk-pill__k" style={{ fontSize: '8.5px' }}>
                      {r},{c}
                    </span>
                  </div>
                );
              }),
            )}
          </div>

          <Pane
            label={`O(1) Signed Line Tallies — Win When Any Tally Reaches ±${s.n}`}
            tag={s.winner ? `line hit ±${s.n}!` : 'P1: +1 · P2: -1'}
            tagTone={s.winner ? 'good' : 'mem'}
          >
            <KVMap entries={tallyEntries} />
          </Pane>
        </div>

        <OutputPill
          label="move(row, col, player) Return Stream"
          items={outItems}
          tone="good"
          emptyText="no moves played yet"
        />
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<TttState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="n" v={s.n} />
      <VizStatRow k="op" v={s.op || '—'} />
      <VizStatRow k="rows" v={`[${s.rows.join(', ')}]`} />
      <VizStatRow k="cols" v={`[${s.cols.join(', ')}]`} />
      <VizStatRow k="winner" v={s.winner ?? '—'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-design-tic-tac-toe';
export const title = 'Design Tic-Tac-Toe';

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz as QuizQuestion[] },
  inputs: [
    {
      id: 'ttt1',
      label: '3×3 · row win',
      value: {
        n: 3,
        moves: [
          { row: 0, col: 0, player: 1 },
          { row: 1, col: 0, player: 2 },
          { row: 0, col: 1, player: 1 },
          { row: 1, col: 1, player: 2 },
          { row: 0, col: 2, player: 1 },
        ],
      },
    },
    {
      id: 'ttt2',
      label: '3×3 · player 2 wins the anti-diagonal',
      hint: 'Returns [0, 0, 0, 0, 0, 2]. Player 2 completes (0,2), (1,1), (2,0), so the anti-diagonal total reaches −3 on the last move. Counting both players as +1 would wrongly end the game at move 4, when row 0 holds three marks from two players.',
      value: {
        n: 3,
        moves: [
          { row: 0, col: 0, player: 1 },
          { row: 1, col: 1, player: 2 },
          { row: 0, col: 1, player: 1 },
          { row: 0, col: 2, player: 2 },
          { row: 1, col: 2, player: 1 },
          { row: 2, col: 0, player: 2 },
        ],
      },
    },
    {
      id: 'ttt3',
      label: '2×2 · anti-diagonal win',
      hint: 'Returns [0, 0, 1]. On a 2×2 board the anti-diagonal is row + col = 1, so (0,1) and (1,0) give player 1 a total of +2 = n; code that hard-codes n = 3 misses it.',
      value: {
        n: 2,
        moves: [
          { row: 0, col: 1, player: 1 },
          { row: 0, col: 0, player: 2 },
          { row: 1, col: 0, player: 1 },
        ],
      },
    },
  ] satisfies SampleInput<TttInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as TttState | undefined;
    return s?.done
      ? { ok: true, label: `[${s.results.join(', ')}]` }
      : { ok: false, label: 'incomplete' };
  },
};
