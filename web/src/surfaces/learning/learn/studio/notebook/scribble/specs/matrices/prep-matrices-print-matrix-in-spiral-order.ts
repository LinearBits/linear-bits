import type { GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: mat = [[1,2,3],[4,5,6],[7,8,9]] → [1,2,3,6,9,8,7,4,5].
 *
 * Instrumented trace of the reference solution:
 *   lap 1 (startR 0, endR 2, startC 0, endC 2)
 *     top row    (0,0)(0,1)(0,2) → 1 2 3        startR → 1
 *     right col  (1,2)(2,2)      → 6 9          endC → 1
 *     bottom row (2,1)(2,0)      → 8 7          endR → 1   (1 ≤ 2)
 *     left col   (1,0)           → 4            startC → 1 (0 ≤ 1)
 *   lap 2 (startR 1, endR 1, startC 1, endC 1)
 *     top row    (1,1)           → 5            startR → 2
 *     right col  rows 2..1       → nothing      endC → 0
 *     bottom: 2 > 1 skip · left: 1 > 0 skip
 *   loop stops: startR 2 > endR 1. res = 1 2 3 6 9 8 7 4 5
 */

const floor: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2'],
  colLabels: ['0', '1', '2'],
  cells: [
    [1, 2, 3],
    [4, 5, 6],
    [7, 8, 9],
  ],
};

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-print-matrix-in-spiral-order',
  title: 'How Spiral Order works',
  kicker: 'A tidy robot cleans a tiled floor by hugging the walls, round and in',
  steps: [
    {
      id: 'story',
      label: 'The tidy robot',
      title: 'Clean the floor in a spiral',
      tone: 'teal',
      body: [
        'A little cleaning robot sits on the top-left tile of a 3 × 3 floor. Each tile has a number from 1 to 9.',
        'It always hugs the outside: [[pink|right]] along the top, [[blue|down]] the right side, [[orange|left]] along the bottom, [[teal|up]] the left side — then it moves inward and does it again. In what order does it visit the tiles?',
      ],
      note: 'The answer is the list of tile numbers, in the order the robot cleans them.',
      scene: {
        kind: 'story',
        headline: 'Which order does the robot clean?',
        props: [
          { icon: 'robot', label: 'Tidy robot', sub: 'starts top-left', tone: 'teal' },
          { icon: 'map', label: '3 × 3 floor', sub: 'tiles 1 to 9', tone: 'orange', badge: '9' },
          { icon: 'scroll', label: 'Its log', sub: 'tile order', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Clockwise around the edge, then one ring further in.',
      },
    },
    {
      id: 'three-ways',
      label: 'Three plans',
      title: 'How does the robot know where to turn?',
      tone: 'pink',
      body: [
        'Reading row by row gives 1 2 3 4 5 6 7 8 9 — the wrong order.',
        'The robot could drive until it bumps a wall or a cleaned tile, then turn. That works, but it needs a second sheet to remember every cleaned tile.',
        'Smarter: keep four [[green|fences]] — top, bottom, left, right — and push one fence inward each time a side is done.',
      ],
      note: 'Four fences are just four numbers, no matter how big the floor is.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to plan the route',
        cards: [
          {
            title: 'Row by row',
            lines: ['1 2 3, 4 5 6…', 'easy to do', 'but wrong order'],
            value: '✗',
            tone: 'red',
            icon: 'book',
          },
          {
            title: 'Bump and turn',
            lines: ['turn at a wall', 'or a clean tile', 'needs a 2nd grid'],
            value: '+m × n',
            tone: 'orange',
            icon: 'robot',
          },
          {
            title: 'Four fences',
            lines: ['walk one side', 'push its fence in', 'just 4 numbers'],
            value: 'O(1)',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Four fences',
      title: 'One lap = four sides',
      tone: 'orange',
      body: [
        'The fences are four numbers: **startR** (top row), **endR** (bottom row), **startC** (left column), **endC** (right column).',
        'One lap walks the [[pink|top]], the [[blue|right]], the [[orange|bottom]] and the [[teal|left]] side. After each side, that fence steps one row or column inward.',
      ],
      note: 'The laps keep going while startR ≤ endR and startC ≤ endC.',
      scene: {
        ...floor,
        headline: 'The outer ring, side by side',
        frames: [
          {
            hint: 'Lap 1: top (pink), right (blue), bottom (orange), left (teal). 5 is left for lap 2.',
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'pink', style: 'fill' },
              { r: 1, c: 2, r2: 2, tone: 'blue', style: 'fill' },
              { r: 2, c: 0, c2: 1, tone: 'orange', style: 'fill' },
              { r: 1, c: 0, tone: 'teal', style: 'fill' },
              { r: 1, c: 1, tone: 'purple', style: 'ring' },
            ],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
                [1, 2],
                [2, 2],
                [2, 1],
                [2, 0],
                [1, 0],
              ],
              tone: 'purple',
            },
            board: [
              { label: 'startR/endR', value: '0 / 2', tone: 'pink' },
              { label: 'startC/endC', value: '0 / 2', tone: 'teal' },
            ],
          },
        ],
      },
    },
    {
      id: 'lap-one',
      label: 'Lap 1',
      title: 'Lap 1: the outer ring',
      tone: 'green',
      body: [
        'Watch the four fences and the log. Each side reads its tiles, then its fence moves in, so the next side never reads a corner twice.',
      ],
      note: 'A ticked tile is already in the log.',
      scene: {
        ...floor,
        headline: 'Read a side, push its fence in',
        frames: [
          {
            hint: 'Start: rows 0 to 2 and columns 0 to 2 are inside the fences. The log is empty.',
            marks: [{ r: 0, c: 0, tone: 'teal', style: 'ring' }],
            board: [
              { label: 'startR/endR', value: '0 / 2' },
              { label: 'startC/endC', value: '0 / 2' },
              { label: 'res', value: '—' },
            ],
          },
          {
            hint: 'Top row, left to right: 1 2 3. Then startR steps down to 1.',
            marks: [{ r: 0, c: 0, c2: 2, tone: 'pink', style: 'fill' }],
            path: {
              cells: [
                [0, 0],
                [0, 1],
                [0, 2],
              ],
              tone: 'pink',
            },
            board: [
              { label: 'startR/endR', value: '1 / 2', tone: 'pink' },
              { label: 'startC/endC', value: '0 / 2' },
              { label: 'res', value: '1 2 3' },
            ],
          },
          {
            hint: 'Right column, top to bottom from row 1: 6 9. Then endC steps left to 1.',
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'green', style: 'done' },
              { r: 1, c: 2, r2: 2, tone: 'blue', style: 'fill' },
            ],
            path: {
              cells: [
                [1, 2],
                [2, 2],
              ],
              tone: 'blue',
            },
            board: [
              { label: 'startR/endR', value: '1 / 2' },
              { label: 'startC/endC', value: '0 / 1', tone: 'blue' },
              { label: 'res', value: '1 2 3 6 9' },
            ],
          },
          {
            hint: 'startR 1 ≤ endR 2, so read the bottom row right to left: 8 7. endR moves up to 1.',
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'green', style: 'done' },
              { r: 1, c: 2, r2: 2, tone: 'green', style: 'done' },
              { r: 2, c: 0, c2: 1, tone: 'orange', style: 'fill' },
            ],
            path: {
              cells: [
                [2, 1],
                [2, 0],
              ],
              tone: 'orange',
            },
            board: [
              { label: 'startR/endR', value: '1 / 1', tone: 'orange' },
              { label: 'startC/endC', value: '0 / 1' },
              { label: 'res', value: '1 2 3 6 9 8 7' },
            ],
          },
          {
            hint: 'startC 0 ≤ endC 1, so read the left column upward: just 4. startC moves to 1.',
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'green', style: 'done' },
              { r: 1, c: 2, r2: 2, tone: 'green', style: 'done' },
              { r: 2, c: 0, c2: 1, tone: 'green', style: 'done' },
              { r: 1, c: 0, tone: 'teal', style: 'fill' },
            ],
            board: [
              { label: 'startR/endR', value: '1 / 1' },
              { label: 'startC/endC', value: '1 / 1', tone: 'teal' },
              { label: 'res', value: '1 2 3 6 9 8 7 4' },
            ],
            say: { text: 'the outer ring is clean: 8 tiles', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'lap-two',
      label: 'Lap 2',
      title: 'Lap 2: one tile in the middle',
      tone: 'purple',
      body: [
        'The fences now hug a single tile: row 1 to 1, column 1 to 1. That is still a real box, so the robot does one more lap.',
        'After it reads 5, the fences **cross over** — the top fence is below the bottom one — and the two `if` checks skip the empty sides.',
      ],
      note: 'The ifs guard against reading a row or column twice when a lap ends early.',
      scene: {
        ...floor,
        headline: 'The fences close in on 5',
        frames: [
          {
            hint: 'Lap 2: startR 1 ≤ endR 1 and startC 1 ≤ endC 1, so the loop goes again.',
            marks: [
              { r: 0, c: 0, r2: 2, c2: 2, tone: 'green', style: 'done' },
              { r: 1, c: 1, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'startR/endR', value: '1 / 1' },
              { label: 'startC/endC', value: '1 / 1' },
              { label: 'res', value: '1 2 3 6 9 8 7 4' },
            ],
          },
          {
            hint: 'Top row of the tiny box: just 5. startR steps down to 2.',
            marks: [
              { r: 0, c: 0, r2: 2, c2: 2, tone: 'green', style: 'done' },
              { r: 1, c: 1, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'startR/endR', value: '2 / 1', tone: 'pink' },
              { label: 'startC/endC', value: '1 / 1' },
              { label: 'res', value: '1 2 3 6 9 8 7 4 5' },
            ],
          },
          {
            hint: 'Right column runs rows 2 to 1: empty, nothing read. endC drops to 0.',
            marks: [{ r: 0, c: 0, r2: 2, c2: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'startR/endR', value: '2 / 1' },
              { label: 'startC/endC', value: '1 / 0', tone: 'blue' },
              { label: 'res', value: '1 2 3 6 9 8 7 4 5' },
            ],
          },
          {
            hint: '2 > 1 skips the bottom, 1 > 0 skips the left, and the loop stops. All 9 tiles read.',
            marks: [{ r: 0, c: 0, r2: 2, c2: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'startR/endR', value: '2 / 1', tone: 'red' },
              { label: 'startC/endC', value: '1 / 0', tone: 'red' },
              { label: 'res', value: '1 2 3 6 9 8 7 4 5' },
            ],
            say: { text: 'the fences crossed: the floor is clean', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the robot’s log',
      tone: 'pink',
      body: [
        'The log, coloured by the side each tile came from: [[pink|1 2 3]] [[blue|6 9]] [[orange|8 7]] [[teal|4]] and, from lap 2, [[purple|5]].',
      ],
      note: 'Answer: [1, 2, 3, 6, 9, 8, 7, 4, 5].',
      scene: {
        kind: 'array',
        headline: 'The spiral, laid out flat',
        rows: [{ label: 'res', values: [1, 2, 3, 6, 9, 8, 7, 4, 5] }],
        frames: [
          {
            hint: 'Top, right, bottom, left of lap 1 — then the middle tile from lap 2.',
            marks: [
              { from: 0, to: 2, tone: 'pink', style: 'fill' },
              { from: 3, to: 4, tone: 'blue', style: 'fill' },
              { from: 5, to: 6, tone: 'orange', style: 'fill' },
              { from: 7, tone: 'teal', style: 'fill' },
              { from: 8, tone: 'purple', style: 'fill' },
            ],
            board: [{ label: 'tiles read', value: '9 of 9', tone: 'green' }],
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
        'Four numbers are the fences. Each lap has four little loops, one per side, and each loop is followed by its fence stepping inward.',
      ],
      note: 'Every tile goes into the log exactly once.',
      scene: {
        kind: 'code',
        code: 'func printMatrixInSpiralOrder(mat [][]int) []int {\n\tif len(mat) == 0 {\n\t\treturn nil\n\t}\n\tstartR, startC := 0, 0\n\tendR, endC := len(mat)-1, len(mat[0])-1\n\tvar res []int\n\tfor startR <= endR && startC <= endC {\n\t\tfor c := startC; c <= endC; c++ {\n\t\t\tres = append(res, mat[startR][c])\n\t\t}\n\t\tstartR++\n\t\tfor r := startR; r <= endR; r++ {\n\t\t\tres = append(res, mat[r][endC])\n\t\t}\n\t\tendC--\n\t\tif startR <= endR {\n\t\t\tfor c := endC; c >= startC; c-- {\n\t\t\t\tres = append(res, mat[endR][c])\n\t\t\t}\n\t\t\tendR--\n\t\t}\n\t\tif startC <= endC {\n\t\t\tfor r := endR; r >= startR; r-- {\n\t\t\t\tres = append(res, mat[r][startC])\n\t\t\t}\n\t\t\tstartC++\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'if len(mat) == 0',
            note: 'no floor at all: nothing to read',
            tone: 'red',
            role: 'guard',
            why: 'An empty floor has no mat[0] to measure the right fence from.',
          },
          {
            match: 'return nil',
            note: 'an empty log',
            tone: 'red',
            role: 'result',
            why: 'Nothing to clean, nothing to read.',
          },
          {
            match: 'startR, startC := 0, 0',
            note: 'top and left fences',
            tone: 'pink',
            role: 'setup',
            why: 'The first lap starts at the outside edge.',
          },
          {
            match: 'endR, endC := len(mat)-1',
            note: 'bottom and right fences',
            tone: 'orange',
            role: 'setup',
            why: 'Fences instead of a "cleaned" sheet: four numbers say what is left.',
          },
          {
            match: 'var res []int',
            note: "the robot's log",
            tone: 'green',
            role: 'setup',
            why: 'Tiles are appended in the order they are cleaned.',
          },
          {
            match: 'for startR <= endR && startC <= endC',
            note: 'fences not crossed: one more lap',
            tone: 'purple',
            role: 'loop',
            why: 'Lap 2 still runs with all four fences on tile 5; after it the top fence passes the bottom.',
          },
          {
            match: 'for c := startC; c <= endC; c++',
            note: 'top side, left → right',
            tone: 'pink',
            role: 'loop',
            why: 'Lap 1 reads 1 2 3.',
          },
          {
            match: 'res = append(res, mat[startR][c])',
            note: 'top row, left → right',
            tone: 'pink',
            role: 'push',
            why: "The top fence's row is read whole, corners included.",
          },
          {
            match: 'startR++',
            note: 'top fence steps down',
            tone: 'pink',
            role: 'move',
            why: 'So the right side starts below the corner 3 and never reads it twice.',
          },
          {
            match: 'for r := startR; r <= endR; r++',
            note: 'right side, top → bottom',
            tone: 'blue',
            role: 'loop',
            why: 'Lap 1 reads 6 9; in lap 2 it reads nothing.',
          },
          {
            match: 'res = append(res, mat[r][endC])',
            note: 'right column, top → bottom',
            tone: 'blue',
            role: 'push',
            why: "Reads down the right fence's column.",
          },
          {
            match: 'endC--',
            note: 'right fence steps left',
            tone: 'blue',
            role: 'move',
            why: 'The corner 9 now belongs to no other side.',
          },
          {
            match: 'if startR <= endR',
            note: 'a bottom row still left?',
            tone: 'orange',
            role: 'guard',
            why: 'In lap 2 the top fence passed the bottom, so the bottom row would re-read 5.',
          },
          {
            match: 'for c := endC; c >= startC; c--',
            note: 'bottom side, right → left',
            tone: 'orange',
            role: 'loop',
            why: 'Lap 1 reads 8 7.',
          },
          {
            match: 'res = append(res, mat[endR][c])',
            note: 'bottom row, right → left',
            tone: 'orange',
            role: 'push',
            why: 'Read backwards to keep hugging the wall.',
          },
          {
            match: 'endR--',
            note: 'bottom fence steps up',
            tone: 'orange',
            role: 'move',
            why: 'So the left side stops above the corner 7.',
          },
          {
            match: 'if startC <= endC',
            note: 'a left column still left?',
            tone: 'teal',
            role: 'guard',
            why: 'In lap 2 the right fence crossed the left one, so the left side is skipped.',
          },
          {
            match: 'for r := endR; r >= startR; r--',
            note: 'left side, bottom → top',
            tone: 'teal',
            role: 'loop',
            why: 'Lap 1 reads just 4.',
          },
          {
            match: 'res = append(res, mat[r][startC])',
            note: 'left column, bottom → top',
            tone: 'teal',
            role: 'push',
            why: 'Read upwards to finish the ring.',
          },
          {
            match: 'startC++',
            note: 'left fence steps right',
            tone: 'teal',
            role: 'move',
            why: 'The next lap starts one ring further in.',
          },
          {
            match: 'return res',
            note: '1 2 3 6 9 8 7 4 5',
            tone: 'green',
            role: 'result',
            why: 'Every tile read exactly once, in spiral order.',
          },
        ],
        cost: {
          time: 'every tile is read once → O(m × n)',
          space: 'four fence numbers, plus the m × n answer list',
        },
      },
    },
  ],
};

export default spec;
