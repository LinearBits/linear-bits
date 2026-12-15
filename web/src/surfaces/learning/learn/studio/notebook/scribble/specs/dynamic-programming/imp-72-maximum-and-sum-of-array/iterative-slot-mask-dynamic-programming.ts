import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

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

const states: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '00', x: 6, y: 50 },
    { id: '10', x: 34, y: 26 },
    { id: '01', x: 34, y: 74 },
    { id: '20', x: 62, y: 8 },
    { id: '11', x: 62, y: 50 },
    { id: '02', x: 62, y: 92 },
    { id: '21', x: 92, y: 28 },
    { id: '12', x: 92, y: 72 },
  ],
  edges: [
    { from: '00', to: '10', weight: 1 },
    { from: '00', to: '01', weight: 2 },
    { from: '10', to: '20', weight: 1 },
    { from: '10', to: '11', weight: 2 },
    { from: '01', to: '11', weight: 1 },
    { from: '01', to: '02', weight: 2 },
    { from: '20', to: '21', weight: 2 },
    { from: '11', to: '21', weight: 0 },
    { from: '11', to: '12', weight: 2 },
    { from: '02', to: '12', weight: 0 },
  ],
};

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
    {
      id: 'tile-2',
      label: 'Tile 2',
      title: 'Tile 2: two roads into 11',
      tone: 'purple',
      body: [
        'Tile 2 (another 3) goes into every box with room, from **both** states of the layer. Two different moves land on state [[purple|11]].',
        'The code keeps a score only if the state is new or the score is **bigger**.',
      ],
      note: 'A Go map has no fixed order, so 01 might go first. The scores kept come out the same.',
      scene: {
        ...states,
        headline: 'Tile 2 is a 3',
        frames: [
          {
            hint: 'From 10 (score 1), box 1 → 20: 1 + 1 = 2.',
            nodes: { '00': 'dim', '10': 'current', '01': 'visited', '20': 'frontier' },
            tags: { '10': '1', '01': '2', '20': '2' },
            edges: [{ from: '10', to: '20', tone: 'orange', style: 'bold' }],
            strip: { label: 'current', items: ['10', '01'] },
            board: [{ label: 'next[20]', value: '1 + 1 = 2', tone: 'green' }],
          },
          {
            hint: 'From 10, box 2 → 11: 1 + 2 = 3.',
            nodes: {
              '00': 'dim',
              '10': 'current',
              '01': 'visited',
              '20': 'frontier',
              '11': 'frontier',
            },
            tags: { '10': '1', '01': '2', '20': '2', '11': '3' },
            edges: [{ from: '10', to: '11', tone: 'orange', style: 'bold' }],
            strip: { label: 'current', items: ['10', '01'] },
            board: [{ label: 'next[11]', value: '1 + 2 = 3', tone: 'green' }],
          },
          {
            hint: 'From 01 (score 2), box 1 → 11 again: 2 + 1 = 3. Not bigger than 3 — keep 3.',
            nodes: {
              '00': 'dim',
              '10': 'visited',
              '01': 'current',
              '20': 'frontier',
              '11': 'frontier',
            },
            tones: { '11': 'purple' },
            tags: { '10': '1', '01': '2', '20': '2', '11': '3' },
            edges: [{ from: '01', to: '11', tone: 'purple', style: 'bold' }],
            strip: { label: 'current', items: ['10', '01'] },
            board: [
              { label: 'try 11', value: '2 + 1 = 3', tone: 'purple' },
              { label: 'keep', value: '3 (a tie)', tone: 'purple' },
            ],
          },
          {
            hint: 'From 01, box 2 → 02: 2 + 2 = 4.',
            nodes: {
              '00': 'dim',
              '10': 'visited',
              '01': 'current',
              '20': 'frontier',
              '11': 'frontier',
              '02': 'frontier',
            },
            tags: { '10': '1', '01': '2', '20': '2', '11': '3', '02': '4' },
            edges: [{ from: '01', to: '02', tone: 'orange', style: 'bold' }],
            strip: { label: 'current', items: ['10', '01'] },
            board: [{ label: 'next[02]', value: '2 + 2 = 4', tone: 'green' }],
          },
          {
            hint: 'Tile 2 is placed. The new current layer: 20 scores 2, 11 scores 3, 02 scores 4.',
            nodes: {
              '00': 'dim',
              '10': 'dim',
              '01': 'dim',
              '20': 'visited',
              '11': 'visited',
              '02': 'visited',
            },
            tags: { '20': '2', '11': '3', '02': '4' },
            strip: { label: 'current', items: ['20', '11', '02'] },
            say: { text: 'current = next', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'tile-3',
      label: 'Tile 3',
      title: 'Tile 3: full boxes and better scores',
      tone: 'green',
      body: [
        'The last tile is the [[blue|2]]: it scores 0 in box 1 and 2 in box 2. Now some boxes are [[red|full]], and two moves land on states that already have a score.',
      ],
      note: 'When all tiles are in, the answer is the biggest score in the last layer.',
      scene: {
        ...states,
        headline: 'Tile 3 is a 2',
        frames: [
          {
            hint: 'From 20 (score 2): box 1 is full — skip. Box 2 → 21: 2 AND 2 = 2, so 2 + 2 = 4.',
            nodes: {
              '00': 'dim',
              '10': 'dim',
              '01': 'dim',
              '20': 'current',
              '11': 'visited',
              '02': 'visited',
              '21': 'frontier',
            },
            tags: { '20': '2', '11': '3', '02': '4', '21': '4' },
            edges: [{ from: '20', to: '21', tone: 'orange', style: 'bold' }],
            strip: { label: 'current', items: ['20', '11', '02'] },
            board: [
              { label: 'box 1', value: 'full: skip', tone: 'red' },
              { label: 'next[21]', value: '2 + 2 = 4', tone: 'green' },
            ],
          },
          {
            hint: 'From 11 (score 3), box 1 → 21: 2 AND 1 = 0, so 3 + 0 = 3. Less than 4 — keep 4.',
            nodes: {
              '00': 'dim',
              '10': 'dim',
              '01': 'dim',
              '20': 'visited',
              '11': 'current',
              '02': 'visited',
              '21': 'frontier',
            },
            tags: { '20': '2', '11': '3', '02': '4', '21': '4' },
            edges: [{ from: '11', to: '21', tone: 'red', style: 'bold' }],
            strip: { label: 'current', items: ['20', '11', '02'] },
            board: [
              { label: 'try 21', value: '3 + 0 = 3', tone: 'red' },
              { label: 'keep', value: '4', tone: 'green' },
            ],
          },
          {
            hint: 'From 11, box 2 → 12: 3 + 2 = 5.',
            nodes: {
              '00': 'dim',
              '10': 'dim',
              '01': 'dim',
              '20': 'visited',
              '11': 'current',
              '02': 'visited',
              '21': 'frontier',
              '12': 'frontier',
            },
            tags: { '20': '2', '11': '3', '02': '4', '21': '4', '12': '5' },
            edges: [{ from: '11', to: '12', tone: 'orange', style: 'bold' }],
            strip: { label: 'current', items: ['20', '11', '02'] },
            board: [{ label: 'next[12]', value: '3 + 2 = 5', tone: 'green' }],
          },
          {
            hint: 'From 02 (score 4), box 1 → 12: 4 + 0 = 4. Less than 5 — keep 5. Box 2 is full — skip.',
            nodes: {
              '00': 'dim',
              '10': 'dim',
              '01': 'dim',
              '20': 'visited',
              '11': 'visited',
              '02': 'current',
              '21': 'frontier',
              '12': 'frontier',
            },
            tags: { '20': '2', '11': '3', '02': '4', '21': '4', '12': '5' },
            edges: [{ from: '02', to: '12', tone: 'red', style: 'bold' }],
            strip: { label: 'current', items: ['20', '11', '02'] },
            board: [
              { label: 'try 12', value: '4 + 0 = 4', tone: 'red' },
              { label: 'keep', value: '5', tone: 'green' },
              { label: 'box 2', value: 'full: skip', tone: 'red' },
            ],
          },
          {
            hint: 'All three tiles are in. The last layer: 21 scores 4, 12 scores 5. The best is 5.',
            nodes: {
              '00': 'dim',
              '10': 'dim',
              '01': 'dim',
              '20': 'dim',
              '11': 'dim',
              '02': 'dim',
              '21': 'done',
              '12': 'done',
            },
            tones: { '12': 'pink' },
            tags: { '21': '4', '12': '5' },
            strip: { label: 'current', items: ['21', '12'] },
            board: [{ label: 'best', value: '5', tone: 'pink' }],
            say: { text: 'return 5', tone: 'pink' },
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
        'The best score is [[pink|5]]. Follow where 12’s score came from: 11 (3) + 2, and 11’s 3 came from 10 (1) + 2, and 10’s 1 from 00 + 1.',
        'That is: first 3 in box 1, second 3 in box 2, and the 2 in box 2.',
      ],
      note: 'Answer: 5. The code keeps only scores, not routes — we traced this one back by hand.',
      scene: {
        ...states,
        headline: 'Best route through the layers',
        frames: [
          {
            hint: '3 → box 1 (+1), 3 → box 2 (+2), 2 → box 2 (+2). Total 5.',
            nodes: { '00': 'done', '10': 'done', '11': 'done', '12': 'current' },
            tags: { '00': '0', '10': '1', '11': '3', '12': '5' },
            edges: [
              { from: '00', to: '10', tone: 'pink', style: 'bold' },
              { from: '10', to: '11', tone: 'pink', style: 'bold' },
              { from: '11', to: '12', tone: 'pink', style: 'bold' },
            ],
            board: [{ label: 'answer', value: '1 + 2 + 2 = 5', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'current and next are the two layers. For each tile, every state in current tries every box, and next keeps the best score per state.',
      ],
      note: 'With 9 boxes there are at most 3⁹ = 19,683 states in a layer.',
      scene: {
        kind: 'code',
        code: 'func maximumANDSum(nums []int, numSlots int) int {\n\tcurrent := map[int]int{0: 0}\n\tfor _, value := range nums {\n\t\tnext := make(map[int]int)\n\t\tfor state, score := range current {\n\t\t\tfor slot := 1; slot <= numSlots; slot++ {\n\t\t\t\tshift := 2 * (slot - 1)\n\t\t\t\tif (state>>shift)&3 == 2 {\n\t\t\t\t\tcontinue\n\t\t\t\t}\n\t\t\t\tnextState := state + (1 << shift)\n\t\t\t\tcandidate := score + (value & slot)\n\t\t\t\tif existing, ok := next[nextState]; !ok || candidate > existing {\n\t\t\t\t\tnext[nextState] = candidate\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t\tcurrent = next\n\t}\n\tbest := 0\n\tfor _, score := range current {\n\t\tif score > best {\n\t\t\tbest = score\n\t\t}\n\t}\n\treturn best\n}\n',
        notes: [
          {
            match: 'current := map[int]int{0: 0}',
            note: 'layer 0: empty boxes, score 0',
            tone: 'purple',
            role: 'setup',
            why: 'Bottom-up builds layer by layer from "nothing placed", instead of the reference’s recursion asking from the top.',
          },
          {
            match: 'for _, value := range nums',
            note: 'place the tiles one at a time',
            tone: 'blue',
            role: 'loop',
            why: 'After k tiles every state in the layer has exactly k tiles placed, so layers never mix.',
          },
          {
            match: 'next := make(map[int]int)',
            note: 'the next layer starts empty',
            tone: 'teal',
            role: 'setup',
            why: 'Only states one more tile can reach go in it; old states are dropped.',
          },
          {
            match: 'for state, score := range current',
            note: 'every state in this layer…',
            tone: 'purple',
            role: 'loop',
            why: 'Each way of filling the boxes so far might lead to the best end, so all are extended.',
          },
          {
            match: 'for slot := 1; slot <= numSlots; slot++',
            note: '…tries every box',
            tone: 'orange',
            role: 'loop',
            why: 'The tile could go in any box that still has room.',
          },
          {
            match: 'shift := 2 * (slot - 1)',
            note: 'where this box’s 2 bits sit',
            tone: 'purple',
            role: 'setup',
            why: 'Each box holds 0, 1 or 2 tiles, so it gets two bits of the state number.',
          },
          {
            match: 'if (state>>shift)&3 == 2',
            note: 'box full: skip it',
            tone: 'red',
            role: 'guard',
            why: 'A box takes at most two tiles — state 20 can’t put tile 3 in box 1.',
          },
          {
            match: 'continue',
            note: 'try the next box',
            tone: 'red',
            role: 'guard',
            why: 'No move is possible into a full box.',
          },
          {
            match: 'nextState := state + (1 << shift)',
            note: 'one more tile in this box',
            tone: 'orange',
            role: 'setup',
            why: 'Adding 1 at the box’s bit position bumps its count from 0 to 1, or 1 to 2.',
          },
          {
            match: 'candidate := score + (value & slot)',
            note: 'score so far + this AND score',
            tone: 'blue',
            role: 'setup',
            why: 'Tile 3 in box 2 earns 3 AND 2 = 2 on top of the score that reached this state.',
          },
          {
            match: 'if existing, ok := next[nextState]; !ok || candidate > existing',
            note: 'new state, or bigger score? keep it',
            tone: 'green',
            role: 'compare',
            why: 'Two paths reach 11 (score 3 both ways); only the best score per state matters for what follows.',
          },
          {
            match: 'next[nextState] = candidate',
            note: 'write the better score',
            tone: 'green',
            role: 'store',
            why: 'The next layer remembers the best way to reach each fill pattern.',
          },
          {
            match: 'current = next',
            note: 'the next layer becomes current',
            tone: 'teal',
            role: 'update',
            why: 'Only two layers live at once, so memory is the number of states in one layer.',
          },
          {
            match: 'best := 0',
            note: 'best final score so far',
            tone: 'pink',
            role: 'setup',
            why: 'Scores are never negative, so 0 is a safe start.',
          },
          {
            match: 'for _, score := range current',
            note: 'best score once all tiles are in',
            tone: 'pink',
            role: 'loop',
            why: 'Every state in the last layer has all tiles placed; any of them might hold the best.',
          },
          {
            match: 'if score > best',
            note: 'a bigger final score?',
            tone: 'pink',
            role: 'compare',
            why: 'Compare 21 → 4 and 12 → 5.',
          },
          {
            match: 'best = score',
            note: 'keep it',
            tone: 'pink',
            role: 'update',
            why: 'State 12 wins with [[pink|5]].',
          },
          {
            match: 'return best',
            note: 'the best score with every tile in',
            tone: 'pink',
            role: 'result',
            why: 'Only states holding all three tiles are left; 21 scores 4 and 12 scores 5, so the answer is [[pink|5]].',
          },
        ],
        cost: {
          time: 'each tile × each state × each box → O(N · S · 3^S)',
          space: 'two layers of states → O(3^S)',
        },
      },
    },
  ],
};

export default spec;
