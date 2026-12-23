import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/imp-64-perfect-squares/breadth-first-square-removalPart2';

/*
 * Example: n = 12 → 3 squares (4 + 4 + 4), the reference example. squares = [1, 4, 9].
 * Instrumented trace of the level-by-level queue (seen = queued before):
 *   round 1: queue [12]          take 12 → 11, 8, 3 new
 *   round 2: queue [11, 8, 3]    take 11 → 10, 7, 2 new · take 8 → 7 seen, 4 new, 9 too big
 *                                take 3 → 2 seen, 4 too big
 *   round 3: queue [10, 7, 2, 4] take 10 → 9, 6, 1 new · take 7 → 6 seen, 3 seen, 9 too big
 *                                take 2 → 1 seen, 4 too big · take 4 → 3 seen, then 4 == 4 → return 3
 * Path: 12 −4→ 8 −4→ 4 −4→ 0. 9, 6 and 1 were queued but never taken.
 */

const L3 = ['10', '2', '7', '4'];
const L4 = ['9', '6', '1', '0'];

type Edge = GraphScene['edges'][number];

/** Seen-before checks: drawn dashed only in the frame that makes them. */
const seen: Record<string, Edge> = {
  '8>7': { from: '8', to: '7', weight: '−1', hidden: true },
  '3>2': { from: '3', to: '2', weight: '−1', hidden: true },
  '7>6': { from: '7', to: '6', weight: '−1', hidden: true },
  '7>3': { from: '7', to: '3', weight: '−4', hidden: true },
  '2>1': { from: '2', to: '1', weight: '−1', hidden: true },
  '4>3': { from: '4', to: '3', weight: '−1', hidden: true },
};

const tree = (checks: string[]): Omit<GraphScene, 'frames' | 'headline'> => ({
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '12', x: 50, y: 6 },
    { id: '11', x: 20, y: 30 },
    { id: '3', x: 50, y: 30 },
    { id: '8', x: 80, y: 30 },
    { id: '10', x: 6, y: 56 },
    { id: '2', x: 24, y: 56 },
    { id: '7', x: 42, y: 56 },
    { id: '4', x: 78, y: 56 },
    { id: '9', x: 4, y: 82 },
    { id: '6', x: 18, y: 82 },
    { id: '1', x: 32, y: 82 },
    { id: '0', x: 78, y: 82 },
  ],
  edges: [
    { from: '12', to: '11', weight: '−1' },
    { from: '12', to: '8', weight: '−4' },
    { from: '12', to: '3', weight: '−9' },
    { from: '11', to: '10', weight: '−1' },
    { from: '11', to: '7', weight: '−4' },
    { from: '11', to: '2', weight: '−9' },
    { from: '8', to: '4', weight: '−4' },
    { from: '10', to: '9', weight: '−1' },
    { from: '10', to: '6', weight: '−4' },
    { from: '10', to: '1', weight: '−9' },
    { from: '4', to: '0', weight: '−4' },
    ...checks.map((key) => seen[key]!),
  ],
});

const spec: ScribbleSpec = {
  itemId: 'imp-64-perfect-squares',
  solution: {
    approachId: 'breadth-first-square-removal',
    label: 'Breadth-first square removal',
    file: 'variants/breadth-first-squares.go',
  },
  title: 'Perfect Squares in rounds',
  kicker: 'Take one square box away per round — the first round to reach 0 wins',
  steps: [
    {
      id: 'story',
      label: 'The chocolate order',
      title: 'Pack 12 pieces in square boxes',
      tone: 'teal',
      body: [
        'A chocolate shop only sells **square** boxes: 1 × 1 (1 piece), 2 × 2 (4 pieces), 3 × 3 (9 pieces) and so on. Those are the [[teal|perfect squares]].',
        'A customer wants exactly [[orange|12 pieces]]. What is the **fewest boxes** that hold exactly 12?',
      ],
      note: 'You can use the same box size as many times as you like.',
      scene: {
        kind: 'story',
        headline: 'Fewest square boxes for 12 pieces?',
        props: [
          { icon: 'box', label: 'Square boxes', sub: '1, 4, 9 pieces…', tone: 'teal' },
          {
            icon: 'gift',
            label: 'The order',
            sub: 'exactly 12 pieces',
            tone: 'orange',
            badge: '12',
          },
          { icon: 'magnifier', label: 'Fewest boxes', sub: 'how few?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'fill', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: fill one box per round, every way at once.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A chart, or rounds of boxes?',
      tone: 'pink',
      body: [
        'The main way fills a chart for every order from 0 up to 12, each one peeling off its **last** box.',
        'This way starts at 12 and plays in [[blue|rounds]]. Each round fills [[orange|one more box]] in every way still open. The first round that leaves exactly [[green|0 pieces]] gives the answer, and it can stop right there.',
      ],
      note: 'Same speed in the worst case, but it stops the moment a round reaches 0. It needs a “seen” list and a queue instead of a chart.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the fewest boxes',
        cards: [
          {
            title: 'Fill the chart',
            lines: ['orders 0, 1, … up to 12', 'peel off the last box', 'the main way'],
            value: 'O(N·√N)',
            tone: 'blue',
            icon: 'chart',
          },
          {
            title: 'Peel in rounds',
            lines: ['one box per round', 'first round to hit 0 wins', 'skip numbers seen before'],
            value: 'O(N·√N)',
            tone: 'green',
            icon: 'box',
            wins: true,
          },
        ],
        footer: 'N = the order size. We follow the rounds.',
      },
    },
    {
      id: 'rounds',
      label: 'Rounds = boxes',
      title: 'One round = one more box',
      tone: 'orange',
      body: [
        'First list the box sizes that fit 12: [[blue|1]], [[orange|4]] and [[purple|9]] (16 is too big). Fill one box and 11, 8 or 3 pieces are left — that is round 1.',
        'Round 2 fills one more box from each of those, and so on. A number reached a second time is **skipped**: it was already reached in as few boxes or fewer.',
      ],
      note: 'If a round finds a box that holds exactly what is left, the round number is the box count.',
      scene: {
        kind: 'array',
        headline: 'Pieces still to pack',
        rows: [{ label: 'left', values: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }],
        frames: [
          {
            hint: 'Round 1 from 12: a 1-box leaves 11, a 4-box leaves 8, a 9-box leaves 3.',
            marks: [
              { from: 12, tone: 'orange', style: 'fill' },
              { from: 11, tone: 'blue', style: 'ring' },
              { from: 8, tone: 'orange', style: 'ring' },
              { from: 3, tone: 'purple', style: 'ring' },
            ],
            hops: [
              { from: 12, to: 11, tone: 'blue', label: '−1' },
              { from: 12, to: 8, tone: 'orange', label: '−4' },
              { from: 12, to: 3, tone: 'purple', label: '−9' },
            ],
            board: [
              { label: 'box sizes', value: '1, 4, 9', tone: 'teal' },
              { label: 'round', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Later, 7 is reached from 11 (a 4-box) and again from 8 (a 1-box). Only the first counts.',
            marks: [
              { from: 7, tone: 'pink', style: 'ring' },
              { from: 8, tone: 'faint', style: 'ring' },
              { from: 11, tone: 'faint', style: 'ring' },
            ],
            hops: [
              { from: 11, to: 7, tone: 'blue' },
              { from: 8, to: 7, tone: 'red' },
            ],
            board: [{ label: '7 reached', value: 'once is enough', tone: 'pink' }],
            say: { text: 'seen before → skip it', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'round-1',
      label: 'Round 1',
      title: 'Round 1: one box out of 12',
      tone: 'blue',
      body: [
        'The [[yellow|queue]] starts with just 12, already marked as seen. Round 1 takes it out and tries every box size.',
        'None of them holds exactly 12, so the three leftovers — 11, 8 and 3 — join the back of the queue for round 2.',
      ],
      note: 'Every number in the queue for round 2 is “one box used”.',
      scene: {
        ...tree([]),
        headline: 'Round 1',
        frames: [
          {
            hint: 'Start: 12 pieces to pack. The queue holds 12, and 12 is marked seen.',
            nodes: { '12': 'frontier' },
            hide: ['11', '3', '8', ...L3, ...L4],
            strip: { label: 'queue', items: ['12'] },
            board: [{ label: 'round', value: '0', tone: 'blue' }],
          },
          {
            hint: 'Take 12: a 1-, 4- or 9-box leaves 11, 8 or 3. All new — queue them.',
            nodes: { '12': 'current', '11': 'frontier', '8': 'frontier', '3': 'frontier' },
            hide: [...L3, ...L4],
            edges: [
              { from: '12', to: '11', tone: 'blue', style: 'bold' },
              { from: '12', to: '8', tone: 'orange', style: 'bold' },
              { from: '12', to: '3', tone: 'purple', style: 'bold' },
            ],
            strip: { label: 'queue', items: ['11', '8', '3'] },
            board: [
              { label: 'round', value: '1', tone: 'blue' },
              { label: 'boxes used', value: '1', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'round-2',
      label: 'Round 2',
      title: 'Round 2: one more box each',
      tone: 'green',
      body: [
        'Round 2 takes the three numbers that were in the queue when it began: 11, 8 and 3. A box size bigger than what is left stops the tries.',
        'When a leftover is [[red|already seen]], it is skipped — like 7, which 11 reached first.',
      ],
      note: 'Box sizes are tried smallest first, so “too big” means every later one is too big as well.',
      scene: {
        ...tree(['8>7', '3>2']),
        headline: 'Round 2',
        frames: [
          {
            hint: 'Take 11: a 1-, 4- or 9-box leaves 10, 7 or 2. All new — queue them.',
            nodes: {
              '12': 'visited',
              '11': 'current',
              '8': 'frontier',
              '3': 'frontier',
              '10': 'frontier',
              '7': 'frontier',
              '2': 'frontier',
            },
            hide: ['4', ...L4],
            edges: [
              { from: '11', to: '10', tone: 'blue', style: 'bold' },
              { from: '11', to: '7', tone: 'orange', style: 'bold' },
              { from: '11', to: '2', tone: 'purple', style: 'bold' },
            ],
            strip: { label: 'queue', items: ['8', '3', '10', '7', '2'] },
            board: [{ label: 'round', value: '2', tone: 'green' }],
          },
          {
            hint: 'Take 8: a 1-box leaves 7 — seen already, skip. A 4-box leaves 4 — new. 9 is too big.',
            nodes: {
              '12': 'visited',
              '11': 'visited',
              '8': 'current',
              '3': 'frontier',
              '10': 'frontier',
              '7': 'frontier',
              '2': 'frontier',
              '4': 'frontier',
            },
            hide: L4,
            edges: [
              { from: '8', to: '7', tone: 'red', style: 'dashed' },
              { from: '8', to: '4', tone: 'orange', style: 'bold' },
            ],
            strip: { label: 'queue', items: ['3', '10', '7', '2', '4'] },
            board: [
              { label: 'round', value: '2', tone: 'green' },
              { label: '7', value: 'seen: skip', tone: 'red' },
            ],
          },
          {
            hint: 'Take 3: a 1-box leaves 2 — seen already, skip. A 4-box is too big. Round 2 is over.',
            nodes: {
              '12': 'visited',
              '11': 'visited',
              '8': 'visited',
              '3': 'current',
              '10': 'frontier',
              '7': 'frontier',
              '2': 'frontier',
              '4': 'frontier',
            },
            hide: L4,
            edges: [{ from: '3', to: '2', tone: 'red', style: 'dashed' }],
            strip: { label: 'queue', items: ['10', '7', '2', '4'] },
            board: [
              { label: 'round', value: '2', tone: 'green' },
              { label: '2', value: 'seen: skip', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'round-3',
      label: 'Round 3',
      title: 'Round 3: a box that fits exactly',
      tone: 'purple',
      body: [
        'Round 3 takes 10, 7, 2 and 4 in queue order. The first three only find new or seen leftovers.',
        'Then comes 4: after a 1-box (3 left, seen), the [[pink|4-box]] holds exactly 4 pieces. Nothing is left — in round 3, so **3 boxes**.',
      ],
      note: '9, 6 and 1 were queued but never taken: the answer came first.',
      scene: {
        ...tree(['7>6', '7>3', '2>1', '4>3']),
        headline: 'Round 3',
        frames: [
          {
            hint: 'Take 10: a 1-, 4- or 9-box leaves 9, 6 or 1. All new — queue them.',
            nodes: {
              '12': 'visited',
              '11': 'visited',
              '8': 'visited',
              '3': 'visited',
              '10': 'current',
              '7': 'frontier',
              '2': 'frontier',
              '4': 'frontier',
              '9': 'frontier',
              '6': 'frontier',
              '1': 'frontier',
            },
            hide: ['0'],
            edges: [
              { from: '10', to: '9', tone: 'blue', style: 'bold' },
              { from: '10', to: '6', tone: 'orange', style: 'bold' },
              { from: '10', to: '1', tone: 'purple', style: 'bold' },
            ],
            strip: { label: 'queue', items: ['7', '2', '4', '9', '6', '1'] },
            board: [{ label: 'round', value: '3', tone: 'purple' }],
          },
          {
            hint: 'Take 7: a 1-box leaves 6, a 4-box leaves 3. Both seen — skip. 9 is too big.',
            nodes: {
              '12': 'visited',
              '11': 'visited',
              '8': 'visited',
              '3': 'visited',
              '10': 'visited',
              '7': 'current',
              '2': 'frontier',
              '4': 'frontier',
              '9': 'frontier',
              '6': 'frontier',
              '1': 'frontier',
            },
            hide: ['0'],
            edges: [
              { from: '7', to: '6', tone: 'red', style: 'dashed' },
              { from: '7', to: '3', tone: 'red', style: 'dashed' },
            ],
            strip: { label: 'queue', items: ['2', '4', '9', '6', '1'] },
            board: [
              { label: 'round', value: '3', tone: 'purple' },
              { label: '6 and 3', value: 'seen: skip', tone: 'red' },
            ],
          },
          {
            hint: 'Take 2: a 1-box leaves 1 — seen, skip. A 4-box is too big.',
            nodes: {
              '12': 'visited',
              '11': 'visited',
              '8': 'visited',
              '3': 'visited',
              '10': 'visited',
              '7': 'visited',
              '2': 'current',
              '4': 'frontier',
              '9': 'frontier',
              '6': 'frontier',
              '1': 'frontier',
            },
            hide: ['0'],
            edges: [{ from: '2', to: '1', tone: 'red', style: 'dashed' }],
            strip: { label: 'queue', items: ['4', '9', '6', '1'] },
            board: [
              { label: 'round', value: '3', tone: 'purple' },
              { label: '1', value: 'seen: skip', tone: 'red' },
            ],
          },
          {
            hint: 'Take 4: a 1-box leaves 3 (seen). A 4-box holds exactly 4 — nothing left! Return 3.',
            nodes: {
              '12': 'visited',
              '11': 'visited',
              '8': 'visited',
              '3': 'visited',
              '10': 'visited',
              '7': 'visited',
              '2': 'visited',
              '4': 'current',
              '9': 'frontier',
              '6': 'frontier',
              '1': 'frontier',
              '0': 'done',
            },
            edges: [
              { from: '4', to: '3', tone: 'red', style: 'dashed' },
              { from: '4', to: '0', tone: 'pink', style: 'bold' },
            ],
            strip: { label: 'queue', items: ['9', '6', '1'] },
            board: [
              { label: 'round', value: '3', tone: 'purple' },
              { label: 'answer', value: '3 boxes', tone: 'pink' },
            ],
            say: { text: '4-box == 4 pieces left → done in round 3', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'Follow the bold arrows up from 0: 0 came from 4, 4 from 8, and 8 from 12 — a [[orange|4-box]] every time. So the answer is **3**: 4 + 4 + 4.',
        'Rounds go 1, 2, 3 in order, so no 2-box answer was missed: round 2 checked every way to use 2 boxes first.',
      ],
      note: 'Answer: 3 squares (4 + 4 + 4). The code returns the round number; we followed the arrows by hand.',
      scene: {
        ...tree([]),
        headline: '12 → 8 → 4 → 0',
        frames: [
          {
            hint: 'Three 4-boxes: 12 − 4 = 8, 8 − 4 = 4, 4 − 4 = 0.',
            nodes: {
              '12': 'done',
              '8': 'done',
              '4': 'done',
              '0': 'done',
              '11': 'dim',
              '3': 'dim',
              '10': 'dim',
              '2': 'dim',
              '7': 'dim',
              '9': 'dim',
              '6': 'dim',
              '1': 'dim',
            },
            edges: [
              { from: '12', to: '8', tone: 'pink', style: 'bold' },
              { from: '8', to: '4', tone: 'pink', style: 'bold' },
              { from: '4', to: '0', tone: 'pink', style: 'bold' },
            ],
            board: [
              { label: 'answer', value: '3', tone: 'pink' },
              { label: 'boxes', value: '4 + 4 + 4', tone: 'orange' },
            ],
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
