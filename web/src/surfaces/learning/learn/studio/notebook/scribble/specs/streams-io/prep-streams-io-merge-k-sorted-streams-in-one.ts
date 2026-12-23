import type {
  ArrayFrame,
  GraphFrame,
  GraphScene,
  ScribbleSpec,
  SpecTone,
} from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/prep-streams-io-merge-k-sorted-streams-in-one/stepsPart2';

/*
 * Example (the classic one): streams A = [1, 4, 5], B = [1, 3, 4], C = [2, 6]
 *   → [1, 1, 2, 3, 4, 4, 5, 6].
 * Go reference, instrumented (heap array as value+stream, after each move):
 *   seed 1A 1B 2C
 *   pop 1A → 1B 2C, push 4A → 1B 2C 4A
 *   pop 1B → 2C 4A, push 3B → 2C 4A 3B
 *   pop 2C → 3B 4A, push 6C → 3B 4A 6C
 *   pop 3B → 4A 6C, push 4B → 4A 6C 4B
 *   pop 4A → 4B 6C, push 5A → 4B 6C 5A
 *   pop 4B → 5A 6C (B empty) · pop 5A → 6C (A empty) · pop 6C → empty (C empty)
 * Ties: 1A beats 1B and 4A beats 4B because push stops on <=, so an equal
 * newcomer never climbs over the one already there. The catalog Python (heapq on
 * (value, stream, index)) pops in the same order.
 */

const STREAMS = [
  [1, 4, 5],
  [1, 3, 4],
  [2, 6],
];
const NAMES = ['A', 'B', 'C'];
const TONE: SpecTone[] = ['blue', 'orange', 'green'];

/**
 * One frame of the walk. `taken` = how many numbers each stream has given so
 * far (after this frame's pop), `popped` = [stream, index] popped in this frame.
 * Earlier numbers are crossed, the popped one is pink, heads in the heap are
 * ringed in their stream's colour.
 */
function walk(
  hint: string,
  taken: [number, number, number],
  heap: string,
  out: number[],
  popped?: [number, number],
): ArrayFrame {
  const marks: NonNullable<ArrayFrame['marks']> = [];
  const pointers: NonNullable<ArrayFrame['pointers']> = [];
  STREAMS.forEach((s, r) => {
    const t = taken[r] ?? 0;
    for (let i = 0; i < t; i++) {
      const isPopped = popped !== undefined && popped[0] === r && popped[1] === i;
      marks.push(
        isPopped
          ? { row: r, from: i, tone: 'pink', style: 'fill' }
          : { row: r, from: i, tone: 'faint', style: 'cross' },
      );
    }
    if (t < s.length) {
      marks.push({ row: r, from: t, tone: TONE[r] ?? 'blue', style: 'ring' });
      pointers.push({ row: r, at: t, label: 'head', tone: TONE[r] ?? 'blue' });
    } else {
      pointers.push({ row: r, at: s.length, label: 'empty', tone: TONE[r] ?? 'blue' });
    }
  });
  const board: NonNullable<ArrayFrame['board']> = [];
  if (popped) {
    const v = STREAMS[popped[0]]?.[popped[1]] ?? 0;
    board.push({ label: 'pop', value: `${v} from ${NAMES[popped[0]] ?? ''}`, tone: 'pink' });
  }
  board.push({ label: 'heap', value: heap, tone: 'purple' });
  board.push({ label: 'out', value: out.length ? out.join(' ') : 'empty', tone: 'green' });
  return { hint, marks, pointers, board };
}

const heapTree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 50, y: 14 },
    { id: '1', x: 26, y: 80 },
    { id: '2', x: 74, y: 80 },
  ],
  edges: [
    { from: '0', to: '1' },
    { from: '0', to: '2' },
  ],
};

/** Heap array of tickets like "1A" → slot labels, stream tones, hidden empty slots. */
function heap(items: string[]): Pick<GraphFrame, 'labels' | 'tones' | 'hide' | 'tags'> {
  const labels: Record<string, string> = {};
  const tones: Record<string, SpecTone> = {};
  const hide: string[] = [];
  ['0', '1', '2'].forEach((id, i) => {
    const item = items[i];
    if (item === undefined) hide.push(id);
    else {
      labels[id] = item;
      tones[id] = TONE[NAMES.indexOf(item.slice(-1))] ?? 'blue';
    }
  });
  return {
    labels,
    tones,
    ...(hide.length ? { hide } : {}),
    tags: items.length ? { '0': 'top' } : {},
  };
}

const spec: ScribbleSpec = {
  itemId: 'prep-streams-io-merge-k-sorted-streams-in-one',
  title: 'How Merge K Sorted Streams works',
  kicker: 'Three sorted conveyor belts, one small heap of fronts, one long sorted belt',
  steps: [
    {
      id: 'story',
      label: 'Three belts',
      title: 'Three belts, one sorted line',
      tone: 'teal',
      body: [
        'Three conveyor belts carry numbered boxes, each belt already in order: [[blue|A: 1 4 5]], [[orange|B: 1 3 4]], [[green|C: 2 6]].',
        'Pour them all onto **one** belt that is still in order, small to big. Every box must end up on it, even repeats.',
      ],
      note: 'A belt can also be empty. It just never gives a box.',
      scene: {
        kind: 'story',
        headline: 'Merge three sorted belts',
        props: [
          { icon: 'box', label: 'Belt A', sub: '1 4 5', tone: 'blue' },
          { icon: 'box', label: 'Belt B', sub: '1 3 4', tone: 'orange' },
          { icon: 'box', label: 'Belt C', sub: '2 6', tone: 'green' },
          { icon: 'roller', label: 'Big belt', sub: 'all 8, in order', tone: 'pink', badge: '8' },
        ],
        arrows: [
          { from: 0, to: 3, tone: 'faint' },
          { from: 1, to: 3, tone: 'faint' },
          { from: 2, to: 3, tone: 'faint' },
        ],
        footer: 'Only the front box of each belt can be grabbed.',
      },
    },
    {
      id: 'ideas',
      label: 'Three ideas',
      title: 'How to pick the next box?',
      tone: 'orange',
      body: [
        'Pile everything up and sort it? That works, but a stream may be huge, and we would ignore that each belt is **already** sorted.',
        'Look at every belt’s front each time? That is k looks per box. A [[purple|heap]] of the fronts finds the smallest in a few steps, even with 1,000 belts.',
      ],
      note: 'k is the number of belts. Here k = 3 and there are 8 boxes in all.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to merge',
        cards: [
          {
            title: 'Pile + sort',
            lines: ['dump all boxes', 'sort the pile', 'ignores the order'],
            value: 'N log N',
            tone: 'red',
            icon: 'shelf',
          },
          {
            title: 'Scan fronts',
            lines: ['look at all k', 'fronts each time', 'k looks per box'],
            value: 'N × k',
            tone: 'orange',
            icon: 'magnifier',
          },
          {
            title: 'Heap fronts',
            lines: ['smallest on top', 'pop it, add next', 'log k per box'],
            value: 'N log k',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
        footer: 'N = all boxes together, k = number of belts.',
      },
    },
    {
      id: 'fronts',
      label: 'Only the fronts',
      title: 'The smallest box is at a front',
      tone: 'purple',
      body: [
        'Each belt is sorted, so its smallest box is its **front** box. That means the smallest box of all is one of the [[purple|fronts]].',
        'Take it, and the belt it came from shows a new front. The race is always between just one box per belt.',
      ],
      note: 'The fronts are the only boxes we ever need to compare.',
      scene: {
        kind: 'array',
        headline: 'Belts A, B, C',
        rows: [
          { label: 'A', values: STREAMS[0] ?? [] },
          { label: 'B', values: STREAMS[1] ?? [] },
          { label: 'C', values: STREAMS[2] ?? [] },
        ],
        frames: [
          {
            hint: 'Every belt is sorted, small at the front, big at the back.',
          },
          {
            hint: 'The fronts are 1, 1 and 2. The smallest box of all must be one of them: a 1.',
            marks: [
              { row: 0, from: 0, tone: 'blue', style: 'ring' },
              { row: 1, from: 0, tone: 'orange', style: 'ring' },
              { row: 2, from: 0, tone: 'green', style: 'ring' },
            ],
            pointers: [
              { row: 0, at: 0, label: 'front', tone: 'blue' },
              { row: 1, at: 0, label: 'front', tone: 'orange' },
              { row: 2, at: 0, label: 'front', tone: 'green' },
            ],
            board: [{ label: 'smallest', value: '1', tone: 'purple' }],
          },
        ],
      },
    },
    {
      id: 'heap',
      label: 'A heap of fronts',
      title: 'Keep the fronts in a heap',
      tone: 'blue',
      body: [
        'Put the fronts in a small [[purple|heap]] with the smallest on top. Each one is a tag like **1A**: the number 1, from belt A.',
        'Pop the top onto the big belt, then push the next box from the **same** belt. The heap never holds more than one box per belt.',
      ],
      note: 'Two 1s: 1A went in first, and an equal number does not climb over it. So 1A pops first.',
      scene: {
        ...heapTree,
        headline: 'The heap of fronts, as a tiny tree',
        frames: [
          {
            hint: 'Seed: 1A, 1B, 2C go in. 1A is on top: nothing is smaller than it.',
            ...heap(['1A', '1B', '2C']),
            nodes: { '0': 'current' },
          },
          {
            hint: 'Pop 1A onto the big belt. 2C jumps to the top, then 1B is smaller: swap.',
            ...heap(['1B', '2C']),
            nodes: { '0': 'current' },
            board: [{ label: 'out', value: '1', tone: 'green' }],
          },
          {
            hint: 'Belt A’s next box, 4, joins the heap. 4 is bigger than 1B, so it stays below.',
            ...heap(['1B', '2C', '4A']),
            nodes: { '2': 'current' },
            board: [{ label: 'out', value: '1', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Run the belts',
      title: 'Pop the smallest, push its next',
      tone: 'green',
      body: [
        'Each frame is one pop. The [[pink|pink]] box just went onto the big belt. Ringed boxes are the fronts sitting in the heap.',
        'When a belt runs out, nothing is pushed for it. When the heap is empty, every box has moved.',
      ],
      note: 'The heap board lists the heap’s array in order: the first tag is the top.',
      scene: {
        kind: 'array',
        headline: 'Belts A, B, C',
        rows: [
          { label: 'A', values: STREAMS[0] ?? [] },
          { label: 'B', values: STREAMS[1] ?? [] },
          { label: 'C', values: STREAMS[2] ?? [] },
        ],
        frames: [
          walk(
            'Start: each belt’s first box goes in the heap: 1A, 1B, 2C.',
            [0, 0, 0],
            '1A 1B 2C',
            [],
          ),
          walk(
            'Pop 1A, the top. Belt A’s next box, 4, goes in the heap.',
            [1, 0, 0],
            '1B 2C 4A',
            [1],
            [0, 0],
          ),
          walk(
            'Pop 1B. Belt B’s next box, 3, goes in the heap.',
            [1, 1, 0],
            '2C 4A 3B',
            [1, 1],
            [1, 0],
          ),
          walk(
            'Pop 2C. Belt C’s next box, 6, goes in the heap.',
            [1, 1, 1],
            '3B 4A 6C',
            [1, 1, 2],
            [2, 0],
          ),
          walk(
            'Pop 3B. Belt B’s next box, 4, goes in.',
            [1, 2, 1],
            '4A 6C 4B',
            [1, 1, 2, 3],
            [1, 1],
          ),
          walk(
            'Two 4s: 4A was there first, so 4A pops. Belt A’s next, 5, goes in.',
            [2, 2, 1],
            '4B 6C 5A',
            [1, 1, 2, 3, 4],
            [0, 1],
          ),
          walk(
            'Pop 4B. Belt B is empty now, so nothing new goes in.',
            [2, 3, 1],
            '5A 6C',
            [1, 1, 2, 3, 4, 4],
            [1, 2],
          ),
          walk('Pop 5A. Belt A is empty too.', [3, 3, 1], '6C', [1, 1, 2, 3, 4, 4, 5], [0, 2]),
          {
            ...walk(
              'Pop 6C. Belt C is empty, the heap is empty: done.',
              [3, 3, 2],
              'empty',
              [1, 1, 2, 3, 4, 4, 5, 6],
              [2, 1],
            ),
            say: { text: '8 pops, and the heap never held more than 3 tags', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The big belt',
      title: 'One sorted belt',
      tone: 'pink',
      body: [
        'The big belt reads [[pink|1 1 2 3 4 4 5 6]]: all 8 boxes, small to big, repeats kept.',
        'The colours show where each box came from. The belts take turns, but never out of order.',
      ],
      note: 'Answer: [1, 1, 2, 3, 4, 4, 5, 6].',
      scene: {
        kind: 'array',
        headline: 'The merged belt',
        rows: [{ label: 'out', values: [1, 1, 2, 3, 4, 4, 5, 6] }],
        frames: [
          {
            hint: 'Blue came from A, orange from B, green from C.',
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 1, tone: 'orange', style: 'fill' },
              { from: 2, tone: 'green', style: 'fill' },
              { from: 3, tone: 'orange', style: 'fill' },
              { from: 4, tone: 'blue', style: 'fill' },
              { from: 5, tone: 'orange', style: 'fill' },
              { from: 6, tone: 'blue', style: 'fill' },
              { from: 7, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'A gave', value: '1 4 5', tone: 'blue' },
              { label: 'B gave', value: '1 3 4', tone: 'orange' },
              { label: 'C gave', value: '2 6', tone: 'green' },
            ],
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
