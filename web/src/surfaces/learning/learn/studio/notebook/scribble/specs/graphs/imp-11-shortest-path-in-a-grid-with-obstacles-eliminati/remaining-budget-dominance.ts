import type { GridFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: grid [[0,0,0,1],[0,1,1,1],[0,0,1,0]], k = 1 → 5 moves.
 * Traced (instrumented Go run). best[r][c] = most passes any clone brought there
 * (blank = −1). Directions: right, down, left, up.
 *   move 1: (0,1)=1, (1,0)=1                     [(0,1) → back to (0,0) with 1: 1 ≤ 1, away]
 *   move 2: (0,2)=1, smash (1,1)=0; (1,0)→(1,1) with 0: 0 ≤ 0, away; (2,0)=1
 *   move 3: smash (0,3)=0, (1,2)=0; (1,1)→(2,1)=0, (1,0)/(0,1) away (they hold 1);
 *           (2,0)→(2,1) with 1 > 0 → let in, best(2,1) = 1 (queued twice)
 *   move 4: (0,3),(1,2) and the 0-pass (2,1) clone are stuck; the 1-pass (2,1)
 *           clone smashes (2,2) = 0
 *   move 5: (2,2) → exit (2,3) → return 5.
 * States queued: 11 here vs 16 for the reference two-floor BFS.
 */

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

const labels = { rowLabels: ['0', '1', '2'], colLabels: ['0', '1', '2', '3'] };

const spec: ScribbleSpec = {
  itemId: 'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati',
  solution: {
    approachId: 'remaining-budget-dominance',
    label: 'Remaining-budget dominance',
    file: 'variants/remaining-budget-dominance.go',
  },
  title: 'Wall-pass BFS with best-pass notes',
  kicker: 'One number per square: the most passes anyone has brought there',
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
        footer: 'This time each square remembers the most passes seen there.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two floors, or one number?',
      tone: 'pink',
      body: [
        'The main way gives every square a copy for each number of passes left — two floors when k = 1 — and visits each copy once.',
        'This way keeps [[green|one number per square]]: the most passes any clone has brought there. A clone that shows up with **no more** than that is turned away. The worst case is the same, O(R·C·K), but fewer clones get queued.',
      ],
      note: 'Clones still spread one move at a time (BFS), so whoever gets somewhere first got there by a shortest walk.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to say “been here”',
        cards: [
          {
            title: 'Two floors',
            lines: ['a copy per passes left', 'each copy visited once', 'the main way'],
            value: 'k + 1 maps',
            tone: 'blue',
            icon: 'map',
          },
          {
            title: 'Best passes',
            lines: ['one number per square', 'most passes seen there', 'poorer clones turned away'],
            value: '1 map',
            tone: 'green',
            icon: 'ticket',
            wins: true,
          },
        ],
        footer: 'Here we follow the best-passes notes.',
      },
    },
    {
      id: 'rule',
      label: 'The rule',
      title: 'Later and poorer? Turned away',
      tone: 'orange',
      body: [
        'Clones are handled in order of moves taken, so a clone reaching a square has taken **at least as many** moves as the one that wrote its number.',
        'If it also carries **no more** passes, anything it could do next, the earlier clone can do just as soon or sooner. It has nothing new to offer — so drop it.',
      ],
      note: 'In the code: skip when remaining ≤ best[row][col]. A blank square counts as −1, so the first visitor always gets in.',
      scene: {
        kind: 'cards',
        headline: 'A clone reaches a square that says “0”',
        cards: [
          {
            title: 'Brings 0',
            lines: ['no more than 0 passes', 'the first clone did as well', 'turned away'],
            value: 'skip',
            tone: 'red',
            icon: 'lock',
          },
          {
            title: 'Brings 1',
            lines: ['more passes than before', 'might smash a new wall', 'let in, write 1'],
            value: 'keep',
            tone: 'green',
            icon: 'key',
            wins: true,
          },
        ],
        footer: 'Both really happen on our maze: at (1, 1) and at (2, 1).',
      },
    },
    {
      id: 'spread',
      label: 'Moves 1 to 3',
      title: 'Spread out, write the best',
      tone: 'green',
      body: [
        'Numbers are the passes written on each square; blank means no clone yet. [[green|Green]] arrows are normal steps, [[orange|orange]] ones smash a wall, and [[red|red]] ones are turned away.',
        'Each clone tries right, down, left, up — in that order.',
      ],
      note: 'Watch square (2, 1): it is the square that tricked the plain BFS.',
      scene: {
        kind: 'grid',
        headline: 'Passes written on each square',
        ...labels,
        cells: [
          [1, _, _, _],
          [_, _, _, _],
          [_, _, _, _],
        ],
        frames: [
          {
            hint: 'Start at (0, 0) holding 1 pass: write 1 there. Blank = no clone yet.',
            marks: [...mazeWalls, { r: 0, c: 0, tone: 'teal', style: 'ring' }],
            board: [
              { label: 'move', value: '0', tone: 'green' },
              { label: 'queued', value: '1 clone', tone: 'yellow' },
            ],
          },
          {
            hint: 'Move 1: right to (0, 1) and down to (1, 0), each with 1 pass. Write 1 on both.',
            values: [
              [1, 1, _, _],
              [1, _, _, _],
              [_, _, _, _],
            ],
            marks: mazeWalls,
            arrows: [
              { from: [0, 0], to: [0, 1], tone: 'green' },
              { from: [0, 0], to: [1, 0], tone: 'green' },
            ],
            board: [
              { label: 'move', value: '1', tone: 'green' },
              { label: 'queued', value: '2 clones', tone: 'yellow' },
            ],
          },
          {
            hint: 'Move 2, from (0, 1): right to (0, 2) with 1; smash down into (1, 1), arriving with 0.',
            values: [
              [1, 1, 1, _],
              [1, 0, _, _],
              [_, _, _, _],
            ],
            marks: [...mazeWalls, { r: 1, c: 1, tone: 'orange', style: 'ring' }],
            arrows: [
              { from: [0, 1], to: [0, 2], tone: 'green' },
              { from: [0, 1], to: [1, 1], tone: 'orange', label: 'smash' },
            ],
            board: [{ label: 'move', value: '2', tone: 'green' }],
          },
          {
            hint: 'From (1, 0): smashing into (1, 1) also leaves 0. 0 is not more than 0 — turned away.',
            marks: [...mazeWalls, { r: 1, c: 1, tone: 'red', style: 'ring' }],
            arrows: [{ from: [1, 0], to: [1, 1], tone: 'red', label: 'away' }],
            board: [
              { label: 'move', value: '2', tone: 'green' },
              { label: 'brings', value: '0 passes', tone: 'red' },
              { label: 'written', value: '0', tone: 'red' },
            ],
          },
          {
            hint: 'Then down to (2, 0) with 1 pass: write 1. Three clones wait for move 3.',
            values: [
              [1, 1, 1, _],
              [1, 0, _, _],
              [1, _, _, _],
            ],
            marks: mazeWalls,
            arrows: [{ from: [1, 0], to: [2, 0], tone: 'green' }],
            board: [
              { label: 'move', value: '2', tone: 'green' },
              { label: 'queued', value: '3 clones', tone: 'yellow' },
            ],
          },
          {
            hint: 'Move 3, from (0, 2): smash right into (0, 3) and down into (1, 2). Both arrive with 0.',
            values: [
              [1, 1, 1, 0],
              [1, 0, 0, _],
              [1, _, _, _],
            ],
            marks: mazeWalls,
            arrows: [
              { from: [0, 2], to: [0, 3], tone: 'orange' },
              { from: [0, 2], to: [1, 2], tone: 'orange' },
            ],
            board: [{ label: 'move', value: '3', tone: 'green' }],
          },
          {
            hint: 'From the rubble at (1, 1), 0 passes: down to (2, 1), blank, so write 0.',
            values: [
              [1, 1, 1, 0],
              [1, 0, 0, _],
              [1, 0, _, _],
            ],
            marks: [...mazeWalls, { r: 2, c: 1, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [1, 1], to: [2, 1], tone: 'green' }],
            board: [
              { label: 'move', value: '3', tone: 'green' },
              { label: 'brings', value: '0 passes', tone: 'orange' },
            ],
          },
          {
            hint: 'It also tries left (1, 0) and up (0, 1). Both say 1, and it brings 0 — turned away.',
            marks: [
              ...mazeWalls,
              { r: 1, c: 0, tone: 'red', style: 'ring' },
              { r: 0, c: 1, tone: 'red', style: 'ring' },
            ],
            arrows: [
              { from: [1, 1], to: [1, 0], tone: 'red', label: 'away' },
              { from: [1, 1], to: [0, 1], tone: 'red', label: 'away' },
            ],
            board: [
              { label: 'move', value: '3', tone: 'green' },
              { label: 'brings', value: '0 passes', tone: 'red' },
              { label: 'written', value: '1', tone: 'red' },
            ],
          },
          {
            hint: 'From (2, 0) with 1 pass: right to (2, 1), which says 0. 1 > 0 — let it in, write 1!',
            values: [
              [1, 1, 1, 0],
              [1, 0, 0, _],
              [1, 1, _, _],
            ],
            marks: [...mazeWalls, { r: 2, c: 1, tone: 'green', style: 'ring' }],
            arrows: [{ from: [2, 0], to: [2, 1], tone: 'green', label: 'richer' }],
            board: [
              { label: 'move', value: '3', tone: 'green' },
              { label: 'brings', value: '1 pass', tone: 'green' },
              { label: 'written', value: '0 → 1', tone: 'green' },
            ],
            say: { text: 'More passes than before → let it in', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'escape',
      label: 'Moves 4 and 5',
      title: 'The richer clone smashes out',
      tone: 'orange',
      body: [
        'Four clones wait for move 4. Three of them hold 0 passes and are boxed in by walls or by squares that already say more.',
        'The clone at (2, 1) with [[green|1 pass]] smashes into (2, 2) — and from there the exit is one step away.',
      ],
      note: 'The 0-pass clone at (2, 1) was queued before the richer one arrived. It is still served — and finds nothing to do.',
      scene: {
        kind: 'grid',
        headline: 'Passes written on each square',
        ...labels,
        cells: [
          [1, 1, 1, 0],
          [1, 0, 0, _],
          [1, 1, _, _],
        ],
        frames: [
          {
            hint: 'Move 4: clones at (0, 3), (1, 2) and the 0-pass one at (2, 1) are stuck. Every try fails.',
            marks: [
              ...mazeWalls,
              { r: 0, c: 3, tone: 'red', style: 'ring' },
              { r: 1, c: 2, tone: 'red', style: 'ring' },
              { r: 2, c: 1, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'move', value: '4', tone: 'green' },
              { label: 'this move', value: '4 clones', tone: 'yellow' },
            ],
            say: { text: 'No passes left: walls stay walls', tone: 'red' },
          },
          {
            hint: 'The 1-pass clone at (2, 1) smashes right into wall (2, 2), arriving with 0.',
            values: [
              [1, 1, 1, 0],
              [1, 0, 0, _],
              [1, 1, 0, _],
            ],
            marks: [...mazeWalls, { r: 2, c: 2, tone: 'orange', style: 'ring' }],
            arrows: [{ from: [2, 1], to: [2, 2], tone: 'orange', label: 'smash' }],
            board: [
              { label: 'move', value: '4', tone: 'green' },
              { label: 'queued', value: '1 clone', tone: 'yellow' },
            ],
          },
          {
            hint: 'Move 5: from (2, 2), step right onto the exit (2, 3). The code returns 5 at once.',
            marks: [
              ...mazeWalls,
              { r: 2, c: 3, tone: 'pink', style: 'fill' },
              { r: 2, c: 3, tone: 'pink', style: 'ring' },
            ],
            arrows: [{ from: [2, 2], to: [2, 3], tone: 'pink' }],
            board: [{ label: 'move', value: '5', tone: 'pink' }],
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
        'The winning clone went down, down, right, [[orange|smash]], right. That’s [[pink|5 moves]] — the pass was saved for wall (2, 2), right next to the exit.',
      ],
      note: 'Answer: 5, the same as the two-floor BFS.',
      scene: {
        kind: 'grid',
        headline: 'The escape route',
        ...labels,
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
    {
      id: 'cost',
      label: 'Clones queued',
      title: 'Fewer clones, same worst case',
      tone: 'purple',
      body: [
        'On our maze the two-floor BFS queues [[blue|16 clones]] before it finds the exit. With best-pass notes only [[green|11]] get queued: the poorer ones are turned away at the door.',
        'In the worst case every square can still be reached with every pass count, so it is O(R·C·K) either way.',
      ],
      note: 'The notes are one small grid of numbers, but the queue can still grow to R·C·K clones.',
      scene: {
        kind: 'cards',
        headline: 'Clones queued on our maze',
        cards: [
          {
            title: 'Two floors',
            lines: ['each copy once', 'the main way'],
            value: '16',
            tone: 'blue',
            icon: 'map',
          },
          {
            title: 'Best passes',
            lines: ['poorer clones dropped', 'this way'],
            value: '11',
            tone: 'green',
            icon: 'ticket',
            wins: true,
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
        'best is the grid of passes you just watched, −1 for blank. The outer loop is one move; head walks the queue, and levelEnd marks where this move’s clones stop.',
      ],
      note: 'A clone is queued only when it brings strictly more passes than any clone before it at that square.',
      scene: {
        kind: 'code',
        code: 'func shortestPath(grid [][]int, k int) int {\n\trows, columns := len(grid), len(grid[0])\n\tif rows == 1 && columns == 1 {\n\t\treturn 0\n\t}\n\tbest := make([][]int, rows)\n\tfor row := range best {\n\t\tbest[row] = make([]int, columns)\n\t\tfor column := range best[row] {\n\t\t\tbest[row][column] = -1\n\t\t}\n\t}\n\ttype state struct {\n\t\trow, column, remaining int\n\t}\n\tqueue := []state{{row: 0, column: 0, remaining: k}}\n\tbest[0][0] = k\n\tdirections := [][2]int{{0, 1}, {1, 0}, {0, -1}, {-1, 0}}\n\tfor steps, head := 0, 0; head < len(queue); steps++ {\n\t\tlevelEnd := len(queue)\n\t\tfor ; head < levelEnd; head++ {\n\t\t\tcurrent := queue[head]\n\t\t\tfor _, direction := range directions {\n\t\t\t\tnextRow := current.row + direction[0]\n\t\t\t\tnextColumn := current.column + direction[1]\n\t\t\t\tif nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns {\n\t\t\t\t\tcontinue\n\t\t\t\t}\n\t\t\t\tremaining := current.remaining - grid[nextRow][nextColumn]\n\t\t\t\tif remaining < 0 || remaining <= best[nextRow][nextColumn] {\n\t\t\t\t\tcontinue\n\t\t\t\t}\n\t\t\t\tif nextRow == rows-1 && nextColumn == columns-1 {\n\t\t\t\t\treturn steps + 1\n\t\t\t\t}\n\t\t\t\tbest[nextRow][nextColumn] = remaining\n\t\t\t\tqueue = append(queue, state{row: nextRow, column: nextColumn, remaining: remaining})\n\t\t\t}\n\t\t}\n\t}\n\treturn -1\n}',
        notes: [
          {
            match: 'rows, columns := len(grid), len(grid[0])',
            note: '3 rows, 4 columns',
            tone: 'blue',
            role: 'setup',
            why: 'The exit is the bottom-right square, (2, 3).',
          },
          {
            match: 'if rows == 1 && columns == 1 {',
            note: 'already standing on the exit: 0 moves',
            tone: 'teal',
            role: 'guard',
            why: 'The loop only checks the exit when stepping onto it, so a 1 × 1 maze is answered here.',
          },
          {
            match: 'return 0',
            note: 'no moves needed',
            tone: 'teal',
            role: 'result',
            why: 'Start and exit are the same square.',
          },
          {
            match: 'best := make([][]int, rows)',
            note: 'one number per square',
            tone: 'purple',
            role: 'setup',
            why: 'One grid instead of the main way’s k + 1 floors: the most passes any clone has brought here.',
          },
          {
            match: 'for row := range best {',
            note: 'every row',
            tone: 'purple',
            role: 'loop',
            why: 'Each square needs a starting blank.',
          },
          {
            match: 'best[row] = make([]int, columns)',
            note: 'a row of squares',
            tone: 'purple',
            role: 'setup',
            why: 'Filled with −1 just below.',
          },
          {
            match: 'for column := range best[row] {',
            note: 'every square in the row',
            tone: 'purple',
            role: 'loop',
            why: 'Every square starts blank.',
          },
          {
            match: 'best[row][column] = -1',
            note: 'blank: no clone yet',
            tone: 'purple',
            role: 'store',
            why: '−1 is below any pass count, so even a clone holding 0 passes gets in.',
          },
          {
            match: 'queue := []state{{row: 0, column: 0, remaining: k}}',
            note: 'start top-left, holding all k passes',
            tone: 'teal',
            role: 'setup',
            why: 'A clone is a square plus passes left; the queue keeps clones in order of moves.',
          },
          {
            match: 'best[0][0] = k',
            note: 'write k on the start',
            tone: 'green',
            role: 'store',
            why: 'No clone can come back here richer, so the start is never queued again.',
          },
          {
            match: 'directions := [][2]int{{0, 1}, {1, 0}, {0, -1}, {-1, 0}}',
            note: 'right, down, left, up',
            tone: 'blue',
            role: 'setup',
            why: 'Each clone tries the sides in this order.',
          },
          {
            match: 'for steps, head := 0, 0; head < len(queue); steps++ {',
            note: 'one ring per move',
            tone: 'green',
            role: 'loop',
            why: 'steps counts moves; every clone in a ring has taken the same number.',
          },
          {
            match: 'levelEnd := len(queue)',
            note: 'the clones of this move',
            tone: 'green',
            role: 'setup',
            why: 'Clones queued later belong to the next move.',
          },
          {
            match: 'for ; head < levelEnd; head++ {',
            note: 'each clone of this move',
            tone: 'green',
            role: 'loop',
            why: 'A moving head reads the queue without shortening it.',
          },
          {
            match: 'current := queue[head]',
            note: 'the clone in hand',
            tone: 'green',
            role: 'pop',
            why: 'Its square and the passes it still holds.',
          },
          {
            match: 'for _, direction := range directions {',
            note: 'try all four sides',
            tone: 'blue',
            role: 'loop',
            why: 'Right first, then down, left, up.',
          },
          {
            match: 'nextRow := current.row + direction[0]',
            note: 'the next square’s row…',
            tone: 'blue',
            role: 'move',
            why: 'One step in this direction.',
          },
          {
            match: 'nextColumn := current.column + direction[1]',
            note: '…and its column',
            tone: 'blue',
            role: 'move',
            why: 'No diagonals.',
          },
          {
            match: 'if nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns {',
            note: 'off the maze?',
            tone: 'red',
            role: 'guard',
            why: 'No square there to step on.',
          },
          {
            match: 'continue',
            note: 'try the next side',
            tone: 'red',
            role: 'guard',
            why: 'Skip that direction.',
          },
          {
            match: 'remaining := current.remaining - grid[nextRow][nextColumn]',
            note: 'a wall costs one pass',
            tone: 'orange',
            role: 'update',
            why: 'A wall is a 1 and a free square is a 0, so subtracting the square does the bookkeeping.',
          },
          {
            match: 'if remaining < 0 || remaining <= best[nextRow][nextColumn] {',
            note: 'no pass left, or not richer: turned away',
            tone: 'red',
            role: 'compare',
            why: 'A later clone with no more passes can’t beat the earlier one, so it’s dropped at the door.',
          },
          {
            match: 'continue',
            note: 'this clone goes no further',
            tone: 'red',
            role: 'guard',
            why: 'At move 3 the 0-pass clones are sent away from squares holding 1.',
          },
          {
            match: 'if nextRow == rows-1 && nextColumn == columns-1 {',
            note: 'stepped onto the exit: return the moves',
            tone: 'pink',
            role: 'compare',
            why: 'The first clone to reach (2, 3) has taken the fewest moves, because rings go in move order.',
          },
          {
            match: 'return steps + 1',
            note: '5 moves',
            tone: 'pink',
            role: 'result',
            why: 'steps is 4 for the clone at (2, 2); stepping onto the exit is move 5.',
          },
          {
            match: 'best[nextRow][nextColumn] = remaining',
            note: 'write the new best on the square',
            tone: 'green',
            role: 'store',
            why: 'At move 3, the 1-pass clone raises (2, 1) from 0 to 1, so the square is queued twice.',
          },
          {
            match:
              'queue = append(queue, state{row: nextRow, column: nextColumn, remaining: remaining})',
            note: 'queue the richer clone',
            tone: 'yellow',
            role: 'push',
            why: 'Only 11 clones get queued here against 16 for two floors; the worst case is still the same.',
          },
          {
            match: 'return -1',
            note: 'queue ran dry: no way out',
            tone: 'red',
            role: 'result',
            why: 'Every clone was stuck or turned away before reaching the exit.',
          },
        ],
        cost: {
          time: 'worst case every (square, passes) once → O(R·C·K)',
          space: 'best grid is R·C; the queue can reach O(R·C·K)',
        },
      },
    },
  ],
};

export default spec;
