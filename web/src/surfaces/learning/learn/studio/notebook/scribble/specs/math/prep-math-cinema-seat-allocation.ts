import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: n = 3, reservedSeats = [[1,2],[1,3],[1,8],[2,6],[3,1],[3,10]] → 4.
 *
 * Instrumented trace of the catalog solution:
 *   res starts at 2 × 3 = 6
 *   row 1 mask 0b100001100 (seats 2, 3, 8): left ✗ mid ✓ right ✗ → res − 1 = 5
 *   row 2 mask 0b1000000   (seat 6):        left ✓ mid ✗ right ✗ → res − 1 = 4
 *   row 3 mask 0b10000000010 (seats 1, 10): left ✓ mid ✓ right ✓ → no change, 4
 *   → 4. Go walks the map in random order; the subtraction is the same either way.
 *   Side check (not in the example): seats 3, 5, 8 block all three → res − 2.
 */

const seats = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
const hall = [
  ['', 'X', 'X', '', '', '', '', 'X', '', ''],
  ['', '', '', '', '', 'X', '', '', '', ''],
  ['X', '', '', '', '', '', '', '', '', 'X'],
];

const spec: ScribbleSpec = {
  itemId: 'prep-math-cinema-seat-allocation',
  title: 'How Cinema Seat Allocation works',
  kicker: 'Families of four, two aisles, and a row of seats read as a row of bits',
  steps: [
    {
      id: 'story',
      label: 'The cinema',
      title: 'Seat as many families as you can',
      tone: 'teal',
      body: [
        'A cinema has 3 rows of ten seats, with aisles after seats 3 and 7. Six seats are already reserved: row 1 seats 2, 3, 8; row 2 seat 6; row 3 seats 1 and 10.',
        'Families of [[teal|four]] want four free seats side by side in one row. How many families can we seat?',
      ],
      note: 'A family may sit across an aisle only as two and two.',
      scene: {
        kind: 'story',
        headline: 'How many families of four fit?',
        props: [
          { icon: 'building', label: 'Cinema', sub: '3 rows, 10 seats', tone: 'blue' },
          { icon: 'ticket', label: 'Reserved', sub: '6 seats taken', tone: 'red' },
          { icon: 'person', label: 'Family of 4', sub: '4 seats together', tone: 'green' },
          { icon: 'trophy', label: 'Most families', sub: 'how many?', tone: 'pink' },
        ],
        arrows: [{ from: 2, to: 3, tone: 'faint', dashed: true }],
        footer: 'The real cinema can have a billion rows.',
      },
    },
    {
      id: 'blocks',
      label: 'Three family spots',
      title: 'A row has only three family spots',
      tone: 'blue',
      body: [
        'Because of the aisles, a family can only use seats [[blue|2–5]], [[purple|4–7]] or [[orange|6–9]]. Seats 1 and 10 are never useful.',
        'The left and right spots do not overlap, so an empty row fits **two** families. The middle spot overlaps both, so it only helps when one outer spot is blocked.',
      ],
      note: '2–5 and 6–9 split two and two across an aisle; 4–7 sits between the aisles.',
      scene: {
        kind: 'grid',
        headline: 'Seats 2–5, 4–7 and 6–9',
        colLabels: seats,
        rowLabels: ['row'],
        cells: [['', '', '', '', '', '', '', '', '', '']],
        gaps: { cols: [2, 6] },
        frames: [
          {
            hint: 'Left spot: seats 2–5, two on each side of the first aisle.',
            marks: [{ r: 0, c: 1, c2: 4, tone: 'blue', style: 'fill' }],
          },
          {
            hint: 'Middle spot: seats 4–7, all between the two aisles.',
            marks: [{ r: 0, c: 3, c2: 6, tone: 'purple', style: 'fill' }],
          },
          {
            hint: 'Right spot: seats 6–9, two on each side of the second aisle.',
            marks: [{ r: 0, c: 5, c2: 8, tone: 'orange', style: 'fill' }],
          },
          {
            hint: 'An empty row: left and right together seat two families. That is the most.',
            marks: [
              { r: 0, c: 1, c2: 4, tone: 'blue', style: 'fill' },
              { r: 0, c: 5, c2: 8, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'empty row', value: '2 families', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'skip-empty',
      label: 'Skip empty rows',
      title: 'Only rows with a reservation need a look',
      tone: 'pink',
      body: [
        'n can be about a **billion**, but there are at most 10,000 reservations. Walking every row is far too slow.',
        'Instead, assume every row seats 2 families: [[pink|2 × n]]. Then visit only the rows that have a reservation and take away what they lose.',
      ],
      note: 'Here: 2 × 3 = 6, then fix rows 1, 2 and 3.',
      scene: {
        kind: 'cards',
        headline: 'Which rows do we look at?',
        cards: [
          {
            title: 'Every row',
            lines: ['n can be a billion', 'most rows are empty', 'too slow'],
            value: 'slow',
            tone: 'red',
            icon: 'clock',
          },
          {
            title: 'Booked rows only',
            lines: ['start with 2 × n', 'visit rows with an X', 'subtract their losses'],
            value: 'fast',
            tone: 'green',
            icon: 'ticket',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'bitmask',
      label: 'A row as bits',
      title: 'One number remembers a whole row',
      tone: 'orange',
      body: [
        'Each booked row becomes one number, a **mask**: bit k is 1 when seat k is taken. Row 1 (seats 2, 3, 8) is binary 100001100.',
        'A spot is free when the mask and the spot’s own bits share no 1s: [[orange|mask & spot == 0]].',
      ],
      note: 'The spot masks are 0b0000111100 (2–5), 0b0011110000 (4–7) and 0b1111000000 (6–9).',
      scene: {
        kind: 'array',
        headline: 'Row 1 against each spot',
        showIndex: false,
        rows: [
          { label: 'seat', values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
          { label: 'row 1', values: [0, 1, 1, 0, 0, 0, 0, 1, 0, 0] },
          { label: 'spot', values: [0, 1, 1, 1, 1, 0, 0, 0, 0, 0] },
        ],
        frames: [
          {
            hint: 'Left spot 2–5: row 1 has 1s at seats 2 and 3 too. They overlap: blocked.',
            marks: [
              { row: 2, from: 1, to: 4, tone: 'blue', style: 'fill' },
              { row: 1, from: 1, to: 2, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'mask & left', value: '≠ 0 → blocked', tone: 'red' }],
          },
          {
            hint: 'Middle spot 4–7: row 1 has no 1s there. Free!',
            values: [
              [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
              [0, 1, 1, 0, 0, 0, 0, 1, 0, 0],
              [0, 0, 0, 1, 1, 1, 1, 0, 0, 0],
            ],
            fresh: true,
            marks: [
              { row: 2, from: 3, to: 6, tone: 'purple', style: 'fill' },
              { row: 1, from: 3, to: 6, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'mask & mid', value: '= 0 → free', tone: 'green' }],
          },
          {
            hint: 'Right spot 6–9: row 1 has a 1 at seat 8. Blocked.',
            values: [
              [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
              [0, 1, 1, 0, 0, 0, 0, 1, 0, 0],
              [0, 0, 0, 0, 0, 1, 1, 1, 1, 0],
            ],
            fresh: true,
            marks: [
              { row: 2, from: 5, to: 8, tone: 'orange', style: 'fill' },
              { row: 1, from: 7, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'mask & right', value: '≠ 0 → blocked', tone: 'red' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Fix the booked rows',
      title: 'Take away what each booked row loses',
      tone: 'green',
      body: [
        'For each booked row: if left and right are both free, it still seats 2 (lose nothing). If any one spot is free, it seats 1 (lose 1). If none is free, it seats 0 (lose 2).',
      ],
      note: 'Go visits the rows in random map order; the total comes out the same.',
      scene: {
        kind: 'grid',
        headline: 'Start at 2 × 3 = 6',
        colLabels: seats,
        rowLabels: ['r1', 'r2', 'r3'],
        cells: hall,
        gaps: { cols: [2, 6] },
        frames: [
          {
            hint: 'Every row is assumed to seat 2 families: res = 2 × 3 = 6. X marks a reserved seat.',
            board: [{ label: 'res', value: '6', tone: 'pink' }],
          },
          {
            hint: 'Row 1 (2, 3, 8): left and right blocked, middle 4–7 free. One family: res 6 − 1 = 5.',
            marks: [
              { r: 0, c: 3, c2: 6, tone: 'purple', style: 'fill' },
              { r: 0, c: 1, c2: 2, tone: 'red', style: 'ring' },
              { r: 0, c: 7, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'left', value: 'blocked', tone: 'red' },
              { label: 'mid', value: 'free', tone: 'green' },
              { label: 'right', value: 'blocked', tone: 'red' },
              { label: 'res', value: '6 − 1 = 5', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 2 (seat 6): middle and right blocked, left 2–5 free. One family: res 5 − 1 = 4.',
            marks: [
              { r: 1, c: 1, c2: 4, tone: 'blue', style: 'fill' },
              { r: 1, c: 5, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'left', value: 'free', tone: 'green' },
              { label: 'mid', value: 'blocked', tone: 'red' },
              { label: 'right', value: 'blocked', tone: 'red' },
              { label: 'res', value: '5 − 1 = 4', tone: 'pink' },
            ],
          },
          {
            hint: 'Row 3 (seats 1, 10): those seats are never used. Left and right both free: lose nothing.',
            marks: [
              { r: 2, c: 1, c2: 4, tone: 'blue', style: 'fill' },
              { r: 2, c: 5, c2: 8, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'left', value: 'free', tone: 'green' },
              { label: 'mid', value: 'free', tone: 'green' },
              { label: 'right', value: 'free', tone: 'green' },
              { label: 'res', value: '4', tone: 'pink' },
            ],
            say: { text: 'all booked rows fixed: res = 4', tone: 'pink' },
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
        'Row 1 seats one family in the middle, row 2 one on the left, and row 3 two (left and right). That is [[pink|4]] families.',
        'A row with seats 3, 5 and 8 taken would block all three spots and lose both families: res − 2.',
      ],
      note: 'Answer: 4.',
      scene: {
        kind: 'grid',
        headline: 'Four families seated',
        colLabels: seats,
        rowLabels: ['r1', 'r2', 'r3'],
        cells: hall,
        gaps: { cols: [2, 6] },
        frames: [
          {
            hint: 'One family in row 1, one in row 2, two in row 3.',
            marks: [
              { r: 0, c: 3, c2: 6, tone: 'purple', style: 'fill' },
              { r: 1, c: 1, c2: 4, tone: 'blue', style: 'fill' },
              { r: 2, c: 1, c2: 4, tone: 'blue', style: 'fill' },
              { r: 2, c: 5, c2: 8, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'families', value: '1 + 1 + 2 = 4', tone: 'pink' }],
            say: { text: '6 − 1 − 1 − 0 = 4 ✓', tone: 'green' },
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
        'rows maps each booked row to its seat mask. res starts at two families per row, and each mask decides what its row loses.',
      ],
      note: 'The empty if-branch is the "lose nothing" case.',
      scene: {
        kind: 'code',
        code: 'func maxNumberOfFamilies(n int, reservedSeats [][]int) int {\n\trows := map[int]int{}\n\tfor _, r := range reservedSeats {\n\t\trows[r[0]] |= 1 << r[1]\n\t}\n\tres := 2 * n\n\tfor _, mask := range rows {\n\t\tleft := mask&0b0000111100 == 0\n\t\tmid := mask&0b0011110000 == 0\n\t\tright := mask&0b1111000000 == 0\n\t\tif left && right {\n\t\t} else if left || mid || right {\n\t\t\tres--\n\t\t} else {\n\t\t\tres -= 2\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'rows := map[int]int{}',
            note: 'booked row → seat mask',
            tone: 'orange',
            role: 'setup',
            why: 'n can be a billion, so only rows with a reservation get a mask; all others are known to seat 2.',
          },
          {
            match: 'for _, r := range reservedSeats',
            note: 'each reserved seat',
            tone: 'orange',
            role: 'loop',
            why: 'Every reservation marks one seat, so one pass builds all the masks.',
          },
          {
            match: 'rows[r[0]] |= 1 << r[1]',
            note: 'turn on the bit for seat r[1]',
            tone: 'orange',
            role: 'store',
            why: 'Bit k on means seat k is taken; row 1 seats 2, 3, 8 become 100001100.',
          },
          {
            match: 'res := 2 * n',
            note: 'every row seats 2: 2 × 3 = 6',
            tone: 'pink',
            role: 'setup',
            why: 'Assume the best for every row, then take away only what booked rows lose: that skips a billion empty rows.',
          },
          {
            match: 'for _, mask := range rows',
            note: 'only the booked rows',
            tone: 'green',
            role: 'loop',
            why: 'Rows without a reservation keep their 2 families, so they never need a look.',
          },
          {
            match: 'left := mask&0b0000111100 == 0',
            note: 'seats 2–5 free?',
            tone: 'blue',
            role: 'compare',
            why: 'If the mask shares no 1 with seats 2–5, the left family spot is free.',
          },
          {
            match: 'mid := mask&0b0011110000 == 0',
            note: 'seats 4–7 free?',
            tone: 'purple',
            role: 'compare',
            why: 'The middle spot straddles both aisles, so it only matters when an outer spot is blocked.',
          },
          {
            match: 'right := mask&0b1111000000 == 0',
            note: 'seats 6–9 free?',
            tone: 'orange',
            role: 'compare',
            why: 'Seats 6–9 free means a family fits on the right side of the row.',
          },
          {
            match: 'if left && right',
            note: 'still 2 families (row 3)',
            tone: 'green',
            role: 'branch',
            why: 'Left and right do not overlap, so with both free the row loses nothing.',
          },
          {
            match: '} else if left || mid || right',
            note: 'any one spot free?',
            tone: 'pink',
            role: 'branch',
            why: 'Any single free spot still seats one family, so the row loses just one.',
          },
          {
            match: 'res--',
            note: 'one spot free: rows 1 and 2',
            tone: 'pink',
            role: 'update',
            why: 'Row 1 keeps only the middle, row 2 only the left: each loses one family.',
          },
          {
            match: 'res -= 2',
            note: 'no spot free: lose both',
            tone: 'red',
            role: 'update',
            why: 'Every spot is blocked, so the row seats nobody and loses both assumed families.',
          },
          {
            match: 'return res',
            note: '6 − 1 − 1 = 4 families',
            tone: 'pink',
            role: 'result',
            why: 'Starting from 6 and taking away 1 for row 1 and 1 for row 2 leaves [[pink|4]].',
          },
        ],
        cost: {
          time: 'one pass over the reservations → O(r)',
          space: 'one mask per booked row → O(r)',
        },
      },
    },
  ],
};

export default spec;
