import type { GridFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: room [[1,1,0],[1,1,1],[0,1,0]] (1 = open), robot starts at the
   bottom-middle square facing up → cleans all 6 open squares; the judge
   prints [[2,2,0],[2,2,2],[0,2,0]]. Rows/cols are labelled with the robot's
   own relative coordinates: its start is (0, 0). */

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
  title: 'How Robot Room Cleaner works',
  kicker: 'A blindfolded robot vacuum, four buttons, and a notebook',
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
        footer: 'move() → false means “bump!” — and the robot stays put.',
      },
    },
    {
      id: 'map',
      label: 'Its own map',
      title: 'Call the start (0, 0)',
      tone: 'blue',
      body: [
        'We can see the room: 6 open squares and 3 grey walls. The robot can’t — so it invents its own coordinates.',
        'Its start is **(0, 0)**. One square up is row −1, one square left is column −1. Every square it cleans goes into a [[green|notebook]] under those numbers.',
      ],
      note: 'The labels on the grid are the robot’s numbers, not the room’s.',
      scene: {
        kind: 'grid',
        headline: 'The robot’s own coordinates',
        rowLabels,
        colLabels,
        cells: [
          [_, _, _],
          [_, _, _],
          [_, 'R↑', _],
        ],
        frames: [
          {
            hint: 'What we see: the robot (R) at the bottom middle, facing up. Grey = wall.',
            marks: [...walls, { r: 2, c: 1, tone: 'teal', style: 'ring' }],
          },
          {
            hint: 'What the robot knows: only its own square, which it calls (0, 0).',
            values: [
              ['?', '?', '?'],
              ['?', '?', '?'],
              ['?', '0,0', '?'],
            ],
            marks: [{ r: 2, c: 1, tone: 'teal', style: 'ring' }],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Bounce or explore',
      title: 'Bounce around, or explore?',
      tone: 'pink',
      body: [
        'Bouncing off walls at random cleans a lot — but it might miss a corner, and it never knows when it is finished.',
        'Better: explore like a maze-solver. Go as far as you can, and when every way is blocked or already clean, [[orange|back up]] one square and try the next way.',
      ],
      note: 'That plan is depth-first search (DFS) with backtracking.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to clean',
        cards: [
          {
            title: 'Random bounces',
            lines: ['bump, turn, repeat', 'may miss a corner', 'never knows it’s done'],
            value: '???',
            tone: 'red',
            icon: 'robot',
          },
          {
            title: 'Explore, back up',
            lines: ['remember cleaned squares', 'try all 4 ways each time', 'back up when stuck'],
            value: 'DFS',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'back-up',
      label: 'The back-up dance',
      title: 'Backing up without eyes',
      tone: 'orange',
      body: [
        'At every square the robot tries **4 ways**: straight ahead, then a right turn, another, another. After 4 right turns it faces exactly where it started.',
        'To back up it does a little dance: [[orange|turn right twice]] (now facing back), move, turn right twice again. It is on the old square, facing the old way.',
      ],
      note: 'Facing the old way matters: the old square then carries on with its next direction.',
      scene: {
        kind: 'story',
        headline: 'Back up one square',
        props: [
          { icon: 'robot', label: 'Right, right', sub: 'now facing back', tone: 'orange' },
          { icon: 'stairs', label: 'move()', sub: 'one square back', tone: 'orange' },
          { icon: 'robot', label: 'Right, right', sub: 'facing as before', tone: 'orange' },
          { icon: 'flag', label: 'Carry on', sub: 'try the next way', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'orange' },
          { from: 1, to: 2, tone: 'orange' },
          { from: 2, to: 3, tone: 'green' },
        ],
        footer: 'Four right turns = facing forward again.',
      },
    },
    {
      id: 'clean',
      label: 'Clean the room',
      title: 'Explore, bump, back up',
      tone: 'green',
      body: [
        'Numbers show the order squares get cleaned. [[teal|Teal]] arrows are moves into new squares, [[orange|orange]] arrows are back-ups, and a [[red|red]] ring is a bump.',
        'The little arrow next to the robot’s number shows which way it faces. Already-cleaned squares are skipped without even trying to move.',
      ],
      note: 'The robot tries ways in clockwise order: ahead, right, behind, left.',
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
            hint: 'Start (0, 0), facing up: write it in the notebook and clean it.',
            marks: [...walls, { r: 2, c: 1, tone: 'teal', style: 'ring' }],
            board: [{ label: 'cleaned', value: '1', tone: 'green' }],
          },
          {
            hint: 'Ahead (up): (−1, 0) is new and move() works. Clean it.',
            values: [
              [_, _, _],
              [_, '2↑', _],
              [_, 1, _],
            ],
            fresh: true,
            marks: [...walls, { r: 1, c: 1, tone: 'teal', style: 'ring' }],
            arrows: [{ from: [2, 1], to: [1, 1], tone: 'teal' }],
            board: [{ label: 'cleaned', value: '2', tone: 'green' }],
          },
          {
            hint: 'Up again to (−2, 0). Clean it.',
            values: [
              [_, '3↑', _],
              [_, 2, _],
              [_, 1, _],
            ],
            fresh: true,
            marks: [...walls, { r: 0, c: 1, tone: 'teal', style: 'ring' }],
            arrows: [{ from: [1, 1], to: [0, 1], tone: 'teal' }],
            board: [{ label: 'cleaned', value: '3', tone: 'green' }],
          },
          {
            hint: 'Up: bump (the edge). Right: bump (a wall). Behind is already clean — skip it.',
            values: [
              [_, '3↓', _],
              [_, 2, _],
              [_, 1, _],
            ],
            fresh: true,
            marks: [
              ...walls,
              { r: 0, c: 1, tone: 'teal', style: 'ring' },
              { r: 0, c: 2, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'cleaned', value: '3', tone: 'green' }],
          },
          {
            hint: 'Left: (−2, −1) is new. Move in and clean it.',
            values: [
              ['4←', 3, _],
              [_, 2, _],
              [_, 1, _],
            ],
            fresh: true,
            marks: [...walls, { r: 0, c: 0, tone: 'teal', style: 'ring' }],
            arrows: [{ from: [0, 1], to: [0, 0], tone: 'teal' }],
            board: [{ label: 'cleaned', value: '4', tone: 'green' }],
          },
          {
            hint: 'Facing left: bump. Up: bump. Right is clean. Down: (−1, −1) is new — clean it.',
            values: [
              [4, 3, _],
              ['5↓', 2, _],
              [_, 1, _],
            ],
            fresh: true,
            marks: [...walls, { r: 1, c: 0, tone: 'teal', style: 'ring' }],
            arrows: [{ from: [0, 0], to: [1, 0], tone: 'teal' }],
            board: [{ label: 'cleaned', value: '5', tone: 'green' }],
          },
          {
            hint: 'Down: bump (wall). Left: bump. Up and right are both clean. Dead end!',
            values: [
              [4, 3, _],
              ['5→', 2, _],
              [_, 1, _],
            ],
            fresh: true,
            marks: [
              ...walls,
              { r: 1, c: 0, tone: 'teal', style: 'ring' },
              { r: 2, c: 0, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'cleaned', value: '5', tone: 'green' }],
          },
          {
            hint: 'Back-up dance to (−2, −1). It has already tried all 4 ways there too.',
            values: [
              ['4↓', 3, _],
              [5, 2, _],
              [_, 1, _],
            ],
            fresh: true,
            marks: [...walls, { r: 0, c: 0, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [1, 0], to: [0, 0], tone: 'orange', label: 'back' }],
            board: [{ label: 'cleaned', value: '5', tone: 'green' }],
          },
          {
            hint: 'Back up to (−2, 0): finished there as well. Back up again to (−1, 0).',
            values: [
              [4, 3, _],
              [5, '2↑', _],
              [_, 1, _],
            ],
            fresh: true,
            marks: [...walls, { r: 1, c: 1, tone: 'orange', style: 'ring' }],
            arrows: [
              { from: [0, 0], to: [0, 1], tone: 'orange' },
              { from: [0, 1], to: [1, 1], tone: 'orange' },
            ],
            board: [{ label: 'cleaned', value: '5', tone: 'green' }],
          },
          {
            hint: '(−1, 0) carries on with its next way, right: (−1, 1) is new. Clean it.',
            values: [
              [4, 3, _],
              [5, 2, '6→'],
              [_, 1, _],
            ],
            fresh: true,
            marks: [...walls, { r: 1, c: 2, tone: 'teal', style: 'ring' }],
            arrows: [{ from: [1, 1], to: [1, 2], tone: 'teal' }],
            board: [{ label: 'cleaned', value: '6', tone: 'green' }],
          },
          {
            hint: 'Right: bump. Down: bump. Left is clean. Up: bump. Back up to (−1, 0).',
            values: [
              [4, 3, _],
              [5, '2→', 6],
              [_, 1, _],
            ],
            fresh: true,
            marks: [
              ...walls,
              { r: 2, c: 2, tone: 'red', style: 'ring' },
              { r: 0, c: 2, tone: 'red', style: 'ring' },
            ],
            arrows: [{ from: [1, 2], to: [1, 1], tone: 'orange', label: 'back' }],
            board: [{ label: 'cleaned', value: '6', tone: 'green' }],
          },
          {
            hint: '(−1, 0) tries down and left: both clean. Back up to the start.',
            values: [
              [4, 3, _],
              [5, 2, 6],
              [_, '1↑', _],
            ],
            fresh: true,
            marks: [...walls, { r: 2, c: 1, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [1, 1], to: [2, 1], tone: 'orange', label: 'back' }],
            board: [{ label: 'cleaned', value: '6', tone: 'green' }],
          },
          {
            hint: 'The start tries right, down, left: bump, bump, bump. Nothing left to try — done!',
            marks: [
              ...walls,
              { r: 2, c: 1, tone: 'teal', style: 'ring' },
              { r: 2, c: 2, tone: 'red', style: 'ring' },
              { r: 2, c: 0, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'cleaned', value: '6', tone: 'pink' }],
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
        'The robot never saw the room, yet it touched every open square and ended where it began.',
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
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The notebook is a map from (row, col) to true. The recursion is the exploring, and the five turns at the bottom are the back-up dance plus the turn to the next way.',
      ],
      note: 'Each open square is cleaned once and tries 4 ways, so the work grows with the room.',
      scene: {
        kind: 'code',
        code: 'type Robot interface {\n\tMove() bool\n\tTurnLeft()\n\tTurnRight()\n\tClean()\n}\n\nfunc cleanRoom(robot Robot) {\n\tdirs := [4][2]int{{-1, 0}, {0, 1}, {1, 0}, {0, -1}}\n\tvis := map[[2]int]bool{}\n\tbtCleanRoom(robot, dirs, vis, 0, 0, 0)\n}\n\nfunc btCleanRoom(robot Robot, dirs [4][2]int, vis map[[2]int]bool, r, c, d int) {\n\tvis[[2]int{r, c}] = true\n\trobot.Clean()\n\tfor i := 0; i < 4; i++ {\n\t\tnd := (d + i) % 4\n\t\tnr, nc := r+dirs[nd][0], c+dirs[nd][1]\n\t\tif !vis[[2]int{nr, nc}] && robot.Move() {\n\t\t\tbtCleanRoom(robot, dirs, vis, nr, nc, nd)\n\t\t\trobot.TurnRight()\n\t\t\trobot.TurnRight()\n\t\t\trobot.Move()\n\t\t\trobot.TurnRight()\n\t\t\trobot.TurnRight()\n\t\t}\n\t\trobot.TurnRight()\n\t}\n}\n',
        notes: [
          {
            match: 'Move() bool',
            note: 'button: step forward, false on a wall',
            tone: 'teal',
            role: 'setup',
            why: 'The only way the robot learns about walls is Move saying false.',
          },
          {
            match: 'TurnLeft()',
            note: 'button: quarter turn left',
            tone: 'blue',
            role: 'setup',
            why: 'Turning changes the way the robot faces, not its square; this solution never needs it.',
          },
          {
            match: 'TurnRight()',
            note: 'button: quarter turn right',
            tone: 'blue',
            role: 'setup',
            why: 'Four right turns try every way and bring the robot back to its old heading.',
          },
          {
            match: 'Clean()',
            note: 'button: clean this square',
            tone: 'green',
            role: 'setup',
            why: 'Cleaning is the job; it is pressed once per square.',
          },
          {
            match: 'dirs := [4][2]int{{-1, 0}, {0, 1}, {1, 0}, {0, -1}}',
            note: 'up, right, down, left — clockwise',
            tone: 'blue',
            role: 'setup',
            why: 'Clockwise order matches turning right, so direction d + 1 is one right turn after d.',
          },
          {
            match: 'vis := map[[2]int]bool{}',
            note: 'the notebook of cleaned squares',
            tone: 'green',
            role: 'setup',
            why: 'With no map, the robot remembers squares by its own made-up coordinates.',
          },
          {
            match: 'btCleanRoom(robot, dirs, vis, 0, 0, 0)',
            note: 'start at (0, 0), facing up',
            tone: 'teal',
            role: 'recurse',
            why: 'The start is called (0, 0) and the robot’s first heading is called up.',
          },
          {
            match: 'vis[[2]int{r, c}] = true',
            note: 'write this square down…',
            tone: 'green',
            role: 'store',
            why: 'Noted first, so no later path tries to come back here.',
          },
          {
            match: 'robot.Clean()',
            note: '…and clean it',
            tone: 'green',
            role: 'update',
            why: 'Each open square is cleaned exactly once.',
          },
          {
            match: 'for i := 0; i < 4; i++ {',
            note: 'try all 4 ways',
            tone: 'blue',
            role: 'loop',
            why: 'Every square has four neighbours; the robot checks each once.',
          },
          {
            match: 'nd := (d + i) % 4',
            note: '4 ways, starting straight ahead',
            tone: 'blue',
            role: 'setup',
            why: 'i right turns after the current heading; % 4 wraps left back round to up.',
          },
          {
            match: 'nr, nc := r+dirs[nd][0], c+dirs[nd][1]',
            note: 'the square that way',
            tone: 'blue',
            role: 'setup',
            why: 'Lets the robot check its notebook before even trying to move.',
          },
          {
            match: 'if !vis[[2]int{nr, nc}] && robot.Move() {',
            note: 'new square, and no bump? go in',
            tone: 'teal',
            role: 'branch',
            why: 'Cleaned squares are skipped without moving; Move false is a bump into a grey wall.',
          },
          {
            match: 'btCleanRoom(robot, dirs, vis, nr, nc, nd)',
            note: 'explore everything from there first',
            tone: 'teal',
            role: 'recurse',
            why: 'The robot finishes the whole area behind this square before trying the next way.',
          },
          {
            match: 'robot.TurnRight()',
            note: 'back-up dance: right…',
            tone: 'orange',
            role: 'move',
            why: 'Two right turns face the robot back the way it came.',
          },
          {
            match: 'robot.TurnRight()',
            note: '…right (now facing back)',
            tone: 'orange',
            role: 'move',
            why: 'Now the old square is straight ahead.',
          },
          {
            match: 'robot.Move()',
            note: 'step back to the old square',
            tone: 'orange',
            role: 'move',
            why: 'This undoes the move in, so the robot stands where this call began.',
          },
          {
            match: 'robot.TurnRight()',
            note: 'right…',
            tone: 'orange',
            role: 'move',
            why: 'Two more right turns restore the old heading…',
          },
          {
            match: 'robot.TurnRight()',
            note: '…right (facing the old way)',
            tone: 'orange',
            role: 'move',
            why: '…so the loop’s turn below points at the correct next way.',
          },
          {
            match: 'robot.TurnRight()',
            note: 'quarter turn: next way to try',
            tone: 'blue',
            role: 'move',
            why: 'After 4 of these the robot faces exactly where it started, ready to back up.',
          },
        ],
        cost: {
          time: 'each open square cleaned once, 4 tries each → O(cells)',
          space: 'notebook + how deep the exploring goes → O(cells)',
        },
      },
    },
  ],
};

export default spec;
