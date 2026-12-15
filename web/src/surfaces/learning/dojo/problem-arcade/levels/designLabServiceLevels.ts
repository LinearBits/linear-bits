import { arcadeLesson, arcadeLevelId, type ProblemArcadeSpec } from './arcadeSpec';
import type { DesignLabLevel, DesignLabStep } from './designLabLevels';
import {
  calendarTrace,
  meetingRoomsTrace,
  phoneDirectoryTrace,
  randomPickIndexCallsTrace,
  type PickIndexCall,
  type PhoneOp,
} from './designLabServiceTraces';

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

const MEETING_CASES = [
  {
    title: 'The published room schedule',
    input: {
      count: 2,
      meetings: [
        [0, 10],
        [1, 5],
        [2, 7],
        [3, 4],
      ],
    },
  },
  {
    title: 'Reuse at the end boundary',
    input: {
      count: 2,
      meetings: [
        [0, 3],
        [1, 4],
        [3, 6],
      ],
    },
  },
  {
    title: 'Delay and keep duration',
    input: {
      count: 1,
      meetings: [
        [0, 5],
        [1, 3],
        [2, 4],
      ],
    },
  },
  {
    title: 'Tie on finish time',
    input: {
      count: 2,
      meetings: [
        [0, 5],
        [1, 5],
        [2, 3],
      ],
    },
  },
  {
    title: 'Most booked after delays',
    input: {
      count: 3,
      meetings: [
        [0, 8],
        [1, 5],
        [2, 6],
        [3, 4],
        [4, 7],
        [8, 10],
      ],
    },
  },
] as const;

const CALENDAR_CASES = [
  {
    title: 'The published bookings',
    input: [
      [10, 20],
      [15, 25],
      [20, 30],
    ],
  },
  {
    title: 'Meet at an endpoint',
    input: [
      [1, 4],
      [4, 7],
      [7, 9],
    ],
  },
  {
    title: 'Reject a containing interval',
    input: [
      [5, 8],
      [1, 10],
      [8, 12],
    ],
  },
  {
    title: 'Keep rejected space open',
    input: [
      [10, 20],
      [12, 18],
      [20, 25],
      [0, 10],
    ],
  },
  {
    title: 'Several independent gaps',
    input: [
      [0, 2],
      [5, 7],
      [2, 5],
      [3, 4],
      [7, 8],
    ],
  },
] as const;

const PHONE_CASES: readonly { title: string; input: readonly PhoneOp[] }[] = [
  {
    title: 'The published phone directory',
    input: [
      { kind: 'add', number: '123', name: 'Alice' },
      { kind: 'add', number: '124', name: 'Bob' },
      { kind: 'lookup', number: '123' },
      { kind: 'suggest', prefix: '12' },
    ],
  },
  {
    title: 'Exact number versus prefix',
    input: [
      { kind: 'add', number: '1234', name: 'Cara' },
      { kind: 'lookup', number: '123' },
      { kind: 'suggest', prefix: '123' },
    ],
  },
  {
    title: 'Separate digit branches',
    input: [
      { kind: 'add', number: '200', name: 'Zoe' },
      { kind: 'add', number: '300', name: 'Ann' },
      { kind: 'suggest', prefix: '2' },
      { kind: 'suggest', prefix: '3' },
    ],
  },
  {
    title: 'Preserve add order under one prefix',
    input: [
      { kind: 'add', number: '500', name: 'Zoe' },
      { kind: 'add', number: '501', name: 'Amy' },
      { kind: 'add', number: '502', name: 'Ben' },
      { kind: 'suggest', prefix: '50' },
    ],
  },
  {
    title: 'The published add-order suggestions',
    input: [
      { kind: 'add', number: '5550100', name: 'Dana' },
      { kind: 'add', number: '5551234', name: 'Fay' },
      { kind: 'add', number: '5550199', name: 'Eli' },
      { kind: 'suggest', prefix: '5550' },
      { kind: 'suggest', prefix: '5551' },
      { kind: 'suggest', prefix: '556' },
      { kind: 'suggest', prefix: '' },
      { kind: 'lookup', number: '5550199' },
      { kind: 'lookup', number: '5550000' },
    ],
  },
];

const PICK_INDEX_CASES = [
  {
    title: 'The published reservoir draws',
    input: { nums: [1, 2, 3, 3, 3], calls: [{ target: 3, draws: [0, 0, 1] }] },
  },
  {
    title: 'Two different targets',
    input: {
      nums: [4, 2, 5],
      calls: [
        { target: 2, draws: [0] },
        { target: 4, draws: [0] },
      ],
    },
  },
  {
    title: 'Reset between repeated picks',
    input: {
      nums: [7, 7, 7],
      calls: [
        { target: 7, draws: [0, 1, 2] },
        { target: 7, draws: [0, 0, 2] },
      ],
    },
  },
  {
    title: 'Replace at the last match',
    input: {
      nums: [8, 1, 8, 2, 8],
      calls: [
        { target: 8, draws: [0, 1, 0] },
        { target: 1, draws: [0] },
      ],
    },
  },
  {
    title: 'Skip non-target values',
    input: {
      nums: [2, 9, 2, 9, 2, 9, 2],
      calls: [
        { target: 9, draws: [0, 1, 0] },
        { target: 2, draws: [0, 1, 2, 3] },
      ],
    },
  },
] as const;

export function buildDesignLabServiceLevels(spec: ProblemArcadeSpec): DesignLabLevel[] | null {
  switch (spec.pluginId) {
    case 'prep-design-meeting-rooms-iii':
      return levels<{ count: number; meetings: readonly (readonly [number, number])[] }>(
        spec,
        MEETING_CASES,
        ({ count, meetings }) => meetingRoomsTrace(count, meetings),
        'Release rooms finished at arrival, then choose the smallest free ID or delay to the earliest ending room while preserving duration.',
        'Schedule every meeting and name the most booked room.',
      );
    case 'prep-design-my-calendar-i':
      return levels<readonly (readonly [number, number])[]>(
        spec,
        CALENDAR_CASES,
        (intervals) => {
          const { steps, results } = calendarTrace(intervals);
          return { steps, result: results };
        },
        'Compare half-open intervals against accepted bookings; touching endpoints are safe and rejected bookings never enter state.',
        'Accept or reject each calendar request.',
      );
    case 'prep-design-phone-directory':
      return levels(
        spec,
        PHONE_CASES,
        (ops) => {
          const { steps, results } = phoneDirectoryTrace(ops);
          return { steps, result: results };
        },
        'Walk digit-prefix trie nodes in contact add order for suggestions while keeping exact-number lookups in the contact map.',
        'Add numbers, look up exact contacts, and suggest by prefix.',
      );
    case 'prep-design-random-pick-index':
      return levels<{ nums: readonly number[]; calls: readonly PickIndexCall[] }>(
        spec,
        PICK_INDEX_CASES,
        ({ nums, calls }) => {
          const { steps, results } = randomPickIndexCallsTrace(nums, calls);
          return { steps, result: results };
        },
        'For every pick call, reset the reservoir; at target occurrence j, draw 0..j−1 and replace only on zero.',
        'Answer repeated pick calls with one fresh uniform reservoir each time.',
      );
    default:
      return null;
  }
}
