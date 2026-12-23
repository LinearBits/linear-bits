import type { ScribbleSpec } from '../../../spec/scribbleSpec';
import {
  colLabels,
  rowLabels,
  stepsPart2,
  walls,
} from '../_parts/imp-13-robot-room-cleaner/iterative-backtracking-stackPart2';

/*
 * Example (same as the reference): room [[1,1,0],[1,1,1],[0,1,0]] (1 = open), robot
 * at the bottom-middle square facing up → all 6 open squares cleaned.
 * Traced with a simulated robot (instrumented Go run). Cards = stack frames, named by
 * cleaning order #1..#6; "tried" = nextBranch.
 *   #1 (0,0)↑ → #2 (−1,0)↑ → #3 (−2,0)↑; #3: up bump, right bump, down clean → left
 *   → #4 (−2,−1)←; #4: bump, bump, #3 clean, down → #5 (−1,−1)↓; #5: bump, bump,
 *   clean, clean → full. Pop #5 (dance to #4, facing ←), pop #4 (to #3, ↑), pop #3
 *   (to #2, →); #2 tries right → #6 (−1,1)→; #6: bump, bump, clean, bump → pop (to #2,
 *   ↓); #2: down clean, left clean → pop (to #1, →); #1: bump ×3 → pop, stack empty.
 * Stack right after #5 is cleaned: [#1 ↑ 1, #2 ↑ 1, #3 ↑ 4, #4 ← 4, #5 ↓ 0].
 * Totals: 10 moves, 12 bumps, 44 right turns, 6 cleans — the exact same button
 * sequence as the recursive reference (checked by running both on the simulator).
 */

const _ = '';

const spec: ScribbleSpec = {
  itemId: 'imp-13-robot-room-cleaner',
  solution: {
    approachId: 'iterative-backtracking-stack',
    label: 'Iterative backtracking stack',
    file: 'variants/iterative-backtracking-stack.go',
  },
  title: 'Robot Room Cleaner with a card stack',
  kicker: 'No recursion: a pile of cards remembers where the robot came from',
  steps: [
    {
      id: 'story',
      label: 'The robot',
      title: 'Clean a room you can’t see',
      tone: 'teal',
      body: [
        'A [[teal|robot vacuum]] is dropped into a room it has never seen. It has no map, no camera, and doesn’t even know where it is.',
        'All it can do: **move** one square forward, **turn** left or right, and **clean**. Move says false if a wall is ahead. Clean every square it can reach.',
      ],
      note: 'The robot starts facing up. A bump is the only way it ever learns about a wall.',
      scene: {
        kind: 'story',
        headline: 'Clean every reachable square',
        props: [
          { icon: 'robot', label: 'Robot vacuum', sub: 'can’t see a thing', tone: 'teal' },
          { icon: 'puzzle', label: '4 buttons', sub: 'move, turn, clean', tone: 'orange' },
          { icon: 'house', label: 'Hidden room', sub: 'walls unknown', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time a stack of cards replaces the recursion.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Recursion, or a stack of cards?',
      tone: 'pink',
      body: [
        'The main way explores with **recursion**: on each new square the function calls itself, and when that call returns, the robot backs up.',
        'This way does the same exploring with a [[green|stack of cards]] it keeps itself: one card per square on the current path. It presses exactly the same buttons — the difference is that nothing depends on how deep the function calls may go.',
      ],
      note: 'Both use the notebook of cleaned squares and the robot’s own (0, 0) coordinates.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to remember the way back',
        cards: [
          {
            title: 'Recursion',
            lines: ['call itself per square', 'back up as calls return', 'the main way'],
            value: 'DFS',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Card stack',
            lines: ['one card per square', 'heading + ways tried', 'back up when top is full'],
            value: 'stack',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Here we follow the card stack.',
      },
    },
    {
      id: 'cards',
      label: 'The cards',
      title: 'What a card remembers',
      tone: 'orange',
      body: [
        'Each card holds a square, the [[orange|heading]] the robot faced when it arrived, and how many of the 4 ways it has [[purple|tried]]: ahead, then each right turn after.',
        'Only the **top** card is worked on. When its count reaches 4, it is thrown away and the robot backs up to the card below.',
      ],
      note: 'The robot always faces heading + tried (in right turns), so it is ready for the top card’s next way.',
      scene: {
        kind: 'array',
        headline: 'The stack right after #5 is cleaned',
        showIndex: false,
        rows: [
          { label: 'square', values: ['#1', '#2', '#3', '#4', '#5'] },
          { label: 'heading', values: ['↑', '↑', '↑', '←', '↓'] },
          { label: 'tried', values: [1, 1, 4, 4, 0] },
        ],
        frames: [
          {
            hint: 'Five cards: the path from the start #1 to the robot on #5. #5 is the top.',
            marks: [{ row: 0, from: 0, to: 4, tone: 'orange', style: 'bracket' }],
          },
          {
            hint: 'Top card #5: the robot came in facing down and has tried 0 ways, so down is first.',
            pointers: [{ row: 2, at: 4, label: 'top', tone: 'green' }],
            marks: [
              { row: 0, from: 4, tone: 'green', style: 'ring' },
              { row: 1, from: 4, tone: 'green', style: 'fill' },
            ],
          },
          {
            hint: 'Cards #3 and #4 have tried all 4 ways. They get popped as the robot backs up.',
            marks: [{ row: 2, from: 2, to: 3, tone: 'red', style: 'ring' }],
          },
          {
            hint: 'Card #2: came in facing up, tried 1. When it is on top again, it tries up + 1 turn: right.',
            marks: [
              { row: 0, from: 1, tone: 'blue', style: 'ring' },
              { row: 2, from: 1, tone: 'blue', style: 'fill' },
            ],
          },
        ],
      },
    },
    {
      id: 'back-up',
      label: 'The back-up dance',
      title: 'Backing up without eyes',
      tone: 'purple',
      body: [
        'When the top card is full, the robot faces the heading it came in with. To get back it does [[purple|right, right]] (now facing back), **move**, then right, right again — facing as it left the old square.',
        'One more right turn points it at the old card’s next way. That is the code’s 2 turns, a move, and 3 turns.',
      ],
      note: 'No back-up for card #1: when the last card goes, the robot is already home.',
      scene: {
        kind: 'story',
        headline: 'Pop a full card, back up one square',
        props: [
          { icon: 'robot', label: 'Right, right', sub: 'now facing back', tone: 'purple' },
          { icon: 'stairs', label: 'move()', sub: 'one square back', tone: 'purple' },
          { icon: 'robot', label: 'Right, right', sub: 'facing as before', tone: 'purple' },
          { icon: 'cards', label: 'Right once', sub: 'the next way', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'purple' },
          { from: 1, to: 2, tone: 'purple' },
          { from: 2, to: 3, tone: 'green' },
        ],
        footer: 'Five right turns and one move per back-up.',
      },
    },
    {
      id: 'explore',
      label: 'Explore',
      title: 'Push a card for every new square',
      tone: 'green',
      body: [
        'Numbers show the order squares get cleaned; the arrow shows where the robot faces. The strip is the card stack, top card last.',
        'A try that bumps or finds a cleaned square ends with a right turn. A try that moves in cleans the square and puts a [[green|new card]] on top.',
      ],
      note: 'A [[red|red]] ring is a bump into a wall the robot never sees.',
      scene: {
        kind: 'grid',
        headline: 'Order of cleaning',
        rowLabels,
        colLabels,
        cells: [
          [_, _, _],
          [_, _, _],
          [_, '1↑', _],
        ],
        frames: [
          {
            hint: 'Start: clean (0, 0) and put card #1 on the stack. Facing up, 0 ways tried.',
            marks: [...walls, { r: 2, c: 1, tone: 'teal', style: 'ring' }],
            strip: { label: 'stack', items: ['#1'] },
            board: [
              { label: 'top card', value: '#1', tone: 'green' },
              { label: 'tried', value: '0 of 4', tone: 'purple' },
            ],
          },
          {
            hint: 'Card #1 tries ahead (up): new square, move works. Clean it, push card #2.',
            values: [
              [_, _, _],
              [_, '2↑', _],
              [_, 1, _],
            ],
            fresh: true,
            marks: [...walls, { r: 1, c: 1, tone: 'teal', style: 'ring' }],
            arrows: [{ from: [2, 1], to: [1, 1], tone: 'teal' }],
            strip: { label: 'stack', items: ['#1', '#2'] },
            board: [
              { label: 'top card', value: '#2', tone: 'green' },
              { label: 'tried', value: '0 of 4', tone: 'purple' },
              { label: 'card #1', value: '1 tried', tone: 'blue' },
            ],
          },
          {
            hint: 'Card #2 tries up: new again. Clean it, push card #3.',
            values: [
              [_, '3↑', _],
              [_, 2, _],
              [_, 1, _],
            ],
            fresh: true,
            marks: [...walls, { r: 0, c: 1, tone: 'teal', style: 'ring' }],
            arrows: [{ from: [1, 1], to: [0, 1], tone: 'teal' }],
            strip: { label: 'stack', items: ['#1', '#2', '#3'] },
            board: [
              { label: 'top card', value: '#3', tone: 'green' },
              { label: 'tried', value: '0 of 4', tone: 'purple' },
            ],
          },
          {
            hint: 'Card #3: up bumps the edge, right bumps a wall, down is #2 — clean, skip. Now facing left.',
            values: [
              [_, '3←', _],
              [_, 2, _],
              [_, 1, _],
            ],
            fresh: true,
            marks: [
              ...walls,
              { r: 0, c: 1, tone: 'teal', style: 'ring' },
              { r: 0, c: 2, tone: 'red', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['#1', '#2', '#3'] },
            board: [
              { label: 'top card', value: '#3', tone: 'green' },
              { label: 'tried', value: '3 of 4', tone: 'purple' },
            ],
          },
          {
            hint: 'Way 4, left: (−2, −1) is new. Move in, clean it, push card #4. Card #3 is now full.',
            values: [
              ['4←', 3, _],
              [_, 2, _],
              [_, 1, _],
            ],
            fresh: true,
            marks: [...walls, { r: 0, c: 0, tone: 'teal', style: 'ring' }],
            arrows: [{ from: [0, 1], to: [0, 0], tone: 'teal' }],
            strip: { label: 'stack', items: ['#1', '#2', '#3', '#4'] },
            board: [
              { label: 'top card', value: '#4', tone: 'green' },
              { label: 'tried', value: '0 of 4', tone: 'purple' },
              { label: 'card #3', value: '4 tried', tone: 'red' },
            ],
          },
          {
            hint: 'Card #4: left bump, up bump, right is #3 (skip), down is new. Clean it, push card #5.',
            values: [
              [4, 3, _],
              ['5↓', 2, _],
              [_, 1, _],
            ],
            fresh: true,
            marks: [...walls, { r: 1, c: 0, tone: 'teal', style: 'ring' }],
            arrows: [{ from: [0, 0], to: [1, 0], tone: 'teal' }],
            strip: { label: 'stack', items: ['#1', '#2', '#3', '#4', '#5'] },
            board: [
              { label: 'top card', value: '#5', tone: 'green' },
              { label: 'tried', value: '0 of 4', tone: 'purple' },
              { label: 'card #4', value: '4 tried', tone: 'red' },
            ],
          },
          {
            hint: 'Card #5: down bumps a wall, left bumps, up and right are clean. 4 of 4: a dead end.',
            values: [
              [4, 3, _],
              ['5↓', 2, _],
              [_, 1, _],
            ],
            fresh: true,
            marks: [
              ...walls,
              { r: 1, c: 0, tone: 'teal', style: 'ring' },
              { r: 2, c: 0, tone: 'red', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['#1', '#2', '#3', '#4', '#5'] },
            board: [
              { label: 'top card', value: '#5', tone: 'green' },
              { label: 'tried', value: '4 of 4', tone: 'red' },
            ],
            say: { text: 'Four right turns: facing down again', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'unwind',
      label: 'Pop and back up',
      title: 'Pop full cards, carry on below',
      tone: 'purple',
      body: [
        'A full top card is thrown away and the robot does the back-up dance. It lands facing the next card’s next way, so that card carries on as if nothing happened.',
        '[[purple|Purple]] arrows are back-ups, [[teal|teal]] ones move into new squares.',
      ],
      note: 'The stack shrinks to #1 and #2 before square #6 is even found.',
      scene: {
        kind: 'grid',
        headline: 'Order of cleaning',
        rowLabels,
        colLabels,
        cells: [
          [4, 3, _],
          ['5↓', 2, _],
          [_, 1, _],
        ],
        frames: [
          {
            hint: 'Top card #5 has tried all 4 ways. Time to pop it.',
            marks: [...walls, { r: 1, c: 0, tone: 'red', style: 'ring' }],
            strip: { label: 'stack', items: ['#1', '#2', '#3', '#4', '#5'] },
            board: [
              { label: 'top card', value: '#5', tone: 'red' },
              { label: 'tried', value: '4 of 4', tone: 'red' },
            ],
          },
          {
            hint: 'Pop #5. Right, right, move, right ×3: back on #4, facing left, the way it came in.',
            values: [
              ['4←', 3, _],
              [5, 2, _],
              [_, 1, _],
            ],
            fresh: true,
            marks: [...walls, { r: 0, c: 0, tone: 'purple', style: 'ring' }],
            arrows: [{ from: [1, 0], to: [0, 0], tone: 'purple', label: 'back' }],
            strip: { label: 'stack', items: ['#1', '#2', '#3', '#4'] },
            board: [
              { label: 'top card', value: '#4', tone: 'red' },
              { label: 'tried', value: '4 of 4', tone: 'red' },
            ],
          },
          {
            hint: 'Card #4 is full too. Pop it and dance back to #3, facing up.',
            values: [
              [4, '3↑', _],
              [5, 2, _],
              [_, 1, _],
            ],
            fresh: true,
            marks: [...walls, { r: 0, c: 1, tone: 'purple', style: 'ring' }],
            arrows: [{ from: [0, 0], to: [0, 1], tone: 'purple', label: 'back' }],
            strip: { label: 'stack', items: ['#1', '#2', '#3'] },
            board: [
              { label: 'top card', value: '#3', tone: 'red' },
              { label: 'tried', value: '4 of 4', tone: 'red' },
            ],
          },
          {
            hint: 'Card #3 is full. Pop it and dance back to #2: it lands facing right, card #2’s next way.',
            values: [
              [4, 3, _],
              [5, '2→', _],
              [_, 1, _],
            ],
            fresh: true,
            marks: [...walls, { r: 1, c: 1, tone: 'purple', style: 'ring' }],
            arrows: [{ from: [0, 1], to: [1, 1], tone: 'purple', label: 'back' }],
            strip: { label: 'stack', items: ['#1', '#2'] },
            board: [
              { label: 'top card', value: '#2', tone: 'green' },
              { label: 'tried', value: '1 of 4', tone: 'purple' },
            ],
          },
          {
            hint: 'Card #2 tries right: (−1, 1) is new. Clean it, push card #6.',
            values: [
              [4, 3, _],
              [5, 2, '6→'],
              [_, 1, _],
            ],
            fresh: true,
            marks: [...walls, { r: 1, c: 2, tone: 'teal', style: 'ring' }],
            arrows: [{ from: [1, 1], to: [1, 2], tone: 'teal' }],
            strip: { label: 'stack', items: ['#1', '#2', '#6'] },
            board: [
              { label: 'top card', value: '#6', tone: 'green' },
              { label: 'tried', value: '0 of 4', tone: 'purple' },
              { label: 'card #2', value: '2 tried', tone: 'blue' },
            ],
          },
          {
            hint: 'Card #6: right bumps the edge, down bumps, left is #2 (skip), up bumps. Full.',
            values: [
              [4, 3, _],
              [5, 2, '6→'],
              [_, 1, _],
            ],
            fresh: true,
            marks: [
              ...walls,
              { r: 1, c: 2, tone: 'teal', style: 'ring' },
              { r: 2, c: 2, tone: 'red', style: 'ring' },
              { r: 0, c: 2, tone: 'red', style: 'ring' },
            ],
            strip: { label: 'stack', items: ['#1', '#2', '#6'] },
            board: [
              { label: 'top card', value: '#6', tone: 'red' },
              { label: 'tried', value: '4 of 4', tone: 'red' },
            ],
          },
          {
            hint: 'Pop #6 and dance back to #2. It lands facing down: card #2’s third way.',
            values: [
              [4, 3, _],
              [5, '2↓', 6],
              [_, 1, _],
            ],
            fresh: true,
            marks: [...walls, { r: 1, c: 1, tone: 'purple', style: 'ring' }],
            arrows: [{ from: [1, 2], to: [1, 1], tone: 'purple', label: 'back' }],
            strip: { label: 'stack', items: ['#1', '#2'] },
            board: [
              { label: 'top card', value: '#2', tone: 'green' },
              { label: 'tried', value: '2 of 4', tone: 'purple' },
            ],
          },
          {
            hint: 'Card #2 tries down (#1) and left (#5): both clean, skip. Now it is full.',
            values: [
              [4, 3, _],
              [5, '2↑', 6],
              [_, 1, _],
            ],
            fresh: true,
            marks: [...walls, { r: 1, c: 1, tone: 'red', style: 'ring' }],
            strip: { label: 'stack', items: ['#1', '#2'] },
            board: [
              { label: 'top card', value: '#2', tone: 'red' },
              { label: 'tried', value: '4 of 4', tone: 'red' },
            ],
          },
          {
            hint: 'Pop #2 and dance back to the start. It lands facing right, card #1’s second way.',
            values: [
              [4, 3, _],
              [5, 2, 6],
              [_, '1→', _],
            ],
            fresh: true,
            marks: [...walls, { r: 2, c: 1, tone: 'purple', style: 'ring' }],
            arrows: [{ from: [1, 1], to: [2, 1], tone: 'purple', label: 'back' }],
            strip: { label: 'stack', items: ['#1'] },
            board: [
              { label: 'top card', value: '#1', tone: 'green' },
              { label: 'tried', value: '1 of 4', tone: 'purple' },
            ],
          },
          {
            hint: 'Card #1 tries right, down, left: bump, bump, bump. Pop it — the stack is empty. Done!',
            values: [
              [4, 3, _],
              [5, 2, 6],
              [_, '1↑', _],
            ],
            fresh: true,
            marks: [
              ...walls,
              { r: 2, c: 1, tone: 'teal', style: 'ring' },
              { r: 2, c: 2, tone: 'red', style: 'ring' },
              { r: 2, c: 0, tone: 'red', style: 'ring' },
            ],
            strip: { label: 'stack', items: [] },
            board: [
              { label: 'cleaned', value: '6', tone: 'pink' },
              { label: 'stack', value: 'empty', tone: 'pink' },
            ],
            say: { text: 'All 6 open squares cleaned, robot back home.', tone: 'pink' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
