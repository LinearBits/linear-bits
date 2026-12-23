import type { GridFrame, ScribbleSpec } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/imp-11-shortest-path-in-a-grid-with-obstacles-eliminati/stepsPart2';

/* Example: grid [[0,0,0,1],[0,1,1,1],[0,0,1,0]], k = 1 → 5 moves.
   A BFS that keeps one visit per square returns −1 here. */

const _ = '';

const maze = [
  [0, 0, 0, 1],
  [0, 1, 1, 1],
  [0, 0, 1, 0],
];

const mazeWalls: NonNullable<GridFrame['marks']> = [
  { r: 0, c: 3, tone: 'red', style: 'fill' },
  { r: 1, c: 1, c2: 3, tone: 'red', style: 'fill' },
  { r: 2, c: 2, tone: 'red', style: 'fill' },
];

/* Two floors side by side, split by a panel gap after column 3:
   columns 0–3 = pass in hand, columns 4–7 = pass used. */
const floorWalls: NonNullable<GridFrame['marks']> = [
  ...mazeWalls,
  { r: 0, c: 7, tone: 'red', style: 'fill' },
  { r: 1, c: 5, c2: 7, tone: 'red', style: 'fill' },
  { r: 2, c: 6, tone: 'red', style: 'fill' },
];

const floorLabels = ['0', '1', '2', '3', '0', '1', '2', '3'];
const floorGaps = { cols: [3] };

const spec: ScribbleSpec = {
  itemId: 'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati',
  title: 'How Obstacle-Smashing BFS works',
  kicker: 'A maze, one wall pass, and two copies of every square',
  steps: [
    {
      id: 'story',
      label: 'The maze',
      title: 'Escape with a wall pass',
      tone: 'teal',
      body: [
        'You start in the [[teal|top-left]] square of a maze and the [[pink|exit]] is bottom-right. Each move is one step up, down, left or right.',
        'Walls block you — but you carry [[orange|k wall passes]]. Each pass lets you walk straight through one wall. What is the fewest number of moves?',
      ],
      note: 'If even the passes can’t get you out, the answer is −1.',
      scene: {
        kind: 'story',
        headline: 'Fewest moves to the exit?',
        props: [
          { icon: 'person', label: 'You', sub: 'top-left', tone: 'teal' },
          { icon: 'ticket', label: 'Wall pass', sub: 'k = 1 here', tone: 'orange', badge: '×1' },
          { icon: 'flag', label: 'Exit', sub: 'bottom-right', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'A pass is used up the moment you step into a wall.',
      },
    },
    {
      id: 'maze',
      label: 'Our maze',
      title: 'A 3 × 4 maze, one pass',
      tone: 'blue',
      body: [
        'In the grid, [[blue|0]] is open floor and [[red|1]] is a wall. Our maze has five walls, and k = 1.',
        'Look at the exit: both of its neighbours are walls. Without a pass you could never get in.',
      ],
      note: 'So the pass must be spent on the right wall — and at the right moment.',
      scene: {
        kind: 'grid',
        headline: '0 = floor, 1 = wall',
        rowLabels: ['0', '1', '2'],
        colLabels: ['0', '1', '2', '3'],
        cells: maze,
        frames: [
          {
            hint: 'Start at (0, 0). The exit is (2, 3). Walls are shaded red.',
            marks: [
              ...mazeWalls,
              { r: 0, c: 0, tone: 'teal', style: 'ring' },
              { r: 2, c: 3, tone: 'pink', style: 'ring' },
            ],
          },
          {
            hint: 'The exit is sealed in by walls (1, 3) and (2, 2). One of them must be smashed.',
            marks: [
              ...mazeWalls,
              { r: 1, c: 3, tone: 'orange', style: 'ring' },
              { r: 2, c: 2, tone: 'orange', style: 'ring' },
              { r: 2, c: 3, tone: 'pink', style: 'ring' },
            ],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'The trap',
      title: 'Just run BFS on the squares?',
      tone: 'pink',
      body: [
        'BFS spreads out one move at a time, like clones walking in every direction at once. Normally the **first** clone to reach a square wins, and later ones are turned away.',
        'But here a clone that already **spent its pass** may arrive first — and block a clone that still has one.',
      ],
      note: 'Arriving first isn’t the whole story: what you still carry matters too.',
      scene: {
        kind: 'cards',
        headline: 'What does “visited” mean?',
        cards: [
          {
            title: 'One per square',
            lines: ['first clone wins', 'even with no pass left', 'our maze → −1 (wrong!)'],
            value: '−1',
            tone: 'red',
            icon: 'map',
          },
          {
            title: 'Square + passes',
            lines: ['(square, passes left)', 'a pass-holder is new', 'our maze → 5 moves'],
            value: '5',
            tone: 'green',
            icon: 'ticket',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'trap',
      label: 'Watch it fail',
      title: 'The early clone blocks the exit',
      tone: 'pink',
      body: [
        'Numbers are the move on which a clone first reached each square, with only **one visit per square** allowed.',
        'Clone A smashes wall (1, 1) early. On move 3 it steps onto square (2, 1) just before clone B — with no pass left.',
      ],
      note: 'This is the wrong version — the real code fixes it on the next step.',
      scene: {
        kind: 'grid',
        headline: 'One visit per square: the trap',
        rowLabels: ['0', '1', '2'],
        colLabels: ['0', '1', '2', '3'],
        cells: [
          [0, 1, 2, _],
          [1, 2, _, _],
          [2, _, _, _],
        ],
        frames: [
          {
            hint: 'Move 2: clone A walks into wall (1, 1). Its only pass is gone.',
            marks: [...mazeWalls, { r: 1, c: 1, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [0, 1], to: [1, 1], tone: 'orange', label: 'smash' }],
          },
          {
            hint: 'Move 3: A, with no pass, steps onto (2, 1) first and marks it visited.',
            values: [
              [0, 1, 2, 3],
              [1, 2, 3, _],
              [2, 3, _, _],
            ],
            marks: [...mazeWalls, { r: 2, c: 1, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [1, 1], to: [2, 1], tone: 'orange' }],
          },
          {
            hint: 'Clone B still has its pass and also reaches (2, 1) — but it’s “visited”. Turned away!',
            marks: [...mazeWalls, { r: 2, c: 1, tone: 'red', style: 'ring' }],
            arrows: [{ from: [2, 0], to: [2, 1], tone: 'red', label: 'blocked' }],
          },
          {
            hint: 'Move 4: the clones left have no passes and bump into walls. The queue runs dry.',
            marks: [...mazeWalls, { r: 2, c: 2, tone: 'red', style: 'ring' }],
            say: { text: 'Answer −1 — but a 5-move escape exists!', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'two-floors',
      label: 'Two floors',
      title: 'Every square, twice',
      tone: 'orange',
      body: [
        'Fix: give every square **two copies**, like two floors of a building. On the [[green|left floor]] you still hold the pass; on the [[orange|right floor]] it’s used up.',
        'Normal moves stay on your floor. Stepping into a wall [[orange|drops you to the right floor]].',
      ],
      note: 'The code calls a copy a state: (row, col, passes left). Each state is visited once.',
      scene: {
        kind: 'grid',
        headline: 'Left: pass in hand · right: pass used',
        rowLabels: ['0', '1', '2'],
        colLabels: floorLabels,
        gaps: floorGaps,
        cells: [
          [_, _, _, _, _, _, _, _],
          [_, _, _, _, _, _, _, _],
          [_, _, _, _, _, _, _, _],
        ],
        frames: [
          {
            hint: 'The same maze drawn twice, one copy per floor. Walls are red on both.',
            marks: floorWalls,
          },
          {
            hint: 'Smash wall (2, 2) from (2, 1): you land on (2, 2) of the right floor.',
            marks: [
              ...floorWalls,
              { r: 2, c: 1, tone: 'green', style: 'ring' },
              { r: 2, c: 6, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [2, 1], to: [2, 6], tone: 'orange', label: 'smash' }],
          },
        ],
      },
    },
    {
      id: 'bfs',
      label: 'Run the BFS',
      title: 'Ripple across both floors',
      tone: 'green',
      body: [
        'Now run BFS on the states. Each number is the move on which that state was first reached. [[green|Green]] arrows are normal steps; [[orange|orange]] ones smash a wall.',
        'The code also checks: no pass left means that wall is skipped.',
      ],
      note: 'A state is only skipped if that exact square on that exact floor was seen.',
      scene: {
        kind: 'grid',
        headline: 'Left: pass in hand · right: pass used',
        rowLabels: ['0', '1', '2'],
        colLabels: floorLabels,
        gaps: floorGaps,
        cells: [
          [0, _, _, _, _, _, _, _],
          [_, _, _, _, _, _, _, _],
          [_, _, _, _, _, _, _, _],
        ],
        frames: [
          {
            hint: 'Start: top-left on the pass floor, 0 moves. It waits in the queue.',
            marks: [...floorWalls, { r: 0, c: 0, tone: 'teal', style: 'ring' }],
            board: [{ label: 'moves', value: '0', tone: 'green' }],
          },
          {
            hint: 'Move 1: step right to (0, 1) and down to (1, 0). Still holding the pass.',
            values: [
              [0, 1, _, _, _, _, _, _],
              [1, _, _, _, _, _, _, _],
              [_, _, _, _, _, _, _, _],
            ],
            marks: floorWalls,
            arrows: [
              { from: [0, 0], to: [0, 1], tone: 'green' },
              { from: [0, 0], to: [1, 0], tone: 'green' },
            ],
            board: [{ label: 'moves', value: '1', tone: 'green' }],
          },
          {
            hint: 'Move 2: (0, 2) and (2, 0) on the pass floor — and a smash into (1, 1) drops a floor.',
            values: [
              [0, 1, 2, _, _, _, _, _],
              [1, _, _, _, _, 2, _, _],
              [2, _, _, _, _, _, _, _],
            ],
            marks: floorWalls,
            arrows: [
              { from: [0, 1], to: [0, 2], tone: 'green' },
              { from: [0, 1], to: [1, 5], tone: 'orange', label: 'smash' },
              { from: [1, 0], to: [2, 0], tone: 'green' },
            ],
            board: [{ label: 'moves', value: '2', tone: 'green' }],
          },
          {
            hint: 'Move 3, from (0, 2): smash into (0, 3) or into (1, 2). Both land on the right floor.',
            values: [
              [0, 1, 2, _, _, _, _, 3],
              [1, _, _, _, _, 2, 3, _],
              [2, _, _, _, _, _, _, _],
            ],
            marks: floorWalls,
            arrows: [
              { from: [0, 2], to: [0, 7], tone: 'orange' },
              { from: [0, 2], to: [1, 6], tone: 'orange' },
            ],
            board: [{ label: 'moves', value: '3', tone: 'green' }],
          },
          {
            hint: 'From the rubble at (1, 1), no pass left: walk to (1, 0), (2, 1) and (0, 1).',
            values: [
              [0, 1, 2, _, _, 3, _, 3],
              [1, _, _, _, 3, 2, 3, _],
              [2, _, _, _, _, 3, _, _],
            ],
            marks: floorWalls,
            arrows: [
              { from: [1, 5], to: [1, 4], tone: 'green' },
              { from: [1, 5], to: [2, 5], tone: 'green' },
              { from: [1, 5], to: [0, 5], tone: 'green' },
            ],
            board: [{ label: 'moves', value: '3', tone: 'green' }],
          },
          {
            hint: 'From (2, 0) with the pass: (2, 1) on the left floor is new — not blocked this time!',
            values: [
              [0, 1, 2, _, _, 3, _, 3],
              [1, _, _, _, 3, 2, 3, _],
              [2, 3, _, _, _, 3, _, _],
            ],
            marks: [...floorWalls, { r: 2, c: 1, tone: 'green', style: 'ring' }],
            arrows: [{ from: [2, 0], to: [2, 1], tone: 'green' }],
            board: [{ label: 'moves', value: '3', tone: 'green' }],
            say: { text: 'Same square as before, different floor.', tone: 'green' },
          },
          {
            hint: 'Move 4, right floor: (0, 2), (2, 0) and (0, 0). Every other try is a wall or already seen.',
            values: [
              [0, 1, 2, _, 4, 3, 4, 3],
              [1, _, _, _, 3, 2, 3, _],
              [2, 3, _, _, 4, 3, _, _],
            ],
            marks: floorWalls,
            arrows: [
              { from: [0, 7], to: [0, 6], tone: 'green' },
              { from: [1, 4], to: [2, 4], tone: 'green' },
              { from: [1, 4], to: [0, 4], tone: 'green' },
            ],
            board: [{ label: 'moves', value: '4', tone: 'green' }],
          },
          {
            hint: 'Move 4, from (2, 1) with the pass: smash wall (2, 2) and drop to the right floor.',
            values: [
              [0, 1, 2, _, 4, 3, 4, 3],
              [1, _, _, _, 3, 2, 3, _],
              [2, 3, _, _, 4, 3, 4, _],
            ],
            marks: [...floorWalls, { r: 2, c: 6, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [2, 1], to: [2, 6], tone: 'orange', label: 'smash' }],
            board: [{ label: 'moves', value: '4', tone: 'green' }],
          },
          {
            hint: 'Move 5: from (2, 2), step right onto the exit (2, 3). The code returns 5 at once.',
            values: [
              [0, 1, 2, _, 4, 3, 4, 3],
              [1, _, _, _, 3, 2, 3, _],
              [2, 3, _, _, 4, 3, 4, 5],
            ],
            marks: [...floorWalls, { r: 2, c: 7, tone: 'pink', style: 'ring' }],
            arrows: [{ from: [2, 6], to: [2, 7], tone: 'pink' }],
            board: [{ label: 'moves', value: '5', tone: 'pink' }],
            say: { text: 'Exit reached on move 5 → return 5', tone: 'pink' },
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
        'Back on the real maze: down, down, right, [[orange|smash]], right. That’s [[pink|5 moves]] — the pass was spent on wall (2, 2), right next to the exit.',
      ],
      note: 'Answer: 5. Spending the pass early on (1, 1) looked faster but led nowhere.',
      scene: {
        kind: 'grid',
        headline: 'The escape route',
        rowLabels: ['0', '1', '2'],
        colLabels: ['0', '1', '2', '3'],
        cells: maze,
        frames: [
          {
            hint: '(0, 0) → (1, 0) → (2, 0) → (2, 1) → smash (2, 2) → exit (2, 3).',
            marks: [
              ...mazeWalls,
              { r: 2, c: 2, tone: 'orange', style: 'ring' },
              { r: 2, c: 3, tone: 'pink', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 0],
                [1, 0],
                [2, 0],
                [2, 1],
                [2, 2],
                [2, 3],
              ],
              tone: 'teal',
            },
            board: [{ label: 'answer', value: '5 moves', tone: 'pink' }],
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
