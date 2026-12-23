import type {
  ArrayFrame,
  GraphScene,
  ScribbleSpec,
  SpecBoardChip,
  SpecCell,
  SpecTone,
} from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-streams-io-merge-k-sorted-streams-in-one/pairwise-divide-and-conquerPart2';

/*
 * Example (same as the reference): streams A = [1, 4, 5], B = [1, 3, 4], C = [2, 6]
 *   → [1, 1, 2, 3, 4, 4, 5, 6].
 * Pairwise divide and conquer, from the Go run:
 *   round 1: [A B C] → merge(A, B); C has no partner and is carried over as it is
 *     A0=1 <= B0=1 take A → 1 · A1=4 > B0=1 take B → 1 1 · 4 > B1=3 take B → 1 1 3
 *     A1=4 <= B2=4 take A → 1 1 3 4 · A2=5 > B2=4 take B → 1 1 3 4 4 · tail A [5] → 1 1 3 4 4 5
 *   round 2: [AB C] → merge(AB, C)
 *     1 <= 2 · 1 <= 2 · 3 > 2 take C · 3 <= 6 · 4 <= 6 · 4 <= 6 · 5 <= 6 · tail C [6]
 *     → 1 1 2 3 4 4 5 6. One list left: return it.
 * Ties go to the left belt (<=), so A's 1 and A's 4 come out before B's.
 * Boxes copied: 6 in round 1 (C is not copied) + 8 in round 2 = 14.
 */

const _ = '';
const A = [1, 4, 5];
const B = [1, 3, 4];
const C = [2, 6];
const AB = [1, 1, 3, 4, 4, 5];

type Marks = NonNullable<ArrayFrame['marks']>;

/** Boxes already taken from a belt: crossed out, the one taken this move shaded pink. */
function taken(row: number, count: number, justTook: boolean): Marks {
  const marks: Marks = [];
  for (let i = 0; i < count; i++) {
    marks.push(
      justTook && i === count - 1
        ? { row, from: i, tone: 'pink', style: 'fill' }
        : { row, from: i, tone: 'faint', style: 'cross' },
    );
  }
  return marks;
}

/**
 * One move of the two-belt merge. `left`/`right` = boxes taken from each belt
 * so far (after this move), `took` = the belt that gave a box in this move,
 * `out` = the merged belt's boxes so far.
 */
function merge(belts: [number[], number[]], tones: [SpecTone, SpecTone], size: number) {
  return (
    hint: string,
    left: number,
    right: number,
    took: 'left' | 'right' | 'none',
    out: number[],
    board: SpecBoardChip[],
    say?: ArrayFrame['say'],
  ): ArrayFrame => {
    const row: SpecCell[] = [...out, ...Array<SpecCell>(size - out.length).fill(_)];
    const frame: ArrayFrame = {
      hint,
      values: [belts[0], belts[1], row],
      pointers: [
        {
          row: 0,
          at: left,
          label: left < belts[0].length ? 'front' : 'empty',
          tone: tones[0],
        },
        {
          row: 1,
          at: right,
          label: right < belts[1].length ? 'front' : 'empty',
          tone: tones[1],
        },
      ],
      marks: [
        ...taken(0, left, took === 'left'),
        ...taken(1, right, took === 'right'),
        ...(out.length > 0
          ? [
              {
                row: 2,
                from: 0,
                to: out.length - 1,
                tone: 'green' as const,
                style: 'fill' as const,
              },
            ]
          : []),
      ],
      board,
    };
    if (say) frame.say = say;
    return frame;
  };
}

const round1 = merge([A, B], ['blue', 'orange'], 6);
const round2 = merge([AB, C], ['purple', 'green'], 8);

const cmp = (text: string): SpecBoardChip => ({ label: 'fronts', value: text, tone: 'purple' });
const take = (text: string): SpecBoardChip => ({ label: 'take', value: text, tone: 'pink' });

const bracket: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'A', x: 12, y: 12 },
    { id: 'B', x: 44, y: 12 },
    { id: 'C', x: 84, y: 12 },
    { id: 'AB', x: 28, y: 52 },
    { id: 'C2', x: 84, y: 52 },
    { id: 'ABC', x: 56, y: 90 },
  ],
  edges: [
    { from: 'A', to: 'AB' },
    { from: 'B', to: 'AB' },
    { from: 'C', to: 'C2' },
    { from: 'AB', to: 'ABC' },
    { from: 'C2', to: 'ABC' },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'prep-streams-io-merge-k-sorted-streams-in-one',
  solution: {
    approachId: 'pairwise-divide-and-conquer',
    label: 'Pairwise divide and conquer',
    file: 'variants/pairwise-divide-and-conquer.go',
  },
  title: 'Merge K Streams, two belts at a time',
  kicker: 'Pair the belts up, merge each pair, and repeat until one belt is left',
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
        footer: 'This time: merge the belts two at a time, like a tournament.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A heap of fronts, or a tournament?',
      tone: 'pink',
      body: [
        'The main way keeps the front box of every belt in a small [[blue|heap]] and always pops the smallest, one box at a time.',
        'This way is a **tournament**. Merge the belts [[green|two at a time]] with the easy two-belt merge, then merge the new belts in pairs, until one belt is left. No heap at all, but every round copies boxes onto [[orange|new belts]].',
      ],
      note: 'N = all boxes together, k = number of belts. Both ways handle each box about log k times.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to merge k belts',
        cards: [
          {
            title: 'Heap of fronts',
            lines: ['one front per belt in a heap', 'pop smallest, push its next', 'the main way'],
            value: 'N log k',
            tone: 'blue',
            icon: 'puzzle',
          },
          {
            title: 'Merge in pairs',
            lines: ['merge belts two by two', 'then merge the new belts', 'until one belt is left'],
            value: 'N log k',
            tone: 'green',
            icon: 'roller',
            wins: true,
          },
        ],
        footer: 'Same speed. Pairs need no heap, but build new belts.',
      },
    },
    {
      id: 'key-idea',
      label: 'The tournament',
      title: 'Pairs, then pairs of pairs',
      tone: 'orange',
      body: [
        'Merging **two** sorted belts is easy: look at their two fronts and take the smaller one, again and again.',
        'So pair the belts up, like a tournament. Each round, neighbours merge into one new belt. A belt with no partner just [[orange|waits]] for the next round. When one belt is left, it holds every box.',
      ],
      note: 'The tags count boxes. Three belts need two rounds; eight belts would need three.',
      scene: {
        ...bracket,
        headline: 'Belts A, B, C, round by round',
        frames: [
          {
            hint: 'The start: three sorted belts, side by side. A and B are neighbours.',
            nodes: { A: 'current', B: 'current' },
            tags: { A: '3 box', B: '3 box', C: '2 box' },
            hide: ['AB', 'C2', 'ABC'],
            board: [
              { label: 'belts', value: '3' },
              { label: 'round', value: '0' },
            ],
          },
          {
            hint: 'Round 1: A and B merge into one belt, AB. C has no partner, so it is carried down.',
            nodes: { A: 'done', B: 'done', C: 'done', AB: 'current', C2: 'frontier' },
            labels: { C2: 'C' },
            tags: { AB: '6 box', C2: '2 box' },
            hide: ['ABC'],
            edges: [
              { from: 'A', to: 'AB', tone: 'blue', style: 'bold' },
              { from: 'B', to: 'AB', tone: 'orange', style: 'bold' },
              { from: 'C', to: 'C2', tone: 'faint', style: 'dashed' },
            ],
            board: [
              { label: 'belts', value: '2' },
              { label: 'round', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Round 2: AB and C are the only pair. They merge into ABC, the one belt left.',
            nodes: { A: 'done', B: 'done', C: 'done', AB: 'done', C2: 'done', ABC: 'current' },
            labels: { C2: 'C' },
            tags: { ABC: '8 box' },
            edges: [
              { from: 'AB', to: 'ABC', tone: 'purple', style: 'bold' },
              { from: 'C2', to: 'ABC', tone: 'green', style: 'bold' },
            ],
            board: [
              { label: 'belts', value: '1', tone: 'pink' },
              { label: 'round', value: '2', tone: 'orange' },
            ],
            say: { text: 'one belt left: that is the answer', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'round-1',
      label: 'Round 1: A + B',
      title: 'Merge belt A with belt B',
      tone: 'blue',
      body: [
        'Look at the two [[purple|fronts]], take the smaller one onto the new belt, and that belt shows its next box. On a tie, the **left** belt (A) goes first.',
        'When one belt runs out, the rest of the other is already in order: pour it on in one go.',
      ],
      note: 'C sits this round out: with three belts, the last one has no partner.',
      scene: {
        kind: 'array',
        headline: 'Round 1: A and B → a new belt',
        rows: [
          { label: 'A', values: A },
          { label: 'B', values: B },
          { label: 'merged', values: [_, _, _, _, _, _] },
        ],
        frames: [
          round1(
            'Start: fronts A’s 1 and B’s 1. The new belt is empty. C waits.',
            0,
            0,
            'none',
            [],
            [cmp('1 and 1'), { label: 'waits', value: 'belt C' }],
          ),
          round1(
            '1 and 1 tie: the left belt goes first, so A’s 1 goes on. A shows 4.',
            1,
            0,
            'left',
            [1],
            [cmp('1 and 1'), take('A’s 1 (tie)')],
          ),
          round1(
            '4 and 1: B’s 1 is smaller. It goes on, and B shows 3.',
            1,
            1,
            'right',
            [1, 1],
            [cmp('4 and 1'), take('B’s 1')],
          ),
          round1(
            '4 and 3: B’s 3 is smaller. B shows 4.',
            1,
            2,
            'right',
            [1, 1, 3],
            [cmp('4 and 3'), take('B’s 3')],
          ),
          round1(
            '4 and 4 tie: A’s 4 goes first. A shows 5.',
            2,
            2,
            'left',
            [1, 1, 3, 4],
            [cmp('4 and 4'), take('A’s 4 (tie)')],
          ),
          round1(
            '5 and 4: B’s 4 is smaller. Now belt B is empty.',
            2,
            3,
            'right',
            [1, 1, 3, 4, 4],
            [cmp('5 and 4'), take('B’s 4')],
          ),
          round1(
            'B is empty, so A’s last box, 5, is poured on the end. Belt AB is ready.',
            3,
            3,
            'left',
            AB,
            [take('the rest: 5'), { label: 'AB', value: '1 1 3 4 4 5', tone: 'green' }],
            { text: '6 boxes copied onto the new belt AB', tone: 'green' },
          ),
        ],
      },
    },
    {
      id: 'round-2',
      label: 'Round 2: AB + C',
      title: 'Merge the new belt AB with C',
      tone: 'green',
      body: [
        'Round 2 has just two belts: [[purple|AB]] from round 1 and [[green|C]], who waited. Same merge: compare the fronts, take the smaller.',
        'C’s 2 slips in after the two 1s. Then AB’s boxes keep winning until AB runs out, and C’s 6 goes on last.',
      ],
      note: 'This merge copies all 8 boxes. With one belt left, the loop stops.',
      scene: {
        kind: 'array',
        headline: 'Round 2: AB and C → the answer',
        rows: [
          { label: 'AB', values: AB },
          { label: 'C', values: C },
          { label: 'merged', values: [_, _, _, _, _, _, _, _] },
        ],
        frames: [
          round2(
            'Start: fronts AB’s 1 and C’s 2. The new belt is empty.',
            0,
            0,
            'none',
            [],
            [cmp('1 and 2')],
          ),
          round2(
            '1 and 2: AB’s 1 is smaller. AB shows its second 1.',
            1,
            0,
            'left',
            [1],
            [cmp('1 and 2'), take('AB’s 1')],
          ),
          round2(
            '1 and 2: AB’s 1 again. AB shows 3.',
            2,
            0,
            'left',
            [1, 1],
            [cmp('1 and 2'), take('AB’s 1')],
          ),
          round2(
            '3 and 2: C’s 2 is smaller. It slips in. C shows 6.',
            2,
            1,
            'right',
            [1, 1, 2],
            [cmp('3 and 2'), take('C’s 2')],
          ),
          round2(
            '3 and 6: AB’s 3. AB shows 4.',
            3,
            1,
            'left',
            [1, 1, 2, 3],
            [cmp('3 and 6'), take('AB’s 3')],
          ),
          round2(
            '4 and 6: AB’s 4. AB shows another 4.',
            4,
            1,
            'left',
            [1, 1, 2, 3, 4],
            [cmp('4 and 6'), take('AB’s 4')],
          ),
          round2(
            '4 and 6: AB’s 4 again. AB shows 5.',
            5,
            1,
            'left',
            [1, 1, 2, 3, 4, 4],
            [cmp('4 and 6'), take('AB’s 4')],
          ),
          round2(
            '5 and 6: AB’s 5. Now belt AB is empty.',
            6,
            1,
            'left',
            [1, 1, 2, 3, 4, 4, 5],
            [cmp('5 and 6'), take('AB’s 5')],
          ),
          round2(
            'AB is empty, so C’s last box, 6, is poured on the end. One belt left: done.',
            6,
            2,
            'right',
            [1, 1, 2, 3, 4, 4, 5, 6],
            [take('the rest: 6'), { label: 'belts left', value: '1', tone: 'green' }],
            { text: 'merged: 1 1 2 3 4 4 5 6', tone: 'pink' },
          ),
        ],
      },
    },
    {
      id: 'answer',
      label: 'The big belt',
      title: 'One sorted belt',
      tone: 'pink',
      body: [
        'The last belt reads [[pink|1 1 2 3 4 4 5 6]]: all 8 boxes, small to big, repeats kept. The same answer the heap gives.',
        'The colours show where each box first came from. A’s boxes rode through two merges; C’s rode through only one.',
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
    {
      id: 'cost',
      label: 'How many rounds',
      title: 'Each round halves the belts',
      tone: 'purple',
      body: [
        'Every round pairs the belts up, so the number of belts is cut in half (rounded up). That takes about **log k** rounds.',
        'One round copies each box at most once. Here round 1 copied 6 boxes (C just waited) and round 2 copied 8: [[purple|14 copies]] in all.',
      ],
      note: 'So about N × log k copies, the same as the heap’s N × log k steps.',
      scene: {
        kind: 'growth',
        headline: 'Rounds needed for k belts',
        rows: [
          { left: '3 belts', right: '2 rounds' },
          { left: '8 belts', right: '3 rounds' },
          { left: '1,000 belts', right: '10 rounds' },
        ],
        mood: 'happy',
        footer: 'Each round copies at most all N boxes once.',
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
