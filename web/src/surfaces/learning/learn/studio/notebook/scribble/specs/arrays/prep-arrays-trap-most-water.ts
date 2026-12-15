import type { ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: height = [3, 8, 6, 9, 4, 7, 2] → 28 (boards 1 and 5: width 4 × height 7). */

const boards = [3, 8, 6, 9, 4, 7, 2];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-trap-most-water',
  title: 'How Trap Most Water works',
  kicker: 'Seven boards on a beach, one paddling pool, and two walls walking inward',
  steps: [
    {
      id: 'story',
      label: 'The beach pool',
      title: 'Build the biggest pool',
      tone: 'teal',
      body: [
        'Seven wooden boards stand in a row on the beach, with heights 3, 8, 6, 9, 4, 7, 2. Pick **two** of them to be the walls of a paddling pool.',
        'Water fills up to the top of the [[blue|shorter wall]] — any higher and it spills. Which two walls hold the [[pink|most water]]?',
      ],
      note: 'The boards in between don’t get in the way: only the two walls matter.',
      scene: {
        kind: 'story',
        headline: 'Which two boards hold the most water?',
        props: [
          { icon: 'chart', label: 'Seven boards', sub: '3 8 6 9 4 7 2', tone: 'orange' },
          { icon: 'water', label: 'Pick two walls', sub: 'water in between', tone: 'blue' },
          { icon: 'trophy', label: 'Most water', sub: 'which pair?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Water spills over the shorter wall.',
      },
    },
    {
      id: 'formula',
      label: 'Width × height',
      title: 'Water = width × shorter wall',
      tone: 'blue',
      body: [
        'A pool’s water is its [[teal|width]] (how many steps apart the walls are) times its height — and the height is the [[blue|shorter wall]].',
        'So a wide pool with a short wall can lose to a narrow pool with two tall walls. You need both.',
      ],
      note: 'water = (r − l) × min(height[l], height[r])',
      scene: {
        kind: 'array',
        headline: 'Wide but short, or tall but narrow?',
        display: 'bars',
        rows: [{ values: boards }],
        frames: [
          {
            hint: 'Boards 0 and 6: 6 steps wide, but the shorter wall is only 2. Water: 6 × 2 = 12.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 6, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 6, tone: 'teal', style: 'fill', level: 2 },
              { from: 6, tone: 'blue', style: 'ring' },
            ],
            board: [{ label: 'water', value: '6 × 2 = 12', tone: 'teal' }],
          },
          {
            hint: 'Boards 1 and 3: walls 8 and 9, but only 2 steps apart. Water: 2 × 8 = 16.',
            pointers: [
              { at: 1, label: 'l', tone: 'blue' },
              { at: 3, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 1, to: 3, tone: 'teal', style: 'fill', level: 8 },
              { from: 1, tone: 'blue', style: 'ring' },
            ],
            board: [{ label: 'water', value: '2 × 8 = 16', tone: 'teal' }],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to search',
      title: 'Every pair, or walk inward?',
      tone: 'pink',
      body: [
        'The obvious way: try every pair of boards. 7 boards make 21 pairs; 10,000 boards make about 50 million.',
        'The smart way: start with the [[teal|widest pool]] — the two end boards — and walk the walls inward, one step at a time.',
      ],
      note: 'The trick is knowing which wall to move. That is the next step.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the best pool',
        cards: [
          {
            title: 'Every pair',
            lines: ['try all 21 pools', '10,000 boards → 50 million', 'most pools are hopeless'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Walk inward',
            lines: ['start at both ends', 'move one wall each step', 'at most 6 steps here'],
            value: '1 pass',
            tone: 'green',
            icon: 'water',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'shorter-moves',
      label: 'Move the short wall',
      title: 'Always move the shorter wall',
      tone: 'orange',
      body: [
        'Walls 3 and 7, five steps apart, hold 5 × 3 = 15. Could the 3 do better with a different partner? Every other partner is **closer**, and the water still can’t rise above 3.',
        'So the 3 has already had its best pool. Retire it and move [[blue|that wall]] inward. Moving the taller wall could never help.',
      ],
      note: 'The shorter wall is the limit. Keeping it only makes pools narrower.',
      scene: {
        kind: 'array',
        headline: 'The 3 can never beat 15',
        display: 'bars',
        rows: [{ values: boards }],
        frames: [
          {
            hint: 'Walls 3 and 7: width 5 × shorter wall 3 = 15.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 5, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 5, tone: 'teal', style: 'fill', level: 3 },
              { from: 0, tone: 'blue', style: 'ring' },
            ],
            board: [{ label: 'water', value: '5 × 3 = 15', tone: 'teal' }],
          },
          {
            hint: 'Any other partner for the 3 is narrower and still 3 high at most. Retire the 3.',
            pointers: [
              { at: 1, label: 'l', tone: 'blue' },
              { at: 5, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'red', style: 'cross' },
              { from: 1, to: 5, tone: 'teal', style: 'bracket' },
            ],
            hops: [{ from: 0, to: 1, tone: 'blue', label: 'move in' }],
            say: { text: 'shorter wall moves in', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the walls in',
      title: 'Walk the walls towards each other',
      tone: 'green',
      body: [
        'Measure the pool, keep the [[pink|best]], then move the shorter wall one step in. Stop when the two walls meet.',
        'Watch the tallest board, the 9 — it never ends up in the winning pool.',
      ],
      note: 'When both walls are the same height, the code moves the right one.',
      scene: {
        kind: 'array',
        headline: 'Shorter wall steps inward',
        display: 'bars',
        rows: [{ values: boards }],
        frames: [
          {
            hint: 'Ends 3 and 2: width 6 × 2 = 12. Best: 12. The right wall (2) is shorter → it moves.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 6, label: 'r', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 6, tone: 'teal', style: 'fill', level: 2 }],
            hops: [{ from: 6, to: 5, tone: 'orange' }],
            board: [
              { label: 'water', value: '6 × 2 = 12', tone: 'teal' },
              { label: 'best', value: '12', tone: 'pink' },
            ],
          },
          {
            hint: 'Walls 3 and 7: 5 × 3 = 15. New best! The left wall (3) is shorter → it moves.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 5, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 5, tone: 'teal', style: 'fill', level: 3 },
              { from: 6, tone: 'faint', style: 'cross' },
            ],
            hops: [{ from: 0, to: 1, tone: 'blue' }],
            board: [
              { label: 'water', value: '5 × 3 = 15', tone: 'teal' },
              { label: 'best', value: '15', tone: 'pink' },
            ],
          },
          {
            hint: 'Walls 8 and 7: 4 × 7 = 28. New best! The right wall (7) is shorter → it moves.',
            pointers: [
              { at: 1, label: 'l', tone: 'blue' },
              { at: 5, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 1, to: 5, tone: 'teal', style: 'fill', level: 7 },
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 6, tone: 'faint', style: 'cross' },
            ],
            hops: [{ from: 5, to: 4, tone: 'orange' }],
            board: [
              { label: 'water', value: '4 × 7 = 28', tone: 'teal' },
              { label: 'best', value: '28', tone: 'pink' },
            ],
          },
          {
            hint: 'Walls 8 and 4: 3 × 4 = 12. Not better. The right wall (4) is shorter → it moves.',
            pointers: [
              { at: 1, label: 'l', tone: 'blue' },
              { at: 4, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 1, to: 4, tone: 'teal', style: 'fill', level: 4 },
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 5, to: 6, tone: 'faint', style: 'cross' },
            ],
            hops: [{ from: 4, to: 3, tone: 'orange' }],
            board: [
              { label: 'water', value: '3 × 4 = 12', tone: 'teal' },
              { label: 'best', value: '28', tone: 'pink' },
            ],
          },
          {
            hint: 'Walls 8 and 9: 2 × 8 = 16. Not better. The left wall (8) is shorter → it moves.',
            pointers: [
              { at: 1, label: 'l', tone: 'blue' },
              { at: 3, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 1, to: 3, tone: 'teal', style: 'fill', level: 8 },
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 4, to: 6, tone: 'faint', style: 'cross' },
            ],
            hops: [{ from: 1, to: 2, tone: 'blue' }],
            board: [
              { label: 'water', value: '2 × 8 = 16', tone: 'teal' },
              { label: 'best', value: '28', tone: 'pink' },
            ],
          },
          {
            hint: 'Walls 6 and 9: 1 × 6 = 6. The left wall moves — onto the 9. The walls meet: stop.',
            pointers: [
              { at: 2, label: 'l', tone: 'blue' },
              { at: 3, label: 'r', tone: 'orange' },
            ],
            marks: [
              { from: 2, to: 3, tone: 'teal', style: 'fill', level: 6 },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 4, to: 6, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'water', value: '1 × 6 = 6', tone: 'teal' },
              { label: 'best', value: '28', tone: 'pink' },
            ],
            say: { text: 'walls met: return 28', tone: 'pink' },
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
        'The best pool uses the boards of height [[pink|8 and 7]], four steps apart: 4 × 7 = **28**.',
        'Six pools measured instead of 21. And the tallest board, the 9, isn’t even in the winner — a tall wall is no use next to a close, short partner.',
      ],
      note: 'Answer: 28.',
      scene: {
        kind: 'array',
        headline: 'Walls 8 and 7, four steps apart',
        display: 'bars',
        rows: [{ values: boards }],
        frames: [
          {
            hint: 'Boards 1 and 5: width 4 × shorter wall 7 = 28.',
            marks: [{ from: 1, to: 5, tone: 'pink', style: 'fill', level: 7 }],
            board: [
              { label: 'water', value: '4 × 7 = 28', tone: 'teal' },
              { label: 'answer', value: '28', tone: 'pink' },
            ],
            say: { text: 'the most water ✓', tone: 'green' },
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
        'l and r are the two walls. Each turn: measure, keep the best, move the shorter wall in.',
      ],
      note: 'Every turn retires one board for good, so the loop runs at most n − 1 times.',
      scene: {
        kind: 'code',
        code: 'func trapMostWater(height []int) int {\n\tl, r := 0, len(height)-1\n\tbest := 0\n\tfor l < r {\n\t\tw := r - l\n\t\th := height[l]\n\t\tif height[r] < h {\n\t\t\th = height[r]\n\t\t}\n\t\tif w*h > best {\n\t\t\tbest = w * h\n\t\t}\n\t\tif height[l] < height[r] {\n\t\t\tl++\n\t\t} else {\n\t\t\tr--\n\t\t}\n\t}\n\treturn best\n}\n',
        notes: [
          {
            match: 'l, r := 0',
            note: 'walls start at both ends',
            tone: 'teal',
            role: 'setup',
            why: 'The widest pool comes first; every later pool is narrower.',
          },
          {
            match: 'best := 0',
            note: 'the record pool',
            tone: 'pink',
            role: 'setup',
            why: 'No pool measured yet.',
          },
          {
            match: 'for l < r',
            note: 'until the walls meet',
            tone: 'teal',
            role: 'loop',
            why: 'Each step retires one board, so at most n − 1 pools are measured — six here, not 21.',
          },
          {
            match: 'w := r - l',
            note: 'width of the pool',
            tone: 'teal',
            role: 'setup',
            why: 'How many steps apart the two walls stand.',
          },
          {
            match: 'h := height[l]',
            note: 'height = the shorter of the two walls',
            tone: 'blue',
            role: 'setup',
            why: 'Water spills over the shorter wall, so start with the left and check the right.',
          },
          {
            match: 'if height[r] < h',
            note: 'right wall shorter?',
            tone: 'blue',
            role: 'compare',
            why: 'Then the right wall caps the water instead.',
          },
          {
            match: 'h = height[r]',
            note: 'the right wall caps it',
            tone: 'blue',
            role: 'update',
            why: 'The first pool, 3 and 2, is capped at 2.',
          },
          {
            match: 'if w*h > best',
            note: 'more water than the record?',
            tone: 'pink',
            role: 'compare',
            why: 'Every pool measured is a candidate.',
          },
          {
            match: 'best = w * h',
            note: 'new record',
            tone: 'pink',
            role: 'update',
            why: 'Boards 8 and 7, four apart: 28.',
          },
          {
            match: 'if height[l] < height[r]',
            note: 'left wall shorter? retire it',
            tone: 'blue',
            role: 'compare',
            why: 'Any other partner is closer and still capped by the short wall, so it has had its best pool.',
          },
          {
            match: 'l++',
            note: 'left wall steps in',
            tone: 'blue',
            role: 'move',
            why: 'The 3 retires after the 15 pool.',
          },
          {
            match: 'r--',
            note: 'else retire the right wall',
            tone: 'orange',
            role: 'move',
            why: 'On a tie either wall can go; the code drops the right one.',
          },
          {
            match: 'return best',
            note: 'the most water',
            tone: 'pink',
            role: 'result',
            why: '28 — and the tallest board, the 9, is not in it.',
          },
        ],
        cost: {
          time: 'each step retires one board → O(n)',
          space: 'two walls and a best → O(1)',
        },
      },
    },
  ],
};

export default spec;
