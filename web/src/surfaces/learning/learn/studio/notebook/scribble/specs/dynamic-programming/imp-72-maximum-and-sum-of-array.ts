import type { GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/imp-72-maximum-and-sum-of-array/stepsPart2';

/* Example: nums = [3, 3, 2], numSlots = 2 → 5. A state "xy" = box 1 holds x tiles, box 2 holds y. */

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

const empty = '';

const spec: ScribbleSpec = {
  itemId: 'imp-72-maximum-and-sum-of-array',
  title: 'How Maximum AND Sum works',
  kicker: 'Three number tiles, two boxes that hold two each, and lamps that must match',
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
        footer: 'First: what does AND mean?',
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
          [empty, empty],
          [empty, empty],
        ],
        frames: [
          {
            hint: 'Tile 3 in box 1: 11 and 01 share only the right lamp → 01 = 1.',
            values: [
              [1, empty],
              [empty, empty],
            ],
            marks: [{ r: 0, c: 0, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 'Tile 3 in box 2: 11 and 10 share only the left lamp → 10 = 2.',
            values: [
              [1, 2],
              [empty, empty],
            ],
            marks: [{ r: 0, c: 1, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 'Tile 2 in box 1: 10 and 01 share no lamp → 0. Ouch.',
            values: [
              [1, 2],
              [0, empty],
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
      id: 'greedy',
      label: 'Best box first?',
      title: 'Give each tile its best box?',
      tone: 'pink',
      body: [
        'Obvious idea: each tile grabs the best box that still has room. Both 3s grab box 2 (+2 each)… and the 2 is stuck with box 1, scoring 0.',
        'If one 3 settles for box 1 (+1), box 2 still has room for the 2 (+2). Total **5** beats **4**.',
      ],
      note: 'Grabbing the best now can ruin a later tile. We have to look ahead.',
      scene: {
        kind: 'cards',
        headline: 'Greedy vs looking ahead',
        cards: [
          {
            title: 'Best box first',
            lines: ['3 → box 2: +2', '3 → box 2: +2', '2 → box 1: +0'],
            value: '4',
            tone: 'red',
            icon: 'box',
          },
          {
            title: 'Look ahead',
            lines: ['3 → box 1: +1', '3 → box 2: +2', '2 → box 2: +2'],
            value: '5',
            tone: 'green',
            icon: 'box',
            wins: true,
          },
        ],
        footer: 'So should we just try every placement?',
      },
    },
    {
      id: 'too-many',
      label: 'Too many placements',
      title: 'Try every placement?',
      tone: 'pink',
      body: [
        'Trying every placement works for 3 tiles. But the problem allows up to 18 tiles and 9 boxes.',
        'With half as many boxes as tiles: 10 tiles fit 5 boxes in 113,400 ways, and 18 tiles fit 9 boxes in about **12.5 trillion** ways.',
      ],
      note: 'Many placements look the same to the tiles still waiting. That is the trick.',
      scene: {
        kind: 'growth',
        headline: 'Ways to place the tiles',
        icon: 'box',
        rows: [
          { left: '3 tiles', right: '6 ways' },
          { left: '10 tiles', right: '113,400 ways' },
          { left: '18 tiles', right: '12.5 trillion' },
        ],
        mood: 'dizzy',
        footer: 'But the boxes only care how full they are…',
      },
    },
    {
      id: 'states',
      label: 'Only fullness matters',
      title: 'Only how full each box is',
      tone: 'orange',
      body: [
        'The tiles still waiting only care **how full each box is**, not which tile went where. Write that as two digits: [[orange|10]] = box 1 has one tile, box 2 has none.',
        'The digits also say which tile is next: 10 has 1 tile placed, so tile #2 goes next. Each arrow places one tile; its number is the AND score.',
      ],
      note: 'Best score from a state = best of (arrow score + best score from where it leads).',
      scene: {
        ...states,
        headline: 'Every state, every move',
        frames: [
          {
            hint: '8 states. Start at 00, finish at 21 or 12 when all three tiles are in.',
            nodes: { '00': 'current', '21': 'done', '12': 'done' },
            tags: { '21': 'end', '12': 'end' },
          },
        ],
      },
    },
    {
      id: 'search',
      label: 'Search with a memo',
      title: 'Search, and remember each state',
      tone: 'green',
      body: [
        'The code tries box 1 first, then box 2, diving deep before coming back. When a state is finished, its best future score goes in a [[purple|memo]].',
        'The tag by a state is its best future score — its memo value (end states score 0). Watch for the moment a state is reached **twice**.',
      ],
      note: 'The stack strip is the dive’s path from 00. Its shaded end is the state the search is in right now.',
      scene: {
        ...states,
        headline: 'Tiles 3, 3, 2 — box 1 first, then box 2',
        frames: [
          {
            hint: 'Start at 00. Tile 1 (a 3) tries box 1 first.',
            nodes: { '00': 'current' },
            strip: { label: 'stack', items: ['00'] },
            board: [{ label: 'next tile', value: '3', tone: 'blue' }],
          },
          {
            hint: 'At 10, tile 2 (a 3) tries box 1 again → 20.',
            nodes: { '00': 'visited', '10': 'current' },
            edges: [{ from: '00', to: '10', tone: 'orange', style: 'bold' }],
            strip: { label: 'stack', items: ['00', '10'] },
            board: [{ label: 'next tile', value: '3', tone: 'blue' }],
          },
          {
            hint: 'At 20, box 1 is full. Tile 3 (the 2) goes in box 2: 2 AND 2 = 2. All placed!',
            nodes: { '00': 'visited', '10': 'visited', '20': 'current', '21': 'done' },
            tags: { '21': '0' },
            edges: [
              { from: '10', to: '20', tone: 'orange', style: 'bold' },
              { from: '20', to: '21', tone: 'orange', style: 'bold' },
            ],
            strip: { label: 'stack', items: ['00', '10', '20', '21'] },
            board: [{ label: 'next tile', value: '2', tone: 'blue' }],
          },
          {
            hint: 'So the best from 20 is 2 + 0 = 2. Write memo[20] = 2.',
            nodes: { '00': 'visited', '10': 'visited', '20': 'done', '21': 'done' },
            tags: { '20': '2', '21': '0' },
            edges: [{ from: '20', to: '21', tone: 'green', style: 'bold' }],
            strip: { label: 'stack', items: ['00', '10', '20'] },
            board: [{ label: 'memo[20]', value: '2', tone: 'purple' }],
          },
          {
            hint: 'Back at 10: box 1 gave 1 + 2 = 3. Now tile 2 tries box 2 → 11.',
            nodes: { '00': 'visited', '10': 'visited', '20': 'done', '11': 'current' },
            tags: { '20': '2', '21': '0' },
            edges: [{ from: '10', to: '11', tone: 'orange', style: 'bold' }],
            strip: { label: 'stack', items: ['00', '10', '11'] },
            board: [{ label: '10 so far', value: '1 + 2 = 3', tone: 'blue' }],
          },
          {
            hint: 'At 11, tile 3 tries box 1: 2 AND 1 = 0. That reaches 21: 0 + 0 = 0.',
            nodes: {
              '00': 'visited',
              '10': 'visited',
              '20': 'done',
              '11': 'current',
              '21': 'done',
            },
            tags: { '20': '2', '21': '0' },
            edges: [{ from: '11', to: '21', tone: 'red', style: 'bold' }],
            strip: { label: 'stack', items: ['00', '10', '11', '21'] },
            board: [{ label: '11 so far', value: '0', tone: 'blue' }],
          },
          {
            hint: 'Then box 2: 2 AND 2 = 2, reaching 12. Best from 11 is 2. memo[11] = 2.',
            nodes: {
              '00': 'visited',
              '10': 'visited',
              '20': 'done',
              '11': 'done',
              '21': 'done',
              '12': 'done',
            },
            tags: { '20': '2', '11': '2', '21': '0', '12': '0' },
            edges: [{ from: '11', to: '12', tone: 'green', style: 'bold' }],
            strip: { label: 'stack', items: ['00', '10', '11', '12'] },
            board: [{ label: 'memo[11]', value: '2', tone: 'purple' }],
          },
          {
            hint: 'Back at 10: box 2 gives 2 + 2 = 4, beating 3. memo[10] = 4.',
            nodes: {
              '00': 'visited',
              '10': 'done',
              '20': 'done',
              '11': 'done',
              '21': 'done',
              '12': 'done',
            },
            tags: { '10': '4', '20': '2', '11': '2', '21': '0', '12': '0' },
            edges: [{ from: '10', to: '11', tone: 'green', style: 'bold' }],
            strip: { label: 'stack', items: ['00', '10'] },
            board: [{ label: 'memo[10]', value: '4', tone: 'purple' }],
          },
          {
            hint: 'Back at 00: box 1 gives 1 + 4 = 5. Now tile 1 tries box 2 → 01.',
            nodes: {
              '00': 'visited',
              '10': 'done',
              '01': 'current',
              '20': 'done',
              '11': 'done',
              '21': 'done',
              '12': 'done',
            },
            tags: { '10': '4', '20': '2', '11': '2', '21': '0', '12': '0' },
            edges: [{ from: '00', to: '01', tone: 'orange', style: 'bold' }],
            strip: { label: 'stack', items: ['00', '01'] },
            board: [{ label: '00 so far', value: '1 + 4 = 5', tone: 'blue' }],
          },
          {
            hint: 'At 01, tile 2 tries box 1 → 11. Already in the memo! Reuse it: 1 + 2 = 3.',
            nodes: {
              '00': 'visited',
              '10': 'done',
              '01': 'current',
              '20': 'done',
              '11': 'frontier',
              '21': 'done',
              '12': 'done',
            },
            tones: { '11': 'purple' },
            tags: { '10': '4', '20': '2', '11': '2', '21': '0', '12': '0' },
            edges: [{ from: '01', to: '11', tone: 'purple', style: 'bold' }],
            strip: { label: 'stack', items: ['00', '01', '11'] },
            board: [{ label: 'memo hit', value: '11 → 2', tone: 'purple' }],
          },
          {
            hint: 'Then box 2 → 02. There box 2 is full, so tile 3 must take box 1: 2 AND 1 = 0.',
            nodes: {
              '00': 'visited',
              '10': 'done',
              '01': 'visited',
              '02': 'current',
              '20': 'done',
              '11': 'done',
              '21': 'done',
              '12': 'done',
            },
            tags: { '10': '4', '20': '2', '11': '2', '02': '0', '21': '0', '12': '0' },
            edges: [
              { from: '01', to: '02', tone: 'orange', style: 'bold' },
              { from: '02', to: '12', tone: 'red', style: 'bold' },
            ],
            strip: { label: 'stack', items: ['00', '01', '02', '12'] },
            board: [{ label: 'memo[02]', value: '0', tone: 'purple' }],
          },
          {
            hint: '01 via box 2 is 2 + 0 = 2, less than 3. memo[01] = 3.',
            nodes: {
              '00': 'visited',
              '10': 'done',
              '01': 'done',
              '02': 'done',
              '20': 'done',
              '11': 'done',
              '21': 'done',
              '12': 'done',
            },
            tags: { '10': '4', '01': '3', '20': '2', '11': '2', '02': '0', '21': '0', '12': '0' },
            edges: [{ from: '01', to: '11', tone: 'green', style: 'bold' }],
            strip: { label: 'stack', items: ['00', '01'] },
            board: [{ label: 'memo[01]', value: '3', tone: 'purple' }],
          },
          {
            hint: 'Back at 00: box 2 gives 2 + 3 = 5 — a tie, not better. memo[00] = 5.',
            nodes: {
              '00': 'current',
              '10': 'done',
              '01': 'done',
              '02': 'done',
              '20': 'done',
              '11': 'done',
              '21': 'done',
              '12': 'done',
            },
            tags: {
              '00': '5',
              '10': '4',
              '01': '3',
              '20': '2',
              '11': '2',
              '02': '0',
              '21': '0',
              '12': '0',
            },
            strip: { label: 'stack', items: ['00'] },
            board: [{ label: 'memo[00]', value: '5', tone: 'pink' }],
            say: { text: 'return 5', tone: 'pink' },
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
        'State 11 is 01 01 in binary, which is 5. Putting a tile in box s adds 1 << (2 · (s − 1)): +1 for box 1, +4 for box 2.',
      ],
      note: 'The state also tells how many tiles are placed, so the memo needs nothing else.',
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
            hint: 'Add a tile to box 2: state + 4 = 9. Box 2 now holds 2 (10). That is state 12.',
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
            hint: 'Reading box 2 back: shift right by 2 and keep 2 bits. 9 >> 2 = 2, and 2 & 3 = 2.',
            marks: [
              { from: 0, to: 1, tone: 'orange', style: 'ring' },
              { from: 2, to: 3, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'occ', value: '(9 >> 2) & 3', tone: 'orange' },
              { label: 'box 2', value: '2 = full', tone: 'red' },
            ],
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
        'memo[00] = [[pink|5]]. One best route: 00 → 10 → 11 → 12, scoring 1 + 2 + 2.',
        'That is: first 3 in box 1, second 3 in box 2, and the 2 in box 2. Box 2 gets the two tiles that love it most.',
      ],
      note: 'Answer: 5. Going 00 → 01 first also ties at 5.',
      scene: {
        ...states,
        headline: 'Best route through the states',
        frames: [
          {
            hint: '3 → box 1 (+1), 3 → box 2 (+2), 2 → box 2 (+2). Total 5.',
            nodes: { '00': 'current', '10': 'done', '11': 'done', '12': 'done' },
            tags: { '00': '5', '10': '4', '11': '2', '12': '0' },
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
    ...stepsPart2,
  ],
};

export default spec;
