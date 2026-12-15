import { arcadeLevelId, arcadeLesson, type ProblemArcadeSpec } from './arcadeSpec';
import { countLabel } from '@/lib/utils/plural';
import { fileSystemTrace, type FileSystemOp } from './fileSystemTrace';
import { dictionaryTrace, type DictionaryOp } from './dictionaryTrace';
import { sparseDotTrace } from './sparseDotTrace';
import { exclusiveTimeTrace } from './exclusiveTimeTrace';
import { busiestServersTrace } from './busiestServersTrace';
import { buildDesignLabStreamLevels } from './designLabStreamLevels';
import { buildDesignLabServiceLevels } from './designLabServiceLevels';
import { buildDesignLabStorageLevels } from './designLabStorageLevels';
import {
  detectSquaresTrace,
  parkingTrace,
  ticTacToeTrace,
  type SquareOp,
  type TicTacToeMove,
} from './designLabSimpleTraces';

export interface DesignLabStep {
  call: string;
  prompt: string;
  state: readonly { label: string; value: string }[];
  choices: readonly string[];
  correct: number;
  feedback: string;
  mistake: string;
}

export interface DesignLabLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  steps: readonly DesignLabStep[];
  par: number;
  result: string;
}

const PAINT_CASES: readonly {
  title: string;
  paint: readonly (readonly [number, number])[];
}[] = [
  { title: 'Fresh boards', paint: [[1, 4]] },
  {
    title: 'The published overlap',
    paint: [
      [1, 4],
      [2, 5],
    ],
  },
  {
    title: 'Follow old links',
    paint: [
      [0, 3],
      [1, 5],
      [2, 6],
    ],
  },
  {
    title: 'A touching edge',
    paint: [
      [1, 4],
      [4, 7],
      [2, 6],
    ],
  },
  {
    title: 'The whole paint shift',
    paint: [
      [0, 4],
      [1, 5],
      [2, 7],
      [5, 8],
    ],
  },
];

const FILE_SYSTEM_CASES: readonly {
  title: string;
  ops: readonly FileSystemOp[];
}[] = [
  {
    title: 'Build a nested path',
    ops: [
      { kind: 'mkdir', path: '/a/b' },
      { kind: 'ls', path: '/a' },
    ],
  },
  {
    title: 'Add the file leaf',
    ops: [
      { kind: 'mkdir', path: '/docs' },
      { kind: 'add', path: '/docs/note', content: 'hi' },
      { kind: 'read', path: '/docs/note' },
    ],
  },
  {
    title: 'Append without erasing',
    ops: [
      { kind: 'add', path: '/a/b/c', content: 'hello' },
      { kind: 'add', path: '/a/b/c', content: ' world' },
      { kind: 'read', path: '/a/b/c' },
    ],
  },
  {
    title: 'List a folder and a file',
    ops: [
      { kind: 'mkdir', path: '/a/b' },
      { kind: 'add', path: '/a/b/c', content: 'x' },
      { kind: 'ls', path: '/a/b' },
      { kind: 'ls', path: '/a/b/c' },
    ],
  },
  {
    title: 'The published cabinet',
    ops: [
      { kind: 'mkdir', path: '/a/b' },
      { kind: 'add', path: '/a/b/c', content: 'hello' },
      { kind: 'add', path: '/a/b/c', content: ' world' },
      { kind: 'ls', path: '/a/b' },
      { kind: 'read', path: '/a/b/c' },
    ],
  },
];

const PARKING_CASES: readonly {
  title: string;
  capacity: readonly [number, number, number];
  cars: readonly number[];
}[] = [
  { title: 'One matching bay', capacity: [1, 0, 0], cars: [1, 1, 2] },
  { title: 'The published gate', capacity: [1, 1, 0], cars: [1, 2, 1, 3] },
  { title: 'Medium and small', capacity: [0, 2, 1], cars: [2, 3, 2, 1] },
  { title: 'Never borrow a size', capacity: [2, 0, 1], cars: [1, 1, 1, 3] },
  { title: 'The full car line', capacity: [2, 2, 2], cars: [1, 2, 3, 1, 2, 3, 3] },
];

const move = (row: number, col: number, player: 1 | 2): TicTacToeMove => ({ row, col, player });
const TIC_TAC_TOE_CASES: readonly {
  title: string;
  n: number;
  moves: readonly TicTacToeMove[];
}[] = [
  { title: 'A two-by-two line', n: 2, moves: [move(0, 0, 1), move(1, 0, 2), move(0, 1, 1)] },
  {
    title: 'The published row win',
    n: 3,
    moves: [move(0, 0, 1), move(1, 0, 2), move(0, 1, 1), move(1, 1, 2), move(0, 2, 1)],
  },
  {
    title: 'A column for player two',
    n: 3,
    moves: [
      move(0, 0, 1),
      move(0, 1, 2),
      move(1, 0, 1),
      move(1, 1, 2),
      move(2, 2, 1),
      move(2, 1, 2),
    ],
  },
  {
    title: 'The main diagonal',
    n: 3,
    moves: [move(0, 0, 1), move(0, 1, 2), move(1, 1, 1), move(1, 0, 2), move(2, 2, 1)],
  },
  {
    title: 'The four-cell anti-diagonal',
    n: 4,
    moves: [
      move(0, 3, 1),
      move(0, 0, 2),
      move(1, 2, 1),
      move(1, 0, 2),
      move(2, 1, 1),
      move(2, 0, 2),
      move(3, 0, 1),
    ],
  },
];

const addPoint = (x: number, y: number): SquareOp => ({ kind: 'add', point: [x, y] });
const countPoint = (x: number, y: number): SquareOp => ({ kind: 'count', point: [x, y] });
const SQUARE_CASES: readonly { title: string; ops: readonly SquareOp[] }[] = [
  {
    title: 'The published square',
    ops: [addPoint(0, 0), addPoint(0, 1), addPoint(1, 0), countPoint(1, 1)],
  },
  {
    title: 'A repeated corner',
    ops: [addPoint(0, 0), addPoint(0, 0), addPoint(0, 1), addPoint(1, 0), countPoint(1, 1)],
  },
  {
    title: 'A larger square',
    ops: [addPoint(0, 0), addPoint(0, 2), addPoint(2, 0), countPoint(2, 2)],
  },
  {
    title: 'No equal diagonal',
    ops: [addPoint(0, 0), addPoint(0, 1), addPoint(2, 0), countPoint(2, 1)],
  },
  {
    title: 'Squares on both sides',
    ops: [
      addPoint(0, 0),
      addPoint(0, 1),
      addPoint(1, 0),
      addPoint(2, 2),
      addPoint(2, 1),
      addPoint(1, 2),
      countPoint(1, 1),
    ],
  },
];

const DICTIONARY_CASES: readonly {
  title: string;
  words: readonly string[];
  ops: readonly DictionaryOp[];
}[] = [
  {
    title: 'A word and its prefix',
    words: ['cat', 'car'],
    ops: [
      { kind: 'search', word: 'cat' },
      { kind: 'search', word: 'ca' },
    ],
  },
  {
    title: 'Shared letters, sorted words',
    words: ['cat', 'cats', 'car'],
    ops: [{ kind: 'suggest', prefix: 'ca', limit: 3 }],
  },
  {
    title: 'Terminal at every depth',
    words: ['a', 'ab', 'abc'],
    ops: [
      { kind: 'search', word: 'ab' },
      { kind: 'suggest', prefix: 'a', limit: 2 },
    ],
  },
  {
    title: 'A missing full word',
    words: ['bat', 'bag', 'banana'],
    ops: [
      { kind: 'search', word: 'ban' },
      { kind: 'suggest', prefix: 'ba', limit: 2 },
    ],
  },
  {
    title: 'The published spell shelf',
    words: ['cat', 'cats', 'car', 'card'],
    ops: [
      { kind: 'search', word: 'cat' },
      { kind: 'search', word: 'ca' },
      { kind: 'suggest', prefix: 'ca', limit: 3 },
    ],
  },
];

const SPARSE_DOT_CASES: readonly {
  title: string;
  a: readonly number[];
  b: readonly number[];
}[] = [
  { title: 'The published sparse match', a: [1, 0, 0, 2, 3], b: [0, 3, 0, 4, 0] },
  { title: 'Two matching coordinates', a: [0, 2, 0, 4], b: [5, 3, 0, 1] },
  { title: 'Skip both sides', a: [1, 0, 2, 0, 3], b: [0, 4, 0, 5, 6] },
  { title: 'A late product', a: [0, 0, 3, 0, 4, 0], b: [1, 0, 0, 0, 2, 5] },
  { title: 'The full sparse walk', a: [2, 0, 3, 0, 4, 0, 5], b: [0, 7, 3, 8, 0, 9, 5] },
];

const EXCLUSIVE_TIME_CASES: readonly {
  title: string;
  n: number;
  logs: readonly string[];
}[] = [
  { title: 'One inclusive tick', n: 1, logs: ['0:start:0', '0:end:0'] },
  {
    title: 'The published nested calls',
    n: 2,
    logs: ['0:start:0', '1:start:2', '1:end:5', '0:end:6'],
  },
  { title: 'Two separate calls', n: 2, logs: ['0:start:1', '0:end:2', '1:start:3', '1:end:3'] },
  {
    title: 'Three levels of stack',
    n: 3,
    logs: ['0:start:0', '1:start:1', '2:start:2', '2:end:3', '1:end:4', '0:end:5'],
  },
  {
    title: 'Pause, resume, then restart',
    n: 2,
    logs: ['0:start:0', '1:start:1', '1:end:2', '0:end:3', '0:start:5', '0:end:6'],
  },
];

const BUSIEST_SERVER_CASES: readonly {
  title: string;
  k: number;
  arrival: readonly number[];
  load: readonly number[];
}[] = [
  { title: 'Release then reuse', k: 2, arrival: [1, 2, 3], load: [2, 2, 2] },
  { title: 'The published request line', k: 3, arrival: [1, 2, 3, 4, 5], load: [5, 1, 4, 3, 2] },
  { title: 'A full busy set', k: 2, arrival: [1, 2, 3, 4], load: [5, 5, 5, 1] },
  { title: 'Evenly shared requests', k: 3, arrival: [1, 2, 3, 4, 5, 6], load: [2, 2, 2, 2, 2, 2] },
  {
    title: 'Wrap around a long job',
    k: 4,
    arrival: [1, 2, 3, 4, 5, 6, 7],
    load: [6, 1, 1, 1, 1, 1, 1],
  },
];

function paintState(
  jump: readonly number[],
  start: number,
  end: number,
  cursor: number,
  count: number,
): DesignLabStep['state'] {
  return [
    {
      label: 'Numbered units',
      value: jump
        .slice(0, Math.max(end, 1))
        .map((next, at) => `${at}:${next === 0 ? 'fresh' : 'painted'}`)
        .join('  '),
    },
    {
      label: 'Jump links',
      value:
        jump.flatMap((next, at) => (next === 0 ? [] : [`${at}→${next}`])).join('  ') || 'none yet',
    },
    { label: 'Today', value: `[${start}, ${end}) · cursor ${cursor} · ${count} new` },
  ];
}

function recordChoices(count: number, offset: number): { choices: string[]; correct: number } {
  const values = [count, count + 1, count === 0 ? 2 : count - 1];
  const turn = offset % values.length;
  const rotated = [...values.slice(turn), ...values.slice(0, turn)];
  return { choices: rotated.map(String), correct: rotated.indexOf(count) };
}

export function paintJumpTrace(paint: readonly (readonly [number, number])[]): {
  steps: DesignLabStep[];
  counts: number[];
} {
  const end = Math.max(0, ...paint.map(([, right]) => right));
  const jump = Array.from({ length: end + 1 }, () => 0);
  const steps: DesignLabStep[] = [];
  const counts: number[] = [];
  for (const [day, [start, right]] of paint.entries()) {
    let cursor = start;
    let count = 0;
    while (cursor < right) {
      const here = cursor;
      const next = jump[here]!;
      const fresh = next === 0;
      steps.push({
        call: `Day ${day + 1}: paint [${start}, ${right})`,
        prompt: fresh
          ? `Unit [${here}, ${here + 1}) is fresh. What does the jump-array machine do?`
          : `Unit [${here}, ${here + 1}) was painted earlier. What does its link do?`,
        state: paintState(jump, start, right, here, count),
        choices: [
          `Paint [${here}, ${here + 1}) and count one`,
          fresh ? `Skip fresh unit ${here}` : `Follow ${here}→${next} without counting`,
        ],
        correct: fresh ? 0 : 1,
        feedback: fresh
          ? `Fresh unit ${here} adds one; its link now points to ${here + 1}.`
          : `Old unit ${here} adds nothing; follow its link to ${next} and compress it toward ${right}.`,
        mistake: fresh
          ? `Skipping unit ${here} loses fresh paint. Count it before advancing.`
          : `Unit ${here} was already painted. Follow its stored link without counting it twice.`,
      });
      if (fresh) {
        jump[here] = here + 1;
        count += 1;
        cursor += 1;
      } else {
        jump[here] = right;
        cursor = next;
      }
    }
    const { choices, correct } = recordChoices(count, day);
    steps.push({
      call: `Day ${day + 1}: close [${start}, ${right})`,
      prompt: 'How many previously unpainted units did this day add?',
      state: paintState(jump, start, right, right, count),
      choices,
      correct,
      feedback: `Day ${day + 1} adds ${count}; old units never enter the daily total.`,
      mistake: 'Count only units first painted today, not the full interval length.',
    });
    counts.push(count);
  }
  return { steps, counts };
}

export function buildDesignLabArcadeLevels(spec: ProblemArcadeSpec): DesignLabLevel[] {
  const streamLevels = buildDesignLabStreamLevels(spec);
  if (streamLevels) return streamLevels;
  const serviceLevels = buildDesignLabServiceLevels(spec);
  if (serviceLevels) return serviceLevels;
  const storageLevels = buildDesignLabStorageLevels(spec);
  if (storageLevels) return storageLevels;
  if (spec.pluginId === 'prep-design-amount-of-new-area-painted-each-day') {
    return PAINT_CASES.map(({ title, paint }, index) => {
      const { steps, counts } = paintJumpTrace(paint);
      return {
        id: arcadeLevelId(index),
        title,
        objective: `Run ${paint.length} paint day${paint.length === 1 ? '' : 's'} and record only fresh area.`,
        lesson: arcadeLesson(
          spec,
          index,
          'Paint each fresh unit once; an old unit follows its jump link without adding area.',
        ),
        steps,
        par: steps.length,
        result: `[${counts.join(', ')}]`,
      };
    });
  }
  if (spec.pluginId === 'prep-design-design-in-memory-file-system') {
    return FILE_SYSTEM_CASES.map(({ title, ops }, index) => {
      const { steps, results } = fileSystemTrace(ops);
      return {
        id: arcadeLevelId(index),
        title,
        objective: `Apply ${ops.length} file-system call${ops.length === 1 ? '' : 's'} through nested paths.`,
        lesson: arcadeLesson(
          spec,
          index,
          'Follow every slash into one child; folders nest, file leaves append, and listing reads the reached node.',
        ),
        steps,
        par: steps.length,
        result: JSON.stringify(results),
      };
    });
  }
  if (spec.pluginId === 'prep-design-design-parking-system') {
    return PARKING_CASES.map(({ title, capacity, cars }, index) => {
      const { steps, results } = parkingTrace(capacity, cars);
      return {
        id: arcadeLevelId(index),
        title,
        objective: `Decide ${cars.length} arrivals using only the matching car-type counter.`,
        lesson: arcadeLesson(
          spec,
          index,
          'The gate admits a car only when its own size counter is positive; that one counter then falls by one.',
        ),
        steps,
        par: steps.length,
        result: JSON.stringify(results),
      };
    });
  }
  if (spec.pluginId === 'prep-design-design-tic-tac-toe') {
    return TIC_TAC_TOE_CASES.map(({ title, n, moves }, index) => {
      const { steps, results } = ticTacToeTrace(n, moves);
      return {
        id: arcadeLevelId(index),
        title,
        objective: `Update signed lines and judge ${countLabel(moves.length, 'move')} on a ${n}×${n} board.`,
        lesson: arcadeLesson(
          spec,
          index,
          'Every move changes its row and column plus any diagonal it touches; a signed total of ±n names the winner.',
        ),
        steps,
        par: steps.length,
        result: JSON.stringify(results),
      };
    });
  }
  if (spec.pluginId === 'prep-design-detect-squares') {
    return SQUARE_CASES.map(({ title, ops }, index) => {
      const { steps, results } = detectSquaresTrace(ops);
      return {
        id: arcadeLevelId(index),
        title,
        objective: `Keep point multiplicities and count the axis-aligned squares.`,
        lesson: arcadeLesson(
          spec,
          index,
          'A diagonal has equal nonzero x and y gaps; its other two corners and all three stored frequencies decide the count.',
        ),
        steps,
        par: steps.length,
        result: JSON.stringify(results),
      };
    });
  }
  if (spec.pluginId === 'prep-design-dictionary-and-spell') {
    return DICTIONARY_CASES.map(({ title, words, ops }, index) => {
      const { steps, results } = dictionaryTrace(words, ops);
      return {
        id: arcadeLevelId(index),
        title,
        objective: `Build ${words.length} trie words, then answer ${ops.length} read calls.`,
        lesson: arcadeLesson(
          spec,
          index,
          'Reuse shared prefix nodes, mark full words at terminals, and collect suggestions by sorted DFS under the prefix.',
        ),
        steps,
        par: steps.length,
        result: JSON.stringify(results),
      };
    });
  }
  if (spec.pluginId === 'prep-design-dot-product-of-two-sparse-vectors') {
    return SPARSE_DOT_CASES.map(({ title, a, b }, index) => {
      const { steps, result } = sparseDotTrace(a, b);
      return {
        id: arcadeLevelId(index),
        title,
        objective: 'Advance the smaller nonzero index; multiply only when the sparse cursors meet.',
        lesson: arcadeLesson(
          spec,
          index,
          'Store only nonzero index-value pairs, skip mismatched indices, and multiply the two values at a shared index.',
        ),
        steps,
        par: steps.length,
        result: String(result),
      };
    });
  }
  if (spec.pluginId === 'prep-design-exclusive-time-of-functions') {
    return EXCLUSIVE_TIME_CASES.map(({ title, n, logs }, index) => {
      const { steps, result } = exclusiveTimeTrace(n, logs);
      return {
        id: arcadeLevelId(index),
        title,
        objective: `Charge each of ${logs.length} logs to the active function, then return ${n} totals.`,
        lesson: arcadeLesson(
          spec,
          index,
          'Starting a child pauses the parent; an end log credits the active function through its inclusive timestamp.',
        ),
        steps,
        par: steps.length,
        result: JSON.stringify(result),
      };
    });
  }
  if (spec.pluginId === 'prep-design-find-servers-that-handled-most-number-of-requests') {
    return BUSIEST_SERVER_CASES.map(({ title, k, arrival, load }, index) => {
      const { steps, result } = busiestServersTrace(k, arrival, load);
      return {
        id: arcadeLevelId(index),
        title,
        objective: `Release finished jobs, assign or drop ${arrival.length} requests, then report all busiest servers.`,
        lesson: arcadeLesson(
          spec,
          index,
          'Release jobs ending by the arrival time; select the first available server from request index mod k with wraparound, then count assignments.',
        ),
        steps,
        par: steps.length,
        result: JSON.stringify(result),
      };
    });
  }
  throw new Error(`Design Lab has no reviewed machine for ${spec.pluginId}`);
}

export const DESIGN_LAB_DEFAULT_SPEC: ProblemArcadeSpec = {
  pluginId: 'prep-design-amount-of-new-area-painted-each-day',
  title: 'Amount of New Area Painted Each Day',
  difficulty: 'Hard',
  pattern: 'Jump Array',
  statement: 'Count only units first painted on each day.',
  invariant: 'Each painted unit points to a later candidate unit.',
  nextMove: 'Paint a fresh unit or follow the old unit’s jump link.',
  guardrail: 'A painted unit never adds to a later day’s count.',
  proof: 'Every unit is counted once, on the day it first receives paint.',
};
