import type { GridScene, ScribbleSpec } from '../../../spec/scribbleSpec';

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

const board = [
  ['X', 'X', '.', '.', 'X'],
  ['.', '.', '.', '.', 'X'],
  ['X', '.', 'X', '.', 'X'],
  ['X', '.', '.', '.', '.'],
];

const afterShip1 = [
  ['.', '.', '.', '.', 'X'],
  ['.', '.', '.', '.', 'X'],
  ['X', '.', 'X', '.', 'X'],
  ['X', '.', '.', '.', '.'],
];

const afterShip2 = [
  ['.', '.', '.', '.', '.'],
  ['.', '.', '.', '.', '.'],
  ['X', '.', 'X', '.', '.'],
  ['X', '.', '.', '.', '.'],
];

const water = [
  ['.', '.', '.', '.', '.'],
  ['.', '.', '.', '.', '.'],
  ['.', '.', '.', '.', '.'],
  ['.', '.', '.', '.', '.'],
];

const base: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3', '4'],
};

const ship1 = { r: 0, c: 0, c2: 1, tone: 'faint', style: 'done' } as const;
const ship2 = { r: 0, c: 4, r2: 2, tone: 'faint', style: 'done' } as const;
const ship3 = { r: 2, c: 0, r2: 3, tone: 'faint', style: 'done' } as const;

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
    {
      id: 'ships-3-4',
      label: 'Ships 3 and 4',
      title: 'Two more ships, then only water',
      tone: 'green',
      body: [
        'Row 1 is all water now, even (1, 4), which was an X before ship 2 sank. The scan walks straight past it.',
        'Row 2 holds two ships that are still afloat: one standing down at the left, and a [[green|one-square ship]] in the middle.',
      ],
      note: 'The Go queue keeps served squares behind a moving head until the ship is done; the strip shows only the waiting ones.',
      scene: {
        ...base,
        headline: 'Rows 0 and 1 are water now',
        cells: afterShip2,
        frames: [
          {
            hint: 'Row 1: all water, even (1, 4), sunk with ship 2. Nothing to count.',
            marks: [
              ship1,
              ship2,
              { r: 1, c: 4, tone: 'teal', style: 'ring' },
              { r: 2, c: 0, r2: 3, tone: 'blue', style: 'fill' },
              { r: 2, c: 2, tone: 'blue', style: 'fill' },
            ],
            strip: { label: 'queue', items: [] },
            board: [{ label: 'ships', value: '2', tone: 'pink' }],
          },
          {
            hint: '(2, 0) is an X: ship 3! Sink it and queue it.',
            values: [
              ['.', '.', '.', '.', '.'],
              ['.', '.', '.', '.', '.'],
              ['.', '.', 'X', '.', '.'],
              ['X', '.', '.', '.', '.'],
            ],
            marks: [
              ship1,
              ship2,
              { r: 2, c: 0, tone: 'green', style: 'ring' },
              { r: 3, c: 0, tone: 'blue', style: 'fill' },
              { r: 2, c: 2, tone: 'blue', style: 'fill' },
            ],
            strip: { label: 'queue', items: ['2,0'] },
            board: [{ label: 'ships', value: '3', tone: 'pink' }],
          },
          {
            hint: 'Serve (2, 0): the square below, (3, 0), is an X. Sink it and queue it.',
            values: [
              ['.', '.', '.', '.', '.'],
              ['.', '.', '.', '.', '.'],
              ['.', '.', 'X', '.', '.'],
              ['.', '.', '.', '.', '.'],
            ],
            marks: [
              ship1,
              ship2,
              { r: 2, c: 0, tone: 'purple', style: 'ring' },
              { r: 3, c: 0, tone: 'orange', style: 'fill' },
              { r: 2, c: 2, tone: 'blue', style: 'fill' },
            ],
            arrows: [{ from: [2, 0], to: [3, 0], tone: 'orange' }],
            strip: { label: 'queue', items: ['3,0'] },
            board: [
              { label: 'ships', value: '3', tone: 'pink' },
              { label: 'serving', value: '(2, 0)', tone: 'purple' },
            ],
          },
          {
            hint: 'Serve (3, 0): no X on any side. Queue empty: ship 3 is sunk.',
            marks: [
              ship1,
              ship2,
              ship3,
              { r: 3, c: 0, tone: 'purple', style: 'ring' },
              { r: 2, c: 2, tone: 'blue', style: 'fill' },
            ],
            strip: { label: 'queue', items: [] },
            board: [
              { label: 'ships', value: '3', tone: 'pink' },
              { label: 'serving', value: '(3, 0)', tone: 'purple' },
            ],
          },
          {
            hint: 'The scan moves on: (2, 1) is water, (2, 2) is an X. Ship 4! Sink it, queue it.',
            values: water,
            marks: [ship1, ship2, ship3, { r: 2, c: 2, tone: 'green', style: 'ring' }],
            strip: { label: 'queue', items: ['2,2'] },
            board: [{ label: 'ships', value: '4', tone: 'pink' }],
          },
          {
            hint: 'Serve (2, 2): water on all four sides. Queue empty: ship 4 is sunk.',
            marks: [ship1, ship2, ship3, { r: 2, c: 2, tone: 'purple', style: 'ring' }],
            strip: { label: 'queue', items: [] },
            board: [
              { label: 'ships', value: '4', tone: 'pink' },
              { label: 'serving', value: '(2, 2)', tone: 'purple' },
            ],
            say: { text: 'a one-square ship sinks at once', tone: 'green' },
          },
          {
            hint: 'The scan reads the rest, (2, 4) and (3, 0) too: all water now. 4 ships.',
            marks: [
              ship1,
              ship2,
              ship3,
              { r: 2, c: 2, tone: 'faint', style: 'done' },
              { r: 2, c: 4, tone: 'teal', style: 'ring' },
              { r: 3, c: 0, tone: 'teal', style: 'ring' },
            ],
            strip: { label: 'queue', items: [] },
            board: [{ label: 'ships', value: '4', tone: 'pink' }],
            say: { text: 'scan done: four ships counted', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Four ships, and a photo of water',
      tone: 'pink',
      body: [
        'Four times the scan met an X that was not sunk yet, so there are [[pink|4]] ships: one across the top-left, two standing down, and the one-square ship at (2, 2).',
        'The price: the photo it was given is now [[red|all water]]. The main way leaves it untouched.',
      ],
      note: 'Answer: 4.',
      scene: {
        ...base,
        headline: 'Four ships, each counted once',
        cells: board,
        frames: [
          {
            hint: 'Each green ring is the square where a ship was counted, then sunk.',
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'blue', style: 'fill' },
              { r: 0, c: 4, r2: 2, tone: 'orange', style: 'fill' },
              { r: 2, c: 0, r2: 3, tone: 'purple', style: 'fill' },
              { r: 2, c: 2, tone: 'teal', style: 'fill' },
              { r: 0, c: 0, tone: 'green', style: 'ring' },
              { r: 0, c: 4, tone: 'green', style: 'ring' },
              { r: 2, c: 0, tone: 'green', style: 'ring' },
              { r: 2, c: 2, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '4 ships', tone: 'pink' }],
          },
          {
            hint: 'But after the count, every X on the board has been turned into water.',
            values: water,
            fresh: true,
            marks: [{ r: 0, c: 0, r2: 3, c2: 4, tone: 'teal', style: 'fill' }],
            board: [
              { label: 'answer', value: '4 ships', tone: 'pink' },
              { label: 'board', value: 'all water', tone: 'red' },
            ],
            say: { text: 'the photo was rewritten', tone: 'red' },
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
        'Two loops scan the photo. A fresh X adds a ship, turns to water, and starts a queue; the inner loop serves the queue and sinks every X beside a served square.',
      ],
      note: 'A square is sunk when it **joins** the queue, so it can never be queued twice.',
      scene: {
        kind: 'code',
        code: "func countBattleships(board [][]byte) int {\n\tif len(board) == 0 || len(board[0]) == 0 {\n\t\treturn 0\n\t}\n\trows, columns := len(board), len(board[0])\n\tships := 0\n\tdirections := [][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}}\n\tfor row := 0; row < rows; row++ {\n\t\tfor column := 0; column < columns; column++ {\n\t\t\tif board[row][column] != 'X' {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tships++\n\t\t\tboard[row][column] = '.'\n\t\t\tqueue := [][2]int{{row, column}}\n\t\t\tfor head := 0; head < len(queue); head++ {\n\t\t\t\tcurrent := queue[head]\n\t\t\t\tfor _, direction := range directions {\n\t\t\t\t\tnextRow, nextColumn := current[0]+direction[0], current[1]+direction[1]\n\t\t\t\t\tif nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns || board[nextRow][nextColumn] != 'X' {\n\t\t\t\t\t\tcontinue\n\t\t\t\t\t}\n\t\t\t\t\tboard[nextRow][nextColumn] = '.'\n\t\t\t\t\tqueue = append(queue, [2]int{nextRow, nextColumn})\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t}\n\treturn ships\n}\n",
        notes: [
          {
            match: 'if len(board) == 0',
            note: 'no board: no ships',
            tone: 'teal',
            role: 'guard',
            why: 'An empty board has no row 0 to measure, so we answer 0 before reading board[0].',
          },
          {
            match: 'return 0',
            note: 'zero ships',
            tone: 'teal',
            role: 'result',
            why: 'The empty case is settled here, before any scanning starts.',
          },
          {
            match: 'rows, columns :=',
            note: 'board size: 4 rows, 5 columns',
            tone: 'blue',
            role: 'setup',
            why: 'The flood fill checks every neighbour against these edges, so we measure the board once up front.',
          },
          {
            match: 'ships := 0',
            note: 'ships counted so far',
            tone: 'pink',
            role: 'setup',
            why: 'One tick per ship we discover; each ship is counted the moment we first touch it.',
          },
          {
            match: 'directions := ',
            note: 'down, up, right, left',
            tone: 'orange',
            role: 'setup',
            why: 'A ship can stretch any way from the square we land on, so the fill must look at all four sides.',
          },
          {
            match: 'for row := 0',
            note: 'scan rows top to bottom',
            tone: 'blue',
            role: 'loop',
            why: 'The scan visits every square once; any X still standing when we reach it must be a brand-new ship.',
          },
          {
            match: 'for column := 0',
            note: 'each square left to right',
            tone: 'blue',
            role: 'loop',
            why: 'Together with the row loop this walks all 20 squares of the 4 × 5 board.',
          },
          {
            match: "!= 'X' {",
            note: 'water (or sunk): nothing to do',
            tone: 'teal',
            role: 'branch',
            why: 'Squares we already sank now read as water, so later parts of a counted ship fall through here for free.',
          },
          {
            match: 'continue',
            note: 'move on to the next square',
            tone: 'teal',
            role: 'guard',
            why: 'Nothing to count or sink here, so skip straight to the next square of the scan.',
          },
          {
            match: 'ships++',
            note: 'a fresh X: one more ship',
            tone: 'pink',
            role: 'update',
            why: 'Any X still standing was never reached by an earlier fill, so it belongs to a ship we have not counted.',
          },
          {
            match: "board[row][column] = '.'",
            note: 'sink it right away',
            tone: 'orange',
            role: 'store',
            why: 'Sinking before queueing means no square is ever queued twice. The cost: this method **rewrites the board**.',
          },
          {
            match: 'queue := [][2]int',
            note: 'its squares still to look around',
            tone: 'purple',
            role: 'push',
            why: 'A fresh queue per ship holds the squares whose sides we still have to check, starting with this one.',
          },
          {
            match: 'for head := 0',
            note: 'serve the queue front to back',
            tone: 'purple',
            role: 'loop',
            why: 'The head index walks the slice while new squares join its end, so the loop stops once the whole ship is sunk.',
          },
          {
            match: 'current := queue[head]',
            note: 'the square being served',
            tone: 'purple',
            role: 'pop',
            why: 'Reading at head instead of cutting the slice keeps the queue simple; head says who is served next.',
          },
          {
            match: 'for _, direction := range',
            note: 'try its four sides',
            tone: 'orange',
            role: 'loop',
            why: 'Every side of the served square might hold the next piece of the same ship.',
          },
          {
            match: 'nextRow, nextColumn :=',
            note: 'the square one step that way',
            tone: 'orange',
            role: 'move',
            why: 'Adding the step to the served square gives the neighbour we are about to test.',
          },
          {
            match: 'nextRow < 0 ||',
            note: 'off the board, or not an X: skip',
            tone: 'teal',
            role: 'guard',
            why: 'Edges must be checked before indexing, and water or already-sunk squares add nothing to this ship.',
          },
          {
            match: 'continue',
            note: 'nothing to sink on that side',
            tone: 'teal',
            role: 'guard',
            why: 'Skip to the next side; only standing X squares join the fill.',
          },
          {
            match: "board[nextRow][nextColumn] = '.'",
            note: 'an X beside it: sink it…',
            tone: 'orange',
            role: 'store',
            why: 'It touches the ship, so it is the same ship: sink it now so the outer scan never counts it again.',
          },
          {
            match: 'queue = append(queue',
            note: '…and queue it',
            tone: 'purple',
            role: 'push',
            why: 'Its own sides still need a look, so it waits at the back of the queue for its turn.',
          },
          {
            match: 'return ships',
            note: '4 ships on our board',
            tone: 'pink',
            role: 'result',
            why: 'Every ship was counted once, at the first square the scan reached, and then sunk whole.',
          },
        ],
        cost: {
          time: 'each square is scanned and sunk once → O(R·C)',
          space: 'the queue holds one ship → O(max(R, C))',
        },
      },
    },
  ],
};

export default spec;
