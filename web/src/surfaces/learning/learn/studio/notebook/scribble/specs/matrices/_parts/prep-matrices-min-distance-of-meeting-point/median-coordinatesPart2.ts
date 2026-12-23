import type { SpecStep } from '../../../../spec/scribbleSpec';
import { homeMarks, homes, town } from './median-coordinatesShared';

export const stepsPart2: SpecStep[] = [
  {
    id: 'col-walks',
    label: 'Left/right walks',
    title: 'Everyone walks to column 2',
    tone: 'blue',
    body: [
      'The same again for the sorted columns, with the meeting column 2. distance is **not** reset: the left/right walks pile on top of the 5.',
    ],
    note: 'Left/right walks: 2 + 1 + 0 + 1 + 2 = 6, so the total is 5 + 6.',
    scene: {
      kind: 'array',
      headline: 'Columns 0 1 2 3 4 — meet at column 2',
      rows: [{ label: 'cols', values: [0, 1, 2, 3, 4] }],
      frames: [
        {
          hint: 'distance carries on from 5. The meeting column is 2, the middle box.',
          pointers: [{ at: 2, label: 'meet', tone: 'green' }],
          marks: [{ from: 2, tone: 'green', style: 'ring' }],
          board: [{ label: 'distance', value: '5', tone: 'orange' }],
        },
        {
          hint: 'Column 0 is left of column 2: it walks 2 − 0 = 2 blocks. distance = 7.',
          pointers: [
            { at: 0, label: 'col', tone: 'blue' },
            { at: 2, label: 'meet', tone: 'green' },
          ],
          marks: [{ from: 2, tone: 'green', style: 'ring' }],
          hops: [{ from: 0, to: 2, tone: 'blue', label: '2' }],
          board: [
            { label: 'walk', value: '2 − 0 = 2', tone: 'blue' },
            { label: 'distance', value: '7', tone: 'orange' },
          ],
        },
        {
          hint: 'Column 1 walks 2 − 1 = 1 block. distance = 8.',
          pointers: [
            { at: 1, label: 'col', tone: 'blue' },
            { at: 2, label: 'meet', tone: 'green' },
          ],
          marks: [
            { from: 0, tone: 'faint', style: 'done' },
            { from: 2, tone: 'green', style: 'ring' },
          ],
          hops: [{ from: 1, to: 2, tone: 'blue', label: '1' }],
          board: [
            { label: 'walk', value: '2 − 1 = 1', tone: 'blue' },
            { label: 'distance', value: '8', tone: 'orange' },
          ],
        },
        {
          hint: 'Column 2 is the meeting column: 2 − 2 = 0 blocks. distance stays 8.',
          pointers: [
            { at: 2, label: 'col', tone: 'blue' },
            { at: 2, label: 'meet', tone: 'green' },
          ],
          marks: [
            { from: 0, to: 1, tone: 'faint', style: 'done' },
            { from: 2, tone: 'green', style: 'ring' },
          ],
          board: [
            { label: 'walk', value: '2 − 2 = 0', tone: 'blue' },
            { label: 'distance', value: '8', tone: 'orange' },
          ],
        },
        {
          hint: 'Column 3 is right of column 2: it walks 3 − 2 = 1 block. distance = 9.',
          pointers: [
            { at: 3, label: 'col', tone: 'blue' },
            { at: 2, label: 'meet', tone: 'green' },
          ],
          marks: [
            { from: 0, to: 2, tone: 'faint', style: 'done' },
            { from: 2, tone: 'green', style: 'ring' },
          ],
          hops: [{ from: 3, to: 2, tone: 'blue', label: '1' }],
          board: [
            { label: 'walk', value: '3 − 2 = 1', tone: 'blue' },
            { label: 'distance', value: '9', tone: 'orange' },
          ],
        },
        {
          hint: 'Column 4 walks 4 − 2 = 2 blocks. distance = 11, and the code returns it.',
          pointers: [
            { at: 4, label: 'col', tone: 'blue' },
            { at: 2, label: 'meet', tone: 'green' },
          ],
          marks: [
            { from: 0, to: 3, tone: 'faint', style: 'done' },
            { from: 2, tone: 'green', style: 'ring' },
          ],
          hops: [{ from: 4, to: 2, tone: 'blue', label: '2' }],
          board: [
            { label: 'walk', value: '4 − 2 = 2', tone: 'blue' },
            { label: 'distance', value: '11', tone: 'orange' },
          ],
          say: { text: 'up/down 5 + left/right 6 = 11', tone: 'pink' },
        },
      ],
    },
  },
  {
    id: 'answer',
    label: 'The answer',
    title: 'Meet at row 1, column 2',
    tone: 'pink',
    body: [
      'The medians name the square: row [[purple|1]], column [[blue|2]]. The total walk is 5 up/down + 6 left/right = [[pink|11]], the same as trying all 20 squares.',
    ],
    note: 'Answer: 11. The best square, (1, 2), has no home on it.',
    scene: {
      ...town,
      headline: 'The picnic square (1, 2)',
      cells: homes,
      frames: [
        {
          hint: 'Walks of 3, 3, 1, 1 and 3 blocks: 11 in all.',
          marks: [
            ...homeMarks,
            { r: 1, c: 2, tone: 'green', style: 'fill' },
            { r: 1, c: 2, tone: 'pink', style: 'ring' },
          ],
          arrows: [
            { from: [0, 0], to: [1, 2], tone: 'green', label: '3' },
            { from: [0, 4], to: [1, 2], tone: 'green', label: '3' },
            { from: [1, 3], to: [1, 2], tone: 'green', label: '1' },
            { from: [2, 2], to: [1, 2], tone: 'green', label: '1' },
            { from: [3, 1], to: [1, 2], tone: 'green', label: '3' },
          ],
          board: [
            { label: 'up/down', value: '5', tone: 'purple' },
            { label: 'left/right', value: '6', tone: 'blue' },
            { label: 'answer', value: '11', tone: 'pink' },
          ],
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
      'The first loops scan the grid into two lists. After sorting, the middle of each list is the meeting row and column, and two loops add every friend’s walk to one total.',
    ],
    note: 'The if/else pairs are just “take the smaller from the bigger”: an absolute value.',
    scene: {
      kind: 'code',
      code: 'import "sort"\n\nfunc minDistanceOfMeetingPoint(grid [][]int) int {\n\trows := make([]int, 0)\n\tcolumns := make([]int, 0)\n\tfor row := range grid {\n\t\tfor column, value := range grid[row] {\n\t\t\tif value == 1 {\n\t\t\t\trows = append(rows, row)\n\t\t\t\tcolumns = append(columns, column)\n\t\t\t}\n\t\t}\n\t}\n\tif len(rows) == 0 {\n\t\treturn 0\n\t}\n\tsort.Ints(rows)\n\tsort.Ints(columns)\n\tmedianRow := rows[len(rows)/2]\n\tmedianColumn := columns[len(columns)/2]\n\tdistance := 0\n\tfor _, row := range rows {\n\t\tif row < medianRow {\n\t\t\tdistance += medianRow - row\n\t\t} else {\n\t\t\tdistance += row - medianRow\n\t\t}\n\t}\n\tfor _, column := range columns {\n\t\tif column < medianColumn {\n\t\t\tdistance += medianColumn - column\n\t\t} else {\n\t\t\tdistance += column - medianColumn\n\t\t}\n\t}\n\treturn distance\n}\n',
      notes: [
        {
          match: 'rows := make',
          note: 'the homes’ rows, empty for now',
          tone: 'purple',
          role: 'setup',
          why: 'Up/down walking and left/right walking add up separately, so rows get a list of their own.',
        },
        {
          match: 'columns := make',
          note: 'the homes’ columns, empty for now',
          tone: 'blue',
          role: 'setup',
          why: 'The columns get a second list, solved the same way as the rows.',
        },
        {
          match: 'for row := range grid',
          note: 'every row of the map…',
          tone: 'blue',
          role: 'loop',
          why: 'Every home must be found, so the whole grid is scanned once.',
        },
        {
          match: 'for column, value := range',
          note: '…every square in it',
          tone: 'blue',
          role: 'loop',
          why: 'All 20 squares are checked for a home.',
        },
        {
          match: 'if value == 1',
          note: 'a home here?',
          tone: 'pink',
          role: 'branch',
          why: 'Only the five homes matter for where to meet.',
        },
        {
          match: 'rows = append(rows, row)',
          note: 'each home: its row…',
          tone: 'purple',
          role: 'push',
          why: 'Rows are collected in scan order, so this list comes out sorted already: 0, 0, 1, 2, 3.',
        },
        {
          match: 'columns = append(columns, column)',
          note: '…and its column',
          tone: 'blue',
          role: 'push',
          why: 'Columns arrive jumbled, 0, 4, 3, 2, 1, so they will need sorting.',
        },
        {
          match: 'if len(rows) == 0',
          note: 'no homes: nobody walks',
          tone: 'red',
          role: 'guard',
          why: 'With no friends there is no middle to pick, and rows[0] would not exist.',
        },
        {
          match: 'return 0',
          note: 'zero steps',
          tone: 'red',
          role: 'result',
          why: 'Nobody has to walk anywhere.',
        },
        {
          match: 'sort.Ints(rows)',
          note: 'put the rows in order',
          tone: 'purple',
          role: 'sort',
          why: 'Finding the middle needs a sorted list. Rows arrive in order already, so here it changes nothing.',
        },
        {
          match: 'sort.Ints(columns)',
          note: 'and the columns',
          tone: 'blue',
          role: 'sort',
          why: 'Sorting turns 0, 4, 3, 2, 1 into 0, 1, 2, 3, 4, so the middle sits at index 2.',
        },
        {
          match: 'medianRow := rows',
          note: 'the middle row: 1',
          tone: 'green',
          role: 'lookup',
          why: 'The median row has as many friends above as below, so moving away only adds steps.',
        },
        {
          match: 'medianColumn := columns',
          note: 'the middle column: 2',
          tone: 'green',
          role: 'lookup',
          why: 'The same rule for columns: the median minimises the left/right walking.',
        },
        {
          match: 'distance := 0',
          note: 'total steps so far',
          tone: 'pink',
          role: 'setup',
          why: 'Every friend’s up/down and left/right steps are summed into this one total.',
        },
        {
          match: 'for _, row := range rows',
          note: 'each friend’s row',
          tone: 'purple',
          role: 'loop',
          why: 'Up/down steps are counted for all five friends first.',
        },
        {
          match: 'if row < medianRow',
          note: 'above the middle row?',
          tone: 'purple',
          role: 'compare',
          why: 'The gap is always the bigger minus the smaller, so pick the order that stays positive.',
        },
        {
          match: 'distance += medianRow - row',
          note: 'above the middle row',
          tone: 'purple',
          role: 'update',
          why: 'The two friends in row 0 each walk 1 step down.',
        },
        {
          match: 'distance += row - medianRow',
          note: 'on or below it',
          tone: 'purple',
          role: 'update',
          why: 'Rows 1, 2, 3 add 0, 1, 2; the rows total 5.',
        },
        {
          match: 'for _, column := range columns',
          note: 'each friend’s column',
          tone: 'blue',
          role: 'loop',
          why: 'Then the left/right steps, counted the same way.',
        },
        {
          match: 'if column < medianColumn',
          note: 'left of the middle column?',
          tone: 'blue',
          role: 'compare',
          why: 'Pick the subtraction that keeps the gap positive.',
        },
        {
          match: 'distance += medianColumn - column',
          note: 'left of the middle column',
          tone: 'blue',
          role: 'update',
          why: 'Columns 0 and 1 walk 2 and 1 steps right.',
        },
        {
          match: 'distance += column - medianColumn',
          note: 'on or right of it',
          tone: 'blue',
          role: 'update',
          why: 'Columns 2, 3, 4 add 0, 1, 2, bringing the total to 11.',
        },
        {
          match: 'return distance',
          note: 'up/down + left/right: 11',
          tone: 'pink',
          role: 'result',
          why: 'Grid walking splits into two separate line problems, so the two medians give the best spot.',
        },
      ],
      cost: {
        time: 'scan R × C squares, sort k homes → O(R·C + k log k)',
        space: 'two lists of k numbers → O(k)',
      },
    },
  },
];
