import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/imp-29-combination-sum-ii/duplicate-group-selectionPart2';

/*
 * Example: candidates = [2, 5, 2, 1, 2], target = 5 → [[5] [1 2 2]] (Go output, same order).
 * Sorted: [1, 2, 2, 2, 5] = three runs: 1 ×1 (spot 0), 2 ×3 (spots 1–3), 5 ×1 (spot 4).
 * Instrumented trace (take = how many of the run, left = remaining), 15 calls in all:
 *   1s take 0 → 2s take 0 → 5 take 0: index 5, left 5, dead end; 5 take 1: left 0 SAVE [5]
 *            → 2s take 1 [2] left 3 → 5 take 0: dead end; take 1: 5 > 3 stop
 *            → 2s take 2 [2 2] left 1 → 5 take 0: dead end; take 1: 5 > 1 stop
 *            → 2s take 3: 6 > 5 stop
 *   1s take 1 [1] left 4 → 2s take 0 → 5 take 0: dead end; take 1: 5 > 4 stop
 *            → 2s take 1 [1 2] left 2 → 5 take 0: dead end; take 1: 5 > 2 stop
 *            → 2s take 2 [1 2 2] left 0 SAVE
 *            → 2s take 3: 6 > 4 stop
 *   1s take 2: only one 1 → done.
 * The main way (first twin only) makes 7 calls on the same coins.
 */

const sorted = [1, 2, 2, 2, 5];

type Mark = NonNullable<ArrayFrame['marks']>[number];
const hand = (from: number, to?: number): Mark =>
  to === undefined
    ? { from, tone: 'orange', style: 'fill' }
    : { from, to, tone: 'orange', style: 'fill' };
const skipped = (from: number, to?: number): Mark =>
  to === undefined
    ? { from, tone: 'faint', style: 'cross' }
    : { from, to, tone: 'faint', style: 'cross' };
const tooBig = (from: number, to?: number): Mark =>
  to === undefined
    ? { from, tone: 'red', style: 'cross' }
    : { from, to, tone: 'red', style: 'cross' };
const run = (from: number, to: number): Mark => ({ from, to, tone: 'blue', style: 'bracket' });

const chips = (left: number, take: string, found: number): NonNullable<ArrayFrame['board']> => [
  { label: 'left to pay', value: String(left), tone: 'blue' },
  { label: 'take', value: take, tone: 'purple' },
  { label: 'found', value: String(found), tone: 'green' },
];

const spec: ScribbleSpec = {
  itemId: 'imp-29-combination-sum-ii',
  solution: {
    approachId: 'duplicate-group-selection',
    label: 'Duplicate-group selection',
    file: 'variants/duplicate-group-selection.go',
  },
  title: 'Combination Sum II, run by run',
  kicker: 'Line up equal coins, then just decide how many of each kind to spend',
  steps: [
    {
      id: 'story',
      label: 'Pay exactly 5',
      title: 'Pay exactly 5 cents',
      tone: 'teal',
      body: [
        'Your pocket holds five coins: **2, 5, 2, 1, 2** cents. A sticker costs exactly **5** cents, and the shop gives no change.',
        'List every different handful that adds up to 5. Each coin can be spent only once, and three 2-cent coins look the same, so 1 + 2 + 2 is written only **once**.',
      ],
      note: 'Two handfuls are the same when they hold the same numbers, whichever 2-cent coins you grabbed.',
      scene: {
        kind: 'story',
        headline: 'Which coins make exactly 5?',
        props: [
          { icon: 'coin', label: 'Five coins', sub: '2 5 2 1 2', tone: 'orange', badge: '5' },
          { icon: 'ticket', label: 'Sticker', sub: 'costs 5', tone: 'teal', badge: '5¢' },
          { icon: 'book', label: 'Every handful', sub: 'each once', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'pay exactly', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: decide how many of each kind of coin to take.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One coin at a time, or one kind?',
      tone: 'pink',
      body: [
        'The main way picks coins one by one, left to right, and skips a coin that is a twin of the one before it, so 1 + 2 + 2 is not written three times.',
        'This way never meets a twin: it treats all the 2-cent coins as **one choice**, [[green|how many 2s?]] — none, one, two or three. The catch: a short handful only gives up after walking past the last run, so here it makes 15 calls to the main way’s 7.',
      ],
      note: 'Same answers, same worst case. This way is simpler to trust; the main way gives up sooner.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to dodge the twin trap',
        cards: [
          {
            title: 'First twin only',
            lines: ['pick coins one by one', 'skip a later twin', 'here: 7 calls'],
            value: 'O(n·2ⁿ)',
            tone: 'blue',
            icon: 'coin',
          },
          {
            title: 'How many of each',
            lines: ['one choice per kind', 'no twin can sneak in', 'here: 15 calls'],
            value: 'O(n·2ⁿ)',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'Here we follow how-many-of-each.',
      },
    },
    {
      id: 'runs',
      label: 'Coins in runs',
      title: 'Sort, then find the runs',
      tone: 'orange',
      body: [
        'Sorting puts equal coins side by side. A stretch of equal coins is a [[blue|run]].',
        'To find where a run ends, a second marker, **next**, walks right while the coin still matches. **next − index** is how many coins the run holds.',
      ],
      note: 'The 1 and the 5 are runs too, just one coin long.',
      scene: {
        kind: 'array',
        headline: 'Line the coins up',
        rows: [{ label: 'coins', values: [2, 5, 2, 1, 2] }],
        frames: [
          {
            hint: 'The coins as they came out of the pocket.',
          },
          {
            hint: 'Sorted: 1 2 2 2 5. The three 2s now sit side by side.',
            values: [sorted],
            fresh: true,
          },
          {
            hint: 'The run of 2s starts at spot 1. next walks right while the coin is still 2.',
            pointers: [
              { at: 1, label: 'index', tone: 'blue' },
              { at: 4, label: 'next', tone: 'purple' },
            ],
            marks: [run(1, 3)],
            hops: [{ from: 1, to: 4, tone: 'purple', label: 'next' }],
            board: [
              { label: 'value', value: '2', tone: 'blue' },
              { label: 'count', value: '4 − 1 = 3', tone: 'purple' },
            ],
          },
          {
            hint: 'Three runs: one 1, three 2s, one 5. Each run becomes one choice.',
            marks: [
              { from: 0, to: 0, tone: 'teal', style: 'bracket' },
              { from: 1, to: 3, tone: 'orange', style: 'bracket' },
              { from: 4, to: 4, tone: 'purple', style: 'bracket' },
            ],
            board: [{ label: 'runs', value: '1 ×1, 2 ×3, 5 ×1', tone: 'blue' }],
            say: { text: 'a run of equal coins = one choice', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'key-idea',
      label: 'How many of each?',
      title: 'A handful = how many of each',
      tone: 'blue',
      body: [
        'Each row is a run; each column is how many of its coins to take. The cell is what they cost. A handful is **one cell from every row**.',
        'Two 2s are just “two 2s” — it never matters which ones. So each handful can only be built [[green|one way]], and no twin is ever written twice.',
      ],
      note: '2 choices for the 1, 4 for the 2s, 2 for the 5: 2 × 4 × 2 = 16 handfuls, not 2⁵ = 32.',
      scene: {
        kind: 'grid',
        headline: 'Cost of taking ×0, ×1, ×2, ×3',
        rowLabels: ['1s', '2s', '5s'],
        colLabels: ['×0', '×1', '×2', '×3'],
        cells: [
          [0, 1, '', ''],
          [0, 2, 4, 6],
          [0, 5, '', ''],
        ],
        frames: [
          {
            hint: 'There is one 1, three 2s and one 5, so the rows stop at ×1, ×3 and ×1.',
            board: [{ label: 'want', value: '5', tone: 'teal' }],
          },
          {
            hint: 'One 1, two 2s, no 5: 1 + 4 + 0 = 5. That is [1 2 2].',
            marks: [
              { r: 0, c: 1, tone: 'green', style: 'ring' },
              { r: 1, c: 2, tone: 'green', style: 'ring' },
              { r: 2, c: 0, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'sum', value: '1 + 4 + 0 = 5', tone: 'green' }],
          },
          {
            hint: 'No 1, no 2s, one 5: 0 + 0 + 5 = 5. That is [5].',
            marks: [
              { r: 0, c: 0, tone: 'green', style: 'ring' },
              { r: 1, c: 0, tone: 'green', style: 'ring' },
              { r: 2, c: 1, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'sum', value: '0 + 0 + 5 = 5', tone: 'green' }],
          },
          {
            hint: 'Three 2s cost 6, more than 5 by themselves: the search will never go there.',
            marks: [{ r: 1, c: 3, tone: 'red', style: 'cross' }],
            board: [{ label: 'handfuls', value: '2 × 4 × 2 = 16', tone: 'blue' }],
            say: { text: '6 > 5: too much already', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'walk-no-1',
      label: 'Without the 1',
      title: 'First, take no 1',
      tone: 'green',
      body: [
        'The search always tries [[purple|take 0]] first, then 1, then 2… Taking some coins jumps [[blue|index]] past the whole run.',
        '[[orange|Shaded]] coins are in the hand. Faint crosses are runs taken zero times; red crosses are “too much, stop”.',
      ],
      note: 'A dead end is index running past the last coin with money still to pay.',
      scene: {
        kind: 'array',
        headline: 'Sorted coins: 1 2 2 2 5',
        rows: [{ label: 'coins', values: sorted }],
        frames: [
          {
            hint: 'Start at the run of 1s with 5 to pay and an empty hand.',
            pointers: [{ at: 0, label: 'index', tone: 'blue' }],
            marks: [run(0, 0)],
            strip: { label: 'hand', items: [] },
            board: chips(5, '–', 0),
          },
          {
            hint: 'Take no 1s. Jump to the run of 2s at spot 1, still 5 to pay.',
            pointers: [{ at: 1, label: 'index', tone: 'blue' }],
            marks: [skipped(0), run(1, 3)],
            strip: { label: 'hand', items: [] },
            board: chips(5, 'no 1s', 0),
          },
          {
            hint: 'Take no 2s either. Jump to the 5 at spot 4.',
            pointers: [{ at: 4, label: 'index', tone: 'blue' }],
            marks: [skipped(0, 3), run(4, 4)],
            strip: { label: 'hand', items: [] },
            board: chips(5, 'no 2s', 0),
          },
          {
            hint: 'Take no 5: index runs off the end with 5 still to pay. Dead end.',
            pointers: [{ at: 5, label: 'index', tone: 'blue' }],
            marks: [skipped(0, 4)],
            strip: { label: 'hand', items: [] },
            board: chips(5, 'no 5', 0),
            say: { text: 'out of coins, 5 to pay → dead end', tone: 'red' },
          },
          {
            hint: 'Back at the 5: take one. 5 − 5 = 0 left. Save [5]!',
            pointers: [{ at: 5, label: 'index', tone: 'blue' }],
            marks: [skipped(0, 3), { from: 4, tone: 'green', style: 'done' }],
            strip: { label: 'hand', items: ['5'] },
            board: chips(0, 'one 5', 1),
            say: { text: 'saved [5]', tone: 'green' },
          },
          {
            hint: 'There is only one 5, so put it back. Back at the 2s: take one → hand [2], 3 left.',
            pointers: [{ at: 4, label: 'index', tone: 'blue' }],
            marks: [skipped(0), hand(1), run(4, 4)],
            strip: { label: 'hand', items: ['2'] },
            board: chips(3, 'one 2', 1),
          },
          {
            hint: 'No 5 is a dead end; one 5 costs more than 3. Nothing here.',
            pointers: [{ at: 4, label: 'index', tone: 'blue' }],
            marks: [skipped(0), hand(1), tooBig(4)],
            strip: { label: 'hand', items: ['2'] },
            board: chips(3, 'no 5, one 5', 1),
            say: { text: 'dead end, then 5 > 3 → stop', tone: 'red' },
          },
          {
            hint: 'Take two 2s → hand [2, 2], 1 left. Again: no 5 is a dead end, a 5 is too much.',
            pointers: [{ at: 4, label: 'index', tone: 'blue' }],
            marks: [skipped(0), hand(1, 2), tooBig(4)],
            strip: { label: 'hand', items: ['2', '2'] },
            board: chips(1, 'two 2s', 1),
          },
          {
            hint: 'Three 2s would cost 6, more than 5: stop. Put the 2s back and return to the 1s.',
            pointers: [{ at: 0, label: 'index', tone: 'blue' }],
            marks: [run(0, 0), tooBig(1, 3)],
            strip: { label: 'hand', items: [] },
            board: chips(5, 'three 2s = 6', 1),
            say: { text: '6 > 5 → stop', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'walk-one-1',
      label: 'With the 1',
      title: 'Then take the 1',
      tone: 'purple',
      body: [
        'Now the run of 1s takes its one coin, leaving [[blue|4]] to pay, and the same how-many-2s questions start again.',
        'This time two 2s land on exactly 0.',
      ],
      note: 'Each try adds one more 2 to the hand; leaving the run puts all of them back at once.',
      scene: {
        kind: 'array',
        headline: 'Sorted coins: 1 2 2 2 5',
        rows: [{ label: 'coins', values: sorted }],
        frames: [
          {
            hint: 'Take the 1 → hand [1], 4 left. Jump to the run of 2s.',
            pointers: [{ at: 1, label: 'index', tone: 'blue' }],
            marks: [hand(0), run(1, 3)],
            strip: { label: 'hand', items: ['1'] },
            board: chips(4, 'one 1', 1),
          },
          {
            hint: 'Take no 2s: jump to the 5. No 5 is a dead end; one 5 costs more than 4.',
            pointers: [{ at: 4, label: 'index', tone: 'blue' }],
            marks: [hand(0), skipped(1, 3), tooBig(4)],
            strip: { label: 'hand', items: ['1'] },
            board: chips(4, 'no 2s', 1),
          },
          {
            hint: 'One 2 → hand [1, 2], 2 left. Same again: no 5 is a dead end, a 5 is too much.',
            pointers: [{ at: 4, label: 'index', tone: 'blue' }],
            marks: [hand(0, 1), tooBig(4)],
            strip: { label: 'hand', items: ['1', '2'] },
            board: chips(2, 'one 2', 1),
          },
          {
            hint: 'Two 2s → hand [1, 2, 2], 4 − 4 = 0 left. Save!',
            pointers: [{ at: 4, label: 'index', tone: 'blue' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            strip: { label: 'hand', items: ['1', '2', '2'] },
            board: chips(0, 'two 2s', 2),
            say: { text: 'saved [1 2 2]', tone: 'green' },
          },
          {
            hint: 'Three 2s would cost 6, more than 4: stop. Put the 2s back.',
            pointers: [{ at: 1, label: 'index', tone: 'blue' }],
            marks: [hand(0), tooBig(1, 3)],
            strip: { label: 'hand', items: ['1'] },
            board: chips(4, 'three 2s = 6', 2),
          },
          {
            hint: 'There is only one 1, so the run of 1s is finished. The search is over.',
            strip: { label: 'hand', items: [] },
            board: [
              { label: 'found', value: '2', tone: 'green' },
              { label: 'answer', value: '[5] [1 2 2]', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The whole search as a tree',
      tone: 'pink',
      body: [
        'Each level is one run; each edge says how many of its coins were taken. The tag is what is still **left to pay**. Two branches reach [[green|0]]: those are the answers.',
        'The dim leaves are dead ends: the coins ran out with money still to pay.',
      ],
      note: 'Answer: [5] and [1 2 2]. Go saves [5] first; any order is allowed.',
      scene: {
        kind: 'graph',
        headline: 'Run by run: 1s, then 2s, then the 5',
        directed: true,
        nodes: [
          { id: 'r', x: 50, y: 5 },
          { id: 'a0', x: 25, y: 32 },
          { id: 'a1', x: 75, y: 32 },
          { id: 'b0', x: 8, y: 60 },
          { id: 'b1', x: 25, y: 60 },
          { id: 'b2', x: 42, y: 60 },
          { id: 'c0', x: 58, y: 60 },
          { id: 'c1', x: 75, y: 60 },
          { id: 'c2', x: 92, y: 60 },
          { id: 'd', x: 8, y: 92 },
        ],
        edges: [
          { from: 'r', to: 'a0', weight: '×0' },
          { from: 'r', to: 'a1', weight: '×1' },
          { from: 'a0', to: 'b0', weight: '×0' },
          { from: 'a0', to: 'b1', weight: '×1' },
          { from: 'a0', to: 'b2', weight: '×2' },
          { from: 'a1', to: 'c0', weight: '×0' },
          { from: 'a1', to: 'c1', weight: '×1' },
          { from: 'a1', to: 'c2', weight: '×2' },
          { from: 'b0', to: 'd', weight: '×1' },
        ],
        frames: [
          {
            hint: 'Top edges: how many 1s. Middle edges: how many 2s. The bottom edge: one 5.',
            nodes: { d: 'done', c2: 'done', b1: 'dim', b2: 'dim', c0: 'dim', c1: 'dim' },
            labels: {
              r: '{}',
              a0: '{}',
              a1: '1',
              b0: '{}',
              b1: '2',
              b2: '22',
              c0: '1',
              c1: '12',
              c2: '122',
              d: '5',
            },
            tags: {
              r: '5',
              a0: '5',
              a1: '4',
              b0: '5',
              b1: '3',
              b2: '1',
              c0: '4',
              c1: '2',
              c2: '0',
              d: '0',
            },
            edges: [
              { from: 'r', to: 'a0', tone: 'green', style: 'bold' },
              { from: 'a0', to: 'b0', tone: 'green', style: 'bold' },
              { from: 'b0', to: 'd', tone: 'green', style: 'bold' },
              { from: 'r', to: 'a1', tone: 'green', style: 'bold' },
              { from: 'a1', to: 'c2', tone: 'green', style: 'bold' },
            ],
            board: [
              { label: 'answer 1', value: '5', tone: 'green' },
              { label: 'answer 2', value: '1 + 2 + 2', tone: 'green' },
            ],
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
