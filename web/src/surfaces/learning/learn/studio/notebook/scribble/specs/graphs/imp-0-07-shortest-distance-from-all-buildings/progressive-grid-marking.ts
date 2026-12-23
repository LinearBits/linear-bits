import type { ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';
import {
  e,
  house,
  lots,
  panels,
  ring,
  snap,
  stepsPart2,
} from '../_parts/imp-0-07-shortest-distance-from-all-buildings/progressive-grid-markingPart2';
import { stepsPart3 } from '../_parts/imp-0-07-shortest-distance-from-all-buildings/progressive-grid-markingPart3';

/*
 * Example: grid [[1,0,2,0,1],[0,0,0,0,0],[0,0,1,0,0]] → 7 (lot row 1, col 2), the reference
 * spec's map. Houses A = (0,0), B = (0,4), C = (2,2); the pond is the 2 at (0,2).
 * A's ripple walks on 0s and writes −1 (rings 1–6), B's walks on −1s and writes −2 (rings 1–6),
 * C's walks on −2s and writes −3 (rings 1–3). Final totals: row 0 9 _ 9, row 1 9 8 7 8 9,
 * row 2 10 9 _ 9 10; all 11 lots show −3, best 7.
 * Extra tiny map [[1,0,2,0,1]] → −1 shows the skip: B looks for −1 but its neighbour still
 * shows 0 (A never reached it), so B walks nowhere and no lot shows the final mark −2.
 * Every frame's cells below come from an instrumented run of the Go code.
 */

const map: SpecCell[][] = [
  ['A', e, '~', e, 'B'],
  [e, e, e, e, e],
  [e, e, 'C', e, e],
];

/* Cells: the map's marks (columns 0–4) | total steps so far (columns 5–9). */
/** Shade the same lots on both panels. */
const spec: ScribbleSpec = {
  itemId: 'imp-0-07-shortest-distance-from-all-buildings',
  solution: {
    approachId: 'progressive-grid-marking',
    label: 'Progressive grid marking',
    file: 'variants/progressive-grid-marking.go',
  },
  title: 'All Buildings by lowering a mark',
  kicker: 'The map itself counts the houses that reached each lot: 0, then −1, −2, −3',
  steps: [
    {
      id: 'story',
      label: 'The treehouse',
      title: 'Where should the treehouse go?',
      tone: 'teal',
      body: [
        'Three friends live in houses [[teal|A]], [[teal|B]] and [[teal|C]] on a small grid of lots. There is a [[blue|pond]] you can’t cross.',
        'Build a treehouse on an empty lot so that the **total** number of steps all three friends walk to get there is as small as possible.',
      ],
      note: 'Steps go up, down, left or right, through empty lots only — not through houses or the pond.',
      scene: {
        kind: 'story',
        headline: 'Smallest total walk for all three friends',
        props: [
          { icon: 'house', label: 'Three houses', sub: 'A, B and C', tone: 'teal' },
          { icon: 'water', label: 'A pond', sub: 'no walking here', tone: 'blue' },
          { icon: 'tree', label: 'Treehouse', sub: 'on an empty lot', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, label: 'walk', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'go round', tone: 'faint', dashed: true },
        ],
        footer: 'This time: the map itself remembers who got where.',
      },
    },
    {
      id: 'map',
      label: 'The map',
      title: 'Draw the lots',
      tone: 'blue',
      body: [
        'The grid has 3 rows and 5 columns. Houses are letters, the pond is [[blue|~]], and the 11 blank boxes are empty lots.',
        'Which blank box has the smallest total walk from A, B and C?',
      ],
      note: 'In the code: 0 = empty lot, 1 = house, 2 = pond.',
      scene: {
        kind: 'grid',
        headline: '11 empty lots to choose from',
        cells: map,
        frames: [
          {
            hint: 'Three houses, one pond, eleven empty lots.',
            marks: [
              { r: 0, c: 0, tone: 'teal', style: 'fill' },
              { r: 0, c: 4, tone: 'teal', style: 'fill' },
              { r: 2, c: 2, tone: 'teal', style: 'fill' },
              { r: 0, c: 2, tone: 'blue', style: 'fill' },
            ],
          },
        ],
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Extra grids, or marks on the map?',
      tone: 'pink',
      body: [
        'The main way gives each house’s ripple a fresh “seen” grid, plus one more grid counting how many houses reached each lot.',
        'This way needs neither. Each ripple [[purple|lowers the lot’s own number]] on the map, and only walks on lots showing the current mark — so a lot an earlier house missed is skipped by every later ripple.',
      ],
      note: 'Same O(B·R·C) time (B houses, an R × C map) and less memory. The catch: the input map is changed — every lot a ripple walked keeps a negative mark.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to know who reached a lot',
        cards: [
          {
            title: 'Seen + reach',
            lines: ['fresh seen grid per house', 'count houses per lot', 'the main way'],
            value: 'O(B·R·C)',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Lower the mark',
            lines: ['the map counts the houses', '0 → −1 → −2 → −3', 'skip lots others missed'],
            value: 'O(B·R·C)',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
        footer: 'Here we follow the falling mark.',
      },
    },
    {
      id: 'idea',
      label: 'The falling mark',
      title: 'A lot’s number counts its visitors',
      tone: 'purple',
      body: [
        'Every empty lot starts at 0. Each house’s ripple [[purple|lowers]] every lot it reaches by one, so −2 means “two houses got here”.',
        'House number k only walks on lots showing −(k − 1): lots that **every** earlier house reached.',
      ],
      note: 'A lot some house can’t reach keeps its old number, and from then on no ripple will step on it.',
      scene: {
        kind: 'array',
        headline: 'What a lot’s number means',
        rows: [
          { label: 'lot shows', values: [0, -1, -2, -3] },
          { label: 'reached by', values: ['none', 'A', 'A B', 'all'] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'A lot shows 0 until some house reaches it.',
            marks: [
              { row: 0, from: 0, tone: 'purple', style: 'ring' },
              { row: 1, from: 0, tone: 'faint', style: 'fill' },
            ],
          },
          {
            hint: 'A’s ripple walks only on 0s and turns each lot it reaches into −1.',
            marks: [{ row: 1, from: 1, tone: 'orange', style: 'fill' }],
            hops: [{ row: 0, from: 0, to: 1, tone: 'orange', label: 'A' }],
          },
          {
            hint: 'B’s ripple walks only on −1s and turns them into −2.',
            marks: [{ row: 1, from: 2, tone: 'purple', style: 'fill' }],
            hops: [{ row: 0, from: 1, to: 2, tone: 'purple', label: 'B' }],
          },
          {
            hint: 'C walks only on −2s. A lot left showing −3 was reached by every house.',
            marks: [
              { row: 0, from: 3, tone: 'green', style: 'done' },
              { row: 1, from: 3, tone: 'green', style: 'fill' },
            ],
            hops: [{ row: 0, from: 2, to: 3, tone: 'green', label: 'C' }],
            say: { text: 'the final mark = reached by all three', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'ripple-a',
      label: 'Ripple from A',
      title: 'House A: walk on 0s, write −1',
      tone: 'orange',
      body: [
        'Left: the map’s numbers. Right: each lot’s [[green|total]] steps so far. A’s ripple (BFS) spreads ring by ring; each ring is **one more step**.',
        'Every lot it touches drops from 0 to [[orange|−1]] and gets that ring’s step count added to its total.',
      ],
      note: 'Dropping to −1 also works as A’s “seen” mark: a −1 is no longer a 0, so A never steps on it twice.',
      scene: {
        kind: 'grid',
        headline: 'Left: the marks · right: total steps',
        colLabels: panels,
        gaps: { cols: [4] },
        cells: snap.start,
        frames: [
          {
            hint: 'House A starts with mark 0: its ripple may only step on lots showing 0.',
            marks: house(0, 0, 'orange'),
            board: [{ label: 'mark', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Ring 1: two lots show 0 → each drops to −1 and gets 1 step.',
            values: snap.a1,
            marks: [...house(0, 0, 'orange'), ...lots(ring.a1, 'orange')],
            board: [{ label: 'mark', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Ring 2: two more lots drop to −1, 2 steps each.',
            values: snap.a2,
            marks: lots(ring.a2, 'orange'),
            board: [{ label: 'mark', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Ring 3: the middle lot and the one beside C, 3 steps.',
            values: snap.a3,
            marks: lots(ring.a3, 'orange'),
            board: [{ label: 'mark', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Ring 4: the pond and house C block the way, so only one lot is new.',
            values: snap.a4,
            marks: [...lots(ring.a4, 'orange'), { r: 0, c: 2, tone: 'blue', style: 'cross' }],
            board: [{ label: 'mark', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Ring 5: three lots around the right side, 5 steps.',
            values: snap.a5,
            marks: lots(ring.a5, 'orange'),
            board: [{ label: 'mark', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Ring 6: the far corner, 6 steps. Ring 7 finds no 0s: A is done.',
            values: snap.a6,
            marks: lots(ring.a6, 'orange'),
            board: [{ label: 'mark', value: '0 → −1', tone: 'orange' }],
            say: { text: 'every lot A reached now shows −1', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'ripple-b',
      label: 'Ripple from B',
      title: 'House B: walk on −1s, write −2',
      tone: 'purple',
      body: [
        'B’s ripple is the same, but it looks for [[purple|−1]] — lots A reached — and lowers each to −2.',
        'Here A reached every lot, so B can walk everywhere. Two rings per picture this time.',
      ],
      note: 'Totals now hold A’s steps plus B’s.',
      scene: {
        kind: 'grid',
        headline: 'Left: the marks · right: total steps',
        colLabels: panels,
        gaps: { cols: [4] },
        cells: snap.a6,
        frames: [
          {
            hint: 'House B, mark −1: its ripple only steps on lots showing −1.',
            marks: house(0, 4, 'purple'),
            board: [{ label: 'mark', value: '−1', tone: 'purple' }],
          },
          {
            hint: 'Rings 1 and 2: four lots near B drop to −2; totals grow by 1 and by 2.',
            values: snap.b2,
            marks: [...lots(ring.b1, 'purple'), ...lots(ring.b2, 'purple')],
            board: [{ label: 'mark', value: '−1', tone: 'purple' }],
          },
          {
            hint: 'Rings 3 and 4: three more lots drop to −2; totals grow by 3 and by 4.',
            values: snap.b4,
            marks: [...lots(ring.b3, 'purple'), ...lots(ring.b4, 'purple')],
            board: [{ label: 'mark', value: '−1', tone: 'purple' }],
          },
          {
            hint: 'Rings 5 and 6: the last four lots. Ring 7 finds no −1s: B is done.',
            values: snap.b6,
            marks: [...lots(ring.b5, 'purple'), ...lots(ring.b6, 'purple')],
            board: [{ label: 'mark', value: '−1 → −2', tone: 'purple' }],
            say: { text: 'funny: the whole middle row totals 6', tone: 'purple' },
          },
        ],
      },
    },
    ...stepsPart2,
    ...stepsPart3,
  ],
};

export default spec;
