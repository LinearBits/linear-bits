import type { ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-matrices-min-distance-of-meeting-point/median-coordinatesPart2';
import type { Marks } from '../_parts/prep-matrices-min-distance-of-meeting-point/median-coordinatesShared';
import {
  homeList,
  homeMarks,
  homes,
  town,
} from '../_parts/prep-matrices-min-distance-of-meeting-point/median-coordinatesShared';

/*
 * Example (the reference's): 4 × 5 grid, five homes at (0,0) (0,4) (1,3) (2,2) (3,1)
 *   1 0 0 0 1
 *   0 0 0 1 0
 *   0 0 1 0 0
 *   0 1 0 0 0   → 11, meeting at (1, 2).
 *
 * Instrumented trace of the median-coordinates Go:
 *   scan:   rows [0,0,1,2,3]  cols [0,4,3,2,1]
 *   sorted: rows [0,0,1,2,3]  cols [0,1,2,3,4]
 *   medianRow = rows[5/2 = 2] = 1 · medianColumn = cols[2] = 2
 *   rows: row 0 +1 → 1, row 0 +1 → 2, row 1 +0 → 2, row 2 +1 → 3, row 3 +2 → 5
 *   cols: col 0 +2 → 7, col 1 +1 → 8, col 2 +0 → 8, col 3 +1 → 9, col 4 +2 → 11
 *   → 11
 * Key-idea check: meeting at column 3 instead gives 3 + 2 + 1 + 0 + 1 = 7 > 6.
 */

/** The first `count` homes are scanned; the last of them is ringed. */
function scanned(count: number): Marks {
  return homeList.flatMap(([r, c], i): Marks => {
    if (i < count - 1) return [{ r, c, tone: 'green', style: 'done' }];
    if (i === count - 1)
      return [
        { r, c, tone: 'yellow', style: 'fill' },
        { r, c, tone: 'pink', style: 'ring' },
      ];
    return [{ r, c, tone: 'yellow', style: 'fill' }];
  });
}

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-min-distance-of-meeting-point',
  solution: {
    approachId: 'median-coordinates',
    label: 'Median coordinates',
    file: 'variants/median-coordinates.go',
  },
  title: 'Best Meeting Point by medians',
  kicker: 'Five friends meet at the middle row and the middle column',
  steps: [
    {
      id: 'story',
      label: 'The picnic',
      title: 'Where should five friends meet?',
      tone: 'teal',
      body: [
        'Five friends live in a town laid out as a 4 × 5 grid of blocks: each [[yellow|1]] is a home. They want to meet for a picnic on **one** square.',
        'They walk along the streets, so a trip costs the blocks walked **up/down plus left/right**. Which square makes the total walking smallest, and how much is it?',
      ],
      note: 'The meeting square can be any square, even one with no home on it.',
      scene: {
        kind: 'story',
        headline: 'Smallest total walk for everyone',
        props: [
          {
            icon: 'house',
            label: 'Five homes',
            sub: 'a 1 on the grid',
            tone: 'yellow',
            badge: '1',
          },
          { icon: 'person', label: 'Walk the streets', sub: 'blocks ↕ + ↔', tone: 'blue' },
          { icon: 'flag', label: 'Picnic spot', sub: 'least total walk', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: meet at the middle row and the middle column.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Pair the ends, or meet in the middle?',
      tone: 'pink',
      body: [
        'Both ways split each walk into up/down and left/right. The main way sorts each list, then pairs the two ends, adds their gap and steps inward. It never names the square.',
        'This way [[green|picks the middle friend]] of each sorted list, the **median**, as the meeting row and column, then adds up every walk to it. Same scan, same sort: O(R·C + k log k) time and O(k) space either way.',
      ],
      note: 'Same town, same answer — but this time we know where to meet.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to add up the walking',
        cards: [
          {
            title: 'Pair the ends',
            lines: ['sort each list', 'add each end pair’s gap', 'step both ends inward'],
            value: 'O(k log k)',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Meet at median',
            lines: ['sort each list', 'take the middle one', 'add every walk to it'],
            value: 'O(k log k)',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
        footer: 'Here we follow the medians: the middle of each list.',
      },
    },
    {
      id: 'the-middle',
      label: 'The middle line',
      title: 'Why the middle friend is best',
      tone: 'orange',
      body: [
        'Look only at columns. Line the friends up by column: 0, 1, 2, 3, 4. Meet at the [[green|middle one]], column 2, and the left/right walks add up to 6.',
        'Slide the spot one column right: the 2 friends on the right walk 1 less each, but the 3 on the left walk [[red|1 more]] each. Worse by 1.',
      ],
      note: 'At the median, at least half the friends are on each side, so moving away never helps.',
      scene: {
        kind: 'array',
        headline: 'Sorted columns: meet at 2 or at 3?',
        rows: [
          { label: 'cols', values: [0, 1, 2, 3, 4] },
          { label: 'walk', values: [2, 1, 0, 1, 2] },
        ],
        frames: [
          {
            hint: 'Meet at column 2, the middle: the walks are 2 + 1 + 0 + 1 + 2 = 6.',
            pointers: [{ row: 0, at: 2, label: 'meet', tone: 'green' }],
            marks: [{ row: 0, from: 2, tone: 'green', style: 'ring' }],
            board: [{ label: 'left/right', value: '6', tone: 'green' }],
          },
          {
            hint: 'Meet at column 3: three friends walk 1 more, two walk 1 less. 3 + 2 + 1 + 0 + 1 = 7.',
            values: [
              [0, 1, 2, 3, 4],
              [3, 2, 1, 0, 1],
            ],
            pointers: [{ row: 0, at: 3, label: 'meet', tone: 'red' }],
            marks: [
              { row: 0, from: 3, tone: 'red', style: 'ring' },
              { row: 1, from: 0, to: 2, tone: 'red', style: 'fill' },
              { row: 1, from: 3, to: 4, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'left/right', value: '7', tone: 'red' }],
            say: { text: 'more friends walk further: worse', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'scan',
      label: 'Two lists',
      title: 'Write down every row and column',
      tone: 'blue',
      body: [
        'Scan the town row by row, left to right. Each home adds its **row** to one list and its **column** to the other.',
        'The rows come out in order, because the scan goes top to bottom. The columns come out jumbled.',
      ],
      note: 'From here on the grid is not needed: two short lists hold everything.',
      scene: {
        ...town,
        headline: 'Scan order: row 0 first, left to right',
        cells: homes,
        frames: [
          {
            hint: 'Both lists start empty. The scan begins at the top-left square.',
            marks: homeMarks,
            board: [
              { label: 'rows', value: '—', tone: 'purple' },
              { label: 'cols', value: '—', tone: 'blue' },
            ],
          },
          {
            hint: 'Home at (0, 0): row 0 and column 0 go on the lists.',
            marks: scanned(1),
            board: [
              { label: 'rows', value: '0', tone: 'purple' },
              { label: 'cols', value: '0', tone: 'blue' },
            ],
          },
          {
            hint: 'Home at (0, 4): row 0 and column 4.',
            marks: scanned(2),
            board: [
              { label: 'rows', value: '0 0', tone: 'purple' },
              { label: 'cols', value: '0 4', tone: 'blue' },
            ],
          },
          {
            hint: 'Home at (1, 3): row 1 and column 3.',
            marks: scanned(3),
            board: [
              { label: 'rows', value: '0 0 1', tone: 'purple' },
              { label: 'cols', value: '0 4 3', tone: 'blue' },
            ],
          },
          {
            hint: 'Home at (2, 2): row 2 and column 2.',
            marks: scanned(4),
            board: [
              { label: 'rows', value: '0 0 1 2', tone: 'purple' },
              { label: 'cols', value: '0 4 3 2', tone: 'blue' },
            ],
          },
          {
            hint: 'Home at (3, 1): row 3 and column 1. The scan is done.',
            marks: scanned(5),
            board: [
              { label: 'rows', value: '0 0 1 2 3', tone: 'purple' },
              { label: 'cols', value: '0 4 3 2 1', tone: 'blue' },
            ],
            say: { text: 'rows: in order · columns: jumbled', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'medians',
      label: 'Take the middle',
      title: 'Sort both lists, take the middle',
      tone: 'green',
      body: [
        '**sort.Ints** puts each list in order. The rows already were; the columns become 0, 1, 2, 3, 4.',
        'With 5 homes the middle box is index 5 / 2 = [[green|2]]. That gives the meeting row [[purple|1]] and the meeting column [[blue|2]].',
      ],
      note: 'With an even number of homes, any spot between the two middle ones is just as good; the code takes the second of the two.',
      scene: {
        kind: 'array',
        headline: 'One list per direction',
        rows: [
          { label: 'rows', values: [0, 0, 1, 2, 3] },
          { label: 'cols', values: [0, 4, 3, 2, 1] },
        ],
        frames: [
          {
            hint: 'The lists as the scan wrote them: rows in order, columns jumbled.',
            marks: [
              { row: 0, from: 0, to: 4, tone: 'purple', style: 'bracket' },
              { row: 1, from: 0, to: 4, tone: 'blue', style: 'bracket' },
            ],
          },
          {
            hint: 'After sorting: rows still 0 0 1 2 3, columns now 0 1 2 3 4.',
            values: [
              [0, 0, 1, 2, 3],
              [0, 1, 2, 3, 4],
            ],
            fresh: true,
            marks: [
              { row: 0, from: 0, to: 4, tone: 'purple', style: 'bracket' },
              { row: 1, from: 0, to: 4, tone: 'blue', style: 'bracket' },
            ],
          },
          {
            hint: 'Index 5 / 2 = 2 in each list: median row 1, median column 2.',
            pointers: [
              { row: 0, at: 2, label: 'mid', tone: 'green' },
              { row: 1, at: 2, label: 'mid', tone: 'green' },
            ],
            marks: [
              { row: 0, from: 2, tone: 'purple', style: 'ring' },
              { row: 1, from: 2, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'median row', value: '1', tone: 'purple' },
              { label: 'median col', value: '2', tone: 'blue' },
            ],
            say: { text: 'meet at (1, 2)', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'row-walks',
      label: 'Up/down walks',
      title: 'Everyone walks to row 1',
      tone: 'purple',
      body: [
        'Each friend’s up/down walk is the gap between their row and row 1. A row above 1 walks **down**, a row below walks **up**: the code takes the smaller from the bigger.',
        'One running total, [[orange|distance]], collects every walk.',
      ],
      note: 'Up/down total: 5 — the same 5 the main way gets by pairing the ends.',
      scene: {
        kind: 'array',
        headline: 'Rows 0 0 1 2 3 — meet at row 1',
        rows: [{ label: 'rows', values: [0, 0, 1, 2, 3] }],
        frames: [
          {
            hint: 'distance starts at 0. The meeting row is 1, the middle box.',
            pointers: [{ at: 2, label: 'meet', tone: 'green' }],
            marks: [{ from: 2, tone: 'green', style: 'ring' }],
            board: [{ label: 'distance', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Row 0 is above row 1: it walks 1 − 0 = 1 block. distance = 1.',
            pointers: [
              { at: 0, label: 'row', tone: 'purple' },
              { at: 2, label: 'meet', tone: 'green' },
            ],
            marks: [{ from: 2, tone: 'green', style: 'ring' }],
            hops: [{ from: 0, to: 2, tone: 'purple', label: '1' }],
            board: [
              { label: 'walk', value: '1 − 0 = 1', tone: 'purple' },
              { label: 'distance', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'The other row 0: another 1 block. distance = 2.',
            pointers: [
              { at: 1, label: 'row', tone: 'purple' },
              { at: 2, label: 'meet', tone: 'green' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'done' },
              { from: 2, tone: 'green', style: 'ring' },
            ],
            hops: [{ from: 1, to: 2, tone: 'purple', label: '1' }],
            board: [
              { label: 'walk', value: '1 − 0 = 1', tone: 'purple' },
              { label: 'distance', value: '2', tone: 'orange' },
            ],
          },
          {
            hint: 'Row 1 is the meeting row itself: 1 − 1 = 0 blocks. distance stays 2.',
            pointers: [
              { at: 2, label: 'row', tone: 'purple' },
              { at: 2, label: 'meet', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'done' },
              { from: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'walk', value: '1 − 1 = 0', tone: 'purple' },
              { label: 'distance', value: '2', tone: 'orange' },
            ],
          },
          {
            hint: 'Row 2 is below row 1: it walks 2 − 1 = 1 block. distance = 3.',
            pointers: [
              { at: 3, label: 'row', tone: 'purple' },
              { at: 2, label: 'meet', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'done' },
              { from: 2, tone: 'green', style: 'ring' },
            ],
            hops: [{ from: 3, to: 2, tone: 'purple', label: '1' }],
            board: [
              { label: 'walk', value: '2 − 1 = 1', tone: 'purple' },
              { label: 'distance', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'Row 3 walks 3 − 1 = 2 blocks. Up/down is done: distance = 5.',
            pointers: [
              { at: 4, label: 'row', tone: 'purple' },
              { at: 2, label: 'meet', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'faint', style: 'done' },
              { from: 2, tone: 'green', style: 'ring' },
            ],
            hops: [{ from: 4, to: 2, tone: 'purple', label: '2' }],
            board: [
              { label: 'walk', value: '3 − 1 = 2', tone: 'purple' },
              { label: 'distance', value: '5', tone: 'orange' },
            ],
            say: { text: 'up/down: 1 + 1 + 0 + 1 + 2 = 5', tone: 'purple' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
