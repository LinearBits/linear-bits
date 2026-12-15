import { arcadeLesson, arcadeLevelId, type ProblemArcadeSpec } from './arcadeSpec';
import type { DesignLabLevel, DesignLabStep } from './designLabLevels';
import {
  guessWordTrace,
  loadBalancerTrace,
  logAnalyzerTrace,
  loggerRateTrace,
  randomSetTrace,
  type BalancerOp,
  type RandomSetOp,
} from './designLabStreamTraces';

function levels<T>(
  spec: ProblemArcadeSpec,
  cases: readonly { title: string; input: T }[],
  trace: (input: T) => { steps: DesignLabStep[]; result: unknown },
  mechanic: string,
  objective: string,
): DesignLabLevel[] {
  return cases.map(({ title, input }, index) => {
    const { steps, result } = trace(input);
    return {
      id: arcadeLevelId(index),
      title,
      objective,
      lesson: arcadeLesson(spec, index, mechanic),
      steps,
      par: steps.length,
      result: JSON.stringify(result),
    };
  });
}

const GUESS_CASES = [
  {
    title: 'The published secret',
    input: { words: ['acckzz', 'ccbazz', 'eiowzz', 'abcczz'], secret: 'acckzz' },
  },
  {
    title: 'Filter a middle partition',
    input: { words: ['planet', 'planer', 'plates', 'placer'], secret: 'planer' },
  },
  {
    title: 'Keep exact positions',
    input: { words: ['abcdef', 'abcdeg', 'bbcdef', 'bbcdeg'], secret: 'bbcdeg' },
  },
  {
    title: 'Resolve repeated letters',
    input: { words: ['aaaaaa', 'aaaabb', 'aabbbb', 'bbbbbb'], secret: 'aabbbb' },
  },
  {
    title: 'Narrow the whole word list',
    input: { words: ['castle', 'cattle', 'rattle', 'battle', 'bottle'], secret: 'bottle' },
  },
] as const;

const RANDOM_SET_CASES: readonly { title: string; input: readonly RandomSetOp[] }[] = [
  {
    title: 'The published dense set',
    input: [
      { kind: 'insert', value: 1 },
      { kind: 'insert', value: 2 },
      { kind: 'insert', value: 3 },
      { kind: 'remove', value: 2 },
      { kind: 'getRandom', draw: 0 },
    ],
  },
  {
    title: 'Remove the tail',
    input: [
      { kind: 'insert', value: 4 },
      { kind: 'insert', value: 7 },
      { kind: 'remove', value: 7 },
      { kind: 'getRandom', draw: 0 },
    ],
  },
  {
    title: 'Duplicate and missing values',
    input: [
      { kind: 'insert', value: 5 },
      { kind: 'insert', value: 5 },
      { kind: 'remove', value: 8 },
      { kind: 'getRandom', draw: 0 },
    ],
  },
  {
    title: 'Repair a moved index',
    input: [
      { kind: 'insert', value: 8 },
      { kind: 'insert', value: 9 },
      { kind: 'insert', value: 10 },
      { kind: 'remove', value: 8 },
      { kind: 'remove', value: 10 },
      { kind: 'getRandom', draw: 0 },
    ],
  },
  {
    title: 'Recycle after removal',
    input: [
      { kind: 'insert', value: 2 },
      { kind: 'insert', value: 4 },
      { kind: 'remove', value: 2 },
      { kind: 'insert', value: 2 },
      { kind: 'getRandom', draw: 1 },
    ],
  },
];

const BALANCER_CASES: readonly {
  title: string;
  input: { initial: readonly string[]; ops: readonly BalancerOp[] };
}[] = [
  {
    title: 'The published A/B ring',
    input: {
      initial: ['A', 'B'],
      ops: [
        { kind: 'next' },
        { kind: 'next' },
        { kind: 'next' },
        { kind: 'add', server: 'C' },
        { kind: 'next' },
      ],
    },
  },
  {
    title: 'Add without skipping',
    input: {
      initial: ['X', 'Y'],
      ops: [{ kind: 'next' }, { kind: 'add', server: 'Z' }, { kind: 'next' }, { kind: 'next' }],
    },
  },
  {
    title: 'Remove before cursor',
    input: {
      initial: ['A', 'B', 'C'],
      ops: [{ kind: 'next' }, { kind: 'next' }, { kind: 'remove', server: 'A' }, { kind: 'next' }],
    },
  },
  {
    title: 'Remove the due server',
    input: {
      initial: ['A', 'B', 'C'],
      ops: [{ kind: 'next' }, { kind: 'remove', server: 'B' }, { kind: 'next' }, { kind: 'next' }],
    },
  },
  {
    title: 'Empty pool and final removal',
    input: {
      initial: [],
      ops: [
        { kind: 'next' },
        { kind: 'add', server: 'A' },
        { kind: 'next' },
        { kind: 'remove', server: 'A' },
        { kind: 'next' },
      ],
    },
  },
];

const LOG_CASES = [
  {
    title: 'The published log shelf',
    input: ['INFO: started', 'WARN: slow query', 'ERROR: timeout', 'INFO: retry ok'],
  },
  {
    title: 'The published blank-line report',
    input: ['warn: disk at 91', '', 'INFO retry ok', 'Warn: disk at 95', 'ERROR: db: timeout'],
  },
  {
    title: 'Uppercase one trailing colon',
    input: ['warn: first', 'Warn: second', 'info recovered'],
  },
  {
    title: 'Blank lines and message words',
    input: ['', 'INFO mentions ERROR in message', 'DEBUG: extra'],
  },
  {
    title: 'A full mixed stream',
    input: ['INFO one', 'WARN two', 'INFO three', 'ERROR four', 'WARN five'],
  },
] as const;

const LOGGER_CASES = [
  {
    title: 'The published print line',
    input: [
      [1, 'foo'],
      [5, 'bar'],
      [8, 'foo'],
      [9, 'foo'],
    ],
  },
  {
    title: 'At the exact boundary',
    input: [
      [1, 'x'],
      [10, 'x'],
      [11, 'x'],
    ],
  },
  {
    title: 'Rejected calls do not reset',
    input: [
      [1, 'x'],
      [9, 'x'],
      [10, 'x'],
      [11, 'x'],
    ],
  },
  {
    title: 'Independent messages',
    input: [
      [2, 'a'],
      [3, 'b'],
      [12, 'a'],
      [12, 'b'],
    ],
  },
  {
    title: 'A long message stream',
    input: [
      [0, 'a'],
      [4, 'a'],
      [7, 'b'],
      [10, 'a'],
      [16, 'b'],
      [17, 'b'],
    ],
  },
] as const;

export function buildDesignLabStreamLevels(spec: ProblemArcadeSpec): DesignLabLevel[] | null {
  switch (spec.pluginId) {
    case 'prep-design-guess-the-word':
      return levels<{ words: readonly string[]; secret: string }>(
        spec,
        GUESS_CASES,
        ({ words, secret }) => {
          const { steps, result } = guessWordTrace(words, secret);
          return { steps, result };
        },
        'Compare worst feedback groups, then retain only words matching the oracle’s exact-position count.',
        'Use feedback partitions to identify the hidden word.',
      );
    case 'prep-design-insert-delete-getrandom-o1':
      return levels(
        spec,
        RANDOM_SET_CASES,
        (ops) => {
          const { steps, results } = randomSetTrace(ops);
          return { steps, result: results };
        },
        'A dense array supports uniform random access; a value-to-index map and tail swap keep insert and remove constant time.',
        'Maintain the dense randomized set through every call.',
      );
    case 'prep-design-load-balancer':
      return levels(
        spec,
        BALANCER_CASES,
        ({ initial, ops }) => {
          const { steps, results } = loadBalancerTrace(initial, ops);
          return { steps, result: results };
        },
        'Return the current ring entry before advancing; additions and removals preserve the next due server.',
        'Route requests through the changing round-robin server ring.',
      );
    case 'prep-design-log-analyzer':
      return levels<readonly string[]>(
        spec,
        LOG_CASES,
        (lines) => logAnalyzerTrace(lines),
        'Parse one level from each log line, increment its bucket once, then summarize all lines.',
        'Parse the log stream and compute exact level counts.',
      );
    case 'prep-design-logger-rate-limiter':
      return levels<readonly (readonly [number, string])[]>(
        spec,
        LOGGER_CASES,
        (calls) => {
          const { steps, results } = loggerRateTrace(calls);
          return { steps, result: results };
        },
        'Each message has its own last accepted timestamp; rejected calls leave that timestamp untouched.',
        'Admit or suppress each message at the ten-second boundary.',
      );
    default:
      return null;
  }
}
