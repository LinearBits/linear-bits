import type { ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-matrices-battleships-in-a-board/iterative-flood-fillPart2';
import {
  afterShip2,
  base,
  board,
  ship1,
  ship2,
} from '../_parts/prep-matrices-battleships-in-a-board/iterative-flood-fillShared';

/*
 * Example: the reference 4 × 5 board
 *   X X . . X
 *   . . . . X
 *   X . X . X
 *   X . . . .        → 4 battleships.
 * Trace of the flood fill (instrumented Go; sides tried down, up, right, left;
 * a square turns to water the moment it joins the queue):
 *   ship 1 at (0,0): serve (0,0) → queue (0,1); serve (0,1); queue done.
 *   ship 2 at (0,4): serve (0,4) → queue (1,4); serve (1,4) → queue (2,4); serve (2,4).
 *   ship 3 at (2,0): serve (2,0) → queue (3,0); serve (3,0).
 *   ship 4 at (2,2): serve (2,2), nothing around it.
 *   Every later X the scan reaches ((1,4), (2,4), (3,0)) is water by then → 4.
 */

const afterShip1 = [
  ['.', '.', '.', '.', 'X'],
  ['.', '.', '.', '.', 'X'],
  ['X', '.', 'X', '.', 'X'],
  ['X', '.', '.', '.', '.'],
];

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-battleships-in-a-board',
  solution: {
    approachId: 'iterative-flood-fill',
    label: 'Iterative flood fill',
    file: 'variants/iterative-flood-fill.go',
  },
  title: 'Battleships by sinking each ship',
  kicker: 'Spot a ship, count it, then sink every square of it so it is never seen again',
  steps: [
    {
      id: 'story',
      label: 'The spy photo',
      title: 'How many ships are in the harbour?',
      tone: 'teal',
      body: [
        'A spy plane photographs a harbour and turns it into a grid: [[blue|X]] is a piece of ship, [[teal|.]] is water.',
        'Every ship is a straight line of X squares, either **across** or **down**. Two ships never touch side by side. How many ships are there?',
      ],
      note: 'Ships may meet at a corner, but never side by side: there is always water between them across and down.',
      scene: {
        kind: 'story',
        headline: 'Count the ships, not the squares',
        props: [
          { icon: 'camera', label: 'Spy photo', sub: 'grid of squares', tone: 'teal' },
          { icon: 'box', label: 'Ship piece', sub: 'an X on the grid', tone: 'blue', badge: 'X' },
          { icon: 'water', label: 'Water', sub: 'a . on the grid', tone: 'teal', badge: '.' },
          { icon: 'flag', label: 'Ships', sub: 'how many?', tone: 'pink' },
        ],
        footer: 'This time: sink each ship the moment you spot it.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Count noses, or sink ships?',
      tone: 'pink',
      body: [
        'The main way only **reads**: it counts an X when there is no X above it and none on its left — the ship’s nose.',
        'This way counts the first X it meets, then [[orange|sinks the whole ship]]: every X joined to it turns into water, so the scan can never count that ship again. It works even if ships were bent, but it rewrites the photo and needs a queue.',
      ],
      note: 'Both look at every square, O(R·C). The queue holds one ship’s squares at most, about max(R, C).',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count the ships',
        cards: [
          {
            title: 'Nose check',
            lines: ['X with no X above', 'and no X on its left', 'the main way'],
            value: 'reads',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Sink each ship',
            lines: ['first X seen: one ship', 'sink every square of it', 'needs a queue'],
            value: 'rewrites',
            tone: 'green',
            icon: 'bomb',
            wins: true,
          },
        ],
        footer: 'Here we follow the sinking.',
      },
    },
    {
      id: 'key-idea',
      label: 'Sink it',
      title: 'Count it once, then sink it',
      tone: 'orange',
      body: [
        'Scan row by row. The first X of a ship the scan meets is counted, and then **all** the X squares joined to it, up, down, left or right, are turned into water.',
        'Later the scan walks over those squares again, but now they are [[teal|water]], so the ship is never counted twice.',
      ],
      scene: {
        ...base,
        headline: 'The ship standing down on the right',
        cells: afterShip1,
        frames: [
          {
            hint: 'The scan reaches (0, 4): an X it has not seen. One more ship!',
            marks: [
              { r: 0, c: 4, r2: 2, tone: 'blue', style: 'fill' },
              { r: 0, c: 4, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'counted', value: 'ship at (0, 4)', tone: 'pink' }],
          },
          {
            hint: 'Sink it: (0, 4) and every X joined to it, (1, 4) and (2, 4), become water.',
            values: [
              ['.', '.', '.', '.', '.'],
              ['.', '.', '.', '.', '.'],
              ['X', '.', 'X', '.', '.'],
              ['X', '.', '.', '.', '.'],
            ],
            marks: [{ r: 0, c: 4, r2: 2, tone: 'orange', style: 'fill' }],
            board: [{ label: 'sunk', value: '3 squares', tone: 'orange' }],
          },
          {
            hint: 'Later the scan reaches (1, 4) and (2, 4): just water now. Not counted again.',
            marks: [
              ship2,
              { r: 1, c: 4, tone: 'teal', style: 'ring' },
              { r: 2, c: 4, tone: 'teal', style: 'ring' },
            ],
            board: [{ label: 'counted', value: 'still once', tone: 'pink' }],
            say: { text: 'a sunk ship is only water', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'ships-1-2',
      label: 'Ships 1 and 2',
      title: 'Sink across, then sink down',
      tone: 'blue',
      body: [
        'Each new ship starts a [[purple|queue]] of squares still to look around. Serve the front square: any X beside it is sunk at once and joins the back of the queue.',
        'When the queue runs empty, every square of that ship is water.',
      ],
      note: 'Sides are tried in this order: down, up, right, left.',
      scene: {
        ...base,
        headline: 'Scan, count, sink',
        cells: board,
        frames: [
          {
            hint: 'Scan from the top-left. No ships yet, nothing in the queue.',
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'blue', style: 'fill' },
              { r: 0, c: 4, r2: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 0, r2: 3, tone: 'blue', style: 'fill' },
              { r: 2, c: 2, tone: 'blue', style: 'fill' },
            ],
            strip: { label: 'queue', items: [] },
            board: [{ label: 'ships', value: '0', tone: 'pink' }],
          },
          {
            hint: '(0, 0) is an X: ship 1! Sink it to water and put it in the queue.',
            values: [
              ['.', 'X', '.', '.', 'X'],
              ['.', '.', '.', '.', 'X'],
              ['X', '.', 'X', '.', 'X'],
              ['X', '.', '.', '.', '.'],
            ],
            marks: [
              { r: 0, c: 0, tone: 'green', style: 'ring' },
              { r: 0, c: 1, tone: 'blue', style: 'fill' },
            ],
            strip: { label: 'queue', items: ['0,0'] },
            board: [{ label: 'ships', value: '1', tone: 'pink' }],
          },
          {
            hint: 'Serve (0, 0). Only its right side, (0, 1), is an X: sink it and queue it.',
            values: afterShip1,
            marks: [
              { r: 0, c: 0, tone: 'purple', style: 'ring' },
              { r: 0, c: 1, tone: 'orange', style: 'fill' },
            ],
            arrows: [{ from: [0, 0], to: [0, 1], tone: 'orange', label: 'right' }],
            strip: { label: 'queue', items: ['0,1'] },
            board: [
              { label: 'ships', value: '1', tone: 'pink' },
              { label: 'serving', value: '(0, 0)', tone: 'purple' },
            ],
          },
          {
            hint: 'Serve (0, 1): no X on any side. The queue is empty: ship 1 is sunk.',
            marks: [ship1, { r: 0, c: 1, tone: 'purple', style: 'ring' }],
            strip: { label: 'queue', items: [] },
            board: [
              { label: 'ships', value: '1', tone: 'pink' },
              { label: 'serving', value: '(0, 1)', tone: 'purple' },
            ],
            say: { text: 'ship 1: two squares, counted once', tone: 'green' },
          },
          {
            hint: 'The scan moves on: (0, 1) to (0, 3) are water. (0, 4) is an X: ship 2!',
            values: [
              ['.', '.', '.', '.', '.'],
              ['.', '.', '.', '.', 'X'],
              ['X', '.', 'X', '.', 'X'],
              ['X', '.', '.', '.', '.'],
            ],
            marks: [
              ship1,
              { r: 0, c: 4, tone: 'green', style: 'ring' },
              { r: 1, c: 4, r2: 2, tone: 'blue', style: 'fill' },
            ],
            strip: { label: 'queue', items: ['0,4'] },
            board: [{ label: 'ships', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Serve (0, 4): the square below, (1, 4), is an X. Sink it and queue it.',
            values: [
              ['.', '.', '.', '.', '.'],
              ['.', '.', '.', '.', '.'],
              ['X', '.', 'X', '.', 'X'],
              ['X', '.', '.', '.', '.'],
            ],
            marks: [
              ship1,
              { r: 0, c: 4, tone: 'purple', style: 'ring' },
              { r: 1, c: 4, tone: 'orange', style: 'fill' },
              { r: 2, c: 4, tone: 'blue', style: 'fill' },
            ],
            arrows: [{ from: [0, 4], to: [1, 4], tone: 'orange' }],
            strip: { label: 'queue', items: ['1,4'] },
            board: [
              { label: 'ships', value: '2', tone: 'pink' },
              { label: 'serving', value: '(0, 4)', tone: 'purple' },
            ],
          },
          {
            hint: 'Serve (1, 4): below it, (2, 4) is an X. Sink and queue. Above is water now.',
            values: afterShip2,
            marks: [
              ship1,
              { r: 0, c: 4, tone: 'faint', style: 'done' },
              { r: 1, c: 4, tone: 'purple', style: 'ring' },
              { r: 2, c: 4, tone: 'orange', style: 'fill' },
            ],
            arrows: [{ from: [1, 4], to: [2, 4], tone: 'orange' }],
            strip: { label: 'queue', items: ['2,4'] },
            board: [
              { label: 'ships', value: '2', tone: 'pink' },
              { label: 'serving', value: '(1, 4)', tone: 'purple' },
            ],
          },
          {
            hint: 'Serve (2, 4): no X on any side. Queue empty: ship 2 is sunk, three squares.',
            marks: [ship1, ship2, { r: 2, c: 4, tone: 'purple', style: 'ring' }],
            strip: { label: 'queue', items: [] },
            board: [
              { label: 'ships', value: '2', tone: 'pink' },
              { label: 'serving', value: '(2, 4)', tone: 'purple' },
            ],
            say: { text: 'ship 2: three squares, counted once', tone: 'green' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
