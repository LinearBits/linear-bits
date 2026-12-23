import type { ScribbleSpec } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/prep-matrices-find-path-between-cells/stepsPart2';
import { base, cheese, walls } from './_parts/prep-matrices-find-path-between-cells/stepsShared';

/*
 * Example: 4 × 4 maze (1 = wall), start (0,0), destination (3,3)
 *   0 0 0 0
 *   0 1 1 0
 *   0 0 0 1
 *   1 1 0 0
 * → [(0,0), (1,0), (2,0), (2,1), (2,2), (3,2), (3,3)]
 *
 * Instrumented trace (pythonSolution, same as the Go; directions right, down, left, up):
 *   enter (0,0) · enter (0,1) · enter (0,2) · enter (0,3) [right (0,4) off grid]
 *   enter (1,3): right off grid, down (2,3) wall, left (1,2) wall, up (0,3) visited → pop (1,3)
 *   back at (0,3): left (0,2) visited, up off grid → pop (0,3)
 *   back at (0,2): down (1,2) wall, left (0,1) visited, up off grid → pop (0,2)
 *   back at (0,1): down (1,1) wall, left (0,0) visited, up off grid → pop (0,1)
 *   back at (0,0): down → enter (1,0) [right (1,1) wall] · enter (2,0) · enter (2,1)
 *   enter (2,2) [right (2,3) wall] · enter (3,2) · enter (3,3) = destination → true
 */

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-find-path-between-cells',
  title: 'How Find Path Between Cells works',
  kicker: 'A mouse, a maze, a piece of chalk, and a ball of string',
  steps: [
    {
      id: 'story',
      label: 'The maze',
      title: 'Help the mouse reach the cheese',
      tone: 'teal',
      body: [
        'A mouse sits in the top-left corner of a maze. The [[yellow|cheese]] is in the bottom-right corner. **1** is a wall, 0 is open floor.',
        'The mouse can step right, down, left or up — never through a wall, never off the maze. Find **any** route, as a list of squares from start to cheese, or say there is none.',
      ],
      note: 'Any route is fine — it does not have to be the shortest.',
      scene: {
        kind: 'story',
        headline: 'Any route from start to cheese',
        props: [
          { icon: 'person', label: 'The mouse', sub: 'starts at (0, 0)', tone: 'teal' },
          { icon: 'map', label: 'The maze', sub: '1 = wall, 0 = open', tone: 'purple' },
          { icon: 'gift', label: 'The cheese', sub: 'waits at (3, 3)', tone: 'yellow' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'No route at all? Then the answer is null.',
      },
    },
    {
      id: 'board',
      label: 'Our maze',
      title: 'A maze with a trap',
      tone: 'blue',
      body: [
        'Here is the 4 × 4 maze. The top row looks like a nice open corridor… but it leads into a [[red|dead end]]. The real way goes down the left side.',
      ],
      note: 'A square is written (row, column), counting from 0.',
      scene: {
        ...base,
        headline: 'Start (0, 0) → cheese (3, 3)',
        frames: [
          {
            hint: 'Dark squares are walls. The mouse is at (0, 0); the cheese is ringed at (3, 3).',
            marks: [...walls, { r: 0, c: 0, tone: 'teal', style: 'ring' }, cheese],
          },
        ],
      },
    },
    {
      id: 'chalk-and-string',
      label: 'Chalk and string',
      title: 'Don’t just wander',
      tone: 'pink',
      body: [
        'A mouse that wanders can walk in circles forever. Our mouse carries two tools: [[green|chalk]] to mark every square it has stood on, so it never steps there again, and a [[orange|string]] that unrolls behind it — the route so far.',
        'At a dead end it **rolls the string back** one square and tries the next way. That is backtracking.',
      ],
      note: 'The chalk marks stay even after backing out: a dead end is never explored twice.',
      scene: {
        kind: 'cards',
        headline: 'Remember where you have been',
        cards: [
          {
            title: 'Wander about',
            lines: ['pick any open square', 'no memory of the past', 'may loop forever'],
            value: '∞ ✗',
            tone: 'red',
            icon: 'dice',
          },
          {
            title: 'Chalk + string',
            lines: [
              'chalk: been here, skip it',
              'string: the route so far',
              'stuck? roll back one',
            ],
            value: 'route ✓',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'order',
      label: 'Which way first?',
      title: 'Always try right, down, left, up',
      tone: 'orange',
      body: [
        'From any square the mouse tries the four ways in a fixed order: [[blue|right]], then down, then left, then up. The first way that leads to the cheese wins.',
        'A way is refused at once if it is **off the maze**, a **wall**, or already **chalked**.',
      ],
      note: 'Because right comes first, the mouse will try the top corridor before going down.',
      scene: {
        ...base,
        headline: 'The four ways, in order',
        frames: [
          {
            hint: 'From (2, 1): 1 right, 2 down, 3 left, 4 up. Down and up are walls here.',
            marks: [...walls, { r: 2, c: 1, tone: 'orange', style: 'ring' }],
            arrows: [
              { from: [2, 1], to: [2, 2], tone: 'blue', label: '1 right' },
              { from: [2, 1], to: [3, 1], tone: 'blue', label: '2 down' },
              { from: [2, 1], to: [2, 0], tone: 'blue', label: '3 left' },
              { from: [2, 1], to: [1, 1], tone: 'blue', label: '4 up' },
            ],
            say: { text: 'off the maze, wall, or chalked? refused', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'dead-end',
      label: 'Into the dead end',
      title: 'Right first… into a dead end',
      tone: 'red',
      body: [
        'The mouse chalks (0, 0) and tries right, right, right — the corridor is open. At (0, 3) right is off the maze, so it goes down to (1, 3).',
        'From (1, 3) every way is refused. Roll the string back, square by square, trying the remaining ways at each one.',
      ],
      note: 'Green shading = chalked. A cross = backed out of. The orange line is the string.',
      scene: {
        ...base,
        headline: 'The top corridor',
        frames: [
          {
            hint: 'Start: the string begins at (0, 0), chalked. Try right first.',
            marks: [...walls, cheese, { r: 0, c: 0, tone: 'green', style: 'fill' }],
            path: { cells: [[0, 0]], tone: 'orange' },
            strip: { label: 'path', items: ['0,0'] },
          },
          {
            hint: 'Right: (0, 1) is open. Step in, chalk it, try right again.',
            marks: [...walls, cheese, { r: 0, c: 0, c2: 1, tone: 'green', style: 'fill' }],
            path: {
              cells: [
                [0, 0],
                [0, 1],
              ],
              tone: 'orange',
            },
            strip: { label: 'path', items: ['0,0', '0,1'] },
          },
          {
            hint: 'Right: (0, 2) is open. Step in.',
            marks: [...walls, cheese, { r: 0, c: 0, c2: 2, tone: 'green', style: 'fill' }],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
              ],
              tone: 'orange',
            },
            strip: { label: 'path', items: ['0,0', '0,1', '0,2'] },
          },
          {
            hint: 'Right: (0, 3) is open. Step in. Right of it is off the maze, so try down.',
            marks: [...walls, cheese, { r: 0, c: 0, c2: 3, tone: 'green', style: 'fill' }],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
                [0, 3],
              ],
              tone: 'orange',
            },
            strip: { label: 'path', items: ['0,0', '0,1', '0,2', '0,3'] },
          },
          {
            hint: '(1, 3): right off the maze, down a wall, left a wall, up chalked. Dead end!',
            marks: [
              ...walls,
              cheese,
              { r: 0, c: 0, c2: 3, tone: 'green', style: 'fill' },
              { r: 1, c: 3, tone: 'green', style: 'fill' },
              { r: 1, c: 3, tone: 'red', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
                [0, 3],
                [1, 3],
              ],
              tone: 'orange',
            },
            strip: { label: 'path', items: ['0,0', '0,1', '0,2', '0,3', '1,3'] },
          },
          {
            hint: 'Roll back off (1, 3). At (0, 3): left is chalked, up is off the maze.',
            marks: [
              ...walls,
              cheese,
              { r: 0, c: 0, c2: 3, tone: 'green', style: 'fill' },
              { r: 1, c: 3, tone: 'green', style: 'fill' },
              { r: 1, c: 3, tone: 'red', style: 'cross' },
            ],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
                [0, 3],
              ],
              tone: 'orange',
            },
            strip: { label: 'path', items: ['0,0', '0,1', '0,2', '0,3'] },
          },
          {
            hint: 'Roll back off (0, 3). At (0, 2): down is a wall, left chalked, up off the maze.',
            marks: [
              ...walls,
              cheese,
              { r: 0, c: 0, c2: 3, tone: 'green', style: 'fill' },
              { r: 1, c: 3, tone: 'green', style: 'fill' },
              { r: 0, c: 3, r2: 1, tone: 'red', style: 'cross' },
            ],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
              ],
              tone: 'orange',
            },
            strip: { label: 'path', items: ['0,0', '0,1', '0,2'] },
          },
          {
            hint: 'Roll back off (0, 2). At (0, 1): down is a wall, left chalked, up off the maze.',
            marks: [
              ...walls,
              cheese,
              { r: 0, c: 0, c2: 3, tone: 'green', style: 'fill' },
              { r: 1, c: 3, tone: 'green', style: 'fill' },
              { r: 0, c: 2, c2: 3, tone: 'red', style: 'cross' },
              { r: 1, c: 3, tone: 'red', style: 'cross' },
            ],
            path: {
              cells: [
                [0, 0],
                [0, 1],
              ],
              tone: 'orange',
            },
            strip: { label: 'path', items: ['0,0', '0,1'] },
          },
          {
            hint: 'Roll back off (0, 1). Back at (0, 0), right is used up: next try is down.',
            marks: [
              ...walls,
              cheese,
              { r: 0, c: 0, c2: 3, tone: 'green', style: 'fill' },
              { r: 1, c: 3, tone: 'green', style: 'fill' },
              { r: 0, c: 1, c2: 3, tone: 'red', style: 'cross' },
              { r: 1, c: 3, tone: 'red', style: 'cross' },
            ],
            path: { cells: [[0, 0]], tone: 'orange' },
            strip: { label: 'path', items: ['0,0'] },
            say: { text: '4 squares backed out of, but they stay chalked', tone: 'red' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
