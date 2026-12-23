import type { ScribbleSpec } from '../../../spec/scribbleSpec';
import {
  states,
  stepsPart2,
} from '../_parts/imp-72-maximum-and-sum-of-array/iterative-slot-mask-dynamic-programmingPart2';

/*
 * Example (same as the reference): nums = [3, 3, 2], numSlots = 2 → 5.
 * A state "xy" = box 1 holds x tiles, box 2 holds y. Each layer keeps the best score so far.
 *   start {00: 0}
 *   tile 1 (3): 00 → 10 = 0 + 1 = 1, 00 → 01 = 0 + 2 = 2            → {10: 1, 01: 2}
 *   tile 2 (3): 10 → 20 = 2, 10 → 11 = 3, 01 → 11 = 3 (tie, keep 3), 01 → 02 = 4
 *                                                                    → {20: 2, 11: 3, 02: 4}
 *   tile 3 (2): 20 box 1 full; 20 → 21 = 4; 11 → 21 = 3 (keep 4); 11 → 12 = 5;
 *               02 → 12 = 4 (keep 5); 02 box 2 full                 → {21: 4, 12: 5}
 *   best = 5.
 * Go walks a map in no fixed order; drawn here in state order (as the instrumented run did).
 * Any order keeps the same best score per state.
 */

const e = '';

const spec: ScribbleSpec = {
  itemId: 'imp-72-maximum-and-sum-of-array',
  solution: {
    approachId: 'iterative-slot-mask-dynamic-programming',
    label: 'Iterative slot-mask dynamic programming',
    file: 'variants/iterative-slot-mask.go',
  },
  title: 'Maximum AND Sum, tile by tile',
  kicker: 'Place one tile at a time in every box it fits, and keep each state’s best score',
  steps: [
    {
      id: 'story',
      label: 'Tiles and boxes',
      title: 'Tiles into boxes',
      tone: 'teal',
      body: [
        'You have three number tiles — [[blue|3, 3, 2]] — and two boxes numbered [[orange|1]] and [[orange|2]]. Each box holds at most **two** tiles.',
        'Every tile must go in a box, and a tile scores **tile AND box**. Place them all to score as much as possible.',
      ],
      note: '2 boxes × 2 spaces = 4 spaces for 3 tiles, so one space stays empty.',
      scene: {
        kind: 'story',
        headline: 'Place every tile, score the most',
        props: [
          { icon: 'puzzle', label: 'Tiles', sub: '3, 3, 2', tone: 'blue' },
          { icon: 'box', label: 'Boxes 1, 2', sub: 'two tiles each', tone: 'orange', badge: '×2' },
          { icon: 'trophy', label: 'Best score', sub: 'sum of AND scores', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'into', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: place the tiles one at a time, keeping each best.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Dive with a memo, or go tile by tile?',
      tone: 'pink',
      body: [
        'The main way dives deep from the empty boxes, trying box 1 before box 2, and remembers each state’s best **future** score in a memo.',
        'This way goes [[green|tile by tile]]: put tile 1 in every box it fits, then tile 2 into every result, and so on. For each state it keeps the best score **so far** — and only two layers at a time.',
      ],
      note: 'No recursion, only two layers kept. N·S·3^S is a safe bound: each state sits in one layer, so all layers hold ≤ 3^S.',
      scene: {
        kind: 'cards',
        headline: 'Two ways through the same states',
        cards: [
          {
            title: 'Dive + memo',
            lines: ['dive deep from 00', 'try box 1, then box 2', 'memo: best future score'],
            value: 'O(S·3^S)',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Tile by tile',
            lines: ['place tile 1 every way', 'then tile 2, then tile 3', 'keep best score so far'],
            value: 'O(N·S·3^S)',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
        footer: 'S = boxes, N = tiles. Here we go tile by tile.',
      },
    },
    {
      id: 'and',
      label: 'What AND means',
      title: 'AND: lamps lit in both',
      tone: 'purple',
      body: [
        'Write a number in binary and it becomes a row of lamps: 3 is [[purple|11]] (both lit), 2 is [[purple|10]], 1 is [[purple|01]].',
        'AND keeps only the lamps lit in **both** numbers. Here is the score table for our tiles and boxes.',
      ],
      note: 'A tile scores nothing in a box whose lamps it doesn’t share.',
      scene: {
        kind: 'grid',
        headline: 'Score = tile AND box',
        rowLabels: ['3=11', '2=10'],
        colLabels: ['1=01', '2=10'],
        cells: [
          [e, e],
          [e, e],
        ],
        frames: [
          {
            hint: 'Tile 3 in box 1: 11 and 01 share only the right lamp → 01 = 1.',
            values: [
              [1, e],
              [e, e],
            ],
            marks: [{ r: 0, c: 0, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 'Tile 3 in box 2: 11 and 10 share only the left lamp → 10 = 2.',
            values: [
              [1, 2],
              [e, e],
            ],
            marks: [{ r: 0, c: 1, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 'Tile 2 in box 1: 10 and 01 share no lamp → 0. Ouch.',
            values: [
              [1, 2],
              [0, e],
            ],
            marks: [{ r: 1, c: 0, tone: 'red', style: 'fill' }],
          },
          {
            hint: 'Tile 2 in box 2: same lamps → 10 = 2.',
            values: [
              [1, 2],
              [0, 2],
            ],
            marks: [{ r: 1, c: 1, tone: 'purple', style: 'fill' }],
            say: { text: 'Box 2 is great for everyone — but it holds only two', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'layers',
      label: 'Layers of states',
      title: 'Only how full each box is',
      tone: 'orange',
      body: [
        'Waiting tiles only care **how full each box is**. Write that as two digits: [[orange|10]] = box 1 has one tile, box 2 none. The digits add up to the number of tiles placed.',
        'So the states fall into [[purple|layers]], and placing a tile always moves one layer right. Each arrow’s number is that move’s AND score.',
      ],
      note: 'Layer by layer, we only ever need two layers: the current one and the next one.',
      scene: {
        ...states,
        headline: 'States in layers: 0, 1, 2, 3 tiles placed',
        frames: [
          {
            hint: '00 has 0 tiles in. 10 and 01 have 1. 20, 11 and 02 have 2. 21 and 12 have all 3.',
            nodes: { '00': 'current', '21': 'done', '12': 'done' },
            tags: {
              '00': '0 in',
              '10': '1 in',
              '01': '1 in',
              '20': '2 in',
              '11': '2 in',
              '02': '2 in',
              '21': '3 in',
              '12': '3 in',
            },
          },
          {
            hint: 'Tile 1 moves 00 into the next layer: 10 or 01. Then 00 can be forgotten.',
            nodes: { '00': 'current', '10': 'frontier', '01': 'frontier' },
            edges: [
              { from: '00', to: '10', tone: 'orange', style: 'bold' },
              { from: '00', to: '01', tone: 'orange', style: 'bold' },
            ],
            board: [
              { label: 'current', value: '00', tone: 'purple' },
              { label: 'next', value: '10, 01', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'packing',
      label: 'Pack the state',
      title: 'Two bits per box',
      tone: 'purple',
      body: [
        'The code squeezes the box counts into **one number**, 2 bits per box: box 1 in the lowest two bits, box 2 in the next two.',
        'State 11 is 01 01 in binary, which is 5. A tile in box s adds 1 << shift, where shift = 2 · (s − 1): +1 for box 1, +4 for box 2.',
      ],
      note: 'The map’s keys are these numbers: state 00 is 0, 10 is 1, 01 is 4, 11 is 5…',
      scene: {
        kind: 'array',
        headline: 'box 2 bits | box 1 bits',
        showIndex: false,
        rows: [{ label: 'state', values: [0, 1, 0, 1] }],
        frames: [
          {
            hint: 'State 11: box 2 holds 1 (01), box 1 holds 1 (01). 0101 in binary = 5.',
            marks: [
              { from: 0, to: 1, tone: 'orange', style: 'bracket' },
              { from: 2, to: 3, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'box 2', value: '1', tone: 'orange' },
              { label: 'box 1', value: '1', tone: 'blue' },
              { label: 'state', value: '5', tone: 'purple' },
            ],
          },
          {
            hint: 'Tile into box 2: shift = 2, so state + (1 << 2) = 5 + 4 = 9. That is state 12.',
            values: [[1, 0, 0, 1]],
            marks: [
              { from: 0, to: 1, tone: 'orange', style: 'bracket' },
              { from: 0, to: 1, tone: 'orange', style: 'fill' },
              { from: 2, to: 3, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'box 2', value: '2', tone: 'orange' },
              { label: 'box 1', value: '1', tone: 'blue' },
              { label: 'state', value: '5 + 4 = 9', tone: 'purple' },
            ],
          },
          {
            hint: 'Is box 2 full? Shift right by 2 and keep 2 bits: (9 >> 2) & 3 = 2. Yes — skip it.',
            marks: [
              { from: 0, to: 1, tone: 'orange', style: 'ring' },
              { from: 2, to: 3, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'box 2', value: '(9 >> 2) & 3', tone: 'orange' },
              { label: 'holds', value: '2 = full', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'tile-1',
      label: 'Tile 1',
      title: 'Tile 1: from the empty boxes',
      tone: 'green',
      body: [
        'The current layer starts as just [[purple|00]] with score 0. Tile 1 (a 3) tries every box with room, and each result goes into the [[green|next]] layer with its score.',
      ],
      note: 'The tag by a state is its best score so far: AND scores of the tiles already placed.',
      scene: {
        ...states,
        headline: 'Tile 1 is a 3',
        frames: [
          {
            hint: 'Start: the current layer holds only 00, with score 0.',
            nodes: { '00': 'current' },
            tags: { '00': '0' },
            strip: { label: 'current', items: ['00'] },
          },
          {
            hint: 'From 00, box 1 → 10. 3 AND 1 = 1, so 10 scores 0 + 1 = 1.',
            nodes: { '00': 'current', '10': 'frontier' },
            tags: { '00': '0', '10': '1' },
            edges: [{ from: '00', to: '10', tone: 'orange', style: 'bold' }],
            strip: { label: 'current', items: ['00'] },
            board: [{ label: 'next[10]', value: '0 + 1 = 1', tone: 'green' }],
          },
          {
            hint: 'From 00, box 2 → 01. 3 AND 2 = 2, so 01 scores 0 + 2 = 2.',
            nodes: { '00': 'current', '10': 'frontier', '01': 'frontier' },
            tags: { '00': '0', '10': '1', '01': '2' },
            edges: [{ from: '00', to: '01', tone: 'orange', style: 'bold' }],
            strip: { label: 'current', items: ['00'] },
            board: [{ label: 'next[01]', value: '0 + 2 = 2', tone: 'green' }],
          },
          {
            hint: 'Tile 1 is placed. The next layer becomes current: 10 scores 1, 01 scores 2.',
            nodes: { '00': 'dim', '10': 'visited', '01': 'visited' },
            tags: { '10': '1', '01': '2' },
            strip: { label: 'current', items: ['10', '01'] },
            say: { text: 'current = next', tone: 'purple' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
