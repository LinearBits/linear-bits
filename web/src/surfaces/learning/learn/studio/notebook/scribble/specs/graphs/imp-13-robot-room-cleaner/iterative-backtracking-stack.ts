import type { GridFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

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

const walls: NonNullable<GridFrame['marks']> = [
  { r: 0, c: 2, tone: 'faint', style: 'fill' },
  { r: 2, c: 0, tone: 'faint', style: 'fill' },
  { r: 2, c: 2, tone: 'faint', style: 'fill' },
];

const rowLabels = ['−2', '−1', '0'];
const colLabels = ['−1', '0', '1'];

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
    {
      id: 'answer',
      label: 'The answer',
      title: 'The room, all clean',
      tone: 'pink',
      body: [
        'The function returns nothing — the judge just looks at the room. Every cleaned square is printed as a [[pink|2]], walls stay 0.',
        'Same room, same cleaning order as the recursive way: the cards only changed where the robot keeps its memory.',
      ],
      note: 'Judge output, row by row: 2 2 0 / 2 2 2 / 0 2 0.',
      scene: {
        kind: 'grid',
        headline: 'What the judge prints',
        rowLabels,
        colLabels,
        cells: [
          [2, 2, 0],
          [2, 2, 2],
          [0, 2, 0],
        ],
        frames: [
          {
            hint: '6 squares cleaned (2), 3 walls (0).',
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'pink', style: 'fill' },
              { r: 1, c: 0, c2: 2, tone: 'pink', style: 'fill' },
              { r: 2, c: 1, tone: 'pink', style: 'fill' },
              ...walls,
            ],
            board: [{ label: 'cleaned', value: '6 squares', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Button presses',
      title: 'Count the button presses',
      tone: 'purple',
      body: [
        'Every card tries 4 ways, and every card but the first is backed out of once. On our room that is [[purple|10 moves]] (5 in, 5 back), 12 bumps and 44 right turns.',
        'The stack is only as tall as the robot’s current path from the start — at most 5 cards here.',
      ],
      note: 'Work grows with C, the number of reachable squares: O(C) presses and O(C) memory.',
      scene: {
        kind: 'cards',
        headline: 'Our room, from start to finish',
        cards: [
          {
            title: 'Moves',
            lines: ['5 in, 5 back', '+ 12 bumps'],
            value: '10',
            tone: 'teal',
            icon: 'stairs',
          },
          {
            title: 'Right turns',
            lines: ['19 bumps + skips', '25 in 5 back-ups'],
            value: '44',
            tone: 'purple',
            icon: 'robot',
          },
          {
            title: 'Cards',
            lines: ['6 pushed in all', 'at most 5 at once'],
            value: '6',
            tone: 'green',
            icon: 'cards',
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
        'cleaningFrame is a card and stack is the pile. nextBranch is the “tried” count; the five turns around one move are the back-up dance plus the turn to the next way.',
      ],
      note: 'Each square gets one card, 4 tries and at most one back-up.',
      scene: {
        kind: 'code',
        code: 'type Robot interface {\n\tMove() bool\n\tTurnLeft()\n\tTurnRight()\n\tClean()\n}\n\ntype cleaningFrame struct {\n\trow, column int\n\tdirection   int\n\tnextBranch  int\n}\n\nfunc cleanRoom(robot Robot) {\n\tdirections := [][2]int{{-1, 0}, {0, 1}, {1, 0}, {0, -1}}\n\tvisited := map[[2]int]bool{{0, 0}: true}\n\tstack := []cleaningFrame{{row: 0, column: 0, direction: 0}}\n\trobot.Clean()\n\tfor len(stack) > 0 {\n\t\tcurrent := &stack[len(stack)-1]\n\t\tif current.nextBranch == 4 {\n\t\t\tstack = stack[:len(stack)-1]\n\t\t\tif len(stack) > 0 {\n\t\t\t\trobot.TurnRight()\n\t\t\t\trobot.TurnRight()\n\t\t\t\trobot.Move()\n\t\t\t\trobot.TurnRight()\n\t\t\t\trobot.TurnRight()\n\t\t\t\trobot.TurnRight()\n\t\t\t}\n\t\t\tcontinue\n\t\t}\n\t\tbranch := current.nextBranch\n\t\tcurrent.nextBranch++\n\t\tdirection := (current.direction + branch) % 4\n\t\tnextRow := current.row + directions[direction][0]\n\t\tnextColumn := current.column + directions[direction][1]\n\t\tposition := [2]int{nextRow, nextColumn}\n\t\tif visited[position] {\n\t\t\trobot.TurnRight()\n\t\t\tcontinue\n\t\t}\n\t\tif !robot.Move() {\n\t\t\trobot.TurnRight()\n\t\t\tcontinue\n\t\t}\n\t\tvisited[position] = true\n\t\trobot.Clean()\n\t\tstack = append(stack, cleaningFrame{row: nextRow, column: nextColumn, direction: direction})\n\t}\n}',
        notes: [
          {
            match: 'Move() bool',
            note: 'move: false on a bump',
            tone: 'blue',
            role: 'setup',
            why: 'The robot’s only sense: a move that fails means a wall ahead.',
          },
          {
            match: 'TurnLeft()',
            note: 'turn left (never used)',
            tone: 'blue',
            role: 'setup',
            why: 'This way turns only right; three rights would do a left anyway.',
          },
          {
            match: 'TurnRight()',
            note: 'turn right',
            tone: 'blue',
            role: 'setup',
            why: 'Four right turns bring the robot back to where it faced.',
          },
          {
            match: 'Clean()',
            note: 'clean this square',
            tone: 'green',
            role: 'setup',
            why: 'The judge checks that every open square got cleaned.',
          },
          {
            match: 'type cleaningFrame struct {',
            note: 'a card: square, heading, ways tried',
            tone: 'orange',
            role: 'setup',
            why: 'What the recursion kept in local variables now lives on a card the code owns.',
          },
          {
            match: 'directions := [][2]int{{-1, 0}, {0, 1}, {1, 0}, {0, -1}}',
            note: 'up, right, down, left — clockwise',
            tone: 'blue',
            role: 'setup',
            why: 'Clockwise order means one right turn moves to the next entry.',
          },
          {
            match: 'visited := map[[2]int]bool{{0, 0}: true}',
            note: 'notebook: the start is cleaned',
            tone: 'green',
            role: 'setup',
            why: 'The robot has no map, so it writes squares down relative to where it began.',
          },
          {
            match: 'stack := []cleaningFrame{{row: 0, column: 0, direction: 0}}',
            note: 'card #1: (0, 0), facing up',
            tone: 'green',
            role: 'setup',
            why: 'The stack replaces the call stack; it is only as tall as the current path.',
          },
          {
            match: 'robot.Clean()',
            note: 'clean the start',
            tone: 'green',
            role: 'update',
            why: 'The start square counts too.',
          },
          {
            match: 'for len(stack) > 0 {',
            note: 'while a card is left',
            tone: 'green',
            role: 'loop',
            why: 'When the first card is thrown away, every reachable square is clean.',
          },
          {
            match: 'current := &stack[len(stack)-1]',
            note: 'work on the top card',
            tone: 'green',
            role: 'lookup',
            why: 'A pointer, so ticking off ways changes the card itself.',
          },
          {
            match: 'if current.nextBranch == 4 {',
            note: 'all 4 ways tried?',
            tone: 'red',
            role: 'compare',
            why: 'A full card is where the recursive way would return.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'pop: throw the card away',
            tone: 'red',
            role: 'pop',
            why: 'This square is finished, so the robot must go back to the one below.',
          },
          {
            match: 'if len(stack) > 0 {',
            note: 'not the last card: back up',
            tone: 'purple',
            role: 'guard',
            why: 'The first card has nowhere to back up to.',
          },
          {
            match: 'robot.TurnRight()',
            note: 'right…',
            tone: 'purple',
            role: 'move',
            why: 'Two rights turn the robot around.',
          },
          {
            match: 'robot.TurnRight()',
            note: '…right: now facing back',
            tone: 'purple',
            role: 'move',
            why: 'It faced the way it came in, so now it faces the old square.',
          },
          {
            match: 'robot.Move()',
            note: 'step back to the old square',
            tone: 'purple',
            role: 'move',
            why: 'Always succeeds: the robot just came from there.',
          },
          {
            match: 'robot.TurnRight()',
            note: 'right…',
            tone: 'purple',
            role: 'move',
            why: 'Two more rights undo the about-turn.',
          },
          {
            match: 'robot.TurnRight()',
            note: '…right: facing as before',
            tone: 'purple',
            role: 'move',
            why: 'Now it faces the way it left the old square.',
          },
          {
            match: 'robot.TurnRight()',
            note: 'one more: the old card’s next way',
            tone: 'green',
            role: 'move',
            why: 'The old card already ticked this way off, so the robot turns to its next one.',
          },
          {
            match: 'continue',
            note: 'carry on with the card below',
            tone: 'purple',
            role: 'guard',
            why: 'That card picks up as if nothing happened, just like returning from a call.',
          },
          {
            match: 'branch := current.nextBranch',
            note: 'which way to try now',
            tone: 'orange',
            role: 'lookup',
            why: '0 = straight ahead, then each right turn after.',
          },
          {
            match: 'current.nextBranch++',
            note: 'tick it off on the card',
            tone: 'orange',
            role: 'update',
            why: 'Ticked before trying, so the card is right even after a new card is pushed on top.',
          },
          {
            match: 'direction := (current.direction + branch) % 4',
            note: 'heading + ways tried, in right turns',
            tone: 'blue',
            role: 'update',
            why: 'Card #3 arrived facing up; its 3rd try (branch 2) faces down.',
          },
          {
            match: 'nextRow := current.row + directions[direction][0]',
            note: 'the square ahead: row…',
            tone: 'blue',
            role: 'move',
            why: 'Worked out in the robot’s own notebook coordinates.',
          },
          {
            match: 'nextColumn := current.column + directions[direction][1]',
            note: '…and column',
            tone: 'blue',
            role: 'move',
            why: 'One step in the faced direction.',
          },
          {
            match: 'position := [2]int{nextRow, nextColumn}',
            note: 'as a notebook key',
            tone: 'blue',
            role: 'setup',
            why: 'Used to ask the notebook whether it was cleaned.',
          },
          {
            match: 'if visited[position] {',
            note: 'already cleaned: skip',
            tone: 'teal',
            role: 'lookup',
            why: 'No need to move in: card #4 sees #3 is clean without a single move.',
          },
          {
            match: 'robot.TurnRight()',
            note: 'turn to the next way',
            tone: 'blue',
            role: 'move',
            why: 'The robot turns as the card ticks, so heading and card stay in step.',
          },
          {
            match: 'continue',
            note: 'next way on this card',
            tone: 'teal',
            role: 'guard',
            why: 'Skips the move entirely.',
          },
          {
            match: 'if !robot.Move() {',
            note: 'bump: a wall',
            tone: 'red',
            role: 'compare',
            why: 'The only way to find a wall is to try moving into it: 12 bumps here.',
          },
          {
            match: 'robot.TurnRight()',
            note: 'turn to the next way',
            tone: 'blue',
            role: 'move',
            why: 'A bump leaves the robot where it was, ready for the next way.',
          },
          {
            match: 'continue',
            note: 'next way on this card',
            tone: 'red',
            role: 'guard',
            why: 'Nothing new to push.',
          },
          {
            match: 'visited[position] = true',
            note: 'write the new square down…',
            tone: 'green',
            role: 'store',
            why: 'So no later card ever steps in again.',
          },
          {
            match: 'robot.Clean()',
            note: '…and clean it',
            tone: 'green',
            role: 'update',
            why: '6 cleans in all, the same as the recursive way.',
          },
          {
            match:
              'stack = append(stack, cleaningFrame{row: nextRow, column: nextColumn, direction: direction})',
            note: 'push a new card on top',
            tone: 'green',
            role: 'push',
            why: 'Where the recursive way would call itself; the card keeps the heading it arrived with.',
          },
        ],
        cost: {
          time: 'each square: 4 tries and one back-up → O(C) presses',
          space: 'the notebook and the card stack → O(C)',
        },
      },
    },
  ],
};

export default spec;
